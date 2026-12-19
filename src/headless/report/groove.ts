// What goes round in a part, for its line, and whether chords do where the
// drums do. Beside a machine that plays its bars again and again the chords are
// one figure of a bar or two, and what changes is something else: a hand that
// strikes them somewhere else each time never meets the drums twice in the same
// place. That is a law of a style and not of music. So it is said only where
// most of the chords lie over drums that go round, and none of them does.
// Nothing is said of a piano over drums that a hand plays, of chords that are
// held, or of a tune.

import { type PlayedPart } from '../piece/perform'
import { groupOf, type Role } from '../piece/roles'
import { type Timeline } from '../piece/timeline'
import { counted, quoted } from '../say'
import { figureOf, goesRound, settles, strokesIn, strokesOf, struckIn } from './figure'
import { alikeIn } from './figure-touch'
import { isInFront, isStruck } from './hands'
import { machineIn, ROUNDS } from './machine'
import { barsOf, type Found } from './moments'
import { listedShort } from './say'
import { type FigureOutline, type PartOutline, type PieceOutline, type Remark } from './types'

/** A chord has so many tones, and a hand one fewer where two of them share it. Chords are struck when so much of what is struck has them: 22 % and more in the grooves this was set by, and 10 % in a tune with a chord now and then. */
const TONES = 3
const CHORDS = 1 / 6
/** What strikes no more often than this in a bar holds its chords, and has no rhythm to speak of. In those grooves it is 2.1 times and more. */
const STROKES = 1.5
/** How many beats a bar has where a gap between two chords can be one too many. */
const IN_FOUR = 4
/** So many bars of them lie over the drums, and so much of all of them, before anybody waits for a figure. */
const BARS = 8
const MOST = 0.5

/** What is a tune where it has no chords. It is told another way each time it comes, so nobody asks whether it goes round. */
const TUNES: readonly Role[] = ['lead', 'voice']

/** The rhythm that goes round in a part that is struck, for its line beside the others. */
export function roundIn(played: PlayedPart, timeline: Timeline): Pick<PartOutline, 'figure'> {
  const figure = isStruck(played) ? roundOf(played, timeline) : undefined
  return figure ? { figure } : {}
}

/** The rhythm that goes round in a part. Nobody has to be told where the next stroke of a pulse comes. */
function roundOf(played: PlayedPart, timeline: Timeline): FigureOutline | undefined {
  const isNoTune = !isTune(played) || haveChords([played], timeline)
  const figure = isNoTune ? figureOf([played], timeline) : undefined
  if (!figure || figure.stretches < ROUNDS || !goesRound(figure) || isPulse(figure))
    return undefined
  return strokesIn(figure.row) > STROKES * figure.bars ? figure : undefined
}

/**
 * What keeps a part where it is when another is to be heard beside it: it
 * leads, or it keeps the figure, whether it is struck or swells. Nothing where
 * it does neither, or where the other one leads, which comes before all else.
 */
export function staysBeside(
  played: PlayedPart,
  other: PlayedPart,
  timeline: Timeline,
): 'leads' | 'keeps the figure' | undefined {
  if (isTune(other)) return undefined
  if (isTune(played)) return 'leads'
  return isInFront(played) && roundOf(played, timeline) ? 'keeps the figure' : undefined
}

/** Whether every stroke is as far from the next as the others, over the bar line too. Only a figure of one bar can be so even: a longer one has lines in its row. */
function isPulse({ row }: FigureOutline): boolean {
  const gaps = (row + row).split('x').slice(1, -1)
  return gaps.every((gap) => gap === gaps[0])
}

/** The parts that are locked to the drums, by their names: those whose line has a figure, where they lie over drums that go round as well. Each time is to be as the one before it. With each come the strokes of its figure where those are all struck alike. */
export function lockedIn(
  parts: readonly PlayedPart[],
  timeline: Timeline,
  { parts: lines }: PieceOutline,
): ReadonlyMap<string, number | undefined> {
  const round = new Map(
    lines.flatMap(({ name, figure }) => (figure ? [[name, figure] as const] : [])),
  )
  if (round.size === 0) return new Map()
  const machine = machineIn(parts, timeline)
  const isOver = (played: PlayedPart): boolean => {
    const bars = struckIn([played], timeline)
    return bars.filter(({ bar }) => machine.has(bar)).length >= MOST * bars.length
  }
  return new Map(
    parts.flatMap((played) => {
      const { name } = played.part
      const figure = round.get(name)
      return figure && isOver(played) ? [[name, alikeIn(played, figure, timeline)] as const] : []
    }),
  )
}

