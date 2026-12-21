// What the tests of rejections stand on: a person's folders with some sounds in
// them, a trial of sounds, and a way to say what they said of those and to see
// what came of it.

import { type JsonObject } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import {
  dying,
  harmonics,
  hertz,
  RATE,
  shaped,
  tone,
} from '../../library/__tests__/fixtures/made-audio'
import { asDocument, type TrialDocument } from '../listening/kept'
import { findSoundsTool } from '../tools/find-sounds'
import { type ToolHost } from '../tools/host'
import { type ToolLibrary } from '../tools/library'
import { makeMusic } from '../tools/make-music'
import { type Rejection } from '../tools/rejection'
import { readRejections, type SaidOfSounds } from '../tools/rejections'
import { callTool, type HeadlessTool } from '../tools/tool'
import { trySounds } from '../tools/try-sounds'
import { type KeptWork } from '../tools/works'
import { type Disk, type Filed, type FiledInstrument, kitOf, listed } from './tools-support'
import { workOf } from './works-cases'

// --- What there is ------------------------------------------------------------------------------

export const PACKS = '/home/me/Packs'
export const MORE = '/home/me/More Packs'

/** Twelve notes, which make an instrument where they lie in one folder. */
export const NOTES = [
  ...['C2', 'E2', 'G#2', 'C3', 'E3', 'G#3'],
  ...['C4', 'E4', 'G#4', 'C5', 'E5', 'G#5'],
]
export const pianoNotes = (
  folder: string,
  name: string,
  from: number,
  notes: readonly string[] = NOTES,
): Filed[] =>
  notes.map((note, index) =>
    listed(`${folder}/${name} ${note}.wav`, {
      ...{ number: from + index, seconds: 3 },
      heard: { pitch: { value: 36 + 4 * NOTES.indexOf(note), sure: 0.9 } },
    }),
  )
/** A kick for each of these names, with the numbers from `from` on. */
export const kicks = (folder: string, names: readonly string[], from: number): Filed[] =>
  names.map((name, index) =>
    listed(`${folder}/Kick ${name}.wav`, { number: from + index, seconds: 0.4 }),
  )

export const DISK: Disk = {
  [PACKS]: [
    ...pianoNotes('Old Piano', 'Piano', 100),
    ...kicks('Kicks', ['1', '2', '3', 'Round'], 1),
    listed('Dumpster.wav', { number: 5, seconds: 2 }),
    listed('Hits/808.wav', { number: 6, seconds: 0.5 }),
  ],
  [MORE]: [
    ...kicks('Kicks', ['1', '2', '3'], 11),
    listed('Upright/Soft Upright.wav', { number: 20, seconds: 3 }),
  ],
}

/** A kit that plays these, each on a key of its own from the lowest on. */
export function kitWith(path: string, sounds: readonly Filed[], lowest = 36): FiledInstrument {
  const { instrument, ...its } = kitOf(
    path,
    sounds.map((_, index) => [lowest + index, index]),
  )
  const zones = instrument.zones.map((zone, index) => ({ ...zone, sound: sounds[index].found.id }))
  return { ...its, instrument: { ...instrument, zones } }
}

/** The instrument of a library that is called this. */
export async function instrumentIn(library: ToolLibrary, name: string): Promise<string> {
  const { hits } = await library.search({ named: name, type: 'instrument', limit: 1 })
  return hits[0].entry.id
}

/** A trial that was heard: each of its sounds by its id, with what it is called and its preset. */
export const trialOf = (
  sounds: readonly (readonly [id: string, name: string, preset?: string])[],
) => {
  const document: TrialDocument = {
    ...{ title: 'Trial of keys', as: 'chords' },
    sounds: sounds.map(([id, name, preset], index) => ({
      ...{ number: index + 1, id, name },
      ...(preset !== undefined && { preset }),
    })),
  }
  return {
    ...{ ...workOf(document.title, 1, 'trial'), document: asDocument(document) },
    ...{ name: 'trial-of-keys@1', variations: 1 },
  } satisfies KeptWork
}

// --- What is said of it ---------------------------------------------------------------------------

export const WHEN = '2031-04-05T06:07:08.000Z'

export type Said = Partial<SaidOfSounds>

