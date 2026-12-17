// The wishes that a request is made of. Each is one thing that was asked for, and
// says how well an entry meets it, what it weighs beside the others, and how an
// entry that meets it is said to. Which wishes a request has is for ./search.ts,
// which adds up what they find. Those for a tempo, a key and a piece are in
// ./search-piece.ts, and which of two words tells more is in ./search-order.ts.

import { type AskedFamily } from './names'
import {
  beginsOf,
  type Card,
  calling,
  COMPARED,
  FIGURES,
  mayHave,
  shareUnder,
  spreadOf,
  stems,
} from './search-card'
import { asksToGoOn, oppositeOf } from './search-words'
import {
  type HeardSound,
  type LibrarySound,
  SOUND_FAMILIES,
  type SoundFamily,
  type SoundGroup,
} from './types'
import { alikeTo, characterOf, meaningOf, singular, stem } from './words'

/** An entry meets a wish that it is graded over this for. Any drum is graded so much for a snare. */
export const NOT_MET = 0.25

/** One thing asked for. */
export interface Wish {
  readonly weight: number
  /** How well an entry meets it, 0 to 1. Under 0 is what counts against it: a note that is another. */
  readonly grade: (card: Card) => number
  /** In words, for an entry that meets it. */
  readonly why: (card: Card) => string
  /** What to hand back when no entry meets it. */
  readonly word?: string
  /** What an entry has to be graded over to meet that word, where it is more than NOT_MET. */
  readonly over?: number
  /** What it weighs in how well an entry is what was asked for, where that is not `weight`. */
  readonly meant?: number
  /** The least that it counts for there, unless an entry says that it is another. */
  readonly mayBe?: number
  /**
   * Whether it says what thing is wanted, which kind of that, the way that thing is to go or the
   * note it is to have, or only which of those comes first. The others say what it is like.
   */
  readonly of?: 'thing' | 'kind' | 'way' | 'order'
  /** Whether an entry is the very thing that was not wanted. */
  readonly refuses?: (card: Card) => boolean
}

/** What a wish weighs beside the others. */
export const WEIGHT = {
  /** What it is, and whether that goes on or is struck once. */
  thing: 1,
  /** An instrument and the way it is played: one thing, but it takes two words to say. */
  played: 1.25,
  /** The note that it is to have. A sub that is at another is of less use than a bass that is no sub. */
  note: 0.8,
  /** Which of that thing it is: closed, upright, brushed. */
  kind: 0.6,
  /** The tempo and the key that a piece needs: whatever has others has to be changed. */
  fit: 0.5,
  /** What it is like, and what it does. */
  mood: 0.4,
  /** What is meant though nobody says it, which is less than any word that was said. */
  unsaid: 0.3,
} as const

/** How far a fact is taken at its word: one that is hardly sure still counts for something. */
export const trust = (sure: number): number => 0.6 + 0.4 * sure

// --- What it is ----------------------------------------------------------------------------

/** What any instrument can do. A guitar that is called a pad is as much one as what is nothing else. */
export const ROLES: readonly SoundFamily[] = ['lead', 'pluck', 'stab', 'pad']
/** What is called by the name of a family that it is not of: a bell pad is no bell, but nearer to one than any other pad. */
const CALLED = 0.6
/** And what is called by a word for how one of the family is played: an arpeggio is one on a cello as well. */
const PLAYED_ALIKE = 0.85

/** What a family is said of as well: whoever asks for keys is glad of a piano. */
const AS_WELL: Readonly<Partial<Record<SoundFamily, readonly SoundFamily[]>>> = {
  keys: ['piano', 'organ'],
}

