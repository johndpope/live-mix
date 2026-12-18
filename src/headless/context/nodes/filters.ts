// The nodes that remember: a filter of two poles, and a delay line.

import { HeadlessNode, type NodeHost } from '../node'
import { BLOCK_FRAMES, type HeadlessParam } from '../param'

/** A filter or a delay whose memory is under this has nothing left to say. */
const NOTHING = 1e-15

/** The five numbers of a filter, divided by the sixth: `b0 b1 b2 a1 a2`. */
type Coefficients = Float64Array

/** The standard's formulas for each type of filter, for a frequency from 0 to half the rate. */
function setCoefficients(
  into: Coefficients,
  type: BiquadFilterType,
  hz: number,
  q: number,
  gainDb: number,
  sampleRate: number,
): void {
  const nyquist = sampleRate / 2
  const A = Math.pow(10, gainDb / 40)
  if (hz >= nyquist || hz <= 0) {
    // The ends of the range, where the formulas divide nothing by nothing.
    const open = hz >= nyquist
    let gain = 1
    if (type === 'lowpass') gain = open ? 1 : 0
    else if (type === 'highpass') gain = open ? 0 : 1
    else if (type === 'bandpass') gain = 0
    else if (type === 'lowshelf') gain = open ? A * A : 1
    else if (type === 'highshelf') gain = open ? 1 : A * A
    into.set([gain, 0, 0, 0, 0])
    return
  }
  const w = (2 * Math.PI * hz) / sampleRate
  const cos = Math.cos(w)
  const sin = Math.sin(w)
  let b0: number
  let b1: number
  let b2: number
  let a0: number
  let a1 = -2 * cos
  let a2: number
  if (type === 'lowpass' || type === 'highpass') {
    // Here alone Q is in decibels.
    const alpha = sin / (2 * Math.pow(10, q / 20))
    const edge = type === 'lowpass' ? 1 - cos : 1 + cos
    b0 = edge / 2
    b1 = type === 'lowpass' ? edge : -edge
    b2 = edge / 2
    a0 = 1 + alpha
    a2 = 1 - alpha
  } else if (type === 'lowshelf' || type === 'highshelf') {
    const side = type === 'lowshelf' ? 1 : -1
    const slope = 2 * ((sin / 2) * Math.SQRT2) * Math.sqrt(A)
    b0 = A * (A + 1 - side * (A - 1) * cos + slope)
    b1 = side * 2 * A * (A - 1 - side * (A + 1) * cos)
    b2 = A * (A + 1 - side * (A - 1) * cos - slope)
    a0 = A + 1 + side * (A - 1) * cos + slope
    a1 = side * -2 * (A - 1 + side * (A + 1) * cos)
    a2 = A + 1 + side * (A - 1) * cos - slope
  } else if (q <= 0) {
    // The limit of a width that grows without end.
    const gain = type === 'bandpass' ? 1 : type === 'notch' ? 0 : type === 'allpass' ? -1 : A * A
    into.set([gain, 0, 0, 0, 0])
    return
  } else {
    const alpha = sin / (2 * q)
    a0 = 1 + alpha
    a2 = 1 - alpha
    if (type === 'bandpass') {
      b0 = alpha
      b1 = 0
      b2 = -alpha
    } else if (type === 'notch') {
      b0 = 1
      b1 = -2 * cos
      b2 = 1
    } else if (type === 'allpass') {
      b0 = 1 - alpha
      b1 = -2 * cos
      b2 = 1 + alpha
    } else {
      b0 = 1 + alpha * A
      b1 = -2 * cos
      b2 = 1 - alpha * A
      a0 = 1 + alpha / A
      a2 = 1 - alpha / A
    }
  }
  into[0] = b0 / a0
  into[1] = b1 / a0
  into[2] = b2 / a0
  into[3] = a1 / a0
  into[4] = a2 / a0
}

