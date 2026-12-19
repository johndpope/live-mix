// Whether a rhythm goes round. Beside a machine the chords and the bass play
// one figure of a bar or two from beginning to end, and what changes is
// something else. The bars of such a part are all different to whoever only
// compares its notes, since another chord lies under each. So its strokes are
// laid on the steps of the bar where a listener who taps along counts them, and
// the rows are set side by side. A hand that comes late, one that rolls its
// chords, a swing and a tempo that moves change nothing of where that is.

import { type PlayedPart } from '../piece/perform'
import { type Timeline } from '../piece/timeline'
import { isPiece } from './notes'
import { type FigureOutline } from './types'

/** Notes that begin within so many seconds of the first of them are one stroke: a hand that rolls a chord takes as long. */
const ONE_STROKE_SEC = 0.07
/** The steps a beat is counted in: sixteenths, or thirds. */
const SIXTEENTHS = 4
const THIRDS = 3
/** Thirds are what a part plays in when its strokes lie nearer to those by so much, in beats for each stroke. One that strikes on the beat alone lies as near to both. */
const NEARER = 0.01
/** The figures that are looked for, in bars. Three come last: four bars that come again look like three and one. */
const LENGTHS = [1, 2, 4, 3]
/** A cell of five steps, of seven and so on runs on over the bar lines, and begins on the one again after as many bars. Nothing else that long is a figure, and neither is a cell in which nothing settles. */
const RUNNING = [5, 7, 9, 11, 13, 15]
/** What comes again later than after so many bars is a verse, and no figure. */
const SOON = 4
/** A hand that plays a figure a stroke more or less each time still plays it where so much of what it plays is no further from it. Strokes that are thrown by chance on eight bars come as near to each other in half of them at the most, in 95 of 100 tries. */
const NEARLY = 0.75
/** Beside all the strokes of a figure a hand can put others in between. More than half as many as it has make another one. */
const BETWEEN = 0.5
/**
 * Nothing settles where no rhythm comes back in so much of what is played. In
 * the grooves this was set by the best one was there 19 to 28 % of the time
 * where none was meant, and 87 % and more where one was. Strokes that are
 * thrown by chance have one in 38 % of eight bars at the most, in 95 of 100
 * tries.
 */
const SETTLED = 0.4
/** What stands between two bars of a row, as in the steps of a document. */
const BAR_LINE = '|'

/** The notes that one part plays, or some of them. */
export type Notes = Pick<PlayedPart, 'notes'>

/** What is struck at one time: a note, or the several of a chord. */
export interface Stroke {
  /** The beat it is written on: of a chord that is rolled the middle. */
  readonly beat: number
  /** Its notes, one for each that has another name. */
  readonly tones: ReadonlySet<number>
}

/** A bar as a row of steps, `x` in each that is struck, with its number in the piece. */
export interface Row {
  readonly bar: number
  readonly steps: string
}

/** So many bars of a section from one of them on, and the row that they are together. */
interface Stretch {
  readonly bar: number
  readonly bars: number
  readonly row: string
}

/**
 * The figure that some parts play together, which is what one part plays by
 * itself, over all of the piece or in some of its bars, by their numbers. The
 * shortest one that says it best is the figure. Undefined where nothing is
 * struck: what is held has no rhythm, and what is struck in a recording was
 * written nowhere.
 */
export function figureOf(
  parts: readonly Notes[],
  timeline: Timeline,
  within?: ReadonlySet<number>,
): FigureOutline | undefined {
  const sections = rowsOf(parts, timeline)
  const all = [...LENGTHS, ...RUNNING].flatMap((bars) => {
    const stretches = sections.flatMap((rows) => cut(rows, bars))
    return (
      figureIn(
        stretches.filter((stretch) => isMeant(stretch, within)),
        bars,
      ) ?? []
    )
  })
  const found = all.flatMap(({ figure, isBack }) => (isBack ? [figure] : []))
  const best = Math.max(...found.map(saidBy))
  return found.find((figure) => saidBy(figure) === best) ?? all.at(0)?.figure
}

