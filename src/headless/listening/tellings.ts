// All that a person called wrong, each time that they said it: which message it
// came in, which version of which work it is on, and whether they took it back.
//
// What they say of one work takes back what they said of that one, and of no
// other: nobody asked them of those. But where the word is plainly meant of more,
// what they said of another one is no lesson for the rest any longer, and stays
// what they have against that very one. It is meant so in the same words, by the
// code alone, or by the code of what a report looks for with a part of the same
// kind. That a report is wrong about one work is no word on any other. Nothing a
// model says of a piece moves any of that. What was said of a sound is of sounds
// alone: it bears out nothing that was said of a piece, and takes nothing of it
// back.

import { roleNamed } from '../piece/roles'
import { readWorkName } from '../tools/works'
import { isOfBand } from './claims'
import { blindNoes } from './said-no'
import {
  type HeardKind,
  heardOf,
  isMadeAfter,
  knownBy,
  lastOf,
  type MadeFrom,
  type MadeVersion,
  spokenOf,
  versionMade,
} from './spoken-of'
import {
  areItsWords,
  compared,
  isOnSame,
  isPutBetter,
  isStill,
  isTakenBack,
  isUnseen,
  type Word,
} from './standing'
import { byWork, type Turn, wordsIn } from './tally'
import { type Verdict } from './verdicts'

// --- What was said ----------------------------------------------------------------------------------

/** One word on a work, with what it comes to. */
export interface Telling extends Word {
  readonly matter: string
  /** What tells their own words for it from others. Absent for an answer to a reel, which has none of theirs. */
  readonly own?: string
  /** The part it is of. A place alone stands for whom it is of as well, and is no part. */
  readonly part?: string
  /** Of which kind the work is, and what every version of it is known by. */
  readonly kind: HeardKind
  readonly work: string
  /** Which version it is on: one and the same for all that was said of that one. */
  readonly version: MadeVersion
  readonly verdict: Verdict
  /** Which message of theirs it is from. */
  readonly message: number
  /** They had called it wrong in that version before and fine since. So it puts their first word right again, and is nothing new. */
  readonly isPutRight?: true
}

/** Something they called wrong, and whether they took it back. */
export interface Wrong {
  readonly word: Telling
  readonly isGone: boolean
  /** They took it back with a word on another work alone. So it is gone for every other, and of its own it stands. */
  readonly isOfOne?: true
}

/** What was said of one work, in all its versions and in the order in which it was said. */
export interface Series {
  readonly all: readonly Telling[]
  /** What they called wrong, and whether they took it back there. What they put better since is no more than that. */
  readonly wrong: readonly Wrong[]
  /** The verdicts on a whole version. A reel asks about its own places, so an answer to one is no word on the rest. */
  readonly whole: readonly (Turn & { readonly its: MadeVersion })[]
}

/**
 * The matter words come to, as the package compares them. Whatever holds a
 * piece to a lesson reads its matter through this, so that one spelling of the
 * key is the only one.
 */
export const matterOfWords = (words: string): string => `words ${compared(words)}`

/** The codes that nothing looks for, by what they called wrong behind each in things of one kind. */
type CodesOf = ReadonlyMap<string, ReadonlySet<string>>

function codesOf(words: readonly Word[]): CodesOf {
  const all = new Map<string, Set<string>>()
  for (const { label, behind } of words) {
    if (!label.heard || label.code === undefined || behind === undefined || !isUnseen(label))
      continue
    all.set(behind, (all.get(behind) ?? new Set()).add(label.code))
  }
  return all
}

/**
 * What a word is about, as one matter. For what a report looks for that is its
 * code, however they put it. What nothing looks for is their words, with the
 * code in front of them: rooms can be too harsh, and so can a material. Where
 * they were given with one code alone, they are the same without it.
 */
function matterOf({ label, letters, behind = letters }: Word, codes: CodesOf): string {
  if (!isUnseen(label)) return `code ${label.code}`
  const [only, ...others] = codes.get(letters) ?? []
  const code = label.code ?? (others.length > 0 ? undefined : only)
  return matterOfWords(code === undefined ? label.words : `${code} ${behind}`)
}

