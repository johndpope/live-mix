// What `keep_verdict` answers to what a person said: what came of it. Their own
// words are told back to them alone, and cut short. What turns a call down has
// none of them.

import { numbersSaid } from '../listening/answers'
import { isOfBand } from '../listening/claims'
import { type ReelRecord, type ReelTruth } from '../listening/kept'
import { onWhat, type ReadWords } from '../listening/labels'
import {
  type Later,
  type OnAll,
  type SaidLater,
  type SaidOn,
  type TakenBack,
} from '../listening/lessons'
import { isHeardUntold } from '../listening/questions'
import { heardBeside, isSpoiltHeard, type OnBlindReel } from '../listening/reel-answers'
import { alsoSaid, MOST_LETTERS } from '../listening/say-lesson'
import { type HeardVersion, whereItIs } from '../listening/spoken-of'
import { isBare, once, type Word } from '../listening/standing'
import { type BlindAnswer, type Choice, isUnseen, type Label } from '../listening/verdicts'
import { listed } from '../names'
import { type Role } from '../piece'
import { canSay, PROBLEMS, REMARKS, type ReportOn, UNSEEN } from '../report'
import { isOfItsEnd, timeOf } from '../report/moments'
import { clock, listedShort } from '../report/say'
import { quoted } from '../say'
import { type CanMean, type Meant } from './meant-fine'
import { type NowOff } from './now-fine'
import { type SaidRejected, stillOut } from './say-rejected'
import { type Played } from './sound-names'
import { readWorkName } from './works'

/** How many of their words an answer has. */
const MOST_WORDS = 3

const asSaid = (words: readonly string[]): string => listedShort(words.map(quoted), MOST_WORDS)

/** Each once, in the order in which they come. */

// --- Words on a piece -----------------------------------------------------------------------------

/** What is known of the report on something. */
export interface ReportCodes {
  /** What it said, by its codes. Absent where nobody knows any more. */
  readonly codes?: readonly string[]
  /** What it is on. That is taken for a piece where it is not known either. */
  readonly on?: ReportOn
  /** The bands that it tells of, where it says something of the balance. */
  readonly bands?: readonly string[]
}

/** What is said where their words were sent and nothing of them can be counted. `codes` is what the report said. */
export const unlabelledLine = (codes: readonly string[]): string =>
  `Their words alone cannot be counted. Where they say what is wrong, send that in "wrong" as well${
    codes.length === 0
      ? ''
      : `, and in "fine" what the report said and they did not hear, of ${listed(codes)}`
  }.`

/**
 * What came of a person's words, a line for each thing that can come of them. `canBe`
 * is what those can be meant for that something is fine and that took nothing back.
 */
export function labelLines(
  all: readonly Label[],
  report: ReportCodes = {},
  canBe?: CanMean,
): string[] {
  const labels = all.filter(({ aside }) => !aside)
  const those = (heard: boolean, told: boolean, is: (label: Label) => boolean = () => true) =>
    labels.filter((label) => label.heard === heard && label.told === told && is(label))
  const line = (its: readonly Label[], said: (what: string, that: string) => string): string[] => {
    const what = once(its.map(onWhat))
    return what.length === 0 ? [] : [said(listed(what), what.length === 1 ? 'that' : 'them')]
  }
  const unseen = those(true, false, (label) => label.code !== undefined && isUnseen(label))
  const idle = those(false, false, ({ code, number }) => code !== undefined && number === undefined)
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
      idle.filter((label) => !isUnseen(label)),
      (what) => `The report did not say ${what}, so there is nothing to answer in that.`,
    ),
    // What nobody looked at is told until they have spoken of it.
    ...line(
      idle.filter(isUnseen),
      (what) => `The report no longer names ${what} as what nobody looked at.`,
    ),
    ...bandLines(labels, report),
    ...plainLines(
      those(true, false, ({ code }) => code === undefined),
      report,
    ),
    ...unseenLines(unseen.filter((label) => !isBare(label))),
    ...bareLines(unseen.filter(isBare)),
    ...noCodeLines(
      those(false, false, ({ code }) => code === undefined),
      report.codes,
      canBe !== undefined && canBe.calls.length > 0,
    ),
  ]
}