/** How well an entry is of a family, by its label or by its name, and how that is said. */
function ofFamily({ family, word, kind }: AskedFamily): Pick<Wish, 'grade' | 'why'> {
  const asWell = AS_WELL[family] ?? []
  const isPlayedAlike = kind !== undefined && asksToGoOn(kind) === true
  // What builds up is also the roll of a drum. But an 808 is a bass, and a clap that is called one
  // is only of the same machine.
  const isPlayed = SOUND_FAMILIES[family] === 'tuned'
  const others =
    kind === undefined || isPlayed ? [] : alikeTo(kind).filter((other) => other !== kind)
  const byWord = calling(word)
  // As whole tags, which is what a name that says "vox" gets: the stem of "winds" is the weather,
  // and that of a roller, which is a style of drums, is a roll.
  const called = (card: Card) => {
    const tag = [family, ...others].find((each) => card.entry.tags.includes(each))
    return byWord(card) ?? (tag === undefined ? null : `tagged ${tag}`)
  }
  return {
    grade: (card) => {
      const { value, sure } = card.entry.family
      const isCalled = called(card) !== null
      if (isCalled && ROLES.includes(family)) return 1
      if (value === family) return trust(sure)
      if (isCalled) return isPlayedAlike ? PLAYED_ALIKE : CALLED
      if (asWell.includes(value)) return CALLED * trust(sure)
      return SOUND_FAMILIES[value] === SOUND_FAMILIES[family] ? NOT_MET : 0
    },
    why: (card) => {
      const { value } = card.entry.family
      return value === family ? family : (called(card) ?? (asWell.includes(value) ? value : ''))
    },
  }
}

export const familyWish = (asked: AskedFamily): Wish => ({
  ...{ weight: WEIGHT.thing, word: asked.word, of: 'thing' },
  ...ofFamily(asked),
})

/** What an instrument is worth that is played otherwise than was asked for. */
const PLAYED_OTHERWISE = 0.85
/** What another is worth that is played so: over a half, which goes for the thing, and under what is the very thing. */
const PLAYED_SO = 0.55

/**
 * An instrument and the way it is played, which are one thing: an organ stab. First comes
 * what is both, then the instrument, and then whatever else is played so.
 */
export function playedWish(instrument: AskedFamily, role: AskedFamily): Wish {
  const [it, so] = [ofFamily(instrument), ofFamily(role)]
  return {
    ...{ weight: WEIGHT.played, word: instrument.word, over: PLAYED_SO, of: 'thing' },
    grade: (card) => {
      const [isIt, isSo] = [it.grade(card), so.grade(card)]
      if (isSo <= NOT_MET) return isIt > NOT_MET ? PLAYED_OTHERWISE * isIt : isIt
      return isIt > NOT_MET ? Math.max(isIt, isSo) : PLAYED_SO
    },
    why: (card) => it.why(card) || so.why(card),
  }
}

/** What is both of them comes before what is only the one and is more like what else is said of it. */
export function bothWish(instrument: AskedFamily, role: AskedFamily): Wish {
  const both = [ofFamily(instrument), ofFamily(role)]
  return {
    ...{ weight: WEIGHT.mood, of: 'order' },
    grade: (card) => (both.every(({ grade }) => grade(card) > NOT_MET) ? 1 : 0),
    why: () => '',
  }
}

/** Any of a group, or what is called by the word for it: nobody has to know what plays a melody that is called one. */
export function groupWish(group: SoundGroup, called?: { word: string; weight: number }): Wish {
  const isCalled = called && calling(called.word)
  const asked = called ? stems([called.word]) : ''
  const isOfIt = ({ entry }: Card): boolean => SOUND_FAMILIES[entry.family.value] === group
  // A pack of melodic house has drums as well, and those are no melody for its title.
  const isTitle = ({ entry, name }: Card): boolean =>
    ['drums', 'effects'].includes(SOUND_FAMILIES[entry.family.value]) && !name.includes(asked)
  return {
    ...{ weight: called?.weight ?? WEIGHT.thing, word: group, of: 'thing' },
    grade: (card) => (isOfIt(card) || (isCalled?.(card) && !isTitle(card)) ? 1 : 0),
    why: (card) => (isOfIt(card) ? card.entry.family.value : ''),
  }
}

/** What was recorded out in the world, or made to be taken for it. */
const OF_THE_WORLD: readonly SoundFamily[] = ['ambience', 'foley', 'effect', 'texture', 'noise']

/** A thing that no family is named for is a recording of it before it is the title of a song. */
export function worldWish(word: string): Wish {
  const called = calling(word)
  return {
    ...{ weight: WEIGHT.mood, of: 'order' },
    grade: (card) =>
      OF_THE_WORLD.includes(card.entry.family.value) && called(card) !== null ? 1 : 0,
    why: () => '',
  }
}

// --- What it is called, and what it is like ------------------------------------------------------