/**
 * How long the same words are one message, in milliseconds. A choice: longer than
 * anybody sits at it, and shorter than from an evening to the next morning.
 */
const SITTING_MS = 8 * 60 * 60 * 1000
/**
 * How soon after another call one is on the same message, in milliseconds. A
 * choice: those on one message follow each other within seconds, and to hear
 * something else takes longer.
 */
export const AT_ONCE_MS = 20 * 1000

/** A message of theirs: which one it is, when it was sent, and what they said in it. */
interface Message {
  readonly number: number
  readonly at: number
  readonly said?: string
}

/**
 * Which message each verdict is from. What a person says of several works at
 * once is kept beside each of them, in the same words and within the same
 * sitting. The same words on another day are said again. Of two calls that follow
 * each other at once, one of which has none of their words, both are on one
 * message.
 */
export function messagesIn(verdicts: readonly Verdict[]): number[] {
  const sent = new Map<string, Message>()
  let last: Message | undefined
  return verdicts.map((verdict, turn) => {
    const at = Date.parse(verdict.when)
    const said = verdict.said === undefined ? undefined : compared(verdict.said)
    const isWithin = (its: Message | undefined, most: number): boolean =>
      its !== undefined && Math.abs(at - its.at) < most
    const again = said === undefined ? undefined : sent.get(said)
    const isAgain = isWithin(again, SITTING_MS)
    const isMore = (said === undefined || last?.said === undefined) && isWithin(last, AT_ONCE_MS)
    const from = isAgain ? again : isMore ? last : undefined
    last = { number: from?.number ?? turn, at, said: said ?? from?.said }
    if (said !== undefined && !isAgain) sent.set(said, last)
    return last.number
  })
}

function tellingOf(
  word: Word,
  codes: CodesOf,
  its: Pick<Telling, 'kind' | 'work' | 'version' | 'verdict' | 'message'>,
): Telling {
  const { label, letters } = word
  const { about, section, number } = label
  const matter = matterOf(word, codes)
  // The third footstep is the third one in every version.
  const { variation } = word.variation === undefined ? {} : readWorkName(word.variation)
  return {
    ...{ ...word, ...its, matter },
    ...(variation !== undefined && { variation: String(variation) }),
    ...(number === undefined && { own: isUnseen(label) ? matter : letters }),
    ...(about !== section && !isOfBand(label) && { part: about }),
  }
}

export type InTurn = Pick<Telling, 'turn'>
const byTurn = (one: InTurn, other: InTurn): number => one.turn - other.turn

/** Everything that was said, by the works it is on. `from` is the version that the next one is made from. */
export function seriesIn(verdicts: readonly Verdict[], from?: MadeFrom): Map<string, Series> {
  const messages = messagesIn(verdicts)
  const noesIn = blindNoes(verdicts, from)
  const versions = byWork(verdicts)
    .map((turns) => {
      const [{ verdict }] = turns
      const its = { kind: spokenOf(verdict).kind, work: knownBy(verdict) }
      const words = [...wordsIn(turns), ...noesIn(turns)]
      return { turns, words, its: { ...its, version: versionMade(verdict) } }
    })
    // What is said of a trial is about sounds to choose between, and what is said of a finished file
    // or of a sound of the library is about something that nobody makes here.
    .filter(({ its }) => its.kind !== 'trial' && its.kind !== 'file')
  const codes = new Map<HeardKind, CodesOf>()
  for (const kind of new Set(versions.map(({ its }) => its.kind))) {
    const those = versions.filter(({ its }) => its.kind === kind)
    codes.set(kind, codesOf(those.flatMap(({ words }) => words)))
  }
  const all = new Map<string, { turns: Turn[]; words: Telling[] }>()
  for (const { turns, words, its } of versions) {
    const { kind, work } = its
    const said = all.get(work) ?? { turns: [], words: [] }
    said.turns.push(...turns)
    for (const word of words) {
      const { turn } = word
      const beside = { ...its, verdict: verdicts[turn], message: messages[turn] }
      said.words.push(tellingOf(word, codes.get(kind) ?? new Map(), beside))
    }
    all.set(work, said)
  }
  return new Map([...all].map(([work, { turns, words }]) => [work, seriesOf(turns, words)]))
}

