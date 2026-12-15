// `performing` as a document writes it. A name alone is a hand played as far
// as a player plays it: `"performing": "piano"`. A map says how far each thing
// goes, from 0 to 2, where 1 is as far as was measured of a player. What is
// left out is what that hand does.

import { type FieldReader, inside } from '../../fields'
import { handOf } from './hands'
import { HANDS, type HandName, NOT_PERFORMED, type Performing } from './types'

/** The shares, each a number from none to twice what was measured. */
const SHARES = ['amount', 'lead', 'spread', 'voice', 'bend', 'close', 'length', 'contour'] as const

const FIELDS = ['hand', ...SHARES]

/** What each share is called in a sentence to whoever wrote it. */
const WHAT: Readonly<Record<(typeof SHARES)[number], string>> = {
  amount: 'how much of all of it at once',
  lead: 'how far the note that carries the line lies ahead of the rest',
  spread: 'how far the notes of one chord lie apart',
  voice: 'how far the line that carries it stands over what is under it',
  bend: 'how far a phrase bends in time',
  close: 'how far the piece slows at its end',
  length: 'how far a note is held over the next or let go before it',
  contour: 'how far a note high in the keyboard is struck over a low one',
}

/**
 * `"piano"`, or `{hand, amount, lead, spread, voice, bend, close, length,
 * contour}`, each as `base` has it where it is left out. Nothing at all leaves
 * the notes exactly as they are written.
 */
export function readPerforming(
  value: unknown,
  path: string,
  reader: FieldReader,
  base: Performing = NOT_PERFORMED,
): Performing {
  if (value === undefined) return base
  if (typeof value === 'string' || typeof value === 'boolean') {
    if (value === false) return { ...handOf(base.hand), amount: 0 }
    if (value === true) return handOf(base.hand)
    const hand = reader.word(value, path, 'a hand that plays it', HANDS)
    return hand === undefined ? base : handOf(hand)
  }
  const map = reader.map(value, path, 'how it is performed')
  if (!map) return base
  reader.only(map, path, FIELDS)
  const named = reader.word(map.hand, inside(path, 'hand'), 'a hand that plays it', HANDS)
  const hand: HandName = named ?? base.hand
  // A hand that is named brings all of its own numbers with it, and the map changes those.
  const from = named === undefined ? base : handOf(hand)
  const read = (share: (typeof SHARES)[number]): number =>
    reader.number(map[share], inside(path, share), {
      ...{ what: WHAT[share], least: 0, most: 2, bring: true },
    }) ?? from[share]
  return {
    ...{ hand, amount: read('amount'), lead: read('lead'), spread: read('spread') },
    ...{ voice: read('voice'), bend: read('bend'), close: read('close') },
    ...{ length: read('length'), contour: read('contour') },
  }
}
