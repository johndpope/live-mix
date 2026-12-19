// The words a lesson is told in: where it holds, what it is in their own words,
// and how it goes. Where a person asks how their lessons stand, each says how it is
// taken off. Whoever makes a piece is told once, for all of them, that the person's
// word alone does that: the maker never sends the call for them.

import { listed } from '../names'
import { placeAt } from '../report/moments'
import { listedShort } from '../report/say'
import { counted, quoted, quotedUpTo } from '../say'
import { readWorkName, versionName } from '../tools/works'
import { heardIn, type Lesson, type LessonCounts, type Scope } from './lessons'
import { type HeardKind, whereItIs } from './spoken-of'
import { type IsHere } from './whose'

/** How many lessons are named at once, before the rest are counted in a tail. */
export const MOST_SAID = 6

/** How many places are named at which they said yes to one thing in reels. */
const MOST_PLACES = 2

/** How many are named of what they no longer call wrong, and how much of their words each has. */
const MOST_SETTLED = 3
const SETTLED_LETTERS = 48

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

/** What takes something off once they say that it is fine by now: what a call has in "of", and what in "fine". */
export interface NowFine {
  readonly of: string
  readonly fine: string
  /** Whom the report on that version says it of besides, where they named nobody: the call says no to that as well. */
  readonly also?: readonly string[]
}

/** That behind a call, in as few words as it takes. */
export const alsoSaid = ({ also = [] }: Pick<NowFine, 'also'>): string =>
  also.length === 0 ? '' : `, which is a no to its report on ${listed(also.map(quoted))} as well`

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

/** The first of some things, and how many others there are. */
const firstOf = (all: readonly string[], most: number): string =>
  listed([...all.slice(0, most), ...(all.length > most ? [`${all.length - most} more`] : [])])

/** In what they said it last, where it is told by its code: that alone does not say it, nor where it was. */
function lastIn({ isAsked, lately, code, places = [] }: Lesson, letters = MOST_LETTERS): string {
  if (!isAsked) return lately === undefined ? '' : ` as ${quotedUpTo(lately, letters)}`
  const at = places.map((each) => placeAt(each, code))
  return ` in a reel${at.length === 0 ? '' : `, at ${firstOf(at, MOST_PLACES)}`}`
}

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

/**
 * Where it holds, or nothing where one message was on several whole pieces: then
 * none of them is the place. Of one that is no lesson for any other it is told
 * which one it is of.
 */
const placed = ({ scope, works, kind, isOfOne }: Lesson): string => {
  if (scope.of === 'work' && works.length > 1) return ''
  const alone = scope.of === 'work' ? ' alone' : `, in ${works[0]} alone`
  return ` ${whereOf(scope, kind)}${isOfOne ? alone : ''}`
}

/** Where the other versions of what it was last said of are, once that folder was named. */
const thereIn = (lesson: Lesson): string => (heardIn(lesson).at(-1)?.isElsewhere ? ' there' : '')

/**
 * That a later version was heard and it was not said of that one, which is
 * silence and no more. `there` is what stands for another folder, where that was
 * named before, and `gone` behind the version itself.
 */
const unsaid = (lesson: Lesson, there?: string, gone = ''): string => {
  const { unsaidOf } = lesson
  if (unsaidOf === undefined) return ''
  const last = heardIn(lesson).at(-1)
  const where = last?.isElsewhere ? (there ?? whereItIs(last)) : ''
  // Its number can have been given again, once it was thrown away.
  return `, not said again of ${unsaidOf === last?.of ? 'a later render' : `${unsaidOf}${gone}`}${where}`
}

/** That an earlier version had it right, by what they said of that one since. */
const wasFine = (lesson: Lesson): string =>
  lesson.fineIn === undefined ? '' : `, in ${lesson.fineIn}${thereIn(lesson)} they called it fine`

/**
 * How a lesson goes, said at the end of every sentence about one: the call that
 * takes it off, which is theirs to make and nobody else's. Without `now` nothing
 * of the title is here, and it is said of the version that they heard.
 */
function offWith(lesson: Lesson, isHere: IsHere, now?: NowFine): string {
  const { words, code, kind = 'piece' } = lesson
  const heard = heardIn(lesson)
  const newest = heard.filter((its) => isHere(its.of, its)).at(-1)
  const { of: last } = newest ?? heard.at(-1) ?? { of: '' }
  const { of, fine: what } = now ?? {
    // What was said of several is taken off of none of them alone.
    of: heard.length > 1 ? wholeOf(last) : last,
    fine: words ?? code ?? '',
  }
  const call = `If they say it is fine now: keep_verdict {"of":${JSON.stringify(of)},"fine":[${JSON.stringify(what)}]}`
  if (now === undefined && newest === undefined) {
    // Of a piece whose report says it, a word that it is fine is on that report alone.
    const others = `The same in "fine" of another ${kind} can end it for all but this one.`
    return isHere(of)
      ? `What is called ${of} here is not the one they heard. ${call} in the folder of that one. ${others}`
      : `${of} is not in this folder. ${call} in the folder it is in. ${others}`
  }
  if (what.length <= MOST_LETTERS) return `${call}${now ? alsoSaid(now) : ''}.`
  // One that was thrown away tells them here still, and one in another folder does so there alone.
  const { of: its } = newest ?? heard.filter(({ isElsewhere }) => !isElsewhere).at(-1) ?? { of }
  const whole = of === its ? '' : ` ${its} in "of" and nothing else tells them whole.`
  return `It is taken off by its very words in "fine", with ${of} in "of".${whole}`
}