/** What they called wrong in some words on one work, and whether they took it back in those. */
export const wrongAmong = (all: readonly Telling[]): Wrong[] =>
  all
    .filter(
      (word) => word.label.heard && !isPutBetter(word, all, isAfter) && !isInTheirWords(word, all),
    )
    .map((word) => ({ word, isGone: isGoneIn(all, word) }))

/**
 * Whether they say of a version once more what they had called wrong in it and fine
 * since. That puts their first word right again, and is nothing new.
 */
function isPutRight(word: Telling, all: readonly Telling[]): boolean {
  if (!word.label.heard) return false
  const before = all.filter(({ version, turn }) => version === word.version && turn < word.turn)
  const last = before.filter((its) => its.label.heard && isSaidAgain(its, word)).at(-1)
  return last !== undefined && !isStill(last, before, all)
}

function seriesOf(turns: readonly Turn[], words: readonly Telling[]): Series {
  const said = [...words].sort(byTurn)
  const all = said.map((word): Telling =>
    isPutRight(word, said) ? { ...word, isPutRight: true } : word,
  )
  return {
    all,
    wrong: wrongAmong(all),
    whole: turns
      .filter(({ verdict }) => verdict.kind !== 'reel')
      .map((turn) => ({ ...turn, its: versionMade(turn.verdict) }))
      .sort(byTurn),
  }
}

/** The section that a word is on, which for a place of a reel is the one it is in. */
export const sectionOf = ({ label: { section, at } }: Word): string | undefined =>
  section ?? at?.section

/** Whether a yes at a place of a reel came in one breath with their own words for it, which say it better. */
const isInTheirWords = (yes: Telling, all: readonly Telling[]): boolean =>
  yes.own === undefined &&
  all.some(
    (its) =>
      its.own !== undefined &&
      its.label.heard &&
      its.turn === yes.turn &&
      its.matter === yes.matter &&
      its.part === yes.part &&
      [undefined, sectionOf(yes)].includes(its.label.section),
  )

// --- What takes back what was said of the same work --------------------------------------------------

/** Whether a word on a work is on a version that was made after that of another one. */
export const isOnLater = (one: Telling, other: Telling): boolean =>
  isMadeAfter(one.version, other.version)

/**
 * Whether one of two words on a work counts as the later one. That is the one on
 * the version that was made later, whichever of them was said first: "gone in the
 * third, and it was fine in the first". Where nobody knows which that is, it is
 * the one that was said later.
 */
const isLater = (one: Telling, other: Telling): boolean =>
  isOnLater(one, other) || (!isOnLater(other, one) && one.turn > other.turn)

/**
 * Whether one word on a work comes after another one, and can take it back. Of
 * two versions of which nobody knows the order neither does within one message,
 * unless the other only puts right there what they had said before.
 */
export const isAfter = (one: Telling, other: Telling): boolean =>
  isLater(one, other) &&
  (isOnLater(one, other) ||
    one.version === other.version ||
    one.message !== other.message ||
    other.isPutRight === true)

/** The words on what is made from one version of a work: on that one, and on what that was made from. */
export const wordsBehind = ({ has }: MadeFrom, all: readonly Telling[]): Telling[] =>
  all.filter((word) => has(heardOf(word)))

/** Whether a word that something is fine is in the very words that it was called wrong in. */
const isInItsWords = (fine: Telling, wrong: Telling): boolean =>
  areItsWords(fine, wrong) ||
  (fine.own !== undefined && !fine.isLiked && fine.letters === wrong.letters)

