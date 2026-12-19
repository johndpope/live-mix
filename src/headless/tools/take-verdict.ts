// What a call of `keep_verdict` comes to for one thing that was heard: the
// labels that its words and numbers are, what is kept beside them, what there
// is to say of it, and what is wrong. A piece is spoken of by the codes of its
// report, a reel is answered by the numbers of its places, and a trial by
// those of its sounds. Nothing is kept here.

import {
  type Answered,
  answersIn,
  blindAnswers,
  blindLabels,
  canBeCutFrom,
  choicesIn,
  type Numbers,
  numbersSaid,
  placeLabels,
} from '../listening/answers'
import {
  cutFromIn,
  type ReelDocument,
  type ReelPlace,
  readReel,
  readTrial,
  type ReelKnown,
  reelKnown,
} from '../listening/kept'
import {
  type Claim,
  labelsOf,
  type ReadWords,
  saidBothWays,
  type Subject,
  subjectOf,
} from '../listening/labels'
import {
  type Later,
  leftOnAll,
  type Lesson,
  messagesIn,
  type OnAll,
  saidLater,
  type TakenBack,
  takenElsewhere,
  wrongIn,
} from '../listening/lessons'
import {
  answeredIn,
  answersOf,
  blindSoFar,
  type OnBlindReel,
  onBlindReels,
  onReel,
  openIn,
  reelOf,
} from '../listening/reel-answers'
import { blindNoes } from '../listening/said-no'
import {
  elsewhereIn,
  type HeardKind,
  type HeardVersion,
  isBehind,
  isMadeAfter,
  knownBy,
  nameHeard,
  spokenOf,
  versionMade,
} from '../listening/spoken-of'
import {
  compared,
  isOnSame,
  once,
  partNamed,
  standingOf,
  takenBackBy,
  type Word,
} from '../listening/standing'
import { together } from '../listening/together'
import {
  byWork,
  digestIn,
  isUnseen,
  type Label,
  reportSaid,
  type Verdict,
  wordsIn,
} from '../listening/verdicts'
import { areHere, type Here, whose } from '../listening/whose'
import { type Report, reportOn } from '../report'
import { BESIDE } from '../report/profile'
import { type ToolHost } from './host'
import { changeTo } from './make'
import { type CanMean, canMean, meantBy } from './meant-fine'
import { type NowOff, offNow } from './now-fine'
import { reportOnOne } from './one-variation'
import { asTold, besideUnread } from './profiles'
import { type Records } from './records'
import { rejectedIn } from './rejected'
import { outAmong, type SaidRejected } from './say-rejected'
import {
  asideLines,
  canMeanLines,
  choiceLines,
  closedLines,
  labelLines,
  laterLines,
  lessonsOffLines,
  onAllLines,
  openLines,
  otherLine,
  readLines,
  type ReportCodes,
  stillLines,
  takenBackLines,
  truthLines,
  type Turned,
  turnedLines,
  unansweredLine,
  unknownLines,
  unknownPlaces,
  unlabelledLine,
  unsureLines,
} from './say-verdict'
import { type Played } from './sound-names'
import { type ToolRun } from './tool'
import { type KeptWork, MAKERS, readWorkName, wholeOf } from './works'

/** What a person said of what they heard, with nothing in it that is empty. */
export interface Said extends Numbers {
  /** Their own words, as they were said. */
  readonly said?: string
  readonly liked: readonly string[]
  readonly wrong: readonly string[]
  readonly fine: readonly string[]
  /** What they never want again. It is told of elsewhere, and is not to be liked as well. */
  readonly reject: readonly string[]
  /** What they want back, of which it is told elsewhere too. */
  readonly allow: readonly string[]
}

/** Whether something is said of sounds: that they are not to be offered again, or may be. */
export const isOfSounds = ({ reject, allow }: Pick<Said, 'reject' | 'allow'>): boolean =>
  reject.length + allow.length > 0

/** A version of something that was made here, by the name a person heard it under. */
export interface Heard {
  readonly work: KeptWork
  /** With the number of the variation, where they said which. */
  readonly name: string
  /** That number, where it has several. */
  readonly variation?: number
}

/** What a verdict is read beside. */
export interface Around
  extends Pick<ToolHost, 'works' | 'workers' | 'library' | 'hearFile'>, Pick<ToolRun, 'signal'> {
  readonly records: Records
  /** The folder that it is said in. */
  readonly here: Here
  /** All that was said before, each with what it is on beside that folder. */
  readonly before: readonly Verdict[]
  /** When this is said. */
  readonly when: string
}

