// What a person said no to is not asked of the next version again. A change to
// the pad leaves the low notes of the piano as they were, and what the report
// says of those as well. So all that a report says is held against what they
// said of the same thing in any other version: a no to that very place, a no to
// another place like it, or none.
//
// A no is one to what they heard. It is none to what is further off by now, to a
// note that was not there, or to a problem that the report had only come near to.
//
// What they said yes to is not asked again either, for as long as it is there as it
// was: they would say yes once more, and it waits to be mended. Once it is nearer by
// as much as a no would count for, or a note of it is another one, they are asked.

import { readPitch } from '../music'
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
import { type ToneCode } from '../report/harmony-groups'
import { KEPT } from '../report/moments'
import { BANDS, bandsTold, strongestIn } from '../report/profile'
import { CLEAR_BAND } from '../report/remarks'
import { type FineBand, type SaidOf } from '../report/score'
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
import {
  GONE,
  heardOf,
  isOneVersion,
  knownBy,
  lastOf,
  type MadeFrom,
  type MadeVersion,
  nameHeard,
  spokenOf,
  versionMade,
} from './spoken-of'
import { isBare, isOfNotes, notesOf, standingOf, type Word, wordOf } from './standing'
import {
  besideIn,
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
  /** The version they said it of, or the one variation of it that they spoke of. */
  readonly of: string
  /** Whether it is of that very place. Else it is of another one in the piece. */
  readonly isHere: boolean
}

/** What they said to something that a report says where that leaves nothing to ask: a no, or a yes to what is there as it was. */
export interface Said extends SaidNo {
  /** They said yes to it there, and nobody can have mended it since. */
  readonly isYes?: true
  /** That yes was to a place, or on the section that they named, and not to all of it. */
  readonly isOfPlace?: true
}

/** What they said no to of a claim, at one of its times or, without one, of all of it. */
export type NoTo = (claim: Claim, at?: Moment) => SaidNo | undefined

/** The same with what they said yes to. */
export type SaidTo = (claim: Claim, at?: Moment) => Said | undefined

/** Somebody that a claim is of: a part, a section or a band, and nobody where it is of all that plays. */
type Who = string | undefined

/** One of those that a claim is of at one of its times, and all of them. */
interface Asked {
  readonly claim: Claim
  readonly at: Moment | undefined
  readonly who: Who
  readonly whom: readonly Who[]
}

/** What they said last on one of those. */
interface Last {
  /** The one of all verdicts on it, and the version that is on. */
  readonly turn: number
  readonly version: MadeVersion
  readonly isHere: boolean
  readonly isYes: boolean
  /** Whether it is on a place or a section that they named. */
  readonly isOfPlace: boolean
}

/** How much further off a thing is, in dB, when it is not what they heard any more. A choice: with less, a no would be gone after most changes. */
const FURTHER_DB = 3
/**
 * What else is asked about that is of tones: of the notes that are heard at a place, wherever
 * those come in that section, or of how a part sounds in there, whatever it plays.
 */
const HEARD_IN: Readonly<Partial<Record<Claim['code'], 'its notes' | 'the part'>>> = {
  clash: 'its notes',
  clash_in_part: 'its notes',
  overtone_clash: 'its notes',
  tone_outside: 'its notes',
  close_tones: 'its notes',
  chord_rings_on: 'the part',
  out_of_tune: 'the part',
  unwritten_notes: 'the part',
  gone_in_mono: 'the part',
  low_thirds: 'the part',
  drum_off_key: 'the part',
  muddy_pedal: 'the part',
} satisfies Record<
  ToneCode | 'close_tones' | 'low_thirds' | 'drum_off_key' | 'muddy_pedal',
  'its notes' | 'the part'
>
/** What is said of a section, and named by its times alone. */
const OF_SECTION: Claim['code'] = 'same_again'
/** What is said of some bands of a sound, and asked about at each of its times for one of them alone. */
const OF_BANDS: Claim['code'] = 'lopsided'

const isProblem = ({ code }: Claim): boolean => Object.hasOwn(PROBLEMS, code)

/** What they said no to, of all that they said. */
export const noesOf =
  (saidTo: SaidTo): NoTo =>
  (claim, at) => {
    const said = saidTo(claim, at)
    return said?.isYes ? undefined : said
  }

