// Parts that are covered by others, and the smallest change of levels that
// uncovers them. What a change does is worked out from what was measured, so
// a change that is named is one that answers the problem. A part can be
// covered over a whole section, or for some bars in a row. One bar in which
// it cannot be heard is what an ear passes over.

import { type JsonObject } from '../../core/json'
import { type Section } from '../piece/format'
import { MOST_LOUDER } from '../piece/moves'
import { dbOf, gainOf } from '../piece/series'
import { counted, quoted } from '../say'
import { type Crowd, type Standing } from './crowd'
import { barsAtWork, type HeardBar, type HeardPiece, LOOK_SEC } from './heard'
import { type GainAt, type Rows } from './masking'
import { type Close, type Found, joined, type Spot, type Wrong } from './moments'
import { playsIn } from './notes'
import { type PartRows } from './rows'
import { hertz, listedShort, percent, rounded } from './say'
import { type Problem } from './types'

/** How much more than the least a change has to leave of a part. */
const ENOUGH = 1.5
/** Where a part is this much softer than where it is loudest it is passed over: it comes in there, or dies away. */
const PASSED_OVER = 0.1
/** From how many bars in a row on a part is missed. */
const IN_A_ROW = 2
/** A part whose level goes further than this in one bar comes in there, or goes, in dB. */
const ON_ITS_WAY = 0.5
/** What is left of a part is near to too little under this much of the least. */
const NEAR = 1.1
/** How far a part is turned up at most, and what covers it down, in dB from where their roles put them. */
const MOST_UP = 6
const MOST_DOWN = -6

/** A bar that a part sounds in. */
interface OwnBar extends HeardBar {
  /** What is left of the part there, beside the least that has to be: under 1 it is hidden. */
  readonly left: number
  /** Whether the part does something there, and whether it neither comes in there nor goes as well. */
  readonly atWork: boolean
  readonly counts: boolean
}

/** A section in which a part is hidden: all of it, or some bars of it. */
interface HiddenIn extends Pick<Standing, 'voice' | 'share' | 'least'> {
  readonly section: Section
  readonly stretches: readonly Rows[]
  /** Where that is heard. */
  readonly bars: readonly OwnBar[]
  /** How many bars of the section are meant, where it is not all of it. */
  readonly some?: number
}

/** Where a part is hidden, and where it nearly is: for a bar here and there, and in sections in which little more is left than has to be. */
interface HiddenWhere {
  readonly hidden: readonly HiddenIn[]
  readonly single: readonly HiddenIn[]
  readonly hardly: readonly HiddenIn[]
}

/** The parts that are hidden for longer than a bar, but for those that were told of already. */
export function hiddenParts(heard: HeardPiece, told: ReadonlySet<string>): Wrong[] {
  const { crowds, masking } = heard
  const all = masking.parts.map((rows, index) =>
    told.has(rows.part.part.name)
      ? { hidden: [], single: [], hardly: [] }
      : hiddenWhere(heard, index),
  )
  const tell = <Its>(
    which: keyof HiddenWhere,
    said: (heard: HeardPiece, index: number, hidden: readonly HiddenIn[]) => Its,
    ...done: readonly ToldIn[]
  ): Found<Its>[] =>
    all.flatMap((each, index) => {
      const hidden = each[which].filter(({ section }) =>
        done.every((toldIn) => !toldIn.get(section.name)?.has(index)),
      )
      for (const { section, voice } of hidden) {
        for (const toldIn of done) for (const one of voice) toldIn.get(section.name)?.add(one)
      }
      return hidden.length > 0 ? [{ its: said(heard, index, hidden), where: spotsIn(hidden) }] : []
    })
  const [long, short] = [noneOf(crowds), noneOf(crowds)]
  const problems = tell('hidden', hiddenSaid, long)
  // Where some bars in a row were told of, one by itself still is. That hardly enough is left is not.
  const near = [...tell('single', singleSaid, short), ...tell('hardly', hardlySaid, long, short)]
  return [...problems, ...near.map((each) => ({ ...each, near: true }) as const)]
}

/** The parts that were told of, by section. What goes along with one of them was told with it. */
type ToldIn = ReadonlyMap<string, Set<number>>

const noneOf = (crowds: readonly Crowd[]): ToldIn =>
  new Map(crowds.map(({ section }) => [section.name, new Set<number>()]))

