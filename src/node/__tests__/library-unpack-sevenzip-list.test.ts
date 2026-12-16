// The list at the end of a .7z archive, written here byte by byte. Each of those
// below is right but for one place, or asks for more than any archive has in it.
// None may be believed, take up room for what it only claims, or hold the thread.

import { mkdtemp, readFile, readdir, rm, truncate, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { joinBytes, little } from '../../library/__tests__/fixtures/byte-writer'
import { unpack, type UnpackOptions } from '../library/unpack'
import { crc32 } from '../library/unpack/crc'

// --- A writer of lists ---------------------------------------------------------------------

const bytesOf = (text: string): Uint8Array => new TextEncoder().encode(text)
const u32 = (value: number): Uint8Array => little().u32(value).done()

/** A number in a list: one byte when it is small, else eight behind one that says so. */
const number = (value: number): Uint8Array =>
  value < 128 ? Uint8Array.of(value) : little().raw([0xff]).whole(value, 8).done()

/** The first 32 bytes: how far behind them the list is, how long it is, and its checksum. */
const front = (at: number, length: number, sum: number): Uint8Array => {
  const start = little().whole(at, 8).whole(length, 8).u32(sum).done()
  const mark = little().text('7z').raw([0xbc, 0xaf, 0x27, 0x1c, 0, 4])
  return joinBytes(mark.u32(crc32(start)).done(), start)
}

/** The first bytes, what is in the files, which is not packed here, and the list of them. */
const archiveOf = (content: Uint8Array, list: Uint8Array): Uint8Array =>
  joinBytes(front(content.length, list.length, crc32(list)), content, list)

/** The same where the list is said to be packed, in a way that leaves it as it is. */
const withPackedList = (
  list: Uint8Array,
  {
    content = new Uint8Array(0),
    size = list.length,
    sum = crc32(list),
  }: { content?: Uint8Array; size?: number; sum?: number } = {},
): Uint8Array =>
  archiveOf(
    joinBytes(content, list),
    Uint8Array.from([
      ...[23, 6, ...number(content.length), 1, 9, ...number(list.length), 0],
      ...[7, 11, 1, 0, 1, 1, 0, 12, ...number(size), 10, 1, ...u32(sum), 0, 0],
    ]),
  )

/** How parts are unpacked: here by one that gives 15 bytes, with one step that copies them. */
const ways = ({ steps = [1, 1, 0], sizes = [15], sums = [] as number[] } = {}): number[] => [
  ...[7, 11, 1, 0, ...steps, 12, ...sizes],
  ...[...sums, 0],
]

/** Names of one letter each. */
const names = (letters: string): number[] => [
  ...[17, 1 + 4 * letters.length, 0],
  ...bytesOf([...letters].map((letter) => `${letter}\0\0\0`).join('')),
]

const KICK = 'a kick'
const SNARE = ', a snare'
const sumOf = (text: string): Uint8Array => u32(crc32(bytesOf(text)))

/** A list of one part that is cut into two files, section by section. */
const RIGHT = {
  packed: [6, 0, 1, 9, 15, 0],
  ways: ways(),
  cuts: [8, 13, 2, 9, KICK.length, 10, 1, ...sumOf(KICK), ...sumOf(SNARE), 0],
  files: [5, 2],
  names: names('ab'),
}

/** An archive with that list, or with another section in place of one of those. */
const withList = (other: Partial<typeof RIGHT> = {}): Uint8Array => {
  const { packed, ways: how, cuts, files, names: called } = { ...RIGHT, ...other }
  const list = [1, 4, ...packed, ...how, ...cuts, 0, ...files, ...called, 0, 0]
  return archiveOf(bytesOf(KICK + SNARE), Uint8Array.from(list))
}

// --- Unpacking it --------------------------------------------------------------------------

let around: string
let count = 0

beforeEach(async () => {
  around = await mkdtemp(join(tmpdir(), 'live-mix-7z-list-'))
})

afterEach(() => rm(around, { recursive: true }))

/** Unpacks into a new folder, and answers with what is in each file then. */
async function unpacked(
  archive: Uint8Array,
  options: Partial<UnpackOptions> = {},
): Promise<string[]> {
  const into = join(around, `into ${(count += 1)}`)
  await writeFile(join(around, 'archive'), archive)
  const limits = { mostBytes: 1e6, mostFiles: 100 }
  await unpack(join(around, 'archive'), into, { ...limits, ...options })
  const found = (await readdir(into)).sort()
  return Promise.all(
    found.map(async (name) => `${name}: ${await readFile(join(into, name), 'utf8')}`),
  )
}

describe('the list of a .7z archive', () => {
  it('is read when nothing in it is wrong', async () => {
    expect(await unpacked(withList())).toEqual(['a: a kick', 'b: , a snare'])
  })

  it('can have the checksum of a file with the part that it is alone in', async () => {
    const all = KICK + SNARE
    // One of a part with two files is of neither.
    const ofBoth = withList({ ways: ways({ sums: [10, 1, ...sumOf(all)] }) })
    expect(await unpacked(ofBoth)).toEqual(['a: a kick', 'b: , a snare'])
    // How the part is cut can be said without a word on it, or not at all.
    for (const cuts of [[], [8, 0]]) {
      const summed = (text: string) =>
        withList({
          ways: ways({ sums: [10, 1, ...sumOf(text)] }),
          cuts,
          files: [5, 1],
          names: names('a'),
        })
      expect(await unpacked(summed(all))).toEqual([`a: ${all}`])
      await expect(unpacked(summed(KICK))).rejects.toThrow(
        'This archive is damaged: the checksum of a file in it does not fit it',
      )
    }
  })

  const HOW = 'its list does not say how it is packed'
  const HOW_LONG = 'its list does not say how long its'
  const OTHER_FILES = 'its list has other files than there are in it'
  const OUT_OF_PLACE = 'its list of files has a section where there can be none'
  it.each([
    [
      'the checksum of another file',
      { cuts: [8, 13, 2, 9, KICK.length, 10, 1, ...sumOf(KICK), ...sumOf(KICK), 0] },
      'the checksum of a file in it does not fit it',
    ],
    ['fewer files than there are', { files: [5, 1], names: names('a') }, OTHER_FILES],
    ['more files than there are', { files: [5, 3], names: names('abc') }, OTHER_FILES],
    ['fewer names than files', { names: names('a') }, 'its list does not have a name for each'],
    [
      'files that are longer than their part',
      { cuts: [8, 13, 2, 9, 16, 0] },
      'its files are longer than the part they are in',
    ],
    [
      'a part that is longer than what there is',
      { ways: ways({ sizes: [16] }) },
      'a part of it ends before it should',
    ],
    [
      'a part that lies behind the end',
      { packed: [6, 120, 1, 9, 15, 0] },
      'a part of it is not where it says',
    ],
    [
      'more packed parts than ways to unpack them',
      { packed: [6, 0, 2, 9, 15, 0, 0] },
      'its list has other parts than there are in it',
    ],
    [
      'a step that feeds itself',
      { ways: ways({ steps: [3, 1, 0, 1, 0, 1, 0, 0, 1, 1, 1], sizes: [15, 15, 15] }) },
      HOW,
    ],
    [
      'a step that is in no row with the other',
      { ways: ways({ steps: [2, 1, 0, 1, 0, 1, 1], sizes: [15, 15] }) },
      HOW,
    ],
    [
      'a step that feeds one that is not there',
      { ways: ways({ steps: [2, 1, 0, 1, 0, 2, 0], sizes: [15, 15] }) },
      HOW,
    ],
    [
      'a step that is fed by one that is not there',
      { ways: ways({ steps: [2, 1, 0, 1, 0, 0, 2], sizes: [15, 15] }) },
      HOW,
    ],
    ['a part with no step', { ways: ways({ steps: [0], sizes: [] }) }, HOW],
    ['a step with no name', { ways: ways({ steps: [1, 0] }) }, HOW],
    ['a step with two ways in', { ways: ways({ steps: [1, 0x11, 0, 2, 1, 0, 1] }) }, HOW],
    [
      'a step with more settings than it takes',
      { ways: ways({ steps: [1, 0x21, 0x21, 2, 0, 0] }) },
      HOW,
    ],
    ['no ways to unpack it where they should be', { ways: [7, 12] }, HOW],
    ['no sizes behind the ways', { ways: [7, 11, 1, 0, 1, 1, 0, 10, 15] }, `${HOW_LONG} parts are`],
    [
      'something else behind the ways',
      { ways: [...RIGHT.ways.slice(0, -1), 3] },
      'its list has other parts than there are in it',
    ],
    [
      'something else behind what is packed',
      { packed: [...RIGHT.packed.slice(0, -1), 3] },
      `${HOW_LONG} parts are`,
    ],
    ['two files in a part and no sizes', { cuts: [8, 13, 2, 0] }, `${HOW_LONG} files are`],
    [
      'something else behind the sizes of files',
      { cuts: [8, 13, 2, 9, KICK.length, 3] },
      `${HOW_LONG} files are`,
    ],
    ['a section that comes again', { cuts: [...RIGHT.cuts, ...RIGHT.cuts] }, OUT_OF_PLACE],
    ['a section in place of the files', { files: [3] }, OUT_OF_PLACE],
  ])('is refused with %s', async (_what, wrong, why) => {
    await expect(unpacked(withList(wrong))).rejects.toThrow(`This archive is damaged: ${why}`)
  })

  it('is refused with a section in place of its parts, even when it has no files', async () => {
    const archive = archiveOf(new Uint8Array(0), Uint8Array.of(1, 4, 3, 0))
    await expect(unpacked(archive)).rejects.toThrow(`This archive is damaged: ${OUT_OF_PLACE}`)
  })

  it.each([
    ['begins as none does', [2, 0], 'its list of files does not begin as one does'],
    ['is packed, but nowhere', [23, 0], 'its list of files is not in one part'],
  ])('is refused when it %s', async (_what, list, why) => {
    const archive = archiveOf(new Uint8Array(0), Uint8Array.from(list))
    await expect(unpacked(archive)).rejects.toThrow(`This archive is damaged: ${why}`)
  })

  it('is refused when its parts have more files together than there may be', async () => {
    const list = [1, 4, 6, 0, 2, 9, 15, 0, 0, 7, 11, 2, 0, 1, 1, 0, 1, 1, 0, 12, 15, 0, 0]
    const archive = archiveOf(bytesOf(KICK + SNARE), Uint8Array.from([...list, 8, 13, 60, 60]))
    await expect(unpacked(archive)).rejects.toThrow('more than 100 files and folders')
  })

  it('is refused when a part of it is said to be in another place', async () => {
    await expect(unpacked(withList({ names: [17, 1, 1] }))).rejects.toThrow(
      /^This archive is packed with a list in several places,/,
    )
  })

  it('is held against its own checksum where it is packed', async () => {
    const list = Uint8Array.of(1, 0)
    expect(await unpacked(withPackedList(list))).toEqual([])
    await expect(unpacked(withPackedList(list, { sum: 1 }))).rejects.toThrow(
      'This archive is damaged: the checksum',
    )
  })

  it('is refused when it is at a place that no file has', async () => {
    await expect(unpacked(front(2 ** 60, 10, 0))).rejects.toThrow('was cut off')
  })

  it('is refused when it is longer than any, packed or not', async () => {
    const tooLong = 'This archive is damaged: its list of files is longer than any list'
    const packed = withPackedList(Uint8Array.of(1, 0), { size: 2 ** 40 })
    await expect(unpacked(packed)).rejects.toThrow(tooLong)
    // A file with room for such a list, and nothing in it but its first lines.
    const path = join(around, 'long')
    await writeFile(path, front(0, 2 ** 26 + 1, 0))
    await truncate(path, 32 + 2 ** 26 + 1)
    const run = unpack(path, join(around, 'into'), { mostBytes: 1e6, mostFiles: 100 })
    await expect(run).rejects.toThrow(tooLong)
  })

  // Each of these is all there is of a list. What its numbers ask for has no room in any memory.
  const huge = number(2 ** 45)
  it.each([
    ['packed parts', [1, 4, 6, 0, ...huge, 9]],
    ['ways to unpack them', [1, 4, 6, 0, 1, 9, 5, 0, 7, 11, ...huge, 0]],
    ['steps in one way', [1, 4, 6, 0, 1, 9, 5, 0, 7, 11, 1, 0, ...huge]],
    ['inputs of one step', [1, 4, 6, 0, 1, 9, 5, 0, 7, 11, 1, 0, 1, 0x11, 0, ...huge, ...huge]],
    ['settings of one step', [1, 4, 6, 0, 1, 9, 5, 0, 7, 11, 1, 0, 1, 0x21, 0x21, ...huge]],
    ['files in one part', [1, 4, 6, 0, 1, 9, 5, 0, ...ways({ sizes: [5] }), 8, 13, ...huge, 9]],
    ['files', [1, 5, ...huge]],
    ['bytes of something about them', [1, 5, 1, 17, ...huge]],
  ])('is refused when it says that there are billions of %s', async (_what, list) => {
    const archive = archiveOf(bytesOf(KICK), Uint8Array.from(list))
    await expect(unpacked(archive)).rejects.toThrow(/^This archive .*\.$/)
  })
})

describe('a long list of a .7z archive', () => {
  // A clock on which ten milliseconds go by from one look to the next.
  beforeEach(() => {
    let now = 0
    vi.spyOn(performance, 'now').mockImplementation(() => (now += 10))
  })
  afterEach(() => vi.restoreAllMocks())

  /**
   * How often other work gets its turn after something was read of the archive
   * and until the next was, for each time. Each of these is read in two or three
   * pieces: how its list is packed, the list, and what is in the files.
   */
  async function turnsOfOthers(archive: Uint8Array): Promise<number[]> {
    let turns = 0
    let isOver = false
    const turn = (): void => {
      turns += 1
      if (!isOver) setImmediate(turn)
    }
    const whenTold: number[] = []
    const onProgress = () => {
      if (whenTold.push(turns) === 1) setImmediate(turn)
    }
    await unpacked(archive, { mostFiles: 2000, onProgress })
    isOver = true
    return whenTold.slice(1).map((told, i) => told - whenTold[i])
  }

  /** Two thousand times the same. */
  const each = (...bytes: readonly number[]): Uint8Array =>
    Uint8Array.from({ length: 2000 * bytes.length }, (_, i) => bytes[i % bytes.length])
  const many = number(2000)

  it('lets other work go first while it is read', async () => {
    // Two thousand parts with no file in any of them.
    const list = joinBytes(
      Uint8Array.from([1, 4, 6, 0, ...many, 9]),
      each(0),
      Uint8Array.from([0, 7, 11, ...many, 0]),
      each(1, 1, 0),
      Uint8Array.of(12),
      each(0),
      Uint8Array.of(0, 8, 13),
      each(0),
      Uint8Array.of(0, 0, 5, 0, 0, 0),
    )
    const [whileRead] = await turnsOfOthers(withPackedList(list))
    expect(whileRead).toBeGreaterThanOrEqual(5 * 2000)
  })

  it('lets other work go first while what is of no use in it is passed over', async () => {
    const list = joinBytes(
      Uint8Array.of(1, 2),
      each(25, 0),
      Uint8Array.of(0, 5, 0),
      each(25, 0),
      Uint8Array.of(0, 0),
    )
    const [whileRead] = await turnsOfOthers(withPackedList(list))
    expect(whileRead).toBeGreaterThanOrEqual(2 * 2000)
  })

  it('lets other work go first while all that it names is left out', async () => {
    const list = joinBytes(
      Uint8Array.from([1, 4, 6, 0, 1, 9, ...many, 0, ...ways({ sizes: [...many] })]),
      Uint8Array.from([8, 13, ...many, 9]),
      each(1).subarray(1),
      Uint8Array.from([0, 0, 5, ...many, 17, ...number(1 + 4 * 2000), 0]),
      each(0x61, 0, 0, 0),
      // Each is a link.
      Uint8Array.from([21, ...number(2 + 4 * 2000), 1, 0]),
      each(0, 4, 0, 0),
      Uint8Array.of(0, 0),
    )
    const [, whileLeftOut] = await turnsOfOthers(withPackedList(list, { content: each(1) }))
    expect(whileLeftOut).toBeGreaterThanOrEqual(2000)
  })
})
