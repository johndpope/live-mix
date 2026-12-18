// The tones of a sound followed in time. Two notes that a key sounds need not
// begin together: the wrong one can come at once and the one that is written
// a tenth of a second after it. And two that are never heard together are no
// two notes at once, but one after the other.

import { type PlanarAudio } from '../../core/render/encode'
import { dB, type Partial } from './partials'

/** Time from one moment of a trace to the next, in seconds. */
export const MOMENT_SEC = 0.0025
/** How much of the sound a moment is told from, in seconds: the less, the better a start is seen, and the more, the better two tones are parted. */
const SPAN_SEC = 0.06
const LONGEST_SPAN_SEC = 0.2
/** How far a tone of a key is followed, in seconds. */
const FOLLOWED_SEC = 1.05
/** Two tones are heard together where one is softer than the other by no more than this, in dB. */
const COVERED_DB = 18
/** What is softer than the loudest moment by more than this is over, in dB. */
const OVER_DB = 25

/** The power of a tone from moment to moment. */
export type Trace = Float64Array

/** A tone: its frequency, and the partials that are its own. */
export interface Followed {
  readonly hz: number
  readonly own: readonly Partial[]
}

/** How loud a tone is from moment to moment, told by the loudest of its partials that no partial of another is near to. */
export function traceOf(
  { channels, sampleRate }: PlanarAudio,
  { own, hz }: Followed,
  others: readonly Partial[],
  seconds = FOLLOWED_SEC,
): Trace {
  const gapOf = (partial: Partial): number =>
    Math.min(hz, ...others.map((other) => Math.abs(other.hz - partial.hz)))
  const clear = own.filter((partial) => gapOf(partial) >= 2 / SPAN_SEC)
  const best =
    clear.length > 0
      ? clear.reduce((a, b) => (b.power > a.power ? b : a))
      : own.reduce((a, b) => (gapOf(b) > gapOf(a) ? b : a))
  const span = Math.min(LONGEST_SPAN_SEC, Math.max(SPAN_SEC, 2 / gapOf(best)))

  const block = Math.round(MOMENT_SEC * sampleRate)
  const count = Math.floor(Math.min(channels[0].length, seconds * sampleRate) / block)
  const half = Math.round(span / MOMENT_SEC / 2)
  const window = Float64Array.from(
    { length: 2 * half + 1 },
    (_, i) => 0.5 + 0.5 * Math.cos((Math.PI * (i - half)) / (half + 1)),
  )
  const turn = (2 * Math.PI * best.hz) / sampleRate
  const trace = new Float64Array(count)
  for (const channel of channels.slice(0, 2)) {
    const [re, im] = turnedBack(channel, turn, block, count)
    for (let moment = 0; moment < count; moment += 1) {
      let [x, y] = [0, 0]
      const last = Math.min(half, count - 1 - moment)
      for (let away = Math.max(-half, -moment); away <= last; away += 1) {
        x += re[moment + away] * window[away + half]
        y += im[moment + away] * window[away + half]
      }
      trace[moment] += x * x + y * y
    }
  }
  return trace
}

/** A sound with one of its frequencies turned back until it stands still, summed block by block: what does not stand still goes. */
function turnedBack(
  channel: Float32Array,
  turn: number,
  block: number,
  count: number,
): readonly [Float64Array, Float64Array] {
  const [re, im] = [new Float64Array(count), new Float64Array(count)]
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)]
  for (let moment = 0; moment < count; moment += 1) {
    const from = moment * block
    // Begun anew in each block, or its rounding would add up.
    let [c, s] = [Math.cos(turn * from), Math.sin(turn * from)]
    let [x, y] = [0, 0]
    for (let i = from; i < from + block; i += 1) {
      x += channel[i] * c
      y -= channel[i] * s
      const next = c * cos - s * sin
      s = s * cos + c * sin
      c = next
    }
    re[moment] = x
    im[moment] = y
  }
  return [re, im]
}

/** How strong a tone gets. */
export const mostOf = (trace: Trace): number =>
  trace.reduce((most, power) => Math.max(most, power), 0)

/** When a tone is there, in seconds: where it is half as strong as it gets for the first time. */
export function beginOf(trace: Trace): number {
  const most = mostOf(trace)
  return trace.findIndex((power) => 4 * power >= most) * MOMENT_SEC
}

/** For how long two tones are heard together, in seconds. `louder` is how much more power the second gets to than the first. */
export function togetherOf(first: Trace, second: Trace, louder: number): number {
  const [a, b] = [mostOf(first), mostOf(second)]
  let moments = 0
  for (let moment = 0; moment < first.length; moment += 1) {
    const one = first[moment] / a
    const other = (second[moment] / b) * louder
    const [softer, loud] = [Math.min(one, other), Math.max(one, other)]
    const isOver = loud * dB(OVER_DB) < Math.max(1, louder)
    if (!isOver && softer * dB(COVERED_DB) >= loud) moments += 1
  }
  return moments * MOMENT_SEC
}
