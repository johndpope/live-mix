// What the words at one place of a name say: the longest phrase of the table that
// begins there, or that the drum after them is not in the sound. "No kick",
// "kickless" and "without hats and claps" name what is missing, and would otherwise
// be read as what is there.

import { ALSO, LISTED, type Piece } from './name-pieces'
import { SOUND_FAMILIES } from './types'
import {
  longestFrom,
  meaningOf,
  meaningOfCode,
  meaningOfEnd,
  meaningOfKitCode,
  type WordMeaning,
} from './words'

// --- A phrase of the table -------------------------------------------------------------------

/** The words of some pieces of a name, in small letters. */
export const phraseOf = (all: readonly Piece[], from: number, to: number): string =>
  all
    .slice(from, to)
    .map(({ low }) => low)
    .join(' ')

interface Phrase {
  readonly meaning: WordMeaning
  /** The piece after its last. */
  readonly end: number
  /** Whether it is a code of two capitals, as drum machines label their drums. */
  readonly isCode: boolean
  /** Whether it is only a part of a longer word. */
  readonly isPart: boolean
}

/** Words of a sentence, before which a "top" is that of something: "Seen from the Cliff Top". */
const OF_PLACES = new Set('the of from on off over'.split(' '))

/**
 * Whether "top" is the name of what plays above the kick of a groove: beside a word
 * for drums, or at the end of a name, as those of the parts of a piece are. In "Top
 * Of The Lantern" it is a word as any other, and so it is where a sentence ends in it.
 */
const isPart = (all: readonly Piece[], at: number): boolean =>
  (!all.slice(0, at).some(({ low }) => OF_PLACES.has(low)) &&
    all.slice(at + 1).every(({ text, number, use: used }) => {
      return number !== null || used !== null || /^[A-G]$/.test(text)
    })) ||
  [all[at - 1], all[at + 1]].some((beside) => {
    const { family, group } = (beside && meaningOf(beside.low)) ?? {}
    return (family ? SOUND_FAMILIES[family] : group) === 'drums'
  })

/** What the phrase of the table that begins at a piece says, or the piece alone. */
export function phraseAt(all: readonly Piece[], at: number): Phrase | null {
  const { text, low } = all[at]
  let phrase = low
  let isListed = false
  for (let end = at + 1; end < Math.min(all.length, at + longestFrom(low)); end += 1) {
    phrase += ` ${all[end].low}`
    isListed ||= LISTED.test(all[end].gap)
    const meaning = meaningOf(phrase)
    // "Bass & Drums" are two things, and "Drum & Bass" is one style.
    if (meaning && !(isListed && meaning.family)) {
      return { meaning, end: end + 1, isCode: false, isPart: false }
    }
  }
  if (low === 'top' && !isPart(all, at)) return null
  const code = meaningOfCode(text)
  const own = code ?? meaningOf(low)
  const meaning = own ?? meaningOfEnd(low)
  return meaning
    ? { meaning, end: at + 1, isCode: code !== undefined, isPart: own === undefined }
    : null
}

/**
 * The drum that two letters stand for in the name of a sound of a kit: the open hat of
 * "808 oh 01". They are the last word of it, since the "oh" of "808 Oh My" is one.
 */
export function kitCodeAt(all: readonly Piece[], at: number): Phrase | null {
  const isLast = all.slice(at + 1).every(({ number }) => number !== null)
  const meaning = isLast ? meaningOfKitCode(all[at].low) : undefined
  return meaning ? { meaning, end: at + 1, isCode: true, isPart: false } : null
}

// --- What is refused ------------------------------------------------------------------------

// The last three are said so in German, Dutch and French.
const REFUSALS = new Set('no not without less minus neither ohne zonder sans'.split(' '))
/** What can stand between one of those and the word it refuses: "without much sub". */
const SMALL = new Set(
  'a an the any be have want too so very really quite that like as much many lot of'.split(' '),
)
/** And how much of it is refused: "no busy hats". */
const STRONG = new Set('big heavy loud hard strong busy'.split(' '))
/** After these it is only that much that is refused: "not too loud drums" are drums. */
const DEGREES = new Set('too so very really quite'.split(' '))
/** After these a "no" or a "less" is what somebody says, and what follows it is there: "Oh No Vocal", "Say Less". */
const SAYS = new Set('oh ohh say hell que no'.split(' '))
const SAID = new Set(['no', 'less'])
/** The same said behind the word: "kick-less", "kickless", "kickfree". */
const WITHOUT = new Set(['less', 'free'])
/** What can stand between two that are refused together: "no kick and snare", `No_Hat___Clap`. */
const TOGETHER = /[&+/:\u2044\u2215\uFF0F]|_{3}/
/** And what makes the next one refused whatever it is: "no kick or crackle". */
const OR = new Set(['or', 'nor'])

/** What a name says is not in the sound, and the piece after it. */
interface Refused {
  readonly words: readonly string[]
  readonly end: number
}

/** Whether a word names a sound, and is at least so particular. */
function isSound(low: string, least: number): boolean {
  const { family, group, weight = 1 } = meaningOf(low) ?? {}
  return (family ?? group) !== undefined && weight >= least
}

/** How particular a word is that is refused in one word with its "no": "breathless" and "noiseless" are words of their own. */
const JOINED = 0.8
/** And one that is refused along with another: the sub of "no kick and sub", but not the mood of "no drums and ambient guitar". */
const BESIDE = 0.45

/** The drum in the one word that "nokick", "kickless" and "kickfree" are. */
function refusedIn(low: string): string | undefined {
  const isBehind = low.endsWith('less') || low.endsWith('free')
  if (!isBehind && !low.startsWith('no')) return undefined
  const rest = isBehind ? low.slice(0, -4) : low.slice(2)
  return rest.length > 2 && isSound(rest, JOINED) ? rest : undefined
}

