// What an entry of the library is known by, and what is kept of it. A sound's id
// is a hash of its samples, so the same sound is the same entry under any name,
// in any folder and in two places at once, and what a person said of it finds it
// again after the file has moved.
//
// A kept file can be damaged, or written by a later version, or be another file
// altogether. So it is read field by field, against the same types it was
// written from, and what does not fit is left out and counted.

import { type Followed } from './heirs'
import {
  SOUND_FAMILIES,
  type Correction,
  type Fact,
  type FactSource,
  type FileFacts,
  type Heard,
  type HeardSound,
  type InstrumentZone,
  type LibraryInstrument,
  type OwnFacts,
  type SoundFamily,
  type SoundFormat,
  type SoundHeader,
  type SoundKey,
  type SoundPlace,
  type SoundStretch,
} from './types'

// --- Ids ---------------------------------------------------------------------------------

// Both numbers, and the step they are used in, are those of the published specification of xxHash, by Yann Collet.
const MIX_A = 0x9e3779b1
const MIX_B = 0x85ebca77

/** Letters and digits that are not taken for one another. Each stands for five bits. */
const ALPHABET = 'abcdefghijklmnopqrstuvwxyz234567'

/**
 * The id of a run of words of 32 bits: sixty bits of their hash as twelve
 * letters and digits. Four sums run side by side, each a one-to-one step for
 * every word, so one changed bit always changes one of them.
 */
function idOf(runs: readonly Uint32Array[]): string {
  let a = 1
  let b = 2
  let c = 3
  let d = 4
  for (const words of runs) {
    const whole = words.length - (words.length % 4)
    for (let i = 0; i < whole; i += 4) {
      a = (a + Math.imul(words[i], MIX_B)) | 0
      a = Math.imul((a << 13) | (a >>> 19), MIX_A)
      b = (b + Math.imul(words[i + 1], MIX_B)) | 0
      b = Math.imul((b << 13) | (b >>> 19), MIX_A)
      c = (c + Math.imul(words[i + 2], MIX_B)) | 0
      c = Math.imul((c << 13) | (c >>> 19), MIX_A)
      d = (d + Math.imul(words[i + 3], MIX_B)) | 0
      d = Math.imul((d << 13) | (d >>> 19), MIX_A)
    }
    for (let i = whole; i < words.length; i += 1) {
      const next = (a + Math.imul(words[i], MIX_B)) | 0
      a = b
      b = c
      c = d
      d = Math.imul((next << 13) | (next >>> 19), MIX_A)
    }
  }
  // Every sum reaches every bit of the two that are kept.
  for (let round = 0; round < 3; round += 1) {
    a = scrambled(a + d)
    b = scrambled(b + a)
    c = scrambled(c + b)
    d = scrambled(d + c)
  }
  return `lib:${letters(c)}${letters(d)}`
}

function scrambled(word: number): number {
  let mixed = word | 0
  mixed = Math.imul(mixed ^ (mixed >>> 16), MIX_B)
  mixed = Math.imul(mixed ^ (mixed >>> 13), MIX_A)
  return mixed ^ (mixed >>> 16)
}

/** Thirty bits of a word as six letters. */
function letters(word: number): string {
  let text = ''
  for (let shift = 0; shift < 30; shift += 5) text += ALPHABET[(word >>> shift) & 31]
  return text
}

/**
 * The id of a sound: `lib:` and twelve letters and digits, from every bit of
 * every sample, the rate, and how many channels and frames there are.
 */
export function soundId(audio: readonly Float32Array[], sampleRate: number): string {
  const frames = audio.length > 0 ? audio[0].length : 0
  const bits = audio.map(
    (channel) => new Uint32Array(channel.buffer, channel.byteOffset, channel.length),
  )
  return idOf([Uint32Array.of(sampleRate, audio.length, frames), ...bits])
}

/** The id of something made of other entries, from a text that says what it is made of. */
export function idOfText(text: string): string {
  return idOf([Uint32Array.from(text, (sign) => sign.codePointAt(0) ?? 0)])
}

/** Whether a text has the form of an id. */
export function isId(text: string): boolean {
  return /^lib:[a-z2-7]{12}$/.test(text)
}

// --- Notes and keys in words ----------------------------------------------------------------

const PITCHES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']

/** A pitch class by its usual name: 10 is Bb. */
export function pitchClassName(pitchClass: number): string {
  return PITCHES[((pitchClass % 12) + 12) % 12]
}

/** A key that is known by its root alone. */
export const rootName = (root: number): string =>
  `${pitchClassName(root)}, major or minor not heard`

