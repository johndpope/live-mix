// Where a part is covered by others: over a whole section, or for some bars
// in a row. One bar in which it cannot be heard is what an ear passes over,
// and so are those in which it comes in or dies away.

import { type Section } from '../piece/format'
import { dbOf, gainOf, HOP_SEC } from '../piece/series'
import { type Standing } from './crowd'
import { barsAtWork, type HeardBar, type HeardPiece, LOOK_SEC } from './heard'
import { type GainAt, type HeardShare, type Rows } from './masking'
import { inItsSection } from './moments'
import { type PartRows } from './rows'

/** Where a part is this much softer than where it is loudest it is passed over: it comes in there, or dies away. */
const PASSED_OVER = 0.1
/** From how many bars in a row on a part is missed. */
export const IN_A_ROW = 2
/** A part whose level goes further than this in one bar is on its way there, in dB. */
const ON_ITS_WAY = 0.5
/** Over so much it comes in, or dies away. A swell goes less far, in dB: it is far away from here on. */
export const FADES = 15
/** A level that is further away than this after so many tenths of a second jumps there, in dB. One that goes sixty in a second does not. */
const JUMPS = 1
const STEP = 0.1
/** This far under where its level is highest a part was taken out, and nobody takes it for covered, in dB. */
const TAKEN_OUT = 60
/** What is left of a part is near to too little under this much of the least. */
const NEAR = 1.1

/** A bar in which a part does something. */
interface OwnBar extends HeardBar {
  /** What is left of the part there, beside the least that has to be: under 1 it is hidden. */
  readonly left: number
  /** How loud the part is by itself there, in no unit. */
  readonly loud: number
}

/** A section in which a part is hidden: all of it, or some bars of it. */
export interface HiddenIn extends Pick<Standing, 'voice' | 'share' | 'least'> {
  readonly section: Section
  readonly stretches: readonly Rows[]
  /** Where that is heard. */
  readonly bars: readonly OwnBar[]
  /** How many bars of the section are meant, where it is not all of it. */
  readonly some?: number
}

/**
 * Where a stretch begins and ends, as a level is asked for: `levelAt` at a
 * whole number is what it is in the middle of that tenth of a second.
 */
export const exactly = ({ startSec, endSec }: Pick<HeardBar, 'startSec' | 'endSec'>): Rows => ({
  from: startSec / HOP_SEC - 0.5,
  to: endSec / HOP_SEC - 0.5,
})

/** The bars in which a part was told of already, by their numbers. */
export type ToldOf = ReadonlySet<number>

/** Where a part is hidden, and where it nearly is, but for the bars in which it was told of already. */
export interface HiddenWhere {
  /** In whole sections first, and then for some bars in a row. */
  hidden(told: ToldOf): readonly HiddenIn[]
  /** For a bar here and there. */
  single(told: ToldOf): readonly HiddenIn[]
  /** While it comes in, or dies away. */
  fading(told: ToldOf): readonly HiddenIn[]
  /** In sections in which little more is left than has to be, and in which it was told of in no bar. */
  hardly(told: ToldOf): readonly HiddenIn[]
}

