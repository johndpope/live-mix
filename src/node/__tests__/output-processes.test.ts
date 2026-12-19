// Several servers that keep things in one folder, as programs of their own: four
// at once, and some that are killed in the middle. What they left is read here as
// the next server would read it.

import { fork, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { numberOf, upTo, workOf } from '../../headless/__tests__/works-cases'
import { OutputFolder } from '../output'

// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 30_000 })

/**
 * A server that keeps works with a number each, from the one it is given on, and
 * says their names: ten at once, or one after another for as long as it lives. An
 * odd one is one sound and a picture, an even one is two sounds, and each file
 * holds its number. All have the report that it is given: what has none that is
 * whole is not read again.
 */
const PROGRAM = `
import { OutputFolder } from './output'

const [, , path, first, report] = process.argv
const folder = new OutputFolder(path, '0.1.0')
const keep = async (number) => {
  const sound = { channels: [new Float32Array(8).fill(number / 10000)], sampleRate: 8000 }
  const work = { kind: 'piece', title: 'Rain', document: { number }, report: JSON.parse(report) }
  const { name } = await (number % 2 === 1
    ? folder.keep(work, [sound], Uint8Array.of(number))
    : folder.keep(work, [sound, sound]))
  process.send({ [name]: number })
}
process.on('message', async (how) => {
  let number = Number(first)
  for (; how === 'one after another'; number += 1) await keep(number)
  await Promise.all(Array.from({ length: 10 }, (_, index) => keep(number + index)))
  process.disconnect()
})
process.send({})
`

let base: string
let out: string
const servers: ChildProcess[] = []

beforeEach(async () => {
  base = realpathSync(mkdtempSync(join(tmpdir(), 'live-mix-processes-')))
  out = join(base, 'Made')
  await build({
    stdin: {
      contents: PROGRAM,
      loader: 'ts',
      resolveDir: fileURLToPath(new URL('..', import.meta.url)),
    },
    outfile: join(base, 'server.mjs'),
    bundle: true,
    format: 'esm',
    platform: 'node',
    target: 'es2022',
  })
})

afterEach(async () => {
  for (const server of servers.splice(0)) {
    if (server.exitCode !== null || server.signalCode !== null) continue
    server.kill()
    await once(server, 'exit')
  }
  rmSync(base, { recursive: true })
})

/** Starts a server, and answers once it is ready to be told to begin with a number. */
async function starting(first: number): Promise<ChildProcess> {
  const { report } = workOf('Rain', first)
  const server = fork(join(base, 'server.mjs'), [out, `${first}`, JSON.stringify(report)])
  servers.push(server)
  await once(server, 'message')
  return server
}

/** The number of the work that a version is of. It is in each of its files, and they have to agree. */
async function numberIn(name: string): Promise<number> {
  const folder = new OutputFolder(out, '0.1.0')
  const found = await folder.open(name)
  const number = Number(numberOf(found))
  const isOdd = number % 2 === 1
  const files = 'work' in found ? found.work.files : undefined
  expect(files?.audio, name).toHaveLength(isOdd ? 1 : 2)
  const picture = files?.picture && readFileSync(files.picture)[0]
  expect(picture, name).toBe(isOdd ? number : undefined)
  for (const { channels } of await folder.audio(name)) {
    expect(Math.round(channels[0][0] * 10_000), name).toBe(number)
  }
  return number
}

/** The numbers of the versions whose documents are there. */
const versions = () =>
  readdirSync(join(out, 'rain'))
    .flatMap((file) => /^rain@(\d+)\.json$/.exec(file)?.[1] ?? [])
    .map(Number)
    .sort((a, b) => a - b)

describe('servers that are programs of their own', () => {
  it('keep forty works of one title at once, four of them, with a version for each', async () => {
    const four = await Promise.all([1, 11, 21, 31].map(starting))
    const kept: Record<string, number> = {}
    const ended = four.map((server) => {
      server.on('message', (said) => void Object.assign(kept, said))
      return once(server, 'exit')
    })
    for (const server of four) server.send('ten at once')
    await Promise.all(ended)
    expect(versions()).toEqual(upTo(40))
    expect(Object.keys(kept)).toHaveLength(40)
    expect(Object.values(kept).sort((a, b) => a - b)).toEqual(upTo(40))
    for (const [name, number] of Object.entries(kept)) expect(await numberIn(name)).toBe(number)
    // Each has three files, and nothing else lies there.
    expect(readdirSync(join(out, 'rain'))).toHaveLength(3 * 40)
    expect(readdirSync(out)).toEqual(['rain'])
  })

  it('can be killed in the middle, and all that they said they had kept is there', async () => {
    const kept: Record<string, number> = {}
    for (const first of [1, 41, 81, 121]) {
      const server = await starting(first)
      const ended = once(server, 'exit')
      let said = 0
      server.on('message', (names) => {
        Object.assign(kept, names)
        said += 1
        // With no word before it, as when the power goes.
        if (said > first % 3) server.kill('SIGKILL')
      })
      server.send('one after another')
      expect(await ended).toEqual([null, 'SIGKILL'])
    }
    expect(Object.keys(kept).length).toBeGreaterThanOrEqual(4)
    for (const [name, number] of Object.entries(kept)) expect(await numberIn(name)).toBe(number)
    // What they had no time to say is there as a whole as well, or not at all.
    const there = versions()
    for (const version of there) await numberIn(`rain@${version}`)
    const { name } = await new OutputFolder(out, '0.1.0').keep(workOf('Rain', 200), [])
    const newest = Number(name.split('@')[1])
    expect(versions()).toEqual([...there, newest])
    expect(numberOf(await new OutputFolder(out, '0.1.0').open('rain'))).toBe(200)
  })
})
