// Profiles at a computer: files are measured where they lie, one by one or as
// the folder that they lie in, the next program finds what was kept of them and
// which piece goes by them, and nothing of it comes to the folder that what is
// made goes to.

import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  realpath,
  rename,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as after } from 'node:timers/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build } from 'esbuild'
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { encodeWav } from '../../core/render/encode'
import { setAssetReader } from '../../dsp/assets'
import { readAssetsFromSource } from '../../headless/__tests__/support'
import { describeSoundsTool } from '../../headless/tools/describe-sounds'
import { makeMusic } from '../../headless/tools/make-music'
import { makeProfile } from '../../headless/tools/make-profile'
import { measureAudio } from '../../headless/tools/measure-audio'
import { type ToolHost } from '../../headless/tools/host'
import { callTool, type HeadlessTool, type ToolAnswer } from '../../headless/tools/tool'
import { noise, RATE, tone } from '../../library/__tests__/fixtures/made-audio'
import { type NodeHost, nodeHost } from '../host'
import { diskRecords } from '../records'

// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 60_000 })

const src = (path: string): string => fileURLToPath(new URL(`../../${path}`, import.meta.url))

const NAME = 'late pianos'
const FOLDER = 'Evening takes'
const [SNOW, THAW] = [`${FOLDER}/First snow.wav`, `${FOLDER}/Slow thaw.wav`]

const SHORT: JsonObject = {
  ...{ title: 'Short', tempo: 240, parts: { keys: { sound: 'felt-piano' } } },
  sections: { A: { bars: 1, play: { keys: 'D4:2 F4:2' } } },
}
const softer = (level: number): JsonObject => ({ change: { parts: { keys: { level: -level } } } })

/** A folder laid out as a build is, with the script of the threads in it. */
let dist: string
/** All that a test has on disk. */
let base: string
let host: NodeHost

beforeAll(async () => {
  readAssetsFromSource()
  dist = await mkdtemp(join(tmpdir(), 'live-mix-profiles-dist-'))
  await symlink(src('dsp/wasm'), join(dist, 'wasm'))
  await build({
    entryPoints: [src('node/pool-worker.ts')],
    outfile: join(dist, 'node/pool-worker.mjs'),
    ...{ bundle: true, format: 'esm', platform: 'node', target: 'es2022' },
  })
})

/** A program that keeps what it makes in `out`, and all else in `home`. */
async function begin(out: string, home: string): Promise<void> {
  host = await nodeHost({
    ...{ out: join(base, out), home: join(base, home), cwd: base, ffmpeg: null, waitMs: Infinity },
    pool: { threads: 2, script: pathToFileURL(join(dist, 'node/pool-worker.mjs')) },
  })
}

beforeEach(async () => {
  base = await realpath(await mkdtemp(join(tmpdir(), 'live-mix-profiles-')))
  // A host that forgets where its own folder is comes to none but these.
  vi.stubEnv('HOME', base)
  vi.stubEnv('LIVE_MIX_HOME', join(base, 'the usual home'))
  await mkdir(join(base, FOLDER))
  for (const [index, place] of [SNOW, THAW].entries()) {
    const low = tone(3, 90 + 20 * index, [[1, 0.2]])
    const channels = [1, 2].map((side) =>
      noise(3, 0.3, 2 * index + side).map((value, i) => value + low[i]),
    )
    const file = encodeWav({ channels, sampleRate: RATE }, { bitDepth: 24 })
    await writeFile(join(base, place), new Uint8Array(file))
  }
  await begin('made', 'home')
})

afterEach(async () => {
  await host.close()
  await rm(base, { recursive: true })
  vi.unstubAllEnvs()
})

afterAll(async () => {
  setAssetReader(undefined)
  await rm(dist, { recursive: true })
})

/** The answer of a call that did what was asked. */
async function done(tool: HeadlessTool, args: JsonObject): Promise<string> {
  const { text, failed } = await callTool(tool, args, host)
  expect(failed, text).toBeUndefined()
  return text
}

/** Everything that is a file under a folder, by its path from there, as text. The time at which something was made is left out. */
async function textsIn(folder: string): Promise<Record<string, string>> {
  const all = await readdir(join(base, folder), { recursive: true, withFileTypes: true })
  const files = all.filter((each) => each.isFile()).map((each) => join(each.parentPath, each.name))
  const texts = await Promise.all(
    files.sort().map(async (file) => {
      const text = (await readFile(file, 'latin1')).replace(/"made": "[^"]*"/, '')
      return [file.slice(join(base, folder).length + 1), text] as const
    }),
  )
  return Object.fromEntries(texts)
}

