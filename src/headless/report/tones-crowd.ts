/**
 * What rings as a cymbal does. A thin round plate has more lines the higher one
 * looks, and none of them is a whole multiple of another. One low line of it can
 * be as strong as a note, and is none: whoever strikes it hears the crowd over
 * it. What is a note has its own overtones over it, or is nearly alone.
 *
 * So a sound is asked what else lasts beside each note that was heard in it.
 * That is told of the sound as a whole, by most of its notes: a bell that is
 * struck under a cymbal is heard as before.
 */

import { powerOf } from './tones-figures'
import { type Line } from './tones-lines'

/** What is heard as a note: its MIDI note with its fraction, and its frames. */
export interface Stretch {
  readonly from: number
  /** The one after the last. */
  readonly to: number
  readonly note: number
}

/** A tone of the same sound, and how many of its overtones bear it out. */
export interface Series extends Stretch {
  readonly borneOut: number
}

/** Under this note a drum is a drum, whose pitch falls while it rings. It is heard by itself, whatever rings over it. */
export const LOW_DRUM = 45

/**
 * So many lines from a note up, F sharp 6, are a crowd. Together they have so
 * much of the power of all that lasts there, and so many of all lines are in
 * the series of no tone. Of 139 parts with music, 343 chords of 49 instruments
 * and 48 sounds that are struck and have a note, none has all three. A recorded
 * chord of a pad whose lows are cut away can have them, and is taken for a cymbal.
 */
const CROWD = { from: 90, lines: 16, share: 0.35, loose: 0.2 } as const
/** A line that is softer than the strongest by more than this is not counted, in dB, nor one that is there for less of the time. */
const COUNTS = { under: 15, there: 0.6 } as const
/** How many frames of a note are looked at, after how many of its click, where it has as many as that. Fewer than the least say nothing. */
const LOOKED = { most: 60, click: 4, long: 16, least: 6 } as const
/** Lines this near to each other are one that was lost and found again, in half steps. */
const SAME = 0.4
/** An overtone lies this near to a whole multiple of its tone, in half steps, up to so many times it. */
const OVERTONE = { near: 0.35, most: 16 } as const
/** So many overtones bear a tone out that has a series, which sounds with a note for at least this share of it. */
const BORNE = { by: 2, together: 0.3 } as const
/** Lines are looked up by blocks of so many frames. */
const BLOCK = 64

/** What a line does beside a note: where it lies, its power there and for how many frames it is there. */
interface Beside {
  readonly note: number
  power: number
  frames: number
}

/** Whether most of the notes that were heard in a sound stand in a crowd of its lines. `tones` are all that its lines were built into. */
export function isCrowd(
  notes: readonly Stretch[],
  lines: readonly Line[],
  tones: readonly Series[],
): boolean {
  const near = inBlocks(lines)
  const series = tones.filter(({ borneOut }) => borneOut >= BORNE.by)
  const judged = notes.map(lookedAt).filter(({ from, to }) => to - from >= LOOKED.least)
  const crowded = judged.filter((note) => standsInCrowd(note, besideOf(note, near), series))
  return crowded.length > judged.length / 2
}

/**
 * Whether a note in a crowd is that of a low drum under it. What lies as low is
 * then no softer beside the strongest line than one that counts. The floor that
 * a stroke shakes and the hum of a wire are softer.
 */
export function isDrumUnder(note: Stretch, lines: readonly Line[]): boolean {
  if (note.note >= LOW_DRUM) return false
  const beside = besideOf(lookedAt(note), inBlocks(lines))
  const low = beside.filter((line) => line.note < LOW_DRUM)
  return strongestOf(low) > strongestOf(beside) * powerOf(-COUNTS.under)
}

/** The frames of a note that are looked at. */
function lookedAt({ from, to, note }: Stretch): Stretch {
  const until = Math.min(to, from + LOOKED.most)
  return { note, from: until - from >= LOOKED.long ? from + LOOKED.click : from, to: until }
}

function standsInCrowd(
  note: Stretch,
  beside: readonly Beside[],
  series: readonly Series[],
): boolean {
  const long = COUNTS.there * (note.to - note.from)
  const lasting = beside.filter((line) => line.note >= LOW_DRUM && line.frames >= long)
  const least = strongestOf(lasting) * powerOf(-COUNTS.under)
  const its = lasting.filter(({ power }) => power > least)
  const high = its.filter((line) => line.note >= CROWD.from)
  if (high.length < CROWD.lines || powerIn(high) < CROWD.share * powerIn(its)) return false
  const own = [note, ...series.filter((tone) => isBeside(tone, note))]
  const loose = its.filter((line) => !own.some((tone) => isOvertone(line.note, tone.note)))
  return loose.length >= CROWD.loose * its.length
}

const powerIn = (lines: readonly Beside[]): number =>
  lines.reduce((sum, { power }) => sum + power, 0)

const strongestOf = (lines: readonly Beside[]): number =>
  lines.reduce((most, { power }) => Math.max(most, power), 0)

/** Whether a tone sounds for enough of a note to have a line beside it. */
const isBeside = (tone: Stretch, { from, to }: Stretch): boolean =>
  Math.min(tone.to, to) - Math.max(tone.from, from) > BORNE.together * (to - from)

/** Whether a line lies at a tone or at a whole multiple of it. */
function isOvertone(line: number, tone: number): boolean {
  const times = Math.round(2 ** ((line - tone) / 12))
  if (times < 1 || times > OVERTONE.most) return false
  return Math.abs(line - tone - 12 * Math.log2(times)) < OVERTONE.near
}

/** All lines by the blocks of frames that they are in. */
function inBlocks(lines: readonly Line[]): ReadonlyMap<number, readonly Line[]> {
  const blocks = new Map<number, Line[]>()
  for (const line of lines) {
    const last = Math.floor((line.from + line.level.length - 1) / BLOCK)
    for (let block = Math.floor(line.from / BLOCK); block <= last; block += 1) {
      const its = blocks.get(block)
      if (its) its.push(line)
      else blocks.set(block, [line])
    }
  }
  return blocks
}

/** What the lines of a sound do beside a note. */
function besideOf(
  { from, to }: Stretch,
  blocks: ReadonlyMap<number, readonly Line[]>,
): readonly Beside[] {
  const lines = new Set<Line>()
  for (let block = Math.floor(from / BLOCK); block * BLOCK < to; block += 1) {
    for (const line of blocks.get(block) ?? []) lines.add(line)
  }
  const beside: Beside[] = []
  for (const line of lines) {
    const [first, last] = [Math.max(from, line.from), Math.min(to, line.from + line.level.length)]
    let [power, sum] = [0, 0]
    for (let frame = first; frame < last; frame += 1) {
      const its = powerOf(line.level[frame - line.from])
      power += its
      sum += its * line.note[frame - line.from]
    }
    if (power === 0) continue
    const note = sum / power
    const same = beside.find((other) => Math.abs(other.note - note) < SAME)
    if (!same) beside.push({ note, power, frames: last - first })
    else {
      same.power += power
      same.frames += last - first
    }
  }
  return beside
}