/** A MIDI note by its name, 60 being C4. */
export function noteName(note: number): string {
  const whole = Math.round(note)
  return `${pitchClassName(whole)}${String(Math.floor(whole / 12) - 1)}`
}

/** A key by its name: D minor. */
export { keyName } from './keys'

// --- What is kept of a library ----------------------------------------------------------------

/** A sound as it is kept: what was read and heard, and where. What is believed of it is judged anew. */
export interface KeptSound {
  readonly id: string
  readonly header: SoundHeader
  readonly heard: HeardSound
  /** The name it was given, for a file whose own says nothing. */
  readonly name?: string
  /** One at the least. */
  readonly places: readonly SoundPlace[]
  /** True when another file lies at its only place now. */
  readonly replaced?: boolean
}

/** A file that could not be read, and why, in a sentence. */
export interface UnreadFile {
  readonly place: SoundPlace
  readonly reason: string
}

/** All that was read of a person's folders. A scan can make it again. */
export interface LibraryIndex {
  readonly version: 1
  readonly sounds: readonly KeptSound[]
  /** Those with a file of their own. The ones that names make are found again. */
  readonly instruments: readonly LibraryInstrument[]
  readonly unreadable: readonly UnreadFile[]
  /** Which of those that names make took the place of which. Absent where none did. */
  readonly followed?: readonly Followed[]
}

/** All that people and models said. Nothing can make it again. */
export interface LibraryCorrections {
  readonly version: 1
  readonly corrections: readonly { readonly id: string; readonly said: readonly Correction[] }[]
}

/** What could be read of the two, and how many things in them could not. */
export interface Kept extends Omit<LibraryIndex & LibraryCorrections, 'version'> {
  readonly leftOut: number
}

/** Counts what is left out. */
interface Lost {
  count: number
}

/** Gives the value when it is of the type, and undefined when it is anything else. */
type Read<T> = (value: unknown, lost: Lost) => T | undefined

/** How each field of a type is read. One that may be missing is left out when it is malformed. */
type Fields<T> = {
  readonly [K in keyof T]-?: undefined extends T[K]
    ? { readonly maybe: Read<Exclude<T[K], undefined>> }
    : Read<T[K]>
}

const maybe = <T>(read: Read<T>) => ({ maybe: read })

/** Takes a type's own fields out of an object, and nothing else that is in it. */
function record<T>(fields: Fields<T>): Read<T> {
  const all = Object.entries<Read<unknown> | { readonly maybe: Read<unknown> }>(fields)
  return (value, lost) => {
    if (typeof value !== 'object' || value === null) return undefined
    const given = value as Readonly<Record<string, unknown>>
    const made: Record<string, unknown> = {}
    for (const [name, field] of all) {
      const needed = typeof field === 'function'
      const part = given[name]
      if (part === undefined && !needed) continue
      const read = needed ? field(part, lost) : field.maybe(part, lost)
      if (read !== undefined) made[name] = read
      else if (needed) return undefined
      else lost.count += 1
    }
    return made as T
  }
}

/** The items of a list that can be read. The others are counted. */
function list<T>(read: Read<T>): Read<T[]> {
  return (value, lost) => {
    if (!Array.isArray(value)) return undefined
    const made: T[] = []
    for (const item of value as unknown[]) {
      const found = read(item, lost)
      if (found === undefined) lost.count += 1
      else made.push(found)
    }
    return made
  }
}

/** The same, for a list that means nothing when it is empty. */
function some<T>(read: Read<T>): Read<T[]> {
  const readAll = list(read)
  return (value, lost) => {
    const made = readAll(value, lost)
    return made && made.length > 0 ? made : undefined
  }
}

function orNull<T>(read: Read<T>): Read<T | null> {
  return (value, lost) => (value === null ? null : read(value, lost))
}

/** One of the names that a record has. */
function oneOf<T extends string>(all: Readonly<Record<T, unknown>>): Read<T> {
  return (value) =>
    typeof value === 'string' && Object.hasOwn(all, value) ? (value as T) : undefined
}

/** A list of as many numbers as `T` has. */
function numbers<T extends readonly number[]>(count: T['length']): Read<T> {
  return (value) =>
    Array.isArray(value) && value.length === count && value.every(Number.isFinite)
      ? (value.slice() as unknown as T)
      : undefined
}

/** The same, where each is what one of them has of a whole: from 0 to 1. */
function shares<T extends readonly number[]>(count: T['length']): Read<T> {
  const read = numbers<T>(count)
  return (value, lost) => {
    const all = read(value, lost)
    return all?.every((share) => share >= 0 && share <= 1) ? all : undefined
  }
}

