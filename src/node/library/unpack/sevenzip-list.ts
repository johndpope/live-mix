// Reads the list that a .7z archive has at its end: where its parts lie, by
// which steps each is unpacked, how it is cut into files, and what those are
// called.
//
// Every number in it is a stranger's word. None makes room for anything before
// it was held against a limit or against what is left of the list itself. And a
// section that comes again makes no work again: a small archive can have a list
// with millions of them, each of which asks for something for every file.

import { asText, Header, whole } from './bytes'
import { damaged, locked, notRead } from './error'
import { type ArchiveFile } from './file'
import { type Place } from './place'

/** Where what is packed begins to be counted from: behind the first lines of the archive. */
export const START = 32

// What the list calls its sections.
const END = 0
const LIST = 1
const REMARKS = 2
const PARTS = 4
const FILES = 5
const PACKED = 6
const WAYS = 7
const CUTS = 8
const SIZES = 9
const SUMS = 10
const WAY = 11
const STEP_SIZES = 12
const COUNTS = 13
const ARE_EMPTY = 14
const ARE_FILES = 15
const NAMES = 17
const ATTRIBUTES = 21
/** What a list begins with that is packed itself. */
export const PACKED_LIST = 23

/** One step of unpacking. */
export interface Step {
  readonly way: 'copy' | 'deflate' | 'delta' | 'LZMA' | 'LZMA2'
  readonly settings: Uint8Array
  /** How long what comes out of it is. */
  readonly size: number
}

/** Where something packed lies. */
interface Packed {
  readonly at: number
  readonly packed: number
}

/** A part of the archive that is unpacked as one. */
export interface Part extends Packed {
  readonly steps: readonly Step[]
  readonly size: number
  readonly sum?: number
}

/** What is in a file, which lies in its part behind that of the file before. */
export interface Content {
  readonly part: Part
  readonly size: number
  readonly sum?: number
}

/** A file or a folder. */
export interface Listed {
  readonly name: string
  readonly attributes: number
  readonly isFolder: boolean
  /** A folder has none, and neither has a file with nothing in it. */
  readonly content?: Content
}

/** The ways by their numbers, with the length of the settings of each. */
const STEPS: Readonly<Record<string, readonly [way: Step['way'], settings: number] | undefined>> = {
  '00': ['copy', 0],
  '03': ['delta', 1],
  '21': ['LZMA2', 1],
  '030101': ['LZMA', 5],
  '040108': ['deflate', 0],
}
const OTHER_WAYS: Readonly<Record<string, string | undefined>> = {
  '030401': 'PPMd',
  '040109': 'Deflate64',
  '040202': 'bzip2',
  '04f71101': 'Zstandard',
  '04f71102': 'Brotli',
  '04f71104': 'LZ4',
}
const FOR_PROGRAMS = /^(0[4-9ab]|0303.*)$/
const PASSWORD = '06f10701'
const READ_HERE = 'LZMA, LZMA2, deflate, delta and what is not packed at all'
const OUT_OF_PLACE = 'its list of files has a section where there can be none'
/** The most steps that a part has. One that sound goes through has two. */
const MOST_STEPS = 4

/** A list with where the reading of it is, and what keeps that within bounds. */
export class List extends Header {
  constructor(
    bytes: Uint8Array,
    private readonly place: Place,
    private readonly archive: ArchiveFile,
  ) {
    super(bytes)
  }

  /** A number whose first byte says by its highest bits how many more bytes it has. */
  number(): number {
    const first = this.byte()
    let value = 0
    let scale = 1
    for (let bit = 0x80; bit > 0; bit >>= 1) {
      if ((first & bit) === 0) return value + (first & (bit - 1)) * scale
      value += this.byte() * scale
      scale *= 256
    }
    return value
  }

  /** How many of something come after `before` others. No archive has more parts than files. */
  count(before = 0): number {
    const count = this.number()
    this.place.refuseMoreThan(before + count)
    return count
  }

  /** Makes something for each of `count`, and lets other work go first now and then. */
  async times<T>(count: number, make: (i: number) => T): Promise<T[]> {
    const all: T[] = []
    for (let i = 0; i < count; i += 1) {
      await this.archive.pause()
      all.push(make(i))
    }
    return all
  }

  /** Yes or no for each of `count`, the first in the highest bit. */
  bits(count: number): Promise<boolean[]> {
    const bytes = this.take(Math.ceil(count / 8))
    return this.times(count, (i) => ((bytes[i >> 3] << (i & 7)) & 0x80) !== 0)
  }

  /** The same where one byte says that it is yes for all. */
  which(count: number): Promise<boolean[]> {
    return this.byte() === 0 ? this.bits(count) : this.times(count, () => true)
  }

  /** Numbers of four bytes for those of `count` that have one. */
  async sums(count: number): Promise<(number | undefined)[]> {
    const which = await this.which(count)
    return this.times(count, (i) => (which[i] ? whole(this.take(4), 0, 4) : undefined))
  }

