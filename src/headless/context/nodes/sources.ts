// The nodes that make sound: a buffer that is played, an oscillator and a
// constant. Each starts and stops at a time of the context's clock.

import { type HeadlessBuffer } from '../buffer'
import { HeadlessNode, type NodeHost } from '../node'
import { assertTime, BLOCK_FRAMES, type HeadlessParam } from '../param'

/**
 * `time` in frames. A time made from a frame can land a hair off it, so it is
 * rounded to the nearest 1024th of one, as Chromium does.
 */
function framesOf(time: number, sampleRate: number): number {
  return Math.round(time * sampleRate * 1024) / 1024
}

/**
 * A point of a loop, in frames of its buffer. One made from a whole frame can land a hair off it
 * too, and is that frame: a hair past it, the sample behind the loop would be heard each time round.
 */
function loopPointOf(time: number, sampleRate: number): number {
  const frames = time * sampleRate
  const whole = Math.round(frames)
  return Math.abs(frames - whole) < 1 / 1024 ? whole : frames
}

/** The frame at which `time` falls, rounded up when it lies between two. */
export function startFrameOf(time: number, sampleRate: number): number {
  return Math.ceil(framesOf(time, sampleRate))
}

/** How far before its first whole frame a sound that starts between two frames began, in frames. */
function earlyBy(time: number, frame: number, sampleRate: number): number {
  const early = frame - time * sampleRate
  // Under a 1024th it is the rounding of the clock and no place between two frames.
  return early < 1 / 1024 ? 0 : early
}

export abstract class ScheduledSource extends HeadlessNode {
  onended: ((event: Event) => void) | null = null
  /** How many frames before its first frame the sound began: under 1. */
  protected early = 0
  /** The first frame that sounds, or undefined before `start` was called. */
  private startFrame: number | undefined
  private stopFrame = Infinity
  private finished = false

  constructor(context: NodeHost) {
    super(context, { inputs: 0, outputs: 1 })
  }

  start(when = 0): void {
    this.startAt('start', when)
  }

  stop(when = 0): void {
    assertTime('stop', when)
    if (this.startFrame === undefined) {
      throw new DOMException('stop: the source was not started', 'InvalidStateError')
    }
    this.stopFrame = startFrameOf(Math.max(when, this.now()), this.context.sampleRate)
  }

  protected startAt(name: string, when: number): void {
    assertTime(name, when)
    if (this.startFrame !== undefined) {
      throw new DOMException(`${name}: the source was started before`, 'InvalidStateError')
    }
    const { sampleRate } = this.context
    const time = Math.max(when, this.now())
    this.startFrame = startFrameOf(time, sampleRate)
    this.early = earlyBy(time, this.startFrame, sampleRate)
  }

  /** Sounds in the block from frame `from` up to `to`. False when there is no more to come. */
  protected abstract sound(from: number, to: number): boolean

  process(): void {
    const output = this.outputs[0]
    const { currentFrame } = this.context
    if (
      this.finished ||
      this.startFrame === undefined ||
      this.startFrame >= currentFrame + BLOCK_FRAMES
    ) {
      output.quiet()
      return
    }
    const from = Math.max(0, this.startFrame - currentFrame)
    const to = Math.min(BLOCK_FRAMES, this.stopFrame - currentFrame)
    if (to <= from) output.quiet()
    const more = to > from && this.sound(from, to)
    if (more && this.stopFrame > currentFrame + BLOCK_FRAMES) return
    this.finished = true
    this.context.afterBlock(() => {
      const event = new Event('ended')
      this.onended?.(event)
      this.dispatchEvent(event)
    })
  }

  private now(): number {
    return this.context.currentFrame / this.context.sampleRate
  }
}

/** The fastest a buffer is read, as browsers have it. */
const MOST_RATE = 1024

