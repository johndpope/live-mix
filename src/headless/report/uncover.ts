// The smallest change of levels that uncovers a part. What a change does is
// worked out from what was measured, so a change that is named is one that
// answers the problem, and it leaves the bars alone in which there is none. A
// move turns a part up by so much and no more: where it is covered in all of a
// section and that is not enough, the rest is put on the part itself, and is
// heard in its other sections as well. Where no such change can be written,
// words say what does it.

import { type JsonObject } from '../../core/json'
import { MIX, type Move, type Section } from '../piece/format'
import { targetName } from '../piece/lanes'
import { MOST_LOUDER, MOST_VALUES } from '../piece/moves'
import { dbOf, gainOf } from '../piece/series'
import { type Timeline } from '../piece/timeline'
import { isDrawn } from '../piece/waves'
import { listed } from '../names'
import { quoted } from '../say'
import { type Fade, fadesThrough, type HiddenIn, isMissedIn } from './covered'
import {
  broughtUp,
  type Curve,
  curveOf,
  heldTo,
  type Limit,
  type Span,
  stretchOf,
  writtenAs,
} from './curve'
import { barsAtWork, type HeardBar, type HeardPiece, mapIn } from './heard'
import { type GainAt, type Rows } from './masking'
import { playsIn } from './notes'
import { type PartRows } from './rows'
import { listedShort, rounded } from './say'
import { type Problem } from './types'

/** How much more than the least a change is to leave of a part, and what does where no level leaves that. */
const ENOUGH = 1.5
const STILL_ENOUGH = 1.2
/** How much more in each bar: what is reckoned comes out a tenth lower at times, and hardly ever in two bars in a row. */
const ENOUGH_IN_A_BAR = 1.1
/** How far a part is turned up at most, and what covers it down, in dB from where their roles put them. */
const MOST_UP = 6
const MOST_DOWN = -6

/** What the level of a part does in a section. */
interface Line {
  readonly section: Section
  /** None where no points say it: it is a wave or bends, or it is another one each time the section is played. */
  readonly curve: Curve | undefined
  /** Whether it is from what moves that level over the whole piece. */
  readonly isLong: boolean
}

/** What it does in a section that is meant. */
interface MeantLine extends Line {
  readonly its: HiddenIn
  /** Whether one level stands in for it there. */
  readonly isFlat: boolean
  /** Where the part comes in or dies away by it and goes on doing so. */
  readonly fades: readonly Fade[]
}

/** The level of a part, with every section that a change to it is written in. */
interface Fader {
  readonly rows: PartRows
  /** Whether nothing moves it, and the part does nothing in any other bar: the change is written on the part then. */
  readonly isAlone: boolean
  readonly meant: readonly MeantLine[]
  /** What is like one that the change is written in, and has its moves from it. It stays as it is. */
  readonly alike: readonly Line[]
  /** Where the part comes in or dies away and goes on doing so, each time a section is played. */
  readonly fades: readonly Rows[]
}

/** A level with what it is held to where a part is hidden. */
interface Changed extends Limit {
  readonly fader: Fader
}

/** A level in each tenth of a second, as a factor. */
type LevelAt = PartRows['levelAt']

/** What is known of a part and of what covers it before a level of either is changed. */
interface Standing {
  /** How high the part stands where it is lowest, how high the other one where it is highest, and how far up the part goes, in dB. */
  readonly mine: number
  readonly its: number
  readonly most: number
  readonly changedTo: (levels: Levels) => readonly Changed[]
  /** Whether such levels leave so much more of the part than the least. */
  readonly isEnough: (changed: readonly Changed[], enough: number) => boolean
}

