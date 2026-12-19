// Where a part strikes in a piece. A note says it. In a recording every stroke
// counts that was heard in it when it was taken in, laid where the piece plays
// it: a loop goes round, a cut begins in the middle, and both are run at the
// tempo of the piece.

import { type PlayedPart, semitonesFor } from '../piece/perform'
import { groupOf, type Role } from '../piece/roles'
import { type FittedLoop, planLoop } from '../piece/takes'
import { type Loud } from './echoes'
import { type HeardPiece, meanOf } from './heard'
import { ownSound, roomFor } from './own-sound'
import { type PartRows } from './rows'

/** A stroke of a part. */
export interface Struck {
  readonly sec: number
  /** Where it lies in its recording, as a cut names it: in beats of a loop, and in seconds of any other. Absent for a note. */
  readonly from?: number
  /** Which piece of that it is in, by its number. */
  readonly run?: number
}

/** A stroke with the beat of the piece it falls on. */
export interface PlacedStroke extends Struck, Loud {}

/** What a part plays of its recording in one go. `from` and `strokes` are in its own measure, which lasts `unitSec` here. */
interface Run {
  readonly atSec: number
  readonly durSec: number
  readonly from: number
  readonly unitSec: number
  readonly strokes: readonly number[]
  /** How much of it makes one round of a loop. */
  readonly round?: number
}

/** A cut this near behind a stroke begins with it, and one this near before a stroke is over by then, in seconds. */
const CUT_BY_SEC = 0.025
const OVER_BY_SEC = 0.05
/** A stroke is listened to for this long, in seconds, one frame in eight, and is one when a fifth of that is there in the first half. */
const LISTENS_SEC = 0.08
const EVERY = 8
const AT_ONCE = 0.2
/** One that is ten decibels under another within so many seconds says nothing of the beat. */
const UNDER = 0.1
const BESIDE_SEC = 4
/** What nobody plays in time to: a voice begins before its vowel, and the others swell or have no beat. */
export const UNTIMED: readonly Role[] = ['voice', 'pad', 'drone', 'effect', 'texture']
/** A part whose own "loose" is this high is meant to stray. */
const MEANT = 0.5
/** What lies this far under the whole is not noticed, as a share of its power. */
const FAR_UNDER = 0.01

export const isDrum = ({ part: { part } }: { readonly part: PlayedPart }): boolean =>
  groupOf(part.role) === 'drums' || part.sound.drums !== undefined

/** Whether a part is there to be in time, and is heard. */
export function isInTime(rows: PartRows, { measures }: HeardPiece): boolean {
  const { role, feel } = rows.part.part
  if (UNTIMED.includes(role) || feel.loose >= MEANT) return false
  const [its, all] = [rows.power, measures.power].map((row) => meanOf(row, 0, row.length))
  return its > FAR_UNDER * all
}

/** Whether a part plays something that somebody played, beside the drums, and is heard. */
export function isTake(rows: PartRows, heard: HeardPiece): boolean {
  const { plays } = rows.part.part.sound
  if (plays.kind !== 'recording' || (plays.onsetsSec ?? []).length < 2) return false
  return !isDrum(rows) && isInTime(rows, heard)
}

/** The strokes of a part that lead, in order: of a recording those that are there at once, and are not far softer than what is struck around them. */
export function strokesIn(rows: PartRows, { rendered, measures }: HeardPiece): PlacedStroke[] {
  const { timeline, sampleRate, lap } = rendered.prepared
  const lapSec = lap === undefined ? Infinity : lap / sampleRate
  const struck = strokesOf(rows.part)
    .map((stroke) => ({ ...stroke, sec: stroke.sec % lapSec }))
    .filter(({ sec }) => sec < measures.whole.seconds)
    .sort((a, b) => a.sec - b.sec)
  const isPlayed = rows.part.part.sound.plays.kind === 'recording'
  // How loud a note is does not matter: nothing is taken for an echo among those.
  const led = isPlayed
    ? leading(struck, rows, rendered)
    : struck.map((note) => ({ ...note, power: 1 }))
  return led.map((stroke) => {
    const beat = timeline.beatAt(stroke.sec)
    return { ...stroke, beat, beatMs: 60_000 / timeline.tempoAt(beat) }
  })
}

