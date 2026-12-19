// Which strokes of a take an instrument is made of. In a melody or in chords
// few are whole: many are stopped before they rang, still have in them what was
// struck before, or slide into their note. The best ones of each key are taken.
// The room that a take was played in is in nearly all of them, so that is no
// fault of one, and among those that are clean the longest goes first.
//
// What a person played is worth more than what stands in for it. So a key is
// left to one beside it only where what rang before is about as loud as its note
// in each of its strokes, or where each of them slides, or is over at once. A
// whole one that is played a few half steps away from where it was recorded is
// less of a fault than that, if it lasts nearly as long.

import { type Rest } from './clear'
import { LEAST_HELD_SEC } from './let-go'
import { SLIDES_CENTS } from './starts'
import { type Ending } from './struck'
import { type FoundStroke, type KeptStroke, type LeftOut } from './strokes'

/** The most strokes of one key that are taken: they are played in turn. */
const TAKES = 4
/** One that lasts longer than this is no better for it, in seconds. */
const LONG_SEC = 2
/** What comes in turn lasts for this share of the longest at least: every other note would stop short. And no better one that is shorter than that takes the place of another. */
export const EVEN = 0.6
/** With all else so far under it, in dB, a stroke goes before one that has more of the room in it. */
const CLEAR_DB = -20
/** But one that has so little of it, in dB, is clean as well. It stays where the clearer one lasts for less than this share of it. */
const [CLEAN_DB, NEARLY] = [-17, 0.8]
/** What rang before is about as loud as the note where it is no further under it than this, in dB: such a stroke is heard as two notes. */
const TWO_NOTES_DB = -8
/** What is wrong with a key, by how many half steps a whole one may be away and still be better. */
const [TWO_NOTES, SLIDES, STOPS_SHORT] = [4, 3, 2]
/** One that is so many dB softer stands in for none: so far under the others, the hum of a room can be taken for a note. */
const FAR_SOFTER_DB = 10

/**
 * The strokes with the best of each key kept, and with those keys left out that
 * another one is better for. `sampleRate` is that of the recording.
 */
export function chosen(
  strokes: readonly FoundStroke[],
  sampleRate: number,
  ending: Ending = {},
): readonly FoundStroke[] {
  const off = outOfTune(strokes)
  const keys = new Map<number, Of[]>()
  for (const { atSec, kept } of strokes) {
    if (!kept) continue
    const key = Math.round((kept.stroke.note?.value ?? kept.key) - off)
    const one = { atSec, kept: { ...kept, key }, sec: rings(kept, sampleRate) }
    keys.set(key, [...(keys.get(key) ?? []), one])
  }
  const all = [...keys].map(([key, its]) => keyOf(key, its, ending))
  const sorted = new Map<number, FoundStroke>()
  for (const own of all) {
    const left = all.some((other) => standsIn(other, own)) ? own.fault?.left : undefined
    for (const { atSec, kept, ...one } of own.strokes) {
      sorted.set(atSec, kept && left ? { atSec, left } : { atSec, ...one, ...(kept && { kept }) })
    }
  }
  // Two strokes can be read at one second, and what was left out before stays so.
  return strokes.map((one) => (one.kept && sorted.get(one.atSec)) ?? one)
}

/** A stroke of a key, with how long it rings, in seconds. */
interface Of extends FoundStroke {
  readonly kept: KeptStroke
  readonly sec: number
}

/** A key with its strokes sorted: those that are played in turn, and why the others are not. */
interface Key {
  readonly key: number
  readonly strokes: readonly FoundStroke[]
  /** Whether those that are played are clean, and what is wrong with each of them that a key goes for, from how many half steps away. */
  readonly isClean: boolean
  readonly fault: Fault | undefined
  /** How loud the loudest of them is, in dB, and how long the longest rings, in seconds, where it is no longer than makes it better. */
  readonly db: number
  readonly sec: number
}

/** Why a key is left to another one: from how many half steps away, and for how many seconds that one rings at least. */
interface Fault {
  readonly left: LeftOut
  readonly from: number
  readonly sec: number
}

/** Whether a key is better than another one for the notes of that as well. */
const standsIn = (other: Key, own: Key): boolean =>
  own.fault !== undefined &&
  other.isClean &&
  other.fault === undefined &&
  Math.abs(other.key - own.key) <= own.fault.from &&
  other.db > own.db - FAR_SOFTER_DB &&
  other.sec >= own.fault.sec

function keyOf(key: number, its: readonly Of[], ending: Ending): Key {
  const clean = its.filter(({ kept }) => !kept.rung)
  const isClean = clean.length > 0
  // One in which the note is struck again and again plays it so on the key, however long it is.
  const single = clean.filter(({ kept }) => !kept.isRolled)
  let best = single.length > 0 ? single : isClean ? clean : [cleanestOf(its)]
  const strokes: FoundStroke[] = its
    .filter((one) => !best.includes(one))
    .map(({ atSec, kept }) => ({ atSec, left: kept.rung ? othersIn(kept.rest) : 'more' }))
  for (const { isSo, isToo, left } of BETTER) {
    const sec = longestOf(best.filter(isSo))
    if (sec < EVEN * longestOf(best)) continue
    const better = best.filter((one) => isSo(one) || isToo?.(one, sec))
    for (const one of best) {
      if (!better.includes(one)) strokes.push({ atSec: one.atSec, left: left(one) })
    }
    best = better
  }
  const db = Math.max(...best.map(({ kept }) => kept.stroke.db))
  return {
    ...{ key, isClean, db, sec: longestOf(best), fault: faultOf(best) },
    strokes: [...strokes, ...inTurn(best, ending)],
  }
}

