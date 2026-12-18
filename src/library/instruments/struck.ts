// How the notes of an instrument end that is made here, as far as its name says
// so or what its recordings are called. Whoever plays it goes by that. What is
// struck or plucked was never held: what was cut while it sounded rings on from
// there. What a bow or a breath keeps going ends where that ends.

import { familyOf } from '../formats/family'
import { isKnownHeld } from '../lasts'
import { type HeardIn, playable } from '../playable'
import { type LibrarySound } from '../types'
import { type MeasuredKey } from './even'
import { spread } from './own'

/** What is known of how the notes of an instrument end. Of one that is neither, only its recordings can tell. */
export interface Ending {
  /** Whether nobody can have held its notes. What was cut rings on then, however loud it still was. */
  readonly isStruck?: boolean
  /** Whether a bow or a breath kept them going, so that each is over where it was let go. */
  readonly isHeld?: boolean
  /** Whether it is one of those by what it is called, also where its recordings are too short for it to be played so. */
  readonly goesOn?: boolean
}

/** What is known of an instrument with these keys, under this name. */
export function endingOf(
  name: string,
  keys: readonly Pick<MeasuredKey, 'key' | 'takes'>[],
  soundOf: (id: string) => LibrarySound | undefined,
): Ending {
  const own = keys.map(({ key, takes }) => ({ key, takes: takes.map(({ take }) => take) }))
  const zones = spread(own).flatMap(({ key, low, high, takes }) =>
    takes.map(({ sound }) => ({ sound, rootNote: key, lowNote: low, highNote: high })),
  )
  const ids = [...new Set(zones.map(({ sound }) => sound))]
  const sounds = ids.flatMap((id) => soundOf(id) ?? [])
  const family = familyOf({ name, made: 'sfz', zones, folder: '', sounds })
  const heardIn: HeardIn = (id) => soundOf(id)?.heard
  const { ends, dies } = playable({ zones, family }, heardIn)
  return {
    isStruck: dies !== undefined,
    isHeld: ends === 'held',
    goesOn: isKnownHeld({ zones, family }, heardIn),
  }
}
