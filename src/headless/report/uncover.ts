// The smallest change of levels that uncovers a part. What a change does is
// worked out from what was measured, so a change that is named is one that
// answers the problem, and it leaves the bars alone in which there is none.

import { type JsonObject } from '../../core/json'
import { type Move, type Section } from '../piece/format'
import { MOST_LOUDER, MOST_VALUES } from '../piece/moves'
import { dbOf, gainOf } from '../piece/series'
import { quoted } from '../say'
import { type HiddenIn, isMissedIn } from './covered'
import { type Curve, curveOf, heldTo, type Limit, writtenAs } from './curve'
import { barsAtWork, type HeardPiece, mapIn } from './heard'
import { type GainAt, type Rows } from './masking'
import { playsIn } from './notes'
import { type PartRows } from './rows'
import { rounded } from './say'
import { type Problem } from './types'

/** How much more than the least a change is to leave of a part. */
const ENOUGH = 1.5
/** What does over some bars alone, where no level leaves that much: a tenth more than the least is still told as close, and what is reckoned comes out a twentieth lower at times. */
const JUST_ENOUGH = 1.2
/** How much more than the least it has to leave in each bar. */
const ENOUGH_IN_A_BAR = 1.1
/** How far a part is turned up at most, and what covers it down, in dB from where their roles put them. */
const MOST_UP = 6
const MOST_DOWN = -6

/** A part with what its level is held to where another one is hidden, or it is itself. */
interface Changed extends Limit {
  readonly rows: PartRows
}

/** The change that uncovers a part, and what does where no level can. */
export function uncovering(
  heard: HeardPiece,
  own: PartRows,
  other: PartRows | undefined,
  hidden: readonly HiddenIn[],
): Pick<Problem, 'try' | 'how'> {
  const { masking } = heard
  const stretches = hidden.flatMap((each) => each.stretches)
  /** What its group turns a part up by there, in dB. */
  const ofGroup = ({ groupAt }: PartRows): number => middleOf(groupAt, stretches)
  const standsAt = ({ levelAt, groupAt }: PartRows, end: 'lowest' | 'highest'): number =>
    rounded(dbOf(endOf((row) => levelAt(row) * groupAt(row), stretches, end)))
  const [mine, its] = [standsAt(own, 'lowest'), other ? standsAt(other, 'highest') : 0]
  /** The first change of those that are tried that leaves so much more of it than the least. */
  const leaving = (enough: number): JsonObject | undefined => {
    for (const [toMine, toIts] of levels(mine, its)) {
      const changed: Changed[] = [
        ...(toMine > mine
          ? [{ rows: own, db: rounded(toMine - ofGroup(own)), way: 'least' as const }]
          : []),
        ...(other && toIts < its
          ? [{ rows: other, db: rounded(toIts - ofGroup(other)), way: 'most' as const }]
          : []),
      ]
      if (changed.some(({ db }) => db > MOST_LOUDER)) continue
      const gains = new Map(
        changed.map(({ rows, ...limit }) => [
          masking.parts.indexOf(rows),
          gainTo(rows, limit, stretches),
        ]),
      )
      const leaves = ({ voice, least }: HiddenIn, there: readonly Rows[]): number =>
        masking.heard(voice, there, gains).share / least
      if (hidden.some((each) => leaves(each, each.stretches) < enough)) continue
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
  // Beside bars in which it is heard as it was, a little more than the least does.
  const isSome = hidden.some(({ some }) => some !== undefined)
  const change = leaving(ENOUGH) ?? (isSome ? leaving(JUST_ENOUGH) : undefined)
  if (change) return { try: change }
  const group = own.part.within?.group
  if (group && ofGroup(own) < -MOST_LOUDER) {
    return {
      how: `The group it is in, ${quoted(group.name)}, is ${-ofGroup(own)} dB down there, and no level of its own makes up for that: turn the group up`,
    }
  }
  const alone = isSome ? ' in those bars alone' : ''
  const rest = other ? ` while ${quoted(other.part.part.name)} plays` : ''
  return {
    how: `No level${alone} makes room for it: move one of them an octave away, or let ${quoted(own.part.part.name)} rest${rest}`,
  }
}

/** How much louder a part gets where its level is held to a limit over some stretches. It stays as it is beside them. */
const gainTo =
  ({ levelAt }: PartRows, { db, way }: Limit, stretches: readonly Rows[]): GainAt =>
  (row) => {
    if (!stretches.some(({ from, to }) => row >= from && row < to)) return 1
    const gain = gainOf(db) / levelAt(row)
    return way === 'least' ? Math.max(1, gain) : Math.min(1, gain)
  }

/** The middle of a level over some stretches, in dB. */
function middleOf(levelAt: PartRows['levelAt'], stretches: readonly Rows[]): number {
  let sum = 0
  let rows = 0
  for (const { from, to } of stretches) {
    for (let row = from; row < to; row += 1) sum += dbOf(levelAt(row))
    rows += to - from
  }
  return rounded(sum / Math.max(1, rows))
}

/** The lowest level over some stretches, or the highest. */
function endOf(
  levelAt: PartRows['levelAt'],
  stretches: readonly Rows[],
  end: 'lowest' | 'highest',
): number {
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
  hidden: readonly HiddenIn[],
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
      const curve = heldTo(curveIn(section), limit, beatsOf(each), beats)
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
