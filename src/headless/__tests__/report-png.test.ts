// What a picture is made of: the file of it, read back here by a small reader
// of its own, and the letters on it.

import { describe, expect, it } from 'vitest'

import { seededRandom } from '../../core/clips/chance'
import { cutTo, lettersOf, widthOf, write } from '../report/letters'
import { fill, pngOf, type Sheet, sheetOf } from '../report/png'

// --- Reading a file -------------------------------------------------------------------

/** The checksum of a chunk, bit by bit as the format defines it. */
function checksum(bytes: Uint8Array): number {
  let rest = 0xffffffff
  for (const byte of bytes) {
    rest ^= byte
    for (let bit = 0; bit < 8; bit += 1) rest = (rest >>> 1) ^ (rest & 1 ? 0xedb88320 : 0)
  }
  return (rest ^ 0xffffffff) >>> 0
}

interface Chunk {
  readonly type: string
  readonly data: Uint8Array<ArrayBuffer>
  readonly sum: number
  readonly sumOfIt: number
}

function chunksOf(file: Uint8Array): Chunk[] {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength)
  const chunks: Chunk[] = []
  for (let at = 8; at < file.length; at += 12 + chunks[chunks.length - 1].data.length) {
    const end = at + 8 + view.getUint32(at)
    chunks.push({
      type: String.fromCharCode(...file.subarray(at + 4, at + 8)),
      data: file.slice(at + 8, end),
      sum: view.getUint32(end),
      sumOfIt: checksum(file.subarray(at + 4, end)),
    })
  }
  return chunks
}

/** The dots of a file with one byte for each, whatever its rows are written as a difference from. */
async function dotsOf(chunks: readonly Chunk[], width: number, height: number): Promise<number[]> {
  const packed = new Blob(chunks.filter(({ type }) => type === 'IDAT').map(({ data }) => data))
  const rows = new Uint8Array(
    await new Response(
      packed.stream().pipeThrough(new DecompressionStream('deflate')),
    ).arrayBuffer(),
  )
  expect(rows).toHaveLength(height * (width + 1))
  const dots: number[] = []
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const left = x > 0 ? dots[y * width + x - 1] : 0
      const up = y > 0 ? dots[(y - 1) * width + x] : 0
      const before = [0, left, up, (left + up) >> 1].at(rows[y * (width + 1)])
      dots.push((rows[y * (width + 1) + 1 + x] + (before ?? NaN)) & 255)
    }
  }
  return dots
}

/** A sheet with a number at each dot, from rows of digits. */
function sheetFrom(...rows: readonly string[]): Sheet {
  const sheet = sheetOf(rows[0].length, rows.length)
  sheet.dots.set([...rows.join('')].map(Number))
  return sheet
}

const COLOURS = [0xffffff, 0x123456, 0x0000ff]

