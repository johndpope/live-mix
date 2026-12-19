// Finding a sound by what a person would call it. The words are read the way
// names are, each becomes a wish (./search-asked.ts), and every entry is graded by
// how much of the wishes it meets: what it is counts most and whether it goes on,
// then its note, its tempo and its key, then what it is called and tagged, and last
// what it is like. A word is also met by what says the same (./same-words.ts), a
// little less. Another note or key than was asked for counts against it. What was
// measured helps where a name says nothing, so "warm" also finds what is darker than
// most of its kind.
//
// A wish is never a condition: the nearest are found when nothing fits, and
// the words that no entry meets are handed back. What is given as a field is a
// condition and always holds, but for the piece that a sound is for.

import {
  type Card,
  cardOf,
  cardsOf,
  namedBy,
  namedByAll,
  placesOf,
  type Searchable,
} from './search-card'
import { wishesOf } from './search-asked'
import { OTHERWISE } from './search-going'
import {
  askedIn,
  type AskedWords,
  calledBy,
  heldBy,
  type Lacks,
  missingIn,
  type Read,
  saidBy,
} from './search-lacks'
import { isNearKey, tempoGrade, within } from './search-piece'
import { bitsOf, FIRST, type Graded, rankedOf, rounded, shareOf, turnsOf } from './search-ranked'
import { isRefusal } from './search-refused'
import { isForm } from './search-thing'
import { goesOnAsBed } from './search-whole'
import { MET_WELL, NOT_MET, type Wish } from './search-wish'
import { isAmong, meantAmong, plain, upFrom, type Within } from './search-within'
import { isPlain } from './search-words'
import { readWords, wordsOf } from './names'
import { typedAs, writtenOut } from './spelled'
import {
  SOUND_FAMILIES,
  type LibraryEntry,
  type LibraryInstrument,
  type PieceKey,
  type SoundFamily,
  type SoundKey,
} from './types'
import { refusalsIn } from './without'

/** What to look for. `text` and `piece` are wished for, and every other field has to hold. */
export interface SoundQuery {
  readonly text?: string
  /** The piece it is for. What has to be changed least to go round in it comes first. */
  readonly piece?: { readonly bpm?: number; readonly key?: PieceKey }
  /** What it or one of its files is called, however that is written: `dusty-kick-01` is "Dusty Kick 01". */
  readonly named?: string
  /** An instrument, or a recording. */
  readonly type?: LibraryEntry['type']
  readonly family?: SoundFamily
  readonly loop?: boolean
  /** The key itself first, then its relative, then the keys next to it. */
  readonly key?: SoundKey
  /** Near a tempo, or at half or double of it, or from one to another, where half and double count for drums alone. */
  readonly tempo?: number | readonly [low: number, high: number]
  readonly seconds?: readonly [least: number, most: number]
  /** In Hz. */
  readonly brightness?: readonly [low: number, high: number]
  /** The id of an entry: others of its group that measure like it. */
  readonly like?: string
  /**
   * Whether it is to be played at any note, as a part of a piece does. A key or a note in the
   * words then only says which comes first.
   */
  readonly anyNote?: boolean
  /** Where it lies: in a folder that was named, by its id, and in one whose path has these words, such as the name of a pack. */
  readonly within?: Within
  /** 10 unless given. */
  readonly limit?: number
  /**
   * How much a thing has to be what is asked for to be told, as `meets` has it. Where nothing is
   * so much of it, all that has anything to do with it is told, and where nothing has, the few
   * that come first.
   */
  readonly least?: number
}

