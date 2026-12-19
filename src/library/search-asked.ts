// Which wishes a request is made of. The words are read the way names are: one of them, or
// two, names the thing, and the others say which of it, what it is like, how it is played
// and whether it goes on. Each becomes a wish, and with them come those that nobody says:
// that a kick is struck once, and that a loop is a whole one.

import { SCENES } from './name-said'
import { type AskedFamily, readWords, type SearchWords, wordsOf } from './names'
import { isWayOfPlaying } from './same-words'
import { type SoundQuery } from './search'
import { type Card, eachOf, type Searchable, stems } from './search-card'
import { goingWish, isOneOf } from './search-going'
import { likeWish } from './search-like'
import { isStruckOnce, kindWeights, onceWish } from './search-order'
import { inPartOf } from './search-phrase'
import {
  canBe,
  fitWish,
  keyWish,
  movedWish,
  noteWish,
  pieceKeyWish,
  pieceTempoWish,
  tempoWish,
} from './search-piece'
import { bothWish, playedWish } from './search-played'
import { playersAsked, playersWish } from './search-players'
import { isRefusal, refusalWish } from './search-refused'
import { type AskedThing, isForm, thingOf } from './search-thing'
import { wholeWish } from './search-whole'
import { familyWish, groupWish, ROLES, WEIGHT, type Wish, wordWish, worldWish } from './search-wish'
import {
  asksToGoOn,
  canBeThing,
  isDoing,
  isHeard,
  isLookedFor,
  isMood,
  isOfWorld,
  isPlace,
  isStyle,
  saysSo,
  saysWhen,
} from './search-words'
import { SOUND_FAMILIES } from './types'
import { isMatter, meaningOf, stem } from './words'

/** Whether a field says what is to be found, or where. */
const isGiven = (query: SoundQuery): boolean =>
  Object.entries(query).some(
    ([name, value]) => !['text', 'limit', 'anyNote'].includes(name) && value !== undefined,
  )

// --- The thing ----------------------------------------------------------------------------------

/** What is asked for by a family, a kind of that or a way to play it. */
interface Asked extends AskedThing {
  readonly first?: AskedFamily
  /** By which word its family is counted: that for all of it, where there is one. */
  readonly general?: AskedFamily
  readonly hasThing: boolean
  readonly kinds: readonly string[]
  /** The kinds that say how it is played: the arpeggio of a synth. */
  readonly ways: readonly string[]
  readonly role?: AskedFamily
  /** Whether the kind alone says what the thing is, as a door does, which is foley as a footstep is. */
  readonly isAlone: boolean
  /** The kind that something has to be called to be the thing, where there is one: a harp is, and a sub is any bass. */
  readonly itself?: string
}

function askedOf(text: string, words: SearchWords): Asked {
  const thing = thingOf(text, words)
  const { families } = thing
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
  // A cello is of the strings, and more than any of them. So is a melody of all that plays notes.
  const kinds = first
    ? same.flatMap(({ kind }) => (kind !== undefined && isWhich(kind) ? [kind] : []))
    : [words.groupWord?.word ?? []].flat()
  // Textures are much alike, where it is said that one is wanted.
  const areAlike =
    general !== undefined && first !== undefined && ['texture', 'noise'].includes(first.family)
  const { kind: own } = first ?? {}
  return {
    itself: own !== undefined && kinds.includes(own) && saysSo(own) ? own : undefined,
    ...{ ...thing, first, general: general ?? first, kinds },
    hasThing: first !== undefined || words.group !== null,
    ways: same.flatMap(({ kind }) => (kind && asksToGoOn(kind) !== undefined ? [kind] : [])),
    // "Chord" alone is no way to play an organ, and a synth pad is a pad.
    role:
      first && !ROLES.includes(first.family)
        ? others.find(({ family, weight }) => ROLES.includes(family) && weight > 0.5)
        : undefined,
    isAlone: first !== undefined && SCENES.includes(first.family) && kinds.length > 0 && !areAlike,
  }
}

function thingWishes({ first, general, role, isAlone, itself }: Asked, words: SearchWords): Wish[] {
  if (!first || !general) return words.group ? [groupWish(words.group, words.groupWord)] : []
  // Every drum of the family is a kick. The others are among the words.
  const wish = role ? playedWish(general, role) : familyWish(general)
  const { family } = first
  // Of a "closed hat" and a "male" it is the hat and the voice that a name can say it is.
  const its = new Set(first.kind?.split(' ').map(stem))
  const left = first.word.split(' ').filter((word) => !its.has(stem(word)))
  const word = left.length > 0 ? left.join(' ') : family
  // A hit is what any drum is, and nobody can say that there is none.
  const isNamed = itself === undefined && !isForm(word)
  return [
    {
      ...wish,
      ...(isAlone && { of: undefined }),
      ...(isNamed ? { names: { word, family } } : { called: undefined }),
    },
    ...(role ? [bothWish(general, role)] : []),
  ]
}