/**
 * What a lesson was last said of, where the call that takes it off is of another
 * version: with one of the same version it is in the call.
 */
function lastOf(now: NowFine | undefined, lesson: Lesson): string {
  const last = heardIn(lesson).at(-1)
  if (!now || !last || last.isElsewhere) return ''
  return wholeOf(last.of) === wholeOf(now.of) ? '' : ` of ${last.of}`
}

/** One lesson, as a person is told it who asks how their lessons stand. */
export function lessonLine(lesson: Lesson, isHere: IsHere = allAreHere, now?: NowFine): string {
  const often = oftenSaid(lesson) ?? oftenInOne(lesson)
  const last = `${lastOf(now, lesson)}${lastIn(lesson)}`
  const said = `${often}${last === '' || lesson.times < 2 ? last : `, last${last}`}`
  return `${saidOf(lesson)}${placed(lesson)}, ${said}${unsaid(lesson)}. ${offWith(lesson, isHere, now)}`
}

/** What a line on a lesson tells besides, where the next one is not made from the version that it was last said of. */
export interface NotFrom {
  /** What stands behind that version. */
  readonly aside?: string
  /** One that they had said it of before, and that the next one is made from. */
  readonly before?: string
  /** What stands behind the one that it was not said again of, wherever the next one is from. */
  readonly gone?: string
}

/** What stands in a line before the version that something was said of earlier. */
export const BEFORE = ', and before that of '

/** What a lesson was last said of and in which words, and whether it was said again after that. */
const lastSaid = (
  lesson: Lesson,
  letters?: number,
  { aside = '', before, gone }: NotFrom = {},
): string => {
  const { kind = 'piece' } = lesson
  const last = heardIn(lesson).at(-1)
  const of = `${last ? `${last.of}${whereItIs(last)}` : `a ${kind}`}${aside}`
  const at = lastIn(lesson, letters)
  // Where it was said is no part of what is said of the version.
  const its = aside === '' || at === '' ? `${of}${at}` : `${of},${at}`
  const earlier = before === undefined ? '' : `${BEFORE}${before}`
  return `last said of ${its}${earlier}${unsaid(lesson, ' there', gone)}${wasFine(lesson)}`
}

/** One lesson, as whoever makes a piece is told it. */
export const makerLine = (lesson: Lesson, letters?: number, beside?: NotFrom): string => {
  const often = oftenSaid(lesson)
  return `${saidOf(lesson, letters)}${placed(lesson)}, ${often ? `${often}, ` : ''}${lastSaid(lesson, letters, beside)}`
}

/** What is told of a piece that breaks a lesson, with what was found in it. */
export const brokenLine = (lesson: Lesson, found: string): string =>
  `they said ${saidOf(lesson)}${placed(lesson)}, ${lastSaid(lesson)}, and ${found}`

/** How each of some lessons is taken off, as far as anything of its title is here. */
export type HowOff = ReadonlyMap<Lesson, NowFine>

/** The lessons named up to `most`, with a tail that counts the rest. */
const named = (
  lessons: readonly Lesson[],
  isHere: IsHere,
  now: HowOff | undefined,
  most: number,
): string[] => {
  const said = lessons.slice(0, most).map((lesson) => lessonLine(lesson, isHere, now?.get(lesson)))
  const left = lessons.length - said.length
  return left > 0 ? [...said, `and ${left} more`] : said
}

/** What they no longer call wrong: in their newest words or by its code, with the version that tells it whole. */
const settledSaid = (lesson: Lesson): string => {
  const { words = lesson.lately, code = '', parts } = lesson
  const by = parts.length > 0 ? `${code} of ${listedShort(parts)}` : code
  const last = heardIn(lesson).at(-1)
  const what = words === undefined ? by : quotedUpTo(words, SETTLED_LETTERS)
  return last ? `${what} (${last.of}${whereItIs(last)})` : what
}

/** What is told besides the lessons that hold. */
export interface Standing extends LessonCounts {
  /** What has stopped coming back, the newest first. */
  readonly settled?: readonly Lesson[]
}

/** How much they no longer call wrong, and what of it they had said last. */
function settledLine({ stopped, settled = [] }: Standing): string {
  const all = `${counted(stopped, 'matter')} they spoke of again and no longer call wrong`
  return settled.length === 0
    ? `${all}.`
    : `${all}: ${firstOf(settled.map(settledSaid), MOST_SETTLED)}.`
}

/** The lines on how the lessons stand, for what `keep_verdict` answers to a call of nothing. */
export function lessonStanding(
  lessons: readonly Lesson[],
  counts: Standing,
  isHere: IsHere = allAreHere,
  now?: HowOff,
  most = MOST_SAID,
): string[] {
  const { stopped, unspoken } = counts
  const head =
    lessons.length === 0
      ? []
      : [`${counted(lessons.length, 'lesson')} from what they said and stand by:`]
  const after = [
    stopped === 0 ? undefined : settledLine(counts),
    unspoken === 0 ? undefined : `${counted(unspoken, 'lesson')} with no later word at all.`,
  ].filter((line) => line !== undefined)
  return [...head, ...named(lessons, isHere, now, most), ...after]
}
