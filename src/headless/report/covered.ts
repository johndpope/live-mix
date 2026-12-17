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
const FADES = 15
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

/** Where a part is hidden, and where it nearly is. */
export interface HiddenWhere {
  readonly hidden: readonly HiddenIn[]
  /** For a bar here and there. */
  readonly single: readonly HiddenIn[]
  /** While it comes in, or dies away. */
  readonly fading: readonly HiddenIn[]
  /** In sections in which little more is left than has to be. */
  readonly hardly: readonly HiddenIn[]
}

/** Where a part is hidden: in whole sections first, and then for some bars in a row. */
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
  const names = new Set(whole.map(({ section }) => section.name))
  /** Bars of the other sections, those of one section together. */
  const some = (runs: readonly (readonly OwnBar[])[]): HiddenIn[] =>
    crowds.flatMap(({ section, standing }) => {
      const bars = barsIn(section.name, runs.flat())
      const found = standing.get(index)
      if (bars.length === 0 || !found || names.has(section.name)) return []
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
  const fades = fadesIn(heard, index, under)
  const isFading = (run: readonly OwnBar[]): boolean => run.some((bar) => fades.has(bar.number))
  const runs = inRows(under, heard)
  // Where it is next to nothing beside those, it waits to come in, or is gone.
  const softest = Math.max(0, ...all.map(({ loud }) => loud)) * PASSED_OVER
  const gone = new Set(
    runs
      .filter(isFading)
      .flat()
      .filter(({ loud }) => loud < softest),
  )
  const down = under.filter((bar) => !fades.has(bar.number) && !gone.has(bar))
  const missed = new Set(inRows(down, heard).filter(isLong).flat())
  const isMissed = (run: readonly OwnBar[]): boolean => run.some((bar) => missed.has(bar))
  const passed = runs.filter((run) => !isMissed(run))
  return {
    hidden: [...whole, ...some(runs.filter(isMissed))],
    single: some(passed.filter((run) => !isFading(run))),
    fading: some(passed.filter(isFading)),
    hardly: comesUp.filter(({ share, least }) => share < least * NEAR),
  }
}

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

/**
 * The level of a part a quarter into a bar and a quarter before its end, in
 * dB, with that of its group. What is quickly over at a bar line is no way it
 * goes in that bar.
 */
function levelsIn({ levelAt, groupAt }: PartRows, { from, to }: Rows): readonly [number, number] {
  const at = (share: number): number => {
    const row = Math.floor(from + (to - from) * share)
    return dbOf(levelAt(row) * groupAt(row))
  }
  return [at(1 / 4), at(3 / 4)]
}

/** The bars, by their numbers, in which a part comes in or dies away: where its level is highest on that way it is heard. */
function fadesIn(heard: HeardPiece, index: number, own: readonly OwnBar[]): ReadonlySet<number> {
  const { masking, crowds, bars } = heard
  const rows = masking.parts[index]
  const ways: { readonly up: number; readonly bars: HeardBar[] }[] = []
  for (const bar of bars) {
    const [first, last] = levelsIn(rows, bar)
    const up = 2 * Math.abs(last - first) > ON_ITS_WAY ? Math.sign(last - first) : 0
    if (ways.at(-1)?.up === up) ways[ways.length - 1].bars.push(bar)
    else ways.push({ up, bars: [bar] })
  }
  const fades = ways.flatMap(({ up, bars: along }) => {
    const ends = [levelsIn(rows, along[0])[0], levelsIn(rows, along[along.length - 1])[1]]
    // From a quarter into the first of them to a quarter before the end of the last: half a bar is missing.
    const goes = (Math.abs(ends[1] - ends[0]) * along.length) / (along.length - 0.5)
    if (up === 0 || goes < FADES) return []
    const highest = gainOf(Math.max(...ends))
    const gains = new Map([
      [index, (row: number) => highest / (rows.levelAt(row) * rows.groupAt(row))],
    ])
    return own.filter(({ number, place, from, to }) => {
      const found = crowds
        .find(({ section }) => section.name === place.section.name)
        ?.standing.get(index)
      return (
        along.some((bar) => bar.number === number) &&
        found &&
        masking.heard(found.voice, [{ from, to }], gains).share >= found.least
      )
    })
  })
  return new Set(fades.map(({ number }) => number))
}

/** Bars as they follow on each other. In a piece that goes round the first one follows on the last. */
function inRows<Its extends HeardBar>(
  bars: readonly Its[],
  { bars: all, rendered: { prepared } }: HeardPiece,
): Its[][] {
  const runs: Its[][] = []
  for (const bar of bars) {
    const run = runs.at(-1)
    if (run?.at(-1)?.number === bar.number - 1) run.push(bar)
    else runs.push([bar])
  }
  const isRound = prepared.timeline.loop && bars.at(-1)?.number === all.length
  if (isRound && runs.length > 1 && bars[0].number === 1) runs[0].push(...(runs.pop() ?? []))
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
