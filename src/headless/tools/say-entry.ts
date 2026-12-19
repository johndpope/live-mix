// What there is to say of a sound of a person's own in one line: what a piece
// calls it by, what it is, how it goes round, what a piece has to do to it, and
// where it lies. A search, the list of a folder and a correction say it alike.

import { keyName, noteName, rootName } from '../../library/entry'
import {
  type FitPlan,
  keyToLeave,
  leavesSaid,
  type LoopFacts,
  planFit,
  semitonesBetween,
} from '../../library/fit'
import { isHeld, loopOf } from '../../library/loop'
import { type SoundQuery } from '../../library/search'
import {
  type LibraryEntry,
  type LibraryInstrument,
  type LibrarySound,
  type PieceKey,
  SOUND_FAMILIES,
} from '../../library/types'
import { keyToMeet, readKey } from '../music'
import { listed } from '../names'
import { entriesSaid, tuneOf } from '../piece/shelf'
import { drumsOf } from '../piece/shelf-kit'
import { listedShort } from '../report/say'
import { amount, counted, cutAt, quoted } from '../say'
import { type ToolLibrary } from './library'
import { folderOf } from './named'

/** The piece that a sound is for, as far as it is known. */
export type ForPiece = NonNullable<SoundQuery['piece']>

/** The piece that a call names, or what is wrong with how it does. */
export function pieceNamed({
  tempo,
  key,
}: {
  readonly tempo?: number
  readonly key?: string
}): ForPiece | string {
  if (key === undefined) return { bpm: tempo }
  const read = readKey(key)
  return read
    ? { bpm: tempo, key: keyToMeet(read) }
    : `${quoted(key)} is no key. One is written as "D minor", "Bb" or "F# dorian".`
}

/** Less sure than this, a fact is said with a "perhaps". */
export const SURE = 0.6
/** How much of where a sound lies is said: so many folders, and no more letters than this. */
const FOLDERS = 4
const PLACE_LETTERS = 80
/** How many drums of a kit are named. */
export const DRUMS_NAMED = 6
/** A change of length that nobody hears, as a part of it. */
const SAME = 0.005

/** What a search says of a sound that its line does not say already. */
const WORTH_SAYING = /^tagged | than most of its kind$|^a recording of |^away:/

/** An entry in one line. `why` is what a search found it by, and `folder` where it lies, for whoever tells of many. */
export function entryLine(
  library: ToolLibrary,
  entry: LibraryEntry,
  {
    piece,
    why = [],
    folder = folderOf(library, entry),
  }: {
    readonly piece?: ForPiece
    readonly why?: readonly string[]
    readonly folder?: string
  } = {},
): string {
  const what = [
    ...turnedDownSaid(entry),
    ...(entry.type === 'sound' ? soundSaid(entry) : instrumentSaid(library, entry)),
  ]
  const fit = piece && entry.type === 'sound' ? fitSaid(entry, piece) : undefined
  const place = placeSaid(folder)
  const said = [entry.name, ...what, place].join(' ').toLowerCase()
  const more = why.filter(
    (each) => WORTH_SAYING.test(each) && !said.includes(each.replace(/^tagged /, '').toLowerCase()),
  )
  const isOwn = entry.type === 'instrument' && entry.own?.version !== undefined && place === ''
  const where = isOwn ? 'made here' : `in ${JSON.stringify(place)}`
  const all = [...what, ...(fit === undefined ? [] : [fit]), ...more, where]
  return `${entry.id} ${quoted(entry.name)}: ${all.join(', ')}`
}

/** One thing that is said, and how sure it is. Nothing is said where there is nothing to say. */
type Said = { readonly said: string; readonly sure: number } | null | undefined

/** Facts in a row. A doubt is said once for all that follow one another and were hardly told. */
function inARow(facts: readonly Said[]): string {
  let isDoubted = false
  return facts
    .flatMap((fact) => {
      if (!fact) return []
      const was = isDoubted
      isDoubted = fact.sure < SURE
      return [isDoubted && !was ? `perhaps ${fact.said}` : fact.said]
    })
    .join(' ')
}

/** A length of time: to the hundredth where it is short, and to the second where it is long. */
export const secondsSaid = (seconds: number): string =>
  `${Number(seconds.toFixed(seconds < 1 ? 2 : seconds < 60 ? 1 : 0))} s`

/** From one note to another: `C2 to C6`. */
export const notesSaid = ([low, high]: readonly [low: number, high: number]): string =>
  `${noteName(low)} to ${noteName(high)}`

/** Which notes a recording can be asked for. A tune that goes past them is refused, so it is told before one is written. */
export const tuneSaid = (notes: Parameters<typeof notesSaid>[0] | undefined): string[] =>
  notes ? [`plays ${notesSaid(notes)}`] : []