export interface SearchHit {
  readonly entry: LibraryEntry
  /**
   * The share of what was wished for that it meets, 0 to 1. What is silent meets
   * nothing. What was asked for by its name is half as far from 1, and what has
   * every word in its name a third nearer.
   */
  readonly score: number
  /**
   * How well it is the thing that was asked for, whatever else was said of it
   * and whatever piece it is for, 0 to 1: for "sad cello" all there is to say of
   * a cello. A door is none of "footsteps", though both are foley, and where a
   * loop of a hat was asked for a single one is no more than two thirds of it, as
   * is a sub that nobody knows to be at the note that was asked for, and whatever
   * is at that note and is no sub.
   * Where no thing was named it is the share of the words, and 1 without any. It
   * is 1 as well where the words are the name of the entry itself.
   */
  readonly meets: number
  /**
   * How well it is that by what is said of it: under `meets` where it only does not say that it
   * is another, as a voice of which nobody says that it is spoken.
   */
  readonly told: number
  /** What of it was met, in a few words each. */
  readonly why: readonly string[]
  /** The words of the request that it is called by, or by others that are like them. */
  readonly called: readonly string[]
  /** The words of the request that it is called by, or by others that say the same. */
  readonly says: readonly string[]
  /**
   * Whether it is of the family that was asked for, and not only called so: an arpeggio is played on
   * a cello too, and is one of a synth where nobody says more. True where no family was named.
   */
  readonly isOfFamily: boolean
  /**
   * Which of all that was wished for it meets, each as one bit of a number, so that two can be
   * held against each other. `goes` has those of them that no word names: that it goes on or is
   * struck once, its tempo and its key. `known` has those that are known of the sound itself: what
   * thing it is, the way it goes where somebody asked for one, and what is measured of it, such as
   * long. All others a name has to say, and most names say little.
   */
  readonly met: number
  readonly goes: number
  readonly known: number
  /**
   * How far it is the thing that was asked for, from 0 to 1: less where nobody is sure that it is
   * one, where it goes by another name, and where it was made for an effect. 1 where no thing was
   * named.
   */
  readonly thing: number
  /** The instrument that it is one of the recordings of, by its id. */
  readonly partOf?: string
  /** Whether the words are its whole name, typed as it is. */
  readonly isNamed?: true
  /** Whether it was not there when it was last looked for. */
  readonly away: boolean
}

export interface SearchResult {
  readonly hits: readonly SearchHit[]
  /**
   * Words that no entry meets, among them a kind of sound the library has none of. No field of
   * the query leaves out one that does.
   */
  readonly unused: readonly string[]
  /** The words of the request that a sound can be called by. */
  readonly asked: AskedWords
  /** What the library has nothing of, whatever a field of the query leaves out. */
  readonly lacks: Lacks
}

const DEFAULT_LIMIT = 10
/** So many of the best are looked at first for what a request names. */
const BEST = 100
/** So much nearer to 1 comes what is called by the words and nothing else, and what has all of them in its name. */
const [ITS_NAME, EVERY_WORD] = [1 / 2, 1 / 3]
const nearer = (score: number, part: number): number => score + (1 - score) * part

// --- The search --------------------------------------------------------------------------------

/**
 * Whether an entry or one of its files is called by a text and nothing else. One word says what
 * is wanted, and is no name.
 */
function wholeName(text: string): (card: Card) => boolean {
  const asked = wordsOf(text).length > 1 ? plain(text) : ''
  if (asked === '') return () => false
  // Most names end in another letter, and need not be written out for that.
  const isSo = (name: string): boolean => {
    const last = name.slice(-1).toLowerCase()
    return (last === asked.slice(-1) || !/[a-z\d]/.test(last)) && plain(name) === asked
  }
  return ({ entry, also }) => isSo(entry.name) || also.some(({ written }) => isSo(written))
}

/** Whether an entry or one of its files is called this, however that is written. */
function isCalled({ entry, also }: Card, named: string): boolean {
  const asked = plain(named)
  return plain(entry.name) === asked || also.some(({ written }) => plain(written) === asked)
}

