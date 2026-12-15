// Whether a request asks for what changes a sound, for which sound, and what
// that is to become. "Make the drums dirty" and "an echo for the voice" ask for
// what does that, and drums and voice only say to what. What is wrong with a
// sound is told in `complaints.ts`.

import {
  ARTICLE,
  articleOf,
  isApart,
  isChange,
  isCharacter,
  isKnown,
  isOnlyChange,
  isPlayed,
  isPlaying,
  isRoom,
  isRoomy,
  isThing,
  littleOf,
  NOT,
  spokenOf,
  type Token,
  WANT,
  type Way,
  wayOf,
  WHOSE,
  words,
} from './sentence'
import { plainWords } from './stems'
import { mendingOf } from './thesaurus'

// Those of the words that say nothing of a sound (`NOTHING`) that say what is wanted of what.
const EFFECT: ReadonlySet<string> = new Set([
  ...words('effect effects plugin plugins fx processor processors'),
  ...['tool that', 'tool to', 'tool for'],
])
const REMOVE: ReadonlySet<string> = new Set([
  ...words('remove removes removing reduce reduces reducing rid'),
  'too much',
])
const MAKE = words(
  'make makes making put puts putting turn turns turning run send give gives get push move place pull bring',
)
const TURN = words('turn turns turning')
const ADD = words('add adds adding more')
/** What is done with a sound that there is: "play it backwards". */
const AGAIN = words('play plays hold keep')
/** Who has or wants a sound asks for a change of it only by what it is to become: "have the guitar sound far away". */
const HAVE = words('have let want wants like need')
/** Before what there is already, whatever its article: "I have a piano", "there's a hum". */
const HAS = words('have has is theres')
/** Where a sound goes that is moved: "push the drums back". */
const MOVED = words('up down back away off out under below above into apart together forward')
/** What belongs to what is done: "thin out the strings", but not "something bright above the clouds". */
const OFF = words('up down out off')
const IT = words('it them this that these those everything')
/** How many sounds there are to be changed, and which: "both guitars", "the last chord". */
const MANY = words('one two three four both each few several other first last whole')
/** What is played, whatever plays it. */
const NOTES = words('sound note notes chord chords phrase melody')
/** What is said behind what plays it, and is the same sound: "the drum loop". */
const PIECE = words('loop loops riff riffs part parts line lines track tracks take takes')
/** What stands between a sound and what it is to become, or to be more or less, or to be like. */
const BECOMES = words('to sound feel seem be become come')
const MORE = words('more less much very so even further bit little')
const LIKE = words('like as')
/** Before what it goes through or turns into, and what it is made of: "chords out of single notes". */
const INTO = words('into through out')
/** What comes after "like" and "as" where a sound is to be as if it were somewhere, or were something. */
const WERE = words('if though it its he hes she shes they theyre you youre i im')
const ONTO = words('on to for of over onto')
const ALL = words('mix track song master')
/** What is a part of every sound, and none by itself: "tighter low end". */
const PARTS: ReadonlySet<string> = new Set([
  ...words('highs lows mids'),
  ...['low end', 'high end', 'top end', 'bottom end'],
])

type Tokens = readonly Token[]
/** That a sound is to be changed: where it stands, where it is named, and what says how it is to be. */
interface Change {
  readonly sound?: number
  readonly become?: Tokens
}
type Found = Change | undefined

const waysOf = (tokens: Tokens): Way[] => tokens.flatMap((token) => wayOf(token) ?? [])
const littlesOf = (tokens: Tokens): string[] => tokens.map(littleOf).filter(Boolean)

/**
 * Whether a thing is named there that is looked for: "I need a bell" and "rain",
 * but not "my bell" and "I have a bell", and not "drums", which may be there.
 */
function isSought(tokens: Tokens, at: number): boolean {
  const way = wayOf(tokens[at])
  const [article, before] = [articleOf(tokens, at), tokens.slice(0, at)]
  const says = (list: ReadonlySet<string>) => littlesOf(before).some((word) => list.has(word))
  if (!isThing(way) || WHOSE.has(article) || says(HAS)) return false
  // "The piano sounds like a toy" is said of the piano, and "find me a toy" is not.
  const isFirst = !waysOf(before).some(isPlayed)
  return says(WANT) || (isFirst && (ARTICLE.has(article) || !isPlayed(way)))
}

/** Whether it points at a sound that there is. "A bell, make it short" is said of the bell that is looked for. */
const isIt = (token: Token | undefined, before: Tokens): boolean =>
  IT.has(littleOf(token)) && !before.some((_, at) => isSought(before, at))

/** Where the next that is none of some words stands. */
function past(tokens: Tokens, from: number, ...lists: readonly ReadonlySet<string>[]): number {
  let at = from
  while (lists.some((list) => list.has(spokenOf(tokens[at])))) at += 1
  return at
}

