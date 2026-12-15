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
}

/** A number of a map, also one that is written as a text. */
export function numberIn(map: JsonObject, key: string): number | undefined {
  const value = Object.hasOwn(map, key) ? map[key] : undefined
  const read = typeof value === 'string' && value.trim() !== '' ? Number(value) : value
  return typeof read === 'number' && Number.isFinite(read) ? read : undefined
}

/** What the document says of a part. */
export const partIn = (document: JsonObject, name: string): JsonObject =>
  mapIn(mapIn(document, 'parts'), name)

/** The sections that are played, each once, in the order they are first heard. */
export function sectionsOf({ document, report: { piece } }: FinishedPiece): WrittenSection[] {
  const bars = new Map((piece?.sections ?? []).map((section) => [section.name, section.bars]))
  return [...bars].map(([name, count]) => {
    const { play, ...fields } = wholeOf(document, name)
    const said = (field: string): JsonValue | undefined => fields[field] ?? document[field]
    const key = said('key')
    const shape = {
      beatsPerBar: readMeter(said('meter'), '', new FieldReader()) ?? 4,
      bars: count,
      pickup: numberIn(fields, 'pickup') ?? 0,
    }
    const { chords } = fields
    return {
      ...{ name, shape, play: play as JsonObject },
      key: typeof key === 'string' ? readKey(key) : undefined,
      chords: chords === undefined ? [] : readChords(chords as string | string[], shape).value,
      own: Object.keys(mapIn(mapIn(mapIn(document, 'sections'), name), 'play')),
    }
  })
}

/** A section with everything it has from the one it is like. */
function wholeOf(document: JsonObject, name: string, after: readonly string[] = []): JsonObject {
  const own = mapIn(mapIn(document, 'sections'), name)
  const like = typeof own.like === 'string' && !after.includes(own.like) ? own.like : undefined
  const from = like === undefined ? {} : wholeOf(document, like, [...after, name])
  return { ...from, ...own, play: { ...mapIn(from, 'play'), ...mapIn(own, 'play') } }
}

/** Whether a section has a part play something. */
export const isPlayed = ({ play }: WrittenSection, part: string): boolean =>
  Object.hasOwn(play, part) &&
  !(typeof play[part] === 'string' && play[part].trim().toLowerCase() === OFF)

/** `name`, with a number after it where the document has something of that name. */
export function freeName(document: JsonObject, name: string): string {
  const taken = new Set([
    MIX,
    ...['parts', 'groups', 'spaces'].flatMap((field) => Object.keys(mapIn(document, field))),
  ])
  let free = name
  for (let n = 2; taken.has(free); n += 1) free = `${name} ${n}`
  return free
}