export interface Taken {
  /** What the verdict has of its own, beside what every one of them has. */
  readonly its: Omit<Verdict, 'form' | 'of' | 'kind' | 'title' | 'when' | 'turn' | 'said'>
  /** What it was cut from, where that is something else, and whether another one has its name here now. */
  readonly cutFrom?: { readonly name: string; readonly isHere: boolean; readonly isAnew: boolean }
  readonly lines: readonly string[]
  readonly wrong: readonly string[]
  /**
   * What there is to say instead that is known only once all of the call is kept.
   * A blind reel can have all of its answers by then: of two calls at one moment
   * neither has read the other one. And what they like in a trial can be rejected
   * or offered again by the call itself.
   */
  readonly whenKept?: (all: readonly Verdict[]) => Told | undefined | Promise<Told | undefined>
}

/** What is told then, and what the words of each verdict on a blind reel come to by that. */
interface Told {
  readonly held?: ReadonlyMap<Verdict, readonly Label[]>
  readonly lines: readonly string[]
}

export function takenOf(heard: Heard, said: Said, around: Around): Promise<Taken> {
  const { kind } = heard.work
  if (kind === 'reel') return ofReel(heard, said, around)
  return kind === 'trial'
    ? Promise.resolve(ofTrial(heard, said, around))
    : ofPiece(heard, said, around)
}

/** What it comes to where a person changed a document so that nothing can be answered in it. */
const unreadable = (work: string, wrong: string): Taken => ({
  ...{ its: { work, labels: [] }, lines: [], wrong: [wrong] },
})

const likingIn = (liked: readonly string[]): Pick<Verdict, 'liked'> =>
  liked.length > 0 ? { liked } : {}

const hasNumbers = ({ yes, no, unsure }: Numbers): boolean =>
  yes.length + no.length + unsure.length > 0

/** Something with the report that was told of it, and the line where nobody can read what that was. */
interface ToldWork extends KeptWork {
  readonly unread: readonly string[]
}

/** The report that was told of something. The one it is kept with is another where it is read beside recordings. */
async function withTold(work: KeptWork, records: Records): Promise<ToldWork> {
  const [report, unread] = await Promise.all([
    asTold(work, { records }),
    besideUnread(work, { records }),
  ])
  return { ...work, report, unread }
}

// --- Words ------------------------------------------------------------------------------------------

/** All that was said before of anything, each thing in the words that it was kept in. */
const wordsBefore = (before: readonly Verdict[]): string[] =>
  before.flatMap(({ labels }) => labels.map(({ words }) => words))

const isAside = (label: Label): Label => ({ ...label, aside: true })

/** What is said of a report that is not known any more counts for nothing, unless it is known all the same. */
const asKnown = (labels: readonly Label[]): Label[] =>
  labels.map((label) => (label.told || isUnseen(label) ? label : isAside(label)))

/**
 * The same where a report was told beside recordings that cannot be read: nobody
 * knows whether it said what is said beside those alone. So what they heard of
 * that is not counted as missed, and what they did not hear is not called an
 * answer to nothing. What takes back what they said before does so all the same.
 */
const asUnread = (labels: readonly Label[], { takenBy, takenElsewhere }: Back): Label[] =>
  labels.map((label) => {
    const isKnown = label.told || !BESIDE.some((code) => code === label.code)
    const takesBack = takenBy(label).length + takenElsewhere(label).length > 0
    return isKnown || takesBack ? label : isAside(label)
  })

/** Words as far as it is known what the report said that they are on. `unread` is undefined where there is none any more. */
async function asFarAsKnown(
  labels: readonly Label[],
  unread: ToldWork['unread'] | undefined,
  backWith: (labels: readonly Label[]) => Promise<Back>,
): Promise<readonly Label[]> {
  if (unread === undefined) return asKnown(labels)
  return unread.length > 0 ? asUnread(labels, await backWith(labels)) : labels
}

/**
 * The same with a complaint itself in the place of an entry of "fine" that has its
 * words and no others, but for what stands in front of them there. By itself such
 * an entry is about nothing, unless they had said something in the very same ones.
 */
async function asMeant(
  labels: readonly Label[],
  subject: Subject,
  backWith: (labels: readonly Label[]) => Promise<Back>,
): Promise<readonly Label[]> {
  const isPlain = ({ heard, code }: Label): boolean => !heard && code === undefined
  if (!labels.some(isPlain)) return labels
  const { isOnAny, isAsSaid, open } = await backWith(labels)
  const those = open()
  return labels.flatMap((label) => {
    const isOther = isPlain(label) && !isOnAny(label) && !isAsSaid(label)
    const words = isOther ? meantBy(label.words, those, subject) : undefined
    if (words === undefined) return [label]
    const its = labelsOf({ wrong: [], fine: [words] }, subject, [words])
    return its.wrong.length === 0 ? its.labels : [label]
  })
}

