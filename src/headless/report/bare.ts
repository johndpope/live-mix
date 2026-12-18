// Whether anybody joins a groove. Drums that go round, a bass and chords that
// come back are what such a piece stands on, and however good they are, whoever
// listens hears how little lies between their strokes where nobody else is
// there. Somebody who holds a note fills that, and so does somebody who moves
// in small steps, or who answers where the chords rest. So whoever joins is
// counted bar by bar, from the notes alone. A beginning, a break and an end are
// bare on purpose, so it is said only where most of a groove is.

import { type PlayedNote, type PlayedPart } from '../piece/perform'
import { groupOf, type Role } from '../piece/roles'
import { type Timeline } from '../piece/timeline'
import { listed } from '../names'
import { quoted } from '../say'
import { type Notes, strokesIn, struckIn } from './figure'
import { chordsIn, rhythmIn } from './groove'
import { BESIDE, machineIn, roleOfDrum } from './machine'
import { type Hole } from './hollow'
import { barsOf, type Found } from './moments'
import { barsPlayed, isPiece, lasting } from './notes'
import { listedShort } from './say'
import { type Remark } from './types'

/** So many bars of chords lie over the drums before anybody waits for more. */
const BARS = 16
/**
 * A bar is bare where no more than so many join it, unless one of them holds and
 * another one moves. A groove is where more than so much of its bars are. In two
 * grooves that a listener found empty all of them were, and in fuller versions
 * of the same two 16 and 18 of 100.
 */
const FEW = 2
const MOST = 0.5
/** What strikes in more than so much of the steps of a bar moves all through it. */
const MOVES = 0.5
/** A note that sounds for so many beats of a later bar is still there in it. */
const STILL = 1
/** Whoever lets a tone sound for so many beats holds it. */
const HELD = 2

/** What lies behind everything, and leaves a bar as bare as it was. */
const BEHIND: readonly Role[] = ['texture', 'effect']

/** What somebody does in a bar, by its number. Two who do the same have the same word for it. */
type Doing = readonly [bar: number, what: string]
/** What a shaker does, and so do hats beside it. */
const MOVING = 'moves'

/** What a part is to whoever counts who joins. */
interface Kind {
  readonly isDrum: boolean
  readonly isRecorded: boolean
  /** Whether it is the beat, or lies behind everything. */
  readonly isBehind: boolean
}

/** What is worth a look in how much lies over the drums and the chords of a piece, and with it the `hole` that was measured between their strokes. */
export function bareIn(
  parts: readonly PlayedPart[],
  timeline: Timeline,
  hole?: Hole,
): Found<Remark>[] {
  const chords = chordsIn(parts, timeline)
  const bars = rhythmIn(chords, machineIn(parts, timeline), timeline)
  if (bars.size < BARS) return []
  const strokes = chords.flatMap((part) => struckBy([part], timeline))
  const others = parts.filter((played) => !chords.includes(played))
  const doings = new Map<number, Set<string>>()
  for (const [bar, what] of [...strokes, ...others.flatMap((each) => doneBy(each, timeline))]) {
    doings.set(bar, (doings.get(bar) ?? new Set()).add(what))
  }
  const held = new Set(others.flatMap((each) => heldBy(each, timeline)))
  const isHeld = (bar: number): boolean => held.has(bar)
  const isMoved = (bar: number): boolean => doings.get(bar)?.has(MOVING) ?? false
  // Whoever strikes with the chords makes them thicker, and joins nobody. Chords that move leave nothing open.
  const isOpen = (bar: number): boolean => (doings.get(bar)?.size ?? 0) <= 1 + FEW
  const full = new Set(movingIn(strokes).map(([bar]) => bar))
  const isBare = (bar: number): boolean =>
    isOpen(bar) && !full.has(bar) && !(isHeld(bar) && isMoved(bar))
  const bare = [...bars].filter(isBare)
  if (bare.length <= MOST * bars.size) return []
  const isMissing = (isThere: (bar: number) => boolean): boolean =>
    bare.filter(isThere).length <= MOST * bare.length
  const who = listed([
    ...(!hole && isMissing(isHeld) ? ['a chord that is held'] : []),
    ...(isMissing(isMoved) ? ['a shaker in sixteenths'] : []),
    'a voice that answers where they rest',
  ])
  const cure = hole ? `${hole.fill}, and add ${who}` : `${who} fill it`
  const names = chords.map(({ part }) => part.name)
  const basses = others.filter(({ part }) => groupOf(part.role) === 'bass')
  const low = new Set(basses.flatMap((each) => barsWith(each, timeline)))
  const rest = isMissing((bar) => low.has(bar)) ? ' and the beat' : ', the bass and the beat'
  const theirs = `the chords of ${listedShort(names.map(quoted))}${rest}`
  const some = hole && hole.bars < bars.size ? `, and so in ${hole.bars} of those bars` : ''
  const lies = hole
    ? `between their strokes ${hole.falls}${some}`
    : 'little lies between their strokes'
  const said = `over drums that go round, no more than two others join ${theirs} in ${bare.length} of ${bars.size} bars, and ${lies}: unless it is meant to be bare, ${cure}, and "duck" keeps what is added under the chords`
  return [{ its: { code: 'bare', said, parts: names }, where: [] }]
}

