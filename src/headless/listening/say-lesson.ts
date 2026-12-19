// The words a lesson is told in: where it holds, what it is in their own words,
// and how it goes. Where a person asks how their lessons stand, each says how it is
// taken off. Whoever makes a piece is told once, for all of them, that the person's
// word alone does that: the maker never sends the call for them.

import { listedShort } from '../report/say'
import { counted, quotedUpTo } from '../say'
import { readWorkName, versionName } from '../tools/works'
import { heardIn, type Lesson, type LessonCounts, type Scope } from './lessons'
import { type HeardKind, whereItIs } from './spoken-of'
import { type IsHere } from './whose'

/** How many lessons are named at once, before the rest are counted in a tail. */
export const MOST_SAID = 6

/**
 * How much of their words a line holds, in characters. What is longer is cut,
 * and then no call is written out: a call with their words cut short in it would
 * take nothing off, and the name of the version alone tells them whole. It does
 * not for one that is not here, so the call for that has them whole.
 */
const MOST_LETTERS = 72

/**
 * What they said is kept for all folders, so a version that is not in this one
 * can lie in another or have been thrown away.
 */
const allAreHere: IsHere = () => true

/** Where a lesson holds, said plainly. It holds for things of one kind. */
export function whereOf(scope: Scope, kind: HeardKind = 'piece'): string {
  switch (scope.of) {
    case 'parts':
      return `of ${listedShort(scope.parts)}`
    case 'sections':
      return `in ${listedShort(scope.sections)}`
    case 'work':
      return `of ${scope.work}`
    case 'role':
      return `of any ${scope.role}`
    case 'piece':
      return `anywhere in a ${kind}`
  }
}

/** What the matter is: in their words where it always was in the same ones, and else by its code. */
const saidOf = ({ words, code = '' }: Lesson, letters = MOST_LETTERS): string =>
  words === undefined ? code : quotedUpTo(words, letters)

/** In what they said it last, where it is told by its code: that alone does not say it. */
const lastIn = ({ isAsked, lately }: Lesson, letters = MOST_LETTERS): string =>
  isAsked ? ' in a reel' : lately === undefined ? '' : ` as ${quotedUpTo(lately, letters)}`

/** A version with no number of a variation behind it. */
const wholeOf = (version: string): string => {
  const its = readWorkName(version)
  return its.variation === undefined || its.version === undefined
    ? version
    : versionName(its.name, its.version)
}

/** How often it was said and of how many works. Undefined where it was of one. */
const oftenSaid = ({ standing, works, kind = 'piece' }: Lesson): string | undefined => {
  const of = counted(works.length, kind)
  if (works.length < 2) return undefined
  if (standing + 1 >= works.length) return `said of ${of}`
  return standing < 1 ? `said once, of ${of}` : `said ${standing + 1} times, of ${of}`
}

/** The same where it was of one work, by how many versions of it. */
const oftenInOne = ({ times, versions }: Lesson): string => {
  const all = new Set(versions.map(wholeOf)).size
  return times < 2
    ? 'said once'
    : all > 1
      ? `said of ${counted(all, 'version')}`
      : `said ${times} times`
}

/** Where it holds, or nothing where one message was on several whole pieces: then none of them is the place. */
const placed = ({ scope, works, kind }: Lesson): string =>
  scope.of === 'work' && works.length > 1 ? '' : ` ${whereOf(scope, kind)}`

/** Where the other versions of what it was last said of are, once that folder was named. */
const thereIn = (lesson: Lesson): string => (heardIn(lesson).at(-1)?.isElsewhere ? ' there' : '')

/**
 * That a later version was heard and it was not said of that one, which is
 * silence and no more. `there` is what stands for another folder, where that was
 * named before.
 */
const unsaid = (lesson: Lesson, there?: string): string => {
  const { unsaidOf } = lesson
  if (unsaidOf === undefined) return ''
  const last = heardIn(lesson).at(-1)
  const where = last?.isElsewhere ? (there ?? whereItIs(last)) : ''
  // Its number can have been given again, once it was thrown away.
  return `, not said again of ${unsaidOf === last?.of ? 'a later render' : unsaidOf}${where}`
}