export class BiquadFilterNode extends HeadlessNode {
  type: BiquadFilterType = 'lowpass'
  readonly frequency: HeadlessParam
  readonly detune: HeadlessParam
  readonly Q: HeadlessParam
  readonly gain: HeadlessParam
  private readonly coefficients: Coefficients = new Float64Array(5)
  /** For each channel, the two inputs and the two outputs before: `x1 x2 y1 y2`. */
  private readonly memory: Float64Array[] = []
  /** The type and the four values the coefficients were worked out for. */
  private setFor: readonly [BiquadFilterType, number, number, number, number] | undefined
  private ringing = false

  constructor(context: NodeHost) {
    super(context, { inputs: 1, outputs: 1 })
    this.frequency = this.param({ value: 350, min: 0, max: context.sampleRate / 2 })
    this.detune = this.param({ value: 0, min: -153600, max: 153600 })
    this.Q = this.param({ value: 1 })
    this.gain = this.param({ value: 0, max: 1541 })
  }

  process(): void {
    const input = this.inputs[0]
    const output = this.outputs[0]
    if (input.silent && !this.ringing) {
      output.quiet(input.count)
      return
    }
    const { frequency, detune, Q, gain, coefficients, memory } = this
    for (const param of this.params) param.update()
    const still = this.params.every((param) => param.constant)
    if (still) this.setOnce()
    else this.setFor = undefined

    // A filter that rings on keeps the channels it had.
    const count = input.silent ? Math.max(1, memory.length) : Math.max(input.count, memory.length)
    while (memory.length < count) memory.push(memory[0]?.slice() ?? new Float64Array(4))
    const out = output.write(count)
    let most = 0
    if (still) {
      const [b0, b1, b2, a1, a2] = coefficients
      for (let c = 0; c < count; c += 1) {
        const from = input.silent ? undefined : input.channels[Math.min(c, input.count - 1)]
        const to = out[c]
        const state = memory[c]
        let [x1, x2, y1, y2] = state
        for (let i = 0; i < BLOCK_FRAMES; i += 1) {
          const x = from === undefined ? 0 : from[i]
          const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
          x2 = x1
          x1 = x
          y2 = y1
          y1 = y
          to[i] = y
        }
        state[0] = x1
        state[1] = x2
        state[2] = y1
        state[3] = y2
        most = Math.max(most, Math.abs(x1), Math.abs(x2), Math.abs(y1), Math.abs(y2))
      }
    } else {
      for (let i = 0; i < BLOCK_FRAMES; i += 1) {
        this.setCoefficientsAt(
          frequency.constant ? frequency.first : frequency.values[i],
          detune.constant ? detune.first : detune.values[i],
          Q.constant ? Q.first : Q.values[i],
          gain.constant ? gain.first : gain.values[i],
        )
        for (let c = 0; c < count; c += 1) {
          const state = memory[c]
          const x = input.silent ? 0 : input.channels[Math.min(c, input.count - 1)][i]
          const y =
            coefficients[0] * x +
            coefficients[1] * state[0] +
            coefficients[2] * state[1] -
            coefficients[3] * state[2] -
            coefficients[4] * state[3]
          state[1] = state[0]
          state[0] = x
          state[3] = state[2]
          state[2] = y
          out[c][i] = y
          if (i >= BLOCK_FRAMES - 2) most = Math.max(most, Math.abs(x), Math.abs(y))
        }
      }
    }
    this.ringing = most > NOTHING
    if (!this.ringing) for (const state of memory) state.fill(0)
  }

  /** The coefficients for a block in which nothing moves, kept from one block to the next. */
  private setOnce(): void {
    const { type, frequency, detune, Q, gain, setFor } = this
    if (
      setFor?.[0] === type &&
      setFor[1] === frequency.first &&
      setFor[2] === detune.first &&
      setFor[3] === Q.first &&
      setFor[4] === gain.first
    ) {
      return
    }
    this.setFor = [type, frequency.first, detune.first, Q.first, gain.first]
    this.setCoefficientsAt(frequency.first, detune.first, Q.first, gain.first)
  }

  private setCoefficientsAt(hz: number, cents: number, q: number, gainDb: number): void {
    const turned = cents === 0 ? hz : hz * Math.pow(2, cents / 1200)
    setCoefficients(this.coefficients, this.type, turned, q, gainDb, this.context.sampleRate)
  }
}

