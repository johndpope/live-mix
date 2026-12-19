// What a call can say of a sound, field by field: read as the library keeps it,
// and held against the sound first, since from then on it stands over all that
// was heard. The length of a sound joins its tempo and its beats. Who says one
// of the two has said the other as well, so they are always kept as a pair.

import { keyName, noteName, rootName } from '../../library/entry'
import { reasonKept } from '../../library/library'
import {
  type Correction,
  type FactSource,
  type LibraryEntry,
  type LibrarySound,
  type SoundFamily,
  type SoundKey,
} from '../../library/types'
import { wholeBeats } from '../../library/whole-beats'
import { cleaned } from '../../library/words'
import { plainKey, readKey, readPitch } from '../music'
import { listed } from '../names'
import { amount, counted, quoted } from '../say'
import { isFileName } from './named'
import { secondsSaid } from './say-entry'

/** What many call a kit. */
export const DRUMS = 'drums'

/** What a call says of a sound. */
export interface SaidOf {
  readonly name?: string
  readonly family?: SoundFamily | typeof DRUMS
  readonly loop?: boolean
  readonly tempo?: number | null
  readonly beats?: number
  readonly key?: string | null
  readonly note?: string | null
  readonly tags?: readonly string[]
  readonly untag?: readonly string[]
  readonly rejected?: string | null
}

/** The same as it is kept, whoever said it. */
export type Kept = Omit<Correction, 'by'>

/** The slowest and the fastest that music is, in beats a minute. No search takes another tempo either. */
const SLOWEST = 20
const FASTEST = 300
/** A file is easily cut a little before its last beat is over: by so much of its length. */
const SHORT = 0.03
/** The longest name and tag that are kept, in letters. */
const LONGEST_NAME = 120
const LONGEST_TAG = 40

// --- In words ---------------------------------------------------------------------------------------

/** What is said of a sound and is one thing, in the order in which it is told. */
export const FIELDS = [
  'rejected',
  'family',
  'loop',
  'tempo',
  'beats',
  'key',
  'note',
  'name',
] as const
export type Field = (typeof FIELDS)[number]

/** Each of them in words, without those that there are none of. Two that read alike are the same. */
export type Words = Readonly<Partial<Record<Field, string>>>

/** What is said of something that nobody turned down. */
export const NOT_REJECTED = 'no'

const bpmSaid = (bpm: number): string => `${amount(Number(bpm.toFixed(2)))} BPM`

/** What is said, in words. */
export function inWords({ family, loop, tempo, beats, key, note, name, rejected }: Kept): Words {
  return {
    ...(rejected !== undefined && {
      rejected: rejected === null ? NOT_REJECTED : JSON.stringify(rejected),
    }),
    ...(family && { family }),
    ...(loop !== undefined && { loop: loop ? 'yes' : 'no' }),
    ...(typeof tempo === 'number' && { tempo: bpmSaid(tempo) }),
    ...(typeof beats === 'number' && { beats: amount(beats) }),
    ...(key && { key: keyName(key) }),
    ...(typeof note === 'number' && { note: noteName(note) }),
    ...(name !== undefined && { name: JSON.stringify(name) }),
  }
}

/** What is believed of an entry, in the same words. */
export function wordsOf(entry: LibraryEntry): Words {
  const { name, family, rejected } = entry
  const its = { name, family: family.value, rejected: rejected?.value ?? null }
  if (entry.type === 'instrument') return inWords(its)
  const { loop, tempo, beats, key, keyRoot, note } = entry
  const said = inWords({
    ...{ ...its, loop: loop.value, key: key?.value, note: note?.value },
    ...{ tempo: tempo?.value, beats: beats?.value },
  })
  return keyRoot ? { ...said, key: rootName(keyRoot.value) } : said
}

/** Who says so. Nobody keeps who gave a name. Of an instrument there is no more than this: the rest is of each recording. */
export function sourceOf(entry: LibraryEntry, field: Field): FactSource | undefined {
  if (field === 'name') return undefined
  if (entry.type === 'sound') {
    const root = field === 'key' ? entry.keyRoot : undefined
    return (root ?? entry[field])?.from
  }
  return field === 'family' || field === 'rejected' ? entry[field]?.from : undefined
}

// --- What is said ------------------------------------------------------------------------------------

/** What a call says as it is kept, with what there is to tell of how it was read, and all that cannot be. */
export interface ReadLabel {
  readonly said: Kept
  readonly notes: readonly string[]
  readonly wrong: readonly string[]
}

