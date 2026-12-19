// Answers by number: to the places of a reel, and to the sounds of a trial.

import { listed, plainName } from '../names'
import { type Moment, PROBLEMS } from '../report'
import { type Claim, claimAt, isOtherBand } from './claims'
import {
  numberedIn,
  type ReelPlace,
  type ReelTruth,
  type TrialDocument,
  type TrialSound,
} from './kept'
import { namesIn } from './reading'
import { type BlindAnswer, type Choice, type Label } from './verdicts'

interface Numbered {
  readonly number: number
}

/** The numbers that something has, as they are told: `1 to 4`. */
export function numbersSaid(all: readonly Numbered[]): string {
  const numbers = all.map(({ number }) => String(number))
  return numbers.length > 2 ? `${numbers[0]} to ${numbers.at(-1)}` : listed(numbers)
}

/** What there is to say of numbers that something does not have. */
const missingIn = (
  name: string,
  what: 'place' | 'number',
  has: readonly Numbered[],
  asked: readonly number[],
): string[] => {
  const missing = [...new Set(asked)].filter((each) => !has.some(({ number }) => number === each))
  if (missing.length === 0) return []
  return [`${name} has no ${what} ${listed(missing.map(String))}. It has ${numbersSaid(has)}.`]
}

/** What there is to say of numbers that are in two lists of which only one can be meant. */
const inBoth = (
  [one, first]: readonly [list: string, numbers: readonly number[]],
  [other, second]: readonly [list: string, numbers: readonly number[]],
): string[] =>
  first
    .filter((number) => second.includes(number))
    .map((number) => `${number} is in "${one}" and in "${other}". Send it in one of the two.`)

// --- A reel --------------------------------------------------------------------------------------

/** What a person said to the places of a reel, by their numbers. */
export interface Numbers {
  readonly yes: readonly number[]
  readonly no: readonly number[]
  /** Where they cannot tell. */
  readonly unsure: readonly number[]
}

/** For each place that has a yes or a no, whether it is a yes. */
export type Answered = ReadonlyMap<number, boolean>

/** Reads the answers to a reel against the places that it has, or says what is wrong with them. */
export function answersIn(
  name: string,
  places: readonly ReelPlace[],
  { yes, no, unsure }: Numbers,
): { readonly answered: Answered; readonly wrong: readonly string[] } {
  const all = [...yes, ...no].sort((a, b) => a - b)
  return {
    answered: new Map(all.map((number) => [number, yes.includes(number)])),
    wrong: [
      ...missingIn(name, 'place', places, [...yes, ...no, ...unsure]),
      ...inBoth(['yes', yes], ['no', no]),
      ...inBoth(['yes', yes], ['unsure', unsure]),
      ...inBoth(['no', no], ['unsure', unsure]),
    ],
  }
}

/** The answers to a reel as words on what the report says at each of its places. */
export const placeLabels = (
  places: readonly ReelPlace[],
  answered: Answered,
  claims: readonly Claim[],
): Label[] =>
  places.flatMap(({ number, question, at, code, near = false }) => {
    const heard = answered.get(number)
    if (heard === undefined) return []
    // What the report only came near to is none of what it says, also where it says the same of another part.
    const asked = near ? claims.filter(({ told }) => !told) : claims
    const claim = claimAt(asked, code, at, question)
    return {
      words: question,
      ...(code !== undefined && { code }),
      ...aboutOf(claim),
      number,
      ...(at && { at }),
      ...{ heard, told: claim?.told === true },
      // Without a code nobody can say what it is an answer to.
      ...(code === undefined && { aside: true as const }),
    }
  })

/** Who a claim is of, where that is one. */
const aboutOf = (claim: Claim | undefined): Pick<Label, 'about'> =>
  claim?.of.length === 1 ? { about: claim.of[0] } : {}

/** How far what a reel asks about can lie behind where its place ends, in seconds. A choice: a place is cut to go on until it is heard. */
const BEHIND_SEC = 4

/**
 * Whether what is called as the piece of a reel can be the one it was cut from.
 * Another one can have got that name since. Its report then has nothing of what
 * the reel asks about at the times it asks about it. What is worth a look can be
 * gone from the report of the very same piece as well, since it can go by other
 * recordings by now. What is wrong with a piece stays, so a reel that asks for
 * none of that has nothing to say against it.
 */