/** Says it and keeps it, and gives what there is to say of it. */
export async function say(host: ToolHost, said: Said): Promise<string> {
  const read = await readRejections({ when: WHEN, ...said }, host)
  if ('wrong' in read) throw new Error(read.wrong.join('\n'))
  return [...read.said, ...(await read.keep())].join('\n')
}

/** What an earlier live-mix did not keep of a folder: the way to each sound in it, for how many of all it stands, and where a copy of it or itself lay. */
const SINCE = ['ways', 'counts', 'elsewhere', 'lay', 'part']

/** So many of the sounds in a folder it kept. */
const HELD_BEFORE = 8

/** A record as an earlier live-mix kept it, with what they allowed in it. Another copy that they allowed was among that. */
export function asKeptBefore({ except, twins, ...record }: JsonObject): JsonObject {
  if (!('ways' in record)) throw new Error('it has no folder with sounds')
  const without = ({ holds, ...its }: JsonObject): JsonObject => ({
    ...Object.fromEntries(Object.entries(its).filter(([field]) => !SINCE.includes(field))),
    ...(Array.isArray(holds) && { holds: holds.slice(0, HELD_BEFORE) }),
  })
  const left = [except, twins].flatMap((all) => (Array.isArray(all) ? all : []))
  return {
    ...without(record),
    ...(left.length > 0 && { except: left.map((each) => without(each as JsonObject)) }),
  }
}

/** All that is wrong with it. */
export async function wrongIn(host: ToolHost, said: Said): Promise<readonly string[]> {
  const read = await readRejections({ when: WHEN, ...said }, host)
  if (!('wrong' in read)) throw new Error(`nothing is wrong: ${read.said.join('\n')}`)
  return read.wrong
}

export const keptIn = async ({ records }: ToolHost): Promise<Rejection[]> =>
  ((await records?.all('rejections')) ?? []).map(({ record }) => record as unknown as Rejection)

/** What a tool answers, which has to be no refusal. */
export async function answerOf(
  tool: HeadlessTool,
  args: JsonObject,
  host: ToolHost,
): Promise<string> {
  const { text, failed } = await callTool(tool, args, host)
  if (failed) throw new Error(text)
  return text
}

type Written = { readonly id: string; readonly preset?: string }

const written = ({ id, preset }: Written): string =>
  preset === undefined ? id : `${id}: ${preset}`

/** A search as a program reads it: what is told of, by its id and with its preset, and the text. */
export async function searched(host: ToolHost, args: JsonObject) {
  const { text, data, failed } = await callTool(findSoundsTool, args, host)
  if (failed) throw new Error(text)
  const { library, builtIn } = data as unknown as Record<'library' | 'builtIn', Written[]>
  return { text, own: library.map(written), builtIn: builtIn.map(written) }
}

/** The call that an answer gives to have again what was left out of it. */
export function liftIn(text: string): Said {
  const call = /keep_verdict (\{.*?\}) (?:does )?offers? /.exec(text)?.[1]
  if (call === undefined) throw new Error(`no call is given: ${text}`)
  return JSON.parse(call) as Said
}

// --- What is played ---------------------------------------------------------------------------------

/** A short sound of its own for each note. */
export const beep = (pitch: number): PlanarAudio => ({
  channels: [shaped(tone(0.4, hertz(pitch), harmonics(1, 4)), dying(0.2))],
  sampleRate: RATE,
})

/** A piece of one bar with these parts, each of which plays two notes. */
export const pieceOf = (parts: JsonObject, over: JsonObject = {}): JsonObject => ({
  ...{ title: 'One bar', tempo: 240, parts },
  sections: {
    A: {
      bars: 1,
      play: Object.fromEntries(Object.keys(parts).map((name) => [name, 'C4:2 E4:2'])),
    },
  },
  ...over,
})

/** A trial of these sounds: each that is heard by its id and with its preset, and what is told of it. */
export async function tried(host: ToolHost, sounds: readonly string[], as = 'chords') {
  const { text, data, failed } = await callTool(trySounds, { sounds: [...sounds], as }, host)
  if (failed) throw new Error(text)
  const { sounds: heard } = data as unknown as { sounds: Written[] }
  return { text, heard: heard.map(written) }
}

/** What is told of a piece, which is only checked. */
export const toldOfPiece = (host: ToolHost, piece: JsonObject): Promise<string> =>
  answerOf(makeMusic, { piece, check: true }, host)
