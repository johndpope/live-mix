// The smallest change of levels that uncovers a part. What a change does is
// worked out from what was measured, so a change that is named is one that
// answers the problem, and it leaves the bars alone in which there is none. A
// move turns a part up by so much and no more: where it is covered in all of a
// section and that is not enough, the rest is put on the part itself, and is
// heard in its other sections as well.

import { type JsonObject } from '../../core/json'
import { type Move, type Section } from '../piece/format'
import { MOST_LOUDER, MOST_VALUES } from '../piece/moves'
import { dbOf, gainOf } from '../piece/series'
import { quoted } from '../say'
import { type Fade, fadesThrough, type HiddenIn, isMissedIn } from './covered'
import { broughtUp, type Curve, curveOf, heldTo, type Limit, writtenAs } from './curve'
import { barsAtWork, type HeardPiece, mapIn } from './heard'
import { type GainAt, type Rows } from './masking'
import { playsIn } from './notes'
import { type PartRows } from './rows'
import { rounded } from './say'
import { type Problem } from './types'

/** How much more than the least a change is to leave of a part, and over some bars alone where no level leaves that. */
const ENOUGH = 1.5
const ENOUGH_FOR_SOME = 1.2
/** How much more in each bar: what is reckoned comes out a tenth lower at times, and hardly ever in two bars in a row. */
const ENOUGH_IN_A_BAR = 1.1
/** How far a part is turned up at most, and what covers it down, in dB from where their roles put them. */
const MOST_UP = 6
const MOST_DOWN = -6

/** A section in which a part is hidden, with where it comes in or dies away in it and goes on doing so. */
interface Uncovered extends HiddenIn {
  readonly fades: readonly Fade[]
}

/** A part with what its level is held to where another one is hidden, or it is itself. */
interface Changed extends Limit {
  readonly rows: PartRows
}

/** A level in each tenth of a second, as a factor. */
type LevelAt = PartRows['levelAt']

/** The change that uncovers a part, and what does where no level can. */
export function uncovering(
  heard: HeardPiece,
  own: PartRows,
  other: PartRows | undefined,
  hidden: readonly HiddenIn[],
): Pick<Problem, 'try' | 'how'> {
  const index = heard.masking.parts.indexOf(own)
  const held = hidden.map((each): Uncovered => ({ ...each, fades: [] }))
  const fading = held.map((each) => ({ ...each, fades: fadesThrough(heard, index, each) }))
  const isFading = fading.some(({ fades }) => fades.length > 0)
  // Beside bars in which it is heard as it was, a little more than the least does.
  const isSome = hidden.some(({ some }) => some !== undefined)
  for (const places of isFading ? [fading, held] : [held]) {
    for (const enough of isSome ? [ENOUGH, ENOUGH_FOR_SOME] : [ENOUGH]) {
      const change = leaving(enough, heard, own, other, places)
      if (change) return { try: change }
    }
  }
  const down = -groupOf(
    own,
    hidden.flatMap(({ stretches }) => stretches),
  )
  const group = own.part.within?.group
  if (group && down > MOST_LOUDER) {
    return {
      how: `The group it is in, ${quoted(group.name)}, is ${down} dB down there, and no level of its own makes up for that: turn the group up`,
    }
  }
  const alone = isSome ? ' in those bars alone' : ''
  const rest = other ? ` while ${quoted(other.part.part.name)} plays` : ''
  return {
    how: `No level${alone} makes room for it: move one of them an octave away, or let ${quoted(own.part.part.name)} rest${rest}`,
  }
}

