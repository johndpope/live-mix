// What is wrong with a note is told once. It is found by what is heard and by
// what is written, and what was heard names the other tone, the place and the
// change that answers it. So whatever only reads the notes leaves out one that
// is told of already, and what that change answers besides.

import { type PlayedNote } from '../piece/perform'
import { type Stretch } from './moments'

/** A note of a part, by its stroke and its key. */
export interface NoteOfPart {
  readonly part: string
  readonly atSec: number
  readonly note: number
}

/** A note that something is told of, and when that is heard. */
export interface ToldNote extends NoteOfPart, Stretch {}

/** A part whose pedal the change of a problem has come up with the harmony: in one section, or in all of the piece. */
export interface ToldPedal {
  readonly part: string
  readonly section?: string
}

/** What is told of the tones of a piece, so that nothing else tells of it. */
export interface ToldOfTones {
  readonly notes: readonly ToldNote[]
  readonly pedals: readonly ToldPedal[]
  /** Notes that rub with what sounds beside them, and have a reason for it: one that leads to the next, or that a line bends. */
  readonly meant: readonly NoteOfPart[]
  /** Notes outside the key that are of a chord which is heard there, where none is written: nothing is wrong with them. */
  readonly borrowed: readonly NoteOfPart[]
  /** The parts that their piece tunes to other keys than the ones that are written, each with how many half steps higher it is heard. */
  readonly tuned: ReadonlyMap<string, number>
}

/** A note as it is played. */
type Played = Pick<PlayedNote, 'atSec' | 'note'>

/** Whether something is told of a note of a part: at any time, or of what is heard of it in a stretch. */
export type IsTold = (part: string, note: Played, during?: Stretch) => boolean

/** The same, to be asked by whoever else would tell of it. */
export interface Told {
  readonly isTold: IsTold
  /** Whether the pedal of a part is to come up with the harmony in a section. */
  readonly isLetUp: (part: string, section: string) => boolean
  /** Whether a note has a reason to rub where it is. */
  readonly isMeant: (part: string, note: Played) => boolean
  /** Whether a note outside the key is of a chord that is heard there. */
  readonly isBorrowed: (part: string, note: Played) => boolean
  /** How many half steps over what is written a part is heard, as its piece tunes it. */
  readonly tunedBy: TunedBy
}

export type TunedBy = (part: string) => number

/** What is played twice from one document lies this near to itself, in seconds. */
const SAME_SEC = 1e-3

export const isUntold: IsTold = () => false
export const UNTOLD: Told = {
  ...{ isTold: isUntold, isLetUp: () => false },
  ...{ isMeant: () => false, isBorrowed: () => false, tunedBy: () => 0 },
}

export function toldIn({ notes, pedals, meant, borrowed, tuned }: ToldOfTones): Told {
  const [told, withReason, ofChords] = [among(notes), among(meant), among(borrowed)]
  return {
    isTold: (part, note, during) =>
      told(part, note).some(
        ({ startSec, endSec }) => !during || (startSec < during.endSec && endSec > during.startSec),
      ),
    isLetUp: (name, its) =>
      pedals.some(({ part, section = its }) => part === name && section === its),
    isMeant: (part, note) => withReason(part, note).length > 0,
    isBorrowed: (part, note) => ofChords(part, note).length > 0,
    tunedBy: (part) => tuned.get(part) ?? 0,
  }
}

/** Finds a note of a part again among some. */
function among<Note extends NoteOfPart>(
  all: readonly Note[],
): (part: string, note: Played) => readonly Note[] {
  const byPart = new Map<string, Note[]>()
  for (const each of all) {
    const its = byPart.get(each.part) ?? []
    its.push(each)
    byPart.set(each.part, its)
  }
  return (part, { atSec, note }) =>
    (byPart.get(part) ?? []).filter(
      (each) => each.note === note && Math.abs(each.atSec - atSec) < SAME_SEC,
    )
}
