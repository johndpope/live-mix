// Finding a sound by what a person would call it. The words are read the way
// names are, each becomes a wish, and every entry is graded by how much of the
// wishes it meets: what it is counts most and whether it goes on, then its note,
// its tempo and its key, then what it is called and tagged, and last what it is
// like. Another note or key than was asked for counts against it. What was measured
// helps where a name says nothing, so "warm" also finds what is darker than most
// of its kind.
//
// A wish is never a condition: the nearest are found when nothing fits, and
// the words that no entry meets are handed back. What is given as a field is a
// condition and always holds, but for the piece that a sound is for.

import { SCENES } from './name-said'
import { type AskedFamily, readWords } from './names'
import { type Card, cardOf, namedBy, namedByAll, placesOf, type Searchable } from './search-card'
import { isStruckOnce, kindWeights, onceWish } from './search-order'
import {
  canBe,
  fitWish,
  keyGrade,
  keyWish,
  movedWish,
  noteWish,
  pieceKeyWish,
  pieceTempoWish,
  tempoGrade,
  tempoWish,
  within,
} from './search-piece'
import {
  bothWish,
  familyWish,
  goingWish,
  groupWish,
  isOneOf,
  isRefusal,
  likeWish,
  MET_WELL,
  NOT_MET,
  OTHERWISE,
  playedWish,
  refusalWish,
  ROLES,
  WEIGHT,
  type Wish,
  wordWish,
  worldWish,
} from './search-wish'
import { asksToGoOn, canBeThing, isHeard, isMood, isPlace, saysSo, saysWhen } from './search-words'
import {
  SOUND_FAMILIES,
  type LibraryEntry,
  type LibraryInstrument,
  type SoundFamily,
  type SoundKey,
} from './types'
import { isMatter, meaningOf } from './words'

/** What to look for. `text` and `piece` are wished for, and every other field has to hold. */
export interface SoundQuery {
  readonly text?: string
  /** The piece it is for. What has to be changed least to go round in it comes first. */
  readonly piece?: { readonly bpm?: number; readonly key?: SoundKey }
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
  readonly within?: {
    readonly folder?: string
    readonly path?: string
    /** Only in a folder that is called this and nothing more. */
    readonly whole?: boolean
  }
  /** 10 unless given. */
  readonly limit?: number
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
  /** What of it was met, in a few words each. */
  readonly why: readonly string[]
  /** The instrument that it is one of the recordings of, by its id. */
  readonly partOf?: string
  /** Whether it was not there when it was last looked for. */
  readonly away: boolean
}

export interface SearchResult {
  readonly hits: readonly SearchHit[]
  /** Words that no entry meets, among them a kind of sound the library has none of. */
  readonly unused: readonly string[]
}

const DEFAULT_LIMIT = 10
/** So much nearer to 1 comes what is called by the words and nothing else, and what has all of them in its name. */
const [ITS_NAME, EVERY_WORD] = [1 / 2, 1 / 3]
const nearer = (score: number, part: number): number => score + (1 - score) * part

// --- The search --------------------------------------------------------------------------------

/** A name as names are compared: its letters, small and without accents, and its digits. */
const plain = (name: string): string =>
  name
    .normalize('NFD')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '')

/** The folders of a path as they are compared, with a slash before each. */
const foldersOf = (path: string): string =>
  path
    .split(/[\\/]/)
    .map(plain)
    .filter((name) => name !== '')
    .map((name) => `/${name}`)
    .join('')

/** Whether an entry lies where it is looked for. */
function liesIn(
  library: Searchable,
  entry: LibraryEntry,
  { folder, path = '', whole = false }: NonNullable<SoundQuery['within']>,
): boolean {
  // The first of them can be a part of a name: "Vol. 2" is in "Dusty Breaks Vol. 2".
  const asked = whole ? `${foldersOf(path)}/` : foldersOf(path).slice(1)
  return placesOf(library, entry).some(
    (place) =>
      (folder === undefined || place.folder === folder) &&
      `${foldersOf(place.path.slice(0, place.path.lastIndexOf('/') + 1))}/`.includes(asked),
  )
}

