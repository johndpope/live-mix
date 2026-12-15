// The picture of a render, read back as someone sees it who was only handed
// the file: names are found by the dots of their letters, and what a note is
// is told from where it lies and how dark it is.

import { describe, expect, it } from 'vitest'

import { seededRandom } from '../../core/clips/chance'
import { type PlanarAudio } from '../../core/render/encode'
import { BANDS, bandsOf } from '../piece/bands'
import { lettersOf, widthOf, write } from '../report/letters'
import { type PictureLane, type PictureOf, pictureOf } from '../report/picture'
import { sheetOf } from '../report/png'

// --- Seeing it ------------------------------------------------------------------------

/** A block of one colour. */
interface Block {
  readonly x: number
  readonly y: number
  readonly wide: number
  readonly high: number
  readonly colour: number
}
interface Place {
  readonly x: number
  readonly y: number
}

const [red, green, blue] = [16, 8, 0].map((by) => (colour: number) => (colour >> by) & 255)
/** How light a colour is, 0 to 255: what is left of it for someone who sees no hue. */
const lightness = (colour: number): number =>
  0.2126 * red(colour) + 0.7152 * green(colour) + 0.0722 * blue(colour)
/** Letters and lines are grey. What sounds is not. */
const isGrey = (colour: number): boolean =>
  red(colour) === green(colour) && green(colour) === blue(colour)
const isText = (colour: number): boolean => isGrey(colour) && lightness(colour) < 128
const WHITE = 0xffffff
const isLine = (colour: number): boolean => isGrey(colour) && !isText(colour) && colour !== WHITE
/** What stays free at each side of a picture. */
const SIDE = 10

/** A picture as it is read back from its file. */
class Seen {
  private constructor(
    readonly width: number,
    readonly height: number,
    private readonly colours: readonly number[],
    private readonly dots: Uint8Array,
  ) {}

  static async read(file: Uint8Array): Promise<Seen> {
    const view = new DataView(file.buffer, file.byteOffset, file.byteLength)
    const data = new Map<string, Uint8Array<ArrayBuffer>>()
    for (let at = 8; at < file.length; at += 12 + view.getUint32(at)) {
      const name = String.fromCharCode(...file.subarray(at + 4, at + 8))
      data.set(name, file.slice(at + 8, at + 8 + view.getUint32(at)))
    }
    const [head, table, packed] = ['IHDR', 'PLTE', 'IDAT'].map(
      (name) => data.get(name) ?? new Uint8Array(),
    )
    const [width, height] = [0, 4].map((at) => new DataView(head.buffer).getUint32(at))
    const rows = new Uint8Array(
      await new Response(
        new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate')),
      ).arrayBuffer(),
    )
    expect(rows).toHaveLength(height * (width + 1))
    const dots = new Uint8Array(width * height)
    for (let y = 0; y < height; y += 1) {
      // How a file is written is the business of its own tests. Here each row is as it is.
      expect(rows[y * (width + 1)]).toBe(0)
      dots.set(rows.subarray(y * (width + 1) + 1, (y + 1) * (width + 1)), y * width)
    }
    const colours = Array.from(
      { length: table.length / 3 },
      (_, n) => (table[3 * n] << 16) | (table[3 * n + 1] << 8) | table[3 * n + 2],
    )
    expect(dots.every((dot) => dot < colours.length)).toBe(true)
    return new Seen(width, height, colours, dots)
  }

  at(x: number, y: number): number {
    const inside = x >= 0 && x < this.width && y >= 0 && y < this.height
    return inside ? this.colours[this.dots[y * this.width + x]] : WHITE
  }

  /**
   * Where a text stands with nothing beside it, as the upper left corner of its
   * capitals: in the whole picture, or with their tops at one height. One that
   * goes on has something after it.
   */
  find(text: string, where: { size?: number; y?: number; goesOn?: boolean } = {}): Place[] {
    const { size = 2, y, goesOn = false } = where
    const letters = lettersOf(text)
    const space = 6 * size
    const stamp = sheetOf(widthOf(letters, size) + (goesOn ? 1 : 2) * space, 9 * size)
    write(stamp, letters, space, 0, size, 1)
    const first = stamp.dots.indexOf(1)
    const [dx, dy] = [first % stamp.width, Math.floor(first / stamp.width)]
    const found: Place[] = []
    for (let top = y ?? 0; top <= (y ?? this.height - stamp.height); top += 1) {
      for (let left = -space; left <= this.width - stamp.width + space; left += 1) {
        const ink = this.at(left + dx, top + dy)
        if (!isText(ink)) continue
        const same = stamp.dots.every((dot, i) => {
          const colour = this.at(left + (i % stamp.width), top + Math.floor(i / stamp.width))
          return (colour === ink) === (dot === 1)
        })
        if (same) found.push({ x: left + space, y: top })
      }
    }
    return found
  }

  /** The one place a text that goes on begins. */
  begins(text: string): Place {
    const found = this.find(text, { goesOn: true })
    expect(found, `where ${text} begins`).toHaveLength(1)
    return found[0]
  }

  /** The one place a text stands. */
  place(text: string, where: { size?: number; y?: number } = {}): Place {
    const found = this.find(text, where)
    expect(found, `where ${text} stands`).toHaveLength(1)
    return found[0]
  }

  /** The blocks of one colour each between two heights, from the top and from the left. */
  blocks(top: number, end: number, wanted = (colour: number) => !isGrey(colour)): Block[] {
    const taken = new Set<number>()
    const blocks: Block[] = []
    for (let y = top; y < end; y += 1) {
      for (let x = 0; x < this.width; x += 1) {
        const colour = this.at(x, y)
        if (!wanted(colour) || taken.has(y * this.width + x)) continue
        let [wide, high] = [1, 1]
        while (x + wide < this.width && this.at(x + wide, y) === colour) wide += 1
        while (y + high < end && this.at(x, y + high) === colour) high += 1
        for (let dy = 0; dy < high; dy += 1) {
          for (let dx = 0; dx < wide; dx += 1) taken.add((y + dy) * this.width + x + dx)
        }
        blocks.push({ x, y, wide, high, colour })
      }
    }
    return blocks
  }

  /** The notes in all lanes, or in that of one part: from its name to the line that parts it from the next. */
  notes(part?: string): Block[] {
    const top = part === undefined ? this.place('bar').y + 18 : this.place(part).y - 3
    let end = part === undefined ? this.place('waveform').y - 4 : top
    if (part !== undefined) while (end < this.height && !isLine(this.at(SIDE, end))) end += 1
    return this.blocks(top, end).sort((a, b) => a.x - b.x)
  }

