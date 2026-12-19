// A library that lives on disk, as whoever holds it sees it: folders that are
// named, looked through again, gone and back, pointed at anew and forgotten,
// what people say of a sound while all that goes on, and what a licence asks.

import { type Stats } from 'node:fs'
import {
  cp,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  realpath,
  rename,
  rm,
  stat,
  symlink,
  truncate,
  utimes,
  writeFile,
} from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { encodeWav } from '../../core/render/encode'
import { inline, type Workers } from '../../headless/jobs'
import { hertz, RATE, thump, tick, tone } from '../../library/__tests__/fixtures/made-audio'
import { soundId } from '../../library/entry'
import { DiskLibrary } from '../library/disk-library'
import { type ScanProgress } from '../library/scan'

// Much else can be going on at the machine. A wait ends as soon as what it is for has come.
vi.setConfig({ testTimeout: 30_000 })
const until = (holds: () => unknown) => vi.waitFor(holds, { timeout: 20_000, interval: 5 })

const disk = vi.hoisted(
  (): {
    /** Every file that was opened or read whole. */
    readonly opened: string[]
    /** Does something right before a file is opened, which waits for it. */
    before?: (path: string) => unknown
  } => ({ opened: [] }),
)

vi.mock('node:fs/promises', async (original) => {
  const real = await original<Record<string, (...given: unknown[]) => unknown>>()
  const watched = ['open', 'readFile', 'copyFile'].map((name) => {
    const call = async (path: unknown, ...more: unknown[]) => {
      disk.opened.push(String(path))
      await disk.before?.(String(path))
      return real[name](path, ...more)
    }
    return [name, call] as const
  })
  return { ...real, ...Object.fromEntries(watched) }
})

let base: string
let home: string
let samples: string
const libraries: DiskLibrary[] = []

beforeEach(async () => {
  base = await realpath(await mkdtemp(join(tmpdir(), 'live-mix-disk-')))
  home = join(base, 'home')
  samples = join(base, 'Samples')
  await mkdir(samples)
})

afterEach(async () => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  delete disk.before
  await Promise.all(libraries.splice(0).map((library) => library.close()))
  await rm(base, { recursive: true })
})

async function opening(workers: Workers = inline): Promise<DiskLibrary> {
  const library = await DiskLibrary.open({ home, workers, ffmpeg: null })
  libraries.push(library)
  return library
}

const wav = (samples: Float32Array): Uint8Array =>
  new Uint8Array(encodeWav({ channels: [samples], sampleRate: RATE }, { bitDepth: 32 }))
const idOf = (samples: Float32Array) => soundId([samples], RATE)

/** Writes a file under a folder. */
async function put(path: string, content: Uint8Array | string, folder = samples): Promise<void> {
  await mkdir(dirname(join(folder, path)), { recursive: true })
  await writeFile(join(folder, path), content)
}

const KICK = thump(120, 45, 0.2)
const SNARE = tick(0.15)
const BASS = tone(0.3, hertz(33))

/**
 * Workers that wait for each job to be let go. Two files that are read at once
 * come in any order, so one that is meant is told by how large it is.
 */
function gate() {
  const queue: { readonly size: number; readonly go: () => void }[] = []
  const run = (async (name, input, { signal } = {}) => {
    const { length } = (input as { bytes: Uint8Array }).bytes
    await new Promise<void>((go, reject) => {
      queue.push({ size: length, go })
      signal?.addEventListener('abort', () => reject(signal.reason as Error))
    })
    return inline.run(name, input)
  }) as Workers['run']
  return {
    queue,
    workers: { width: 1, run },
    /** Lets the job of a file go, once it has come. */
    async let({ length }: Uint8Array): Promise<void> {
      const meant = () => queue.findIndex(({ size }) => size === length)
      await until(() => expect(meant()).toBeGreaterThanOrEqual(0))
      queue.splice(meant(), 1)[0].go()
    },
  }
}

/** All that is in a folder, with sizes and every time that a file has. */
async function everything(folder: string): Promise<Record<string, unknown>> {
  const names = await readdir(folder, { recursive: true })
  const all = await Promise.all(
    ['', ...names].map(async (name) => {
      const { size, mtimeMs, ctimeMs, ino, mode }: Stats = await stat(join(folder, name))
      return [name, { size, mtimeMs, ctimeMs, ino, mode }] as const
    }),
  )
  return Object.fromEntries(all.sort(([a], [b]) => (a < b ? -1 : 1)))
}

