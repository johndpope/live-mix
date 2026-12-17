// Faults in how the parts of a piece stand to each other: how loud one is,
// what else is down where the bass is, and whether it comes in time.

import { type JsonObject } from '../../core/json'
import { pitchName } from '../music'
import { MOST_PARTS } from '../piece/parts'
import { OFF } from '../piece/plays'
import { groupOf, placeOf, type Role } from '../piece/roles'
import { type PartReport } from '../report'
import { partIn } from '../report/document'
import { mapIn } from '../report/heard'
import { amount, quoted } from '../say'
import { freeName, isPerformed, isPlayed, numberIn, sectionsOf } from './document'
import { type Fault, type FinishedPiece, firstFrom } from './types'

/** How far a part can be turned, in dB from where its role puts it. */
const LEVELS = [-40, 12] as const
/** How late a part can be, in milliseconds. */
const LATEST = 60

/** The parts of a piece that can be heard, where there is another beside them. */
function heardParts({ report: { piece } }: FinishedPiece): readonly PartReport[] {
  const heard = (piece?.parts ?? []).filter(({ loudness }) => loudness !== null)
  return heard.length > 1 ? heard : []
}

/** A part set `by` dB louder than its document has it. Nothing where it cannot be. */
function turned(document: JsonObject, name: string, by: number): JsonObject | undefined {
  const level = (numberIn(partIn(document, name), 'level') ?? 0) + by
  const [least, most] = LEVELS
  return level < least || level > most ? undefined : { parts: { [name]: { level } } }
}

export const turnedDown: Fault = {
  name: 'turned_down',
  said: 'a part turned down',
  of: 'place',
  unit: 'dB',
  strengths: [6, 12, 18, 24],
  raises: ['hidden_part', 'silent_part'],
  plant: (piece, strength, pick) =>
    firstFrom(heardParts(piece), pick, ({ name }) => {
      const change = turned(piece.document, name, -strength)
      return change && { change, said: `${quoted(name)} is turned down ${amount(strength)} dB` }
    }),
}

export const turnedUp: Fault = {
  name: 'turned_up',
  said: 'a part turned up over the others',
  of: 'place',
  unit: 'dB',
  strengths: [3, 6, 9, 12],
  // It covers another part, or is as strong as the bass down there.
  raises: ['hidden_part', 'crowded_low_end'],
  plant: (piece, strength, pick) =>
    firstFrom(heardParts(piece), pick, ({ name }) => {
      const change = turned(piece.document, name, strength)
      return change && { change, said: `${quoted(name)} is turned up ${amount(strength)} dB` }
    }),
}

export const silenced: Fault = {
  name: 'silenced',
  said: 'a part turned far down',
  // Whoever does not know the piece cannot tell that a part of it is missing.
  of: 'whole',
  unit: 'dB',
  strengths: [28, 32, 36, 40],
  raises: ['hidden_part', 'silent_part'],
  plant: (piece, strength, pick) =>
    firstFrom(heardParts(piece), pick, ({ name }) => {
      const change = turned(piece.document, name, -strength)
      return (
        change && {
          change,
          said: `${quoted(name)} is turned far down, by ${amount(strength)} dB`,
        }
      )
    }),
}

/** What the second bass is in the mix: the first of these that is nothing else there, so that no other part gives way to it. */
const STANDS_AS: readonly Role[] = ['pad', 'chords', 'pluck', 'bell', 'lead', 'voice', 'effect']

export const secondBass: Fault = {
  name: 'second_bass',
  said: 'a second part that plays as low as the bass',
  of: 'place',
  unit: 'dB beside the bass',
  strengths: [-12, -6, 0, 6],
  raises: ['crowded_low_end'],
  plant: (piece, strength, pick) => {
    const { document } = piece
    const parts = heardParts(piece)
    const role = STANDS_AS.find((each) =>
      parts.every((part) => groupOf(part.role) !== groupOf(each)),
    )
    const lowest = parts.filter((part) => part.role === 'bass')
    const basses = lowest.length > 0 ? lowest : parts.filter((part) => part.role === 'drone')
    const isFull = Object.keys(mapIn(document, 'parts')).length >= MOST_PARTS
    // Where somebody gives and takes, it goes with them: every bar stays where it was.
    const goingAlong: JsonObject = isPerformed(document)
      ? { performing: { bend: 0, close: 0 } }
      : {}
    if (role === undefined || isFull) return undefined
    return firstFrom(basses, pick, (bass) => {
      const level = placeOf(bass.role) + bass.level - placeOf(role) + strength
      const name = freeName(document, 'second bass')
      const plays = sectionsOf(piece).map((section) => {
        const { chords, key } = section
        const root = key && key.root + (key.root < 8 ? 36 : 24)
        const line: JsonObject | string = chords.some(({ chord }) => chord !== null)
          ? { follow: 'bass' }
          : root === undefined
            ? OFF
            : { hold: pitchName(root) }
        return [section.name, isPlayed(section, bass.name) ? line : OFF] as const
      })
      const [least, most] = LEVELS
      if (level < least || level > most || plays.every(([, line]) => line === OFF)) return undefined
      return {
        change: {
          parts: { [name]: { sound: 'organ', role, level, ...goingAlong } },
          sections: Object.fromEntries(
            plays.map(([section, line]) => [section, { play: { [name]: line } }]),
          ),
        },
        said: `a second part plays as low as ${quoted(bass.name)}, ${beside(strength)}`,
      }
    })
  },
}

/** How loud one is beside another, in words. */
const beside = (db: number): string =>
  db === 0 ? 'as loud as that' : `${amount(Math.abs(db))} dB ${db > 0 ? 'over' : 'under'} it`

export const late: Fault = {
  name: 'late',
  said: 'a part that comes late',
  of: 'place',
  unit: 'ms',
  strengths: [15, 30, 45, 60],
  raises: [],
  plant: (piece, strength, pick) => {
    const { document } = piece
    const struck = heardParts(piece).filter(({ notes, pieces = 0 }) => notes + pieces > 0)
    // Drums carry the time, so one that they are late in is heard before any other.
    const isDrum = ({ role }: PartReport): boolean => groupOf(role) === groupOf('drums')
    const drumsFirst = [...struck.filter(isDrum), ...struck.filter((part) => !isDrum(part))]
    return firstFrom(drumsFirst, pick, ({ name }) => {
      const own = numberIn(mapIn(partIn(document, name), 'feel'), 'late')
      const by = (own ?? numberIn(mapIn(document, 'feel'), 'late') ?? 0) + strength
      if (by > LATEST) return undefined
      return {
        change: { parts: { [name]: { feel: { late: by } } } },
        said: `${quoted(name)} comes ${amount(strength)} ms late`,
      }
    })
  },
}
