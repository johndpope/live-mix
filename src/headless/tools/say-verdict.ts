// What `keep_verdict` answers: what came of what a person said, and what has
// come of all they said so far. Their own words are told back to them alone,
// and cut short. What turns a call down has none of them.

import { type ReelRecord, type ReelTruth } from '../listening/kept'
import { codesNamedIn, onWhat } from '../listening/labels'
import {
  type BlindAnswer,
  type Choice,
  type Complaint,
  isUnseen,
  type Label,
  type Tally,
} from '../listening/verdicts'
import { listed } from '../names'
import { type Role } from '../piece'
import { type Answers, REMARKS, UNSEEN } from '../report'
import { clock, listedShort } from '../report/say'
import { isSeldom } from '../report/score'
import { counted, quoted } from '../say'

/** How many of their words an answer has, and how many of all that nothing looks for. */
const MOST_WORDS = 3
const MOST_COMPLAINTS = 6

const asSaid = (words: readonly string[]): string => listedShort(words.map(quoted), MOST_WORDS)

// --- Words on a piece -----------------------------------------------------------------------------

/** What is said where their words were sent and nothing of them can be counted. `codes` is what the report said. */
export const unlabelledLine = (codes: readonly string[]): string =>
  `Their words alone cannot be counted. Where they say what is wrong, send that in "wrong" as well${
    codes.length === 0
      ? ''
      : `, and in "fine" what the report said and they did not hear, of ${listed(codes)}`
  }.`

/** What came of a person's words, a line for each thing that can come of them. */
export function labelLines(all: readonly Label[], codes: readonly string[]): string[] {
  const labels = all.filter(({ aside }) => !aside)
  const those = (heard: boolean, told: boolean, is: (label: Label) => boolean = () => true) =>
    labels.filter((label) => label.heard === heard && label.told === told && is(label))
  const line = (its: readonly Label[], said: (what: string, that: string) => string): string[] => {
    const what = [...new Set(its.map(onWhat))]
    return what.length === 0 ? [] : [said(listed(what), what.length === 1 ? 'that' : 'them')]
  }
  return [
    ...line(those(true, true), (what) => `The report was right about ${what}.`),
    ...line(
      those(true, false, (label) => !isUnseen(label)),
      (what, that) => `They heard ${what}, which the report did not say: it missed ${that}.`,
    ),
    ...line(those(false, true), (what) => `They did not hear ${what}, which the report said.`),
    // At a place of a reel the report can also have come near to a problem, and said none.
    ...line(
      those(false, false, ({ code, number }) => code !== undefined && number !== undefined),
      (what) => `They did not hear ${what}, and the report did not say it.`,
    ),
    ...line(
      those(false, false, ({ code, number }) => code !== undefined && number === undefined),
      (what) => `The report did not say ${what}, so there is nothing to answer in that.`,
    ),
    ...complaintLines(
      those(true, false, isUnseen),
      codes.filter((code) => labels.every((label) => label.code !== code)),
    ),
    ...noCodeLines(
      those(false, false, ({ code }) => code === undefined),
      codes,
    ),
  ]
}

/** What nothing looks for, and how to say it so that it counts for more. */
function complaintLines(labels: readonly Label[], codes: readonly string[]): string[] {
  const plain = labels.flatMap(({ code, words }) => (code === undefined ? [words] : []))
  const coded = labels.flatMap(({ code, words }) => (code === undefined ? [] : [{ code, words }]))
  const meant = [...new Set([...plain.flatMap(codesNamedIn), ...codes])]
  const unseen = [...new Set(coded.map(({ code }) => code))]
  return [
    ...(plain.length === 0
      ? []
      : [
          [
            `Nothing looks for ${asSaid(plain)}, so ${plain.length === 1 ? 'it is' : 'they are'} kept in their words.`,
            ...(meant.length === 0
              ? []
              : [`Where ${listed(meant, 'or')} is meant, send that as well.`]),
            `Where ${listed(Object.keys(UNSEEN), 'or')} fits, put it first from now on: "timing: late claps".`,
          ].join(' '),
        ]),
    ...(unseen.length === 0
      ? []
      : [
          `Nothing looks for ${listed(unseen)} yet. What they said is kept in their words: ${asSaid(coded.map(({ words }) => words))}.`,
        ]),
  ]
}

function noCodeLines(labels: readonly Label[], codes: readonly string[]): string[] {
  if (labels.length === 0) return []
  const words = labels.map((label) => label.words)
  const are = words.length === 1 ? 'is no code' : 'are no codes'
  const answer = words.length === 1 ? 'it answers' : 'they answer'
  const said = codes.length === 0 ? 'has no code in it' : `said ${listed(codes)}`
  return [
    `${asSaid(words)} in "fine" ${are} of a report, so ${answer} nothing. The report ${said}. What they liked goes into "liked".`,
  ]
}