export class BufferSourceNode extends ScheduledSource {
  readonly playbackRate: HeadlessParam
  readonly detune: HeadlessParam
  loop = false
  loopStart = 0
  loopEnd = 0
  private content: HeadlessBuffer | null = null
  /** Where in the buffer it starts, in seconds of it. */
  private offset = 0
  /** How much of the buffer it plays, in seconds of it. */
  private duration = Infinity
  /** The place in the buffer of the next frame, or undefined until it sounds. */
  private at: number | undefined
  /** How many frames of the buffer it has still to play. */
  private left = Infinity

  constructor(context: NodeHost) {
    super(context)
    this.playbackRate = this.param({ value: 1, rate: 'k-rate' })
    this.detune = this.param({ value: 0, rate: 'k-rate' })
  }

  get buffer(): HeadlessBuffer | null {
    return this.content
  }

  set buffer(buffer: HeadlessBuffer | null) {
    if (buffer !== null && this.content !== null) {
      throw new DOMException('a source takes one buffer, once', 'InvalidStateError')
    }
    this.content = buffer
  }

  override start(when = 0, offset = 0, duration?: number): void {
    assertTime('start', offset)
    if (duration !== undefined) assertTime('start', duration)
    this.startAt('start', when)
    this.offset = offset
    this.duration = duration ?? Infinity
  }

  protected sound(from: number, to: number): boolean {
    const output = this.outputs[0]
    const buffer = this.content
    if (buffer === null) {
      output.quiet()
      return true
    }
    this.playbackRate.update()
    this.detune.update()
    const rate = this.rateOf(buffer)
    if (this.at === undefined) {
      // A place between two samples of the buffer would be read through a filter, so it is rounded.
      const first = Math.round(Math.min(this.offset, buffer.duration) * buffer.sampleRate)
      this.at = first + this.early * rate
      this.left = framesOf(this.duration, buffer.sampleRate) - this.early * rate
    }

    const channels = output.write(buffer.numberOfChannels)
    for (let c = 0; c < buffer.numberOfChannels; c += 1) {
      if (from > 0) channels[c].fill(0, 0, from)
      if (to < BLOCK_FRAMES) channels[c].fill(0, to)
    }
    const reached = this.loop
      ? this.readLoop(buffer, channels, rate, from, to)
      : this.readOnce(buffer, channels, rate, from, to)
    if (reached < to) {
      for (let c = 0; c < buffer.numberOfChannels; c += 1) channels[c].fill(0, reached, to)
      return false
    }
    return true
  }

  private rateOf(buffer: HeadlessBuffer): number {
    const rate =
      this.playbackRate.first *
      Math.pow(2, this.detune.first / 1200) *
      (buffer.sampleRate / this.context.sampleRate)
    return Number.isFinite(rate) ? Math.min(MOST_RATE, Math.max(0, rate)) : 1
  }

  /** Reads towards the end of the buffer. Answers with the frame it got to. */
  private readOnce(
    buffer: HeadlessBuffer,
    channels: readonly Float32Array[],
    rate: number,
    from: number,
    to: number,
  ): number {
    let at = this.at ?? 0
    const { length } = buffer
    const left = Math.max(0, Math.min(length - at, this.left))
    if (rate === 1 && Number.isInteger(at)) {
      const frames = Math.min(to - from, Math.ceil(left))
      for (let c = 0; c < buffer.numberOfChannels; c += 1) {
        channels[c].set(buffer.getChannelData(c).subarray(at, at + frames), from)
      }
      this.at = at + frames
      this.left -= frames
      return from + frames
    }
    const frames = rate > 0 ? Math.min(to - from, Math.ceil(left / rate)) : to - from
    const start = at
    for (let c = 0; c < buffer.numberOfChannels; c += 1) {
      const samples = buffer.getChannelData(c)
      const out = channels[c]
      at = start
      for (let i = from; i < from + frames; i += 1) {
        const index = Math.floor(at)
        // After the last sample the line goes on as it was going.
        const a = index + 1 < length ? index : Math.max(0, length - 2)
        const b = Math.min(length - 1, a + 1)
        out[i] = samples[a] + (samples[b] - samples[a]) * (at - a)
        at += rate
      }
    }
    this.at = at
    this.left -= frames * rate
    return from + frames
  }

