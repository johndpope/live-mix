// Which word of a request names the thing. "Vinyl chords with a filter" are chords: the
// thing is the last that is named before the first "with", "for", "in", "of" and their
// like, and what stands beside it says which. Where nothing is named there, as in "the
// sound of rain", it is what comes next.
//
// What is said of the other things is said of those: a snare with a short room is no
// short snare.

import { SCENES } from './name-said'
import { type AskedFamily, readWords, type SearchWords } from './names'
import { ROLES } from './search-wish'
import { asksToGoOn, isDoing, isMood, saysWhen } from './search-words'
import { isMatter } from './words'

/** What stands between a thing and what else is said of it. A "bell-like" pad is one word more. */
const JOINT =
  /(?<![\w-])(with|without|for|in|on|of|from|like|through|into|under|over|behind|inside|at|near)(?![\w-])/i
/** After these comes what a thing does: an open hat that rings. */
const DOES = /(?<![\w-])(?:that|which|who)(?![\w-])/i
/** After these comes what a thing is played on: a stab from an organ is an organ stab. */
const PLAYED_ON = /^(?:from|on|of|through)$/i
/** Words for a form that any thing can have. They name it only where nothing else does. */
const FORMS = new Set('hit shot sample sound recording take'.split(' '))
/** Whether a word is one for a form, such as "hit". */
export const isForm = (word: string): boolean => FORMS.has(word)

export interface AskedThing {
  /** The families of the request, the one that is meant first. */
  readonly families: readonly AskedFamily[]
  /** The word for the thing, where it is of no family that the program knows: the clock of a "ticking clock". */
  readonly word?: string
  /** What is said of something that stands beside the thing. */
  readonly beside: ReadonlySet<string>
  /** What it is for and what it does, which no sound is called: the house track of a clap. */
  readonly purpose: ReadonlySet<string>
}

interface Stretch {
  /** The word before it. Empty for the first. */
  readonly joint: string
  readonly words: SearchWords
}

/** The stretches of a request between the words that join them. */
function stretchesOf(text: string): Stretch[] {
  const parts = text.split(JOINT)
  return parts.flatMap((part, i) =>
    i % 2 === 0 ? [{ joint: parts[i - 1] ?? '', words: readWords(part) }] : [],
  )
}

/** Whether a word can name a thing by itself: not how it is, nor what it does, nor a number. */
const canName = (word: string): boolean =>
  !/^\d/.test(word) &&
  !word.startsWith('no ') &&
  !isForm(word) &&
  !saysWhen(word) &&
  (!isMood(word) || isMatter(word)) &&
  !isDoing(word) &&
  asksToGoOn(word) === undefined

const names = ({ families, group, words }: SearchWords): boolean =>
  families.length > 0 || group !== null || words.some(canName)

/**
 * What is asked for before what it is to feel like, and without when that is to be: chords for
 * the rain are chords, and so are vinyl chords. Crickets at night are crickets.
 */
function inOrder(families: readonly AskedFamily[]): readonly AskedFamily[] {
  const isWhen = ({ kind }: AskedFamily) => kind !== undefined && saysWhen(kind)
  const isThing = (one: AskedFamily) =>
    !isWhen(one) && (one.kind !== undefined || one.family !== 'ambience')
  const things = families.some(isThing) ? families.filter((one) => !isWhen(one)) : families
  const chords = things.find(({ family }) => family === 'stab')
  if (!chords || !SCENES.includes(things[0].family)) return things
  return [chords, ...things.filter((one) => one !== chords)]
}

/** Reads which word of a request names the thing. `words` is the whole of it, as it was read. */
export function thingOf(text: string, words: SearchWords): AskedThing {
  const all = stretchesOf(text)
  const at = Math.max(
    0,
    all.findIndex((stretch) => names(stretch.words)),
  )
  const first = all.at(at)
  const families = inOrder(words.families)
  if (!first) return { families, beside: new Set(), purpose: new Set() }
  const isFirst = ({ word }: AskedFamily) => first.words.families.some((one) => one.word === word)
  const mine = families.filter(isFirst)
  const others = families.filter((one) => !isFirst(one))
  // What a stab, a lead or a pad is played on is the thing, and the other is how.
  const isPlayedOn =
    mine.length > 0 &&
    mine.every(({ family }) => ROLES.includes(family)) &&
    all
      .slice(at + 1)
      .some(({ joint, words: its }) => PLAYED_ON.test(joint) && its.families.length > 0)
  const after = all.slice(at + 1)
  const later = after.map((stretch) => stretch.words.words)
  const isFor = after.map(({ joint }) => joint.toLowerCase() === 'for')
  const does = text.split(DOES).slice(1).join(' ')
  return {
    families: mine.length > 0 && !isPlayedOn ? [...mine, ...others] : families,
    word:
      families.length > 0 || words.group !== null
        ? undefined
        : first.words.words.filter(canName).at(-1),
    beside: new Set(later.flatMap((said) => said.slice(0, -1).filter((word) => isMood(word)))),
    purpose: new Set([
      ...later.flatMap((said, i) => (isFor[i] ? said : [])),
      ...(does === '' ? [] : readWords(does).words),
    ]),
  }
}
