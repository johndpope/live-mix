// What was read of a recording put right. Two readings of one tone become one,
// and one that moves on to another note becomes two. A bell is set on its own
// line, an overtone is put down to the tone it is of, and a tone that is read
// in two octaves is read in the one it stands on.

import { type Candidate } from './tones-candidates'
import { maxOf, mean, middle, NOTHING, PARTIAL, quantile, toEven } from './tones-figures'
import { cellNear, FINE, type Grid } from './tones-lines'

/** Where one tone may sound, frame by frame, and the marks that later steps need. */
export interface Reading {
  frames: Int32Array
  /** Its note in each frame, how loud it is as a power, and how strong beside the strongest there. */
  notes: Float64Array
  power: Float64Array
  beside: Float64Array
  /** Where two readings were joined into one: how far apart they lay. */
  two: Float64Array
  note: number
  /** How far its pitch swings. */
  wide: number
  /** How loud its first partial is in each frame, as a power. */
  first: Float64Array
  /** Of a note that was given: its key, where the part's own place says that it sounds, the frame it was struck in where that is before the first one, and those it is let go and damped in. */
  readonly key?: number
  readonly want?: number
  readonly since?: number
  readonly down?: number
  readonly damped?: number
  /** It sounds with the key, and is not it. */
  readonly isAdded?: boolean
}

/** Two readings no further apart than this at the same time are one tone, in half steps. */
const ONE = 0.65
/** So are the two ends of a wide vibrato, up to this far apart, where one does not stand still and lines lie between them this often. */
const VIBRATO = { apart: 1.3, swings: 0.3, between: 0.42 } as const
/** A reading that goes this far from its pitch and stays there is two tones. */
const MOVES = 0.6
/** Over how many frames before and after a place that is asked. */
const BESIDE = [6, 14] as const

// --- One reading --------------------------------------------------------------------

const middleOf = (notes: ArrayLike<number>, power: ArrayLike<number>): number => {
  let sum = 0
  let all = 0
  for (let i = 0; i < notes.length; i += 1) {
    const weight = power[i] + 1e-30
    sum += weight * notes[i]
    all += weight
  }
  return sum / all
}

/** How far a pitch swings: from its tenth to its ninetieth hundredth, without how it comes in and goes. */
export function swingOf(notes: Float64Array): number {
  const [from, to] = notes.length > 8 ? [2, notes.length - 1] : [0, notes.length]
  return quantile(notes, 90, from, to) - quantile(notes, 10, from, to)
}

/** How far apart the two lay that a reading was joined of, where that is a good part of it. */
export function apartIn(two: Float64Array): number {
  const some = two.filter((apart) => apart > 0)
  return some.length > 0 && some.length >= 0.3 * two.length ? middle(some) : 0
}

/** A row that is known at some places, read at others. Its ends go on. */
function readAt(
  at: ArrayLike<number>,
  value: ArrayLike<number>,
  asked: ArrayLike<number>,
): Float64Array {
  const last = at.length - 1
  let i = 0
  return Float64Array.from({ length: asked.length }, (_, x) => {
    const place = asked[x]
    if (place <= at[0]) return value[0]
    if (place >= at[last]) return value[last]
    while (at[i + 1] < place) i += 1
    return value[i] + ((place - at[i]) / (at[i + 1] - at[i])) * (value[i + 1] - value[i])
  })
}

const lastOf = ({ frames }: Reading): number => frames[frames.length - 1]

/** So many frames from one on: none for a note that is over before the first. */
export function framesFrom(from: number, count: number): Int32Array {
  const frames = new Int32Array(Math.max(0, count))
  for (let i = 0; i < count; i += 1) frames[i] = from + i
  return frames
}

/** The power of all lines within `reach` half steps of a note in one frame. */
export function powerNear(grid: Grid, frame: number, note: number, reach: number): number {
  const wide = Math.ceil(reach * FINE)
  const at = cellNear(note, toEven)
  return grid.powerIn(frame, at - wide, at + wide)
}

// --- Two of one tone ----------------------------------------------------------------

/** Where a reading lies on the whole between two frames. NaN where it is not there. */
function noteIn({ frames, notes, power }: Reading, from: number, to: number): number {
  let sum = 0
  let all = 0
  for (let i = 0; i < frames.length; i += 1) {
    if (frames[i] < from || frames[i] > to) continue
    sum += power[i] * notes[i]
    all += power[i]
  }
  return all > 0 ? sum / all : NaN
}

/**
 * How often a line lies in the middle between two readings, on their first
 * four partials: often between the two ends of a vibrato, and hardly ever
 * between two tones.
 */
