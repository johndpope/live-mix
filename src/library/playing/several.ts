// Several notes at once: how much of every note there is, a few times a second.
//
// What sounds is a sum of notes, and each note a row of partials that get
// weaker as they go up. So the spectrum is laid on a row of semitones, made
// even over its width so that a dark sound and a bright one look alike, and the
// notes are found that add up to it, none of them less than nothing. A partial
// of a low note is then given to that note, and not heard as one of its own.
// Where drums are struck over the notes, what their kicks bring is taken off first.

import { Fft } from '../../core/devices/native/cleanup/fft'
import { type Ground, lengthsOf, lookAt, windowOf } from './ground'
import { decibels } from './kit'
import { hzOf } from './pitches'
import { type Looks, PARTS, type Strike } from './strikes'
import { withoutKicks } from './under-drums'

/** The lowest note that is looked for, and how many. */
export const FROM_NOTE = 24
export const NOTES = 73
/** Time between two looks, and how long each is before it is brought to a power of two of samples. */
export const FRAME_SEC = 0.1
export const WINDOW_SEC = 0.2786
/** Steps to a semitone, and the row of them. */
const STEPS = 3
const OCTAVES_OVER = 3
const ROW = (NOTES + 12 * OCTAVES_OVER) * STEPS
/** Partials of a note, and how much weaker each is than the one under it. */
const PARTIALS = 12
const WEAKER = 0.7
const TURNS = 40
/** How far a soft place is made as loud as a loud one: 0 not at all, 1 wholly. */
const EVEN = 0.7
/** The tone of a kick is under this note. */
const KICK_TO = 46
/** A note's own pitch is not there where it is this far under the partials next to it, as a share of them: 48 dB. */
const NOT_THERE = 0.004

/** How much of every note there is in every look: rows of `NOTES`. */
export interface Several {
  readonly frames: number
  readonly amount: Float32Array
  /** The same, and nothing of a note whose own pitch is not there. */
  readonly pitched: Float32Array
  /** How loud each look is: the root of its power. */
  readonly level: Float32Array
  /** How far all that sounds lies over the keys of a piano, in semitones, -0.5 to 0.5. */
  readonly tuning: number
}

/** How much of every note there is. `drums` are the strokes of the drums over them, where there are any. */
export function severalOf(ground: Ground, drums: readonly Strike[] = []): Several {
  const { rows: all, level, frames } = rowsOf(ground)
  const lows = (KICK_TO - FROM_NOTE) * STEPS
  const rows = withoutKicks(all, ROW, lows, FRAME_SEC, ground.round, drums)
  const tuning = tuningOf(rows)
  const amount = new Float32Array(frames * NOTES)
  const pitched = new Float32Array(frames * NOTES)
  const { from, step, part } = dictionary()
  const row = new Float64Array(ROW)
  const even = new Float64Array(ROW)
  const model = new Float64Array(ROW)
  const shift = tuning * STEPS
  const whole = Math.floor(shift)
  for (let f = 0; f < frames; f += 1) {
    const at = (s: number): number => (s >= 0 && s < ROW ? rows[f * ROW + s] : 0)
    for (let s = 0; s < ROW; s += 1) {
      const low = at(s + whole)
      row[s] = low + (shift - whole) * (at(s + whole + 1) - low)
    }
    evened(row, even)
    const own = amount.subarray(f * NOTES, (f + 1) * NOTES)
    added(even, model, own, from, step, part)
    own.forEach((value, note) => {
      if (!isHollow(row, note)) pitched[f * NOTES + note] = value
    })
  }
  return { frames, amount, pitched, level, tuning }
}

/**
 * Whether a note is only what may be its partials. A few notes whose tones are pure
 * lie as the partials of one do that is an octave under them, and that one is not
 * there. Where a low cut has taken the pitch of a note away, a little of it is left.
 * Where the tone of a kick was taken off, nothing is, and nothing can be said of it.
 */
function isHollow(row: Float64Array, note: number): boolean {
  const near = (partial: number): number => {
    const place = Math.round((note + 12 * Math.log2(partial)) * STEPS) + 1
    return Math.max(row[place - 1], row[place], row[place + 1])
  }
  const own = near(1)
  return own > 0 && own < NOT_THERE * Math.max(near(2), near(3), near(4), near(5))
}