  /** What sounds in one column of the waveform or of the spectrum, from the top. */
  column(x: number, strip: 'waveform' | 'spectrum'): Block[] {
    const [top, end] = [
      this.place(strip).y,
      this.place(strip).y + (strip === 'waveform' ? 88 : 186),
    ]
    const runs: Block[] = []
    for (let y = top; y < end; y += 1) {
      const colour = this.at(Math.round(x), y)
      const last = runs.at(-1)
      if (isGrey(colour)) continue
      if (last?.colour === colour && last.y + last.high === y) {
        runs[runs.length - 1] = { ...last, high: last.high + 1 }
      } else runs.push({ x, y, wide: 1, high: 1, colour })
    }
    return runs
  }

  /** Where the lines of the bars are: they go on under the numbers. */
  barLines(): number[] {
    const { y } = this.place('bar')
    return Array.from({ length: this.width }, (_, x) => x).filter((x) => isLine(this.at(x, y + 16)))
  }

  /** The numbers of bars that are written, each with the line it stands beside. */
  barNumbers(most: number): [bar: number, line: number][] {
    const { y } = this.place('bar')
    return Array.from({ length: most }, (_, n) => n + 1).flatMap((bar) =>
      this.find(String(bar), { y }).map(({ x }): [number, number] => [bar, x - 4]),
    )
  }

  /** The column a moment is in, in a sound this long: from the mark of 0 to the right side. */
  axis(seconds: number): (sec: number) => number {
    const { y } = this.place('time')
    const [zero] = ['0 s', '0:00'].flatMap((text) => this.find(text, { y: y + 1 }))
    const left = zero.x - 4
    return (sec) => left + (sec / seconds) * (this.width - SIDE - left)
  }
}

const middleOf = ({ y, high }: Block): number => y + high / 2
/** The middle of small letters: capitals are seven dots high. */
const middleOfText = ({ y }: Place): number => y + 7
const sorted = (numbers: readonly number[]): number[] => [...numbers].sort((a, b) => a - b)
/** How far two places are from each other. */
const apart = (a: number, b: number): number => Math.abs(a - b)
/** What begins in a moment begins in its column, which is less than one before it, and a hair for the sum. */
const ONE = 1.01

// --- What is drawn --------------------------------------------------------------------

const RATE = 8000

/** A sound in two channels. */
const sound = (
  seconds: number,
  left: (sec: number) => number,
  right: (sec: number) => number = left,
  rate = RATE,
): PlanarAudio => ({
  sampleRate: rate,
  channels: [left, right].map((at) =>
    Float32Array.from({ length: Math.round(seconds * rate) }, (_, i) => at(i / rate)),
  ),
})

const tone =
  (hz: number, gain: number) =>
  (sec: number): number =>
    gain * Math.sin(2 * Math.PI * hz * sec)
const silence = (): number => 0

type Given = Partial<PictureOf> & Pick<PictureOf, 'audio'>
/** What is handed over for a sound that is no piece. */
const given = (of: Given): PictureOf => ({
  ...{ title: 'A test', sections: [], lanes: [] },
  ...of,
  bands: of.bands ?? bandsOf(of.audio),
})
const see = async (of: Given): Promise<Seen> => Seen.read(await pictureOf(given(of)))
/** The first byte that is not the same in two files, or -1. To print them all would take minutes. */
const differAt = (one: Uint8Array, other: Uint8Array): number =>
  one.length < other.length ? one.length : one.findIndex((byte, at) => byte !== other[at])

type Note = PictureLane['notes'][number]
const note = (atSec: number, durSec: number, pitch: number, gain = 0.72): Note => ({
  ...{ atSec, durSec, gain },
  note: pitch,
})
/** A part that is struck at each of these times, on one pitch or on one drum. */
const struck = (pitch: number, times: readonly number[], gain?: number): Note[] =>
  times.map((sec) => note(sec, 0.4, pitch, gain))

/** Bars of two seconds each. */
const section = (
  name: string,
  bar: number,
  startSec: number,
  bars = 4,
): PictureOf['sections'][number] => ({
  ...{ name, bar, bars, startSec },
  endSec: startSec + 2 * bars,
})

const SECTIONS = [section('A', 1, 0), section('B', 5, 8)]
const KEYS: PictureLane = {
  name: 'keys',
  notes: [note(0, 2, 60), note(4, 1, 64), note(10, 3, 72)],
}
const BASS: PictureLane = { name: 'bass', notes: [note(0, 4, 36, 0.3), note(8, 8, 43, 0.95)] }
const DRUMS: PictureLane = {
  name: 'drums',
  notes: [0, 2, 4, 6].flatMap((sec) => [note(sec, 8, 60), note(sec + 1, 8, 62, 0.42)]),
  drums: new Map([
    ['kick', 60],
    ['clap', 61],
    ['snare', 62],
  ]),
}
/** Sixteen seconds of something that sounds, and its bands, for whatever is played over it. */
const QUIET = sound(16, tone(220, 0.1))
const OVER = { audio: QUIET, bands: bandsOf(QUIET), sections: SECTIONS }