const MOST_DELAY_SECONDS = 180

export class DelayNode extends HeadlessNode {
  readonly delayTime: HeadlessParam
  /**
   * One for each channel there has been. An echo keeps its width after what
   * fed it has ended, where Chromium lets it fall to one channel.
   */
  private readonly lines: Float32Array[] = []
  private readonly size: number
  private at = 0
  /** The frames since something last went in. */
  private since = Infinity

  constructor(context: NodeHost, maxDelayTime = 1) {
    if (!(maxDelayTime > 0 && maxDelayTime < MOST_DELAY_SECONDS)) {
      throw new DOMException(
        `a delay line is between 0 and ${MOST_DELAY_SECONDS} seconds long, got ${maxDelayTime}`,
        'NotSupportedError',
      )
    }
    super(context, { inputs: 1, outputs: 1 })
    this.delayTime = this.param({ value: 0, min: 0, max: maxDelayTime })
    this.size = Math.ceil(maxDelayTime * context.sampleRate) + 2 * BLOCK_FRAMES
  }

  process(): void {
    const input = this.inputs[0]
    const output = this.outputs[0]
    const { size, lines, at } = this
    this.since = input.silent ? this.since + BLOCK_FRAMES : 0
    this.at = (at + BLOCK_FRAMES) % size
    // At rest once silence has gone in over the whole line. Any sooner, and the last of what
    // sounded would still be in it when the next sound comes.
    if (this.since - BLOCK_FRAMES >= size) {
      output.quiet(Math.max(input.count, lines.length))
      return
    }

    const count = Math.max(input.count, lines.length)
    while (lines.length < count) lines.push(lines[0]?.slice() ?? new Float32Array(size))
    const { delayTime } = this
    delayTime.update()
    const out = output.write(count)
    for (let c = 0; c < count; c += 1) {
      const line = lines[c]
      const from = input.silent ? undefined : input.channels[Math.min(c, input.count - 1)]
      const ahead = Math.min(BLOCK_FRAMES, size - at)
      if (from === undefined) {
        line.fill(0, at, at + ahead)
        line.fill(0, 0, BLOCK_FRAMES - ahead)
      } else {
        line.set(from.subarray(0, ahead), at)
        line.set(from.subarray(ahead), 0)
      }
      this.readLine(line, out[c], at)
    }
  }

  /** Reads one block out of a line whose newest block begins at `at`. */
  private readLine(line: Float32Array, out: Float32Array, at: number): void {
    const { size, delayTime } = this
    const { sampleRate } = this.context
    if (delayTime.constant) {
      const back = wholeFrames(delayTime.first * sampleRate)
      const whole = Math.ceil(back)
      const part = whole - back
      let place = (at - whole + size) % size
      if (part === 0) {
        const ahead = Math.min(BLOCK_FRAMES, size - place)
        out.set(line.subarray(place, place + ahead))
        out.set(line.subarray(0, BLOCK_FRAMES - ahead), ahead)
        return
      }
      for (let i = 0; i < BLOCK_FRAMES; i += 1) {
        const next = place + 1 === size ? 0 : place + 1
        out[i] = line[place] + (line[next] - line[place]) * part
        place = next
      }
      return
    }
    for (let i = 0; i < BLOCK_FRAMES; i += 1) {
      const back = wholeFrames(delayTime.values[i] * sampleRate)
      const whole = Math.ceil(back)
      const place = (at + i - whole + size) % size
      const next = place + 1 === size ? 0 : place + 1
      out[i] = line[place] + (line[next] - line[place]) * (whole - back)
    }
  }
}

/**
 * A delay in frames, set to the whole number it was meant to be. A delay time
 * is kept as a 32-bit number of seconds, so one made from a count of frames
 * comes back a few thousandths off it, and would be read between two frames.
 */
function wholeFrames(frames: number): number {
  const whole = Math.round(frames)
  return Math.abs(frames - whole) <= whole * 2 ** -23 ? whole : frames
}
