// All that is wrong between the tones of a piece, and what only sounds as if
// it were.

import { rubsInHands } from './harmony-hands'
import { overtoneRubs } from './harmony-overtones'
import { outsideOf } from './harmony-outside'
import { judged } from './harmony-reasons'
import { type Fault, HEARD, type Meeting, meetingsIn, ringsOver, TENSE } from './harmony-rubs'
import { type Scene } from './harmony-scene'
import { shiftedIn } from './harmony-shifted'
import { homeIn, isBentOnPurpose, type Lean, leaningParts, offByKey } from './harmony-tuning'
import { TONE_FRAME } from './tones'

export interface Faults {
  readonly faults: readonly Fault[]
  readonly leans: readonly Lean[]
  /** Where what plays lies beside the keys, in half steps. */
  readonly home: number
}

export function faultsIn(scene: Scene): Faults {
  const home = homeIn(scene)
  const meetings = meetingsIn(scene, TENSE)
  const told = (meeting: Meeting, isMoved = false): Fault => {
    if (meeting.kind !== 'clash') {
      return isBentOnPurpose(scene, meeting) ? { ...meeting, meant: 'blue' } : meeting
    }
    const left = judged(scene, meeting, TENSE, isMoved)
    return left.meant === 'rings on' ? ringsOver(scene, left) : left
  }
  const outside = outsideOf(scene)
  const alone = meetings.map((meeting) => told(meeting))
  const shifted = shiftedIn(scene, [...alone, ...outside])
  const met = alone.map((fault, i) => {
    const { one, other } = meetings[i]
    return fault.meant && (shifted.has(one) || shifted.has(other)) ? told(meetings[i], true) : fault
  })
  const clashes = met.filter((each): each is Meeting => each.kind === 'clash' && !each.meant)
  const all = [
    ...met,
    ...comesBack(scene, clashes),
    ...rubsInHands(scene),
    ...offByKey(scene, home),
    ...outside,
    ...overtoneRubs(scene),
  ]
  return { faults: all.filter(isHeard), leans: leaningParts(scene, home), home }
}

/** Whether a fault is heard beside the rest. One of a tone that only rings on for the greater part of it is held to what the chord before is. */
function isHeard({ kind, because, one, other, from, to, under = 0 }: Fault): boolean {
  const onlyRings = [one, other].some((tone) => tone && tone.rings <= (from + to) / 2)
  return under <= HEARD[because === 'chord before' || onlyRings ? 'chord before' : kind]
}

// --- Short ones ---------------------------------------------------------------------

/** A short rub lasts so many seconds, and is told when it is there in so many bars, no further apart and under the whole than this, in dB. */
const BRIEF = { sec: 0.14, bars: 3, apart: 12, under: 20 } as const

/**
 * Short rubs of tones that stand still, at like loudness: a fault where the
 * same two tones of the same two parts meet in three bars and more. `long` are
 * those that were told already.
 */
function comesBack(scene: Scene, long: readonly Meeting[]): Meeting[] {
  const nameOf = ({ one, other }: Meeting): string =>
    [one.part, other.part, one.pitchClass, other.pitchClass].join('\n')
  const bars = new Map<string, Set<number>>()
  const note = (meeting: Meeting): void => {
    const some = bars.get(nameOf(meeting)) ?? new Set<number>()
    bars.set(nameOf(meeting), some.add(scene.timeline.barAt(scene.beatAt(meeting.from)).bar))
  }
  long.forEach(note)
  const slowest = Math.min(...scene.timeline.places.flatMap(({ section }) => section.tempo))
  const least = (BRIEF.sec * slowest) / 60
  const briefs = meetingsIn(scene, Math.min(least, TENSE)).flatMap((meeting) => {
    const { kind, beats, one, other, apart = 0, under = 0, from } = meeting
    const tense = BRIEF.sec / TONE_FRAME / scene.beatFrom(from)
    if (kind !== 'clash' || beats < tense || beats >= TENSE) return []
    if (one.isStruck || other.isStruck || apart > BRIEF.apart || under > BRIEF.under) return []
    const left = judged(scene, meeting, tense)
    if (left.meant || left.beats < tense) return []
    note(meeting)
    return [{ ...left, because: 'comes back' as const }]
  })
  return briefs.filter((meeting) => (bars.get(nameOf(meeting))?.size ?? 0) >= BRIEF.bars)
}
