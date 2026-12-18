// The compressor. The standard fixes its static curve and leaves the rest to
// the browser: how it looks ahead, how fast it lets go, how its gain is
// smoothed. Every browser in use carries one design, written for WebKit and
// kept in Chromium, and this follows it, step for step, in double precision.

/*! The compressor of the offline context follows the DynamicsCompressor of WebKit and Chromium:
 *
 * Copyright (C) 2011 Google Inc. All rights reserved.
 *
 * Redistribution and use in source and binary forms, with or without
 * modification, are permitted provided that the following conditions
 * are met:
 *
 * 1. Redistributions of source code must retain the above copyright
 *    notice, this list of conditions and the following disclaimer.
 * 2. Redistributions in binary form must reproduce the above copyright
 *    notice, this list of conditions and the following disclaimer in the
 *    documentation and/or other materials provided with the distribution.
 * 3. Neither the name of Apple Computer, Inc. ("Apple") nor the names of
 *    its contributors may be used to endorse or promote products derived
 *    from this software without specific prior written permission.
 *
 * THIS SOFTWARE IS PROVIDED BY APPLE AND ITS CONTRIBUTORS "AS IS" AND ANY
 * EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
 * WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
 * DISCLAIMED. IN NO EVENT SHALL APPLE OR ITS CONTRIBUTORS BE LIABLE FOR ANY
 * DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES
 * (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES;
 * LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND
 * ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
 * (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF
 * THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
 */

import {
  compressorLookaheadSamples,
  compressorNodeCurve,
} from '../../../core/devices/native/Compressor'
import { HeadlessNode, type NodeHost } from '../node'
import { BLOCK_FRAMES, type HeadlessParam } from '../param'

/** The gain is aimed anew this often. */
const STEP_FRAMES = 32
/** How fast the detector forgets a loud moment. */
const DETECTOR_RELEASE_SECONDS = 0.0025
const METER_RELEASE_SECONDS = 0.325
/** Of the release time, how much is taken at four depths of compression, deepest first. */
const RELEASE_ZONES = [0.09, 0.16, 0.42, 0.98] as const

const toDb = (gain: number): number => 20 * Math.log10(gain)
const toGain = (db: number): number => Math.pow(10, db / 20)

/** The polynomial through the four release times, at 0, 1, 2 and 3. */
function releaseCurve(frames: number): readonly number[] {
  const [y1, y2, y3, y4] = RELEASE_ZONES.map((share) => share * frames)
  return [
    y1,
    -1.5788320352845888 * y1 +
      2.3305837032074286 * y2 -
      0.9141194204840429 * y3 +
      0.1623677525612032 * y4,
    0.5334142869106424 * y1 -
      1.272736789213631 * y2 +
      0.9258856042207512 * y3 -
      0.18656310191776226 * y4,
    0.08783463138207234 * y1 -
      0.1694162967925622 * y2 +
      0.08588057951595272 * y3 -
      0.00429891410546283 * y4,
    -0.042416883008123074 * y1 +
      0.1115693827987602 * y2 -
      0.09764676325265872 * y3 +
      0.028494263462021576 * y4,
  ]
}

export class DynamicsCompressorNode extends HeadlessNode {
  readonly threshold: HeadlessParam
  readonly knee: HeadlessParam
  readonly ratio: HeadlessParam
  readonly attack: HeadlessParam
  readonly release: HeadlessParam
  /** How far it turns the sound down at the end of the block at hand, in dB. */
  reduction = 0

  private curve: (level: number) => number = (level) => level
  private makeup = 1
  private curveFor: readonly [number, number, number] | undefined
  private detector = 0
  private level = 1
  private deepest = -1
  private readonly lines: Float32Array[] = [
    new Float32Array(BLOCK_FRAMES),
    new Float32Array(BLOCK_FRAMES),
  ]
  private readonly delay: Float32Array[]
  private at = 0
  private silentFrames = Infinity

  constructor(context: NodeHost) {
    super(context, { inputs: 1, outputs: 1, channelCountMode: 'clamped-max' })
    const rate = 'k-rate'
    this.threshold = this.param({ value: -24, min: -100, max: 0, rate })
    this.knee = this.param({ value: 30, min: 0, max: 40, rate })
    this.ratio = this.param({ value: 12, min: 1, max: 20, rate })
    this.attack = this.param({ value: 0.003, min: 0, max: 1, rate })
    this.release = this.param({ value: 0.25, min: 0, max: 1, rate })
    const ahead = Math.max(1, compressorLookaheadSamples(context.sampleRate))
    this.delay = [new Float32Array(ahead), new Float32Array(ahead)]
  }

