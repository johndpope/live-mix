// The wishes that a request is made of. Each is one thing that was asked for, and
// says how well an entry meets it, what it weighs beside the others, and how an
// entry that meets it is said to. Which wishes a request has is for ./search-asked.ts,
// and ./search.ts adds up what they find. Those for a tempo, a key and a piece are in
// ./search-piece.ts, that for what goes on in ./search-going.ts, that for a way to play an
// instrument in ./search-played.ts, that for what is not wanted in ./search-refused.ts, and
// which of two words tells more is in ./search-order.ts.

import { type AskedFamily } from './names'
import { figuresOf, isWayOfPlaying } from './same-words'
import { beginsOf, type Card, calling, mayHave, saysFamily, stems } from './search-card'
import { measuring, NOT_MEASURED } from './search-measured'
import { byEachWord, byLastWord, byOtherName } from './search-phrase'
import { inOtherWords, isSaidTwice, NEAR, SAME, sayingAgainst } from './search-same'
import { asksToGoOn, isPlain, isStyle, oppositeOf } from './search-words'
import { type LibrarySound, SOUND_FAMILIES, type SoundFamily, type SoundGroup } from './types'
import { alikeTo, characterOf, singular, stem } from './words'

/** An entry meets a wish that it is graded over this for. Any drum is graded so much for a snare. */
export const NOT_MET = 0.25
/** Over this an entry meets a wish by itself, and not as something else that is only called so. */
export const MET_WELL = 0.6

/** What is asked for, by the word for it, and the family that it is of where there is one. */
export interface Naming {
  readonly word: string
  readonly family?: SoundFamily
}

