// What a recording is for the most part: one note at a time, several at once,
// drums, or nothing that has notes or strokes.
//
// Drums and noise spread over all twelve notes of an octave, where an
// instrument keeps to a few. A line and a row of chords are harder to part, since
// a chord may be broken into its notes and a room holds the notes of a line over
// one another. What parts them is told by no one sign, so several are weighed: how
// many notes begin together, whether the voices go by steps, how little of it has
// no place in a chord, and for how long something else is there than one note and
// what it always brings along.

import { type ChordFound } from './chords'
import { powerOf } from './kit'
import { FROM_NOTE, NOTES, type Several } from './several'
import { type Looks, PARTS, type Strike } from './strikes'

/** The highest note whose strength is asked: what is over it are partials for the most part. */
const HIGHEST_NOTE = 84
/** A look with less than this share of the loudest one says nothing. */
const QUIET = 0.06
/** One note stands out where the second and the third strongest of the twelve have less than this of it together. */
const SPREAD = 1.1
/** The four strongest of the twelve have at least this share of all, or it is noise that leans one way. */
const FOUR = 0.7
/**
 * Notes that are as loud as one another do not stand out of the twelve, but
 * each does beside the keys next to it: this share of all there is.
 */
const IN_PEAKS = 0.82
/**
 * Of a low note that is struck short no look is long enough to see it stand out.
 * But the tone of a drum falls as it dies away, over more of the twelve notes: in
 * none of 292 loops of drums have the four strongest of them this share of all.
 */
const KEEPS = 0.94
/**
 * Notes that are cut off and begin again out of silence step up as widely as drums.
 * But where each stands out and the next is another, the twelve move by more than
 * that: "beside" less "moves" is under this, and 0.36 or more in those loops of drums
 * and in noise.
 */
const MOVES_ON = 0.2
/** It takes so many strokes to say that, since the tone of one drum moves as it dies away. */
const SOME = 3
/** What these speak for notes, as a log of odds: not for certain. */
const LOW_NOTES = 1.5
/** Drums that are tuned keep to a few notes as well, but each of their strokes steps up over this much of the spectrum. */
const WIDE = 0.5
/** A stroke steps up over this share of the spectrum, unless it is a soft one. */
const STRUCK = 0.25
/** A look with less than this share of the loudest one has nothing of its own to say of what goes together. */
const HEARD = 0.05

/**
 * How much of one look stands in peaks. A peak is a key with the two beside it,
 * since a vibrato moves a note onto them, and it counts from the lowest place
 * within two keys on either side.
 */
function peaksOf(row: Float32Array): number {
  const at = (n: number): number => row[n] ?? 0
  let sum = 0
  for (let n = 0; n < NOTES; n += 1) {
    if (at(n) < at(n - 1) || at(n) <= at(n + 1)) continue
    const floor = Math.max(Math.min(at(n - 2), at(n - 1)), Math.min(at(n + 1), at(n + 2)))
    for (let k = n - 1; k <= n + 1; k += 1) sum += Math.max(0, at(k) - floor)
  }
  return sum
}

/** What tells notes from drums and noise: each of these is a mean over the looks, the loud ones more than the others. */
export interface OfNotes {
  /** How much of a look notes account for. */
  readonly total: number
  /** How much of that stands in peaks, and how much in the four strongest of the twelve notes. */
  readonly peaks: number
  readonly four: number
  /** The second and the third strongest of the twelve together, beside the strongest. */
  readonly beside: number
  /** How far the twelve are from what they are on average: the tone of a drum stays where it is. */
  readonly moves: number
  /** How much of it is there in the look before and in the one after as well. */
  readonly stays: number
}

