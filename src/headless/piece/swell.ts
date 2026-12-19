// How a part grows and falls while its notes are held. Where a bow or a
// breath plays, a phrase goes through its notes and not in steps from one to
// the next, and a long note is not as loud at its end as in its middle. What
// is played is worked out with the notes, as gains over the piece, and is
// done to the sound of the instrument before its effects.

import { type Breakpoint, segmentValue } from '../../core/automation/ParamLane'
import { type PlanarAudio } from '../../core/render/encode'
import { gainOf } from './series'

/** Notes that are struck together, or one that is held. */
export interface Stroke {
  readonly atSec: number
  /** When the last of them is let go. */
  readonly endSec: number
  /** How full the part plays at a second, where 1 is as full as these were struck. */
  readonly fullAt: (sec: number) => number
  /** The seconds at which that takes a turn, of those from one on and before another. */
  readonly turnsIn?: (fromSec: number, toSec: number) => readonly number[]
  /** It is held as it is, and does not grow of itself. */
  readonly still?: boolean
}

export interface SwellOptions {
  /** How far a long note grows of itself, 0 to 1. */
  readonly depth: number
  /** How long a piece that loops is, whose last note goes over into its first. */
  readonly lapSec?: number
  /** Louder goes with harder by this power. */
  readonly louder?: number
}

/** What is played twice as hard is as much louder as this power of two where nothing else is asked, as `playable` has it. */
const LOUDER = 1.5
/** The most a long note grows of itself, in dB, where it is fullest, and how long it has to be for it. */
const MOST_DB = 4
const LONG_SEC = [0.8, 2.8] as const
const FULLEST = 0.55
/** How far it has fallen under where it began when it ends, of how far it rose. */
const FALLS = 0.5
/** A course is told this often, and at most so many times for one note. */
const STEP_SEC = 0.12
const MOST_STEPS = 96
/** How long it takes from one note to the next: before that one where nothing sounds, and else under its attack. */
const TURN_SEC = 0.03
/** A recording of a bow is under way for at most this long before its note is heard. */
const LEAD_SEC = 0.25

const eased = (share: number): number => (1 - Math.cos(Math.PI * share)) / 2

/** How far a long note has grown at a share of its length: 0 where it begins, 1 where it is fullest. */
const grown = (share: number): number =>
  share < FULLEST
    ? eased(share / FULLEST)
    : 1 - (1 + FALLS) * eased((Math.min(1, share) - FULLEST) / (1 - FULLEST))

/**
 * The gains a part goes through, by the second of the piece. `strokes` are in
 * the order they begin, and each says where the part goes until the next one
 * does, for as long as any of them sounds. Nothing where it stays as it is
 * struck.
 */
export function swellOf(
  strokes: readonly Stroke[],
  { depth, lapSec, louder = LOUDER }: SwellOptions,
): Breakpoint[] {
  if (strokes.length === 0) return []
  const points: Breakpoint[] = []
  const add = (timeSec: number, value: number): void => {
    const last = points.at(-1)
    if (!last || timeSec > last.timeSec) points.push({ timeSec, value, curve: 'exponential' })
  }
  const ends = strokes.reduce((last, { endSec }) => Math.max(last, endSec), 0)
  /** When the last of what was struck so far is let go. */
  let until = lapSec === undefined ? -Infinity : ends - lapSec
  strokes.forEach(({ atSec, endSec, fullAt, turnsIn, still }, index) => {
    const after = strokes[index + 1] ?? strokes[0]
    const next = after.atSec + (strokes[index + 1] ? 0 : (lapSec ?? Infinity))
    const rest = Math.max(0, atSec - until)
    until = Math.max(until, endSec)
    const goesOn = Math.min(until, next) - atSec
    if (goesOn <= 0) return
    const lasts = Math.min(endSec, next) - atSec
    const [short, long] = LONG_SEC
    const long01 = Math.min(1, Math.max(0, (lasts - short) / (long - short)))
    const db = still ? 0 : depth * MOST_DB * long01
    const steps = Math.min(MOST_STEPS, Math.ceil(goesOn / STEP_SEC))
    const turned = atSec + Math.max(0, Math.min(TURN_SEC, goesOn / 2) - rest)
    const times = [
      turned,
      ...Array.from({ length: steps }, (_, step) => atSec + ((step + 1) / steps) * goesOn),
      ...(turnsIn?.(turned, atSec + goesOn) ?? []),
    ]
    for (const sec of times.filter((each) => each >= turned).sort((a, b) => a - b)) {
      const gain = gainOf(db * grown((sec - atSec) / lasts))
      add(sec, fullAt(sec) ** louder * gain)
    }
    if (next === Infinity) return
    // It stays there until it is time to go to where the next one begins. What rings on is not turned up
    // before that, and what is under way for a softer note is not heard as loud as the one before.
    const { value } = points[points.length - 1]
    const goesTo = after.fullAt(after.atSec) ** louder
    const most = goesTo < value ? LEAD_SEC + TURN_SEC : TURN_SEC
    const room = Math.min(most, Math.max(0, next - until))
    add(next - room, value)
    if (room > TURN_SEC) add(next - room + TURN_SEC, goesTo)
  })
  if (points.every(({ value }) => value === 1)) return []
  if (lapSec === undefined) return points
  const over = points.filter(({ timeSec }) => timeSec >= lapSec)
  return [
    ...over.map((each) => ({ ...each, timeSec: each.timeSec - lapSec })),
    ...points.slice(0, points.length - over.length),
  ]
}

/** Of some seconds in the order of time those from one on and before another, found at once among many. */
export const secondsIn = (all: readonly number[], fromSec: number, toSec: number): number[] =>
  all.slice(firstFrom(all, fromSec), firstFrom(all, toSec))

/** Which of them is the first that is not before a second. */
function firstFrom(all: readonly number[], sec: number): number {
  let [low, high] = [0, all.length]
  while (low < high) {
    const middle = (low + high) >> 1
    if (all[middle] < sec) low = middle + 1
    else high = middle
  }
  return low
}

/** Highs from here on change by this share more than the rest: what is played harder is brighter too. */
const BRIGHT_HZ = 1800
const BRIGHTER = 0.5
/** Frames between two looks at the course. */
const BLOCK = 32

/** Takes a sound through the gains of `points`, in its own place. Its highs go by that power of them further. */
export function swell(
  { channels, sampleRate }: PlanarAudio,
  points: readonly Breakpoint[],
  brighter = BRIGHTER,
): void {
  if (points.length === 0) return
  const blocks = Math.ceil(channels[0].length / BLOCK)
  const gains = new Float64Array(blocks + 1)
  for (let block = 0, at = 0; block <= blocks; block += 1) {
    const sec = (block * BLOCK) / sampleRate
    while (at < points.length - 1 && points[at + 1].timeSec <= sec) at += 1
    gains[block] = segmentValue(points[at], points[at + 1] ?? points[at], sec)
  }
  const follows = 1 - Math.exp((-2 * Math.PI * BRIGHT_HZ) / sampleRate)
  for (const channel of channels) {
    let low = 0
    for (let block = 0; block < blocks; block += 1) {
      const [from, to] = [gains[block], gains[block + 1]]
      const [bright, after] = [from ** brighter, to ** brighter]
      const start = block * BLOCK
      const end = Math.min(channel.length, start + BLOCK)
      for (let i = start; i < end; i += 1) {
        const share = (i - start) / BLOCK
        const x = channel[i]
        low += follows * (x - low)
        const high = (bright + (after - bright) * share) * (x - low)
        channel[i] = (from + (to - from) * share) * (low + high)
      }
    }
  }
}
