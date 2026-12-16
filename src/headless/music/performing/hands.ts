// What each hand does where a document says only whose hand it is. A piano has
// two hands that do not land together and a pedal to hold what it lets go. A
// section of strings has many bows that never land together at all and no two
// of them begin a note at the same instant. A wind has one breath and bends
// time more than anything else does. A kit keeps time for everybody, so almost
// nothing is done to it.
//
// The numbers here are shares: 1 is as far as the figures in `timing.ts`,
// `touch.ts` and `bend.ts` go, and those are what was measured of players.

import { type HandName, type Performing, type PlayerAt } from './types'

/** The share of what was measured that each hand takes of each thing. */
const HANDS: Readonly<Record<HandName, Omit<Performing, 'hand'>>> = {
  /** Two hands, a line that carries, and a pedal: everything at once. */
  piano: {
    ...{ amount: 1, lead: 1, spread: 1, voice: 1, bend: 1, close: 1, length: 1, contour: 1 },
    depth: 1,
  },
  /** A keyboard that is not a piano: it lands more nearly together and holds its notes as written. */
  keys: {
    ...{ amount: 1, lead: 0.6, spread: 0.5, voice: 0.7, bend: 0.5, close: 0.7 },
    ...{ length: 0.5, contour: 0.6, depth: 0.6 },
  },
  /** Bows: they begin a note slowly, so they lie furthest apart and bend time most. */
  strings: {
    ...{ amount: 1, lead: 1.2, spread: 1.6, voice: 1, bend: 1.2, close: 1.2 },
    ...{ length: 1.4, contour: 0.5, depth: 0.6 },
  },
  /** One breath: it carries the line by itself, so there is nothing to stand over and nothing to spread. */
  winds: {
    ...{ amount: 1, lead: 0, spread: 0, voice: 0, bend: 1.3, close: 1.2 },
    ...{ length: 1.2, contour: 0.8, depth: 0.6 },
  },
  /** A hand over the strings: the spread is what a strum is, and it is wide. */
  guitar: {
    ...{ amount: 1, lead: 0.5, spread: 2, voice: 0.8, bend: 0.6, close: 0.8 },
    ...{ length: 0.8, contour: 0.6, depth: 0.8 },
  },
  /** Plucked one note at a time: harp, pizzicato, a mallet. */
  plucked: {
    ...{ amount: 1, lead: 0.8, spread: 1.2, voice: 0.9, bend: 0.5, close: 0.8 },
    ...{ length: 0.3, contour: 0.7, depth: 0.8 },
  },
  /** A kit keeps time for everybody else: it is not bent, and its own hands are in `feel`. */
  drums: {
    ...{ amount: 1, lead: 0, spread: 0, voice: 0, bend: 0, close: 0, length: 0, contour: 0 },
    depth: 0,
  },
}

/** What a hand does, where nothing else is said. */
export const handOf = (hand: HandName): Performing => ({ hand, ...HANDS[hand] })

/**
 * What a hand makes of what was asked for: each share multiplied by the hand's
 * own. So `{"bend": 0.5}` is half of what a hand bends, and a wind, which has
 * no chord to spread, spreads nothing however much is asked for.
 */
export function byHand(performing: Performing, hand: HandName): Performing {
  const its = HANDS[hand]
  return {
    ...{ hand, amount: performing.amount * its.amount, lead: performing.lead * its.lead },
    ...{ spread: performing.spread * its.spread, voice: performing.voice * its.voice },
    ...{ bend: performing.bend * its.bend, close: performing.close * its.close },
    ...{ length: performing.length * its.length, contour: performing.contour * its.contour },
    depth: performing.depth * its.depth,
  }
}

/** What a kit and each of its drums is in the mix. */
const DRUMS: readonly string[] = ['drums', 'kick', 'snare', 'hats', 'percussion']
/** What rings by itself once it is struck, by what it is in the mix. */
const LET_RING: readonly string[] = ['pluck', 'bell']
/** Hands that hold what they play for as long as it is heard. */
const HOLDING: readonly HandName[] = ['strings', 'winds']

/**
 * Words in what a sound is called that say whose hand plays it, the first that
 * is there. They are whole words, since there is a strum in every instrument.
 * What is done with a string is said before what the string is of: a guitar can
 * be bowed, and a violin plucked.
 */
const BY_NAME: readonly (readonly [HandName, RegExp])[] = [
  ['strings', /\b(?:arco|bow(?:s|ed)?)\b/],
  ['guitar', /guitar|\b(?:strum\w*|uke|ukulele|banjo|sitar|tanpura)\b/],
  ['plucked', /\b(?:pizz\w*|pluck\w*|thumb\w*|harps?|koto|zither|dulcimer|kalimba)\b/],
  ['plucked', /\b(?:mallets?|marimba|vibes|vibraphone|(?:string|upright|double) bass)\b/],
  ['piano', /piano|\b(?:grand|upright|felt|tines?|rhodes|wurli\w*)\b/],
  ['keys', /\borgans?\b/],
  ['strings', /\b(?:strings?|violins?|violas?|cell(?:o|os|i)|bass section|orchestra)\b/],
  ['winds', /\b(?:flutes?|clarinets?|oboes?|bassoons?|sax\w*|pipes?|breath)\b/],
  ['winds', /\b(?:horns?|trumpets?|trombones?|tuba)\b/],
]

/** Whose hand plays a sound, where what it is called says so. */
export function handNamed(name: string): HandName | undefined {
  const words = name.toLowerCase().replace(/[^a-z]+/g, ' ')
  return BY_NAME.find(([, said]) => said.test(words))?.[0]
}

/** A string that is let ring has been plucked, and nothing that rings by itself is blown. */
export const asItRings = (hand: HandName | undefined, role: string): HandName | undefined =>
  hand !== undefined && HOLDING.includes(hand) && LET_RING.includes(role) ? 'plucked' : hand

/**
 * Whose hand plays a sound of which nothing more is known than what it is called
 * and what its part is in the mix. A kit is a kit whatever it is called.
 * Everything else that says nothing falls to `keys`, which does least.
 */
export function handFor(instrument: string, role: string, drums: boolean): HandName {
  if (drums || DRUMS.includes(role)) return 'drums'
  const named = asItRings(handNamed(instrument), role)
  return named ?? (LET_RING.includes(role) ? 'plucked' : 'keys')
}

/**
 * How a player performs, with the hand it is played by in it: the one its
 * document names, else the one its sound says, else the one its name says.
 * Nothing for whoever performs nothing.
 */
export function handed({
  performing,
  hand,
  instrument,
  role,
  drums,
}: Omit<PlayerAt, 'part' | 'shape'>): Performing | undefined {
  if (performing === undefined) return undefined
  return byHand(performing, performing.hand ?? hand ?? handFor(instrument, role, drums))
}