describe('the file of a picture', () => {
  it('has its size, its colours and its dots', async () => {
    const sheet = sheetFrom('01200', '11111', '00210')
    const file = await pngOf(sheet, COLOURS)
    expect([...file.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    const chunks = chunksOf(file)
    expect(chunks.map(({ type }) => type)).toEqual(['IHDR', 'PLTE', 'IDAT', 'IEND'])
    // 5 wide and 3 high, eight bits a dot, by a table of colours, nothing interlaced.
    expect([...chunks[0].data]).toEqual([0, 0, 0, 5, 0, 0, 0, 3, 8, 3, 0, 0, 0])
    expect([...chunks[1].data]).toEqual([255, 255, 255, 0x12, 0x34, 0x56, 0, 0, 255])
    expect(await dotsOf(chunks, 5, 3)).toEqual([...'012001111100210'].map(Number))
  })

  it('has the checksum of each of its chunks', async () => {
    const chunks = chunksOf(await pngOf(sheetFrom('0120', '2101'), COLOURS))
    expect(chunks.map(({ sum }) => sum)).toEqual(chunks.map(({ sumOfIt }) => sumOfIt))
    // The last chunk is the same twelve bytes in every such file there is.
    expect(chunks[3].sum).toBe(0xae426082)
  })

  it('has every dot of a large one, and is the same file each time', async () => {
    const sheet = sheetOf(700, 500)
    const random = seededRandom(1, 'the dots of a test')
    for (let i = 0; i < sheet.dots.length; i += 1) sheet.dots[i] = Math.floor(3 * random())
    const [file, again] = [await pngOf(sheet, COLOURS), await pngOf(sheet, COLOURS)]
    // Where the first is that differs: a list of them all would take minutes to print.
    const dots = await dotsOf(chunksOf(file), 700, 500)
    expect(dots.findIndex((dot, at) => dot !== sheet.dots[at])).toBe(-1)
    expect(again).toHaveLength(file.length)
    expect(again.findIndex((byte, at) => byte !== file[at])).toBe(-1)
  })
})

// --- Drawing on it --------------------------------------------------------------------

/** The rows of a sheet, with a `#` for each dot that is drawn. */
const shown = ({ dots, width, height }: Sheet): string[] =>
  Array.from({ length: height }, (_, y) =>
    [...dots.subarray(y * width, (y + 1) * width)].map((dot) => (dot ? '#' : '.')).join(''),
  )

describe('a sheet', () => {
  it('takes what is drawn on it, and nothing of what would lie beside it', () => {
    const sheet = sheetOf(5, 4)
    fill(sheet, 1, 1, 2, 2, 1)
    expect(shown(sheet)).toEqual(['.....', '.##..', '.##..', '.....'])
    fill(sheet, 4, -3, 9, 5, 1)
    fill(sheet, -2, 3, 3, 9, 1)
    fill(sheet, 7, 0, 2, 4, 1)
    expect(shown(sheet)).toEqual(['....#', '.##.#', '.##..', '#....'])
  })
})

/** A text as it is drawn, from the top of its capitals down to its lowest dot. */
function written(text: string, size = 1): string[] {
  const letters = lettersOf(text)
  const sheet = sheetOf(widthOf(letters, size), 20 * size)
  write(sheet, letters, 0, 0, size, 1)
  const rows = shown(sheet)
  return rows.slice(0, rows.map((row) => row.includes('#')).lastIndexOf(true) + 1)
}

const SQUARE = ['#####', '#...#', '#...#', '#...#', '#...#', '#...#', '#####']

describe('the letters', () => {
  it('are drawn in five by seven dots, with one between them', () => {
    expect(written('TL7')).toEqual([
      '#####.#.....#####',
      '..#...#.........#',
      '..#...#........#.',
      '..#...#.......#..',
      '..#...#.......#..',
      '..#...#.......#..',
      '..#...#####...#..',
    ])
  })

  it('grow whole: at twice the size each dot is two by two', () => {
    const [bar, stem] = ['##########', '....##....']
    expect(written('T', 2)).toEqual([bar, bar, ...Array<string>(12).fill(stem)])
    expect(written('TT', 3)[0]).toBe(`${'#'.repeat(15)}...${'#'.repeat(15)}`)
  })

  it('hang below the line where they do so in print', () => {
    for (const letter of 'gpqy') {
      const rows = written(letter)
      expect(rows).toHaveLength(9)
      expect(rows.slice(0, 2)).toEqual(['.....', '.....'])
    }
    for (const letter of 'AaBbdhkx019') expect(written(letter)).toHaveLength(7)
  })

  it('have each a shape of its own', () => {
    const all = [
      ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
      ...'abcdefghijklmnopqrstuvwxyz',
      ...'0123456789',
      ...'#-+.,:;/&\'"()!?*%=_',
    ]
    const shapes = all.map((letter) => written(letter).join('\n'))
    expect(new Set([...shapes, SQUARE.join('\n')]).size).toBe(all.length + 1)
    for (const shape of shapes) expect(shape).toContain('#')
  })

  it('lose an accent, and are spelled out where they are two in one', () => {
    expect(lettersOf('Café Über søn mañana Łódź')).toBe('Cafe Uber son manana Lodz')
    // An accent that is written after its letter is the same one.
    expect(lettersOf('Café')).toBe('Cafe')
    expect(lettersOf('Æther, Straße')).toBe('AEther, Strasse')
    expect(lettersOf('“Don’t” – B♭ and F♯')).toBe('"Don\'t" - Bb and F#')
  })

  it('are an open square each where there is none', () => {
    for (const other of ['港', '한', 'Ж', '🎹']) {
      expect(written(other)).toEqual(SQUARE)
      expect(lettersOf(`a${other}b${other}`)).toHaveLength(4)
    }
  })

  it('stand on one line, whatever the text has between its words', () => {
    expect(lettersOf('one\ntwo\tthree')).toBe('one two three')
  })

  it('are cut where there is no room, and three dots say so', () => {
    // Ten letters take 59 dots, and the last of them has none after it.
    expect(cutTo('ABCDEFGHIJ', 59, 1)).toBe('ABCDEFGHIJ')
    const cut = cutTo('ABCDEFGHIJ', 58, 1)
    expect(widthOf(cut, 1)).toBeLessThanOrEqual(58)
    expect(cut.startsWith('ABCDEFGH')).toBe(true)
    const last = written(cut).map((row) => row.slice(-5))
    expect(last).toEqual(['.....', '.....', '.....', '.....', '.....', '.....', '#.#.#'])
    expect(widthOf(cutTo('ABCDEFGHIJ', 58, 2), 2)).toBeLessThanOrEqual(58)
    // One letter and the dots are the least that says anything.
    expect(cutTo('ABC', 10, 1)).toBe('')
  })
})