describe('the picture of a piece', () => {
  const piece = see({ ...OVER, lanes: [KEYS, BASS, DRUMS] })

  it('is 1,200 dots wide and no higher than it needs to be, with its title and its length', async () => {
    const seen = await piece
    expect(seen.width).toBe(1200)
    expect(seen.height).toBeLessThan(700)
    const title = seen.place('A test', { size: 3 })
    expect(title.y).toBeLessThan(20)
    // Both stand on one line: the large letters are seven dots higher.
    expect(seen.place('16 s').y).toBe(title.y + 7)
  })

  it('has the name of each part in the margin, beside its lane', async () => {
    const seen = await piece
    const names = ['keys', 'bass', 'drums'].map((name) => seen.place(name))
    for (const { x } of names) expect(x + widthOf('drums', 2)).toBeLessThan(seen.axis(16)(0))
    expect(names.map(({ y }) => y)).toEqual(sorted(names.map(({ y }) => y)))
    const inLane = ['keys', 'bass', 'drums'].map((name) => seen.notes(name).length)
    expect(inLane).toEqual([3, 2, 8])
  })

  it('has each note at its time and as long as it lasts', async () => {
    const seen = await piece
    const x = seen.axis(16)
    const keys = seen.notes('keys')
    KEYS.notes.forEach(({ atSec, durSec }, n) => {
      expect(apart(keys[n].x, x(atSec))).toBeLessThan(ONE)
      expect(apart(keys[n].x + keys[n].wide, x(atSec + durSec))).toBeLessThan(ONE)
    })
  })

  it('has a higher note higher, by as much as it is, and the name of each end beside it', async () => {
    const seen = await piece
    const [c4, e4, c5] = seen.notes('keys').map(middleOf)
    expect([c5, e4, c4]).toEqual(sorted([c5, e4, c4]))
    expect((c4 - e4) / (c4 - c5)).toBeCloseTo(4 / 12, 1)
    expect(apart(middleOfText(seen.place('C5')), c5)).toBeLessThan(ONE)
    expect(apart(middleOfText(seen.place('C4')), c4)).toBeLessThan(ONE)
    expect(seen.find('E4')).toEqual([])
    // Each lane has a scale of its own: the bass goes from the top of its lane to the foot of it too.
    const [low, high] = seen.notes('bass').map(middleOf)
    expect(apart(middleOfText(seen.place('G2')), high)).toBeLessThan(ONE)
    expect(apart(middleOfText(seen.place('C2')), low)).toBeLessThan(ONE)
  })

  it.each([1, 7, 9, 12])('has %i wide lanes under each other, all over one axis', async (count) => {
    const lane: PictureLane = { name: 'wide', notes: [note(0, 2, 36), note(4, 2, 72)] }
    const seen = await see({ ...OVER, lanes: Array<PictureLane>(count).fill(lane) })
    const x = seen.axis(16)
    expect(seen.find('wide').map((name) => name.x)).toEqual(Array(count).fill(SIDE))
    const notes = seen.notes()
    expect(notes.map((each) => each.x)).toEqual(
      [0, 4].flatMap((sec) => Array<number>(count).fill(Math.floor(x(sec)))),
    )
    // The name of each end stands beside its note in every lane, however high the lanes are.
    for (const [name, from] of [['C2', 0] as const, ['C5', count] as const]) {
      const names = seen.find(name).map(middleOfText)
      expect(names).toHaveLength(count)
      names.forEach((at, n) => expect(apart(at, middleOf(notes[from + n]))).toBeLessThan(ONE))
    }
  })

  it('names its notes with flats where it is told to, and with sharps otherwise', async () => {
    const lanes = [
      { name: 'high', notes: [note(0, 2, 70), note(2, 2, 87)] },
      // Too low for a name at each end.
      { name: 'near', notes: [note(0, 2, 61), note(2, 2, 63)] },
      { name: 'kit', notes: struck(54, [0, 1, 2]), drums: new Map([['kick', 36]]) },
    ]
    for (const [flats, names] of [
      [true, ['Eb6', 'Bb4', 'Gb3']],
      [false, ['D#6', 'A#4', 'F#3']],
      [undefined, ['D#6', 'A#4', 'F#3']],
    ] as const) {
      const seen = await see({ ...OVER, lanes, flats })
      for (const name of names) seen.place(name)
    }
    const many = Array.from({ length: 60 }, (_, n) => ({ ...lanes[1], name: `part ${n}` }))
    expect((await see({ ...OVER, lanes: many, flats: true })).find('Db4-Eb4')).not.toEqual([])
  })

  it('has a harder note darker, in four steps at the most, and a key to them beside the title', async () => {
    const gains = Array.from({ length: 20 }, (_, n) => (n + 1) / 20)
    const notes = gains.map((gain, n) => note(0.5 * n, 0.4, 60, gain))
    const seen = await see({ ...OVER, lanes: [{ name: 'one', notes }] })
    const shades = seen.notes('one').map(({ colour }) => lightness(colour))
    expect(shades).toHaveLength(20)
    expect(shades).toEqual(sorted(shades).reverse())
    const steps = [...new Set(shades)]
    expect(steps).toHaveLength(4)
    const soft = seen.place('notes soft')
    const key = seen.blocks(soft.y, soft.y + 14).filter(({ x }) => x > soft.x)
    expect(key.map(({ colour }) => lightness(colour))).toEqual(steps)
    expect(key[3].x).toBeLessThan(seen.place('hard', { y: soft.y }).x)
  })

  it('has a row for each drum that is struck, and none for one that is not', async () => {
    const seen = await piece
    const x = seen.axis(16)
    const rows = ['kick', 'snare'].map((name) => middleOfText(seen.place(name)))
    expect(seen.find('clap')).toEqual([])
    rows.forEach((row, first) => {
      const hits = seen.notes('drums').filter((hit) => apart(middleOf(hit), row) < 3)
      expect(hits).toHaveLength(4)
      hits.forEach((hit, n) => {
        expect(apart(hit.x, x(first + 2 * n))).toBeLessThan(ONE)
        // It rings for eight seconds, and what is shown is when it is struck.
        expect(hit.wide).toBeLessThan(8)
      })
    })
    // Struck by the higher note, the snare is above the kick.
    expect(rows[1]).toBeLessThan(rows[0])
  })

  it('has a row for each piece of a recording, with the piece as long as it is heard', async () => {
    const rows = new Map([
      ['0-4', 0],
      ['4-6', 1],
    ])
    const lane = { name: 'break', notes: [note(0, 2, 0), note(2, 1, 1), note(4, 2, 0)] }
    const seen = await see({ ...OVER, lanes: [{ ...lane, pieces: rows }] })
    const x = seen.axis(16)
    const [low, high] = ['0-4', '4-6'].map((name) => middleOfText(seen.place(name)))
    expect(high).toBeLessThan(low)
    const inRow = (row: number): Block[] =>
      seen.notes('break').filter((each) => apart(middleOf(each), row) < 3)
    expect(inRow(low).map((each) => Math.round(each.wide / (x(1) - x(0))))).toEqual([2, 2])
    expect(inRow(high).map((each) => Math.round(each.wide / (x(1) - x(0))))).toEqual([1])
    for (const { high: thick } of seen.notes('break')) expect(thick).toBe(10)
  })

  it('has the name of a drum free of the letters that hang from the one above it', async () => {
    const drums = new Map([
      ['high conga', 62],
      ['cowbell', 60],
    ])
    const lane = { name: 'extra', notes: [note(1, 1, 60), note(2, 1, 62)], drums }
    const seen = await see({ ...OVER, lanes: [lane] })
    const [above, under] = ['high conga', 'cowbell'].map((name) => seen.place(name).y)
    // A letter that hangs ends nine dots under the top of the capitals, at twice its size.
    expect(under - (above + 2 * 9)).toBeGreaterThanOrEqual(2)
  })

  it('tells two notes after each other on one pitch apart by a dot', async () => {
    const notes = [note(0, 1, 60), note(1, 1, 60), note(2, 4, 60), note(3, 1, 60)]
    const seen = await see({ ...OVER, lanes: [{ name: 'one', notes }] })
    const x = seen.axis(16)
    const bars = seen.notes('one')
    expect(bars).toHaveLength(4)
    for (const [n, start] of [1, 2, 3].entries()) {
      expect(bars[n + 1].x - (bars[n].x + bars[n].wide)).toBe(1)
      expect(apart(bars[n + 1].x, x(start))).toBeLessThan(ONE)
    }
    // The third is held on under the fourth, and is heard until it ends.
    expect(apart(bars[3].x + bars[3].wide, x(6))).toBeLessThan(ONE)
  })

  it.each([
    ['held on to the next', 0.4],
    ['as short as can be', 0.001],
  ])('has a gap between notes three dots apart, and no nearer ones: %s', async (_, durSec) => {
    const struckEvery = async (sec: number): Promise<Seen> => {
      // The last is the first in the list: they need not come in the order they are struck.
      const notes = Array.from({ length: 200 }, (_, n) => note((199 - n) * sec, durSec, 60))
      return see({ ...OVER, lanes: [{ name: 'one', notes }] })
    }
    const x = (await struckEvery(0.01)).axis(16)
    const dot = 1 / (x(1) - x(0))
    // Every few times there would be a dot free between these too, and they would look like a few long ones.
    for (const dots of [1.4, 2.2, 2.9])
      expect((await struckEvery(dots * dot)).notes('one'), `${dots} apart`).toHaveLength(1)
    for (const dots of [3, 3.3, 4.6])
      expect((await struckEvery(dots * dot)).notes('one'), `${dots} apart`).toHaveLength(200)
  })

  it('has each stroke of a drum as hard as it is, however near the next one is', async () => {
    const everyDots = async (dots: number, dot = 0.01): Promise<Seen> => {
      const strokes = Array.from({ length: 100 }, (_, n) =>
        note(n * dots * dot, 1, 60, n % 2 === 0 ? 0.9 : 0.2),
      )
      // One more that is soft, at once with the first, which is seen.
      const notes = [...strokes, note(0, 1, 60, 0.2)]
      return see({ ...OVER, lanes: [{ name: 'kit', notes, drums: new Map([['hat', 60]]) }] })
    }
    const x = (await everyDots(1)).axis(16)
    for (const dots of [2.2, 2.6, 3.4, 5]) {
      const strokes = (await everyDots(dots, 1 / (x(1) - x(0)))).notes('kit')
      const shades = strokes.map(({ colour }) => lightness(colour))
      const [hard, soft] = [Math.min(...shades), Math.max(...shades)]
      expect(shades, `${dots} apart`).toEqual(Array.from({ length: 50 }, () => [hard, soft]).flat())
    }
  })

  it('shows the harder of two notes at once, whichever comes first', async () => {
    const notes = [
      note(0, 4, 60, 0.2),
      note(1, 1, 60, 0.9),
      note(8, 1, 60, 0.9),
      note(8, 4, 60, 0.2),
    ]
    const seen = await see({ ...OVER, lanes: [{ name: 'one', notes }] })
    const shades = seen.notes('one').map(({ colour }) => lightness(colour))
    const [soft, hard] = [Math.max(...shades), Math.min(...shades)]
    expect(shades).toEqual([soft, hard, soft, hard, soft])
  })

  it('keeps every note in its lane and inside the sound, whatever its time is', async () => {
    const notes = [
      ...[note(-1, 2, 60), note(-3, 1, 55), note(15.5, 5, 60), note(20, 1, 55)],
      // As short as can be, on two pitches of its own.
      ...[note(4, 0.0001, 72), note(15.9999, 0.0001, 72), note(6, 0, 50)],
    ]
    const seen = await see({ ...OVER, lanes: [{ name: 'one', notes }, KEYS] })
    const x = seen.axis(16)
    const drawn = seen.notes('one')
    expect(drawn).toHaveLength(5)
    const [held, short, shorter, last] = drawn
    expect([held.x, held.x + held.wide]).toEqual([x(0), Math.floor(x(1))])
    for (const { wide, high } of [short, shorter])
      expect([wide >= 2, high >= 2]).toEqual([true, true])
    expect(apart(last.x, x(15.5))).toBeLessThan(ONE)
    expect(last.x + last.wide).toBe(x(16))
    expect(drawn[4].x + drawn[4].wide).toBe(x(16))
    expect(seen.notes('keys')).toHaveLength(3)
  })

  it('draws ten thousand notes, none of them thinner or narrower than two dots', async () => {
    const random = seededRandom(2, 'ten thousand notes')
    // Over the keys of a whole piano, on every fourth of them.
    const notes = Array.from({ length: 10_000 }, () =>
      note(16 * random(), 0.02 * random(), 21 + 4 * Math.floor(22 * random()), random()),
    )
    const seen = await see({ ...OVER, lanes: [{ name: 'one', notes }, KEYS] })
    const drawn = seen.blocks(seen.place('one').y, seen.place('keys').y - 4, (c) => !isGrey(c))
    expect(drawn.length).toBeGreaterThan(3000)
    expect(Math.min(...drawn.map(({ high }) => high))).toBe(2)
    const x = seen.axis(16)
    expect(drawn.every((each) => each.x >= x(0) && each.x + each.wide <= x(16))).toBe(true)
  })

  it('is the same file each time', async () => {
    const of = given({ ...OVER, lanes: [KEYS, DRUMS] })
    expect(differAt(await pictureOf(of), await pictureOf(of))).toBe(-1)
  })
})

