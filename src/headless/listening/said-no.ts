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
import { inSeries, readWorkName } from '../tools/works'
import { type Claim, notesIn, playing, questionOf, questionOfAll, strongestIn } from './questions'
import { isBare, notesOf, standingOf, type Word } from './standing'
import { byWork, type Label, reportSaid, type ReportSaid, type Verdict, wordsIn } from './verdicts'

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
 * What they said no to of all that the report on this says, in any version of it
 * and of what is called the same but for a number. Of several words on a place
 * the newest counts, and where there is none, the newest on another place.
 */
export function noToIn(name: string, report: Report, verdicts: readonly Verdict[]): NoTo {
  const { series } = inSeries(name)
  // An answer to a reel does not say which of several variations that was cut from.
  const isWhole = readWorkName(name).variation === undefined
  const own = verdicts.filter(
    ({ work, kind }) => inSeries(work).series === series && (isWhole || kind !== 'reel'),
  )
  const words = byWork(own).flatMap((turns, version) =>
    standingOf(wordsIn(turns))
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
      close.some((near) => near === claim) || (label.told && !(then && isFurther(asked, then, now)))
    return isAsItWas && notesIn(claim, at, report).every((note) => wasThere(claim, note, then))
  }

  /** The last word on one of those that a claim is of, where that is a no. */
  const lastNo = (
    asked: Asked,
  ): { readonly turn: number; readonly isHere: boolean } | undefined => {
    const on = words.flatMap(({ word, version }) => {
      const isHere = isOn(word, asked, own[word.turn].report, report)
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
    const all = whomOf(claim, at, report).map((who) => lastNo({ claim, at, who }))
    const noes = all.flatMap((no) => no ?? [])
    if (noes.length < all.length) return undefined
    const last = Math.max(...noes.map(({ turn }) => turn))
    return { of: own[last].work, isHere: noes.every(({ isHere }) => isHere) }
  }
}

/** The version of which they said no to all that a claim is of: to each of its times, or to it as a whole where it is asked about so. */
export function deniedIn(claim: Claim, noTo: NoTo): string | undefined {
  const times = questionOfAll(claim) === undefined ? (claim.at ?? []) : []
  const noes = times.length > 0 ? times.map((at) => noTo(claim, at)) : [noTo(claim)]
  return noes.every((no) => no?.isHere) ? noes[0]?.of : undefined
}

// --- Whom something is of ---------------------------------------------------------------------------

/** Whom a problem is of. What covers a part, or is in its way, is named behind that. */
const ofWhom = ({ parts = [], sections = [] }: Pick<Problem, 'parts' | 'sections'>) =>
  parts.length > 0 ? parts.slice(0, 1) : sections

/** Whom a claim is of at one of its times. Where it is of several they are asked about all of those, so each needs a no. */
function whomOf(claim: Claim, at: Moment | undefined, report: Report) {
  const whom = isProblem(claim)
    ? ofWhom(claim)
    : claim.code === OF_SECTION
      ? sectionsAt(at ? [at] : [])
      : at
        ? (at.parts ?? playing(claim, at, report))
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

/** Whether a word is on that very place, or on another one like it. Undefined where it is on something else. */
function isOn(
  { label }: Word,
  asked: Asked,
  then: ReportSaid | undefined,
  report: Report,
): boolean | undefined {
  const { claim, at, who } = asked
  const { code, words, about, section, heard } = label
  if (code !== claim.code) return undefined
  if (label.number !== undefined) {
    // What they say yes to is there, whatever they were asked. A no is one to that very question.
    const isAsked = at !== undefined && words === questionOf(claim, at, report)
    if (!isAsked && !(heard && isOf(about, who))) return undefined
    return at !== undefined && label.at !== undefined && isOnePlace(claim, label.at, at)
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
function isOnePlace({ code }: Claim, then: Moment, now: Moment): boolean {
  if (then.section === undefined && now.section === undefined) {
    return then.seconds === now.seconds || (then.seconds < endOf(now) && now.seconds < endOf(then))
  }
  return then.section === now.section && (!OF_NOTES.includes(code) || then.bar === now.bar)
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

/** The same problem in a report: of a part that is covered whatever covers it, and of two in each other's way of both of them. */
const saidOf = (
  { claim: { code, parts = [] }, who }: Asked,
  { problems }: ReportSaid,
): ReportSaid['problems'][number] | undefined =>
  problems.find(
    (its) =>
      its.code === code &&
      (who === undefined || ofWhom(its).includes(who)) &&
      (code === 'hidden_part' || String(its.parts ?? []) === String(parts)),
  )

/**
 * How far off something is, in dB, by its own figures and by a report. NaN where
 * nobody knows. A kept report can have been changed by hand, so nothing that was
 * measured of the whole has to be there. `now` is the report it is held against.
 */
type FarOff = (
  its: Pick<Problem, 'measured' | 'wanted'>,
  report: ReportSaid,
  now: ReportSaid,
) => number

const apart: FarOff = ({ measured = NaN, wanted = NaN }) => Math.abs(measured - wanted)
/** So many times as much, in dB: twice is three. */
const inDb = (times: number): number => 10 * Math.log10(times)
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
}

/** Whether something is so much further off than it was that they have not heard it so. */
function isFurther(asked: Asked, then: ReportSaid, now: ReportSaid): boolean {
  const { claim } = asked
  const farOff = FAR_OFF[claim.code]
  if (!farOff) return false
  const [is, was] = [
    farOff('measured' in claim ? claim : {}, now, now),
    farOff(saidOf(asked, then) ?? {}, then, now),
  ]
  return is - was > FURTHER_DB
}
