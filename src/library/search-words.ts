// What some words say in a request that they do not say in a name. Whoever asks for a riff
// wants something that goes on, and a file that is called one may have been played once and be
// over. And what is asked for may be a thing out in the world, such as a train, which the
// table of ./words.ts has no word for: such a word is known by what it is not.

import { isOfKey } from './name-pieces'
import { type SoundFamily } from './types'
import { isWayOfPlaying } from './same-words'
import { alikeTo, characterOf, isMatter, meaningOf, singular, stem } from './words'

const setOf = (words: string): ReadonlySet<string> => new Set(words.split(' '))

// --- Whether it goes on -----------------------------------------------------------------------

const GOES_ON = setOf(
  'groove phrase lick riff melody pattern progression bassline arp arpeggio sequence',
)
// Of a note, and not of notes, which are as often those of a whole line.
const IS_STRUCK = setOf('single singles stab stabs note')
/** What says how long a note is in a bar, and so which notes a line is played in: "eighth", "16th", "1/8". */
const NOTE_VALUES = setOf('quarter eighth sixteenth triplet dotted th nd 4 8 16 32')

/**
 * Whether a request with this word is for something that goes on, or for something that is struck
 * once. Undefined where it says neither. `before` is the word that it comes after.
 */
export function asksToGoOn(word: string, before = ''): boolean | undefined {
  if (GOES_ON.has(singular(word))) return true
  const isValue = word === 'note' && NOTE_VALUES.has(before)
  return IS_STRUCK.has(word) && !isValue ? false : undefined
}

/**
 * Whether a word says something that a sound can be called by. That it goes on, or that it is a
 * note, is told by what it is, and a "track" is what a sound is for.
 */
export const isLookedFor = (word: string): boolean =>
  isWayOfPlaying(word) ||
  (asksToGoOn(word) === undefined && singular(word) !== 'note' && meaningOf(word)?.nothing !== true)

/** Words for whatever of a family goes on, and for nothing more: a bass that does plays a bassline. */
const WHATEVER_GOES = setOf('bassline groove')

/** Whether the tag of a family says no more than that it goes on, as "bassline" does. */
export const isWhateverGoes = (tag: string): boolean => WHATEVER_GOES.has(tag)

// --- Which thing it is ------------------------------------------------------------------------

/**
 * Tags that are no word of a family by themselves, and beside it name a thing of its own: an
 * upright bass is another instrument than a bass guitar, and a closed hat is any hat, closed.
 */
const OWN = setOf('upright roll reverse')

/**
 * Whether the tag of a family names a kind of it that is a thing of its own, as "cello" and
 * "snap" do, and not what one of them is like, as "closed" and "white" do.
 */
export const isThingOf = (family: SoundFamily, tag: string): boolean =>
  OWN.has(tag) || (!isWhateverGoes(tag) && meaningOf(tag)?.family === family)

/**
 * What a whole family is, or much of it, and little of it says: a cello is of the strings, few
 * bass guitars are called more than a bass, any bass plays low, and any voice can be sung or
 * chopped up.
 */
const UNSAID: ReadonlySet<string> = new Set([
  ...['female', 'male', 'singing', 'chop', 'acapella', 'backing'],
  ...['string', 'horn', 'grand', 'bass guitar', 'sub', 'hand drum', 'strum'],
])

/**
 * Whether what does not say that it is of a kind is most likely none, as a brass that does not
 * say so is no trombone. A vocal that does not may be a woman's, or sung.
 */
export const saysSo = (kind: string): boolean => !UNSAID.has(kind)

/** Words that exclude each other where they are said of one thing. */
const PAIRS =
  'open closed, female male, acoustic electric, dry wet, high low, long short, bright dark, soft hard'
const OPPOSITES: ReadonlyMap<string, string> = new Map(
  PAIRS.split(', ').flatMap((pair): [string, string][] => {
    const [one, other] = pair.split(' ')
    return [
      [one, other],
      [other, one],
    ]
  }),
)

/** The word that says the opposite of another: what is called "open" is not closed. */
export const oppositeOf = (word: string): string | undefined => OPPOSITES.get(word)

/** Whether a word says how something feels or measures: "warm", "sad". */
export const isMood = (word: string): boolean =>
  characterOf(word).length > 0 || alikeTo(word).length > 0

/** Words that mean what is measured for them and nothing more. What is warm or dusty is not only darker. */
const PLAIN = new Set(
  'dark bright short long ringing loud quiet soft fast slow'.split(' ').map(stem),
)
export const isPlain = (word: string): boolean => PLAIN.has(stem(word))

/** How an instrument makes its sound, each of which excludes the others. */
const MADE = setOf('acoustic electric synth')

/**
 * Whether a word says which of a family is meant, and is no name of it by itself: an electric
 * bass, an open hat. A mood says only what that is like.
 */
export const saysWhich = (word: string): boolean =>
  MADE.has(word) || (oppositeOf(word) !== undefined && !isMood(word))

