// The note of a sound that has one.
//
// Two things have to agree on it. The wave repeats itself after one period of
// the note, and also after two or three, so this alone would take an octave
// too low as gladly. And the peaks of the spectrum are the note's harmonics,
// with few of the harmonics missing between the first and the last, which is
// true of the note alone and holds with the fundamental itself gone.
//
// Every place of the sound is asked about the same candidates, and the note is
// the one that does best over all of them. Whether it is believed is another
// question: a chord has a best candidate too. What tells them apart is whether
// the wave repeats itself at the note in place after place, and whether the
// note's fundamental is there, or else the whole row of its harmonics. A chord
// laid over its root has both, and is told by the harmonics of its other notes.

import { type Heard } from '../types'
import { type Peak, type Place } from './places'

/** The lowest and the highest note looked for, in Hz: a little past the ends of a piano. */
const LOWEST_HZ = 25
const HIGHEST_HZ = 4500
/** Harmonics past this one lie too close together to tell one note's from another's. */
const HARMONICS = 12
/**
 * A peak is the harmonic it is nearest to when it is no further off than this,
 * in cents, or as a share of the note, or in Hz on the lowest notes. The
 * upper partials of a stiff string lie as wide as that.
 */
const NEAR_CENTS = 40
const NEAR_SHARE = 0.15
const NEAR_HZ = 2
/** Below this the ear hears a tone as softer and softer. */
const EAR_HZ = 200
/** Where a candidate is worth less than this, the place does not hold its note. */
const THERE = 0.3
/** The octave over a candidate is the note when the harmonics between carry no more than this. */
const BETWEEN = 0.2
/** Harmonics of one note agree on it to this, as a ratio: 8 cents. The notes of a chord do not. */
const AGREE = 2 ** (8 / 1200)
/** A note less sure than this is none. */
const NONE = 0.4
/**
 * A place holds another note than the sound's where its own best is worth this
 * much and lies a semitone and a half away or more. A drum sags by less.
 */
const ANOTHER = 0.85
const APART = 2 ** (1.5 / 12)
/** With another note in more than this share of it, a sound has several: two places of eight. */
const SEVERAL = 0.2
/** A peak this loud beside the loudest of its place may be the lowest of a note of its own. */
const LOUD = 0.3

/** What one place says of one candidate. */
interface Match {
  /** What share of the peaks are its harmonics, the soft ones counted for more than their level. */
  readonly explained: number
  /** What share of its harmonics are missing between the first that is there and the last. */
  readonly gaps: number
  /** The first harmonic that is there, or 0. */
  readonly first: number
  readonly matched: number
  /** How far apart the notes are that its harmonics would each be of, as a ratio. */
  readonly spread: number
  /** How well the wave repeats itself after the candidate's period, 0 to 1. */
  readonly repeats: number
  /** How loud each harmonic is to the ear. */
  readonly levels: Float64Array
  /** The candidate as its harmonics have it, in Hz, and how much they weigh. */
  readonly tuned: number
  readonly weight: number
}

interface Candidate {
  readonly hz: number
  readonly matches: readonly Match[]
  readonly worth: number
}

/** The power of a peak as the ear weighs it. */
const eared = ({ hz, power }: Peak): number => (power * hz * hz) / (hz * hz + EAR_HZ * EAR_HZ)

/** Which harmonic of the note `hz` a peak is, or 0 when it is none. */
function harmonicOf(hz: number, peak: Peak): number {
  const ratio = peak.hz / hz
  const h = Math.round(ratio)
  const off = Math.abs(ratio - h)
  const near = Math.min(NEAR_SHARE, h * (2 ** (NEAR_CENTS / 1200) - 1))
  return h >= 1 && (off < near || off * hz < NEAR_HZ) ? h : 0
}

/** What speaks for the note `hz` in a place, and what against. */
function matchOf(hz: number, place: Place, rate: number): Match {
  const levels = new Float64Array(HARMONICS + 1)
  let all = 0
  let own = 0
  let tuned = 0
  let weight = 0
  let lowest = Infinity
  let highest = 0
  for (const peak of place.peaks) {
    if (peak.hz / hz > HARMONICS + 0.5) break
    const level = Math.sqrt(eared(peak))
    // The square root once more: a partial 40 dB down still counts for a tenth.
    const heft = Math.sqrt(level)
    all += heft
    const h = harmonicOf(hz, peak)
    if (h > 0) {
      own += heft
      levels[h] = Math.max(levels[h], level)
      tuned += ((level / h) * peak.hz) / h
      weight += level / h
      lowest = Math.min(lowest, peak.hz / h)
      highest = Math.max(highest, peak.hz / h)
    }
  }
  let first = 0
  let last = 0
  let matched = 0
  for (let h = 1; h <= HARMONICS; h += 1) {
    if (levels[h] === 0) continue
    if (first === 0) first = h
    last = h
    matched += 1
  }
  return {
    explained: all > 0 ? own / all : 0,
    gaps: matched > 0 ? 1 - matched / (last - first + 1) : 1,
    first,
    matched,
    spread: highest / lowest,
    repeats: repeatsAfter(place.repeats, rate / hz),
    levels,
    tuned: weight > 0 ? tuned / weight : hz,
    weight,
  }
}