// --- A blind reel -----------------------------------------------------------------------------------

/** What each place of a blind reel was, when it is in the piece, and whether they heard it. */
export function truthLines(
  { truth = [], everywhere = [] }: Pick<ReelRecord, 'truth' | 'everywhere'>,
  answers: readonly BlindAnswer[],
  { of, isLate }: { readonly of?: string; readonly isLate: boolean },
): string[] {
  return [
    isLate
      ? 'It was told before what each place was, so these answers are kept and do not count:'
      : 'Now it can be told what each place was:',
    ...truth.map((its) => {
      const answer = answers.find(({ number }) => number === its.number)
      const said = isLate
        ? answer && `They said ${answer.heard ? 'yes' : 'no'}.`
        : answerSaid(its, answer, of)
      return [`- ${whereSaid(its)}: ${wasSaid(its)}.`, ...(said ? [said] : [])].join(' ')
    }),
    ...(everywhere.length === 0
      ? []
      : [
          `The report says this of all of the piece, so it is in every place: ${everywhere.join('; ')}.`,
        ]),
    ...(truth.some(({ what }) => what === 'spoilt')
      ? ['Tell the person which place was spoilt on purpose.']
      : []),
  ]
}

const whereSaid = ({ number, at: { seconds, section, bar } }: ReelTruth): string =>
  [
    `${number}`,
    `at ${clock(seconds)}${section === undefined ? '' : ` in ${section}`}`,
    ...(bar === undefined ? [] : [`bar ${bar}`]),
  ].join(', ')

function wasSaid({ what, said, code, strength, unit }: ReelTruth): string {
  if (what === 'clean') return 'nothing was found in it'
  if (what === 'found') {
    return `the report says ${code ?? 'something'} there${said === undefined ? '' : `: ${said}`}`
  }
  const isIn = strength === undefined || said?.includes(String(strength)) === true
  const strong = isIn ? '' : ` (${[strength, unit].join(' ').trim()})`
  return `it was spoilt on purpose, and is not so in the piece${said === undefined ? '' : `: ${said}`}${strong}`
}

/** What they said of a place, and what that shows. */
function answerSaid({ what }: ReelTruth, answer: BlindAnswer | undefined, of?: string): string {
  if (!answer) {
    return 'They said nothing of it, and now that this is told no answer to it counts.'
  }
  const { heard } = answer
  if (what !== 'clean') {
    return heard ? 'They said yes, so they heard it.' : 'They said no, so they did not hear it.'
  }
  if (!heard) return 'They said no.'
  return of === undefined
    ? 'They said yes.'
    : `They said yes: ask what they heard there, and send it with "of": ${quoted(of)}.`
}

/** What there is to say of words on a blind reel that count for nothing. */
export function asideLines(all: readonly Label[], of: string | undefined): string[] {
  const labels = all.filter(({ aside }) => aside)
  const words = [...new Set(labels.map((label) => label.words))]
  if (words.length === 0) return []
  const [does, it] = words.length === 1 ? ['does', 'it'] : ['do', 'them']
  return [
    [
      `${asSaid(words)} ${does} not count for ${of ?? 'the piece'}, because a place of this reel can be spoilt.`,
      ...(of === undefined
        ? []
        : [`If they hear ${it} in the piece itself, send ${it} with "of": ${quoted(of)}.`]),
    ].join(' '),
  ]
}

// --- A trial --------------------------------------------------------------------------------------

/** What they chose in a trial, and how a part plays it. */
export function choiceLines(
  as: Role,
  sounds: readonly Choice[],
  {
    liked,
    wrong,
    has,
    isRejected,
  }: {
    /** The words that name none of its sounds. */
    readonly liked: readonly string[]
    readonly wrong: readonly string[]
    /** The numbers that it has, as they are told. */
    readonly has: string
    /** Whether something is told in the same answer of what they never want again. */
    readonly isRejected: boolean
  },
): string[] {
  const chosen = sounds.map((its) => {
    const what = `${its.number}, ${quoted(its.name)}, as ${as}`
    const { id: sound, preset } = its
    const plays = JSON.stringify({ sound, ...(preset !== undefined && { preset }) })
    return its.liked
      ? `They liked ${what}. A part plays it with ${plays}.`
      : `They did not like ${what}.`
  })
  const other = [...liked, ...wrong]
  const [name, are] = other.length === 1 ? ['names', 'is'] : ['name', 'are']
  return [
    ...chosen,
    ...(sounds.some((its) => !its.liked) && !isRejected
      ? ['What they did not like is still offered: "reject" is for what they never want again.']
      : []),
    ...(other.length === 0
      ? []
      : [
          `${asSaid(other)} ${name} none of its sounds, and ${are} kept in their words. A sound is named by its number, ${has}: "2", or "2: too bright".`,
        ]),
  ]
}