/** Of which bands the report speaks, where they named another one. */
const bandLines = (labels: readonly Label[], { bands = [] }: ReportCodes): string[] =>
  bands.length > 0 && labels.some((label) => isOfBand(label) && !label.told)
    ? [`The report says lopsided of ${listed(bands.map(quoted))}.`]
    : []

/** What has no code, and all codes there are: with one of those in front it counts for more. */
function plainLines(labels: readonly Label[], { codes, on = 'piece' }: ReportCodes): string[] {
  if (labels.length === 0) return []
  const said = codes ?? []
  const words = asSaid(labels.map((label) => label.words))
  const [stands, it] =
    labels.length === 1
      ? ['has no code, so it stands', 'it']
      : ['have no code, so they stand', 'them']
  const can = (all: object): string[] => Object.keys(all).filter((code) => canSay(on, code))
  const others = [...can(PROBLEMS), ...can(REMARKS)].filter((code) => !said.includes(code))
  return [
    `${words} ${stands} under what nothing looks for. Where one of these is meant, send ${it} again with that in front, as in "timing: late claps":`,
    ...(said.length > 0 ? [`- what the report said: ${listed(said)}`] : []),
    `- what ${codes ? 'it did not say' : 'a report can say'}: ${listed(others)}`,
    `- what a report looks at in part or not at all: ${listed(can(UNSEEN))}`,
  ]
}

/** What a report says that it does not look at. */
function unseenLines(labels: readonly Label[]): string[] {
  if (labels.length === 0) return []
  const codes = once(labels.flatMap(({ code }) => code ?? []))
  const words = asSaid(once(labels.map((label) => label.words)))
  return [
    `Nothing looks for ${listed(codes)} yet. What they said is kept in their words: ${words}.`,
  ]
}

/** The same with none of their words, which are all there would be of it. */
function bareLines(labels: readonly Label[]): string[] {
  if (labels.length === 0) return []
  const codes = once(labels.flatMap(({ code }) => code ?? []))
  return [
    `Nothing looks for ${listed(codes)} yet, and what they said of it is not in it. Send that again with their words behind it, as in "timing: late claps".`,
  ]
}

function noCodeLines(
  labels: readonly Label[],
  codes: readonly string[] | undefined,
  isOpen: boolean,
): string[] {
  if (labels.length === 0) return []
  const words = asSaid(labels.map((label) => label.words))
  const are =
    labels.length === 1
      ? 'is no code of a report, so it answers'
      : 'are no codes of a report, so they answer'
  return [
    [
      `${words} in "fine" ${are} nothing${isOpen ? ', and nothing was taken off by that so far' : ''}.`,
      ...(codes
        ? [`The report ${codes.length > 0 ? `said ${listed(codes)}` : 'has no code in it'}.`]
        : []),
      ...(isOpen ? [] : ['What they liked goes into "liked".']),
    ].join(' '),
  ]
}

/** Some calls of which they mean one, behind what is said of a single one or of several. */
function meantLines(calls: readonly Meant[], one: string, several: string): string[] {
  const all = calls.map(
    (now) => `${JSON.stringify({ of: now.of, fine: [now.fine] })}${alsoSaid(now)}`,
  )
  if (all.length < 2) return all.map((each) => `${one}: ${each}.`)
  return [`${several}:`, ...all.map((each) => `- ${each}`)]
}

/**
 * What they can mean of what they called wrong before, where they called something
 * fine in other words: each as the call that takes it off. A word on an older
 * version is none on what they called wrong in one that was made later, so that is
 * told apart.
 */