/**
 * How well the wave repeats itself within a percent of a period, read between
 * the samples. Only what rises out of a dip counts: any slow wave is like
 * itself a moment later.
 */
function repeatsAfter(repeats: Float64Array, period: number): number {
  const reach = Math.max(1, Math.round(period * 0.01))
  const middle = Math.round(period)
  if (middle - reach < 1 || middle + reach + 1 >= repeats.length) return 0
  let best = middle - reach
  for (let k = best + 1; k <= middle + reach; k += 1) if (repeats[k] > repeats[best]) best = k
  const a = repeats[best - 1]
  const b = repeats[best]
  const c = repeats[best + 1]
  const bend = a - 2 * b + c
  const top = a <= b && c <= b && bend < 0 ? b - ((a - c) * (a - c)) / (8 * bend) : b
  let dip = 1
  for (let k = 0; k < best && dip > 0; k += 1) if (repeats[k] < dip) dip = repeats[k]
  return Math.max(0, Math.min(1, top) - Math.max(0, dip))
}

/** How well a place takes a candidate for its note, 0 to 1: half by its peaks, half by its wave. */
function worthOf({ explained, gaps, first, matched, spread, repeats }: Match): number {
  if (first === 0) return 0
  // With the fundamental gone, only a run of harmonics with hardly a gap speaks for a note.
  if (first > 1 && (matched < 3 || gaps > 0.25)) return 0
  // A major chord of pure tones lies on the fourth, fifth and sixth harmonic of a note two octaves
  // under it, but as a keyboard is tuned only nearly.
  if (first > 2 && spread > AGREE) return 0
  return 0.5 * Math.max(0, explained - 0.35 * gaps - 0.05 * (first - 1)) + 0.5 * repeats
}

/**
 * Whether a place holds another note over the note `hz`: a loud peak that is
 * none of its harmonics and has two harmonics of its own. A bell has loud peaks
 * of that kind too, but hardly ever the harmonics over them.
 */
function holdsOver(hz: number, { peaks }: Place): boolean {
  const loudest = peaks.reduce((most, peak) => Math.max(most, eared(peak)), 0)
  return peaks.some((peak) => {
    if (peak.hz < APART * hz || eared(peak) < LOUD * LOUD * loudest) return false
    if (harmonicOf(hz, peak) > 0) return false
    const own = [2, 3, 4, 5, 6].filter((h) =>
      peaks.some((other) => Math.max(other.hz / (h * peak.hz), (h * peak.hz) / other.hz) < AGREE),
    )
    return own.length >= 2
  })
}

/** The periods after which a place repeats itself best, as frequencies. */
function periodsOf({ repeats }: Place, rate: number): number[] {
  const found: { hz: number; value: number }[] = []
  let k = 1
  while (k < repeats.length && repeats[k] > 0) k += 1
  const longest = Math.min(repeats.length - 2, Math.ceil(rate / LOWEST_HZ))
  for (k = Math.max(k, Math.floor(rate / HIGHEST_HZ)); k <= longest; k += 1) {
    const b = repeats[k]
    if (b < THERE || b < repeats[k - 1] || b <= repeats[k + 1]) continue
    const a = repeats[k - 1]
    const c = repeats[k + 1]
    found.push({ hz: rate / (k + (0.5 * (a - c)) / (a - 2 * b + c)), value: b })
  }
  const best = found.reduce((most, { value }) => Math.max(most, value), 0)
  return found
    .filter(({ value }) => value > 0.8 * best)
    .slice(0, 4)
    .map(({ hz }) => hz)
}

/** The strongest peaks of a place, and what each of them could be a harmonic of. */
function rootsOf({ peaks }: Place): number[] {
  const strongest = [...peaks].sort((a, b) => eared(b) - eared(a)).slice(0, 6)
  return strongest.flatMap(({ hz }) => [hz, hz / 2, hz / 3, hz / 4, hz / 5])
}

