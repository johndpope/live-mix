// The gate that everything out of an archive goes through: what it writes,
// what it leaves out and says, and where it stops.

import type * as Disk from 'node:fs/promises'
import { lstat, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { Place, readName } from '../library/unpack/place'

// The disk answers for a question mark as one does that is made for several systems.
vi.mock('node:fs/promises', async (original) => {
  const disk = await original<typeof Disk>()
  const onlyPlain =
    <How extends unknown[], T>(work: (path: string, ...how: How) => Promise<T>) =>
    async (path: string, ...how: How): Promise<T> => {
      if (path.includes('?')) throw Object.assign(new Error('EINVAL'), { code: 'EINVAL' })
      return work(path, ...how)
    }
  return { ...disk, open: onlyPlain(disk.open), mkdir: onlyPlain(disk.mkdir) }
})

/** A folder of the test's own, with the one that is unpacked into in it. */
let around: string
let into: string

beforeEach(async () => {
  around = await mkdtemp(join(tmpdir(), 'live-mix-place-'))
  into = join(around, 'into')
})

afterEach(() => rm(around, { recursive: true }))

const open = (most: { mostBytes?: number; mostFiles?: number } = {}) =>
  Place.open(into, { mostBytes: 1000, mostFiles: 100, ...most })

/** A text in pieces of at most ten letters. */
async function* pieces(text: string): AsyncGenerator<Uint8Array> {
  const bytes = new TextEncoder().encode(text)
  for (let at = 0; at < bytes.length; at += 10) yield bytes.subarray(at, at + 10)
}

/** Everything under a folder, in order: folders with a `/` behind them, files with what is in them. */
async function listing(folder: string): Promise<string[]> {
  const found = await readdir(folder, { recursive: true, withFileTypes: true })
  const lines = found.map(async (entry) => {
    const path = join(entry.parentPath, entry.name)
    const name = path.slice(folder.length + 1)
    return entry.isDirectory() ? `${name}/` : `${name}: ${await readFile(path, 'utf8')}`
  })
  return (await Promise.all(lines)).sort()
}

describe('what is written', () => {
  it('is the files and the folders, each with the folders it is in', async () => {
    const place = await open()
    await place.file('kit/kick.wav', pieces('a kick of some length'))
    await place.folder('kit/more/')
    await place.file('./kit//loops\\120 bpm.wav', pieces('a loop'))
    await place.file('empty', pieces(''))
    expect(await place.finish()).toEqual({ files: 3, bytes: 27, left: [] })
    expect(await listing(into)).toEqual([
      'empty: ',
      'kit/',
      'kit/kick.wav: a kick of some length',
      'kit/loops/',
      'kit/loops/120 bpm.wav: a loop',
      'kit/more/',
    ])
  })

  it('goes into a folder that is there under another spelling, where the disk takes both for one', async () => {
    const place = await open()
    await place.file('Kit/kick.wav', pieces('a kick'))
    // Such a disk answers for "kit" as this one does for a folder that somebody else made.
    await mkdir(join(into, 'kit'))
    await place.file('kit/snare.wav', pieces('a snare'))
    expect(await place.finish()).toEqual({ files: 2, bytes: 13, left: [] })
    expect(await listing(into)).toEqual([
      'Kit/',
      'Kit/kick.wav: a kick',
      'kit/',
      'kit/snare.wav: a snare',
    ])
  })

  it('can be read by everybody and written by its owner alone', async () => {
    // What a person keeps from new files would be taken off before it could be seen here.
    const kept = process.umask(0)
    try {
      const place = await open()
      await place.file('kit/kick.wav', pieces('a kick'))
      const modeOf = async (path: string) => (await lstat(join(into, path))).mode & 0o7777
      expect(await modeOf('kit')).toBe(0o755)
      expect(await modeOf('kit/kick.wav')).toBe(0o644)
    } finally {
      process.umask(kept)
    }
  })

  it('goes into a new folder or an empty one, and into no other', async () => {
    await mkdir(into)
    await (await open()).file('kick.wav', pieces('a kick'))
    await expect(open()).rejects.toThrow(/"into" .* is not empty/)
    await writeFile(join(around, 'file'), 'of somebody')
    into = join(around, 'file')
    await expect(open()).rejects.toThrow(/"file" .* is a file/)
    expect(await listing(around)).toEqual(['file: of somebody', 'into/', 'into/kick.wav: a kick'])
  })

  it('goes into the folder that was found empty, where its name leads through a link', async () => {
    await mkdir(join(around, 'far/down'), { recursive: true })
    await symlink(join(around, 'far/down'), join(around, 'link'))
    await mkdir(join(around, 'kit'))
    // Above what the link leads to there is another "kit" than beside the link.
    into = `${around}/link/../kit`
    await (await open()).file('kick.wav', pieces('a kick'))
    expect(await listing(join(around, 'far'))).toEqual(['down/', 'kit/', 'kit/kick.wav: a kick'])
    expect(await listing(join(around, 'kit'))).toEqual([])
  })
})

describe('what is left out', () => {
  it.each([
    ['/etc/passwd', 'an absolute path'],
    ['\\Windows\\system.ini', 'an absolute path'],
    ['//server/share/a.wav', 'an absolute path'],
    ['\\\\server\\share\\a.wav', 'an absolute path'],
    ['C:\\a.wav', 'a drive letter'],
    ['c:a.wav', 'a drive letter'],
    ['../a.wav', 'leads out'],
    ['kit/../../a.wav', 'leads out'],
    ['kit\\..\\..\\a.wav', 'leads out'],
    ['kit/..', 'leads out'],
    ['a\0.wav', 'a byte that no name can have'],
    ['', 'no name'],
    ['./', 'no name'],
    ['a'.repeat(300), 'too long'],
  ])('a file that is called %j, and it says why', async (name, why) => {
    const place = await open()
    await place.file(name, pieces('not to be written'))
    const { files, bytes, left } = await place.finish()
    expect({ files, bytes }).toEqual({ files: 0, bytes: 0 })
    expect(left).toEqual([expect.stringMatching(new RegExp(`^".*" was left out: .*${why}.*\\.$`))])
    expect(left[0].length).toBeLessThan(250)
    expect((await listing(around)).filter((line) => !line.endsWith('/'))).toEqual([])
  })

  it('the second of two files with one name, and a file and a folder with one name', async () => {
    const place = await open()
    await place.file('kick.wav', pieces('the first'))
    await place.file('./kick.wav', pieces('the second'))
    await place.folder('kick.wav')
    await place.file('kick.wav/a.wav', pieces('inside a file'))
    await place.folder('kit')
    await place.folder('kit')
    await place.file('kit', pieces('a file now'))
    const { files, left } = await place.finish()
    expect(files).toBe(1)
    expect(left).toEqual([
      '"./kick.wav" was left out: something else has that name already.',
      '"kick.wav" was left out: something else has that name already.',
      '"kick.wav/a.wav" was left out: something else has that name already.',
      '"kit" was left out: something else has that name already.',
    ])
    expect(await listing(into)).toEqual(['kick.wav: the first', 'kit/'])
  })

  it('a name with a sign that the disk has no file for, and what follows it comes out', async () => {
    const place = await open()
    await place.file('what?.wav', pieces('a kick'))
    await place.file('kit?/kick.wav', pieces('a kick'))
    await place.folder('more?')
    await place.file('snare.wav', pieces('a snare'))
    const { files, left } = await place.finish()
    expect(left).toEqual(
      ['what?.wav', 'kit?/kick.wav', 'more?'].map(
        (name) => `"${name}" was left out: this disk takes nothing of that name.`,
      ),
    )
    expect({ files, tree: await listing(into) }).toEqual({ files: 1, tree: ['snare.wav: a snare'] })
  })

  it('what is no file and no folder, as the reader of the archive says', async () => {
    const place = await open()
    place.leave('kit/\u001b[31mlink', 'it is a symbolic link')
    expect((await place.finish()).left).toEqual([
      '"kit/ [31mlink" was left out: it is a symbolic link.',
    ])
  })

  it('what Windows takes for a device, a drive or nothing at all, there and nowhere else', () => {
    // The last is what a Mac keeps the picture of a folder in.
    for (const name of ['kit/NUL', 'aux.wav', 'com1', 'kick.wav:more', 'what?.wav', 'Icon\r']) {
      expect(readName(name, 'win32')).toContain('Windows')
      expect(readName(name, 'linux')).toEqual(name.split('/'))
    }
    expect(readName('console/null und größer ♯.wav', 'win32')).toEqual([
      'console',
      'null und größer ♯.wav',
    ])
  })
})

describe('where it stops', () => {
  it('is before the first byte over the most, counted as they are written', async () => {
    const place = await open({ mostBytes: 25 })
    await place.file('a.wav', pieces('ten bytes.'))
    await expect(place.file('b.wav', pieces('and a good deal more'))).rejects.toThrow(
      /^This archive holds more than 25 bytes .*\.$/,
    )
    expect(await listing(into)).toEqual(['a.wav: ten bytes.', 'b.wav: and a good'])
  })

  it('is at the first file over the most, with folders and what is left out among them', async () => {
    const place = await open({ mostFiles: 4 })
    await place.file('kit/kick.wav', pieces('a kick'))
    await place.folder('more')
    await place.file('../snare.wav', pieces('a snare'))
    await expect(place.file('hat.wav', pieces('a hat'))).rejects.toThrow(
      /^This archive holds more than 4 files and folders.*\.$/,
    )
    await expect(place.folder('loops')).rejects.toThrow('more than 4 files and folders')
    expect(() => place.leave('hat', 'it is a symbolic link')).toThrow(
      'more than 4 files and folders',
    )
    expect(await listing(into)).toEqual(['kit/', 'kit/kick.wav: a kick', 'more/'])
  })

  it('is in the middle of a name that is nothing but folders', async () => {
    const place = await open({ mostFiles: 50 })
    await expect(place.folder('a/'.repeat(80))).rejects.toThrow('more than 50 files and folders')
    expect(await listing(into)).toHaveLength(50)
  })
})

describe('a name that is hardly anything but folders', () => {
  it('is left out where the disk takes no more, and takes no longer for what is behind that', async () => {
    const place = await open()
    const folders = `${'a'.repeat(200)}/`.repeat(25) + 'a/'.repeat(13_000)
    for (let i = 0; i < 20; i += 1) await place.file(`${folders}${i}`, pieces('a kick'))
    const { files, left } = await place.finish()
    expect(files).toBe(0)
    expect(left).toHaveLength(20)
    for (const line of left)
      expect(line).toMatch(/^"a+" was left out: .* too long for this disk\.$/)
  })

  it('is left out at once when it is longer than any disk takes', async () => {
    const place = await open()
    await place.file('a/'.repeat(1e6), pieces('a kick'))
    expect((await place.finish()).left).toEqual([
      expect.stringMatching(/^"(a\/)+" was left out: its name is longer than any disk takes\.$/),
    ])
    expect(await listing(into)).toEqual([])
  })
})

describe('the top folder', () => {
  const unpackedWith = async (...names: string[]) => {
    const place = await open()
    for (const name of names) {
      if (name.endsWith('/')) await place.folder(name)
      else await place.file(name, pieces('a sound'))
    }
    await place.finish(true)
    return (await listing(into)).map((line) => line.replace(': a sound', ''))
  }

  it('goes when everything is in it', async () => {
    expect(await unpackedWith('kit/', 'kit/kick.wav', 'kit/loops/a.wav', '../b.wav')).toEqual([
      'kick.wav',
      'loops/',
      'loops/a.wav',
    ])
  })

  it('goes when something in it has its name', async () => {
    expect(await unpackedWith('kit/kit/kit.wav', 'kit/top', 'kit/Top-')).toEqual([
      'Top-',
      'kit/',
      'kit/kit.wav',
      'top',
    ])
  })

  it('stays when something is beside it, and when it is a file', async () => {
    expect(await unpackedWith('kit/kick.wav', 'read me')).toEqual([
      'kit/',
      'kit/kick.wav',
      'read me',
    ])
    into = join(around, 'another')
    expect(await unpackedWith('kick.wav')).toEqual(['kick.wav'])
  })

  it('is none when nothing came out', async () => {
    expect(await unpackedWith()).toEqual([])
  })
})