/** What an entry has to be, whatever is wished for. */
function holds(
  { entry, heard, goes, also }: Card,
  query: SoundQuery,
  like: Card | undefined,
): boolean {
  const { named, type, family, loop, key, tempo, seconds, brightness } = query
  if (type !== undefined && entry.type !== type) return false
  if (named !== undefined) {
    const asked = plain(named)
    const isSo = plain(entry.name) === asked || also.some(({ written }) => plain(written) === asked)
    if (!isSo) return false
  }
  if (family !== undefined && entry.family.value !== family) return false
  if (like) {
    const group = SOUND_FAMILIES[like.entry.family.value]
    if (entry === like.entry) return false
    if (group !== 'unknown' && SOUND_FAMILIES[entry.family.value] !== group) return false
  }
  if (loop !== undefined && (goes === 'round') !== loop) return false
  const asksOfSound = key ?? tempo ?? seconds ?? brightness
  if (asksOfSound === undefined) return true
  if (entry.type === 'instrument' || !heard) return false
  if (key && !(entry.key && keyGrade(entry.key.value, key) > 0)) return false
  if (tempo !== undefined && tempoGrade(entry, tempo) === 0) return false
  if (seconds && !within(heard.seconds, seconds)) return false
  return !brightness || (heard.brightnessHz !== null && within(heard.brightnessHz, brightness))
}

/** Words that end as what something does and are the names of things. */
const NO_DOING = new Set(['morning', 'evening', 'lightning', 'ceiling', 'wedding'])
/** Whether a word says what a thing does, and not which: "passing", "barking". A string and a spring do nothing. */
const isDoing = (word: string): boolean => /[aeiouy].*ing$/.test(word) && !NO_DOING.has(word)

/**
 * What is asked for before what it is to feel like, and without when that is to be: chords for
 * the rain are chords, and crickets at night are crickets.
 */
function inOrder(families: readonly AskedFamily[]): readonly AskedFamily[] {
  const isWhen = ({ kind }: AskedFamily) => kind !== undefined && saysWhen(kind)
  const isThing = (one: AskedFamily) =>
    !isWhen(one) && (one.kind !== undefined || one.family !== 'ambience')
  const things = families.some(isThing) ? families.filter((one) => !isWhen(one)) : families
  const chords = things.find(({ family }) => family === 'stab')
  if (!chords || things[0].family !== 'ambience') return things
  return [chords, ...things.filter((one) => one !== chords)]
}

/** Whether a field says what is to be found, or where. */
const isGiven = (query: SoundQuery): boolean =>
  Object.entries(query).some(
    ([name, value]) => !['text', 'limit', 'anyNote'].includes(name) && value !== undefined,
  )