describe('what a person says of a sound', () => {
  it('outlives a move to another folder and a second scan of both', async () => {
    const other = join(base, 'Other')
    await mkdir(other)
    await put('Drums/Snare 01.wav', wav(SNARE))
    const library = await opening()
    await library.add(samples)
    const id = idOf(SNARE)
    expect(library.get(id)).toMatchObject({ name: 'Snare 01', family: { value: 'snare' } })
    expect(await library.correct(id, { by: 'person', family: 'clap' })).toMatchObject({
      family: { value: 'clap', from: 'person' },
    })
    await rename(join(samples, 'Drums/Snare 01.wav'), join(other, 'Mine.wav'))
    await library.add(samples)
    await library.add(other)
    for (const each of [library, await opening()]) {
      const { hits } = await each.search({})
      expect(hits).toHaveLength(1)
      expect(hits[0].entry).toMatchObject({
        id,
        name: 'Mine',
        family: { value: 'clap', from: 'person', sure: 1 },
        places: [{ path: 'Mine.wav' }, { path: 'Drums/Snare 01.wav', away: true }],
      })
    }
  })

  it('holds when it is said while a scan is going on', async () => {
    await put('Bass.wav', wav(BASS))
    await put('Kick.wav', wav(KICK))
    await put('Snare.wav', wav(SNARE))
    const jobs = gate()
    const library = await opening(jobs.workers)
    const scan = library.add(samples)
    await jobs.let(wav(BASS))
    await until(() => expect(library.get(idOf(BASS))).toBeDefined())
    await library.correct(idOf(BASS), { by: 'person', name: 'The low one' })
    // It need not have been read yet.
    expect(await library.correct(idOf(SNARE), { by: 'model', family: 'clap' })).toBeUndefined()
    await jobs.let(wav(KICK))
    await jobs.let(wav(SNARE))
    await scan
    for (const each of [library, await opening()]) {
      expect(each.get(idOf(BASS))?.name).toBe('The low one')
      expect(each.get(idOf(SNARE))?.family).toMatchObject({ value: 'clap', from: 'model' })
    }
  })

  it('is refused for what is no id', async () => {
    const library = await opening()
    await expect(library.correct('Snare 01', { by: 'person', name: 'Mine' })).rejects.toThrow(
      '"Snare 01" is not the id of an entry',
    )
    expect(await readdir(join(home, 'library'))).toEqual([])
  })

  it('is kept by two that have the library open, and each learns of the other', async () => {
    await put('Kick.wav', wav(KICK))
    await put('Snare.wav', wav(SNARE))
    const mine = await opening()
    await mine.add(samples)
    const theirs = await opening()
    await Promise.all([
      mine.correct(idOf(KICK), { by: 'person', name: 'Mine' }),
      theirs.correct(idOf(SNARE), { by: 'person', name: 'Theirs' }),
    ])
    for (const library of [mine, theirs, await opening()]) {
      await library.search({})
      expect(library.get(idOf(KICK))?.name).toBe('Mine')
      expect(library.get(idOf(SNARE))?.name).toBe('Theirs')
    }
  })
})

describe('a folder that is looked through again', () => {
  it('has no file opened when nothing has changed, and one that has changed alone', async () => {
    await put('Kick.wav', wav(KICK))
    await put('Snare.wav', wav(SNARE))
    await put('Broken.wav', 'no sound at all')
    await put('Kit.sfz', '<region> sample=Kick.wav key=36 <region> sample=Snare.wav key=38')
    await put('credit.txt', 'Wherever it is heard, say: A friend')
    const first = await opening()
    const before = await first.add(samples)
    expect(before).toMatchObject({ sounds: 2, instruments: 1, known: 0, read: 3 })
    const inside = () => disk.opened.filter((path) => path.startsWith(samples))
    expect(inside().length).toBeGreaterThan(4)
    for (const library of [first, await opening()]) {
      disk.opened.length = 0
      const again = await library.add(samples)
      expect(inside()).toEqual([])
      expect(again).toMatchObject({ sounds: 2, instruments: 1, known: 3, read: 0 })
      expect(again.passed).toEqual(before.passed)
    }

    await put('Broken.wav', wav(BASS))
    disk.opened.length = 0
    expect(await first.add(samples)).toMatchObject({ sounds: 3, known: 3, read: 1, passed: [] })
    expect(new Set(inside())).toEqual(new Set([join(samples, 'Broken.wav')]))
  })

  it('is as it was before, to the last time of a file', async () => {
    await put('Keys/A3.wav', wav(tone(0.1, hertz(57))))
    await put('Keys/Broken.flac', 'fLaC and nothing else')
    await put('Keys/Loop.mp3', Uint8Array.of(0xff, 0xfb, 0x90, 0x64, 0, 0, 0, 0))
    await put('Keys.sfz', '<region> sample=Keys/A3.wav <region> sample=../home/x.wav')
    await put('.hidden/thing.wav', wav(KICK))
    await mkdir(join(samples, 'Empty'))
    const before = await everything(samples)
    const ffmpeg = join(base, 'ffmpeg')
    await writeFile(join(base, 'made.wav'), wav(BASS))
    await writeFile(ffmpeg, `#!/bin/sh\ncat '${join(base, 'made.wav')}'\n`, { mode: 0o755 })
    const library = await DiskLibrary.open({ home, workers: inline, ffmpeg })
    libraries.push(library)
    expect(await library.add(samples)).toMatchObject({ sounds: 2, instruments: 1 })
    await library.search({ text: 'keys' })
    await library.audio(idOf(BASS))
    await library.add(samples)
    expect(await everything(samples)).toEqual(before)
  })
})

describe('an instrument that is kept', () => {
  it('has how much louder a hard note is than a soft one by its file, also once all is opened again', async () => {
    await put('A1.wav', wav(BASS))
    await put('Keys.sfz', '<region> sample=A1.wav key=33 amp_veltrack=0')
    const first = await opening()
    await first.add(samples)
    for (const library of [first, await opening()]) {
      const { hits } = await library.search({ type: 'instrument' })
      expect(hits.map(({ entry }) => entry)).toMatchObject([{ name: 'Keys', rangeDb: 0 }])
    }
  })
})