export function canBeCutFrom(
  claims: readonly Claim[],
  places: readonly Pick<ReelPlace, 'code' | 'at'>[],
): boolean {
  const isThere = (its: Moment, { seconds, lasts = 0 }: Moment): boolean =>
    its.seconds <= seconds + lasts + BEHIND_SEC &&
    its.seconds + (its.lasts ?? 0) >= seconds - BEHIND_SEC
  return (
    !places.some(({ code = '' }) => Object.hasOwn(PROBLEMS, code)) ||
    places.some(({ code, at }) =>
      claims.some(
        (claim) =>
          claim.code === code &&
          (!at || claim.at.length === 0 || claim.at.some((its) => isThere(its, at))),
      ),
    )
  )
}

// --- A blind reel ---------------------------------------------------------------------------------

/** The answers to a blind reel, each with what its place was. `isLate` is for those that came after that was told. */
export const blindAnswers = (
  answered: Answered,
  truth: readonly ReelTruth[],
  isLate: boolean,
): BlindAnswer[] =>
  [...answered].map(([number, heard]) => {
    const its = truth.find((each) => each.number === number)
    return { number, heard, ...(its && { truth: its }), ...(isLate && { aside: true as const }) }
  })

/**
 * Words that were said of a blind reel. A place of it can be spoilt, so they
 * count for nothing. One kind does: a code that the report says at one of its
 * places, or came near to there, where they answered that place as they speak of
 * the code.
 */
export function blindLabels(
  labels: readonly Label[],
  answers: readonly BlindAnswer[],
  claims: readonly Claim[],
): Label[] {
  const found = answers.flatMap(({ number, heard, truth, aside }) => {
    const claim = truth && claimAt(claims, truth.code, truth.at, truth.said)
    return truth?.what === 'found' && claim && !aside
      ? [
          {
            ...{ claim, number, heard, truth },
            ...aboutOf(claim),
            along: claim.along ?? [],
            told: claim.told,
          },
        ]
      : []
  })
  const read = labels.map((label) => ({
    label,
    there: found.filter(
      ({ claim, heard, about, along, truth: { code, at } }) =>
        label.code === code &&
        label.heard === heard &&
        !isOtherBand(claim, label.about) &&
        [undefined, at.section ?? label.section].includes(label.section) &&
        // Where the report says it of nobody, or of several, it is in the place whoever they name.
        (about === undefined || [about, ...along].some((name) => name === label.about)),
    ),
  }))
  return read.flatMap(({ label, there }): Label[] => {
    const { words, about: whom } = label
    if (there.length > 0) {
      return there.map(({ number, heard, told, about, truth: { code, at } }) => ({
        ...{ words, code, ...(about !== undefined && { about: whom }), number, at },
        ...{ heard, told },
      }))
    }
    // Words that name nobody are of each that the report says it of, and one of those can be in the reel and the others not.
    const isNamed = whom !== undefined && namesIn(words, [whom]).length > 0
    const isOfOther = read.some((its) => its.label.words === words && its.there.length > 0)
    return isOfOther && !isNamed ? [] : [{ ...label, aside: true }]
  })
}

// --- A trial --------------------------------------------------------------------------------------

/** What a person liked in a trial, what they did not, and what they never want again. */
export interface Liking {
  readonly liked: readonly string[]
  readonly wrong: readonly string[]
  readonly reject: readonly string[]
}

/** What they come to. `other` holds the words that name none of its sounds. */
export interface Choices {
  readonly sounds: readonly Choice[]
  readonly other: { readonly liked: readonly string[]; readonly wrong: readonly string[] }
  readonly wrong: readonly string[]
}

/** A number, alone or with a sign and words behind it: `2`, `#2`, `2.`, `2: too bright`. */
const NUMBERED = /^#?(\d{1,4})(?:\.|\s*(?:[:;,.)–—]|\s-+\s)\s*(.*\p{L}.*))?$/su
/** A name with words behind it. The id of a sound has a colon as well, and no space after it. */
const NAMED = /^(.+?):\s+(.+)$/su

