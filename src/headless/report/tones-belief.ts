// Which of the tones that were read are believed. One has to have partials of
// its own, to be loud beside its part, and to stand still or swing about one
// pitch, and it must not be what another leaves: an overtone of that, or the
// room of the one before. A bell has partials that are no multiples of its
// note, so it is judged by itself.

import { maxOf, middle, PARTIAL, quantile } from './tones-figures'
import { type Tone } from './tones-built'

/** A tone has partials of its own in this much of its frames. */
const MOSTLY = 0.5
/** What goes on from another tone has to rise by this over it to be a new one, in dB. */
const RISES = 4
/** One that swings by less than this has a pitch, in half steps. */
const STEADY = 0.35
/** Noise is louder than its loudest line by more than this, in dB. */
const NOISE = 8
/** So is a bright tone, but all its partials say one pitch, to so much of a half step. The lines of noise do not. */
const AGREED = 0.02
/** A tone softer than the loudest of its part by more than this is not told, in dB. */
const SOFTEST = 14
/** The shortest tone, in frames. */
const SHORTEST = 6

const framesOf = ({ from, to }: Tone): number => to - from
const ownPartials = ({ share }: Tone): number =>
  share.subarray(0, 6).filter((s) => s > MOSTLY).length
const isNoise = ({ broad, disagrees }: Tone): boolean => broad > NOISE && !(disagrees < AGREED)
/** Whether it goes on from another tone at its place. */
const isLeft = ({ before, rises }: Tone): boolean => before !== null && rises < RISES

// --- A tone by itself ---------------------------------------------------------------

/** Whether a tone that nobody wrote is believed, `loudest` the level of the loudest of its part. */
function isBelieved(one: Tone, loudest: number): boolean {
  const { share, partials, borneOut, disagrees, beside, wide, under, note } = one
  if (framesOf(one) < SHORTEST || one.loudest < loudest - SOFTEST || isNoise(one)) return false
  const hasFirst = share[0] > MOSTLY
  // Its first partial would do by itself: a sine that is long and loud, no overtone, and nothing that is left over.
  const isAlone = under.share < 0.3 && one.broad < 3 && beside >= 0.5 && wide < STEADY
  if (hasFirst && framesOf(one) >= 12 && one.loudest >= loudest - 8 && isAlone && !isLeft(one)) {
    return true
  }
  const own = ownPartials(one)
  if (own < 2) return false
  const levels = partials.map((level) => (Number.isNaN(level) ? -300 : level))
  const isEven = borneOut >= 5 && middle(levels, 1, 8) >= maxOf(levels) - 10
  if (!isEven && !hasFirst) return false
  // The lower, the easier it is made of the partials of others.
  if ((note < 45 && beside < 0.6) || (note < 50 && beside < 0.4) || beside < 0.3) return false
  const isClear = wide >= 0.65 || (borneOut >= 3 && beside >= 0.5)
  if (disagrees >= (isClear ? 0.08 : 0.045)) return false
  if (!(share[1] > MOSTLY) && !(share[2] > MOSTLY) && one.loudest < loudest - 6) return false
  if (under.share > 0.6 && under.level > -25) return false
  return wide < STEADY || own >= 4
}

/** The overtones that are no octave of their tone. At these no key lies, so a tone there is one. At the others a tone may be played. */
const NO_OCTAVE = [3, 5, 6, 7, 9, 10, 11, 12]
const NO_KEY = [5, 7, 10, 11]

/**
 * Leaves out what is exactly at an odd overtone of a lower tone that sounds
 * with it, or that ended just before and rings on in the room. What may as
 * well be played there is marked with the number of the overtone.
 */
function withoutEchoes(tones: readonly Tone[]): { tone: Tone; echo: number }[] {
  return tones.flatMap((tone) => {
    let echo = 0
    for (const low of tones) {
      if (low === tone || low.note >= tone.note || low.borneOut < 2) continue
      const both = Math.min(low.to, tone.to) - Math.max(low.from, tone.from)
      const isWhole = both >= 0.6 * framesOf(tone)
      if (!isWhole && !(low.from <= tone.from && tone.from <= low.to + 8)) continue
      const near = 0.06 + (Math.max(tone.wide, low.wide) >= STEADY ? 0.08 : 0)
      const isAfter =
        tone.before !== null && Math.abs(tone.before - low.note) < 0.6 && tone.rises < RISES
      for (const times of NO_OCTAVE) {
        if (Math.abs(tone.note - low.note - PARTIAL[times - 1]) >= near) continue
        if (isWhole || NO_KEY.includes(times) || isAfter) echo = times
      }
    }
    return NO_KEY.includes(echo) ? [] : [{ tone, echo }]
  })
}

