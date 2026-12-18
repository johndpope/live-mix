// How the strokes of something that was played lie against the beat. A hand
// may be late, and it may swing: then it is as late each time at the same
// place of the beat, and that is meant. So the middle of each place is taken
// off first, and what is left is how far the hand strays.

import { evenlyPlaced } from './evenly'
import { rounded } from './say'

/** A stroke, by the beat it falls on and how long a beat is there, in ms. */
export interface OnBeat {
  readonly beat: number
  readonly beatMs: number
  /** Where it lies in its recording, in whatever that is measured in. Absent for a note. */
  readonly from?: number
}

/** A stroke with the beat it belongs on, and how far behind that it comes, in ms: under nothing before it. */
export interface Strayed<Stroke> {
  readonly stroke: Stroke
  readonly place: number
  readonly off: number
}

export interface Straying<Stroke = OnBeat> {
  /** Into how many parts a beat is divided by its places: 4 for sixteenths. */
  readonly parts: number
  /** How far two places lie apart at the least, in beats: half a beat where all strokes are on eighths. */
  readonly apart: number
  /** How far behind those the strokes lie in the middle, in ms. */
  readonly middle: number
  /** How far the latest tenth of the strokes lies behind the earliest, in ms. */
  readonly spread: number
  /** Those that stand alone, in order. Where several come at once, nobody can say which is on the beat. */
  readonly strokes: readonly Strayed<Stroke>[]
  /** Whether all of them together are a tremolo, in no time of the beat. That is one long sound, and nothing in it is late. */
  readonly trembles: boolean
}

/** Strokes that lie further apart than this from the early ones to the late stumble beside a drum, in ms. */
export const STRAYS = 40
/**
 * And so many of them have to be different ones. Of fewer a single one that is
 * meant to come early decides it, and a loop that goes round plays the same
 * ones again.
 */
const MANY = 12

/** The parts of a beat that are played: sixteenths, triplets of eighths and of sixteenths, and fives. */
const SIXTEENTHS = 4
const TRIPLETS = 3
const OTHERS = [TRIPLETS, 6, 5] as const
/**
 * All of them are on eighths where none lies further from one than this, as a
 * share of the way to the next, and the mean of them no further than that: at
 * a third of it is a triplet, and those that are on sixteenths too are a
 * quarter of it off on the whole.
 */
const EIGHTHS = 2
const NEARBY = 0.3
const NEARER = 0.2
/** Others are meant where the strokes lie so much nearer to those, as a share. A hand that strays is by chance near to any. */
const CLEARLY = 0.6
/** Strokes nearer than this are a roll, a grace note or a trill, in beats. */
const ALONE = 0.15
/** All that is struck in so many ms is one stroke. */
const AT_ONCE = 30
/** From so many strokes on the same place of the beat what they have in common is a habit. */
const HABIT = 6
/** The strokes of a tremolo follow each other after one and the same time, which lies between these two, in ms. */
const QUICKEST = 60
const SLOWEST = 170
/**
 * How near the gaps between its strokes are to that time, or to a whole number
 * of it where some were not heard, as the mean of their cosines: one where all
 * are right on it, and nothing where they lie anywhere.
 */
const EVENLY = 0.6
/** So large a share of those gaps goes no further than to the next stroke, and half of them no further than to the one after it. */
const TO_THE_NEXT = 0.2
/** A time this near to a part of the beat, as a share of that, is no tremolo's: the take is in time, or has another tempo. */
const IN_TIME = 0.05

/** How some strokes lie against the beat, whatever order they come in. */
export function strayingOf<Stroke extends OnBeat>(all: readonly Stroke[]): Straying<Stroke> {
  const inOrder = [...all].sort((a, b) => a.beat - b.beat)
  const alone = standingAlone(inOrder)
  if (alone.length === 0) {
    const nothing = { middle: 0, spread: 0, strokes: [], trembles: false }
    return { parts: SIXTEENTHS, apart: 1 / SIXTEENTHS, ...nothing }
  }
  const usual = laidOn(alone, SIXTEENTHS)
  const other = OTHERS.map((parts) => laidOn(alone, parts)).reduce((best, each) =>
    each.far < best.far ? each : best,
  )
  const beatMs = middleOf(alone.map((each) => each.beatMs))
  const even = evenTime(inOrder)
  /** Whether most of them follow each other after so large a part of a beat. */
  const isAfter = (each: number): boolean => Math.abs((even * each) / beatMs - 1) <= IN_TIME
  // A take of another tempo comes past every place of the beat. Its triplets are known by the time between them.
  const { parts, apart, late, ...laid } =
    other.far < CLEARLY * usual.far
      ? other
      : isAfter(TRIPLETS)
        ? laidOn(alone, TRIPLETS)
        : (onEighths(alone) ?? usual)
  const places = evenlyPlaced(alone, laid.places, parts)
  const rest = alone.map(({ beat }, n) => beat * parts - late - places[n])
  const beside = besideHabits(rest, places, parts)
  const strokes = alone.map((stroke, n) => ({
    ...{ stroke, place: places[n] / parts },
    off: (beside[n] * stroke.beatMs) / parts,
  }))
  const off = strokes.map((each) => each.off).sort((a, b) => a - b)
  return {
    ...{ parts, apart, strokes },
    middle: ((late + middleOf(rest)) * beatMs) / parts,
    spread: spreadOf(off),
    // A note that is repeated as fast as a hand goes, on no part of the beat.
    trembles: even <= SLOWEST && !isAfter(parts),
  }
}

