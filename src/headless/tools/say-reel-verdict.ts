// What `keep_verdict` answers to the answers to a reel: which of its places are
// still open, and of a blind one what each of them was, once all of them have an
// answer and not before.

import { numbersSaid } from '../listening/answers'
import { type ReelRecord, type ReelTruth } from '../listening/kept'
import { onWhat } from '../listening/labels'
import { isHeardUntold } from '../listening/questions'
import { heardBeside, isSpoiltHeard, type OnBlindReel } from '../listening/reel-answers'
import { once } from '../listening/standing'
import { type BlindAnswer, type Label } from '../listening/verdicts'
import { listed } from '../names'
import { isOfItsEnd, timeOf } from '../report/moments'
import { clock, listedShort } from '../report/say'
import { quoted } from '../say'
import { MOST_WORDS } from './say-verdict'

// --- A reel ------------------------------------------------------------------------------------------

/** Where an answer goes, for each of the three there are. */
const WHERE = 'a yes goes to "yes", a no to "no", and one they cannot tell to "unsure"'

/** The numbers of some places, as they are told: `2`, `1 and 3`. */
const placesSaid = (numbers: readonly number[]): string => listed(numbers.map(String))

/** Which places have no answer: `Open is 2`, `Open are 1 and 3`. */
const openSaid = (open: readonly number[]): string =>
  `Open ${open.length === 1 ? 'is' : 'are'} ${placesSaid(open)}`

/** What is said where none of the places of a reel was answered in a call. `open` are those that have no answer from before either. */
export function unansweredLine(
  open: readonly number[],
  places: readonly { readonly number: number }[],
): string {
  const has =
    open.length === 0
      ? 'Each has one from before, and a later one takes its place'
      : open.length === places.length
        ? `It has ${numbersSaid(places)}`
        : openSaid(open)
  return `None of its places has an answer in that. ${has}: ${WHERE}.`
}

/** What there still is to send for the places of a plain reel once something was said of it. */
export const leftLine = (open: readonly number[]): string =>
  open.length === 0
    ? 'Each of its places has an answer, and a later one takes its place.'
    : `${openSaid(open)}: ${WHERE}.`

/** What is said of the places that are left once some have an answer. */
export const openLines = (open: readonly number[]): string[] =>
  open.length === 0
    ? []
    : [
        `${placesSaid(open)} ${open.length === 1 ? 'has' : 'have'} no answer yet: one they cannot tell goes to "unsure".`,
      ]

/** What becomes of an answer that is neither yes nor no. `before` are the places where they had said one of the two. */
export const unsureLines = (unsure: readonly number[], before: readonly number[]): string[] =>
  unsure.length === 0
    ? []
    : [
        [
          `They could not tell at ${placesSaid(unsure)}, which counts for nothing and against nothing.`,
          ...(before.length === 0
            ? []
            : [`What they answered at ${placesSaid(before)} before counts no more.`]),
        ].join(' '),
      ]

/** What is said where the name of the piece leads to something else than what the reel was cut from. */
export const otherLine = (of: string): string =>
  `What is called ${of} now is another piece: its report says nothing of what this reel asks about. So this is kept, and does not count.`

/** The same where the reel says which one it was cut from, so that what they say is on that one. */
export const anewLine = (of: string): string =>
  `What is called ${of} here was made since, and is not what they heard. So this counts for the one that they did.`

// --- A blind reel -----------------------------------------------------------------------------------

/** What is said of a blind reel that is still closed: what one place was would tell what another is. */
export function closedLines(
  { answers, open }: Pick<OnBlindReel, 'answers' | 'open'>,
  hasWords: boolean,
): string[] {
  const kept = [...answers.keys()].sort((a, b) => a - b)
  return [
    [
      kept.length === 0
        ? `None of its places has an answer yet: ${placesSaid(open)} are open.`
        : `Of its places ${placesSaid(kept)} ${kept.length === 1 ? 'has an answer' : 'have answers'}, and ${placesSaid(open)} ${open.length === 1 ? 'is' : 'are'} open.`,
      `What each of them was is told once they all have one, in as many calls as it takes: ${WHERE}.`,
    ].join(' '),
    ...(hasWords ? ['What they say of it in words is held against its places then as well.'] : []),
  ]
}

/** What is said of a blind reel where nobody knows what its places were. `unread` is why that cannot be read, where it is still there. */
export const unknownPlaces = (unread?: string): string =>
  [
    'What each place was is not known here any more, so no answer to it counts.',
    ...(unread === undefined ? [] : [unread]),
  ].join(' ')

/**
 * Why answers to a blind reel do not count that they gave while nobody could
 * read what its places were, now that somebody can, and the call that has them
 * count.
 */
export function sendAgainSaid(of: string, answers: OnBlindReel['answers']): string {
  const at = (heard?: boolean): number[] =>
    [...answers]
      .flatMap(([number, answer]) => (answer?.heard === heard ? [number] : []))
      .sort((a, b) => a - b)
  const lists = Object.entries({ yes: at(true), no: at(false), unsure: at() })
  const call = { of, ...Object.fromEntries(lists.filter(([, places]) => places.length > 0)) }
  return `what each place was could not be read when they answered, and can be now. Send this again: ${JSON.stringify(call)}`
}