function oftenBetween(grid: Grid, one: Reading, other: Reading, from: number, to: number): number {
  const frames = framesFrom(from, Math.min(to, grid.frames) - from + 1)
  const [low, high] = [one, other].map((each) => readAt(each.frames, each.notes, frames))
  const shares: number[] = []
  for (let h = 0; h < 4; h += 1) {
    const levelAt = (frame: number, note: number, reach: number): number => {
      const x = grid.nearest(frame, note + PARTIAL[h], reach)
      return x < 0 ? -Infinity : grid.level[x]
    }
    let there = 0
    let between = 0
    frames.forEach((frame, i) => {
      const ends = Math.max(levelAt(frame, low[i], 0.3), levelAt(frame, high[i], 0.3))
      if (ends === -Infinity) return
      there += 1
      if (levelAt(frame, (low[i] + high[i]) / 2, 0.2) > ends - 15) between += 1
    })
    if (there > 0.5 * frames.length) shares.push(between / there)
  }
  return shares.length > 0 ? mean(shares) : 0
}

/** Makes one reading of two that were `apart` between two frames. Where that is far, each counts by the root of its power. */
function join(into: Reading, other: Reading, from: number, to: number, apart: number): void {
  const far = apart > ONE
  const first = Math.min(into.frames[0], other.frames[0])
  const long = Math.max(lastOf(into), lastOf(other)) - first + 1
  const there = new Uint8Array(long)
  const [power, notes, weights, beside, two] = Array.from(
    { length: 5 },
    () => new Float64Array(long),
  )
  for (const one of [into, other]) {
    one.frames.forEach((frame, i) => {
      const x = frame - first
      const weight = far ? Math.sqrt(one.power[i]) : one.power[i]
      there[x] = 1
      power[x] += one.power[i]
      weights[x] += weight
      notes[x] += weight * one.notes[i]
      beside[x] = Math.max(beside[x], one.beside[i])
      two[x] = Math.max(two[x], one.two[i])
    })
  }
  const at = framesFrom(0, long).filter((x) => there[x] === 1)
  const isBoth = (x: number): boolean => far && x + first >= from && x + first <= to
  into.frames = at.map((x) => x + first)
  into.notes = Float64Array.from(at, (x) => notes[x] / Math.max(weights[x], 1e-30))
  into.power = Float64Array.from(at, (x) => power[x])
  into.beside = Float64Array.from(at, (x) => beside[x])
  into.two = Float64Array.from(at, (x) => (isBoth(x) ? Math.max(two[x], apart) : two[x]))
  into.wide = Math.max(into.wide, other.wide)
  into.note = middleOf(into.notes, into.power)
}

/** Whether two readings are of one tone: between which frames, and how far apart they lie there. */
function together(
  one: Reading,
  other: Reading,
  grid: Grid,
): { from: number; to: number; apart: number } | undefined {
  if (Math.abs(one.note - other.note) > 1.6) return undefined
  const from = Math.max(one.frames[0], other.frames[0])
  const to = Math.min(lastOf(one), lastOf(other))
  if (to - from < 2) return undefined
  const apart = Math.abs(noteIn(one, from, to) - noteIn(other, from, to))
  if (apart <= ONE) return { from, to, apart }
  if (!(apart <= VIBRATO.apart)) return undefined
  const shorter = Math.min(lastOf(one) - one.frames[0], lastOf(other) - other.frames[0])
  const both = to - from + 1 >= 0.5 * shorter + 1
  const restless =
    Math.max(one.wide, other.wide) >= VIBRATO.swings &&
    Math.min(one.frames.length, other.frames.length) > 4
  if (!both || !restless) return undefined
  return oftenBetween(grid, one, other, from, to) >= VIBRATO.between
    ? { from, to, apart }
    : undefined
}

/** The readings with those of one tone made into one, the loudest first. */
export function joined(readings: readonly Reading[], grid: Grid): Reading[] {
  const loud = new Map(readings.map((one) => [one, one.power.reduce((a, b) => a + b, 0)]))
  const order = [...readings].sort((a, b) => (loud.get(b) ?? 0) - (loud.get(a) ?? 0))
  const out: Reading[] = []
  for (const one of order) {
    one.wide = swingOf(one.notes)
    const isOne = out.some((into) => {
      const both = together(into, one, grid)
      if (both) join(into, one, both.from, both.to, both.apart)
      return both !== undefined
    })
    if (!isOne) out.push(one)
  }
  return out
}

// --- One that is two ----------------------------------------------------------------

