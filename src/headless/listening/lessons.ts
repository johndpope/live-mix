// What a person's words still hold, and where. A lesson is distilled from the
// verdicts and kept nowhere of its own: it is their own complaint, read again as
// something the next piece can be held to. It begins at the parts it was said of,
// because a pad that is cut too short in one piece is no word on the bass, and it
// widens only where a later verdict says the same of other material, which is the
// only thing that gives it standing.
//
// It goes as they take back what it stands on. What they say of one work takes
// back what they said of that one. What they said of another goes with it only
// where the word is plainly meant of that as well: in the same words, by the code
// alone, or of a part of the same kind. That a report is wrong about one work is
// no word on any other. Nothing a model says of a piece moves any of that.

import { type Role, roleNamed } from '../piece/roles'
import { type InSeries, inSeries, isAsLate, readWorkName } from '../tools/works'
import { behindCode } from './reading'
import {
  areItsWords,
  compared,
  isBare,
  isBetter,
  isStill,
  isTakenBack,
  isUnseen,
  standingOf,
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
  /** What the matter is: a report's code, else their words as the package compares them. */
  readonly matter: string
  /** The code for it, where a report looks for it. */
  readonly code?: string
  /** Their own words for it, where all of it was said in the same ones. Without them it has a code. */
  readonly words?: string
  /** Their newest words, where they put it in several, one after another, and those say more than the code. */
  readonly lately?: string
  /** It was said last as a yes to a place of a reel, whose words are the question and not theirs. */
  readonly isAsked?: true
  /** Where it holds, widened by what it stands on and no further. */
  readonly scope: Scope
  /**
   * How many other works have borne it out since, each in words of its own: one
   * telling stands on nothing, and one message about seven works is one telling.
   */
  readonly standing: number
  /** In how many verdicts it was said. */
  readonly times: number
  /** The works it was said of, oldest first, each by its name with no version and no number. */
  readonly works: readonly string[]
  /** The versions it was said of, oldest first. */
  readonly versions: readonly string[]
  /** The parts it was said of, by their names there. */
  readonly parts: readonly string[]
  /** Which of all verdicts said it last: the later one has the higher number. */
  readonly turn: number
  /**
   * The last version they spoke of since without saying it again, of the work it
   * was last said of. It is silence, and no word that the matter is mended.
   */
  readonly unsaidOf?: string
}

// --- What was said ----------------------------------------------------------------------------------

/** What tells one message of theirs from another one. */
interface Message {
  readonly said?: string
  /** When it was sent, in milliseconds. */
  readonly at: number
}

/** One word on a work, with what it comes to. */
interface Telling extends Word {
  readonly matter: string
  /** What tells their own words for it from others. Absent for an answer to a reel, which has none of theirs. */
  readonly own?: string
  /** The part it is of. A place alone stands for whom it is of as well, and is no part. */
  readonly part?: string
  /** The name of the work, which every version of it has. */
  readonly work: string
  readonly verdict: Verdict
  readonly message: Message
}

/** What was said of one work, in all its versions and in the order in which it was said. */
interface Series {
  readonly all: readonly Telling[]
  /** Of what they called wrong, what stands there and what they took back there. */
  readonly standing: readonly Telling[]
  readonly gone: readonly Telling[]
  /** The verdicts on a whole version. A reel asks about its own places, so an answer to one is no word on the rest. */
  readonly whole: readonly (Turn & { readonly its: InSeries })[]
}

/**
 * The matter words come to, as the package compares them. Whatever holds a
 * piece to a lesson reads its matter through this, so that one spelling of the
 * key is the only one.
 */
export const matterOfWords = (words: string): string => `words ${compared(words)}`

/**
 * What a label is about, as one matter. For what a report looks for that is its
 * code, however they put it. Under a code that nothing looks for they can say two
 * things that have nothing to do with each other, so there it is their words.
 */