/** What a part does beside the beat and the bass, which are there already. */
function doneBy(played: PlayedPart, timeline: Timeline): Doing[] {
  const { part, notes } = played
  const { isDrum, isRecorded, isBehind } = kindOf(played)
  if (isBehind) return []
  // How much is played in a recording is not known.
  if (isRecorded) return barsWith(played, timeline).map((bar) => [bar, isDrum ? MOVING : part.name])
  if (isDrum) return onDrums(played, timeline)
  const strokes = struckBy([played], timeline)
  if (groupOf(part.role) === 'bass') return movingIn(strokes)
  const struck = new Set(strokes.map(([bar]) => bar))
  const still = notes.flatMap((note) =>
    barsAfter(note, timeline).map((bar): Doing => [bar, `still ${note.beat}`]),
  )
  return [...strokes, ...movingIn(strokes), ...still.filter(([bar]) => !struck.has(bar))]
}

/** The bars in which a part holds a tone, or may: nobody knows of a recording. */
function heldBy(played: PlayedPart, timeline: Timeline): number[] {
  const { isDrum, isRecorded, isBehind } = kindOf(played)
  if (isDrum || isBehind || groupOf(played.part.role) === 'bass') return []
  if (isRecorded) return barsWith(played, timeline)
  const long = played.notes.filter((note) => endOf(note, timeline) - note.beat >= HELD)
  return long.flatMap((note) => [timeline.barAt(note.beat).bar, ...barsAfter(note, timeline)])
}

/** What a part is to whoever counts who joins. A recording of drums lies beside the beat, or is it. */
function kindOf({ part: { role, sound }, notes, held }: PlayedPart): Kind {
  const isDrum = sound.drums !== undefined || groupOf(role) === 'drums'
  const isRecorded = held.length > 0 || notes.some(isPiece)
  const isBeat = isDrum && isRecorded && !BESIDE.includes(role)
  return { isDrum, isRecorded, isBehind: isBeat || (!isDrum && BEHIND.includes(role)) }
}

/** What is done on drums: whatever moves all through a bar, and what a hand plays beside the beat. */
function onDrums({ part, notes }: PlayedPart, timeline: Timeline): Doing[] {
  const drums = part.sound.drums
    ? Object.entries(part.sound.drums).map(([name, drum]) => ({
        role: roleOfDrum(name),
        notes: notes.filter(({ note }) => note === drum),
      }))
    : [{ role: part.role, notes }]
  const moving = drums.map((drum) => movingIn(struckBy([drum], timeline)))
  const hand = drums.filter(({ role }, at) => role === 'percussion' && moving[at].length === 0)
  return [...moving.flat(), ...struckBy(hand, timeline)]
}

/** The later bars that a note still sounds in. */
function barsAfter(note: PlayedNote, timeline: Timeline): number[] {
  const from = timeline.barAt(note.beat).bar + 1
  const until = timeline.barAt(endOf(note, timeline) - STILL).bar
  return Array.from({ length: Math.max(0, until - from + 1) }, (_, bar) => from + bar)
}

/** The beat that a note is held until as it is written. A hand lets go of it sooner before a rest. */
const endOf = (note: PlayedNote, timeline: Timeline): number =>
  timeline.beatAt(note.atSec + lasting(note))

const barsWith = (played: PlayedPart, timeline: Timeline): number[] => [
  ...barsPlayed(played, barsOf(timeline), timeline),
]

/** The bars that something is struck in, as rows of steps. */
const struckBy = (parts: readonly Notes[], timeline: Timeline): Doing[] =>
  struckIn(parts, timeline).map(({ bar, steps }) => [bar, steps])

const movingIn = (strokes: readonly Doing[]): Doing[] =>
  strokes.flatMap(([bar, row]): Doing[] => (isMoving(row) ? [[bar, MOVING]] : []))

const isMoving = (row: string): boolean => strokesIn(row) > MOVES * row.length