/** What a folder is called is said of all that lies in it, and nearly as much as if each were called so. */
const IN_FOLDER = 0.9
/**
 * What is called by another word that says the same comes after what has the word itself, and
 * so it does where it is the surer of the two to be the thing.
 */
const ALIKE = 0.75
/** And so does the darkest pad of all, where another is called dark. */
const MEASURED = 0.8
/** What a piano that is called after the rain is worth as rain: under a half, which is none. */
const CALLED_AFTER = 0.4
/** What says nothing of a word is worth, where what it could say as well is the opposite. */
const NOT_SAID = 0.15
/**
 * And what it is worth as the thing itself, where the word is for a kind of that. Most voices do
 * not say whose they are, and one in the key of a piece is of more use to it than a woman's that
 * is in another.
 */
const MAY_BE = 0.45

/** Words for what something does or is like, which are made of another: a woody tick, or one that is ticking. */
const MADE_OF_ANOTHER = /(?:ing|ed|[^aeiou]y)$/

/**
 * What a longer word begins with that is made of this one, as "clickclack" is of a click, or null
 * for one of so few letters that half of all words do. The stem of "phone" begins more than that.
 */
function beginningOf(word: string): string | null {
  const asked = stems([word])
  if (asked.length <= 5) return null
  const last = word.slice(word.lastIndexOf(' ') + 1)
  if (MADE_OF_ANOTHER.test(last)) return asked.trimEnd()
  return asked.slice(0, -stem(last).length - 1) + singular(last)
}

/** Whether a word is said of an entry by its folders alone. */
const isOfFolder = ({ folders, name }: Card, asked: string): boolean =>
  folders.includes(asked) && !name.includes(asked)

/** What a word says of what is asked for, and what it weighs. */
interface About extends Pick<Wish, 'weight' | 'of' | 'meant'> {
  /** The family that it names a kind of, where it does: a cello is of the strings. */
  readonly kindOf?: SoundFamily
  /** Whether that is a thing of the world, such as rain, which music is called after. */
  readonly isOfWorld: boolean
  /** Whether it is itself what is asked for, and not what that is like: no bright sound is a glass. */
  readonly isThing?: boolean
}

/**
 * A word is met by a tag, a name or a folder, by the family it is the name of, and by
 * measuring where it means something that is measured. A word for a kind of thing is not:
 * a tight clap is no snap. What is none of its group hardly meets that by the folder it
 * lies in, nor by its own name where that is a thing of the world.
 */
export function wordWish(
  word: string,
  sounds: readonly LibrarySound[],
  { kindOf, isOfWorld, isThing = false, ...rest }: About,
): Wish {
  const called = calling(word)
  const opposite = oppositeOf(word)
  const isOpposite = opposite === undefined ? undefined : calling(opposite)
  const others = alikeTo(word)
  const calledAlike = calling(...others)
  // In every name of the library, so for all of them at once.
  const alike =
    others.length > 0 ? new RegExp(others.map((other) => stems([other])).join('|')) : null
  const isOther = ({ entry }: Card): boolean => {
    const group = SOUND_FAMILIES[entry.family.value]
    return kindOf !== undefined && group !== 'unknown' && group !== SOUND_FAMILIES[kindOf]
  }
  const most = (card: Card): number => (isOfWorld && isOther(card) ? CALLED_AFTER : 1)
  const asked = stems([word])
  const letters = beginsOf(asked)
  const [start, beginning] = [asked.trimEnd(), beginningOf(word)]
  const isMeasured = kindOf === undefined && !isThing
  const character = (isMeasured ? characterOf(word) : []).map(([figure, way]) => ({
    figure,
    way,
    spread: spreadOf(sounds, figure),
  }))
  const measured = ({ entry, heard }: Card): number => {
    if (!heard || character.length === 0) return 0
    const total = character.reduce((sum, { figure, way, spread }) => {
      const value = FIGURES[figure](heard)
      const kind = spread.get(entry.family.value)
      if (value === null || !kind) return sum
      const share = shareUnder(kind, value)
      return sum + Math.max(0, 2 * (way > 0 ? share : 1 - share) - 1)
    }, 0)
    return (MEASURED * total) / character.length
  }
  return {
    ...rest,
    word,
    ...(kindOf !== undefined && isOpposite && { mayBe: MAY_BE }),
    grade: (card) => {
      const { value, sure } = card.entry.family
      const canBe = mayHave(card, letters)
      const has = (text: string) => card.tags.includes(text) || card.name.includes(text)
      // Where not even its beginning is, the whole word need not be looked for.
      const begins = canBe && has(start)
      if (begins && called(card) !== null) {
        // A tag can be of the folder alone.
        return isOfFolder(card, asked) && isOther(card) ? CALLED_AFTER : most(card)
      }
      if (value === word) return trust(sure)
      if (isOpposite && isOpposite(card) !== null) return 0
      if (canBe && card.folders.includes(asked)) return isOther(card) ? CALLED_AFTER : IN_FOLDER
      if (alike?.test(card.name) || alike?.test(card.tags)) return ALIKE
      const isLonger = begins && beginning !== null && has(beginning)
      const like = isLonger ? Math.min(0.7, most(card)) : 0
      return Math.max(like, measured(card), isOpposite ? NOT_SAID : 0)
    },
    why: (card) => {
      const how = called(card)
      if (how !== null) return how
      if (card.entry.family.value === word) return word
      if (card.folders.includes(asked)) return `in a folder called ${word}`
      const like = calledAlike(card)
      if (like !== null) return like
      if (measured(card) === 0) return `named much like ${word}`
      const compared = character.map(({ figure, way }) => COMPARED[figure][way > 0 ? 1 : 0])
      return `${word}: ${compared.join(' and ')} than most of its kind`
    },
  }
}

