// An instrument that a person wrote down in a file of its own, out of recordings
// of the library that lie in quite other folders: each is named by its id, and
// is found wherever it lies by now.

import { mkdir, mkdtemp, realpath, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { inline } from '../../headless/jobs'
import { RATE } from '../../library/__tests__/fixtures/made-audio'
import { type LibraryInstrument, type LibrarySound } from '../../library/types'
import { DiskLibrary } from '../library/disk-library'
import { idsOf, notesOf, oneAfterAnother, stretchAt, wavOf } from './library-kit'

// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 30_000 })

let base: string
let library: DiskLibrary

const at = (path: string) => join(base, path)
const [low, high] = notesOf()
const [lowId, highId] = idsOf()

async function put(path: string, content: Uint8Array | string): Promise<void> {
  await mkdir(dirname(at(path)), { recursive: true })
  await writeFile(at(path), content)
}

beforeEach(async () => {
  base = await realpath(await mkdtemp(join(tmpdir(), 'live-mix-by-id-')))
  library = await DiskLibrary.open({ home: at('home'), workers: inline, ffmpeg: null })
  await put('One/Low Pluck.wav', wavOf(low))
  await put('Two/High Pluck.wav', wavOf(high))
})

afterEach(async () => {
  await library.close()
  await rm(base, { recursive: true })
})

/** The one instrument that there is. */
async function found(): Promise<LibraryInstrument> {
  const { hits } = await library.search({ type: 'instrument' })
  expect(hits).toHaveLength(1)
  return hits[0].entry as LibraryInstrument
}

const soundsIn = ({ zones }: LibraryInstrument) => zones.map(({ sound }) => sound)

const BOTH = [
  `<region> key=48 sample=${lowId} // Low Pluck`,
  `<region> key=52 sample=${highId} // High Pluck`,
].join('\n')

describe('an instrument whose file names sounds of the library by their ids', () => {
  it('plays them wherever they lie, and is the same one when they are moved', async () => {
    await library.add(at('One'))
    await library.add(at('Two'))
    await put('Mine/Plucks.sfz', BOTH)
    await library.add(at('Mine'))
    const made = await found()
    expect(soundsIn(made)).toEqual([lowId, highId])
    expect(made.notes).toEqual([])
    expect(await library.missing(made.id)).toBeNull()

    await mkdir(at('One/Deeper'))
    await rename(at('One/Low Pluck.wav'), at('One/Deeper/Called otherwise.wav'))
    await library.add(at('One'))
    expect((await found()).id).toBe(made.id)
    expect(await library.missing(made.id)).toBeNull()
    expect(await library.audio(lowId)).toEqual({ channels: [low], sampleRate: RATE })
  })

  it('is told of one that the library never had by its name, and has it once it is there', async () => {
    await library.add(at('One'))
    await put('Mine/Plucks.sfz', BOTH)
    await library.add(at('Mine'))
    expect(soundsIn(await found())).toEqual([lowId])
    expect((await found()).notes).toEqual(['1 of its 2 sounds was not found: "High Pluck".'])
    await library.add(at('Two'))
    expect(soundsIn(await found())).toEqual([lowId, highId])
    expect((await found()).notes).toEqual([])
  })

  it('is told of one that lies in its own folder and is new there', async () => {
    await library.add(at('One'))
    await put('Mine/Plucks.sfz', BOTH)
    await library.add(at('Mine'))
    await put('Mine/Under any name.wav', wavOf(high))
    await library.add(at('Mine'))
    expect(soundsIn(await found())).toEqual([lowId, highId])
  })

  it('stays the one it was while a recording is away, and that is told by its name', async () => {
    await library.add(at('One'))
    await library.add(at('Two'))
    await put('Mine/Plucks.sfz', BOTH)
    await library.add(at('Mine'))
    const { id } = await found()
    await rename(at('Two'), at('Away'))
    // Written again, so that it is read while the recording is away.
    await put('Mine/Plucks.sfz', `${BOTH}\n`)
    await library.add(at('Mine'))
    expect((await found()).id).toBe(id)
    const missing = await library.missing(id)
    expect(missing?.said).toContain('"Plucks" lacks a recording. "High Pluck" cannot be played')
    await rename(at('Away'), at('Two'))
    expect(await library.missing(id)).toBeNull()
  })

  it('plays stretches of one as sounds of their own', async () => {
    await put('One/All.wav', wavOf(oneAfterAnother()))
    await library.add(at('One'))
    const [all] = (await library.search({ text: 'All', type: 'sound' })).hits
    const region = (i: number, key: number) => {
      const { from, to } = stretchAt(i)
      return `<region> key=${key} sample=${all.entry.id} offset=${from} end=${to - 1} // All`
    }
    await put('Mine/Cut.sfz', [region(0, 48), region(1, 52)].join('\n'))
    await library.add(at('Mine'))
    const made = await found()
    expect(soundsIn(made)).toEqual([lowId, highId])
    expect(library.get(highId) as LibrarySound).toMatchObject({
      places: [{ path: 'All.wav', stretch: stretchAt(1) }],
    })
    expect(await library.audio(highId)).toEqual({ channels: [high], sampleRate: RATE })
    // A stretch of what is a stretch itself, by its own id.
    await put(
      'Mine/Again.sfz',
      `<region> key=52 sample=${highId} offset=100 end=4099\n<region> key=53 sample=${highId} offset=4100 end=8099`,
    )
    await library.add(at('Mine'))
    const again = (await library.search({ text: 'Again', type: 'instrument' })).hits[0].entry
    const [first] = soundsIn(again as LibraryInstrument)
    expect(library.get(first) as LibrarySound).toMatchObject({
      places: [
        {
          path: 'All.wav',
          stretch: { from: stretchAt(1).from + 100, to: stretchAt(1).from + 4100 },
        },
      ],
    })
  })
})