/** What these words do to what they said before of the same thing. */
interface Back {
  /** What they take back of it: all of them, or one of them alone. */
  readonly takenBy: (label?: Label) => readonly Word[]
  /** The same of what they said of other versions, and of other pieces. */
  readonly takenElsewhere: (label?: Label) => readonly TakenBack[]
  /** What was said of versions made later, which they have no say in. */
  readonly later: (label?: Label) => Later
  /** What was said of all variations of a sound, where they are on one alone and have no say in that either. */
  readonly onAll: (label?: Label) => OnAll
  /** All words on any version of it, these among them. */
  readonly ofTitle: readonly Word[]
  /** What still stands of it. What was said of another variation of a sound is none of that. */
  readonly left: readonly Word[]
  /** Whether one of them stands by itself. What another entry says better stands there alone. */
  readonly stands: (label: Label) => boolean
  /** Whether one of them, that something is fine, takes anything back, or would were it said of more or the first to say so. */
  readonly isOnAny: (label: Label) => boolean
  /** Whether they had called something wrong in the words of one of them, in any version of it, whatever stands of that. */
  readonly isAsSaid: (label: Label) => boolean
  /** What they called wrong before in any version of it and did not take back, the newest first. */
  readonly open: () => readonly Lesson[]
  /** What of that some of them can be meant for, which take nothing back. It is of none of those they leave out. */
  readonly near: (idle: readonly Label[], out: readonly string[]) => Promise<CanMean>
  /** What they turn round of what was said of this very version, where a newer one is here. */
  readonly turned: () => Promise<Turned | undefined>
  /** The call that takes some of it off, said of the newest version here of what `of` is one of. */
  readonly nowOff: (of: string, those: readonly { readonly word: Word }[]) => Promise<NowOff>
}