describe('its sections and bars', () => {
  it('has a block with its name for each section, as long as it is', async () => {
    const seen = await see({
      ...OVER,
      sections: [section('Verse', 1, 0, 6), section('End', 7, 12, 2)],
    })
    const x = seen.axis(16)
    const [verse, end] = ['Verse', 'End'].map((name) => seen.place(name))
    expect(verse.y).toBe(seen.place('section').y)
    const blocks = seen.blocks(verse.y - 2, verse.y - 1, isLine)
    expect(blocks).toHaveLength(2)
    for (const [n, [from, to, text]] of [
      [0, 12, verse] as const,
      [12, 16, end] as const,
    ].entries()) {
      expect(apart(blocks[n].x, x(from))).toBeLessThan(ONE)
      // Two dots stay free after it, or two of one name would be one.
      expect(apart(blocks[n].x + blocks[n].wide + 2, x(to))).toBeLessThan(ONE)
      expect(text.x).toBe(blocks[n].x + 4)
    }
  })

  it('has the whole name of a section in a block that is hardly longer than the name', async () => {
    const x = (await see(OVER)).axis(16)
    const endSec = (widthOf('Interlude', 2) + 8) / (x(1) - x(0))
    const short = { ...section('Interlude', 1, 0, 1), endSec }
    const seen = await see({ ...OVER, sections: [short, section('B', 2, endSec, 3)] })
    expect(seen.begins('Interlude').x).toBe(x(0) + 4)
  })

  it('numbers the bars from where the first section begins, with a line through all lanes at each', async () => {
    const seen = await see({ ...OVER, lanes: [KEYS, DRUMS] })
    const x = seen.axis(16)
    const lines = seen.barLines()
    expect(lines).toHaveLength(8)
    expect(seen.barNumbers(20)).toEqual(lines.map((line, n) => [n + 1, line]))
    lines.forEach((line, n) => expect(apart(line, x(2 * n))).toBeLessThan(ONE))
    const [top, wave, low] = ['bar', 'waveform', 'spectrum'].map((name) => seen.place(name).y)
    // Bar 6 begins where nothing is played: its line goes on from the numbers to the end of the waveform.
    const colours = new Set(
      Array.from({ length: low - top - 8 }, (_, n) => seen.at(lines[5], top + n)),
    )
    expect([...colours].filter(isLine)).toHaveLength(1)
    expect(colours.has(WHITE)).toBe(false)
    expect(isLine(seen.at(lines[5], wave))).toBe(true)
    // Where a section begins its line is darker.
    expect(lightness(seen.at(lines[4], top + 16))).toBeLessThan(
      lightness(seen.at(lines[5], top + 16)),
    )
  })

  it('begins before bar 1 where there is a pickup', async () => {
    const lanes = [{ name: 'tune', notes: [note(0, 1, 67), note(1, 2, 72)] }]
    const seen = await see({ ...OVER, sections: [section('A', 1, 1, 7)], lanes })
    const x = seen.axis(16)
    const numbers = seen.barNumbers(9)
    expect(numbers.map(([bar]) => bar)).toEqual([1, 2, 3, 4, 5, 6, 7])
    expect(apart(numbers[0][1], x(1))).toBeLessThan(ONE)
    const [pickup, first] = seen.notes('tune')
    expect(pickup.x).toBe(x(0))
    expect(pickup.x + pickup.wide).toBeLessThanOrEqual(numbers[0][1])
    expect(first.x).toBe(numbers[0][1])
  })

  it.each([
    [32, 1],
    [64, 2],
    // The last of these would be a single bar before the end.
    [65, 2],
    [128, 4],
    [256, 8],
  ])('draws of %i bars every one that has room: one in %i', async (bars, step) => {
    const whole = { ...section('A', 1, 0, bars), endSec: 16 }
    const seen = await see({ ...OVER, sections: [whole] })
    const x = seen.axis(16)
    const lines = seen.barLines()
    expect(lines).toHaveLength(Math.floor(bars / step))
    lines.forEach((line, n) => expect(apart(line, x((16 * n * step) / bars))).toBeLessThan(ONE))
    expect(Math.min(...lines.slice(1).map((line, n) => line - lines[n]))).toBeGreaterThanOrEqual(24)
    const numbers = seen.barNumbers(bars)
    expect(numbers[0]).toEqual([1, lines[0]])
    expect(numbers.length).toBeGreaterThan(8)
    for (const [bar, line] of numbers) expect(line).toBe(lines[(bar - 1) / step])
    // Where not every line has a number, every second one has, from the first to the last.
    const between = numbers.slice(1).map(([bar], n) => bar - numbers[n][0])
    expect(new Set(between).size).toBe(1)
  })

  it('has the bars of its last section up to where the sound ends, when that is before it', async () => {
    const audio = sound(11, tone(220, 0.1))
    const tune = { name: 'tune', notes: [note(0, 2, 60), note(9, 1, 64), note(13, 1, 72)] }
    const seen = await see({ audio, sections: SECTIONS, lanes: [tune] })
    const x = seen.axis(11)
    const numbers = seen.barNumbers(8)
    expect(numbers.map(([bar]) => bar)).toEqual([1, 2, 3, 4, 5, 6])
    for (const [bar, line] of numbers) expect(apart(line, x(2 * (bar - 1)))).toBeLessThan(ONE)
    // What would be played after the end is not there, and the lane is as if it was not written.
    expect(seen.notes('tune')).toHaveLength(2)
    expect(seen.find('C5')).toEqual([])
    seen.place('E4')
  })

  it('has a line where each section begins, and the number of it unless it is shorter than its number', async () => {
    const short = { ...section('Fill', 5, 8, 1), endSec: 8.2 }
    const after = { ...section('B', 6, 8.2), endSec: 16 }
    const seen = await see({ ...OVER, sections: [section('A', 1, 0), short, after] })
    const x = seen.axis(16)
    const starts = [0, 2, 4, 6, 8, 8.2, 10.15, 12.1, 14.05]
    const lines = seen.barLines()
    expect(lines).toHaveLength(starts.length)
    starts.forEach((sec, n) => expect(apart(lines[n], x(sec))).toBeLessThan(ONE))
    expect(seen.barNumbers(12)).toEqual(
      lines.flatMap((line, n) => (n === 4 ? [] : [[n + 1, line]])),
    )
  })

  it('has nothing of a section of no length, and the bars after it where they are', async () => {
    const none = { ...section('None', 5, 8), endSec: 8 }
    const seen = await see({ ...OVER, sections: [section('A', 1, 0), none, section('B', 9, 8)] })
    expect(seen.barNumbers(12)).toEqual(
      seen.barLines().map((line, n) => [n < 4 ? n + 1 : n + 5, line]),
    )
    expect(seen.barLines()).toHaveLength(8)
  })

  it.each([
    ['slows down', 120, 60],
    ['speeds up', 60, 120],
  ])('has the bars of a section that %s where they are', async (_, from, to) => {
    // 40 bars of 4 beats, a thousandth of a beat at a time.
    const beat = 1 / 1024
    const starts: number[] = []
    let sec = 0
    for (let n = 0; n < 160 / beat; n += 1) {
      if (n % (4 / beat) === 0) starts.push(sec)
      sec += (60 * beat) / (from + ((to - from) * (n + 0.5) * beat) / 160)
    }
    const all = { ...section('A', 1, 0, 40), endSec: sec, tempo: [from, to] as const }
    const audio = sound(sec, tone(1, 0.5), undefined, 400)
    const seen = await see({ audio, bands: new Float32Array(BANDS), sections: [all] })
    const x = seen.axis(sec)
    const lines = seen.barLines()
    // The shortest bars are too narrow to have a line each, and so every second one has, all through.
    expect(lines).toHaveLength(20)
    lines.forEach((line, n) => expect(apart(line, x(starts[2 * n]))).toBeLessThan(ONE))
    // Bar 21 is not half way: at an even tempo it would be.
    expect(apart(x(sec / 2), lines[10])).toBeGreaterThan(50)
  })
})

