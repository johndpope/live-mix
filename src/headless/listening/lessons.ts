// What a person's words still hold, and where. A lesson is distilled from the
// verdicts and kept nowhere of its own: it is their own complaint, read again as
// something the next piece can be held to. It begins at the parts it was said of,
// because a pad that is cut too short in one piece is no word on the bass, and it
// widens only where a later verdict says the same of other material, which is the
// only thing that gives it standing.
//
// It goes as they take back what it stands on. What they say of one work takes
// back what they said of that one, and of no other: nobody asked them of those.
// But where the word is plainly meant of more, what they said of another one is
// no lesson for the rest any longer, and stays what they have against that very
// one. It is meant so in the same words, by the code alone, or by the code of
// what a report looks for with a part of the same kind. That a report is wrong
// about one work is no word on any other. Nothing a model says of a piece moves
// any of that. What was said of a sound is of sounds alone: it bears out nothing
// that was said of a piece, and takes nothing of it back.

import { type Role, roleNamed } from '../piece/roles'
import { type Moment } from '../report'
import { inSeries, isAsLate, readWorkName } from '../tools/works'
import { isOfBand } from './claims'
import {
  asOnAll,
  elsewhereIn,
  type HeardKind,
  type HeardVersion,
  isMadeAfter,
  isOneVersion,
  knownBy,
  lastOf,
  type MadeVersion,
  nameHeard,
  spokenOf,
  versionMade,
} from './spoken-of'
import {
  areItsWords,
  compared,
  isBare,
  isBetter,
  isOnSame,
  isPutBetter,
  isStill,
  isTakenBack,
  isUnseen,
  once,
  type Word,
} from './standing'
import { byWork, type Label, type Turn, type Verdict, wordsIn } from './verdicts'

/** Where a lesson holds. */
export type Scope =
  | { readonly of: 'parts'; readonly parts: readonly string[] }
  | { readonly of: 'sections'; readonly sections: readonly string[] }
  | { readonly of: 'work'; readonly work: string }
  | { readonly of: 'role'; readonly role: Role }
  | { readonly of: 'piece' }

/** A matter a person said was wrong and has not since said was fine. */
export interface Lesson {
  /** The kind of thing that it was said of, where that is no piece. It is said of one kind alone. */
  readonly kind?: HeardKind
  /** What the matter is: a report's code, else their words as the package compares them. */
  readonly matter: string
  /** The code for it, where a report looks for it. */
  readonly code?: string
  /** Their own words for it, where all of it was said in the same ones. Without them it has a code. */
  readonly words?: string
  /** Their newest words, where they put it in several, one after another, and those say more than the code. */
  readonly lately?: string
  /** It was said last with the answers to a reel, and not of that version by its own name. */
  readonly isInReel?: true
  /** It was said last as a yes to a place of a reel, whose words are the question and not theirs. */
  readonly isAsked?: true
  /** All places of the version it was last said of at which they said yes to it like that, as they come in it. */
  readonly places?: readonly Moment[]
  /** Where it holds, widened by what it stands on and no further. */
  readonly scope: Scope
  /** It holds for the one work that it was said of and for no other: they called it fine in another one since. */
  readonly isOfOne?: true
  /**
   * How many other works have borne it out since, each in words of its own: one
   * telling stands on nothing, and one message about seven works is one telling.
   */
  readonly standing: number
  /** In how many verdicts it was said. */
  readonly times: number
  /** The works it was said of, oldest first, each by its name with no version and no number. Two in two folders can have one. */
  readonly works: readonly string[]
  /** What each of those is known by (`knownBy`), in the same order. */
  readonly known?: readonly string[]
  /**
   * The versions it was said of, each once and in the order in which it was last
   * said of them, those of one work in the order in which they were made.
   */
  readonly versions: readonly string[]
  /** The same, each with what tells it from another one of its name. */
  readonly heard?: readonly SaidOf[]
  /**
   * The versions that they had said it of before, where it stands as well, as they
   * were made. What is made from one of those and not from the last has it from
   * there. Only of what stands of one work.
   */
  readonly before?: readonly HeardVersion[]
  /** The parts it was said of, by their names there. */
  readonly parts: readonly string[]
  /** Which of all verdicts said it last: the later one has the higher number. */
  readonly turn: number
  /**
   * The last version they spoke of since without saying it again, of the work it
   * was last said of. It is silence, and no word that the matter is mended.
   */
  readonly unsaidOf?: string
  /** What tells that one from another one that has its number by now. Absent where nobody knows. */
  readonly unsaidDigest?: string
  /**
   * Another version of that work, which they called fine in it: one that was made
   * before the one it was last said of, and that they spoke of since, or one that
   * was made later than what the next is made from. That one had it right, so it
   * can be looked at.
   */
  readonly fineIn?: string
}

