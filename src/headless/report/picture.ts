// The picture that a render leaves beside its sound. A model that wrote a
// piece cannot hear it, so it is shown what it made: who plays when, the notes
// of each part, how loud it is over time and where it lies from low to high,
// all over one axis of time. A person gets the same picture beside the file.
// Both look at it once and at about its own size, so no letter is small and
// there are few colours, and what each of them means stands beside it.

import { type PlanarAudio } from '../../core/render/encode'
import { BAND_EDGES, BANDS } from '../piece/bands'
import { dbOf, HOP_SEC } from '../piece/series'
import { laneStrips, TOUCHES } from './lanes'
import { cutTo, heightOf, lettersOf, widthOf, write } from './letters'
import { fill, pngOf, type Sheet, sheetOf } from './png'
import { clock, rounded } from './say'

export interface PictureOf {
  readonly title: string
  readonly audio: PlanarAudio
  /** The power in each band, in rows of `BANDS` for every tenth of a second. */
  readonly bands: Float32Array
  /** Where each section lies. Empty for a sound that is no piece. */
  readonly sections: readonly PictureSection[]
  /** What each part plays. Empty for a sound that is no piece. */
  readonly lanes: readonly PictureLane[]
  /** Whether notes are named with flats, as they are in some keys. Default: with sharps. */
  readonly flats?: boolean
}

export interface PictureSection {
  readonly name: string
  /** The number of its first bar. */
  readonly bar: number
  readonly bars: number
  readonly startSec: number
  readonly endSec: number
  /** The tempo it begins with and ends with. Where they differ its bars are not all as long. */
  readonly tempo?: readonly [from: number, to: number]
}

export interface PictureLane {
  readonly name: string
  readonly notes: readonly PictureNote[]
  /** Its drums, where it is a kit: the note each is struck by, and its name. */
  readonly drums?: ReadonlyMap<string, number>
  /** What stands for notes where it plays a recording, as the pieces it is cut into: by name, the lowest row first. */
  readonly pieces?: ReadonlyMap<string, number>
}

export interface PictureNote {
  readonly atSec: number
  readonly durSec: number
  readonly note: number
  /** How hard it is struck, 0 to 1. */
  readonly gain: number
}

// --- The sheet --------------------------------------------------------------------

const WIDTH = 1200
const MOST_HIGH = 1600
/** What stays free around everything. */
const EDGE = 10
/** How large a dot of a letter is. */
const SMALL = 2
const LARGE = 3
/** The height of the title's line. */
const TITLE = 42

/**
 * Every colour there is. Letters and lines are grey. What sounds is blue, in
 * even steps from light to dark, so who sees no hue reads the same picture.
 */
const TABLE = {
  ground: 0xffffff,
  block: 0xe9e9e9,
  line: 0xdcdcdc,
  edge: 0xa8a8a8,
  small: 0x595959,
  ink: 0x191919,
  faint: 0xcbe0fd,
  pale: 0x95bdf4,
  light: 0x609ae7,
  middle: 0x2876d6,
  dark: 0x0555ab,
  deep: 0x033975,
} as const
export type Colour = keyof typeof TABLE
const COLOURS = Object.keys(TABLE)

/** One strip of the picture, as wide as all of it. Heights count from its top. */
export interface Strip {
  readonly name: string
  readonly high: number
  /** Small names at the end of the margin, and the height their middle is at. Default: beside the name. */
  readonly marks?: readonly { readonly text: string; readonly middle?: number }[]
  /** What its colours mean, under its name. */
  readonly key?: readonly {
    readonly colour: Colour
    readonly text?: string
    readonly middle: number
  }[]
  /** Whether a thin line parts it from the strip above it. */
  readonly apart?: boolean
  /** Whether the lines of the bars run through it. */
  readonly ruled?: boolean
  /** Draws what is right of the margin. */
  readonly draw: (paint: Paint, axis: Axis) => void
}

/** Draws on one strip. */
export interface Paint {
  readonly fill: (x: number, y: number, wide: number, high: number, colour: Colour) => void
  /** Writes small letters, as many as there is room for. */
  readonly write: (text: string, x: number, y: number, colour: Colour, room?: number) => void
}