/** The spectrum of every look on a row of semitones, `STEPS` to each of them. */
function rowsOf({ samples, rate, round }: Ground): {
  rows: Float32Array
  level: Float32Array
  frames: number
} {
  const { length, whole } = lengthsOf(WINDOW_SEC, rate)
  const fft = new Fft(whole)
  const re = new Float64Array(whole)
  const im = new Float64Array(whole)
  const window = windowOf(length)
  const frames = Math.max(1, Math.ceil(samples.length / (FRAME_SEC * rate)))
  const rows = new Float32Array(frames * ROW)
  const level = new Float32Array(frames)
  const places = Float64Array.from(
    { length: ROW },
    (_, s) => (hzOf(FROM_NOTE + (s - 1) / STEPS) * whole) / rate,
  )
  const fill = (frame: number, into: Float64Array): void => {
    const middle = Math.round((frame + 0.5) * FRAME_SEC * rate)
    lookAt(samples, middle - (length >> 1), window, round, into)
    into.fill(0, length)
  }
  for (let frame = 0; frame < frames; frame += 2) {
    fill(frame, re)
    fill(frame + 1, im)
    fft.forward(re, im)
    for (let second = 0; second < 2 && frame + second < frames; second += 1) {
      const magnitude = (k: number): number => {
        const other = (whole - k) % whole
        const a = second === 0 ? re[k] + re[other] : im[k] + im[other]
        const b = second === 0 ? im[k] - im[other] : re[other] - re[k]
        return 0.5 * Math.hypot(a, b)
      }
      let power = 0
      for (let s = 0; s < ROW; s += 1) {
        const low = Math.floor(places[s])
        if (low + 1 >= whole / 2) break
        const value = magnitude(low) + (places[s] - low) * (magnitude(low + 1) - magnitude(low))
        rows[(frame + second) * ROW + s] = value
        power += value * value
      }
      level[frame + second] = Math.sqrt(power)
    }
  }
  return { rows, level, frames }
}

/** How far the tones lie over the keys of a piano: where in a semitone most of the row lies. */
function tuningOf(rows: Float32Array): number {
  const sums = new Float64Array(STEPS)
  for (let i = 0; i < rows.length; i += 1) sums[(i % ROW) % STEPS] += rows[i]
  let x = 0
  let y = 0
  // The first step of a row lies a step under its first note.
  sums.forEach((sum, s) => {
    const turn = (2 * Math.PI * (s - 1)) / STEPS
    x += sum * Math.cos(turn)
    y += sum * Math.sin(turn)
  })
  return Math.atan2(y, x) / (2 * Math.PI)
}

/** The partials of every note as places in the row: those of note `n` are from `from[n]` to `from[n + 1]`. */
function dictionary(): { from: Uint32Array; step: Uint16Array; part: Float32Array } {
  const from = new Uint32Array(NOTES + 1)
  const step: number[] = []
  const part: number[] = []
  for (let note = 0; note < NOTES; note += 1) {
    from[note] = step.length
    const sums = new Map<number, number>()
    for (let h = 1; h <= PARTIALS; h += 1) {
      const place = (note + 12 * Math.log2(h)) * STEPS + 1
      for (let s = Math.floor(place) - 1; s <= Math.floor(place) + 2; s += 1) {
        const off = Math.abs(place - s)
        if (off >= 1.8 || s < 0 || s >= ROW) continue
        sums.set(
          s,
          (sums.get(s) ?? 0) + WEAKER ** (h - 1) * (0.5 + 0.5 * Math.cos((Math.PI * off) / 1.8)),
        )
      }
    }
    for (const [s, value] of sums) {
      step.push(s)
      part.push(value)
    }
  }
  from[NOTES] = step.length
  return { from, step: Uint16Array.from(step), part: Float32Array.from(part) }
}