export function ofNotes({ frames, amount, level }: Several, round: boolean): OfNotes {
  let loudest = 0
  for (const value of level) loudest = Math.max(loudest, value)
  const at = (f: number, n: number): number => {
    const where = round ? (f + frames) % frames : f
    return where < 0 || where >= frames ? 0 : amount[where * NOTES + n]
  }
  let weight = 0
  let beside = 0
  let four = 0
  let total = 0
  let peaks = 0
  let stays = 0
  const classes = new Float64Array(12)
  const looks: Float64Array[] = []
  for (let f = 0; f < frames; f += 1) {
    if (!(level[f] > QUIET * loudest)) continue
    const row = amount.subarray(f * NOTES, (f + 1) * NOTES)
    const own = Math.sqrt(level[f])
    classes.fill(0)
    let sum = 1e-9
    for (let n = 0; n < NOTES; n += 1) {
      sum += row[n]
      stays += own * Math.min(at(f - 1, n), row[n], at(f + 1, n))
      if (FROM_NOTE + n <= HIGHEST_NOTE) classes[(FROM_NOTE + n) % 12] += row[n]
    }
    looks.push(classes.map((value) => value / sum))
    const [first, second, third, fourth] = [...classes].sort((a, b) => b - a)
    weight += own
    beside += own * ((second + third) / (first || 1))
    four += (own * (first + second + third + fourth)) / sum
    total += own * sum
    peaks += (own * peaksOf(row)) / sum
  }
  const all = weight || 1
  return {
    total: total / all,
    peaks: peaks / all,
    four: four / all,
    beside: beside / all,
    moves: movesOf(looks),
    stays: stays / all,
  }
}

/** How far each of some looks at the twelve notes is from the mean of them. */
function movesOf(looks: readonly Float64Array[]): number {
  let sum = 0
  for (let n = 0; n < 12; n += 1) {
    const mean = looks.reduce((all, look) => all + look[n], 0) / looks.length
    for (const look of looks) sum += Math.abs(look[n] - mean) / looks.length
  }
  return sum
}

/**
 * What speaks for notes in what has no drums over it, as a log of odds. Else it is
 * drums or noise itself. `areNotes` is whether its strokes are, one by one, by their
 * highs or by their tones.
 */
export function pitchedOf(
  { peaks, four, beside, moves }: OfNotes,
  strikes: readonly Strike[],
  areNotes: boolean,
): number {
  const isNarrow = !wide(strikes)
  if (peaks > IN_PEAKS || (beside < SPREAD && four > FOUR && isNarrow)) return Infinity
  const isMoving = strikes.length >= SOME && beside - moves < MOVES_ON
  return (four > KEEPS && isNarrow) || isMoving || areNotes ? LOW_NOTES : -Infinity
}

/** Noise changes from one moment to the next. Where this much of a look is in those beside it, it may be notes after all. */
const STEADY = 0.5

/**
 * How sure it is that what has neither notes nor strokes that can be told has
 * none. What stays, or keeps to a few notes as a slide does, may have some.
 */
export const nothingSure = ({ four, stays }: OfNotes): number =>
  stays > STEADY || four > FOUR ? 0.5 : 0.9

/**
 * What speaks for notes under drums, as a log of odds. Found by holding 147
 * loops of drums against 322 with a line or chords under them.
 */
export const underDrums = ({ total, peaks, moves, stays }: OfNotes): number =>
  4.8 * total + 14.7 * peaks + 19 * moves + 14.7 * stays - 38.9

/** Whether what is struck steps up over most of the spectrum at once, as drums do and strings do not. */
function wide(strikes: readonly Strike[]): boolean {
  return strikes.reduce((sum, { step }) => sum + step - WIDE, 0) > 0
}

/** The three highest of some values. */
function strongest(values: Float64Array): [number, number, number] {
  let a = 0
  let b = 0
  let c = 0
  for (const value of values) {
    if (value > a) {
      c = b
      b = a
      a = value
    } else if (value > b) {
      c = b
      b = value
    } else if (value > c) c = value
  }
  return [a, b, c]
}

/** What is struck dies away: it has fallen by so many dB before the next stroke, or the end. */
const DIES_DB = 5
/** A stroke is at its loudest this long, and how far it fell is asked of this share of its time, the last. Both in looks. */
const LOUDEST = 10
const LAST = 0.25
/** The looks just before another stroke, or the end, see that too. */
const SEES_NEXT = 2

