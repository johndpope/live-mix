// A piece that somebody performs, made on a disk. How an instrument answers to a
// strike is heard on the threads before the piece is played, and what the hand is
// lies in the document. So it is held to what one thread makes of it, and to what
// another program makes of it that finds nothing but the disk.

import { mkdtemp, realpath, rm, symlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build } from 'esbuild'
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { readAssetsFromSource } from '../../headless/__tests__/support'
import { inline } from '../../headless/jobs'
import { type ToolHost } from '../../headless/tools/host'
import { makeMusic } from '../../headless/tools/make-music'
import { callTool } from '../../headless/tools/tool'
import { type NodeHost, nodeHost } from '../host'

// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 120_000 })

const src = (path: string): string => fileURLToPath(new URL(`../../${path}`, import.meta.url))

/** Two bars of it, played by a hand, with somebody beside it or without. */
const pieceOf = (performing: JsonObject | boolean, isAlone = false): JsonObject => ({
  ...{ title: 'By hand', tempo: 84, key: 'F major', performing, form: 'A' },
  parts: {
    keys: { sound: 'felt-piano', pedal: 'chords' },
    ...(isAlone ? {} : { bass: { sound: 'string-bass' } }),
  },
  sections: {
    A: {
      ...{ bars: 2, chords: 'Fmaj7 | Bbmaj7' },
      play: {
        keys: 'A4:1.5 C5:.5 F5:2 | [D4 E5]:1 D5:1 C5:2',
        ...(isAlone ? {} : { bass: { follow: 'bass' } }),
      },
    },
  },
})

/** A folder laid out as a build is, with the script of the threads in it. */
let dist: string
/** All that a test has on disk. It is the home folder too. */
let base: string
const opened: NodeHost[] = []

beforeAll(async () => {
  readAssetsFromSource()
  dist = await mkdtemp(join(tmpdir(), 'live-mix-performing-dist-'))
  await symlink(src('dsp/wasm'), join(dist, 'wasm'))
  await build({
    entryPoints: [src('node/pool-worker.ts')],
    outfile: join(dist, 'node/pool-worker.mjs'),
    ...{ bundle: true, format: 'esm', platform: 'node', target: 'es2022' },
  })
})

beforeEach(async () => {
  base = await realpath(await mkdtemp(join(tmpdir(), 'live-mix-performing-')))
  vi.stubEnv('HOME', base)
  vi.stubEnv('LIVE_MIX_HOME', join(base, 'the usual home'))
})

afterEach(async () => {
  await Promise.all(opened.splice(0).map((host) => host.close()))
  await rm(base, { recursive: true })
  vi.unstubAllEnvs()
})

afterAll(async () => {
  setAssetReader(undefined)
  await rm(dist, { recursive: true })
})

/** The program as it is when it was just started, over one of the folders of the test. */
async function started(folder: string): Promise<NodeHost> {
  const host = await nodeHost({
    ...{ out: join(base, folder), home: join(base, 'home'), cwd: base },
    ...{ ffmpeg: null, waitMs: Infinity },
    pool: { threads: 2, script: pathToFileURL(join(dist, 'node/pool-worker.mjs')) },
  })
  opened.push(host)
  return host
}

/** The samples of what `make_music` makes of this, which it calls by this name. */
async function made(
  host: ToolHost,
  args: JsonObject,
  name: string,
): Promise<readonly Float32Array[]> {
  const { text, failed } = await callTool(makeMusic, args, host)
  expect(failed, text).toBeUndefined()
  expect(text).toContain(`${name} is made`)
  const [{ channels }] = await host.works.audio(name)
  return channels
}

it('is the same from the threads of a pool and from the thread that asks', async () => {
  const piece = pieceOf(true, true)
  const byPool = await made(await started('one'), { piece }, 'by-hand@1')
  const host = { ...(await started('other')), workers: inline }
  expect(await made(host, { piece }, 'by-hand@1')).toEqual(byPool)
  // It is somebody who plays it.
  const written = await made(await started('plain'), { piece: pieceOf(false, true) }, 'by-hand@1')
  expect(written[0]).not.toEqual(byPool[0])
})

it('is played by the same hand where another program changes it', async () => {
  const hand = { hand: 'keys', depth: 1.5, close: 0.4 }
  await made(await started('one'), { piece: pieceOf(hand) }, 'by-hand@1')
  // A later day: nothing is known but what is on the disk.
  const change = { parts: { bass: null }, sections: { A: { play: { bass: null } } } }
  const changed = await made(await started('one'), { from: 'by-hand', change }, 'by-hand@2')
  const alone = await made(await started('other'), { piece: pieceOf(hand, true) }, 'by-hand@1')
  expect(changed).toEqual(alone)
})
