// Answers by number: to the places of a reel, and to the sounds of a trial.

import { listed, plainName } from '../names'
import { type ReelPlace, type ReelTruth, type TrialDocument, type TrialSound } from './kept'
import { type Claim, claimAt } from './labels'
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
  [...new Set(first)]
    .filter((number) => second.includes(number))
    .map((number) => `${number} is in "${one}" and in "${other}". Send it in one of the two.`)

// --- A reel --------------------------------------------------------------------------------------

/** For each place that was answered, whether they said yes. */
export type Answered = ReadonlyMap<number, boolean>

/** Reads the answers to a reel against the places that it has, or says what is wrong with them. */
export function answersIn(
  name: string,
  places: readonly ReelPlace[],
  { yes, no }: { readonly yes: readonly number[]; readonly no: readonly number[] },
): { readonly answered: Answered; readonly wrong: readonly string[] } {
  const all = [...yes, ...no].sort((a, b) => a - b)
  return {
    answered: new Map(all.map((number) => [number, yes.includes(number)])),
    wrong: [
      ...missingIn(name, 'place', places, [...yes, ...no]),
      ...inBoth(['yes', yes], ['no', no]),
    ],
  }
}

/** The answers to a reel as words on what the report says at each of its places. */
export const placeLabels = (
  places: readonly ReelPlace[],
  answered: Answered,
  claims: readonly Claim[],
): Label[] =>
  places.flatMap(({ number, question, at, code }) => {
    const heard = answered.get(number)
    if (heard === undefined) return []
    const claim = claimAt(claims, code, at)
    return {
      words: question,
      ...(code !== undefined && { code }),
      ...aboutOf(claim),
      number,
      ...(at && { at }),
      ...{ heard, told: claim?.told ?? false },
      // Without a code nobody can say what it is an answer to.
      ...(code === undefined && { aside: true as const }),
    }
  })

/** Who a claim is of, where that is one. */
const aboutOf = (claim: Claim | undefined): Pick<Label, 'about'> =>
  claim?.of.length === 1 ? { about: claim.of[0] } : {}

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
 * places, where they answered that place as they speak of the code.
 */
export function blindLabels(
  labels: readonly Label[],
  answers: readonly BlindAnswer[],
  claims: readonly Claim[],
): Label[] {
  const found = answers.flatMap(({ number, heard, truth, aside }) =>
    truth?.what === 'found' && !aside
      ? [{ number, heard, truth, ...aboutOf(claimAt(claims, truth.code, truth.at)) }]
      : [],
  )
  return [...new Set(labels.map(({ words }) => words))].flatMap((words): Label[] => {
    const its = labels.filter((label) => label.words === words)
    const there = found.filter(({ heard, about, truth }) =>
      its.some(
        (label) =>
          label.code === truth.code &&
          label.heard === heard &&
          (about === undefined || label.about === undefined || label.about === about),
      ),
    )
    return there.length > 0
      ? there.map(({ number, heard, about, truth: { code, at } }) => ({
          ...{ words, code, ...(about !== undefined && { about }), number, at },
          ...{ heard, told: true },
        }))
      : its.map((label) => ({ ...label, aside: true as const }))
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

/** A number, alone or with a sign and words behind it: `2`, `#2`, `2: too bright`. */
const NUMBERED = /^#?(\d{1,4})(?:\s*(?:[:;,.)–—]|\s-+\s)\s*(.*\p{L}.*))?$/su
/** A name with words behind it. The id of a sound has a colon as well, and no space after it. */
const NAMED = /^(.+?):\s+(.+)$/su

/** Which sounds of a trial a text names, and what else is in it. */
function namedIn(
  text: string,
  sounds: readonly TrialSound[],
): { readonly number?: number; readonly its: readonly TrialSound[]; readonly words?: string } {
  const [, written, behind] = NUMBERED.exec(text) ?? []
  if (written !== undefined) {
    const number = Number(written)
    return { number, its: sounds.filter((each) => each.number === number), words: behind }
  }
  const called = (name: string): readonly TrialSound[] =>
    sounds.filter(({ id, preset, name: its }) =>
      [id, preset, its].some((each) => each !== undefined && plainName(each) === plainName(name)),
    )
  const [, name = '', words] = NAMED.exec(text) ?? []
  const whole = called(text)
  return whole.length > 0 || name === '' ? { its: whole } : { its: called(name), words }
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
      its.map(({ number, id, preset, name: called }) => ({
        ...{ number, id, ...(preset !== undefined && { preset }), name: called, liked: isLiked },
        ...(words !== undefined && { words }),
      })),
    )
  const others = (all: ReturnType<typeof read>): string[] =>
    all.flatMap(({ its, number, text }) => (its.length === 0 && number === undefined ? [text] : []))
  const asked = [...yes, ...no]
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
      ...inBoth(['liked', numbersIn(yes)], ['wrong', numbersIn(no)]),
      ...inBoth(['liked', numbersIn(yes)], ['reject', numbersIn(never)]),
    ],
  }
}