/** The change that uncovers a part, and what does where none can be written. */
export function uncovering(
  heard: HeardPiece,
  own: PartRows,
  other: PartRows | undefined,
  hidden: readonly HiddenIn[],
): Pick<Problem, 'try' | 'how'> {
  const eachTime = hidden.map((its) => hiddenEachTime(heard, its))
  const others = hidden.filter((_, index) => !eachTime[index])
  const meant = hidden.map((its, index) => eachTime[index] ?? its)
  const up = faderOf(heard, own, meant, others)
  const down = other && faderOf(heard, other, meant, others)
  const isSome = hidden.some(({ some }) => some !== undefined)
  const [canUp, canDown] = [up, down].map(
    (fader) => fader !== undefined && others.length === 0 && (fader.isAlone || isWritable(fader)),
  )
  /** Whether one of the levels has to stay as it is written. */
  const isHeld = !canUp || (down !== undefined && !canDown)
  /** Whether a level gets as far as that. Where some bars are meant a move has to do all of it. */
  const isInReach = ({ fader, db }: Changed): boolean =>
    db <= MOST_LOUDER &&
    (!isSome || fader.isAlone || db - fader.rows.part.part.level <= MOST_LOUDER)
  const standing = (fader: Fader): Standing => standingOf(heard, fader, down, hidden, isHeld)
  // Where it comes in or dies away it goes on doing so, if that is enough.
  const fading = goingOn(heard, up)
  const ways = [...(fading ? [standing(fading)] : []), standing(up)]

  // Beside that, or beside bars in which it is heard as it was, a little more than the least does.
  const enough = isHeld || isSome ? [ENOUGH, STILL_ENOUGH] : [ENOUGH]
  for (const { mine, its, most, changedTo, isEnough } of ways) {
    for (const each of enough) {
      for (const to of levels(mine, its, most, canUp, canDown)) {
        const changed = changedTo(to)
        if (!changed.every(isInReach) || !isEnough(changed, each)) continue
        const change = changeOf(heard.rendered.prepared.timeline, changed, !isSome)
        if (change) return change
      }
    }
  }
  for (const { mine, its, most, changedTo, isEnough } of isHeld ? ways : []) {
    // What goes far enough by itself is named so, and both together only where neither does.
    const [highest, lowest] = [Math.max(mine, most), Math.min(its, MOST_DOWN)]
    const does = (...to: Levels): readonly Changed[] =>
      isEnough(changedTo(to), STILL_ENOUGH) ? changedTo(to) : []
    const either = [...does(highest, its), ...does(mine, lowest)]
    const goes = either.length > 0 ? either : does(highest, lowest)
    if (goes.length > 0) {
      return { how: inWords(own, goes, either.length > 0 ? 'or' : 'and', others) }
    }
  }
  const group = own.part.within?.group
  const ofGroup = groupOf(up)
  if (group && ofGroup < -MOST_LOUDER) {
    return {
      how: `The group it is in, ${quoted(group.name)}, is ${-ofGroup} dB down there, and no level of its own makes up for that: turn the group up`,
    }
  }
  const alone = isSome ? ' in those bars alone' : ''
  const rest = other ? ` while ${quoted(other.part.part.name)} plays` : ''
  return {
    how: `No level${alone} makes room for it: move one of them an octave away, or let ${quoted(own.part.part.name)} rest${rest}`,
  }
}