/** Where in the picture a moment is. */
export interface Axis {
  /** The first column right of the margin, and the one after the last. */
  readonly from: number
  readonly to: number
  readonly seconds: number
  /** The column a moment falls in. One before the start or past the end is held inside. */
  readonly column: (sec: number) => number
}

/** The picture as the bytes of a PNG file. */
export async function pictureOf(of: PictureOf): Promise<Uint8Array> {
  const { audio, flats = false } = of
  const seconds = Math.max(1, audio.channels[0].length) / audio.sampleRate
  // A sound ends where it has rung out, and what is written may go on after that.
  const sections = of.sections.filter(
    ({ startSec, endSec }) => Math.max(0, startSec) < Math.min(seconds, endSec),
  )
  const lanes = of.lanes.map((lane) => ({
    ...lane,
    notes: lane.notes.filter(({ atSec, durSec }) => atSec < seconds && atSec + durSec > 0),
  }))
  const above = sectionStrips(sections)
  const under = [waveStrip(audio), spectrumStrip(of.bands), timeStrip()]
  const room = MOST_HIGH - TITLE - EDGE - highOf([...above, ...under])
  const strips = [...above, ...laneStrips(lanes, room, flats), ...under]

  const [from, to] = [marginOf(strips), WIDTH - EDGE]
  const column = (sec: number): number =>
    // A hair under a whole column is that column, whatever sum the moment came from.
    Math.max(from, Math.min(to, from + Math.floor((sec / seconds) * (to - from) + 1e-6)))
  const axis: Axis = { from, to, seconds, column }
  const lines = linesOf(sections, axis)

  const sheet = sheetOf(WIDTH, TITLE + highOf(strips) + EDGE)
  const struck = lanes.some(({ notes }) => notes.length > 0)
  drawTitle(sheet, of.title, seconds, struck)
  let top = TITLE
  for (const strip of strips) {
    const paint = paintOn(sheet, top)
    if (strip.apart) paint.fill(EDGE, 0, WIDTH - 2 * EDGE, 1, 'line')
    for (const { x, first } of strip.ruled ? lines : []) {
      paint.fill(x, 0, 1, strip.high, first ? 'edge' : 'line')
    }
    drawMargin(paint, strip, from)
    strip.draw(paint, axis)
    top += strip.high
  }
  return pngOf(sheet, Object.values(TABLE))
}

const highOf = (strips: readonly Strip[]): number => strips.reduce((sum, { high }) => sum + high, 0)

const paintOn = (sheet: Sheet, top: number): Paint => ({
  fill: (x, y, wide, high, colour) => fill(sheet, x, top + y, wide, high, COLOURS.indexOf(colour)),
  write: (text, x, y, colour, room = Infinity) =>
    write(sheet, cutTo(lettersOf(text), room, SMALL), x, top + y, SMALL, COLOURS.indexOf(colour)),
})

/** How wide a text is in small letters. */
const wideOf = (text: string): number => widthOf(lettersOf(text), SMALL)

/** The title, and at the end of its line how long the sound is and what the colours of notes mean. */
function drawTitle(sheet: Sheet, title: string, seconds: number, struck: boolean): void {
  const paint = paintOn(sheet, EDGE + heightOf(LARGE) - heightOf(SMALL))
  let x = WIDTH - EDGE
  const before = (text: string): void => {
    x -= wideOf(text)
    paint.write(text, x, 0, 'small')
  }
  before(seconds < 60 ? `${Number(seconds.toPrecision(3))} s` : clock(Math.round(seconds)))
  if (struck) {
    x -= 30
    before('hard')
    x -= 6
    for (const [, colour] of [...TOUCHES].reverse()) {
      x -= 16
      paint.fill(x, 0, 14, 14, colour)
    }
    x -= 8
    before('notes soft')
  }
  const letters = cutTo(lettersOf(title), x - 30 - EDGE, LARGE)
  write(sheet, letters, EDGE, EDGE, LARGE, COLOURS.indexOf('ink'))
}