async function backOf(
  { name: of, work: { kind, title } }: Heard,
  { said }: Said,
  its: Taken['its'],
  around: Pick<Around, 'before' | 'when' | 'here' | 'works' | 'records'>,
): Promise<Back> {
  const { before, when, here } = around
  const beside = { ...{ form: 1 as const, of, kind, title, when, turn: 0, said }, ...its }
  const all = await whose([...before, { ...beside, folder: await here.mark() }], here)
  const verdict = all[before.length]
  const known = knownBy(verdict)
  const versions = byWork(all).filter(([{ verdict: its }]) => knownBy(its) === known)
  const turns = versions.find((each) => each.at(-1)?.verdict === verdict) ?? []
  const ofTitle = versions.flatMap(wordsIn)
  // The noes of a blind reel are words from the call on that has the last answer to it.
  const [noes, had] = [all, all.slice(0, -1)].map((said) => blindNoes(said)(turns))
  const isNew = ({ turn, label }: Word): boolean =>
    had.every((its) => its.turn !== turn || its.label.number !== label.number)
  const words = [...wordsIn(turns), ...noes]
  const now = words.filter(
    (word) => word.turn === before.length || (noes.includes(word) && isNew(word)),
  )
  const earlier = words.filter((word) => !now.includes(word))
  const standing = standingOf(words, ofTitle)
  const allWith = (label: Label | undefined): readonly Verdict[] =>
    label ? [...all.slice(0, -1), { ...verdict, labels: [label], liked: [] }] : all
  const takenBy = (label?: Label): readonly Word[] =>
    takenBackBy(label ? now.filter((word) => word.label === label) : now, earlier, ofTitle)
  const [takenOff, later, onAll] = [
    (label?: Label) => takenElsewhere(allWith(label)),
    (label?: Label) => saidLater(allWith(label)),
    (label?: Label) => leftOnAll(allWith(label)),
  ]
  const { variation } = readWorkName(nameHeard(verdict))
  const own = all.filter((its) => knownBy(its) === known)
  const isLater = (other: HeardVersion): boolean =>
    own.some(
      (its) =>
        nameHeard(its) === other.of &&
        its.digest === other.digest &&
        isMadeAfter(versionMade(its), versionMade(verdict)),
    )
  // What they call fine in one version is off for the piece, and stands for what is made from another
  // one until they say so of that too. So all counts here that they did not take back of the very
  // version that they had said it of.
  const isOnEarlier = (label: Label): boolean => {
    const there = new Set(
      byWork(own).flatMap((its) => standingOf(wordsIn(its)).map((word) => word.label)),
    )
    const wrong = own.slice(0, -1).map((its) => ({
      ...{ ...its, liked: [] },
      labels: its.labels.filter((each) => each.heard && there.has(each)),
    }))
    return takenElsewhere([...wrong, { ...verdict, labels: [label], liked: [] }]).length > 0
  }
  const open = (): readonly Lesson[] => {
    // Of one variation of a sound nothing is open that they said of another one.
    const isOfOther = ({ versions }: Lesson): boolean => {
      const its = readWorkName(versions.at(-1) ?? '').variation
      return variation !== undefined && its !== undefined && its !== variation
    }
    // What they say in one message of another one that was not made before this, they tell apart themselves.
    const messages = messagesIn(own)
    const isApart = ({ turn }: Lesson): boolean =>
      messages[turn] === messages.at(-1) && !isBehind(versionMade(own[turn]), versionMade(verdict))
    return wrongIn(new Set([known]), own).filter(
      (lesson) => lesson.turn < own.length - 1 && !isOfOther(lesson) && !isApart(lesson),
    )
  }
  const what = spokenOf(verdict)
  // What has its name here is another one where they speak of something in another folder.
  const newest = async (of: string): Promise<string> =>
    (what.elsewhere === undefined ? await here.newest(of, what.kind) : undefined) ?? of
  const nowOff: Back['nowOff'] = async (of, those) => {
    const heard = { of: await newest(of), ...elsewhereIn(verdict) }
    const words = those.map(({ word }) => word)
    return offNow(words, { kind: what.kind, heard, said: ofTitle }, around, here)
  }
  return {
    ...{ takenBy, takenElsewhere: takenOff, later, onAll, open, ofTitle },
    isOnAny: (label) =>
      takenBy(label).length + takenOff(label).length > 0 ||
      later(label).wrong.length + onAll(label).words.length > 0 ||
      isOnEarlier(label),
    isAsSaid: ({ words }) =>
      own.some(({ labels }) =>
        labels.some((its) => its.heard && compared(its.words) === compared(words)),
      ),
    near: (idle, out) =>
      canMean(idle, { of: nameHeard(verdict), open: open(), isLater, out }, around, here),
    left: standing.filter(
      (word) =>
        word.label.heard && word.turn < before.length && now.some((its) => isOnSame(its, word)),
    ),
    stands: (label) => standing.some((word) => word.label === label),
    nowOff,
    turned: async () => {
      const of = nameHeard(verdict)
      if ((await newest(of)) === of) return undefined
      const fines = verdict.labels.filter(({ heard, number }) => !heard && number === undefined)
      const words = once(fines.flatMap(takenBy))
      if (words.length === 0) return undefined
      return {
        ...{ of, words, first: once(words.map(({ turn }) => all[turn].of)) },
        again: await againIn(words, all, verdict.of, here),
        ...(await nowOff(
          of,
          words.map((word) => ({ word })),
        )),
      }
    },
  }
}

/**
 * The calls in which they say some words once more, each of them once and with
 * nothing else in them. An answer to a reel goes to that one, and as a word to what
 * it was cut from where the reel is not here any more or was blind: once it was
 * told what the places of one are, no answer to it counts. `now` is what they speak
 * of just now, for where the version that both are of is gone as well.
 */
async function againIn(
  words: readonly Word[],
  all: readonly Verdict[],
  now: string,
  here: Here,
): Promise<Turned['again']> {
  const those = once(words.map(({ turn }) => all[turn]))
  const asReel = ({ of, reel }: Verdict): HeardVersion => ({ of, digest: reel?.digest })
  const asWork = ({ work, digest }: Verdict): HeardVersion => ({ of: work, digest })
  const isHere = await areHere(
    those.flatMap((its) => [asReel(its), asWork(its)]),
    here,
  )
  const each = those.map((its) => {
    const { kind, of, work, blind, said } = its
    const isAsked = kind === 'reel' && !blind && isHere(of, asReel(its))
    const sent = words.filter(({ turn }) => all[turn] === its)
    const places = isAsked ? sent.flatMap(({ label }) => label.number ?? []) : []
    // All that they said can be kept behind a code that was sent alone.
    const isAllSaid = ({ label: { code, words } }: Word): boolean =>
      said !== undefined && words === `${code}: ${said}`
    const entries = sent.flatMap((word) => {
      const { number, code = '', words } = word.label
      if (number === undefined) return isAllSaid(word) ? code : words
      const part = partNamed(word)
      return isAsked ? [] : part === undefined ? code : `${code}: ${part}`
    })
    return {
      ...{ of: isAsked ? of : isHere(work, asWork(its)) ? nameHeard(its) : now, places, entries },
      ...(sent.some(isAllSaid) && { said }),
    }
  })
  return together(each, ({ of, said }) => [JSON.stringify([of, said])]).map((same) => {
    const [{ of, said }] = same
    const yes = once(same.flatMap((its) => its.places))
    const wrong = once(same.flatMap((its) => its.entries))
    return {
      of,
      ...(yes.length > 0 && { yes }),
      ...(wrong.length > 0 && { wrong }),
      ...(said !== undefined && { said }),
    }
  })
}