describe('more than there is room for', () => {
  it.each<[number, string[]]>([
    [30, ['C2', 'C5']],
    // They are too low for two names over each other.
    [40, ['C2-C5']],
  ])('has thinner lanes for %i parts, each with its name and its range', async (count, range) => {
    const lane: PictureLane = { name: 'voice', notes: [note(1, 2, 36), note(5, 2, 72)] }
    const seen = await see({ ...OVER, lanes: Array<PictureLane>(count).fill(lane) })
    expect(seen.height).toBeLessThanOrEqual(1600)
    expect(seen.find('left out')).toEqual([])
    for (const name of ['voice', ...range]) expect(seen.find(name), name).toHaveLength(count)
    // Both notes of a lane, the lower one first, have most of its height between them.
    const notes = seen.notes().map(middleOf)
    expect(notes).toHaveLength(2 * count)
    for (let n = 0; n < count; n += 1) expect(notes[n] - notes[count + n]).toBeGreaterThan(14)
  })

  it('leaves out the drums that are struck least, and says how many', async () => {
    const kit = (name: string): PictureLane => ({
      name,
      drums: new Map(Array.from({ length: 40 }, (_, n) => [`${name}${n}`, 30 + n])),
      notes: Array.from({ length: 40 }, (_, n) =>
        struck(30 + n, n === 7 ? [1, 2, 3] : [n / 4]),
      ).flat(),
    })
    const seen = await see({ ...OVER, lanes: [kit('a'), KEYS, kit('b'), kit('c')] })
    expect(seen.height).toBeLessThanOrEqual(1600)
    const [keys, hits] = [seen.notes('keys').length, seen.notes().length]
    expect(keys).toBe(3)
    // Two of each kit's strokes are the more of the one that is struck three times.
    const shown = hits - keys - 6
    expect(shown).toBeGreaterThan(40)
    seen.place(`${120 - shown} drums, for want of room`, { y: seen.place('left out').y })
    for (const name of ['a7', 'b7', 'c7']) seen.place(name)
  })

  it('leaves out the pieces of a recording that are played least as well, beside the drums', async () => {
    const rows = Array.from({ length: 70 }, (_, n) => [`p${n}`, n] as const)
    const lane = (name: string): PictureLane => ({
      name,
      notes: rows.flatMap(([, n]) => struck(n, n === 7 ? [1, 2, 3] : [n / 8])),
    })
    const lanes = [
      { ...lane('a'), pieces: new Map(rows) },
      { ...lane('b'), drums: new Map(rows) },
    ]
    const seen = await see({ ...OVER, lanes })
    expect(seen.height).toBeLessThanOrEqual(1600)
    // Each is there once in both lanes, but for the one that is there three times.
    const shown = (seen.notes().length - 4) / 2
    expect(shown).toBeGreaterThan(20)
    expect(seen.find('p7')).toHaveLength(2)
    seen.place(`${70 - shown} drums and ${70 - shown} pieces, for want of room`)
  })

  it('leaves out parts last of all, from the end', async () => {
    const kits = Array.from({ length: 100 }, (_, n) => ({
      name: `k${n + 1}`,
      notes: [...struck(60, [n / 10]), ...struck(62, [1, 9]), ...struck(64, [12])],
      drums: new Map([['snare', 62]]),
    }))
    const seen = await see({ ...OVER, lanes: kits })
    expect(seen.height).toBeLessThanOrEqual(1600)
    const shown = seen.find('snare').length
    expect(shown).toBeGreaterThan(30)
    expect(seen.notes()).toHaveLength(2 * shown)
    seen.place(`k${shown}`)
    expect(seen.find(`k${shown + 1}`)).toEqual([])
    seen.place(`${100 - shown} parts and ${2 * shown} drums, for want of room`)
  })
})