// --- The margin -------------------------------------------------------------------

/** It is as wide as its names need, and no wider than this. */
const MOST_MARGIN = 300
/** How far under the top of its strip a name is. */
const NAME = 4
/** Between a name and the marks beside it, and from those to what is drawn. */
const APART = 22
const BESIDE = 8
/** The marks get twelve letters at the most, and what they leave goes to the name. */
const MOST_MARKS = widthOf('x'.repeat(12), SMALL)
/** A colour in a key, and from where it begins to the text beside it. */
const KEY = { wide: 12, high: 10, text: 18 }

const marksWide = ({ marks = [] }: Strip): number =>
  Math.min(
    MOST_MARKS,
    marks.reduce((most, { text }) => Math.max(most, wideOf(text)), 0),
  )

/** How wide the margin has to be for every name, up to the most there is for one. */
const marginOf = (strips: readonly Strip[]): number =>
  strips.reduce((most, strip) => {
    const marks = marksWide(strip)
    const needs = EDGE + wideOf(strip.name) + (marks > 0 ? APART + marks : 0) + BESIDE
    return Math.min(MOST_MARGIN, Math.max(most, needs))
  }, 0)

function drawMargin(paint: Paint, strip: Strip, margin: number): void {
  const marks = marksWide(strip)
  const room = margin - EDGE - BESIDE - (marks > 0 ? APART + marks : 0)
  paint.write(strip.name, EDGE, NAME, 'ink', room)
  const half = heightOf(SMALL) / 2
  for (const { text, middle = NAME + half } of strip.marks ?? []) {
    const x = margin - BESIDE - Math.min(marks, wideOf(text))
    paint.write(text, x, Math.round(middle - half), 'small', marks)
  }
  for (const { colour, text = '', middle } of strip.key ?? []) {
    paint.fill(EDGE, middle - KEY.high / 2, KEY.wide, KEY.high, colour)
    paint.write(text, EDGE + KEY.text, middle - half, 'small')
  }
}

// --- Sections and bars ------------------------------------------------------------

/** Two lines of the bars are no closer than this. */
const LEAST_BAR = 24
/** And two lines where sections begin no closer than this. */
const LEAST_SECTION = 4
/** Between the numbers of two bars: as much as a letter takes. */
const SPACE = 12

interface BarLine {
  readonly x: number
  /** Whether a section begins there. */
  readonly first: boolean
  /** The number of its bar, where one is written. */
  readonly number?: string
}

function sectionStrips(sections: readonly PictureSection[]): Strip[] {
  if (sections.length === 0) return []
  return [
    {
      ...{ name: 'section', high: 24 },
      draw: (paint, { column }) => {
        for (const { name, startSec, endSec } of sections) {
          const from = column(startSec)
          const wide = Math.max(1, column(endSec) - from - 2)
          paint.fill(from, 0, wide, 22, 'block')
          // Up to the end of its block: a letter more says more than the space after it.
          paint.write(name, from + 4, 4, 'ink', wide - 4)
        }
      },
    },
    {
      ...{ name: 'bar', high: 22, ruled: true },
      draw: (paint, axis) => {
        // From the last to the first: a section shorter than its number leaves the room to the next.
        let free = axis.to
        for (const { x, number } of linesOf(sections, axis).reverse()) {
          if (number === undefined || x + 4 + wideOf(number) > free) continue
          paint.write(number, x + 4, 4, 'small')
          free = x + 4 - SPACE
        }
      },
    },
  ]
}

/**
 * A line at every bar of a section, or at every second, fourth and so on where
 * they would be too close, and a number at each line, or again at every second
 * and so on. Both steps stay the same all through a section, so who counts the
 * bars from one number to the next counts right.
 */