export function hiddenWhere(heard: HeardPiece, index: number): HiddenWhere {
  const { crowds, masking } = heard
  const all = barsOf(heard, index)
  const barsIn = (name: string, bars: readonly OwnBar[] = all): OwnBar[] =>
    bars.filter(({ place }) => place.section.name === name)
  const up = comesUpIn(heard, index)
  const comesUp = crowds.flatMap(({ section, stretches, standing }) => {
    const found = standing.get(index)
    const own = barsIn(section.name)
    if (!found || own.length === 0 || !up.has(section.name)) return []
    const under = own.filter(({ left }) => left < 1)
    // Where it is under in no bar by itself, all of them together are what is meant.
    const bars = under.length > 0 ? under : own
    const { voice, share, least } = found
    return [{ section, stretches, voice, share, least, bars }]
  })
  const whole = comesUp.filter(({ share, least }) => share < least)
  /** Bars of the other sections than those that are meant whole, those of one section together. */
  const some = (
    runs: readonly (readonly OwnBar[])[],
    others: readonly HiddenIn[] = whole,
  ): HiddenIn[] =>
    crowds.flatMap(({ section, standing }) => {
      const bars = barsIn(section.name, runs.flat())
      const found = standing.get(index)
      const isMeant = others.some((each) => each.section.name === section.name)
      if (bars.length === 0 || !found || isMeant) return []
      const { voice, least } = found
      const { share } = masking.heard(voice, bars)
      const isAll = bars.length === barsIn(section.name).length
      const numbers = new Set(bars.map(inItsSection))
      return [
        {
          ...{ section, stretches: bars, voice, share, least },
          bars: [...bars].sort((a, b) => a.number - b.number),
          ...(isAll ? {} : { some: numbers.size }),
        },
      ]
    })
  const under = all.filter(({ left }) => left < 1)
  const fades = fadesIn(heard, index, all)
  const isFading = (run: readonly OwnBar[]): boolean => run.some((bar) => fades.has(bar.number))
  /** Bars in a row in which it is missed, and those in which that is passed over. */
  const runsIn = (bars: readonly OwnBar[]): Record<'missed' | 'passed', readonly OwnBar[][]> => {
    const runs = inRows(bars, heard, (one, next) => goesBack(masking.parts[index], one, next))
    const down = bars.filter((bar) => !fades.has(bar.number))
    const long = new Set(inRows(down, heard).filter(isLong).flat())
    const isMissed = (run: readonly OwnBar[]): boolean => run.some((bar) => long.has(bar))
    return { missed: runs.filter(isMissed), passed: runs.filter((run) => !isMissed(run)) }
  }
  const { passed } = runsIn(under)
  const single = passed.filter((run) => !isFading(run))
  return {
    hidden: (told) => {
      // Of a section that was told of in some bars only the others are left, where they are enough by themselves.
      const untold = whole.filter(({ bars }) => leftOf(bars, told).length === bars.length)
      return [...untold, ...some(runsIn(leftOf(under, told)).missed, untold)]
    },
    single: (told) => some(single.map((run) => leftOf(run, told))),
    fading: (told) => some(passed.map((run) => leftOf(run, told)).filter(isFading)),
    hardly: (told) => {
      const names = new Set(
        heard.bars.filter(({ number }) => told.has(number)).map(({ place }) => place.section.name),
      )
      return comesUp.filter(
        ({ section, share, least }) => share < least * NEAR && !names.has(section.name),
      )
    },
  }
}

/** The bars in which a part was not told of yet. */
const leftOf = (bars: readonly OwnBar[], told: ToldOf): OwnBar[] =>
  bars.filter(({ number }) => !told.has(number))

/**
 * The sections in which a part is more than next to nothing, beside the one in
 * which it is loudest. What is left of it is asked of all of such a section.
 * With a gain it is what it would be so much louder or softer.
 */
export function comesUpIn(
  { crowds, masking }: HeardPiece,
  index: number,
  gain?: GainAt,
): ReadonlySet<string> {
  const gains = gain && new Map([[index, gain]])
  const loud = crowds.flatMap(({ section: { name }, stretches, standing }) => {
    const found = standing.get(index)
    if (!found) return []
    const there = gains ? masking.heard([index], stretches, gains) : found
    return [{ name, loud: loudOver(there, stretches) }]
  })
  return new Set(loudIn(loud).flatMap((each) => (each.loud > 0 ? [each.name] : [])))
}

/** The bars in which a part does something, in the sections it plays in, with what is left of it in each. */
function barsOf(heard: HeardPiece, index: number): OwnBar[] {
  const { masking, crowds } = heard
  const all = barsAtWork(heard, masking.parts[index]).flatMap((bar) => {
    const crowd = crowds.find(({ section }) => section.name === bar.place.section.name)
    const found = crowd?.standing.get(index)
    if (!found) return []
    const loud = loudOver(masking.heard([index], [bar]), [bar])
    return [{ ...bar, loud, left: masking.heard(found.voice, [bar]).share / found.least }]
  })
  const levels = all.map((bar) => Math.max(...levelsIn(masking.parts[index], bar)))
  const highest = Math.max(...levels)
  return all.filter((_, n) => levels[n] > highest - TAKEN_OUT)
}

/** The level of a part in a tenth of a second, in dB, with that of its group. */
const levelOn = ({ levelAt, groupAt }: PartRows, row: number): number =>
  dbOf(levelAt(row) * groupAt(row))

/**
 * The level of a part a quarter into a bar and a quarter before its end. What
 * is quickly over at a bar line is no way it goes in that bar.
 */