/**
 * Whether what has no notes has strokes. A noise wavers, so it has some too, but
 * none of them steps up over much of the spectrum, bar the one it begins with,
 * and that does not die away.
 */
export function struck(strikes: readonly Strike[], { hops, power, round }: Looks): boolean {
  const isLoud = ({ step }: Strike): boolean => step >= STRUCK
  const [first, ...later] = strikes
  if (!first) return false
  const mean = (from: number, to: number): number => {
    let sum = 0
    for (let at = from * PARTS; at < to * PARTS; at += 1) sum += power[at]
    return sum / (to - from)
  }
  const to = Math.max(first.look + 2, (later.find(isLoud)?.look ?? hops) - SEES_NEXT)
  const loudest = mean(first.look, Math.min(to, first.look + LOUDEST))
  const last = mean(Math.floor(to - LAST * (to - first.look)), to)
  const own = round || last < loudest * powerOf(-DIES_DB) ? strikes : later
  return own.some(isLoud)
}

/** The signs that tell several notes at once from one at a time. */
export interface Signs {
  /** How strongly a third note of the twelve begins with the first, as a share of it. */
  readonly together: number
  /** How many of the moves from one new note to the next are steps. */
  readonly steps: number
  /** How badly chords account for it. */
  readonly missed: number
  /**
   * How much of the time the lowest and the highest voice are two notes, less the
   * distance between them that is the commonest: a bell has a partial of its own
   * that goes along with each of its notes, and a second voice does not.
   */
  readonly apart: number
  /** How much is neither the strongest note nor what always goes along with it, and stays. */
  readonly strange: number
}

/**
 * One voice brings the same things along wherever it goes: its partials, and
 * what is taken for notes among them. So what lies around the strongest note is
 * averaged over the whole sound, and what is there beyond that is counted: the
 * other notes of a chord, which lie now here and now there. The note before rings
 * on under a new one as well, but not for long, so only what is there for three
 * looks in a row counts.
 */
function strangeOf({ frames, amount, level }: Several): number {
  const width = 2 * NOTES - 1
  const usual = new Float64Array(width)
  const weights = new Float64Array(frames)
  const tops = new Int16Array(frames)
  const sums = new Float64Array(frames)
  let loudest = 0
  for (const value of level) loudest = Math.max(loudest, value)
  let weight = 0
  for (let f = 0; f < frames; f += 1) {
    const row = amount.subarray(f * NOTES, (f + 1) * NOTES)
    let top = 0
    let sum = 0
    for (let n = 0; n < NOTES; n += 1) {
      sum += row[n]
      if (row[n] > row[top]) top = n
    }
    if (!(sum > 0) || level[f] < HEARD * loudest) continue
    tops[f] = top
    sums[f] = sum
    weights[f] = Math.sqrt(level[f])
    weight += weights[f]
    for (let n = 0; n < NOTES; n += 1) usual[n - top + NOTES - 1] += (weights[f] * row[n]) / sum
  }
  const looks = [...weights.keys()].filter((f) => weights[f] > 0)
  const strange = looks.map((f) => {
    let sum = 0
    for (let n = 0; n < NOTES; n += 1) {
      if (Math.abs(n - tops[f]) <= 1) continue
      const around = usual[n - tops[f] + NOTES - 1] / weight
      sum += Math.max(0, amount[f * NOTES + n] / sums[f] - around)
    }
    return sum
  })
  const stays = (i: number): number =>
    Math.min(strange[i], strange[i - 1] ?? Infinity, strange[i + 1] ?? Infinity)
  return looks.reduce((sum, f, i) => sum + weights[f] * stays(i), 0) / (weight || 1)
}

/** Semitones from a note to its partials. */
const PARTIALS = [0, 12, 19, 24, 28, 31, 36] as const
/** What begins is asked over this many looks before it and after it. */
const BEFORE = 2
const AFTER = 1