// --- What is not wanted -----------------------------------------------------------------------

const NO = 'no '
/** Whether a word of a request says what is not wanted, as "no hats" does. */
export const isRefusal = (word: string): boolean => word.startsWith(NO)

/**
 * What is not wanted. What says that it has none comes first. What says nothing of it may have
 * it all the same, and is refused only where it is one itself or is named with one.
 */
export function refusalWish(word: string): Wish {
  const refused = word.slice(NO.length)
  const { family, group, tag } = meaningOf(refused) ?? {}
  const [isFree, has, asked] = [calling(word), calling(refused), stems([refused])]
  const isOne = ({ entry }: Card): boolean =>
    entry.family.value === family || SOUND_FAMILIES[entry.family.value] === group
  // A pack of future bass has drums as well: a folder is believed of what can be one.
  const mayBeOne = (card: Card): boolean => (family ?? group) === undefined || isOne(card)
  const isNamed = (card: Card): boolean =>
    has(card) !== null && (!isOfFolder(card, asked) || mayBeOne(card))
  return {
    ...{ weight: WEIGHT.kind, word, of: 'order' },
    grade: (card) => (isFree(card) === null ? 0 : 1),
    // The word for a trumpet says that it is brass, and does not refuse all of that.
    refuses: (card) => (tag === undefined && isOne(card)) || isNamed(card),
    why: (card) => isFree(card) ?? '',
  }
}

// --- Whether it goes on -----------------------------------------------------------------------

/** What a phrase that was played through once is worth where something that goes on is asked for. */
const PLAYED_THROUGH = 0.7
/** And what an instrument is, on which that can be played. */
const PLAYABLE = 0.5
/** How much of the thing asked for a single hat is where a loop of them is wanted: it goes for one, and is none. */
export const OTHERWISE = 0.68
/** What is struck so often among the licks of a folder is one, and not one chord of it. */
const STRIKES = 3

/**
 * What a loop of a trumpet is worth where one of a trombone was asked for: so little that a
 * trombone that is played once comes before it, and enough for it still to go for one.
 */
const OF_ANOTHER = 0.35

/**
 * Whether an entry is one of the instruments that were asked for by a name of their own, where
 * any was. A piano that stands upright is no upright bass, so it has to be the thing as well.
 */
export const isOneOf =
  (instruments: readonly Wish[], thing: Wish | undefined) =>
  (card: Card): boolean =>
    instruments.length === 0 ||
    ((thing?.grade(card) ?? 0) > NOT_MET &&
      instruments.some(({ grade }) => grade(card) > CALLED_AFTER))

/** What a tempo, a key or a note is worth that another instrument meets: a trumpet in the key of a piece is still no trombone. */
const FITS_ANOTHER = 0.5