/** A version that a lesson was said of. */
export interface SaidOf extends HeardVersion {
  /** The parts that it was said of in all versions of that work, or else the sections. Absent where it was of more than those. */
  readonly whom?: readonly string[]
  /** Some of it is in words of their own that name none of those parts, so a word on these leaves that standing. */
  readonly hasMore?: true
}

/** What the works that a lesson was said of are known by. */
export const knownIn = ({ known, works }: Lesson): readonly string[] => known ?? works

/** The versions that a lesson was said of, each with what is known of it. */
export const heardIn = ({ heard, versions }: Lesson): readonly SaidOf[] =>
  heard ?? versions.map((of) => ({ of }))

// --- What was said ----------------------------------------------------------------------------------

/** One word on a work, with what it comes to. */
interface Telling extends Word {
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
interface Wrong {
  readonly word: Telling
  readonly isGone: boolean
  /** They took it back with a word on another work alone. So it is gone for every other, and of its own it stands. */
  readonly isOfOne?: true
}

/** What was said of one work, in all its versions and in the order in which it was said. */
interface Series {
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

type InTurn = Pick<Telling, 'turn'>
const byTurn = (one: InTurn, other: InTurn): number => one.turn - other.turn

/** Everything that was said, by the works it is on. */
function seriesIn(verdicts: readonly Verdict[]): Map<string, Series> {
  const messages = messagesIn(verdicts)
  const versions = byWork(verdicts)
    .map((turns) => {
      const [{ verdict }] = turns
      const its = { kind: spokenOf(verdict).kind, work: knownBy(verdict) }
      return { turns, words: wordsIn(turns), its: { ...its, version: versionMade(verdict) } }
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
const wrongAmong = (all: readonly Telling[]): Wrong[] =>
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
const sectionOf = ({ label: { section, at } }: Word): string | undefined => section ?? at?.section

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
const isOnLater = (one: Telling, other: Telling): boolean => isMadeAfter(one.version, other.version)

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
const isAfter = (one: Telling, other: Telling): boolean =>
  isLater(one, other) &&
  (isOnLater(one, other) ||
    one.version === other.version ||
    one.message !== other.message ||
    other.isPutRight === true)

/** The version of a work that the next one is made from. */
export interface MadeFrom {
  /** What all versions of that work are called. */
  readonly series: string
  /** Whether that version has in it what another one has. */
  readonly has: (its: HeardVersion) => boolean
}

/** The words on what is made from one version of a work: on that one, and on what that was made from. */
const wordsBehind = ({ has }: MadeFrom, all: readonly Telling[]): Telling[] =>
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
const isTakenBackBy = (
  fines: readonly Telling[],
  wrong: Telling,
  all: readonly Telling[],
): boolean =>
  isTakenBack(wrong, fines, all, isAfter) ||
  fines.some((fine) => isOnSame(fine, wrong) && isInItsWords(fine, wrong))

/** Whether what they called wrong in a work was taken back there, in the version it was said of or in any other. */
function isGoneIn(all: readonly Telling[], wrong: Telling): boolean {
  const own = all.filter(({ version }) => version === wrong.version)
  const fines = all.filter((its) => !its.label.heard && isAfter(its, wrong))
  return !isStill(wrong, own, all) || isTakenBackBy(fines, wrong, all)
}

// --- What takes back what was said of another work ---------------------------------------------------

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
function wrongsIn(series: ReadonlyMap<string, Series>): Wrong[] {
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
function byMatter(series: ReadonlyMap<string, Series>): Wrong[][] {
  const all = new Map<string, Wrong[]>()
  for (const wrong of wrongsIn(series)) {
    const key = JSON.stringify([wrong.word.kind, wrong.word.matter])
    const its = all.get(key) ?? []
    its.push(wrong)
    all.set(key, its)
  }
  return [...all.values()]
}

/** What is a lesson for others still, and nothing where all of it was taken back. */
const standingIn = (all: readonly Wrong[]): Telling[] =>
  all.flatMap(({ word, isGone }) => (isGone ? [] : [word]))

/** Something they called wrong that no lesson stands on any more, with what they had said it of. */
export interface TakenBack extends HeardVersion {
  readonly word: Word
  /** What still stands of the same version: an entry that is on two parts can be fine for one of them. */
  readonly rest: readonly Word[]
  /** The one work that it stands of all the same, where this is no word on that: by its title, with the kind of it. */
  readonly left?: { readonly work: string; readonly kind: HeardKind }
}

/** How far something that they called wrong holds: nowhere any more, for that one work alone, or for others as well. */
const reachOf = ({ isGone, isOfOne }: Wrong): number => (isOfOne ? 1 : isGone ? 0 : 2)

/**
 * What the last of some verdicts takes from the lessons, of whatever they had
 * said it. Of one work what was said of the version made last comes last.
 */
function takenByLast(verdicts: readonly Verdict[]): TakenBack[] {
  const last = verdicts.length - 1
  const before = new Map(
    wrongsIn(seriesIn(verdicts.slice(0, last))).map((its) => [its.word.label, reachOf(its)]),
  )
  const all = wrongsIn(seriesIn(verdicts))
  // One thing said twice of a version is off once both are, and one of them can be from this very message.
  const thingIn = (word: Telling): string =>
    JSON.stringify([word.work, heardOf(word).of, word.matter, word.part, sectionOf(word)])
  const now = new Map<string, number>()
  for (const its of all) {
    const thing = thingIn(its.word)
    now.set(thing, Math.max(now.get(thing) ?? 0, reachOf(its)))
  }
  const taken = all.filter(
    ({ word }) => word.turn < last && (now.get(thingIn(word)) ?? 0) < (before.get(word.label) ?? 0),
  )
  const ofOne = new Set(taken.flatMap(({ word, isOfOne }) => (isOfOne ? [word] : [])))
  const standing = standingIn(all)
  return inOrder(taken.map(({ word }) => word)).map((word) => {
    const { kind, version, variation } = word
    const left = ofOne.has(word) ? { left: { work: version.series, kind } } : {}
    const rest = standing.filter((its) => its.version === version && its.variation === variation)
    return { word, rest, ...heardOf(word), ...left }
  })
}

/**
 * The same besides what they said of that very version: of another one, and of
 * other works where it is meant of those as well.
 */
export function takenElsewhere(verdicts: readonly Verdict[]): TakenBack[] {
  const last = verdicts.length - 1
  const own = byWork(verdicts).find((turns) => turns.some(({ turn }) => turn === last)) ?? []
  return takenByLast(verdicts).filter(({ word }) => own.every(({ turn }) => turn !== word.turn))
}

/** A word of theirs, and the version that it is on. */
export interface SaidOn extends HeardVersion {
  readonly word: Word
}

/** What they called wrong in all variations of a sound and call fine in one of them. */
export interface OnAll {
  /** The version that this one is of. */
  readonly of: string
  readonly words: readonly SaidOn[]
}

/**
 * What the last of some verdicts would take back if it were on all variations of
 * a sound, where it is on one alone. What was said of all of them, in that
 * version or before it, stands as it did.
 */
export function leftOnAll(verdicts: readonly Verdict[]): OnAll {
  const last = verdicts[verdicts.length - 1]
  const isOnAll = (each: Verdict): boolean => nameHeard(each) === each.work
  if (isOnAll(last)) return { of: last.work, words: [] }
  const known = knownBy(last)
  // The report that is kept of all of them is on the first, so no second in it is one of another.
  const before = verdicts
    .slice(0, -1)
    .filter((each) => knownBy(each) === known)
    .map((each) => (isOnAll(each) ? { ...each, report: undefined } : each))
  const words = takenByLast([...before, asOnAll(last)])
  return { of: last.work, words: words.filter(({ word }) => word.variation === undefined) }
}

/** A word of theirs, and the version made after the one in hand that it is on or that speaks against it. */
export interface SaidLater extends HeardVersion {
  readonly word: Word
}

/** What they said of versions made after the one in hand on the very matter of a word on that. */
export interface Later {
  /** What they called wrong in those and call fine in this one, the last version last. It still stands. */
  readonly wrong: readonly SaidLater[]
  /** What they call wrong in this one and called fine in one of those. It holds for what is made from an older one alone. */
  readonly fine: readonly SaidLater[]
}

/**
 * What the last of some verdicts has no say in, since others were made after the
 * version that it is on. Where they speak of a later one in the same message they
 * tell the one from the other themselves, so there is nothing to say of that nor
 * of one between the two, also where they had said it of those before. A later one
 * that they called fine and then wrong has it wrong.
 */
export function saidLater(verdicts: readonly Verdict[]): Later {
  const isNow = ({ turn }: InTurn): boolean => turn === verdicts.length - 1
  const { all = [], wrong = [] } =
    [...seriesIn(verdicts).values()].find((its) => its.all.some(isNow)) ?? {}
  const now = all.filter(isNow)
  const later = inMaking(all.filter((its) => now.every((one) => isOnLater(its, one))))
  const apart = later.filter(({ message }) => now.some((one) => one.message === message))
  const before = later.filter((its) => !apart.includes(its))
  const standing = standingIn(wrong)
  const isFine = ({ label }: Telling): boolean => !label.heard
  const fines = before.filter(isFine)
  // What this message says itself of those, and what they last called wrong in them.
  const newest = later.filter((its) => apart.includes(its) || standing.includes(its))
  return {
    wrong: before
      .filter((word) => {
        const there = apart.filter((its) => !isOnLater(word, its))
        return (
          standing.includes(word) &&
          isTakenBackBy(now.filter(isFine), word, all) &&
          !isTakenBackBy(there, word, all)
        )
      })
      .map((word) => ({ word, ...heardOf(word) })),
    fine: wrong.flatMap(({ word }) => {
      const isAgain = standing.some((its) => isSaidAgain(word, its))
      const isTold = isAgain || isTakenBackBy(newest, word, all)
      if (!isNow(word) || isTold || !isTakenBackBy(fines, word, all)) return []
      const by = fines.filter((its) => isTakenBackBy([its], word, all)).at(-1) ?? fines.at(-1)
      return by ? [{ word, ...heardOf(by) }] : []
    }),
  }
}

/**
 * The same verdicts without what they liked and call wrong by now: in the very
 * same words, of that version of a piece or of one that was made later. The next
 * one is not to keep that. Where it is made from one version, `from`, what they
 * liked in that is there to be kept, whatever they say of one that it is not made
 * from.
 */
export function stillLiked(verdicts: readonly Verdict[], from?: MadeFrom): readonly Verdict[] {
  const gone = new Map<number, string[]>()
  for (const [work, { all }] of seriesIn(verdicts)) {
    const behind = work === from?.series ? wordsBehind(from, all) : []
    for (const liked of all.filter(({ isLiked }) => isLiked)) {
      const { turn, letters } = liked
      const those = behind.includes(liked) ? behind : all
      const isWrong = those.some(
        (its) =>
          its.label.heard &&
          its.letters === letters &&
          isAfter(its, liked) &&
          !isGoneIn(those, its),
      )
      if (isWrong) gone.set(turn, [...(gone.get(turn) ?? []), letters])
    }
  }
  return verdicts.map((verdict, turn) => {
    const those = gone.get(turn)
    const { liked = [] } = verdict
    return those
      ? { ...verdict, liked: liked.filter((words) => !those.includes(compared(words))) }
      : verdict
  })
}

// --- What they come to -----------------------------------------------------------------------------

/**
 * How many tellings are on a work of their own and in a message of their own: to
 * as many works as can be, one of the messages on it is given that no other has.
 */
function tellingsApart(told: readonly Telling[]): number {
  const messages = new Map<string, Set<number>>()
  for (const { work, message } of told) {
    messages.set(work, (messages.get(work) ?? new Set()).add(message))
  }
  const given = new Map<number, string>()
  // One that is given already is free again where the work that has it can take another one.
  const isGiven = (work: string, asked: Set<number>): boolean =>
    [...(messages.get(work) ?? [])].some((message) => {
      if (asked.has(message)) return false
      asked.add(message)
      const other = given.get(message)
      if (other !== undefined && !isGiven(other, asked)) return false
      given.set(message, work)
      return true
    })
  return [...messages.keys()].filter((work) => isGiven(work, new Set())).length
}

/**
 * Where something holds that was said of some parts: of those, of every part of
 * their role once another piece bore it out, and anywhere once a third one did.
 */
export function scopeOfParts(parts: readonly string[], standing: number): Scope {
  if (standing > 1) return { of: 'piece' }
  // Names that are no role, or are of two, widen no further until a third piece bears it out.
  const [role, ...others] = once(parts.map(roleNamed))
  const isOfRole = standing === 1 && role !== undefined && others.length === 0
  return isOfRole ? { of: 'role', role } : { of: 'parts', parts }
}

/** Some words on one work, as far as they say whom they are of. */
type Naming = Pick<Telling, 'label' | 'behind' | 'part' | 'work' | 'turn'>

/** Whom or what some tellings are of: of parts, or else of sections, and of more than those where one of them names neither. */
function whomIn(all: readonly Naming[]): Partial<Record<'parts' | 'sections', readonly string[]>> {
  // Said of a work another time with no part in it, it is still of those they named there.
  const isNamed = ({ work, turn }: Naming): boolean =>
    all.some((its) => its.part !== undefined && its.work === work && its.turn !== turn)
  const told = all.filter((its) => its.part !== undefined || !isNamed(its))
  const parts = told.flatMap(({ part }) => part ?? [])
  const sections = told.flatMap(({ label: { section } }) => section ?? [])
  if (parts.length === told.length) return { parts: once(parts) }
  return sections.length === told.length ? { sections: once(sections) } : {}
}

/** The same of one work as a call names it that says it is fine by now, and whether some of them stay after that. */
export function whomSaid(all: readonly Naming[]): Pick<SaidOf, 'whom' | 'hasMore'> {
  const { parts, sections } = whomIn(all)
  const whom = parts ?? sections
  const hasMore = parts && all.some(({ part, behind }) => part === undefined && behind)
  return { ...(whom && { whom }), ...(hasMore && { hasMore: true as const }) }
}

/** Where a matter holds: where it was said of, widened by what it stands on and no further. */
function scopeOf(all: readonly Telling[], standing: number): Scope {
  const { parts, sections } = whomIn(all)
  if (parts) return scopeOfParts(parts, standing)
  if (standing > 0) return { of: 'piece' }
  return sections ? { of: 'sections', sections } : { of: 'work', work: all[0].version.series }
}

/**
 * Whether a later word has a complaint again of a version made since, with a part
 * or a place more or less beside it. They were not silent on it there.
 */
const isAgainSince = (later: Telling, told: Telling): boolean =>
  later.turn > told.turn &&
  later.matter === told.matter &&
  later.version !== told.version &&
  isAsLate(later.version, told.version) &&
  (later.part === told.part ||
    later.part === undefined ||
    told.part === undefined ||
    later.letters === told.letters)

/**
 * The last version they spoke of since a matter was last said of a work, made no
 * earlier, and with no word on it. Two works kept in two places can have one name
 * and one number, and then their documents tell them apart.
 */
function unsaidOf(told: Telling, { all, whole, wrong }: Series): Verdict | undefined {
  const since = wrong.filter(({ word }) => isAgainSince(word, told)).at(-1)
  const { verdict: last, turn } = since?.word ?? told
  const from = inSeries(last.work)
  const isSilent = ({ verdict, turn: later, its }: Series['whole'][number]): boolean => {
    const isAnother = verdict.work !== last.work || verdict.digest !== last.digest
    if (later <= turn || !isAnother || !isAsLate(its, from)) return false
    const fines = all.filter(({ label, version }) => !label.heard && isOneVersion(version, its))
    return !isTakenBackBy(fines, told, all)
  }
  return [...whole].reverse().find(isSilent)?.verdict
}

/** What was heard, and what tells it from another one of its name. */
function heardOf({ verdict }: Telling): HeardVersion {
  const { digest } = verdict
  return {
    of: nameHeard(verdict),
    ...(digest !== undefined && { digest }),
    ...elsewhereIn(verdict),
  }
}

/** Some words on one work, each of them behind those that it counts as later than. */
function inMaking(words: readonly Telling[]): Telling[] {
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
function inOrder(told: readonly Telling[]): Telling[] {
  const works = new Map<string, Telling[]>()
  for (const each of told) works.set(each.work, [...(works.get(each.work) ?? []), each])
  for (const [work, its] of works) works.set(work, inMaking(its))
  return told.flatMap(({ work }) => works.get(work)?.shift() ?? [])
}

/** What some tellings were said of, each once and in the order in which it was last said of them. */
function versionsIn(told: readonly Telling[]): SaidOf[] {
  const works = once(told.map(({ work }) => work))
  const whomOf = new Map(
    works.map((work) => [work, whomSaid(told.filter((its) => its.work === work))] as const),
  )
  const all = new Map<string, SaidOf>()
  for (const each of told) {
    const its = { ...heardOf(each), ...whomOf.get(each.work) }
    const name = JSON.stringify([each.work, its.of])
    all.delete(name)
    all.set(name, its)
  }
  return [...all.values()]
}

/** What they said since, in another message, is fine in a version that was made before that of a word. */
const fineBefore = (wrong: Telling, all: readonly Telling[]): Telling[] =>
  all.filter(
    (its) =>
      !its.label.heard &&
      its.turn > wrong.turn &&
      its.message !== wrong.message &&
      isOnLater(wrong, its),
  )

/**
 * Another version that they call fine in all that they called wrong in the one
 * that a matter was last said of. It was made before that, and they said so
 * since, or it was made later and is not what the next one is made from. Of
 * several the last, and none that was thrown away.
 */
function fineIn(told: readonly Telling[], { all }: Series): string | undefined {
  const newest = told[told.length - 1]
  const wrong = told.filter(({ version }) => version === newest.version)
  const later = all.filter((its) => !its.label.heard && isAfter(its, newest))
  const fines = [...fineBefore(newest, all), ...later]
  const isRight = ({ version }: Telling): boolean => {
    const there = fines.filter((its) => its.version === version)
    return !version.isThrownAway && wrong.every((word) => isTakenBackBy(there, word, all))
  }
  const right = lastOf(fines.filter(isRight))
  return right && heardOf(right).of
}

/** The places of a reel that some yeses are to, each once and as they come in what they heard. */
function placesIn(told: readonly Telling[]): Moment[] {
  const all = told.flatMap(({ own, label: { at } }) => (own === undefined && at ? [at] : []))
  return [...new Map(all.map((at) => [at.seconds, at])).values()].sort(
    (one, other) => one.seconds - other.seconds,
  )
}

/** What some tellings of one matter come to, which are in the order in which they were said. */
function lessonOf(said: readonly Telling[], series: ReadonlyMap<string, Series>): Lesson {
  const told = inOrder(said)
  const newest = told[told.length - 1]
  const { kind, matter, label, own, work } = newest
  const standing = tellingsApart(told) - 1
  const times = once(told.map((its) => its.turn)).length
  const isOwn = own !== undefined
  const isInOne = isOwn && told.every((its) => its.own === own)
  // Of several that were said in one breath none is the last.
  const isLast = told.every((its) => its.turn !== newest.turn || its.own === own)
  const its = series.get(work)
  const unsaid = its && unsaidOf(newest, its)
  const right = its && fineIn(told, its)
  const places = isOwn ? [] : placesIn(told.filter(({ version }) => version === newest.version))
  const works = new Map(told.map((each) => [each.work, each.version.series]))
  const heard = versionsIn(told)
  return {
    ...(kind !== 'piece' && { kind }),
    matter,
    ...(!isUnseen(label) && { code: label.code }),
    ...(isInOne && { words: label.words }),
    ...(isOwn && !isInOne && isLast && !isBare(label) && { lately: label.words }),
    ...(newest.verdict.kind === 'reel' && { isInReel: true as const }),
    ...(!isOwn && { isAsked: true as const }),
    ...(places.length > 0 && { places }),
    ...{ scope: scopeOf(told, standing), standing, times },
    ...{ works: [...works.values()], known: [...works.keys()] },
    ...{ versions: heard.map(({ of }) => of), heard },
    parts: once(told.flatMap(({ part }) => part ?? [])),
    turn: said[said.length - 1].turn,
    ...(unsaid && { unsaidOf: unsaid.work, unsaidDigest: unsaid.digest }),
    ...(right !== undefined && { fineIn: right }),
  }
}

/** The lessons the verdicts leave, those that stand on most material first. */
export function lessonsOf(verdicts: readonly Verdict[]): Lesson[] {
  const series = seriesIn(verdicts)
  return byMatter(series)
    .map(standingIn)
    .filter((told) => told.length > 0)
    .map((told) => lessonOf(told, series))
    .sort((one, other) => other.standing - one.standing)
}

/**
 * What they called wrong in one work and called fine in another since: a lesson
 * for no other one any more, and of that very one it stands as if they had spoken
 * of no other, until they say so of that. What they said of it again since then
 * begins anew, and is one of the others.
 */
export function lessonsOfOne(verdicts: readonly Verdict[]): Lesson[] {
  const series = seriesIn(verdicts)
  const all = wrongsIn(series)
  const standing = standingIn(all)
  const left = new Map<string, Telling[]>()
  for (const { word, isOfOne } of all) {
    const isAgain = standing.some((its) => its.work === word.work && isSaidAgain(word, its))
    if (!isOfOne || isAgain) continue
    const key = JSON.stringify([word.work, word.matter])
    left.set(key, [...(left.get(key) ?? []), word])
  }
  return [...left.values()].map((told) => ({ ...lessonOf(told, series), isOfOne: true }))
}

/**
 * Whether a later word says the same again and stands for both. What nothing looks
 * for is one matter in the same words alone. Under a code of a report the later
 * one has to be of whom the earlier one is, and where that is of nobody of the same
 * place: a code alone does not say of whom it was. A yes at a place of a reel says
 * again what they had said of no place.
 */
function isSaidAgain(wrong: Telling, later: Telling, isIt = isLater): boolean {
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
 * What tells a thing that they said of a work from the others. One entry can be of
 * several parts, and what they said yes to can be at several places of one version.
 */
const thingOf = (word: Telling): string => {
  const { own, turn, matter, letters, work, part } = word
  return JSON.stringify(
    own === undefined ? [work, heardOf(word), matter, part] : [turn, matter, letters],
  )
}

/**
 * Which of two words on one matter counts as the later one, among some of a work.
 * Two by two each of three can be later than the next one, in a ring: a second
 * version is later than the first of its title, whichever they spoke of last, and
 * of two titles in a set it is the one they spoke of last. Then none of the three
 * would be the last. So all that is on one matter is put in one order.
 */
function laterIn(all: readonly Telling[]): typeof isLater {
  const groups = new Map<string, Telling[]>()
  for (const word of all) {
    const key = JSON.stringify([word.work, word.matter])
    groups.set(key, [...(groups.get(key) ?? []), word])
  }
  const places = new Map<Telling, number>()
  for (const its of groups.values()) inMaking(its).forEach((word, n) => places.set(word, n))
  return (one, other) => (places.get(one) ?? 0) > (places.get(other) ?? 0)
}

/**
 * What still stands as lessons of their own, the newest first: each thing as they
 * said it last, with the versions that they had said it of before. `worse` are
 * words that they put better in one of these, and that stand all the same.
 */
function eachAsLast(
  all: readonly Wrong[],
  series: ReadonlyMap<string, Series>,
  worse: readonly Telling[] = [],
): Lesson[] {
  const standing = standingIn(all)
  const isIt = laterIn(standing)
  const isAgain = (wrong: Telling, later: Telling): boolean =>
    later.work === wrong.work &&
    isSaidAgain(wrong, later, isIt) &&
    thingOf(later) !== thingOf(wrong)
  const said = new Map<string, Telling[]>()
  for (const wrong of standing) {
    const thing = thingOf(wrong)
    if (standing.some((later) => isAgain(wrong, later))) continue
    said.set(thing, [...(said.get(thing) ?? []), wrong])
  }
  // What says a thing again can itself have been said before that.
  const before = (told: readonly Telling[]): HeardVersion[] => {
    const those = new Set(told)
    for (const later of those) {
      for (const each of standing) if (isAgain(each, later)) those.add(each)
      for (const each of worse) if (isBetter(later, each)) those.add(each)
    }
    return inOrder([...those].slice(told.length)).map(heardOf)
  }
  return [...said.values()]
    .map((told) => {
      const its = before(told)
      return { ...lessonOf(told, series), ...(its.length > 0 && { before: its }) }
    })
    .sort((one, other) => other.turn - one.turn)
}

/**
 * What they called wrong in a work, for what is made from one version of it. That
 * begins with all that this one has. So what they said of it and of those that it
 * was made from stands until they take it back of one of these, also where they
 * called it fine in another one.
 */
function wrongFrom(from: MadeFrom, { all, wrong }: Pick<Series, 'all' | 'wrong'>): Wrong[] {
  // What they put better of a later one is told as they put it then, for as long as that stands.
  const isTold = ({ word }: Wrong): boolean =>
    wrong.some((its) => !its.isGone && isBetter(its.word, word))
  const there = wrongAmong(wordsBehind(from, all)).filter((its) => !its.isGone && !isTold(its))
  return [...wrong.filter(({ word }) => there.every((its) => its.word !== word)), ...there]
}

/**
 * What they called wrong in words that they put better since, and that stands
 * where they said it so. The better ones are told, which are on another version.
 */
const putWorse = (
  series: ReadonlyMap<string, Series>,
  standing: readonly Telling[],
  from?: MadeFrom,
): Telling[] =>
  [...series].flatMap(([work, { all }]) => {
    const those = work === from?.series ? wordsBehind(from, all) : all
    return those.filter(
      (word) =>
        word.label.heard &&
        standing.some((its) => isBetter(its, word)) &&
        !standing.includes(word) &&
        !isGoneIn(those, word),
    )
  })

/** What nothing looks for that they called wrong in a work and fine since, in whichever version of it. */
export interface UnseenFine {
  /** Each time that they said it. */
  readonly labels: ReadonlySet<Label>
  /** How many matters those are, of which nothing stands. */
  readonly matters: number
}

export function unseenFine(verdicts: readonly Verdict[]): UnseenFine {
  const said = [...seriesIn(verdicts).values()].flatMap(({ all }) =>
    all
      .filter(({ label }) => label.heard && isUnseen(label))
      .map((word) => ({ word, isGone: isGoneIn(all, word) })),
  )
  const matterIn = ({ work, matter }: Telling): string => JSON.stringify([work, matter])
  const [gone, left] = [true, false].map((is) => said.filter(({ isGone }) => isGone === is))
  const standing = new Set(left.map(({ word }) => matterIn(word)))
  const matters = once(gone.map(({ word }) => matterIn(word))).filter((its) => !standing.has(its))
  return { labels: new Set(gone.map(({ word }) => word.label)), matters: matters.length }
}

/**
 * What they called wrong in one work and stand by there, whatever they said of
 * other works since. Whoever makes that very piece again has to mend all of it.
 * `works` is what it is known by: one name, or two where that of its title is
 * taken. `from` is the version that the next one is made from, where it is made
 * from one.
 */
export function wrongIn(
  works: ReadonlySet<string>,
  verdicts: readonly Verdict[],
  from?: MadeFrom,
): Lesson[] {
  const series = seriesIn(verdicts.filter((verdict) => works.has(knownBy(verdict))))
  const wrong = wrongsIn(series)
  const { all = [] } = (from && series.get(from.series)) ?? {}
  const those = from ? wrongFrom(from, { all, wrong }) : wrong
  return eachAsLast(those, series, putWorse(series, standingIn(those), from))
}

/**
 * The same of works in other folders, for whoever makes something of their title
 * in this one. That may be the same piece, begun again, and may be another. So
 * what they said since of any other work takes back what it takes back of others.
 */
export function wrongElsewhere(works: ReadonlySet<string>, verdicts: readonly Verdict[]): Lesson[] {
  const series = seriesIn(verdicts)
  return eachAsLast(
    wrongsIn(series).filter(({ word }) => works.has(word.work)),
    series,
  )
}

/** The matters that they called wrong and took back whole since, of each work that they had said them of. */
const stoppedIn = (all: readonly (readonly Wrong[])[]): (readonly Wrong[])[] =>
  all.filter((its) => its.every(({ isGone, isOfOne }) => isGone && !isOfOne))

/** What has stopped coming back, each matter as the lesson that it was, the newest first. */
export function settledIn(verdicts: readonly Verdict[]): Lesson[] {
  const series = seriesIn(verdicts)
  return stoppedIn(byMatter(series))
    .map((its) =>
      lessonOf(
        its.map(({ word }) => word),
        series,
      ),
    )
    .sort((one, other) => other.turn - one.turn)
}

/** How the lessons stand, which is how the loop is seen to be working. */
export interface LessonCounts {
  /** Matters they called wrong and took back whole since, of each work that they had said them of. */
  readonly stopped: number
  /** Lessons that hold and that no later verdict has spoken of at all. */
  readonly unspoken: number
}

/**
 * What has stopped coming back and what has had no later word. Silence is
 * counted apart and never as repair: a matter nobody has spoken of since is a
 * lesson with no later word, not one they are done complaining of. One message
 * about many works is one word.
 */
export function lessonCounts(verdicts: readonly Verdict[]): LessonCounts {
  const series = seriesIn(verdicts)
  const all = byMatter(series)
  const left = all.map(standingIn)
  const isFineBefore = (word: Telling): boolean => {
    const said = series.get(word.work)?.all ?? []
    return isTakenBackBy(fineBefore(word, said), word, said)
  }
  const unspoken = left.filter(
    (told) => once(told.map(({ message }) => message)).length === 1 && !told.some(isFineBefore),
  )
  return { stopped: stoppedIn(all).length, unspoken: unspoken.length }
}