/** What came of a person's words on something that has a report, or had one. */
async function wordLines(
  read: ReadWords,
  labels: readonly Label[],
  { takenBy, takenElsewhere, later, onAll, left, stands, isOnAny, near, turned, nowOff }: Back,
  report: ReportCodes,
): Promise<string[]> {
  // What takes back something else is told of with that, and what leaves it as it is as well.
  const fine = labels.filter(
    (label) => !label.heard && !label.told && label.number === undefined && !label.aside,
  )
  const takes = fine.filter(isOnAny)
  const idle = fine.filter((label) => !takes.includes(label))
  const canBe = idle.length > 0 ? await near(idle, read.out) : undefined
  const [round, { wrong }] = [await turned(), later()]
  const last = wrong.at(-1)?.of
  // A word on one variation of a sound takes nothing off of another one.
  const areOfOne = once(wrong.map(({ of }) => readWorkName(of).variation)).length < 2
  const off = last === undefined ? undefined : await nowOff(areOfOne ? last : wholeOf(last), wrong)
  return [
    ...labelLines(
      labels.filter((label) => (label.heard ? stands(label) : !takes.includes(label))),
      report,
      canBe,
    ),
    ...canMeanLines(canBe),
    ...takenBackLines(takenBy(), labels, left),
    ...(round ? turnedLines(round) : []),
    ...lessonsOffLines(takenElsewhere()),
    ...laterLines(later(), report, off),
    ...onAllLines(onAll(), report, await nowOff(onAll().of, onAll().words)),
    // What can be meant is told with the call that takes it off, where there is one.
    ...stillLines(
      idle.filter(({ code }) => code !== undefined || !canBe?.calls.length),
      left,
      report,
    ),
    ...readLines(read),
  ]
}

// --- A piece ---------------------------------------------------------------------------------------

async function ofPiece(heard: Heard, said: Said, around: Around): Promise<Taken> {
  const { name, variation } = heard
  const work = await withTold(heard.work, around.records)
  const report =
    variation === undefined ? work.report : await reportOnOne(work, variation, around, around)
  const subject = report ? subjectOf(report) : NOTHING_KNOWN
  const read = labelsOf(said, subject, wordsBefore(around.before))
  const own = { ...besideOf(work, report), ...likingIn(said.liked) }
  const backWith = (labels: readonly Label[]): Promise<Back> =>
    backOf(heard, said, { ...own, labels }, around)
  const meant = await asMeant(read.labels, subject, backWith)
  const labels = await asFarAsKnown(meant, report && work.unread, backWith)
  const its = { ...own, labels }
  const back = await backWith(labels)
  const [, what] = MAKERS[work.kind]
  return {
    its,
    lines: [
      ...work.unread,
      ...(report && variation !== undefined && variation > 1
        ? [`${name} was measured for that: the report of ${work.name} is on the first variation.`]
        : []),
      ...(labels.length === 0 && said.said !== undefined
        ? [unlabelledLine(report ? codesOf(report) : [])]
        : []),
      ...(await wordLines(read, labels, back, {
        ...(report && { codes: codesOf(report) }),
        ...{ on: reportOn(work.report), bands: bandsIn(subject) },
      })),
      ...unknownLines(labels, work.unread),
      ...changeLines(labels, work),
    ],
    wrong: [
      ...(hasNumbers(said)
        ? [
            `"yes", "no" and "unsure" answer the places of a reel, and ${name} is ${what}. What was wrong with it goes to "wrong", and a code that was not to "fine".`,
          ]
        : []),
      ...read.wrong,
      ...saidBothWays(labels, its, back.ofTitle),
    ],
  }
}

const NOTHING_KNOWN: Subject = { claims: [], parts: [], sections: [] }

/** What a report says, by its codes. */
const codesOf = ({ problems, remarks }: Report): string[] => [
  ...new Set([...problems, ...remarks].map(({ code }) => code)),
]