/** How well a figure says what is played: in full where it is the very same, or comes again at once, and half where a stroke is not. */
const saidBy = ({ same, near, again, stretches }: FigureOutline): number =>
  (Math.max(same, again) + near) / 2 / stretches

/** Whether a rhythm comes back in more than half of what is played, each time the very same. */
export const isTheSame = ({ same, again, stretches }: FigureOutline): boolean =>
  Math.max(same, again) > 1 && 2 * Math.max(same, again) > stretches

/** Whether it goes round: as that, or nearly so each time. */
export const goesRound = (figure: FigureOutline): boolean =>
  isTheSame(figure) || (figure.near > 1 && figure.near >= NEARLY * figure.stretches)

/** Whether it comes back often enough for somebody to wait for it. */
export const settles = (figure: FigureOutline): boolean =>
  goesRound(figure) || Math.max(figure.same, figure.again) >= SETTLED * figure.stretches

/** The bars in which these parts strike something. */
export const struckIn = (parts: readonly Notes[], timeline: Timeline): Row[] =>
  rowsOf(parts, timeline)
    .flat()
    .filter(({ steps }) => strokesIn(steps) > 0)

/** How often something is struck in a row. */
export const strokesIn = (row: string): number => row.split('x').length - 1

/** The bars of each section as it is played, as the rows of what these parts strike. */
function rowsOf(parts: readonly Notes[], timeline: Timeline): Row[][] {
  const beats = strokesOf(parts, timeline).map(({ beat }) => beat)
  const { inBeat, late } = countOf(beats, timeline)
  const struck = new Map<number, Set<number>>()
  for (const stroke of beats) {
    // Half a step on and cut off, so that one a little before a bar line is the first of that bar.
    // What lies halfway between two steps is always on the later, whichever bar it is in.
    const { bar, beat } = timeline.barAt(stroke + (0.5 - late) / inBeat)
    struck.set(bar, (struck.get(bar) ?? new Set()).add(Math.floor((beat - 1) * inBeat + 1e-6)))
  }
  return timeline.places.map(({ bar: first, section: { bars, beatsPerBar } }) =>
    Array.from({ length: bars }, (_, n) => {
      const its = struck.get(first + n)
      const count = Math.round(beatsPerBar * inBeat)
      const steps = Array.from({ length: count }, (_step, at) => (its?.has(at) ? 'x' : '.'))
      return { bar: first + n, steps: steps.join('') }
    }),
  )
}

/** What these parts strike, one after the other. A piece of a recording was never struck here. */
export function strokesOf(parts: readonly Notes[], timeline: Timeline): Stroke[] {
  const struck = parts.flatMap(({ notes }) => notes.filter((note) => !isPiece(note)))
  const strokes: { first: number; last: number; tones: Set<number> }[] = []
  for (const { beat, note } of struck.sort((a, b) => a.beat - b.beat)) {
    const stroke = strokes.at(-1)
    const since = stroke ? timeline.secondsAt(beat) - timeline.secondsAt(stroke.first) : Infinity
    if (stroke && since < ONE_STROKE_SEC) {
      stroke.last = beat
      stroke.tones.add(note % 12)
    } else {
      strokes.push({ first: beat, last: beat, tones: new Set([note % 12]) })
    }
  }
  return strokes.map(({ first, last, tones }) => ({ beat: (first + last) / 2, tones }))
}

/** The steps that a beat has for these strokes, and how far behind them they lie as a whole, as parts of one: a hand that is late is so all the while. */
function countOf(
  strokes: readonly number[],
  timeline: Timeline,
): { readonly inBeat: number; readonly late: number } {
  const [sixteenths, thirds] = [SIXTEENTHS, THIRDS].map((inBeat) => {
    const places = strokes.map((stroke) => timeline.barAt(stroke).beat * inBeat)
    const late = lateIn(places)
    const off = places.reduce((sum, at) => sum + Math.abs(at - late - Math.round(at - late)), 0)
    return { inBeat, late, off: off / inBeat }
  })
  return sixteenths.off - thirds.off > NEARER * strokes.length ? thirds : sixteenths
}

