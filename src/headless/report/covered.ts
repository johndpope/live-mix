// Where a part is covered by others: over a whole section, or for some bars
// in a row. One bar in which it cannot be heard is what an ear passes over,
// and so are those in which it comes in or dies away.

import { type Section } from '../piece/format'
import { dbOf, gainOf } from '../piece/series'
import { type Standing } from './crowd'
import { barsAtWork, type HeardBar, type HeardPiece, LOOK_SEC } from './heard'
import { type Rows } from './masking'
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
  const inEach = crowds.flatMap(({ section, stretches, standing }) => {
    const found = standing.get(index)
    const own = barsIn(section.name)
    if (!found || own.length === 0) return []
    const rows = stretches.reduce((sum, { from, to }) => sum + to - from, 0)
    const under = own.filter(({ left }) => left < 1)
    // Where it is under in no bar by itself, all of them together are what is meant.
    const bars = under.length > 0 ? under : own
    const { voice, share, least, alone } = found
    return [{ section, stretches, voice, share, least, bars, loud: alone / Math.max(1, rows) }]
  })
  const loudest = Math.max(0, ...inEach.map(({ loud }) => loud))
  const comesUp = inEach.filter(({ loud }) => loud > 0 && loud >= loudest * PASSED_OVER)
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
      const numbers = new Set(bars.map(({ number, place }) => number - place.bar))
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

/** The bars in which a part does something, in the sections it plays in, with what is left of it in each. */
function barsOf(heard: HeardPiece, index: number): OwnBar[] {
  const { masking, crowds } = heard
  const all = barsAtWork(heard, masking.parts[index]).flatMap((bar) => {
    const crowd = crowds.find(({ section }) => section.name === bar.place.section.name)
    const found = crowd?.standing.get(index)
    if (!found) return []
    const loud = masking.heard([index], [bar]).alone / Math.max(1, bar.to - bar.from)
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

/** Whether the level of a part is the same in two bars, but for less than it goes in one where it is on its way. */
const areNear = (one: readonly number[], other: readonly number[]): boolean =>
  one.every((level, end) => Math.abs(level - other[end]) <= ON_ITS_WAY)

/**
 * Whether the level of a part goes back between two bars, as far as it goes
 * where one comes in or dies away. What comes then is another way, or none.
 */
function goesBack(rows: PartRows, one: HeardBar, next: HeardBar): boolean {
  const [before, after] = [levelsIn(rows, one), levelsIn(rows, next)]
  const back = before[1] - after[0]
  return [before, after].some((levels) => goesIn(levels) * back >= FADES)
}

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
    const up = goesIn(levelsIn(rows, bar))
    const way = ways.at(-1)
    if (way?.up === up && !goesBack(rows, bars[index - 1], bar)) way.bars.push(bar)
    else ways.push({ up, bars: [bar] })
  }
  return ways.filter((way) => way.up !== 0 && goesOn(rows, way) >= FADES)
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

/** The bars in which a part is more than next to nothing, beside the one in which it is loudest. */
function loudIn(own: readonly OwnBar[]): OwnBar[] {
  const loudest = Math.max(0, ...own.map(({ loud }) => loud))
  return own.filter(({ loud }) => loud >= loudest * PASSED_OVER)
}

/** The bars beside the soft end of such a way, up to one of those at which it stops. */
function besideOf(
  { up, bars: along }: Way,
  bars: readonly HeardBar[],
  stops: ReadonlySet<number>,
  isRound = false,
): HeardBar[] {
  const beside: HeardBar[] = []
  const soft = bars.indexOf(along[up > 0 ? 0 : along.length - 1])
  for (let off = 1; off < bars.length; off += 1) {
    const at = soft - up * off
    const bar: HeardBar | undefined = bars[isRound ? (at + bars.length) % bars.length : at]
    if (!bar || stops.has(bar.number)) break
    beside.push(bar)
  }
  return beside
}

/**
 * The bars, by their numbers, in which a part comes in or dies away: where its
 * level is highest on that way it is heard. Where it is next to nothing beside
 * those it waits to come in, or is gone.
 */
function fadesIn(heard: HeardPiece, index: number, own: readonly OwnBar[]): ReadonlySet<number> {
  const { masking, crowds, bars, rendered } = heard
  const rows = masking.parts[index]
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
    return along.length > 0 ? [...along, ...besideOf(way, bars, loud, loop)] : []
  })
  return new Set(fades.map(({ number }) => number))
}

/** Some bars of a section, by how many of it lie before the first of them and before what comes after them. */
export type Fade = readonly [from: number, to: number]

/**
 * The bars of a section over which a part that is hidden there comes in or
 * dies away and can go on doing so, together with those beside them in which it
 * is next to nothing. It cannot where it is more than that in the bar that comes
 * there, goes on from that one, and has to be heard in it as well.
 */
export function fadesThrough(
  heard: HeardPiece,
  index: number,
  { section, bars, some }: HiddenIn,
): Fade[] {
  const inIt = <Its extends HeardBar>(all: readonly Its[]): Its[] =>
    all.filter(({ place }) => place.section.name === section.name)
  const nth = ({ number, place }: HeardBar): number => number - place.bar
  const own = barsOf(heard, index)
  const [plays, loud] = [own, loudIn(own)].map((its) => new Set(inIt(its).map(nth)))
  const meant = some === undefined ? plays : new Set(bars.map(nth))
  const rows = heard.masking.parts[index]
  const once = inIt(heard.bars).filter(({ place }) => place.round === 0)
  // It is brought up in all of them alike. What goes over the whole piece can make one of them another.
  const isAlike = inIt(heard.bars).every((bar) =>
    areNear(levelsIn(rows, bar), levelsIn(rows, once[nth(bar)])),
  )
  if (!isAlike) return []
  const ways = waysIn(rows, once)
  const along = new Set(ways.flatMap((way) => way.bars.map(nth)))
  const stops = once.filter((bar) => loud.has(nth(bar)) || along.has(nth(bar)))
  return ways.flatMap((way): Fade[] => {
    const beside = besideOf(way, once, new Set(stops.map(({ number }) => number)))
    const its = [...way.bars, ...beside].map(nth)
    const [from, to] = [Math.min(...its), Math.max(...its) + 1]
    // At its soft end the way begins, or is over.
    const [next, edge] = way.up > 0 ? [from - 1, from] : [to, to]
    const isLeft = way.bars.some((bar) => plays.has(nth(bar)) && !meant.has(nth(bar)))
    const isBeside = meant.has(next) && !along.has(next)
    const isHeld = isBeside && !goesBack(rows, once[edge - 1], once[edge])
    return isLeft || isHeld ? [] : [[from, to]]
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
