// Whether a stroke of a loop that has the figures of a snare surely is one. A clap,
// a wood block and a hand drum can lie where a snare does and be over nearly as
// soon, so by itself none of them can be told from it. What tells a snare is the
// rest of the loop: it is one of the loudest strokes in it, and it comes again.
// Where it stands in the bar says nothing. Some loops do not begin on the one, and
// some are played half as fast as they are counted.
//
// Whoever strikes the drums of a set one after another, to have each of them by
// itself, plays no beat, and nothing there has to come again. By its sound such a
// recording can be taken for a beat, since its strokes come evenly. It is told by
// its order: each drum is done with before the next begins, or all of them are
// struck once and then once more in the same order, with time for each to sound.
//
// The limits were found on 44 recorded loops, 24 of them with all of their parts at
// hand. Without them the snare of a kit was right in 14, half right in 2 and wrong
// in 12. With them it is right in 12 and wrong in none, and the rest have none.

import { begunAt, type DrumPart } from './drum-parts'

/** What is known of a recording that goes round or plays a beat: how many beats a minute it has, where anybody knows that. */
export interface Beat {
  readonly tempo?: number
}

/** A stroke of the loop, and what is measured of it. */
interface Struck {
  readonly atSec: number
  readonly part: DrumPart
}

/** A snare is no further under the loudest stroke than this, in dB, and comes again at this share of the places at least. A softer one has to come more often. */
const SURE = [
  { underDb: 6, share: 0.25 },
  { underDb: 8, share: 0.5 },
] as const
/** The bands from this one on tell which drum it is. Under it, at 150 Hz, a kick can be struck with it. */
const FROM_BAND = 2
/** Two strokes are of one drum where those bands differ by no more than this once they are as loud as each other, and where neither is louder by more than this, in dB. */
const ONE_DRUM = { apart: 6, louder: 8 } as const
/** They surely are where they are told as the same as well, and differ by no more than this. */
const SURELY_ONE = { apart: 3, louder: 4 } as const
/** Whoever goes round a set strikes this many drums in each round at least, and leaves this many seconds to each. */
const ROUND = { drums: 3, sec: 0.4 } as const
/** It is looked for every half a bar, in beats. */
const HALF_A_BAR = 2
/** A part of a loop is a bar of it or half of one when it is no longer than this, in beats. A bar of seven eighths has three and a half, and half a bar of five quarters two and a half. */
const LONGEST_PART = 3.75
/** What stands at a place is no further from it than this, in seconds. */
const NEAR_SEC = 0.035

const meanOf = (values: readonly number[]): number =>
  values.reduce((sum, value) => sum + value, 0) / values.length

/** Whether two strokes are of one drum, by their bands in dB. */
function areAlike(
  one: readonly number[],
  other: readonly number[],
  most: { readonly apart: number; readonly louder: number } = ONE_DRUM,
): boolean {
  const louder = one.slice(FROM_BAND).map((db, i) => db - other[i + FROM_BAND])
  const mean = meanOf(louder)
  const apart = Math.sqrt(meanOf(louder.map((db) => (db - mean) ** 2)))
  return apart <= most.apart && Math.abs(mean) <= most.louder
}

const isToldAs = ({ told }: DrumPart, other: DrumPart): boolean =>
  told.size === other.told.size && [...told].every((drum) => other.told.has(drum))

/**
 * How far apart the places are at which a drum of a loop comes again, in seconds:
 * half a bar by the tempo, and what comes of halving the loop. That is a bar of it
 * or half of one in any metre, and exact where the tempo is a little off. A loop
 * that rings on after its last bar is no such length, and has the tempo alone.
 */
function stepsOf(seconds: number, tempo: number): readonly number[] {
  const beat = 60 / tempo
  let part = seconds / 2
  while (part > LONGEST_PART * beat) part /= 2
  return [HALF_A_BAR * beat, part]
}

/**
 * Tells of a stroke of a loop that could be its snare whether it surely is.
 * `strokes` are all that are struck in the loop, one after another, which is so
 * many seconds long. Where they are no beat it can be any that has the figures.
 */
export function surelySnare<Stroke extends Struck>(
  strokes: readonly Stroke[],
  seconds: number,
  { tempo }: Beat,
): (stroke: Stroke) => boolean {
  const begun = new Map(strokes.map((stroke) => [stroke, begunAt(stroke.part)]))
  const levelOf = (stroke: Stroke): number => begun.get(stroke)?.all ?? -Infinity
  const bandsOf = (stroke: Stroke): readonly number[] => begun.get(stroke)?.bands ?? []
  const loudest = strokes.reduce((most, stroke) => Math.max(most, levelOf(stroke)), -Infinity)

  const canBeOne = (one: Stroke, other: Stroke): boolean => areAlike(bandsOf(one), bandsOf(other))
  const isOne = (one: Stroke, other: Stroke): boolean =>
    isToldAs(one.part, other.part) && areAlike(bandsOf(one), bandsOf(other), SURELY_ONE)

  /** Whether each drum is done with before the next one begins. */
  const isOneByOne = !strokes.some((one, i) => {
    const next = strokes.findIndex((other, at) => at > i && !canBeOne(one, other))
    return next > i && strokes.slice(next + 1).some((other) => isOne(one, other))
  })
  /** Whether so many drums are struck once each, and then once more in the same order. */
  const isRoundOf = (drums: number): boolean =>
    strokes.every((one, i) => {
      const again = strokes[i + drums] as Stroke | undefined
      const isInOrder = !again || isToldAs(one.part, again.part) || canBeOne(one, again)
      return isInOrder && !strokes.slice(i + 1, i + drums).some((other) => isOne(one, other))
    })
  const haveTime = strokes.every(
    ({ atSec }, i) => i === 0 || atSec - strokes[i - 1].atSec >= ROUND.sec,
  )
  const mostDrums = haveTime ? Math.floor(strokes.length / 2) : 0
  const rounds = Array.from({ length: mostDrums }, (_, i) => i + 1)
  const isRound = rounds.some((drums) => drums >= ROUND.drums && isRoundOf(drums))
  if (isOneByOne || isRound) return () => true

  /** The places so far apart that one of them stands at, but for its own. */
  function placesOf({ atSec }: Stroke, step: number): readonly number[] {
    const count = 2 * Math.max(1, Math.round(seconds / (2 * step)))
    const places = Array.from({ length: count }, (_, i) => (atSec % step) + i * step)
    return places.filter((sec) => sec < seconds && Math.abs(sec - atSec) > NEAR_SEC)
  }

  /** At which share of its places it comes again. Without a tempo there are none, and anywhere in the loop counts as seldom. */
  function comesAgain(stroke: Stroke): number {
    const others = strokes.filter(
      (other) => other !== stroke && areAlike(bandsOf(stroke), bandsOf(other)),
    )
    if (tempo === undefined) return others.length > 0 ? SURE[0].share : 0
    const shares = stepsOf(seconds, tempo).map((step) => {
      const places = placesOf(stroke, step)
      const again = places.filter((sec) =>
        others.some(({ atSec }) => Math.abs(atSec - sec) <= NEAR_SEC),
      )
      return places.length > 0 ? again.length / places.length : 0
    })
    return Math.max(...shares)
  }

  return (stroke) => {
    const [under, again] = [loudest - levelOf(stroke), comesAgain(stroke)]
    return SURE.some(({ underDb, share }) => under <= underDb && again >= share)
  }
}
