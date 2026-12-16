// What a person's words still hold, and where. A lesson is distilled from the
// verdicts and kept nowhere of its own: it is their own complaint, read again as
// something the next piece can be held to. It begins at the one part it was said
// of, because a pad that is cut too short in one piece is no word on the bass; it
// widens only where a later verdict says the same of other material, which is the
// only thing that gives it standing; and it goes as soon as they say the matter is
// fine, since their last word on it is the one that counts. Nothing a model says
// of a piece moves any of that.

import { type Role, roleNamed } from '../piece/roles'
import { type ToolHost } from '../tools/host'
import { inSeries, isAsLate } from '../tools/works'
import { compared, standingOf, type Word } from './standing'
import { byWork, type Label, type Verdict, verdictsOrNone, wordsIn } from './verdicts'

/** Where a lesson holds. */
export type Scope =
  | { readonly of: 'part'; readonly part: string }
  | { readonly of: 'section'; readonly section: string }
  | { readonly of: 'work'; readonly work: string }
  | { readonly of: 'role'; readonly role: Role }
  | { readonly of: 'piece' }

/** A matter a person said was wrong and has not since said was fine. */
export interface Lesson {
  /** What the matter is: a report's code, else their words as the package compares them. */
  readonly matter: string
  /** The report's code for it, where anything looks for it at all. */
  readonly code?: string
  /** Their own newest words for it. */
  readonly words: string
  /** Where it holds, widened by what it stands on and no further. */
  readonly scope: Scope
  /**
   * How many other works have borne it out since, each in words of its own: one
   * telling stands on nothing, and one message about seven works is one telling.
   */
  readonly standing: number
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
  /** The same for each of the works: the version it was last said of there, and one they were silent on since. */
  readonly last: readonly LastSaid[]
}

/** When a matter was last said of one work. */
export interface LastSaid {
  readonly work: string
  readonly version: string
  readonly unsaidOf?: string
}

/** A lesson as it was said of one of its works, whatever was said of the others since. */
export function asSaidOf(lesson: Lesson, work: string): Lesson {
  const its = lesson.last.find((each) => each.work === work)
  if (its === undefined) return lesson
  return { ...lesson, versions: [its.version], unsaidOf: its.unsaidOf }
}

/** One telling of one matter. */
interface Telling extends Word {
  readonly matter: string
  /** The name of the work, which every version of it has. */
  readonly work: string
  readonly verdict: Verdict
}

/**
 * The matter words come to, as the package compares them. Whatever holds a
 * piece to a lesson reads its matter through this, so that one spelling of the
 * key is the only one.
 */
export const matterOfWords = (words: string): string => `words ${compared(words)}`

/** What a label is about, as one matter. Words count as the package compares them. */
const matterOf = ({ code, words }: Label): string =>
  code === undefined ? matterOfWords(words) : `code ${code}`

/** Every word that still stands, with the work it was said of. */
function tellings(verdicts: readonly Verdict[]): Telling[] {
  const all = byWork(verdicts).flatMap((turns) => {
    // What is said of a trial is about sounds to choose between, not about a piece.
    if (turns.some(({ verdict }) => verdict.kind === 'trial')) return []
    return standingOf(wordsIn(turns))
  })
  return all
    .flatMap((word) => {
      const verdict = verdicts[word.turn]
      if (verdict === undefined) return []
      const { series: work } = inSeries(verdict.work)
      return [{ ...word, matter: matterOf(word.label), work, verdict }]
    })
    .sort((one, other) => one.turn - other.turn)
}

/** Where one telling was said of, before anything widens it. */
const placeOf = ({ label, work }: Telling): Scope => {
  const { about, section } = label
  if (about !== undefined) return { of: 'part', part: about }
  if (section !== undefined) return { of: 'section', section }
  return { of: 'work', work }
}

/** A place widened by what the matter stands on, and no further. */
function widened(place: Scope, standing: number): Scope {
  if (standing < 1) return place
  if (standing >= 2 || place.of !== 'part') return { of: 'piece' }
  // A name that is nobody's role widens no further until a third piece bears it out.
  const role = roleNamed(place.part)
  return role === undefined ? place : { of: 'role', role }
}

/** How far apart two of the same message are two, in milliseconds: a day. */
const APART_MS = 24 * 60 * 60 * 1000

/**
 * Whether two verdicts are of one message. What a person says of several works
 * at once is kept beside each of them, in the same words and within the same
 * sitting. The same words on another day are said again.
 */
function areOneMessage(one: Verdict, other: Verdict): boolean {
  if (one === other) return true
  if (one.said === undefined || other.said === undefined) return false
  const apart = Math.abs(Date.parse(one.when) - Date.parse(other.when))
  return compared(one.said) === compared(other.said) && apart < APART_MS
}