export function canMeanLines({ calls, more }: CanMean = { calls: [], more: 0 }): string[] {
  if (calls.length === 0) return []
  const { name: of } = readWorkName(calls[0].of)
  const others =
    more === 0
      ? []
      : [
          `keep_verdict ${JSON.stringify({ of })} tells ${more === 1 ? 'the other one that stands' : `the ${more} others that stand`}.`,
        ]
  const madeSince = calls.flatMap(({ later }) => later ?? [])
  const stands = `What they called wrong in ${madeLater(madeSince)}, still stands. If they mean`
  const lines = [
    ...meantLines(
      calls.filter(({ later }) => !later),
      'If this is what they mean, send it',
      'If one of these is what they mean, send that',
    ),
    ...meantLines(
      calls.filter(({ later }) => later),
      `${stands} that, and the piece as a whole, send it as well`,
      `${stands} one of these, and the piece as a whole, send that as well`,
    ),
  ]
  return calls.length === 1 ? [[...lines, ...others].join(' ')] : [...lines, ...others]
}

/** A word as it is told: in their own words where those are all there is of it, or by its code. */
const wordSaid = ({ label }: Word): string =>
  isUnseen(label) ? quoted(label.words) : onWhat(label)

/**
 * Some words that are taken back, as they are told, and what is told behind them of
 * those of the same entries that are `left`: one on two parts can be fine for one of
 * them. Its words name both, so then it is told whom each of the two is of.
 */
function takenSaid(
  words: readonly Word[],
  left: readonly Word[],
): { readonly what: readonly string[]; readonly stands: string } {
  const restOf = ({ label, letters }: Word): Word[] =>
    isUnseen(label) ? left.filter((its) => its.letters === letters) : []
  const taken = words.map((word) => (restOf(word).length > 0 ? onWhat(word.label) : wordSaid(word)))
  const rest = once(words.flatMap(restOf).map(({ label }) => onWhat(label)))
  return {
    what: once(taken),
    stands:
      rest.length === 0 ? '' : ` The rest of that still stands: ${listedShort(rest, MOST_WORDS)}.`,
  }
}

/** What they said before and took back now, with a call that these labels are of. `left` is what still stands. */
export function takenBackLines(
  words: readonly Word[],
  labels: readonly Label[],
  left: readonly Word[],
): string[] {
  // Of what the report said it can be told already that they did not hear it.
  const isToldOf = ({ label: { code, about, section, told } }: Word): boolean =>
    told &&
    labels.some(
      (its) =>
        its.told &&
        !its.heard &&
        its.code === code &&
        [about, undefined].includes(its.about) &&
        [section, undefined].includes(its.section),
    )
  const { what, stands } = takenSaid(
    words.filter((word) => !isToldOf(word)),
    left,
  )
  return what.length === 0
    ? []
    : [`That takes back what they said before: ${listedShort(what, MOST_WORDS)}.${stands}`]
}

/** What they say is fine in a version that is not the newest, and had called wrong in that very one, with the same said of the newest that is here. */
export interface Turned extends NowOff {
  /** The version that this is said of. */
  readonly of: string
  /** What they had called wrong in it. */
  readonly words: readonly Word[]
  /** What they had said that of: this version, or a reel of it. */
  readonly first: readonly string[]
  /** The calls in which they say so once more, with nothing else in them. */
  readonly again: readonly {
    readonly of: string
    readonly yes?: readonly number[]
    readonly wrong?: readonly string[]
    readonly said?: string
  }[]
}

/**
 * That a word on an older version is one on what they heard there, and turns
 * round what they had said of that. It is kept: it is theirs. But "it is fine
 * now" is a word on the newest one. That comes last: of two titles that differ by
 * a number nobody knows which was made later, and what is said later counts.
 */