describe('a folder that is gone', () => {
  it('keeps its entries as away, and they come back with it', async () => {
    await put('Kick.wav', wav(KICK))
    await put('Snare.wav', wav(SNARE))
    await put('Kit.sfz', '<region> sample=Kick.wav key=36 <region> sample=Snare.wav key=38')
    const others = join(base, 'Others')
    await put('Bass.wav', wav(BASS), others)
    const library = await opening()
    await library.add(samples)
    await rm(join(samples, 'Snare.wav'))
    await library.add(samples)
    await rename(samples, join(base, 'Unplugged'))

    // Also for one who opens the library now, and after it was written again meanwhile.
    for (const each of [library, await opening()]) {
      const { hits } = await each.search({ text: 'kick' })
      expect(hits[0].why.at(-1)).toMatch(/^away/)
      expect(each.get(idOf(KICK))).toMatchObject({ places: [{ path: 'Kick.wav', away: true }] })
      expect(each.folders()[0]).toMatchObject({ path: samples, there: false, sounds: 0, away: 2 })
    }
    await library.add(others)
    expect(library.folders().map(({ there }) => there)).toEqual([false, true])

    await rename(join(base, 'Unplugged'), samples)
    disk.opened.length = 0
    for (const each of [library, await opening()]) {
      expect(each.folders()[0]).toMatchObject({ there: true, sounds: 1, away: 1, instruments: 1 })
      await each.search({})
      expect(each.get(idOf(KICK))?.places[0].away).toBeUndefined()
      // What was away before it went is still.
      expect(each.get(idOf(SNARE))?.places).toMatchObject([{ path: 'Snare.wav', away: true }])
    }
    expect(disk.opened.filter((path) => path.startsWith(samples))).toEqual([])
  })

  it('comes back with them also when it was asked to be looked through meanwhile', async () => {
    const others = join(base, 'Others')
    await put('Kick.wav', wav(KICK))
    await put('Snare.wav', wav(SNARE), others)
    await (await opening()).add(samples)
    const jobs = gate()
    const library = await opening(jobs.workers)
    const scan = library.add(others)
    // It is there when it is named, and gone when its turn has come.
    const next = expect(library.add(samples)).rejects.toThrow(`There is no folder at "${samples}"`)
    await until(() => expect(jobs.queue).toHaveLength(1))
    await rename(samples, join(base, 'Unplugged'))
    await jobs.let(wav(SNARE))
    await scan
    await next
    expect(library.folders()[0]).toMatchObject({ there: false, sounds: 0, away: 1 })
    await rename(join(base, 'Unplugged'), samples)
    for (const each of [library, await opening()]) {
      expect(each.folders()[0]).toMatchObject({ there: true, sounds: 1, away: 0 })
    }
  })

  it('is away once it was looked through, when it went in the middle of that', async () => {
    await put('Kick.wav', wav(KICK))
    const jobs = gate()
    const library = await opening(jobs.workers)
    const scan = library.add(samples)
    await until(() => expect(jobs.queue).toHaveLength(1))
    await rename(samples, join(base, 'Unplugged'))
    expect(library.folders()).toMatchObject([{ there: false, scanning: true, waiting: 1 }])
    // All that is in it had been read by then.
    await jobs.let(wav(KICK))
    expect(await scan).toMatchObject({ sounds: 1 })
    expect(library.folders()).toMatchObject([{ there: false, sounds: 0, away: 1 }])
    await rename(join(base, 'Unplugged'), samples)
    expect(library.folders()).toMatchObject([{ there: true, sounds: 1, away: 0 }])
  })

  it('is away as well when the system has only an error to say of it', async () => {
    await put('Kick.wav', wav(KICK))
    const library = await opening()
    await library.add(samples)
    await rename(samples, join(base, 'Unplugged'))
    // It leads to itself, and stands for a share of another computer that does not answer.
    await symlink(samples, samples)
    expect(library.folders()).toMatchObject([{ there: false, sounds: 0, away: 1 }])
  })

  it('is known again at another path, with nothing read anew', async () => {
    await put('Kick.wav', wav(KICK))
    await put('Deep/Snare.wav', wav(SNARE))
    const library = await opening()
    await library.add(samples)
    const before = library.folders()
    const drive = join(base, 'Drive')
    await rename(samples, drive)
    await put('Bass.wav', wav(BASS), drive)
    disk.opened.length = 0
    expect(await library.add(drive)).toMatchObject({ sounds: 3, known: 2, read: 1 })
    expect(new Set(disk.opened.filter((path) => path.startsWith(drive)))).toEqual(
      new Set([join(drive, 'Bass.wav')]),
    )
    expect(library.folders()).toHaveLength(before.length)
    expect(library.folders()[0]).toMatchObject({ path: drive, name: 'Drive', there: true })
    expect(library.get(idOf(KICK))?.places).toHaveLength(1)
  })

  it('is known again at another path also when a few of its files are gone since', async () => {
    const tones = Array.from({ length: 20 }, (_, i) => tone(0.02, 300 + i))
    for (const [i, each] of tones.entries()) await put(`Tone ${i}.wav`, wav(each))
    const library = await opening()
    await library.add(samples)
    const drive = join(base, 'Drive')
    await rename(samples, drive)
    await rm(join(drive, 'Tone 7.wav'))
    await rm(join(drive, 'Tone 9.wav'))
    expect(await library.add(drive)).toMatchObject({ sounds: 18, known: 18, read: 0, away: 2 })
    expect(library.folders()).toMatchObject([{ path: drive }])
  })

  it('is another one as long as the first is there, or when something of it is not in it', async () => {
    await put('Kick.wav', wav(KICK))
    await utimes(join(samples, 'Kick.wav'), 1_700_000_000.4, 1_700_000_000.4)
    await put('Snare.wav', wav(SNARE))
    const library = await opening()
    await library.add(samples)
    const copy = join(base, 'Copy')
    await cp(samples, copy, { recursive: true, preserveTimestamps: true })
    await library.add(copy)
    expect(library.folders()).toHaveLength(2)
    // The same file in two folders is one sound, with two places.
    expect((await library.search({})).hits).toHaveLength(2)
    expect(library.get(idOf(KICK))?.places).toHaveLength(2)

    const less = join(base, 'Less')
    await rename(copy, less)
    await rm(join(less, 'Snare.wav'))
    expect(await library.add(less)).toMatchObject({ known: 0, read: 1 })
    expect(library.folders().map(({ path }) => path)).toEqual([samples, copy, less])

    // Two files can have one name and one size, and be made one right after the other.
    let last = less
    for (const [i, seconds] of [1_700_000_001.6, 1_700_000_000.4005].entries()) {
      const later = join(base, `Later ${i}`)
      await rename(last, later)
      last = later
      await utimes(join(later, 'Kick.wav'), seconds, seconds)
      expect(await library.add(later)).toMatchObject({ known: 0, read: 1 })
      expect(library.folders()).toHaveLength(4 + i)
    }
  })
})