describe('names that are too long', () => {
  it('are cut, and leave three quarters of the picture for what is played', async () => {
    const long = { ...KEYS, name: 'The second violins of the northern orchestra, low' }
    const kit: PictureLane = {
      name: 'Percussion of every kind there is in the house',
      drums: new Map([['a drum from very far away', 60]]),
      notes: struck(60, [1, 2]),
    }
    const sections = [
      section('A section with a name as long as this one is', 1, 0, 1),
      section('B', 2, 2, 7),
    ]
    const seen = await see({ ...OVER, sections, lanes: [long, kit] })
    expect(seen.axis(16)(0)).toBeLessThanOrEqual(300)
    const [violins, percussion] = ['The sec', 'Percuss'].map((start) => seen.begins(start))
    const { x, y } = seen.begins('a drum')
    expect(y).toBe(percussion.y)
    expect(x).toBeGreaterThan(percussion.x + widthOf('Percuss', 2))
    expect(violins.y).toBeLessThan(percussion.y)
    // Neither goes on into its lane.
    const written = seen.blocks(violins.y - 3, seen.place('waveform').y - 4, isText)
    expect(Math.max(...written.map((each) => each.x + each.wide))).toBeLessThan(seen.axis(16)(0))
    // The name of the section ends inside its block.
    const block = seen.blocks(seen.begins('A sec').y - 2, seen.begins('A sec').y - 1, isLine)[0]
    const letters = seen.blocks(seen.begins('A sec').y, seen.begins('A sec').y + 14, isText)
    const inBlock = letters.filter((each) => each.x >= block.x && each.x < block.x + block.wide + 2)
    expect(Math.max(...inBlock.map((each) => each.x + each.wide))).toBeLessThan(
      block.x + block.wide,
    )
  })
})

