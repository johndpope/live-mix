// `performing` as a document writes it. A name alone is a hand played as far
// as a player plays it: `"performing": "piano"`. A map says how far each thing
// goes, from 0 to 2, where 1 is as far as was measured of a player. What is
// left out is what that hand does.

import { type FieldReader, inside } from '../../fields'
import { HANDS, type Performing } from './types'

/** Everything as far as the hand that plays it goes, which is what `true` asks for. */
const FULLY: Performing = {
  ...{ amount: 1, lead: 1, spread: 1, voice: 1, bend: 1, close: 1, length: 1, contour: 1 },
  depth: 1,
}

/** The shares, each a number from none to twice what was measured. */
const SHARES = [
  'amount',
  'lead',
  'spread',
  'voice',
  'bend',
  'close',
  'length',
  'contour',
  'depth',
] as const

const FIELDS = ['hand', 'solo', ...SHARES]

/** What each share is called in a sentence to whoever wrote it. */
const WHAT: Readonly<Record<(typeof SHARES)[number], string>> = {
  amount: 'how much of all of it at once',
  lead: 'how far the note that carries the line lies ahead of the rest',
  spread: 'how far the notes of one chord lie apart',
  voice: 'how far the line that carries it stands over what is under it',
  bend: 'how far a phrase bends in time',
  close: 'how far the piece slows at its end',
  length: 'how far a note is held over the next or let go before it',
  contour: 'how much harder its line is struck as it goes up',
  depth: 'how much louder a note is for how much harder it is struck',
}

/** What says what a share under none was meant to, where something does. */
const UNDER: Partial<Record<(typeof SHARES)[number], string>> = {
  length: 'Notes are made shorter where they are played: {"notes": "C4 E4", "hold": 0.5}',
}

/**
 * `"piano"`, or `{hand, solo, amount, lead, spread, voice, bend, close, length,
 * contour, depth}`, each as `base` has it where it is left out. `false` is no hand
 * at all: the notes are then played as the feel of their part has it.
 */
export function readPerforming(
  value: unknown,
  path: string,
  reader: FieldReader,
  base?: Performing,
): Performing | undefined {
  if (value === undefined) return base
  if (typeof value === 'string' || typeof value === 'boolean') {
    if (value === false) return undefined
    if (value === true) return base ?? FULLY
    const hand = reader.word(value, path, 'a hand that plays it', HANDS)
    return hand === undefined ? base : { ...(base ?? FULLY), hand }
  }
  const map = reader.map(value, path, 'how it is performed')
  if (!map) return base
  reader.only(map, path, FIELDS)
  const named = reader.word(map.hand, inside(path, 'hand'), 'a hand that plays it', HANDS)
  const hand = named ?? base?.hand
  const solo = reader.flag(map.solo, inside(path, 'solo')) ?? base?.solo
  const from = base ?? FULLY
  const read = (share: (typeof SHARES)[number]): number =>
    reader.number(map[share], inside(path, share), {
      ...{ what: WHAT[share], least: 0, most: 2, bring: true, under: UNDER[share] },
    }) ?? from[share]
  return {
    ...(hand === undefined ? {} : { hand }),
    ...(solo === undefined ? {} : { solo }),
    ...{ amount: read('amount'), lead: read('lead'), spread: read('spread') },
    ...{ voice: read('voice'), bend: read('bend'), close: read('close') },
    ...{ length: read('length'), contour: read('contour'), depth: read('depth') },
  }
}