type Truth = Pick<ReelRecord, 'truth' | 'everywhere'>

/** A blind reel read again once it was told what its places were, and where words on the piece go. `of` is the piece, where that is here. */
export const settledLines = (
  record: Truth,
  answers: OnBlindReel['answers'],
  of: string | undefined,
): string[] => [
  'What each of its places was has been told, so no answer to them counts any more:',
  ...placeLines(record, answers, { of, isLate: false }),
  ...(of === undefined ? [] : [`What they say of the piece itself goes with "of": "${of}".`]),
]

/** What comes of the last answer to a blind reel: what each of its places was, and whether they heard it. */
export const truthLines = (
  record: Truth,
  answers: OnBlindReel['answers'],
  on: { readonly of?: string; readonly isLate: boolean },
): string[] => [
  on.isLate
    ? 'It was told before what each place was, so these answers are kept and do not count:'
    : 'Now it can be told what each place was:',
  ...placeLines(record, answers, on),
  ...(record.truth?.some(({ what }) => what === 'spoilt')
    ? ['Tell the person which place was spoilt on purpose.']
    : []),
]

/** What each place of a blind reel was, when it is in the piece, and whether they heard it. */
function placeLines(
  { truth = [], everywhere = [] }: Truth,
  answers: OnBlindReel['answers'],
  { of, isLate }: { readonly of?: string; readonly isLate: boolean },
): string[] {
  const given = [...answers.values()].flatMap((answer) => answer ?? [])
  // What the report says at these places is as open as it was before.
  const idle = truth.filter(
    (its) =>
      its.what === 'found' &&
      isHeardUntold(its) &&
      !isSpoiltHeard(given) &&
      answers.get(its.number)?.heard === false,
  )
  const said = (its: ReelTruth): string[] => {
    if (!answers.has(its.number)) return []
    const answer = answers.get(its.number)
    if (!answer) return ['They could not tell.']
    const isIdle = isLate || idle.includes(its)
    return [isIdle ? `They said ${answer.heard ? 'yes' : 'no'}.` : answerSaid(its, answer, of)]
  }
  return [
    ...truth.map((its) => [`- ${whereSaid(its)}: ${wasSaid(its)}.`, ...said(its)].join(' ')),
    ...(everywhere.length === 0
      ? []
      : [
          `The report says this of all of the piece, so a yes at any place can be about it: ${everywhere.join('; ')}.`,
        ]),
    ...(isLate || truth.every(({ what }) => what !== 'spoilt') ? [] : idleLines(idle, given)),
  ]
}

/** What there is to say of a no at what the report speaks of, where nothing shows that they heard what was spoilt. */
function idleLines(idle: readonly ReelTruth[], given: readonly BlindAnswer[]): string[] {
  if (idle.length === 0) return []
  const yes = given.find(({ heard, truth }) => heard && truth?.what === 'spoilt')
  const why = yes
    ? `Their yes at ${yes.number} does not show that they heard what was spoilt`
    : 'They did not hear what was spoilt'
  return [
    `${why}, so their no at ${placesSaid(idle.map(({ number }) => number))} is no word on what the report says there. A reel that is not blind asks about that by its name.`,
  ]
}

function whereSaid({ number, code, at }: ReelTruth): string {
  if (isOfItsEnd(code)) return `${number}, at ${timeOf(code, at)}`
  const { seconds, section, bar } = at
  const where = `at ${clock(seconds)}${section === undefined ? '' : ` in ${section}`}`
  return [`${number}`, where, ...(bar === undefined ? [] : [`bar ${bar}`])].join(', ')
}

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
function answerSaid(its: ReelTruth, { heard }: BlindAnswer, of?: string): string {
  const { what } = its
  const beside = heardBeside(its)
  if (heard && beside.length > 0) {
    return `They said yes. The report says ${listed(beside)} there as well, so it can be about that.`
  }
  if (what !== 'clean') {
    // They were not asked what it was. Where nothing was spoilt it can be something else.
    if (heard)
      return `They said yes, so they heard ${what === 'spoilt' ? 'it' : 'something there'}.`
    return what === 'found' && !isHeardUntold(its)
      ? 'They said no, and a few seconds cannot show that.'
      : 'They said no, so they did not hear it.'
  }
  if (!heard) return 'They said no.'
  return of === undefined
    ? 'They said yes.'
    : `They said yes: ask what they heard there, and send it with "of": "${of}".`
}

/** What there is to say of words on a blind reel that count for nothing. */
export function asideLines(all: readonly Label[], of: string | undefined): string[] {
  const labels = all.filter(({ aside }) => aside)
  // Of one entry one part can be in the reel and another one not.
  const isOfOther = ({ words }: Label): boolean =>
    all.some((its) => !its.aside && its.words === words)
  const what = once(labels.map((its) => (isOfOther(its) ? onWhat(its) : quoted(its.words))))
  if (what.length === 0) return []
  const [does, it] = what.length === 1 ? ['does', 'it'] : ['do', 'them']
  return [
    [
      `${listedShort(what, MOST_WORDS)} ${does} not count for ${of ?? 'the piece'}, because a place of this reel can be spoilt.`,
      ...(of === undefined
        ? []
        : [`If they say ${it} of the piece itself, send ${it} with "of": "${of}".`]),
    ].join(' '),
  ]
}
