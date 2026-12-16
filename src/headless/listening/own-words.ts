// A section can be called "A", "I" or "2", and each of these is a word of its own as well: "a lot of it",
// "I lose it", "2 dB". What stands beside it in a text tells which of the two it is there.

const UNITS = [
  ...['dB', 'LU', 'LUFS', 'percent', 'Hz', 'kHz', 'ms', 's', 'sec', 'second', 'min', 'minute'],
  ...['bar', 'beat', 'note', 'step', 'semitone', 'cent', 'octave', 'time', 'place', 'spot'],
  ...['instrument', 'voice', 'version'],
]
const UNIT = `(?:${UNITS.join('|')})s?\\b`
/** What joins two figures that are counted together: "2 to 3 dB", "2,5 dB", "bars 1, 2 and 3". */
const TO = '\\s*(?:[-–/,]|to|or|and)\\s*'

/** Behind a figure that counts: "2 dB", "2 more bars", "2-bar", "2%". In "part 1 bar 2" the first one counts nothing. */
const COUNTS = new RegExp(
  `^(?:[.:]\\p{N}|(?:${TO}\\p{N}+)*(?:\\s*%|(?:\\s+(?:more|full|whole))?[\\s-]+(?:${UNIT}|(?:part|section)s\\b)(?!\\s+\\p{N})))`,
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
  // A capital "A" inside a sentence is the name, whatever stands behind it.
  const isInside = /[\p{L}\p{N}]\s+$/u.test(before)
  return /^a$/i.test(word) && ARTICLE.test(behind) && !(word === 'A' && isInside)
}
