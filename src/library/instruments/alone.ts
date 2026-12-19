// How much of a stroke is its own note. In a recording that somebody played,
// the notes before a stroke often ring on in it, and others are struck with it.
// The note it is for is known here, so what stands out of its spectrum can be
// told apart: what belongs to that note, what to those before it, and what to
// neither. Its own partials also say how far it is out of tune, with whatever
// else sounds beside them.

import { noteFrequency } from '../../dsp/note-frequency'
import { type Peak, type Place } from '../hear/places'

/** A stroke beside its own note, which is 0 dB. */
export interface Share {
  /** Its note, as its own partials have it. */
  readonly note: number
  /** How loud the notes before it still are in it, and all else that is none of its partials, in dB. */
  readonly before: number
  readonly beside: number
}

/** Partials past these lie too close together to tell whose they are. */
const OWN_PARTIALS = 12
const THEIR_PARTIALS = 10
/** A note before that lies on a partial of this one, from this one up, is told by its first where that stands out. A lower one can do so by itself. */
const LEAST_PARTIAL = 4
/** What stands out is 10 dB louder than all as near to it as this, as a power and in steps from one partial to the next. */
const [STANDS_OUT, ABOUT] = [10, 1.5]
/** A peak is the partial of a note that it is as near to as this, in cents or in Hz. A stiff string spreads its own. */
const OWN_CENTS = 35
const THEIR_CENTS = 20
const NEAR_HZ = 2
/** Another note is as loud as one where its lowest partial is no more than 3 dB under the loudest of that, as a power, and is told by two more of so many. */
const [AS_LOUD, ITS_PARTIALS] = [2, 6]
/** A note that is sung can be so far off itself for a moment, in cents. Another one is further off. */
const MOVES_CENTS = 80
/** The tones of a bar or a rod that swings freely, over its note. They lie in no row, and none of them is a key of a piano that is in tune with it. */
const BAR = [2.756, 5.404, 8.933]
const BAR_CENTS = 25
/** Under this the ear hears a tone as softer and softer, in Hz. */
const EAR_HZ = 200
/** What is not there at all, in dB. */
const NONE = -90
/** What goes on beside a note is there in all but this share of the places. */
const FEW = 0.25
/** A tone whose uneven partials are so far under the even ones, as a power, is heard as the note an octave higher: 16 dB. */
const HARDLY_THERE = 10 ** -1.6

/** How much of the power of a tone counts for the ear. */
export const heardAt = (hz: number): number => (hz * hz) / (hz * hz + EAR_HZ * EAR_HZ)

/** The power of a peak as the ear weighs it. */
const eared = ({ hz, power }: Peak): number => power * heardAt(hz)

/** Which partial of a tone a peak is, or 0 for none. */
function partialOf(hz: number, tone: number, most: number, cents: number): number {
  const partial = Math.round(hz / tone)
  if (partial < 1 || partial > most) return 0
  const off = Math.abs(1200 * Math.log2(hz / (partial * tone)))
  return off < cents || Math.abs(hz - partial * tone) < NEAR_HZ ? partial : 0
}

/** Those of some peaks that are tones of a bar. None where its lowest is not there, since the others lie near to keys. */
function ofBar(peaks: readonly Peak[], tone: number): ReadonlySet<Peak> {
  const [lowest, ...others] = BAR.map((ratio) =>
    peaks.filter(({ hz }) => Math.abs(1200 * Math.log2(hz / (ratio * tone))) < BAR_CENTS),
  )
  return new Set(lowest.length > 0 ? [...lowest, ...others.flat()] : [])
}

/** Whether one of the peaks, which lie low to high, is far louder than those about it, as no partial of a tone is among its own. */
function standsOut(peaks: readonly Peak[], at: number, tone: number): boolean {
  const { hz, power } = peaks[at]
  for (const way of [-1, 1]) {
    for (let i = at + way; i >= 0 && i < peaks.length; i += way) {
      if (Math.abs(peaks[i].hz - hz) > ABOUT * tone) break
      if (STANDS_OUT * peaks[i].power >= power) return false
    }
  }
  return true
}

/**
 * What of some places of a stroke is the note that it is for, with the notes
 * that were struck before it, and those that were read as struck with it.
 */