/** The bands that a report tells of, where it says something of the balance. */
const bandsIn = ({ claims }: Pick<Subject, 'claims'>): string[] =>
  claims.flatMap(({ bands = [] }) => bands)

/** What the report said that a reel was cut from. */
const saidIn = (report: Report, claims: readonly Claim[]): ReportCodes => ({
  codes: [...new Set(claims.flatMap(({ code, told }) => (told ? [code] : [])))],
  ...{ on: reportOn(report), bands: bandsIn({ claims }) },
})

/** What is kept of the work that the labels are of: which one it is, and what its report said, where that is known. */
const besideOf = (
  work: KeptWork,
  report: Report | undefined,
): Pick<Verdict, 'work' | 'digest' | 'report'> => ({
  ...{ work: work.name, digest: digestIn(work) },
  ...(report && { report: reportSaid(report, work.liveMix) }),
})

/** How a change that answers them is sent, where something was wrong. */
const changeLines = (labels: readonly Label[], { kind, name }: KeptWork): string[] =>
  labels.some(({ heard, aside }) => heard && !aside)
    ? [`A change that answers what is wrong goes to ${MAKERS[kind][0]}: ${changeTo(name)}`]
    : []

// --- A reel ----------------------------------------------------------------------------------------

/** What was said of a reel, held against what it asks and what the piece's report says. */
interface OfReel extends Pick<Around, 'before' | 'when' | 'here' | 'works' | 'records'>, ReelKnown {
  readonly reel: ReelDocument
  /** What it was cut from. Absent where that is not here any more. */
  readonly piece?: ToldWork
  /** What is kept of that: as much as the reel says of it where it is not here. */
  readonly beside: Pick<Verdict, 'work' | 'digest' | 'report'>
  /** What kind of thing it is. Absent where nobody knows. */
  readonly kind?: HeardKind
  /** Whether something else has its name now, and nobody can say which of the two they heard. */
  readonly isOther: boolean
  /** What their words are held against. */
  readonly subject: Subject
  readonly answered: Answered
  /** What their words come to, as if they were said of the piece. */
  readonly read: ReadWords
}

async function ofReel(heard: Heard, said: Said, around: Around): Promise<Taken> {
  const { work, name } = heard
  const reel = readReel(work)
  if (!reel) {
    return unreadable(
      work.name,
      `What ${name} asks cannot be read any more: its document was changed. make_reel makes another.`,
    )
  }
  const { works, records, before, when, here } = around
  // Of one that is not blind there is nothing to know but what it asks.
  const { record, unread }: ReelKnown = reel.blind ? await reelKnown(records, work) : {}
  const asked = reel.blind ? (record?.truth ?? []) : reel.places
  const cut = cutFromIn(reel)
  // A file is none of what was made here, whatever has a name that its place reads as.
  const found = cut.kind === 'file' ? undefined : await works.open(reel.of)
  const opened = found && 'work' in found ? found.work : undefined
  const isAnew = opened !== undefined && cut.digest !== undefined && digestIn(opened) !== cut.digest
  const named = opened && !isAnew ? await toldOfCut(opened, reel.of, around) : undefined
  const isOther =
    named !== undefined &&
    cut.digest === undefined &&
    !canBeCutFrom(subjectOf(named.report).claims, asked)
  const piece = isOther ? undefined : named
  const subject = cutSubject(piece?.report, isOther ? [] : asked)
  const { answered, wrong } = answersIn(name, reel.places, said)
  const earlier = wordsBefore(before)
  const read = labelsOf(said, subject, earlier)
  // A question that goes by what the report says tells what that is, and with it what a place of a
  // blind reel can be. So words on one are turned down for what is wrong with themselves alone, and
  // those that the report leaves open are kept as they are without it.
  const alone = reel.blind ? labelsOf(said, { ...subject, claims: [] }, earlier) : read
  const isRead = ({ words }: Label): boolean => read.labels.some((its) => its.words === words)
  const labels = [...read.labels, ...alone.labels.filter((label) => !isRead(label))]
  const { kind = piece?.kind, digest } = cut
  const isFile = kind === 'file'
  const known = {
    work: isFile ? reel.of : wholeOf(reel.of),
    ...(digest !== undefined && { digest }),
  }
  const beside = piece ? besideOf(piece, piece.report) : known
  const taken = await (reel.blind ? ofBlind : ofPlain)(heard, said, {
    ...{ reel, record, unread, piece, beside, kind, isOther },
    ...{ subject, answered, read: { ...read, labels } },
    ...{ before, when, here, works, records },
  })
  const { its } = taken
  const { ofTitle } = await backOf(heard, said, its, around)
  return {
    ...taken,
    cutFrom: {
      name: isFile ? fileIn(reel.of) : reel.of,
      ...{ isHere: piece !== undefined, isAnew },
    },
    wrong: [
      ...wrong,
      ...alone.wrong,
      ...saidBothWays(reel.blind ? alone.labels : its.labels, its, ofTitle, asked),
    ],
  }
}