/**
 * Whether some words on a work take back what was called wrong in it. The very
 * same words do whoever they are of: a report on another version can say it of
 * somebody else, and then they are read as words on that one.
 */
export const isTakenBackBy = (
  fines: readonly Telling[],
  wrong: Telling,
  all: readonly Telling[],
): boolean =>
  isTakenBack(wrong, fines, all, isAfter) ||
  fines.some((fine) => isOnSame(fine, wrong) && isInItsWords(fine, wrong))

/** Whether what they called wrong in a work was taken back there, in the version it was said of or in any other. */
export function isGoneIn(all: readonly Telling[], wrong: Telling): boolean {
  const own = all.filter(({ version }) => version === wrong.version)
  const fines = all.filter((its) => !its.label.heard && isAfter(its, wrong))
  return !isStill(wrong, own, all) || isTakenBackBy(fines, wrong, all)
}

// --- What takes back what was said of another work -----------------------------------------------

/** Whether two parts are of one kind: they have one name, or names that are known for one role. */
function areOfOneKind(one: string, other: string): boolean {
  const role = roleNamed(one)
  return one === other || (role !== undefined && role === roleNamed(other))
}

/** Whether there is a code and behind it no more than a name. That alone does not say what was wrong with it. */
const isNameAlone = ({ behind, part }: Telling): boolean =>
  part !== undefined && behind === compared(part)

/**
 * Whether a word that something is fine is on what was said of another work as
 * well: in the very same words, by a code alone, or by the code of what a report
 * looks for with a part of the same kind and no place.
 */
function isOnThatToo(fine: Telling, wrong: Telling): boolean {
  const isMore = fine.letters === wrong.letters || ![fine, wrong].some(isNameAlone)
  if (isMore && isInItsWords(fine, wrong)) return true
  if (fine.label.code === undefined || fine.label.code !== wrong.label.code) return false
  if (fine.behind === '') return true
  if (isUnseen(fine.label) || fine.label.section !== undefined) return false
  return fine.part !== undefined && wrong.part !== undefined && areOfOneKind(fine.part, wrong.part)
}

/**
 * Whether a word that something is fine can be meant of more than what they
 * heard it in. An answer to a place of a reel and a word on one variation are
 * not, and nor is what they like: that can be wrong elsewhere. Nor is one on an
 * older version while they call that wrong in one that was made later. A word on
 * what the report says of that work is only where it takes back something of
 * theirs that still stood there, and that they had said in another message. Else
 * it says that the report is wrong, and no more.
 */
function canBeOfMore(fine: Telling, { all, wrong }: Series): boolean {
  const { label, variation, isLiked, turn, message } = fine
  if (label.number !== undefined || variation !== undefined || isLiked) return false
  const isStillLater = ({ word, isGone }: Wrong): boolean =>
    !isGone &&
    (word.turn < turn || word.message === message) &&
    isOnLater(word, fine) &&
    isTakenBackBy([fine], word, all)
  if (wrong.some(isStillLater)) return false
  if (!label.told) return true
  const before = all.filter((its) => its.turn < turn && its.message !== message)
  return before.some(
    (its) =>
      its.label.heard &&
      isAfter(fine, its) &&
      isTakenBackBy([fine], its, all) &&
      !isGoneIn(before, its),
  )
}

/**
 * All that they called wrong, in the order in which it was said, and whether they
 * took it back, there or with a word on another work. That one leaves it standing
 * of its own.
 */