/** A reading cut where it leaves its pitch for another and stays there, at the steepest place. */
function parted(one: Reading): Reading[] {
  const { notes } = one
  const cuts = [0, ...movesOf(notes), notes.length]
  return cuts.slice(1).flatMap((to, i) => {
    const from = cuts[i]
    if (to - from < 3) return []
    const [frames, own] = [one.frames.slice(from, to), notes.slice(from, to)]
    const [power, beside, two] = [one.power, one.beside, one.two].map((row) => row.slice(from, to))
    return [{ ...one, frames, notes: own, power, beside, two, note: middleOf(own, power) }]
  })
}

/** The places at which a pitch goes from one note to another. */
function movesOf(notes: Float64Array): number[] {
  const count = notes.length
  if (count < 8) return []
  const moved = new Float64Array(count)
  for (let i = 3; i < count - 3; i += 1) {
    for (const wide of BESIDE) {
      const after = middle(notes, i, Math.min(count, i + wide))
      moved[i] = Math.max(moved[i], Math.abs(after - middle(notes, Math.max(0, i - wide), i)))
    }
  }
  const at = (i: number): number => notes[Math.max(0, Math.min(count - 1, i))]
  const smooth = notes.map((_, i) => (at(i - 2) + at(i - 1) + at(i) + at(i + 1) + at(i + 2)) / 5)
  const steep = (i: number): number => {
    if (i === 0) return Math.abs(smooth[1] - smooth[0])
    if (i === count - 1) return Math.abs(smooth[count - 1] - smooth[count - 2])
    return Math.abs((smooth[i + 1] - smooth[i - 1]) / 2)
  }
  const cuts: number[] = []
  for (let i = 0; i < count; i += 1) {
    if (!(moved[i] > MOVES)) continue
    let best = i
    while (i < count && moved[i] > MOVES) {
      if (steep(i) > steep(best)) best = i
      i += 1
    }
    cuts.push(best)
    i -= 1
  }
  return cuts
}

// --- At its own height --------------------------------------------------------------

/** Fills the holes of a reading, and asks how loud its first partial is. */
function fill(one: Reading, grid: Grid): void {
  const from = one.frames[0]
  const frames = framesFrom(from, Math.min(lastOf(one) + 1, grid.frames + 1) - from)
  if (frames.length !== one.frames.length) {
    const [notes, power, beside, two] = [one.notes, one.power, one.beside, one.two].map((row) =>
      readAt(one.frames, row, frames),
    )
    Object.assign(one, { frames, notes, power, beside, two })
  }
  one.wide = Math.max(swingOf(one.notes), apartIn(one.two))
  one.first = Float64Array.from(one.frames, (frame, i) =>
    powerNear(grid, frame, one.notes[i], 0.35),
  )
}

/** What a bell and a bar of metal are told by: fewer than so many of their overtones agree with them to so much. */
const AGREE = { overtones: 2, by: 0.12 } as const

/**
 * Sets a tone whose overtones do not agree with it on its first partial, where
 * that is no more than 20 dB softer than its loudest.
 */
function setOnFirst(one: Reading, grid: Grid): void {
  if (one.note < 50) return
  const beside = new Float64Array(6).fill(NaN)
  const level = new Float64Array(6).fill(NOTHING)
  for (let h = 0; h < 6; h += 1) {
    const found: number[] = []
    const levels: number[] = []
    one.frames.forEach((frame, i) => {
      const x = grid.nearest(frame, one.notes[i] + PARTIAL[h], h === 0 ? 0.6 : 0.4)
      if (x < 0) return
      found.push(grid.note[x] - PARTIAL[h] - one.notes[i])
      levels.push(grid.level[x])
    })
    if (found.length < 0.5 * one.frames.length) continue
    beside[h] = middle(found)
    level[h] = middle(levels)
  }
  const loudest = maxOf(level)
  let agree = 0
  for (let h = 1; h < 6; h += 1) {
    if (Math.abs(beside[h]) <= AGREE.by && level[h] > loudest - 25) agree += 1
  }
  if (agree >= AGREE.overtones || level[0] < loudest - 20) return
  if (!(Math.abs(beside[0]) > AGREE.by)) return
  one.notes = one.notes.map((note) => note + beside[0])
  one.note += beside[0]
}

/** What share of the partials of a lower tone has to be there, by how many times lower it is: the fewer it would add, the more. */
const SHARE: Readonly<Record<number, number>> = { 2: 0.8, 3: 0.8, 4: 0.7 }
/** The same of any other, and how far under the loudest line of the reading they lie on average at most, in dB. No chord has a tone 7 or 11 times lower. */
const SHARE_USUAL = 0.6
const UNDER = 16
const IN_NO_CHORD = [7, 11]