/** A part and what covers it, before and after a change of their levels. */
function standingOf(
  heard: HeardPiece,
  up: Fader,
  down: Fader | undefined,
  hidden: readonly HiddenIn[],
  isHeld: boolean,
): Standing {
  const { masking } = heard
  const { rows: own, meant, fades } = up
  const stretches = stretchesOf(up)
  const inAll =
    ({ levelAt, groupAt }: PartRows): LevelAt =>
    (row) =>
      levelAt(row) * groupAt(row)
  const mine = rounded(dbOf(endOf(atHighest(inAll(own), fades), stretches, 'lowest')))
  const its = down ? rounded(dbOf(endOf(inAll(down.rows), stretches, 'highest'))) : 0
  const changedTo = ([toMine, toIts]: Levels): Changed[] => [
    ...(toMine > mine
      ? [{ fader: up, db: rounded(toMine - groupOf(up)), way: 'least' as const }]
      : []),
    ...(down && toIts < its
      ? [{ fader: down, db: rounded(toIts - groupOf(down)), way: 'most' as const }]
      : []),
  ]
  const isEnough = (changed: readonly Changed[], enough: number): boolean => {
    const gains = new Map(
      changed.map((each) => [masking.parts.indexOf(each.fader.rows), gainTo(each)]),
    )
    // In bars in which it comes in or dies away it is asked for with its level as high as it gets on that way.
    const index = masking.parts.indexOf(own)
    const after = gains.get(index) ?? (() => 1)
    const highest = atHighest((row) => after(row) * inAll(own)(row), fades)
    const asked =
      fades.length > 0 ? new Map(gains).set(index, (row) => highest(row) / inAll(own)(row)) : gains
    const leaves = (
      { voice, least }: HiddenIn,
      there: readonly Rows[],
      louder: ReadonlyMap<number, GainAt> = asked,
    ): number => masking.heard(voice, there, louder).share / least
    // And over all of a section as it comes and goes, as a report does.
    const isLeft = (each: HiddenIn): boolean =>
      timesOf(heard, each).every(
        (there) => leaves(each, there, each.some === undefined ? gains : asked) >= enough,
      )
    if (!meant.every((line) => isLeft(line.its))) return false
    // And no bars in a row stay hidden, or it would be told of again. One level can hide some that were not.
    const stay = hidden.flatMap((each, n) => {
      const isFlat = changed.some(({ fader }) => fader.meant[n].isFlat)
      const bars: readonly HeardBar[] = isFlat
        ? barsAtWork(heard, own).filter(({ place }) => place.section.name === each.section.name)
        : each.bars
      return bars.filter((bar) => leaves(each, [bar]) < ENOUGH_IN_A_BAR)
    })
    return !isMissedIn(stay, heard)
  }
  return { mine, its, most: mostOf(up, down, hidden, isHeld), changedTo, isEnough }
}

/**
 * How high a part can be brought by its own level, in dB, with what its group
 * does to it. From there on it is what covers it that goes down. Not for a part
 * whose group is down by more than a level makes up for: that is what has to go up.
 */
function mostOf(
  up: Fader,
  down: Fader | undefined,
  hidden: readonly HiddenIn[],
  isHeld: boolean,
): number {
  const ofGroup = groupOf(up)
  if (!isHeld && ofGroup < -MOST_LOUDER) return MOST_UP
  // A move counts from what the part says, and that is turned up only where all of a section is
  // meant and nothing goes over the whole piece: the part plays in other bars too.
  const isLong = [up, down].some((fader) => fader?.meant.some((line) => line.isLong))
  const isSome = hidden.some(({ some }) => some !== undefined)
  const isMoved = !up.isAlone && (isSome || isHeld || isLong)
  const says = isMoved ? Math.min(0, up.rows.part.part.level) : 0
  return Math.min(MOST_UP, Math.floor(says + MOST_LOUDER + ofGroup))
}

const stretchesOf = ({ meant }: Fader): Rows[] => meant.flatMap(({ its }) => its.stretches)

/** What its group turns a part up by where it is meant, in dB: along where it comes in or dies away as much as it does at the most. */
const groupOf = (fader: Fader): number =>
  middleOf(atHighest(fader.rows.groupAt, fader.fades), stretchesOf(fader))

const isIn = ({ from, to }: Rows, row: number): boolean => row >= from && row < to

/** A level as it is, and all along where a part comes in or dies away as it is where that is highest. */
function atHighest(levelAt: LevelAt, fades: readonly Rows[]): LevelAt {
  const highest = fades.map((rows) => ({ rows, level: endOf(levelAt, [rows], 'highest') }))
  return (row) => highest.find(({ rows }) => isIn(rows, row))?.level ?? levelAt(row)
}

/** How much louder a part gets where its level is held to a limit, or brought up to it where it comes in or dies away. It stays as it is beside that. */
function gainTo({ fader: { rows, meant, fades }, db, way }: Changed): GainAt {
  const faded = fades.map((its) => {
    const own = Array.from({ length: its.to - its.from }, (_, n) =>
      dbOf(rows.levelAt(its.from + n)),
    )
    return { its, up: broughtUp(own, db) }
  })
  return (row) => {
    const level = rows.levelAt(row)
    const fade = faded.find(({ its }) => isIn(its, row))
    if (fade) return gainOf(fade.up(dbOf(level))) / level
    const line = meant.find(({ its }) => its.stretches.some((each) => isIn(each, row)))
    if (!line) return 1
    const gain = gainOf(db) / level
    if (line.isFlat) return gain
    return way === 'least' ? Math.max(1, gain) : Math.min(1, gain)
  }
}