  /** Reads round and round between the loop's points. */
  private readLoop(
    buffer: HeadlessBuffer,
    channels: readonly Float32Array[],
    rate: number,
    from: number,
    to: number,
  ): number {
    const { length } = buffer
    let loopStart = 0
    let loopEnd = length
    if (this.loopStart >= 0 && this.loopEnd > this.loopStart) {
      loopStart = Math.min(length, loopPointOf(this.loopStart, buffer.sampleRate))
      loopEnd = Math.min(length, loopPointOf(this.loopEnd, buffer.sampleRate))
    }
    const span = loopEnd - loopStart
    if (!(span > 0)) return from
    const frames =
      rate > 0 ? Math.min(to - from, Math.max(0, Math.ceil(this.left / rate))) : to - from
    let at = this.at ?? 0
    if (at >= loopEnd) at = loopStart + ((at - loopStart) % span)
    const start = at
    for (let c = 0; c < buffer.numberOfChannels; c += 1) {
      const samples = buffer.getChannelData(c)
      const out = channels[c]
      at = start
      for (let i = from; i < from + frames; i += 1) {
        const index = Math.floor(at)
        const next = index + 1 < loopEnd ? index + 1 : Math.floor(at + 1 - span)
        const a = samples[index]
        out[i] = a + (samples[next] - a) * (at - index)
        at += rate
        while (at >= loopEnd) at -= span
      }
    }
    this.at = at
    this.left -= frames * rate
    return from + frames
  }
}

/** A sine. The engine asks for no other shape, and a render that asked for one would get something else. */
export class OscillatorNode extends ScheduledSource {
  readonly frequency: HeadlessParam
  readonly detune: HeadlessParam
  /** Where in its turn the next frame lies, from 0 to 1. */
  private phase: number | undefined

  constructor(context: NodeHost) {
    super(context)
    const nyquist = context.sampleRate / 2
    this.frequency = this.param({ value: 440, min: -nyquist, max: nyquist })
    this.detune = this.param({ value: 0, min: -153600, max: 153600 })
  }

  get type(): 'sine' {
    return 'sine'
  }

  set type(type: OscillatorType) {
    if (type !== 'sine') {
      throw new DOMException(
        `an oscillator here is a sine: "${type}" is not built`,
        'NotSupportedError',
      )
    }
  }

  protected sound(from: number, to: number): boolean {
    const { frequency, detune } = this
    frequency.update()
    detune.update()
    const { sampleRate } = this.context
    const [out] = this.outputs[0].write(1)
    out.fill(0)
    const still = frequency.constant && detune.constant
    let step = (frequency.first * Math.pow(2, detune.first / 1200)) / sampleRate
    let phase = this.phase ?? this.early * step
    for (let i = from; i < to; i += 1) {
      if (!still) {
        const hz = frequency.constant ? frequency.first : frequency.values[i]
        const cents = detune.constant ? detune.first : detune.values[i]
        step = (hz * Math.pow(2, cents / 1200)) / sampleRate
      }
      out[i] = Math.sin(2 * Math.PI * phase)
      phase += step
    }
    this.phase = phase - Math.floor(phase)
    return true
  }
}

export class ConstantSourceNode extends ScheduledSource {
  readonly offset: HeadlessParam

  constructor(context: NodeHost) {
    super(context)
    this.offset = this.param({ value: 1 })
  }

  protected sound(from: number, to: number): boolean {
    const { offset } = this
    offset.update()
    const [out] = this.outputs[0].write(1)
    out.fill(0)
    if (offset.constant) out.fill(offset.first, from, to)
    else out.set(offset.values.subarray(from, to), from)
    return true
  }
}