describe('the waveform', () => {
  /** How much of its column is dark, and how high the column is. */
  const at = (seen: Seen, x: number): { power: number; high: number } => {
    const runs = seen.column(x, 'waveform')
    const high = runs.reduce((sum, run) => sum + run.high, 0)
    const darkest = Math.min(...runs.map(({ colour }) => lightness(colour)))
    const dark = runs.filter(({ colour }) => lightness(colour) === darkest)
    return { power: dark.reduce((sum, run) => sum + run.high, 0) / high, high }
  }

  it('has the power inside the peaks', async () => {
    const seen = await see({ audio: sound(16, tone(200, 0.5)) })
    // The power of a sine is a root of two under its peak.
    const { power, high } = at(seen, seen.axis(16)(8))
    expect(power).toBeCloseTo(Math.SQRT1_2, 1)
    expect(high).toBeGreaterThan(60)
    // Half of the full scale is 6 dB under it.
    seen.place('peak -6 dB')
  })

  it('has both channels together', async () => {
    const one = await see({ audio: sound(16, silence, tone(200, 0.5)) })
    // One of two channels has half of the power, which is another root of two less.
    const { power, high } = at(one, one.axis(16)(8))
    expect(power).toBeCloseTo(0.5, 1)
    expect(high).toBeGreaterThan(60)
  })

  it('is higher where it is louder', async () => {
    const seen = await see({ audio: sound(16, (sec) => tone(200, sec < 8 ? 0.1 : 0.5)(sec)) })
    const x = seen.axis(16)
    expect(at(seen, x(4)).high / at(seen, x(12)).high).toBeCloseTo(1 / 5, 1)
  })

  it('is as high all the way where a low tone goes on evenly', async () => {
    const seen = await see({ audio: sound(8, tone(41, 0.5)) })
    const x = seen.axis(8)
    // A column is a third of one wave, so each of them sees another part of it.
    const columns = Array.from({ length: 60 }, (_, n) => at(seen, Math.floor(x(1)) + 13 * n))
    const highs = columns.map(({ high }) => high)
    const powers = columns.map(({ power, high }) => power * high)
    for (const all of [highs, powers]) expect(Math.max(...all) - Math.min(...all)).toBeLessThan(5)
  })

  it('is one line where there is no sound, and says that there is none', async () => {
    const seen = await see({ audio: sound(4, silence) })
    expect(seen.column(700, 'waveform').map(({ high }) => high)).toEqual([1])
    seen.place('silent')
    expect(seen.column(700, 'spectrum')).toEqual([])
  })
})

describe('the spectrum', () => {
  /** The height a frequency is at, told from the names of two others. */
  const heightOf = (seen: Seen, hz: number): number => {
    const [low, high] = ['100 Hz', '10 kHz'].map((name) => middleOfText(seen.place(name)))
    return low + ((high - low) * Math.log10(hz / 100)) / 2
  }

  it('has a sine of 1 kHz as one line, at its height', async () => {
    const seen = await see({ audio: sound(4, tone(1000, 0.5), undefined, 48_000) })
    const lines = seen.column(seen.axis(4)(2), 'spectrum')
    expect(lines).toHaveLength(1)
    // A band is a third of an octave, which is seven dots.
    expect(lines[0].high).toBeLessThan(10)
    expect(apart(middleOf(lines[0]), heightOf(seen, 1000))).toBeLessThan(5)
    expect(apart(middleOf(lines[0]), middleOfText(seen.place('1 kHz')))).toBeLessThan(5)
  })

  it.each([50, 250, 3150, 12_500])('has a sine of %i Hz darkest at its height', async (hz) => {
    const seen = await see({ audio: sound(4, tone(hz, 0.5), undefined, 48_000) })
    const lines = seen.column(seen.axis(4)(2), 'spectrum')
    const [darkest] = lines.sort((a, b) => lightness(a.colour) - lightness(b.colour))
    expect(darkest.high).toBeLessThan(16)
    expect(apart(middleOf(darkest), heightOf(seen, hz))).toBeLessThan(8)
  })

  it('has what is louder darker, by its level under the loudest, and nothing from 60 dB on', async () => {
    // One band of them all, for two seconds at each of these levels.
    const levels = [0, -14, -24, -34, -44, -54, -59, -61]
    const bands = new Float32Array(160 * BANDS)
    for (let row = 0; row < 160; row += 1) {
      bands[row * BANDS + 12] = 0.003 * 10 ** (levels[Math.floor(row / 20)] / 10)
    }
    const seen = await see({ audio: QUIET, bands })
    const x = seen.axis(16)
    const shades = levels.map((_, n) => seen.column(x(2 * n + 1), 'spectrum'))
    expect(shades.map(({ length }) => length)).toEqual([1, 1, 1, 1, 1, 1, 1, 0])
    const light = shades.slice(0, 7).map(([{ colour }]) => lightness(colour))
    expect(light).toEqual(sorted(light))
    expect(new Set(light).size).toBe(6)
    // The colours of its key are the same ones, from the loudest down.
    const [top, end] = [seen.place('loudest').y, seen.place('-60 dB').y + 14]
    const key = seen.blocks(top, end).filter((each) => each.x === SIDE)
    expect(key.map(({ colour }) => lightness(colour))).toEqual([...new Set(light)])
  })

  it('ends where its bands end', async () => {
    const seen = await see({ audio: QUIET, bands: OVER.bands.subarray(0, 80 * BANDS) })
    const x = seen.axis(16)
    expect(seen.column(x(7.9), 'spectrum')).not.toEqual([])
    expect(seen.column(x(8.1), 'spectrum')).toEqual([])
  })
})

describe('the axis of time', () => {
  const times = (seconds: number, step: number, say: (sec: number) => string): [string, number][] =>
    Array.from({ length: Math.ceil(seconds / step - 1e-9) }, (_, n) => [say(n * step), n * step])
  const clocked = (sec: number): string =>
    `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`

  it.each<[string, number, [string, number][]]>([
    ['0.08 s', 0.08, times(0.08, 0.01, (sec) => `${Math.round(sec * 100) / 100} s`)],
    ['16 s', 16, times(16, 2, (sec) => `${sec} s`)],
    ['1:15', 75, times(75, 10, clocked)],
    ['10:00', 600, times(600, 120, clocked)],
  ])('has round times for a sound of %s', async (length, seconds, wanted) => {
    const bands = new Float32Array(Math.ceil(seconds * 10) * BANDS)
    const seen = await see({ audio: sound(seconds, tone(1, 0.5), undefined, 400), bands })
    seen.place(length)
    const x = seen.axis(seconds)
    const { y } = seen.place('time')
    const marks = Array.from({ length: seen.width }, (_, at) => at).filter((at) =>
      isLine(seen.at(at, y + 2)),
    )
    expect(marks).toHaveLength(wanted.length)
    for (const [text, sec] of wanted) {
      const found = seen.find(text, { y: y + 1 })
      expect(found, text).toHaveLength(1)
      expect(apart(found[0].x - 4, x(sec)), text).toBeLessThan(ONE)
    }
  })
})