it('are found by the next program, with what each piece goes by', async () => {
  const kept = await done(makeProfile, { name: NAME, of: [`./${SNOW}`, join(base, THAW)] })
  expect(kept).toContain('("First snow")')
  await done(makeMusic, { piece: SHORT, profile: NAME })
  const wrong = { change: { parts: { keys: { sound: 'no such piano' } } } }
  expect((await callTool(makeMusic, { from: 'short', ...wrong }, host)).failed).toBe(true)
  await host.close()

  await begin('made', 'home')
  expect(await done(makeProfile, {})).toContain('\n- "late pianos", 2 recordings: loudness -')
  const beside = /(?:\nbeside|, (?:but|and) outside) "late pianos"/
  expect(await done(makeMusic, { from: 'short', ...softer(1) })).toMatch(beside)
  const right = { change: { parts: { keys: { sound: 'felt-piano', level: -2 } } } }
  expect(await done(makeMusic, { from: 'short@draft', ...right })).toMatch(beside)
  expect(await done(measureAudio, { of: 'short@1' })).toMatch(beside)
  expect(await done(describeSoundsTool, { sounds: ['short@1'] })).toContain(
    '\n- it goes by the profile "late pianos": ',
  )
})

it('are made of what lies in a folder, and one of them is taken out again by its file', async () => {
  await writeFile(join(base, FOLDER, 'notes.txt'), 'Recorded after six.')
  const kept = await done(makeProfile, { name: NAME, of: [`./${FOLDER}`] })
  expect(kept.split('\n').slice(0, 3)).toEqual([
    '"late pianos" is kept: what 2 recordings measure, and not whose they are.',
    `- ./${SNOW} ("First snow")`,
    `- ./${THAW} ("Slow thaw")`,
  ])
  const both = await done(makeProfile, {})
  await host.close()

  await begin('made', 'home')
  // It is known by what it measures, under whatever name it lies now.
  await rename(join(base, THAW), join(base, 'Another name.wav'))
  const left = await done(makeProfile, { name: NAME, forget: true, of: ['./Another name.wav'] })
  expect(left).toMatch(/^"late pianos" is made of one recording now\.\n- .*, which was taken out\n/)
  await done(makeProfile, { name: NAME, add: true, of: ['./Another name.wav'] })
  expect(await done(makeProfile, {})).toBe(both)
})

it('lose nothing where another program adds to one at the same moment', async () => {
  await rename(join(base, THAW), join(base, 'Slow thaw.wav'))
  await done(makeProfile, { name: NAME, of: [`./${SNOW}`] })
  await writeFile(
    join(base, 'Hail.wav'),
    new Uint8Array(encodeWav({ channels: [noise(3, 0.1, 9)], sampleRate: RATE })),
  )
  const add = (of: string, its: ToolHost) =>
    callTool(makeProfile, { name: NAME, add: true, of: [of] }, its)
  const records = diskRecords(join(base, 'home'))
  let theirs: Promise<ToolAnswer> | undefined
  // The other one is asked between what this one has read and what it writes.
  const keep: typeof records.keep = async (...its) => {
    theirs = add('./Hail.wav', host)
    await Promise.race([theirs, after(1500)])
    await records.keep(...its)
  }
  const ours = await add('./Slow thaw.wav', { ...host, records: { ...records, keep } })
  expect([ours.failed, (await theirs)?.failed]).toEqual([undefined, undefined])
  expect(await done(makeProfile, {})).toContain('\n- "late pianos", 3 recordings: ')
})

it('leave nothing in the folder that what is made goes to', async () => {
  const making = async (its: JsonObject): Promise<void> => {
    await done(makeMusic, { piece: SHORT, picture: true, ...its })
    await done(makeMusic, { from: 'short', ...softer(1) })
    await done(makeMusic, { from: 'short', ...softer(2), check: true })
  }
  await done(makeProfile, { name: NAME, of: [`./${SNOW}`, `./${THAW}`] })
  await making({ profile: NAME })
  await host.close()
  // It is the same, file by file, that is there where nobody has a profile.
  await begin('made without', 'another home')
  await making({})
  const texts = await textsIn('made')
  expect(Object.keys(texts).length).toBeGreaterThan(5)
  expect(texts).toEqual(await textsIn('made without'))
  for (const text of Object.values(texts))
    expect(text).not.toMatch(/late pianos|snow|thaw|evening/i)
  // What is kept of the recordings lies in the other folder, and does not say which they were.
  const home = Object.values(await textsIn('home')).join('\n')
  expect(home).toContain('late pianos')
  expect(home).not.toMatch(/snow|thaw|evening|\.wav/i)
})
