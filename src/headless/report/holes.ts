// How deep the hole is that opens between the strokes of a groove. Chords that
// are struck and let go leave the middle of a piece to whoever holds a note
// there. Where nobody does, or nobody who is loud enough, everything between
// the bass and the hats falls away in every round, however busy the hats are
// over it. It is measured in the finished sound, so what a room adds counts too.
//
// A groove goes round, so its holes lie at the same place each time. Eight bars
// are taken as four rounds of two, and what counts at each sixteenth is the
// middle of the four: a fill, or a voice that comes in once, moves it by little.

import { type HeardPiece } from './heard'
import { median } from './median'
import { IN_BEAT, inDb, type Round, ROUND, roundsIn } from './rounds'
import { rounded } from './say'
import { type HoleReport } from './types'

/** So many rounds are looked at together, each time half as many further on. */
const TOGETHER = 4
/** So many sixteenths in a row are a hole. */
export const HOLE = 2
/** A round is as strong as its sixth sixteenth from the strongest down: a figure has about so many strokes in two bars. */
const STROKES = 6
/** The chords strike so often in a round at the least, or they have no figure there that anything could lie between. */
const LEAST = 3
/** Two sixteenths in a row are a hole from so many dB under that. On the grooves this was set by nothing would be told otherwise with a limit of 9 or of 11. */
const DEEP = 10
/** No hole is told to be deeper than this, in dB: what lies further down is silence. */
const SILENT = 60

/** A round with a hole in it, which begins on one of its sixteenths. It is as heavy as that is deep. */
export interface Hollow extends Round {
  readonly step: number
}

/** The rounds with a hole, in all of a piece. */
export const hollowRounds = (heard: HeardPiece): Hollow[] => roundsIn(heard).flatMap(holesIn)

/** How deep it is in each section as it is played. Undefined where no figure goes round with the drums for two rounds and more. */
export function holesOf(heard: HeardPiece): (HoleReport | undefined)[] {
  const rounds = roundsIn(heard)
    .flat()
    .filter(({ strokes }) => strokes >= LEAST)
  return heard.places.map(({ place }) => {
    const its = rounds.filter((round) => round.place === place)
    if (its.length < 2) return undefined
    const levels = middleOf(its)
    const step = emptiest(levels)
    return { deep: rounded(depthAt(levels, step)), ...placeIn(levels, step) }
  })
}

/** Whether it was measured in any section. */
export const isMeasured = (heard: HeardPiece): boolean =>
  holesOf(heard).some((hole) => hole !== undefined)

/** Where a sixteenth of a round lies: in which of its bars, and on which beat of that. */
export function placeIn(
  { length }: Round['levels'],
  step: number,
): Pick<HoleReport, 'bar' | 'beat'> {
  const inBar = length / ROUND
  return { bar: Math.floor(step / inBar) + 1, beat: (step % inBar) / IN_BEAT + 1 }
}

/** Those of some rounds that have a hole. Four that lie over the edge of a held chord have it in some of them alone, so each is asked for itself as well. */
function holesIn(rounds: readonly Round[]): Hollow[] {
  const found = new Map<Round, Hollow>()
  for (let first = 0; first + TOGETHER <= rounds.length; first += TOGETHER / 2) {
    const four = rounds.slice(first, first + TOGETHER)
    if (four.some(({ strokes }) => strokes < LEAST)) continue
    const levels = middleOf(four)
    const step = emptiest(levels)
    const weight = depthAt(levels, step)
    if (weight < DEEP) continue
    for (const round of four.filter((each) => depthAt(each.levels, step) >= DEEP)) {
      if (weight > (found.get(round)?.weight ?? 0)) found.set(round, { ...round, step, weight })
    }
  }
  return [...found.values()]
}

/** What is in the middle of some rounds at each of their sixteenths. */
const middleOf = (rounds: readonly Round[]): number[] =>
  rounds[0].levels.map((_, step) => median(rounds.map(({ levels }) => levels[step])))

/** How strong the strokes of a round are, as power. */
export const powerOfStrokes = (levels: Round['levels']): number =>
  10 ** ([...levels].sort((a, b) => b - a)[STROKES - 1] / 10)

/** How much is left from a sixteenth on, for as long as a hole is, where most of that is. After the last one comes the first again. */
export const leftFrom = (levels: Round['levels'], step: number): number =>
  10 **
  (Math.max(...Array.from({ length: HOLE }, (_, n) => levels[(step + n) % levels.length])) / 10)

const emptiest = (levels: Round['levels']): number =>
  levels.reduce(
    (least, _, step) => (leftFrom(levels, step) < leftFrom(levels, least) ? step : least),
    0,
  )

/** How far what is left from a sixteenth on lies under the strokes, in dB. */
const depthAt = (levels: Round['levels'], step: number): number =>
  Math.min(SILENT, inDb(powerOfStrokes(levels)) - inDb(leftFrom(levels, step)))