/** Where the next thing that is played stands, behind its article and the words for how it is. */
function playedFrom(tokens: Tokens, from: number): number | undefined {
  let at = past(tokens, from, ARTICLE, WHOSE, MANY)
  // "The attack of the piano" is the piano's.
  const isPart = !isPlayed(wayOf(tokens[at])) && littleOf(tokens[at + 1]) === 'of'
  if (isPart) at = past(tokens, at + 2, ARTICLE, WHOSE, MANY)
  while (isCharacter(wayOf(tokens[at])) && !isPlayed(wayOf(tokens[at]))) at += 1
  const way = wayOf(tokens[at])
  return isPlayed(way) || NOTES.has(way?.said ?? littleOf(tokens[at])) ? at : undefined
}

/** Where that stands which is turned into something else: "turn the rain into a chord". */
function turnedFrom(tokens: Tokens, at: number): number | undefined {
  const into = tokens.findIndex((token, n) => n > at && littleOf(token) === 'into')
  return TURN.has(littleOf(tokens[at])) && into > 0 && wayOf(tokens[into - 1])
    ? into - 1
    : undefined
}

/** Whether none of some words names a thing: "the mix", "the tail" and "the low end". */
const isNameless = (tokens: Tokens): boolean =>
  waysOf(tokens).every((way) => isCharacter(way) || !isKnown(way) || PARTS.has(way.said))

/** Whether what stands there says where a sound goes, as "back" does, or "under water". */
const isMoved = (token?: Token): boolean => MOVED.has(littleOf(token)) || isChange(wayOf(token))

/** "Remove the hum", "take the mud out", and whatever is called an effect, but not "a guitar with no effects". */
function removed(tokens: Tokens, at: number): Found {
  const word = littleOf(tokens[at])
  const isEffect = EFFECT.has(word) && !NOT.has(littleOf(tokens[at - 1]))
  const isTakenOut = word === 'take' && tokens.slice(at).some((later) => littleOf(later) === 'out')
  return isEffect || REMOVE.has(word) || isTakenOut ? {} : undefined
}

/**
 * "Make it sound old", "make the drums dirty", "push the drums back", "turn a
 * voice into a robot" and "I want the piano to sound old". A sound that is not
 * there yet has to be said to become so: "make a piano sound old" asks for a
 * change, and "make a piano solo", "make a piano like an old organ" and "put a
 * pad under the voice" ask for a piano and a pad.
 */
function made(tokens: Tokens, at: number, before: Tokens): Found {
  const [word, next] = [littleOf(tokens[at]), littleOf(tokens[at + 1])]
  const isThere = WHOSE.has(next) || MANY.has(next)
  // "Keep the bass mono" is said of a bass, and "keep it simple" of all there is to be.
  const isOrder = MAKE.has(word) || (word === 'keep' && isThere)
  if (!isOrder && !HAVE.has(word)) return undefined
  const sound = turnedFrom(tokens, at) ?? playedFrom(tokens, at + 1)
  if (sound === undefined) {
    // "Make the whole mix feel old", but not "make a track with a piano".
    const isAll = isThere && [2, 3].some((far) => ALL.has(littleOf(tokens[at + far])))
    const become = tokens.slice(at + 2)
    const isSo = become.some((token) => wayOf(token) ?? madeSo(token) !== token)
    return isOrder && isSo && (isAll || isIt(tokens[at + 1], before)) ? { become } : undefined
  }
  const end = past(tokens, sound + 1, PIECE, BECOMES, MORE, LIKE, ARTICLE)
  const [how, link] = [wayOf(tokens[end]), littleOf(tokens[end])]
  const change = { sound, become: tokens.slice(end) }
  const says = (list: ReadonlySet<string>) =>
    tokens.slice(sound + 1, end).some((token) => list.has(littleOf(token)))
  const isSaid = waysOf(change.become).length > 0
  // With few words, "make one voice sound like a choir" is said of the voice there is.
  const isMine = isThere || (next === '' && says(BECOMES))
  if (isOrder && (isMine || INTO.has(link)))
    return isSaid || (isThere && MOVED.has(link)) ? change : undefined
  const isMore = says(MORE) || (next === '' && says(LIKE)) || how?.said.endsWith('er')
  const isToBecome = says(BECOMES) ? isOrder || isThere : word === 'let' || (isOrder && isMore)
  const isAsIf = says(LIKE) && WERE.has(link)
  return isToBecome && (isAsIf || isCharacter(how) || isChange(how)) ? change : undefined
}

/**
 * "Play it backwards" and "hold the chord for ever", but not "play it on a harp"
 * and "play the chords slowly", which say how a sound is played.
 */
function again(tokens: Tokens, at: number, before: Tokens): Found {
  const next = isIt(tokens[at + 1], before) ? at + 1 : playedFrom(tokens, at + 1)
  if (!AGAIN.has(spokenOf(tokens[at])) || next === undefined) return undefined
  const become = tokens.slice(next + 1)
  return isNameless(tokens.slice(at + 1)) && waysOf(become).some(isChange) ? { become } : undefined
}

