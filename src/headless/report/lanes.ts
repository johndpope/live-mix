// The lanes of the picture, one for each part: a bar for each of its notes,
// where it is a kit a row for each of its drums, and where it is a recording a
// row for each of the pieces it is cut into. All of them have to fit on one
// picture, so with many parts each is lower, and of many rows those played least
// are thin and have no name. What plays is drawn all the same, however small.

import { pitchName } from '../music'
import { counted } from '../say'
import { type Axis, type Colour, type PictureLane, type PictureNote, type Strip } from './picture'

/** How hard a note is struck, at the most, to have each colour. */
export const TOUCHES: readonly (readonly [upTo: number, colour: Colour])[] = [
  [0.3, 'light'],
  [0.57, 'middle'],
  [0.84, 'dark'],
  [Infinity, 'deep'],
]

/**
 * The least that a lane, and one row of it, is high: its name can still be
 * read, and is free of the letters that hang from the one above it.
 */
const ROW = 20
/** From the top of a name to its middle. */
const HALF = 7
/** What a lane has free above its notes and under them. */
const ABOVE = 4
const BELOW = 3
/** A semitone is this high where there is room. */
const SEMITONE = 4
/** Two names over each other need this much. */
const TWO_NAMES = 2 * HALF + 18
/** The most that a lane is high when there are few, and when there are many. */
const HIGHEST = [180, 60] as const
/** Up to ten lanes are no higher than this together, so that the picture is seen at about its own size. */
const TOGETHER = 600

/** No note is narrower or thinner than this. */
const LEAST = 2
const THICK = 3
/** How far apart two starts have to be to be told apart: a note as narrow as can be, and a free dot. */
const TOLD_APART = LEAST + 1
/** A row with no name is this high where there is room: what stands in it as thin as can be, and a free dot. */
const THIN = LEAST + 1
/** What is under the rows with a name is no lower than this, or what it says would touch the name below it. */
const LEAST_UNDER = 10
/** How high what stands in a row of its own is, and how wide the stroke of a drum. */
const IN_ROW = 10
const STROKE = 4

/** What is struck on one pitch. */
type Pitch = readonly [pitch: number, notes: readonly PictureNote[]]

interface Lane {
  readonly name: string
  /** The highest first. */
  readonly pitches: readonly Pitch[]
  /** What each pitch is, where it has a row of its own. */
  readonly rows?: 'drum' | 'piece'
  readonly nameOf: (pitch: number) => string
  readonly pedal?: PictureLane['pedal']
}

/** How much of the lanes there is room for. */
interface Fit {
  /** The most that a lane of notes is high. */
  readonly high: number
  /** The most rows with a name that one part has. */
  readonly rows: number
  /** The most that its rows without a name are high together, and the line of a pedal. */
  readonly under: number
  readonly parts: number
}

/**
 * A strip for each part, and one more that counts what is left out. Together
 * they are no higher than `room`. Their notes are named with flats or with sharps.
 */
export function laneStrips(parts: readonly PictureLane[], room: number, flats: boolean): Strip[] {
  const lanes = parts.map((part) => laneOf(part, flats))
  const fit = fitOf(lanes, room)
  const shown = lanes.slice(0, fit.parts)
  return [...shown.map((lane) => stripOf(lane, fit)), ...leftOut(lanes, fit)]
}

function laneOf({ name, notes, drums, pieces, pedal }: PictureLane, flats: boolean): Lane {
  const pitches = new Map<number, PictureNote[]>()
  for (const note of notes) {
    const same = pitches.get(note.note)
    if (same) same.push(note)
    else pitches.set(note.note, [note])
  }
  const rows = new Map([...(drums ?? pieces ?? [])].map(([row, pitch]) => [pitch, row]))
  return {
    name,
    pitches: [...pitches].sort(([a], [b]) => b - a),
    rows: drums ? 'drum' : pieces && 'piece',
    nameOf: (pitch) => rows.get(pitch) ?? pitchName(pitch, flats),
    pedal,
  }
}

// --- What fits --------------------------------------------------------------------

/**
 * Lower lanes first, then fewer rows with a name in each, and then less under
 * those. As many parts as a piece can have all fit so. Of more the last go.
 */