const levelsIn = (rows: PartRows, { from, to }: Rows): readonly [number, number] => [
  levelOn(rows, Math.floor(from + (to - from) / 4)),
  levelOn(rows, Math.floor(from + ((to - from) * 3) / 4)),
]

/** Which way the level of a part goes from the one of those to the other: 1 for up, -1 for down, and 0 where it stays. */
const goesIn = ([first, last]: readonly [number, number]): number =>
  2 * Math.abs(last - first) > ON_ITS_WAY ? Math.sign(last - first) : 0

/**
 * Whether the level of a part goes back between two bars, as far as it goes
 * where one comes in or dies away. What comes then is another way, or none.
 */
function goesBack(rows: PartRows, one: HeardBar, next: HeardBar): boolean {
  const [before, after] = [levelsIn(rows, one), levelsIn(rows, next)]
  const back = before[1] - after[0]
  return [before, after].some((levels) => goesIn(levels) * back >= FADES)
}

/** Whether the level of a part goes on from one bar to the next, the same way or staying where it is. */
const goesAlong = (rows: PartRows, one: HeardBar, next: HeardBar): boolean =>
  goesIn(levelsIn(rows, one)) === goesIn(levelsIn(rows, next)) && !goesBack(rows, one, next)

/** Bars in a row over which a part comes in, or dies away. */
interface Way {
  /** 1 where it comes in, and -1 where it dies away. */
  readonly up: number
  readonly bars: readonly HeardBar[]
}

/** The ways on which a part comes in or dies away, over some bars that follow on each other. */
function waysIn(rows: PartRows, bars: readonly HeardBar[]): Way[] {
  const ways: { readonly up: number; readonly bars: HeardBar[] }[] = []
  for (const [index, bar] of bars.entries()) {
    const way = ways.at(-1)
    if (way && goesAlong(rows, bars[index - 1], bar)) way.bars.push(bar)
    else ways.push({ up: goesIn(levelsIn(rows, bar)), bars: [bar] })
  }
  return ways.filter((way) => way.up !== 0 && goesOn(rows, way) >= FADES)
}

/**
 * The bars of a piece as such ways go through them. Where it goes round they
 * begin with one that begins another way, so that none is cut in two where the
 * piece ends, and are those of a later round: what lies before the first bar
 * of the piece is the end of its last one.
 */
function inTurn({ bars, rendered: { prepared } }: HeardPiece, rows: PartRows): readonly HeardBar[] {
  if (!prepared.timeline.loop) return bars
  const isNew = bars.map((bar, n) => !goesAlong(rows, bars[(n || bars.length) - 1], bar))
  const start = Math.max(0, isNew.indexOf(true))
  const lap = bars[bars.length - 1].endSec / HOP_SEC
  return [...bars.slice(start), ...bars.slice(0, start)].map((bar, n) => {
    const later = (n < bars.length - start ? 1 : 2) * lap
    return { ...bar, from: bar.from + later, to: bar.to + later }
  })
}

/** How far the level of a part goes on such a way, in dB. What it jumps on it is no part of that, and what it jumps back is. */
function goesOn(rows: PartRows, { up, bars }: Way): number {
  const [first, last] = [bars[0], bars[bars.length - 1]]
  const from = first.from + (first.to - first.from) / 4
  const to = last.to - (last.to - last.from) / 4
  let [goes, before] = [0, levelOn(rows, from)]
  for (let row = from + STEP; row <= to; row += STEP) {
    const level = levelOn(rows, row)
    const further = up * (level - before)
    if (further <= JUMPS) goes += further
    before = level
  }
  // From a quarter into the first of them to a quarter before the end of the last: half a bar is missing.
  return (goes * bars.length) / (bars.length - 0.5)
}

/**
 * The highest level of a part on such a way, in dB: where it begins to die
 * away, or has come in. That can be in the bar beside it, and is looked for
 * from a quarter into the bar at that end on, up to where it jumps.
 */
function highestOn(rows: PartRows, { up, bars }: Way): number {
  const { from, to } = bars[up > 0 ? bars.length - 1 : 0]
  const quarter = (to - from) / 4
  const start = up > 0 ? to - quarter : from + quarter
  let before = levelOn(rows, start)
  let highest = before
  for (let out = STEP; out <= 2 * quarter; out += STEP) {
    const level = levelOn(rows, start + up * out)
    if (Math.abs(level - before) > JUMPS) break
    highest = Math.max(highest, level)
    before = level
  }
  return highest
}

