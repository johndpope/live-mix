// What several of the ways to play have in common: what they are read
// against, and the fields that mean the same in each.

import { type FieldReader, type Fields, inside } from '../fields'
import { type BarShape, type MusicKey, type Phrase, type TimedChord } from '../music'
import { amount, counted, quoted } from '../say'
import { type PartSound } from './format'

/** What a play is read against. */
export interface PlayContext {
  readonly sound: PartSound
  readonly shape: BarShape
  readonly tempo: readonly [from: number, to: number]
  readonly key?: MusicKey
  readonly chords: readonly TimedChord[]
  readonly motifs: ReadonlyMap<string, Phrase>
}

/** How hard it plays, as a velocity from 1 to 127 or as a share of full. */
export function readVelocity(map: Fields, path: string, reader: FieldReader): number | undefined {
  const rule = { what: 'how hard it plays', least: 0.01, most: 127, bring: true }
  const read = reader.number(map.velocity, inside(path, 'velocity'), rule)
  return read === undefined || read <= 1 ? read : read / 127
}

/** The beats of the section that something begins on, each time it is played. */
export function readPlaces(
  map: Fields,
  path: string,
  { beatsPerBar, bars, pickup = 0 }: BarShape,
  reader: FieldReader,
): number[] {
  const at = inside(path, 'at')
  const what = 'the beat it begins on, 0 for the first'
  const rule = { what, least: -pickup, most: beatsPerBar * bars }
  const places = reader.list(map.at ?? 0, at, 'places', 256) ?? []
  return places.flatMap(
    (place, index) =>
      reader.number(place, Array.isArray(map.at) ? inside(at, index) : at, rule) ?? [],
  )
}

/** What begins before the section ends. It is said where that is not all of it. */
export function beforeItsEnd<T extends { readonly beat: number }>(
  all: readonly T[],
  { beatsPerBar, bars }: BarShape,
  path: string,
  reader: FieldReader,
): T[] {
  const end = beatsPerBar * bars
  const inTime = all.filter(({ beat }) => beat < end)
  if (inTime.length < all.length) {
    reader.mended(
      path,
      `goes on past the end of the section, where it is cut off after ${counted(end, 'beat')}`,
    )
  }
  return inTime
}

/** Whether the section has the one tempo that a loop is fitted to. It is said where it has not. */
export function keepsTempo(
  { sound, tempo: [from, to] }: PlayContext,
  path: string,
  reader: FieldReader,
): boolean {
  if (from === to) return true
  const ends = `from ${amount(from)} to ${amount(to)}`
  reader.wrong(
    path,
    `${quoted(sound.name)} is a loop, which keeps one tempo, and here it goes ${ends}`,
  )
  return false
}
