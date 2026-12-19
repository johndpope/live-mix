// A library that an older version of this program has kept. What that one could
// not read this one may be able to, or may know why not, and of the file of an
// instrument it may make another. So the next look through a folder reads those
// files again, once, and leaves all else as it is.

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
import { gzipSync } from 'node:zlib'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { inline } from '../../headless/jobs'
import { big, joinBytes } from '../../library/__tests__/fixtures/byte-writer'
import { exsFile } from '../../library/__tests__/fixtures/exs-writer'
import { harmonics, hertz, noise, RATE, tone } from '../../library/__tests__/fixtures/made-audio'
import { liveFile, rack } from '../../library/__tests__/fixtures/rack-writer'
import { HEARING_VERSION } from '../../library/hear/index'
import { INSTRUMENT_VERSION } from '../../library/instrument-file'
import { type LibraryInstrument } from '../../library/types'
import { DiskLibrary } from '../library/disk-library'
import { type ScanProgress } from '../library/scan'
import { type InstrumentFile, READERS } from '../library/store'
import { kitFile, NOTES, oneAfterAnother, wavHead, wavOf } from './library-kit'

// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 30_000 })

/** Every file that was opened or read whole. */
const opened = vi.hoisted((): string[] => [])

vi.mock('node:fs/promises', async (original) => {
  const real = await original<Record<string, (...given: unknown[]) => unknown>>()
  const watched = ['open', 'readFile', 'copyFile'].map((name) => {
    const call = (path: unknown, ...more: unknown[]) => {
      opened.push(String(path))
      return real[name](path, ...more)
    }
    return [name, call] as const
  })
  return { ...real, ...Object.fromEntries(watched) }
})

let base: string
let samples: string
let other: string
const libraries: DiskLibrary[] = []

