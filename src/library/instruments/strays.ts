// What was read as a note in a recording that somebody played, and is none of
// theirs: a hand on the stand, a step, a chair, the wind on a microphone.
//
// Two things tell it from a note that was played softly. A noise is louder in it
// than the lines of the note that was read there. And a noise that has a tone, as
// a step on a floor has one, lies far under all that was played and is far softer
// than that. It has that one tone and nothing over it, where a low string or a
// low pipe has a row of them, and it is over soon, or nobody would hear a note in
// it by itself. One of these alone is no reason: the last note of a piece can lie
// two octaves under the others, one can be played softly among hard ones, and one
// can be short.

import { noteFrequency } from '../../dsp/note-frequency'
import { type Place } from '../hear/places'
import { median } from './sentences'
import { type Stroke } from './stroke'

/** What tells a stroke for a noise: how little of it is its note, or how far it lies under the others and how much softer it is. */
export type Sign = { readonly share: number } | { readonly under: number; readonly softer: number }

/** A stroke that is kept, as far as this asks for it. */
export interface Played {
  readonly key: number
  readonly stroke: Pick<Stroke, 'loudestDb' | 'ringsSec'>
  /** Whether its note is heard in it by itself, and not only beside the rest of the recording. */
  readonly isSure: boolean
  /** Whether next to nothing of its note is heard over the lowest of its partials. */
  readonly isBare: boolean
}

/** Partials past these lie too close together to tell a note by them. */
const PARTIALS = 12
/** A line is a partial that is as near to one as this, in cents or in Hz. */
const [NEAR_CENTS, NEAR_HZ] = [35, 2]
/** A noise is so many times as loud as the note in it, as a power. In a short pluck far up it can be as loud as that. */
const NOISY = 1.5
/** A partial is heard in a place where it is no more than 40 dB under the loudest line there, as a power. */
const HEARD = 1e-4
/** With fewer partials than these over its lowest a note is bare. */
const FEW = 2
/** A stroke lies apart from the others where it is so many half steps under the lowest of them, of so many at least. */
const [APART, OTHERS] = [12, 3]
/** It is far softer from here on, in dB under the one in the middle of them, and so much softer that it need not be over soon. */
const [SOFTER_DB, FAR_SOFTER_DB] = [12, 24]
/** What is over so soon is no note that is held, in seconds until it is 30 dB down. */
const SOON_SEC = 0.6

/** Which partial of a tone a line is. Undefined where it is none. */
function partialOf(hz: number, tone: number): number | undefined {
  const partial = Math.round(hz / tone)
  if (partial < 1 || partial > PARTIALS) return undefined
  const cents = Math.abs(1200 * Math.log2(hz / partial / tone))
  return cents < NEAR_CENTS || Math.abs(hz - partial * tone) < NEAR_HZ ? partial : undefined
}

/** What tells a sound for a noise by itself, whatever was played beside it, from some places of it and the note that was read there. */
export function noiseIn(places: readonly Place[], note: number): Sign | undefined {
  let [own, noise, all] = [0, 0, 0]
  for (const { peaks, inPeaks, power } of places) {
    let [its, whole] = [0, 0]
    for (const peak of peaks) {
      whole += peak.power
      if (partialOf(peak.hz, noteFrequency(note)) !== undefined) its += peak.power
    }
    all += power
    noise += power * (1 - inPeaks)
    if (whole > 0) own += (power * inPeaks * its) / whole
  }
  return noise > NOISY * own ? { share: own / all } : undefined
}

/** Whether next to nothing of a note is heard in some places of a sound but its lowest partial. */
export function isBareIn(places: readonly Place[], note: number): boolean {
  const times = new Map<number, number>()
  for (const { peaks } of places) {
    const loudest = peaks.reduce((most, { power }) => Math.max(most, power), 0)
    const those = peaks.filter(({ power }) => power > HEARD * loudest)
    for (const partial of new Set(those.map(({ hz }) => partialOf(hz, noteFrequency(note))))) {
      if (partial !== undefined) times.set(partial, (times.get(partial) ?? 0) + 1)
    }
  }
  const over = [...times].filter(([partial, count]) => partial > 1 && 2 * count >= places.length)
  return over.length < FEW
}

/**
 * Those of some strokes that lie far under the others and are far softer, each
 * with how far. Several noises can lie there, and then none of them speaks for
 * another: only where all that lies so low is a noise it is taken for one. What
 * a bow or a breath keeps going is never one bare tone so far down, so among
 * notes that are held one of those need not be over soon.
 */
export function farUnder<T extends Played>(
  strokes: readonly T[],
  isHeld = false,
): ReadonlyMap<T, Sign> {
  const all = [...strokes].sort((a, b) => a.key - b.key)
  for (let from = all.length - OTHERS; from > 0; from -= 1) {
    const [low, others] = [all.slice(0, from), all.slice(from)]
    if (others[0].key - low[from - 1].key < APART) continue
    const loud = median(others.map(({ stroke }) => stroke.loudestDb))
    const signs = low.map((one) => {
      const { stroke, key, isSure, isBare } = one
      const softer = loud - stroke.loudestDb
      const isOver = isHeld || stroke.ringsSec < SOON_SEC || softer >= FAR_SOFTER_DB
      const isNoise = softer >= SOFTER_DB && (!isSure || (isBare && isOver))
      return { one, isNoise, sign: { under: others[0].key - key, softer } }
    })
    if (signs.every(({ isNoise }) => isNoise)) {
      return new Map(signs.map(({ one, sign }) => [one, sign]))
    }
  }
  return new Map()
}