/** A row made as loud in one place as in another: each step beside what lies an octave around it. */
function evened(row: Float64Array, into: Float64Array): void {
  const reach = 9 * STEPS
  let sum = 0
  let squares = 0
  let count = 0
  const add = (s: number, sign: number): void => {
    if (s < 0 || s >= ROW) return
    sum += sign * row[s]
    squares += sign * row[s] * row[s]
    count += sign
  }
  let loudest = 1e-9
  for (const value of row) loudest = Math.max(loudest, value)
  for (let s = 0; s < reach; s += 1) add(s, 1)
  for (let s = 0; s < ROW; s += 1) {
    add(s + reach, 1)
    add(s - reach - 1, -1)
    const mean = sum / count
    const spread = Math.sqrt(Math.max(0, squares / count - mean * mean))
    into[s] = row[s] > mean ? (row[s] - mean) / (spread + 0.01 * loudest) ** EVEN : 0
  }
}

/** The amounts of notes that add up to a row. */
function added(
  row: Float64Array,
  model: Float64Array,
  amount: Float32Array,
  from: Uint32Array,
  step: Uint16Array,
  part: Float32Array,
): void {
  const want = new Float64Array(NOTES)
  for (let note = 0; note < NOTES; note += 1) {
    let sum = 0
    for (let i = from[note]; i < from[note + 1]; i += 1) sum += part[i] * row[step[i]]
    want[note] = sum
    amount[note] = sum
  }
  for (let turn = 0; turn < TURNS; turn += 1) {
    model.fill(1e-9)
    for (let note = 0; note < NOTES; note += 1) {
      if (amount[note] < 1e-9) continue
      for (let i = from[note]; i < from[note + 1]; i += 1) model[step[i]] += part[i] * amount[note]
    }
    for (let note = 0; note < NOTES; note += 1) {
      if (amount[note] < 1e-9) continue
      let sum = 1e-12
      for (let i = from[note]; i < from[note + 1]; i += 1) sum += part[i] * model[step[i]]
      amount[note] *= want[note] / sum
    }
  }
}

/**
 * Where only the drums play, nothing is left between two of their strokes. So the
 * quietest moment is asked of each half of a part, so many looks long, from 164 to
 * 1,760 Hz: a kick and a hat have little there. Where the one is this far under the
 * loudest of these moments, in dB, and the other this far, nobody plays a note. A
 * chord that is let go before the part is over leaves one half of it as it was. So
 * quiet are 1.1 of 100 beats with notes, held against 3,300 of them, and 75 of 100
 * in which only the drums play.
 */
const MOMENT = 4
const MIDDLE = [3, 13] as const
const BETWEEN_DB = 22
const OTHER_HALF_DB = 14

/** The notes under some drums, as nothing in a part between two edges in which only the drums play. */
export function whereNotes(
  several: Several,
  { hops, power }: Looks,
  edges: readonly number[],
): Several {
  const seconds = edges[edges.length - 1]
  const quietest = (from: number, to: number): number => {
    const until = Math.round((to / seconds) * hops) - MOMENT
    let least = Infinity
    for (let look = Math.round((from / seconds) * hops); look <= until; look += 1) {
      let sum = 0
      for (let at = look; at < look + MOMENT; at += 1) {
        for (let of = MIDDLE[0]; of < MIDDLE[1]; of += 1) sum += power[at * PARTS + of]
      }
      least = Math.min(least, sum)
    }
    return decibels(least)
  }
  const halves = edges.slice(1).map((end, part) => {
    const middle = (edges[part] + end) / 2
    const [one, other] = [quietest(edges[part], middle), quietest(middle, end)]
    return { quiet: Math.min(one, other), louder: Math.max(one, other) }
  })
  const boundOf = (which: 'quiet' | 'louder', under: number): number =>
    halves.reduce((most, each) => Math.max(most, each[which]), -Infinity) - under
  const bounds = { quiet: boundOf('quiet', BETWEEN_DB), louder: boundOf('louder', OTHER_HALF_DB) }
  const level = several.level.slice()
  halves.forEach(({ quiet, louder }, part) => {
    if (quiet >= bounds.quiet || louder >= bounds.louder) return
    const [from, to] = [edges[part], edges[part + 1]].map((sec) =>
      Math.round((sec / seconds) * several.frames),
    )
    level.fill(0, from, to)
  })
  return { ...several, level }
}