describe('the folders', () => {
  it('are told of by where they are and how far they were read alone as well, with no look at them', async () => {
    await put('Kick.wav', wav(KICK))
    const others = join(base, 'Others')
    await put('Snare.wav', wav(SNARE), others)
    const library = await opening()
    expect(library.roots()).toEqual([])
    await library.add(samples)
    await library.add(others)
    const asked = library
      .folders()
      .map(({ id, path, name, there, lookedMs, scanning, waiting }) => ({
        ...{ id, path, name, there, lookedMs, scanning, waiting },
      }))
    expect(asked.map(({ name }) => name)).toEqual(['Samples', 'Others'])
    await rename(samples, join(base, 'Unplugged'))
    expect(library.roots()).toEqual(asked)
    // Whoever looks at a folder that is away finds that its sounds are as well.
    const isAway = () => library.get(idOf(KICK))?.places[0].away ?? false
    expect(isAway()).toBe(false)
    expect(library.folders()[0].there).toBe(false)
    expect(isAway()).toBe(true)
    expect(library.roots()).toEqual([{ ...asked[0], there: false }, asked[1]])
    await rename(join(base, 'Unplugged'), samples)
    await library.refresh()
    expect(library.roots()).toEqual(asked)
  })

  it('say what is in each, and when it was last looked through', async () => {
    await put('Kick.wav', wav(KICK))
    await put('Broken.wav', 'no sound at all')
    const library = await opening()
    expect(library.folders()).toEqual([])
    const before = Date.now()
    await library.add(samples)
    const [folder] = library.folders()
    expect(folder).toEqual({
      id: library.get(idOf(KICK))?.places[0].folder,
      path: samples,
      name: 'Samples',
      there: true,
      lookedMs: expect.any(Number),
      scanning: false,
      waiting: 0,
      sounds: 1,
      loops: 0,
      families: { kick: 1 },
      instruments: 0,
      away: 0,
    })
    expect(folder.lookedMs).toBeGreaterThanOrEqual(before)
    expect(folder.lookedMs).toBeLessThanOrEqual(Date.now())
    expect((await opening()).folders()).toEqual([folder])

    const scanning: [doing: string, isScanned: boolean][] = []
    await library.add(samples, {
      onProgress: ({ doing }) => scanning.push([doing, library.folders()[0].scanning]),
    })
    expect(scanning).toEqual([
      ['listing', true],
      ['listing', true],
    ])
    expect(library.folders()[0].scanning).toBe(false)
  })

  it('have an instrument that names make where all of its sounds are, and nowhere else', async () => {
    for (const [name, note] of Object.entries({ C3: 48, E3: 52, G3: 55, C4: 60 })) {
      await put(`Felt/Felt ${name}.wav`, wav(tone(0.15, hertz(note))))
    }
    const others = join(base, 'Others')
    await put('A copy of one.wav', wav(tone(0.15, hertz(60))), others)
    const library = await opening()
    expect(await library.add(samples)).toMatchObject({ sounds: 4, instruments: 1 })
    expect(await library.add(others)).toMatchObject({ sounds: 1, instruments: 0 })
  })

  it('are one when the same is named in two ways', async () => {
    await put('Kick.wav', wav(KICK))
    await symlink(samples, join(base, 'Link'))
    const library = await opening()
    await library.add(samples)
    const told = new Set<string>()
    const onProgress = ({ folder }: ScanProgress) => void told.add(folder)
    await put('Snare.wav', wav(SNARE))
    expect(await library.add(join(base, 'Link'), { onProgress })).toMatchObject({
      folder: samples,
      known: 1,
      read: 1,
    })
    expect(told).toEqual(new Set([samples]))
    expect(library.folders()).toMatchObject([{ path: samples }])
  })

  it('are refused in words when they are not to be read whole, or something is written in them', async () => {
    const library = await opening()
    // What ffmpeg is to read is copied there.
    vi.stubEnv('TMPDIR', join(samples, 'Deep/tmp'))
    await mkdir(join(samples, 'Deep/tmp'), { recursive: true })
    await expect(library.add(samples)).rejects.toThrow(
      `"${samples}" holds the folder in which programs keep what is temporary, "${join(samples, 'Deep/tmp')}". Name the folder your samples are in.`,
    )
    vi.unstubAllEnvs()
    await expect(library.add(homedir())).rejects.toThrow(/Name the folder your samples are in/)
    await expect(library.add(join(base, 'None'))).rejects.toThrow(/There is no folder at/)
    await expect(library.add(base)).rejects.toThrow(/in which the library keeps its own files/)
    await expect(library.add(join(home, 'library'))).rejects.toThrow(/its own files/)
    expect(library.folders()).toEqual([])
  })

  it('are not the one that this program was started in when no name is given', async () => {
    await put('Kick.wav', wav(KICK))
    vi.spyOn(process, 'cwd').mockReturnValue(samples)
    const library = await opening()
    for (const name of ['', ' ']) {
      await expect(library.add(name)).rejects.toThrow('No folder was named.')
      expect(library.folders()).toEqual([])
    }
    await library.add('.')
    for (const name of ['', ' ']) {
      await expect(library.forget(name)).rejects.toThrow('No folder was named.')
      expect(library.folders()).toMatchObject([{ path: samples, sounds: 1 }])
    }
  })

  it('go when they are forgotten, with what is in no other, and what was said stays', async () => {
    const others = join(base, 'Others')
    await put('Kick.wav', wav(KICK))
    await put('Snare.wav', wav(SNARE))
    await put('Kit.sfz', '<region> sample=Kick.wav key=36 <region> sample=Snare.wav key=38')
    await put('Copy of a kick.wav', wav(KICK), others)
    const library = await opening()
    await library.add(samples)
    await library.add(others)
    await library.correct(idOf(SNARE), { by: 'person', family: 'clap' })
    const before = await everything(samples)
    await library.forget(samples)
    for (const each of [library, await opening()]) {
      expect(each.folders().map(({ path }) => path)).toEqual([others])
      expect((await each.search({})).hits.map(({ entry }) => entry.id)).toEqual([idOf(KICK)])
      expect(each.get(idOf(KICK))?.places).toHaveLength(1)
    }
    expect(await everything(samples)).toEqual(before)
    const index = await readFile(join(home, 'library/index.json'), 'utf8')
    expect(index).toContain(idOf(KICK))
    expect(index).not.toContain(idOf(SNARE))
    await library.add(samples)
    expect(library.get(idOf(SNARE))?.family).toMatchObject({ value: 'clap', from: 'person' })
    expect(library.folders().map(({ path, sounds }) => [path, sounds])).toEqual([
      [others, 1],
      [samples, 2],
    ])
    await expect(library.forget(join(base, 'None'))).rejects.toThrow(
      `No folder of the library is at "${join(base, 'None')}". It has "${others}" and "${samples}".`,
    )
  })

  it('are known by what no other was before, also one that was taken out', async () => {
    const [others, third] = [join(base, 'Others'), join(base, 'Third')]
    await put('Kick.wav', wav(KICK))
    await put('Snare.wav', wav(SNARE), others)
    await put('Bass.wav', wav(BASS), third)
    const mine = await opening()
    const ids = (library: DiskLibrary) => library.folders().map(({ id }) => id)
    await mine.add(samples)
    await mine.add(others)
    const [first, second] = ids(mine)
    await mine.forget(others)
    // It is known still once one that is left was looked through again.
    await mine.add(samples)
    // Another program knows it too, and so does this one of what the other did.
    const theirs = await opening()
    await theirs.add(third)
    const [, next] = ids(theirs)
    await theirs.forget(third)
    await theirs.forget(samples)
    await mine.add(others)
    expect(new Set([first, second, next, ...ids(mine)]).size).toBe(4)

    // What an older live-mix kept has no number, and goes by the ids that are there.
    const file = join(home, 'library/folders.json')
    const kept = JSON.parse(await readFile(file, 'utf8')) as Record<string, unknown>
    const [folder] = kept.folders as readonly object[]
    await writeFile(file, JSON.stringify({ version: 1, folders: [{ ...folder, id: 'f7' }] }))
    const later = await opening()
    await later.add(third)
    expect(ids(later)).toEqual(['f7', 'f8'])
  })

  it('are known by what no other was before, also where an older live-mix writes beside this one', async () => {
    const others = join(base, 'Others')
    await put('Kick.wav', wav(KICK))
    await put('Snare.wav', wav(SNARE), others)
    const library = await opening()
    await library.add(samples)
    await library.add(others)
    const [first, second] = library.folders().map(({ id }) => id)
    await library.forget(others)
    // That one keeps the folders alone, and not which id was the last.
    const file = join(home, 'library/folders.json')
    const { version, folders } = JSON.parse(await readFile(file, 'utf8')) as Record<string, unknown>
    await writeFile(file, JSON.stringify({ version, folders }))
    await library.refresh()
    await library.add(others)
    const [stays, next] = library.folders().map(({ id }) => id)
    expect(stays).toBe(first)
    expect([first, second]).not.toContain(next)
  })

  it.each(['index.json', 'folders.json'])(
    'stay when they cannot be taken out of %s, and the next one is another',
    async (name) => {
      const [others, third] = [join(base, 'Others'), join(base, 'Third')]
      await put('Kick.wav', wav(KICK))
      await put('Snare.wav', wav(SNARE), others)
      await put('Bass.wav', wav(BASS), third)
      const library = await opening()
      await library.add(samples)
      await library.add(others)
      disk.before = (path) => {
        // A disk with too little room for this file can still have enough for another.
        if (!path.includes(`${name}.`)) return
        throw Object.assign(new Error('ENOSPC'), { code: 'ENOSPC' })
      }
      const full = `${name}" cannot be written: the system says ENOSPC.`
      await expect(library.forget(others)).rejects.toThrow(full)
      expect(library.folders().map(({ path, sounds }) => [path, sounds])).toEqual([
        [samples, 1],
        [others, 1],
      ])
      await expect(library.add(third)).rejects.toThrow(full)
      // What it says of a sound is where that lies, for whoever opens the library then.
      const where = async (each: DiskLibrary) => {
        const paths = new Map(each.folders().map(({ id, path }) => [id, path]))
        const { hits } = await each.search({})
        return hits.flatMap(({ entry }) =>
          entry.places.map(({ folder, path }) => join(paths.get(folder) ?? '', path)),
        )
      }
      const all = [join(samples, 'Kick.wav'), join(others, 'Snare.wav'), join(third, 'Bass.wav')]
      for (const path of await where(await opening())) expect(all).toContain(path)

      delete disk.before
      await library.add(third)
      for (const each of [library, await opening()]) {
        expect((await where(each)).sort()).toEqual([...all].sort())
      }
      await library.forget(others)
      for (const each of [library, await opening()]) {
        expect(each.folders().map(({ path }) => path)).toEqual([samples, third])
        expect((await where(each)).sort()).toEqual([all[0], all[2]].sort())
      }
    },
  )

  it('can be forgotten while they are looked through, and while another is', async () => {
    const others = join(base, 'Others')
    await put('Kick.wav', wav(KICK))
    await put('Bass.wav', wav(BASS), others)
    await put('Snare.wav', wav(SNARE), others)
    await (await opening()).add(samples)
    const jobs = gate()
    const library = await opening(jobs.workers)
    const scan = library.add(others)
    await until(() => expect(jobs.queue).toHaveLength(2))
    await library.forget(samples)
    expect(library.folders()).toMatchObject([{ path: others, scanning: true, waiting: 2 }])
    // It has been read, and is taken in when the scan ends if the one before it has not.
    await jobs.let(wav(SNARE))
    await until(() => expect(library.folders()).toMatchObject([{ waiting: 1 }]))
    const ended = expect(scan).rejects.toThrow(`"${others}" was forgotten`)
    await library.forget(others)
    for (const each of [library, await opening()]) {
      expect(each.folders()).toEqual([])
      expect((await each.search({})).hits).toEqual([])
    }
    await ended
  })

  it('can be forgotten in the very moment in which another has been looked through', async () => {
    const others = join(base, 'Others')
    await put('Kick.wav', wav(KICK))
    await put('Snare.wav', wav(SNARE), others)
    const library = await opening()
    await library.add(samples)
    let forgotten: Promise<void> | undefined
    disk.before = async (path) => {
      // The lock is looked at once more before it is let go of.
      const isLast = path.endsWith('scan.lock') && library.folders().at(1)?.scanning === false
      await Promise.resolve()
      if (isLast) forgotten ??= library.forget(samples)
    }
    await library.add(others)
    expect(forgotten).toBeDefined()
    await forgotten
    expect(library.folders()).toMatchObject([{ path: others }])
  })

  it('wait for their turn to be looked through, and can be called off or forgotten until then', async () => {
    const others = join(base, 'Others')
    await put('Kick.wav', wav(KICK))
    await put('Snare.wav', wav(SNARE), others)
    const jobs = gate()
    const library = await opening(jobs.workers)
    const scan = library.add(samples)
    await until(() => expect(jobs.queue).toHaveLength(1))

    const stop = new AbortController()
    const second = expect(library.add(others, { signal: stop.signal })).rejects.toThrow('Enough.')
    const third = expect(library.add(others)).rejects.toThrow(`"${others}" was forgotten`)
    const fourth = expect(library.add(others)).rejects.toThrow(`"${others}" was forgotten`)
    stop.abort(new Error('Enough.'))
    await library.forget(others)
    // None of them waits for the first, which has not got any further.
    await Promise.all([second, third, fourth])
    const last = library.add(others)
    // This one does, though there is nobody between them now. It has had time enough to begin.
    for (let i = 0; i < 50; i += 1) await stat(base)
    const goesOn = [{ path: samples, scanning: true, waiting: 1 }]
    expect(library.folders()).toMatchObject(goesOn)
    expect(library.roots()).toMatchObject(goesOn)

    await jobs.let(wav(KICK))
    expect(await scan).toMatchObject({ sounds: 1 })
    expect(library.folders()[0]).toMatchObject({ path: samples, scanning: false })
    await jobs.let(wav(SNARE))
    expect(await last).toMatchObject({ sounds: 1 })
  })

  it('can be forgotten before all of their files are known', async () => {
    for (let i = 0; i < 100; i += 1) await put(`Tone ${i}.wav`, wav(tone(0.01, 300 + i)))
    const library = await opening()
    let forgotten: Promise<void> | undefined
    const onProgress = () => {
      forgotten ??= library.forget(samples)
    }
    await expect(library.add(samples, { onProgress })).rejects.toThrow(
      `"${samples}" was forgotten before all of it was looked through.`,
    )
    await forgotten
    expect(library.folders()).toEqual([])
    expect((await library.search({})).hits).toEqual([])
  })

  it('are looked through when that was asked after they were forgotten, in that order', async () => {
    await put('Kick.wav', wav(KICK))
    const library = await opening()
    let asked: [Promise<void>, Promise<unknown>] | undefined
    const inOneGo = () => {
      asked ??= [library.forget(samples), library.add(samples)]
    }
    const scan = library.add(samples, { onProgress: inOneGo })
    await expect(scan).rejects.toThrow(`"${samples}" was forgotten`)
    for (const when of ['while it was looked through', 'when that was done']) {
      inOneGo()
      const [forgotten, again] = asked ?? []
      await forgotten
      expect(await again, when).toMatchObject({ sounds: 1, known: 0, read: 1 })
      for (const each of [library, await opening()]) {
        expect(each.folders(), when).toMatchObject([{ path: samples, sounds: 1 }])
      }
      asked = undefined
    }
  })
})