export function shareOf(
  places: readonly Place[],
  note: number,
  before: readonly number[],
  beside: readonly number[] = [],
): Share {
  const tone = noteFrequency(note)
  const isOf = (notes: readonly number[], { hz }: Peak, most = THEIR_PARTIALS): boolean =>
    notes.some((each) => partialOf(hz, noteFrequency(each), most, THEIR_CENTS) > 0)
  let [own, rung, other, tuned, weight] = [0, 0, 0, 0, 0]
  for (const { peaks } of places) {
    const bar = ofBar(peaks, tone)
    for (const [i, peak] of peaks.entries()) {
      const loud = eared(peak)
      if (bar.has(peak)) {
        own += loud
        continue
      }
      const partial = partialOf(peak.hz, tone, Infinity, OWN_CENTS)
      const isTheirs = isOf(before, peak)
      const ringsOn =
        partial < LEAST_PARTIAL
          ? partial === 0 && isTheirs
          : isOf(before, peak, 1) && standsOut(peaks, i, tone)
      if (ringsOn) rung += loud
      else if (partial === 0) other += loud
      else if (partial > OWN_PARTIALS) {
        // It can be its own as well: a low voice has much of its power so high up.
        if (isOf(beside, peak)) other += loud
      } else {
        own += loud
        // One that both have says as much of the other. Without the first there would often be none.
        if (isTheirs && partial > 1) continue
        const counts = Math.sqrt(loud) / partial
        tuned += counts * Math.log2(peak.hz / partial / tone)
        weight += counts
      }
    }
  }
  const inDb = (power: number): number =>
    own > 0 ? Math.max(NONE, 10 * Math.log10(power / own + 1e-12)) : -NONE
  return {
    note: note + (weight > 0 ? (12 * tuned) / weight : 0),
    ...{ before: inDb(rung), beside: inDb(other) },
  }
}

/** Whether a note was read an octave too low: of its partials, those that its octave has none of are hardly there. */
export function isOctaveLow(places: readonly Place[], note: number): boolean {
  let [uneven, even] = [0, 0]
  for (const peak of places.flatMap(({ peaks }) => peaks)) {
    const partial = partialOf(peak.hz, noteFrequency(note), OWN_PARTIALS, OWN_CENTS)
    if (partial % 2 === 1) uneven += eared(peak)
    else if (partial > 0) even += eared(peak)
  }
  return uneven < HARDLY_THERE * even
}

/**
 * Whether another note is struck with the one that a stroke is for, as loud as
 * that: something that is none of its partials, and none of the notes before it,
 * with partials of its own over it. The tones of a body have none, and what is
 * softer is told by how long it goes on.
 */
export function isAnotherIn({ peaks }: Place, note: number, before: readonly number[]): boolean {
  const theirs = before.map(noteFrequency)
  // A voice slides into its note, and all of its partials with it.
  return [noteFrequency(note), toneAt(peaks, note)].every((tone) => {
    let loudest = 0
    const others: Peak[] = []
    for (const [i, peak] of peaks.entries()) {
      const partial = partialOf(peak.hz, tone, Infinity, OWN_CENTS)
      const isOwn = partial > 0 && (partial <= OWN_PARTIALS || !standsOut(peaks, i, tone))
      if (isOwn) loudest = Math.max(loudest, eared(peak))
      else if (theirs.every((its) => partialOf(peak.hz, its, THEIR_PARTIALS, THEIR_CENTS) === 0)) {
        others.push(peak)
      }
    }
    return others.some((lowest) => {
      if (AS_LOUD * eared(lowest) < loudest) return false
      const partials = others.map(({ hz }) => partialOf(hz, lowest.hz, ITS_PARTIALS, THEIR_CENTS))
      return new Set(partials.filter((partial) => partial > 1)).size > 1
    })
  })
}

/** Where a note is at one place, in Hz, by the loudest of its lowest partials: another note has none so near to them. */
function toneAt(peaks: readonly Peak[], note: number): number {
  let [tone, loudest] = [noteFrequency(note), 0]
  for (const { hz, power } of peaks) {
    const partial = partialOf(hz, noteFrequency(note), LEAST_PARTIAL, MOVES_CENTS)
    if (partial > 0 && power > loudest) [tone, loudest] = [hz / partial, power]
  }
  return tone
}

/**
 * How loud all else is for as long as a stroke is looked at, beside its note, in
 * dB. Another note that is struck with it goes on in most of the places. The
 * noise of a finger and the tones of the body are over after the first.
 */
export const goesOnBeside = (
  places: readonly Place[],
  note: number,
  before: readonly number[],
): number => goesOnIn(besideEach(places, note, before))

/** How loud all else is beside a note at each of some places, in dB. */
export const besideEach = (
  places: readonly Place[],
  note: number,
  before: readonly number[],
): readonly number[] => places.map((place) => shareOf([place], note, before).beside)

/** How loud that is in all but a few of them. */
export const goesOnIn = (each: readonly number[]): number =>
  [...each].sort((a, b) => a - b).at(Math.floor(FEW * each.length)) ?? NONE