// --- Bells --------------------------------------------------------------------------

/** So much of a bell stands alone, where it is heard by ear and where its notes are known. */
const BELL = { byEar: 0.3, given: 0.5 } as const

/**
 * How much of what is loud in a part stands alone: no overtone bears it out,
 * it is no multiple of another tone that sounds with it, and none is one of it.
 */
function aloneIn(tones: readonly Tone[], long: (one: Tone) => number, loudest: number): number {
  const loud = tones.filter(
    (one) => one.loudest > loudest - 12 && long(one) >= 8 && one.beside >= 0.3 && !isNoise(one),
  )
  let alone = 0
  let all = 0
  for (const one of loud) {
    all += long(one)
    if (one.borneOut > 0) continue
    const isKin = loud.some((other) => {
      const both = Math.min(other.to, one.to) - Math.max(other.from, one.from)
      if (other === one || both < 0.4 * Math.min(long(one), long(other))) return false
      const apart = Math.abs(one.note - other.note)
      return PARTIAL.subarray(1, 9).some((over) => Math.abs(over - apart) < 0.1)
    })
    if (!isKin) alone += long(one)
  }
  return all > 0 ? alone / all : 0
}

/** The tone that another goes on from: the same note no more than 0.3 s before, that was not 10 dB softer at its end. */
function goesOnFrom(tones: readonly Tone[], index: number): number {
  const one = tones[index]
  let best = -1
  tones.forEach((other, i) => {
    if (i === index || other.from >= one.from || Math.abs(other.note - one.note) > 0.3) return
    const gap = one.from - other.to
    if (gap < -4 || gap > 12) return
    const ended = middle(other.own, Math.max(0, other.own.length - 4))
    if (maxOf(one.own, 0, Math.min(8, one.own.length)) - ended >= 10) return
    if (best < 0 || other.to > tones[best].to) best = i
  })
  return best
}

/** Two distances between tones are one where they are no further apart than this, in half steps. */
const SAME = { distance: 0.12, place: 0.15 } as const

/**
 * The tones of a bell. Of what begins together the lowest that is about as
 * loud and as long as any is the tone. The others are its partials where they
 * lie off the keys from it, or at a distance that comes back with half of the
 * strokes, and tones of a chord where not. What begins later at such a
 * distance from a tone that still sounds is a partial of that.
 */
function struckAsBells(all: readonly Tone[], loudest: number): Tone[] {
  const tones = all
    .filter(
      (one) =>
        one.loudest > loudest - SOFTEST &&
        framesOf(one) >= SHORTEST &&
        one.share[0] > MOSTLY &&
        !isNoise(one) &&
        one.beside >= 0.2,
    )
    .sort((a, b) => a.from - b.from || a.note - b.note)
  /** Those that go on, by the tone they go on from, or -1 where that is none of these. */
  const goesOn = new Map<number, number>()
  tones.forEach((one, i) => {
    const from = goesOnFrom(tones, i)
    if (from >= 0 || isLeft(one)) goesOn.set(i, from)
  })
  const strokes = strokesOf(tones, goesOn)
  const apart = strokes
    .map(({ first, all: struck }) =>
      struck.filter((i) => i !== first).map((i) => tones[i].note - tones[first].note),
    )
    .filter((distances) => distances.length > 0)
  const isPartial = (over: number): boolean => {
    if (Math.abs(over) > 12.5 || Math.abs(over - Math.round(over)) > SAME.distance) return true
    if (apart.length < 3) return false
    const often = apart.filter((distances) =>
      distances.some((each) => Math.abs(each - over) < SAME.distance),
    )
    return often.length / apart.length >= 0.5
  }
  const partials = apart.flat().filter(isPartial)
  const ends = tones.map(({ to }) => to)
  for (const [i, from] of [...goesOn].sort((a, b) => b[0] - a[0])) {
    if (from >= 0) ends[from] = Math.max(ends[from], ends[i])
  }
  const kept: number[] = []
  const isPartialOf = (i: number, low: number): boolean =>
    partials.some((over) => Math.abs(tones[i].note - tones[low].note - over) < SAME.place)
  for (const { first, all: struck, best } of strokes) {
    const begins = tones[first].from
    if (
      kept.some(
        (low) => tones[low].from < begins - 4 && ends[low] > begins - 10 && isPartialOf(first, low),
      )
    ) {
      continue
    }
    kept.push(first)
    for (const i of [...struck].sort((a, b) => tones[a].note - tones[b].note)) {
      if (i === first || worthOf(tones[i]) < best - 10) continue
      if (isPartial(tones[i].note - tones[first].note)) continue
      if (kept.some((low) => ends[low] > tones[i].from && isPartialOf(i, low))) continue
      kept.push(i)
    }
  }
  for (const [i, from] of [...goesOn].sort((a, b) => a[0] - b[0])) {
    if (kept.includes(from)) kept.push(i)
  }
  return [...new Set(kept)].sort((a, b) => a - b).map((i) => tones[i])
}

