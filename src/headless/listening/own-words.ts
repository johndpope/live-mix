// A section can be called "A", "I" or "2", and each of these is a word of its own as well: "a lot of it",
// "I lose it", "2 dB". What stands beside it in a text tells which of the two it is there.

const MEASURES = [
  ...['dB', 'LU', 'LUFS', 'percent', 'Hz', 'kHz', 'ms', 's', 'sec', 'second', 'min', 'minute'],
  ...['semitone', 'cent', 'octave'],
]
const UNITS = [
  ...[...MEASURES, 'bar', 'beat', 'note', 'step', 'time', 'place', 'spot'],
  ...['instrument', 'voice', 'version'],
]
const [MEASURE, UNIT] = [MEASURES, UNITS].map((all) => `(?:${all.join('|')})s?\\b`)
/** What joins two figures that are counted together: "2 to 3 dB", "2,5 dB", "bars 1, 2 and 3". */
const TO = '\\s*(?:[-–/,]|to|or|and)\\s*'

/** Behind a figure that counts: "2 dB", "2 more bars", "2-bar", "2%". In "part 1 bar 2" the first one counts nothing. */
const COUNTS = new RegExp(
  `^(?:[.:]\\p{N}|(?:${TO}\\p{N}+)*(?:\\s*%|(?:\\s+(?:more|full|whole))?[\\s-]+(?:${UNIT}|(?:part|section)s\\b)(?!\\s+\\p{N})))`,
  'iu',
)
/**
 * The same behind a name that ends with it: "verse 2 dB too low", "lead 2 steps too high".
 * In "verse 2 and 3 dB too low" another one counts, and "lead 2 notes" can be those of lead 2.
 */
const COUNTS_THERE = new RegExp(
  `^(?:[.:]\\p{N}|(?:(?:[-–/,]|\\s+(?:to|or)\\s+)\\p{N}+)*(?:\\s*%|[\\s-]+(?:${MEASURE}|${UNIT}\\s+too\\b)))`,
  'iu',
)
/** Behind one that counts some of them: "2 of the notes", "1/2 of it", "2 out of 4". */
const OF = new RegExp(`^(?:${TO}\\p{N}+)*\\s+(?:out )?of\\b`, 'iu')
/** In front of a figure that counts: "bar 2", "bars 1 to 2", "1:30". */
const COUNTED = new RegExp(`(?:\\p{N}[.:]|\\b${UNIT}\\s+(?:\\p{N}+${TO})*)$`, 'iu')

/**
 * What stands behind a name, and behind neither "a" nor "I": "A and B", "after I
 * the bass is gone", "A still lacks bass". `butFor` is what only looks like it.
 */
const behindName = (butFor: string): string =>
  `(?:and|but|or|plus|to|the|it|with|without|section(?!\\s+of)|(?:(?:also|just|never|only|really|still)\\s+)?(?!${butFor})\\p{L}*[a-rtv-z]s(?:n['’]t)?)\\b`
/** Behind an article: "a lot of it". */
const ARTICLE = new RegExp(
  `^\\s+(?!${behindName('series')}|(?:in|at|on|(?:can|could|should|would|will|might|must|had|did)(?:n['’]t)?)\\b)[\\p{L}\\p{N}]`,
  'iu',
)
/** In front of a name and of no article: "the A part", "in section A". */
const NAMED = /\b(?:the|part|section)\s+$/i
/** Behind the one who speaks: "I lose it", "I'm", "I was". */
const SPEAKER = new RegExp(
  `^(?:['’](?!s\\b)|\\s+(?!${behindName('was|always|sometimes')}))[\\p{L}\\p{N}]`,
  'iu',
)
/** In front of a name: "the I part", "the end of I", "in part I". In "it comes in I lose it" it is none. */
const PLACE =
  /\b(?:the|(?:(?<!\b(?:com|cam|fad|kick|join)\p{L}*\s+)in|of|from)(?:\s+(?:part|section))?)\s+$/iu

/** How many letters are looked at on each side of a word. What is further off does not tell which of the two it is. */
const NEAR = 80

/** Whether a word that stands in a text from one place to another is one of its own there, whatever is called so. */
export function isOwnWord(text: string, from: number, to: number): boolean {
  const word = text.slice(from, to)
  const [before, behind] = [text.slice(Math.max(0, from - NEAR), from), text.slice(to, to + NEAR)]
  if (/^\p{N}+$/u.test(word)) {
    // Not in "part 2 of the song".
    const isSome = OF.test(behind) && !/\b(?:part|section)\s+$/i.test(before)
    return isSome || COUNTS.test(behind) || COUNTED.test(before)
  }
  if (/^i$/i.test(word)) return SPEAKER.test(behind) && !PLACE.test(before)
  // A capital "A" inside a sentence is the name, whatever stands behind it. Where every word begins with
  // a capital, that tells nothing.
  const front = /\s\p{Ll}/u.test(before + behind) ? /[\p{L}\p{N}]\s+$/u : NAMED
  return /^a$/i.test(word) && ARTICLE.test(behind) && !(word === 'A' && front.test(before))
}

/** The same of the last word of a name, where something else has that name without it. */
export function isOwnEnd(text: string, from: number, to: number): boolean {
  const isFigure = /^\p{N}+$/u.test(text.slice(from, to))
  return isFigure ? COUNTS_THERE.test(text.slice(to, to + NEAR)) : isOwnWord(text, from, to)
}