/** Reads what a call says of an entry. */
export function readLabel(asked: SaidOf, entry: LibraryEntry): ReadLabel {
  const wrong: string[] = []
  const notes: string[] = []
  const { loop } = asked
  const family = asked.family === DRUMS ? 'kit' : asked.family
  const name = asked.name === undefined ? undefined : nameIn(asked.name)
  if (name === '') wrong.push('"name" is empty. Without it the sound keeps the one it has.')
  const rejected = readWritten(asked.rejected, reasonKept)
  // The word null as a text would turn down what it was to bring back.
  if (rejected === '' || rejected === 'null') {
    wrong.push(
      `"rejected" is ${rejected === '' ? 'empty' : 'the text "null"'}. It is the reason in a few words, and {"rejected":null} says that it can be used.`,
    )
  }

  const [tag, untag] = [tidy(asked.tags), tidy(asked.untag)]
  const both = tag.filter((each) => untag.includes(each))
  if (both.length > 0) {
    wrong.push(
      `${listed(both.map(quoted))} is in "tags" and in "untag". Send it in one of the two.`,
    )
  }
  const said = {
    ...(name !== undefined && { name }),
    ...(family !== undefined && { family }),
    ...(tag.length > 0 && { tag }),
    ...(untag.length > 0 && { untag }),
    ...(rejected !== undefined && { rejected }),
  }
  if (entry.type === 'instrument') {
    if (asked.family === DRUMS) notes.push('"drums" is kept as "kit".')
    const others = (['loop', 'tempo', 'beats', 'key', 'note'] as const).filter(
      (field) => asked[field] !== undefined,
    )
    if (others.length > 0) {
      wrong.push(
        `This is an instrument, of which "name", "family", "tags", "untag" and "rejected" can be said. ${listed(others.map(quoted))} ${others.length === 1 ? 'is' : 'are'} said of one recording.`,
      )
    }
    return { said, notes, wrong }
  }

  if (family === 'kit') {
    wrong.push(
      `One recording is no "${String(asked.family)}": that is an instrument with a drum on each key. Several drums that play together in one are a "beat".`,
    )
  }
  const { tempo, beats } = readTime(asked, entry, wrong)
  const key = readWritten(asked.key, (text) => keyIn(text, wrong, notes))
  const note = readWritten(asked.note, (text) => noteIn(text, wrong))
  return {
    said: {
      ...said,
      ...(loop !== undefined && { loop }),
      ...(tempo !== undefined && { tempo }),
      ...(beats !== undefined && { beats }),
      ...(key !== undefined && { key }),
      ...(note !== undefined && { note }),
    },
    notes,
    wrong,
  }
}

/** A name as the library gives them. What a file ends with is in none, and a sound that is asked for with it is looked for without. */
function nameIn(text: string): string {
  const name = cleaned(text, LONGEST_NAME)
  return isFileName(name) ? name.slice(0, name.lastIndexOf('.')) : name
}

/** Tags as the library keeps them, each once. */
const tidy = (tags: readonly string[] = []): string[] =>
  [...new Set(tags.map((tag) => cleaned(tag, LONGEST_TAG).toLowerCase()))].filter(
    (tag) => tag !== '',
  )

const readWritten = <T>(
  written: string | null | undefined,
  read: (text: string) => T | undefined,
): T | null | undefined => (typeof written === 'string' ? read(written) : written)

function keyIn(text: string, wrong: string[], notes: string[]): SoundKey | undefined {
  const key = readKey(text)
  if (!key) {
    wrong.push(
      `${quoted(text)} is no key. One is written as "G minor", "Bb" or "F# dorian", and {"key":null} says that it has none.`,
    )
    return undefined
  }
  const plain = plainKey(key)
  if (plain.root !== key.root) {
    notes.push(`${quoted(text)} is kept as ${keyName(plain)}, which has the same notes.`)
  } else if (plain.mode !== key.scale) {
    notes.push(`${quoted(text)} is kept as ${keyName(plain)}.`)
  }
  return plain
}

function noteIn(text: string, wrong: string[]): number | undefined {
  const note = readPitch(text)
  if (note === undefined) {
    wrong.push(
      `${quoted(text)} is no note. One is written with its octave, as "A2" or "F#3", C4 being the middle C, and {"note":null} says that it has none.`,
    )
  }
  return note
}

// --- Its tempo and its beats ---------------------------------------------------------------------------