/**
 * What a reel was cut from, with the report on that. The one that is kept of a
 * sound in several variations is on the first, so where the reel names one of
 * them that is read as for words on it. Undefined where it cannot be any more.
 */
async function toldOfCut(its: KeptWork, of: string, around: Around): Promise<ToldWork | undefined> {
  const work = await withTold(its, around.records)
  const { variation } = readWorkName(of)
  const report =
    variation === undefined ? work.report : await reportOnOne(work, variation, around, around)
  return report && { ...work, report }
}

/** What a file is called. Where it lies is told to nobody. */
const fileIn = (place: string): string => place.split(/[\\/]/).at(-1) ?? place

/**
 * What the report said that a reel was cut from: what it says now, and what the
 * places ask about of which it has nothing any more. It can have been read beside
 * other recordings by then. Where it is gone, what they ask is all that is known.
 */
function cutSubject(
  report: Report | undefined,
  places: readonly Pick<ReelPlace, 'code' | 'at' | 'near'>[],
): Subject {
  const now = report ? subjectOf(report) : NOTHING_KNOWN
  const asked = places.flatMap(({ code, at, near = false }) =>
    code === undefined || now.claims.some((its) => its.code === code)
      ? []
      : [{ code, of: [], within: [], at: at ? [at] : [], told: !near }],
  )
  return { ...now, claims: [...now.claims, ...asked] }
}

async function ofPlain(
  heard: Heard,
  said: Said,
  { reel: document, piece, beside, kind, isOther, subject, ...on }: OfReel,
): Promise<Pick<Taken, 'its' | 'lines'>> {
  const { answered, read, before } = on
  const { claims } = subject
  const { of, places } = document
  const { unsure } = said
  // Of a sound in several variations the work alone does not say which of them they heard.
  const reel = { ...reelOf(places, cutFromIn(document).digest), of, ...(kind && { kind }) }
  const own = { ...beside, ...likingIn(said.liked), ...unsureIn(unsure), reel }
  const backWith = (labels: readonly Label[]): Promise<Back> =>
    backOf(heard, said, { ...own, labels }, on)
  const { unread } = piece ?? {}
  // Whether a report that is gone said something no place asks about is not known.
  const meant = isOther ? read.labels : await asMeant(read.labels, subject, backWith)
  const spoken = await asFarAsKnown(meant, unread, backWith)
  const all = [...spoken, ...placeLabels(places, answered, claims)]
  const labels = isOther ? all.map(isAside) : all
  const its = { ...own, labels }
  const earlier = onReel(heard.name, reel, before)
  const open = openIn(places, [...earlier, its])
  return {
    its,
    lines: [
      ...(isOther ? [otherLine(of)] : []),
      ...(unread ?? []),
      ...(hasNumbers(said) ? [] : [unansweredLine(open, places)]),
      ...(await wordLines(
        ...([read, labels, await backWith(labels)] as const),
        piece ? saidIn(piece.report, claims) : {},
      )),
      ...unsureLines(unsure, answeredIn(unsure, earlier)),
      ...(hasNumbers(said) ? openLines(open) : []),
      ...(isOther ? [] : unknownLines(labels, unread)),
      ...(piece ? changeLines(labels, piece) : []),
    ],
  }
}

const unsureIn = (unsure: readonly number[]): Pick<Verdict, 'unsure'> =>
  unsure.length > 0 ? { unsure } : {}