function linesOf(
  sections: readonly PictureSection[],
  { from, to, seconds, column }: Axis,
): BarLine[] {
  const perSec = (to - from) / seconds
  const lines: BarLine[] = []
  let last = -Infinity
  for (const { bar, bars, startSec, endSec, tempo } of sections) {
    const at = (n: number): number => startSec + (endSec - startSec) * timeShare(n / bars, tempo)
    /** How many bars, of 1, 2, 4 and so on, are this wide. Where the tempo changes they are narrowest at one end. */
    const barsIn = (dots: number): number => {
      const least = dots / perSec
      let count = 1
      while (count < bars && Math.min(at(count) - startSec, endSec - at(bars - count)) < least)
        count *= 2
      return count
    }
    const everyLine = barsIn(LEAST_BAR)
    const everyNumber = barsIn(Math.max(LEAST_BAR, wideOf(String(bar + bars - 1)) + SPACE))
    for (let n = 0; n < bars; n += everyLine) {
      const [sec, first] = [at(n), n === 0]
      const room = (first ? sec - last : endSec - sec) * perSec
      if (room < (first ? LEAST_SECTION : LEAST_BAR) || sec >= seconds) continue
      const numbered = n % everyNumber === 0
      lines.push({ x: column(sec), first, ...(numbered && { number: String(bar + n) }) })
      last = sec
    }
  }
  return lines
}

/** The share of its time that a section has gone through once it is this far in its beats. */
function timeShare(beats: number, [from, to]: readonly [number, number] = [1, 1]): number {
  const grows = to / from - 1
  return Math.abs(grows) < 1e-6 ? beats : Math.log1p(beats * grows) / Math.log1p(grows)
}

// --- The sound --------------------------------------------------------------------

/** How far the waveform reaches from its middle. */
const WAVE = 40
/** Power is taken over this much of a sound at least: in less there is no whole wave. */
const POWER_SEC = 0.02

/** What is no number in a sound that went wrong, or has no end, is left out. The rest of it is there to be seen. */
const finite = (value: number): number => (Number.isFinite(value) ? value : 0)

/** All channels together: how far they swing, and the power inside that. */
function waveStrip({ channels, sampleRate }: PlanarAudio): Strip {
  let peak = 0
  for (const channel of channels) {
    // By index: it is the whole of a render, and an iterator takes several times as long.
    for (let i = 0, count = channel.length; i < count; i += 1) {
      peak = Math.max(peak, Math.abs(finite(channel[i])))
    }
  }
  return {
    ...{ name: 'waveform', high: 2 * WAVE + 12, apart: true, ruled: true },
    marks: peak > 0 ? [] : [{ text: 'silent' }],
    key:
      peak > 0
        ? [
            { colour: 'light', text: `peak ${rounded(dbOf(peak), 0)} dB`, middle: 35 },
            { colour: 'dark', text: 'power', middle: 55 },
          ]
        : [],
    draw: (paint, { from: left, to: right }) => {
      const wide = right - left
      const frames = channels[0].length
      const [lows, highs] = [new Float32Array(wide), new Float32Array(wide)]
      const sums = new Float64Array(wide + 1)
      for (let x = 0; x < wide; x += 1) {
        const from = Math.floor((x * frames) / wide)
        const to = Math.max(from + 1, Math.floor(((x + 1) * frames) / wide))
        let sum = 0
        for (const channel of channels) {
          for (let i = from; i < to; i += 1) {
            const value = finite(channel[i])
            if (value < lows[x]) lows[x] = value
            else if (value > highs[x]) highs[x] = value
            sum += value * value
          }
        }
        sums[x + 1] = sums[x] + sum / ((to - from) * channels.length)
      }
      const around = Math.round((POWER_SEC * sampleRate * wide) / frames / 2)
      const scale = peak > 0 ? WAVE / peak : 0
      const draw = (x: number, low: number, high: number, colour: Colour): void => {
        const [above, under] = [Math.round(high * scale), Math.round(low * scale)]
        paint.fill(left + x, 6 + WAVE - above, 1, above - under + 1, colour)
      }
      // In a short sound a column is less than a wave and sees only a part of its
      // swing, so it takes in the columns beside it.
      const beside = Math.min(1, around)
      for (let x = 0; x < wide; x += 1) {
        const [a, b] = [Math.max(0, x - around), Math.min(wide, x + around + 1)]
        const power = Math.sqrt((sums[b] - sums[a]) / (b - a))
        const low = Math.min(...lows.subarray(Math.max(0, x - beside), x + beside + 1))
        const high = Math.max(...highs.subarray(Math.max(0, x - beside), x + beside + 1))
        draw(x, low, high, 'light')
        draw(x, Math.max(low, -power), Math.min(high, power), 'dark')
      }
    },
  }
}

