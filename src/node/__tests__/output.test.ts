// The folder where what was made is kept: what lies in it and under which names,
// and what is said where nothing can be kept. What a person puts there or does
// to what is kept is in `output-persons.test.ts`, and what can happen in the
// middle of keeping in `output-moments.test.ts`.

import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  realpath,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { readWavInfo } from '../../core/render/encode'
import {
  LIVE_MIX,
  numberOf,
  soundOf,
  worksCases,
  workOf,
} from '../../headless/__tests__/works-cases'
import { type KeptWork, type WorkKind } from '../../headless/tools/works'
import { OutputFolder } from '../output'
import { DiskShelves } from '../output/shelves'

// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 30_000 })

/** A folder of the test's own, and in it the one where things are kept. */
let base: string
let out: string

beforeEach(async () => {
  base = await realpath(await mkdtemp(join(tmpdir(), 'live-mix-output-')))
  out = join(base, 'Made')
})

afterEach(async () => {
  vi.unstubAllEnvs()
  vi.useRealTimers()
  await rm(base, { recursive: true })
})

const NOON = new Date('2026-12-14T12:00:00Z')
const folder = (path = out) => new OutputFolder(path, LIVE_MIX, () => NOON)
const at = (path: string) => join(out, path)

/** Keeps a work, and answers it under its name. */
const keep = (title: string, number = 1, kind: WorkKind = 'piece'): Promise<KeptWork> =>
  folder().keep(workOf(title, number, kind), [soundOf(number)])

/** Everything in a folder that is no folder, by its path. */
async function filesIn(path: string): Promise<string[]> {
  const all = await readdir(path, { recursive: true, withFileTypes: true })
  return all
    .filter((each) => !each.isDirectory())
    .map((each) => relative(path, join(each.parentPath, each.name)))
    .sort()
}

/** What went wrong, as it is said. */
const saidBy = (call: Promise<unknown>): Promise<string> =>
  call.then(
    () => 'nothing went wrong',
    (error: unknown) => (error as Error).message,
  )

describe('a folder on a disk', () => {
  worksCases(() => {
    let now = NOON.getTime()
    return new OutputFolder(out, LIVE_MIX, () => new Date((now += 1000)))
  })
})

