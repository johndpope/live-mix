// What a call says of an instrument: which recording lies on which drum or key,
// and how each is played there. It is read as it stands, before anything is
// looked for in the library, so that all that is wrong in it is told at once.

import { MOST_TUNE } from '../../library/instruments/own'
import { type FieldReader, type Fields, inside, type NumberRule } from '../fields'
import { nearestPitches, readPitch } from '../music/pitch'
import { amount, quoted, shown } from '../say'

/** What can be asked for of a recording: a part of it in seconds, the strokes it is for, half steps, dB, a place from -1 to 1, and whether it goes round while its key is held. */
export interface TakeFields {
  readonly from?: number
  readonly to?: number
  readonly strength?: readonly [low: number, high: number]
  readonly tune?: number
  readonly level?: number
  readonly pan?: number
  readonly loop?: boolean
}

/** A recording that is asked for, with where that stands in the call. */
export interface AskedTake extends TakeFields {
  readonly path: string
  /** Its name or its id. */
  readonly sound: string
}

/** The same fields for what is there. Null takes back what was asked for before. */
export type ChangedFields = { readonly [Field in keyof TakeFields]?: TakeFields[Field] | null }

/** A drum or a key, as the call has it, with what is asked for on it. */
export type AskedKey = {
  readonly word: string
  readonly path: string
} & (
  | { readonly takes: readonly AskedTake[] }
  | { readonly fields: ChangedFields }
  | { readonly isGone: true }
)

/** A key of an instrument with notes. */
export type AskedNote = AskedKey & { readonly key: number }

/** Keys with their recordings, or recordings whose notes are to be heard. */
export type AskedNotes =
  { readonly keys: readonly AskedNote[] } | { readonly heard: readonly AskedTake[] }

/** Which drums a stroke of one ends. Null, in a change, for one that ends none any more. */
export type AskedStops = Readonly<Record<string, readonly string[] | null>>

interface Reading {
  readonly reader: FieldReader
  /** Whether it is a change to an instrument, where null takes away and fields can stand without a recording. */
  readonly isChange?: boolean
  /** Whether it is a kit, whose drums are played to their end. */
  readonly isKit?: boolean
}

/** What can stand beside a recording, on a drum and on the key of a note. */
const ON_DRUMS = ['sound', 'from', 'to', 'strength', 'tune', 'level', 'pan'] as const
const FIELDS = [...ON_DRUMS, 'loop'] as const
const A_RECORDING = 'the name or the id of a recording'
/** The most drums or keys there can be. */
export const MOST_KEYS = 128
/** The most recordings on one, and the most in a list without keys. */
const MOST_TAKES = 32
const MOST_HEARD = 512

const NUMBERS: Readonly<Record<'from' | 'to' | 'tune' | 'level' | 'pan', NumberRule>> = {
  from: { what: 'a time in seconds', least: 0, most: 3600 },
  to: { what: 'a time in seconds', least: 0, most: 3600 },
  tune: { what: 'a number of half steps', least: -MOST_TUNE, most: MOST_TUNE },
  level: { what: 'a level in dB', least: -48, most: 24 },
  pan: { what: 'a place from left to right', least: -1, most: 1 },
}

// --- Drums and keys -----------------------------------------------------------------------

/** What is meant by some drums, some keys, and what each ends, with how it is written. */
const DRUMS = ['each drum with its recording', '{"kick":"BD 04","snare":["SD 1","SD 2"]}'] as const
const KEYS = ['each key with its recording', '{"E2":"low e","A2":["a soft","a hard"]}'] as const
const STOPS = [
  'each drum with those that a stroke of it ends',
  '{"closed hat":["open hat"]}',
] as const
type Meant = readonly [what: string, example: string]
/** What a kit is told that has a word for what is held. */
export const NO_ROUND =
  'is for the notes of an instrument, which can be held. A drum is played to its end'

/** The drums of a kit by the words that the call has for them. */
export function drumsAsked(
  value: unknown,
  path: string,
  { reader, isChange }: Reading,
): readonly AskedKey[] {
  const map = mapIn(value, path, reader, DRUMS)
  return entriesIn(map, path, ['drums', DRUMS], reader).flatMap(
    ([word, on]) => onKey(word, on, inside(path, word), { reader, isChange, isKit: true }) ?? [],
  )
}