const readTruth: Read<boolean> = (value) => (typeof value === 'boolean' ? value : undefined)
const readText: Read<string> = (value) => (typeof value === 'string' ? value : undefined)
const readNumber: Read<number> = (value) =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined
const readId: Read<string> = (value) =>
  typeof value === 'string' && isId(value) ? value : undefined
/** Numbers by their names, all of them or none. */
const readNumbers: Read<Readonly<Record<string, number>>> = (value) =>
  typeof value === 'object' && value !== null && Object.values(value).every(Number.isFinite)
    ? { ...(value as Record<string, number>) }
    : undefined
const readPitchClass: Read<number> = (value) =>
  typeof value === 'number' && value in PITCHES ? value : undefined
const readFamily = oneOf<SoundFamily>(SOUND_FAMILIES)
const readKey = record<SoundKey>({
  root: readPitchClass,
  mode: oneOf<SoundKey['mode']>({ major: true, minor: true }),
})
const readFrames = { startFrame: readNumber, endFrame: readNumber }

const readFile = record<Omit<SoundPlace, 'stretch'>>({
  folder: readText,
  path: readText,
  size: readNumber,
  changedMs: readNumber,
  away: maybe(readTruth),
})
const readStretch = record<SoundStretch>({
  from: readNumber,
  to: readNumber,
  fade: maybe(readNumber),
  turned: maybe(readNumber),
})

/** Without its stretch, when that is malformed, it would be the place of the whole file, which is another sound. */
const readPlace: Read<SoundPlace> = (value, lost) => {
  const file = readFile(value, lost)
  const given = (value as Partial<SoundPlace> | null | undefined)?.stretch
  if (!file || given === undefined) return file
  const stretch = readStretch(given, lost)
  return stretch && { ...file, stretch }
}

const readHeader = record<SoundHeader>({
  format: oneOf<SoundFormat>({ wav: true, aiff: true, flac: true, caf: true }),
  sampleRate: readNumber,
  channels: readNumber,
  frames: readNumber,
  bits: readNumber,
  facts: record<FileFacts>({
    tempo: maybe(readNumber),
    beats: maybe(readNumber),
    meter: maybe(numbers<readonly [number, number]>(2)),
    oneShot: maybe(readTruth),
    rootNote: maybe(readNumber),
    fineCents: maybe(readNumber),
    key: maybe(readKey),
    loop: maybe(record<NonNullable<FileFacts['loop']>>(readFrames)),
    markers: maybe(
      list(
        record<NonNullable<FileFacts['markers']>[number]>({
          frame: readNumber,
          name: maybe(readText),
        }),
      ),
    ),
    kinds: maybe(list(readText)),
    texts: maybe(list(readText)),
  }),
})

function heardOf<T>(value: Read<T>): Read<Heard<T>> {
  // While T is open the compiler cannot tell which kind of field its value is.
  return record<Heard<T>>({ value, sure: readNumber } as unknown as Fields<Heard<T>>)
}

const readHeard = record<HeardSound>({
  version: readNumber,
  seconds: readNumber,
  channels: readNumber,
  sampleRate: readNumber,
  silent: readTruth,
  lufs: orNull(readNumber),
  loudestDb: orNull(readNumber),
  peakDb: orNull(readNumber),
  brightnessHz: orNull(readNumber),
  shares: numbers<HeardSound['shares']>(4),
  tonal: readNumber,
  beginSec: maybe(readNumber),
  speaksSec: maybe(readNumber),
  attackSec: readNumber,
  tailSec: readNumber,
  onsetsSec: list(readNumber),
  pitch: orNull(heardOf(readNumber)),
  key: orNull(heardOf(readKey)),
  noteShares: maybe(shares<readonly number[]>(12)),
  tempo: orNull(
    heardOf(
      record<NonNullable<HeardSound['tempo']>['value']>({
        bpm: readNumber,
        beats: orNull(readNumber),
      }),
    ),
  ),
  loop: heardOf(readTruth),
  family: heardOf(readFamily),
})

const readSound = record<KeptSound>({
  id: readId,
  header: readHeader,
  heard: readHeard,
  name: maybe(readText),
  places: some(readPlace),
  replaced: maybe(readTruth),
})

const familyClaim = {
  value: readFamily,
  from: oneOf<FactSource>({ person: true, model: true, file: true, name: true, sound: true }),
  sure: readNumber,
}

