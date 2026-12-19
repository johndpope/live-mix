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

import { type Moment, type Remark, type Report } from '../report'
import { KEPT } from '../report/moments'
import { inSeries, readWorkName } from '../tools/works'
import { type SaidTo } from './answered'
import { furtherBy } from './further-off'
import { type AskedOf, bandIn, type Claim, notesIn, playing, questionOf } from './questions'
import { countedReels } from './reel-answers'
import {
  type Asked,
  bandAsked,
  HEARD_IN,
  isOneBar,
  isOnePlace,
  isProblem,
  isSame,
  OF_BANDS,
  saidOf,
  sectionsOf,
  wasThere,
  type Who,
  whomOf,
  whomSaid,
} from './same-place'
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
import { isBare, isOfNotes, standingOf, type Word, wordOf } from './standing'
import { besideIn, byWork, type Turn, wordsIn } from './tally'
import { type BlindAnswer, type Label, reportSaid, type ReportSaid, type Verdict } from './verdicts'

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