  /** What kind of section comes next, where any number can. Other work goes first now and then. */
  async next(): Promise<number> {
    await this.archive.pause()
    return this.byte()
  }

  /** A section that says itself how long it is. */
  section(): List {
    return new List(this.take(this.number()), this.place, this.archive)
  }

  /** A name for each of `count`. */
  names(count: number): string[] {
    this.refuseElsewhere()
    // Each has a null behind it, so there is one more piece than names.
    const names = asText(this.take(this.left), 'utf16le').split('\0', count + 2)
    if (names.length !== count + 1) throw damaged('its list does not have a name for each file')
    return names
  }

  /** What Windows says of each of `count` that it says something of. */
  async attributes(count: number): Promise<number[]> {
    const which = await this.which(count)
    this.refuseElsewhere()
    return this.times(count, (i) => (which[i] ? whole(this.take(4), 0, 4) : 0))
  }

  /** What comes next can be said to lie in a part of the archive, which no program makes use of. */
  refuseElsewhere(): void {
    if (this.byte() !== 0) throw notRead('a list in several places', 'a list in one piece')
  }
}

/** Reads a list that is packed no more. */
export async function readList(list: List): Promise<Listed[]> {
  if (list.byte() !== LIST) throw damaged('its list of files does not begin as one does')
  let section = list.byte()
  if (section === REMARKS) {
    while ((await list.next()) !== END) list.section()
    section = list.byte()
  }
  let contents: Content[] = []
  if (section === PARTS) {
    contents = await readParts(list)
    section = list.byte()
  }
  if (section !== FILES && section !== END) throw damaged(OUT_OF_PLACE)
  const files = section === FILES ? await readFiles(list) : []
  let next = 0
  const listed = await list.times(files.length, (i): Listed => {
    const { isEmpty, ...file } = files[i]
    return isEmpty ? file : { ...file, content: contents[next++] }
  })
  if (next !== contents.length) throw damaged('its list has other files than there are in it')
  return listed
}

/** Reads where a list is that is packed itself, from behind the mark that it begins with. */
export async function readPackedList(list: List): Promise<Part> {
  const contents = await readParts(list)
  if (contents.length !== 1) throw damaged('its list of files is not in one part')
  const [{ part, sum }] = contents
  return { ...part, sum }
}

// --- The parts -----------------------------------------------------------------------------

/** Reads the parts, and answers with what is in them, file by file. */
async function readParts(list: List): Promise<Content[]> {
  let packed: Packed[] = []
  let parts: Part[] = []
  let contents: Content[] | undefined
  let section = list.byte()
  if (section === PACKED) {
    packed = await readPacked(list)
    section = list.byte()
  }
  if (section === WAYS) {
    parts = await readWays(list, packed)
    section = list.byte()
  }
  if (section === CUTS) {
    contents = await readCuts(list, parts)
    section = list.byte()
  }
  if (section !== END) throw damaged(OUT_OF_PLACE)
  // Where nothing is said of it, there is one file in each part.
  return contents ?? parts.map((part) => ({ part, size: part.size, sum: part.sum }))
}

async function readPacked(list: List): Promise<Packed[]> {
  let at = START + list.number()
  const count = list.count()
  let sizes: number[] = []
  let section = list.byte()
  if (section === SIZES) {
    sizes = await list.times(count, () => list.number())
    section = list.byte()
  }
  if (section === SUMS) {
    await list.sums(count)
    section = list.byte()
  }
  if (section !== END) throw damaged('its list does not say how long its parts are')
  return sizes.map((size) => {
    at += size
    return { at: at - size, packed: size }
  })
}

async function readWays(list: List, packed: readonly Packed[]): Promise<Part[]> {
  if (list.byte() !== WAY) throw damaged('its list does not say how it is packed')
  const count = list.count()
  list.refuseElsewhere()
  const ways = await list.times(count, () => readWay(list))
  if (list.byte() !== STEP_SIZES) throw damaged('its list does not say how long its parts are')
  const sizes = await list.times(count, (i) => ways[i].map(() => list.number()))
  let sums: (number | undefined)[] = []
  let section = list.byte()
  if (section === SUMS) {
    sums = await list.sums(count)
    section = list.byte()
  }
  if (section !== END || packed.length !== count) {
    throw damaged('its list has other parts than there are in it')
  }
  return list.times(count, (i) => {
    const steps = inOrder(ways[i], sizes[i])
    return { ...packed[i], steps, size: steps[steps.length - 1].size, sum: sums[i] }
  })
}

/** A step as it stands in the list. */
interface Unordered extends Omit<Step, 'size'> {
  /** The place in the list of the step that comes before it. The first has none. */
  before?: number
}