/** The keys of an instrument with their recordings, or a list of recordings alone. */
export function notesAsked(
  value: unknown,
  path: string,
  { reader, isChange }: Reading,
): AskedNotes | undefined {
  const sent = asMeant(value)
  if (typeof sent === 'string' || Array.isArray(sent)) {
    if (!isChange) return { heard: takesIn(sent, path, { reader }, MOST_HEARD) ?? [] }
  }
  const map = mapIn(sent, path, reader, KEYS)
  const keys = new Map<number, { readonly word: string; readonly on: unknown }>()
  const read = entriesIn(map, path, ['keys', KEYS], reader).flatMap(([word, on]): AskedNote[] => {
    const key = readPitch(word)
    if (key === undefined) {
      const wrong = `${quoted(word)} is no key. Keys are written as E2, F#3 or Bb4, and C4 is the middle one`
      reader.wrong(path, `${wrong}.`, () => nearestPitches(word))
      return []
    }
    const other = keys.get(key)
    if (other) {
      const both = `${quoted(other.word)}:${JSON.stringify([other.on, on].flat())}`
      reader.wrong(
        inside(path, other.word),
        `${quoted(other.word)} and ${quoted(word)} are one key. Give it both in a list, which is played in turn: ${both}`,
      )
      return []
    }
    keys.set(key, { word, on })
    const its = onKey(word, on, inside(path, word), { reader, isChange })
    return its ? [{ ...its, key }] : []
  })
  return map && { keys: read }
}