/**
 * Puts a strong overtone down to its tone. The tone itself can be so weak that
 * the overtone is read as one (a bassoon, a full organ), but then the other
 * partials that the lower tone would have are there as well.
 */
function putDown(one: Reading, grid: Grid): boolean {
  if (one.frames.length < 6) return false
  const skip = one.frames.length > 8 ? 2 : 0
  const count = one.frames.length - skip
  /** How loud a line is that lies so far over the reading, in the middle. Nothing where it is hardly ever there. */
  const levelOf = (over: number, reach: number): number | undefined => {
    const levels: number[] = []
    for (let i = skip; i < one.frames.length; i += 1) {
      const x = grid.nearest(one.frames[i], one.notes[i] + over, reach)
      if (x >= 0) levels.push(grid.level[x])
    }
    return levels.length >= 0.5 * count ? middle(levels) : undefined
  }
  let loudest = NOTHING
  for (let h = 0; h < 6; h += 1) loudest = Math.max(loudest, levelOf(PARTIAL[h], 0.35) ?? NOTHING)
  for (let times = 12; times > 1; times -= 1) {
    const down = PARTIAL[times - 1]
    const low = one.note - down
    if (low < 26) continue
    const others: number[] = []
    for (let k = 1; k <= 12; k += 1)
      if (k % times !== 0 && low + PARTIAL[k - 1] < 104) others.push(k)
    if (others.length < 4) continue
    const need = (SHARE[times] ?? SHARE_USUAL) * others.length
    let there = 0
    let sum = 0
    let left = others.length
    for (const k of others) {
      const level = (levelOf(PARTIAL[k - 1] - down, 0.13 + 0.002 * k) ?? -Infinity) - loudest
      if (level > -48) there += 1
      sum += level > -48 ? level : -60
      left -= 1
      if (there + left < need) break
    }
    if (there + left < need || !(there > need)) continue
    if (!IN_NO_CHORD.includes(times) && !(sum / others.length > -UNDER)) continue
    one.notes = one.notes.map((note) => note - down)
    one.note -= down
    return true
  }
  return false
}

/**
 * Takes a reading one or two octaves over another for that one, where the
 * lower has a first partial of its own in six of ten frames, and that is not
 * 30 dB softer than the first of the upper.
 */
function octavesJoined(readings: Reading[]): Reading[] {
  readings.sort((a, b) => a.note - b.note)
  const gone = new Set<number>()
  readings.forEach((high, i) => {
    for (let j = 0; j < i && !gone.has(i); j += 1) {
      const low = readings[j]
      const apart = high.note - low.note
      if (gone.has(j) || Math.min(Math.abs(apart - 12), Math.abs(apart - 24)) >= 0.35) continue
      const from = Math.max(high.frames[0], low.frames[0])
      const count = Math.min(lastOf(high), lastOf(low)) + 1 - from
      if (count < 0.6 * high.frames.length) continue
      const [x, y] = [from - low.frames[0], from - high.frames[0]]
      const own = low.first.subarray(x, x + count)
      if (own.reduce((sum, power) => sum + (power > 0 ? 1 : 0), 0) < 0.6 * own.length) continue
      if (!(middle(own) > 1e-3 * middle(high.first, y, y + count))) continue
      for (let k = 0; k < count; k += 1) {
        low.power[x + k] += high.power[y + k]
        low.beside[x + k] = Math.max(low.beside[x + k], high.beside[y + k])
      }
      gone.add(i)
    }
  })
  return readings.filter((_, i) => !gone.has(i))
}

/** The candidates of a recording put right. */
export function settled(candidates: readonly Candidate[], grid: Grid): Reading[] {
  const read = candidates.map(({ frames, note, power, beside }): Reading => {
    const [notes, powers] = [note, power].map((row) => Float64Array.from(row))
    return {
      ...{ frames, notes, power: powers, beside: Float64Array.from(beside) },
      ...{ two: new Float64Array(frames.length), first: new Float64Array(0) },
      ...{ note: middleOf(notes, powers), wide: 0 },
    }
  })
  let readings = joined(joined(read, grid), grid).flatMap(parted)
  for (const one of readings) fill(one, grid)
  for (const one of readings) setOnFirst(one, grid)
  // Each of them is asked, so no `some`.
  if (readings.filter((one) => putDown(one, grid)).length > 0) {
    readings = joined(readings, grid).flatMap(parted)
    for (const one of readings) fill(one, grid)
  }
  return octavesJoined(readings)
}