/** One thing asked for. */
export interface Wish {
  readonly weight: number
  /** How well an entry meets it, 0 to 1. Under 0 is what counts against it: a note that is another. */
  readonly grade: (card: Card) => number
  /** In words, for an entry that meets it. */
  readonly why: (card: Card) => string
  /** What to hand back when no entry meets it. */
  readonly word?: string
  /**
   * How an entry is called for it, whatever was measured: by the word or one that says the same,
   * by one that is only near to it, or by none. Absent for what nobody looks for in a name.
   */
  readonly called?: (card: Card) => 'so' | 'near' | null
  /** Whether an entry can be called so and be graded 0 all the same, as one that says the opposite as well. */
  readonly isApart?: boolean
  /** What is asked for, where this wish alone tells whether something is that. */
  readonly names?: Naming
  /** Whether what is asked for has to go round, or to be struck once, where this wish says so. */
  readonly goesOn?: boolean
  /** What an entry has to be graded over to meet it as another does, where that is not NOT_MET. */
  readonly over?: number
  /** What it weighs in how well an entry is what was asked for, where that is not `weight`. */
  readonly meant?: number
  /** What it counts for there at most: a song that is called after a train is none, and not near to one. */
  readonly most?: (card: Card) => number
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
  /** The note it is to be at, which is more than any one word that was said of it. */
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
/** The stab that is one of several notes, and what plays those as a hand on keys does. */
const CHORD = 'chord'
const STRIKES_CHORDS: readonly SoundFamily[] = ['synth', 'keys', 'piano', 'organ', 'pad', 'pluck']
/** And what is called by a word for how one of the family is played: an arpeggio is one on a cello as well. */
const PLAYED_ALIKE = 0.85

/** And what is called by another name for the same thing, which is filed with another family. */
const BY_OTHER_NAME = 0.9

/** What a family is said of as well: whoever asks for keys is glad of a piano. */
const AS_WELL: Readonly<Partial<Record<SoundFamily, readonly SoundFamily[]>>> = {
  keys: ['piano', 'organ'],
}

/** Instruments that a family is filed with and that nobody means by the name of it: a mandolin is no guitar. */
const NOT_MEANT: Readonly<Partial<Record<SoundFamily, string>>> = {
  guitar:
    'banjo ukulele mandolin sitar oud lute bouzouki charango balalaika saz baglama setar dutar ' +
    'sarod tanpura tambura pipa biwa domra cavaquinho',
  organ: 'harmonium',
}
/** What one of them is worth: less than any that is meant, and more than another kind of instrument. */
const FILED_WITH = 0.65

/**
 * How folders are called that hold what was made for a turn in a piece. Whoever asks for a street
 * wants to be in one: what such a folder has for it comes after what was recorded there.
 */
const FOR_EFFECT = ['fx', 'sfx', 'effect', 'transition', 'riser', 'sweep'].map((name) =>
  stems([name]),
)
const MADE_FOR_EFFECT = 0.8

/** How well an entry is of a family, by its label or by its name, and how that is said. */
export function ofFamily(asked: AskedFamily): Pick<Wish, 'grade' | 'why' | 'called' | 'isApart'> {
  const { family, word, kind } = asked
  const asWell = AS_WELL[family] ?? []
  const isPlayedAlike = kind !== undefined && asksToGoOn(kind) === true
  // What builds up is also the roll of a drum. But an 808 is a bass, and a clap that is called one
  // is only of the same machine.
  const isPlayed = SOUND_FAMILIES[family] === 'tuned'
  const others =
    kind === undefined || isPlayed ? [] : alikeTo(kind).filter((other) => other !== kind)
  const byWord = calling(word)
  const isByEach = byEachWord(word, family)
  const isByOther = byOtherName(word, family)
  // Chords that go round are nearer to a chord stab than what has no chord in it.
  const byChord = kind === CHORD ? calling(CHORD) : undefined
  const inChords = stems([CHORD])
  const isOfChords = (card: Card): boolean =>
    byChord !== undefined &&
    STRIKES_CHORDS.includes(card.entry.family.value) &&
    (byChord(card) !== null || card.folders.includes(inChords))
  const notMeant = kind === undefined ? NOT_MEANT[family] : undefined
  const isAnother = calling(...(notMeant?.split(' ') ?? []))
  // As whole tags, which is what a name that says "vox" gets: the stem of "winds" is the weather,
  // and that of a roller, which is a style of drums, is a roll.
  const asTags = [family, ...others]
  const called = (card: Card) => {
    const tag = asTags.find((each) => card.entry.tags.includes(each))
    return byWord(card) ?? (tag === undefined ? null : `tagged ${tag}`)
  }
  const grade = (card: Card): number => {
    const { value, sure } = card.entry.family
    const isCalled = called(card) !== null
    if (isCalled && ROLES.includes(family)) return 1
    if (value === family) {
      if (isAnother(card) !== null) return FILED_WITH * trust(sure)
      const isMade = family === 'ambience' && FOR_EFFECT.some((name) => card.folders.includes(name))
      return (isMade ? MADE_FOR_EFFECT : 1) * trust(sure)
    }
    // Whatever plays a pluck or a lead and is called a synth is one. A bell pad is no bell.
    const isPlaying = isCalled && family === 'synth' && ROLES.includes(value)
    if (isPlaying || isByEach?.(card)) return trust(sure)
    if (isByOther?.(card)) return BY_OTHER_NAME
    if (isCalled) return isPlayedAlike ? PLAYED_ALIKE : CALLED
    if (isOfChords(card)) return CALLED
    if (asWell.includes(value)) return CALLED * trust(sure)
    return SOUND_FAMILIES[value] === SOUND_FAMILIES[family] ? NOT_MET : 0
  }
  return {
    ...{ grade, ...isOfIt({ grade }, family) },
    why: (card) => {
      const { value } = card.entry.family
      if (value === family) return family
      const isAsWell =
        asWell.includes(value) || isByEach?.(card) === true || isByOther?.(card) === true
      return called(card) ?? byChord?.(card) ?? (isAsWell ? value : '')
    },
  }
}

export const familyWish = (asked: AskedFamily): Wish => ({
  ...{ weight: WEIGHT.thing, word: asked.word, of: 'thing' },
  ...ofFamily(asked),
})

/** What is of a family, or is called by any word for it. */
export const isOfIt = (
  { grade }: Pick<Wish, 'grade'>,
  family: SoundFamily | SoundGroup,
): Pick<Wish, 'called' | 'isApart'> => ({
  called: (card) => (grade(card) > NOT_MET || saysFamily(card, family) ? 'so' : null),
  isApart: true,
})

/** Any of a group, or what is called by the word for it: nobody has to know what plays a melody that is called one. */
export function groupWish(group: SoundGroup, called?: { word: string; weight: number }): Wish {
  const isCalled = called && calling(called.word)
  const asked = called ? stems([called.word]) : ''
  const isMember = ({ entry }: Card): boolean => SOUND_FAMILIES[entry.family.value] === group
  // A pack of melodic house has drums as well, and those are no melody for its title.
  const isTitle = ({ entry, name }: Card): boolean =>
    ['drums', 'effects'].includes(SOUND_FAMILIES[entry.family.value]) && !name.includes(asked)
  const grade = (card: Card): number =>
    isMember(card) || (isCalled?.(card) && !isTitle(card)) ? 1 : 0
  return {
    ...{ weight: called?.weight ?? WEIGHT.thing, word: group, of: 'thing' },
    ...{ grade, ...isOfIt({ grade }, group), names: { word: called?.word ?? group } },
    why: (card) => (isMember(card) ? card.entry.family.value : ''),
  }
}

/** What was recorded out in the world, or made to be taken for it. */
const OF_THE_WORLD: readonly SoundFamily[] = [
  ...(['ambience', 'foley', 'effect', 'texture', 'noise', 'impact'] as const),
]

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
/** What is called by a longer word that is made of the one that was asked for. */
const MUCH_ALIKE = 0.7
/** What a piano that is called after the rain is worth as rain: under a half, which is none. */
export const CALLED_AFTER = 0.4
/**
 * What is only near to a word that is measured: less than what measures so, and more than what
 * does not. And near to a kind of instrument is another one, which goes for it as any other of
 * its family does and comes before those.
 */
const [NEAR_FIGURE, NEAR_KIND] = [0.4, 0.18]
/** What is called a horn is nearer to a french one than all other brass, though not known to be one. */
const MAY_BE_THAT = 0.24
/** What says nothing of a word is worth, where what it could say as well is the opposite. */
export const NOT_SAID = 0.15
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
 * for one of so few letters that half of all words do, and for a kind of music. The stem of "phone"
 * begins more than that.
 */
function beginningOf(word: string): string | null {
  const asked = stems([word])
  if (asked.length <= 5 || isStyle(word)) return null
  const last = word.slice(word.lastIndexOf(' ') + 1)
  if (MADE_OF_ANOTHER.test(last)) return asked.trimEnd()
  return asked.slice(0, -stem(last).length - 1) + singular(last)
}

/** Whether a word is said of an entry by its folders alone. */
export const isOfFolder = ({ folders, name }: Card, asked: string): boolean =>
  folders.includes(asked) && !name.includes(asked)

/** What goes round at a tempo that somebody gave it is music. One that was only measured, steps have as well. */
const isInTime = ({ entry }: Card): boolean =>
  entry.type === 'sound' &&
  entry.loop.value &&
  [entry.tempo, entry.beats].some((fact) => fact !== null && fact.from !== 'sound')

/** Whether an entry is of another group than a family is. Of what nobody knows, music is no rain. */
function isNoneOf(card: Card, family: SoundFamily): boolean {
  const [group, asked] = [SOUND_FAMILIES[card.entry.family.value], SOUND_FAMILIES[family]]
  return group === 'unknown' ? asked === 'effects' && isInTime(card) : group !== asked
}

/** What a word says of what is asked for, and what it weighs. */
interface About extends Pick<Wish, 'weight' | 'of' | 'meant'> {
  /** The family that it names a kind of, where it does: a cello is of the strings. */
  readonly kindOf?: SoundFamily
  /** Whether it is for a thing of the world, such as rain, which music is called after, or for what one does. */
  readonly isOfWorld: boolean
  /** Whether it is itself what is asked for, and not what that is like: no bright sound is a glass. */
  readonly isThing?: boolean
  /** The group of the thing that it is said of, and the stems of all words that are asked for. */
  readonly beside?: SoundGroup
  readonly asked?: ReadonlySet<string>
  /** Whether another of that family is near to it, as the stab of any brass is to one of a trumpet. */
  readonly isLoose?: boolean
  /** Whether it alone says what the thing is, and its family does not: a door and a footstep are both foley. */
  readonly isAlone?: boolean
  /** Whether it is said of something beside the thing: the short room of a snare. */
  readonly isBeside?: boolean
  /** Whether a style or a way of playing was asked for as well, which counts for more than a figure. */
  readonly isStyled?: boolean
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
  {
    kindOf,
    isOfWorld,
    isThing = false,
    beside,
    asked: all,
    isLoose = false,
    isAlone,
    isBeside,
    isStyled,
    ...rest
  }: About,
): Wish {
  const called = calling(word)
  const opposite = oppositeOf(word)
  const isOpposite = opposite === undefined ? undefined : calling(opposite)
  const others = alikeTo(word)
  const calledAlike = calling(...others)
  const isAgainst = sayingAgainst(word)
  // Whether there is something else that a name can say: one that says neither can be it as well,
  // though of a violin that nobody calls plucked it is not told that it is.
  const hasOpposite = isOpposite !== undefined || isAgainst !== null
  const isUntold = isLoose || (hasOpposite && !isWayOfPlaying(word))
  // In every name of the library, so for all of them at once.
  const alike =
    others.length > 0 ? new RegExp(others.map((other) => stems([other])).join('|')) : null
  const isGeneral = kindOf && byLastWord(word, kindOf)
  const isOther = (card: Card): boolean => kindOf !== undefined && isNoneOf(card, kindOf)
  // What is neither of the kind that the word names nor of the one that it is said of has it in a
  // title alone. A voice can be that of the man who walks.
  const isInTitle = (card: Card): boolean =>
    isNoneOf(card, kindOf ?? 'effect') && SOUND_FAMILIES[card.entry.family.value] !== beside
  const most = (card: Card): number => (isOfWorld && isOther(card) ? CALLED_AFTER : 1)
  const asked = stems([word])
  const letters = beginsOf(asked)
  const [start, beginning] = [asked.trimEnd(), beginningOf(word)]
  const has = ({ tags, name }: Card, text: string): boolean =>
    tags.includes(text) || name.includes(text)
  // What a longer word that is made of this one is worth.
  const longer = (card: Card): number =>
    beginning !== null && has(card, start) && has(card, beginning)
      ? Math.min(MUCH_ALIKE, most(card))
      : 0
  const by =
    kindOf === undefined && !isThing
      ? measuring(word, sounds, { isStyled, isBeside })
      : NOT_MEASURED
  const said = characterOf(word)
  const figures = said.length > 0 ? said : figuresOf(word)
  const worth = {
    group: beside,
    // What a word for how something feels says is said by no other as well.
    same: said.length > 0 || others.length > 0 ? ALIKE : SAME,
    near: kindOf !== undefined && !isAlone ? NEAR_KIND : figures.length > 0 ? NEAR_FIGURE : NEAR,
  }
  const inOther = inOtherWords(word, { ...worth, asked: all })
  // What the request says as well counts by itself, and what is called by it is still called so.
  const isTwice = isSaidTwice(word, { group: beside, asked: all })
  const inAny = isTwice ? inOtherWords(word, worth) : inOther
  const isMeasure = isPlain(word)
  const isFamily = Object.hasOwn(SOUND_FAMILIES, word)
  return {
    ...rest,
    word,
    ...(kindOf !== undefined && isUntold && { mayBe: MAY_BE }),
    isApart: hasOpposite || isFamily || isTwice,
    ...(isOfWorld && { most: (card) => (isInTitle(card) ? NOT_SAID : 1) }),
    called: (card) => {
      if (called(card) !== null || card.entry.family.value === word) return 'so'
      if (isFamily && saysFamily(card, word)) return 'so'
      if (isMeasure && by.grade(card) > NOT_MET) return 'so'
      if (card.folders.includes(asked) || card.also.some((one) => one.stems.includes(asked))) {
        return 'so'
      }
      const other = inOther.grade(card)
      const isAlike =
        inAny.grade(card) > NEAR ||
        (alike !== null && (alike.test(card.name) || alike.test(card.tags)))
      // A synth that is called a gate says nothing of a door.
      if (isAlike && !isOther(card)) return 'so'
      return isAlike || other > 0 || longer(card) > 0 ? 'near' : null
    },
    grade: (card) => {
      const { value, sure } = card.entry.family
      const canBe = mayHave(card, letters)
      // Where not even its beginning is, the whole word need not be looked for.
      const begins = canBe && has(card, start)
      if (begins && called(card) !== null) {
        // A tag can be of the folder alone.
        const its = isOfFolder(card, asked) && isOther(card) ? CALLED_AFTER : most(card)
        return Math.min(its, by.named(card))
      }
      if (value === word) return trust(sure)
      if ((isOpposite && isOpposite(card) !== null) || isAgainst?.(card)) return 0
      const other = inOther.grade(card)
      // A word for what it is not of is said of a title in other words as well.
      const also = other === 0 ? 0 : Math.min(isOther(card) ? CALLED_AFTER : most(card), other)
      if (canBe && card.folders.includes(asked)) {
        return Math.max(also, Math.min(isOther(card) ? CALLED_AFTER : IN_FOLDER, by.named(card)))
      }
      if (alike?.test(card.name) || alike?.test(card.tags)) return Math.max(also, ALIKE)
      const mayBeIt = hasOpposite || (isLoose && value === kindOf)
      const least = isGeneral?.(card) ? MAY_BE_THAT : mayBeIt ? NOT_SAID : 0
      return Math.max(also, begins ? longer(card) : 0, by.grade(card), least)
    },
    why: (card) => {
      const how = called(card)
      if (how !== null) return how
      if (card.entry.family.value === word) return word
      if (card.folders.includes(asked)) return `in a folder called ${word}`
      const isByOther = inOther.grade(card) > Math.max(by.grade(card), longer(card))
      const like = calledAlike(card) ?? (isByOther ? inOther.called(card) : null)
      if (like !== null) return like
      if (by.grade(card) === 0) return `named much like ${word}`
      // Only of a word that means what was measured is it known that the sound is so.
      const isSo = isMeasure && !isBeside
      return `${isSo ? `${word}: ` : ''}${by.why(card)} than most of its kind`
    },
  }
}
