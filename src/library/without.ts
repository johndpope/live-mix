// The other ways to say that there is to be none of something. "No strings" and "without
// strings" are read as they stand, in a name as well. A request says it in more words than
// those: "apart from strings", "zero hiss", "it can't have drums", "a noise-free pad".
// They are written out as "without" before the request is read, so that what is refused is
// told in one place and the same way for the sounds of a person and for those that ship.

import { isListed } from './same-words'
import { partsOf } from './spelled'
import { SOUND_FAMILIES } from './types'
import { characterOf, meaningOf, singular } from './words'

/** What leaves out all that is named after it. "None other than a piano" is a piano, and leaves nothing out. */
const LEAVES_OUT =
  /\b(?:apart from|(?<!\b(?:no|none|nothing)(?: \w+)? )(?:other|rather) than|instead of|except(?: for)?|excluding|free (?:of|from)|devoid of|lacking(?: in)?|nothing with|with zero|(?:can|could|should|must|may|does)(?:n['’]?t|['’]?t| ?not) have)\b/gi
/**
 * What says it of one word alone, which stands behind the one or before the other: "zero hiss",
 * "noise-free", "kickless". What is called "sub zero" or "ground zero" refuses nothing.
 */
const OF_ONE =
  /(?<![\p{L}-])(?:(?<!(?:sub|below|ground|absolute|year)[ -])zero (\p{L}{3,})|(\p{L}{3,})[- ]free(?! (?:of|from)\b)|(\p{L}{3,}(?:free|less)))(?![\p{L}-])/giu
/**
 * What a loop of drums has none of, before the word for all of those: a "no kick drum loop" is a drum
 * loop with no kick. Behind the end of a part it is what that refuses: "piano, no kick drum loop".
 */
const OF_LOOP =
  /(^\s*|[^.,;:!?\s]\s+)no[ -](\p{L}{3,})(?= drums? (?:loop|beat|break|groove)s?\b)/giu
/** These two words alone can be what something is called. */
const CAN_BE_NAME = /^\s*zero \p{L}+\s*$/iu
/** Where one part of a request ends. */
const PART = /[.,;:!?]/

/** Whether a word says something of a sound, so that there can be none of it. */
const isOfSound = (word: string): boolean => {
  const low = word.toLowerCase()
  const meaning = meaningOf(low)
  return meaning ? meaning.nothing !== true : isListed(low) || characterOf(low).length > 0
}

const isDrum = (word: string): boolean => {
  const family = meaningOf(word.toLowerCase())?.family
  return family !== undefined && SOUND_FAMILIES[family] === 'drums'
}

/**
 * A request in which all that is refused is said to be so by "without". `isCalledSo` tells
 * whether there is something that is called by a few words: a "Zero Kick" is not refused.
 */
export function refusalsIn(
  text: string,
  isCalledSo: (name: string) => boolean = () => false,
): string {
  if (CAN_BE_NAME.test(text) && isCalledSo(text)) return text
  const said = text
    .replace(LEAVES_OUT, 'without')
    .replace(OF_LOOP, (all: string, front: string, word: string) =>
      isDrum(word) ? `${front}zero ${word}` : all,
    )
  return said.replace(OF_ONE, '').length === said.length ? said : saidLast(said)
}

/** What a word says there is none of by its end: a kick by "kickless", and nothing by "fretless". */
function leftOutBy(joined = ''): string {
  const [none = ''] = partsOf(joined.toLowerCase()) ?? []
  return none.startsWith('no ') ? none.slice(3) : ''
}

/** Puts what is refused by one word of its own behind the rest: a "noise-free pad" is a pad without noise. */
function saidLast(text: string): string {
  const parts = text.split(new RegExp(`(${PART.source})`))
  return parts
    .map((part) => {
      const refused: string[] = []
      const rest = part.replace(
        OF_ONE,
        (all, behind?: string, before?: string, joined?: string) => {
          const what = behind ?? before ?? leftOutBy(joined)
          // "Zero gravity" and "royalty-free" say something else, and drums that are free cost nothing.
          const isPrice = before !== undefined && all.includes(' ') && singular(before) !== before
          if (isPrice || !isOfSound(what)) return all
          refused.push(what)
          return ''
        },
      )
      return refused.length === 0 ? part : `${rest} without ${refused.join(' and ')}`
    })
    .join('')
}