/** Whether what has a tag is not what a word says that it is: no electric guitar is an acoustic one. */
export const isOtherThan = (word: string, tag: string): boolean =>
  oppositeOf(word) === tag || (word !== tag && MADE.has(word) && MADE.has(tag))

// --- A thing in the world ---------------------------------------------------------------------

const WHEN = setOf('night background ambient')
/**
 * Whether a word for a place says when something is there or how near, and is what was asked
 * for only where nothing else is: crickets at night are crickets.
 */
export const saysWhen = (word: string): boolean => WHEN.has(word)

/** Kinds of music, which nobody can record out in the world. In a name each is a word like any other. */
const STYLES = setOf(
  'house techno trance trap garage dubstep grime drill electro breakbeat hardcore jungle jazz funk soul ' +
    'disco blues rock metal punk pop folk country latin reggae dub bossa samba salsa afro gospel ' +
    'classical cinematic industrial minimal downtempo',
)

/** Whether a word is one for a kind of music: "techno", which is no part of "technology". */
export const isStyle = (word: string): boolean => STYLES.has(word)

/** Whether a word for a place is that and nothing else. The night is a mood as well, and jungle a kind of music. */
export const isPlace = (word: string): boolean => !saysWhen(word) && !STYLES.has(word)

/** Words that end as what something does and are the names of things. */
const NO_DOING = setOf('morning evening lightning ceiling wedding')
/** Whether a word says what a thing does, and not which: "passing", "barking". A string and a spring do nothing. */
export const isDoing = (word: string): boolean => /[aeiouy].*ing$/.test(word) && !NO_DOING.has(word)

/** Words for what is heard of a thing. A bass growls as well, and what pops may be a song. */
const HEARD = setOf(
  'hissing scraping rattling creaking squeaking dripping crackling buzzing humming rumbling ticking ' +
    'clicking clinking clanging jingling tapping knocking banging thudding splashing bubbling pouring ' +
    'sizzling rustling whistling howling roaring chirping croaking screeching snapping cracking ' +
    'crunching beeping',
)
/**
 * Whether what a thing does is a sound with a name of its own: what scrapes goes for a metal
 * that is scraping as well. What is passing may be anything.
 */
export const isHeard = (word: string): boolean => HEARD.has(word)

/** Whether a word that says nothing of any sound may be the name of a thing in the world, as "train" and "glass" are, and is no kind of music. */
export const canBeThing = (word: string): boolean =>
  meaningOf(word) === undefined && !STYLES.has(word) && (!isMood(word) || isMatter(word))

/** Things that a person can go and record, and that songs are called after as often. */
const OF_THE_WORLD = setOf(
  'train railway railroad subway metro tram locomotive truck motorcycle motorbike bus tractor ' +
    'vehicle automobile motor plane airplane aircraft jet helicopter boat ship ferry bicycle bike ' +
    'elevator escalator clock timer ringtone horse cow kitten puppy bee snow ice leaf leave tree ' +
    'garden farm zoo road highway motorway sidewalk town downtown kitchen factory airport ' +
    'supermarket mall shop fountain lightning stair foot feet shoe boot gravel ' +
    'wolf wolve owl lion tiger bear frog toad cicada crow raven seagull gull pigeon duck goose geese ' +
    'rooster chicken hen pig sheep goat donkey camel monkey elephant snake whale dolphin eagle hawk ' +
    'mouse mice rat squirrel mosquito ambulance firetruck taxi lawnmower mower chainsaw hammer ' +
    'printer fridge refrigerator dishwasher microwave kettle toaster blender vacuum hairdryer ' +
    'toilet shower bathtub sink faucet sword knife pistol rifle cannon bomb grenade ' +
    'church school hospital hotel museum volcano earthquake cough sneeze',
)

/** Whether a word that says nothing of any sound names a thing in the world: a train, and no amber. */
export const isOfWorld = (word: string): boolean => OF_THE_WORLD.has(singular(word))

/**
 * Whether a word says something of a sound: what it is, what it is like, which of them it is, or
 * what in the world makes it. Names that people give are made of others as well: "own", "main".
 */
export function saysWhat(word: string): boolean {
  const meaning = meaningOf(word)
  return (
    (meaning !== undefined && meaning.nothing !== true) ||
    isStyle(word) ||
    isMood(word) ||
    isMatter(word) ||
    saysWhich(word) ||
    isOfWorld(word)
  )
}

/**
 * Whether a word only makes sense in what a sound is called, since it says nothing of any sound:
 * not its key, not how it is or how it goes on. A letter and a number may be anything.
 */
export const isOfName = (word: string): boolean =>
  /^\D{3,}$/.test(word) &&
  canBeThing(word) &&
  !isOfKey(word) &&
  !isPlain(word) &&
  asksToGoOn(word) === undefined &&
  oppositeOf(word) === undefined