export function turnedLines({ of, words, first, again, now, also }: Turned): string[] {
  const what = once(words.map(wordSaid))
  const [it, is, word] = what.length === 1 ? ['it', 'is', 'word'] : ['them', 'are', 'words']
  const [named, where] = [what, first].map((all) => listedShort(all, MOST_WORDS))
  const had = words.every(({ label }) => label.number !== undefined)
    ? `said yes to ${named} in ${where}`
    : `called ${named} wrong in ${where}`
  const there = first.every((its) => its === of) ? 'there' : `in ${of}`
  // All of them, however many: one that is not told of gets lost.
  const calls = again.map((its) => JSON.stringify(its))
  const then = now.fine.length > 0 ? `, and then ${JSON.stringify(now)}${alsoSaid({ also })}` : ''
  return [
    `They had ${had}, and by this they did not hear ${it} ${there}. If they mean that ${it === 'it' ? it : 'they'} ${is} gone by now, send ${listed(calls)} to put their first ${word} right again${then}.`,
  ]
}

/** Some versions by their names, each with where it is. */
const versionsSaid = (all: readonly HeardVersion[]): string =>
  listedShort(once(all.map((its) => `${its.of}${whereItIs(its)}`)), MOST_WORDS)

/**
 * The lessons that a call takes off of what they said of other versions and of
 * other pieces. Their words on another piece still hold for whoever makes that
 * one again, so of those it is told where they stand.
 */
export function lessonsOffLines(all: readonly TakenBack[]): string[] {
  const off = all.filter(({ left }) => left === undefined)
  const { what, stands } = takenSaid(
    off.map(({ word }) => word),
    off.flatMap(({ rest }) => rest),
  )
  return [
    ...(what.length === 0
      ? []
      : [
          `That takes off the ${what.length === 1 ? 'lesson' : 'lessons'} from what they said of ${versionsSaid(off)}: ${listedShort(what, MOST_WORDS)}.${stands}`,
        ]),
    ...leftLines(all),
  ]
}

/** What is no lesson for others any more, with the works that it stands of: in one line what stands of the same ones. */
function leftLines(all: readonly TakenBack[]): string[] {
  // Two of one title can lie in two folders.
  const those = all.flatMap(({ left, ...its }) =>
    left ? [{ ...its, ...left, its: `${left.work}${whereItIs(its)}` }] : [],
  )
  const worksOf = (what: string): string[] =>
    once(those.filter(({ word }) => wordSaid(word) === what).map(({ its }) => its))
  const alike = new Map<string, string[]>()
  for (const what of once(those.map(({ word }) => wordSaid(word)))) {
    const key = worksOf(what).join()
    alike.set(key, [...(alike.get(key) ?? []), what])
  }
  return [...alike.values()].map((what) => {
    const works = worksOf(what[0])
    const of = those.filter(({ word }) => what.includes(wordSaid(word)))
    const last = works.flatMap((work) => of.filter(({ its }) => its === work).slice(-1))
    const named = once(last.map(({ work }) => work))
    const isOne = what.length === 1
    return `By that ${isOne ? 'it is no lesson' : 'they are no lessons'} for other ${last[0].kind}s any more: ${listedShort(what, MOST_WORDS)}. Of ${listedShort(named, MOST_WORDS)} ${isOne ? 'it stands' : 'they stand'}, last said of ${versionsSaid(last)}, until they say so of ${works.length === 1 ? 'that one' : 'those'}.`
  })
}

/** Some versions that were made after the one in hand: `harbour-at-six@2, which was made later`. */
const madeLater = (all: readonly HeardVersion[]): string => {
  const of = once(all.map((its) => `${its.of}${whereItIs(its)}`))
  return `${listedShort(of, MOST_WORDS)}, which ${of.length === 1 ? 'was' : 'were'} made later`
}

/**
 * How what still stands is taken off where they mean `whom` and not the one that they
 * heard alone. Words that are too long for a call to stand here are told whole by the
 * version that they were said of.
 */
