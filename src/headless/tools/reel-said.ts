// What is answered about a reel: where it is, what to ask the person at each
// number, how what they say is sent on, and what was left out. A call that is
// shown can be sent as it stands, and asks about what it is said to.

import { asDocument, type ReelDocument } from '../listening/kept'
import { BLIND_QUESTION, type Claim, questionOfAll } from '../listening/questions'
import { type Choice, type Denied, type LeftOut, meantBy } from '../listening/reel'
import { listed } from '../names'
import { timeOf } from '../report/moments'
import { listedShort } from '../report/say'
import { counted, quoted } from '../say'
import { dataOf, fileLines } from './make'
import { type ToolAnswer } from './tool'
import { type KeptWork } from './works'

export const WHOLE = 'Let the person hear the whole of it'

/** Says what a person is asked at each number, and where that goes. `aside` is what else there is to say of it. */
export function plainAnswer(
  reel: KeptWork,
  document: ReelDocument,
  { left, ofAll, denied }: Choice,
  aside: readonly string[],
): ToolAnswer {
  const { places, of } = document
  const isOne = places.length === 1
  const said = places.filter(({ near }) => !near).map(({ number }) => String(number))
  const agrees = said.length === places.length ? ' A yes agrees with the report.' : agreesAt(said)
  return {
    text: [
      ...madeLines(reel, document, aside),
      ...places.map(
        ({ number, question, at, code, near }) =>
          `${number}.${at && code ? ` at ${timeOf(code, at)}` : ''}: ${question}${near ? NEAR : ''}`,
      ),
      `Give the person the file with the ${isOne ? 'question' : 'questions'}, and ask for ${ANSWERS}${isOne ? '' : ', by number'}.${agrees} ${answersTo(reel, document)}`,
      ...leftLines(of, left),
      ...deniedLines(of, denied),
      ...(ofAll.length > 0
        ? [
            `True of all of it, so asked about at no place: ${listed(codesOf(ofAll))}.${asksOfAll(ofAll).length > 0 ? ` Ask about the whole of ${of} as well:` : ''}`,
            ...ofAllLines(of, ofAll),
          ]
        : []),
    ].join('\n'),
    data: { ...dataOf(reel), ...asDocument(document) },
  }
}

const ANSWERS = 'yes, no or cannot tell'
const NEAR = ' (The report only came near to saying so: a yes means that it missed it.)'

const agreesAt = (numbers: readonly string[]): string =>
  numbers.length === 0 ? '' : ` A yes agrees with the report at ${listed(numbers)}.`

const madeLines = (
  { name, files, report }: KeptWork,
  { of, places: { length } }: ReelDocument,
  aside: readonly string[],
): string[] => [
  `${name} is made: ${report.whole.seconds.toFixed(1)} s cut out of ${of}, in ${counted(length, 'place')}. ${length === 1 ? 'One tick comes before it.' : 'As many ticks come before each as its number.'}`,
  ...fileLines(files),
  ...aside,
]

/** How the answers to a reel are sent on: a yes, a no and one they cannot tell in turn, for an example. */
function answersTo({ name }: KeptWork, { places }: ReelDocument): string {
  const numbers = places.map(({ number }) => number)
  const [unsure, yes, no] = [0, 1, 2].map((rest) => numbers.filter((n) => n % 3 === rest))
  const answers = {
    ...{ of: name, yes },
    ...(no.length > 0 && { no }),
    ...(unsure.length > 0 && { unsure }),
  }
  const others =
    no.length === 0
      ? ', or with "no" or "unsure" in place of "yes"'
      : unsure.length === 0
        ? ', and one they cannot tell in "unsure"'
        : ''
  return `Then keep what they say: keep_verdict with ${JSON.stringify(answers)}${others}.`
}

const codesOf = (claims: readonly Claim[]): string[] => [...new Set(claims.map(({ code }) => code))]

// --- What was left out ------------------------------------------------------------------------------

/** What is said of a section, and of no part. */
const OF_SECTIONS: readonly Claim['code'][] = ['empty_section', 'same_again']

/** A claim as it is told of: `hidden_part of "choir"`, `same_again of B`. */
function called(claim: Claim): string {
  const { code } = claim
  const { parts, sections } = meantBy(claim)
  if (parts.length > 0) return `${code} of ${listedShort(parts.map(quoted))}`
  return OF_SECTIONS.includes(code) ? `${code} of ${listed(sections)}` : code
}

/** The same with the time at which it is heard worst, where it has one. */
const heardAt = ({ claim, at }: Pick<Denied, 'claim' | 'at'>): string =>
  `${called(claim)}${at ? ` at ${timeOf(claim.code, at)}` : ''}`