// --- What is said of it -------------------------------------------------------------------------

/** A request as it is written out, what was read in it, and where it is looked for. */
interface Read {
  readonly text: string
  readonly words: SearchWords
  readonly library: Searchable
  readonly like?: Card
}

/** The wishes for the words beside the thing, and which of them say something at all. */
function wordWishes(
  { first, kinds, ways, role, hasThing, isAlone, itself, ...thing }: Asked,
  { text, words, library, like }: Read,
): { readonly wishes: Wish[]; readonly said: readonly string[]; readonly isNamed: boolean } {
  const isKind = (word: string) => kinds.includes(word)
  // The glass that shatters is a thing, and the glass of a pad is what that is like.
  const isLike = (word: string) => isMood(word) && (hasThing || !isMatter(word))
  const isHow = (word: string) => isDoing(word) || asksToGoOn(word) !== undefined
  const players = playersAsked(wordsOf(text))
  // What is the thing by its family is counted with that, and that a hit of it is wanted with
  // whether it goes on.
  const said = words.words.filter(
    (word) =>
      !isRefusal(word) &&
      !players.includes(word) &&
      word !== first?.family &&
      !(isForm(word) && first !== undefined && !isKind(word)),
  )
  const things = said.filter((word) => !isLike(word) && !isHow(word) && !/^\d/.test(word))
  const isNamed = hasThing || things.length > 0
  // Music is called after the rain, and is none. And where somebody is named who walks it does
  // not walk either, though what rattles goes for whatever does. A man who walks is no voice.
  const isSomebody = isNamed && (!hasThing || first?.family === 'voice')
  const isTitle = (word: string): boolean =>
    isKind(word)
      ? ['ambience', 'foley'].includes(first?.family ?? '') && isPlace(word)
      : (!hasThing && isOfWorld(word)) || (isSomebody && isDoing(word) && !isHeard(word))
  const rare = first && kinds.length > 1 ? kindWeights(kinds, first.family, library) : undefined
  const weightOf = (word: string): number => {
    // Of all synths the one that plays an arpeggio is still the first.
    if (isKind(word) || ways.includes(word)) return rare?.get(word) ?? WEIGHT.kind
    // What is said of the room of a snare is not said of the snare.
    if (thing.beside.has(word)) return WEIGHT.mood / 2
    // The stab of an organ stab is counted with the organ. A drone is more than any pad.
    if (role?.family === word) return 0
    // What an instrument is played like says less of it than that it is one.
    const isWay = ROLES.some((family) => family === meaningOf(word)?.family)
    if (isWay || asksToGoOn(word) !== undefined) return WEIGHT.mood
    // How a note is played says which of them it is, and more than how it feels.
    if (hasThing && isWayOfPlaying(word)) return WEIGHT.kind
    if ((isNamed && isDoing(word)) || saysWhen(word)) return WEIGHT.mood
    // Beside another sound a mood says where to go from there, and is more than how that one feels.
    return isLike(word) && !like ? WEIGHT.mood : WEIGHT.kind
  }
  // What builds up is said of the drum here, and is its roll.
  const group = first ? SOUND_FAMILIES[first.family] : (words.group ?? undefined)
  const beside = kinds.includes('build') ? 'drums' : group
  const asked = new Set(eachOf(stems(wordsOf(text))))
  const isStyled = said.some((word) => isStyle(word) || isWayOfPlaying(word))
  const wishes = said.map((word) =>
    wordWish(word, library.sounds(), {
      ...{ weight: weightOf(word), isOfWorld: isTitle(word), beside, asked },
      // A reverb that is asked for alone is what a sound goes through, and no kick with a long tail.
      isThing: (isMood(word) && !isLike(word)) || word === thing.word,
      ...(isNamed && isHeard(word) && { meant: WEIGHT.kind }),
      // Of two words for things of no family that is known the last is what is asked for.
      ...(word === thing.word && things.length > 1 && { weight: WEIGHT.thing, meant: WEIGHT.kind }),
      ...{ isBeside: thing.beside.has(word), isStyled },
      ...(isKind(word) && {
        ...{ of: 'kind' as const, meant: WEIGHT.kind, kindOf: first?.family },
        ...{ isLoose: role !== undefined, isAlone },
      }),
    }),
  )
  // A "revcrash" is called a cymbal by the half of that word.
  const phrase = first?.word ?? ''
  const isPart = (word: string): boolean => !isKind(word) && phrase.split(' ').includes(word)
  const whole = wishes.map((wish): Wish => {
    const { word = '' } = wish
    if (!isPart(word)) return wish
    const isSaid = inPartOf(phrase, word)
    return {
      ...wish,
      grade: (card) => (isSaid(card) ? 1 : wish.grade(card)),
      why: (card) => (isSaid(card) ? `named ${word}` : wish.why(card)),
    }
  })
  const ofWorld = hasThing ? [] : things.filter(canBeThing).map(worldWish)
  const isWay = (word: string): boolean => ROLES.some((one) => one === meaningOf(word)?.family)
  const ofNames = whole.map((wish): Wish => {
    const { word = '' } = wish
    if (first && word === itself && !isForm(word))
      return { ...wish, names: { word: first.word, family: first.family } }
    if (word === thing.word) return { ...wish, names: { word } }
    const isAside = thing.purpose.has(word) || thing.beside.has(word)
    const isSaid = isKind(word) || isWay(word) || (!isAside && isLookedFor(word))
    return isSaid && !isForm(word) ? wish : { ...wish, called: undefined }
  })
  return {
    wishes: [
      ...words.words.filter(isRefusal).map(refusalWish),
      ...players.map(playersWish),
      ...ofNames,
      ...ofWorld,
    ],
    ...{ said, isNamed },
  }
}