/** Reads whether an entry lies where it is looked for. A folder is meant among those of all that is called so. */
function lyingIn(library: Searchable, within: Within, named?: string): (card: Card) => boolean {
  const pathsOf = ({ entry }: Card): string[] =>
    placesOf(library, entry).flatMap(({ folder, path }) =>
      isAmong(within, folder) ? [upFrom(path)] : [],
    )
  const paths = function* (): Iterable<string> {
    for (const card of [library.sounds(), library.instruments()].flatMap((its) =>
      cardsOf(library, its),
    )) {
      if (named === undefined || isCalled(card, named)) yield* pathsOf(card)
    }
  }
  const isMeant = meantAmong(within, paths())
  return (card) => pathsOf(card).some(isMeant)
}

/** What an entry has to be, whatever is wished for. */
function holds(card: Card, query: SoundQuery, like: Card | undefined): boolean {
  const { entry, heard, goes } = card
  const { named, type, family, loop, key, tempo, seconds, brightness } = query
  if (type !== undefined && entry.type !== type) return false
  if (named !== undefined && !isCalled(card, named)) return false
  if (family !== undefined && entry.family.value !== family) return false
  if (like) {
    const group = SOUND_FAMILIES[like.entry.family.value]
    if (entry === like.entry) return false
    if (group !== 'unknown' && SOUND_FAMILIES[entry.family.value] !== group) return false
  }
  if (loop !== undefined && (goes === 'round' || (loop && goesOnAsBed(card))) !== loop) return false
  const asksOfSound = key ?? tempo ?? seconds ?? brightness
  if (asksOfSound === undefined) return true
  if (entry.type === 'instrument' || !heard) return false
  if (key && !isNearKey(entry, key)) return false
  if (tempo !== undefined && tempoGrade(entry, tempo) === 0) return false
  if (seconds && !within(heard.seconds, seconds)) return false
  return !brightness || (heard.brightnessHz !== null && within(heard.brightnessHz, brightness))
}

// Which instrument a sound is a part of, for a list of instruments that is never changed either.
const parts = new WeakMap<readonly LibraryInstrument[], ReadonlyMap<string, LibraryInstrument>>()

function partsOf(
  instruments: readonly LibraryInstrument[],
): ReadonlyMap<string, LibraryInstrument> {
  let known = parts.get(instruments)
  if (!known) {
    known = new Map(
      instruments.flatMap((instrument) =>
        instrument.zones.map(({ sound }): [string, LibraryInstrument] => [sound, instrument]),
      ),
    )
    parts.set(instruments, known)
  }
  return known
}