/** The first change of those that are tried that leaves so much more of a part than the least. */
function leaving(
  enough: number,
  heard: HeardPiece,
  own: PartRows,
  other: PartRows | undefined,
  hidden: readonly Uncovered[],
): JsonObject | undefined {
  const { masking } = heard
  const index = masking.parts.indexOf(own)
  const stretches = hidden.flatMap((each) => each.stretches)
  const fades = hidden.flatMap((each) => rowsOf(heard, each))
  const all =
    (rows: PartRows): LevelAt =>
    (row) =>
      rows.levelAt(row) * rows.groupAt(row)
  const mine = rounded(dbOf(endOf(atHighest(all(own), fades), stretches, 'lowest')))
  const its = other ? rounded(dbOf(endOf(all(other), stretches, 'highest'))) : 0
  const ofGroup = groupOf(own, stretches, fades)
  for (const [toMine, toIts] of levels(mine, its, mostOf(heard, own, hidden, ofGroup))) {
    const changed: Changed[] = [
      ...(toMine > mine
        ? [{ rows: own, db: rounded(toMine - ofGroup), way: 'least' as const }]
        : []),
      ...(other && toIts < its
        ? [{ rows: other, db: rounded(toIts - groupOf(other, stretches)), way: 'most' as const }]
        : []),
    ]
    if (changed.some(({ db }) => db > MOST_LOUDER)) continue
    const gains = new Map(
      changed.map(({ rows, ...limit }) => [
        masking.parts.indexOf(rows),
        gainTo(rows, limit, stretches, rows === own ? fades : []),
      ]),
    )
    // In bars in which it comes in or dies away it is asked for with its level as high as it gets on that way.
    const after = gains.get(index) ?? (() => 1)
    const highest = atHighest((row) => after(row) * all(own)(row), fades)
    const asked =
      fades.length > 0 ? new Map(gains).set(index, (row) => highest(row) / all(own)(row)) : gains
    const leaves = ({ voice, least }: HiddenIn, there: readonly Rows[], louder = asked): number =>
      masking.heard(voice, there, louder).share / least
    // And over all of a section as it comes and goes, as a report does.
    const leavesIn = (each: HiddenIn): number =>
      leaves(each, each.stretches, each.some === undefined ? gains : asked)
    if (hidden.some((each) => leavesIn(each) < enough)) continue
    // And no bars in a row stay hidden, or it would be told of again.
    const stay = hidden.flatMap((each) =>
      each.bars.filter((bar) => leaves(each, [bar]) < ENOUGH_IN_A_BAR),
    )
    if (isMissedIn(stay, heard)) continue
    const change = changeOf(heard, changed, hidden)
    if (change) return change
  }
  return undefined
}

/**
 * How high a part can be brought by its own level, in dB, with what its group
 * does to it. From there on it is what covers it that goes down. Not for a part
 * whose group is down by more than a level makes up for: that is what has to go up.
 */
function mostOf(
  heard: HeardPiece,
  own: PartRows,
  hidden: readonly HiddenIn[],
  ofGroup: number,
): number {
  if (ofGroup < -MOST_LOUDER) return MOST_UP
  // A move counts from what the part says, and that can be turned up only where nothing else hears of it.
  const isMoved =
    hidden.some(({ some }) => some !== undefined) && !isNowhereElse(heard, own, hidden)
  const says = isMoved ? Math.min(0, own.part.part.level) : 0
  return Math.min(MOST_UP, Math.floor(says + MOST_LOUDER + ofGroup))
}

/** What its group turns a part up by over some stretches, in dB: along where it comes in or dies away as much as it does at the most. */
const groupOf = (
  { groupAt }: PartRows,
  stretches: readonly Rows[],
  fades: readonly Rows[] = [],
): number => middleOf(atHighest(groupAt, fades), stretches)

/** Where a part comes in or dies away in a section, in every place that is played at. */
const rowsOf = ({ bars }: HeardPiece, { section, fades }: Uncovered): Rows[] =>
  fades.flatMap(([from, to]) => {
    const its = bars.filter(({ place }) => place.section.name === section.name)
    const nth = (bar: number) => its.filter(({ number, place }) => number - place.bar === bar)
    return nth(from).map((first, at) => ({ from: first.from, to: nth(to - 1)[at].to }))
  })

const isIn = ({ from, to }: Rows, row: number): boolean => row >= from && row < to

/** A level as it is, and all along where a part comes in or dies away as it is where that is highest. */
function atHighest(levelAt: LevelAt, fades: readonly Rows[]): LevelAt {
  const highest = fades.map((rows) => ({ rows, level: endOf(levelAt, [rows], 'highest') }))
  return (row) => highest.find(({ rows }) => isIn(rows, row))?.level ?? levelAt(row)
}

/**
 * How much louder a part gets where its level is held to a limit over some
 * stretches, or brought up to it where it comes in or dies away. It stays as
 * it is beside them.
 */