describe('two that have one library open', () => {
  it('read and search side by side, and one at a time looks through folders', async () => {
    const others = join(base, 'Others')
    await put('Kick.wav', wav(KICK))
    await put('Snare.wav', wav(SNARE), others)
    const jobs = gate()
    const mine = await opening(jobs.workers)
    const theirs = await opening()
    const scan = mine.add(samples)
    await until(() => expect(jobs.queue).toHaveLength(1))
    // By the time they are told that they may not, the search is waiting to hear what there is.
    disk.before = async (path) => {
      for (let i = 0; i < 20 && path.endsWith('scan.lock'); i += 1) await stat(base)
    }
    const found = theirs.search({ text: 'kick' })
    await expect(theirs.add(others)).rejects.toThrow(`process ${process.pid}`)
    expect((await found).hits).toEqual([])
    delete disk.before
    await expect(theirs.forget(samples)).rejects.toThrow(`process ${process.pid}`)
    const going = { folder: samples, doing: 'waiting', done: 0, total: 1 }
    expect(await theirs.search({ text: 'kick' })).toMatchObject({ hits: [], scan: going })
    await jobs.let(wav(KICK))
    await scan
    const after = await theirs.search({ text: 'kick' })
    expect(after.hits).toHaveLength(1)
    expect(after.scan).toBeUndefined()
    await theirs.add(others)
    expect((await mine.search({ text: 'snare' })).hits[0].entry.name).toBe('Snare')
    expect(mine.folders()).toHaveLength(2)
  })

  it('know at once what the other has read and said, when they have looked', async () => {
    await put('Kick.wav', wav(KICK))
    await put('credit.txt', 'Wherever it is heard, say: Somebody')
    const [mine, theirs] = [await opening(), await opening()]
    await mine.add(samples)
    await mine.correct(idOf(KICK), { by: 'person', name: 'Boom' })
    expect(theirs.get(idOf(KICK))).toBeUndefined()
    await theirs.refresh()
    expect(theirs.get(idOf(KICK))?.name).toBe('Boom')
    expect(theirs.credit(idOf(KICK))).toBe('Somebody')
    expect(theirs.folders()).toMatchObject([{ path: samples, sounds: 1 }])
  })

  it('lose what they read when they were still for so long that the other took over', async () => {
    const others = join(base, 'Others')
    await put('Kick.wav', wav(KICK))
    await put('Snare.wav', wav(SNARE), others)
    const jobs = gate()
    const mine = await opening(jobs.workers)
    const scan = mine.add(samples)
    await until(() => expect(jobs.queue).toHaveLength(1))
    // It is taken away when a minute has gone by, as when the computer slept.
    await rm(join(home, 'library/scan.lock'))
    const theirs = await opening()
    await theirs.add(others)
    const ended = expect(scan).rejects.toThrow(
      'Another program has taken over the library, because this one was still for more than a minute.',
    )
    await jobs.let(wav(KICK))
    await ended
    for (const library of [mine, theirs, await opening()]) {
      expect((await library.search({})).hits.map(({ entry }) => entry.name)).toEqual(['Snare'])
    }
    const again = mine.add(samples)
    await jobs.let(wav(KICK))
    expect(await again).toMatchObject({ read: 1 })
    expect((await theirs.search({})).hits).toHaveLength(2)
  })
})