export function signsOf(
  several: Several,
  round: boolean,
  chords: readonly ChordFound[],
  edges: readonly number[],
  low: Int16Array,
  high: Int16Array,
): Signs {
  const { frames, amount, level } = several
  const strength = new Float32Array(frames * NOTES)
  const classes = new Float32Array(frames * 12)
  let loudest = 0
  for (let f = 0; f < frames; f += 1) {
    for (let n = 0; n < NOTES; n += 1) {
      const value = amount[f * NOTES + n] * level[f]
      strength[f * NOTES + n] = value
      loudest = Math.max(loudest, value)
      if (FROM_NOTE + n <= HIGHEST_NOTE) classes[f * 12 + ((FROM_NOTE + n) % 12)] += value
    }
  }
  const at = (row: Float32Array, width: number, f: number, n: number): number => {
    const where = round ? ((f % frames) + frames) % frames : f
    return where < 0 || where >= frames ? 0 : row[where * width + n]
  }
  let begun = 0
  let third = 0
  let moves = 0
  let steps = 0
  let last = -1
  let weight = 0
  /** For how long the two voices are so many semitones apart. */
  const distances = new Float64Array(2 * NOTES)
  const rise = new Float64Array(12)
  for (let f = 0; f < frames; f += 1) {
    for (let n = 0; n < 12; n += 1) {
      rise[n] = Math.max(0, at(classes, 12, f + AFTER, n) - at(classes, 12, f - BEFORE, n))
    }
    const [risen, , thirdRisen] = strongest(rise)
    if (risen >= 0.05 * loudest) {
      begun += risen
      third += thirdRisen
      let top = 0
      let most = 0
      for (let n = 0; n < NOTES; n += 1) {
        const up = at(strength, NOTES, f + AFTER, n) - at(strength, NOTES, f - BEFORE, n)
        if (up <= most) continue
        most = up
        top = n
      }
      if (last >= 0 && top !== last) {
        moves += 1
        if (Math.abs(top - last) <= 2) steps += 1
      }
      last = top
    }
    if (low[f] < 0) continue
    const own = Math.sqrt(level[f])
    weight += own
    if (high[f] < 0 || high[f] !== (high[f - 1] ?? high[frames - 1])) continue
    const distance = Math.abs(high[f] - low[f])
    if (!(PARTIALS as readonly number[]).includes(distance)) distances[distance] += own
  }
  let commonest = 0
  let apart = 0
  distances.forEach((its, i) => {
    apart += its
    commonest = Math.max(commonest, (distances[i - 1] ?? 0) + its + (distances[i + 1] ?? 0))
  })
  let missed = 0
  let long = 0
  for (const chord of chords) {
    const seconds = edges[chord.to] - edges[chord.from]
    missed += chord.missed * seconds
    long += seconds
  }
  return {
    together: begun > 0 ? third / begun : 0,
    steps: moves > 0 ? steps / moves : 0,
    missed: missed / Math.max(1e-9, long),
    apart: weight > 0 ? (apart - commonest) / weight : 0,
    strange: strangeOf(several),
  }
}

/**
 * What speaks for several notes at once, as a log of odds: over 0 it is chords,
 * under it a line. Found by holding the signs of 399 recordings against what they
 * play: found on one half of them it tells 18 of the other wrongly, most of them
 * lines that ring on. With them, and counted for less, were 580 mixes made to be
 * hard to tell: two lines of which one rests for a part of the time, and a bass
 * with softer chords over it. Of those it tells a third wrongly. Drums add to each
 * of the signs, so what is under `drums` is weighed in its own way, found on 303
 * mixes.
 */
export function severalOdds(
  { together, steps, missed, apart, strange }: Signs,
  drums: boolean,
): number {
  if (drums) return 10 * together - 0.53 * missed + 9.6 * apart + 0.1
  return 10.9 * together - 3.23 * steps - 0.42 * missed + 13.92 * apart + 6.3 * strange - 0.59
}