/**
 * What they said, in any version of it, to all that the report on this says: no,
 * or else yes, or called wrong by its code, and that is there as it was. No reel
 * asks about any of it. Of several words on a place the one on this very version
 * counts, or else the one on the version that was made last. Where there is none
 * on that place it goes so by those on another one.
 */
export function saidToIn(name: string, report: Report, verdicts: readonly Verdict[]): SaidTo {
  const its = readWorkName(name)
  const own = verdicts.filter(
    (each) =>
      readWorkName(each.work).name === its.name &&
      (each.kind !== 'reel' || isCutFrom(each, its.variation)),
  )
  const inBlind = blindWordsIn(own)
  const words = byWork(own).flatMap((turns) => {
    const version = versionMade(turns[0].verdict)
    return standingOf([...wordsIn(turns), ...inBlind(turns).map(({ word }) => word)])
      .filter(({ variation }) => variation === undefined || isOneOf(variation, its.variation))
      .map((word) => ({ word, version }))
  })
  const now = reportSaid(report, undefined)
  const { close = [] } = now
  /** The version or the variation that they said something of, by its name. One that was thrown away can have had the name of this one. */
  const nameOf = (turn: number): string => {
    const of = nameHeard(own[turn])
    const isOther = spokenOf(own[turn]).isThrownAway && readWorkName(of).version === its.version
    return `${of}${isOther ? GONE : ''}`
  }

  /** Whether a no is one to what is there now, of this one alone: another part can have a note there that it had not. */
  const counts = ({ label, turn }: Word, asked: Asked): boolean => {
    const { claim, at, who } = asked
    const then = own[turn].report
    const further = then ? furtherBy(label, asked, then, now) : NaN
    // Where nobody knows what it was, a no is one to what is there in the very version that they said it of.
    const isAsItWas =
      close.some((near) => near === claim) ||
      (label.told &&
        (further === undefined
          ? isOneVersion(versionMade(own[turn]), inSeries(name))
          : !(further > FURTHER_DB)))
    const theirs = notesIn(claim, at, now).filter(({ part }) => isOf(part, who))
    return isAsItWas && theirs.every((note) => wasThere(claim, note, then))
  }

  /** Whether they said yes to what is asked about, or called it wrong by its code, and it is there as it was. */
  const isStill = (word: Word, asked: Asked): boolean => {
    const { label, turn } = word
    const { claim, at, who, whom } = asked
    const { report: then, blind } = own[turn]
    const isAnswer = label.number !== undefined
    // It is a yes to that wherever a no would be one. A blind place asks about no one thing.
    const asNo = { ...word, label: { ...label, heard: false } }
    if ((isAnswer && blind) || !isOn(asNo, asked, own[turn], report)) return false
    const isLess =
      (label.told && close.some((near) => near === claim)) ||
      (then !== undefined && (furtherBy(label, asked, then, now) ?? NaN) < -FURTHER_DB)
    // At a place of several parts it is one of them at least, and that can be one that is mended since.
    const parts = isAnswer ? (whomAsked(label, then) ?? []) : []
    const notes = [now, { ...then, sections: now.sections }].flatMap((laid) =>
      notesIn(claim, at, laid).filter(({ part }) => isOf(part, who)),
    )
    return (
      !isLess &&
      parts.every((part) => whom.includes(part)) &&
      notes.every((note) => [then, now].every((its) => wasThere(claim, note, its)))
    )
  }

  /** What they said last on one of those that a claim is of: a no, or a yes to what is there as it was. */
  const lastOn = (asked: Asked): Last | undefined => {
    const { at } = asked
    const on = words.flatMap(({ word, version }) => {
      const { report: then } = own[word.turn]
      const isHere = isOn(word, asked, own[word.turn], report)
      const { turn } = word
      const { number, at: was, heard } = word.label
      if (isHere === undefined || !(heard || counts(word, asked))) return []
      const isAnswer = number !== undefined
      const isOne =
        was !== undefined && at !== undefined && isOneBar([was, then], [at, report.piece])
      const isToThis = isAnswer && isHere && isOne
      const isOfPlace = isAnswer || word.label.section !== undefined
      return [{ word, heard, isAnswer, isToThis, isOfPlace, turn, version, isHere }]
    })
    const here = on.filter(({ isHere }) => isHere)
    const those = here.length > 0 ? here : on
    const onThis = those.filter(({ version }) => isOneVersion(version, inSeries(name)))
    const newest = lastOf(onThis.length > 0 ? onThis : those)?.version
    const all = those.filter(({ version }) => version === newest)
    // They answer one place after another, so what they say to the second is no word on the first.
    const there = all.some(({ isToThis }) => isToThis)
      ? all.filter(({ isAnswer, isToThis }) => isToThis || !isAnswer)
      : all
    const no = lastOf(there.filter(({ heard }) => !heard))
    // What they had said of all of it, or of every variation, holds here until they say no to this.
    const heard = there.filter(
      (each) => each.heard && (each.isAnswer || !no || each.turn > no.turn),
    )
    if (heard.length === 0) return no && { ...no, isYes: false }
    // Beside a no to another place of the section nobody knows of this one.
    const yeses = heard.filter(
      ({ word, isAnswer, isToThis }) => (!no || isToThis || !isAnswer) && isStill(word, asked),
    )
    const yes = lastOf(yeses)
    // Where they called all of it wrong it is that, whichever places of it they said yes to as well.
    return yes && { ...yes, isYes: true, isOfPlace: yeses.every((its) => its.isOfPlace) }
  }

  return (claim, at) => {
    const whom = whomOf(claim, at, now)
    const all = whom.map((who) => lastOn({ claim, at, who, whom }))
    const said = all.flatMap((each) => each ?? [])
    const yes = lastOf(said.filter(({ isYes }) => isYes))
    if (yes) {
      const { turn, isOfPlace } = yes
      return { of: nameOf(turn), isHere: true, isYes: true, ...(isOfPlace && { isOfPlace }) }
    }
    if (said.length < all.length) return undefined
    const last = Math.max(...said.map(({ turn }) => turn))
    return { of: nameOf(last), isHere: said.every(({ isHere }) => isHere) }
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

/** What they said of each time of that, with the version they said it of. */
export const saidAt = (
  claim: Claim,
  saidTo: SaidTo,
): readonly (Omit<Said, 'isHere'> & { readonly at?: Moment })[] =>
  timesOf(claim).flatMap((at) => {
    const said = saidTo(claim, at)
    return said?.isHere ? [{ at, of: said.of, isYes: said.isYes }] : []
  })

/** The version of which they said so of all that is asked about a claim. Undefined where something is left to ask. */
export function answeredIn(claim: Claim, saidTo: SaidTo): string | undefined {
  const all = saidAt(claim, saidTo)
  return all.length === timesOf(claim).length ? all[0].of : undefined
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
 * Where they heard what a claim says and it is there as it was, each time with the
 * version they said it of: at which of its times, in which of the sections that have
 * none, and in which of its bands where it tells of several. Without a place where
 * they called all of it wrong.
 */
export function confirmedIn(claim: Claim, saidTo: SaidTo, report: Report): readonly SaidOf[] {
  const bands = bandsOf(claim, report)
  if (bands.length > 1) {
    return bands.flatMap(({ band, places }) =>
      heardAt(claim, places, saidTo).map((each) => ({ ...each, band })),
    )
  }
  const isOfAll = questionOfAll(claim) !== undefined
  return heardAt(claim, [...timesOf(claim), ...(isOfAll ? [] : untimedIn(claim))], saidTo)
}

function heardAt(
  claim: Claim,
  places: readonly (Moment | undefined)[],
  saidTo: SaidTo,
): readonly SaidOf[] {
  const yeses = places.flatMap((at) => {
    const said = saidTo(claim, at)
    return said?.isYes ? [{ ...said, at }] : []
  })
  const isAll = yeses.length === places.length && yeses.every(({ isOfPlace }) => !isOfPlace)
  return isAll
    ? [...new Set(yeses.map(({ of }) => of))].map((of) => ({ of }))
    : yeses.map(({ of, at }) => ({ of, ...(at && { at }) }))
}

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
  if (isOfNotes(claim.code)) {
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
const bandAsked = (its: ReportSaid | undefined): readonly string[] => {
  const band = strongestIn(its?.whole?.balance ?? [])
  return band === undefined ? [] : [band]
}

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

/** An answer to a place of a blind reel, as a word on what the report says there. */
interface BlindWord {
  readonly answer: BlindAnswer
  readonly word: Word
  readonly claim: Claim
  readonly at: Moment
  /** All of whom it is a word. */
  readonly whom: readonly Who[]
  readonly report: ReportSaid
}

/**
 * The answers to blind reels that count, as words on what the report says at each of their
 * places, by the verdicts that they are in. They were asked whether anything is wrong there. So
 * a yes says that, and a no counts of an ear alone that heard what was spoilt. On what was
 * spoilt or clean they are no word on the piece.
 */
export function blindWordsIn(
  verdicts: readonly Verdict[],
): (turns: readonly Turn[]) => readonly BlindWord[] {
  const counted = new Set(
    countedReels(verdicts).flatMap(({ answers, isSpoiltHeard }) =>
      answers.filter(({ heard }) => heard || isSpoiltHeard),
    ),
  )
  const wordsOf = (its: Turn, answer: BlindAnswer): BlindWord[] => {
    const { number, heard, truth } = answer
    const { report } = its.verdict
    if (!report || !counted.has(answer) || truth?.what !== 'found') return []
    const { code, said, at } = truth
    const claim = [...report.problems, ...report.remarks].find(
      (each) => each.code === code && each.said === said,
    )
    if (!claim) return []
    const whom = whomOf(claim, at, report)
    // Which band it was is known by the report that is kept with it.
    const [about, ...others] = code === OF_BANDS ? [] : whom
    // All of them were asked the same, so its words are what the report says there.
    const label = { words: claim.said, code, number, at, heard, told: true }
    const isOfOne = others.length === 0 && about !== undefined
    const word = wordOf(isOfOne ? { ...label, about } : label, besideIn(its))
    return [{ answer, word, claim, at, whom, report }]
  }
  return (turns) =>
    turns.flatMap((its) => (its.verdict.blind ?? []).flatMap((answer) => wordsOf(its, answer)))
}

/**
 * The noes of blind reels that count, as words on what the report says there: they take back what
 * was called wrong as those of any other reel do. A yes to that very thing since takes such a no
 * back. It is no word itself, since nobody asked them what they heard. What is made `from` a
 * version has what they said of that and of those that it was made from, so a yes in any other
 * one takes back nothing of that.
 */
export function blindNoes(
  verdicts: readonly Verdict[],
  from?: MadeFrom,
): (turns: readonly Turn[]) => readonly Word[] {
  const wordsOf = blindWordsIn(verdicts)
  const all = byWork(verdicts).flatMap((turns) => {
    const [{ verdict }] = turns
    const [work, version] = [knownBy(verdict), versionMade(verdict)]
    const isOnWay = from?.series === work && from.has(heardOf({ verdict }))
    // As for any no, two pieces that only the number in their titles tells apart are two.
    const its = { title: JSON.stringify([work, version.number]), version, isOnWay }
    return wordsOf(turns).map((each) => ({ ...each, ...its, turn: each.word.turn }))
  })
  type Its = (typeof all)[number]
  const isTakenBack = (no: Its, who: Who): boolean =>
    all.some((yes) => {
      const { claim, at, whom, report } = yes
      const isSince = yes.title === no.title && lastOf([no, yes]) === yes
      if (!yes.word.label.heard || !isSince || (no.isOnWay && !yes.isOnWay)) return false
      const on = { whole: report.whole, piece: report }
      return (
        whom.includes(who) &&
        isOn(no.word, { claim, at, who, whom }, verdicts[no.turn], on) === true &&
        // They answer one place after another, so what they say to the second is no word on the first.
        (yes.version !== no.version || isOneBar([no.at, no.report], [at, report]))
      )
    })
  const noes = all.flatMap((its): Word[] => {
    const { word, whom } = its
    if (word.label.heard) return []
    const left = whom.filter((who) => !isTakenBack(its, who))
    // A place can be of several parts, and one of them can be wrong since.
    return left.length === whom.length
      ? [word]
      : left.map((about) => ({ ...word, label: { ...word.label, about } }))
  })
  return (turns) => noes.filter(({ turn }) => turns.some((its) => its.turn === turn))
}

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
  // Of two parts in each other's way it is another thing with a third one in the place of either. A part
  // that they name in a complaint is what is wrong there, whatever is beside it.
  const isOnPair = !heard || isBare(label)
  if (isProblem(claim) && label.told && then && was.length === 0 && isOnPair) return undefined
  // What is asked about as a whole is fine where they say so of all of it.
  if (at === undefined) return heard || section === undefined ? true : undefined
  // What is heard in its notes was so at each place that the report had, where it kept all of those.
  const there = placesOf(claim, was)
    .filter((place) => section === undefined || section === place.section)
    .map((place) => isOnePlace(claim, [place, then], [at, report.piece]))
  if (there.length > 0 && !there.includes(true)) return there.includes(false) ? false : undefined
  if (section !== undefined) return section === at.section
  // The times of several bands are those of the one that was asked about. When the others are heard nobody knows.
  const isTimed = code !== OF_BANDS || who === undefined || bandAsked(then).includes(who)
  const sections = isTimed ? sectionsOf(was) : undefined
  return at.section === undefined || sections === undefined || sections.includes(at.section)
}

/**
 * Where a report said what is heard in its notes, if it kept each place of that: it has the
 * worst three, and the worst of what begins in one bar. None of any where it can have had more.
 */
function placesOf(
  { code }: Claim,
  said: readonly (ReportSaid['problems'][number] | Remark)[],
): readonly Moment[] {
  const isWhole = said.every(({ at = [], ...its }) => {
    const all = 'measured' in its ? (its.measured ?? Infinity) : Infinity
    return at.length < KEPT || all <= at.length
  })
  return HEARD_IN[code] === 'its notes' && isWhole ? said.flatMap(({ at = [] }) => at) : []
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
  { words, told, at: place }: Label,
  { claim, at }: Asked,
  then: ReportSaid | undefined,
  report: AskedOf,
): readonly Claim[] =>
  isProblem(claim) && at
    ? ((told ? then?.problems : then?.close) ?? []).filter((its) =>
        [its.said, questionOf(its, place ?? at, report)].includes(words),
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
  if (!its || !at || (isOfNotes(its.code) && !then?.sections)) return undefined
  return playing(its, at, then)
}

/** Whether what is said of somebody is said of this one. What is said of nobody is said of everybody. */
const isOf = (about: string | undefined, who: string | undefined): boolean =>
  about === undefined || who === undefined || about === who

/**
 * Whether words that they were not asked for are on this one. A code alone is on
 * everybody that the report said it of, and a complaint that the report did not say
 * can be on anybody.
 */
function isWordOf(label: Label, who: string | undefined, then: ReportSaid | undefined): boolean {
  const { code, section, heard } = label
  const about = label.about === section ? undefined : label.about
  const isNamed = about !== undefined && !isBare(label)
  // Before it was kept which bands a report told of, it can have been any.
  if (!heard && code === OF_BANDS && (who === undefined || !then?.bands)) return about === undefined
  const whom = [
    ...(about === undefined ? [] : [about]),
    ...(isNamed || !then ? [] : whomSaid(code, then)),
  ]
  if (heard) return who === undefined || whom.length === 0 || whom.includes(who)
  return who === undefined ? whom.length === 0 : whom.includes(who)
}

const endOf = ({ seconds, lasts = 0 }: Moment): number => seconds + lasts

/** A moment of a piece, and where the sections of that are played. */
type Placed = readonly [at: Moment, laid: Laid | undefined]

/**
 * Whether a place they were asked about is this one: in the same section, wherever that is
 * played by now, or at the same seconds where a sound has none. What is heard in its notes is
 * in the same ones as well. Where nobody knows that, or where they are told in another octave or
 * as the one alone that gives way, it is in the same bar. In other ones it is something else,
 * which is undefined.
 */
function isOnePlace({ code }: Claim, then: Placed, now: Placed): boolean | undefined {
  const [[was], [is]] = [then, now]
  const goesByNotes = HEARD_IN[code] === 'its notes'
  const areSame = goesByNotes ? areSameNotes(was, is) : undefined
  const isByBar = isOfNotes(code) || (goesByNotes && !areSame)
  const isThere =
    was.section === undefined && is.section === undefined
      ? was.seconds === is.seconds || (was.seconds < endOf(is) && is.seconds < endOf(was))
      : was.section === is.section && (!isByBar || isOneBar(then, now))
  if (areSame !== false) return isThere
  return isThere && wereTold(was, is) ? true : undefined
}

/**
 * Whether the same notes are wrong at two places, however they are written. Undefined where
 * nobody knows: a report from before names none, and one note by itself is another matter over
 * another chord.
 */
function areSameNotes(was: Moment, is: Moment): boolean | undefined {
  if (!was.notes || !is.notes) return undefined
  const [then, now] = [was.notes, is.notes].map((names) => String(names.map(readPitch).sort()))
  if (then !== now) return false
  return is.notes.length > 1 || (is.over !== undefined && is.over === was.over) || undefined
}

/**
 * Whether each note that is told of a place by now was told of it then, in whichever octave: the
 * one that gives way, beside the same one or by itself. An instrument sounds more than one octave
 * with its keys, and a report has the worst alone of what is wrong with a note at one time. That
 * goes by how loud each is, which nobody knows of a piece that is not made yet.
 */
function wereTold(was: Moment, is: Moment): boolean {
  const [then, now] = [was, is].map(({ notes = [] }) =>
    notes.map((name) => Number(readPitch(name)) % 12),
  )
  return now.every((note, index) => note === then[index])
}

/** Whether two places of one section are in the same bar of it. Where nobody knows any more where that began, it goes by the bar of the piece. */
function isOneBar([was, laid = {}]: Placed, [is, now = {}]: Placed): boolean {
  const bar = barInSection(was, laid)
  return bar === undefined ? was.bar === is.bar : bar === barInSection(is, now)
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

/** What a report says of some parts, at some places. */
type OfParts = Pick<Problem, 'parts' | 'sections' | 'at'> & { readonly code: string }

/** Whether it is the same problem: of a part that is covered whatever covers it, and of two in each other's way of both of them. */
const isSame =
  ({ claim, who }: Asked) =>
  (its: OfParts): boolean =>
    its.code === claim.code &&
    (who === undefined || ofWhom(its).includes(who)) &&
    (its.code === 'hidden_part' || areOfSameParts(claim, its))

/**
 * Whether two problems are of the same parts. Of tones the first of them gives way, and which others
 * are named beside it goes by how loud each is. So where both have the notes of each place those say
 * what is heard there. Where one of them has none, all the parts that the one names are among those
 * of the other, and there are two at least.
 */
function areOfSameParts(claim: Claim, its: OfParts): boolean {
  const [few, many] = [claim, its]
    .map(({ parts = [] }) => parts)
    .sort((a, b) => a.length - b.length)
  const areAmong = few.length > 1 && few.every((part) => many.includes(part))
  const haveNotes = [claim, its].every(
    ({ at = [] }) => at.length > 0 && at.every(({ notes }) => notes),
  )
  const isOfTones = HEARD_IN[claim.code] !== undefined
  return String(few) === String(many) || (isOfTones && (haveNotes || areAmong))
}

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
  /** The section that it is looked at in. Without one all of them are. */
  readonly section?: string
}

/**
 * How far off something is, in dB, by its own figures and by a report. NaN where
 * nobody knows. A kept report can have been changed by hand, so nothing that was
 * measured of the whole has to be there.
 */
type FarOff = (its: Figures, report: ReportSaid) => number

const apart: FarOff = ({ measured = NaN, wanted = NaN }) => Math.abs(measured - wanted)
/** Further down than it may be. A section by itself can be less far down than that, though a bar of it is. */
const under: FarOff = ({ measured = NaN, wanted = NaN }) => wanted - measured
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
  silent_part: (its, report) => (its.measured === undefined ? Infinity : under(its, report)),
  far_part: under,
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
  wet: (_, { late = NaN }) => late,
  over_full_scale: (_, { whole }) => levelOf(whole?.peak),
  silence_before: asLong,
  silence_inside: asLong,
  hollow: ({ section }, { sections = [] }) => {
    const those = sections.filter(({ name }) => section === undefined || name === section)
    const holes = those.flatMap(({ hole }) => (hole ? [hole.deep] : []))
    return holes.length > 0 ? Math.max(...holes) : NaN
  },
  same_again: ({ who = '' }, report) => {
    const isSaid = whomSaid(OF_SECTION, report).includes(who)
    const played = (report.sections ?? []).filter(({ name }) => name === who).length
    return isSaid && played > 0 ? inDb(played) : NaN
  },
}

/** What is asked about in each of its sections and has one figure for all of them. */
const OF_ALL: readonly Claim['code'][] = ['crowded_low_end', 'loudness_missed']

/**
 * What was measured of something in a section, or of all of it without one. Undefined where nobody
 * knows: a report from before has one figure for several sections, and it is that of the first
 * time that it tells of.
 */
function figuresIn(
  its: ReportSaid['problems'][number] | Claim,
  section: string | undefined,
): Pick<Problem, 'measured' | 'wanted'> | undefined {
  if (!('measured' in its)) return {}
  const { code, at, wanted, bySection } = its
  if (section === undefined || OF_ALL.includes(code)) return its
  const there = bySection?.find((each) => each.section === section)
  if (there) return { wanted, ...there }
  return at?.[0]?.section === section ? its : undefined
}

/**
 * How much oftener than then the notes of a place are heard, in dB: in its section, or anywhere
 * where they said no to all of it. Others that are wrong are none of what they heard. Undefined
 * where a report has not kept each place with its notes.
 */
function oftenerBy(
  { at: place, section, heard }: Label,
  { claim, at }: Asked,
  said: readonly (ReportSaid['problems'][number] | Claim)[],
  then: ReportSaid,
  now: ReportSaid,
): number | undefined {
  const isWhole = [claim, ...said].every(({ at: places = [], ...its }) => {
    const all = 'measured' in its ? its.measured : undefined
    return all !== undefined && all <= places.length && places.every(({ notes }) => notes)
  })
  if (!at || !isWhole) return undefined
  const isOfAll = !heard && !place && section === undefined
  const often = (its: typeof said, laid: ReportSaid, like: Placed): number =>
    its
      .flatMap((each) => each.at ?? [])
      .filter((each) => {
        const isOne = isOnePlace(claim, [each, laid], like)
        return isOfAll ? isOne !== undefined : isOne
      }).length
  const before = often(said, then, place ? [place, then] : [at, now])
  return inDb(often([claim], now, [at, now]) / before)
}

/**
 * How much further off something is than what they spoke of, in dB, in the section that they heard
 * it in. NaN where no figure says how far off that is, and undefined where nobody knows what it was
 * in there. In words of their own they said it of all there was: a no is one to the worst and the
 * longest of that as well, and a yes one to whatever was the least.
 */
function furtherBy(
  label: Label,
  asked: Asked,
  then: ReportSaid,
  now: ReportSaid,
): number | undefined {
  const { at: place, heard } = label
  const { claim, at, who } = asked
  const farOff = FAR_OFF[claim.code]
  if (!farOff) return NaN
  const said = saidOf(asked, then)
  const oftener = oftenerBy(label, asked, said, then, now)
  if (oftener !== undefined) return oftener
  const all = then.remarks.flatMap((its) => (its.code === claim.code ? (its.at ?? []) : []))
  const long = (place ? [place] : all).map(({ lasts = NaN }) => lasts)
  const lasts = long.length === 0 ? NaN : heard ? Math.min(...long) : Math.max(...long)
  const section = place?.section ?? label.section ?? (heard ? at?.section : undefined)
  const isIn = section === undefined ? undefined : at?.section
  const there = said.filter((its) => its.at?.some(({ seconds }) => seconds === place?.seconds))
  const those = !heard ? said.slice(0, 1) : there.length > 0 ? there : said
  const was = (those.length > 0 ? those : [undefined]).map((its) =>
    its ? figuresIn(its, section) : {},
  )
  const is = figuresIn(claim, isIn)
  if (!is || was.includes(undefined)) return undefined
  return (
    farOff({ ...is, who, lasts: at?.lasts, section: isIn }, now) -
    Math.min(...was.map((each) => farOff({ ...each, who, lasts, section }, then)))
  )
}