function gainTo(
  { levelAt }: PartRows,
  { db, way }: Limit,
  stretches: readonly Rows[],
  fades: readonly Rows[],
): GainAt {
  const faded = fades.map((rows) => {
    const levels = Array.from({ length: rows.to - rows.from }, (_, n) =>
      dbOf(levelAt(rows.from + n)),
    )
    return { rows, up: broughtUp(levels, db) }
  })
  return (row) => {
    const level = levelAt(row)
    const fade = faded.find(({ rows }) => isIn(rows, row))
    if (fade) return gainOf(fade.up(dbOf(level))) / level
    if (!stretches.some((each) => isIn(each, row))) return 1
    const gain = gainOf(db) / level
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

/** What a section does to the level of a part, where it does something to it. */
const moveOf = (part: string, { moves }: Section): Move | undefined =>
  moves.find(({ target }) => target.kind === 'level' && target.of === part)

/** The stretches of a section that are meant, in beats from its start: some of its bars, or all of it. */
function beatsOf({ section, bars, some }: HiddenIn): (readonly [from: number, to: number])[] {
  const { beatsPerBar } = section
  if (some === undefined) return [[0, section.bars * beatsPerBar]]
  return bars.map(({ number, place }) => {
    const from = (number - place.bar) * beatsPerBar
    return [from, from + beatsPerBar]
  })
}

/**
 * New levels as a change to the piece: on a part where it does nothing in any
 * other bar, and otherwise in the moves of the sections in which it is
 * covered, so that the other bars stay as they are. A move counts from what
 * the part says. Nothing where no move can say it.
 */
function changeOf(
  heard: HeardPiece,
  changed: readonly Changed[],
  hidden: readonly Uncovered[],
): JsonObject | undefined {
  const { crowds, document } = heard
  const parts: JsonObject = {}
  const sections: Record<string, { moves: JsonObject }> = {}
  for (const { rows, db, way } of changed) {
    const { part } = rows.part
    if (isNowhereElse(heard, rows, hidden)) {
      parts[part.name] = { level: db }
      continue
    }
    const target = `${part.name}.level`
    // A move turns it up so far and no further. What that leaves is put on the part, where all of a section is meant.
    const isWhole = hidden.every(({ some }) => some === undefined)
    const own = isWhole ? Math.max(part.level, rounded(db - MOST_LOUDER)) : part.level
    if (db - own > MOST_LOUDER) return undefined
    if (own > part.level) parts[part.name] = { level: own }
    const write = ({ name }: Section, curve: Curve): void => {
      const { moves } = (sections[name] ??= { moves: {} })
      moves[target] = writtenAs(curve)
    }
    const curveIn = (section: Section): Curve =>
      curveOf(moveOf(part.name, section), section.bars * section.beatsPerBar)
    for (const each of hidden) {
      const { section } = each
      const limit = { db: rounded(db - own), way }
      const beats = section.bars * section.beatsPerBar
      const fades =
        way === 'most'
          ? []
          : each.fades.map(
              (fade) => fade.map((bar) => bar * section.beatsPerBar) as [number, number],
            )
      const curve = heldTo(curveIn(section), limit, beatsOf(each), beats, fades)
      if (curve.length > MOST_VALUES) return undefined
      write(section, curve)
    }
    // What is like one of those has this from it, and nothing is wrong there.
    const written = mapIn(document, 'sections')
    const meant = new Set(hidden.map(({ section }) => section.name))
    for (const { section } of crowds) {
      if (!meant.has(section.name) && takesOver(written, section.name, target, meant)) {
        write(section, curveIn(section))
      }
    }
  }
  return {
    ...(Object.keys(parts).length > 0 ? { parts } : {}),
    ...(Object.keys(sections).length > 0 ? { sections } : {}),
  }
}

/** Whether a part is moved in none of the places that are meant, and does something in no other bar. */
function isNowhereElse(heard: HeardPiece, rows: PartRows, hidden: readonly HiddenIn[]): boolean {
  const { part } = rows.part
  if (hidden.some(({ section }) => moveOf(part.name, section))) return false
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

/**
 * The levels that are tried for a part and for what covers it, the likeliest
 * first: a part that was turned down goes back up, what was turned up goes
 * back down, and only then is either of them moved from where its role has it.
 * The part goes no higher than it can be brought.
 */
function* levels(
  mine: number,
  its: number,
  most: number,
): Generator<readonly [mine: number, its: number]> {
  const back = Math.min(0, most)
  for (let level = Math.floor(mine) + 1; level <= back; level += 1) yield [level, its]
  for (let level = Math.ceil(its) - 1; level >= 0; level -= 1) yield [mine, level]
  const [up, down] = [Math.max(mine, back), Math.min(its, 0)]
  yield [up, down]
  for (let level = Math.floor(up) + 1; level <= most; level += 1) yield [level, down]
  for (let level = Math.ceil(down) - 1; level >= MOST_DOWN; level -= 1) {
    yield [Math.max(up, most), level]
  }
}