function howOff(whom: string, all: readonly SaidOn[], { now, also }: NowOff): string {
  if (now.fine.length === 0) return ''
  const send = ` If they mean ${whom}, send`
  if (now.fine.every((words) => words.length <= MOST_LETTERS)) {
    return `${send} this as well: ${JSON.stringify(now)}${alsoSaid({ also })}.`
  }
  const long = all.filter(({ word }) => word.label.words.length > MOST_LETTERS)
  return `${send} ${now.fine.length === 1 ? 'its' : 'their'} very words in "fine" with "of": "${now.of}" as well. ${versionsSaid(long)} in "of" and nothing else tells them whole.`
}

/**
 * What they said of versions that were made after the one in hand, which is the
 * word that counts. Where they mean the piece as a whole and not the older one
 * alone, that is said of the newest version, `off`, and takes it off all of them.
 * Whoever makes a piece from an older one is told what they called wrong in that,
 * and whoever makes a sound or a rehearsal is told nothing of it.
 */
export function laterLines(
  { wrong, fine }: Later,
  { on = 'piece' }: ReportCodes = {},
  off: NowOff | undefined,
): string[] {
  const said = (all: readonly SaidLater[]): { readonly what: string; readonly it: string } => {
    const each = once(all.map(({ word }) => wordSaid(word)))
    return { what: listedShort(each, MOST_WORDS), it: each.length === 1 ? 'it' : 'them' }
  }
  const [stands, right] = [said(wrong), said(fine)]
  return [
    ...(off === undefined
      ? []
      : [
          `What they called wrong in ${madeLater(wrong)}, still stands: ${stands.what}.${howOff('the piece as a whole', wrong, off)}`,
        ]),
    ...(fine.length === 0
      ? []
      : [
          `They called ${right.what} fine in ${madeLater(fine)}. So the next version is ${
            on === 'piece'
              ? `held to ${right.it} only where it is made from an older one`
              : `not held to ${right.it}`
          }.`,
        ]),
  ]
}

/** What still stands of all variations of a sound where they say of one that it is fine there. `off` is how that goes. */
export function onAllLines({ words }: OnAll, { on }: ReportCodes, off: NowOff): string[] {
  const what = once(words.map(({ word }) => wordSaid(word)))
  // Once the sound is not here any more its name is that of nothing, or of another one.
  const how = on === undefined ? '' : howOff('all of them by now', words, off)
  return what.length === 0
    ? []
    : [
        `What they called wrong in every variation still stands: ${listedShort(what, MOST_WORDS)}.${how}`,
      ]
}

/** What still stands where some words in "fine" took nothing back: of the same code, or all of it where they have none. */
export function stillLines(
  idle: readonly Label[],
  left: readonly Word[],
  { codes }: ReportCodes,
): string[] {
  const all = left.filter(({ label }) =>
    idle.some(({ code }) => code === undefined || code === label.code),
  )
  const line = (is: boolean, said: (what: string) => string): string[] => {
    const those = once(all.filter(({ label }) => isUnseen(label) === is).map(wordSaid))
    return those.length === 0 ? [] : [said(listedShort(those, MOST_WORDS))]
  }
  // Once the report is gone this works for no more than what a place of a reel asks about.
  const how = codes
    ? ' In "fine" a code takes back what is named behind it, and a code alone all that is under it.'
    : ''
  return [
    ...line(
      true,
      (what) =>
        `Under what nothing looks for there is still ${what}. The very words of one in "fine" take it off.`,
    ),
    ...line(false, (what) => `What they heard before still stands: ${what}.${how}`),
  ]
}