/** Every note worth asking about, an eighth of a semitone apart or more. */
function candidatesOf(places: readonly Place[], rate: number): number[] {
  const all = places
    .flatMap((place) => [...periodsOf(place, rate), ...rootsOf(place)])
    .filter((hz) => hz >= LOWEST_HZ && hz <= HIGHEST_HZ)
    .sort((a, b) => a - b)
  const apart: number[] = []
  for (const hz of all) {
    if (apart.length === 0 || hz / apart[apart.length - 1] > 2 ** (1 / 96)) apart.push(hz)
  }
  return apart
}

/**
 * The note of a sound, as a MIDI number with its fraction, or null when it has
 * none or has several.
 */
export function pitchOf(places: readonly Place[], rate: number): Heard<number> | null {
  // A soft place counts for less, but not for as little as its level.
  const weights = places.map(({ power }) => Math.sqrt(Math.sqrt(power)))
  const total = weights.reduce((sum, weight) => sum + weight, 0)
  const meanOf = (
    matches: readonly Match[],
    figure: (match: Match, place: number) => number,
  ): number => matches.reduce((sum, match, i) => sum + weights[i] * figure(match, i), 0) / total
  const judged = (hz: number): Candidate => {
    const matches = places.map((place) => matchOf(hz, place, rate))
    return { hz, matches, worth: meanOf(matches, worthOf) }
  }

  // Fitted to a thousand rendered notes, chords, lines and drum loops, so that it says how often
  // a sound with these two figures has the one note that was heard.
  const singleOf = ({ matches }: Candidate): number => {
    const repeats = meanOf(matches, (match) => match.repeats)
    const fundamental = meanOf(matches, ({ levels }) => levels[1] / (Math.max(...levels) || 1))
    const gaps = meanOf(matches, (match) => match.gaps)
    const founded = Math.max(Math.min(1, fundamental / 0.3), 1 - 20 * gaps)
    return 1 / (1 + Math.exp(8.1 - 7 * repeats - 3.4 * founded))
  }

  let best: Candidate | undefined
  const own = places.map(() => ({ hz: 0, worth: 0 }))
  for (const hz of candidatesOf(places, rate)) {
    const candidate = judged(hz)
    candidate.matches.forEach((match, i) => {
      const worth = worthOf(match)
      if (worth > own[i].worth) own[i] = { hz, worth }
    })
    if (!best || candidate.worth > best.worth) best = candidate
  }
  // Over the highest note there is, no place takes any of them for its own, and one is as bad as another.
  if (!best || best.worth === 0) return null
  let draw = 0
  for (;;) {
    const share = shareBetween(best, weights)
    draw = Math.max(draw, 1 - Math.abs(share / BETWEEN - 1))
    if (share >= BETWEEN || 2 * best.hz > HIGHEST_HZ) break
    const octave = judged(2 * best.hz)
    if (singleOf(octave) < NONE) {
      // Pipes in octaves have next to nothing between them, and still only the lowest has a period
      // that all of them repeat after.
      draw = 1
      break
    }
    best = octave
  }

  const single = singleOf(best)
  if (single < NONE) return null
  const note = best.hz
  const elsewhere = meanOf(best.matches, (match, i) => {
    const { hz, worth } = own[i]
    const apart = Math.max(hz / note, note / hz) > APART
    return apart && worth > ANOTHER && worthOf(match) < THERE ? 1 : 0
  })
  const over = meanOf(best.matches, (_, i) => (holdsOver(note, places[i]) ? 1 : 0))
  if (elsewhere > SEVERAL || over > 0.5) return null
  // Where the octave was nearly a draw, the note is as likely the other one.
  return { value: 69 + 12 * Math.log2(tunedHz(best, weights) / 440), sure: single * (1 - draw / 2) }
}

/** How much of a candidate's level lies in the harmonics that the octave over it has not. */
function shareBetween({ matches }: Candidate, weights: readonly number[]): number {
  let odd = 0
  let all = 0
  matches.forEach((match, i) => {
    if (worthOf(match) < THERE) return
    for (let h = 1; h <= HARMONICS; h += 1) {
      all += weights[i] * match.levels[h]
      if (h % 2 === 1) odd += weights[i] * match.levels[h]
    }
  })
  return all > 0 ? odd / all : 1
}

/** The note as its harmonics have it, over the places that hold it. */
function tunedHz({ hz, matches }: Candidate, weights: readonly number[]): number {
  let sum = 0
  let total = 0
  matches.forEach((match, i) => {
    if (worthOf(match) < THERE || match.weight === 0) return
    sum += weights[i] * Math.log2(match.tuned / hz)
    total += weights[i]
  })
  return total > 0 ? hz * 2 ** (sum / total) : hz
}
