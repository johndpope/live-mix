// What is said of a groove whose middle falls away between the strokes of its
// chords. `bare.ts` counts out of the notes who joins a groove, and somebody who
// joins it can be too soft to fill anything. `holes.ts` measures what is left
// between the strokes in the finished sound. Both are of one thing, so where
// hardly anybody joins, how deep the hole is belongs to that sentence, and where
// too few bars have one neither is said. What fills it is said so that it can be
// written: whoever holds there already with the level that does it, or else a
// left hand that holds the chords, or a part of its own that does.

import { groupOf } from '../piece/roles'
import { quoted } from '../say'
import { bareIn } from './bare'
import { isColour } from './crowd'
import { chordsIn, rhythmIn } from './groove'
import { type HeardPiece } from './heard'
import {
  HOLE,
  type Hollow,
  hollowRounds,
  isMeasured,
  leftFrom,
  placeIn,
  powerOfStrokes,
} from './holes'
import { machineIn } from './machine'
import { median } from './median'
import { type Found, joined } from './moments'
import { cymbalsOf, ROUND } from './rounds'
import { type PartRows } from './rows'
import { listedShort, rounded } from './say'
import { MIDDLE, sharesIn, strengthOf } from './strength'
import { type Remark } from './types'

/** So many bars of a piece are hollow, in a row or not, before it is told. Eight that are open are how such a piece begins. */
const BARS = 16
/** How far the middle still falls once a hole is filled as it is said here, in dB: a little less than makes one. */
const FALLS = 8
/** Whoever is no further than this in a hole under what they are all through its two bars, in dB, holds there. */
const HOLDS = 6
/** The level of a part goes no higher. */
const HIGHEST = 12
/** What nobody asks to fill what lies between chords. */
const BESIDE: readonly string[] = ['drums', 'bass']
/** Who fills a hole where nobody holds: a left hand that lets no chord go before the next stroke, */
const LEFT_HAND =
  'a left hand on a sound that does not die away, which holds the two lowest notes of each chord until the next stroke, 4 dB under the chords and with a "duck" under the kick'
/**
 * or a part of its own: two tones of each chord, low and dark enough to stay
 * behind the strokes. In a groove whose middle fell by 35 dB it fell by 7 to 8
 * beside this one.
 */
const HELD = {
  part: { sound: 'choir', preset: 'Humming', level: 3 },
  play: { follow: 'chords', range: 'G3-Eb4', voices: 2 },
}
const IN_MIDDLE = sharesIn(MIDDLE)

/** What the middle of a groove does between its strokes, in words. */
export interface Hole {
  readonly falls: string
  /** In so many bars it does. */
  readonly bars: number
  /** What to do to fill it, as something that can be written. */
  readonly fill: string
}

/** What is worth a look in how much lies between the strokes of a groove, by its notes and by its sound. */
export function hollowIn(heard: HeardPiece): Found<Remark>[] {
  const { parts, prepared } = heard.rendered
  const { timeline } = prepared
  const chords = chordsIn(parts, timeline)
  const rhythm = rhythmIn(chords, machineIn(parts, timeline), timeline)
  const hollow = hollowRounds(heard).filter((round) => round.bars.some((bar) => rhythm.has(bar)))
  const bars = hollow.length * ROUND
  // Once it is measured the sound decides, and it does not matter how few join.
  if (bars < BARS && isMeasured(heard)) return []
  const hole =
    bars < BARS ? undefined : { falls: fallsBy(heard, hollow), bars, fill: fillOf(heard, hollow) }
  const bare = bareIn(parts, timeline, hole)
  if (bare.length > 0 || !hole) return bare
  const names = chords.map(({ part }) => part.name)
  const said = `between the strokes of ${listedShort(names.map(quoted))} ${hole.falls}, and so in ${bars} bars: unless that is the point, ${hole.fill}`
  return [{ its: { code: 'hollow', said, parts: names }, where: joined(hollow) }]
}

/** How far the middle falls, and where in every two bars. What a cymbal has there does not count. */
function fallsBy({ rendered: { parts } }: HeardPiece, hollow: readonly Hollow[]): string {
  const deep = rounded(median(hollow.map(({ weight }) => weight)), 0)
  const steps = hollow.map(({ step }) => step)
  const often = (step: number): number => steps.filter((each) => each === step).length
  const most = steps.reduce((one, step) => (often(step) > often(one) ? step : one))
  const { bar, beat } = placeIn(hollow[0].levels, most)
  const ringing = parts.flatMap((part) => cymbalsOf(part).ringing)
  const isUnderOne = ({ startSec, endSec }: Hollow): boolean =>
    ringing.some(({ atSec, durSec }) => atSec < endSec && startSec < atSec + durSec)
  const beside = hollow.some(isUnderOne) ? ' beside the cymbals' : ''
  return `what lies from ${MIDDLE.join(' to ')} Hz${beside} falls by ${deep} dB for two sixteenths or longer, in every two bars from beat ${beat} of the ${bar === 1 ? 'first' : 'second'}`
}

/** What fills the holes of some rounds. */
function fillOf({ masking }: HeardPiece, hollow: readonly Hollow[]): string {
  const parts = masking.parts.filter(({ part }) => cymbalsOf(part).ringing.length === 0)
  const mean = (of: (round: Hollow) => number): number =>
    hollow.reduce((sum, round) => sum + of(round), 0) / hollow.length
  const inHoles = parts.map((rows) =>
    mean(({ at, step }) => strengthOf(rows, IN_MIDDLE, at[step], at[(step + HOLE) % at.length])),
  )
  const all = inHoles.reduce((sum, its) => sum + its, 0)
  // A limiter can hold all of it down there, so a part is taken for its share of what is left and not for how loud it was made.
  const left = mean(({ levels, step }) => leftFrom(levels, step))
  const lacks = mean(({ levels }) => 10 ** (-FALLS / 10) * powerOfStrokes(levels)) - left
  const ways = parts.flatMap((rows, n) => {
    const { name, level } = rows.part.part
    const always = mean(({ startSec, endSec }) => strengthOf(rows, IN_MIDDLE, startSec, endSec))
    if (!canHold(rows) || inHoles[n] <= always * 10 ** (-HOLDS / 10)) return []
    const gains = lacks / ((left * inHoles[n]) / all)
    const to = Math.ceil(level + 10 * Math.log10(1 + gains))
    return to <= HIGHEST ? [{ name, up: to - level, to }] : []
  })
  if (ways.length > 0) {
    const { name, to } = ways.reduce((one, each) => (each.up < one.up ? each : one))
    return `turn up ${quoted(name)}, which holds there and is too soft, to a "level" of ${to}`
  }
  const isWritten = hollow.every(({ place }) => place.section.chords.length > 0)
  const { range, voices } = HELD.play
  const plays = isWritten
    ? JSON.stringify(HELD.play)
    : `${voices} tones of each chord between ${range.replace('-', ' and ')}`
  return `fill that with ${LEFT_HAND}, or with a part like ${JSON.stringify(HELD.part)} that plays ${plays}`
}

const canHold = ({ part: { part } }: PartRows): boolean =>
  !isColour(part.role) && !part.sound.drums && !BESIDE.includes(groupOf(part.role))