describe('what lies in the folder', () => {
  it('is a folder for each name with the files of every version, and the drafts out of sight', async () => {
    const picture = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 1, 2, 3)
    const piece = await folder().keep(workOf('Harbour at six', 1), [soundOf(1)], picture)
    await keep('Harbour at six', 2)
    const steps = await folder().keep(workOf('Footstep, gravel', 3, 'sound'), [
      soundOf(3, 1),
      soundOf(4, 1),
    ])
    await folder().draft({ kind: 'piece', title: 'Harbour at six', document: {} })
    expect(await filesIn(out)).toEqual([
      '.drafts/harbour-at-six@draft.json',
      'footstep-gravel/footstep-gravel@1-1.wav',
      'footstep-gravel/footstep-gravel@1-2.wav',
      'footstep-gravel/footstep-gravel@1.json',
      'harbour-at-six/harbour-at-six@1.json',
      'harbour-at-six/harbour-at-six@1.png',
      'harbour-at-six/harbour-at-six@1.wav',
      'harbour-at-six/harbour-at-six@2.json',
      'harbour-at-six/harbour-at-six@2.wav',
    ])
    expect(await readdir(out)).toHaveLength(3)
    expect(piece.files).toEqual({
      audio: [at('harbour-at-six/harbour-at-six@1.wav')],
      picture: at('harbour-at-six/harbour-at-six@1.png'),
      document: at('harbour-at-six/harbour-at-six@1.json'),
    })
    expect(steps.files).toEqual({
      audio: [1, 2].map((each) => at(`footstep-gravel/footstep-gravel@1-${each}.wav`)),
      document: at('footstep-gravel/footstep-gravel@1.json'),
    })
    expect(new Uint8Array(await readFile(piece.files?.picture ?? ''))).toEqual(picture)
  })

  it('has the sound in 24 bits at its own rate, and the same bytes for the same work', async () => {
    const [one, two] = [await keep('Rain', 7), await keep('Rain', 7)]
    const [first, second] = await Promise.all(
      [one, two].map(({ files }) => readFile(files?.audio[0] ?? '')),
    )
    expect(second.equals(first)).toBe(true)
    expect(readWavInfo(new Uint8Array(first).buffer)).toMatchObject({
      ...{ format: 'pcm', bitDepth: 24, sampleRate: 44100, channelCount: 2, frames: 64 },
    })

    // Dither is what silence is written as: a step up or down here and there.
    const silence = { channels: [new Float32Array(64)], sampleRate: 48000 }
    await folder().keep(workOf('Silence'), [silence])
    const [heard] = await folder().audio('silence')
    const steps = new Set([...heard.channels[0]].map((sample) => Math.abs(sample * 2 ** 23)))
    expect(steps).toEqual(new Set([0, 1]))
  })

  it('has beside it all that was said of a version, for a person to read', async () => {
    const work = {
      ...{ ...workOf('Harbour "at" six', 2), from: 'harbour-at-six@1' },
      recordings: ['lib:aaaaaaaaaaaa'],
    }
    await keep('Harbour at six')
    const { files } = await folder().keep(work, [soundOf(1), soundOf(2)])
    const text = await readFile(files?.document ?? '', 'utf8')
    expect(text.split('\n').slice(0, 14)).toEqual([
      '{',
      '  "format": 1,',
      '  "liveMix": "0.1.0",',
      '  "kind": "piece",',
      '  "name": "harbour-at-six@2",',
      '  "from": "harbour-at-six@1",',
      '  "made": "2026-12-14T12:00:00.000Z",',
      '  "title": "Harbour \\"at\\" six",',
      '  "variations": 2,',
      '  "recordings": [',
      '    "lib:aaaaaaaaaaaa"',
      '  ],',
      '  "document": {',
      '    "format": 1,',
    ])
    const { document, report } = JSON.parse(text) as Record<string, unknown>
    expect({ document, report }).toEqual({ document: work.document, report: work.report })

    // Where no clock is handed in, it is that of the computer.
    vi.setSystemTime(NOON.getTime() + 1000)
    const later = await new OutputFolder(out, LIVE_MIX).keep(work, [])
    expect(await readFile(later.files?.document ?? '', 'utf8')).toContain(
      '"made": "2026-12-14T12:00:01.000Z"',
    )
  })

  it('says nothing of where a version came from once a person made something else of that', async () => {
    const work = { ...workOf('Rain'), from: 'hail@1', recordings: ['lib:aaaaaaaaaaaa'] }
    const { files } = await folder().keep(work, [soundOf(1)])
    const path = files?.document ?? ''
    const fields = JSON.parse(await readFile(path, 'utf8')) as Record<string, unknown>
    for (const recordings of [5, [5], 'lib:aaaaaaaaaaaa']) {
      await writeFile(path, JSON.stringify({ ...fields, from: 5, liveMix: 5, recordings }))
      const read = await folder().newest({ kind: 'piece', title: 'Rain' })
      expect(read).toMatchObject({ name: 'rain@1', document: work.document })
      for (const field of ['from', 'liveMix', 'recordings']) expect(read).not.toHaveProperty(field)
    }
  })

  it('is looked into as often for one of many versions as for one of a few', async () => {
    await keep('Few')
    for (let number = 1; number <= 40; number += 1) await keep('Many', number)
    const looked = vi.spyOn(DiskShelves.prototype, 'at')
    const timesFor = async (title: string): Promise<number> => {
      looked.mockClear()
      const its = { kind: 'piece', title } as const
      expect(await folder().newestThat(its, () => false)).toBeUndefined()
      return looked.mock.calls.length
    }
    expect(await timesFor('Many')).toBe(await timesFor('Few'))
    looked.mockRestore()
  })

  it('leads past a version that a person broke to the one before it that is asked for', async () => {
    const kept = await keep('Rain', 1)
    for (const number of [2, 3])
      await writeFile((await keep('Rain', number)).files?.document ?? '', '{')
    const its = { kind: 'piece', title: 'Rain' } as const
    expect(await folder().newestThat(its, () => true)).toEqual(kept)
  })

  it('says nothing of where a draft came from either, or of what it is set against', async () => {
    const its = { kind: 'piece', title: 'Rain', document: { bars: 4 } } as const
    const draft = await folder().draft({ ...its, from: 'owl', against: 'hail@1' })
    const path = at('.drafts/rain@draft.json')
    const text = await readFile(path, 'utf8')
    expect(text).toContain('  "from": "owl",\n  "against": "hail@1",\n  "made": ')
    expect(await folder().open('rain')).toEqual({ draft })
    const fields = JSON.parse(text) as Record<string, unknown>
    await writeFile(path, JSON.stringify({ ...fields, from: 5, against: ['hail@1'] }))
    expect(await folder().open('rain')).toEqual({ draft: { ...its, name: 'rain@draft' } })
  })

  it('is made with the first thing that is kept, and not by asking for one', async () => {
    out = join(base, 'a/b/Made')
    // What is said of it is true as well where its disk is not connected, or another one was named.
    const nothing = `There is nothing named "rain": nothing that was made is in "${out}".`
    expect(await folder().open('rain')).toEqual({ wrong: nothing, near: [] })
    expect(await saidBy(folder().audio('rain'))).toBe(nothing)
    expect(await readdir(base)).toEqual([])
    await keep('Rain')
    expect(await filesIn(base)).toEqual(['a/b/Made/rain/rain@1.json', 'a/b/Made/rain/rain@1.wav'])
  })

  it('can be on another disk that a link leads to, and where ~ is the home of a person', async () => {
    const disk = join(base, 'Disk')
    await mkdir(disk)
    await symlink(disk, out)
    expect((await keep('Rain')).files?.document).toBe(at('rain/rain@1.json'))
    expect(await filesIn(disk)).toEqual(['rain/rain@1.json', 'rain/rain@1.wav'])

    vi.stubEnv('HOME', base)
    const { files } = await folder('~/Music').keep(workOf('Rain'), [soundOf(1)])
    expect(files?.document).toBe(join(base, 'Music/rain/rain@1.json'))
  })

  it('begins again when it was taken away between two calls', async () => {
    await keep('Rain', 1)
    await keep('Rain', 2)
    const works = folder()
    expect(numberOf(await works.open('rain'))).toBe(2)
    await rm(at('rain'), { recursive: true })
    expect(await works.open('rain')).toMatchObject({ near: [] })
    expect((await works.keep(workOf('Rain', 3), [soundOf(3)])).name).toBe('rain@1')
    await rm(out, { recursive: true })
    expect((await works.keep(workOf('Rain', 4), [soundOf(4)])).name).toBe('rain@1')
  })
})