describe('a picture of anything', () => {
  const noise = (): number => random() - 0.5
  const random = seededRandom(4, 'noise for a picture')
  const bands = Float32Array.from({ length: 160 * BANDS }, () => random() ** 8)

  it.each<[string, Given]>([
    ['a sound of 80 ms', { audio: sound(0.08, tone(900, 0.9)) }],
    ['a single sample', { audio: sound(1 / RATE, () => 0.5), bands: bands.slice(0, BANDS) }],
    [
      'a sound of ten minutes',
      { audio: sound(600, noise, noise, 400), bands: new Float32Array(6000 * BANDS).fill(1) },
    ],
    ['a sound of one channel', { audio: { ...QUIET, channels: [QUIET.channels[0]] }, bands }],
    ['silence', { ...OVER, audio: sound(16, silence), bands: undefined, lanes: [KEYS] }],
    ['a title of 300 characters', { ...OVER, title: 'A long tale. '.repeat(24).slice(0, 300) }],
    [
      'a title in another script',
      { ...OVER, title: '夜の港', lanes: [{ ...KEYS, name: 'Клавиши' }] },
    ],
    ['a piece with thirty parts', { ...OVER, bands, lanes: Array<PictureLane>(30).fill(BASS) }],
    ['a section after its end', { ...OVER, sections: [...SECTIONS, section('C', 9, 16)] }],
    ['an end before that of its last section', { ...OVER, audio: sound(11, tone(220, 0.1)) }],
    [
      'a part with no notes',
      {
        ...OVER,
        lanes: [
          { name: 'rests', notes: [] },
          { ...DRUMS, notes: [] },
        ],
      },
    ],
  ])('has nothing beside it and no number that is none: %s', async (_, of) => {
    const seen = await see(of)
    expect(seen.width).toBe(1200)
    expect(seen.height).toBeLessThanOrEqual(1600)
    const free = [
      ...seen.blocks(0, 10, (c) => c !== WHITE),
      ...seen.blocks(seen.height - 2, seen.height),
    ]
    expect(free).toEqual([])
    const drawn = seen.blocks(0, seen.height, (colour) => colour !== WHITE)
    expect(Math.min(...drawn.map(({ x }) => x))).toBe(SIDE)
    expect(Math.max(...drawn.map(({ x, wide }) => x + wide))).toBe(1200 - SIDE)
    // In the margin nothing is coloured but the keys, which are all twelve wide and at its side.
    const left = seen.axis(1)(0)
    const inMargin = seen.blocks(42, seen.height).filter(({ x }) => x < left)
    expect(inMargin.every(({ x, wide }) => x === SIDE && wide === 12)).toBe(true)
    for (const none of ['NaN', 'Infinity', 'undefined']) expect(seen.find(none)).toEqual([])
    // Through the middle of the waveform runs its power, which is dark: where it was no number there would be none.
    const middle = seen.place('waveform').y + 42
    const power = seen.blocks(middle, middle + 1, (c) => !isGrey(c) && lightness(c) < 100)
    expect(power.map(({ x, wide }) => [x, x + wide])).toEqual([[left, 1200 - SIDE]])
  })

  it.each([NaN, Infinity, -Infinity])(
    'shows the rest of a sound that has %d in it',
    async (none) => {
      const broken = async (value: number): Promise<Uint8Array> => {
        const audio = sound(16, tone(200, 0.5))
        audio.channels[1][100_000] = value
        const rows = Float32Array.from(bands)
        rows[40 * BANDS + 3] = value
        return pictureOf(given({ audio, bands: rows }))
      }
      // It is drawn as if nothing was there.
      expect(differAt(await broken(none), await broken(0))).toBe(-1)
    },
  )

  it('shows what is as short as can be in ten minutes', async () => {
    const audio = sound(600, silence, silence, 400)
    audio.channels[1][300 * 400 + 7] = -0.5
    const bands = new Float32Array(6000 * BANDS)
    bands[3007 * BANDS + 10] = 1
    const seen = await see({ audio, bands })
    const x = seen.axis(600)
    const wave = seen.column(Math.floor(x(300 + 7 / 400)), 'waveform')
    expect(wave.reduce((sum, { high }) => sum + high, 0)).toBeGreaterThan(35)
    expect(seen.column(Math.floor(x(300.7)), 'spectrum')).toHaveLength(1)
    expect(seen.column(Math.floor(x(310)), 'spectrum')).toEqual([])
  })

  it('has only the sound where it is no piece', async () => {
    const seen = await see({ audio: QUIET })
    const names = ['waveform', 'spectrum', 'time'].map((name) => seen.place(name).y)
    expect(names).toEqual(sorted(names))
    for (const name of ['section', 'bar', 'left out', 'notes soft'])
      expect(seen.find(name)).toEqual([])
    expect(seen.height).toBeLessThan(400)
  })

  it('says of a part with no notes that it has none', async () => {
    const seen = await see({ ...OVER, lanes: [{ name: 'rests', notes: [] }, KEYS] })
    expect(seen.notes('rests')).toEqual([])
    expect(seen.place('no notes').y).toBe(seen.place('rests').y)
  })

  it('cuts a long title before what stands beside it, with three dots for the rest', async () => {
    const seen = await see({ ...OVER, title: 'Word '.repeat(60), lanes: [KEYS] })
    const key = seen.place('notes soft').x
    const title = seen
      .blocks(SIDE, SIDE + 21, isText)
      .filter(({ x }) => x < key)
      .sort((a, b) => a.x - b.x)
    const dots = title.slice(-3)
    expect(dots.map(({ y, wide, high }) => [y, wide, high])).toEqual(Array(3).fill([28, 3, 3]))
    expect(dots[2].x + 3).toBeGreaterThan(key - 80)
    expect(dots[2].x + 3).toBeLessThan(key - 20)
  })

  it('is small enough to hand on: three minutes with eight parts, and noise in every band', async () => {
    const audio = sound(180, noise, noise)
    const lanes = Array.from({ length: 8 }, (_, n) => ({
      name: `part ${n}`,
      notes: Array.from({ length: 800 }, () =>
        note(180 * random(), random(), 36 + Math.floor(24 * random()), random()),
      ),
    }))
    const sections = Array.from({ length: 9 }, (_, n) => section('A', 1 + 10 * n, 20 * n, 10))
    const loud = Float32Array.from({ length: 1800 * BANDS }, () => 10 ** (-6 * random()))
    const file = await pictureOf(given({ audio, bands: loud, sections, lanes }))
    expect(file.length).toBeLessThan(120_000)
    expect((await Seen.read(file)).height).toBeLessThan(1100)
  })
})