// --- All so far ------------------------------------------------------------------------------------

/** What is said while there is nothing to count. */
const NOTHING_YET =
  'Nothing was answered yet. Let the person hear something that was made, and keep what they say of it: {"of":"harbour-at-six@2","said":"nice, but the claps come late","wrong":["timing: late claps"]}. make_reel cuts out the seconds to ask about.'

const most = <Its>(all: Iterable<Its>, count: (its: Its) => number): Its[] =>
  [...all].sort((a, b) => count(b) - count(a))

/** `timing in 2 works and rooms in 1 work`, the most first. */
const inWorks = (counts: ReadonlyMap<string, number>): string =>
  listed(
    most(counts, ([, count]) => count).map(
      ([code, count]) => `${code} in ${counted(count, 'work')}`,
    ),
  )

/** All a person said so far, in counts, and what nothing looks for in their words. */
export function scoreText(tally: Tally): string {
  const { works, trials, codes, missed, unseen, complaints, blind } = tally
  const spoke = [
    ...(works > 0 ? [`spoke of ${counted(works, 'work')}`] : []),
    ...(trials > 0 ? [`chose in ${counted(trials, 'trial')}`] : []),
  ]
  const answered = most(codes, ([, { heard, not }]) => heard + not).filter(
    ([, { heard, not }]) => heard + not > 0,
  )
  const blindSaid = blindLine(blind)
  if (spoke.length + blindSaid.length === 0) return NOTHING_YET
  const isOpen = [...codes.values()].some(({ open }) => open > 0)
  return [
    ...(spoke.length > 0 ? [`They ${spoke.join(', and ')}.`] : []),
    ...(answered.length > 0
      ? ['How often they heard what a report said, once for each work:', ...answered.map(codeLine)]
      : []),
    ...(missed.size > 0 ? [`They heard what the report did not say: ${inWorks(missed)}.`] : []),
    ...complaintList(complaints),
    ...unseenLine(unseen),
    ...blindSaid,
    ...(isOpen ? ['make_reel cuts out the seconds of what has no answer yet.'] : []),
  ].join('\n')
}

function codeLine([code, answers]: readonly [string, Answers & { readonly open: number }]): string {
  const { heard, not, open } = answers
  const counts = [
    `heard ${counted(heard, 'time')}`,
    ...(not > 0 ? [`not heard ${counted(not, 'time')}`] : []),
    ...(open > 0 ? [`no answer ${counted(open, 'time')}`] : []),
  ]
  // A problem keeps its place.
  const isLast = Object.hasOwn(REMARKS, code) && isSeldom(answers)
  return `- ${code}: ${counts.join(', ')}${isLast ? '. It is told after the other remarks now' : ''}`
}

const complaintList = (complaints: readonly Complaint[]): string[] =>
  complaints.length === 0
    ? []
    : [
        'What nothing looks for, in their words, the newest first:',
        ...complaints
          .slice(0, MOST_COMPLAINTS)
          .map(({ work, words }) => `- ${work}: ${quoted(words)}`),
        ...(complaints.length > MOST_COMPLAINTS
          ? [`- and ${complaints.length - MOST_COMPLAINTS} more`]
          : []),
      ]

function unseenLine(unseen: Tally['unseen']): string[] {
  if (unseen.size === 0) return []
  const highest = Math.max(...unseen.values())
  const first = [...unseen].flatMap(([code, count]) => (count === highest ? [code] : []))
  return [
    `Of what a report does not look at they spoke of ${inWorks(unseen)}: a look at ${listed(first, 'or')} would have caught most.`,
  ]
}

/** How often they said yes to each kind of place, which tells an ear that hears a fault from one that says yes to all. */
function blindLine(blind: Tally['blind']): string[] {
  const kinds = [
    ['what was spoilt', blind.spoilt],
    ['what the report speaks of', blind.found],
    ['what was clean', blind.clean],
  ] as const
  const said = kinds.flatMap(([what, { heard, not }]) =>
    heard + not > 0 ? [`to ${what} ${counted(heard, 'time')} in ${heard + not}`] : [],
  )
  return said.length === 0 ? [] : [`In blind reels they said yes ${listed(said)}.`]
}