/** The entries of a library that come nearest to what is asked for, the best first. */
export function searchLibrary(library: Searchable, query: SoundQuery): SearchResult {
  const instruments = library.instruments()
  const model = query.like === undefined ? undefined : library.get(query.like)
  const like = model && cardOf(library, model)
  const isCalledSo = (name: string): boolean => {
    const isIt = namedByAll(wordsOf(name))
    return [instruments, library.sounds()].some((its) => cardsOf(library, its).some(isIt))
  }
  const text = writtenOut(refusalsIn(query.text ?? '', isCalledSo))
  const wishes = wishesOf(query, text, library, like)
  const weights = wishes.map(({ weight }) => weight)
  // What each weighs in how well an entry is the thing. Two kinds of it weigh together what one
  // does: a voice is no less one where a female one is asked for that is chopped as well.
  const kinds = wishes.filter(({ of }) => of === 'kind').length
  const ofThing = wishes.map(({ of, weight, meant = weight }) =>
    of === 'thing' ? weight : of === 'kind' ? meant / kinds : 0,
  )
  // Where no thing is named, the words that say what it is like are all there is to go by.
  const isNamed = ofThing.some((weight) => weight > 0)
  const meant = isNamed
    ? ofThing
    : wishes.map(({ of, weight, meant: share = weight }) => (of ? 0 : share))
  const mayBe = wishes.map(({ mayBe: least = 0 }) => least)
  const canBeSo = mayBe.some((least) => least > 0)
  // A kick does not say either that it is no man's, and is no voice for all that.
  const [thing, never] = [wishes.findIndex(({ of }) => of === 'thing'), mayBe.map(() => 0)]
  const capped = wishes.flatMap(({ most }, i) => (most ? [{ i, most }] : []))
  const ways = wishes.flatMap(({ of }, i) => (of === 'way' ? [i] : []))
  const refusals = wishes.flatMap(({ refuses }) => (refuses ? [refuses] : []))
  const isItsName = namedBy(query.text ?? '')
  // What is called long and is not is none by its name either.
  const plainly = wishes.flatMap(({ word = '' }, i) => (isPlain(word) ? [i] : []))
  const metBy = bitsOf(wishes)
  const isWholeName = wholeName(query.text ?? '')
  const { words: said } = readWords(text)
  const hasAll = namedByAll(said.filter((word) => !isRefusal(word)))
  const best = wishes.map(() => 0)
  const sumOf = (counts: readonly number[]) => counts.reduce((sum, weight) => sum + weight, 0)
  const [allWeights, allMeant] = [sumOf(weights), sumOf(meant)]

  const isIn = query.within && lyingIn(library, query.within, query.named)
  const grade = (card: Card, turn: number): Graded | null => {
    if (!holds(card, query, like)) return null
    if (isIn && !isIn(card)) return null
    const grades = wishes.map((wish, i) => {
      const grade = card.silent ? 0 : wish.grade(card)
      if (grade > best[i]) best[i] = grade
      return grade
    })
    const met = (
      of: readonly number[],
      counts: readonly number[],
      all: number,
      least?: readonly number[],
    ): number => (all === 0 ? (card.silent ? 0 : 1) : shareOf(of, counts, all, least))
    const isRefused = refusals.some((refuses) => refuses(card))
    const back = card.silent || isRefused ? 2 : card.away ? 1 : 0
    const score = met(grades, weights, allWeights)
    // What is called by its name is what was meant, whatever that is.
    if (back < 2 && isWholeName(card)) {
      return { card, back: card.away ? back : FIRST, score: 1, turn, meets: 1, told: 1, grades }
    }
    if (!card.silent && plainly.every((i) => grades[i] > MET_WELL) && isItsName(card)) {
      return { card, back, score: nearer(score, ITS_NAME), turn, meets: 1, told: 1, grades }
    }
    const isSo = ways.every((way) => grades[way] > NOT_MET)
    const isAtIt = ways.every((way) => grades[way] > (wishes[way].over ?? NOT_MET))
    const its = capped.length === 0 ? grades : [...grades]
    for (const { i, most } of capped) its[i] = Math.min(its[i], most(card))
    // Something else that is at the note goes for what was asked for, and is no more than that.
    const meetsBy = (isIt: number): number =>
      isRefused ? 0 : isSo ? isIt : isAtIt ? Math.min(isIt, OTHERWISE) : isIt * OTHERWISE
    const least = thing < 0 || grades[thing] > 0 ? mayBe : never
    const meets = meetsBy(met(its, meant, allMeant, least))
    const told = canBeSo ? meetsBy(met(its, meant, allMeant)) : meets
    // And what has every word in its name comes before what is only more surely the thing.
    const isWhole =
      hasAll(card) &&
      wishes.every(({ refuses }, i) => refuses !== undefined || grades[i] > MET_WELL)
    const raised = isWhole ? nearer(score, EVERY_WORD) : score
    return { card, back, score: raised, turn, meets, told, grades }
  }

  const graded: Graded[] = []
  const scores = new Map<LibraryInstrument, number>()
  const turns = turnsOf(library)
  const [played, recorded] = [instruments, library.sounds()].map((its) => cardsOf(library, its))
  for (const [i, instrument] of instruments.entries()) {
    const found = grade(played[i], turns[i])
    if (!found) continue
    graded.push(found)
    scores.set(instrument, found.score)
  }
  const part = partsOf(instruments)
  for (const [i, card] of recorded.entries()) {
    const found = grade(card, turns[instruments.length + i])
    if (!found) continue
    const whole = part.get(card.entry.id)
    const above = whole && scores.get(whole)
    // The sounds of an instrument come after it, and leave room between for others.
    const isSetBack = above !== undefined && found.back !== FIRST
    graded.push(isSetBack ? { ...found, score: Math.min(found.score * 0.9, above) } : found)
  }

  const held = heldBy(wishes)
  const family = held.thing?.family
  const isOfFamily = ({ entry }: Card): boolean =>
    (family ?? entry.family.value) === entry.family.value
  const whyOf = ({ card, grades }: Graded, whole: LibraryInstrument | undefined): string[] => {
    const why = wishes
      .flatMap((wish, i) => (grades[i] > NOT_MET ? [wish.why(card)] : []))
      .filter((said) => said !== '')
    if (whole) why.push(`a recording of the instrument ${whole.name}`)
    if (card.silent) why.push('silent: there is nothing in it to hear')
    if (card.away) why.push('away: it was not there when last looked for')
    return [...new Set(why)]
  }
  const ranked = rankedOf(graded, query.least ?? 0)
  const hits = ranked.slice(0, query.limit ?? DEFAULT_LIMIT).map((one): SearchHit => {
    const { card, back, score, meets, told, grades } = one
    const whole = card.entry.type === 'sound' ? part.get(card.entry.id) : undefined
    return {
      ...{ entry: card.entry, score: rounded(score), meets: rounded(meets), told: rounded(told) },
      ...{ away: card.away, ...metBy(grades), isOfFamily: isOfFamily(card) },
      // These are read for the few that are told of, and most of a library is not.
      get why() {
        return whyOf(one, whole)
      },
      get called() {
        return calledBy(held, card)
      },
      get says() {
        return saidBy(held, card)
      },
      ...(whole && { partOf: whole.id }),
      ...(back === FIRST && { isNamed: true }),
    }
  })
  const typed = typedAs(query.text ?? '')
  const isMet = ({ over = NOT_MET }: Wish, i: number): boolean => best[i] > over
  // What a field left out is there all the same, and is looked at for a word that nothing else meets.
  const others = graded.length < turns.length ? [...played, ...recorded] : []
  for (const [i, wish] of others.length > 0 ? wishes.entries() : []) {
    if (wish.word === undefined || isMet(wish, i)) continue
    const isOver = (card: Card): boolean =>
      !card.silent && wish.grade(card) > (wish.over ?? NOT_MET)
    if (others.some(isOver)) best[i] = Infinity
  }
  // What nobody took for foley may be called after a walk, and then footsteps are not missing.
  const isKindMet = wishes.some((wish, i) => wish.of === 'kind' && isMet(wish, i))
  // What is graded by another word of the request may be called by this one all the same.
  const isCalled = ({ called, isApart }: Wish): boolean =>
    isApart === true && graded.some(({ card }) => called?.(card) === 'so')
  // And any drum is a hit, though none is called one.
  const isMissing = (wish: Wish, i: number): boolean =>
    !isMet(wish, i) && !(i === 0 && isKindMet) && !isCalled(wish)
  const unmet = new Set(
    wishes.flatMap((wish, i) =>
      wish.word && !isForm(wish.word) && isMissing(wish, i)
        ? [typed.get(wish.word) ?? wish.word]
        : [],
    ),
  )
  // The best first, since what is asked for is most often one of those, and what a field left out last.
  const all = function* (): Iterable<Read> {
    yield* ranked.slice(0, BEST)
    yield* graded
    for (const card of others) yield { card }
  }
  const words = [...unmet].filter((word) => !isRefusal(word))
  const { lacks, nowhere } = missingIn({ all, sounds: library.sounds() }, held, query.loop, words)
  return {
    ...{ hits, asked: askedIn(held), lacks },
    unused: [
      ...(query.like !== undefined && !like ? [query.like] : []),
      ...[...unmet].filter((word) => isRefusal(word) || nowhere.includes(word)),
    ],
  }
}
