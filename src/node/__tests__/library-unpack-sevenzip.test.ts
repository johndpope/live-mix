// .7z archives, written here field by field: the ways to pack behind each other,
// a packed list of files, what is left out, and how a damaged, a cut-off and a
// hostile one end. Lists that are wrong in one place have a test of their own,
// and what the real programs write is in the test of all kinds together.

import { lstat, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { deflateRawSync } from 'node:zlib'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { fromBase64 } from '../../library/__tests__/fixtures/base64'
import { joinBytes, little } from '../../library/__tests__/fixtures/byte-writer'
import { unpack, type UnpackOptions } from '../library/unpack'
import { crc32 } from '../library/unpack/crc'

// --- A writer of .7z archives --------------------------------------------------------------

const bytesOf = (text: string): Uint8Array => new TextEncoder().encode(text)
const utf16 = (text: string): Uint8Array =>
  Array.from({ length: text.length }, (_, i) => text.charCodeAt(i))
    .reduce((out, unit) => out.u16(unit), little())
    .done()

/** A number in a list: one byte when it is small, else eight behind one that says so. */
const number = (value: number): Uint8Array =>
  value < 128 ? Uint8Array.of(value) : little().raw([0xff]).whole(value, 8).done()

/** Yes and no for each of many, the first in the highest bit. */
const bits = (each: readonly boolean[]): Uint8Array =>
  Uint8Array.from({ length: Math.ceil(each.length / 8) }, (_, i) =>
    each.slice(8 * i, 8 * i + 8).reduce((byte, yes, bit) => byte + (yes ? 128 >> bit : 0), 0),
  )

/** How bytes are packed: the ways to unpack them as they stand in the list, and the packing itself. */
interface Way {
  /** How many ways, what each is, and which feeds which. */
  readonly folder: readonly number[]
  readonly steps: number
  pack(bytes: Uint8Array): Uint8Array
}

const COPY: Way = { folder: [1, 0x01, 0], steps: 1, pack: (bytes) => bytes }

/** LZMA2 in which nothing is packed: each part says that it is not, and how long it is. */
const asLzma2 = (bytes: Uint8Array): Uint8Array =>
  joinBytes(
    Uint8Array.of(1, (bytes.length - 1) >> 8, (bytes.length - 1) & 255),
    bytes,
    Uint8Array.of(0),
  )
const LZMA2: Way = { folder: [1, 0x21, 0x21, 1, 0], steps: 1, pack: asLzma2 }

const DEFLATE: Way = {
  folder: [1, 0x03, 4, 1, 8],
  steps: 1,
  pack: (bytes) => Uint8Array.from(deflateRawSync(bytes)),
}

/** What each byte adds to the one four before it. */
const asDelta = (bytes: Uint8Array): Uint8Array =>
  bytes.map((byte, i) => byte - (i < 4 ? 0 : bytes[i - 4]))

const DELTA: Way = { folder: [1, 0x21, 3, 1, 4 - 1], steps: 1, pack: asDelta }

/** LZMA2, and then each byte added to the one four before it. */
const DELTA_OVER_LZMA2: Way = {
  folder: [2, 0x21, 3, 1, 4 - 1, 0x21, 0x21, 1, 0, 0, 1],
  steps: 2,
  pack: (bytes) => asLzma2(asDelta(bytes)),
}

/** Where packed bytes are and how to unpack them into parts of the sizes given. */
function streams(
  at: number,
  packed: number,
  way: Way,
  sizes: readonly number[],
  sums: readonly number[],
) {
  const size = sizes.reduce((sum, one) => sum + one, 0)
  return joinBytes(
    Uint8Array.of(6),
    number(at),
    number(1),
    Uint8Array.of(9),
    number(packed),
    Uint8Array.of(0),
    Uint8Array.of(7, 11),
    number(1),
    Uint8Array.of(0, ...way.folder),
    Uint8Array.of(12),
    ...Array.from({ length: way.steps }, () => number(size)),
    Uint8Array.of(0),
    Uint8Array.of(8, 13),
    number(sizes.length),
    ...(sizes.length > 1 ? [Uint8Array.of(9), ...sizes.slice(0, -1).map(number)] : []),
    sums.reduce((out, sum) => out.u32(sum), little().raw([10, 1])).done(),
    Uint8Array.of(0, 0),
  )
}

/** The first 32 bytes, what is packed, and the list of it. */
const archiveOf = (packed: Uint8Array, list: Uint8Array): Uint8Array => {
  const start = little().whole(packed.length, 8).whole(list.length, 8).u32(crc32(list)).done()
  const front = little().text('7z').raw([0xbc, 0xaf, 0x27, 0x1c, 0, 4]).u32(crc32(start)).done()
  return joinBytes(front, start, packed, list)
}

interface Entry {
  readonly name: string
  /** What is in it. Without this it is a folder. */
  readonly content?: string
  readonly attributes?: number
}

/** A property of all files, with its number and its length in front. */
const property = (id: number, ...parts: Uint8Array[]): Uint8Array => {
  const body = joinBytes(...parts)
  return joinBytes(Uint8Array.of(id), number(body.length), body)
}

function sevenZip(
  entries: readonly Entry[],
  { way = COPY, listWay }: { way?: Way; listWay?: Way } = {},
): Uint8Array {
  const contents = entries.flatMap(({ content }) => (content ? [bytesOf(content)] : []))
  const packed = way.pack(joinBytes(...contents))
  const empty = entries.filter(({ content }) => !content)
  const sizes = contents.map((content) => content.length)
  const list = joinBytes(
    Uint8Array.of(1),
    ...(contents.length > 0
      ? [Uint8Array.of(4), streams(0, packed.length, way, sizes, contents.map(crc32))]
      : []),
    Uint8Array.of(5),
    number(entries.length),
    property(14, bits(entries.map(({ content }) => !content))),
    property(15, bits(empty.map(({ content }) => content === ''))),
    property(17, Uint8Array.of(0), ...entries.map(({ name }) => utf16(`${name}\0`))),
    property(20, Uint8Array.of(1, 0), new Uint8Array(8 * entries.length)),
    property(
      21,
      Uint8Array.of(1, 0),
      ...entries.map(({ attributes = 0x20 }) => little().u32(attributes).done()),
    ),
    Uint8Array.of(0, 0),
  )
  if (!listWay) return archiveOf(packed, list)
  const packedList = listWay.pack(list)
  return archiveOf(
    joinBytes(packed, packedList),
    joinBytes(
      Uint8Array.of(23),
      streams(packed.length, packedList.length, listWay, [list.length], [crc32(list)]),
    ),
  )
}

// --- Unpacking it --------------------------------------------------------------------------

let around: string
let into: string
let count = 0

beforeEach(async () => {
  around = await mkdtemp(join(tmpdir(), 'live-mix-7z-'))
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

const KIT: readonly Entry[] = [
  { name: 'kit', attributes: 0x10 },
  { name: 'kit/kick.wav', content: 'a kick, and what is left of it' },
  { name: 'kit/nothing', content: '' },
  { name: 'loops' },
  { name: 'kit/snare.wav', content: 'a snare' },
]
const TREE = [
  'kit/',
  'kit/kick.wav: a kick, and what is left of it',
  'kit/nothing: ',
  'kit/snare.wav: a snare',
  'loops/',
]

describe('a .7z archive', () => {
  it.each([
    ['as they are', COPY],
    ['through LZMA2', LZMA2],
    ['through LZMA2 and delta', DELTA_OVER_LZMA2],
    ['through deflate', DEFLATE],
  ])('gives its folders and files, which lie behind each other %s', async (_how, way) => {
    const { files, bytes, left, tree } = await unpacked(sevenZip(KIT, { way }))
    expect({ files, bytes, left }).toEqual({ files: 3, bytes: 37, left: [] })
    expect(tree).toEqual(TREE)
  })

  it('is read when what delta adds to came before the piece that is at hand', async () => {
    // Longer than the 64 KB that are read at a time.
    const content = 'a kick, a snare. '.repeat(5000)
    const archive = sevenZip([{ name: 'long', content }], { way: DELTA })
    expect((await unpacked(archive)).tree).toEqual([`long: ${content}`])
  })

  it('is read when the list of its files is packed too', async () => {
    for (const listWay of [COPY, LZMA2]) {
      expect((await unpacked(sevenZip(KIT, { listWay }))).tree).toEqual(TREE)
    }
  })

  it('is read when a part looks back further than the one before it', async () => {
    const letters = 'the same forty letters, at both ends ...'
    // "a kick", and those letters with 6,000 zeros between them, by 7-Zip 23.01 with
    // -mx9 -m0=LZMA2:d=64k -ms=off -mhc=off -mtm=off.
    const archive = fromBase64(
      'N3q8ryccAAT1lH90XQAAAAAAAABGAAAAAAAAAAaRdSEBAAVhIGtpY2sA4Be/AEtdADoaCM522XbTk83gLZzhqx3RadLvjIWBLMr7anBfp0K/rx+9VL92PYkiLorATIlNbSzI2AMmNTVv7PYRAQOa9AybqVeyG3vk3ngAAAABBAYAAgkKUwAHCwIAASEhAQEBISEBAQwGl8AACAoBQVI6jGwivPoAAAUCGQARCQBhAAAAYgAAABUKAQAggKSBIICkgQAA',
    )
    const { tree } = await unpacked(archive)
    expect(tree).toEqual(['a: a kick', `b: ${letters}${'\0'.repeat(6000)}${letters}`])
  })

  it('is read in many small parts, with a list that was packed as they are', async () => {
    // Four times 3,000 bytes by 7-Zip 23.01 with -mx9 -m0=LZMA:d=64k -ms=off -mtm=off. The list and
    // all of them go through one window of 4,096 bytes, and the list says how each part is packed.
    const archive = fromBase64(
      'N3q8ryccAATplAKB0wAAAAAAAAAhAAAAAAAAAI5txrQAMIgJZtO4BVJM0KXlNmaZdefXqgD1nDknDXwuK9oAADCICmcjkiGTPLFcVY/eP0h9ebPVUWQqN+cPlZSYAAA6GgjOdnZoX4SRh0kJXmVJSl/C4IdFXTN/yqePhQAAOZvJ8udQoUbCkj0YEg+n+SnWFwMf2mTpRQcansMAAACBMweubcB2t39LiwR7qa94pAp77eoGQzoIaPCsBHmtyi7E2+z8nstXxR/741wyUhpHJkYNquw6BfbMMC5C0xTHozSqUmONkoDSjXc1KsXPN0nzAAAAFwZ8AQlXAAcLAQABIwMBAQVdABAAAAyAlgoBpG4kWgAA',
    )
    const tree = ['a: a kick, ', 'b: a snare ', 'c: the hat ', 'd: some pad'].map(
      (line) => line.slice(0, 3) + line.slice(3).repeat(375),
    )
    expect((await unpacked(archive)).tree).toEqual(tree)
  })

  it('is read when there is nothing in it', async () => {
    const nothing = { files: 0, bytes: 0, left: [], tree: [] }
    const empty = new Uint8Array(0)
    expect(await unpacked(archiveOf(empty, empty))).toEqual(nothing)
    expect(await unpacked(sevenZip([]))).toEqual(nothing)
  })

  it('gives files and folders with modes of our own', async () => {
    const unix = (mode: number) => mode * 2 ** 16 + 0x8000
    await unpacked(
      sevenZip([
        { name: 'kit', attributes: unix(0o040700) + 0x10 },
        { name: 'kit/a', content: 'a kick', attributes: unix(0o104777) },
      ]),
    )
    const modeOf = async (path: string) => (await lstat(join(into, path))).mode & 0o7777
    expect(await modeOf('kit')).toBe(0o755 & ~process.umask())
    expect(await modeOf('kit/a')).toBe(0o644 & ~process.umask())
  })

  it('gives a file that Windows alone says something of', async () => {
    // As a mode of Unix it would say that this is a device, but it does not say that it is one.
    const strange = { name: 'a', content: 'a kick', attributes: 0x2000_0020 }
    expect((await unpacked(sevenZip([strange]))).tree).toEqual(['a: a kick'])
  })

  it('can have long names, and any letters in them', async () => {
    const name = `${'a folder of some length/'.repeat(12)}größer 𝄞.wav`
    const { tree } = await unpacked(sevenZip([{ name, content: 'a kick' }]))
    expect(tree).toContain(`${name}: a kick`)
  })
})

describe('what is left out of a .7z archive', () => {
  const unix = (mode: number) => mode * 2 ** 16 + 0x8000

  it.each([
    ['an absolute path', { name: '/etc/passwd' }, 'its name is an absolute path'],
    ['a drive', { name: 'C:\\a.wav' }, 'its name begins with a drive letter'],
    ['a path that climbs', { name: 'kit\\..\\..\\a' }, 'its name leads out of its folder'],
    ['a symbolic link', { name: 'a', attributes: unix(0o120777) }, 'it is a symbolic link'],
    ['a link as Windows makes them', { name: 'a', attributes: 0x420 }, 'it is a symbolic link'],
    ['a device', { name: 'a', attributes: unix(0o060644) }, 'it is a device'],
    ['a pipe', { name: 'a', attributes: unix(0o010644) }, 'it is a pipe'],
    ['a socket', { name: 'a', attributes: unix(0o140644) }, 'it is a socket'],
    [
      'a pipe with nothing in it',
      { name: 'a', content: '', attributes: unix(0o010644) },
      'it is a pipe',
    ],
  ])('is %s, and what follows it comes out', async (_what, of, why) => {
    const entries = [
      { content: '/etc/passwd', ...of },
      { name: 'b', content: 'a kick' },
    ]
    const { files, left, tree } = await unpacked(sevenZip(entries, { way: LZMA2 }))
    expect(left).toEqual([`"${of.name}" was left out: ${why}.`])
    expect({ files, tree }).toEqual({ files: 1, tree: ['b: a kick'] })
    expect(await listing(around)).toHaveLength(3)
  })

  it('is a link alone: a file with the link in its path goes into a folder of that name', async () => {
    const outside = join(around, 'outside')
    await mkdir(outside)
    const link = { name: 'kit', content: outside, attributes: unix(0o120777) }
    const { tree } = await unpacked(sevenZip([link, { name: 'kit/a', content: 'a kick' }]))
    expect(tree).toEqual(['kit/', 'kit/a: a kick'])
    expect(await readdir(outside)).toEqual([])
  })
})

describe('a .7z archive that is refused', () => {
  // Two million zeros by 7-Zip 23.01 with -mx9 -mhc=off.
  const ZEROS = fromBase64(
    'N3q8ryccAATpc7AnaAEAAAAAAABSAAAAAAAAAKwtYaD+hH8BYF0AAG/9//+jt/9HPkgVcjlhUbiSKOajhgf57uQegtMvxTo8AUuxfsmKik0vow3Zf6bjjCMRU+BZGMV1iuJ3+LaUfwxqwN50SWTi6VxTsgTY90QMq18NbUbp5cN2iLeWV6y2TeFpHW/7S4gQbELLiD9cAI/QTq8mKJRxHz2PJOFwnqcjX+woy4XRlZiKfiqR8id19xnABphNmP3Yr9WQD8QlU/j1kTYxBaWw7m/BcE1HDNGREaqtYB26zrEnGFxZhulmUli+6XasWeTlWwUI+cfarfz7Uit0zR5bIEL53VM9+ClkCTuAyyps37U78MS9Ll+qDz5LZkKQEw7/EJP4cXhZ+AvN/5UoRg+p/Hze+5owLlbAj4Xzg4HAZcQlU/j1kTYxBaWw7m/BcE1HDNGREaqtYB26zrEnGFxZhulmUli+6XasWeTlWwUI+cfarfz7Uit0zR5bIEL53VM9+ARBAl4AAAABBAYAAQmBaAAHCwEAASEhARIM3oCEAAgKAUEdWkIAAAUBGQkAAAAAAAAAAAARDQB6AGUAcgBvAHMAAAAUCgEApc488kyL3QEVBgEAIICkgQAA',
  )

  it('holds more than there may be, and is found out before any of it is written', async () => {
    expect(ZEROS.length).toBeLessThan(1000)
    expect((await unpacked(ZEROS, { mostBytes: 2e6 })).bytes).toBe(2e6)
    await expect(unpacked(ZEROS)).rejects.toThrow(/^This archive holds more than 1,000,000 bytes/)
    expect(await readdir(into)).toEqual([])
  })

  it('holds more files than there may be', async () => {
    const many = Array.from({ length: 101 }, (_, i) => ({ name: `${i}`, content: '' }))
    await expect(unpacked(sevenZip(many))).rejects.toThrow('more than 100 files and folders')
  })

  it('asks for more memory than it is given, and not when it has less to look back on', async () => {
    const lookingBack = (byte: number) => ({ ...LZMA2, folder: [1, 0x21, 0x21, 1, byte] })
    expect((await unpacked(sevenZip(KIT, { way: lookingBack(40) }))).tree).toEqual(TREE)
    /** A gigabyte in one part, as its list says. */
    const gigabyte = (byte: number) => {
      const list = joinBytes(
        Uint8Array.of(1, 4),
        streams(0, 6, lookingBack(byte), [2 ** 30], [0]),
        Uint8Array.of(5, 1, 0, 0),
      )
      return unpacked(archiveOf(bytesOf('a kick'), list), { mostBytes: 2 ** 40 })
    }
    await expect(gigabyte(40)).rejects.toThrow(
      /^This archive asks for 1024 MB of memory .* 256 MB is the most/,
    )
    // This one looks back over 4 KB, and what is wrong with it is only that it is a text.
    await expect(gigabyte(0)).rejects.toThrow('a part of it is of no kind that there is')
  })

  it('was cut off, wherever that was', async () => {
    const whole = sevenZip(KIT, { way: LZMA2, listWay: LZMA2 })
    for (let length = 6; length < whole.length; length += 3) {
      await expect(unpacked(whole.subarray(0, length)), `at ${length}`).rejects.toThrow(
        'was cut off',
      )
    }
  })

  it('has one bit turned over, unless nothing is told by it', async () => {
    const whole = sevenZip(KIT, { way: DELTA_OVER_LZMA2 })
    const same: number[] = []
    for (let at = 6; at < whole.length; at += 1) {
      const turned = whole.slice()
      turned[at] ^= 1 << (at % 8)
      const out = await unpacked(turned).catch((error: Error) => error.message)
      if (typeof out === 'string') expect(out, `byte ${at}`).toMatch(/^This archive .*\.$/)
      else {
        expect(out.tree, `byte ${at}`).toEqual(TREE)
        same.push(at)
      }
    }
    // The second half of the version. All the rest is under one checksum or another.
    expect(same).toEqual([7])
  })

  it.each([
    ['a password', [1, 0x24, 6, 0xf1, 7, 1, 0], /^This archive is locked with a password/],
    ['PPMd', [1, 0x03, 3, 4, 1], /^This archive is packed with PPMd,/],
    ['bzip2', [1, 0x03, 4, 2, 2], /^This archive is packed with bzip2,/],
    ['Deflate64', [1, 0x03, 4, 1, 9], /^This archive is packed with Deflate64,/],
    [
      'a filter for programs',
      [1, 0x04, 3, 3, 1, 3],
      /^This archive is packed with a filter for programs,/,
    ],
    ['the newer name of one', [1, 0x01, 4], /^This archive is packed with a filter for programs,/],
    ['something else', [1, 0x02, 0x7f, 1], /^This archive is packed with method 7f01,/],
    [
      'two ways that each look back',
      [2, 0x21, 0x21, 1, 0, 0x21, 0x21, 1, 0, 0, 1],
      /^This archive is packed with two ways over each other,/,
    ],
    // The second can take in without end what the first gives, and give nothing itself.
    [
      'two ways of which one can swallow the other',
      [2, 0x03, 4, 1, 8, 0x21, 0x21, 1, 0, 0, 1],
      /^This archive is packed with two ways over each other,/,
    ],
  ])('is packed with %s', async (_what, folder, sentence) => {
    const way = { ...COPY, folder, steps: folder[0] }
    await expect(unpacked(sevenZip(KIT, { way }))).rejects.toThrow(sentence)
    await expect(unpacked(sevenZip(KIT, { listWay: way }))).rejects.toThrow(sentence)
  })
})
