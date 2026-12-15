// The pieces of a recording as they are played, each at its time and for as
// long as it lasts. Those that go on from each other in the recording and in
// time are the one piece that they make, so a loop that is played from its
// start to its end is the loop, however it is written.

import { applyFeel } from '../music'
import { planCut } from './cut-plan'
import { type Line, type PiecePart } from './format'
import { type PlayedNote } from './perform'
import { SHORTEST_SEC } from './slurs'
import { type FittedLoop } from './takes'
import { type PlacedSection, type Timeline } from './timeline'

/** A piece of a recording, from one place in it to another. It is played backwards where that comes before. */
export interface PlayedCut {
  /** In beats of a loop as it is heard in the piece, and otherwise in seconds of the file. */
  readonly from: number
  readonly to: number
  /** How a loop is brought to the piece. Absent for a recording with no beat. */
  readonly loop?: FittedLoop
  /** How far such a recording is moved in pitch, its speed going with it. */
  readonly semitones: number
  /** Another one begins where it ends. */
  readonly joins?: boolean
}

export type Cut = PlayedNote & { readonly cut: PlayedCut }
type CutLine = Extract<Line, { kind: 'cut' }>

/** Two times are the same one this near each other, in seconds, and two places in a recording in its own measure. */
const SAME = 1e-6
/** One that begins this near the end of another takes over from it, in seconds. */
const TAKES_OVER = 1e-4

/** Every piece of its recording that a part plays, in the order they begin. */
export function cutsOf(part: PiecePart, timeline: Timeline, seed: number): Cut[] {
  const all: Cut[] = []
  const fitted = loopsOf(part)
  /** The place of what each of its lines ended on in the section before: it may go on from there. */
  let before = new Map<number, number>()
  for (const place of timeline.places) {
    const after = new Map<number, number>()
    const lines = place.section.lines.get(part.name) ?? []
    lines.forEach((line, index) => {
      if (line.kind !== 'cut') return
      let last = before.get(index)
      for (const next of inTime(line, fitted(line, place), part, place, timeline, seed)) {
        const whole = last === undefined ? undefined : goingOn(all[last], next)
        if (last !== undefined && whole) all[last] = whole
        else last = all.push(next) - 1
      }
      if (last !== undefined) after.set(index, last)
    })
    before = after
  }
  const round = timeline.loop ? timeline.seconds : undefined
  all.sort((a, b) => a.atSec - b.atSec)
  return all.map((each) =>
    isTakenOver(each, all, round) ? { ...each, cut: { ...each.cut, joins: true } } : each,
  )
}

/** Whether one of them begins where this one ends. They are in the order they begin, and go round where there is a round. */
function isTakenOver(
  { atSec, durSec }: Cut,
  all: readonly Cut[],
  round: number | undefined,
): boolean {
  const end = atSec + durSec
  // A hair before the end of a round is its start, and the other way about.
  const ends = round === undefined ? [end] : [-round, 0, round].map((by) => (end % round) + by)
  return ends.some((sec) => {
    let [low, high] = [0, all.length]
    while (low < high) {
      const middle = (low + high) >> 1
      if (all[middle].atSec > sec - TAKES_OVER) high = middle
      else low = middle + 1
    }
    return low < all.length && all[low].atSec < sec + TAKES_OVER
  })
}

/** How a loop is brought to a section, the same thing for every section that brings it there alike. */
function loopsOf({
  sound: { plays },
}: PiecePart): (line: CutLine, place: PlacedSection) => FittedLoop | undefined {
  const plans = new Map<string, FittedLoop>()
  return ({ speed, semitones }, { section: { tempo, key } }) => {
    if (plays.kind !== 'recording' || !plays.loop || plays.loop === 'bed') return undefined
    const name = JSON.stringify([tempo[0], key, speed, semitones])
    const plan =
      plans.get(name) ?? planCut(plays.loop, { bpm: tempo[0], key }, { speed, semitones })
    // Told where the piece was read: one that cannot be fitted never comes here.
    if ('refused' in plan) throw new Error(`live-mix: a loop does not fit, since ${plan.refused}`)
    plans.set(name, plan)
    return plan
  }
}

/** The pieces of a line in seconds, in the order they are written. */
function inTime(
  { pieces, speed, semitones }: CutLine,
  loop: FittedLoop | undefined,
  { name, sound, feel }: PiecePart,
  { section, beat: start, beats: all, round }: PlacedSection,
  timeline: Timeline,
  seed: number,
): Cut[] {
  const note = (sound.plays.kind === 'recording' ? sound.plays.note : null) ?? 60
  const way = { loop, semitones: loop ? 0 : 12 * Math.log2(speed) + semitones }
  const swung = applyFeel(
    pieces.map((piece) => ({ ...piece, beats: piece.beats ?? 0 })),
    { swing: feel.swing, grid: feel.grid },
    seed,
    [name, section.name, round],
    () => '',
  )
  return swung.map(({ beat, beats, velocity, from, to }, i) => {
    const { beat: at, beats: given } = pieces[i]
    const on = start + at
    const fromSec = timeline.secondsAt(start + beat)
    const cut = { from, to, ...way }
    // Bars of a half beat more may end on one that swings. What is over there is not late for the next.
    const ends = Math.min(beat + beats, Math.max(all, at + (given ?? 0)))
    const room = given === undefined ? Infinity : timeline.secondsAt(start + ends) - fromSec
    const lasts = Math.min(room, lengthOf(cut))
    const begins = timeline.heardAt(on, fromSec + feel.late / 1000)
    const atSec = Math.max(0, begins)
    // One that goes all the way round has no start. Any other is over when it would have been.
    const isRound = timeline.loop && Math.abs(lasts - timeline.seconds) < SAME
    return {
      atSec,
      durSec: isRound ? lasts : Math.max(SHORTEST_SEC, begins + lasts - atSec),
      ...{ note, gain: velocity, written: true, cut },
      beat: timeline.loop && on < 0 ? on + timeline.beats : on,
    }
  })
}

/** How many seconds a piece lasts by itself. */
function lengthOf({ from, to, loop, semitones }: PlayedCut): number {
  const length = Math.abs(to - from)
  return loop ? (length * loop.seconds) / loop.plan.beats : length / 2 ** (semitones / 12)
}

/** Two pieces as the one that they are, where the second goes on as the first would have. */
function goingOn(one: Cut, next: Cut): Cut | undefined {
  const [was, is] = [one.cut, next.cut]
  const isAlike = is.loop === was.loop && is.semitones === was.semitones && next.gain === one.gain
  const reached = was.from + ((was.to - was.from) * one.durSec) / lengthOf(was)
  const apart = is.from - reached
  const round = was.loop ? Math.round(apart / was.loop.plan.beats) * was.loop.plan.beats : 0
  const isThere = Math.abs(apart - round) < SAME && is.to > is.from === was.to > was.from
  const isThen = Math.abs(one.atSec + one.durSec - next.atSec) < SAME
  if (!isAlike || !isThere || !isThen) return undefined
  const cut = { ...was, to: reached + is.to - is.from }
  return { ...one, durSec: next.atSec + next.durSec - one.atSec, cut }
}
