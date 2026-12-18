// What a request says there is to be none of: the reverb of "a piano without
// reverb", all three of "no hiss, hum or crackle", and the first alone of "not
// bright but warm". How far a refusal reaches is told by the words behind it.

import {
  ARTICLE,
  articleOf,
  DEGREE,
  isCharacter,
  isKnown,
  littleOf,
  NOT,
  ONE,
  type Token,
  wayOf,
  WITHOUT,
  words,
} from './sentence'

const OR = words('or nor')
const AND = words('and or nor')
/** What begins something else after what there is to be none of: "no drums in a large hall", "not dark but warm". */
const NO_MORE = words(
  'but just only that which so because in at on from by with under through behind into for while when',
)
/** What a list can have beside its names and what joins them: "no hiss, hum or any other sound". */
const BESIDE = words('any other sound')

/** A word or a phrase as what there is to be none of. "No reverb" says that by itself. */
const refused = (token: Token): Token =>
  'way' in token ? { ...token, against: !NOT.has(token.way.said.split(' ')[0]) } : token

/** Sets apart what there is to be none of in one breath. "Not bright but warm" is warm. */
function negatedIn(tokens: readonly Token[]): readonly Token[] {
  let scope: 'next' | 'all' | undefined
  /** Whether something was named since. */
  let isSaid = false
  /** Whether an article stands before the first of what is refused. */
  let isOne = false
  return tokens.map((token, at) => {
    if ('way' in token) {
      const isMeant = scope === 'all' || (scope === 'next' && !isSaid)
      isSaid = true
      return isMeant ? refused(token) : token
    }
    const { little } = token
    // "No click and a long tail" has the tail, and "without a kick and a snare" has neither.
    const isOther = ARTICLE.has(little) && littleOf(tokens[at - 1]) === 'and' && !isOne
    if (NOT.has(little) || little === 'too') {
      scope = DEGREE.has(little) ? 'next' : 'all'
      isSaid = isOne = false
    } else if (!isSaid) isOne ||= ARTICLE.has(little)
    else if (scope === 'next') {
      if (AND.has(little)) isSaid = false
      else scope = undefined
    } else if (isOther || NO_MORE.has(little)) scope = undefined
    return token
  })
}

/**
 * What is refused behind the comma with what was refused before it: the "hum or
 * crackle" of "no hiss, hum or crackle". An "or" before the last makes a list of
 * it, and after "without" an "and" as well, while "no drums, bass and keys" may
 * ask for two of them.
 */
function listedAfter(breaths: readonly (readonly Token[])[], from: number): readonly Token[] {
  const breath = breaths[from]
  const first = breath.at(-1)
  if (!first || !('way' in first)) return []
  // "No reverb" can stand in the tables as one phrase for how something sounds.
  const isPhrase = isCharacter(first.way) && NOT.has(first.way.said.split(' ')[0])
  if (!first.against && !isPhrase) return []
  const at = breath.map((token) => NOT.has(littleOf(token))).lastIndexOf(true)
  const by = littleOf(breath[at])
  const isWithout = WITHOUT.has(by)
  const joins = isWithout ? AND : OR
  const isJoin = (token: Token) => joins.has(littleOf(token))
  // "No kick or snare, toms or congas" has its list behind it.
  if (OR.has(by) || breath.slice(at + 1).some(isJoin)) return []
  // "Nothing fancy, piano or guitar" and "no idea, strings or pads" leave out neither.
  if (!isWithout && !isKnown(first.way)) return []

  const isOne = ONE.has(articleOf(breath, breath.length - 1))
  const isListed = (token: Token) =>
    'way' in token ||
    [joins, BESIDE, ...(isOne ? [ONE] : [])].some((list) => list.has(token.little))
  const to = breaths.findIndex((next, n) => n > from && next.some(isJoin))
  const behind = breaths.slice(from + 1, to + 1).flat()
  const end = behind.findIndex((token) => !isListed(token))
  const list = end < 0 ? behind : behind.slice(0, end)
  // "No drums, strings or a pad" asks for the two.
  if (!list.some(isJoin) || (end >= 0 && !wayOf(list.at(-1)))) return []

  // "No hiss, dark or warm" and "not bright, strings or pads" say something else behind the comma.
  const isHow = list.every((token) => !wayOf(token) || isCharacter(wayOf(token)))
  const isHowToo = first.against && isCharacter(first.way)
  return (isHow ? isHowToo : !isHowToo || isWithout || by === 'no') ? list : []
}

/** Sets apart what there is to be none of in what is said with nothing but commas between its breaths. */
export function negated(breaths: readonly (readonly Token[])[]): (readonly Token[])[] {
  const read = breaths.map(negatedIn)
  const also = new Set(read.flatMap((_, from) => listedAfter(read, from)))
  return read.map((breath) => breath.map((token) => (also.has(token) ? refused(token) : token)))
}
