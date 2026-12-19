// What the tests of a game's sound share: sounds that are counted in frames,
// a host that has files, and what is measured of the phrases of a piece.

import { type JsonObject } from '../../core/json'
import { decodeWav, type PlanarAudio } from '../../core/render/encode'
import { type Encode, type Games } from '../game/games'
import { type PhraseSound } from '../game/music'
import { inline, type Workers } from '../jobs'
import { type PartSound } from '../piece/format'
import { type ToolHost } from '../tools/host'
import { hiss, recording, take, tone } from './piece-support'
import { filed } from './tools-support'

/** What the tests render at. Half of what a game has: it takes half as long. */
export const RATE = 24_000

/** A stroke with a low tone in it, gone after a third of a second. */
export const THUD = recording(
  'thud',
  {
    seconds: 0.3,
    takes: () =>
      Promise.resolve([
        take(0.3, (sec) => 0.8 * Math.sin(2 * Math.PI * 70 * sec) * Math.exp(-14 * sec)),
      ]),
  },
  { role: 'kick' },
)

/** A tone that is struck and rings for a second and a half: middle C. */
export const BELL = recording(
  'bell',
  {
    ...{ seconds: 1.5, note: 60 },
    takes: () =>
      Promise.resolve([
        take(1.5, (sec) => 0.5 * Math.sin(2 * Math.PI * 261.6256 * sec) * Math.exp(-3 * sec)),
      ]),
  },
  { role: 'lead' },
)

/** Noise with no beat, which can be held for as long as anybody likes. */
export const AIR = recording(
  'air',
  { seconds: 7, loop: 'bed', takes: () => Promise.resolve([take(7, hiss(0.2))]) },
  { role: 'pad' },
)

/** A bar of four beats at 120, each with a pitch of its own. */
export const BEATS = recording(
  'beats',
  {
    ...{ seconds: 2, loop: { beats: 4, tempo: 120, seconds: 2, hits: true } },
    onsetsSec: [0, 0.5, 1, 1.5],
    takes: () =>
      Promise.resolve([
        take(2, (sec) => {
          const into = sec % 0.5
          const hz = 180 + 60 * Math.floor(sec / 0.5)
          return 0.5 * Math.sin(2 * Math.PI * hz * into) * Math.exp(-12 * into)
        }),
      ]),
  },
  { role: 'drums' },
)

export const SOUNDS: readonly PartSound[] = [THUD, BELL, AIR, BEATS]

/** A string that was recorded for eight seconds, and is as loud at the end of them: middle C. */
export const WIRE = recording(
  'long-wire',
  { seconds: 8, note: 60, takes: () => Promise.resolve([take(8, tone(261.6256, 0.3))]) },
  { role: 'chords' },
)

/** A sound of a tenth of a second, which takes no time to make. */
export const KNOCK: JsonObject = {
  title: 'Knock',
  layers: { wood: { kind: 'struck', ring: 0.1 } },
}

/** A tone in one channel, with no start and no end to it. */
export const toneOf = (seconds: number, gain: number, sampleRate = 48_000): PlanarAudio => ({
  channels: [
    Float32Array.from(
      { length: Math.round(seconds * sampleRate) },
      (_, i) => gain * Math.sin((2 * Math.PI * 440 * i) / sampleRate),
    ),
  ],
  sampleRate,
})

/** What a host has that finds these sounds at these places. */
export function withFiles(
  files: Readonly<Record<string, PlanarAudio>>,
): Required<Pick<ToolHost, 'hearFile' | 'openFile'>> {
  const at = (place: string): PlanarAudio => {
    if (!Object.hasOwn(files, place)) throw new Error(`There is no file "${place}".`)
    return files[place]
  }
  return {
    hearFile: (place) =>
      new Promise((resolve) => {
        resolve(filed(place, at(place)).found)
      }),
    openFile: (place) =>
      new Promise((resolve) => {
        resolve(at(place))
      }),
  }
}

/** Folders of games that are held in memory. A file is known by its folder and its place there: `harbour/bank.json`. */
export interface HeldGames {
  readonly games: Games
  readonly files: Map<string, string | Uint8Array>
  /** What was written since the test last emptied it. */
  readonly written: string[]
}