function matterOf(label: Label): string {
  const { code, words } = label
  if (!isUnseen(label)) return `code ${code}`
  const behind = code === undefined ? undefined : behindCode(words, code)
  // The code alone, and words that nothing looks for, are what they are in full.
  return matterOfWords(behind === undefined || behind === '' ? words : behind)
}

const messageOf = ({ said, when }: Verdict): Message => ({
  ...(said !== undefined && { said: compared(said) }),
  at: Date.parse(when),
})

function tellingOf(word: Word, work: string, verdict: Verdict, message: Message): Telling {
  const { label, letters } = word
  const { about, section, number } = label
  const matter = matterOf(label)
  // The third footstep is the third one in every version.
  const { variation } = word.variation === undefined ? {} : readWorkName(word.variation)
  return {
    ...{ ...word, matter, work, verdict, message },
    ...(variation !== undefined && { variation: String(variation) }),
    ...(number === undefined && { own: isUnseen(label) ? matter : letters }),
    ...(about !== section && { part: about }),
  }
}

type InTurn = Pick<Telling, 'turn'>
const byTurn = (one: InTurn, other: InTurn): number => one.turn - other.turn

/** Everything that was said, by the works it is on. */
function seriesIn(verdicts: readonly Verdict[]): Map<string, Series> {
  const messages = verdicts.map(messageOf)
  const all = new Map<
    string,
    { turns: Turn[]; words: Telling[]; left: Telling[]; gone: Telling[] }
  >()
  for (const turns of byWork(verdicts)) {
    // What is said of a trial is about sounds to choose between, not about a piece.
    if (turns.some(({ verdict }) => verdict.kind === 'trial')) continue
    const { series } = inSeries(turns[0].verdict.work)
    const its = all.get(series) ?? { turns: [], words: [], left: [], gone: [] }
    const words = wordsIn(turns).map((word) =>
      tellingOf(word, series, verdicts[word.turn], messages[word.turn]),
    )
    its.turns.push(...turns)
    its.words.push(...words)
    its.left.push(...standingOf(words))
    its.gone.push(...words.filter((word) => !isStill(word, words)))
    all.set(series, its)
  }
  return new Map(
    [...all].map(([work, { turns, words, left, gone }]) => {
      const said = words.sort(byTurn)
      const isGone = new Set([...gone, ...said.filter((word) => !isStill(word, said))])
      const still = left.filter((word) => word.label.heard && !isGone.has(word))
      const its: Series = {
        all: said,
        // What they put better later on is no matter of its own, and nor is it gone.
        standing: still.filter(
          (word) => !still.some((later) => later.turn > word.turn && isBetter(later, word)),
        ),
        gone: [...isGone],
        whole: turns
          .filter(({ verdict }) => verdict.kind !== 'reel')
          .map((turn) => ({ ...turn, its: inSeries(turn.verdict.work) }))
          .sort(byTurn),
      }
      return [work, its]
    }),
  )
}

/** How far apart two of the same message are two, in milliseconds: a day. */
const APART_MS = 24 * 60 * 60 * 1000

/**
 * Whether two verdicts are of one message. What a person says of several works
 * at once is kept beside each of them, in the same words and within the same
 * sitting. The same words on another day are said again.
 */
const areOneMessage = (one: Message, other: Message): boolean =>
  one === other ||
  (one.said !== undefined && one.said === other.said && Math.abs(one.at - other.at) < APART_MS)

// --- What takes back what was said of another work ---------------------------------------------------

/** Whether two parts are of one kind: they have one name, or names that are known for one role. */
function areOfOneKind(one: string, other: string): boolean {
  const role = roleNamed(one)
  return one === other || (role !== undefined && role === roleNamed(other))
}

/**
 * Whether a word that something is fine is on what was said of another work as
 * well: in the very same words, by a code alone, or by the code of what a report
 * looks for with a part of the same kind and no place.
 */