/** The stroke that everything else is furthest under. Where none is clean it is taken alone: any other would be heard in turn with it. */
const cleanestOf = (its: readonly Of[]): Of =>
  its.reduce((best, one) => (one.kept.rest.all < best.kept.rest.all ? one : best))

/** What is wrong with each of some strokes. */
function faultOf(those: readonly Of[]): Key['fault'] {
  const [{ kept }] = those
  const sec = EVEN * longestOf(those)
  if (those.every((one) => one.kept.rung && one.kept.rest.before > TWO_NOTES_DB)) {
    return { left: othersIn(kept.rest), from: TWO_NOTES, sec }
  }
  if (those.every(slides)) return { left: 'slides', from: SLIDES, sec }
  // Where a room rings on after a note that was stopped, it is heard for longer.
  const isOver = ({ kept: { stroke } }: Of): boolean =>
    stroke.letGo !== undefined && stroke.ringsSec < LEAST_HELD_SEC
  if (!those.every(isOver)) return undefined
  const heardSec = Math.max(...those.map((one) => one.kept.stroke.ringsSec))
  return { left: 'short', from: STOPS_SHORT, sec: heardSec / EVEN }
}

/** How long the longest of some strokes rings, in seconds, where it is no longer than makes it better. */
const longestOf = (those: readonly Of[]): number =>
  Math.max(0, ...those.map(({ sec }) => Math.min(LONG_SEC, sec)))

const slides = ({ kept: { startsOff = 0 } }: Of): boolean => Math.abs(startsOff) > SLIDES_CENTS

/** Why one is left out that others are too loud in. */
const othersIn = ({ before, beside }: Rest): LeftOut => (beside > before ? 'beside' : 'rung')

/** Which strokes of a key go before the others, if they last nearly as long, which others are as good where those last for so many seconds, and why the rest is left out then. */
const BETTER: readonly {
  readonly isSo: (one: Of) => boolean
  readonly isToo?: (one: Of, sec: number) => boolean
  readonly left: (one: Of) => LeftOut
}[] = [
  { isSo: (one) => !slides(one), left: () => 'slides' },
  {
    isSo: ({ kept }) => kept.rest.all <= CLEAR_DB,
    isToo: (one, sec) => one.kept.rest.all <= CLEAN_DB && NEARLY * longestOf([one]) > sec,
    left: ({ kept }) => othersIn(kept.rest),
  },
]

/**
 * The strokes of a key that are played in turn: the longest, and those that last
 * nearly as long. One that was cut while it sounds stops dead there, and one that
 * is over by itself goes before that, unless it only seems to be held and is known
 * to be struck, so that it rings on, or is held: what goes round for as long as
 * somebody holds it needs no end.
 */
function inTurn(
  those: readonly Of[],
  { isStruck = false, isHeld = false }: Ending,
): readonly FoundStroke[] {
  const ends = ({ kept: { stroke } }: Of): boolean =>
    isHeld ||
    (isStruck && stroke.held === true) ||
    stroke.ringsOn !== false ||
    stroke.letGo !== undefined
  const isEnded = those.some(ends)
  const lasts = (one: Of): number => (isEnded && !ends(one) ? 0 : one.sec)
  const worth = (one: Of): number => Math.min(LONG_SEC, lasts(one))
  // The longer one is that is held, the better the place that it can go round in.
  const best = [...those].sort((a, b) => (isHeld ? lasts(b) - lasts(a) : worth(b) - worth(a)))
  return best.map((one, i): FoundStroke => {
    const { atSec, kept } = one
    if (worth(one) < EVEN * worth(best[0])) return { atSec, left: 'short' }
    return i < TAKES ? { atSec, kept } : { atSec, left: 'more' }
  })
}

/** How long a stroke rings, in seconds. What is heard after it was let go is none of it. */
function rings({ stroke: { from, letGo, ringsSec } }: KeptStroke, sampleRate: number): number {
  return letGo ? Math.min(ringsSec, (letGo.at - from) / sampleRate) : ringsSec
}

/**
 * How far all of it is out of tune, in half steps, from -0.5 to 0.5: an
 * instrument that is a quarter tone flat has its notes half way between two
 * keys, and each of them is to go the same way.
 */
function outOfTune(strokes: readonly FoundStroke[]): number {
  let [x, y] = [0, 0]
  for (const { kept } of strokes) {
    const turn = 2 * Math.PI * (kept?.stroke.note?.value ?? NaN)
    if (Number.isNaN(turn)) continue
    x += Math.cos(turn)
    y += Math.sin(turn)
  }
  return Math.atan2(y, x) / (2 * Math.PI)
}
