// Tar archives, written here field by field so that each can be wrong in one
// place: long names and sizes in every form, what is left out of them, and how
// a damaged, a cut-off and a hostile one end.

import { lstat, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { joinBytes } from '../../library/__tests__/fixtures/byte-writer'
import { unpack, type UnpackOptions } from '../library/unpack'

// --- A writer of tar archives --------------------------------------------------------------

interface Entry {
  readonly name: string | Uint8Array
  readonly type?: string
  /** The field for the size as it is written, when it is not that of the content in octal digits. */
  readonly size?: string | Uint8Array
  readonly link?: string
  readonly prefix?: string
  readonly magic?: string
  readonly mode?: number
}

const bytesOf = (text: string): Uint8Array => new TextEncoder().encode(text)
const latin1 = (text: string): Uint8Array => Uint8Array.from(text, (letter) => letter.charCodeAt(0))
const octal = (value: number, digits: number): string => value.toString(8).padStart(digits, '0')

/** One entry: its header with the checksum, its content, and zeros up to a multiple of 512. */
function entry(of: Entry, content = ''): Uint8Array {
  const body = bytesOf(content)
  const header = new Uint8Array(512)
  const put = (at: number, value: string | Uint8Array): void => {
    header.set(typeof value === 'string' ? bytesOf(value) : value, at)
  }
  put(0, of.name)
  put(100, octal(of.mode ?? 0o644, 7))
  put(124, of.size ?? octal(body.length, 11))
  put(156, of.type ?? '0')
  put(157, of.link ?? '')
  put(257, of.magic ?? 'ustar\x0000')
  put(345, of.prefix ?? '')
  put(148, ' '.repeat(8))
  put(
    148,
    `${octal(
      header.reduce((sum, byte) => sum + byte),
      6,
    )}\0`,
  )
  return joinBytes(header, body, new Uint8Array(-body.length & 511))
}

const file = (name: string, content: string): Uint8Array => entry({ name }, content)
const tar = (...entries: Uint8Array[]): Uint8Array => joinBytes(...entries, new Uint8Array(1024))

/** A line of a pax header. The number in front of it counts its own digits too. */
function pax(key: string, value: string): string {
  const rest = bytesOf(` ${key}=${value}\n`).length
  const digits = String(rest + String(rest).length).length
  return `${rest + digits} ${key}=${value}\n`
}

// --- Unpacking it --------------------------------------------------------------------------

let around: string
let into: string
let count = 0

beforeEach(async () => {
  around = await mkdtemp(join(tmpdir(), 'live-mix-tar-'))
})

afterEach(() => rm(around, { recursive: true }))

/** Everything under a folder, in order: folders with a `/` behind them, files with what is in them. */
async function listing(folder: string): Promise<string[]> {
  const found = await readdir(folder, { recursive: true, withFileTypes: true })
  const lines = found.map(async (one) => {
    const path = join(one.parentPath, one.name)
    const name = path.slice(folder.length + 1)
    return one.isDirectory() ? `${name}/` : `${name}: ${await readFile(path, 'utf8')}`
  })
  return (await Promise.all(lines)).sort()
}

/** Unpacks into a new folder, and answers with what is in it then and with what was left out. */
async function unpacked(archive: Uint8Array, options: Partial<UnpackOptions> = {}) {
  into = join(around, `into ${(count += 1)}`)
  await writeFile(join(around, 'archive'), archive)
  const { files, bytes, left } = await unpack(join(around, 'archive'), into, {
    mostBytes: 1e6,
    mostFiles: 100,
    ...options,
  })
  return { files, bytes, left, tree: await listing(into) }
}

/** What is in the folder afterwards, or the sentence that the archive is refused with. */
const outcome = (archive: Uint8Array): Promise<string[] | string> =>
  unpacked(archive).then(
    ({ tree }) => tree,
    (error: Error) => error.message,
  )

describe('a tar archive', () => {
  it('gives its folders and files, with zeros behind each or with none', async () => {
    const contents = [0, 1, 511, 512, 513, 2000].map((length) =>
      'sound'.repeat(400).slice(0, length),
    )
    const { files, bytes, left, tree } = await unpacked(
      tar(
        entry({ name: 'kit/', type: '5' }),
        ...contents.map((content) => file(`kit/${content.length} bytes`, content)),
      ),
    )
    expect({ files, bytes, left }).toEqual({ files: 6, bytes: 3537, left: [] })
    expect(tree).toEqual(
      ['kit/', ...contents.map((content) => `kit/${content.length} bytes: ${content}`)].sort(),
    )
  })

  it('is read when it is of the kind from before there was a mark in the header', async () => {
    const old = { magic: '', type: '\0' }
    const archive = tar(entry({ name: 'kit/', ...old }), entry({ name: 'kit/a', ...old }, 'a kick'))
    expect((await unpacked(gzipSync(archive))).tree).toEqual(['kit/', 'kit/a: a kick'])
  })

  it('gives a file that was to lie in one row on its disk as any other', async () => {
    const archive = tar(entry({ name: 'a', type: '7' }, 'a kick'), file('b', 'a snare'))
    expect((await unpacked(archive)).tree).toEqual(['a: a kick', 'b: a snare'])
  })

  it('gives files and folders with modes of our own', async () => {
    await unpacked(
      tar(
        entry({ name: 'kit', type: '5', mode: 0o1700 }),
        entry({ name: 'kit/a', mode: 0o4777 }, 'a kick'),
        entry({ name: 'kit/b', mode: 0 }, 'a snare'),
      ),
    )
    const modeOf = async (path: string) => (await lstat(join(into, path))).mode & 0o7777
    expect(await modeOf('kit')).toBe(0o755 & ~process.umask())
    expect(await modeOf('kit/a')).toBe(0o644 & ~process.umask())
    expect(await modeOf('kit/b')).toBe(0o644 & ~process.umask())
  })
})

describe('a name in a tar archive', () => {
  const folders = 'a folder of some length/'.repeat(12)
  const tree = (name: string) => [
    ...name.split('/').flatMap((_, i, parts) => (i ? [`${parts.slice(0, i).join('/')}/`] : [])),
    `${name}: a kick`,
    'next: a snare',
  ]

  it.each([
    ['an entry of its own before it', 'L', `${folders}kick.wav\0`],
    ['a pax header', 'x', pax('mtime', '1.5') + pax('path', `${folders}kick.wav`)],
  ])('is read from %s when it is long', async (_where, type, content) => {
    const archive = tar(
      entry({ name: 'what it is called is in here', type }, content),
      file(folders.slice(0, 100), 'a kick'),
      file('next', 'a snare'),
    )
    expect((await unpacked(archive)).tree).toEqual(tree(`${folders}kick.wav`))
  })

  it('can come with a size of its own in another entry, in front of it or behind', async () => {
    const long = entry({ name: 'L', type: 'L' }, `${folders}kick.wav\0`)
    const size = entry({ name: 'x', type: 'x' }, pax('size', '6'))
    const kick = entry({ name: 'a', size: octal(0, 11) }, 'a kick')
    for (const said of [joinBytes(long, size), joinBytes(size, long)]) {
      const { left, tree: there } = await unpacked(tar(said, kick, file('next', 'a snare')))
      expect({ left, there }).toEqual({ left: [], there: tree(`${folders}kick.wav`) })
    }
  })

  it('is not in what is said of all files, which is passed over', async () => {
    const all = entry({ name: 'pax_global_header', type: 'g' }, pax('comment', 'of no file'))
    const { left, tree: there } = await unpacked(tar(all, file('a', 'a kick')))
    expect({ left, there }).toEqual({ left: [], there: ['a: a kick'] })
  })

  it('goes on from the field for its beginning, which some programs use for the time', async () => {
    const prefix = folders.slice(0, 143)
    const archive = tar(entry({ name: 'kick.wav', prefix }, 'a kick'), file('next', 'a snare'))
    expect((await unpacked(archive)).tree).toEqual(tree(`${prefix}/kick.wav`))
    const timed = tar(
      entry({ name: 'kick.wav', prefix: octal(1e9, 11), magic: 'ustar  ' }, 'a kick'),
      file('next', 'a snare'),
    )
    expect((await unpacked(timed)).tree).toEqual(['kick.wav: a kick', 'next: a snare'])
  })

  it('can have any letters, in UTF-8 and in the older way', async () => {
    const archive = tar(
      file('größer ♯.wav', 'a kick'),
      entry({ name: latin1('kürzer.wav') }, 'a snare'),
    )
    expect((await unpacked(archive)).tree).toEqual(['größer ♯.wav: a kick', 'kürzer.wav: a snare'])
  })
})

describe('a size in a tar archive', () => {
  it.each([
    ['digits with spaces around them', '         6 '],
    ['digits up to the end of the field', '000000000006'],
    ['a number in base 256', Uint8Array.of(0x80, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 6)],
  ])('can be %s', async (_how, size) => {
    const archive = tar(entry({ name: 'a', size }, 'a kick'), file('b', 'a snare'))
    expect((await unpacked(archive)).tree).toEqual(['a: a kick', 'b: a snare'])
  })

  it('can be in a pax header, and then the field does not count', async () => {
    const archive = tar(
      entry({ name: 'the size is in here', type: 'x' }, pax('size', '600')),
      entry({ name: 'a', size: octal(0, 11) }, 'kick'.repeat(150)),
      file('b', 'a snare'),
    )
    expect((await unpacked(archive)).tree).toEqual([`a: ${'kick'.repeat(150)}`, 'b: a snare'])
  })
})

describe('what is left out of a tar archive', () => {
  it.each<[what: string, of: Entry & { name: string }, why: string]>([
    ['an absolute path', { name: '/etc/passwd' }, 'its name is an absolute path'],
    ['a path that climbs', { name: '../../a.wav' }, 'its name leads out of its folder'],
    ['a hard link', { name: 'a', type: '1', link: '/etc/passwd' }, 'it is a hard link'],
    ['a symbolic link', { name: 'a', type: '2', link: '/etc' }, 'it is a symbolic link'],
    ['a device that gives letters', { name: 'a', type: '3' }, 'it is a device'],
    ['a device that gives blocks', { name: 'a', type: '4' }, 'it is a device'],
    ['a pipe', { name: 'a', type: '6' }, 'it is a pipe'],
    ['something newer than this', { name: 'a', type: 'Z' }, 'it is of no kind that is read here'],
  ])('is %s, and what follows it comes out', async (_what, of, why) => {
    // Links, devices and pipes have nothing behind their header, whatever their size says.
    const size = /[1-6]/.test(of.type ?? '') ? octal(1000, 11) : undefined
    const content = size ? '' : 'not to be written'.repeat(40)
    const archive = tar(entry({ size, ...of }, content), file('b', 'a kick'))
    const { files, left, tree } = await unpacked(archive)
    expect(left).toEqual([`"${of.name}" was left out: ${why}.`])
    expect({ files, tree }).toEqual({ files: 1, tree: ['b: a kick'] })
    expect(await listing(around)).toHaveLength(3)
  })

  it('is a link with a long name that leads to another, and nothing of it is said of the next', async () => {
    const name = `${'kit/'.repeat(30)}a`
    const archive = tar(
      entry({ name: '././@LongLink', type: 'K' }, `${'kit/'.repeat(30)}b\0`),
      entry({ name: '././@LongLink', type: 'L' }, `${name}\0`),
      entry({ name: name.slice(0, 100), type: '2', link: name.slice(0, 100) }),
      file('b', 'a kick'),
    )
    const { left, tree } = await unpacked(archive)
    expect(left).toEqual([
      expect.stringMatching(/^"kit\/.* was left out: it is a symbolic link\.$/),
    ])
    expect(tree).toEqual(['b: a kick'])
  })

  it('is a name with a null byte in it', async () => {
    const header = entry({ name: 'x', type: 'x' }, pax('path', 'a.wav\0.txt'))
    const { left, tree } = await unpacked(tar(header, file('a', 'a kick'), file('b', 'a snare')))
    expect(left).toEqual([
      '"a.wav .txt" was left out: its name holds a byte that no name can have.',
    ])
    expect(tree).toEqual(['b: a snare'])
  })

  it('is a file with holes in it, in both forms, since what follows its header is a list of them', async () => {
    const archive = tar(
      entry({ name: 'x', type: 'x' }, pax('GNU.sparse.major', '1') + pax('GNU.sparse.name', 'a')),
      file('GNUSparseFile.0/a', 'a list and a kick'),
      entry({ name: 'b', type: 'S' }, 'a snare'),
      file('c', 'a hat'),
    )
    const { left, tree } = await unpacked(archive)
    expect(left).toEqual([
      '"GNUSparseFile.0/a" was left out: it is a file with holes in it.',
      '"b" was left out: it is a file with holes in it.',
    ])
    expect(tree).toEqual(['c: a hat'])
  })

  it('is a file with more holes than its header has room for, and what follows it comes out', async () => {
    // A byte in the header says that the list goes on in a block of its own, and one in that block
    // whether another comes. The size counts only what is in the file, which is all zeros here.
    const [more, last] = [new Uint8Array(512), new Uint8Array(512)]
    more[504] = 1
    const magic = 'ustar  '
    const prefix = `${'\0'.repeat(482 - 345)}\x01`
    const archive = tar(
      entry({ name: 'a', type: 'S', magic, prefix, size: octal(1024, 11) }),
      joinBytes(more, last, new Uint8Array(1024)),
      file('b', 'a kick'),
    )
    const { left, tree } = await unpacked(archive)
    expect(left).toEqual(['"a" was left out: it is a file with holes in it.'])
    expect(tree).toEqual(['b: a kick'])
  })

  it('is a link alone: a file with the link in its path goes into a folder of that name', async () => {
    const outside = join(around, 'outside')
    await mkdir(outside)
    const link = entry({ name: 'kit', type: '2', link: outside })
    const { tree } = await unpacked(tar(link, file('kit/kick.wav', 'a kick')))
    expect(tree).toEqual(['kit/', 'kit/kick.wav: a kick'])
    expect(await readdir(outside)).toEqual([])
  })
})

describe('a tar archive that is refused', () => {
  /** A megabyte takes about a thousand bytes in such an archive. */
  const bomb = (name: string) => gzipSync(tar(file(name, '\0'.repeat(4e6))))

  it('holds more than there may be, written or left out', async () => {
    const { length } = bomb('a')
    expect(length).toBeLessThan(5000)
    await expect(unpacked(bomb('a'))).rejects.toThrow(
      /^This archive holds more than 1,000,000 bytes/,
    )
    expect((await lstat(join(into, 'a'))).size).toBeLessThanOrEqual(1e6)
    await expect(unpacked(bomb('../a'))).rejects.toThrow(/^This archive holds more than 1,000,000 /)
    expect(await readdir(into)).toEqual([])
  })

  it('holds more files than there may be, or goes on after its end for ever', async () => {
    const many = Array.from({ length: 101 }, (_, i) => file(`${i}`, ''))
    await expect(unpacked(tar(...many))).rejects.toThrow('more than 100 files and folders')
    const zeros = gzipSync(tar(file('a', 'a kick'), new Uint8Array(4e6)))
    await expect(unpacked(zeros)).rejects.toThrow(/^This archive holds more than 1,000,000 /)
  })

  it('was cut off, at the edge of a block or within one', async () => {
    const whole = tar(file('a', 'a kick'), file('b', 'snare'.repeat(120)))
    const end = whole.length - 1024
    for (let length = 512; length <= end; length += 512) {
      for (const at of [length - 1, length, length + 1]) {
        await expect(unpacked(whole.subarray(0, at)), `at ${at}`).rejects.toThrow('was cut off')
      }
    }
    // One block of zeros is enough of an end.
    expect((await unpacked(whole.subarray(0, end + 512))).files).toBe(2)
  })

  it('has a header in which one bit was turned over', async () => {
    const whole = tar(file('a', 'a kick'), file('b', 'a snare'))
    for (let at = 0; at < 512; at += 3) {
      const turned = whole.slice()
      turned[1024 + at] ^= 1 << (at % 8)
      await expect(unpacked(turned), `byte ${at}`).rejects.toThrow('This archive is damaged')
    }
    // In the first one it can be that this is no tar archive at all, but not where it has the mark.
    whole[0] ^= 1
    await expect(unpacked(gzipSync(whole))).rejects.toThrow('This archive is damaged')
  })

  it.each([
    ['digits', '77777777777'],
    ['base 256', Uint8Array.of(0x80, 0, 0, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff)],
    ['base 256 of which only the first byte is set', Uint8Array.of(0x81, ...new Uint8Array(11))],
  ])('has a file that is longer than all of it, in %s', async (_how, size) => {
    await expect(unpacked(tar(entry({ name: 'a', size }), file('b', '')))).rejects.toThrow(
      'was cut off',
    )
  })

  it('lies in a .gz file in which one bit was turned over, unless nothing is told by the bit', async () => {
    const whole = gzipSync(tar(file('a', 'a kick'), file('b', 'a snare')))
    let same = 0
    for (let at = 2; at < whole.length; at += 1) {
      const turned = whole.slice()
      turned[at] ^= 1 << (at % 8)
      const out = await outcome(turned)
      if (typeof out === 'string') expect(out).toMatch(/^This archive .* Download it again\.$/)
      else {
        expect(out).toEqual(['a: a kick', 'b: a snare'])
        same += 1
      }
    }
    // The time, the effort and the system in front of it: six bytes that say nothing of what is in it.
    expect(same).toBeLessThanOrEqual(6)
  })

  it('lies in a .gz file that was cut off', async () => {
    const whole = gzipSync(tar(file('a', 'a kick'), file('b', 'a snare')))
    for (let length = 2; length < whole.length; length += 5) {
      await expect(unpacked(whole.subarray(0, length)), `at ${length}`).rejects.toThrow(
        'was cut off',
      )
    }
  })

  it.each([
    ['a size that is no number', file('a', ''), { name: 'b', size: '12 and more' }, ''],
    ['a pax header that is no list', file('a', ''), { name: 'x', type: 'x' }, 'path=kick.wav\n'],
    ['a line of it that goes past its end', file('a', ''), { name: 'x', type: 'x' }, '99 path=a\n'],
    [
      'a line of it with no length',
      file('a', ''),
      { name: 'x', type: 'x' },
      `${pax('size', '0')}0\n`,
    ],
    ['a line of it that says nothing', file('a', ''), { name: 'x', type: 'x' }, '7 path\n'],
    [
      'a line of it that is over before it begins',
      file('a', ''),
      { name: 'x', type: 'x' },
      `${pax('size', '0')}\n path=a\n`,
    ],
    ['a size in it that is no number', file('a', ''), { name: 'x', type: 'x' }, pax('size', '-5')],
  ])('has %s', async (_what, before, of, content) => {
    await expect(unpacked(tar(before, entry(of, content), file('c', '')))).rejects.toThrow(
      'This archive is damaged',
    )
  })

  it('has a name that is longer than any', async () => {
    const name = 'a/'.repeat(1e6)
    await expect(
      unpacked(tar(entry({ name: 'L', type: 'L' }, name)), { mostBytes: 1e8 }),
    ).rejects.toThrow('This archive is damaged')
  })

  it('is no tar archive at all, but a text that was packed', async () => {
    const text = 'Not a tar archive. '.repeat(50)
    await expect(unpacked(gzipSync(text))).rejects.toThrow(/is not a tar archive.*\.$/)
  })
})
