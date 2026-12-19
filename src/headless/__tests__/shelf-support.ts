// What the tests of a library's instruments share: one that is played with a
// bow, whose recordings are made here, as uneven and as slow to speak as those
// of a real one are, a piece that plays it, and ways to say when a note is heard
// and how loud.

import { seededRandom } from '../../core/clips/chance'
import { type JsonObject } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { noteFrequency } from '../../dsp/note-frequency'
import { madeSound } from '../../library/__tests__/made-sounds'
import { idOfText, soundId } from '../../library/entry'
import { hearSound } from '../../library/hear'
import {
  type InstrumentZone,
  type LibraryInstrument,
  type LibrarySound,
  type SoundFamily,
} from '../../library/types'
import { issueLine } from '../issues'
import { checkPiece } from '../piece/check'
import { type PartSound, type ReadyInstrument, type StruckNote } from '../piece/format'
import { type PlayedNote, type PlayedPart } from '../piece/perform'
import { prepare } from '../piece/prepare'
import { type Shelf, shelfSound } from '../piece/shelf'
import { renderStretch, type StretchJob } from '../piece/stretch-job'
import { type Work, workOf } from '../piece/work'
import { RATE } from './context-support'
import { STRICT, take } from './piece-support'

// --- An instrument in a library -----------------------------------------------------

export interface Recorded {
  readonly note: number
  readonly audio: PlanarAudio
  readonly zone?: Partial<InstrumentZone>
}

/** How a note of a bow is made. */
export interface Bowing {
  /** How far over a tenth of full scale it is, in dB. */
  readonly db?: number
  /** Seconds of the bow alone before its note, and how long that takes to be all there. */
  readonly before?: number
  readonly climb?: number
  readonly seconds?: number
}

export function bowed(
  note: number,
  { db = 0, before = 0.2, climb = 0.1, seconds = 3 }: Bowing = {},
): PlanarAudio {
  const random = seededRandom(note, 'a bow of a test')
  const gain = 10 ** ((db - 20) / 20)
  const step = 2 * Math.PI * noteFrequency(note)
  return take(seconds, (sec) => {
    const there = Math.min(1, Math.max(0, sec - before) / climb)
    return gain * (there * Math.sin(step * sec) + 0.1 * (random() - 0.5))
  })
}

/**
 * A key every four semitones, each with those beside it. How loud they were
 * recorded is up and down, and no more of it towards one end than the other.
 */
export const KEYS = [48, 52, 56, 60, 64, 68, 72, 76]
const OFF = [0, 7, -6, 5, 5, -6, 7, 0]
export const strings = (how: Bowing = {}): Recorded[] =>
  KEYS.map((note, i) => ({
    ...{ note, audio: bowed(note, { ...how, db: OFF[i] }) },
    zone: { lowNote: note - 1, highNote: note + 2 },
  }))

/** An instrument in a library that holds nothing else. */
export function inLibrary(
  recordings: readonly Recorded[],
  family: SoundFamily = 'strings',
): { shelf: Shelf; instrument: LibraryInstrument } {
  const audioOf = new Map<string, PlanarAudio>()
  const entries = recordings.map(({ note, audio }, i): LibrarySound => {
    const { channels, sampleRate } = audio
    const heard = hearSound(channels, sampleRate)
    const id = soundId(channels, sampleRate)
    audioOf.set(id, audio)
    return { ...madeSound(`Bow/${i} at ${note}.wav`, { seconds: heard.seconds, heard }), id }
  })
  const zones = recordings.map(({ note, zone }, i): InstrumentZone => ({
    ...{ sound: entries[i].id, rootNote: note, lowNote: note, highNote: note },
    ...zone,
  }))
  const instrument: LibraryInstrument = {
    ...{ type: 'instrument', id: idOfText(JSON.stringify(zones)), name: 'A bow', made: 'sfz' },
    ...{ zones, family: { value: family, from: 'name', sure: 1 } },
    lowNote: Math.min(...zones.map(({ lowNote }) => lowNote)),
    highNote: Math.max(...zones.map(({ highNote }) => highNote)),
    ...{ tags: [], notes: [], places: [] },
  }
  const shelf: Shelf = {
    get: (id) => (id === instrument.id ? instrument : entries.find((entry) => entry.id === id)),
    missing: () => Promise.resolve(null),
    audio: (id) => Promise.resolve(audioOf.get(id) ?? { channels: [], sampleRate: RATE }),
    credit: () => undefined,
  }
  return { shelf, instrument }
}

/** An instrument of a library as a part plays it. */
export async function soundOf(
  recordings: readonly Recorded[],
  family?: SoundFamily,
): Promise<PartSound> {
  const { shelf, instrument } = inLibrary(recordings, family)
  const found = await shelfSound(shelf, instrument.id)
  if (!found || 'wrong' in found) throw new Error(found?.wrong ?? 'there is no such instrument')
  return found.sound
}

/** Those strings as a sound. Hearing their recordings takes long, and it is the same for each test. */
const heard = new Map<string, Promise<PartSound>>()
export function soundOfStrings(
  how: Bowing = {},
  loop?: InstrumentZone['loop'],
): Promise<PartSound> {
  const key = JSON.stringify([how, loop])
  const recordings = (): Recorded[] =>
    strings(how).map((one) => ({ ...one, zone: { ...one.zone, loop } }))
  const sound = heard.get(key) ?? soundOf(recordings())
  heard.set(key, sound)
  return sound
}