/** The middle of a level over some stretches, in dB. */
function middleOf(levelAt: LevelAt, stretches: readonly Rows[]): number {
  let sum = 0
  let rows = 0
  for (const { from, to } of stretches) {
    for (let row = from; row < to; row += 1) sum += dbOf(levelAt(row))
    rows += to - from
  }
  return rounded(sum / Math.max(1, rows))
}

/** The lowest level over some stretches, or the highest. */
function endOf(levelAt: LevelAt, stretches: readonly Rows[], end: 'lowest' | 'highest'): number {
  let found = end === 'lowest' ? Infinity : 0
  for (const { from, to } of stretches) {
    for (let row = from; row < to; row += 1) {
      found = end === 'lowest' ? Math.min(found, levelAt(row)) : Math.max(found, levelAt(row))
    }
  }
  return found
}

// --- Where a level is moved ---------------------------------------------------------

/** How the level of a part is called in the moves of a section. */
const levelNamed = ({ part: { part } }: PartRows): string => `${part.name}.level`

/** What a section or the whole piece does to the level of a part, a group or the mix, where it does something to it. */
export const moveOf = (name: string, { moves }: Pick<Section, 'moves'>): Move | undefined =>
  moves.find(({ target }) => target.kind === 'level' && target.of === name)

const isStraight = ({ lfo, curves = [] }: Move): boolean =>
  !lfo && curves.every((curve) => curve === 'straight')

function faderOf(
  heard: HeardPiece,
  rows: PartRows,
  hidden: readonly HiddenIn[],
  others: readonly HiddenIn[],
): Fader {
  const { name } = rows.part.part
  const written = mapIn(heard.document, 'sections')
  // For one of the others it is written in a new section, and nothing is like that.
  const inPlace = hidden.filter((its) => !others.includes(its))
  const names = new Set(inPlace.map(({ section }) => section.name))
  return {
    rows,
    isAlone: isNowhereElse(heard, rows, hidden),
    meant: hidden.map((its) => {
      const line = lineIn(heard, name, its.section)
      // What goes over the whole piece goes on beside a section. What was written for it alone is not given up.
      const isFlat = !line.curve && line.isLong && its.some === undefined
      return { ...line, its, isFlat, fades: [] }
    }),
    fades: [],
    alike: heard.crowds
      .map(({ section }) => section)
      .filter(
        ({ name: one }) => !names.has(one) && takesOver(written, one, levelNamed(rows), names),
      )
      .map((section) => lineIn(heard, name, section)),
  }
}

/** The same where the part goes on coming in and dying away. Nothing where it does so in no bar that is meant. */
function goingOn(heard: HeardPiece, fader: Fader): Fader | undefined {
  const index = heard.masking.parts.indexOf(fader.rows)
  // What cannot be written cannot go on either.
  const meant = fader.meant.map((line) => ({
    ...line,
    fades: line.curve ? fadesThrough(heard, index, line.its) : [],
  }))
  const fades = meant.flatMap((line) => rowsOf(heard, line))
  return fades.length > 0 ? { ...fader, meant, fades } : undefined
}

/** Where a part comes in or dies away in a section, each time that is played. */
const rowsOf = ({ bars }: HeardPiece, { section, fades }: MeantLine): Rows[] =>
  fades.flatMap(([from, to]) => {
    const its = bars.filter(({ place }) => place.section.name === section.name)
    const nth = (bar: number) => its.filter(({ number, place }) => number - place.bar === bar)
    return nth(from).map((first, at) => ({ from: first.from, to: nth(to - 1)[at].to }))
  })

