// The notes of a recording that stops, as they are in its last moments, and how
// one of them goes on by itself. It goes on at the pitch it had and dies as fast
// as it was dying. A string does so ever slower from there on: it is several
// that do not die at one speed, and the slow ones are what is left in the end.

import { type Channels } from './measures'
import { windowOf } from './partials'

/**
 * Each is read so many times. How loud it is and how fast it dies are means over
 * that: two strings that beat are loud at one moment and gone at the next.
 */
export const TIMES = 16
/** How loud it is where it goes on is read at the last so many of them. */
export const SOON = 8
/** Each dies at least this share as fast as all of them have done since they were struck: two strings that beat slowly can have got louder all the while. */
const SLOWEST = 0.6
/** How often it is worked out how loud a note is that goes on by itself. */
const EVERY_SEC = 0.02

/** One note of a recording that stops, as it was in its last moments. */
export interface Note {
  /** In turns a frame. */
  readonly pitch: number
  /** The power of each side at every moment that it was read at, the last one first. */
  readonly powers: readonly (readonly number[])[]
  /** Where each side is in its turn at the last one. */
  readonly turns: readonly number[]
  /** How fast it dies: it is multiplied by e to the power of so much less for each tick of its clock. */
  readonly dies: number
}

/**
 * How many ticks there are up to a frame of a recording for what dies at one
 * speed by them. For a bar each frame is one. How far down a string is goes by
 * the root of how long it has rung, so that it dies ever slower.
 */
export type Clock = (frame: number) => number
export const clockOf = (evenly: boolean): Clock =>
  evenly ? (frame) => frame : (frame) => Math.sqrt(Math.max(0, frame))

/** The moments that notes are read at, in frames of the recording that stops: the last one, and how far each is from the one before it. */
export interface Moments {
  readonly last: number
  readonly apart: number
}

/** The frames that a note is asked for. */
export interface Stretch {
  readonly from: number
  readonly end: number
}

/**
 * How large one side of a note is at moments that are evenly spread, and where
 * in its turn, seen from one that turns at its pitch and begins to at the last
 * moment it was read at: the two parts of complex numbers.
 */
export interface Course {
  /** The frame of its first moment, and how many there are from each to the next. */
  readonly first: number
  readonly every: number
  readonly re: Float32Array
  readonly im: Float32Array
}

export const sumOf = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0)

/** How fast a note dies that had these powers at these ticks of its clock, the first one first: from the mean of the first half of them to that of the other. */
export function diesBy(powers: readonly number[], ticks: readonly number[]): number {
  const half = powers.length >> 1
  const from = (values: readonly number[]): number[] =>
    [values.slice(0, half), values.slice(-half)].map(sumOf)
  const [[early, late], [first, second]] = [from(powers), from(ticks)]
  return (Math.log(early / late) / 2 / (second - first)) * half
}

/**
 * The notes of these pitches as they are read about some moments, and about the
 * one at which they were `struck`, in stretches of `size` frames. With them comes
 * the slowest that any of them dies.
 */
export function notesOf(
  channels: Channels,
  pitches: readonly number[],
  { struck, last, apart }: Moments & { readonly struck: number },
  size: number,
  clock: Clock,
): { readonly notes: readonly Note[]; readonly slowest: number } {
  const window = windowOf(size)
  const moments = Array.from({ length: TIMES }, (_, n) => last - n * apart)
  const ticks = moments.map(clock).reverse()
  const read = pitches.map((pitch) => {
    const [first, ...heard] = [struck, ...moments].map((moment) =>
      channels.map((channel) => heardAt(channel, moment, pitch, window)),
    )
    const powers = heard.map((sides) => sides.map(powerOf))
    const turns = heard[0].map(([a, b]) => Math.atan2(b, a))
    return { pitch, powers, turns, first: sumOf(first.map(powerOf)) }
  })
  const [was, is] = [
    sumOf(read.map(({ first }) => first)),
    sumOf(read.map(({ powers }) => sumOf(powers.map(sumOf)))) / TIMES,
  ]
  const usual = Math.log(was / is) / 2 / (sumOf(ticks) / TIMES - clock(struck))
  // What never fell stays as loud as it is, and gets no louder.
  const slowest = Math.max(0, SLOWEST * usual)
  const notes = read.map(({ pitch, powers, turns }) => ({
    ...{ pitch, powers, turns },
    dies: Math.max(slowest, diesBy(powers.map(sumOf).reverse(), ticks)),
  }))
  return { notes, slowest }
}

const powerOf = ([a, b]: readonly [number, number]): number => a * a + b * b

/** How large a note is about frame `middle` of a channel, and where in its turn, as the two parts of a complex number. */
function heardAt(
  channel: Float32Array,
  middle: number,
  pitch: number,
  window: Float64Array,
): readonly [number, number] {
  const from = middle - window.length / 2
  const [cos, sin] = [Math.cos(2 * Math.PI * pitch), -Math.sin(2 * Math.PI * pitch)]
  let [re, im, weight] = [0, 0, 0]
  const half = Math.PI * pitch * window.length
  let [a, b] = [Math.cos(half), Math.sin(half)]
  for (let i = 0; i < window.length; i += 1) {
    const value = window[i] * channel[from + i]
    re += value * a
    im += value * b
    weight += window[i]
    const next = a * cos - b * sin
    b = a * sin + b * cos
    a = next
  }
  return [(2 * re) / weight, (2 * im) / weight]
}

/** How each side of a note goes on by itself. */
export function byItself(
  { powers, turns, dies }: Note,
  { last, apart }: Moments,
  { from, end }: Stretch,
  rate: number,
  clock: Clock,
): Course[] {
  const every = EVERY_SEC * rate
  const moments = Math.ceil((end - from) / every) + 1
  const softer = (since: number, frame: number): number =>
    Math.exp(-dies * (clock(frame) - clock(since)))
  const soon = powers.slice(0, SOON)
  return turns.map((turn, side) => {
    const usual = soon.map((sides, n) => sides[side] * softer(last - n * apart, last) ** 2)
    const large = Math.sqrt(sumOf(usual) / soon.length)
    const sizes = Float32Array.from(
      { length: moments },
      (_, j) => large * softer(last, from + j * every),
    )
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)]
    return {
      ...{ first: from, every },
      ...{ re: sizes.map((size) => size * cos), im: sizes.map((size) => size * sin) },
    }
  })
}