/** That an earlier version had it right, by what they said of that one since. */
const wasFine = (lesson: Lesson): string =>
  lesson.fineIn === undefined ? '' : `, in ${lesson.fineIn}${thereIn(lesson)} they called it fine`

/**
 * How a lesson goes, said at the end of every sentence about one: the call that
 * takes it off, which is theirs to make and nobody else's.
 */
function offWith(lesson: Lesson, isHere: IsHere): string {
  const { words, code, kind = 'piece' } = lesson
  const heard = heardIn(lesson)
  const newest = heard.filter((its) => isHere(its.of, its)).at(-1)
  const { of: named } = newest ?? heard.at(-1) ?? { of: '' }
  // What was said of several is taken off of none of them alone.
  const of = heard.length > 1 ? wholeOf(named) : named
  const what = words ?? code ?? ''
  const call = `If they say it is fine now: keep_verdict {"of":${JSON.stringify(of)},"fine":[${JSON.stringify(what)}]}`
  if (newest === undefined) {
    // Beside a report that says it, a word that it is fine is on that report.
    const other =
      code === undefined
        ? `the same words in "fine" of another ${kind} take it off`
        : `${code} in "fine" of another ${kind} whose report does not say it takes it off`
    const gone = `If it was thrown away, ${other}.`
    return isHere(of)
      ? `What is called ${of} here is not the one they heard. ${call} in the folder of that one. ${gone}`
      : `${of} is not in this folder. ${call} in the folder it is in. ${gone}`
  }
  return what.length > MOST_LETTERS
    ? `It is taken off by its very words in "fine", with ${of} in "of".`
    : `${call}.`
}

/** One lesson, as a person is told it who asks how their lessons stand. */
export function lessonLine(lesson: Lesson, isHere: IsHere = allAreHere): string {
  const often = oftenSaid(lesson) ?? oftenInOne(lesson)
  const last = lastIn(lesson)
  const said = `${often}${last === '' || lesson.times < 2 ? last : `, last${last}`}`
  return `${saidOf(lesson)}${placed(lesson)}, ${said}${unsaid(lesson)}. ${offWith(lesson, isHere)}`
}

/** What a lesson was last said of and in which words, and whether it was said again after that. */
const lastSaid = (lesson: Lesson, letters?: number): string => {
  const { kind = 'piece' } = lesson
  const last = heardIn(lesson).at(-1)
  const of = last ? `${last.of}${whereItIs(last)}` : `a ${kind}`
  return `last said of ${of}${lastIn(lesson, letters)}${unsaid(lesson, ' there')}${wasFine(lesson)}`
}

/** One lesson, as whoever makes a piece is told it. */
export const makerLine = (lesson: Lesson, letters?: number): string => {
  const often = oftenSaid(lesson)
  return `${saidOf(lesson, letters)}${placed(lesson)}, ${often ? `${often}, ` : ''}${lastSaid(lesson, letters)}`
}

/** What is told of a piece that breaks a lesson, with what was found in it. */
export const brokenLine = (lesson: Lesson, found: string): string =>
  `they said ${saidOf(lesson)}${placed(lesson)}, ${lastSaid(lesson)}, and ${found}`

/** The lessons named up to `most`, with a tail that counts the rest. */
const named = (lessons: readonly Lesson[], isHere: IsHere, most: number): string[] => {
  const said = lessons.slice(0, most).map((lesson) => lessonLine(lesson, isHere))
  const left = lessons.length - said.length
  return left > 0 ? [...said, `and ${left} more`] : said
}

/** The lines on how the lessons stand, for what `keep_verdict` answers to a call of nothing. */
export function lessonStanding(
  lessons: readonly Lesson[],
  counts: LessonCounts,
  isHere: IsHere = allAreHere,
  most = MOST_SAID,
): string[] {
  const { stopped, unspoken } = counts
  const head =
    lessons.length === 0
      ? []
      : [`${counted(lessons.length, 'lesson')} from what they said and stand by:`]
  const after = [
    stopped === 0
      ? undefined
      : `${counted(stopped, 'matter')} they spoke of again and no longer call wrong.`,
    unspoken === 0 ? undefined : `${counted(unspoken, 'lesson')} with no later word at all.`,
  ].filter((line) => line !== undefined)
  return [...head, ...named(lessons, isHere, most), ...after]
}
