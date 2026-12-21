// The waveshaper: each sample looked up on a curve, at the context's rate or
// at two or four times it, so that what the curve adds above half the rate is
// taken out and not folded back. The standard leaves the filters on the way
// up and down to the browser. These are Chromium's (a windowed sinc of 128
// taps on the way up, a half-band one of 256 on the way down), so a render
// here comes out as late as one there: 128 frames at twice the rate.

/*! The two filters of the wave shaper follow up_sampler.cc and down_sampler.cc of Chromium:
 *
 * Copyright (C) 2013 Google Inc. All rights reserved.
 *
 * Redistribution and use in source and binary forms, with or without
 * modification, are permitted provided that the following conditions are
 * met:
 *
 *     * Redistributions of source code must retain the above copyright
 * notice, this list of conditions and the following disclaimer.
 *     * Redistributions in binary form must reproduce the above
 * copyright notice, this list of conditions and the following disclaimer
 * in the documentation and/or other materials provided with the
 * distribution.
 *     * Neither the name of Google Inc. nor the names of its
 * contributors may be used to endorse or promote products derived from
 * this software without specific prior written permission.
 *
 * THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS
 * "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT
 * LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR
 * A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT
 * OWNER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL,
 * SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT
 * LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE,
 * DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY
 * THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
 * (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
 * OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
 */

import { HeadlessNode, type NodeHost } from '../node'
import { BLOCK_FRAMES } from '../param'

const TAPS = 128

/** The window both filters are cut with, at `x` of its length. */
function blackman(x: number): number {
  return 0.42 - 0.5 * Math.cos(2 * Math.PI * x) + 0.08 * Math.cos(4 * Math.PI * x)
}

function sinc(x: number): number {
  return x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x)
}

/** The samples halfway between two of the input's. */
const UP = Float64Array.from({ length: TAPS }, (_, i) => {
  return sinc(i - TAPS / 2 + 0.5) * blackman((i + 0.5) / TAPS)
})

/** A half-band filter: its even taps are 0 but for the one in the middle, so only the odd ones are kept. */
const DOWN = Float64Array.from({ length: TAPS }, (_, i) => {
  const tap = 2 * i + 1
  return 0.5 * sinc((tap - TAPS) / 2) * blackman(tap / (2 * TAPS))
})

/** A filter of `TAPS` taps that read the same from either end, over blocks of one size. */
class Filter {
  private readonly past: Float64Array

  constructor(
    private readonly taps: Float64Array,
    private readonly frames: number,
  ) {
    this.past = new Float64Array(TAPS - 1 + frames)
  }

  process(from: Float64Array, to: Float64Array): void {
    const { taps, frames, past } = this
    past.copyWithin(0, frames)
    past.set(from.subarray(0, frames), TAPS - 1)
    for (let i = 0; i < frames; i += 1) {
      let sum = 0
      for (let t = 0; t < TAPS / 2; t += 1) {
        sum += taps[t] * (past[i + t] + past[i + TAPS - 1 - t])
      }
      to[i] = sum
    }
  }
}

/** Twice the rate and back again, for blocks of `frames` at the lower of the two. */
class Doubler {
  private readonly up: Filter
  private readonly down: Filter
  /** What went in at each rate, held back to lie beside the filtered half. */
  private readonly low: Float64Array
  private readonly high: Float64Array
  private readonly half: Float64Array

  constructor(private readonly frames: number) {
    this.up = new Filter(UP, frames)
    this.down = new Filter(DOWN, frames)
    this.low = new Float64Array(TAPS / 2 + frames)
    this.high = new Float64Array(TAPS + 2 * frames)
    this.half = new Float64Array(frames)
  }

  raise(from: Float64Array, to: Float64Array): void {
    const { frames, low, half } = this
    low.copyWithin(0, frames)
    low.set(from.subarray(0, frames), TAPS / 2)
    this.up.process(from, half)
    for (let i = 0; i < frames; i += 1) {
      to[2 * i] = low[i]
      to[2 * i + 1] = half[i]
    }
  }