export function heldGames(encode?: Encode): HeldGames {
  const files = new Map<string, string | Uint8Array>()
  const written: string[] = []
  const folder: Games['folder'] = (name) => ({
    path: `/games/${name}`,
    hold: () => Promise.resolve({ release: () => Promise.resolve() }),
    files: () =>
      Promise.resolve(
        [...files.keys()].flatMap((file) =>
          file.startsWith(`${name}/`) ? [file.slice(name.length + 1)] : [],
        ),
      ),
    read: (file) =>
      new Promise((resolve) => {
        const content = files.get(`${name}/${file}`)
        if (content === undefined) throw new Error(`There is no file "${file}".`)
        resolve(content instanceof Uint8Array ? new TextDecoder().decode(content) : content)
      }),
    write: (file, content) => {
      written.push(`${name}/${file}`)
      files.set(`${name}/${file}`, content)
      return Promise.resolve()
    },
    remove: (file) => {
      const content = files.get(`${name}/${file}`)
      files.delete(`${name}/${file}`)
      return Promise.resolve(content?.length)
    },
  })
  return { games: { folder, ...(encode && { encode }) }, files, written }
}

/** Loads what lies in such a folder, as a game loads it: what is not there fails. */
export const loaderOf =
  (files: HeldGames['files']) =>
  (url: string): Promise<ArrayBuffer> => {
    const bytes = files.get(url)
    return bytes instanceof Uint8Array
      ? Promise.resolve(bytes.slice().buffer)
      : Promise.reject(new Error(`There is no file "${url}".`))
  }

/** An encoder that packs nothing: what it is given is what it gives back. */
export const UNPACKED: Encode = (wav) => Promise.resolve(wav)

/** The sound in a WAV file, as bytes have it. */
export const soundIn = (bytes: string | Uint8Array | undefined): PlanarAudio => {
  if (!(bytes instanceof Uint8Array)) throw new Error('this is no sound file')
  return decodeWav(bytes.slice().buffer)
}

/** Workers that do all on this thread, with the jobs that they were given. */
export function watched(): { readonly workers: Workers; readonly jobs: string[] } {
  const jobs: string[] = []
  const workers: Workers = {
    width: 1,
    run: (name, input, run) => {
      jobs.push(name)
      return inline.run(name, input, run)
    },
  }
  return { workers, jobs }
}

/** Silence in two channels. */
export const nothing = (frames: number): PlanarAudio => ({
  sampleRate: RATE,
  channels: [new Float32Array(frames), new Float32Array(frames)],
})

/** Adds a sound to another from a frame on, `by` times as loud. What is past the end of it is left out. */
export function lay(onto: PlanarAudio, sound: PlanarAudio, at: number, by = 1): PlanarAudio {
  onto.channels.forEach((channel, side) => {
    const its = sound.channels[side] ?? sound.channels[0]
    const end = Math.min(its.length, channel.length - at)
    for (let i = Math.max(0, -at); i < end; i += 1) channel[at + i] += its[i] * by
  })
  return onto
}

/** The layers of a phrase together, as long as the longest of them. */
export function summed({ layers }: PhraseSound): PlanarAudio {
  const all = [...layers.values()]
  const sum = nothing(Math.max(0, ...all.map(({ channels }) => channels[0].length)))
  for (const each of all) lay(sum, each, 0)
  return sum
}

/** Phrases one after the other, each with its tail over the next. */
export function inARow(phrases: readonly PhraseSound[], frames: number): PlanarAudio {
  const row = nothing(frames)
  let sec = 0
  for (const phrase of phrases) {
    lay(row, summed(phrase), Math.round(sec * RATE))
    sec += phrase.seconds
  }
  return row
}

/** Phrases that go round and round, over the `frames` of one round: what rings on from the rounds before is in it. */
export function around(phrases: readonly PhraseSound[], frames: number): PlanarAudio {
  const rounds = 4
  const all = Array.from({ length: rounds }, () => phrases).flat()
  const { channels } = inARow(all, rounds * frames)
  return {
    sampleRate: RATE,
    channels: channels.map((each) => each.subarray((rounds - 1) * frames)),
  }
}

/** How far what two sounds differ by is under the second of them, in dB, over the frames of it. */
export function apart(a: PlanarAudio, b: PlanarAudio, by = 1): number {
  let [off, whole] = [0, 0]
  b.channels.forEach((channel, side) => {
    for (let i = 0; i < channel.length; i += 1) {
      off += ((a.channels[side][i] ?? 0) * by - channel[i]) ** 2
      whole += channel[i] ** 2
    }
  })
  return 10 * Math.log10(off / whole)
}