/** How many tellings are on a work of their own and in a message of their own. */
function tellingsApart(told: readonly Telling[]): number {
  let apart = 0
  for (const [at, { work, verdict }] of told.entries()) {
    const isSaid = told
      .slice(0, at)
      .some((its) => its.work === work || areOneMessage(its.verdict, verdict))
    if (!isSaid) apart += 1
  }
  return apart
}

/**
 * The last verdict since a matter was last said that is on the same work, made
 * no earlier. Two works kept in two places can have one name and one number, and
 * then their documents tell them apart. A reel asks about its own places, so an
 * answer to one is no word on the rest.
 */
function unsaidOf({ verdict: last, turn }: Telling, verdicts: readonly Verdict[]): string[] {
  const its = inSeries(last.work)
  const since = verdicts.slice(turn + 1).filter((verdict) => {
    const isOfAll = verdict.kind !== 'reel' && verdict.kind !== 'trial'
    const isAnother = verdict.work !== last.work || verdict.digest !== last.digest
    return isOfAll && isAnother && isAsLate(inSeries(verdict.work), its)
  })
  return since.slice(-1).map(({ work }) => work)
}

/** What one matter's tellings come to, or nothing where their last word was that it is fine. */
function lessonOf(
  matter: string,
  told: readonly Telling[],
  verdicts: readonly Verdict[],
): Lesson[] {
  if (told.at(-1)?.label.heard !== true) return []
  // A matter said again after it was called fine starts over: what it stood on
  // then was taken back with it.
  const lastFine = told.reduce((at, telling, index) => (telling.label.heard ? at : index), -1)
  const since = told.slice(lastFine + 1)
  const first = since[0]
  const newest = since.at(-1)
  if (first === undefined || newest === undefined) return []
  const works = [...new Set(since.map(({ work }) => work))]
  const standing = tellingsApart(since) - 1
  const last = works.flatMap((work): LastSaid[] => {
    const telling = since.filter((its) => its.work === work).at(-1)
    if (telling === undefined) return []
    const [unsaid] = unsaidOf(telling, verdicts)
    const its = { work, version: telling.verdict.of }
    return [unsaid === undefined ? its : { ...its, unsaidOf: unsaid }]
  })
  const unsaid = last.find(({ work }) => work === newest.work)?.unsaidOf
  return [
    {
      matter,
      ...(newest.label.code === undefined ? {} : { code: newest.label.code }),
      words: newest.label.words,
      scope: widened(placeOf(first), standing),
      standing,
      works,
      versions: [...new Set(since.map(({ verdict }) => verdict.of))],
      parts: [...new Set(since.flatMap(({ label: { about } }) => about ?? []))],
      turn: newest.turn,
      ...(unsaid === undefined ? {} : { unsaidOf: unsaid }),
      last,
    },
  ]
}

/** Every matter they have spoken of, with its tellings in the order they were said. */
function byMatter(verdicts: readonly Verdict[]): Map<string, Telling[]> {
  const all = new Map<string, Telling[]>()
  for (const telling of tellings(verdicts)) {
    const its = all.get(telling.matter) ?? []
    its.push(telling)
    all.set(telling.matter, its)
  }
  return all
}

/** The lessons the verdicts leave, those that stand on most material first. */
export function lessonsOf(verdicts: readonly Verdict[]): Lesson[] {
  return [...byMatter(verdicts)]
    .flatMap(([matter, told]) => lessonOf(matter, told, verdicts))
    .sort((one, other) => other.standing - one.standing)
}

/** How the lessons stand, which is how the loop is seen to be working. */
export interface LessonCounts {
  /** Matters a later verdict spoke of and did not call wrong. */
  readonly stopped: number
  /** Lessons that hold and that no later verdict has spoken of at all. */
  readonly unspoken: number
}

/**
 * What has stopped coming back and what has had no later word. Silence is
 * counted apart and never as repair: a matter nobody has spoken of since is a
 * lesson with no later word, not one they are done complaining of. One message about many works is one word.
 */
export function lessonCounts(verdicts: readonly Verdict[]): LessonCounts {
  let stopped = 0
  let unspoken = 0
  for (const told of byMatter(verdicts).values()) {
    const last = told.at(-1)
    if (last === undefined) continue
    if (!last.label.heard) {
      if (told.some(({ label }) => label.heard)) stopped += 1
    } else if (told.every(({ verdict }) => areOneMessage(verdict, last.verdict))) unspoken += 1
  }
  return { stopped, unspoken }
}

/** The lessons a person's own verdicts leave, read from the records. */
export const lessonsIn = async (host: Pick<ToolHost, 'records'>): Promise<Lesson[]> =>
  lessonsOf(await verdictsOrNone(host))