/** How loud a part is by itself over some stretches, in no unit: the same however long they are. */
export function loudOver({ alone }: Pick<HeardShare, 'alone'>, stretches: readonly Rows[]): number {
  const rows = stretches.reduce((sum, { from, to }) => sum + to - from, 0)
  return alone / Math.max(1, rows)
}

/** Where a part is more than next to nothing, beside where it is loudest of all. */
export function loudIn<Its extends Pick<OwnBar, 'loud'>>(own: readonly Its[]): Its[] {
  const loudest = Math.max(0, ...own.map(({ loud }) => loud))
  return own.filter(({ loud }) => loud >= loudest * PASSED_OVER)
}

/** The bars beside the soft end of such a way, up to one of those at which it stops, and that one. */
function besideOf(
  { up, bars: along }: Way,
  bars: readonly HeardBar[],
  stops: ReadonlySet<number>,
  isRound: boolean,
): { readonly beside: readonly HeardBar[]; readonly stop?: HeardBar } {
  const beside: HeardBar[] = []
  const soft = bars.indexOf(along[up > 0 ? 0 : along.length - 1])
  for (let off = 1; off < bars.length; off += 1) {
    const at = soft - up * off
    const bar: HeardBar | undefined = bars[isRound ? (at + bars.length) % bars.length : at]
    if (!bar || stops.has(bar.number)) return { beside, stop: bar }
    beside.push(bar)
  }
  return { beside }
}

/**
 * The bars, by their numbers, in which a part comes in or dies away: where its
 * level is highest on that way it is heard. Where it is next to nothing beside
 * those it waits to come in, or is gone.
 */
function fadesIn(heard: HeardPiece, index: number, own: readonly OwnBar[]): ReadonlySet<number> {
  const { masking, crowds, rendered } = heard
  const rows = masking.parts[index]
  const bars = inTurn(heard, rows)
  const loud = new Set(loudIn(own).map(({ number }) => number))
  const fades = waysIn(rows, bars).flatMap((way) => {
    const highest = gainOf(highestOn(rows, way))
    const gains = new Map([
      [index, (row: number) => highest / (rows.levelAt(row) * rows.groupAt(row))],
    ])
    const along = own.filter(({ number, place, from, to }) => {
      const found = crowds
        .find(({ section }) => section.name === place.section.name)
        ?.standing.get(index)
      return (
        way.bars.some((bar) => bar.number === number) &&
        found &&
        masking.heard(found.voice, [{ from, to }], gains).share >= found.least
      )
    })
    const { loop } = rendered.prepared.timeline
    return along.length > 0 ? [...along, ...besideOf(way, bars, loud, loop).beside] : []
  })
  return new Set(fades.map(({ number }) => number))
}

/**
 * Some bars of a section over which a part comes in or dies away at one of the
 * times that is played, from bar line to bar line: a steep way is some dB
 * further there than in the middle of the tenth of a second beside it.
 */
export interface Fade {
  readonly section: string
  /** By how many of the section lie before the first of them and before what comes after them. */
  readonly bars: readonly [from: number, to: number]
  /** The same bars each time it is played: what is written for them is done in all of those. */
  readonly each: readonly Rows[]
  /** All of the way that they are on, as far as it lies in what is meant: it can begin in one section and go on in the next. */
  readonly way: readonly Rows[]
}

/**
 * Where a part comes in or dies away in the sections that it is hidden in, and
 * can go on doing so, together with the bars beside those in which it is next to
 * nothing. It cannot where some of those bars stay as they are, nor where it is
 * more than that in the bar that comes there, about as far down or further, and
 * has to be heard in it as well. With `isCut` such a way is over where a section
 * is.
 */
