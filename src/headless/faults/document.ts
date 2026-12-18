// What the document of a finished piece says, as far as a fault has to know
// it: how a part is set, and what is played in each section with all that it
// has from the one it is like. It was read before, when the piece was made,
// so what is wrong in one is not told here.

import { type JsonObject, type JsonValue } from '../../core/json'
import { FieldReader } from '../fields'
import { type BarShape, type MusicKey, readChords, readKey, type TimedChord } from '../music'
import { MIX } from '../piece/format'
import { OFF } from '../piece/plays'
import { readMeter } from '../piece/sections'
import { likeOf, moversIn, partIn, sectionIn } from '../report/document'
import { mapIn } from '../report/heard'
import { type FinishedPiece } from './types'

/** A section of the form as it is written. */
export interface WrittenSection {
  readonly name: string
  readonly shape: BarShape
  readonly key?: MusicKey
  readonly chords: readonly TimedChord[]
  /** What each part plays in it, by the part's name. */
  readonly play: JsonObject
  /** The parts of which it says so itself, and not the section it is like. */
  readonly own: readonly string[]
  /** What moves in it, by what is moved. */
  readonly moves: JsonObject
  /** The section it is like, the one that is like, and so on: what it does not say it has from these. */
  readonly after: readonly string[]
}

/** A number of a map, also one that is written as a text. */
export function numberIn(map: JsonObject, key: string): number | undefined {
  const value = Object.hasOwn(map, key) ? map[key] : undefined
  const read = typeof value === 'string' && value.trim() !== '' ? Number(value) : value
  return typeof read === 'number' && Number.isFinite(read) ? read : undefined
}

/** Whether a hand plays anything of the piece. */
export const isPerformed = (document: JsonObject): boolean =>
  [document, ...Object.keys(mapIn(document, 'parts')).map((name) => partIn(document, name))].some(
    ({ performing = false }) => performing !== false,
  )

/** The sections that are played, each once, in the order they are first heard. */
export function sectionsOf({ document, report: { piece } }: FinishedPiece): WrittenSection[] {
  const bars = new Map((piece?.sections ?? []).map((section) => [section.name, section.bars]))
  return [...bars].map(([name, count]) => {
    const { play, moves, ...fields } = sectionIn(document, name)
    const said = (field: string): JsonValue | undefined => fields[field] ?? document[field]
    const key = said('key')
    const shape = {
      beatsPerBar: readMeter(said('meter'), '', new FieldReader())?.beatsPerBar ?? 4,
      bars: count,
      pickup: numberIn(fields, 'pickup') ?? 0,
    }
    const { chords } = fields
    return {
      ...{ name, shape, play: play as JsonObject, moves: moves as JsonObject },
      key: typeof key === 'string' ? readKey(key) : undefined,
      chords: chords === undefined ? [] : readChords(chords as string | string[], shape).value,
      own: Object.keys(mapIn(mapIn(mapIn(document, 'sections'), name), 'play')),
      after: likeOf(document, name).slice(1),
    }
  })
}

/**
 * A change to one thing of some sections, by their names, in which it stays as
 * it was in all others: one that is like a changed one would take it over, so
 * it is told what it had before, or `none` where that was nothing.
 */
export function changeIn(
  sections: readonly WrittenSection[],
  field: 'play' | 'moves',
  thing: string,
  changed: ReadonlyMap<string, JsonValue>,
  none: JsonValue,
): JsonObject {
  const said = sections.flatMap((section) => {
    const { name, after } = section
    const now = changed.get(name)
    if (now === undefined && !after.some((each) => changed.has(each))) return []
    const was = Object.hasOwn(section[field], thing) ? section[field][thing] : none
    return [[name, { [field]: { [thing]: now ?? was } }] as const]
  })
  return { sections: Object.fromEntries(said) }
}

/** Whether a section has a part play something. */
export const isPlayed = ({ play }: WrittenSection, part: string): boolean =>
  Object.hasOwn(play, part) &&
  !(typeof play[part] === 'string' && play[part].trim().toLowerCase() === OFF)

/** What moves of the whole from its first beat to its last, each by the name of the control alone: `level`. */
export const movedAllThrough = (document: JsonObject): string[] =>
  Object.keys(mapIn(mapIn(document, MIX), 'moves')).map((move) =>
    move.startsWith(`${MIX}.`) ? move.slice(MIX.length + 1) : move,
  )

/** `name`, with a number after it where the document has something of that name. */
export function freeName(document: JsonObject, name: string): string {
  const taken = new Set(moversIn(document))
  let free = name
  for (let n = 2; taken.has(free); n += 1) free = `${name} ${n}`
  return free
}