  process(): void {
    const input = this.inputs[0]
    const output = this.outputs[0]
    for (const param of this.params) param.update()
    this.silentFrames = input.silent ? this.silentFrames + BLOCK_FRAMES : 0
    const settled = this.level > 0.9999 && this.detector > 0.9999
    // Silence has to have gone in over the whole of what it looks ahead, or the last of the sound
    // is still in there.
    if (this.silentFrames - BLOCK_FRAMES >= this.delay[0].length && settled) {
      output.quiet(2)
      return
    }

    for (const [c, line] of this.lines.entries()) {
      if (input.silent) line.fill(0)
      else line.set(input.channels[Math.min(c, input.count - 1)])
    }
    this.setCurve()
    const { sampleRate } = this.context
    const attackFrames = Math.max(0.001, this.attack.first) * sampleRate
    const release = releaseCurve(sampleRate * this.release.first)
    const out = output.write(2)
    for (let from = 0; from < BLOCK_FRAMES; from += STEP_FRAMES) {
      this.step(from, out, attackFrames, release)
    }
  }

  private setCurve(): void {
    const { threshold, knee, ratio, curveFor } = this
    if (
      curveFor?.[0] === threshold.first &&
      curveFor[1] === knee.first &&
      curveFor[2] === ratio.first
    ) {
      return
    }
    this.curveFor = [threshold.first, knee.first, ratio.first]
    this.curve = compressorNodeCurve(...this.curveFor)
    this.makeup = Math.pow(1 / this.curve(1), 0.6)
  }

  private step(
    from: number,
    out: readonly Float32Array[],
    attackFrames: number,
    release: readonly number[],
  ): void {
    const { curve, makeup, lines, delay } = this
    const [left, right] = lines
    const [heldLeft, heldRight] = delay
    const held = heldLeft.length
    const wanted = Math.asin(Math.min(1, this.detector)) / (Math.PI / 2)
    const rate = this.rateTowards(wanted, attackFrames, release)
    const detectorFrames = DETECTOR_RELEASE_SECONDS * this.context.sampleRate

    let { detector, level, at } = this
    let turned = 1
    for (let i = from; i < from + STEP_FRAMES; i += 1) {
      const l = left[i]
      const r = right[i]
      const loud = Math.max(Math.abs(l), Math.abs(r))
      const through = loud <= 0.0001 ? 1 : curve(loud) / loud
      if (through > detector) {
        const deep = Math.max(2, -toDb(through))
        detector += (through - detector) * (toGain(deep / detectorFrames) - 1)
      } else {
        detector = through
      }
      detector = Math.min(1, detector)

      if (rate < 1) level += (wanted - level) * rate
      else level = Math.min(1, level * rate)
      turned = Math.sin((Math.PI / 2) * level)
      const gain = makeup * turned

      out[0][i] = heldLeft[at] * gain
      out[1][i] = heldRight[at] * gain
      heldLeft[at] = l
      heldRight[at] = r
      at += 1
      if (at === held) at = 0
    }
    this.detector = detector
    this.level = level
    this.at = at
    const now = toDb(turned)
    const meterRate = 1 - Math.exp(-STEP_FRAMES / (METER_RELEASE_SECONDS * this.context.sampleRate))
    this.reduction =
      now < this.reduction ? now : this.reduction + (now - this.reduction) * meterRate
  }

  /** How fast the level goes towards `wanted`: under 1 a share of the way a frame, over 1 a factor a frame. */
  private rateTowards(wanted: number, attackFrames: number, release: readonly number[]): number {
    const apart = wanted === 0 ? Number.NaN : toDb(this.level / wanted)
    if (wanted > this.level) {
      this.deepest = -1
      const depth = Number.isFinite(apart) ? apart : -1
      const x = 0.25 * (Math.min(0, Math.max(-12, depth)) + 12)
      const frames =
        release[0] + x * (release[1] + x * (release[2] + x * (release[3] + x * release[4])))
      return toGain(5 / frames)
    }
    const depth = Number.isFinite(apart) ? apart : 1
    // While it goes down it keeps the pace of the deepest it has had to go.
    if (this.deepest === -1 || this.deepest < depth) this.deepest = depth
    return 1 - Math.pow(0.25 / Math.max(0.5, this.deepest), 1 / attackFrames)
  }
}