describe('the own files of a library', () => {
  it('are where live-mix keeps its own when no home is given, and not where it was started', async () => {
    vi.stubEnv('LIVE_MIX_HOME', home)
    vi.spyOn(process, 'cwd').mockReturnValue(samples)
    for (const given of [{}, { home: '' }]) {
      const library = await DiskLibrary.open({ ...given, workers: inline, ffmpeg: null })
      libraries.push(library)
      expect(await readdir(samples)).toEqual([])
      expect(await readdir(home)).toEqual(['library'])
      await rm(home, { recursive: true })
    }
  })
})

describe('a library whose index is lost', () => {
  it.each(['damaged', 'of an earlier version', 'gone'])(
    'says that its folders wait to be looked through when it is %s',
    async (how) => {
      const index = join(home, 'library/index.json')
      await put('Kick.wav', wav(KICK))
      await (await opening()).add(samples)
      if (how === 'gone') await rm(index)
      else await writeFile(index, how === 'damaged' ? '{"version":1,"so' : '{"version":0}')
      const library = await opening()
      // Nobody knows what is in it now, which is not the same as nothing.
      expect(await library.search({ text: 'kick' })).toMatchObject({
        hits: [],
        scan: { folder: samples, doing: 'waiting', done: 0, total: 0 },
      })
      await library.add(samples)
      const { hits, scan } = await library.search({ text: 'kick' })
      expect(hits).toHaveLength(1)
      expect(scan).toBeUndefined()
    },
  )
})

