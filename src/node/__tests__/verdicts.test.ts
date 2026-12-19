// What a person said, at a computer: that it lies beside the library's index
// and not beside what was made, that it says which live-mix made the report it
// is of, and that the next program counts it, whatever became of the work. And
// what comes of two calls in one moment, to one program or to two.

import { copyFile, mkdtemp, readdir, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { hostOf } from '../../headless/__tests__/tools-support'
import { soundOf, workOf } from '../../headless/__tests__/works-cases'
import { type JsonObject } from '../../core/json'
import { type ToolHost } from '../../headless/tools/host'
import { keepVerdict } from '../../headless/tools/keep-verdict'
import { callTool } from '../../headless/tools/tool'
import { type KeptWork } from '../../headless/tools/works'
import { OutputFolder } from '../output'
import { diskRecords } from '../records'

// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 30_000 })

/** A folder of the test's own, and in it the one of what is made and the one of the library. */
let base: string
let out: string
let home: string

beforeEach(async () => {
  base = await realpath(await mkdtemp(join(tmpdir(), 'live-mix-verdicts-')))
  out = join(base, 'Made')
  home = join(base, 'home')
})

afterEach(async () => {
  await rm(base, { recursive: true })
})

/** What a program of this version of live-mix stands on: nothing of it is held from one to the next. */
const program = (version = '0.1.0'): ToolHost => ({
  ...hostOf(),
  works: new OutputFolder(out, version),
  records: diskRecords(home),
})

/** Keeps something that was made, whose report says that it is narrow. */
const make = (title: string, number = 1): Promise<KeptWork> =>
  program().works.keep(workOf(title, number), [soundOf(number)])

async function told(said: JsonObject, host = program()): Promise<string> {
  const { text, failed } = await callTool(keepVerdict, said, host)
  if (failed) throw new Error(text)
  return text
}

const files = (): Promise<string[]> => readdir(join(home, 'verdicts'))

const read = async (file: string): Promise<JsonObject> =>
  JSON.parse(await readFile(join(home, 'verdicts', file), 'utf8')) as JsonObject

describe('what made a work', () => {
  it('is known to whoever keeps it and to whoever opens it, and is not made up', async () => {
    expect(await make('Rain')).toMatchObject({ liveMix: '0.1.0' })
    const { works } = program('0.2.0')
    expect(await works.open('rain@1')).toMatchObject({ work: { liveMix: '0.1.0' } })
    // Whoever keeps something that says nothing of it writes down that it is theirs.
    const second = { ...workOf('Rain', 2), liveMix: undefined }
    const { files: its } = await works.keep(second, [soundOf(2)])
    expect(await works.open('rain@2')).toMatchObject({ work: { liveMix: '0.2.0' } })

    // A person can have changed the document, or taken the line out of it.
    const path = its?.document ?? ''
    const text = await readFile(path, 'utf8')
    for (const line of ['"liveMix": 2,', '']) {
      await writeFile(path, text.replace('"liveMix": "0.2.0",', line))
      const found = await works.open('rain@2')
      expect(found).toMatchObject({ work: { name: 'rain@2' } })
      expect('work' in found && 'liveMix' in found.work).toBe(false)
    }
  })
})

describe('what a person said', () => {
  it('is a file beside the library, and nothing of it is with what was made', async () => {
    await make('Rain')
    const before = await readdir(out, { recursive: true })
    await told(
      { of: 'rain@1', said: 'it is not wide', wrong: ['narrow', 'late'] },
      program('0.2.0'),
    )
    expect(await readdir(out, { recursive: true })).toEqual(before)
    const [file, ...others] = await files()
    expect(others).toEqual([])
    expect(file).toMatch(/^rain 1 .+\.json$/)
    expect(await read(file)).toMatchObject({
      record: { of: 'rain@1', said: 'it is not wide', report: { liveMix: '0.1.0' } },
    })
  })

  it('is on what was made here by the place of its file as well, and on no other file', async () => {
    const { files: its } = await make('Rain')
    const [place] = its?.audio ?? []
    expect(place).toBe(join(out, 'rain', 'rain@1.wav'))
    expect(await told({ of: place, said: 'it is not wide', wrong: ['narrow'] })).toMatch(
      /^Kept for rain@1\.\n/,
    )
    expect(await told({ of: place })).toContain('it is not wide')
    const [file] = await files()
    expect(await read(file)).toMatchObject({ record: { of: 'rain@1', work: 'rain@1' } })
    // Each of several variations has a file of its own.
    const both = await program().works.keep(workOf('Steps'), [soundOf(1), soundOf(2)])
    const [, second] = both.files?.audio ?? []
    expect(await told({ of: second, liked: ['it'] })).toMatch(/^Kept for steps@1-2\.\n/)

    // A copy can be another sound by now, and the picture and the document are none.
    const copy = join(base, 'rain@1.wav')
    await copyFile(place, copy)
    for (const of of [copy, 'rain@1.wav', place.replace('.wav', '.json')]) {
      const { text, failed } = await callTool(keepVerdict, { of, said: 'nice' }, program())
      expect([failed, text]).toEqual([
        true,
        expect.stringContaining('"of" is something that was made here, by its name') as string,
      ])
    }
  })

  it('is counted by the next program, also when the work is gone', async () => {
    for (const title of ['Rain', 'Snow']) {
      await make(title)
      await told({ of: `${title.toLowerCase()}@1`, wrong: ['narrow', 'too long'] })
    }
    await rm(out, { recursive: true })
    const score = await told({}, program())
    expect(score).toContain('- narrow: heard 2 times')
    expect(score).toContain('- snow@1: "too long"\n- rain@1: "too long"')
  })

  it('is counted without what a person broke, and once where they made a copy', async () => {
    for (const number of [1, 2, 3]) {
      await make('Rain', number)
      await told({ of: `rain@${number}`, wrong: ['narrow'] })
    }
    const [first, second] = await files()
    const text = await readFile(join(home, 'verdicts', second), 'utf8')
    await writeFile(join(home, 'verdicts', first), text.slice(0, 40))
    await writeFile(join(home, 'verdicts', `Copy of ${second}`), text)
    expect(await told({})).toContain('- narrow: heard 2 times')
  })
})

describe('two calls of one moment', () => {
  /** Whom the two go to. Two programs know nothing of each other but what lies in their home. */
  const WHERE: readonly [string, () => readonly [ToolHost, ToolHost]][] = [
    [
      'to one program',
      () => {
        const its = program()
        return [its, its]
      },
    ],
    ['to two programs with one home', () => [program(), program()]],
  ]

  it.each(WHERE)('that say the same are kept once and answered alike, %s', async (_, hosts) => {
    await make('Rain')
    const said = { of: 'rain@1', said: 'it is not wide', wrong: ['narrow', 'late'] }
    for (let round = 1; round <= 20; round += 1) {
      const [first, second] = await Promise.all(hosts().map((host) => told(said, host)))
      expect(second, `in round ${round}`).toBe(first)
      expect(await files(), `in round ${round}`).toHaveLength(1)
      await rm(join(home, 'verdicts'), { recursive: true })
    }
  })

  it.each(WHERE)('that say two things are kept one after the other, %s', async (_, hosts) => {
    await make('Rain')
    const [one, other] = hosts()
    await Promise.all([
      told({ of: 'rain@1', wrong: ['late'] }, one),
      told({ of: 'rain@1', liked: ['the keys'] }, other),
    ])
    const kept = await Promise.all((await files()).map(read))
    expect(kept.map(({ record }) => (record as JsonObject).turn).sort()).toEqual([1, 2])
  })
})