const readZone = record<InstrumentZone>({
  sound: readId,
  rootNote: readNumber,
  tuneCents: maybe(readNumber),
  pitchTrack: maybe(readNumber),
  lowNote: readNumber,
  highNote: readNumber,
  lowVelocity: maybe(readNumber),
  highVelocity: maybe(readNumber),
  gainDb: maybe(readNumber),
  pan: maybe(readNumber),
  startFrame: maybe(readNumber),
  endFrame: maybe(readNumber),
  loop: maybe(
    record<NonNullable<InstrumentZone['loop']>>({
      ...readFrames,
      crossfadeSec: maybe(readNumber),
    }),
  ),
  turn: maybe(
    record<NonNullable<InstrumentZone['turn']>>({
      group: readNumber,
      position: readNumber,
      of: readNumber,
    }),
  ),
  choke: maybe(
    record<NonNullable<InstrumentZone['choke']>>({
      group: maybe(readNumber),
      by: maybe(list(readNumber)),
      fadeSec: maybe(readNumber),
    }),
  ),
})

/** What somebody said of an instrument is kept beside this list, and laid over it when it is read. */
const readInstrument = record<Omit<LibraryInstrument, 'rejected'>>({
  type: oneOf<'instrument'>({ instrument: true }),
  id: readId,
  name: readText,
  family: record<Fact<SoundFamily>>({
    ...familyClaim,
    also: maybe(record<NonNullable<Fact<SoundFamily>['also']>>(familyClaim)),
  }),
  made: oneOf<LibraryInstrument['made']>({
    ...{ names: true, sfz: true, dspreset: true },
    ...{ adg: true, adv: true, exs: true },
  }),
  zones: some(readZone),
  envelope: maybe(
    record<NonNullable<LibraryInstrument['envelope']>>({
      attackSec: maybe(readNumber),
      releaseSec: maybe(readNumber),
    }),
  ),
  rangeDb: maybe(readNumber),
  own: maybe(
    record<OwnFacts>({
      ...{ version: maybe(readNumber), drums: maybe(readNumbers), lacks: maybe(list(readText)) },
      asked: maybe(list(readNumber)),
    }),
  ),
  lowNote: readNumber,
  highNote: readNumber,
  tags: list(readText),
  notes: list(readText),
  places: some(readPlace),
})

const readSaid = record<Correction>({
  by: oneOf<Correction['by']>({ person: true, model: true }),
  name: maybe(readText),
  family: maybe(readFamily),
  loop: maybe(readTruth),
  note: maybe(orNull(readNumber)),
  key: maybe(orNull(readKey)),
  tempo: maybe(orNull(readNumber)),
  beats: maybe(orNull(readNumber)),
  tag: maybe(list(readText)),
  untag: maybe(list(readText)),
  rejected: maybe(orNull(readText)),
  was: maybe(list(readId)),
})

const readVersion: Read<1> = (value) => (value === 1 ? value : undefined)

/** Each list stands alone, so that one that is damaged does not take the others with it. */
const readIndex = record<Pick<LibraryIndex, 'version'> & Partial<LibraryIndex>>({
  version: readVersion,
  sounds: maybe(list(readSound)),
  instruments: maybe(list(readInstrument)),
  unreadable: maybe(list(record<UnreadFile>({ place: readPlace, reason: readText }))),
  followed: maybe(list(record<Followed>({ id: readId, by: readId }))),
})

const readCorrections = record<LibraryCorrections>({
  version: readVersion,
  corrections: list(
    record<LibraryCorrections['corrections'][number]>({ id: readId, said: list(readSaid) }),
  ),
})

const readBoth = record<{
  readonly index?: Pick<LibraryIndex, 'version'> & Partial<LibraryIndex>
  readonly corrections?: LibraryCorrections
}>({ index: maybe(readIndex), corrections: maybe(readCorrections) })

/**
 * Reads what was kept of a library. One of the two that is not there says
 * nothing, and one of another version counts as one thing left out.
 */
export function readKept(index: unknown, corrections: unknown): Kept {
  const lost: Lost = { count: 0 }
  const kept = readBoth({ index, corrections }, lost)
  return {
    sounds: kept?.index?.sounds ?? [],
    instruments: kept?.index?.instruments ?? [],
    unreadable: kept?.index?.unreadable ?? [],
    followed: kept?.index?.followed ?? [],
    corrections: kept?.corrections?.corrections ?? [],
    leftOut: lost.count,
  }
}

/** A correction with only what it says: fields that are not set, or not of their type, are not in it. */
export function readCorrection(correction: unknown): Correction | undefined {
  return readSaid(correction, { count: 0 })
}