describe('a document that is too large to be read again', () => {
  it('is not kept, and nothing is left of it', async () => {
    const work = { ...workOf('Rain'), document: { notes: 'C4 '.repeat(22 * 2 ** 20) } }
    const said = (name: string) =>
      `"${name}" cannot be kept: its document takes 67 MB, and 64 is the most. Leave out what it can do without.`
    expect(await saidBy(folder().keep(work, [soundOf(1)]))).toBe(said('rain@1'))
    expect(await saidBy(folder().draft(work))).toBe(said('rain@draft'))
    expect(await filesIn(out)).toEqual([])
  })
})

describe('a folder that cannot be written into', () => {
  it('is named, with what to do about it', async () => {
    await writeFile(out, 'a file')
    const look = 'Look at whether it is a folder, and whether the disk it is on is connected.'
    expect(await saidBy(keep('Rain'))).toBe(
      `Nothing can be kept in "${out}": the system says EEXIST. ${look}`,
    )
    expect(await folder().open('rain')).toEqual({
      wrong: `There is nothing named "rain": nothing that was made is in "${out}".`,
      near: [],
    })
    const under = join(out, 'more')
    expect(await saidBy(folder(under).keep(workOf('Rain'), [soundOf(1)]))).toBe(
      `Nothing can be kept in "${under}": the system says ENOTDIR. ${look}`,
    )
    expect(await readFile(out, 'utf8')).toBe('a file')
    await rm(out)
    // A link to a disk that is not connected.
    await symlink(join(base, 'Disk/Made'), out)
    expect(await saidBy(keep('Rain'))).toBe(
      `Nothing can be kept in "${out}": the system says ENOENT. ${look}`,
    )
    expect(await readdir(base)).toEqual(['Made'])
  })
})
