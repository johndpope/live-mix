// What a section moves holds for that section. At the next bar line it is back
// where it stood, at once: a pad that sank for two bars is at full in the
// third. Whoever wrote that it sinks thinks of it as down, and where it plays
// on over the bar line the jump is heard. So that is told while the piece is
// checked, with what carries the level over.
//
// Nothing is said where no jump is heard or where it is meant: where the next
// section says itself how loud it is, where the level stays about where it is
// for a section, where the part rests around the bar line, where it had gone
// out and comes in anew, and where it leaves its place only just before the
// bar line, to make room for what comes there.

import { type FieldReader, inside } from '../fields'
import { listed } from '../names'
import { amount, quoted } from '../say'
import { MIX, type Move, type MoveTarget, type Piece, type Section } from './format'
import { coursesOf, JUMP_SEC, pathOf, targetName, valueAt } from './lanes'
import { type PlayedPart } from './perform'
import { dbOf } from './series'
import { STOCK_DEVICES } from './sounds'
import { type PlacedSection, type Timeline } from './timeline'

/** A level that is another at once by no more than this many dB is no jump. */
const A_JUMP = 6
/** At this level and under it nothing is heard any more, and what is struck after it comes in anew. */
const GONE = -60
/** What leaves its place no sooner than this many beats before a bar line does it for what comes there. */
const JUST_BEFORE = 2
/** How far from a bar line a hand can play and still be on it, in seconds. */
const NEARLY_SEC = 0.1

/** A place where one section goes over into another, and a level that only the first of them moves. */
interface Border {
  readonly move: Move
  readonly before: PlacedSection
  readonly after: PlacedSection
}

/** A border over which something plays on that jumps, and from where to where in dB. */
interface Jump extends Border {
  readonly from: number
  readonly to: number
  readonly parts: readonly string[]
}

/** Says where a level that a section moves is back at once while something plays on that has it. */
export function tellJumps(
  piece: Piece,
  timeline: Timeline,
  played: readonly PlayedPart[],
  reader: FieldReader,
): void {
  // A section can come several times, and one like it moves the same. What moves is written once.
  const byMove = new Map<string, Jump[]>()
  for (const jump of jumpsIn(piece, timeline, played)) {
    const key = JSON.stringify(jump.move)
    byMove.set(key, [...(byMove.get(key) ?? []), jump])
  }
  for (const [key, jumps] of byMove) {
    const [{ before, move, from, to, parts }] = jumps
    const isWritten = ({ moves }: Section): boolean =>
      moves.some((each) => JSON.stringify(each) === key)
    const { name } = piece.form.find(isWritten) ?? before.section
    const { of } = move.target
    const level = `${of}.level`
    const bars = [...new Set(jumps.map(({ after }) => `at bar ${after.bar}`))]
    const sections = listed([...new Set(jumps.map(({ after }) => after.section.name))])
    const itself = of === MIX ? 'the mix' : `${quoted(of)} itself`
    reader.mended(
      inside(inside(inside('sections', name), 'moves'), level),
      `ends at ${amount(from)} dB and is back at ${amount(to)} dB at once ${listed(bars)}, where ${playingOn(parts)} in ${sections}. ` +
        `In the moves of ${sections} write ${quoted(level)}: [${amount(from)}, ${amount(to)}] to come back slowly, or ${amount(from)} to stay there, ` +
        `or move it over the whole piece, with "moves" on ${itself}`,
    )
  }
}

/** `"pad" plays on`, and of many the first of them. */
function playingOn([first, ...others]: readonly string[]): string {
  const more = others.length > 1 ? `${others.length} more` : others.map(quoted).join('')
  return `${listed([quoted(first), ...(more === '' ? [] : [more])])} play${more === '' ? 's' : ''} on`
}

function jumpsIn(piece: Piece, timeline: Timeline, played: readonly PlayedPart[]): Jump[] {
  const borders = bordersIn(timeline)
  // Where anything goes is only worked out for what may jump.
  const targets = new Set(borders.map(({ move }) => targetName(move.target)))
  const own = (moves: readonly Move[]): Move[] =>
    moves.filter(({ target }) => targets.has(targetName(target)))
  const form = piece.form.map((section) => ({ ...section, moves: own(section.moves) }))
  const courses = coursesOf({ ...piece, form, moves: own(piece.moves) }, timeline, STOCK_DEVICES)
  return borders.flatMap((border): Jump[] => {
    const { move, before, after } = border
    const path = pathOf(courses, move.target, 1)
    const lateSec = timeline.secondsAt(before.beat + Math.max(0, before.beats - JUST_BEFORE))
    const [until, from, to] = [lateSec, before.endSec - JUMP_SEC, after.startSec].map((sec) =>
      Number(dbOf(valueAt(path, sec) / path.base).toFixed(1)),
    )
    const isBreath = isJump(until, from) && !isJump(until, to)
    if (!isJump(from, to) || isBreath) return []
    const parts = played
      .filter(
        (each) => hasLevel(move.target, each) && playsOn(each, border, from <= GONE, timeline),
      )
      .map(({ part }) => part.name)
    return parts.length > 0 ? [{ ...border, from, to, parts }] : []
  })
}

/** Where a section that takes a level somewhere goes over into one that says nothing of it. */
function bordersIn({ places, loop }: Timeline): Border[] {
  return places.flatMap((before, index) => {
    const after = places[index + 1] ?? (loop ? places[0] : undefined)
    if (!after) return []
    const says = new Set(after.section.moves.map(({ target }) => targetName(target)))
    return before.section.moves
      .filter((move) => move.target.kind === 'level' && goesSomewhere(move))
      .filter(({ target }) => !says.has(targetName(target)))
      .map((move) => ({ move, before, after }))
  })
}

const isJump = (one: number, other: number): boolean => Math.abs(one - other) > A_JUMP

/** Whether a level goes farther than a jump. One that stays about where it is, or goes to and fro there, was meant for its section. */
const goesSomewhere = ({ values, lfo }: Move): boolean =>
  [values, lfo?.to.values ?? values].some((its) => isJump(Math.max(...its), Math.min(...its)))

/** Whether a level is one that a part is heard at: its own, that of its group, of a space it is sent to, or of the whole. */
const hasLevel = ({ of }: MoveTarget, { part }: PlayedPart): boolean =>
  of === MIX || of === part.name || of === part.group || part.sends.has(of)

/**
 * Whether a part is heard on both sides of a bar line, with no more than a beat
 * of rest at either. Where its level had `gone`, only what sounds right through
 * the bar line counts.
 */
function playsOn(
  { part, notes, held }: PlayedPart,
  { before, after }: Border,
  gone: boolean,
  { seconds }: Timeline,
): boolean {
  const lineSec = before.endSec
  // The start of a piece that goes round comes after its end.
  const later = after.startSec < lineSec - NEARLY_SEC ? seconds : 0
  const nearSec = 60 / after.section.tempo[0] + NEARLY_SEC
  let [isBefore, isAfter] = [false, false]
  for (const { atSec, durSec, ringsSec = durSec } of [...notes, ...held]) {
    // How long a drum rings says nothing of whether it plays on.
    const endSec = part.sound.drums ? atSec : atSec + Math.max(durSec, ringsSec)
    const isStruck = atSec < lineSec - NEARLY_SEC
    if (isStruck && endSec > lineSec + NEARLY_SEC) return true
    isBefore ||= isStruck && endSec > lineSec - nearSec
    const nextSec = atSec + later
    isAfter ||= nextSec > lineSec - NEARLY_SEC && nextSec < lineSec + nearSec
  }
  return isBefore && isAfter && !gone
}
