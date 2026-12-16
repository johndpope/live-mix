// The words a lesson is told in: where it holds, what it is in their own words,
// and the one call that takes it off. Every sentence about a lesson ends with
// that call, so that whoever is told one can see how it goes: their word takes it
// off, and nobody else's. The maker never sends that call for them.

import { counted, quoted, quotedUpTo } from '../say'
import { type Lesson, type LessonCounts, type Scope } from './lessons'

/** How many lessons are named at once, before the rest are counted in a tail. */
export const MOST_SAID = 6

/**
 * How much of their words a line holds, in characters. What is longer is cut,
 * and then no call is written out: a call with their words cut short in it would
 * take nothing off.
 */
const MOST_LETTERS = 72

/** Where a lesson holds, said plainly. */
export function whereOf(scope: Scope): string {
  switch (scope.of) {
    case 'part':
      return `of ${scope.part}`
    case 'section':
      return `in ${scope.section}`
    case 'work':
      return `of ${scope.work}`
    case 'role':
      return `of any ${scope.role}`
    case 'piece':
      return 'anywhere in a piece'
  }
}

/** What the matter is, in their words where they gave any. */
const saidOf = ({ words, code }: Lesson): string => {
  if (words !== '') return quotedUpTo(words, MOST_LETTERS)
  return code === undefined
    ? 'something they put in no words'
    : `what ${quoted(code)} looks for, which they put in no words`
}

/** What a lesson stands on: the material that has borne it out. */
const standingSaid = ({ standing }: Lesson): string =>
  standing < 1 ? ', said once' : `, said of ${counted(standing + 1, 'piece')}`

/** The call that takes a lesson off, which is theirs to make and nobody else's. */
export const liftLesson = ({ words, versions }: Lesson): string =>
  `keep_verdict {"of":${JSON.stringify(versions.at(-1) ?? '')},"fine":[${JSON.stringify(words)}]}`

/** How a lesson goes, said at the end of every sentence about one. */
const offWith = (lesson: Lesson): string => {
  const { words, versions } = lesson
  const of = versions.at(-1) ?? ''
  return words === '' || words.length > MOST_LETTERS
    ? `It is taken off by its very words in "fine", with ${of} in "of".`
    : `If they say it is fine now: ${liftLesson(lesson)}.`
}

/** One lesson, as the maker is told it before a piece is made. */
export const lessonLine = (lesson: Lesson): string =>
  `${saidOf(lesson)} ${whereOf(lesson.scope)}${standingSaid(lesson)}. ${offWith(lesson)}`

/** What is told of a piece that breaks a lesson, with what was found in it. */
export const brokenLine = (lesson: Lesson, found: string): string =>
  `they said ${saidOf(lesson)} ${whereOf(lesson.scope)}, and ${found}. ${offWith(lesson)}`

/** The lessons named up to `most`, with a tail that counts the rest. */
const named = (lessons: readonly Lesson[], most: number): string[] => {
  const said = lessons.slice(0, most).map((lesson) => lessonLine(lesson))
  const left = lessons.length - said.length
  return left > 0 ? [...said, `and ${left} more`] : said
}

/**
 * What the maker is handed of the lessons nothing here can check against this
 * piece: their own words, those that stand on most material first. One message,
 * of no place.
 */
export function wordsOfLessons(lessons: readonly Lesson[], most = MOST_SAID): string | undefined {
  if (lessons.length === 0) return undefined
  return `What they have said before, which nothing here checks against this piece: ${named(lessons, most).join(' ')}`
}

/** The lines on how the lessons stand, for what `keep_verdict` answers to a call of nothing. */
export function lessonStanding(
  lessons: readonly Lesson[],
  counts: LessonCounts,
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
  return [...head, ...named(lessons, most), ...after]
}