/** Reads the steps of one part, which can stand in any order. */
function readWay(list: List): Unordered[] {
  const count = list.number()
  if (count > MOST_STEPS) throw damaged('its list does not say how it is packed')
  const steps = Array.from({ length: count }, () => readStep(list))
  for (let i = 1; i < count; i += 1) {
    const [to, from] = [list.number(), list.number()]
    if (!(to < count && from < count)) throw damaged('its list does not say how it is packed')
    steps[to].before = from
  }
  // One could swallow without end what the other gives, and nothing would count it.
  // No program packs so.
  if (steps.filter(({ way }) => way !== 'copy' && way !== 'delta').length > 1) {
    throw notRead('two ways over each other', 'one alone')
  }
  return steps
}

function readStep(list: List): Unordered {
  const kind = list.byte()
  const id = Buffer.from(list.take(kind & 15)).toString('hex')
  const step = STEPS[id]
  if (!step) {
    if (id === '') throw damaged('its list does not say how it is packed')
    if (id === PASSWORD) throw locked()
    const other = FOR_PROGRAMS.test(id) ? 'a filter for programs' : OTHER_WAYS[id]
    throw notRead(other ?? `method ${id}`, READ_HERE)
  }
  // All that are read here have one way in and one way out.
  const isPlain = (kind & 0x10) === 0 || (list.number() === 1 && list.number() === 1)
  const settings = kind & 0x20 ? list.take(list.number()) : new Uint8Array(0)
  if (!isPlain || settings.length !== step[1]) {
    throw damaged('its list does not say how it is packed')
  }
  return { way: step[0], settings }
}

/** The steps from the first to the last. `sizes` has how much comes out of each. */
function inOrder(steps: readonly Unordered[], sizes: readonly number[]): Step[] {
  const order: Step[] = []
  // The last is the one that comes before no other.
  let at: number | undefined = steps.findIndex((_, i) => !steps.some(({ before }) => before === i))
  for (; at !== undefined && order.length < steps.length; at = steps[at].before) {
    const { way, settings } = steps[at]
    order.unshift({ way, settings, size: sizes[at] })
  }
  // They can be made to go round and round, or to leave some out.
  if (at !== undefined || order.length < steps.length) {
    throw damaged('its list does not say how it is packed')
  }
  return order
}

/** Reads how the parts are cut into files. */
async function readCuts(list: List, parts: readonly Part[]): Promise<Content[]> {
  let section = list.byte()
  let counts = parts.map(() => 1)
  if (section === COUNTS) {
    let all = 0
    counts = await list.times(parts.length, () => {
      const count = list.count(all)
      all += count
      return count
    })
    section = list.byte()
  }
  const hasSizes = section === SIZES
  const cuts: (Content & { readonly isSummed: boolean })[] = []
  for (const [i, part] of parts.entries()) {
    // A part with one file can have the checksum already.
    const isSummed = counts[i] === 1 && part.sum !== undefined
    let left = part.size
    for (const isLast of await list.times(counts[i], (j) => j === counts[i] - 1)) {
      // The last one is what the others leave of the part, so it is not said.
      if (!isLast && !hasSizes) throw damaged('its list does not say how long its files are')
      const size = isLast ? left : list.number()
      left -= size
      if (left < 0) throw damaged('its files are longer than the part they are in')
      cuts.push({ part, size, isSummed })
    }
  }
  if (hasSizes) section = list.byte()
  let sums: (number | undefined)[] = []
  if (section === SUMS) {
    sums = await list.sums(cuts.filter(({ isSummed }) => !isSummed).length)
    section = list.byte()
  }
  if (section !== END) throw damaged('its list does not say how long its files are')
  let next = 0
  return list.times(cuts.length, (i) => {
    const { part, size, isSummed } = cuts[i]
    return { part, size, sum: isSummed ? part.sum : sums[next++] }
  })
}

// --- The files -----------------------------------------------------------------------------

async function readFiles(
  list: List,
): Promise<(Omit<Listed, 'content'> & { readonly isEmpty: boolean })[]> {
  const count = list.count()
  // Those that are not asked for below are times, and bytes that only fill up.
  const sections = new Map<number, List>()
  for (let kind = await list.next(); kind !== END; kind = await list.next()) {
    sections.set(kind, list.section())
  }
  const areEmpty = await sections.get(ARE_EMPTY)?.bits(count)
  const countEmpty = areEmpty?.filter((isEmpty) => isEmpty).length ?? 0
  // This is said of the empty ones alone.
  const areFiles = await sections.get(ARE_FILES)?.bits(countEmpty)
  const names = sections.get(NAMES)?.names(count)
  const attributes = await sections.get(ATTRIBUTES)?.attributes(count)
  let empty = 0
  return list.times(count, (i) => {
    const isEmpty = areEmpty?.[i] ?? false
    const file = {
      name: names?.[i] ?? '',
      attributes: attributes?.[i] ?? 0,
      isEmpty,
      isFolder: isEmpty && !areFiles?.[empty],
    }
    if (isEmpty) empty += 1
    return file
  })
}