function leading(
  struck: readonly Struck[],
  rows: PartRows,
  rendered: HeardPiece['rendered'],
): (Struck & Pick<Loud, 'power'>)[] {
  const { sampleRate } = rendered.audio
  const half = Math.round(((LISTENS_SEC / 2) * sampleRate) / EVERY)
  const room = roomFor(sampleRate, 2 * half)
  const heard = struck.map((stroke) => {
    ownSound(rows, rendered, Math.round(stroke.sec * sampleRate), room, EVERY)
    const first = powerIn(room.channels, 0, half)
    return { stroke, first, power: first + powerIn(room.channels, half, 2 * half) }
  })
  let from = 0
  return heard.flatMap(({ stroke, first, power }) => {
    // They are in order, so that only those around it are gone through.
    while (struck[from].sec <= stroke.sec - BESIDE_SEC) from += 1
    let most = 0
    for (let at = from; at < struck.length && struck[at].sec < stroke.sec + BESIDE_SEC; at += 1) {
      most = Math.max(most, heard[at].power)
    }
    return first > AT_ONCE * power && power >= UNDER * most ? [{ ...stroke, power }] : []
  })
}

function powerIn(channels: readonly Float32Array[], from: number, to: number): number {
  let power = 0
  for (const x of channels) for (let i = from; i < to; i += 1) power += x[i] * x[i]
  return power
}

/** Every stroke of a part, as far as it is known where the strokes of its recording are. */
export function strokesOf(played: PlayedPart): Struck[] {
  const { plays } = played.part.sound
  // A sound that is struck once is a note, whoever recorded it.
  if (plays.kind !== 'recording' || (plays.onsetsSec ?? []).length < 2) {
    return played.notes.map(({ atSec }) => ({ sec: atSec }))
  }
  return runsOf(played).flatMap(({ atSec, durSec, from, unitSec, strokes, round = 0 }, run) => {
    const first = from - CUT_BY_SEC / unitSec
    const last = from + (durSec - OVER_BY_SEC) / unitSec
    const turn = round > 0 ? Math.floor(first / round) : 0
    const turns = round > 0 ? Math.floor(last / round) - turn + 1 : 1
    return Array.from({ length: turns }, (_, n) =>
      strokes.flatMap((stroke) => {
        const at = stroke + (turn + n) * round
        if (at < first || at >= last) return []
        // One that the cut is a little late for is heard from there on.
        return [{ sec: atSec + Math.max(0, at - from) * unitSec, from: stroke, run }]
      }),
    ).flat()
  })
}

function runsOf({ part: { sound }, notes, held }: PlayedPart): Run[] {
  const { plays } = sound
  if (plays.kind !== 'recording') return []
  const { onsetsSec = [], loop, seconds } = plays
  type Lasts = Pick<Run, 'atSec' | 'durSec'>
  /** With no beat it is played in seconds, and faster where it is higher. */
  const free = ({ atSec, durSec }: Lasts, semitones: number, from = 0): Run => ({
    ...{ atSec, durSec, from, unitSec: 2 ** (-semitones / 12), strokes: onsetsSec },
  })
  const fitted = ({ atSec, durSec }: Lasts, its: FittedLoop, from = 0): Run => {
    const { plan, of = seconds } = its
    const inRound = onsetsSec.filter((onset) => onset < of)
    return {
      ...{ atSec, durSec, from, unitSec: its.seconds / plan.beats, round: plan.beats },
      strokes: inRound.map((onset) => (onset * plan.beats) / of),
    }
  }
  const cuts = notes.flatMap((note) => {
    if (!note.cut) return [free(note, semitonesFor(sound, note.note))]
    const { from, to, loop: its, semitones } = note.cut
    // What is played backwards has its strokes at their ends.
    if (to <= from) return []
    return [its ? fitted(note, its, from) : free(note, semitones, from)]
  })
  // A bed has no beat, and nothing in it is struck.
  const holds = held.flatMap((hold) => {
    if (loop === 'bed') return []
    if (!loop) return [free(hold, semitonesFor(sound, hold.note))]
    const plan = planLoop(loop, hold.bpm, hold.key)
    if ('refused' in plan) return []
    const lasts = (plan.beats * 60) / hold.bpm
    return [fitted(hold, { plan, seconds: lasts, hits: loop.hits })]
  })
  return [...cuts, ...holds]
}