/** How far behind whole numbers these are in the middle, or before them. What lies between two of them goes round, so the middle is that of points on a circle. */
function lateIn(places: readonly number[]): number {
  const [along, across] = [Math.cos, Math.sin].map((of) =>
    places.reduce((sum, at) => sum + of(2 * Math.PI * at), 0),
  )
  return Math.atan2(across, along) / (2 * Math.PI)
}

/** A section cut into stretches of so many bars. What is left at its end is a shorter one. */
const cut = (rows: readonly Row[], bars: number): Stretch[] =>
  Array.from({ length: Math.ceil(rows.length / bars) }, (_, n) => {
    const its = rows.slice(n * bars, (n + 1) * bars)
    const row = its.map(({ steps }) => steps).join(BAR_LINE)
    return { bar: its[0].bar, bars: its.length, row }
  })

/** Whether something is struck in a stretch, and one of its bars is meant. */
const isMeant = ({ bar, bars, row }: Stretch, within?: ReadonlySet<number>): boolean =>
  row.includes('x') &&
  (within === undefined ||
    Array.from({ length: bars }, (_, n) => bar + n).some((n) => within.has(n)))

/** The figure of so many bars: the stretch that comes most often, and of several the one that most of the others are near to. Undefined where none has as many. */
function figureIn(
  stretches: readonly Stretch[],
  bars: number,
): { figure: FigureOutline; isBack: boolean } | undefined {
  const isCell = RUNNING.includes(bars)
  const whole = stretches.filter((each) => each.bars === bars && (!isCell || runsOn(each.row)))
  if (whole.length === 0) return undefined
  // Most stretches have the row of another, so each row is looked at once and counted as often as it comes.
  const often = new Map<string, number>()
  for (const { row } of stretches) often.set(row, (often.get(row) ?? 0) + 1)
  const count = (is: (stretch: Rowed) => boolean): number =>
    [...often].reduce((sum, [row, times]) => sum + (is({ row }) ? times : 0), 0)
  const [{ row, same, near }] = [...new Set(whole.map((each) => each.row))]
    .map((row) => ({
      row,
      same: count((stretch) => isLike(stretch, { row })),
      near: count((stretch) => isNear(stretch, { row })),
    }))
    .sort((one, other) => other.same - one.same || other.near - one.near)
  const again = stretches.filter((stretch, at) =>
    [stretches[at - 1], stretches[at + 1]].some((beside) => beside && isLike(stretch, beside)),
  )
  const comes = whole.filter((stretch) => isNear(stretch, { row })).map(({ bar }) => bar)
  const figure = { bars, row, stretches: stretches.length, same, near, again: again.length }
  const isSoon = comes.some((bar, n) => n > 0 && bar - comes[n - 1] <= SOON)
  return { figure, isBack: isCell ? settles(figure) : isSoon }
}

/** Whether a row is one cell of some steps over and over, which is not as long as whole bars. The cell can go on where the row is over: a section may end before it begins on the one again. */
function runsOn(row: string): boolean {
  const inBar = row.indexOf(BAR_LINE)
  const steps = row.replaceAll(BAR_LINE, '')
  const cells = Array.from({ length: steps.length >> 1 }, (_, n) => n + 1)
  return cells.some((cell) => cell % inBar > 0 && steps.startsWith(steps.slice(cell)))
}

type Rowed = Pick<Stretch, 'row'>

/** Whether a stretch has the strokes of another. The end of a section is held to as much of the other as it has bars. */
const isLike = (stretch: Rowed, other: Rowed): boolean =>
  `${other.row}${BAR_LINE}`.startsWith(`${stretch.row}${BAR_LINE}`)

/** Whether it has them but for one, or one more, or all of them and a few in between. */
function isNear(stretch: Rowed, other: Rowed): boolean {
  const { length } = stretch.row
  // Bars of another metre are not as long.
  if (`${other.row}${BAR_LINE}`[length] !== BAR_LINE) return false
  let [more, less] = [0, 0]
  for (let step = 0; step < length; step += 1) {
    if (stretch.row[step] === other.row[step]) continue
    if (stretch.row[step] === 'x') more += 1
    else less += 1
  }
  if (more + less <= 1) return true
  return less === 0 && more <= BETWEEN * strokesIn(other.row.slice(0, length))
}
