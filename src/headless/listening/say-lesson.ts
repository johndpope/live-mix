// The words a lesson is told in: where it holds, what it is in their own words,
// and how it goes. Where a person asks how their lessons stand, each has the one
// call that takes it off. Whoever makes a piece is told once, for all of them, that
// the person's word alone does: the maker never sends that call for them.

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
const saidOf = ({ words, code }: Lesson, letters = MOST_LETTERS): string => {
  if (words !== '') return quotedUpTo(words, letters)
  return code === undefined
    ? 'something they put in no words'
    : `what ${quoted(code)} looks for, which they put in no words`
}

/** How often it was said and of how much. Nothing is said of a matter that was said once, of one piece. */
const oftenSaid = ({ standing, works }: Lesson): string | undefined => {
  const of = counted(works.length, 'piece')
  if (works.length < 2) return undefined
  if (standing + 1 >= works.length) return `said of ${of}`
  return standing < 1 ? `said once, of ${of}` : `said ${standing + 1} times, of ${of}`
}

/** Where it holds, or nothing where one message was on several whole pieces: then none of them is the place. */
const placed = ({ scope, works }: Lesson): string =>
  scope.of === 'work' && works.length > 1 ? '' : ` ${whereOf(scope)}`

/** That a later version was heard and it was not said of that one, which is silence and no more. */
const unsaid = ({ unsaidOf, versions }: Lesson): string => {
  if (unsaidOf === undefined) return ''
  // Two that were kept in two places can have one name.
  return `, not said again of ${unsaidOf === versions.at(-1) ? 'a later render' : unsaidOf}`
}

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

/** One lesson, as a person is told it who asks how their lessons stand. */
export const lessonLine = (lesson: Lesson): string =>
  `${saidOf(lesson)}${placed(lesson)}, ${oftenSaid(lesson) ?? 'said once'}${unsaid(lesson)}. ${offWith(lesson)}`

/** What a lesson was last said of, and whether it was said again after that. */
const lastSaid = (lesson: Lesson): string =>
  `last said of ${lesson.versions.at(-1) ?? 'a piece'}${unsaid(lesson)}`

/** One lesson, as whoever makes a piece is told it. */
export const makerLine = (lesson: Lesson, letters?: number): string => {
  const often = oftenSaid(lesson)
  return `${saidOf(lesson, letters)}${placed(lesson)}, ${often ? `${often}, ` : ''}${lastSaid(lesson)}`
}

/** What is told of a piece that breaks a lesson, with what was found in it. */
export const brokenLine = (lesson: Lesson, found: string): string =>
  `they said ${saidOf(lesson)}${placed(lesson)}, ${lastSaid(lesson)}, and ${found}`

/** The lessons named up to `most`, with a tail that counts the rest. */
const named = (lessons: readonly Lesson[], most: number): string[] => {
  const said = lessons.slice(0, most).map((lesson) => lessonLine(lesson))
  const left = lessons.length - said.length
  return left > 0 ? [...said, `and ${left} more`] : said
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