/** What a sound of a trial goes by. */
const namesOf = ({ id, preset, name }: TrialSound): readonly string[] =>
  preset === undefined ? [id, name] : [id, name, preset, `${id}: ${preset}`]

/** What an instrument is called that was heard with one of its presets, without that. */
const titleOf = ({ preset, name }: TrialSound): string =>
  preset === undefined ? name : name.replace(`: ${preset}`, '')

/** Which sounds of a trial a text names, and what else is in it. */
function namedIn(
  text: string,
  sounds: readonly TrialSound[],
): { readonly number?: number; readonly its: readonly TrialSound[]; readonly words?: string } {
  const [, written, behind] = NUMBERED.exec(text) ?? []
  if (written !== undefined) {
    const its = numberedIn(sounds, written)
    return { number: its.at(0)?.number ?? Number(written), its, words: behind }
  }
  function called(asked: string): readonly TrialSound[] {
    const isIt = (its: string): boolean => plainName(its) === plainName(asked)
    const all = sounds.filter((each) => namesOf(each).some(isIt))
    return all.length > 0 ? all : sounds.filter((each) => isIt(titleOf(each)))
  }
  const [, name = '', words] = NAMED.exec(text) ?? []
  const whole = called(text)
  return whole.length > 0 || name === '' ? { its: whole } : { its: called(name), words }
}

/** What they said of a sound that they liked and that something is wrong with, as it stands behind its number in "liked". */
function likedBut(liked = '', wrong = ''): string {
  if (liked.includes(wrong)) return liked
  const but = /\bbut\b/iu.test(`${liked} ${wrong}`) ? wrong : `but ${wrong}`
  return liked === '' ? but : `${liked}, ${but}`
}

/** Reads what a person chose in a trial against the sounds that it has. */
export function choicesIn(
  name: string,
  { sounds }: TrialDocument,
  { liked, wrong, reject }: Liking,
): Choices {
  const read = (texts: readonly string[]) =>
    texts.map((text) => ({ text, ...namedIn(text, sounds) }))
  const [yes, no, never] = [read(liked), read(wrong), read(reject)]
  const numbersIn = (all: ReturnType<typeof read>): number[] =>
    all.flatMap(({ its }) => (its.length === 1 ? [its[0].number] : []))
  const chosen = (all: ReturnType<typeof read>, isLiked: boolean): Choice[] =>
    all.flatMap(({ its, words }) =>
      its.map(({ number, id, preset, content, digest, name: called }) => ({
        ...{ number, id, ...(preset !== undefined && { preset }) },
        ...(content !== undefined && { content }),
        ...(digest !== undefined && { digest }),
        ...{ name: called, liked: isLiked, ...(words !== undefined && { words }) },
      })),
    )
  const others = (all: ReturnType<typeof read>): string[] =>
    all.flatMap(({ its, text }) => (its.length === 0 ? [text] : []))
  const asked = [...yes, ...no]
  const both = inBoth(['liked', numbersIn(yes)], ['wrong', numbersIn(no)])
  const buts = yes.flatMap(({ its: [sound, ...more], words }) => {
    const bad = no.find(({ its }) => its.length === 1 && more.length === 0 && its[0] === sound)
    const said = bad ? likedBut(words, bad.words) : ''
    return said === '' ? [] : [`${sound.number}: ${said}`]
  })
  const how =
    buts.length === 0
      ? ''
      : ` One that is fine but for something goes into "liked" with their words behind the number: "liked":${JSON.stringify(buts)}.`
  return {
    sounds: [...chosen(yes, true), ...chosen(no, false)],
    other: { liked: others(yes), wrong: others(no) },
    wrong: [
      ...missingIn(
        name,
        'number',
        sounds,
        asked.flatMap(({ number }) => number ?? []),
      ),
      // An instrument can be in it with several of its presets.
      ...asked
        .filter(({ its }) => its.length > 1)
        .map(
          ({ its }) =>
            `${listed(its.map(({ number }) => String(number)))} of ${name} go by one name. Send the one they mean by its number.`,
        ),
      ...both.map((line, n) => (n < both.length - 1 ? line : `${line}${how}`)),
      ...inBoth(['liked', numbersIn(yes)], ['reject', numbersIn(never)]),
    ],
  }
}
