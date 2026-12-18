// Which drums of a piece are a machine: a beat that plays its bars again and
// again. Each drum counts by itself, since they can come in one after the
// other. Hats, a shaker and a drum under a hand are played beside a beat. They
// can be another each time over the same kick and the same clap, and where
// there is nothing else there is no beat. A beat that somebody recorded has no
// drums to look at, so it goes by how often each of its bars comes.

import { readWords } from '../../library/names'
import { loopIn } from '../piece/format'
import { type PlayedPart } from '../piece/perform'
import { FAMILY_ROLES, groupOf, type Role } from '../piece/roles'
import { type Timeline } from '../piece/timeline'
import { figureOf, isTheSame, type Notes, strokesIn, struckIn } from './figure'
import { barsOf } from './moments'
import { barsPlayed, countNotes, isPiece } from './notes'

/**
 * Drums are a machine when so much of the beat is played by those that go
 * round, each drum by itself and counted by its bars. In the grooves this was
 * set by that is 99 % of it and more, and in a beat under a story 54 %.
 */
const MACHINE = 0.9
/** What is played beside a beat, and is none by itself. */
export const BESIDE: readonly Role[] = ['hats', 'percussion']
/** One drum whose strokes lie so many beats apart is a heart. A beat has another drum, or strikes more often. */
const HEART = 2
/** What comes twice has come back once, and goes round from the next time on. */
export const ROUNDS = 3

/** A drum of the beat. */
interface Drum {
  /** The bars it plays in, by their numbers. */
  readonly bars: readonly number[]
  /** How many beats of those there are for each of its strokes. */
  readonly apart: number
  readonly isRound: boolean
}

const KEPT = new WeakMap<readonly PlayedPart[], ReadonlySet<number>>()

/** The bars in which drums go round, by their numbers. None where they are no machine. They are asked for by several, and found once. */
export function machineIn(parts: readonly PlayedPart[], timeline: Timeline): ReadonlySet<number> {
  const bars = KEPT.get(parts) ?? foundIn(parts, timeline)
  KEPT.set(parts, bars)
  return bars
}

function foundIn(parts: readonly PlayedPart[], timeline: Timeline): ReadonlySet<number> {
  const beat = parts.flatMap((part) => beatIn(part, timeline))
  const round = beat.filter(({ isRound }) => isRound)
  const [all, theirs] = [beat, round].map((drums) => drums.flatMap(({ bars }) => bars))
  const isHeart = round.length === 1 && round[0].apart >= HEART
  return new Set(isHeart || theirs.length < MACHINE * all.length ? [] : theirs)
}

/** The drums of the beat in a part: some of a kit's, the one that it is, or a recording of all of them. */
function beatIn(played: PlayedPart, timeline: Timeline): Drum[] {
  const { part, notes, held } = played
  if (part.sound.drums !== undefined) {
    return Object.entries(part.sound.drums)
      .filter(([name]) => !BESIDE.includes(roleOfDrum(name)))
      .map(([, drum]) => struck({ notes: notes.filter(({ note }) => note === drum) }, timeline))
  }
  if (groupOf(part.role) !== 'drums' || BESIDE.includes(part.role)) return []
  const isRecorded = held.length > 0 || notes.some(isPiece)
  return [isRecorded ? recorded(played, timeline) : struck(played, timeline)]
}

/** What a drum of a kit is beside the others. One with a name that nobody knows can be any. */
export const roleOfDrum = (drum: string): Role =>
  FAMILY_ROLES[readWords(drum).families.at(0)?.family ?? 'unknown']

/** A drum that is struck. */
function struck(drum: Notes, timeline: Timeline): Drum {
  const rows = struckIn([drum], timeline)
  const strokes = rows.reduce((sum, { steps }) => sum + strokesIn(steps), 0)
  const figure = figureOf([drum], timeline)
  return {
    bars: rows.map(({ bar }) => bar),
    apart: (rows.length * beatsInBar(timeline)) / strokes,
    isRound: figure !== undefined && isTheSame(figure),
  }
}

/** What is played of a recording, as one drum. How many bars of it there are to come again is known of a loop that is held, where its beats are, and counted where it is cut into pieces. */
function recorded(played: PlayedPart, timeline: Timeline): Drum {
  const bars = [...barsPlayed(played, barsOf(timeline), timeline)]
  const loop = loopIn(played.part.sound)
  const different =
    played.held.length > 0
      ? (loop?.beats ?? Infinity) / beatsInBar(timeline)
      : countNotes(played, timeline, undefined).different
  return { bars, apart: 0, isRound: bars.length >= ROUNDS * different }
}

/** How many beats a bar of the piece has, as it begins. */
const beatsInBar = ({ places }: Timeline): number => places[0].section.beatsPerBar
