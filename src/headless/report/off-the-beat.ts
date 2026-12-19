// A take that was not played to the beat beside it: neither is wrong, and the
// two stumble together. The strokes that were heard in a recording are held
// against the beat in those seconds in which a drum keeps one. What is as late
// each time at its place of the beat is how somebody plays, and is let be, and
// so is an echo that was recorded with it. Two parts that strike the same beat
// apart from each other are looked for beside that.

import { listed } from '../names'
import { keepsBeat } from '../piece/tight'
import { type Timeline } from '../piece/timeline'
import { amount, quoted } from '../say'
import { strayingPlayed } from './echoes'
import { type HeardPiece } from './heard'
import { hasBeats, laidSaid, placeSaid } from './mends'
import { type Found, holding, placeOf, tenthFrom } from './moments'
import { type PartRows } from './rows'
import { listedShort, rounded } from './say'
import {
  behindSaid,
  type Drift,
  driftOf,
  isAstray,
  slowerSaid,
  STRAYS,
  type Straying,
} from './straying'
import { isDrum, isTake, type PlacedStroke, strokesIn } from './struck'
import { twoParts } from './two-parts'
import { type Remark } from './types'

/** A drum keeps the beat with so many strokes, when more than this share of them are so near to their places, in ms. */
const KEEPS = 8
const MOSTLY = 0.75
const NEAR = 15
/** A stroke this far from its place is one of those that stray, in ms. Where a take does, there is always one. */
const FAR = STRAYS / 2
/** A piece of a take that drifts goes no further from the beat than this before the next one begins on it, in ms. With less than `STRAYS` nothing is told. */
const GOES = 35
/** Nothing is heard for so long where a piece is over before its place is, in ms. A shorter hole is none. */
const SILENT = 10

/** Where there is no take to be held against a drum. */
const NOBODY: { readonly kept: Uint8Array; readonly keeper?: string } = { kept: new Uint8Array() }

interface Astray extends Straying<PlacedStroke> {
  readonly rows: PartRows
  readonly drift?: Drift<PlacedStroke>
}

/** The takes that stray from the beat of a drum, and two parts that run against each other, where there are any. */
export function offTheBeat(heard: HeardPiece): Found<Remark>[] {
  const takes = heard.masking.parts.filter((rows) => isTake(rows, heard))
  // What no take is held against is not looked for.
  const { kept, keeper } = takes.length === 0 ? NOBODY : beatKept(heard)
  const astray = keeper === undefined ? [] : strayingFrom(keeper, kept, takes, heard)
  const told = astray.flatMap(({ its }) => its.parts ?? [])
  return [...astray, ...twoParts(heard, keeper !== undefined, told)]
}

/** The takes that stray from the beat that a drum keeps in those seconds. */
function strayingFrom(
  keeper: string,
  kept: Uint8Array,
  takes: readonly PartRows[],
  heard: HeardPiece,
): Found<Remark>[] {
  const astray = takes
    .flatMap((rows): Astray[] => {
      const strokes = strokesIn(rows, heard).filter(({ sec }) => kept[Math.floor(sec)] === 1)
      const straying = strayingPlayed(strokes)
      if (!isAstray(straying)) return []
      const drift = driftIn(rows, straying)
      // One that goes no further from its start to its end than a hand may stray is let be.
      const isSlight = drift !== undefined && Math.abs(drift.to - drift.from) <= STRAYS
      return isSlight ? [] : [{ rows, ...straying, drift }]
    })
    .sort((a, b) => b.spread - a.spread)
  if (astray.length === 0) return []
  const [first] = astray
  const parts = astray.map(({ rows }) => rows.part.part.name)
  const drift = astray.length === 1 ? first.drift : undefined
  const { strokes } = drift ?? first
  const how = drift ? driftSaid(drift, quoted(keeper)) : howSaid(astray, quoted(keeper))
  const { timeline } = heard.rendered.prepared
  const mend =
    (drift && piecesOf(drift, first.rows, timeline)) ?? mendOf(strokes, first.rows, parts.length)
  const said = `${listedShort(parts.map(quoted))} ${how}: ${mend}, or play ${parts.length > 1 ? 'takes that were' : 'a take that was'} played to a beat`
  return [
    {
      its: { code: 'off_the_beat', said, parts },
      where: holding(strokes, ({ off }) => Math.abs(off) - FAR).map(({ stroke, place, off }) => ({
        ...tenthFrom(stroke.sec, heard.measures.whole.seconds, plainly(off)),
        beat: place,
      })),
    },
  ]
}

/** How far a stroke is off, to the ms: of those that are as far the first is told. */
const plainly = (off: number): number => Math.round(Math.abs(off))

/** The drift of a take, where it has one. A loop is in time at its start, and what has no beat of its own where it is cut in. */
function driftIn(
  rows: PartRows,
  straying: Straying<PlacedStroke>,
): Drift<PlacedStroke> | undefined {
  const [{ stroke }] = straying.strokes
  return hasBeats(rows) ? driftOf(straying, stroke.beatMs) : driftOf(straying, 1000, stroke.from)
}

function driftSaid(drift: Drift, keeper: string): string {
  const [from, to] = [drift.from, drift.to].map((ms) => behindSaid(ms, 'it'))
  return `drifts from the beat that ${keeper} keeps, from ${from} at its start to ${to} at its end, so it is ${slowerSaid(drift)}`
}