/** What plays above the kick of a groove, and so has none. */
const ABOVE = new Set(['tops', 'topper', 'toppers'])
/** Words that end so by themselves, and stand before a drum in titles. */
const ENDS_SO = new Set('techno latino casino volcano domino inferno'.split(' '))

/** The drum that is refused in a name of tops by the end of another word: the kick of "lampno kick" and of "lampnokick". */
function refusedAbove(all: readonly Piece[], at: number): string | undefined {
  const { low } = all[at]
  const inOne = low.includes('no') ? /^(.+no)(.{3,})$/.exec(low) : null
  const before = all[at - 1]?.low ?? ''
  if (!inOne && !before.endsWith('no')) return undefined
  const [, front, drum] = inOne ?? [low, before, low]
  const isRefused = inOne ? isSound(drum, JOINED) : meaningOf(low)?.family === 'kick'
  if (!isRefused || ENDS_SO.has(front) || meaningOf(front)) return undefined
  return all.some((piece) => ABOVE.has(piece.low)) ? drum : undefined
}

/** What is refused at a piece of a name: "Drum Loop No Kick", "Tops minus hats and claps", "nokick", "Kick-less Loop". */
export function refusedAt(all: readonly Piece[], at: number): Refused | null {
  const { low } = all[at]
  const joined = refusedIn(low) ?? refusedAbove(all, at)
  if (joined !== undefined) return { words: [joined], end: at + 1 }
  // "Kick-less Drum Loop" has drums, and `Loop-less-snare` puts that sign between all its words.
  const { gap, low: after } = all[at + 1] ?? {}
  const isBehind = WITHOUT.has(after ?? '') && gap === '-' && all[at + 2]?.gap !== '-'
  if (isBehind && isSound(low, JOINED)) return { words: [low], end: at + 2 }
  // "W-o" and "w/o" are how "without" is shortened.
  const isShort = low === 'w' && after === 'o' && /^[-/:]$/.test(gap ?? '')
  if (!isShort && !REFUSALS.has(low)) return null
  if (SAID.has(low) && SAYS.has(all[at - 1]?.low)) return null
  return refusedFrom(all, at + (isShort ? 2 : 1), low)
}

/** What the word at a piece is for, where it says what a sound is or whether that goes on. */
function thingAt(all: readonly Piece[], at: number): string | undefined {
  const { family, group, loop } = phraseAt(all, at)?.meaning ?? {}
  return family ?? group ?? (loop && 'loop')
}

/** Everything that is refused from the piece after one of those words on. */
function refusedFrom(all: readonly Piece[], from: number, refusal: string): Refused | null {
  const endOf = (at: number): number => phraseAt(all, at)?.end ?? at + 1
  // "No 5" is a number, and "no 808" is not. `Without You Vocal` is a vocal. The "one" of "not a one
  // shot" is part of what is refused.
  const canBe = (at: number): boolean =>
    (all[at]?.number === null || isSound(all[at]?.low ?? '', BESIDE)) &&
    !REFUSALS.has(all[at].low) &&
    !OR.has(all[at].low) &&
    !phraseAt(all, at)?.meaning.nothing
  // "Not a big kick, a small one" is a kick: a thing is refused where another is asked for.
  const isOneOfTwo = (at: number): boolean =>
    all.some((_, other) => ![undefined, thingAt(all, at)].includes(thingAt(all, other)))
  // The "busy" of "no busy hats" is, and not that of "less busy hats" or of "not busy, hats". What
  // comes after a "not" is as often said of it, as in "not loud enough".
  const isHowMuch = (at: number): boolean => {
    if (!STRONG.has(all[at]?.low) || refusal === 'less' || DEGREES.has(all[at - 1]?.low)) {
      return false
    }
    const next = at + 1
    if (endOf(at) > next || !canBe(next) || /[^ _-]/.test(all[next].gap)) return false
    if (isHowMuch(next)) return true
    return isOneOfTwo(next) && (refusal !== 'not' || phraseAt(all, next) !== null)
  }
  // "Without a kick or a snare" has neither, and "no kick and a snare" has a snare.
  const isLong = SMALL.has(all[from]?.low)
  const begin = (at: number): number =>
    isHowMuch(at) || (isLong && SMALL.has(all[at]?.low)) ? begin(at + 1) : at
  const isBeside = (at: number): boolean => isSound(all[at]?.low ?? '', BESIDE)
  // "No drums, bass or keys" is one list. "No drums, bass" is two wishes, and "no drums, bass and
  // keys" can be, but not after "without".
  const isNo = refusal === 'no' || refusal === 'not'
  const isInList = (at: number): boolean => {
    if (!all[at]?.gap.includes(',')) return false
    const joint = endOf(begin(at))
    return OR.has(all[joint]?.low) || (!isNo && ALSO.has(all[joint]?.low)) || isInList(joint)
  }
  const next = (end: number): number | undefined => {
    const joint = all[end]?.low
    const at = begin(OR.has(joint) || ALSO.has(joint) ? end + 1 : end)
    if (OR.has(joint)) return canBe(at) ? at : undefined
    const isJoined = ALSO.has(joint) || TOGETHER.test(all[end]?.gap ?? '') || isInList(end)
    return isJoined && isBeside(at) ? at : undefined
  }

  const words: string[] = []
  let end = from
  let found: number | undefined = begin(from)
  if (!canBe(found)) return null
  while (found !== undefined) {
    end = endOf(found)
    words.push(phraseOf(all, found, end))
    found = next(end)
  }
  return { words, end }
}
