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
import { isStruck } from './hands'
import { machineIn, ROUNDS } from './machine'
import { type Found } from './moments'
import { listedShort } from './say'
import { type FigureOutline, type PartOutline, type PieceOutline, type Remark } from './types'

/** A chord has so many tones, and a hand one fewer where two of them share it. Chords are struck when so much of what is struck has them: 22 % and more in the grooves this was set by, and 10 % in a tune with a chord now and then. */
const TONES = 3
const CHORDS = 1 / 6
/** What strikes no more often than this in a bar holds its chords, and has no rhythm to speak of. In those grooves it is 2.1 times and more. */
const STROKES = 1.5
/** So many bars of them lie over the drums, and so much of all of them, before anybody waits for a figure. */
const BARS = 8
const MOST = 0.5

/** What is a tune where it has no chords. It is told another way each time it comes, so nobody asks whether it goes round. */
const TUNES: readonly Role[] = ['lead', 'voice']

/** The rhythm that goes round in a part that is struck, for its line beside the others. Nobody has to be told where the next stroke of a pulse comes. */
export function roundIn(played: PlayedPart, timeline: Timeline): Pick<PartOutline, 'figure'> {
  const isNoTune = !isTune(played) || haveChords([played], timeline)
  const figure = isNoTune && isStruck(played) ? figureOf([played], timeline) : undefined
  if (!figure || figure.stretches < ROUNDS || !goesRound(figure) || isPulse(figure)) return {}
  return strokesIn(figure.row) > STROKES * figure.bars ? { figure } : {}
}

/** Whether every stroke is as far from the next as the others, over the bar line too. Only a figure of one bar can be so even: a longer one has lines in its row. */
function isPulse({ row }: FigureOutline): boolean {
  const gaps = (row + row).split('x').slice(1, -1)
  return gaps.every((gap) => gap === gaps[0])
}

/** The parts that are locked to the drums, by their names: those whose line has a figure, where they lie over drums that go round as well. Each time is to be as the one before it. */
export function lockedIn(
  parts: readonly PlayedPart[],
  timeline: Timeline,
  { parts: lines }: PieceOutline,
): ReadonlySet<string> {
  const round = new Set(lines.flatMap(({ name, figure }) => (figure ? [name] : [])))
  if (round.size === 0) return round
  const machine = machineIn(parts, timeline)
  const isOver = (played: PlayedPart): boolean => {
    const bars = struckIn([played], timeline)
    return bars.filter(({ bar }) => machine.has(bar)).length >= MOST * bars.length
  }
  return new Set(
    parts
      .filter((played) => round.has(played.part.name) && isOver(played))
      .map(({ part }) => part.name),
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