const isTempo = (bpm: number): boolean => bpm >= SLOWEST && bpm <= FASTEST
const IN_MUSIC = `music has ${SLOWEST} to ${FASTEST} beats in a minute`
// As it is sent: the word null as a text is no tempo.
const NO_TEMPO = '{"tempo":null} says that it has none.'

/** How many beats go into a length at a tempo. */
const beatsIn = (seconds: number, bpm: number): number => (seconds * bpm) / 60
/** The whole ones of them, of which the last is over when the sound is, or while it rings on. */
const wholeIn = (seconds: number, bpm: number): number =>
  wholeBeats(seconds, bpm) ?? Math.floor(beatsIn(seconds, bpm))

type Time = Pick<Kept, 'tempo' | 'beats'>

/** The tempo and the beats that follow from what is said of the two, whatever was said of them before. */
function readTime({ tempo, beats }: SaidOf, sound: LibrarySound, wrong: string[]): Time {
  const issues = [
    ...(typeof tempo === 'number' && !isTempo(tempo)
      ? [`"tempo" is ${amount(tempo)}, and ${IN_MUSIC}. ${NO_TEMPO}`]
      : []),
    ...(beats !== undefined && beats < 1
      ? [`"beats" is ${amount(beats)}, and it has 1 at the least. ${NO_TEMPO}`]
      : []),
  ]
  wrong.push(...issues)
  if (issues.length > 0) return {}
  if (beats !== undefined) return timeOfBeats(beats, tempo, sound, wrong)
  if (typeof tempo === 'number') return timeOfTempo(tempo, sound)
  return tempo === null ? { tempo, beats: null } : {}
}

/** A tempo that is said alone, with the beats that it makes. */
function timeOfTempo(tempo: number, { heard: { seconds }, beats }: LibrarySound): Time {
  const { value, from } = beats ?? {}
  // Those that are known can be all of them, where it only rings on after the last.
  if (value === wholeIn(seconds, tempo)) return { tempo, beats: value }
  // What somebody said of them before would stand beside this tempo, and so would that there are none.
  // Only the first can be seen here, so those that this tempo makes are always sent along.
  const whole = wholeBeats(seconds, tempo)
  return whole !== null || from === 'person' || from === 'model'
    ? { tempo, beats: whole }
    : { tempo }
}

/** Beats with the tempo that they make, or with the one that is said of them. */
function timeOfBeats(
  beats: number,
  tempo: number | null | undefined,
  { heard: { seconds }, tempo: known }: LibrarySound,
  wrong: string[],
): Time {
  const count = counted(beats, 'beat')
  const long = secondsSaid(seconds)
  const own = Math.round((beats * 6000) / seconds) / 100
  if (tempo === null) {
    wrong.push(
      `"tempo" says that it has no tempo, and "beats" that it has ${count}, which in ${long} are ${bpmSaid(own)}. Leave out the one that is not so.`,
    )
    return {}
  }
  if (tempo !== undefined) {
    const takes = (beats * 60) / tempo
    if (takes <= seconds * (1 + SHORT)) return { tempo, beats }
    const there = Number(beatsIn(seconds, tempo).toFixed(1))
    wrong.push(
      `${count} at ${bpmSaid(tempo)} take ${secondsSaid(takes)}, and it is ${long} long. In that, ${count} are ${bpmSaid(own)}, and at ${bpmSaid(tempo)} there are ${amount(there)}.`,
    )
    return {}
  }
  // The tempo that is known holds where the sound only rings on after its last beat.
  if (known && wholeIn(seconds, known.value) === beats) return { tempo: known.value, beats }
  if (isTempo(own)) return { tempo: own, beats }
  const ringsOn =
    own < SLOWEST
      ? ' Where it rings on for long after the last of them, send its "tempo" as well.'
      : ''
  wrong.push(
    `${count} in ${long} would be ${bpmSaid(own)}, and ${IN_MUSIC}. ${holdsSaid(seconds)}${ringsOn}`,
  )
  return {}
}

/** How many beats a length can have in music. */
function holdsSaid(seconds: number): string {
  const least = Math.max(1, Math.ceil(beatsIn(seconds, SLOWEST)))
  const most = Math.floor(beatsIn(seconds, FASTEST))
  const holds = most < 1 ? 'is too short for one' : `holds ${least} to ${counted(most, 'beat')}`
  return `A sound of ${secondsSaid(seconds)} ${holds}.`
}
