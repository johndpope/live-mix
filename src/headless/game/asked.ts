// What a script asks for of a bank, and with it what that brings along: the beds
// of an ambience, and the sounds that happen in it. A rehearsal makes these and
// nothing else. A bank can hold an hour of music, and a script is often about
// one door.

import { type GameBank } from '../../game/types'
import { inside } from '../fields'
import { type Call } from './script'
import { type Thing, type ThingKind } from './thing'

/** The lists of a bank that something is asked for from, in the order they are told in. */
const LISTS = ['sounds', 'music', 'stings', 'ambience', 'rooms', 'lines', 'dials'] as const
type List = (typeof LISTS)[number]

/** The names of each list that are asked for. */
export type Asked = Readonly<Record<List, ReadonlySet<string>>>

/** Which list a call names something of. The others name nothing of a bank. */
const LIST_OF: Partial<Readonly<Record<Call['what'], List>>> = {
  ...{ play: 'sounds', hold: 'sounds', sting: 'stings', say: 'lines' },
  ...{ music: 'music', ambience: 'ambience', room: 'rooms', dial: 'dials' },
}

/** Which list each kind of thing stands in, under the first of its names. */
const HOLDS: Readonly<Record<ThingKind, List>> = {
  ...{ sound: 'sounds', bed: 'ambience', sting: 'stings', line: 'lines', music: 'music' },
}

export function askedIn(calls: readonly Call[], { ambience = {} }: GameBank): Asked {
  const names = (list: List): Set<string> =>
    new Set(calls.flatMap(({ what, name }) => (LIST_OF[what] === list && name ? [name] : [])))
  const asked = Object.fromEntries(LISTS.map((list) => [list, names(list)])) as Record<
    List,
    Set<string>
  >
  for (const name of asked.ambience) {
    for (const sound of Object.keys(ambience[name].now_and_then ?? {})) asked.sounds.add(sound)
  }
  return asked
}

/** Whether a thing is heard in it. */
export const isAsked = (asked: Asked, { kind, names: [name] }: Thing): boolean =>
  asked[HOLDS[kind]].has(name)

/** The places of all that is asked for. */
export const placesIn = (asked: Asked): string[] =>
  LISTS.flatMap((list) => [...asked[list]].map((name) => inside(list, name)))

/** The places of all that is not. */
export const unaskedIn = (asked: Asked, bank: GameBank): string[] =>
  LISTS.flatMap((list) =>
    Object.keys(bank[list] ?? {}).flatMap((name) =>
      asked[list].has(name) ? [] : [inside(list, name)],
    ),
  )