/** Whether what goes on is asked for by a phrase of a voice alone, which is spoken once and is over. */
const isPhrase = ({ first }: Asked, words: readonly string[]): boolean =>
  (first?.family === 'voice' || first?.family === 'choir') &&
  words.includes('phrase') &&
  !words.some((word) => word.startsWith('loop') || (word !== 'phrase' && asksToGoOn(word)))

// --- All of them --------------------------------------------------------------------------------

/** Reads what is wished for. `text` is the request as it is written out. */
export function wishesOf(
  query: SoundQuery,
  text: string,
  library: Searchable,
  like: Card | undefined,
): Wish[] {
  const words = readWords(text)
  const asked = askedOf(text, words)
  const { first, general, role, hasThing } = asked
  const { wishes: ofWords, said, isNamed } = wordWishes(asked, { text, words, library, like })
  const wishes = [...thingWishes(asked, words), ...ofWords]
  const goesOn = words.loop === true
  // A trombone is another instrument than a trumpet. A closed hat is any hat, closed.
  const isInstrument = ({ of, word = '' }: Wish): boolean =>
    of === 'kind' && first !== undefined && saysSo(word)
  const isOne = isOneOf(wishes.filter(isInstrument), wishes.at(0))
  if (words.loop !== null) {
    // A guitar that nobody calls plucked goes on as well as one that somebody does.
    const itself = goesOn && general && role ? familyWish(general).grade : wishes.at(0)?.grade
    const going = goingWish(goesOn, {
      ...{ thing: hasThing && itself ? itself : () => 1, isOne },
      family: first?.family,
      words: words.words.filter((word) => goesOn && asksToGoOn(word)),
    })
    if (isPhrase(asked, wordsOf(text))) {
      wishes.push({ ...going, weight: WEIGHT.mood, of: 'order', goesOn: undefined })
    }
    // That a stab is struck once is said with the organ that it is of, and one that goes on is an
    // organ all the same.
    else if (hasThing && (goesOn || !role)) wishes.push({ ...going, of: 'way' })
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
    words.loop === true || words.tempo !== null || query.loop !== undefined || like !== undefined
  if (first && isStruckOnce(first, said) && !isSaid) wishes.push(onceWish(first, wishes[0].grade))
  const whole = goesOn || first?.family === 'beat' ? wholeWish(first, words.words) : undefined
  if (whole) wishes.push(whole)
  if (like) {
    // Where the words name a thing, the other says which of those.
    const isThing = wishes.some(({ of }) => of === 'thing' || of === 'kind')
    wishes.push({ ...likeWish(like), ...(isThing && { of: undefined }) })
  }
  // "Less harsh" is no wish for whatever is not harsh. With nothing beside it, it is a word like any other.
  const isAll = wishes.every(({ refuses }) => refuses !== undefined) && !isGiven(query)
  return isAll ? wishes.map((wish) => ({ ...wish, of: undefined })) : wishes
}