function isOnThatToo(fine: Telling, wrong: Telling): boolean {
  if (areItsWords(fine, wrong) || (!fine.isLiked && fine.letters === wrong.letters)) return true
  if (fine.label.code === undefined || fine.label.code !== wrong.label.code) return false
  if (fine.behind === '') return true
  if (isUnseen(fine.label) || fine.label.section !== undefined) return false
  return fine.part !== undefined && wrong.part !== undefined && areOfOneKind(fine.part, wrong.part)
}

/**
 * Whether a word that something is fine can be meant of more than what they
 * heard it in. An answer to a place of a reel and a word on one variation are
 * not. Nor is one on what the report says of that work, unless it takes back
 * something of theirs there: else it says that the report is wrong, and no more.
 */
function canBeOfMore(fine: Telling, { all }: Series): boolean {
  const { label, variation, turn } = fine
  if (label.number !== undefined || variation !== undefined) return false
  if (!label.told) return true
  return all.some(
    (its) =>
      its.label.heard &&
      its.turn < turn &&
      its.label.code === label.code &&
      isTakenBack(its, [fine], all),
  )
}

/**
 * All that they called wrong, by its matter: what still stands of it, in the
 * order in which it was said, and nothing where all of it was taken back.
 */
function byMatter(series: ReadonlyMap<string, Series>): Map<string, Telling[]> {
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
        each.fine.work !== wrong.work &&
        isOnThatToo(each.fine, wrong) &&
        isOfMore(each) &&
        !areOneMessage(each.fine.message, wrong.message),
    )
  const told = works.flatMap(({ standing, gone }) => [
    ...standing.map((wrong) => ({ wrong, isGone: isTakenBackElsewhere(wrong) })),
    ...gone.map((wrong) => ({ wrong, isGone: true })),
  ])
  const all = new Map<string, Telling[]>()
  for (const { wrong, isGone } of told.sort((one, other) => byTurn(one.wrong, other.wrong))) {
    const its = all.get(wrong.matter) ?? []
    if (!isGone) its.push(wrong)
    all.set(wrong.matter, its)
  }
  return all
}

// --- What they come to -----------------------------------------------------------------------------

const once = <T>(all: readonly T[]): T[] => [...new Set(all)]

/** How many tellings are on a work of their own and in a message of their own. */
function tellingsApart(told: readonly Telling[]): number {
  const [works, messages] = [new Set<string>(), new Set<Message>()]
  let apart = 0
  for (const { work, message } of told) {
    const isSaid = works.has(work) || [...messages].some((its) => areOneMessage(its, message))
    if (!isSaid) apart += 1
    works.add(work)
    messages.add(message)
  }
  return apart
}

/** Where a matter holds: where it was said of, widened by what it stands on and no further. */
function scopeOf(told: readonly Telling[], standing: number): Scope {
  const areOfParts = told.every(({ part }) => part !== undefined)
  if (standing > 1 || (standing === 1 && !areOfParts)) return { of: 'piece' }
  if (areOfParts) {
    const parts = once(told.flatMap(({ part }) => part ?? []))
    // Names that are no role, or are of two, widen no further until a third piece bears it out.
    const [role, ...others] = once(parts.map(roleNamed))
    const isOfRole = standing === 1 && role !== undefined && others.length === 0
    return isOfRole ? { of: 'role', role } : { of: 'parts', parts }
  }
  return told.every(({ label: { section } }) => section !== undefined)
    ? { of: 'sections', sections: once(told.flatMap(({ label: { section } }) => section ?? [])) }
    : { of: 'work', work: told[0].work }
}

/**
 * The last version they spoke of since a matter was last said of a work, made no
 * earlier. Two works kept in two places can have one name and one number, and
 * then their documents tell them apart.
 */