/** From this length on a recording is played once from its start, and is not struck again and again, in seconds. */
const LONG_SEC = 4
/** What a section has to let a recording run, and to strike it. */
export const RUN = '{"hold":true}'
export const STRUCK = '"x... x..."'

/** What a section has for a recording of this length that does not go round. */
export const playedOnce = (seconds: number): string => (seconds < LONG_SEC ? STRUCK : RUN)

/** What it can have in the place of that, for something that was made and has a note. */
export const tunePlayed = (notes: Parameters<typeof notesSaid>[0] | undefined): string =>
  notes ? `, or notes from ${notesSaid(notes)} to play it higher and lower` : ''

/** How a section strikes a kit: its kick with a snare against it, or else the first two drums it has. */
export function stepsOf(drums: readonly string[]): string {
  const first = drums.find((drum) => drum.includes('kick')) ?? drums[0]
  const others = drums.filter((drum) => drum !== first)
  const second = others.find((drum) => /snare|clap/.test(drum)) ?? others.at(0)
  const steps = { [first]: 'x... x...', ...(second !== undefined && { [second]: '.... x...' }) }
  return JSON.stringify({ steps })
}

/** That it cannot be played now and why, with others like it that can and may be told of. Nothing where it can. */
export async function awaySaid(
  library: ToolLibrary,
  id: string,
  isLeft: (id: string) => boolean = () => true,
): Promise<string[]> {
  const missing = await library.missing(id)
  if (!missing) return []
  const near = entriesSaid(library, missing.near.filter(isLeft))
  const said = `it cannot be played now: ${missing.said}`
  return [near.length === 0 ? said : `${said.replace(/\.$/, '')}. Near to it: ${near.join(', ')}`]
}

// --- What it is -------------------------------------------------------------------------

/** That it was turned down, by whom and why. It comes before all else, since the rest is then of no use. */
function turnedDownSaid({ rejected }: LibraryEntry): string[] {
  if (!rejected) return []
  const { from, value } = rejected
  const why = value === '' ? '' : ` (${JSON.stringify(value)})`
  return [`not to be used, as ${from === 'person' ? 'a person' : 'a model'} said${why}`]
}

const familySaid = ({ family: { value, sure } }: LibraryEntry): string =>
  value === 'unknown' ? 'of a kind that nobody knows' : inARow([{ said: value, sure }])

function soundSaid(sound: LibrarySound): string[] {
  return [
    familySaid(sound),
    playedSaid(sound),
    secondsSaid(sound.heard.seconds),
    ...tuneSaid(tuneOf(sound)),
  ]
}

/** How it is played: once, for as long as it is wanted, or round. */
function playedSaid(sound: LibrarySound): string {
  const { note, key, keyRoot } = sound
  // Of a root alone it is said what nobody knows, which is all the doubt there is to say.
  const inKey = keyRoot
    ? { said: `in ${rootName(keyRoot.value)}`, sure: 1 }
    : key && { said: `in ${keyName(key.value)}`, sure: key.sure }
  const loop = loopOf(sound)
  if (loop === 'bed') return 'goes on with no beat'
  if (loop !== undefined) {
    return inARow([{ said: 'loop', sure: sound.loop.sure }, beatSaid(sound), inKey])
  }
  const what = { said: isHeld(sound) ? 'a note that can be held' : 'one-shot', sure: 1 }
  return inARow([what, note ? { said: `at ${noteName(note.value)}`, sure: note.sure } : inKey])
}

/** How many beats a loop has and how fast they go, as far as either is known. */
function beatSaid({ beats, tempo }: LibrarySound): Said {
  if (!beats && !tempo) return { said: 'of no tempo that is known', sure: 1 }
  const count = beats && `of ${counted(beats.value, 'beat')}`
  const speed = tempo && `at ${amount(Number(tempo.value.toFixed(1)))} BPM`
  // The one follows from the other, so the surer of them says how sure both are.
  const sure = Math.max(beats?.sure ?? 0, tempo?.sure ?? 0)
  return { said: [count, speed].filter(Boolean).join(' '), sure }
}

/**
 * The other thing that an instrument may be, such as ` or piano`: where nobody is sure of
 * its family, a tag can have it. Nothing where there is none.
 */
export function orKind({ family: { value, sure }, tags }: LibraryInstrument): string {
  const isOther = (tag: string): boolean => tag !== value && Object.hasOwn(SOUND_FAMILIES, tag)
  const other = value !== 'unknown' && sure < SURE ? tags.find(isOther) : undefined
  return other === undefined ? '' : ` or ${other}`
}

