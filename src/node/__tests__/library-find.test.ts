// A sound that the file of an instrument names, looked for wherever it can be by
// now. Where it was, in which pack, what it is called and how large it is: each
// is tried in turn, inside the folders that a person named. And what cannot be
// told apart is not guessed at.

import { mkdir, mkdtemp, realpath, rm, stat, symlink, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { encodeWav } from '../../core/render/encode'
import { inline } from '../../headless/jobs'
import { hearFile } from '../../library/hear-file'
import { type NamedSound } from '../../library/instrument-host'
import { SoundLibrary } from '../../library/library'
import { Finder, type NamedFolder } from '../library/find-sound'
import { Reader } from '../library/read-file'

/** Every path that the disk was asked about. */
const asked = vi.hoisted((): string[] => [])

vi.mock('node:fs/promises', async (original) => {
  const real = await original<Record<string, unknown>>()
  const watched = Object.entries(real).map(([name, value]) => {
    if (typeof value !== 'function') return [name, value] as const
    const call = value as (...given: unknown[]) => unknown
    return [
      name,
      (path: unknown, ...more: unknown[]) => {
        asked.push(String(path))
        return call(path, ...more)
      },
    ] as const
  })
  return Object.fromEntries(watched)
})

let base: string
let library: SoundLibrary
/** The folders that were named. */
let folders: NamedFolder[]

beforeEach(async () => {
  base = await realpath(await mkdtemp(join(tmpdir(), 'live-mix-find-')))
  library = new SoundLibrary()
  folders = []
})
afterEach(() => rm(base, { recursive: true }))

/** Names a folder, which is made where it is not there. */
async function naming(path: string): Promise<NamedFolder> {
  const folder = { id: `f${folders.length + 1}`, root: join(base, path) }
  await mkdir(folder.root, { recursive: true })
  folders.push(folder)
  return folder
}

interface Made {
  readonly channels?: number
  readonly frames?: number
  readonly rate?: number
  /** Every sample of it. Two files that differ in this alone have the same size and the same length. */
  readonly value?: number
}

const wav = ({ channels = 1, frames = 100, rate = 44_100, value = 0.5 }: Made) => {
  const each = new Float32Array(frames).fill(value)
  const audio = { channels: Array<Float32Array>(channels).fill(each), sampleRate: rate }
  return new Uint8Array(encodeWav(audio, { bitDepth: 32 }))
}
/** The size of such a file: 44 bytes of a header, 14 more for floats, and four for each frame. */
const sizeOf = (made: Made) => wav(made).length

/** Writes a sound into a folder, and has the library know it. */
async function put({ id: folder, root }: NamedFolder, path: string, made: Made = {}) {
  const bytes = wav(made)
  await mkdir(dirname(join(root, path)), { recursive: true })
  await writeFile(join(root, path), bytes)
  const heard = hearFile({ bytes, maxSeconds: 600 })
  if ('unread' in heard) throw new Error(heard.said)
  const { mtimeMs: changedMs } = await stat(join(root, path))
  library.put({ ...heard, place: { folder, path, size: bytes.length, changedMs } })
}

/** Where a sound is found that an instrument in the first folder names: the folder and the path, or a word. */
async function find(named: NamedSound, path = 'Racks/Keys.adg', at = folders[0]): Promise<string> {
  const finder = new Finder(library, new Reader(inline, () => null), () => folders)
  const found = await finder.find(named, { folder: at, path })
  return 'refused' in found ? found.refused : `${found.folder.id}: ${found.file.path}`
}

describe('a sound is found', () => {
  it('by its whole path, in whichever folder that leads into', async () => {
    const own = await naming('Racks of mine')
    const other = await naming('Samples')
    await put(own, 'Kick.wav')
    await put(other, 'Drums/Kick.wav')
    const name = 'Kick.wav'
    expect(await find({ name, whole: join(other.root, 'Drums/Kick.wav') })).toBe(
      'f2: Drums/Kick.wav',
    )
    expect(await find({ name, whole: join(own.root, 'Kick.wav') })).toBe('f1: Kick.wav')
    // As another computer had it, and as a disk would take it that minds no case.
    expect(await find({ name, whole: '/Users/somebody/Samples/Drums/Kick.wav' })).toBe('not there')
    expect(await find({ name, whole: join(other.root, 'drums/KICK.wav') })).toBe(
      'f2: Drums/Kick.wav',
    )
  })

  it('by its whole path when the folder was named by a link that leads there', async () => {
    const real = join(base, 'Disk/Samples')
    await mkdir(real, { recursive: true })
    await symlink(real, join(base, 'Samples'))
    const named = await naming('Samples')
    await put(named, 'Kick.wav')
    const whole = join(real, 'Kick.wav')
    expect(await find({ name: 'Kick.wav', whole })).toBe('f1: Kick.wav')
    expect(await find({ name: 'Kick.wav', whole: join(named.root, 'Kick.wav') })).toBe(
      'f1: Kick.wav',
    )
  })

  it('beside the instrument, from its own folder', async () => {
    const own = await naming('Samples')
    await put(own, 'Racks/Parts/Kick.wav')
    await put(own, 'Sounds/Kick.wav', { value: 0.25 })
    const name = 'Kick.wav'
    expect(await find({ name, beside: 'Parts/Kick.wav' })).toBe('f1: Racks/Parts/Kick.wav')
    expect(await find({ name, beside: '..\\Sounds\\kick.wav' })).toBe('f1: Sounds/Kick.wav')
    expect(await find({ name, beside: 'Kick.wav' })).toBe('not there')
    // One that says nothing else is where its name says.
    expect(await find({ name }, 'Sounds/Keys.sfz')).toBe('f1: Sounds/Kick.wav')
    expect(await find({ name, beside: '../../Other/Kick.wav' })).toBe('climbs out')
  })

  it('under the nearest folder above the instrument that holds what it names', async () => {
    const own = await naming('Music')
    const within = 'Samples/Kick.wav'
    await put(own, 'Samples/Kick.wav')
    await put(own, 'Wide/Samples/Kick.wav', { value: 0.25 })
    await put(own, 'Else/Samples/Kick.wav', { value: 0.125 })
    const name = 'Kick.wav'
    expect(await find({ name, within }, 'Wide/Racks/Deep/Keys.adg')).toBe(
      'f1: Wide/Samples/Kick.wav',
    )
    expect(await find({ name, within }, 'Other/Racks/Keys.adg')).toBe('f1: Samples/Kick.wav')
    expect(await find({ name, within: 'More/Kick.wav' }, 'Wide/Keys.adg')).toBe('not there')
  })

  it('at the top of another folder, and in a folder that is called like its pack', async () => {
    await naming('Mine')
    const wide = await naming('Packs/Wide Pack')
    const packs = await naming('More Packs')
    await put(wide, 'Samples/Kick.wav')
    await put(packs, 'Tall Pack/Samples/Snare.wav', { value: 0.25 })
    await put(packs, 'Deep/Håndværk/Samples/Snare.wav', { value: 0.125 })
    expect(await find({ name: 'Kick.wav', within: 'Samples/Kick.wav' })).toBe(
      'f2: Samples/Kick.wav',
    )
    const snare = { name: 'Snare.wav', within: 'samples/Snare.wav' }
    expect(await find({ ...snare, pack: 'Tall Pack' })).toBe('f3: Tall Pack/Samples/Snare.wav')
    // A Mac writes the ring on the letter as a sign of its own.
    expect(await find({ ...snare, pack: 'Håndværk'.normalize('NFD') })).toBe(
      'f3: Deep/Håndværk/Samples/Snare.wav',
    )
    expect(await find({ ...snare, pack: 'Small Pack' })).toBe('not there')
    expect(await find(snare)).toBe('not there')
  })

  it('not in another pack that has a file at the same path, unless it is that sound', async () => {
    const wide = await naming('Wide Pack')
    await naming('Racks')
    await put(wide, 'Samples/Kick.wav')
    const kick = { name: 'Kick.wav', within: 'Samples/Kick.wav' }
    for (const at of folders) {
      const named = { ...kick, pack: 'Tall Pack' }
      expect(await find(named, 'Keys.adg', at)).toBe('not there')
      expect(await find({ ...named, bytes: sizeOf({}) + 4 }, 'Keys.adg', at)).toBe('not there')
      expect(await find({ ...named, bytes: sizeOf({}) }, 'Keys.adg', at)).toBe(
        'f1: Samples/Kick.wav',
      )
      expect(await find({ ...kick, pack: 'wide pack' }, 'Keys.adg', at)).toBe(
        'f1: Samples/Kick.wav',
      )
    }
  })

  it('in its own pack, also where its instrument lies in another that has one of the same path and size', async () => {
    const packs = await naming('Packs')
    await put(packs, 'Wide Pack/Samples/Kick.wav')
    await put(packs, 'Tall Pack/Samples/Kick.wav', { value: 0.25 })
    const named = { name: 'Kick.wav', within: 'Samples/Kick.wav', bytes: sizeOf({}) }
    for (const pack of ['Wide Pack', 'Tall Pack']) {
      for (const lies of ['Wide Pack/Racks/Keys.adg', 'Tall Pack/Keys.adg', 'Keys.adg']) {
        expect(await find({ ...named, pack }, lies), `${pack}, ${lies}`).toBe(
          `f1: ${pack}/Samples/Kick.wav`,
        )
      }
    }
    // It lies in its own, which is called something else by now. The other has one of another size.
    const bytes = sizeOf({ frames: 200 })
    await put(packs, 'Old Pack/Samples/Kick.wav', { frames: 200 })
    expect(await find({ ...named, bytes, pack: 'Tall Pack' }, 'Old Pack/Keys.adg')).toBe(
      'f1: Old Pack/Samples/Kick.wav',
    )
  })
})

describe('a sound that was moved is found by its name', () => {
  const name = 'Kick.wav'

  it('and its size, or its length at its rate', async () => {
    await naming('Racks')
    const samples = await naming('Samples')
    await put(samples, 'One/Kick.wav', { frames: 100 })
    await put(samples, 'Two/kick.WAV', { frames: 200 })
    await put(samples, 'Three/Kick.wav', { frames: 300, rate: 48_000 })
    const whole = '/Users/somebody/Old/Kick.wav'
    expect(await find({ name, whole, bytes: sizeOf({ frames: 200 }) })).toBe('f2: Two/kick.WAV')
    const at48 = { frames: 300, sampleRate: 48_000 }
    expect(await find({ name, whole, ...at48 })).toBe('f2: Three/Kick.wav')
    expect(await find({ name, whole, ...at48, bytes: 7 })).toBe('f2: Three/Kick.wav')
    // One has the length and another the size, which says more.
    const bytes = sizeOf({ frames: 200 })
    expect(await find({ name, whole, ...at48, bytes })).toBe('f2: Two/kick.WAV')
    expect(await find({ name, whole, frames: 300, sampleRate: 44_100 })).toBe('not there')
    // The name alone is no proof: there is a kick in every folder of drums.
    expect(await find({ name, whole })).toBe('not there')
    expect(await find({ name, whole, frames: 300 })).toBe('not there')
    expect(await find({ name: 'Other.wav', bytes: sizeOf({}) })).toBe('not there')
  })

  it('and by the longest end of its path, where its size fits several', async () => {
    const samples = await naming('Samples')
    await put(samples, 'Tape/Drums/Kick.wav', { value: 0.5 })
    await put(samples, 'Room/Drums/Kick.wav', { value: 0.25 })
    await put(samples, 'Room/Kick.wav', { value: 0.125 })
    const bytes = sizeOf({})
    const whole = (path: string) => ({ name, bytes, whole: `/Users/somebody/${path}` })
    expect(await find(whole('Room/Drums/Kick.wav'))).toBe('f1: Room/Drums/Kick.wav')
    expect(await find(whole('Old/tape/DRUMS/Kick.wav'))).toBe('f1: Tape/Drums/Kick.wav')
    expect(await find({ name, bytes, pack: 'Room', within: 'Kick.wav' })).toBe('f1: Room/Kick.wav')
    // Two end in the same two parts, and nothing else tells which is meant.
    expect(await find(whole('Old/Drums/Kick.wav'))).toBe('not there')
    expect(await find({ name, bytes })).toBe('not there')
  })

  it('and is any of several copies of one sound', async () => {
    const samples = await naming('Samples')
    await put(samples, 'A/Kick.wav')
    await put(samples, 'B/Kick.wav')
    expect(await find({ name, bytes: sizeOf({}) })).toBe('f1: A/Kick.wav')
    await rm(join(samples.root, 'A'), { recursive: true })
    expect(await find({ name, bytes: sizeOf({}) })).toBe('f1: B/Kick.wav')
  })

  it('but not where another was saved over it since it was seen', async () => {
    await naming('Racks')
    const samples = await naming('Small Pack')
    await put(samples, 'A/Kick.wav')
    const named = { name, bytes: sizeOf({}), frames: 100, sampleRate: 44_100 }
    const within = { within: 'A/Kick.wav', pack: 'Small Pack' }
    for (const other of [{ frames: 200 }, { value: 0.25 }]) {
      await writeFile(join(samples.root, 'A/Kick.wav'), wav(other))
      await utimes(join(samples.root, 'A/Kick.wav'), 1_700_000_000, 1_700_000_000)
      expect(await find(named)).toBe('not there')
      expect(await find({ ...named, ...within, pack: 'Tall Pack' })).toBe('not there')
      // Where it lies just where the pack has it, it is what is meant, whatever is in it by now.
      expect(await find({ ...named, ...within })).toBe('f2: A/Kick.wav')
      expect(await find({ ...named, within: 'A/Kick.wav' })).toBe('f2: A/Kick.wav')
    }
    await put(samples, 'B/Kick.wav')
    expect(await find(named)).toBe('f2: B/Kick.wav')
  })

  it('also where it is too long to be a sound itself', async () => {
    const samples = await naming('Samples')
    const putLong = async (path: string, made: Made) => {
      await mkdir(dirname(join(samples.root, path)))
      await writeFile(join(samples.root, path), wav(made))
      const { mtimeMs: changedMs } = await stat(join(samples.root, path))
      const place = { folder: samples.id, path, size: sizeOf(made), changedMs }
      library.unreadable(place, 'It is longer than ten minutes.')
    }
    const long = { frames: 700_000, rate: 1000 }
    const shorter = { ...long, frames: 650_000 }
    await putLong('A/Kit.wav', long)
    await putLong('B/Kit.wav', shorter)
    const kit = { name: 'Kit.wav', whole: '/Users/somebody/Kit.wav' }
    const asLong = { ...kit, frames: 650_000, sampleRate: 1000 }
    expect(await find(asLong)).toBe('f1: B/Kit.wav')
    expect(await find({ ...kit, bytes: sizeOf(long) })).toBe('f1: A/Kit.wav')
    // As long as that and of another size, so it is another. A copy would be the same.
    await putLong('C/Kit.wav', { ...shorter, channels: 2 })
    expect(await find(asLong)).toBe('not there')
    await putLong('D/Kit.wav', { ...shorter, channels: 2 })
    await rm(join(samples.root, 'B'), { recursive: true })
    library.looked(samples.id, ['A/Kit.wav', 'C/Kit.wav', 'D/Kit.wav'])
    expect(await find(asLong)).toBe('f1: C/Kit.wav')
  })
})

describe('a sound is not looked for', () => {
  const name = 'Kick.wav'

  it('where it was and is no more, nor in a folder that nobody named', async () => {
    const samples = await naming('Samples')
    await put(samples, 'A/Kick.wav')
    await put({ id: 'f9', root: join(base, 'Forgotten') }, 'Kick.wav')
    const named = { name, bytes: sizeOf({}) }
    library.looked('f1', [])
    asked.length = 0
    expect(await find(named)).toBe('not there')
    expect(asked).toEqual([])
    library.looked('f1', ['A/Kick.wav'])
    expect(await find(named)).toBe('f1: A/Kick.wav')
    await rm(join(samples.root, 'A/Kick.wav'))
    expect(await find(named)).toBe('not there')
  })

  it('outside, whatever is said of where it lies', async () => {
    const samples = await naming('Samples')
    await put(samples, 'Kick.wav')
    await mkdir(join(base, 'Other'))
    await writeFile(join(base, 'Other/Kick.wav'), wav({}))
    await symlink(join(base, 'Other'), join(samples.root, 'Link'))
    const ways = [
      '../Other/Kick.wav',
      '../../Other/Kick.wav',
      'Link/Kick.wav',
      join(base, 'Other/Kick.wav'),
      `${samples.root}/../Other/Kick.wav`,
      '\\\\server\\share\\Kick.wav',
      '//server/share/Kick.wav',
      'C:\\Other\\Kick.wav',
      '/Volumes/Disk/Kick.wav',
      'Racks\0/Kick.wav',
    ]
    asked.length = 0
    for (const way of ways) {
      // The library says nothing of it, so each is asked of the disk where one would be.
      for (const field of ['whole', 'beside', 'within', 'pack', 'name'] as const) {
        const named = { name, bytes: 1, [field]: way }
        expect(await find(named, 'Keys.adg'), `${field} ${way}`).toMatch(/^[a-z ]+$/)
      }
    }
    expect(asked.filter((path) => !path.startsWith(samples.root))).toEqual([])
    expect(asked.filter((path) => path.includes('Link/'))).toEqual([])
  })

  it('on the disk when nobody has seen one of that name', async () => {
    const samples = await naming('Samples')
    await put(samples, 'Kick.wav')
    const finder = new Finder(library, new Reader(inline, () => null), () => folders)
    asked.length = 0
    for (let i = 0; i < 500; i += 1) {
      const path = `Samples/Gone ${i}.wav`
      const named = { name: `Gone ${i}.wav`, within: path, whole: join(samples.root, path) }
      const at = { folder: samples, path: 'Keys.adg', mayLie: () => false }
      expect(await finder.find({ ...named, beside: `../${path}`, bytes: 5 }, at)).toEqual({
        refused: 'not there',
      })
    }
    // Where the folder itself really is, and nothing else.
    expect(asked).toEqual([samples.root])
  })
})