/** What was sent, also where a client sent a text in the place of what that says. */
function asMeant(value: unknown): unknown {
  if (typeof value !== 'string' || !/^\s*[[{]/.test(value)) return value
  try {
    return JSON.parse(value)
  } catch {
    return value
  }
}

/** A map. A text in the place of drums can be the name of a folder of them, so it is told what lists that. */
function mapIn(
  value: unknown,
  path: string,
  reader: FieldReader,
  meant: Meant,
): Fields | undefined {
  const sent = asMeant(value)
  if (isMap(sent)) return sent
  const [what, example] = meant
  const folder =
    meant === DRUMS && typeof sent === 'string'
      ? `. sound_folders with ${JSON.stringify({ in: sent })} tells what lies in a folder that is called so`
      : ''
  reader.wrong(path, `is ${shown(sent)}, where ${what} is meant, such as ${example}${folder}`)
  return undefined
}

function entriesIn(
  map: Fields | undefined,
  path: string,
  [what, [meant, example]]: readonly [what: string, meant: Meant],
  reader: FieldReader,
): readonly [word: string, on: unknown][] {
  const entries = Object.entries(map ?? {})
  if (map && entries.length === 0) {
    reader.wrong(path, `has no ${what} in it, where ${meant} is meant, such as ${example}`)
  }
  if (entries.length <= MOST_KEYS) return entries
  reader.wrong(path, `has ${entries.length} ${what}, and ${MOST_KEYS} is the most there can be`)
  return []
}

/** What is asked for on a drum or a key. */
function onKey(word: string, on: unknown, path: string, reading: Reading): AskedKey | undefined {
  const { reader, isChange = false } = reading
  if (isChange && on === null) return { word, path, isGone: true }
  if (isChange && isMap(on) && on.sound === undefined) {
    return { word, path, fields: changedIn(on, path, reading) }
  }
  if (Array.isArray(on) && on.length === 0) {
    const gone = isChange ? 'null takes it away' : 'What has none is left out'
    reader.wrong(path, `has no recording in it. ${gone}`)
    return undefined
  }
  const takes = takesIn(on, path, reading, MOST_TAKES)
  return takes && { word, path, takes }
}

const isMap = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

// --- Recordings ---------------------------------------------------------------------------

/** One recording, or several in a list. */
function takesIn(
  value: unknown,
  path: string,
  reading: Reading,
  most: number,
): readonly AskedTake[] | undefined {
  const { reader } = reading
  if (!Array.isArray(value)) {
    const take = takeIn(value, path, reading)
    return take && [take]
  }
  if (value.length === 0) {
    reader.wrong(path, 'has no recording in it, where a list of them is meant: ["low e","open a"]')
    return undefined
  }
  const list = reader.list(value, path, 'recordings', most) ?? []
  return list.flatMap((each, i) => takeIn(each, inside(path, i), reading) ?? [])
}

/** What a recording is called, or its id. A name of digits alone can come as the number that they are. */
function calledIn(value: unknown): string | undefined {
  const name = typeof value === 'number' ? String(value) : value
  return typeof name === 'string' && name.trim() !== '' ? name.trim() : undefined
}

function takeIn(value: unknown, path: string, reading: Reading): AskedTake | undefined {
  const { reader } = reading
  const own = calledIn(value)
  if (own !== undefined) return { path, sound: own }
  if (!isMap(value)) {
    reader.wrong(path, `is ${shown(value)}, where ${A_RECORDING} is meant`)
    return undefined
  }
  const { sound } = value
  const fields = fieldsIn(value, path, reading)
  const its = calledIn(sound)
  if (its !== undefined) return { path, sound: its, ...fields }
  if (sound === undefined) reader.wrong(path, 'names no recording: "sound" is its name or its id')
  else reader.wrong(inside(path, 'sound'), `is ${shown(sound)}, where ${A_RECORDING} is meant`)
  return undefined
}

/** What is asked for beside the recording. */
function fieldsIn(map: Fields, path: string, { reader, isKit = false }: Reading): TakeFields {
  reader.only(map, path, isKit ? ON_DRUMS : FIELDS, (key) => {
    if (key === 'loop') return NO_ROUND
    const value = map[key]
    if (!['cents', 'fine'].includes(key)) return undefined
    const cents = typeof value === 'number' ? value : -8
    return `"tune" takes them as a part of a half step: ${amount(cents)} cents are ${amount(cents / 100)}`
  })
  const numbers = Object.fromEntries(
    (Object.keys(NUMBERS) as (keyof typeof NUMBERS)[]).flatMap((field) => {
      const value = reader.number(map[field], inside(path, field), NUMBERS[field])
      return value === undefined ? [] : [[field, value]]
    }),
  ) as Omit<TakeFields, 'strength' | 'loop'>
  const { from = 0, to = Infinity } = numbers
  if (to <= from) {
    reader.wrong(path, `ends at ${amount(to)} s, before it begins at ${amount(from)} s`)
  }
  const strength = strengthIn(map.strength, inside(path, 'strength'), reader)
  const loop = isKit ? undefined : reader.flag(map.loop, inside(path, 'loop'))
  return { ...numbers, ...(strength && { strength }), ...(loop !== undefined && { loop }) }
}

/** Fields of a change to what is there, where null takes one back. That it goes round nowhere is taken back by a look at it. */
function changedIn(map: Fields, path: string, reading: Reading): ChangedFields {
  const isBack = (field: string): boolean => map[field] === null
  const kept = Object.fromEntries(Object.entries(map).filter(([field]) => !isBack(field)))
  const back = (reading.isKit ? ON_DRUMS : FIELDS).filter(
    (field) => field !== 'sound' && isBack(field),
  )
  return {
    ...fieldsIn(kept, path, reading),
    ...Object.fromEntries(back.map((field) => [field, field === 'loop' ? true : null])),
  }
}

/** The softest stroke and the hardest that a recording is for. */
function strengthIn(
  value: unknown,
  path: string,
  reader: FieldReader,
): TakeFields['strength'] | undefined {
  if (value === undefined) return undefined
  if (!Array.isArray(value) || value.length !== 2) {
    reader.wrong(
      path,
      `is ${shown(value)}, where the softest and the hardest stroke it is for are meant, such as [90,127]`,
    )
    return undefined
  }
  const rule = { what: 'a stroke', least: 1, most: 127, whole: true }
  const [low, high] = value.map((each, i) => reader.number(each, inside(path, i), rule))
  if (low === undefined || high === undefined) return undefined
  if (low <= high) return [low, high]
  reader.wrong(
    path,
    `is from ${low} to ${high}, and goes from the softest stroke it is for to the hardest, such as [${high},${low}]`,
  )
  return undefined
}

// --- Drums that end each other --------------------------------------------------------------

/** Which drums a stroke of one ends, by the words that the call has for them. */
export function stopsAsked(
  value: unknown,
  path: string,
  { reader, isChange = false }: Reading,
): AskedStops {
  type Entry = readonly [struck: string, ended: readonly string[] | null]
  const what = 'the drums that a stroke of it ends'
  const map = mapIn(value, path, reader, STOPS)
  const read = Object.entries(map ?? {}).flatMap(([struck, ended]): Entry[] => {
    if (isChange && ended === null) return [[struck, null]]
    const those: readonly unknown[] = Array.isArray(ended) ? ended : [ended]
    if (those.every((each) => typeof each === 'string')) return [[struck, those]]
    reader.wrong(
      inside(path, struck),
      `is ${shown(ended)}, where ${what} are meant, such as ${STOPS[1]}`,
    )
    return []
  })
  return Object.fromEntries(read)
}