describe('what a licence asks to be said', () => {
  /** What is put beside the files of a library that was fetched. */
  const credit = (says: string) =>
    `\nKeys is from https://example.com/keys\nIts licence is CC BY 4.0: https://example.com/by\n${says}\n`

  it('is said of the sounds and the instruments of its folder', async () => {
    const notes = [57, 60, 64].map((note) => tone(0.1, hertz(note)))
    const fetched = join(base, 'Fetched')
    await put('A3.wav', wav(notes[0]), fetched)
    await put('C4.wav', wav(notes[1]), fetched)
    await put('E4.wav', wav(notes[2]), fetched)
    await put('Deep/Keys.sfz', '<region> sample=../A3.wav', fetched)
    await put(
      'credit.txt',
      credit('Wherever it is heard, say: Keys by A. Friend, CC BY 4.0'),
      fetched,
    )
    await put('Kick.wav', wav(KICK))
    // Somebody else has one of them too. Whoever has it from its makers names those.
    await put('Copy.wav', wav(notes[0]))
    await put('credit.txt', credit('Wherever it is heard, say: Somebody else'))
    const library = await opening()
    await library.add(fetched)
    await library.add(samples)
    const words = 'Keys by A. Friend, CC BY 4.0'
    for (const each of [library, await opening()]) {
      const { hits } = await each.search({})
      const instruments = hits.filter(({ entry }) => entry.type === 'instrument')
      expect(instruments.map(({ entry }) => each.credit(entry.id))).toEqual([words, words])
      expect(notes.map((note) => each.credit(idOf(note)))).toEqual([words, words, words])
      expect(each.credit(idOf(KICK))).toBe('Somebody else')
      expect(each.credit('lib:aaaaaaaaaaaa')).toBeUndefined()
    }
  })

  it('is what the nearest file above says, the last line of it that asks', async () => {
    const says = (words: string) => credit(`Wherever it is heard, say: ${words}`)
    await put('One/Kick.wav', wav(KICK))
    await put('One/credit.txt', says('Not this') + says('One'))
    await put('Two/Deep/Snare.wav', wav(SNARE))
    await put('Two/credit.txt', credit('It asks for no credit.'))
    await put('Three/Bass.wav', wav(BASS))
    await put('Three/credit.txt.wav', wav(tone(0.1, hertz(70))))
    await put('credit.txt', says(`All ${'x'.repeat(2000)}`))
    const sounds = ['One/Kick.wav', 'Two/Deep/Snare.wav', 'Three/Bass.wav']
    await put(
      'Kit.sfz',
      sounds.map((path, i) => `<region> sample=${path} key=${36 + i}`).join('\n'),
    )
    const library = await opening()
    // One is only called so, and is a sound.
    expect(await library.add(samples)).toMatchObject({ sounds: 4, instruments: 1, passed: [] })
    expect(library.credit(idOf(KICK))).toBe('One')
    expect(library.credit(idOf(SNARE))).toBeUndefined()
    const all = library.credit(idOf(BASS))
    expect(all).toMatch(/^All x{100,496}$/)
    // An instrument names everybody whose sounds it is made of, and nobody twice.
    const { hits } = await library.search({ text: 'kit' })
    const kit = hits.find(({ entry }) => entry.type === 'instrument')?.entry
    expect(library.credit(kit?.id ?? '')).toBe(`${all}; One`)

    // It is read again when its time is another, and when its size is.
    const later: [words: string, time: number][] = [
      ['One and all', 1],
      ['One and nobody', 1],
      ['Two and nobody', 2],
    ]
    for (const [words, time] of later) {
      await put('One/credit.txt', says(words))
      await utimes(join(samples, 'One/credit.txt'), time, time)
      await library.add(samples)
      expect(library.credit(idOf(KICK))).toBe(words)
    }
  })

  it('is asked still when the file that says it cannot be read or is gone, until it says something else', async () => {
    const words = 'Keys by A. Friend, CC BY 4.0'
    const file = join(samples, 'Free/credit.txt')
    await put('Free/Kick.wav', wav(KICK))
    await writeFile(file, credit(`Wherever it is heard, say: ${words}`))
    const library = await opening()
    await library.add(samples)

    // The first has a size, and takes no room here.
    for (const [why, content, size] of [
      ['cloud', '', 600],
      ['large', 'x', 5 * 2 ** 20 + 1],
    ] as const) {
      await writeFile(file, content)
      await truncate(file, size)
      const { passed } = await library.add(samples)
      expect(passed).toMatchObject([{ why, examples: [{ path: 'Free/credit.txt' }] }])
      expect(library.credit(idOf(KICK))).toBe(words)
    }

    // The sound is taken out of what was fetched, and the rest is thrown away.
    await rename(join(samples, 'Free/Kick.wav'), join(samples, 'Mine.wav'))
    await rm(join(samples, 'Free'), { recursive: true })
    await library.add(samples)
    for (const each of [library, await opening()]) {
      expect(each.get(idOf(KICK))?.places.map(({ path }) => path)).toEqual([
        'Mine.wav',
        'Free/Kick.wav',
      ])
      expect(each.credit(idOf(KICK))).toBe(words)
    }

    await put('Free/credit.txt', credit('It asks for no credit.'))
    await library.add(samples)
    expect(library.credit(idOf(KICK))).toBeUndefined()
  })
})