function fitOf(lanes: readonly Lane[], room: number): Fit {
  let fit: Fit = {
    high: Math.max(HIGHEST[1], Math.min(HIGHEST[0], TOGETHER / lanes.length)),
    rows: lanes.reduce((most, { pitches }) => Math.max(most, pitches.length), 1),
    under: lanes.reduce((most, { pitches }) => Math.max(most, pitches.length * THIN), ROW),
    parts: lanes.length,
  }
  const over = (): boolean => {
    const highs = lanes
      .slice(0, fit.parts)
      .map((lane) => ABOVE + highOf(lane, fit) + underOf(lane, fit) + BELOW)
    const all = [...highs, ...leftOut(lanes, fit).map(({ high }) => high)]
    return all.reduce((sum, high) => sum + high, 0) > room
  }
  while (fit.high > ROW && over()) fit = { ...fit, high: Math.max(ROW, fit.high - 1) }
  while (fit.rows > 1 && over()) fit = { ...fit, rows: fit.rows - 1 }
  while (fit.under > LEAST_UNDER && over()) fit = { ...fit, under: fit.under - 1 }
  while (fit.parts > 0 && over()) fit = { ...fit, parts: fit.parts - 1 }
  return fit
}

/** How high the notes of a lane are together, or its rows with a name, in whole dots. */
function highOf({ pitches, rows }: Lane, fit: Fit): number {
  if (rows) return ROW * Math.max(1, Math.min(fit.rows, pitches.length))
  if (pitches.length < 2) return ROW
  const semitones = pitches[0][0] - pitches[pitches.length - 1][0]
  return Math.floor(Math.min(fit.high, Math.max(TWO_NAMES, semitones * SEMITONE + 2 * HALF)))
}

/** How high its rows without a name are together, which are under those. */
function restOf({ pitches, rows }: Lane, fit: Fit): number {
  const others = rows ? pitches.length - fit.rows : 0
  return others > 0 ? Math.min(fit.under, Math.max(ROW, others * THIN)) : 0
}

/** How high the line of its pedal is, which is under everything else. */
const pedalOf = ({ pedal }: Lane, fit: Fit): number => (pedal ? Math.min(fit.under, ROW) : 0)

const underOf = (lane: Lane, fit: Fit): number => restOf(lane, fit) + pedalOf(lane, fit)

/** A strip that says how many parts are not in the picture, or none. */
function leftOut(lanes: readonly Lane[], fit: Fit): Strip[] {
  const count = lanes.length - fit.parts
  if (count === 0) return []
  return [
    {
      ...{ name: 'left out', high: ABOVE + ROW + BELOW, apart: true },
      draw: (paint, { from }) =>
        paint.write(`${counted(count, 'part')}, for want of room`, from, ABOVE, 'ink'),
    },
  ]
}

// --- One lane ---------------------------------------------------------------------

/** What stands in the margin of a lane, and what is drawn beside it. */
type Shown = Pick<Strip, 'marks' | 'draw'>

function stripOf(lane: Lane, fit: Fit): Strip {
  const high = highOf(lane, fit)
  const shown = shownOf(lane, fit, high)
  const [rest, line] = [restOf(lane, fit), pedalOf(lane, fit)]
  return {
    ...{ name: lane.name, high: ABOVE + high + rest + line + BELOW, apart: true, ruled: true },
    ...(lane.pedal ? withPedal(shown, lane.pedal, ABOVE + high + rest + line / 2) : shown),
  }
}

function shownOf(lane: Lane, fit: Fit, high: number): Shown {
  if (lane.pitches.length === 0) return { marks: [{ text: 'no notes' }], draw: () => undefined }
  return lane.rows ? rowsOf(lane, fit.rows, restOf(lane, fit)) : notesOf(lane, high)
}

/**
 * A row for each drum that is struck, or for each piece of a recording. Where
 * there are more than `most`, those played most have one with a name, and the
 * others a thin one each under them, `rest` high together. How long a drum rings
 * is left out, since it says nothing of when it is struck.
 */
function rowsOf({ pitches, rows: what, nameOf }: Lane, most: number, rest: number): Shown {
  const stroke = what === 'drum' ? STROKE : undefined
  const byPlays = [...pitches].sort(([, a], [, b]) => b.length - a.length)
  const inOrder = (some: readonly Pitch[]): Pitch[] => [...some].sort(([a], [b]) => b - a)
  const rows = inOrder(byPlays.slice(0, most)).map(([pitch, notes], row) => ({
    ...{ notes, text: nameOf(pitch) },
    middle: ABOVE + HALF + row * ROW,
  }))
  const others = inOrder(byPlays.slice(most))
  const [top, slot] = [ABOVE + rows.length * ROW, rest / Math.max(1, others.length)]
  const thick = thickIn(slot)
  return {
    marks:
      others.length > 0
        ? [...rows, { text: `${others.length} more`, middle: top + rest / 2 }]
        : rows,
    draw: (paint, axis) => {
      const fill = (notes: readonly PictureNote[], y: number, high: number): void => {
        for (const [x, wide, colour] of barsOf(notes, axis, stroke)) {
          paint.fill(x, y, wide, high, colour)
        }
      }
      for (const { notes, middle } of rows) fill(notes, middle - IN_ROW / 2, IN_ROW)
      others.forEach(([, notes], row) => {
        fill(notes, top + Math.round((row + 0.5) * slot - thick / 2), thick)
      })
    },
  }
}