const SPECTRUM = 180
/** How far under the loudest anything is shown, in dB, and the colours from the loudest down. */
const RANGE = 60
const LEVELS: readonly Colour[] = ['deep', 'dark', 'middle', 'light', 'pale', 'faint']
const NAMED: readonly (readonly [text: string, hz: number])[] = [
  ['10 kHz', 10_000],
  ['1 kHz', 1000],
  ['100 Hz', 100],
]

/** Where the sound lies from low to high over time. */
function spectrumStrip(bands: Float32Array): Strip {
  const [lowest, highest] = [BAND_EDGES[0], BAND_EDGES[BANDS]]
  const down = (hz: number): number =>
    6 + Math.round((SPECTRUM * Math.log(highest / hz)) / Math.log(highest / lowest))
  const named: Record<number, string> = { 0: 'loudest', [LEVELS.length - 1]: `-${RANGE} dB` }
  return {
    ...{ name: 'spectrum', high: SPECTRUM + 10 },
    marks: NAMED.map(([text, hz]) => ({ text, middle: down(hz) })),
    // Its two texts are on lines of their own, or they would be read with a frequency.
    key: LEVELS.map((colour, step) => ({ colour, text: named[step], middle: 50 + 12 * step })),
    draw: (paint, { from: left, to: right, seconds }) => {
      for (const [, hz] of NAMED) paint.fill(left - 6, down(hz), 5, 1, 'edge')
      let loudest = 0
      for (const power of bands) loudest = Math.max(loudest, finite(power))
      const rows = bands.length / BANDS
      const perColumn = seconds / HOP_SEC / (right - left)
      for (let x = 0; x < right - left; x += 1) {
        const from = Math.floor(x * perColumn + 1e-6)
        const to = Math.min(rows, Math.max(from + 1, Math.floor((x + 1) * perColumn + 1e-6)))
        for (let band = 0; band < BANDS; band += 1) {
          let power = 0
          for (let row = from; row < to; row += 1) {
            power = Math.max(power, finite(bands[row * BANDS + band]))
          }
          const under = -10 * Math.log10(power / loudest)
          // A silence has no loudest, and then this is no number either.
          if (!(under < RANGE)) continue
          const colour = LEVELS[Math.floor((under / RANGE) * LEVELS.length)]
          const top = down(BAND_EDGES[band + 1])
          paint.fill(left + x, top, 1, down(BAND_EDGES[band]) - top, colour)
        }
      }
    },
  }
}

// --- Time -------------------------------------------------------------------------

/** Two times on the axis are no closer than this, which is as much as the longest of them takes. */
const LEAST_TIME = 100
const STEPS = [10, 15, 30, 60, 120, 300, 600, 1800]

function timeStrip(): Strip {
  return {
    ...{ name: 'time', high: 24 },
    draw: (paint, { from, to, seconds, column }) => {
      paint.fill(from, 0, to - from, 1, 'edge')
      const step = stepOver((LEAST_TIME * seconds) / (to - from))
      for (let n = 0; n * step < seconds; n += 1) {
        const x = column(n * step)
        paint.fill(x, 0, 1, 8, 'edge')
        const text = seconds < 60 ? `${Number((n * step).toPrecision(6))} s` : clock(n * step)
        // The last one may have no room before the end.
        if (x + 4 + wideOf(text) <= to) paint.write(text, x + 4, 5, 'small')
      }
    },
  }
}

/** The least round number of seconds that is no less than this. */
function stepOver(least: number): number {
  const ten = 10 ** Math.floor(Math.log10(least))
  const round = least <= 5 ? [ten, 2 * ten, 5 * ten, 10 * ten] : STEPS
  return round.find((step) => step >= least) ?? Math.ceil(least / 3600) * 3600
}