describe('closing', () => {
  it('calls a scan off and keeps what was read', async () => {
    await put('Kick.wav', wav(KICK))
    await put('Snare.wav', wav(SNARE))
    const jobs = gate()
    const library = await opening(jobs.workers)
    const scan = library.add(samples)
    const ended = expect(scan).rejects.toThrow('The library was closed')
    const queued = expect(library.add(samples)).rejects.toThrow('The library was closed')
    await jobs.let(wav(KICK))
    await until(() => expect(library.get(idOf(KICK))).toBeDefined())
    await library.close()
    const next = await opening()
    expect(next.get(idOf(KICK))).toBeDefined()
    await ended
    await queued
    expect(next.folders()).toMatchObject([{ waiting: 1, scanning: false, lookedMs: null }])
    expect(await next.add(samples)).toMatchObject({ known: 1, read: 1 })
  })

  it('waits until a folder that is being forgotten is', async () => {
    await put('Kick.wav', wav(KICK))
    const library = await opening()
    await library.add(samples)
    const own = join(home, 'library')
    /** What is on disk the moment it is closed, which is asked for in the middle of forgetting. */
    let left: Promise<[folders: string, files: string[]]> | undefined
    disk.before = (path) => {
      if (!path.includes('index.json.')) return
      left ??= library
        .close()
        .then(async () => [await readFile(join(own, 'folders.json'), 'utf8'), await readdir(own)])
    }
    await library.forget(samples)
    const [folders, files] = (await left) ?? []
    expect(JSON.parse(folders ?? '')).toMatchObject({ folders: [] })
    expect(files?.sort()).toEqual(['folders.json', 'index.json'])
  })

  it('waits until what is being said of a sound is on disk', async () => {
    await put('Kick.wav', wav(KICK))
    const library = await opening()
    await library.add(samples)
    let left: Promise<string> | undefined
    disk.before = (path) => {
      if (!path.includes('corrections.json.')) return
      left ??= library.close().then(() => readFile(join(home, 'library/corrections.json'), 'utf8'))
    }
    await library.correct(idOf(KICK), { by: 'person', name: 'Mine' })
    expect(await left).toContain('"Mine"')
  })

  it('is the end: whatever is asked for afterwards is refused, and nothing is written', async () => {
    await put('Kick.wav', wav(KICK))
    const library = await opening()
    await library.add(samples)
    await library.close()
    const files = async () =>
      Object.entries(await everything(home)).filter(([name]) => name.includes('.'))
    const before = await files()
    for (const asked of [
      () => library.add(samples),
      () => library.forget(samples),
      () => library.refresh(),
      () => library.search({}),
      () => library.missing(idOf(KICK)),
      () => library.audio(idOf(KICK)),
      () => library.correct(idOf(KICK), { by: 'person', name: 'Mine' }),
    ]) {
      await expect(asked(), String(asked)).rejects.toThrow('The library was closed.')
    }
    expect(await files()).toEqual(before)
  })
})
