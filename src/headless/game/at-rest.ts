// How a part is changed by a piece being cut into phrases. A phrase begins
// with its instruments at rest. In the piece they run on, and some of them play
// another way for what they have in them by then: a gong that is struck again,
// or two waves that are somewhere else beside each other. No file can have
// that, since a game puts any phrase after any other. So it is measured here,
// for whoever bakes the piece to be told.

import { type PlanarAudio } from '../../core/render/encode'
import { type SoundingPart } from '../piece/mix'
import { type PlayedNote } from '../piece/perform'
import { powerOf } from '../piece/range'
import { dbOf, gainOf } from '../piece/series'
import { type PlacedSection } from '../piece/timeline'
import { type PlannedMusic } from './phrases'

/** A hand strikes the first of a phrase up to so many seconds before that begins. */
const EARLY_SEC = 0.05
/** What a bow or a breath begins before the first beat of the next phrase is not looked at, in seconds. */
const NEXT_SEC = 0.4
/** What is left of a phrase by then tells nothing of how loud a part is in it where it is shorter than this, in seconds. */
const LEAST_SEC = 0.35
/** How loud a part is counts for nothing in a phrase where it is so far under the strongest it is, in dB. */
const HARDLY_DB = 30

/** What a part plays, by the frame it begins on. */
export interface PlayedSound {
  readonly at: number
  readonly audio: PlanarAudio
}

/**
 * How much louder each part is in a phrase than in the piece, in dB, where that
 * is most: as it plays, before anything is done to it in the mix. `plays` is
 * what each of them plays in each of the phrases, and `set` the same in the piece.
 */
export function partsBeside(
  plays: readonly ReadonlyMap<string, readonly PlayedSound[]>[],
  { phrases, piece, seconds, played }: PlannedMusic,
  set: readonly SoundingPart[],
  sampleRate: number,
): ReadonlyMap<string, number> {
  const frameOf = (sec: number): number => Math.round(sec * sampleRate)
  const lap = piece.loop ? frameOf(seconds) : undefined
  // What comes before the first beat of a piece that does not go round is at its end in a game.
  const elsewhere = !piece.loop && piece.form[0].pickup > 0 ? phrases.length - 1 : undefined
  /** How strong some sounds are together in each phrase: in all of it but its end, where the next may have begun. */
  const strengthsOf = (sounds: readonly PlayedSound[]): number[] =>
    phrases.map(({ place: { startSec, endSec } }) => {
      const [from, to] = [startSec - EARLY_SEC, endSec - NEXT_SEC].map(frameOf)
      const frames = to - from < frameOf(LEAST_SEC) ? 0 : to - from
      return strengthOf(heardIn(sounds, from, frames, lap))
    })
  return new Map(
    set.map(({ part: { name, rangeDb }, notes, sounds }) => {
      const was = strengthsOf(sounds.map(({ at, made: { audio } }) => ({ at, audio })))
      const is = strengthsOf(
        phrases.flatMap(({ place: { startSec } }, index) =>
          (plays[index].get(name) ?? []).map(({ at, audio }) => ({
            ...{ at: frameOf(startSec) + at, audio },
          })),
        ),
      )
      const least = Math.max(...was) * gainOf(-HARDLY_DB) ** 2
      const inGame = played.find(({ part }) => part.name === name)?.notes ?? []
      const byHandIn = strokesBeside(inGame, notes, powerOf(rangeDb))
      const louder = phrases.map(({ place }, index) => {
        // Where it rests there is what is left of the phrase before.
        if (!plays[index].has(name) || index === elsewhere) return 0
        const byHand = byHandIn(place)
        if (!byHand || was[index] <= least || is[index] === 0) return 0
        const db = 10 * Math.log10(is[index] / was[index])
        const [softest, loudest] = byHand
        return Math.max(0, db - loudest) + Math.min(0, db - softest)
      })
      return [name, louder.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a), 0)] as const
    }),
  )
}

/** The sum of its squares. */
function strengthOf([left, right]: readonly Float32Array[]): number {
  let sum = 0
  for (let i = 0; i < left.length; i += 1) sum += left[i] * left[i] + right[i] * right[i]
  return sum
}

/**
 * All that is heard of some sounds in so many frames, from one of the piece on.
 * In one that goes round, each of them comes again after every `lap`.
 */
function heardIn(
  sounds: readonly PlayedSound[],
  from: number,
  frames: number,
  lap = 0,
): Float32Array[] {
  const out = [new Float32Array(frames), new Float32Array(frames)]
  for (const { at, audio } of sounds) {
    const { length } = audio.channels[0]
    const laps = lap > 0 ? Math.ceil((length + frames) / lap) : 0
    for (let n = -laps; n <= laps; n += 1) {
      const start = at + n * lap - from
      const end = Math.min(length, frames - start)
      out.forEach((channel, side) => {
        const its = audio.channels[side]
        for (let i = Math.max(0, -start); i < end; i += 1) channel[start + i] += its[i]
      })
    }
  }
  return out
}

/**
 * How far the strokes of a part in a section are from those in the piece, where
 * a hand plays it another way each time it comes: the one that is softer by the
 * most and the one that is louder by the most, in dB. All of them together are
 * off by something between the two. Louder goes with harder by `power`. Nothing
 * where it strikes other notes, as where the chords lie another way.
 */
const strokesBeside =
  (its: readonly PlayedNote[], before: readonly PlayedNote[], power = 1) =>
  ({ beat: from, beats }: PlacedSection): readonly [number, number] | undefined => {
    const [now, then] = [its, before].map((all) =>
      all
        .filter(({ beat }) => beat >= from && beat < from + beats)
        .sort((a, b) => a.beat - b.beat || a.note - b.note),
    )
    const struck = (all: readonly PlayedNote[]): string =>
      JSON.stringify(all.map(({ beat, note }) => [beat, note]))
    if (struck(now) !== struck(then)) return undefined
    const apart = now.map(({ gain }, n) => dbOf(gain / then[n].gain) * power)
    return [apart.reduce((a, b) => Math.min(a, b), 0), apart.reduce((a, b) => Math.max(a, b), 0)]
  }