/** What the level of a part does in a section: what is written there, or what goes over the whole piece. */
function lineIn({ rendered: { prepared } }: HeardPiece, part: string, section: Section): Line {
  const { piece, timeline } = prepared
  const own = moveOf(part, section)
  const beats = section.bars * section.beatsPerBar
  const long = own ? undefined : moveOf(part, piece)
  if (!long) {
    const curve = own && !isStraight(own) ? undefined : curveOf(own, beats)
    return { section, curve, isLong: false }
  }
  const whole = curveOf(long, timeline.beats)
  const [first, ...more] = timeline.places
    .filter((place) => place.section.name === section.name)
    .map(({ beat }) => stretchOf(whole, [beat, beat + beats], (at) => timeline.secondsAt(at)))
  const isSame = more.every((each) => said(each) === said(first))
  return { section, curve: isStraight(long) && isSame ? first : undefined, isLong: true }
}

const said = (curve: Curve): string => JSON.stringify(writtenAs(curve))

/** Whether a change can be written in every section it is meant for, and none beside those has something else from it. */
const isWritable = ({ meant, alike }: Fader): boolean =>
  meant.every(({ curve, isFlat }) => curve !== undefined || isFlat) &&
  alike.every(({ curve }) => curve !== undefined)

/**
 * The bars of a section in which a part is hidden, for a change that is written
 * there and so is done each time the section is played. A bar in which the part
 * is heard well at another time is left out where it is passed over by itself.
 * Nothing where more than that would be left.
 */
function hiddenEachTime(heard: HeardPiece, its: HiddenIn): HiddenIn | undefined {
  const { bars, masking } = heard
  const { section, some, bars: meant, voice, least } = its
  const differs = differsBy(heard, section)
  if (some === undefined || differs === undefined) return its
  const numberIn = ({ number, place }: HeardBar): number => number - place.bar
  const fine = new Set(
    bars
      .filter(({ place }) => place.section.name === section.name)
      .filter((bar) => masking.heard(voice, [bar]).share >= least * ENOUGH_IN_A_BAR)
      .map(numberIn),
  )
  const atTimes = meant.filter((bar) => fine.has(numberIn(bar)))
  if (atTimes.length === 0) return its
  const always = meant.filter((bar) => !fine.has(numberIn(bar)))
  if (!isMissedIn(always, heard) || isMissedIn(atTimes, heard)) {
    // A new section would have another wave by chance: nothing is better there than all of those bars.
    return differs === 'chance' ? its : undefined
  }
  return { ...its, bars: always, stretches: always, some: new Set(always.map(numberIn)).size }
}

/** What makes each time a section is played another one: what goes on over the whole piece, or else a wave that chance draws. */
function differsBy(
  { rendered: { prepared } }: HeardPiece,
  { moves }: Section,
): 'long' | 'chance' | undefined {
  // How loud the whole is changes nothing between its parts.
  const isBetween = ({ target }: Move): boolean => target.kind !== 'level' || target.of !== MIX
  const [own, long] = [moves, prepared.piece.moves].map((its) => its.filter(isBetween))
  const same = new Set(own.map(({ target }) => targetName(target)))
  if (long.some(({ target }) => !same.has(targetName(target)))) return 'long'
  return own.some(({ lfo }) => lfo && isDrawn(lfo.wave)) ? 'chance' : undefined
}

/** What is meant of a section: each time it is played by itself where they differ, and else all of them together. */
function timesOf(
  heard: HeardPiece,
  { section, stretches }: HiddenIn,
): readonly (readonly Rows[])[] {
  if (differsBy(heard, section) === undefined) return [stretches]
  return heard.places
    .filter(({ place }) => place.section.name === section.name)
    .map((time) => stretches.filter(({ from }) => from >= time.from && from < time.to))
    .filter((there) => there.length > 0)
}

/** Whether a part is moved in none of the places that are meant, and does something in no other bar. */
function isNowhereElse(heard: HeardPiece, rows: PartRows, hidden: readonly HiddenIn[]): boolean {
  const { part } = rows.part
  const { piece } = heard.rendered.prepared
  if ([piece, ...hidden.map(({ section }) => section)].some((each) => moveOf(part.name, each))) {
    return false
  }
  const plays = heard.crowds.filter(({ section }) => playsIn(part, section))
  return plays.every(({ section }) => {
    const there = hidden.find((each) => each.section.name === section.name)
    if (!there) return false
    return (
      there.some === undefined ||
      barsAtWork(heard, rows).every(
        ({ number, place }) =>
          place.section.name !== section.name || there.bars.some((bar) => bar.number === number),
      )
    )
  })
}