/** What is said of words of which not all was read as it can have been meant. */
export function readLines({ more, named }: Pick<ReadWords, 'more' | 'named'>): string[] {
  const [codeIs, it, itSays] =
    more.length === 1 ? ['code is', 'it', 'it says'] : ['codes are', 'each', 'they say']
  const begin =
    named.length === 1
      ? 'begins with a name that is in the piece and is a code as well, and was taken for the name. Where the code'
      : 'begin with names that are in the piece and are codes as well, and were taken for the names. Where a code'
  return [
    ...(more.length === 0
      ? []
      : [
          `Of ${asSaid(more)} only the ${codeIs} counted, with who is named right behind ${it}. What else ${itSays} goes in an entry of its own.`,
        ]),
    ...(named.length === 0 ? [] : [`${asSaid(named)} ${begin} is meant, send that alone.`]),
  ]
}

/**
 * What there is to say of codes where nobody knows whether the report said them:
 * not any more, or not until what it was told beside can be read again. `unread`
 * is the line on that, and is told before this one.
 */
export function unknownLines(all: readonly Label[], unread: readonly string[] = []): string[] {
  const codes = once(all.flatMap(({ aside, code }) => (aside && code !== undefined ? [code] : [])))
  if (codes.length === 0) return []
  const [does, it] = codes.length === 1 ? ['that does', 'it'] : ['they do', 'them']
  const [since, again] =
    unread.length > 0 ? ['until that can be read', ` Send ${it} again then.`] : ['any more', '']
  return [
    `Whether the report said ${listed(codes)} is not known ${since}, so ${does} not count.${again}`,
  ]
}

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
    out,
  }: {
    /** The words that name none of its sounds. */
    readonly liked: readonly string[]
    readonly wrong: readonly string[]
    /** The numbers that it has, as they are told. */
    readonly has: string
    /** Whether something is told in the same answer of what they never want again. */
    readonly isRejected: boolean
    /** What there is to say of each of these that is not offered. */
    readonly out: ReadonlyMap<Played, SaidRejected>
  },
): string[] {
  const chosen = sounds.map((its) => {
    const what = `${its.number}, ${quoted(its.name)}, as ${as}`
    if (!its.liked) return `They did not like ${what}.`
    const said = out.get(its)
    const { id: sound, preset } = its
    const plays = JSON.stringify({ sound, ...(preset !== undefined && { preset }) })
    return `They liked ${what}. ${said ? stillOut(said) : `A part plays it with ${plays}.`}`
  })
  const other = [...liked, ...wrong]
  const [name, are] = other.length === 1 ? ['names', 'is'] : ['name', 'are']
  return [
    ...chosen,
    ...(sounds.some((its) => !its.liked && !out.has(its)) && !isRejected
      ? ['What they did not like is still offered: "reject" is for what they never want again.']
      : []),
    ...(other.length === 0
      ? []
      : [
          `${asSaid(other)} ${name} none of its sounds, and ${are} kept in their words. A sound is named by its number, ${has}: "2", or "2: too bright".`,
        ]),
  ]
}

/** A trial in which they did not like some of what is offered again, by its numbers, and whether it is still here to be spoken of. */
export interface Against {
  readonly of: string
  readonly isElsewhere?: true
  readonly numbers: readonly number[]
  readonly isHere: boolean
}

/**
 * That what they said in trials against something stays where that is offered
 * again, and the call that takes its place. It is for them to like it.
 */
export function stillAgainstLines(trials: readonly Against[]): string[] {
  if (trials.length === 0) return []
  const what = trials.map(
    ({ of, numbers, ...its }) =>
      `number${numbers.length === 1 ? '' : 's'} ${listed(numbers.map(String))} of ${of}${whereItIs(its)}`,
  )
  const open = trials.find(({ isHere }) => isHere)
  const { of, numbers = [] } = open ?? {}
  const call = `keep_verdict ${JSON.stringify({ of, liked: numbers.map(String) })}`
  const like = trials.flatMap((each) => each.numbers).length === 1 ? 'it' : 'them'
  const until = ` until they like ${like} and ${trials.length === 1 ? call : `a call such as ${call}`} says so`
  return [`What they said against ${listedShort(what, MOST_WORDS)} stays${open ? until : ''}.`]
}