/** What it makes of some notes, before any of its recordings is read. */
export function readyFor(
  { plays }: PartSound,
  notes: readonly (Partial<StruckNote> & { readonly seconds: number })[],
): ReadyInstrument {
  const ready =
    plays.kind === 'instrument' &&
    plays.ready?.(notes.map((each) => ({ note: 60, gain: 0.7, ...each })))
  if (!ready) throw new Error('its recordings are played as they are')
  return ready
}

// --- What a part makes of it --------------------------------------------------------

/** Notes as a text, or with more said of them. */
export type Play = string | (JsonObject & { readonly notes: string })

/** A piece of one part that plays this to the letter, 120 beats a minute. */
export async function partOf(sound: PartSound, play: Play, over: JsonObject = {}) {
  const { part = {}, moves = {}, ...whole } = over
  const bars = (typeof play === 'string' ? play : play.notes).split('|').length
  const { piece, issues } = await checkPiece(
    {
      ...{ title: 'A test', tempo: 120, ...whole },
      parts: { it: { sound: sound.id, feel: STRICT, ...(part as JsonObject) } },
      sections: { A: { bars, play: { it: play }, moves } },
    },
    { finder: { find: () => Promise.resolve({ sound }) } },
  )
  if (!piece) throw new Error(issues.map(issueLine).join('\n'))
  return prepare(piece, RATE)
}

export interface Played {
  readonly notes: readonly PlayedNote[]
  readonly jobs: readonly StretchJob[]
  /** One side of it, from the start of the piece on. One that loops is as long as a round of it. */
  readonly left: Float32Array
}

/** Every stretch of it at its place. */
export async function soundingOf(
  { notes, work }: { notes: readonly PlayedNote[]; work: readonly Work[] },
  lap?: number,
): Promise<Played> {
  const made = await Promise.all(
    work.map(async ({ job, stretch: { at } }) => {
      const asked = await job()
      return { at, asked, channel: (await renderStretch(asked, { sliceMs: 0 })).audio.channels[0] }
    }),
  )
  const frames = lap ?? Math.max(...made.map(({ at, channel }) => at + channel.length))
  const left = new Float32Array(frames)
  for (const { at, channel } of made) {
    channel.forEach((x, i) => {
      const place = lap ? (((at + i) % lap) + lap) % lap : at + i
      if (place >= 0) left[place] += x
    })
  }
  return { notes, jobs: made.map(({ asked }) => asked), left }
}

export async function played(sound: PartSound, play: Play, over?: JsonObject): Promise<Played> {
  const { parts, lap } = await partOf(sound, play, over)
  const [{ played: part, work }] = parts
  return soundingOf({ notes: part.notes, work }, lap)
}

export type Written = Pick<PlayedNote, 'atSec'> & Partial<PlayedNote>

/** The work of notes that are written by hand, so that it is said here which of them are slurred. */
export async function workFor(
  sound: PartSound,
  written: readonly Written[],
  { lapSec, over }: { lapSec?: number; over?: JsonObject } = {},
) {
  const { parts, courses } = await partOf(sound, 'C4:4', over)
  const notes = written.map((each, beat): PlayedNote => ({
    ...{ durSec: 1, note: 60, gain: 0.72, beat, written: true },
    ...each,
  }))
  const part: PlayedPart = { part: parts[0].played.part, notes, held: [] }
  return { notes, work: workOf(part, courses, { sampleRate: RATE, seed: 1, lapSec }) }
}

/** One note after another on one bow, each of so many seconds, from half a second on. */
export const line = (keys: readonly number[], seconds: number): Written[] =>
  keys.map((note, i) => ({
    ...{ atSec: 0.5 + i * seconds, durSec: seconds, note },
    ...{ slurred: i > 0, goesOn: i < keys.length - 1 },
  }))

// --- Measures -----------------------------------------------------------------------

/** How loud it is for a while from a second on, in dB. */
export function levelAt(x: Float32Array, atSec: number, seconds: number): number {
  const [from, to] = [Math.round(atSec * RATE), Math.round((atSec + seconds) * RATE)]
  let sum = 0
  for (let i = from; i < to; i += 1) sum += (x[(i + x.length) % x.length] ?? 0) ** 2
  return 10 * Math.log10(sum / (to - from) + 1e-12)
}

/** The seconds from where a note is written to where it is heard: within 10 dB of the loudest it is in its first second. */
export function lateness(x: Float32Array, { atSec, durSec }: PlayedNote): number {
  const [hop, wide] = [0.0025, 0.01]
  const begins = atSec - 0.35
  const count = Math.round((atSec + Math.min(1, durSec) - begins) / hop)
  const levels = Array.from({ length: count }, (_, i) => levelAt(x, begins + i * hop, wide))
  const loudest = Math.max(...levels)
  return begins + levels.findIndex((db) => db > loudest - 10) * hop + wide / 2 - atSec
}

/** How much there is of a note around a second, in dB. */
export function toneAt(x: Float32Array, note: number, sec: number, seconds: number): number {
  const count = Math.round(seconds * RATE)
  const from = Math.round(sec * RATE) - (count >> 1)
  const step = (2 * Math.PI * noteFrequency(note)) / RATE
  let re = 0
  let im = 0
  for (let i = 0; i < count; i += 1) {
    const value = (x[from + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / count))
    re += value * Math.cos(step * i)
    im -= value * Math.sin(step * i)
  }
  return 20 * Math.log10((4 * Math.hypot(re, im)) / count + 1e-9)
}