/** A tempo, a key or a note, which another instrument than the one that was asked for meets by half. */
export const fitWish = (wish: Wish, isOne: (card: Card) => boolean): Wish => ({
  ...wish,
  grade: (card) => {
    const grade = wish.grade(card)
    return grade <= 0 || isOne(card) ? grade : FITS_ANOTHER * grade
  },
})

/** What is to go on, or to be struck once. */
interface Going {
  /** How much an entry is it. */
  readonly thing: Wish['grade']
  /** Whether it is one of the instruments that were asked for by a name of their own. */
  readonly isOne?: (card: Card) => boolean
  /** The family that it was asked for by. */
  readonly family?: SoundFamily
  /** The words for it that say it is to go on, such as "lick". */
  readonly words?: readonly string[]
}

/**
 * Something that goes on, or that is struck once, of the thing that was asked for: a loop of
 * a shaker is no better for a hat than a single hat is.
 */
export function goingWish(
  goesOn: boolean,
  { thing, isOne = () => true, family, words = [] }: Going,
): Wish {
  // How sure a label is may not outweigh a tempo. That of the family was counted with the thing,
  // and how surely it is called by the name of an instrument with that.
  const isIt = (card: Card): number => {
    const { value, sure } = card.entry.family
    const it = value === family ? Math.min(1, thing(card) / trust(sure)) : thing(card)
    return isOne(card) ? it : OF_ANOTHER * it
  }
  const asked = words.map((word) => stems([word]))
  // A lick is that also where its file says that it is played once, and is as short as one chord.
  const isCalled = ({ name, folders, heard }: Card): boolean => {
    const isOften = (heard?.onsetsSec.length ?? 0) >= STRIKES
    return asked.some((word) => name.includes(word) || (isOften && folders.includes(word)))
  }
  return {
    weight: WEIGHT.thing,
    grade: (card) => {
      const { entry, goes } = card
      if (entry.type === 'instrument') return (goesOn ? PLAYABLE : 1) * isIt(card)
      // That it goes on counts in full, and how sure that is by a half.
      if (entry.loop.value === goesOn) return ((1 + trust(entry.loop.sure)) / 2) * isIt(card)
      return goes === 'on' || isCalled(card) ? PLAYED_THROUGH * isIt(card) : 0
    },
    why: ({ entry, goes }) => {
      if (entry.type === 'instrument') return ''
      if (goes === 'on') return 'goes on for a while'
      // That it is called so is said with the word.
      if (entry.loop.value !== goesOn) return ''
      return goesOn ? 'a loop' : 'a one-shot'
    },
  }
}

// --- Like another ----------------------------------------------------------------------------

/** How far two sounds are apart in what was measured: 0 for the same, about 1 for a plain difference. */
function apart(a: HeardSound, b: HeardSound): number {
  const octaves = (x: number, y: number, least: number) =>
    Math.log2(Math.max(x, least) / Math.max(y, least))
  // The higher key of one instrument is the brighter one, by about as much as it is higher.
  const keys = a.pitch && b.pitch ? (a.pitch.value - b.pitch.value) / 12 : 0
  const shares = a.shares.reduce((sum, share, i) => sum + Math.abs(share - b.shares[i]), 0)
  return (
    0.5 * Math.abs(octaves(a.brightnessHz ?? 0, b.brightnessHz ?? 0, 20) - keys) +
    1.5 * shares +
    Math.abs(a.tonal - b.tonal) +
    0.2 * Math.abs(octaves(a.attackSec, b.attackSec, 0.001)) +
    0.3 * Math.abs(octaves(a.tailSec, b.tailSec, 0.01)) +
    0.3 * Math.abs(octaves(a.seconds, b.seconds, 0.01))
  )
}

export function likeWish(model: Card): Wish {
  const isRound = ({ goes }: Card): boolean => goes === 'round'
  return {
    // It says more of what is wanted than any one word beside it.
    ...{ weight: 2, of: 'thing' },
    grade: (card) => {
      if (!card.heard || !model.heard) return 0
      const off = apart(card.heard, model.heard) + (isRound(card) === isRound(model) ? 0 : 1)
      return 0.5 / (1 + off) + (card.entry.family.value === model.entry.family.value ? 0.5 : 0)
    },
    why: () => `measures like ${model.entry.name}`,
  }
}
