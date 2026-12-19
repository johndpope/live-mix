// What several of the ways to play have in common: what they are read
// against, and the fields that mean the same in each.

import { type FieldReader, type Fields, inside } from '../fields'
import { type BarShape, type MusicKey, type Phrase, type TimedChord } from '../music'
import { MOST_NOTES, NEAR } from '../music/bars'
import { amount, counted, quoted } from '../say'
import { type PartFeel, type PartSound } from './format'

/** The most places of a motif that are written out where it is told how it comes again. */
const MOST_PLACES = 8

/** What a play is read against. */
export interface PlayContext {
  readonly sound: PartSound
  /** How its part swings: straight where nothing is said. */
  readonly feel?: Pick<PartFeel, 'swing' | 'grid'>
  readonly shape: BarShape
  readonly tempo: readonly [from: number, to: number]
  readonly key?: MusicKey
  readonly chords: readonly TimedChord[]
  readonly motifs: ReadonlyMap<string, Phrase>
  /** The names of those that are played, to which a play adds the ones it plays. */
  readonly playedMotifs: Set<string>
}

/** How hard it plays, as a velocity from 1 to 127 or as a share of full. */
export function readVelocity(map: Fields, path: string, reader: FieldReader): number | undefined {
  const rule = { what: 'how hard it plays', least: 0.01, most: 127, bring: true }
  const read = reader.number(map.velocity, inside(path, 'velocity'), rule)
  return read === undefined || read <= 1 ? read : read / 127
}

/**
 * The beats of the section that something begins on, each time it is played,
 * from the first to the last. `each` is how much is played at every one.
 */
export function readPlaces(
  map: Fields,
  path: string,
  { beatsPerBar, bars, pickup = 0 }: BarShape,
  reader: FieldReader,
  each: number,
): number[] {
  const at = inside(path, 'at')
  const what = 'the beat it begins on, 0 for the first,'
  const end = beatsPerBar * bars
  const rule = { what, least: -pickup, most: end }
  const list = reader.list(map.at ?? 0, at, 'places', 256)
  if (list?.length === 0) reader.mended(at, 'holds no places, so nothing is played')
  const places = (list ?? []).flatMap((place, index) => {
    const here = Array.isArray(map.at) ? inside(at, index) : at
    const beat = reader.number(place, here, rule)
    if (beat !== end) return beat ?? []
    const nothing = 'where the section ends, so nothing is played there: its first beat is 0'
    reader.mended(here, `is ${amount(end)}, ${nothing}`)
    return []
  })
  if (places.length * each > MOST_NOTES) {
    const most = 'comes to more than 20,000, which is the most there can be'
    reader.wrong(at, `what is played there ${most}: ${each} at each of ${places.length} places`)
    return []
  }
  return places.sort((a, b) => a - b)
}

/** What is said of something that goes on past the end of its section. */
export const pastItsEnd = ({ beatsPerBar, bars }: BarShape): string =>
  `goes on past the end of the section, where it is cut off after ${counted(beatsPerBar * bars, 'beat')}`

/**
 * What is said of a motif that is all a part plays, where it is over before
 * the last bars of the section begin. Notes and steps come again there, and a
 * motif does not. `isText` is for one that is written as its name alone.
 */
export function leftEmpty(
  name: string,
  beats: number,
  { beatsPerBar, bars }: BarShape,
  isText: boolean,
): string | undefined {
  const taken = Math.ceil(beats / beatsPerBar - NEAR)
  if (taken === 0 || taken >= bars) return undefined
  const isWhole = Math.abs(taken * beatsPerBar - beats) < NEAR
  const long = isWhole ? counted(taken, 'bar') : counted(beats, 'beat')
  const empty = taken + 1 === bars ? `bar ${bars} is` : `bars ${taken + 1} to ${bars} are`
  const times = Math.ceil(bars / taken)
  const all = Array.from({ length: times }, (_, time) => amount(time * taken * beatsPerBar))
  const places = times > MOST_PLACES ? [...all.slice(0, 3), '…', all[times - 1]] : all
  const at = `"at": [${places.join(', ')}]`
  const again = isText ? `{"motif": ${quoted(name)}, ${at}}` : at
  return `${quoted(name)} has ${long} and is played once, so ${empty} empty. ${again} plays it to the end`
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
