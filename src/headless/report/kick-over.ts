// How far the kick stands over the bass: its strokes beside what lies between
// them, where the two meet. That is a matter of taste and of the place where a
// piece is played, so it is told and nobody is asked to change it. A ready chain
// over the whole presses the two together, and whoever measures the finished
// file reads some dB less than there were. So it is measured before that, as the
// parts go into the effects of their groups and of the mix.

import { levelInGroup } from '../piece/levels'
import { type PlayedNote, type PlayedPart } from '../piece/perform'
import { HOP_SEC } from '../piece/series'
import { type HeardPiece } from './heard'
import { roleOfDrum } from './machine'
import { median } from './median'
import { inDb } from './rounds'
import { type PartRows } from './rows'
import { rounded } from './say'
import { addStrength, FLOOR, powerIn, sharesIn, smoothed, STEP_SEC } from './strength'

const IN_FLOOR = sharesIn(FLOOR)
const WHOLE = IN_FLOOR.map(() => 1)
/** What has less than so much of its power there is left out: what it adds counts for nothing. */
const A_TRACE = 0.02
/** A stroke is as loud as its loudest moment in so many seconds. */
const STROKE_SEC = 0.12
/** What lies between it and the next one begins so many seconds after it, ends so many before that, and is looked at for no more than so many. */
const AFTER_SEC = 0.18
const BEFORE_SEC = 0.02
const LONGEST_SEC = 0.75
/** Where the others lie so many dB under their loudest tenth, they rest. */
const LOUD = 0.9
const RESTS = 12
/** So many strokes tell how a kick stands. */
const STROKES = 8

/** How far the kick stands over what lies between its strokes, in dB. Undefined where none strikes, or nothing else is down there. */
export function kickOverOf({
  rendered: { audio, prepared },
  masking: { parts },
}: HeardPiece): number | undefined {
  const strokes = parts.map(({ part }) => kicksOf(part).map(({ atSec }) => atSec))
  const ats = [...new Set(strokes.flat())].sort((a, b) => a - b)
  if (ats.length <= STROKES) return undefined
  const steps = Math.ceil(audio.channels[0].length / audio.sampleRate / STEP_SEC)
  const [kick, others] = [true, false].map((isKick) => {
    const sum = new Float32Array(steps)
    parts.forEach((rows, n) => strokes[n].length > 0 === isKick && add(rows, sum, prepared))
    return smoothed(sum)
  })
  const rests = others.slice().sort()[Math.floor(LOUD * steps)] * 10 ** (-RESTS / 10)
  const over = ats.slice(0, -1).flatMap((at, n) => {
    const end = Math.min(ats[n + 1], at + LONGEST_SEC) - BEFORE_SEC
    const between = mostIn(others, at + AFTER_SEC, end)
    return between > rests ? [inDb(mostIn(kick, at, at + STROKE_SEC)) - inDb(between)] : []
  })
  return over.length < STROKES ? undefined : rounded(median(over))
}

/** The strokes of a kick, or of the one in a kit. */
function kicksOf({ part, notes }: PlayedPart): readonly PlayedNote[] {
  const { drums } = part.sound
  if (!drums) return part.role === 'kick' ? notes : []
  const kicks = Object.keys(drums).flatMap((name) =>
    roleOfDrum(name) === 'kick' ? drums[name] : [],
  )
  return notes.filter(({ note }) => kicks.includes(note))
}

/** Adds how strong a part is down there in each step, as it goes into the effects of its group or of the mix. */
function add(
  rows: PartRows,
  sum: Float32Array,
  prepared: HeardPiece['rendered']['prepared'],
): void {
  const { part, bands, takenIn } = rows
  if (powerIn(bands, IN_FLOOR) < A_TRACE * powerIn(bands, WHOLE)) return
  const gain = part.gain * 10 ** (levelInGroup(part.part, prepared.groups) / 20)
  const gains = Array.from(
    { length: Math.ceil((sum.length * STEP_SEC) / HOP_SEC) },
    (_, row) => (gain * 10 ** (-takenIn(row, row + 1) / 20)) ** 2,
  )
  addStrength(sum, rows, FLOOR, gains, prepared)
}

/** The most of a row from one second to another. */
const mostIn = (row: Float32Array, from: number, to: number): number =>
  row
    .subarray(Math.floor(from / STEP_SEC), Math.floor(to / STEP_SEC))
    .reduce((most, each) => Math.max(most, each), 0)
