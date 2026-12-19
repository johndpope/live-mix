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
  type Remark,
  type RemarkCode,
  type Report,
} from '../report'
import { KEPT } from '../report/moments'
import { BANDS, bandsTold, strongestIn } from '../report/profile'
import { CLEAR_BAND } from '../report/remarks'
import { type FineBand } from '../report/score'
import { inSeries, readWorkName } from '../tools/works'
import { sectionsAt } from './claims'
import {
  type AskedOf,
  bandIn,
  barInSection,
  type Claim,
  type Laid,
  notesIn,
  playing,
  questionOf,
  questionOfAll,
} from './questions'
import { countedReels } from './reel-answers'
import { isOneVersion, knownBy, lastOf, nameHeard, versionMade } from './spoken-of'
import { isBare, notesOf, standingOf, type Word, wordOf } from './standing'
import {
  type BlindAnswer,
  byWork,
  type Label,
  type OpenCode,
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

/** One of those that a claim is of at one of its times: a part, a section or a band, and nobody where it is of all that plays. */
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
/** What is said of some bands of a sound, and asked about at each of its times for one of them alone. */
const OF_BANDS: Claim['code'] = 'lopsided'

const isProblem = ({ code }: Claim): boolean => Object.hasOwn(PROBLEMS, code)

/**
 * What they said no to of all that the report on this says, in any version of
 * it. Of several words on a place the one on this very version counts, or else
 * the one on the version that was made last. Where there is none on that place it
 * goes so by those on another one.
 */
export const noToIn = (name: string, report: Report, verdicts: readonly Verdict[]): NoTo =>
  noToThis(name, report, reportSaid(report, undefined), verdicts)

/** The same by what is `now` said of it, and by what a question goes by. */
function noToThis(
  name: string,
  report: AskedOf,
  now: ReportSaid,
  verdicts: readonly Verdict[],
): NoTo {
  const its = readWorkName(name)
  const own = verdicts.filter(
    (each) =>
      readWorkName(each.work).name === its.name &&
      (each.kind !== 'reel' || isCutFrom(each, its.variation)),
  )
  // A yes says that something is wrong there. A no counts of an ear alone that heard what was spoilt.
  const answers = new Set(
    countedReels(own).flatMap(({ answers, isSpoiltHeard }) =>
      answers.filter(({ heard }) => heard || isSpoiltHeard),
    ),
  )
  const words = byWork(own).flatMap((turns) => {
    const version = versionMade(turns[0].verdict)
    return standingOf([...wordsIn(turns), ...turns.flatMap((turn) => blindWordsIn(turn, answers))])
      .filter(({ variation }) => variation === undefined || isOneOf(variation, its.variation))
      .map((word) => ({ word, version }))
  })
  const { close = [] } = now

  /** Whether a no is one to what is there now, of this one alone: another part can have a note there that it had not. */
  const counts = ({ label, turn }: Word, asked: Asked): boolean => {
    const { claim, at, who } = asked
    const then = own[turn].report
    const isAsItWas =
      close.some((near) => near === claim) ||
      (label.told && !(then && isFurther(label, asked, then, now)))
    const theirs = notesIn(claim, at, now).filter(({ part }) => isOf(part, who))
    return isAsItWas && theirs.every((note) => wasThere(claim, note, then))
  }

  /** The last word on one of those that a claim is of, where that is a no. */
  const lastNo = (
    asked: Asked,
  ): { readonly turn: number; readonly isHere: boolean } | undefined => {
    const on = words.flatMap(({ word, version }) => {
      const isHere = isOn(word, asked, own[word.turn], report)
      const { label, turn } = word
      if (isHere === undefined || !(label.heard || counts(word, asked))) return []
      return [{ heard: label.heard, isAnswer: label.number !== undefined, turn, version, isHere }]
    })
    const here = on.filter(({ isHere }) => isHere)
    const those = here.length > 0 ? here : on
    const onThis = those.filter(({ version }) => isOneVersion(version, inSeries(name)))
    const newest = lastOf(onThis.length > 0 ? onThis : those)?.version
    const there = those.filter(({ version }) => version === newest)
    const last = lastOf(there.filter(({ heard }) => !heard))
    // They answer one place after another, so a no to the second takes back no yes to the first.
    // What they had said of all of it, or of every variation, holds here until they say no to this.
    const isHeard = there.some(
      ({ heard, isAnswer, turn }) => heard && (isAnswer || !last || turn > last.turn),
    )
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

/** Whether something by this name is that variation of a sound. One that has no other is the same as the first of several. */
const isOneOf = (name: string, variation = 1): boolean =>
  (readWorkName(name).variation ?? 1) === variation

/**
 * Whether a reel was cut from this variation of a sound. An answer from before it
 * was kept from which of several that was is on none of them.
 */
const isCutFrom = ({ reel }: Verdict, variation: number | undefined): boolean =>
  reel?.of === undefined ? variation === undefined : isOneOf(reel.of, variation)

/** When a claim is asked about: at each of its times, or once where that is as a whole. */
export const timesOf = (claim: Claim): readonly (Moment | undefined)[] => {
  const { at = [] } = claim
  return questionOfAll(claim) === undefined && at.length > 0 ? at : [undefined]
}

/** What they said no to of that, each with the version they said it of. */
export const deniedAt = (
  claim: Claim,
  noTo: NoTo,
): readonly { readonly at?: Moment; readonly of: string }[] =>
  timesOf(claim).flatMap((at) => {
    const no = noTo(claim, at)
    return no?.isHere ? [{ at, of: no.of }] : []
  })

/** The version of which they said no to all that is asked about a claim. Undefined where something is left to ask. */
export function answeredIn(claim: Claim, noTo: NoTo): string | undefined {
  const noes = deniedAt(claim, noTo)
  return noes.length === timesOf(claim).length ? noes[0].of : undefined
}

/**
 * The same where that is all that a claim is of. A report keeps three times of it
 * and names every section, every part and every note, so each of those needs a no
 * as well.
 */
export const deniedIn = (claim: Claim, noTo: NoTo, report: Report): string | undefined =>
  untimedOf(claim, report).every((places) => places.some((at) => noTo(claim, at)?.isHere))
    ? answeredIn(claim, noTo)
    : undefined

/**
 * In which of the bands that a claim tells of it is fine by them: all of that,
 * or at some of its times. Nothing where it tells of one alone.
 */
export function fineBandsIn(claim: Claim, noTo: NoTo, report: Report): readonly FineBand[] {
  const bands = bandsOf(claim, report)
  if (bands.length < 2) return []
  return bands.flatMap(({ band, places }) => {
    const noes = places.flatMap((at) => {
      const no = noTo(claim, at)
      return no?.isHere ? [{ band, of: no.of, at }] : []
    })
    return noes.length === places.length
      ? [{ band, of: noes[0].of }]
      : noes.filter(({ at }) => !Number.isNaN(at.seconds))
  })
}

/**
 * Whether something that a report said of a version, and that nobody answered
 * there, is left to ask: not where they said no to all of it in another version,
 * since no reel asks about that again. It goes by the report that was kept with
 * what they said, for each of several variations by its own.
 */
export function isLeftToAsk(
  { work, digest, code }: OpenCode,
  verdicts: readonly Verdict[],
): boolean {
  const own = verdicts.flatMap((its) =>
    its.report && its.work === work && its.digest === digest
      ? [[nameHeard(its), { its, report: its.report }] as const]
      : [],
  )
  const asked = [...new Map(own)].flatMap(([name, { its, report }]) => {
    const known = knownBy(its)
    const theirs = verdicts.filter((each) => knownBy(each) === known)
    const noTo = noToThis(name, { whole: report.whole, piece: report }, report, theirs)
    return [...report.problems, ...report.remarks]
      .filter((claim) => claim.code === code)
      .map((claim) => !isAskedBy(claim, report) || answeredIn(claim, noTo) === undefined)
  })
  return asked.length === 0 || asked.includes(true)
}

/** Whether a report that was kept still says what is asked about a claim. Of the recordings it has no more than their name, and somebody can have changed it. */
const isAskedBy = ({ code }: Claim, { profile, whole }: ReportSaid): boolean =>
  code === 'too_peaky'
    ? profile === undefined
    : code !== OF_BANDS || strongestIn(whole?.balance ?? []) >= 0

/** Each band that a claim tells of, at each of its times and in each section that has none. */
function bandsOf(
  claim: Claim,
  report: Report,
): readonly { readonly band: string; readonly places: readonly Moment[] }[] {
  if (claim.code !== OF_BANDS) return []
  const all = [...(claim.at ?? []), ...untimedIn(claim)]
  return bandsTold(report).map((band) => ({
    band,
    places: (all.length > 0 ? all : [{ seconds: NaN }]).map((at) => ({ ...at, parts: [band] })),
  }))
}

/** A place in each section that a claim names and has no time in. */
function untimedIn(claim: Claim): readonly Moment[] {
  const named = 'sections' in claim ? (claim.sections ?? []) : []
  const timed = sectionsAt(claim.at ?? [])
  return named
    .filter((section) => !timed.includes(section))
    .map((section) => ({ seconds: NaN, section }))
}

/** A place for each part that a claim names and that is meant at none of its times. No report says which section that is in. */
function unmeantIn({ at = [], parts = [] }: Claim): readonly Moment[] {
  const meant = at.flatMap((each) => each.parts ?? parts)
  return parts
    .filter((part) => !meant.includes(part))
    .map((part) => ({ seconds: NaN, parts: [part] }))
}

/**
 * What a claim is of and is asked about at none of its times: each section it
 * names that has none, each part that is meant at none, each band, and each
 * note, wherever the section of that is played.
 */
function untimedOf(claim: Claim, report: Report): readonly (readonly Moment[])[] {
  const laid: Laid = report.piece ?? {}
  if (OF_NOTES.includes(claim.code)) {
    return notesIn(claim, undefined, laid).map(({ part, section, bar }) =>
      (laid.sections ?? []).flatMap((its) =>
        its.name === section
          ? [{ seconds: NaN, section, bar: its.bar + bar - 1, parts: [part] }]
          : [],
      ),
    )
  }
  return [
    ...[...untimedIn(claim), ...unmeantIn(claim)],
    ...bandsOf(claim, report).flatMap(({ places }) => places),
  ].map((at) => [at])
}

// --- Whom something is of ---------------------------------------------------------------------------

/** Whom a problem is of. What covers a part, or is in its way, is named behind that. */
const ofWhom = ({ parts = [], sections = [] }: Pick<Problem, 'parts' | 'sections'>) =>
  parts.length > 0 ? parts.slice(0, 1) : sections

/** Whom a claim is of at one of its times. Where it is of several they are asked about all of those, so each needs a no. */
function whomOf(
  claim: Claim,
  at: Moment | undefined,
  its: ReportSaid | undefined,
): readonly (string | undefined)[] {
  const whom = isProblem(claim)
    ? ofWhom(claim)
    : claim.code === OF_SECTION
      ? sectionsAt(at ? [at] : [])
      : claim.code === OF_BANDS
        ? at
          ? (at.parts ?? bandAsked(its))
          : its?.bands
        : at
          ? (at.parts ?? playing(claim, at, its))
          : claim.parts
  return whom && whom.length > 0 ? whom : [undefined]
}

/** The one band that a question at a time of a report is about. None where nobody knows its balance any more. */
const bandAsked = (its: ReportSaid | undefined): readonly string[] =>
  BANDS.filter((_, band) => band === strongestIn(its?.whole?.balance ?? []))

/** Everybody that a report said something of by this code. */
const whomSaid = (
  code: string | undefined,
  { problems, remarks, bands = [] }: ReportSaid,
): string[] => [
  ...problems.filter((its) => its.code === code).flatMap(ofWhom),
  ...remarks
    .filter((its) => its.code === code)
    .flatMap(({ parts = [], at = [] }) =>
      code === OF_SECTION ? sectionsAt(at) : code === OF_BANDS ? bands : parts,
    ),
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
    // Which band it was is known by the report that is kept with it.
    const [about, ...others] = code === OF_BANDS ? [] : whomOf(claim, at, report)
    // All of them were asked the same, so its words are what the report says there.
    const label = { words: claim.said, code, number, at, heard, told: true }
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
  report: AskedOf,
): boolean | undefined {
  const { claim, at, who } = asked
  const { code, section, heard } = label
  const { report: then } = verdict
  if (code !== claim.code) return undefined
  if (label.number !== undefined) {
    const those = problemsAsked(label, asked, then, report)
    // What they say yes to is there, of each that they were asked about, or of anybody where nobody knows whom.
    const isYes =
      heard &&
      (who === undefined || (whomAsked(label, then)?.includes(who) ?? true)) &&
      (those.length === 0 || those.some(isSame(asked)))
    if (!isYes && !isAnswerTo(label, asked, verdict, report)) return undefined
    return (
      at !== undefined &&
      label.at !== undefined &&
      isOnePlace(claim, [label.at, then], [at, report.piece])
    )
  }
  if (!isWordOf(label, who, then)) return undefined
  const was = then ? saidOf(asked, then) : []
  // Of two parts in each other's way it is another thing with a third one in the place of either.
  if (isProblem(claim) && label.told && then && was.length === 0 && !heard) return undefined
  // What is asked about as a whole is fine where they say so of all of it.
  if (at === undefined) return heard || section === undefined ? true : undefined
  if (section !== undefined) return section === at.section
  // The times of several bands are those of the one that was asked about. When the others are heard nobody knows.
  const isTimed = code !== OF_BANDS || who === undefined || bandAsked(then).includes(who)
  const there = isTimed ? sectionsOf(was) : undefined
  return at.section === undefined || there === undefined || there.includes(at.section)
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
  report: AskedOf,
): boolean {
  const { claim, at, who } = asked
  if (!at) return false
  // A section is where it is, and not whom it is of.
  const isOfPart = who !== undefined && who !== at.section
  const whom = isOfPart ? whomAsked(label, then) : undefined
  if (isOfPart && whom) {
    const those = problemsAsked(label, asked, then, report)
    return whom.includes(who) && (!isProblem(claim) || !then || those.some(isSame(asked)))
  }
  if (blind) return !isOfPart || claim.code === OF_BANDS
  return label.words === questionOf(claim, { ...at, lasts: label.at?.lasts }, report)
}

/**
 * The problem that they were asked about at a place, by the words of it. A part
 * can be in the way of two others, and each of those is a thing of its own.
 */
const problemsAsked = (
  { words, told }: Label,
  { claim, at }: Asked,
  then: ReportSaid | undefined,
  report: AskedOf,
): readonly Claim[] =>
  isProblem(claim) && at
    ? ((told ? then?.problems : then?.close) ?? []).filter((its) =>
        [its.said, questionOf(its, at, report)].includes(words),
      )
    : []

/** Of which parts they were asked about at a place, or of which band. Undefined where nobody knows any more. */
function whomAsked(
  { words, code, about, at }: Label,
  then: ReportSaid | undefined,
): readonly string[] | undefined {
  if (about !== undefined) return [about]
  if (at?.parts) return at.parts
  if (code === OF_BANDS) {
    // A blind place has no such question, and is one to the band that it would have asked about.
    const band = bandIn(words)
    const whom = band === undefined ? bandAsked(then) : [band]
    return whom.length > 0 ? whom : undefined
  }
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
  // Before it was kept which bands a report told of, it can have been any.
  if (code === OF_BANDS && (who === undefined || !then?.bands)) return about === undefined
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

/** All that a report said of the same. Of one part it can have several remarks by one code. */
const saidOf = (
  asked: Asked,
  { problems, remarks }: ReportSaid,
): readonly (ReportSaid['problems'][number] | Remark)[] => [
  ...problems.filter(isSame(asked)),
  ...remarks.filter(
    ({ code, parts }) =>
      code === asked.claim.code &&
      (asked.who === undefined || (parts?.includes(asked.who) ?? true)),
  ),
]

/**
 * In which sections a report said some things. Undefined where nobody knows: it
 * keeps three times of a thing and does not name the sections of each.
 */
function sectionsOf(
  said: readonly Pick<Remark, 'at' | 'sections'>[],
): readonly string[] | undefined {
  const all = said.map(({ at = [], sections }) =>
    sections || at.length === 0 || at.length === KEPT ? sections : sectionsAt(at),
  )
  return all.length === 0 || all.includes(undefined) ? undefined : all.flatMap((each) => each ?? [])
}

/** What says how far off something is: the figures of a problem, how long it lasts, and which section or band it is of. */
interface Figures extends Pick<Problem, 'measured' | 'wanted'> {
  readonly lasts?: number
  readonly who?: string
}

/**
 * How far off something is, in dB, by its own figures and by a report. NaN where
 * nobody knows. A kept report can have been changed by hand, so nothing that was
 * measured of the whole has to be there.
 */
type FarOff = (its: Figures, report: ReportSaid) => number

const apart: FarOff = ({ measured = NaN, wanted = NaN }) => Math.abs(measured - wanted)
/** So many times as much, in dB: twice is three. */
const inDb = (times: number): number => 10 * Math.log10(times)
/** By a figure that counts: the seconds, the cents, or the places it is heard in. */
const asMuch: FarOff = ({ measured = NaN }) => inDb(Math.abs(measured))
const asLong: FarOff = ({ lasts = NaN }) => inDb(lasts)
/** A level of a report, which has null where there is nothing to hear of it. */
const levelOf = (level: number | null | undefined): number =>
  level === null ? -Infinity : (level ?? NaN)

/** How far off each thing is. Of what is not here no figure says that. */
const FAR_OFF: Readonly<Partial<Record<ProblemCode | RemarkCode, FarOff>>> = {
  // Without a figure it makes no sound at all.
  silent_part: (its, report) => (its.measured === undefined ? Infinity : apart(its, report)),
  far_part: apart,
  crowded_low_end: apart,
  loudness_missed: apart,
  hidden_part: ({ measured = NaN, wanted = NaN }) => inDb(wanted / measured),
  empty_section: asMuch,
  clipped: asMuch,
  cut_ending: ({ measured = NaN }) => -measured,
  clash: asMuch,
  clash_in_part: asMuch,
  overtone_clash: asMuch,
  tone_outside: asMuch,
  out_of_tune: asMuch,
  chord_rings_on: apart,
  gone_in_mono: apart,
  limited: (_, { limited = NaN }) => limited,
  too_peaky: (_, { overLoudness }) => overLoudness ?? NaN,
  lopsided: ({ who = '' }, { whole }) => levelOf(whole?.balance?.[BANDS.indexOf(who)]),
  dark: (_, { whole }) => -levelOf(whole?.balance?.[CLEAR_BAND]),
  narrow: (_, { whole }) => -levelOf(whole?.width),
  over_full_scale: (_, { whole }) => levelOf(whole?.peak),
  silence_before: asLong,
  silence_inside: asLong,
  hollow: (_, { sections = [] }) => {
    const holes = sections.flatMap(({ hole }) => (hole ? [hole.deep] : []))
    return holes.length > 0 ? Math.max(...holes) : NaN
  },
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
    farOff({ ...('measured' in claim ? claim : {}), who, lasts: at?.lasts }, now),
    farOff({ ...saidOf(asked, then)[0], who, lasts }, then),
  ]
  return is - was > FURTHER_DB
}