/** Whether some strokes stray so far that they stumble beside a drum. */
export const isAstray = ({ spread, strokes, trembles }: Straying): boolean =>
  spread > STRAYS && !trembles && new Set(strokes.map(({ stroke }) => stroke.from)).size >= MANY

/** What goes further and further from the beat in the course of its recording: it has another tempo than it is taken for. */
export interface Drift<Stroke = OnBeat> {
  /** How far behind the beat it is at its first stroke and at its last, in ms. */
  readonly from: number
  readonly to: number
  /** How much slower it is than it is taken for, as a share. Under nothing it is faster. */
  readonly slower: number
  /** Its strokes on the beats that they belong on, each as far off as it has gone from there, in the order of the recording. */
  readonly strokes: readonly Strayed<Stroke>[]
  /** Where in the recording it comes to a beat of the piece, as the first of those strokes is played there. */
  readonly at: (beat: number) => number
}

/**
 * The drift of some strokes, where most of what they stray is that. Each has
 * its place in the recording, in whatever lasts `unitMs` there. The line goes
 * from the middle of the first third to that of the last, so that no stroke
 * bends it that lies far beside the others. What goes as far as from one place
 * to the next could have begun on either: it is taken for the one it is nearest
 * to where the recording `begins` to be in time.
 */
export function driftOf<Stroke extends OnBeat>(
  straying: Straying<Stroke>,
  unitMs: number,
  begins = 0,
): Drift<Stroke> | undefined {
  const { parts, spread } = straying
  if (spread <= STRAYS) return undefined
  const strokes = followed(straying)
  const behind = strokes.map(({ off }) => off)
  const places = strokes.map(({ place }) => Math.round(place * parts))
  const beside = besideHabits(behind, places, parts)
  const all = strokes.map(({ stroke: { from = 0 } }, n) => ({ from, off: beside[n] }))
  const third = Math.ceil(all.length / 3)
  const [first, last] = [all.slice(0, third), all.slice(-third)].map((those) => ({
    from: middleOf(those.map(({ from }) => from)),
    off: middleOf(those.map(({ off }) => off)),
  }))
  const slope = last.from > first.from ? (last.off - first.off) / (last.from - first.from) : 0
  const left = all.map(({ from, off }) => off - slope * from).sort((a, b) => a - b)
  if (spreadOf(left) >= Math.min(STRAYS, spread / 2)) return undefined
  const slower = slope / unitMs
  const [{ stroke }] = strokes
  const line = middleOf(behind) + atShare(left, 0.5)
  const aside = Math.round(((line + slope * begins) * parts) / stroke.beatMs)
  const lineAt = (from: number): number => line + slope * from - (aside * stroke.beatMs) / parts
  return {
    ...{ from: lineAt(all[0].from), to: lineAt(all[all.length - 1].from), slower },
    strokes: strokes.map((each) => ({
      stroke: each.stroke,
      place: each.place + aside / parts,
      off: each.off - (aside * each.stroke.beatMs) / parts,
    })),
    // As many beats on as it is taken for, and by then it is as much further behind.
    at: (beat) =>
      (all[0].from + ((beat - stroke.beat) * stroke.beatMs + lineAt(0)) / unitMs) / (1 - slower),
  }
}

/**
 * Some strokes with the places they come from, one after the other in their
 * recording. Those of a take that goes on past half a place lie nearer to the
 * next one from there on: they jump to the other side of the beat.
 */
function followed<Stroke extends OnBeat>({ strokes, apart }: Straying<Stroke>): Strayed<Stroke>[] {
  const inRecording = [...strokes].sort((a, b) => (a.stroke.from ?? 0) - (b.stroke.from ?? 0))
  let passed = 0
  let last: number | undefined
  return inRecording.map(({ stroke, place: near }) => {
    const off = stroke.beat - near
    if (last !== undefined && Math.abs(off - last) > 0.5 * apart) passed += Math.sign(last - off)
    last = off
    const place = near - passed * apart
    return { stroke, place, off: (stroke.beat - place) * stroke.beatMs }
  })
}

