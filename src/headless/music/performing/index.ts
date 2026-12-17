// How a part is performed: when each of its notes is really struck, how long
// it is held and how hard, and how the beat of the whole piece gives and takes.
// What is written is made into notes first. They come through here before
// anything else is made of them, so phrases, bows and what rings on all follow
// the time that is given to a note here.
//
// Written notes are exact and no player is. What is put back here is what was
// measured of players, and not a draw of chance: a seeded stray in time is
// noise, and noise is heard as sloppy playing. Everything here happens for a
// reason that can be named, and a reason is heard as playing.

import { momentOf } from '../feel'
import { handed } from './hands'
import { lengths, type Next, struck } from './timing'
import { touched } from './touch'
import { type PieceAt, type PlayerAt, type StruckAt } from './types'
import { carrierOf, type Stroke, strokesOf } from './voices'

export { type InLine, lasting, meanNear } from './around'
export { type Bend, bendTempo, factorAt, type Playing } from './bend'
export { asItRings, byHand, handed, handFor, handNamed, handOf } from './hands'
export { type Counted, countedFrom } from './onward'
export { readPerforming } from './read'
export {
  HANDS,
  type HandName,
  type Performing,
  type PieceAt,
  type PlayerAt,
  type SectionAt,
  type StruckAt,
} from './types'
export { carrierOf, carrying, type Carrier, type Stroke, strokesOf } from './voices'

const NEAR = 1e-6

/**
 * The notes of one part as they are performed: as many as were given, each in
 * the place of its own and on the same beat. Its time, its length and how hard
 * it is struck may be others. Nothing at all is done where the document asked
 * for nothing.
 *
 * Each section is performed on its own, so no phrase runs over the end of one.
 * How hard its line is struck alone goes on over that, where the line does. A
 * pickup is performed with the section it leads into. So it is played alike each
 * time that comes, and what it is written over is played as it is without one.
 */
export function performNotes<N extends StruckAt>(
  notes: readonly N[],
  context: PieceAt & PlayerAt,
): readonly N[] {
  const performing = handed(context)
  if (!performing || performing.amount <= 0 || notes.length === 0) return notes
  const [carrier, { beatAt, shape = 0, sections, loop }] = [carrierOf(context), context]
  const { chordSec, joins, pedals } = context
  const round = loop ? roundOf(context) : undefined
  // Each note is marked with where it was given, since every step here answers with new notes.
  const marked = notes.map((note, place) => {
    const held = note.held ?? note.beats ?? beatAt(note.atSec + note.durSec) - beatAt(note.atSec)
    return { ...note, place, held, ...placeOf(note, context, round) }
  })
  const all = sections.map((section, n) => ({
    section,
    strokes: strokesOf(
      marked.filter((note) => note.playedIn === n),
      carrier,
    ),
  }))
  const next = nextOf(
    all.flatMap(({ strokes }) => strokes),
    round,
  )
  const played = [...notes]
  touched(all, performing, { beatAt, shape, carrier, round: round?.beats }).forEach(
    (strokes, n) => {
      const how = { next, ends: !loop && n === sections.length - 1, joins, pedals }
      const timed = struck(strokes, performing, { next, chordSec })
      for (const stroke of lengths(timed, performing, how)) {
        for (const { place, laterSec, atSec, durSec, gain } of stroke.notes) {
          played[place] = { ...played[place], atSec: atSec - laterSec, durSec, gain }
        }
      }
    },
  )
  return played
}

/** How long a piece takes that goes round. */
interface Round {
  readonly beats: number
  readonly seconds: number
}

function roundOf({ sections, secondsAt }: PieceAt): Round {
  const beats = sections.reduce((sum, section) => sum + section.beats, 0)
  return { beats, seconds: secondsAt(beats) }
}

/** Where a note is performed: in which of the sections, on which beat and at which second. */
interface Placed {
  readonly playedIn: number
  readonly beat: number
  readonly atSec: number
  /** How much later that second is than the one it was given. */
  readonly laterSec: number
}

/**
 * Where a note is performed. It is played in the section its beat lies in, and
 * a pickup in the one after that. What comes before the first of them belongs to
 * it. In a piece that goes round, the pickup of the first is written at the end,
 * and is played before its start. And a hand that is late at the end is over it,
 * where the clock begins anew: it is counted from the beat it plays.
 */
function placeOf(
  { beat, atSec, pickup }: StruckAt,
  { sections, secondsAt }: PieceAt,
  round: Round | undefined,
): Placed {
  const inside = sections.findIndex((section) => beat < section.beat + section.beats - NEAR)
  const leads = pickup && inside >= 0 && beat >= sections[inside].beat - NEAR
  const playedIn = leads ? inside + 1 : inside
  if (!round) return { playedIn, beat, atSec, laterSec: 0 }
  const isBefore = playedIn === sections.length
  const laps = Math.round((secondsAt(beat) - atSec) / round.seconds) - (isBefore ? 1 : 0)
  const laterSec = laps * round.seconds
  return {
    ...{ playedIn: isBefore ? 0 : playedIn, beat: isBefore ? beat - round.beats : beat },
    ...{ atSec: atSec + laterSec, laterSec },
  }
}

/** Nothing comes after it. */
const NEVER: Next = { beat: Infinity, atSec: Infinity }

/**
 * What a part strikes next after a beat of the piece, in the order of time and
 * in whichever section that is. In a piece that goes round, its first stroke
 * comes after its last one, a round later.
 */
function nextOf(strokes: readonly Stroke[], round: Round | undefined): (beat: number) => Next {
  const moments = new Map<number, Next>()
  for (const lap of round ? [-1, 0, 1] : [0]) {
    for (const { beat: own, notes } of strokes) {
      const beat = own + lap * (round?.beats ?? 0)
      const first = Math.min(...notes.map(({ atSec }) => atSec)) + lap * (round?.seconds ?? 0)
      const { atSec } = moments.get(momentOf(beat)) ?? NEVER
      moments.set(momentOf(beat), { beat, atSec: Math.min(atSec, first) })
    }
  }
  const inOrder = [...moments].sort(([a], [b]) => a - b)
  const after = new Map(inOrder.map(([moment], n) => [moment, inOrder[n + 1]?.[1] ?? NEVER]))
  return (beat) => after.get(momentOf(beat)) ?? NEVER
}