export function fadesThrough(
  heard: HeardPiece,
  index: number,
  hidden: readonly HiddenIn[],
  isCut: boolean,
): Fade[] {
  const rows = heard.masking.parts[index]
  const { loop } = heard.rendered.prepared.timeline
  const through = isCut
    ? heard.places.map(({ place }) => heard.bars.filter((bar) => bar.place === place))
    : [inTurn(heard, rows)]
  const ways = through.flatMap((bars) => waysIn(rows, bars).map((way) => ({ way, bars })))
  const own = barsOf(heard, index)
  /** A bar of a section, whichever time that is played: what is written for it is done each time. */
  const nth = (bar: HeardBar): string => `${bar.place.section.name} ${inItsSection(bar)}`
  const plays = new Set(own.map(nth))
  const isIn = ({ section }: HiddenIn, { place }: HeardBar): boolean =>
    place.section.name === section.name
  const isChanged = (bar: HeardBar): boolean => hidden.some((its) => isIn(its, bar))
  const meant = new Set(
    hidden
      .flatMap((its) => (its.some === undefined ? own.filter((bar) => isIn(its, bar)) : its.bars))
      .map(nth),
  )
  const along = new Set(ways.flatMap(({ way }) => way.bars.map(({ number }) => number)))
  const stops = new Set([...along, ...loudIn(own).map(({ number }) => number)])
  /** How much further up its level is in the bar at which such a way stops than at the soft end of it, in dB. */
  const upAt = (stop: HeardBar, end: HeardBar, up: number): number =>
    up > 0
      ? levelsIn(rows, stop)[1] - levelsIn(rows, end)[0]
      : levelsIn(rows, stop)[0] - levelsIn(rows, end)[1]
  const rowsOf = (from: number, to: number): Rows =>
    exactly({ startSec: heard.bars[from - 1].startSec, endSec: heard.bars[to - 1].endSec })
  return ways.flatMap(({ way, bars }): Fade[] => {
    // Where all of it lies in what stays as it is, nothing goes on there: the bars beside it wait for another one.
    if (!way.bars.some(isChanged)) return []
    const { beside, stop } = besideOf(way, bars, stops, loop && !isCut)
    const isLeft = way.bars.some(
      (bar) => isChanged(bar) && plays.has(nth(bar)) && !meant.has(nth(bar)),
    )
    // At its soft end the way begins, or is over. Where the part plays nothing there, what lies beyond stands by itself.
    const end = beside.at(-1) ?? way.bars[way.up > 0 ? 0 : way.bars.length - 1]
    const isBeside =
      stop !== undefined && plays.has(nth(end)) && meant.has(nth(stop)) && !along.has(stop.number)
    if (isLeft || (isBeside && upAt(stop, end, way.up) < FADES)) return []
    const its = new Set([...way.bars, ...beside].map(({ number }) => number))
    const runs = inRows(
      heard.bars.filter((bar) => its.has(bar.number) && isChanged(bar)),
      heard,
      (one, next) => one.place !== next.place || next.number < one.number,
    ).map((run) => ({ first: run[0], last: run[run.length - 1] }))
    return runs.map(({ first, last }) => ({
      section: first.place.section.name,
      bars: [inItsSection(first), inItsSection(last) + 1],
      each: heard.places
        .filter(({ place }) => place.section.name === first.place.section.name)
        .map(({ place: { bar } }) => rowsOf(bar + inItsSection(first), bar + inItsSection(last))),
      way: runs.map((run) => rowsOf(run.first.number, run.last.number)),
    }))
  })
}

/** Bars as they follow on each other, up to where two are apart. In a piece that goes round the first one follows on the last. */
function inRows<Its extends HeardBar>(
  bars: readonly Its[],
  { bars: all, rendered: { prepared } }: HeardPiece,
  areApart: (one: Its, next: Its) => boolean = () => false,
): Its[][] {
  const runs: Its[][] = []
  for (const bar of bars) {
    const last = runs.at(-1)?.at(-1)
    if (last?.number === bar.number - 1 && !areApart(last, bar)) runs[runs.length - 1].push(bar)
    else runs.push([bar])
  }
  const [first, last] = [bars[0], bars[bars.length - 1]]
  const isRound = prepared.timeline.loop && runs.length > 1
  if (isRound && first.number === 1 && last.number === all.length && !areApart(last, first)) {
    runs[0].push(...(runs.pop() ?? []))
  }
  return runs
}

/** Whether a part is missed when it is covered for so many bars in a row. */
const isLong = (run: readonly HeardBar[]): boolean =>
  run.length >= IN_A_ROW &&
  run.reduce((sum, { startSec, endSec }) => sum + endSec - startSec, 0) > LOOK_SEC - 1e-3

/** Whether a part that is covered in some bars is missed there: some of them follow on each other for long enough. */
export const isMissedIn = (bars: readonly HeardBar[], heard: HeardPiece): boolean =>
  inRows(
    [...bars].sort((a, b) => a.number - b.number),
    heard,
  ).some(isLong)
