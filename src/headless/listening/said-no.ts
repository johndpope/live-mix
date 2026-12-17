// What a person said no to is not asked of the next version again. A change to
// the pad leaves the low notes of the piano as they were, and what the report
// says of those as well. So all that a report says is held against what they
// said of the same thing in any other version: a no to that very place, a no to
// another place like it, or none.
//
// A no is one to what they heard. It is none to what is further off by now, to a
// note that was not there, or to a problem that the report had only come near to.

import {
  type Moment,
  type NoteReport,
  type Problem,
  type ProblemCode,
  PROBLEMS,
  type RemarkCode,
  type Report,
} from '../report'
import { CLEAR_BAND } from '../report/remarks'
import { readWorkName } from '../tools/works'
import {
  barInSection,
  BLIND_QUESTION,
  type Claim,
  type Laid,
  notesIn,
  playing,
  questionOf,
  questionOfAll,
  strongestIn,
} from './questions'
import { blindAnswersIn } from './reel-answers'
import { isBare, notesOf, standingOf, type Word, wordOf } from './standing'
import {
  type BlindAnswer,
  byWork,
  type Label,
  reportSaid,
  type ReportSaid,
  type Turn,
  type Verdict,
  wordsIn,
} from './verdicts'

/** A no to something that a report says. */
export interface SaidNo {
  /** The version they said it of. */
  readonly of: string
  /** Whether it is of that very place. Else it is of another one in the piece. */
  readonly isHere: boolean
}

/** What they said no to of a claim, at one of its times or, without one, of all of it. */
export type NoTo = (claim: Claim, at?: Moment) => SaidNo | undefined

/** One of those that a claim is of at one of its times: a part or a section, and nobody where it is of all that plays. */
interface Asked {
  readonly claim: Claim
  readonly at: Moment | undefined
  readonly who: string | undefined
}

/** How much further off a thing is, in dB, when it is not what they heard any more. A choice: with less, a no would be gone after most changes. */
const FURTHER_DB = 3
/** What is said of one note after the other, each of which is heard in its own bar alone. */
const OF_NOTES: readonly Claim['code'][] = ['wrong_notes', 'rubbing_notes']
/** What is said of a section, and named by its times alone. */
const OF_SECTION: Claim['code'] = 'same_again'

const isProblem = ({ code }: Claim): boolean => Object.hasOwn(PROBLEMS, code)

/**
 * What they said no to of all that the report on this says, in any version of
 * it. Of several words on a place the newest counts, and where there is none,
 * the newest on another place.
 */
export function noToIn(name: string, report: Report, verdicts: readonly Verdict[]): NoTo {
  const its = readWorkName(name)
  const own = verdicts.filter(
    (each) =>
      readWorkName(each.work).name === its.name &&
      (each.kind !== 'reel' || isCutFrom(each, its.variation)),
  )
  const answers = new Set(blindAnswersIn(own))
  const words = byWork(own).flatMap((turns, version) =>
    standingOf([...wordsIn(turns), ...turns.flatMap((turn) => blindWordsIn(turn, answers))])
      .filter(({ variation }) => variation === undefined)
      .map((word) => ({ word, version })),
  )
  const now = reportSaid(report, undefined)
  const { close = [] } = report

  /** Whether a no is one to what is there now. */
  const counts = ({ label, turn }: Word, asked: Asked): boolean => {
    const { claim, at } = asked
    const then = own[turn].report
    const isAsItWas =
      close.some((near) => near === claim) ||
      (label.told && !(then && isFurther(label, asked, then, now)))
    return isAsItWas && notesIn(claim, at, now).every((note) => wasThere(claim, note, then))
  }

  /** The last word on one of those that a claim is of, where that is a no. */
  const lastNo = (
    asked: Asked,
  ): { readonly turn: number; readonly isHere: boolean } | undefined => {
    const on = words.flatMap(({ word, version }) => {
      const isHere = isOn(word, asked, own[word.turn], report)
      const { label, turn } = word
      if (isHere === undefined || !(label.heard || counts(word, asked))) return []
      return [{ heard: label.heard, turn, version, isHere }]
    })
    const here = on.filter(({ isHere }) => isHere)
    const those = here.length > 0 ? here : on
    const [last] = [...those].sort((a, b) => b.turn - a.turn)
    // They answer one place after another, so a no to the second takes back no yes to the first.
    const isHeard = those.some(({ heard, version }) => heard && version === last.version)
    return isHeard ? undefined : last
  }

  return (claim, at) => {
    const all = whomOf(claim, at, now).map((who) => lastNo({ claim, at, who }))
    const noes = all.flatMap((no) => no ?? [])
    if (noes.length < all.length) return undefined
    const last = Math.max(...noes.map(({ turn }) => turn))
    return { of: own[last].work, isHere: noes.every(({ isHere }) => isHere) }
  }
}