beforeEach(async () => {
  base = await realpath(await mkdtemp(join(tmpdir(), 'live-mix-older-')))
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

async function put(path: string, content: Uint8Array | string, folder = samples): Promise<void> {
  await mkdir(dirname(join(folder, path)), { recursive: true })
  await writeFile(join(folder, path), content)
}

/** Does something, and answers with the files of the two folders that it opened. */
async function openedBy(work: () => Promise<unknown>): Promise<string[]> {
  opened.length = 0
  await work()
  const inside = [samples, other].flatMap((folder) =>
    opened.filter((path) => path.startsWith(folder)).map((path) => path.slice(folder.length + 1)),
  )
  return [...new Set(inside)].sort()
}

interface IndexFile {
  sounds: {
    readonly places: readonly { readonly path: string }[]
    readonly heard: { readonly version: number }
  }[]
  instruments: LibraryInstrument[]
  unreadable: { readonly place: { readonly path: string }; reason: string }[]
  instrumentFiles: InstrumentFile[]
  readers?: number
}

const indexFile = () => join(base, 'home/library/index.json')
const readIndex = async () => JSON.parse(await readFile(indexFile(), 'utf8')) as IndexFile

/** Has what is kept be as another version left it, which has a number for how it reads, or none. */
async function leftBy(readers: number | undefined, change: (kept: IndexFile) => void) {
  const kept = await readIndex()
  kept.readers = readers
  kept.instrumentFiles = kept.instrumentFiles.map((file) => ({ ...file, readers }))
  change(kept)
  await writeFile(indexFile(), JSON.stringify(kept))
}

/** Three recordings, which an instrument has an octave over what is heard in them. */
const SOUNDING = [48, 52, 55]
const RECORDINGS = ['Parts/one.wav', 'Parts/two.wav', 'Parts/three.wav']
const recording = (note: number) => wavOf(tone(0.4, hertz(note), harmonics(1, 3)))

const KEYS = RECORDINGS.map((path, i) => {
  const root = SOUNDING[i] + 12
  return `<region> sample=${path} lokey=${root - 1} hikey=${root + 1} pitch_keycenter=${root}`
}).join('\n')

/** An AIFF file that one program alone can open, by the four letters for how it is packed. */
function locked(): Uint8Array {
  const common = big().u16(1).u32(100).u16(16)
  common.raw([0x40, 0x0e, 0xac, 0x44, 0, 0, 0, 0, 0, 0]).text('able').raw([0, 0])
  const chunks = big().text('AIFC').chunk('COMM', common.done()).chunk('SSND', new Uint8Array(90))
  return big().chunk('FORM', chunks.done()).done()
}

/** A rack in which nothing stands but a plug-in. */
const PLUG_IN = gzipSync(
  liveFile(
    rack({ chains: [{}] }).replace(
      '</DevicePresets>',
      '<AuPreset><IsOn Value="true" /></AuPreset></DevicePresets>',
    ),
  ),
)

/** The files that the older version could not read, or read in another way. */
const IN_QUESTION = ['Broken.wav', 'Keys.sfz', 'Locked.aif', 'Rack.adg']

async function fill(folder = samples): Promise<void> {
  for (const [i, path] of RECORDINGS.entries()) await put(path, recording(SOUNDING[i]), folder)
  await put('Keys.sfz', KEYS, folder)
  await put('Locked.aif', locked(), folder)
  await put('Rack.adg', PLUG_IN, folder)
  await put('Broken.wav', 'no sound at all', folder)
}

/** What the version before this one said of the same files, and what it made of the instrument. */
function asItWas(kept: IndexFile): void {
  const reasons: Readonly<Record<string, string>> = {
    'Locked.aif': 'Its samples are packed in a way that is not read here.',
    'Rack.adg': 'There are no recordings in it. an empty rack',
  }
  for (const each of kept.unreadable) each.reason = reasons[each.place.path] ?? each.reason
  kept.instruments = kept.instruments.map((each) => ({
    ...each,
    zones: each.zones.map((zone) => ({
      ...zone,
      rootNote: zone.rootNote + 12,
      ...{ lowNote: zone.lowNote + 12, highNote: zone.highNote + 12 },
    })),
    notes: [],
  }))
}

const rootsOf = (library: DiskLibrary, id: string): readonly number[] => {
  const entry = library.get(id)
  return entry?.type === 'instrument' ? entry.zones.map(({ rootNote }) => rootNote) : []
}
/** The id of the only instrument there is. */
const idIn = ({ instruments }: IndexFile): string => instruments.map(({ id }) => id).join()

describe('a library that an older version has kept', () => {
  it.each([
    ['had no number for how it reads', undefined],
    // It made instruments of their files in another way, and heard as this one does.
    ['had that of the version before', HEARING_VERSION + INSTRUMENT_VERSION - 1],
  ])('is read again once where it could not read, when that %s', async (_, readers) => {
    await fill()
    const first = await (await opening()).add(samples)
    expect(first.passed.map(({ why }) => why)).toEqual(['unreadable', 'live', 'preset'])
    const now = await readIndex()
    const id = idIn(now)
    await leftBy(readers, asItWas)

    const library = await opening()
    expect(rootsOf(library, id)).toEqual([60, 64, 67])
    await library.correct(id, { by: 'person', name: 'Mine' })
    let next = first
    expect(await openedBy(async () => (next = await library.add(samples)))).toEqual(IN_QUESTION)
    // What was made of the instrument is all that had been read of these.
    expect(next).toMatchObject({ known: RECORDINGS.length, read: 1, again: 1 })
    // All of it is now as this version has it, and as a folder that is new would have been read.
    const counts = { known: 0, read: 0, again: 0, seconds: 0 }
    expect({ ...next, ...counts }).toEqual({ ...first, ...counts })
    expect(rootsOf(library, id)).toEqual(SOUNDING)
    expect(library.get(id)).toMatchObject({ name: 'Mine', places: [{ path: 'Keys.sfz' }] })
    expect(await readIndex()).toEqual(now)

    expect(await openedBy(() => library.add(samples))).toEqual([])
    expect(await openedBy(async () => (await opening()).add(samples))).toEqual([])
  })

  it.each([
    ['the same', READERS],
    ['a higher one', READERS + 1],
  ])('is left as it is, when its number for how it reads is %s', async (_, readers) => {
    await fill()
    await (await opening()).add(samples)
    await leftBy(readers, asItWas)
    const library = await opening()
    expect(await openedBy(() => library.add(samples))).toEqual([])
    expect(rootsOf(library, idIn(await readIndex()))).toEqual([60, 64, 67])
  })

  it.each([
    ['says as well that an older one read it', READERS - 1],
    ['is as this version keeps it', READERS],
  ])(
    'has nothing changed where its recordings were heard by an older ear, when the file of an instrument %s',
    async (_, readers) => {
      await fill()
      await (await opening()).add(samples)
      const now = await readIndex()
      await leftBy(readers, (kept) => {
        kept.sounds = kept.sounds.map((each) => ({
          ...each,
          heard: { ...each.heard, version: HEARING_VERSION - 1 },
        }))
      })
      const next = await (await opening()).add(samples)
      // The three recordings, and the instrument that is made of them.
      expect(next).toMatchObject({ read: 4, again: 4 })
      expect(next).not.toHaveProperty('changed')
      expect(next).not.toHaveProperty('anew')
      expect(await readIndex()).toEqual(now)
    },
  )

  it('has the drums of a kit end each other once its file was read again, and keeps its name', async () => {
    for (const [i, name] of ['Closed Hat', 'Open Hat'].entries()) {
      await put(`Hats/${name}.wav`, wavOf(noise(0.2 + i, 0.3, i + 1)))
    }
    const regions = ['Closed Hat.wav key=42 group=1', 'Open Hat.wav key=46 group=2 off_by=1']
    await put('Kit.sfz', regions.map((words) => `<region> sample=Hats/${words}`).join('\n'))
    await (await opening()).add(samples)
    const now = await readIndex()
    // No version before the fifth way to read these files read which drums end others.
    await leftBy(HEARING_VERSION + 4, (kept) => {
      kept.instruments = kept.instruments.map(({ zones, ...each }) => ({
        ...each,
        zones: zones.map(({ choke: _, ...zone }) => zone),
      }))
    })
    const library = await opening()
    const endsOf = () => {
      const kit = library.get(idIn(now))
      return kit?.type === 'instrument' ? kit.zones.map(({ choke }) => choke) : []
    }
    expect(endsOf()).toEqual([undefined, undefined])
    expect(await openedBy(() => library.add(samples))).toEqual(['Kit.sfz'])
    expect(endsOf()).toEqual([{ group: 1 }, { group: 2, by: [1] }])
    expect(await readIndex()).toEqual(now)
    expect(await openedBy(() => library.add(samples))).toEqual([])
  })

  it('has every folder read again when its turn comes, whichever is first', async () => {
    await fill()
    await put('Locked too.aif', locked(), other)
    await put('Wide.sfz', KEYS.replaceAll('Parts', 'Wide'), other)
    for (const [i, path] of RECORDINGS.entries()) {
      await put(path.replace('Parts', 'Wide'), recording(SOUNDING[i] + 1), other)
    }
    const before = await opening()
    for (const folder of [samples, other]) await before.add(folder)
    await leftBy(undefined, asItWas)

    expect(await openedBy(async () => (await opening()).add(samples))).toEqual(IN_QUESTION)
    const library = await opening()
    const read = await openedBy(() => library.add(other))
    expect(read).toEqual(['Locked too.aif', 'Wide.sfz'])
    const { hits } = await library.search({ type: 'instrument' })
    expect(hits.map(({ entry }) => [entry.name, rootsOf(library, entry.id)])).toEqual([
      ['Keys', SOUNDING],
      // Each of its recordings sounds a semitone over the one of the same key there.
      ['Wide', SOUNDING.map((note) => note + 1)],
    ])
    for (const folder of [samples, other]) {
      expect(await openedBy(() => library.add(folder))).toEqual([])
    }
  })

  it('has an instrument read again that was made without a file which it can have now', async () => {
    await put(RECORDINGS[0], recording(60))
    await put(RECORDINGS[1], recording(64))
    await put('Keys.sfz', KEYS.split('\n').slice(0, 2).join('\n'))
    await (await opening()).add(samples)
    const whole = idIn(await readIndex())
    await leftBy(undefined, (kept) => {
      const at = kept.sounds.findIndex(({ places }) => places[0].path === RECORDINGS[1])
      const [{ places }] = kept.sounds.splice(at, 1)
      kept.unreadable = [{ place: places[0], reason: 'It could not be read.' }]
      const id = whole.replace(/.$/, (last) => (last === 'a' ? 'b' : 'a'))
      kept.instruments = kept.instruments.map(({ zones, ...each }) => {
        return { ...each, id, zones: zones.slice(0, 1) }
      })
    })
    const library = await opening()
    expect(library.get(whole)).toBeUndefined()
    expect(await openedBy(() => library.add(samples))).toEqual(['Keys.sfz', RECORDINGS[1]])
    expect(rootsOf(library, whole)).toEqual([60, 64])
  })

  it('leaves an instrument alone while a folder that it has sounds from is not there', async () => {
    for (const [i, path] of RECORDINGS.entries()) await put(path, recording(SOUNDING[i]), other)
    await put(
      'Far.exs',
      exsFile({
        samples: RECORDINGS.map((path) => {
          const [, file] = path.split('/')
          return { file, folder: join(other, 'Parts'), frames: 0.4 * RATE, rate: RATE }
        }),
        zones: SOUNDING.map((note, sample) => ({ sample, root: note + 12, keys: [note, note] })),
      }),
    )
    const before = await opening()
    for (const folder of [other, samples]) await before.add(folder)
    const id = idIn(await readIndex())
    expect(rootsOf(before, id)).toEqual(SOUNDING)
    await leftBy(undefined, asItWas)

    await rename(other, join(base, 'Elsewhere'))
    const library = await opening()
    expect(await openedBy(() => library.add(samples))).toEqual([])
    expect(rootsOf(library, id)).toEqual([60, 64, 67])
    await rename(join(base, 'Elsewhere'), other)
    expect(await openedBy(() => library.add(samples))).toEqual(['Far.exs'])
    expect(rootsOf(library, id)).toEqual(SOUNDING)
  })

  it('keeps an instrument whose notes lie in a file of another folder that is too long for a sound', async () => {
    const all = Int16Array.from(oneAfterAnother(), (sample) => sample * 2 ** 15)
    const [frames, file] = [RATE * 601, join(other, 'All.wav')]
    await put(
      'All.wav',
      joinBytes(wavHead(2 * frames, RATE, 1, 2), new Uint8Array(all.buffer)),
      other,
    )
    await truncate(file, 44 + 2 * frames)
    await put('Piano.exs', kitFile(file, undefined, frames))
    const before = await opening()
    for (const folder of [other, samples]) await before.add(folder)
    const now = await readIndex()
    expect(rootsOf(before, idIn(now))).toEqual(NOTES)
    await leftBy(undefined, () => undefined)

    const library = await opening()
    expect(await openedBy(() => library.add(samples))).toEqual(['Piano.exs'])
    expect(rootsOf(library, idIn(now))).toEqual(NOTES)
    expect(await library.missing(idIn(now))).toBeNull()
    expect(await openedBy(() => library.add(other))).toEqual([])
    expect(await readIndex()).toEqual(now)
  })

  it('is read to the end by the next look, when the first one was called off', async () => {
    await fill()
    await (await opening()).add(samples)
    const now = await readIndex()
    await leftBy(undefined, asItWas)
    const stop = new AbortController()
    const onProgress = ({ doing }: ScanProgress) => {
      if (doing === 'reading') stop.abort(new Error('That was enough.'))
    }
    const library = await opening()
    const broken = library.add(samples, { onProgress, signal: stop.signal })
    await expect(broken).rejects.toThrow('That was enough.')
    await library.close()

    const next = await opening()
    const read = await openedBy(() => next.add(samples))
    expect(read).toEqual(expect.arrayContaining(['Keys.sfz', 'Rack.adg']))
    expect(await readIndex()).toEqual(now)
    expect(await openedBy(() => next.add(samples))).toEqual([])
  })
})