/** How thick a bar is that has so much height to itself. */
const thickIn = (slot: number): number => Math.max(LEAST, Math.min(THICK, Math.floor(slot) - 1))

/**
 * A bar for each note, higher where the note is. The highest and the lowest are
 * named, each beside its own line. Where the lane is too low for two names they
 * stand in one, and the notes have all of its height.
 */
function notesOf({ pitches, nameOf }: Lane, high: number): Shown {
  const [highest, lowest] = [pitches[0][0], pitches[pitches.length - 1][0]]
  const oneLine = highest > lowest && high < TWO_NAMES
  const edge = oneLine ? THICK / 2 : HALF
  const slot = (high - 2 * edge) / Math.max(1, highest - lowest)
  const thick = thickIn(slot)
  const middleOf = (pitch: number): number => ABOVE + edge + (highest - pitch) * slot
  return {
    marks: oneLine
      ? [{ text: `${nameOf(lowest)}-${nameOf(highest)}` }]
      : [...new Set([highest, lowest])].map((pitch) => ({
          ...{ text: nameOf(pitch), middle: middleOf(pitch) },
        })),
    draw: (paint, axis) => {
      for (const [pitch, notes] of pitches) {
        const y = Math.round(middleOf(pitch) - thick / 2)
        for (const [x, wide, colour] of barsOf(notes, axis)) paint.fill(x, y, wide, thick, colour)
      }
    },
  }
}

/**
 * What is struck on one pitch, as bars from a column on. Of what sounds at once
 * the hardest is seen. Between two starts that can be told apart a column stays
 * free, and nearer ones make one bar. By their columns alone every third or
 * fourth of those would have a free one before it, and they would look like a
 * few long notes.
 */
function* barsOf(
  notes: readonly PictureNote[],
  { from: left, to: right, seconds, column }: Axis,
  stroke?: number,
): Generator<readonly [x: number, wide: number, colour: Colour]> {
  const wide = right - left
  const touch = new Uint8Array(wide)
  let [last, before] = [-Infinity, -Infinity]
  for (const { atSec, durSec, gain } of [...notes].sort((a, b) => a.atSec - b.atSec)) {
    const from = Math.min(wide - LEAST, column(atSec) - left)
    const to = from + (stroke ?? Math.max(LEAST, column(atSec + durSec) - left - from))
    const hard = 1 + TOUCHES.findIndex(([upTo]) => gain <= upTo)
    // A stroke has no length of its own, so it ends at the latest where the next one begins.
    if (stroke && from > last) touch.fill(0, from)
    for (let x = from; x < Math.min(wide, to); x += 1) touch[x] = Math.max(touch[x], hard)
    const at = (atSec / seconds) * wide
    if (from - last >= TOLD_APART && at - before > TOLD_APART - 1e-6) touch[from - 1] = 0
    else if (from > last) touch[from - 1] ||= hard
    ;[last, before] = [from, at]
  }
  for (let from = 0; from < wide;) {
    let to = from + 1
    while (to < wide && touch[to] === touch[from]) to += 1
    if (touch[from] > 0) yield [left + from, to - from, TOUCHES[touch[from] - 1][1]]
    from = to
  }
}

// --- Its pedal --------------------------------------------------------------------

/** How thick the line of a pedal is that is all the way down. */
const PEDAL = 6
/** What is free in it at least where the pedal is up, however short that is. */
const FREE = 2

/** The same lane with a line under it where the pedal is down, as thick as that is deep. */
function withPedal(
  { marks = [], draw }: Shown,
  pedal: NonNullable<Lane['pedal']>,
  middle: number,
): Shown {
  return {
    marks: [...marks, { text: 'pedal', middle }],
    draw: (paint, axis) => {
      draw(paint, axis)
      let [end, endSec] = [-Infinity, -Infinity]
      for (const { atSec, durSec, depth } of pedal) {
        const isAnew = atSec > endSec + 1e-6
        const from = isAnew ? Math.max(axis.column(atSec), end + FREE) : end
        const to = axis.column(atSec + durSec)
        if (to <= from) continue
        const thick = Math.max(1, Math.round(PEDAL * depth))
        paint.fill(from, middle - Math.ceil(thick / 2), to - from, thick, 'small')
        ;[end, endSec] = [to, atSec + durSec]
      }
    },
  }
}