/**
 * Whether a reel was cut from this variation of a sound. What has no other one
 * goes on from the first of several. An answer from before it was kept from which
 * of several a reel was cut is on none of them.
 */
function isCutFrom({ reel, work }: Verdict, variation: number | undefined): boolean {
  const cutFrom = readWorkName(reel?.of ?? work).variation
  return cutFrom === undefined ? variation === undefined : cutFrom === (variation ?? 1)
}

/** The times at which a claim is asked about. What is asked about as a whole has none. */
const timesOf = (claim: Claim): readonly Moment[] =>
  questionOfAll(claim) === undefined ? (claim.at ?? []) : []

/** The times of a claim that they said no to, each with the version they said it of. */
export const deniedAt = (
  claim: Claim,
  noTo: NoTo,
): readonly { readonly at: Moment; readonly of: string }[] =>
  timesOf(claim).flatMap((at) => {
    const no = noTo(claim, at)
    return no?.isHere ? [{ at, of: no.of }] : []
  })

/** The version of which they said no to all that a claim is of: to each of its times, or to it as a whole where it is asked about so. */
export function deniedIn(claim: Claim, noTo: NoTo): string | undefined {
  const times = timesOf(claim)
  if (times.length === 0) {
    const no = noTo(claim)
    return no?.isHere ? no.of : undefined
  }
  const noes = deniedAt(claim, noTo)
  return noes.length === times.length ? noes[0].of : undefined
}

// --- Whom something is of ---------------------------------------------------------------------------

/** Whom a problem is of. What covers a part, or is in its way, is named behind that. */
const ofWhom = ({ parts = [], sections = [] }: Pick<Problem, 'parts' | 'sections'>) =>
  parts.length > 0 ? parts.slice(0, 1) : sections

/** Whom a claim is of at one of its times. Where it is of several they are asked about all of those, so each needs a no. */
function whomOf(
  claim: Claim,
  at: Moment | undefined,
  laid: Laid | undefined,
): readonly (string | undefined)[] {
  const whom = isProblem(claim)
    ? ofWhom(claim)
    : claim.code === OF_SECTION
      ? sectionsAt(at ? [at] : [])
      : at
        ? (at.parts ?? playing(claim, at, laid))
        : claim.parts
  return whom && whom.length > 0 ? whom : [undefined]
}

const sectionsAt = (at: readonly Moment[]): string[] => at.flatMap(({ section }) => section ?? [])

/** Everybody that a report said something of by this code. */
const whomSaid = (code: string | undefined, { problems, remarks }: ReportSaid): string[] => [
  ...problems.filter((its) => its.code === code).flatMap(ofWhom),
  ...remarks
    .filter((its) => its.code === code)
    .flatMap(({ parts = [], at = [] }) => (code === OF_SECTION ? sectionsAt(at) : parts)),
]

// --- What a word is on --------------------------------------------------------------------------------

/**
 * The answers to a blind reel that count, as words on what the report says at
 * each of its places. They were asked whether anything is wrong there, so a no
 * is one to that. On what was spoilt or clean they are no word on the piece.
 */
const blindWordsIn = (
  { verdict: { blind = [], report }, turn }: Turn,
  answers: ReadonlySet<BlindAnswer>,
): Word[] =>
  blind.flatMap((answer) => {
    const { number, heard, truth } = answer
    if (!answers.has(answer) || truth?.what !== 'found') return []
    const { code, said, at } = truth
    const claim = [...(report?.problems ?? []), ...(report?.remarks ?? [])].find(
      (its) => its.code === code && its.said === said,
    )
    if (!claim) return []
    const [about, ...others] = whomOf(claim, at, report)
    const label = { words: BLIND_QUESTION, code, number, at, heard, told: true }
    return [
      wordOf(others.length > 0 || about === undefined ? label : { ...label, about }, {
        turn,
        report,
      }),
    ]
  })