/**
 * Out of how much an instrument is made: `4 recordings`, or `6 strokes of one recording`
 * where a longer one has several of its notes.
 */
function outOf(library: ToolLibrary, { zones }: LibraryInstrument): string {
  const sounds = [...new Set(zones.map(({ sound }) => sound))]
  // Each stroke is a sound of its own to the library, and lies in a stretch of the file it was cut from.
  const recordings = new Set(
    sounds.map((id) => {
      const cut = library.get(id)?.places.find(({ stretch }) => stretch)
      return cut ? `${cut.folder}\n${cut.path}` : id
    }),
  ).size
  if (recordings === sounds.length) return counted(recordings, 'recording')
  const whose = recordings === 1 ? 'one recording' : counted(recordings, 'recording')
  return `${counted(sounds.length, 'stroke')} of ${whose}`
}

function instrumentSaid(library: ToolLibrary, instrument: LibraryInstrument): string[] {
  const { lowNote, highNote } = instrument
  const drums = drumsOf(library, instrument)
  if (drums) {
    const names = Object.keys(drums)
    return [`a kit of ${counted(names.length, 'drum')}: ${listedShort(names, DRUMS_NAMED)}`]
  }
  return [
    `${familySaid(instrument)}${orKind(instrument)}`,
    `an instrument of ${outOf(library, instrument)}`,
    notesSaid([lowNote, highNote]),
  ]
}

// --- What a piece has to do to it ---------------------------------------------------------

/**
 * Whether a sound has a note and the key of a piece says nothing of it: one note can be played
 * as any other. What a drum or a noise is at is no note of a piece.
 */
const isForAnyKey = ({ family, note, key }: LibrarySound): boolean =>
  Boolean(note) && !key && !['drums', 'effects'].includes(SOUND_FAMILIES[family.value])

/** How a sound comes to the tempo and the key of a piece. Undefined where there is nothing to say of that. */
export function fitSaid(sound: LibrarySound, { bpm, key }: ForPiece): string | undefined {
  const loop = loopOf(sound)
  if (loop === 'bed') return undefined
  if (loop === undefined) return key && isForAnyKey(sound) ? 'goes into any key' : undefined
  if (bpm === undefined) return key && keyFit(loop, key)
  const plan = planFit(loop, { bpm, key })
  if ('refused' in plan) return `does not go round at ${amount(bpm)} BPM`
  return [
    `fits the piece ${changesSaid(plan)}`,
    ...(sound.beats?.value === plan.beats ? [] : [`counted as ${counted(plan.beats, 'beat')}`]),
    ...(key ? ifSaid(loop, key) : []),
  ].join(', ')
}

/** What is not known of the key of a loop: any of it, or whether it is in the mode that it was taken in. */
function ifSaid(loop: LoopFacts, wanted: PieceKey): string[] {
  if (loop.key !== undefined) return []
  const taken = keyToLeave(loop, wanted)
  return [taken ? `if it is in ${leavesSaid(loop, wanted)}` : 'its key is not known for sure']
}

/** What is changed of a loop: `4% faster and 2 semitones up`. */
function changesSaid({ ratio, semitones }: FitPlan): string {
  const faster = 1 / ratio - 1
  const changes = [
    ...(Math.abs(faster) > SAME
      ? [`${Math.round(100 * Math.abs(faster))}% ${faster > 0 ? 'faster' : 'slower'}`]
      : []),
    ...(semitones === 0 ? [] : [moveSaid(semitones)]),
  ]
  return changes.length === 0 ? 'as it is' : listed(changes)
}

const moveSaid = (semitones: number): string =>
  `${counted(Math.abs(semitones), 'semitone')} ${semitones > 0 ? 'up' : 'down'}`

function keyFit(loop: LoopFacts, wanted: PieceKey): string | undefined {
  const key = keyToLeave(loop, wanted)
  if (key === null) return undefined
  const semitones = key && semitonesBetween(key, wanted)
  const fits =
    semitones === 0
      ? `has the notes of ${keyName(wanted)}`
      : semitones && `${moveSaid(semitones)} to ${keyName(wanted)}`
  return [...(fits ? [fits] : []), ...ifSaid(loop, wanted)].join(', ')
}

// --- Where it lies ---------------------------------------------------------------------------

/**
 * The folders right over an entry, out of all that it lies in. A search takes them as they are
 * said here, so they are only cut off at an end.
 */
export function placeSaid(folder: string): string {
  const folders = folder.split('/').slice(-FOLDERS)
  while (folders.length > 1 && folders.join('/').length > PLACE_LETTERS) folders.shift()
  return cutAt(folders.join('/'), PLACE_LETTERS)
}