export function wrongsIn(series: ReadonlyMap<string, Series>): Wrong[] {
  const works = [...series.values()]
  const fines = works.flatMap((its) =>
    its.all.filter(({ label }) => !label.heard).map((fine) => ({ fine, its })),
  )
  // Each is held against all that was said of its work, so that is worked out once, where it matters.
  const known = new Map<Telling, boolean>()
  const isOfMore = ({ fine, its }: (typeof fines)[number]): boolean => {
    const is = known.get(fine) ?? canBeOfMore(fine, its)
    known.set(fine, is)
    return is
  }
  const isTakenBackElsewhere = (wrong: Telling): boolean =>
    fines.some(
      (each) =>
        each.fine.turn > wrong.turn &&
        each.fine.kind === wrong.kind &&
        each.fine.work !== wrong.work &&
        isOnThatToo(each.fine, wrong) &&
        isOfMore(each) &&
        each.fine.message !== wrong.message,
    )
  return works
    .flatMap(({ wrong }) => wrong)
    .map((its) =>
      its.isGone || !isTakenBackElsewhere(its.word)
        ? its
        : { word: its.word, isGone: true, isOfOne: true as const },
    )
    .sort((one, other) => byTurn(one.word, other.word))
}

/** The same by its matter, that of each kind apart. */
export function byMatter(series: ReadonlyMap<string, Series>): Wrong[][] {
  const all = new Map<string, Wrong[]>()
  for (const wrong of wrongsIn(series)) {
    const key = JSON.stringify([wrong.word.kind, wrong.word.matter])
    const its = all.get(key) ?? []
    its.push(wrong)
    all.set(key, its)
  }
  return [...all.values()]
}

// --- What is left, and in which order ------------------------------------------------------------

/** What is a lesson for others still, and nothing where all of it was taken back. */
export const standingIn = (all: readonly Wrong[]): Telling[] =>
  all.flatMap(({ word, isGone }) => (isGone ? [] : [word]))

/** Some words on one work, each of them behind those that it counts as later than. */
export function inMaking(words: readonly Telling[]): Telling[] {
  const left = [...words]
  const all: Telling[] = []
  for (let last = lastOf(left); last; last = lastOf(left)) {
    left.splice(left.indexOf(last), 1)
    all.unshift(last)
  }
  return all
}

/**
 * Some tellings in the order in which they were said, but for those on one work,
 * which are in that of its versions. So the last one is on the version that was
 * made last of those it was said of, also where they spoke of an older one since.
 */
export function inOrder(told: readonly Telling[]): Telling[] {
  const works = new Map<string, Telling[]>()
  for (const each of told) works.set(each.work, [...(works.get(each.work) ?? []), each])
  for (const [work, its] of works) works.set(work, inMaking(its))
  return told.flatMap(({ work }) => works.get(work)?.shift() ?? [])
}

/**
 * Whether a later word says the same again and stands for both. What nothing looks
 * for is one matter in the same words alone. Under a code of a report the later
 * one has to be of whom the earlier one is, and where that is of nobody of the same
 * place: a code alone does not say of whom it was. A yes at a place of a reel says
 * again what they had said of no place.
 */
export function isSaidAgain(wrong: Telling, later: Telling, isIt = isLater): boolean {
  if (later.matter !== wrong.matter || !isIt(later, wrong)) return false
  if (isUnseen(wrong.label)) return true
  const [where, there] = [sectionOf(wrong), sectionOf(later)]
  const isYes = later.own === undefined
  const isThere =
    there === where ||
    (there === undefined && wrong.part !== undefined) ||
    (isYes && where === undefined)
  return isThere && (wrong.part === undefined || later.part === wrong.part)
}

/**
 * Which of two words on one matter counts as the later one, among some of a work.
 * Two by two each of three can be later than the next one, in a ring: a second
 * version is later than the first of its title, whichever they spoke of last, and
 * of two titles in a set it is the one they spoke of last. Then none of the three
 * would be the last. So all that is on one matter is put in one order.
 */
export function laterIn(all: readonly Telling[]): typeof isLater {
  const groups = new Map<string, Telling[]>()
  for (const word of all) {
    const key = JSON.stringify([word.work, word.matter])
    groups.set(key, [...(groups.get(key) ?? []), word])
  }
  const places = new Map<Telling, number>()
  for (const its of groups.values()) inMaking(its).forEach((word, n) => places.set(word, n))
  return (one, other) => (places.get(one) ?? 0) > (places.get(other) ?? 0)
}
