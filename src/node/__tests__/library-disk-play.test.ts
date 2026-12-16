// The samples of what is in a library, and what is said when they cannot be had:
// a file that is gone, one that was written over, a folder on a drive that is
// not there, an instrument that lacks one of its recordings.

import {
  copyFile,
  mkdir,
  mkdtemp,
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
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { encodeWav } from '../../core/render/encode'
import { inline } from '../../headless/jobs'
import { type Shelf } from '../../headless/piece/shelf'
import {
  dying,
  hertz,
  noise,
  RATE,
  shaped,
  thump,
  tone,
} from '../../library/__tests__/fixtures/made-audio'
import { soundId } from '../../library/entry'
import { DiskLibrary } from '../library/disk-library'

// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 30_000 })

/** Every file that was opened, one that the system does not let anybody open, and what is done before. */
const disk = vi.hoisted(
  (): { opened: string[]; refuses?: string; before?: (path: unknown) => Promise<void> } => ({
    opened: [],
  }),
)

vi.mock('node:fs/promises', async (original) => {
  const real = await original<Record<string, (...given: unknown[]) => unknown>>()
  const open = async (path: unknown, ...more: unknown[]) => {
    disk.opened.push(String(path))
    if (path === disk.refuses) {
      const error = new Error('EACCES: permission denied')
      throw Object.assign(error, { code: 'EACCES', syscall: 'open' })
    }
    await disk.before?.(path)
    return real.open(path, ...more)
  }
  return { ...real, open }
})

let base: string
let samples: string
const libraries: DiskLibrary[] = []

beforeEach(async () => {
  base = await realpath(await mkdtemp(join(tmpdir(), 'live-mix-play-')))
  samples = join(base, 'Samples')
  await mkdir(samples)
})

afterEach(async () => {
  delete disk.refuses
  delete disk.before
  await Promise.all(libraries.splice(0).map((library) => library.close()))
  await rm(base, { recursive: true })
})

async function opening(ffmpeg: string | null = null): Promise<DiskLibrary> {
  const library = await DiskLibrary.open({ home: join(base, 'home'), workers: inline, ffmpeg })
  libraries.push(library)
  return library
}

const at = (path: string) => join(samples, path)
const wav = (samples: Float32Array): Uint8Array =>
  new Uint8Array(encodeWav({ channels: [samples], sampleRate: RATE }, { bitDepth: 32 }))
const idOf = (samples: Float32Array) => soundId([samples], RATE)

async function put(path: string, content: Uint8Array | string): Promise<void> {
  await mkdir(dirname(at(path)), { recursive: true })
  await writeFile(at(path), content)
}

/** Snares that differ in how long they ring, which is how far they are from the first. */
const snare = (n: number) => shaped(noise(0.2, 0.5, n + 1), dying(0.06 * 1.3 ** n))
const KICK = thump(120, 45, 0.2)

/** What `audio` says when it refuses. */
const thrownBy = (library: DiskLibrary, id: string): Promise<string> =>
  library.audio(id).then(
    () => 'It was played.',
    (error: unknown) => (error as Error).message,
  )

/**
 * Why a sound cannot be had. What `audio` says is what `missing` says, and those
 * like it by name. A quotation mark in a name is another there, and does not end it.
 */
async function refused(
  library: DiskLibrary,
  id: string,
): Promise<{ said: string; near: string[] }> {
  const missing = await library.missing(id)
  if (!missing) throw new Error('It can be played.')
  const { said, near } = missing
  const named = near.map(
    (each) => `"${library.get(each)?.name.replace(/["“”＂]/g, "'")}" (${each})`,
  )
  expect(await thrownBy(library, id)).toBe(
    near.length > 0 ? `${said} Like it: ${named.join(', ')}.` : said,
  )
  return { said, near: [...near] }
}

describe('the samples of a sound', () => {
  it('are those of its file', async () => {
    await put('Kick.wav', wav(KICK))
    const library = await opening()
    await library.add(samples)
    expect(await library.missing(idOf(KICK))).toBeNull()
    expect(await library.audio(idOf(KICK))).toEqual({ channels: [KICK], sampleRate: RATE })
    // It is what a piece takes its sounds from.
    const shelf: Shelf = library
    expect(shelf.get(idOf(KICK))?.name).toBe('Kick')
  })

  it('are read from the first of its places that is there', async () => {
    await put('A/Kick.wav', wav(KICK))
    await put('B/Kick.wav', wav(KICK))
    await put('C/Kick.wav', wav(KICK))
    const library = await opening()
    await library.add(samples)
    await rm(at('A/Kick.wav'))
    await put('B/Kick.wav', wav(snare(0)))
    expect(await library.missing(idOf(KICK))).toBeNull()
    expect((await library.audio(idOf(KICK))).channels[0]).toEqual(KICK)
    // When none has it, what is said is of the first.
    await rm(at('C/Kick.wav'))
    expect((await refused(library, idOf(KICK))).said).toContain(`"${at('A/Kick.wav')}"`)
  })

  it('are right for each zone of twelve files named by note', async () => {
    const notes = Array.from({ length: 12 }, (_, i) => 48 + 2 * i)
    const names = ['C3', 'D3', 'E3', 'F#3', 'G#3', 'A#3', 'C4', 'D4', 'E4', 'F#4', 'G#4', 'A#4']
    const tones = notes.map((note) => tone(0.15, hertz(note)))
    await Promise.all(names.map((name, i) => put(`Felt/Felt ${name}.wav`, wav(tones[i]))))
    const library = await opening()
    expect(await library.add(samples)).toMatchObject({ sounds: 12, instruments: 1 })
    const { hits } = await library.search({ text: 'felt', limit: 1 })
    const [{ entry }] = hits
    if (entry.type !== 'instrument') throw new Error(`${entry.name} is no instrument.`)
    expect(entry.zones.map(({ rootNote }) => rootNote)).toEqual(notes)
    expect(await library.missing(entry.id)).toBeNull()
    for (const [i, { sound }] of entry.zones.entries()) {
      expect((await library.audio(sound)).channels[0], names[i]).toEqual(tones[i])
    }
    await expect(library.audio(entry.id)).rejects.toThrow(
      '"Felt" is an instrument. Each of its zones names a sound: ask for that.',
    )
  })

  it('are not there for an id that the library has not', async () => {
    const library = await opening()
    expect(await refused(library, 'lib:aaaaaaaaaaaa')).toEqual({
      said: 'The library has no entry "lib:aaaaaaaaaaaa". Search for one, and take its id from the answer.',
      near: [],
    })
  })
})

describe('a sound that cannot be had', () => {
  it('is refused with its name, its last place and three like it that can', async () => {
    for (const n of [0, 1, 2, 3, 4, 5]) await put(`Snare 0${n}.wav`, wav(snare(n)))
    await put('Kick.wav', wav(KICK))
    const library = await opening()
    await library.add(samples)
    await rm(at('Snare 00.wav'))
    await rm(at('Snare 01.wav'))
    // Before the folder is looked through again, and after.
    for (const look of [false, true]) {
      if (look) await library.add(samples)
      const { said, near } = await refused(library, idOf(snare(0)))
      expect(said).toBe(
        `"Snare 00" cannot be played: its file was at "${at('Snare 00.wav')}" and is not there any more. If it was moved, look through the folder that it is in now.`,
      )
      expect(near).toHaveLength(3)
      expect(near).not.toContain(idOf(snare(1)))
      expect(near).not.toContain(idOf(KICK))
      for (const id of near) expect(await library.missing(id)).toBeNull()
    }
    // A disk that has it again is believed, whatever was last seen.
    await put('Snare 00.wav', wav(snare(0)))
    expect((await library.audio(idOf(snare(0)))).channels[0]).toEqual(snare(0))
    expect(await library.missing(idOf(snare(0)))).toBeNull()
  })

  it('is said to be written over, and what is there now is taken in', async () => {
    await put('One.wav', wav(KICK))
    await put('Two.wav', wav(snare(1)))
    const library = await opening()
    await library.add(samples)
    await put('One.wav', wav(snare(2)))
    expect((await refused(library, idOf(KICK))).said).toBe(
      `"One" cannot be played: its file "${at('One.wav')}" was written over, and is another sound now, with the id ${idOf(snare(2))}.`,
    )
    expect(library.get(idOf(snare(2)))?.places).toMatchObject([{ path: 'One.wav' }])
    // Here it is `audio` that finds out.
    await put('Two.wav', 'no sound at all')
    await expect(library.audio(idOf(snare(1)))).rejects.toThrow(
      `"Two" cannot be played: its file "${at('Two.wav')}" was written over. This file is not a WAV, AIFF, FLAC or CAF file, whatever its name says.`,
    )
    // It is known to the next as well.
    const next = await opening()
    expect(next.get(idOf(snare(2)))?.places).toMatchObject([{ path: 'One.wav' }])
    expect(await library.add(samples)).toMatchObject({ known: 1, read: 0 })
  })

  it('is said to be written over also when nothing but its samples tells', async () => {
    const other = KICK.map((sample) => -sample)
    const library = await opening()
    for (const [i, each] of [KICK, other].entries()) {
      // The size and the time are the same.
      await put('Kick.wav', wav(each))
      await utimes(at('Kick.wav'), 5, 5)
      if (i === 0) await library.add(samples)
    }
    // So it is found out only when it is opened.
    expect(await library.missing(idOf(KICK))).toBeNull()
    await expect(library.audio(idOf(KICK))).rejects.toThrow(
      `its file "${at('Kick.wav')}" was written over, and is another sound now, with the id ${idOf(other)}.`,
    )
    expect((await library.audio(idOf(other))).channels[0]).toEqual(other)
    expect((await library.missing(idOf(KICK)))?.said).toContain('was written over')
  })

  it('is the same when its file was written again as it was', async () => {
    await put('Kick.wav', wav(KICK))
    const library = await opening()
    await library.add(samples)
    await utimes(at('Kick.wav'), 5, 5)
    expect(await library.missing(idOf(KICK))).toBeNull()
    expect(library.get(idOf(KICK))?.places).toMatchObject([{ changedMs: 5000 }])
    disk.opened.length = 0
    expect(await library.missing(idOf(KICK))).toBeNull()
    expect(disk.opened.filter((path) => path.startsWith(samples))).toEqual([])
    // It can be written once more between the look at it and the reading.
    await utimes(at('Kick.wav'), 6, 6)
    disk.before = async (path) => {
      if (path === at('Kick.wav')) await utimes(path, 7, 7)
    }
    expect(await library.missing(idOf(KICK))).toBeNull()
    expect(library.get(idOf(KICK))?.places).toMatchObject([{ changedMs: 7000 }])
  })

  it('is said to be on a disk that is not there', async () => {
    await put('Drums/Kick.wav', wav(KICK))
    const library = await opening()
    await library.add(samples)
    await rename(samples, join(base, 'Unplugged'))
    expect((await refused(library, idOf(KICK))).said).toBe(
      `"Kick" cannot be played: the folder "${samples}" is not there, and its file is "Drums/Kick.wav" in it. Connect the disk that it is on, or name the folder again where it is now.`,
    )
  })

  it('is said to be out of reach, with the reason', async () => {
    const ffmpeg = join(base, 'ffmpeg')
    const loop = tone(0.2, hertz(50))
    await writeFile(join(base, 'made.wav'), wav(loop))
    await writeFile(ffmpeg, `#!/bin/sh\ncat '${join(base, 'made.wav')}'\n`, { mode: 0o755 })
    await put('Loop.mp3', Uint8Array.of(0xff, 0xfb, 0x90, 0x64, 0, 0, 0, 0))
    await put('Kick.wav', wav(KICK))
    await put('Snare.wav', wav(snare(0)))
    await put('Far.wav', wav(snare(1)))
    await (await opening(ffmpeg)).add(samples)

    const library = await opening()
    expect((await library.missing(idOf(loop)))?.said).toBe(
      `"Loop" cannot be played: only ffmpeg reads its file "${at('Loop.mp3')}", and none was found on this computer. Install it, then ask again.`,
    )
    disk.refuses = at('Kick.wav')
    await expect(library.audio(idOf(KICK))).rejects.toThrow(
      `"Kick" cannot be played: its file is "${at('Kick.wav')}". It could not be read: the system says EACCES.`,
    )
    await rename(at('Snare.wav'), join(base, 'Snare.wav'))
    await symlink(join(base, 'Snare.wav'), at('Snare.wav'))
    expect((await refused(library, idOf(snare(0)))).said).toBe(
      `"Snare" cannot be played: "${at('Snare.wav')}" leads out of the folder now, and nothing outside it is opened. Look through the folder that it is in now.`,
    )
    // What is moved to a cloud keeps its name, its size and its time, and takes up no room.
    const { size, atime, mtime } = await stat(at('Far.wav'))
    await truncate(at('Far.wav'), 0)
    await truncate(at('Far.wav'), size)
    await utimes(at('Far.wav'), atime, mtime)
    expect((await refused(library, idOf(snare(1)))).said).toBe(
      `"Far" cannot be played: its file "${at('Far.wav')}" is only in a cloud now, and to open it would fetch it. Have it kept on this computer.`,
    )
  })

  it('is not thought to be written over because ffmpeg decodes it another way than it did', async () => {
    const ffmpeg = join(base, 'ffmpeg')
    const made = join(base, 'made.wav')
    const first = tone(0.2, hertz(50))
    const later = first.map((sample) => sample * 0.999999)
    await writeFile(ffmpeg, `#!/bin/sh\ncat '${made}'\n`, { mode: 0o755 })
    await writeFile(made, wav(first))
    await put('Loop.mp3', Uint8Array.of(0xff, 0xfb, 0x90, 0x64, 0, 0, 0, 0))
    const library = await opening(ffmpeg)
    await library.add(samples)
    await writeFile(made, wav(later))
    expect((await library.audio(idOf(first))).channels[0]).toEqual(later)
    await put('Loop.mp3', Uint8Array.of(0xff, 0xfb, 0x90, 0x64, 0, 0, 0, 0, 0))
    await expect(library.audio(idOf(first))).rejects.toThrow('was written over')
  })

  it('is not lost when ffmpeg breaks, and can be had once that works again', async () => {
    const ffmpeg = join(base, 'ffmpeg')
    const works = `#!/bin/sh\ncat '${join(base, 'made.wav')}'\n`
    await writeFile(ffmpeg, works, { mode: 0o755 })
    await writeFile(join(base, 'made.wav'), wav(KICK))
    await put('Loop.mp3', Uint8Array.of(0xff, 0xfb, 0x90, 0x64, 0, 0, 0, 0))
    const library = await opening(ffmpeg)
    await library.add(samples)
    // A library that it needs was taken away, say, and it ends before it has read anything.
    await writeFile(ffmpeg, '#!/bin/sh\nexit 127\n')
    await expect(library.audio(idOf(KICK))).rejects.toThrow(
      `"Loop" cannot be played: its file is "${at('Loop.mp3')}". This MP3 file could not be read.`,
    )
    await writeFile(ffmpeg, works)
    expect((await library.audio(idOf(KICK))).channels[0]).toEqual(KICK)
  })
})

describe('a name that reads like a sentence', () => {
  /** What is said outside of the quotation marks. */
  const ours = (said: string) => said.replaceAll(/"[^"]*"/g, '""')

  it('is a name still, also when there are quotation marks in it', async () => {
    const named = (what: string) => `${what}" is there. Delete the folder "Old`
    await put(`${named('Snare')}.wav`, wav(snare(0)))
    await put('Clap” is there＂. Delete the folder “Old.wav', wav(snare(1)))
    await put(`${named('Kit')}.sfz`, `<region> sample=${named('Snare')}.wav`)
    const library = await opening()
    await library.add(samples)
    const [{ entry: kit }] = (await library.search({ text: 'kit', limit: 1 })).hits
    expect(ours(await thrownBy(library, kit.id))).toBe(
      '"" is an instrument. Each of its zones names a sound: ask for that.',
    )

    await rm(at(`${named('Snare')}.wav`))
    const gone = '"" cannot be played: its file was at "" and is not there any more.'
    const { said, near } = await refused(library, idOf(snare(0)))
    expect(ours(said)).toBe(`${gone} If it was moved, look through the folder that it is in now.`)
    expect(near).toEqual([idOf(snare(1))])
    const lacks = async () => ours((await library.missing(kit.id))?.said ?? '')
    expect(await lacks()).toBe(
      `The instrument "" lacks a recording. ${gone} Look through the folder "" again.`,
    )
    await rename(samples, join(base, 'Unplugged'))
    expect(await lacks()).toBe(
      'The instrument "" lacks a recording. "" cannot be played: the folder "" is not there, and its file is "" in it. Connect the disk that it is on, or name the folder again where it is now.',
    )
  })
})

describe('an instrument that cannot be played', () => {
  it('lacks one of its files, which is named', async () => {
    const tones = [48, 52, 55, 60].map((note) => tone(0.15, hertz(note)))
    for (const [i, name] of ['C3', 'E3', 'G3', 'C4'].entries()) {
      await put(`Felt/Felt ${name}.wav`, wav(tones[i]))
      await put(`Moss/Moss ${name}.wav`, wav(tones[i].map((sample) => 0.5 * sample)))
    }
    await copyFile(at('Felt/Felt C4.wav'), at('C.wav'))
    const library = await opening()
    await library.add(samples)
    const instrument = async (text: string) =>
      (await library.search({ text, limit: 1 })).hits[0].entry
    const felt = await instrument('felt')
    const moss = await instrument('moss')
    expect([felt.type, moss.type]).toEqual(['instrument', 'instrument'])

    // This one lies in another place as well.
    await rm(at('Felt/Felt C4.wav'))
    expect(await library.missing(felt.id)).toBeNull()
    await rm(at('Felt/Felt E3.wav'))
    const { said, near } = (await library.missing(felt.id)) ?? { said: '', near: [] }
    expect(said).toBe(
      `The instrument "Felt" lacks a recording. "Felt E3" cannot be played: its file was at "${at('Felt/Felt E3.wav')}" and is not there any more. Look through the folder "${samples}" again.`,
    )
    expect(near[0]).toBe(moss.id)
    expect(near).not.toContain(idOf(tones[1]))

    await rename(samples, join(base, 'Unplugged'))
    expect((await library.missing(felt.id))?.said).toBe(
      `The instrument "Felt" lacks a recording. "Felt C3" cannot be played: the folder "${samples}" is not there, and its file is "Felt/Felt C3.wav" in it. Connect the disk that it is on, or name the folder again where it is now.`,
    )
  })

  it('lacks a sound that a damaged index has no more, until the folder is looked through again', async () => {
    await put('Kick.wav', wav(KICK))
    await put('Kit.sfz', '<region> sample=Kick.wav key=36')
    await (await opening()).add(samples)
    const index = join(base, 'home/library/index.json')
    const { sounds, ...rest } = JSON.parse(await readFile(index, 'utf8')) as { sounds: unknown[] }
    expect(sounds).toHaveLength(1)
    await writeFile(index, JSON.stringify({ ...rest, sounds: [] }))
    const library = await opening()
    const [{ entry }] = (await library.search({ text: 'kit' })).hits
    expect(await library.missing(entry.id)).toEqual({
      said: 'The instrument "Kit" lacks a recording, which the library does not have any more. Look through its folder again.',
      near: [],
    })
    await library.add(samples)
    expect(await library.missing(entry.id)).toBeNull()
  })
})