/** What is worth a look in how the chords of a piece lie over its drums. */
export function groovesIn(parts: readonly PlayedPart[], timeline: Timeline): Found<Remark>[] {
  const machine = machineIn(parts, timeline)
  const isOver = (some: readonly PlayedPart[]): boolean => {
    const bars = struckIn(some, timeline)
    const over = bars.filter(({ bar }) => machine.has(bar))
    const strokes = over.reduce((sum, { steps }) => sum + strokesIn(steps), 0)
    return over.length >= Math.max(BARS, MOST * bars.length) && strokes > STROKES * over.length
  }
  const all = chordsIn(parts, timeline)
  const often = all.filter((part) => isOver([part]))
  // Where they are dealt out, none of the parts strikes often and all of them do.
  const chords = often.length > 0 ? often : all
  const figure = isOver(chords) ? figureOf(chords, timeline, machine) : undefined
  // Whoever listens finds the figure of one of them too, or the one that they have together.
  const others = [all, ...often.map((part) => [part])].flatMap(
    (some) => figureOf(some, timeline, machine) ?? [],
  )
  if (!figure || [figure, ...others].some(settles)) return []
  const { bars, row, same, stretches } = figure
  const names = chords.map(({ part }) => part.name)
  const of = bars === 1 ? counted(stretches, 'bar') : `${stretches} stretches of ${bars} bars`
  const comes =
    same > 1
      ? `the rhythm that comes most often, "${row}", is in ${same} of ${of}`
      : `each of their ${of} has a rhythm of its own`
  const said = `over drums that go round, the chords of ${listedShort(names.map(quoted))} never settle on a figure, and ${comes}: unless the piece tells a story, two bars that fit the drums and keep their rhythm to the end give them one, while notes, layers and a filter change`
  return [{ its: { code: 'no_figure', said, parts: names }, where: [] }]
}

/**
 * The bars over drums that go round, by their numbers, in which it matters how
 * much lies between the strokes of some chords: those in four, where the chords
 * have a rhythm of their own. A dance in three leaves most of its bar open, and
 * so does a pulse on two and four, or a chord now and then. That is how they go,
 * and nothing is missing there.
 */
export function rhythmIn(
  chords: readonly PlayedPart[],
  machine: ReadonlySet<number>,
  timeline: Timeline,
): ReadonlySet<number> {
  const inFour = new Set(
    barsOf(timeline).flatMap(({ number, place: { section } }) =>
      machine.has(number) && section.beatsPerBar === IN_FOUR ? [number] : [],
    ),
  )
  const bars = struckIn(chords, timeline).filter(({ bar }) => inFour.has(bar))
  const strokes = bars.reduce((sum, { steps }) => sum + strokesIn(steps), 0)
  const figure = figureOf(chords, timeline, inFour)
  const isRhythm = strokes > STROKES * bars.length && !(figure && isPulse(figure))
  return new Set(isRhythm ? bars.map(({ bar }) => bar) : [])
}

/** The parts that strike the chords of a piece: those that have them or, where none does, the hands that have them together. The bass is never one, whatever it strikes. */
export function chordsIn(parts: readonly PlayedPart[], timeline: Timeline): PlayedPart[] {
  const struck = parts.filter((played) => isStruck(played) && groupOf(played.part.role) !== 'bass')
  const alone = struck.filter((played) => haveChords([played], timeline))
  if (alone.length > 0) return alone
  const hands = struck.filter(
    (played) => !isTune(played) && haveChords([played], timeline, TONES - 1),
  )
  return haveChords(hands, timeline) ? hands : []
}

const isTune = ({ part: { role } }: PlayedPart): boolean => TUNES.includes(role)

/** Whether enough of what these strike has the tones of a chord. */
function haveChords(parts: readonly PlayedPart[], timeline: Timeline, least = TONES): boolean {
  const strokes = strokesOf(parts, timeline)
  const chords = strokes.filter(({ tones }) => tones.size >= least)
  return chords.length > 0 && chords.length >= CHORDS * strokes.length
}
