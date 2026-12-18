// What the tests of make_instrument stand on: a library on disk with recordings
// that are made here, each with faults that are known, and calls to the tool as
// a client sends them.

import { mkdir, mkdtemp, readdir, readFile, realpath, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { type JsonObject } from '../../core/json'
import { hostOf } from '../../headless/__tests__/tools-support'
import { inline } from '../../headless/jobs'
import { type ToolHost } from '../../headless/tools/host'
import { makeInstrument } from '../../headless/tools/make-instrument'
import { callTool, type ToolAnswer } from '../../headless/tools/tool'
import {
  laid,
  noise,
  RATE,
  shaped,
  thump,
  tick,
  tone,
} from '../../library/__tests__/fixtures/made-audio'
import { pluck } from '../../library/instruments/__tests__/made-plucks'
import { DiskLibrary } from '../library/disk-library'
import { wavOf } from './library-kit'

/** A snare: a tone and the rattle of its wires. */
const snare = (gain: number, seed: number): Float32Array =>
  laid(0.3, [
    [0, shaped(tone(0.3, 190), (at) => gain * 10 ** (-14 * at))],
    [0, tick(0.25, 0.5, seed), gain],
  ])

/** A drum machine, a guitar and what somebody played, by where each lies. */
export const RECORDINGS: Readonly<Record<string, () => Float32Array>> = {
  'Machine/BD 04.wav': () => thump(160, 52, 0.45),
  'Machine/SD 1.wav': () => snare(1, 11),
  'Machine/SD 2.wav': () => snare(0.7, 12),
  'Machine/CH 1.wav': () => tick(0.06, 0.4, 21),
  // It is heard after 23 ms.
  'Machine/OH 1.wav': () => laid(0.8, [[0.023, tick(0.7, 0.4, 22)]]),
  'Machine/CP.wav': () => tick(0.2, 0.6, 23),
  'Guitar/low e.wav': () => pluck({ key: 40, cents: 7, db: -3 }, 1.6),
  'Guitar/a soft.wav': () => pluck({ key: 45, cents: -5, db: -14 }, 1.6),
  'Guitar/a hard.wav': () => pluck({ key: 45, cents: -5, db: -2 }, 1.6),
  'Guitar/open d.wav': () => pluck({ key: 50, cents: 0, db: -5 }, 1.6),
  'Guitar/silence.wav': () => new Float32Array(RATE),
}

/** A recording of several strokes: a loop of eight, by its name and its length. */
export const beat = (): Float32Array =>
  laid(
    4,
    Array.from({ length: 8 }, (_, i) => [
      0.5 * i,
      i % 2 === 0 ? thump(160, 52, 0.4) : snare(0.7, 11),
    ]),
  )

/** One that goes on for longer than any stroke does. */
export const song = (): Float32Array =>
  laid(24, [
    [0, noise(24, 0.05, 5)],
    ...Array.from({ length: 40 }, (_, i) => [0.4 + 0.58 * i, thump(160, 52, 0.4)] as const),
  ])

export interface Attic {
  /** Its folder, with what is made in it. */
  readonly base: string
  readonly library: DiskLibrary
  readonly host: ToolHost
  /** Calls the tool as a client does. */
  readonly call: (sent: JsonObject) => Promise<ToolAnswer>
  /** Its answer with each id cut out, and with the folder that all of it is in. */
  readonly said: (sent: JsonObject) => Promise<string>
  close(): Promise<void>
}

/** Every file of the person, with its bytes and when it was changed. */
export async function filesOf({ base }: Pick<Attic, 'base'>): Promise<unknown[]> {
  const root = join(base, 'sounds')
  const found = await readdir(root, { recursive: true, withFileTypes: true })
  const paths = found
    .filter((each) => each.isFile())
    .map((each) => join(each.parentPath, each.name))
  return Promise.all(
    paths.sort().map(async (path) => {
      const [{ mtimeMs, size }, bytes] = await Promise.all([stat(path), readFile(path)])
      return { path, mtimeMs, size, bytes: bytes.toString('base64') }
    }),
  )
}

export const plainly = (text: string, base: string): string =>
  text.replaceAll(/lib:[a-z2-7]{12}/g, 'lib:…').replaceAll(base, '~')

/** A library with these recordings in it, laid down as files. */
export async function atticOf(
  recordings: Readonly<Record<string, () => Float32Array>>,
  over: Partial<ToolHost> = {},
): Promise<Attic> {
  const base = await realpath(await mkdtemp(join(tmpdir(), 'live-mix-attic-')))
  await mkdir(join(base, 'sounds'))
  for (const [path, made] of Object.entries(recordings)) {
    const whole = join(base, 'sounds', path)
    await mkdir(dirname(whole), { recursive: true })
    await writeFile(whole, wavOf(made()))
  }
  const library = await DiskLibrary.open({
    home: join(base, 'home'),
    workers: inline,
    ffmpeg: null,
  })
  await library.add(join(base, 'sounds'))
  const host = hostOf({ library, ...over })
  const call = (sent: JsonObject): Promise<ToolAnswer> => callTool(makeInstrument, sent, host)
  return {
    ...{ base, library, host, call },
    said: async (sent) => plainly((await call(sent)).text, base),
    close: async () => {
      await library.close()
      await rm(base, { recursive: true })
    },
  }
}