  lower(from: Float64Array, to: Float64Array): void {
    const { frames, high, half } = this
    high.copyWithin(0, 2 * frames)
    high.set(from.subarray(0, 2 * frames), TAPS)
    for (let i = 0; i < frames; i += 1) half[i] = high[TAPS - 1 + 2 * i]
    this.down.process(half, to)
    for (let i = 0; i < frames; i += 1) to[i] += 0.5 * high[2 * i]
  }
}

function shape(samples: Float64Array, frames: number, curve: Float32Array): void {
  const last = curve.length - 1
  for (let i = 0; i < frames; i += 1) {
    const place = 0.5 * (samples[i] + 1) * last
    if (!(place > 0)) samples[i] = curve[0]
    else if (place >= last) samples[i] = curve[last]
    else {
      const index = Math.floor(place)
      samples[i] = curve[index] + (curve[index + 1] - curve[index]) * (place - index)
    }
  }
}

const TIMES: Record<OverSampleType, number> = { none: 1, '2x': 2, '4x': 4 }

/** One channel: the filters between each rate and the next, and room for a block at every rate. */
class ShaperChannel {
  private readonly steps: Doubler[] = []
  private readonly blocks: Float64Array[]

  constructor(times: number) {
    for (let at = 1; at < times; at *= 2) this.steps.push(new Doubler(BLOCK_FRAMES * at))
    this.blocks = Array.from(
      { length: this.steps.length + 1 },
      (_, i) => new Float64Array(BLOCK_FRAMES * 2 ** i),
    )
  }

  process(from: Float32Array | undefined, to: Float32Array, curve: Float32Array): void {
    const { steps, blocks } = this
    if (from === undefined) blocks[0].fill(0)
    else blocks[0].set(from)
    steps.forEach((step, i) => step.raise(blocks[i], blocks[i + 1]))
    const top = blocks[steps.length]
    shape(top, top.length, curve)
    for (let i = steps.length - 1; i >= 0; i -= 1) steps[i].lower(blocks[i + 1], blocks[i])
    to.set(blocks[0])
  }
}

/** Blocks of silence after which nothing is left in the filters, whatever the rate. */
const FLUSHED_BLOCKS = 4

export class WaveShaperNode extends HeadlessNode {
  private points: Float32Array | null = null
  private times: OverSampleType = 'none'
  private channels: ShaperChannel[] = []
  private silentBlocks = Infinity

  constructor(context: NodeHost) {
    super(context, { inputs: 1, outputs: 1 })
  }

  get curve(): Float32Array | null {
    return this.points
  }

  set curve(curve: Float32Array | null) {
    if (curve !== null && curve.length < 2) {
      throw new DOMException(
        `a curve needs two points or more, got ${curve.length}`,
        'InvalidStateError',
      )
    }
    this.points = curve && Float32Array.from(curve)
  }

  get oversample(): OverSampleType {
    return this.times
  }

  set oversample(times: OverSampleType) {
    if (times !== this.times) this.channels = []
    this.times = times
  }

  process(): void {
    const input = this.inputs[0]
    const output = this.outputs[0]
    const { points, channels } = this
    this.silentBlocks = input.silent ? this.silentBlocks + 1 : 0
    if (points === null) {
      if (input.silent) output.quiet(input.count)
      else {
        const out = output.write(input.count)
        for (let c = 0; c < input.count; c += 1) out[c].set(input.channels[c])
      }
      return
    }
    // A curve that does not go through nothing makes a sound of silence.
    const middle = (points.length - 1) / 2
    const atRest = (points[Math.floor(middle)] + points[Math.ceil(middle)]) / 2
    if (this.silentBlocks > FLUSHED_BLOCKS && atRest === 0) {
      output.quiet(input.count)
      return
    }
    const count = Math.max(input.count, channels.length)
    while (channels.length < count) channels.push(new ShaperChannel(TIMES[this.times]))
    const out = output.write(count)
    for (let c = 0; c < count; c += 1) {
      const from = input.silent ? undefined : input.channels[Math.min(c, input.count - 1)]
      channels[c].process(from, out[c], points)
    }
  }
}
