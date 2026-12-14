// The lanes of the picture, one for each part: a bar for each of its notes,
// and where it is a kit a row for each of its drums. All of them have to fit
// on one picture, so with many parts each is lower, and what there is no room
// for is counted.

import { pitchName } from '../music'
import { listed } from '../names'
import { type Axis, type Colour, type PictureLane, type PictureNote, type Strip } from './picture'

/** How hard a note is struck, at the most, to have each colour. */
export const TOUCHES: readonly (readonly [upTo: number, colour: Colour])[] = [
  [0.3, 'light'],
  [0.57, 'middle'],
  [0.84, 'dark'],
  [Infinity, 'deep'],
]

/**
 * The least that a lane, and the row of a drum, is high: its name can still be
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
/** A stroke of a drum. How long it rings is left out, since it says nothing of when it is struck. */
const STROKE = { wide: 4, high: 10 }

/** What is struck on one pitch. */
type Pitch = readonly [pitch: number, notes: readonly PictureNote[]]

interface Lane {
  readonly name: string
  /** The highest first. */
  readonly pitches: readonly Pitch[]
  /** Whether each pitch is a drum. */
  readonly kit: boolean
  readonly nameOf: (pitch: number) => string
}

/** How much of the lanes there is room for. */
interface Fit {
  /** The most that a lane of notes is high. */
  readonly high: number
  /** The most drums that one kit shows. */
  readonly drums: number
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

function laneOf({ name, notes, drums }: PictureLane, flats: boolean): Lane {
  const pitches = new Map<number, PictureNote[]>()
  for (const note of notes) {
    const same = pitches.get(note.note)
    if (same) same.push(note)
    else pitches.set(note.note, [note])
  }
  const struck = new Map([...(drums ?? [])].map(([drum, pitch]) => [pitch, drum]))
  return {
    name,
    pitches: [...pitches].sort(([a], [b]) => b - a),
    kit: drums !== undefined,
    nameOf: (pitch) => struck.get(pitch) ?? pitchName(pitch, flats),
  }
}

// --- What fits --------------------------------------------------------------------

/** Lower lanes first, then fewer drums in each kit, then fewer parts. */
function fitOf(lanes: readonly Lane[], room: number): Fit {
  let fit: Fit = {
    high: Math.max(HIGHEST[1], Math.min(HIGHEST[0], TOGETHER / lanes.length)),
    drums: lanes.reduce((most, { pitches }) => Math.max(most, pitches.length), 1),
    parts: lanes.length,
  }
  const over = (): boolean => {
    const highs = lanes.slice(0, fit.parts).map((lane) => ABOVE + highOf(lane, fit) + BELOW)
    const all = [...highs, ...leftOut(lanes, fit).map(({ high }) => high)]
    return all.reduce((sum, high) => sum + high, 0) > room
  }
  while (fit.high > ROW && over()) fit = { ...fit, high: Math.max(ROW, fit.high - 1) }
  while (fit.drums > 1 && over()) fit = { ...fit, drums: fit.drums - 1 }
  while (fit.parts > 0 && over()) fit = { ...fit, parts: fit.parts - 1 }
  return fit
}

/** How high the notes or the drums of a lane are together, in whole dots. */
function highOf({ pitches, kit }: Lane, fit: Fit): number {
  if (kit) return ROW * Math.max(1, Math.min(fit.drums, pitches.length))
  if (pitches.length < 2) return ROW
  const semitones = pitches[0][0] - pitches[pitches.length - 1][0]
  return Math.floor(Math.min(fit.high, Math.max(TWO_NAMES, semitones * SEMITONE + 2 * HALF)))
}

/** A strip that says what is not in the picture, or none. */
function leftOut(lanes: readonly Lane[], fit: Fit): Strip[] {
  const drums = lanes
    .slice(0, fit.parts)
    .map((lane) => (lane.kit ? Math.max(0, lane.pitches.length - fit.drums) : 0))
  const counts: [number, string][] = [
    [lanes.length - fit.parts, 'part'],
    [drums.reduce((sum, count) => sum + count, 0), 'drum'],
  ]
  const said = counts
    .filter(([count]) => count > 0)
    .map(([count, what]) => `${count} ${what}${count > 1 ? 's' : ''}`)
  if (said.length === 0) return []
  return [
    {
      ...{ name: 'left out', high: ABOVE + ROW + BELOW, apart: true },
      draw: (paint, { from }) =>
        paint.write(`${listed(said)}, for want of room`, from, ABOVE, 'ink'),
    },
  ]
}

// --- One lane ---------------------------------------------------------------------

/** What stands in the margin of a lane, and what is drawn beside it. */
type Shown = Pick<Strip, 'marks' | 'draw'>

function stripOf(lane: Lane, fit: Fit): Strip {
  const high = highOf(lane, fit)
  return {
    ...{ name: lane.name, high: ABOVE + high + BELOW, apart: true, ruled: true },
    ...shownOf(lane, fit, high),
  }
}

function shownOf(lane: Lane, fit: Fit, high: number): Shown {
  if (lane.pitches.length === 0) return { marks: [{ text: 'no notes' }], draw: () => undefined }
  return lane.kit ? drumsOf(lane, fit.drums) : notesOf(lane, high)
}

/** A row for each drum that is struck. Where there are more than `most`, those struck most. */
function drumsOf({ pitches, nameOf }: Lane, most: number): Shown {
  const rows = [...pitches]
    .sort(([, a], [, b]) => b.length - a.length)
    .slice(0, most)
    .sort(([a], [b]) => b - a)
    .map(([pitch, notes], row) => ({
      ...{ notes, text: nameOf(pitch) },
      middle: ABOVE + HALF + row * ROW,
    }))
  return {
    marks: rows,
    draw: (paint, axis) => {
      for (const { notes, middle } of rows) {
        for (const [x, wide, colour] of barsOf(notes, axis, STROKE.wide)) {
          paint.fill(x, middle - STROKE.high / 2, wide, STROKE.high, colour)
        }
      }
    },
  }
}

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
  const thick = Math.max(LEAST, Math.min(THICK, Math.floor(slot) - 1))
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
