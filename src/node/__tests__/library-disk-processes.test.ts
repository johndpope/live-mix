// One library on disk and two programs that have it open, each a process of its
// own: who may look through folders, that what both wrote is whole, and what
// becomes of it all when one of them is ended in the middle.

import { fork, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, mkdtemp, readdir, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { encodeWav } from '../../core/render/encode'
import { inline } from '../../headless/jobs'
import { RATE, tone } from '../../library/__tests__/fixtures/made-audio'
import { soundId } from '../../library/entry'
import { DiskLibrary } from '../library/disk-library'

// Much else can be going on at the machine. A wait ends as soon as what it is for has come.
vi.setConfig({ testTimeout: 30_000 })
const until = (holds: () => unknown) => vi.waitFor(holds, { timeout: 20_000, interval: 5 })

/**
 * A program that has a library open. It does what it is told, one call of the
 * library after another, and says what came of it. It hears as many files as it
 * is let, and then waits.
 */
const PROGRAM = `
import { DiskLibrary } from './disk-library'
import { inline } from '../../headless/jobs'

let allowed = 0
const waiting = []
const let_ = (files) => {
  allowed += files
  while (allowed > 0 && waiting.length > 0) {
    allowed -= 1
    waiting.shift()()
  }
}
const run = async (name, input) => {
  await new Promise((go) => {
    waiting.push(go)
    let_(0)
  })
  const made = await inline.run(name, input)
  process.send({ heard: made.id })
  return made
}
// A clock on which ten seconds go by with every look, so that the index is written all the time.
let now = 0
performance.now = () => (now += 10_000)
const library = await DiskLibrary.open({
  home: process.argv[2],
  workers: { width: 1, run },
  ffmpeg: null,
})
process.on('message', async ({ files, call, given }) => {
  if (files) return let_(files)
  try {
    process.send({ done: (await library[call](...given)) ?? null })
  } catch (error) {
    process.send({ failed: error.message })
  }
})
process.send('ready')
`

/** What the program says. */
interface Said {
  readonly heard?: string
  readonly done?: unknown
  readonly failed?: string
}

let dist: string
let base: string
let home: string
let samples: string
const programs: ChildProcess[] = []

beforeAll(async () => {
  dist = await mkdtemp(join(tmpdir(), 'live-mix-program-'))
  await build({
    stdin: {
      contents: PROGRAM,
      loader: 'ts',
      resolveDir: fileURLToPath(new URL('../library', import.meta.url)),
    },
    outfile: join(dist, 'program.mjs'),
    bundle: true,
    format: 'esm',
    platform: 'node',
    target: 'es2022',
  })
})

afterAll(() => rm(dist, { recursive: true }))

beforeEach(async () => {
  base = await realpath(await mkdtemp(join(tmpdir(), 'live-mix-two-')))
  home = join(base, 'home')
  samples = join(base, 'Samples')
  await mkdir(samples)
})

afterEach(async () => {
  await Promise.all(
    programs.splice(0).map(async (program) => {
      if (program.exitCode !== null || program.signalCode !== null) return
      const ended = once(program, 'exit')
      program.kill()
      await ended
    }),
  )
  await rm(base, { recursive: true })
})

/** Starts a program that has the library open. */
async function starting(): Promise<ChildProcess> {
  const program = fork(join(dist, 'program.mjs'), [home])
  programs.push(program)
  await once(program, 'message')
  return program
}

/** Lets a program hear so many files more. */
const letting = (program: ChildProcess, files: number) => void program.send({ files })

/** Has a program call the library, and answers with what came of it. `onHeard` is told of each file. */
function calling(
  program: ChildProcess,
  call: keyof DiskLibrary,
  given: readonly unknown[],
  onHeard: () => void = () => undefined,
): Promise<Said> {
  return new Promise((resolve) => {
    const listen = (said: Said) => {
      if (said.heard !== undefined) return onHeard()
      program.off('message', listen)
      resolve(said)
    }
    program.on('message', listen)
    program.send({ call, given })
  })
}

const sound = (n: number) => tone(0.02, 300 + 10 * n)
const idOf = (n: number) => soundId([sound(n)], RATE)

/** Writes as many sounds into a folder. */
async function put(folder: string, from: number, to: number): Promise<void> {
  await mkdir(folder, { recursive: true })
  for (let n = from; n < to; n += 1) {
    const wav = encodeWav({ channels: [sound(n)], sampleRate: RATE }, { bitDepth: 32 })
    await writeFile(join(folder, `Tone ${String(n).padStart(3, '0')}.wav`), new Uint8Array(wav))
  }
}

/** The names of the library's own files. */
const files = () => readdir(join(home, 'library')).then((names) => names.sort())

describe('two programs', () => {
  it('that scan at once leave a whole index, and the second says who holds it', async () => {
    const others = join(base, 'Others')
    await put(samples, 0, 12)
    await put(others, 12, 24)
    const [one, two] = [await starting(), await starting()]
    letting(one, 4)
    const scan = calling(one, 'add', [samples])
    // Meanwhile the other one can search, and what either of them says of a sound is kept.
    await until(async () => {
      expect(await calling(two, 'search', [{}])).toMatchObject({
        done: { scan: { folder: samples, doing: 'waiting', total: 12 } },
      })
    })
    const refused = await calling(two, 'add', [others])
    expect(refused.failed).toMatch(
      new RegExp(`^Another program is looking through folders .*: process ${one.pid}, since 20`),
    )
    const name = (by: ChildProcess, n: number) =>
      calling(by, 'correct', [idOf(n), { by: 'person', name: `By ${by.pid}` }])
    await name(two, 2)
    letting(one, 99)
    expect((await scan).done).toMatchObject({ sounds: 12 })
    await name(one, 1)
    letting(two, 99)
    expect((await calling(two, 'add', [others])).done).toMatchObject({ sounds: 12 })

    const library = await DiskLibrary.open({ home, workers: inline, ffmpeg: null })
    expect((await library.search({ limit: 99 })).hits).toHaveLength(24)
    expect(library.get(idOf(1))?.name).toBe(`By ${one.pid}`)
    expect(library.get(idOf(2))?.name).toBe(`By ${two.pid}`)
    await library.close()
    expect(await files()).toEqual(['corrections.json', 'folders.json', 'index.json'])
  })

  it('of which one is ended in the middle leave the last whole index, and the other goes on', async () => {
    await put(samples, 0, 40)
    const [one, two] = [await starting(), await starting()]
    let first = 0
    void calling(one, 'add', [samples], () => (first += 1))
    letting(one, 25)
    const inIndex = async () => {
      const text = await readFile(join(home, 'library/index.json'), 'utf8')
      return (JSON.parse(text) as { sounds: unknown[] }).sounds.length
    }
    await until(async () => {
      expect(first).toBe(25)
      expect(await inIndex()).toBeGreaterThan(0)
    })
    const ended = once(one, 'exit')
    // With no word before it, as when the power goes.
    one.kill('SIGKILL')
    await ended
    expect(await files()).toContain('scan.lock')
    const before = await inIndex()
    expect(before).toBeLessThanOrEqual(25)

    let second = 0
    letting(two, 99)
    const { done } = await calling(two, 'add', [samples], () => (second += 1))
    expect(done).toMatchObject({ sounds: 40, known: before, read: 40 - before })
    expect(second).toBe(40 - before)
    expect(await files()).toEqual(['folders.json', 'index.json'])
  })
})
