// What an instrument is to be made of, worked out from what a call says: which
// recording lies on which key, which strokes each is for, and which drum ends
// which. Nothing is measured yet, so what is wrong in a call is told at once.

import { noteName } from '../../library/entry'
import { type Noted } from '../../library/instruments/heard-keys'
import { type OwnKey, type Stops } from '../../library/instruments/own'
import { withStrengths } from '../../library/instruments/strengths'
import { readName } from '../../library/names'
import { type LibrarySound } from '../../library/types'
import { type FieldReader, inside } from '../fields'
import { readPitch } from '../music/pitch'
import { listed, nearestNames, plainName, REFUSED_KEYS } from '../names'
import { listedShort } from '../report/say'
import { quoted } from '../say'
import { drumMeant, drumsMeant, type DrumWord, hatOf } from './drum-words'
import {
  type AskedKey,
  type AskedStops,
  type AskedTake,
  drumsAsked,
  MOST_KEYS,
  notesAsked,
  stopsAsked,
} from './instrument-fields'
import { type Finding, type Part, soundsOf, takeOf, type Unmeasured } from './instrument-recordings'

/** A recording of an instrument that is to be made, with where the call has it. */
export interface PlannedTake extends Unmeasured {
  readonly path?: string
}

/** One whose key is to be heard, with what else there is to tell it. */
export interface NotedTake extends PlannedTake, Pick<Noted, 'known' | 'called'> {}

/** A key of it. The ones that it is played on are there where they stay as they were. */
export interface PlannedKey extends Pick<OwnKey, 'key' | 'drum'> {
  /** Where the call has it. One that a change does not name has no such place. */
  readonly path?: string
  readonly low?: number
  readonly high?: number
  readonly takes: readonly PlannedTake[]
}

/** Keys with their recordings, or recordings whose keys are to be heard. */
export type Plan = (
  { readonly keys: readonly PlannedKey[] } | { readonly heard: readonly NotedTake[] }
) & {
  readonly stops: Stops
  /** What was done to what the call says, each in a sentence. What is measured has more. */
  readonly right: readonly string[]
}

/** The keys of the drums of a kit by their names. */
export type Drums = Readonly<Record<string, number>>

/** So many drums of a kit are named where one that is asked for is none of them. */
const NAMED = 12
/** What a key is told in the place of a drum: whoever plays the kit writes names in its steps. */
const NO_KEY =
  'is a key, and steps play the drums of a kit by their names, such as "kick", "snare" and "closed hat". Each lies on its key by itself. What is played by notes has "notes"'

// --- A whole one ----------------------------------------------------------------------------

/** A kit, by the drums that a call has. */
export async function kitPlanned(
  { drums, stops }: { readonly drums: unknown; readonly stops?: unknown },
  finding: Finding,
): Promise<Plan> {
  const { reader } = finding
  const asked = drumsAsked(drums, 'drums', { reader })
  const meant = drumsNamed(asked, {}, reader)
  const ends = stops === undefined ? undefined : stopsAsked(stops, 'stops', { reader })
  const keys = await keysPlanned(asked, meant, 'drum', finding)
  const there = Object.fromEntries([...meant.values()].map(({ name, key }) => [name, key]))
  return {
    ...toldApart(keys, reader),
    stops: ends ? stopsMeant(ends, there, 'stops', reader) : stopsOfHats(there),
  }
}

/** An instrument with notes: each recording on its key, or all of them to be heard. */
export async function notesPlanned(notes: unknown, finding: Finding): Promise<Plan> {
  const asked = notesAsked(notes, 'notes', finding) ?? { keys: [] }
  if ('keys' in asked) {
    const places = new Map(asked.keys.map(({ word, key }) => [word, { key }]))
    const keys = await keysPlanned(asked.keys, places, 'note', finding)
    return { ...toldApart(keys, finding.reader), stops: {} }
  }
  const sounds = await soundsOf(asked.heard, 'note', finding)
  return {
    heard: [...sounds].map(([take, sound]) => ({
      ...takePlanned(take, sound),
      ...notedOf(take, sound),
    })),
    ...{ stops: {}, right: [] },
  }
}

// --- Keys -----------------------------------------------------------------------------------

/** The keys that a call has recordings for, with these found. `places` has the key of each word, and the name of its drum. */
export async function keysPlanned(
  asked: readonly AskedKey[],
  places: ReadonlyMap<string, { readonly key: number; readonly name?: string }>,
  part: Part,
  finding: Finding,
): Promise<readonly PlannedKey[]> {
  const given = asked.flatMap((each) => ('takes' in each ? [each] : []))
  const sounds = await soundsOf(
    given.flatMap(({ takes }) => takes),
    part,
    finding,
  )
  return given.flatMap(({ word, path, takes }): PlannedKey[] => {
    const place = places.get(word)
    const found = takes.flatMap((take) => {
      const sound = sounds.get(take)
      return sound ? [takePlanned(take, sound)] : []
    })
    // Whatever is missing here was told.
    if (!place || found.length === 0) return []
    const { key, name } = place
    return [{ key, path, ...(name !== undefined && { drum: name }), takes: found }]
  })
}