/** The section in which least of a part is left, beside what has to be. */
const worstIn = (hidden: readonly HiddenIn[]): HiddenIn =>
  hidden.reduce((one, each) => (each.share / each.least < one.share / one.least ? each : one))

const spotsIn = (hidden: readonly HiddenIn[]): Spot[] =>
  joined(hidden.flatMap(({ bars }) => bars).map((bar) => ({ ...bar, weight: 1 - bar.left })))

/** `A`, or `2 bars of A`. */
const placeSaid = ({ section, some }: HiddenIn): string =>
  some === undefined ? section.name : `${counted(some, 'bar')} of ${section.name}`

/** A part and what hides it most, by their names. */
const bothOf = ({ masking }: HeardPiece, index: number, { voice, stretches }: HiddenIn) => {
  const loss = masking.lossOf(voice, stretches)
  const { name } = masking.parts[index].part.part
  return { loss, parts: [name, ...(loss ? [loss.to.part.part.name] : [])] }
}

function hiddenSaid(heard: HeardPiece, index: number, hidden: readonly HiddenIn[]): Problem {
  const { parts } = heard.masking
  const worst = worstIn(hidden)
  const along = worst.voice.filter((each) => each !== index)
  const names = along.map((each) => quoted(parts[each].part.part.name))
  const { loss, parts: both } = bothOf(heard, index, worst)
  const to = loss ? `, most of it lost to ${quoted(both[1])} ${hertz(loss.between)}` : ''
  return {
    code: 'hidden_part',
    said: `${quoted(both[0])}${names.length > 0 ? `, with ${listedShort(names)} along,` : ''} is covered in ${listedShort(hidden.map(placeSaid))}: ${percent(worst.share)} of its loudness is left beside the rest, where ${percent(worst.least)} is the least${to}`,
    parts: both,
    sections: hidden.map(({ section }) => section.name),
    ...{ measured: rounded(worst.share, 3), wanted: rounded(worst.least, 3) },
    ...uncovering(heard, parts[index], loss?.to, hidden),
  }
}

/** A part that is covered for a bar here and there. */
function singleSaid(heard: HeardPiece, index: number, near: readonly HiddenIn[]): Close {
  const worst = worstIn(near)
  const { parts } = bothOf(heard, index, worst)
  const isOne = near.length === 1 && worst.some === 1
  const where = isOne
    ? `for one bar of ${worst.section.name}`
    : `in ${listedShort(near.map(placeSaid))}, each time for a moment`
  return {
    code: 'hidden_part',
    said: `${quoted(parts[0])} is covered ${where}: ${percent(worst.share)} of its loudness is left there, where ${percent(worst.least)} is the least. It is a problem once it lasts for ${IN_A_ROW} bars and for ${LOOK_SEC} seconds`,
    parts,
  }
}

/** A part of which little more is left in a section than has to be. */
function hardlySaid(heard: HeardPiece, index: number, near: readonly HiddenIn[]): Close {
  const worst = worstIn(near)
  const { parts } = bothOf(heard, index, worst)
  return {
    code: 'hidden_part',
    said: `${percent(worst.share)} of the loudness of ${quoted(parts[0])} is left beside the rest in ${listedShort(near.map(placeSaid))}, and under ${percent(worst.least)} it is covered`,
    parts,
  }
}