async function ofBlind(
  heard: Heard,
  said: Said,
  { reel: document, record, unread, piece, beside, kind, subject, answered, read, ...on }: OfReel,
): Promise<Pick<Taken, 'its' | 'lines' | 'whenKept'>> {
  const { before } = on
  const { name } = heard
  const { claims } = subject
  const { unsure } = said
  const { truth } = record ?? {}
  const { reel, earlier, told } = blindSoFar(name, truth, before)
  const isLate = told !== undefined
  const blind = blindAnswers(answered, truth ?? [], isLate)
  const its = {
    ...{ ...beside, ...likingIn(said.liked), blind, ...unsureIn(unsure) },
    ...(reel && {
      reel: {
        ...{ ...reel, of: document.of },
        ...(isLate && { isTold: true as const }),
        ...(kind && { kind }),
      },
    }),
  }
  /** What words come to once every place has an answer: they are held against the places as well. */
  const heldIn = (answers: OnBlindReel['answers'], words: readonly Label[]): Label[] =>
    blindLabels(
      words,
      [...answers.values()].flatMap((answer) => answer ?? []),
      claims,
    )
  const toldLines = (
    answers: OnBlindReel['answers'],
    labels: readonly Label[],
    { takenBy, takenElsewhere, left }: Back,
  ): string[] => [
    ...(truth
      ? isLate && !hasNumbers(said)
        ? []
        : truthLines({ ...record, truth }, answers, { isLate, of: piece?.name })
      : [unknownPlaces(unread)]),
    ...labelLines(labels, piece && saidIn(piece.report, claims)),
    ...asideLines(labels, piece?.name),
    ...takenBackLines(takenBy(), labels, left),
    ...lessonsOffLines(takenElsewhere()),
    ...(piece ? changeLines(labels, piece) : []),
  ]
  // Once it was told, what they say of its places now changes nothing of what counts.
  const all = isLate ? [] : onBlindReels([...earlier, { of: name, ...its }])
  const [{ answers, open } = { answers: answersOf(its), open: [] }] = all
  if (open.length > 0) {
    // Whatever was said of their words now would tell what a place was.
    const labels = read.labels.map(isAside)
    return {
      ...{ its: { ...its, labels }, lines: closedLines({ answers, open }, labels.length > 0) },
      whenKept: async (kept) => {
        const those = blindSoFar(name, truth, kept).earlier
        const [now] = onBlindReels(those).filter((each) => each.open.length === 0)
        const last = those.at(-1)
        if (!now || !last) return undefined
        // Where the other call has done this by now it comes to the same.
        const held = new Map(those.map((each) => [each, heldIn(now.answers, each.labels)]))
        const labels = [...held.values()].flat()
        const sofar = { ...on, before: kept.slice(0, kept.indexOf(last)) }
        const back = await backOf(heard, said, { ...last, labels }, sofar)
        return { held, lines: toldLines(now.answers, labels, back) }
      },
    }
  }
  // What they said in words while it was closed is held against the places as well.
  const words = isLate ? [] : earlier.flatMap((each) => each.labels)
  const labels = heldIn(answers, [...words, ...read.labels])
  const back = await backOf(heard, said, { ...its, labels }, on)
  return { its: { ...its, labels }, lines: toldLines(answers, labels, back) }
}

// --- A trial ---------------------------------------------------------------------------------------

function ofTrial({ work, name }: Heard, said: Said, around: Around): Taken {
  const trial = readTrial(work)
  if (!trial) {
    return unreadable(
      work.name,
      `What was tried in ${name} cannot be read any more: its document was changed. try_sounds makes another.`,
    )
  }
  const { sounds, other, wrong } = choicesIn(name, trial, said)
  const has = numbersSaid(trial.sounds)
  const how = 'What they liked goes to "liked" by its number, and what they did not to "wrong".'
  const named = [...sounds, ...other.liked, ...other.wrong, ...said.reject]
  const isRejected = said.reject.length > 0
  const told = (out: ReadonlyMap<Played, SaidRejected>): string[] =>
    named.length === 0
      ? [`None of its sounds was chosen in that. It has ${has}. ${how}`]
      : choiceLines(trial.as, sounds, { ...other, has, isRejected, out })
  return {
    its: {
      ...{ work: work.name, digest: digestIn(work), ...likingIn(other.liked) },
      labels: other.wrong.map((words) => ({ words, heard: true, told: false })),
      chosen: { as: trial.as, sounds },
    },
    lines: told(new Map()),
    ...(sounds.length > 0 && {
      whenKept: async () => {
        const rejected = await rejectedIn(around)
        // A call that is of sounds as well tells itself what cannot be read of what was rejected.
        const unread = isOfSounds(said) ? [] : rejected.unread
        return { lines: [...unread, ...told(await outAmong(sounds, rejected, around))] }
      },
    }),
    wrong: [
      ...(hasNumbers(said)
        ? [
            `"yes", "no" and "unsure" answer the places of a reel, and ${name} is a trial. It has ${has}. ${how}`,
          ]
        : []),
      ...(said.fine.length > 0
        ? [`"fine" takes codes of a report, and in a trial there are none to answer. ${how}`]
        : []),
      ...wrong,
    ],
  }
}
