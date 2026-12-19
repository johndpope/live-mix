// What a person is told of a folder that is looked through again: a file that
// was changed is not one that is gone, what is passed over is told each time, and
// after an update it is known which folders the version before has read.

import {
  mkdir,
  mkdtemp,
  readFile,
  realpath,
  rename,
  rm,
  truncate,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { inline } from '../../headless/jobs'
import { type LibraryIndex } from '../../library/entry'
import { joinBytes } from '../../library/__tests__/fixtures/byte-writer'
import { harmonics, hertz, RATE, tone } from '../../library/__tests__/fixtures/made-audio'
import { HEARING_VERSION } from '../../library/hear/index'
import { DiskLibrary } from '../library/disk-library'
import { countsIn } from '../library/scan-report'
import { type InstrumentFile, READERS } from '../library/store'
import { kitFile, oneAfterAnother, wavHead, wavOf } from './library-kit'

vi.mock('../library/scan-report', { spy: true })
// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 30_000 })

let base: string
let samples: string
let other: string
const libraries: DiskLibrary[] = []

beforeEach(async () => {
  base = await realpath(await mkdtemp(join(tmpdir(), 'live-mix-told-')))
  samples = join(base, 'Samples')
  other = join(base, 'Other')
})

afterEach(async () => {
  await Promise.all(libraries.splice(0).map((library) => library.close()))
  await rm(base, { recursive: true })
})

/** The library as a program that starts now finds it. */
async function opening(): Promise<DiskLibrary> {
  const home = join(base, 'home')
  const library = await DiskLibrary.open({ home, workers: inline, ffmpeg: null })
  libraries.push(library)
  return library
}

async function put(path: string, content: Uint8Array, folder = samples): Promise<void> {
  await mkdir(dirname(join(folder, path)), { recursive: true })
  await writeFile(join(folder, path), content)
}

const SECONDS = 0.4
const note = (key: number): Uint8Array => wavOf(tone(SECONDS, hertz(key), harmonics(1, 3)))

const kept = (name: string): string => join(base, 'home/library', name)

/** Has what is kept be as the version before this one left it, or no more of it than the files of instruments. */
async function leftByOlder(isAll = true): Promise<void> {
  const text = await readFile(kept('index.json'), 'utf8')
  const index = JSON.parse(text) as LibraryIndex & { instrumentFiles: InstrumentFile[] }
  const readers = READERS - 1
  await writeFile(
    kept('index.json'),
    JSON.stringify({
      ...{ ...index, readers },
      sounds: index.sounds.map((each) => ({
        ...each,
        heard: { ...each.heard, version: HEARING_VERSION - (isAll ? 1 : 0) },
      })),
      instrumentFiles: index.instrumentFiles.map((file) => ({ ...file, readers })),
    }),
  )
}

describe('a folder that is looked through again', () => {
  it('has a file that was changed told as that, and only one that is gone as gone', async () => {
    for (const [i, name] of ['Kept', 'Changed', 'Gone'].entries()) {
      await put(`${name}.wav`, note(48 + i))
    }
    const library = await opening()
    await library.add(samples)
    await put('Changed.wav', wavOf(tone(2 * SECONDS, hertz(60), harmonics(1, 3))))
    await put('New.wav', note(62))
    await rm(join(samples, 'Gone.wav'))
    expect(await library.add(samples)).toMatchObject({
      ...{ sounds: 3, known: 1, read: 2, changed: 1, away: 1 },
    })
    // What was in the changed file is asked for by nobody who looks through the folder.
    const next = await library.add(samples)
    expect(next).toMatchObject({ sounds: 3, known: 3, read: 0, away: 1 })
    expect(next.changed).toBeUndefined()
  })

  it('has an instrument that is as it was told apart, where only a file that it is made of is another one', async () => {
    for (const [i, name] of ['Low', 'High'].entries()) await put(`${name}.wav`, note(48 + 12 * i))
    const both = '<region> sample=Low.wav key=48 <region> sample=High.wav key=60'
    const write = (text: string) => put('Harp.sfz', new TextEncoder().encode(text))
    await write(both)
    const library = await opening()
    await library.add(samples)
    const told = async () => {
      const { known, read, changed, anew } = await library.add(samples)
      return { known, read, changed, anew }
    }
    await rm(join(samples, 'High.wav'))
    expect(await told()).toEqual({ known: 1, read: 1, changed: undefined, anew: 1 })
    // Of the two that are read only the recording is another file than the one that was there.
    await put('High.wav', note(62))
    expect(await told()).toEqual({ known: 1, read: 2, changed: 1, anew: 1 })
    await write(`${both} // mine`)
    expect(await told()).toEqual({ known: 2, read: 1, changed: 1, anew: undefined })
  })

  it('has what is too long for a sound told each time, also right after an update', async () => {
    const all = Int16Array.from(oneAfterAnother(), (sample) => sample * 2 ** 15)
    const [frames, file] = [RATE * 601, join(samples, 'All.wav')]
    const head = wavHead(2 * frames, RATE, 1, 2)
    await put('All.wav', joinBytes(head, new Uint8Array(all.buffer)))
    await truncate(file, 44 + 2 * frames)
    await put('Piano.exs', kitFile(file, undefined, frames))
    const passed = [{ why: 'long', count: 1, examples: [{ path: 'All.wav' }] }]
    const library = await opening()
    expect(await library.add(samples)).toMatchObject({ instruments: 1, passed })
    expect(await library.add(samples)).toMatchObject({ instruments: 1, passed })
    await leftByOlder()
    const later = await opening()
    expect(await later.add(samples)).toMatchObject({ instruments: 1, passed })
    expect(await later.add(samples)).toMatchObject({ instruments: 1, passed })
  })
})

describe('a library that the version before has read', () => {
  const olderIn = (library: DiskLibrary) => library.folders().map(({ older }) => older)

  beforeEach(async () => {
    for (const key of [48, 52, 55]) await put(`${key}.wav`, note(key))
    await put('60.wav', note(60), other)
    const library = await opening()
    for (const folder of [samples, other]) await library.add(folder)
    expect(olderIn(library)).toEqual([undefined, undefined])
    await leftByOlder()
  })

  it('tells how much of each folder that is, until it was looked through again', async () => {
    const library = await opening()
    const each = 0.03 + 0.003 * SECONDS
    const [first, second] = olderIn(library)
    expect(first?.files).toBe(3)
    expect(first?.seconds).toBeCloseTo(3 * each, 6)
    expect(second?.files).toBe(1)
    expect(await library.add(samples)).toMatchObject({ read: 3, again: 3 })
    expect(olderIn(library)).toEqual([undefined, second])
  })

  const newly = (library: DiskLibrary, among?: ReadonlySet<string>) =>
    library.newlyOlder(among).map(({ path }) => path)

  it('tells of each folder once for as long as the program runs, of all of them or of those that are asked for', async () => {
    const library = await opening()
    const [, second] = library.folders()
    expect(newly(library, new Set())).toEqual([])
    expect(newly(library, new Set([second.id]))).toEqual([other])
    expect(newly(library)).toEqual([samples])
    expect(newly(library)).toEqual([])
    // Whoever looks at the folders still sees it, and so does whoever starts the program again.
    expect(olderIn(library).map((older) => older?.files)).toEqual([3, 1])
    expect(newly(await opening())).toEqual([samples, other])
  })

  it('tells of a folder that is away once it is there again', async () => {
    const library = await opening()
    await rename(samples, join(base, 'Away'))
    expect(newly(library)).toEqual([other])
    await rename(join(base, 'Away'), samples)
    expect(newly(library)).toEqual([samples])
    expect(newly(library)).toEqual([])
  })

  it('counts nothing for a search where none of it is older, and tells of an instrument where that alone is', async () => {
    await put('48.wav', note(48), other)
    await put('Keys.sfz', new TextEncoder().encode('<region> sample=48.wav key=48'), other)
    const library = await opening()
    for (const folder of [samples, other]) await library.add(folder)
    vi.mocked(countsIn).mockClear()
    expect(library.newlyOlder()).toEqual([])
    expect(countsIn).not.toHaveBeenCalled()

    await leftByOlder(false)
    const told = (await opening()).newlyOlder()
    expect(told).toMatchObject([{ path: other, older: { files: 1 } }])
  })
})