/** What is heard somewhere and not asked about, why it is not, and the call that asks about it. */
function leftLines(of: string, left: readonly LeftOut[]): string[] {
  const line = (
    words: string,
    which: readonly LeftOut[],
    where: (each: LeftOut) => string = () => '',
  ): string[] =>
    which.length === 0
      ? []
      : [`${words} ${listedShort(which.map((each) => `${heardAt(each)}${where(each)}`))}.`]
  const beside = left.filter(({ number }) => number !== undefined)
  const only = [...new Set(left.flatMap(({ name }) => name ?? []))]
  const isAll = left.every(({ name }) => name !== undefined)
  return [
    ...line(
      'Heard in the place of another, and not asked about:',
      beside.filter(({ isHeard }) => isHeard),
      ({ number }) => `, in number ${number}`,
    ),
    ...line(
      'Too near to another for a place of its own:',
      beside.filter(({ isHeard }) => !isHeard),
      ({ number }) => `, beside number ${number}`,
    ),
    ...line(
      'There was no room for',
      left.filter(({ number }) => number === undefined),
    ),
    ...(only.length > 0
      ? [
          `make_reel with ${JSON.stringify({ of, only })} asks about ${isAll ? 'what was left out' : 'those that can be asked for alone'}.`,
        ]
      : []),
  ]
}

/** What they said no to before, a line for each version that they said it of, and the call that asks about it all the same. */
function deniedLines(of: string, denied: readonly Denied[]): string[] {
  const versions = [...new Set(denied.map((each) => each.of))]
  const only = [...new Set(denied.flatMap(({ name }) => name ?? []))]
  const isAll = denied.every(({ name }) => name !== undefined)
  const those = (all: readonly Denied[]): string => (all.length === 1 ? 'it' : 'them')
  return [
    ...versions.map((version) => {
      const its = denied.filter((each) => each.of === version)
      return `Not asked about again, because they said no to ${those(its)} in ${version}: ${listedShort(its.map(heardAt))}.`
    }),
    ...(only.length > 0
      ? [
          `make_reel with ${JSON.stringify({ of, only })} asks about ${isAll ? those(denied) : 'those that can be asked for alone'} all the same.`,
        ]
      : []),
  ]
}

// --- What is true of all of it ------------------------------------------------------------------------

/** What to ask about all of a sound, each beside its code. */
const asksOfAll = (ofAll: readonly Claim[]): (readonly [code: string, question: string])[] =>
  ofAll.flatMap((claim) => {
    const question = questionOfAll(claim)
    return question === undefined ? [] : [[claim.code, question] as const]
  })

/** What to ask about all of a sound, a line for each, and where the answers go. */
function ofAllLines(of: string, ofAll: readonly Claim[]): string[] {
  const asks = asksOfAll(ofAll)
  const [wrong, fine] = asks.map(([code]) => [code])
  return [
    ...asks.map(([code, question]) => `${code}: ${question}`),
    ...(asks.length > 0
      ? [
          `A yes to ${fine ? 'one of those' : 'that'} goes to "wrong", and a no to "fine": keep_verdict with ${JSON.stringify({ of, wrong, fine })}.`,
        ]
      : []),
  ]
}

/** Why there is no reel where no place is asked about, and what to ask instead where an answer to that is kept. */
export function nothingToAsk(of: string, { ofAll, denied }: Choice, isKept: boolean): string {
  const codes = codesOf(ofAll)
  if (codes.length === 0) {
    const why =
      denied.length === 0
        ? `The report of ${of} has no problem and no remark, so there is nothing to ask about.`
        : `The person said no to all that a reel of ${of} can ask about, so there is nothing left for one.`
    return [`${why} ${WHOLE}.`, ...deniedLines(of, denied)].join('\n')
  }
  const lines = isKept ? ofAllLines(of, ofAll) : []
  return [
    `No place of ${of} is asked about: ${listed(codes)} ${codes.length === 1 ? 'is' : 'are'} true of all of it. ${WHOLE}${lines.length > 0 ? ', and ask about that:' : '.'}`,
    ...lines,
    ...deniedLines(of, denied),
  ].join('\n')
}

// --- A blind one ---------------------------------------------------------------------------------------

/** A blind one that is kept, with how many of its places are of what was found. */
export interface BlindOne {
  readonly reel: KeptWork
  readonly document: ReelDocument
  readonly found: number
  /** Why nothing was found in none of them. Absent where there is such a place. */
  readonly noClean?: string
}

/**
 * Says what a person has to be told of a blind one, and nothing that tells its
 * places apart. It was asked for, or it was only its turn.
 */
export function blindAnswer(
  { reel, document, found, noClean }: BlindOne,
  isAsked: boolean,
  aside: readonly string[],
): ToolAnswer {
  const has = [
    'One place of it was spoilt on purpose',
    ...(noClean === undefined ? ['one is where nothing was found'] : []),
    ...(found > 0 ? [`the report speaks of the other${found > 1 ? 's' : ''}`] : []),
  ]
  return {
    text: [
      ...madeLines(reel, document, aside),
      [
        `It is a blind one, as ${isAsked ? 'was asked' : 'every fourth is'}.`,
        `${has.slice(0, -1).join(', ')}, and ${has.at(-1)}.`,
        ...(noClean === undefined ? [] : [noClean]),
        'Tell the person that before they listen.',
      ].join(' '),
      `Ask them the same of each, 1 to ${document.places.length}: ${BLIND_QUESTION}`,
      `They can answer with ${ANSWERS}, and one place at a time. ${answersTo(reel, document)} It tells what each place was, and when it is in the piece, once all of them have an answer.`,
    ].join('\n'),
    data: { ...dataOf(reel), ...asDocument(document) },
  }
}