/** Whether a section has a move from one of some others that it is like, and says nothing of it itself. */
function takesOver(
  sections: JsonObject,
  name: string,
  target: string,
  others: ReadonlySet<string>,
): boolean {
  const { like } = mapIn(sections, name)
  if (Object.hasOwn(mapIn(mapIn(sections, name), 'moves'), target)) return false
  return typeof like === 'string' && (others.has(like) || takesOver(sections, like, target, others))
}

// --- What is written ----------------------------------------------------------------

/** The stretches of a section that are meant, in beats from its start: some of its bars, or all of it. */
function beatsOf({ section, bars, some }: HiddenIn): Span[] {
  const { beatsPerBar } = section
  if (some === undefined) return [[0, section.bars * beatsPerBar]]
  return bars.map(({ number, place }) => {
    const from = (number - place.bar) * beatsPerBar
    return [from, from + beatsPerBar]
  })
}

/**
 * What a level does in a section, held to a limit where a part is hidden. It
 * goes straight in seconds, and where the tempo changes or a hand bends the
 * beat that is not straight from beat to beat: it is held in seconds there.
 */
function heldIn(timeline: Timeline, line: MeantLine, curve: Curve, limit: Limit): Curve {
  const { name, bars, beatsPerBar } = line.section
  const beats = bars * beatsPerBar
  const stretches = beatsOf(line.its)
  const fades = line.fades.map(([from, to]): Span => [from * beatsPerBar, to * beatsPerBar])
  const start = timeline.places.find(({ section }) => section.name === name)?.beat ?? 0
  const first = timeline.secondsAt(start)
  const secondsOf = (beat: number): number => timeline.secondsAt(start + beat) - first
  const isEven = Array.from({ length: bars }, (_, bar) => bar * beatsPerBar).every(
    (beat) => Math.abs(secondsOf(beat) * beats - secondsOf(beats) * beat) < 1e-6,
  )
  if (isEven) return heldTo(curve, limit, stretches, beats, fades)
  const inSeconds = (spans: readonly Span[]): Span[] =>
    spans.map(([from, to]) => [secondsOf(from), secondsOf(to)])
  return heldTo(
    curve.map(([beat, db]) => [secondsOf(beat), db]),
    limit,
    inSeconds(stretches),
    secondsOf(beats),
    inSeconds(fades),
  ).map(([sec, db]) => [timeline.beatAt(first + sec) - start, db])
}

/**
 * New levels as a change to the piece: on a part where it does nothing in any
 * other bar, and otherwise in the moves of the sections in which it is
 * covered, so that the other bars stay as they are. A move counts from what
 * the part says. Nothing where it has more values than a move can.
 */
function changeOf(
  timeline: Timeline,
  changed: readonly Changed[],
  isWhole: boolean,
): Pick<Problem, 'try' | 'how'> | undefined {
  const parts: JsonObject = {}
  const sections: Record<string, { moves: JsonObject }> = {}
  for (const { fader, db, way } of changed) {
    const { name, level } = fader.rows.part.part
    if (fader.isAlone) {
      parts[name] = { level: db }
      continue
    }
    // A move turns it up so far and no further. What that leaves is put on the part, where all of a section is meant.
    const own = isWhole ? Math.max(level, rounded(db - MOST_LOUDER)) : level
    if (own > level) parts[name] = { level: own }
    const limit = { db: rounded(db - own), way }
    const held = fader.meant.map((line) => ({
      section: line.section,
      curve: line.curve ? heldIn(timeline, line, line.curve, limit) : [[0, limit.db] as const],
    }))
    for (const { section, curve } of [...held, ...fader.alike]) {
      if (!curve || curve.length > MOST_VALUES) return undefined
      const { moves } = (sections[section.name] ??= { moves: {} })
      moves[levelNamed(fader.rows)] = writtenAs(curve)
    }
  }
  const how = endsSaid(changed.map(({ fader }) => fader))
  return {
    try: {
      ...(Object.keys(parts).length > 0 ? { parts } : {}),
      ...(Object.keys(sections).length > 0 ? { sections } : {}),
    },
    ...(how === undefined ? {} : { how }),
  }
}