/** Whether a word is on that very place, or on another one like it. Undefined where it is on something else. */
function isOn(
  { label }: Word,
  asked: Asked,
  verdict: Verdict,
  report: Report,
): boolean | undefined {
  const { claim, at, who } = asked
  const { code, about, section, heard } = label
  const { report: then } = verdict
  if (code !== claim.code) return undefined
  if (label.number !== undefined) {
    // What they say yes to is there, whatever they were asked.
    const isYes = heard && isOf(about, who)
    if (!isYes && !isAnswerTo(label, asked, verdict, report)) return undefined
    return (
      at !== undefined &&
      label.at !== undefined &&
      isOnePlace(claim, [label.at, then], [at, report.piece])
    )
  }
  if (!isWordOf(label, who, then)) return undefined
  const was = then && saidOf(asked, then)
  // Of two parts in each other's way it is another thing with a third one in the place of either.
  if (isProblem(claim) && label.told && then && !was && !heard) return undefined
  // What is asked about as a whole is fine where they say so of all of it.
  if (at === undefined) return heard || section === undefined ? true : undefined
  if (section !== undefined) return section === at.section
  // A report has room for three moments, and names every section.
  return (
    at.section === undefined || was?.sections === undefined || was.sections.includes(at.section)
  )
}

/**
 * Whether an answer to a place is one to what would be asked now. It is on each
 * of the parts that they were asked about there, and stays that on the others
 * when one of them is mended. What is of no part goes by the question, with as
 * many seconds in it as it had then. To a blind place that was all there can be.
 */
function isAnswerTo(
  label: Label,
  asked: Asked,
  { report: then, blind }: Verdict,
  report: Report,
): boolean {
  const { claim, at, who } = asked
  if (!at) return false
  // A section is where it is, and not whom it is of.
  const isOfPart = who !== undefined && who !== at.section
  const whom = isOfPart ? whomAsked(label, then) : undefined
  if (isOfPart && whom) {
    const those = then && (label.told ? then.problems : (then.close ?? []))
    // Of two parts in each other's way it is another thing with a third one in the place of either.
    return whom.includes(who) && (!isProblem(claim) || !those || those.some(isSame(asked)))
  }
  if (blind) return !isOfPart
  return label.words === questionOf(claim, { ...at, lasts: label.at?.lasts }, report)
}

/** Of which parts they were asked about at a place. Undefined where nobody knows any more. */
function whomAsked(
  { code, about, at }: Label,
  then: ReportSaid | undefined,
): readonly string[] | undefined {
  if (about !== undefined) return [about]
  if (at?.parts) return at.parts
  const its = then?.remarks.find((each) => each.code === code)
  // Who has a note in a bar of the piece is known where it is known which bar of its section that is.
  if (!its || !at || (OF_NOTES.includes(its.code) && !then?.sections)) return undefined
  return playing(its, at, then)
}

/** Whether what is said of somebody is said of this one. What is said of nobody is said of everybody. */
const isOf = (about: string | undefined, who: string | undefined): boolean =>
  about === undefined || who === undefined || about === who

/** Whether words that they were not asked for are on this one. A code alone is on everybody that the report said it of. */
function isWordOf(label: Label, who: string | undefined, then: ReportSaid | undefined): boolean {
  const { code, section, heard } = label
  const about = label.about === section ? undefined : label.about
  const isNamed = about !== undefined && !isBare(label)
  if (heard) return isOf(isNamed ? about : undefined, who)
  const whom = [
    ...(about === undefined ? [] : [about]),
    ...(isNamed || !then ? [] : whomSaid(code, then)),
  ]
  return who === undefined ? whom.length === 0 : whom.includes(who)
}

const endOf = ({ seconds, lasts = 0 }: Moment): number => seconds + lasts

/** Whether a place they were asked about is this one: in the same section, wherever that is played by now, or at the same seconds where a sound has none. */
function isOnePlace(
  { code }: Claim,
  [then, was = {}]: readonly [at: Moment, laid: Laid | undefined],
  [now, is = {}]: readonly [at: Moment, laid: Laid | undefined],
): boolean {
  if (then.section === undefined && now.section === undefined) {
    return then.seconds === now.seconds || (then.seconds < endOf(now) && now.seconds < endOf(then))
  }
  if (then.section !== now.section) return false
  if (!OF_NOTES.includes(code)) return true
  // Where nobody knows any more where the section began, it goes by the bar of the piece.
  const bar = barInSection(then, was)
  return bar === undefined ? then.bar === now.bar : bar === barInSection(now, is)
}

// --- What has changed since ----------------------------------------------------------------------------