function unsaidOf({ verdict: last, turn }: Telling, { whole }: Series): string | undefined {
  const from = inSeries(last.work)
  const since = whole.filter(({ verdict, turn: later, its }) => {
    const isAnother = verdict.work !== last.work || verdict.digest !== last.digest
    return later > turn && isAnother && isAsLate(its, from)
  })
  return since.at(-1)?.verdict.work
}

/** What was heard, by the name to speak of it by: for a reel that is the version it was cut from. */
const versionOf = ({ verdict: { kind, work, of } }: Telling): string =>
  kind === 'reel' ? work : of

/** What some tellings of one matter come to, which are in the order in which they were said. */
function lessonOf(told: readonly Telling[], series: ReadonlyMap<string, Series>): Lesson {
  const newest = told[told.length - 1]
  const { matter, label, own, work, turn } = newest
  const standing = tellingsApart(told) - 1
  const times = once(told.map((its) => its.turn)).length
  const isOwn = own !== undefined
  const isInOne = isOwn && told.every((its) => its.own === own)
  // Of several that were said in one breath none is the last.
  const isLast = times > 1 && told.every((its) => its.turn < turn || its.own === own)
  const its = series.get(work)
  const unsaid = its && unsaidOf(newest, its)
  return {
    matter,
    ...(!isUnseen(label) && { code: label.code }),
    ...(isInOne && { words: label.words }),
    ...(isOwn && !isInOne && isLast && !isBare(label) && { lately: label.words }),
    ...(!isOwn && { isAsked: true as const }),
    ...{ scope: scopeOf(told, standing), standing, times },
    works: once(told.map((each) => each.work)),
    versions: once(told.map(versionOf)),
    parts: once(told.flatMap(({ part }) => part ?? [])),
    turn,
    ...(unsaid !== undefined && { unsaidOf: unsaid }),
  }
}

/** The lessons the verdicts leave, those that stand on most material first. */
export function lessonsOf(verdicts: readonly Verdict[]): Lesson[] {
  const series = seriesIn(verdicts)
  return [...byMatter(series).values()]
    .filter((told) => told.length > 0)
    .map((told) => lessonOf(told, series))
    .sort((one, other) => other.standing - one.standing)
}

/** Whether a later word says the same again: of the same part and section, or of all where one names none. */
function isSaidAgain(wrong: Telling, later: Telling): boolean {
  const areOne = (one: string | undefined, other: string | undefined): boolean =>
    one === undefined || other === undefined || one === other
  return (
    later.turn > wrong.turn &&
    later.matter === wrong.matter &&
    areOne(later.part, wrong.part) &&
    areOne(later.label.section, wrong.label.section)
  )
}

/**
 * What they called wrong in one work and stand by there, the newest first: each
 * thing as they said it last, whatever they said of other works since. Whoever
 * makes that very piece again has to mend all of it.
 */
export function wrongIn(work: string, verdicts: readonly Verdict[]): Lesson[] {
  const series = seriesIn(verdicts.filter((verdict) => inSeries(verdict.work).series === work))
  const { standing = [] } = series.get(work) ?? {}
  const said = new Map<string, Telling[]>()
  for (const wrong of standing) {
    if (standing.some((later) => isSaidAgain(wrong, later))) continue
    // One entry can be of several parts.
    const key = JSON.stringify([wrong.turn, wrong.matter, wrong.letters])
    said.set(key, [...(said.get(key) ?? []), wrong])
  }
  return [...said.values()]
    .map((told) => lessonOf(told, series))
    .sort((one, other) => other.turn - one.turn)
}

/** How the lessons stand, which is how the loop is seen to be working. */
export interface LessonCounts {
  /** Matters they called wrong and took back whole since. */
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
  const all = [...byMatter(seriesIn(verdicts)).values()]
  const left = all.filter((told) => told.length > 0)
  const unspoken = left.filter(([first, ...others]) =>
    others.every(({ message }) => areOneMessage(message, first.message)),
  )
  return { stopped: all.length - left.length, unspoken: unspoken.length }
}