/** "A bit darker" and "wider", but not "a darker piano", and not "I need something darker". */
function more(tokens: Tokens, at: number, before: Tokens): Found {
  const isMore = /\wer\b/.test(wayOf(tokens[at])?.said ?? '') && madeSo(tokens[at]) !== tokens[at]
  const spoken = littlesOf(tokens)
  const isWanted = spoken.some((word) => WANT.has(word)) && !spoken.some((word) => IT.has(word))
  const isAlone = isNameless([...before, ...tokens.slice(at)])
  return isMore && !isWanted && isAlone ? { become: [tokens[at]] } : undefined
}

/** "As if she sang in a bathroom", but not "a choir, as if it sang in a bathroom". */
function likened(tokens: Tokens, at: number, before: Tokens): Found {
  const word = littleOf(tokens[at])
  const isLike = (word === 'as' || word === 'like') && WERE.has(littleOf(tokens[at + 1]))
  const isNamed = waysOf(before).some(isKnown)
  const isSuch = waysOf(tokens.slice(at)).some((way) => isChange(way) || isRoomy(way))
  return isLike && !isNamed && isSuch ? {} : undefined
}

/** Whether it names a thing, or says where something is, and is nothing that is done. */
function isNamed(way: Way, article: string): boolean {
  // "Something that muffles the drums" is told by what it does.
  return isApart(way.said) || isApart(article) || (ARTICLE.has(article) && article !== 'that')
}

/**
 * "Muffle the drums", "thin out the strings" and "chop it up", but not "hit the
 * gong", and not "in a big hall a piano plays".
 */
function done(tokens: Tokens, at: number, before: Tokens): Found {
  const way = wayOf(tokens[at])
  if (!way || isPlaying(way) || isNamed(way, articleOf(tokens, at))) return undefined
  const become = [tokens[at]]
  const isFirst = waysOf(tokens.slice(0, at)).length === 0
  const from = at + (isFirst && OFF.has(littleOf(tokens[at + 1])) ? 2 : 1)
  const next = littleOf(tokens[from])
  const isAll = isIt(tokens[from], before) || (next === 'the' && isNameless(tokens.slice(from)))
  if (isFirst && (isCharacter(way) || isChange(way)) && isAll) return { become }
  const sound = ARTICLE.has(littleOf(tokens[from])) ? playedFrom(tokens, from) : undefined
  if (sound === undefined) return undefined
  const isOrder = isFirst && (isCharacter(way) || isMoved(tokens[sound + 1]))
  return isChange(way) || isOrder ? { sound, become } : undefined
}

/**
 * "An echo for the voice", "a slap on the voice" and "add some air to the voice",
 * but not "a voice for an echo", and not "a click for the metronome".
 */
function given(tokens: Tokens, at: number): Found {
  if (!ONTO.has(littleOf(tokens[at]))) return undefined
  const [ways, spoken] = [waysOf(tokens.slice(0, at)), littlesOf(tokens.slice(0, at))]
  const isAdding = spoken.some((each) => ADD.has(each)) && !spoken.some((each) => WANT.has(each))
  const isSuch = littleOf(tokens[at]) === 'for' ? isOnlyChange : isChange
  const isGiven = ways.some((way) => isSuch(way) || (isAdding && isCharacter(way)))
  const sound = playedFrom(tokens, at + 1)
  return isGiven && !ways.some(isPlayed) && sound !== undefined ? { sound } : undefined
}

/**
 * What is said of how a sound is to be, as what makes one so, or as it stands
 * where no row of the faults says what does: what is to be dark is not dark
 * enough yet.
 */
function madeSo(token: Token): Token {
  const way = wayOf(token)
  const { said, meant = said, doubted = false } = way ?? { said: littleOf(token) }
  // "Make it sound like a room" asks for that room, and not for what a sound with none has need of.
  const isItself = isRoom(way) && !isCharacter(way)
  // "Make it not so wide" is said of what is too wide.
  const isLess = 'against' in token && token.against
  const senses = isItself ? undefined : mendingOf([...(isLess ? [] : ['no']), ...plainWords(meant)])
  return senses ? { way: { said, doubted, stems: [], senses }, against: false } : token
}

/**
 * One breath of a request, with how a sound is to be as what makes it so, whether
 * it asks for what changes a sound, and which sounds that is for, after what was
 * told before it.
 */
export function changeIn(
  tokens: Tokens,
  told: Tokens,
): { breath: Token[]; asked: boolean; changed: readonly Way[] } {
  const found = tokens.flatMap((_, at) =>
    [removed, made, again, more, likened, done, given].flatMap(
      (rule) => rule(tokens, at, [...told, ...tokens.slice(0, at)]) ?? [],
    ),
  )
  const become = new Set(found.flatMap((change) => change.become ?? []))
  /** Whether it says how a thing is that is named behind it: "give the snare a short bright room". */
  const isOfThing = (at: number): boolean => {
    const next = tokens.slice(at).find((token) => !isCharacter(wayOf(token)))
    return isCharacter(wayOf(tokens[at])) && next !== undefined && !isNameless([next])
  }
  return {
    breath: tokens.map((token, at) =>
      become.has(token) && !isOfThing(at) ? madeSo(token) : token,
    ),
    asked: found.length > 0,
    changed: found.flatMap(({ sound }) => (sound === undefined ? [] : waysOf([tokens[sound]]))),
  }
}