/** What a tone of a bell counts for beside the others: its loudness, and more the longer it is. */
const worthOf = (one: Tone): number => one.loudest + 15 * Math.log10(framesOf(one))

/** What is struck together, by the numbers of its tones: the one it is heard as, all of them, and what the best of them is worth. */
interface Stroke {
  readonly first: number
  readonly all: readonly number[]
  readonly best: number
}

function strokesOf(tones: readonly Tone[], goesOn: ReadonlyMap<number, number>): Stroke[] {
  const used = new Set<number>()
  return tones.flatMap(({ from }, i) => {
    if (used.has(i) || goesOn.has(i)) return []
    const all = [...tones.keys()].filter(
      (j) => !used.has(j) && !goesOn.has(j) && Math.abs(tones[j].from - from) <= 6,
    )
    for (const j of all) used.add(j)
    const best = Math.max(...all.map((j) => worthOf(tones[j])))
    const first = all
      .filter((j) => worthOf(tones[j]) >= best - 4)
      .reduce((low, j) => (tones[j].note < tones[low].note ? j : low))
    return [{ first, all, best }]
  })
}

// --- All of a part ------------------------------------------------------------------

/** A tone that is believed. */
export interface Believed {
  readonly tone: Tone
  /** Its part is a bell, or a bar of metal. */
  readonly isBell: boolean
  /** Whether its pitch can be held against that of another. */
  readonly isKnown: boolean
  /** The number of the overtone that it may be of a lower tone of its part, or 0. */
  readonly echo: number
}

const loudestOf = (tones: readonly Tone[]): number => maxOf(tones.map(({ loudest }) => loudest))

/** The tones of a recording that are believed. */
export function believedByEar(tones: readonly Tone[]): Believed[] {
  const loudest = loudestOf(tones)
  if (aloneIn(tones, framesOf, loudest) >= BELL.byEar) {
    const bell = { isBell: true, isKnown: false, echo: 0 }
    return struckAsBells(tones, loudest).map((tone) => ({ tone, ...bell }))
  }
  const own = { isBell: false, isKnown: true }
  return withoutEchoes(tones.filter((one) => isBelieved(one, loudest))).map((one) => ({
    ...{ ...one, ...own },
  }))
}

/** Hiss has a line near every partial of any note. Those of a part whose notes are this broad are its own noise, in dB. */
const HISS = 10

/**
 * Of the notes that were given those that are heard: with lines of their own
 * while they are held, and no 26 dB softer than the loudest. The others are
 * covered by their own part. The pitch of a bell is known when three in four
 * of its tones, of three at least, are at one distance from their keys, and
 * that of a note where nothing else of its part lies beside it.
 */
export function heardOfGiven(tones: readonly Tone[]): Believed[] {
  if (tones.length > 0 && middle(tones.map(({ broad }) => broad)) > HISS) return []
  const loudest = loudestOf(tones)
  const held = (one: Tone): number => Math.max(1, (one.down ?? one.to) - one.from)
  const isBell = aloneIn(tones, held, loudest) >= BELL.given
  const kept = tones.filter((one) => maxOf(one.share, 0, 6) > 0.4 && one.loudest >= loudest - 26)
  const beside = kept
    .filter((one) => framesOf(one) >= 8 && !one.isAdded)
    .map(({ note, key = NaN }) => note - key)
  const place = middle(beside)
  const off = beside.map((each) => Math.abs(each - place))
  const isKnown = !isBell || (off.length >= 3 && quantile(off, 75) <= 0.05)
  return kept.map((tone) => ({
    ...{ tone, isBell, echo: 0 },
    isKnown: isKnown && tone.isMixed !== true,
  }))
}