/** What a drift comes to, in words. */
export const slowerSaid = ({ slower }: Drift): string =>
  `${rounded(100 * Math.abs(slower))}% ${slower > 0 ? 'slower' : 'faster'} than it is taken for`

/** How far something lies behind something else, in words. */
export const behindSaid = (ms: number, what: string): string =>
  `${Math.abs(Math.round(ms))} ms ${Math.round(ms) < 0 ? 'before' : 'behind'} ${what}`

/** The strokes that nothing else comes close to, those that come at once as the first of them. */
function standingAlone<Stroke extends OnBeat>(inOrder: readonly Stroke[]): Stroke[] {
  const rows: Stroke[][] = []
  for (const stroke of inOrder) {
    const last = rows.at(-1)?.at(-1)
    if (last && stroke.beat - last.beat < ALONE) rows[rows.length - 1].push(stroke)
    else rows.push([stroke])
  }
  return rows.flatMap((row) => {
    const [first] = row
    return (row[row.length - 1].beat - first.beat) * first.beatMs <= AT_ONCE ? [first] : []
  })
}

/** The time after which most of some strokes in order follow each other, or a whole number of it, in ms. NaN where there is none. */
function evenTime(inOrder: readonly OnBeat[]): number {
  const gaps = inOrder.slice(1).map(({ beat, beatMs }, n) => (beat - inOrder[n].beat) * beatMs)
  gaps.sort((a, b) => a - b)
  let [most, time] = [EVENLY * gaps.length, NaN]
  // Longer times than those of a tremolo are tried too: strokes that one of those fits better are heard one by one.
  for (let ms = QUICKEST; ms <= 2 * SLOWEST; ms += 1) {
    if (atShare(gaps, TO_THE_NEXT) > 1.5 * ms || atShare(gaps, 0.5) > 2.5 * ms) continue
    const even = gaps.reduce((sum, gap) => sum + Math.cos((2 * Math.PI * gap) / ms), 0)
    if (even > most) [most, time] = [even, ms]
  }
  return time
}

/**
 * Strokes on a beat of so many parts, all in parts. How late they are together
 * is found first, going round: a take that is half a part late would else lie
 * on both sides of its places.
 */
function laidOn(strokes: readonly OnBeat[], parts: number) {
  let [across, up] = [0, 0]
  for (const { beat } of strokes) {
    across += Math.cos(2 * Math.PI * beat * parts)
    up += Math.sin(2 * Math.PI * beat * parts)
  }
  const late = Math.atan2(up, across) / (2 * Math.PI)
  const places = strokes.map(({ beat }) => Math.round(beat * parts - late) + 0)
  const rest = strokes.map(({ beat }, n) => beat * parts - late - places[n])
  const far = rest.reduce((sum, each) => sum + Math.abs(each), 0) / rest.length
  return { parts, apart: 1 / parts, late, places, rest, far }
}

/**
 * Strokes that are all near to an eighth, laid on those. One that is off by
 * more than half a sixteenth would else count for the sixteenth beside its own.
 */
function onEighths(
  strokes: readonly OnBeat[],
): Omit<ReturnType<typeof laidOn>, 'rest'> | undefined {
  const { apart, late, places, rest, far } = laidOn(strokes, EIGHTHS)
  if (far > NEARER || rest.some((each) => Math.abs(each) > NEARBY)) return undefined
  const times = SIXTEENTHS / EIGHTHS
  // They can all be on the sixteenths between, and are then not late by one.
  const between = Math.round(times * late)
  return {
    ...{ parts: SIXTEENTHS, apart, late: times * late - between, far },
    places: places.map((place) => times * place + between),
  }
}

/** How far some strokes lie behind their places, less what those have in common that fall on the same place of a beat. */
function besideHabits(
  behind: readonly number[],
  places: readonly number[],
  parts: number,
): number[] {
  // One on a place of its own goes with the beats that it lies between.
  const parting = places.map((place) => (Number.isInteger(place) ? modulo(place, parts) : 0))
  const habits = Array.from({ length: parts }, (_, part) => {
    const those = behind.filter((_, n) => parting[n] === part)
    return middleOf(those.length >= HABIT ? those : behind)
  })
  return behind.map((each, n) => each - habits[parting[n]])
}

const modulo = (value: number, by: number): number => ((value % by) + by) % by

const middleOf = (values: readonly number[]): number =>
  atShare(
    [...values].sort((a, b) => a - b),
    0.5,
  )

/** How far the latest tenth lies behind the earliest. They are in order. */
const spreadOf = (sorted: readonly number[]): number => atShare(sorted, 0.9) - atShare(sorted, 0.1)

/** What so large a share of some values lies under. They are in order. */
function atShare(sorted: readonly number[], share: number): number {
  const at = share * (sorted.length - 1)
  const under = Math.floor(at)
  return sorted[under] + (at - under) * (sorted[Math.ceil(at)] - sorted[under])
}
