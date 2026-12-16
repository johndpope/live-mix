// Zip archives, written here field by field so that each can be wrong in one
// place: both ways to pack, the numbers of archives over four gigabytes, what is
// left out, and how a damaged, a cut-off and a hostile one end.

import { lstat, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { deflateRawSync } from 'node:zlib'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { joinBytes, little } from '../../library/__tests__/fixtures/byte-writer'
import { unpack, type UnpackOptions } from '../library/unpack'
import { crc32 } from '../library/unpack/crc'

// --- A writer of zip archives --------------------------------------------------------------

interface Entry {
  readonly name: string | Uint8Array
  readonly content?: string | Uint8Array
  /** 0 is as it is and 8 is deflated. The content is deflated for any other too. */
  readonly method?: number
  readonly flags?: number
  /** The mode that Unix gives it. */
  readonly mode?: number
  /** What the list says where that is not true. */
  readonly size?: number
  readonly crc?: number
  /** Its name in front of its content, where that is another than in the list. */
  readonly nameThere?: string
  /** Whether its numbers are where those go that have no room in their fields. */
  readonly long?: boolean
}

const bytesOf = (text: string | Uint8Array): Uint8Array =>
  typeof text === 'string' ? new TextEncoder().encode(text) : text

const FULL = 2 ** 32 - 1

/** The entries, then the list of them, then where it is. */
function zip(entries: readonly Entry[], { comment = '', long = false } = {}): Uint8Array {
  const parts: Uint8Array[] = []
  const list: Uint8Array[] = []
  let at = 0
  for (const entry of entries) {
    const { method = 8, flags = 0, mode = 0o100644 } = entry
    const name = bytesOf(entry.name)
    const nameThere = bytesOf(entry.nameThere ?? entry.name)
    const content = bytesOf(entry.content ?? '')
    const packed = method === 0 ? content : Uint8Array.from(deflateRawSync(content))
    const size = entry.size ?? content.length
    const crc = entry.crc ?? crc32(content)
    // Written as a program does that does not know yet how long the content is: that comes behind it.
    parts.push(
      little()
        .text('PK\x03\x04')
        .u16(20)
        .u16(flags | 8)
        .u16(method)
        .u32(0)
        .zeros(12)
        .u16(nameThere.length)
        .u16(5)
        .done(),
      nameThere,
      little().text('zz').u16(1).raw([7]).done(),
      packed,
      little().text('PK\x07\x08').u32(crc).u32(packed.length).u32(size).done(),
    )
    const numbers = little()
      .u16(1)
      .u16(24)
      .whole(size, 8)
      .whole(packed.length, 8)
      .whole(at, 8)
      .done()
    const extra = entry.long
      ? joinBytes(little().text('zz').u16(1).raw([7]).done(), numbers)
      : new Uint8Array(0)
    const inField = (value: number): number => (entry.long ? FULL : value)
    list.push(
      little()
        .text('PK\x01\x02')
        .u16(0x314)
        .u16(20)
        .u16(flags | 8)
        .u16(method)
        .u32(0)
        .u32(crc)
        .u32(inField(packed.length))
        .u32(inField(size))
        .u16(name.length)
        .u16(extra.length)
        .u16(4)
        .zeros(4)
        .u32(mode * 2 ** 16)
        .u32(inField(at))
        .done(),
      name,
      extra,
      bytesOf('note'),
    )
    at = parts.reduce((sum, part) => sum + part.length, 0)
  }
  const size = list.reduce((sum, part) => sum + part.length, 0)
  const end = little()
    .text('PK\x06\x06')
    .whole(44, 8)
    .zeros(12)
    .whole(entries.length, 8)
    .whole(entries.length, 8)
    .whole(size, 8)
    .whole(at, 8)
    .text('PK\x06\x07')
    .u32(0)
    .whole(at + size, 8)
    .u32(1)
    .done()
  const [count, sizeSaid, atSaid] = long ? [0xffff, FULL, FULL] : [entries.length, size, at]
  return joinBytes(
    ...parts,
    ...list,
    long ? end : new Uint8Array(0),
    little()
      .text('PK\x05\x06')
      .zeros(4)
      .u16(count)
      .u16(count)
      .u32(sizeSaid)
      .u32(atSaid)
      .u16(comment.length)
      .text(comment)
      .done(),
  )
}

/** Where the list of an archive begins, which its end says. */
const listAt = (archive: Uint8Array): number =>
  new DataView(archive.buffer, archive.length - 22).getUint32(16, true)

// --- Unpacking it --------------------------------------------------------------------------

let around: string
let into: string
let count = 0

beforeEach(async () => {
  around = await mkdtemp(join(tmpdir(), 'live-mix-zip-'))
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

const KICK = 'a kick, '.repeat(30)
const TWO: readonly Entry[] = [
  { name: 'kit/kick.wav', content: KICK },
  { name: 'kit/snare.wav', content: 'a snare', method: 0 },
]
const TREE = ['kit/', `kit/kick.wav: ${KICK}`, 'kit/snare.wav: a snare']

describe('a zip archive', () => {
  it('gives its folders and files, deflated or as they are', async () => {
    const empty = { name: 'nothing', method: 0 }
    const { files, bytes, left, tree } = await unpacked(zip([{ name: 'loops/' }, ...TWO, empty]))
    expect({ files, bytes, left }).toEqual({ files: 3, bytes: 247, left: [] })
    expect(tree).toEqual([...TREE, 'loops/', 'nothing: '])
  })

  it('is read when its numbers are where those over four gigabytes go', async () => {
    const entries = TWO.map((entry) => ({ ...entry, long: true }))
    expect((await unpacked(zip(entries, { long: true }))).tree).toEqual(TREE)
    expect((await unpacked(zip(TWO, { long: true }))).tree).toEqual(TREE)
    expect((await unpacked(zip(entries))).tree).toEqual(TREE)
  })

  it('is read with a note behind it, even one that looks like an end', async () => {
    const comment = `PK\x05\x06${' of somebody who knows how archives end'}`
    expect((await unpacked(zip(TWO, { comment }))).tree).toEqual(TREE)
    // All of the end that an archive with nothing in it has, and then some words.
    const emptyOne = `PK\x05\x06${'\0'.repeat(18)} is how an empty one ends`
    expect((await unpacked(zip(TWO, { comment: emptyOne }))).tree).toEqual(TREE)
  })

  it('is read when something follows its end, as a line break that a server adds', async () => {
    expect((await unpacked(joinBytes(zip(TWO), bytesOf('\r\n')))).tree).toEqual(TREE)
    expect((await unpacked(joinBytes(zip([]), new Uint8Array(512)))).tree).toEqual([])
    // Its own end is the last one, also where another archive is in it as it is.
    const within = { name: 'more.zip', content: zip([]), method: 0 }
    const { tree } = await unpacked(joinBytes(zip([within, ...TWO]), bytesOf('\r\n')))
    expect(tree).toEqual([...TREE, expect.stringMatching(/^more\.zip: PK/)])
  })

  it('is read when it has more files than its end has room to count', async () => {
    // 65,537 times the same link, of which the end counts one.
    const one = zip([{ name: 'a', mode: 0o120777 }])
    const listed = one.subarray(listAt(one), -22)
    const list = new Uint8Array(65_537 * listed.length)
    for (let at = 0; at < list.length; at += listed.length) list.set(listed, at)
    const end = one.slice(-22)
    new DataView(end.buffer).setUint32(12, list.length, true)
    const archive = joinBytes(one.subarray(0, listAt(one)), list, end)
    expect((await unpacked(archive, { mostFiles: 1e5 })).left).toHaveLength(65_537)
  })

  it('is read when there is nothing in it', async () => {
    expect(await unpacked(zip([]))).toEqual({ files: 0, bytes: 0, left: [], tree: [] })
  })

  it('can be called off when all of it was read and a file in it is still being unpacked', async () => {
    const stop = new AbortController()
    const reason = new Error('called off')
    const onProgress = (done: number) => {
      if (done > 0.5) setImmediate(() => stop.abort(reason))
    }
    const archive = zip([{ name: 'a', content: new Uint8Array(1e7) }])
    expect(archive.length).toBeLessThan(2 ** 16)
    const run = { mostBytes: 2e7, signal: stop.signal, onProgress }
    await expect(unpacked(archive, run)).rejects.toBe(reason)
  })

  it('gives files with a mode of our own', async () => {
    await unpacked(
      zip([
        { name: 'a', mode: 0o104777 },
        { name: 'b', mode: 0o100000 },
      ]),
    )
    for (const name of ['a', 'b']) {
      expect((await lstat(join(into, name))).mode & 0o7777).toBe(0o644 & ~process.umask())
    }
  })
})

describe('a name in a zip archive', () => {
  it('can be long, and can have the separators of another system', async () => {
    const folder = 'a folder of some length'
    const long = `${`${folder}/`.repeat(12)}kick.wav`
    const { tree } = await unpacked(
      zip([{ name: long, content: 'a kick' }, { name: 'kit\\' }, { name: 'kit\\a', content: 'b' }]),
    )
    expect(tree).toContain(`${long}: a kick`)
    expect(tree.filter((line) => !line.startsWith(folder))).toEqual(['kit/', 'kit/a: b'])
  })

  it('can have any letters, in UTF-8 and in the code page of the first zip programs', async () => {
    const older = Uint8Array.from([...'gr??er.wav'].map((letter) => letter.charCodeAt(0)))
    older.set([0x94, 0xe1], 2)
    const { tree } = await unpacked(
      zip([
        { name: 'größer ♯.wav', content: 'a kick', flags: 0x800 },
        { name: 'kürzer.wav', content: 'a snare' },
        { name: older, content: 'a hat' },
      ]),
    )
    expect(tree).toEqual(['größer ♯.wav: a kick', 'größer.wav: a hat', 'kürzer.wav: a snare'])
  })
})

describe('what is left out of a zip archive', () => {
  it.each([
    ['an absolute path', '/etc/passwd', 0o100644, 'its name is an absolute path'],
    ['a drive', 'C:\\a.wav', 0o100644, 'its name begins with a drive letter'],
    ['a path that climbs', 'kit/../../a.wav', 0o100644, 'its name leads out of its folder'],
    ['a name with a null byte', 'a\0.wav', 0o100644, 'its name holds a byte that no name can have'],
    ['a symbolic link', 'a', 0o120777, 'it is a symbolic link'],
    ['a device that gives letters', 'a', 0o020644, 'it is a device'],
    ['a device that gives blocks', 'a', 0o060644, 'it is a device'],
    ['a pipe', 'a', 0o010644, 'it is a pipe'],
    ['a socket', 'a', 0o140644, 'it is a socket'],
  ])('is %s, and what follows it comes out', async (_what, name, mode, why) => {
    const entries = [
      { name, mode, content: '/etc/passwd' },
      { name: 'b', content: 'a kick' },
    ]
    const { files, left, tree } = await unpacked(zip(entries))
    expect(left).toEqual([`"${name.replace('\0', ' ')}" was left out: ${why}.`])
    expect({ files, tree }).toEqual({ files: 1, tree: ['b: a kick'] })
    expect(await listing(around)).toHaveLength(3)
  })

  it('is a link alone: a file with the link in its path goes into a folder of that name', async () => {
    const outside = join(around, 'outside')
    await mkdir(outside)
    const link = { name: 'kit', mode: 0o120777, content: outside }
    expect((await unpacked(zip([link, ...TWO]))).tree).toEqual(TREE)
    expect(await readdir(outside)).toEqual([])
  })
})

describe('a zip archive that is refused', () => {
  it('holds more than there may be, and is found out as it is written', async () => {
    const bomb = zip([{ name: 'a', content: '\0'.repeat(2e6), size: 100 }])
    expect(bomb.length).toBeLessThan(3000)
    await expect(unpacked(bomb)).rejects.toThrow('a file in it is not as long as it says')
    expect((await lstat(join(into, 'a'))).size).toBeLessThanOrEqual(100)
    const honest = zip([{ name: 'a', content: '\0'.repeat(2e6) }])
    await expect(unpacked(honest)).rejects.toThrow(/^This archive holds more than 1,000,000 bytes/)
    expect((await lstat(join(into, 'a'))).size).toBeLessThanOrEqual(1e6)
  })

  it('holds more files than there may be', async () => {
    const many = Array.from({ length: 101 }, (_, i) => ({ name: `${i}` }))
    await expect(unpacked(zip(many))).rejects.toThrow('more than 100 files and folders')
  })

  it('has files that lie over each other, which can be made to unpack to any length', async () => {
    const inner = zip([{ name: 'b', content: 'a kick'.repeat(800), method: 0 }])
    // What is in the first file is the second, with all that stands before and behind it.
    const outer = zip([{ name: 'a', content: inner.subarray(0, listAt(inner)), method: 0 }])
    const second = inner.slice(listAt(inner), -22)
    new DataView(second.buffer).setUint32(42, 30 + 1 + 5, true)
    const size = 2 * second.length
    const end = little()
      .text('PK\x05\x06')
      .zeros(4)
      .u16(2)
      .u16(2)
      .u32(size)
      .u32(listAt(outer))
      .u16(0)
    await expect(unpacked(joinBytes(outer.subarray(0, -22), second, end.done()))).rejects.toThrow(
      'This archive is damaged: its parts lie over each other',
    )
  })

  // One file each, so that there are few places to try.
  const SMALL = zip([{ name: 'a', content: 'a kick, a kick' }])
  const SMALL_AND_LONG = zip([{ name: 'b', content: 'a snare', method: 0, long: true }], {
    long: true,
  })

  it('was cut off, wherever that was', async () => {
    for (let length = 4; length < SMALL.length; length += 1) {
      await expect(unpacked(SMALL.subarray(0, length)), `at ${length}`).rejects.toThrow(
        'was cut off',
      )
    }
    const noted = zip([{ name: 'a' }], { comment: 'a note' })
    await expect(unpacked(noted.subarray(0, -1))).rejects.toThrow('was cut off')
  })

  it.each([
    ['short', SMALL, 'a: a kick, a kick'],
    ['long', SMALL_AND_LONG, 'b: a snare'],
  ])(
    'has one bit turned over where its numbers are %s, unless nothing is told by it',
    async (_how, whole, line) => {
      let same = 0
      for (let at = 4; at < whole.length; at += 1) {
        const turned = whole.slice()
        turned[at] ^= 1 << (at % 8)
        const out = await unpacked(turned).catch((error: Error) => error.message)
        if (typeof out === 'string') expect(out, `byte ${at}`).toMatch(/^This archive .*\.$/)
        else {
          expect(out.tree, `byte ${at}`).toEqual([line])
          same += 1
        }
      }
      // Times, versions, notes, and what is said in front of a file and again in the list.
      expect(same).toBeLessThan(whole.length * 0.6)
    },
  )

  it.each([
    ['a checksum of another file', { crc: 1 }, 'the checksum of a file in it does not fit it'],
    ['a file that is longer than it says', { size: 5 }, 'a file in it is not as long as it says'],
    [
      'a file that is shorter than it says',
      { size: 500 },
      'a file in it is not as long as it says',
    ],
    [
      'a file that is too long for the field that says so, and no other field',
      { size: FULL },
      'it does not say how long a file in it is',
    ],
    [
      'another name in its list than in front of the file',
      { nameThere: 'c' },
      'its list of files does not fit the files in it',
    ],
  ])('has %s', async (_what, wrong, why) => {
    const archive = zip([{ name: 'b' }, { name: 'a', content: KICK, ...wrong }])
    await expect(unpacked(archive)).rejects.toThrow(`This archive is damaged: ${why}`)
  })

  it('has its long end somewhere else than it says, where zeros would stand for nothing in it', async () => {
    const archive = zip([{ name: 'a', content: '\0'.repeat(60), method: 0 }], { long: true })
    // The zeros lie behind what stands in front of the file: 30 bytes, its name and five more.
    new DataView(archive.buffer, archive.length - 22 - 20).setBigUint64(8, 36n, true)
    await expect(unpacked(archive)).rejects.toThrow(
      'This archive is damaged: its end is not where it says',
    )
  })

  it('has something else where its list should be', async () => {
    const archive = zip(TWO)
    archive[listAt(archive)] += 1
    await expect(unpacked(archive)).rejects.toThrow('This archive is damaged: its list of files is')
  })

  it('has fewer files in its list than it says', async () => {
    const archive = zip([TWO[1], TWO[1]])
    const size = new DataView(archive.buffer, archive.length - 22 + 12)
    size.setUint32(0, size.getUint32(0, true) / 2, true)
    await expect(unpacked(archive)).rejects.toThrow(
      'This archive is damaged: its list of files is not as long as it says',
    )
  })

  it.each([
    ['a file with a password', { flags: 1 }, /^This archive is locked with a password/],
    ['a file that is packed in another way', { method: 12 }, /^This archive is packed with bzip2,/],
    [
      'one that is packed in a way with no name',
      { method: 77 },
      /^This archive is packed with method 77,/,
    ],
  ])('has %s', async (_what, other, sentence) => {
    await expect(unpacked(zip([{ name: 'a', content: KICK, ...other }]))).rejects.toThrow(sentence)
  })
})
