// Parts that are covered by others, and the smallest change of levels that
// uncovers them. What a change does is worked out from what was measured, so
// a change that is named is one that answers the problem.

import { type JsonObject } from '../../core/json'
import { type Section } from '../piece/format'
import { MOST_LOUDER } from '../piece/moves'
import { dbOf, gainOf } from '../piece/series'
import { quoted } from '../say'
import { type Crowd, type Standing } from './crowd'
import { type HeardPiece } from './heard'
import { type GainAt } from './masking'
import { playsIn } from './notes'
import { type PartRows } from './rows'
import { hertz, listedShort, percent, rounded } from './say'
import { type Problem } from './types'

/** How much more than the least a change has to leave of a part. */
const ENOUGH = 1.5
/** A section in which a part is this much softer than in its loudest one is passed over: it comes in there, or dies away. */
const PASSED_OVER = 0.1
/** How far a part is turned up at most, and what covers it down, in dB from where their roles put them. */
const MOST_UP = 6
const MOST_DOWN = -6

/** A section in which a part is hidden. */
type HiddenIn = Pick<Crowd, 'section' | 'stretches'> & Standing

/** The parts that are hidden in some section, but for those that were told of already. */
export function hiddenParts(heard: HeardPiece, told: ReadonlySet<string>): Problem[] {
  const { crowds, masking } = heard
  const { parts } = masking
  /** The voices that are told of, one line for each section: what goes along with one is in it. */
  const done = new Map(crowds.map(({ section }) => [section, new Set<number>()]))
  return parts.flatMap((rows, index): Problem[] => {
    const { part } = rows.part
    if (told.has(part.name)) return []
    const hidden = hiddenIn(crowds, index).filter(({ section }) => !done.get(section)?.has(index))
    if (hidden.length === 0) return []
    for (const { section, voice } of hidden) {
      for (const each of voice) done.get(section)?.add(each)
    }
    const worst = hidden.reduce((one, each) =>
      each.share / each.least < one.share / one.least ? each : one,
    )
    const along = worst.voice.filter((each) => each !== index)
    const names = along.map((each) => quoted(parts[each].part.part.name))
    const loss = masking.lossOf(worst.voice, worst.stretches)
    const by = loss && quoted(loss.to.part.part.name)
    const to = loss ? `, most of it lost to ${by} ${hertz(loss.between)}` : ''
    const sections = hidden.map(({ section }) => section.name)
    return [
      {
        code: 'hidden_part',
        said: `${quoted(part.name)}${names.length > 0 ? `, with ${listedShort(names)} along,` : ''} is covered in ${listedShort(sections)}: ${percent(worst.share)} of its loudness is left beside the rest, where ${percent(worst.least)} is the least${to}`,
        parts: [part.name, ...(loss ? [loss.to.part.part.name] : [])],
        ...{ sections, measured: rounded(worst.share, 3), wanted: rounded(worst.least, 3) },
        ...uncovering(heard, rows, loss?.to, hidden),
      },
    ]
  })
}

/** The sections a part plays in and is hidden in, but for those in which it only comes in or dies away. */
function hiddenIn(crowds: readonly Crowd[], index: number): HiddenIn[] {
  const inEach = crowds.flatMap(({ section, stretches, standing }) => {
    const found = standing.get(index)
    if (!found) return []
    const rows = stretches.reduce((sum, { from, to }) => sum + to - from, 0)
    return [{ ...{ section, stretches, ...found }, loud: found.alone / Math.max(1, rows) }]
  })
  const loudest = Math.max(0, ...inEach.map(({ loud }) => loud))
  return inEach.filter(
    ({ share, least, loud }) => loud > 0 && loud >= loudest * PASSED_OVER && share < least,
  )
}

/** The change that uncovers a part, and what does where no level can. */
function uncovering(
  { masking, crowds }: HeardPiece,
  own: PartRows,
  other: PartRows | undefined,
  hidden: readonly HiddenIn[],
): Pick<Problem, 'try' | 'how'> {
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
    const gains = new Map(
      changed.map(({ rows, level }) => [masking.parts.indexOf(rows), gainTo(rows, level)]),
    )
    const isHeard = ({ voice, stretches, least }: HiddenIn): boolean =>
      masking.heard(voice, stretches, gains).share >= least * ENOUGH
    if (hidden.every(isHeard)) return { try: changeOf(changed, hidden, crowds) }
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