function wishesOf(query: SoundQuery, library: Searchable, like: Card | undefined): Wish[] {
  const words = readWords(query.text ?? '')
  const wishes: Wish[] = []
  const families = inOrder(words.families)
  const [first, ...others] = families
  const same = families.filter(({ family }) => family === first?.family)
  // The word for all of them says what the thing is, and one for a kind beside it only which.
  const general = same.find(({ kind }) => kind === undefined)
  // An arpeggio is no kind of synth where that is named too, but how it is played. And what builds
  // up is any riser, but where a drum is named: then it is the roll of that.
  const isWhich = (kind: string): boolean =>
    kind === 'build'
      ? others.some(({ family }) => SOUND_FAMILIES[family] === 'drums')
      : general === undefined || asksToGoOn(kind) === undefined
  const hasThing = first !== undefined || words.group !== null
  // A cello is of the strings, and more than any of them. So is a melody of all that plays notes.
  const kinds = first
    ? same.flatMap(({ kind }) => (kind !== undefined && isWhich(kind) ? [kind] : []))
    : [words.groupWord?.word ?? []].flat()
  const isKind = (word: string) => kinds.includes(word)
  // Of all synths the one that plays an arpeggio is still the first.
  const ways = same.flatMap(({ kind }) => (kind && asksToGoOn(kind) !== undefined ? [kind] : []))
  // "Chord" alone is no way to play an organ, and a synth pad is a pad.
  const role =
    first && !ROLES.includes(first.family)
      ? others.find(({ family, weight }) => ROLES.includes(family) && weight > 0.5)
      : undefined
  if (first) {
    // Every drum of the family is a kick. A door and a footstep are both foley, and only that. But
    // textures are much alike, where it is said that one is wanted.
    const areAlike = general !== undefined && ['texture', 'noise'].includes(first.family)
    const isLoose = SCENES.includes(first.family) && kinds.length > 0 && !areAlike
    const wish = role ? playedWish(general ?? first, role) : familyWish(general ?? first)
    // The others are among the words.
    wishes.push({ ...wish, ...(isLoose && { of: undefined }) })
    if (role) wishes.push(bothWish(general ?? first, role))
  } else if (words.group) {
    wishes.push(groupWish(words.group, words.groupWord))
  }
  // Music is called after the rain, and is none.
  const isOfWorld = (word: string): boolean =>
    isKind(word) && ['ambience', 'foley'].includes(first?.family ?? '') && isPlace(word)
  // The glass that shatters is a thing, and the glass of a pad is what that is like.
  const isLike = (word: string) => isMood(word) && (hasThing || !isMatter(word))
  const isHow = (word: string) => isDoing(word) || asksToGoOn(word) !== undefined
  const said = words.words.filter((word) => !isRefusal(word))
  const things = said.filter((word) => !isLike(word) && !isHow(word) && !/^\d/.test(word))
  const isNamed = hasThing || things.length > 0
  const rare = first && kinds.length > 1 ? kindWeights(kinds, first.family, library) : undefined
  const weightOf = (word: string): number => {
    if (isKind(word) || ways.includes(word)) return rare?.get(word) ?? WEIGHT.kind
    // The stab of an organ stab is counted with the organ. A drone is more than any pad.
    if (role?.family === word) return 0
    // What an instrument is played like says less of it than that it is one.
    const isWay = ROLES.some((family) => family === meaningOf(word)?.family)
    if (isWay || asksToGoOn(word) !== undefined) return WEIGHT.mood
    if ((isNamed && isDoing(word)) || saysWhen(word)) return WEIGHT.mood
    // Beside another sound a mood says where to go from there, and is more than how that one feels.
    return isLike(word) && !like ? WEIGHT.mood : WEIGHT.kind
  }
  wishes.push(...words.words.filter(isRefusal).map(refusalWish))
  for (const word of said) {
    const about = {
      ...{ weight: weightOf(word), isOfWorld: isOfWorld(word) },
      isThing: isMood(word) && !isLike(word),
      ...(isNamed && isHeard(word) && { meant: WEIGHT.kind }),
    }
    const of = isKind(word)
      ? ({ of: 'kind', kindOf: first?.family, meant: WEIGHT.kind } as const)
      : {}
    wishes.push(wordWish(word, library.sounds(), { ...about, ...of }))
  }
  if (!hasThing) wishes.push(...things.filter(canBeThing).map(worldWish))
  const goesOn = words.loop === true
  // A trombone is another instrument than a trumpet. A closed hat is any hat, closed.
  const isInstrument = ({ of, word = '' }: Wish): boolean =>
    of === 'kind' && first !== undefined && saysSo(word)
  const isOne = isOneOf(wishes.filter(isInstrument), wishes[0])
  if (words.loop !== null) {
    const going = goingWish(goesOn, {
      ...{ thing: hasThing ? wishes[0].grade : () => 1, isOne },
      family: first?.family,
      words: words.words.filter((word) => goesOn && asksToGoOn(word)),
    })
    // That a stab is struck once is said with the organ that it is of, and one that goes on is an
    // organ all the same.
    if (hasThing && (goesOn || !role)) wishes.push({ ...going, of: 'way' })
    // Where no thing is named, a loop is all that is. But of a cannon not every shot is one.
    else wishes.push(isNamed ? { ...going, meant: WEIGHT.mood } : going)
  }
  const fits: Wish[] = []
  const pitched: Wish[] = []
  if (query.tempo !== undefined) fits.push(tempoWish(query.tempo))
  // Words say which of a range is meant, and nothing beside the one that is given.
  if (words.tempo !== null && typeof query.tempo !== 'number') fits.push(tempoWish(words.tempo))
  const key = query.key ?? words.key
  if (key) pitched.push(keyWish(key))
  if (words.note) pitched.push({ ...noteWish(words.note), ...(hasThing && { of: 'way' }) })
  const { piece } = query
  if (piece?.bpm !== undefined) fits.push(pieceTempoWish(piece.bpm, goesOn))
  if (piece?.key) fits.push(pieceKeyWish(piece.key, goesOn))
  // Where there is no loop of a trombone, one is told all the same beside the trumpets that fit.
  wishes.push(...(words.loop === null ? fits : fits.map((wish) => fitWish(wish, isOne))))
  const isIt = first ? canBe(first, wishes[0], wishes) : () => true
  const ofPitch = query.anyNote ? pitched.map(movedWish) : pitched
  wishes.push(...ofPitch.map((wish) => fitWish(wish, isIt, !goesOn)))
  // Nobody says that a kick is to be struck once, and nobody who asks for one means a loop of it,
  // but who says at what tempo.
  const isSaid =
    words.loop !== null || words.tempo !== null || query.loop !== undefined || like !== undefined
  if (first && isStruckOnce(first, said) && !isSaid) wishes.push(onceWish(wishes[0].grade))
  if (like) {
    // Where the words name a thing, the other says which of those.
    const isThing = wishes.some(({ of }) => of === 'thing' || of === 'kind')
    wishes.push({ ...likeWish(like), ...(isThing && { of: undefined }) })
  }
  // "Less harsh" is no wish for whatever is not harsh. With nothing beside it, it is a word like any other.
  const isAlone = wishes.every(({ refuses }) => refuses !== undefined) && !isGiven(query)
  return isAlone ? wishes.map((wish) => ({ ...wish, of: undefined })) : wishes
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

// Most of a library meets a request no better than the rest of it does, and those come by their
// names. So the names are put in order once, and again only when there is a new one.
interface Order {
  /** The lists that it was read from. A list is never changed, only replaced. */
  readonly lists: readonly (readonly LibraryEntry[])[]
  /** The place of each name among the others. */
  readonly names: ReadonlyMap<string, number>
  readonly turns: readonly number[]
}
const orders = new WeakMap<Searchable, Order>()

/** The turn of every instrument of a library and then of every sound: by its name, the instruments before all sounds. */
function turnsOf(library: Searchable): readonly number[] {
  const lists = [library.instruments(), library.sounds()]
  const known = orders.get(library)
  if (known && lists.every((list, i) => list === known.lists[i])) return known.turns
  const entries = lists.flat()
  const isSame = known !== undefined && entries.every(({ name }) => known.names.has(name))
  const names = isSame
    ? known.names
    : new Map([...new Set(entries.map(({ name }) => name))].sort().map((name, i) => [name, i]))
  const turns = entries.map(
    ({ name, type }) => (names.get(name) ?? 0) - (type === 'instrument' ? names.size : 0),
  )
  orders.set(library, { lists, names, turns })
  return turns
}

interface Graded {
  readonly card: Card
  /** How far back it comes: what is away may be there again, and what is silent or was refused is of no use. */
  readonly back: number
  readonly score: number
  /** Its place where another ranks the same. */
  readonly turn: number
  readonly meets: number
  readonly grades: readonly number[]
}

/** The best first: those that are here, the higher score, an instrument, the name. */
const byRank = (a: Graded, b: Graded): number =>
  a.back - b.back ||
  b.score - a.score ||
  a.turn - b.turn ||
  (a.card.entry.id < b.card.entry.id ? -1 : 1)

/** The entries of a library that come nearest to what is asked for, the best first. */
export function searchLibrary(library: Searchable, query: SoundQuery): SearchResult {
  const instruments = library.instruments()
  const model = query.like === undefined ? undefined : library.get(query.like)
  const like = model && cardOf(library, model)
  const wishes = wishesOf(query, library, like)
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
  const ways = wishes.flatMap(({ of }, i) => (of === 'way' ? [i] : []))
  const refusals = wishes.flatMap(({ refuses }) => (refuses ? [refuses] : []))
  const isItsName = namedBy(query.text ?? '')
  const hasAll = namedByAll(readWords(query.text ?? '').words.filter((word) => !isRefusal(word)))
  const best = wishes.map(() => 0)
  const sumOf = (counts: readonly number[]) => counts.reduce((sum, weight) => sum + weight, 0)
  const [allWeights, allMeant] = [sumOf(weights), sumOf(meant)]

  const grade = (entry: LibraryEntry, turn: number): Graded | null => {
    const card = cardOf(library, entry)
    if (!holds(card, query, like)) return null
    if (query.within && !liesIn(library, entry, query.within)) return null
    const grades = wishes.map((wish, i) => {
      const grade = card.silent ? 0 : wish.grade(card)
      if (grade > best[i]) best[i] = grade
      return grade
    })
    const met = (counts: readonly number[], all: number, worth = grades): number => {
      if (all === 0) return card.silent ? 0 : 1
      return Math.max(0, counts.reduce((sum, weight, i) => sum + worth[i] * weight, 0) / all)
    }
    const isRefused = refusals.some((refuses) => refuses(card))
    const back = card.silent || isRefused ? 2 : card.away ? 1 : 0
    const score = met(weights, allWeights)
    // What is called by its name is what was meant, whatever that is.
    if (!card.silent && isItsName(card)) {
      return { card, back, score: nearer(score, ITS_NAME), turn, meets: 1, grades }
    }
    const isSo = ways.every((way) => grades[way] > NOT_MET)
    const isAtIt = ways.every((way) => grades[way] > (wishes[way].over ?? NOT_MET))
    const asThing = grades.map((each, i) => (each > 0 ? Math.max(each, mayBe[i]) : 0))
    const isIt = met(meant, allMeant, asThing)
    // Something else that is at the note goes for what was asked for, and is no more than that.
    const meets = isSo ? isIt : isAtIt ? Math.min(isIt, OTHERWISE) : isIt * OTHERWISE
    // And what has every word in its name comes before what is only more surely the thing.
    const isWhole =
      hasAll(card) &&
      wishes.every(({ refuses }, i) => refuses !== undefined || grades[i] > MET_WELL)
    const raised = isWhole ? nearer(score, EVERY_WORD) : score
    return { card, back, score: raised, turn, meets: isRefused ? 0 : meets, grades }
  }

  const graded: Graded[] = []
  const scores = new Map<LibraryInstrument, number>()
  const turns = turnsOf(library)
  for (const [i, instrument] of instruments.entries()) {
    const found = grade(instrument, turns[i])
    if (!found) continue
    graded.push(found)
    scores.set(instrument, found.score)
  }
  const part = partsOf(instruments)
  for (const [i, sound] of library.sounds().entries()) {
    const found = grade(sound, turns[instruments.length + i])
    if (!found) continue
    const whole = part.get(sound.id)
    const above = whole && scores.get(whole)
    // The sounds of an instrument come after it, and leave room between for others.
    graded.push(
      above === undefined ? found : { ...found, score: Math.min(found.score * 0.9, above) },
    )
  }

  const hits = graded
    .sort(byRank)
    .slice(0, query.limit ?? DEFAULT_LIMIT)
    .map(({ card, score, meets, grades }): SearchHit => {
      const why = wishes
        .flatMap((wish, i) => (grades[i] > NOT_MET ? [wish.why(card)] : []))
        .filter((said) => said !== '')
      const whole = card.entry.type === 'sound' ? part.get(card.entry.id) : undefined
      if (whole) why.push(`a recording of the instrument ${whole.name}`)
      if (card.silent) why.push('silent: there is nothing in it to hear')
      if (card.away) why.push('away: it was not there when last looked for')
      const rounded = (share: number) => Math.round(share * 1000) / 1000
      return {
        ...{ entry: card.entry, score: rounded(score), meets: rounded(meets) },
        ...{ why: [...new Set(why)], away: card.away },
        ...(whole && { partOf: whole.id }),
      }
    })
  const unused = wishes.flatMap(({ word, over = NOT_MET }, i) =>
    word && best[i] <= over ? [word] : [],
  )
  if (query.like !== undefined && !like) unused.unshift(query.like)
  return { hits, unused: [...new Set(unused)] }
}