/** Where a part is hidden: in whole sections first, and then for some bars in a row. */
function hiddenWhere(heard: HeardPiece, index: number): HiddenWhere {
  const { crowds, masking } = heard
  const all = barsOf(heard, index)
  const inEach = crowds.flatMap(({ section, stretches, standing }) => {
    const found = standing.get(index)
    if (!found) return []
    const rows = stretches.reduce((sum, { from, to }) => sum + to - from, 0)
    const own = all.filter(({ place }) => place.section.name === section.name)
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
  const some = (bars: readonly OwnBar[]): HiddenIn[] =>
    crowds.flatMap(({ section, standing }) => {
      const own = bars.filter(({ place }) => place.section.name === section.name)
      const found = standing.get(index)
      if (own.length === 0 || !found || names.has(section.name)) return []
      const { voice, least } = found
      const { share } = masking.heard(voice, own)
      const numbers = new Set(own.map(({ number, place }) => number - place.bar))
      return [{ section, stretches: own, voice, share, least, bars: own, some: numbers.size }]
    })
  const under = all.filter(({ left, counts }) => counts && left < 1)
  const long = inARow(under, heard)
  return {
    hidden: [...whole, ...some(long)],
    single: some(under.filter((bar) => !long.includes(bar))),
    hardly: comesUp.filter(({ share, least }) => share < least * NEAR),
  }
}

/** The bars that a part sounds in, in the sections it plays in, with what is left of it in each. */
function barsOf(heard: HeardPiece, index: number): OwnBar[] {
  const { masking, crowds, bars } = heard
  const rows = masking.parts[index]
  const all = bars.flatMap((bar) => {
    const crowd = crowds.find(({ section }) => section.name === bar.place.section.name)
    const found = crowd?.standing.get(index)
    const loud = masking.heard([index], [bar]).alone / Math.max(1, bar.to - bar.from)
    if (!found || loud === 0) return []
    return [{ ...bar, loud, left: masking.heard(found.voice, [bar]).share / found.least }]
  })
  const loudest = Math.max(0, ...all.map(({ loud }) => loud))
  const atWork = new Set(barsAtWork(heard, rows).map(({ number }) => number))
  const levelAt = (row: number): number => dbOf(rows.levelAt(row) * rows.groupAt(row))
  return all.map(({ loud, ...bar }) => ({
    ...bar,
    atWork: atWork.has(bar.number),
    counts:
      atWork.has(bar.number) &&
      loud >= loudest * PASSED_OVER &&
      Math.abs(levelAt(bar.to - 1) - levelAt(bar.from)) <= ON_ITS_WAY,
  }))
}

/** Those of some bars that follow on each other for long enough to be missed. In a piece that goes round the first one follows on the last. */
function inARow(
  bars: readonly OwnBar[],
  { bars: all, rendered: { prepared } }: HeardPiece,
): OwnBar[] {
  const runs: OwnBar[][] = []
  for (const bar of bars) {
    const run = runs.at(-1)
    if (run?.at(-1)?.number === bar.number - 1) run.push(bar)
    else runs.push([bar])
  }
  const isRound = prepared.timeline.loop && bars.at(-1)?.number === all.length
  if (isRound && runs.length > 1 && bars[0].number === 1) runs[0].push(...(runs.pop() ?? []))
  return runs
    .filter((run) => {
      const lasts = run.reduce((sum, { startSec, endSec }) => sum + endSec - startSec, 0)
      return run.length >= IN_A_ROW && lasts > LOOK_SEC - 1e-3
    })
    .flat()
    .sort((a, b) => a.number - b.number)
}

/** The change that uncovers a part, and what does where no level can. */
function uncovering(
  heard: HeardPiece,
  own: PartRows,
  other: PartRows | undefined,
  hidden: readonly HiddenIn[],
): Pick<Problem, 'try' | 'how'> {
  const { masking, crowds } = heard
  const isSome = hidden.some(({ some }) => some !== undefined)
  /** Whether a part does something in none but the bars that are meant, so that one level for it moves nothing else. */
  const isOnlyThere = ({ rows }: { readonly rows: PartRows }): boolean =>
    barsAtWork(heard, rows).every(({ number, place }) =>
      hidden.some(
        ({ section, some, bars }) =>
          section.name === place.section.name &&
          (some === undefined || bars.some((bar) => bar.number === number)),
      ),
    )
  /** What its group turns a part up by there, in dB. */
  const ofGroup = ({ groupAt }: PartRows): number => middleOf(groupAt, hidden)
  const standsAt = (rows: PartRows): number => middleOf(rows.levelAt, hidden) + ofGroup(rows)
  const [mine, its] = [standsAt(own), other ? standsAt(other) : 0]
  for (const [toMine, toIts] of levels(mine, its)) {
    const changed = [
      ...(toMine === mine ? [] : [{ rows: own, level: rounded(toMine - ofGroup(own)) }]),
      ...(other && toIts !== its ? [{ rows: other, level: rounded(toIts - ofGroup(other)) }] : []),
    ]
    if (changed.some(({ level }) => level > MOST_LOUDER)) continue
    if (isSome && !changed.every(isOnlyThere)) continue
    const gains = new Map(
      changed.map(({ rows, level }) => [masking.parts.indexOf(rows), gainTo(rows, level)]),
    )
    const leaves = ({ voice }: HiddenIn, stretches: readonly Rows[]): number =>
      masking.heard(voice, stretches, gains).share
    // And no bars in a row stay hidden, or it would be told of again.
    const stays = hidden
      .flatMap((each) => each.bars.filter((bar) => bar.atWork && leaves(each, [bar]) < each.least))
      .sort((a, b) => a.number - b.number)
    const isHeard = (each: HiddenIn): boolean => leaves(each, each.stretches) >= each.least * ENOUGH
    if (hidden.every(isHeard) && inARow(stays, heard).length === 0) {
      return { try: changeOf(changed, hidden, crowds) }
    }
  }
  if (isSome) {
    const [up, down] = [own, other].map((rows) => rows && `"${rows.part.part.name}.level"`)
    return {
      how: `Make room for it there alone, with a move: ${up} goes up in those bars${down ? `, or ${down} goes down` : ''}`,
    }
  }
  const group = own.part.within?.group
  if (group && ofGroup(own) < -MOST_LOUDER) {
    return {
      how: `The group it is in, ${quoted(group.name)}, is ${-ofGroup(own)} dB down there, and no level of its own makes up for that: turn the group up`,
    }
  }
  const rest = other ? ` while ${quoted(other.part.part.name)} plays` : ''
  return {
    how: `No level makes room for it: move one of them an octave away, or let ${quoted(own.part.part.name)} rest${rest}`,
  }
}

const gainTo =
  ({ levelAt }: PartRows, level: number): GainAt =>
  (row) =>
    gainOf(level) / levelAt(row)

/** Whether a section moves the level of a part, so that it stands elsewhere in it than the part says. */
const isMovedIn = (part: string, { moves }: Section): boolean =>
  moves.some(({ target }) => target.kind === 'level' && target.of === part)

/** The middle of a level over the stretches in which a part is hidden, in dB. */
function middleOf(levelAt: PartRows['levelAt'], hidden: readonly HiddenIn[]): number {
  let sum = 0
  let rows = 0
  for (const { from, to } of hidden.flatMap(({ stretches }) => stretches)) {
    for (let row = from; row < to; row += 1) sum += dbOf(levelAt(row))
    rows += to - from
  }
  return rounded(sum / Math.max(1, rows))
}

/**
 * New levels as a change to the piece: on a part when it is hidden wherever
 * it plays, and otherwise in the moves of the sections in which it is, so
 * that the others stay as they are. A move counts from what the part says.
 */
function changeOf(
  levels: readonly { readonly rows: PartRows; readonly level: number }[],
  hidden: readonly HiddenIn[],
  crowds: readonly Crowd[],
): JsonObject {
  const parts: JsonObject = {}
  const sections: Record<string, { moves: JsonObject }> = {}
  for (const { rows, level } of levels) {
    const { part } = rows.part
    const plays = crowds.filter(({ section }) => playsIn(part, section))
    const isMoved = hidden.some(({ section }) => isMovedIn(part.name, section))
    if (plays.length <= hidden.length && !isMoved) {
      parts[part.name] = { level }
      continue
    }
    // A move turns it up so far and no further. What that leaves is put on the part.
    const own = Math.max(part.level, rounded(level - MOST_LOUDER))
    if (own > part.level) parts[part.name] = { level: own }
    for (const { section } of hidden) {
      const { moves } = (sections[section.name] ??= { moves: {} })
      moves[`${part.name}.level`] = rounded(level - own)
    }
  }
  return {
    ...(Object.keys(parts).length > 0 ? { parts } : {}),
    ...(Object.keys(sections).length > 0 ? { sections } : {}),
  }
}

/**
 * The levels that are tried for a part and for what covers it, the likeliest
 * first: a part that was turned down goes back up, what was turned up goes
 * back down, and only then is either of them moved from where its role has it.
 */
function* levels(mine: number, its: number): Generator<readonly [mine: number, its: number]> {
  for (let level = Math.floor(mine) + 1; level <= 0; level += 1) yield [level, its]
  for (let level = Math.ceil(its) - 1; level >= 0; level -= 1) yield [mine, level]
  const [up, down] = [Math.max(mine, 0), Math.min(its, 0)]
  yield [up, down]
  for (let level = Math.floor(up) + 1; level <= MOST_UP; level += 1) yield [level, down]
  for (let level = Math.ceil(down) - 1; level >= MOST_DOWN; level -= 1) {
    yield [Math.max(up, MOST_UP), level]
  }
}