/** A recording as it goes into an instrument. */
const takePlanned = (asked: AskedTake, sound: LibrarySound): PlannedTake => ({
  take: takeOf(asked, sound),
  path: asked.path,
})

/** What the library and a name say of the note of a recording, which is so of all of it and of no part. */
function notedOf(
  { from, to }: AskedTake,
  { note, name, places }: LibrarySound,
): Pick<NotedTake, 'known' | 'called'> {
  if (from !== undefined || to !== undefined) return {}
  const { midi } = readName(places.at(0)?.path ?? name).note?.value ?? {}
  return { ...(note && { known: note }), ...(typeof midi === 'number' && { called: midi }) }
}

/** Keys with the strokes that each of their recordings is for, where a call says that of some. */
export function toldApart(
  keys: readonly PlannedKey[],
  reader: FieldReader,
): Pick<Extract<Plan, { readonly keys: unknown }>, 'keys' | 'right'> {
  const right: string[] = []
  const apart = keys.map((own): PlannedKey => {
    if (own.path === undefined) return own
    const its = withStrengths(own.takes.map(({ take }) => take))
    if ('wrong' in its) {
      reader.wrong(own.path, its.wrong)
      return own
    }
    const { takes, said } = its
    if (said !== undefined) right.push(`${own.drum ?? noteName(own.key)}: ${said}`)
    return { ...own, takes: own.takes.map((one, i) => ({ ...one, take: takes[i] })) }
  })
  return { keys: apart, right }
}

// --- Drums ---------------------------------------------------------------------------------

/** The drums that some words mean in a kit that has those of `there` already. */
export function drumsNamed(
  asked: readonly AskedKey[],
  there: Drums,
  reader: FieldReader,
): ReadonlyMap<string, DrumWord> {
  const meant = drumsMeant(
    asked.map(({ word }) => word),
    there,
  )
  const named = new Map<string, DrumWord>()
  let free = MOST_KEYS - Object.keys(there).length
  for (const { word, path } of asked) {
    if (plainName(word) === '') {
      reader.wrong(path, `is ${quoted(word)}, and the name of a drum has a letter or a digit in it`)
      continue
    }
    if (readPitch(word) !== undefined && !Object.hasOwn(there, word)) {
      reader.wrong(path, NO_KEY)
      continue
    }
    const drum = meant.get(word)
    if (!drum) continue
    if ('near' in drum) {
      const near = listed(drum.near.map(quoted), 'or')
      const own = quoted(`${word} 1`)
      reader.wrong(path, `is no drum. Was ${near} meant? A name of your own can be ${own}`)
      continue
    }
    const { name, isKnown } = drum
    if (REFUSED_KEYS.includes(name)) {
      reader.wrong(path, 'is a key no document can use, so no steps could play it')
      continue
    }
    const [other] = [...named].flatMap(([each, its]) => (its.name === name ? [each] : []))
    if (other !== undefined) {
      const both = `${quoted(other)} and ${quoted(word)} are one drum`
      const another = quoted(`${name} 2`)
      reader.wrong(
        path,
        `${both}. Give it both in a list, which is played in turn, or call one ${another}`,
      )
      continue
    }
    if (!Object.hasOwn(there, name)) free -= 1
    if (free < 0) {
      reader.wrong(path, `is one more than the ${MOST_KEYS} drums that a kit has keys for`)
      continue
    }
    named.set(word, drum)
    if (!isKnown) {
      const only = `no drum is known by that word, so steps write ${quoted(name)} for it`
      reader.mended(path, only)
    }
  }
  return named
}

/** The drum of a kit that a word means, or none, which is told. */
export function drumIn(
  word: string,
  path: string,
  there: Drums,
  reader: FieldReader,
): string | undefined {
  const found = drumMeant(word, there)
  if (found === undefined) {
    const names = Object.keys(there)
    const has = `, which has ${listedShort(names, NAMED)}`
    const near = (): string[] => nearestNames(word, names)
    reader.wrong(path, `${quoted(word)} is no drum of this kit`, near, has)
  }
  return found
}

/** Which hats end which, where nobody says it: an open one goes when it is closed, by a stick or by the foot. */
export function stopsOfHats(there: Drums): Stops {
  const names = Object.keys(there)
  const open = names.filter((name) => hatOf(name) === 'open')
  const closing = names.filter((name) => ['closed', 'pedal'].includes(hatOf(name) ?? ''))
  return open.length === 0 ? {} : Object.fromEntries(closing.map((name) => [name, open]))
}

/** Which drums end which, as a call says it. A list with none in it is for one that ends none. */
export function stopsMeant(
  asked: AskedStops,
  there: Drums,
  path: string,
  reader: FieldReader,
): Stops {
  const meant = Object.entries(asked).flatMap(([word, ended]) => {
    const at = inside(path, word)
    const struck = drumIn(word, at, there, reader)
    const those = (ended ?? []).flatMap((each) => drumIn(each, at, there, reader) ?? [])
    return struck === undefined ? [] : [[struck, [...new Set(those)]] as const]
  })
  return Object.fromEntries(meant)
}