function howSaid(astray: readonly Astray[], keeper: string): string {
  const isOne = astray.length === 1
  const spreads = astray.map((each) => String(Math.round(each.spread)))
  const far = astray.map(
    (each) =>
      `${each.strokes.filter(({ off }) => Math.abs(off) > FAR).length} of ${each.strokes.length}`,
  )
  const [verb, its] = isOne ? ['strays', 'its'] : ['stray', 'their']
  return `${verb} from the beat that ${keeper} keeps, with ${listed(spreads)} ms between ${its} early strokes and ${its} late ones and ${listed(far)} more than ${FAR} ms off`
}

/** What brings so many takes to the beat: each of their strokes is laid there. One that has no beat to be laid by is cut by hand. */
function mendOf(strokes: Astray['strokes'], rows: PartRows, takes: number): string {
  if (!keepsBeat(rows.part.part.sound)) return byHand(strokes, rows, takes)
  return takes > 1
    ? `a cut with "tight": 1, as ${laidSaid(rows)} for ${quoted(rows.part.part.name)}, lays each of their strokes on the beat`
    : `${laidSaid(rows)} lays each of its strokes on the beat`
}

/** The same by hand, with the piece that does it for the plainest stroke of the first. */
function byHand(strokes: Astray['strokes'], rows: PartRows, takes: number): string {
  const pieces = strokes.slice(1).flatMap((next, n) => {
    const { stroke, place, off } = strokes[n]
    // The one after it can be out of another piece or the next round of a loop, or lie on the same place of the beat.
    const goesOn = next.stroke.run === stroke.run && (next.stroke.from ?? 0) > (stroke.from ?? 0)
    const [from, to] = [stroke, next.stroke].map((each) => placeSaid(each.from ?? 0, rows))
    const lasts = amount(rounded(next.place - place, 3))
    // One that is over before its place is leaves a hole there.
    const over = next.place - place - (next.stroke.beat - stroke.beat)
    const isLong = over * stroke.beatMs < SILENT
    return goesOn && isLong && next.place > place
      ? [{ weight: plainly(off), said: `"${from}-${to}:${lasts}"` }]
      : []
  })
  const plainest = pieces.sort((a, b) => b.weight - a.weight).at(0)
  const [them, where] = takes > 1 ? ['them', ` in ${quoted(rows.part.part.name)}`] : ['it', '']
  const example = plainest ? `, as ${plainest.said} does for one${where} that is far off` : ''
  return `"cut" ${them} from each stroke to the next and give each piece the beats it should last${example}`
}

/**
 * What brings a take of another tempo to the beat, with the first two pieces of what is played of it, each as long
 * as it can be: so the most is kept of how it was played. Nothing where they would leave holes, as the pieces of
 * one that is faster do, and the first of one that begins too late to have all of its beats.
 */
function piecesOf(
  { strokes, slower, at }: Drift<PlacedStroke>,
  rows: PartRows,
  timeline: Timeline,
): string | undefined {
  const [{ stroke, place }] = strokes
  const last = strokes[strokes.length - 1].stroke.from ?? 0
  const { beat = 0, section } = placeOf(place, timeline) ?? {}
  const bar = section?.beatsPerBar ?? 4
  // From the bar on in which it comes in, or from the first beat in there that its recording has.
  const begins = Math.ceil(at(0) / (at(0) - at(1)) - 0.2)
  const start = Math.max(begins, beat + bar * Math.floor((place - beat) / bar))
  const most = GOES / (Math.abs(slower) * stroke.beatMs)
  const lasts =
    [4 * bar, 2 * bar, bar, 2].find((beats) => beats <= most && at(start + 2 * beats) < last) ?? 1
  const cuts = [0, 1, 2].map((n) => Math.max(0, at(start + n * lasts)))
  // How much of its recording such a piece would play if it were in time.
  const whole = lasts * (at(1) - at(0)) * (1 - slower)
  const hole = ((whole - (cuts[1] - cuts[0])) / (whole / lasts)) * stroke.beatMs
  if (hole > SILENT) return undefined
  const [first, second, third] = cuts.map((each) => placeSaid(each, rows))
  const often = lasts === 1 ? 'beat' : `${lasts} beats`
  return `"cut" it anew every ${often}, beginning with "${first}-${second}:${lasts} ${second}-${third}:${lasts}"`
}

/** The seconds in which a drum keeps the beat, and the drum that does so most. */
function beatKept(heard: HeardPiece): { kept: Uint8Array; keeper?: string } {
  const kept = new Uint8Array(Math.ceil(heard.measures.whole.seconds) + 3)
  const keepers = heard.masking.parts.filter(isDrum).flatMap((rows) => {
    const { strokes } = strayingPlayed(strokesIn(rows, heard))
    const near = strokes.filter(({ off }) => Math.abs(off) < NEAR)
    if (strokes.length < KEEPS || near.length <= MOSTLY * strokes.length) return []
    for (const { stroke } of near) {
      const at = Math.floor(stroke.sec)
      kept.fill(1, Math.max(0, at - 1), at + 3)
    }
    return [{ name: rows.part.part.name, count: near.length }]
  })
  const [most] = keepers.sort((a, b) => b.count - a.count)
  return { kept, keeper: most?.name }
}