/** Whether a report had this very note, over the same chord. */
const wasThere = ({ code }: Claim, note: NoteReport, then: ReportSaid | undefined): boolean =>
  (notesOf(code, then ?? {}) ?? []).some(
    (its) =>
      its.part === note.part &&
      its.section === note.section &&
      its.bar === note.bar &&
      its.beat === note.beat &&
      its.note === note.note &&
      its.over === note.over,
  )

/** Whether it is the same problem: of a part that is covered whatever covers it, and of two in each other's way of both of them. */
const isSame =
  ({ claim: { code, parts = [] }, who }: Asked) =>
  (its: Pick<Problem, 'parts' | 'sections'> & { readonly code: string }): boolean =>
    its.code === code &&
    (who === undefined || ofWhom(its).includes(who)) &&
    (code === 'hidden_part' || String(its.parts ?? []) === String(parts))

const saidOf = (
  asked: Asked,
  { problems }: ReportSaid,
): ReportSaid['problems'][number] | undefined => problems.find(isSame(asked))

/** What says how far off something is: the figures of a problem, how long it lasts, and which section it is of. */
interface Figures extends Pick<Problem, 'measured' | 'wanted'> {
  readonly lasts?: number
  readonly who?: string
}

/**
 * How far off something is, in dB, by its own figures and by a report. NaN where
 * nobody knows. A kept report can have been changed by hand, so nothing that was
 * measured of the whole has to be there. `now` is the report it is held against.
 */
type FarOff = (its: Figures, report: ReportSaid, now: ReportSaid) => number

const apart: FarOff = ({ measured = NaN, wanted = NaN }) => Math.abs(measured - wanted)
/** So many times as much, in dB: twice is three. */
const inDb = (times: number): number => 10 * Math.log10(times)
const asLong: FarOff = ({ lasts = NaN }) => inDb(lasts)
/** A level of a report, which has null where there is nothing to hear of it. */
const levelOf = (level: number | null | undefined): number =>
  level === null ? -Infinity : (level ?? NaN)

/** How far off each thing is. Of what is not here no figure says that. */
const FAR_OFF: Readonly<Partial<Record<ProblemCode | RemarkCode, FarOff>>> = {
  // Without a figure it makes no sound at all.
  silent_part: (its, report, now) =>
    its.measured === undefined ? Infinity : apart(its, report, now),
  far_part: apart,
  crowded_low_end: apart,
  loudness_missed: apart,
  hidden_part: ({ measured = NaN, wanted = NaN }) => inDb(wanted / measured),
  empty_section: ({ measured = NaN }) => inDb(measured),
  clipped: ({ measured = NaN }) => inDb(measured),
  cut_ending: ({ measured = NaN }) => -measured,
  limited: (_, { limited = NaN }) => limited,
  too_peaky: (_, { overLoudness }) => overLoudness ?? NaN,
  // Of the band that stands out now. That another one did is no answer to this one.
  lopsided: (_, { whole }, now) => levelOf(whole?.balance?.[strongestIn(now.whole.balance)]),
  dark: (_, { whole }) => -levelOf(whole?.balance?.[CLEAR_BAND]),
  narrow: (_, { whole }) => -levelOf(whole?.width),
  over_full_scale: (_, { whole }) => levelOf(whole?.peak),
  silence_before: asLong,
  silence_inside: asLong,
  same_again: ({ who = '' }, report) => {
    const isSaid = whomSaid(OF_SECTION, report).includes(who)
    const played = (report.sections ?? []).filter(({ name }) => name === who).length
    return isSaid && played > 0 ? inDb(played) : NaN
  },
}

/** Whether something is so much further off than what they said no to that they have not heard it so. */
function isFurther({ at: place }: Label, asked: Asked, then: ReportSaid, now: ReportSaid): boolean {
  const { claim, at, who } = asked
  const farOff = FAR_OFF[claim.code]
  if (!farOff) return false
  // In words of their own they said it of all there was, and so of the longest.
  const all = then.remarks.flatMap((its) => (its.code === claim.code ? (its.at ?? []) : []))
  const lasts = Math.max(...(place ? [place] : all).map((each) => each.lasts ?? NaN))
  const [is, was] = [
    farOff({ ...('measured' in claim ? claim : {}), who, lasts: at?.lasts }, now, now),
    farOff({ ...saidOf(asked, then), who, lasts }, then, now),
  ]
  return is - was > FURTHER_DB
}