/** What some levels do, said as one thing. */
export const longSaid = (names: readonly string[]): string =>
  `what ${listedShort(names)} ${names.length === 1 ? 'does' : 'do'} over the whole piece`

/** Where a change ends what goes over the whole piece, which nobody would see in the change alone. */
function endsSaid(faders: readonly Fader[]): string | undefined {
  const [first, second] = faders
    .map(({ rows, meant, alike }) => ({
      name: quoted(levelNamed(rows)),
      where: listedShort(
        [...meant, ...alike].filter(({ isLong }) => isLong).map(({ section }) => section.name),
      ),
    }))
    .filter(({ where }) => where !== '')
  if (!first) return undefined
  const isOne = second?.where === first.where
  const ends = `In ${first.where} that takes the place of ${longSaid(isOne ? [first.name, second.name] : [first.name])}`
  return second && !isOne ? `${ends}, and in ${second.where} of what ${second.name} does` : ends
}

/**
 * What does it where a level would and no change can be written that leaves the
 * other bars as they are: one of some levels, or all of them.
 */
function inWords(
  { part: { part } }: PartRows,
  ways: readonly Changed[],
  joiner: 'or' | 'and',
  others: readonly HiddenIn[],
): string {
  const faders = ways.map(({ fader }) => fader)
  const goes = ways.map(
    ({ fader: { rows }, way }) =>
      `${quoted(levelNamed(rows))} goes ${way === 'least' ? 'up' : 'down'}`,
  )
  const long = faders
    .filter(({ meant }) => meant.some(({ isLong }) => isLong))
    .map(({ rows }) => quoted(levelNamed(rows)))
  const again = listed(
    others.map(({ section }) => section.name),
    'or',
  )
  const alike = new Set(faders.flatMap((each) => each.alike.map(({ section }) => section.name)))
  return [
    `Make room for it there alone, with a move: ${goes.join(` in those bars, ${joiner} `)}${goes.length === 1 ? ' in those bars' : ''}`,
    ...(long.length > 0 ? [`In a section it takes the place of ${longSaid(long)}`] : []),
    ...(others.length > 0
      ? [
          `Not all of those bars are covered each time ${again} is played: write the move in a new section that is like ${again}, and play that where ${quoted(part.name)} is covered`,
        ]
      : []),
    ...(alike.size > 0
      ? [
          `${listed([...alike])} ${alike.size === 1 ? 'has its' : 'have their'} moves by "like" and would have that one as well: write there what goes on now`,
        ]
      : []),
  ].join('. ')
}

/**
 * The levels that are tried for a part and for what covers it, the likeliest
 * first: a part that was turned down goes back up, what was turned up goes
 * back down, and only then is either of them moved from where its role has it.
 * Where one of them cannot be written it stays, and the other goes all the way.
 */
type Levels = readonly [mine: number, its: number]
function* levels(
  mine: number,
  its: number,
  most: number,
  canUp: boolean,
  canDown: boolean,
): Generator<Levels> {
  const isBoth = canUp && canDown
  const back = isBoth ? Math.min(0, most) : most
  for (let level = Math.floor(mine) + 1; canUp && level <= back; level += 1) yield [level, its]
  for (let level = Math.ceil(its) - 1; canDown && level >= (isBoth ? 0 : MOST_DOWN); level -= 1) {
    yield [mine, level]
  }
  if (!isBoth) return
  const [up, down] = [Math.max(mine, back), Math.min(its, 0)]
  yield [up, down]
  for (let level = Math.floor(up) + 1; level <= most; level += 1) yield [level, down]
  for (let level = Math.ceil(down) - 1; level >= MOST_DOWN; level -= 1) {
    yield [Math.max(up, most), level]
  }
}
