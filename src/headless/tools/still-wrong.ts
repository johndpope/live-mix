// What a person called wrong in one piece and stands by, in lines. Whoever makes
// the next version of it is told that, whoever looks at one that is there, and
// whoever asks what they said of it: on another day each of these can be another
// one than was told it before.

import {
  type HeardBlind,
  heardBlind,
  type InHand,
  lessonsFor,
  madeSince,
} from '../listening/for-piece'
import { heardIn, type Lesson, wrongIn } from '../listening/lessons'
import { BEFORE, makerLine, type NotFrom } from '../listening/say-lesson'
import { type HeardVersion } from '../listening/spoken-of'
import { digestIn, type Verdict, verdictsRead } from '../listening/verdicts'
import { sinceOnWay, wayTo } from '../listening/way'
import { areHere, type Here, hereIn, whose } from '../listening/whose'
import { placeAt } from '../report/moments'
import { counted } from '../say'
import { type OfTitle } from './heard'
import { type ToolHost } from './host'
import { inSeries, type KeptWork, nameOfTitle, readWorkName } from './works'

/** How many are told of what they said of this very piece. */
const MOST = 8
/** How many places are told of at which they heard something wrong in blind reels of it. */
const MOST_BLIND = 2
/** How much of their words on this very piece a line holds, in characters. */
export const LETTERS = 160

// --- Lists -----------------------------------------------------------------------------------------

/** How many more there are than were told. `what` is one of them, where that has to be said. */
export const tailOf = (more: number, what?: string): string[] => {
  const which = what === undefined ? '' : ` ${what}${more === 1 ? '' : 's'}`
  return more > 0 ? [`- and ${more} more${which}`] : []
}

/** Each line is told once: of two pieces in two other folders nothing in it says which of them it is of. */
export const listedUp = (lines: readonly string[], most: number, what?: string): string[] => {
  const all = [...new Set(lines)]
  return [...all.slice(0, most).map((line) => `- ${line}`), ...tailOf(all.length - most, what)]
}

export const under = (head: string, lines: readonly string[]): string[] =>
  lines.length > 0 ? [head, ...lines] : []

// --- What stands of one piece ---------------------------------------------------------------------

/** What stands of all that they said of the piece in hand. */
export interface StillWrong {
  readonly lessons: readonly Lesson[]
  readonly blind: readonly HeardBlind[]
}

/** What a line says of a version that is not on the way to the one that this starts from. */
const APART = ', which this one is not made from'

/**
 * The same in lines, with how many renders there were since. `from` is the
 * version that this one starts from, where there is one. None where nothing stands.
 */
export async function stillWrongLines(
  { lessons, blind }: StillWrong,
  inHand: InHand,
  here: Here,
  from?: string,
): Promise<string[]> {
  if (lessons.length + blind.length === 0) return []
  // A number is given again once its version was thrown away. What has it by now was made since.
  const isHere = await areHere(
    [
      ...lessons.flatMap((lesson) => [...heardIn(lesson).slice(-1), ...(lesson.before ?? [])]),
      ...blind,
    ],
    here,
  )
  const way = from === undefined ? undefined : await wayTo(from, here)
  /** How many renders there were since they heard one. Undefined where this one is not made from it. */
  const sinceOf = (its: HeardVersion): number | undefined => {
    const since = way ? sinceOnWay(its.of, way, inHand) : madeSince(its.of, inHand)
    return since === undefined || !isHere(its.of) || isHere(its.of, its) ? since : since + 1
  }
  /** A line on what was last said of a version, or else of one before that which this one is made from, with what was made since. */
  const lineOf = (
    last: HeardVersion,
    line: (beside: NotFrom) => string,
    before: readonly HeardVersion[] = [],
  ): string => {
    const isOnWay = (its: HeardVersion): boolean => sinceOf(its) !== undefined
    const its = isOnWay(last) ? last : [...before].reverse().find(isOnWay)
    const since = (its && sinceOf(its)) ?? 0
    const said = line(its === last ? {} : { aside: APART, before: its?.of })
    return `${said}${since > 0 ? `, ${counted(since, 'render')} since` : ''}`
  }
  return under('What they called wrong in this piece before:', [
    ...listedUp(
      lessons.map((lesson) =>
        lineOf(
          heardIn(lesson).at(-1) ?? { of: '' },
          (beside) => makerLine(lesson, LETTERS, beside),
          lesson.before,
        ),
      ),
      MOST,
    ),
    ...listedUp(
      blind.map((its) => lineOf(its, ({ aside }) => blindLine(its, aside))),
      MOST_BLIND,
      'such place',
    ),
  ])
}

/** Where they heard something wrong in a blind reel, and what the report says there. */
const blindLine = ({ of, truth: { at, code, what } }: HeardBlind, aside?: string): string =>
  `In a blind reel of ${of}${aside === undefined ? '' : `${aside},`} they heard something wrong at ${placeAt(at, code)}, where the report says ${what === 'clean' ? 'nothing' : (code ?? 'something')}`

/**
 * The name of the piece, where the lines on what stands lead to more than one
 * version of it: by itself that leads to all of them. `version` is one that is
 * here.
 */
export function nameOfAll(
  { lessons, blind }: StillWrong,
  lines: readonly string[],
  version?: string,
): string | undefined {
  const heard = [...lessons.flatMap(heardIn), ...blind].map(({ of }) => of)
  const isOfMore = new Set(heard).size > 1 || lines.some((line) => line.includes(BEFORE))
  return isOfMore ? readWorkName(version ?? heard[0]).name : undefined
}

/** What is told beside what they called wrong, and what that is. */
interface Beside {
  /** Whether any of it is in their words, where what was measured stands beside it. */
  readonly isInWords?: boolean
  /** Whether any of it is their yes to a blind reel, which has no words. */
  readonly isBlind: boolean
  /** The name of the piece, where this was said of several of its versions. */
  readonly name?: string
  /** Whether all that they said follows, so that nobody has to ask for it. */
  readonly isAllTold?: boolean
}

/**
 * How what they called wrong is to be taken, with what a mark on a line means only
 * where one has it.
 */
export function howToTake(
  wrong: readonly string[],
  { isInWords, isBlind, name, isAllTold }: Beside,
): string[] {
  if (wrong.length === 0) return []
  const has = (mark: string): boolean => wrong.some((line) => line.includes(mark))
  const said = [
    ...(isInWords
      ? ['Nothing here measures what has no figure beside it, so act on their words.']
      : []),
    ...(isBlind ? ['In a blind reel nobody asks what it is that they hear: ask them.'] : []),
    ...(has(', not said again of ')
      ? ['Not said again means they were silent on it, and not that it is mended.']
      : []),
    ...(has(APART)
      ? ['What was changed after a version that this one is not made from is not in it.']
      : []),
    ...(wrong.some((line) => /, \d+ renders? since$/.test(line))
      ? [
          'A render since may not have it any more: look at what is different there before you change anything for it.',
        ]
      : []),
    'Only their own word takes one off.',
    ...(isAllTold
      ? []
      : [
          `keep_verdict with a name in "of"${name === undefined ? '' : `, such as "${name}",`} tells all they said of it${
            has(' in another folder') ? ', where that is in this folder' : ''
          }.`,
        ]),
  ]
  return [said.join(' ')]
}

// --- Of a version that is there -------------------------------------------------------------------

/** How somebody comes upon what stands of a piece. */
interface Asked {
  /** By its title alone. Then nothing is said of what the next one is made from, and what they called fine in any of them is fine. */
  readonly isTitle?: boolean
  /** That version, where its report stands below, which tells what was said of it. */
  readonly reported?: KeptWork
}

/** The piece that a version is of, as whoever makes the next one from that has it in hand. */
const inHandOf = async (
  { name, title }: OfTitle,
  here: Here,
  { isTitle }: Asked,
): Promise<InHand> => ({
  own: new Set([name, nameOfTitle(title, 'piece')].map((each) => inSeries(each).series)),
  ...{ ...(!isTitle && { from: inSeries(name) }), elsewhere: new Set(), roles: [] },
  made: (await here.made()) ?? [],
})

/** Whether the last line of the report on a version tells a lesson. What came with the answers to a reel of it is not in that. */
export function isInReport(lesson: Lesson, reported: KeptWork): boolean {
  const { of, digest = digestIn(reported) } = heardIn(lesson).at(-1) ?? { of: '' }
  return !lesson.isInReel && of === reported.name && digest === digestIn(reported)
}

/**
 * What stands of the piece that a version is of, as whoever makes the next one
 * from that is told it. `all` is all that they ever said, and a version whose
 * report is told below does not have what stands there told twice. Nothing of what
 * is no piece.
 */
async function stillWrongOf(
  work: OfTitle,
  all: readonly Verdict[],
  here: Here,
  asked: Asked,
): Promise<string[]> {
  if (work.kind !== 'piece' || all.length === 0) return []
  const { reported } = asked
  const verdicts = await whose(all, here, work.name)
  const inHand = await inHandOf(work, here, asked)
  const own = wrongIn(inHand.own, verdicts, inHand.from)
  const lessons = lessonsFor({ own, elsewhere: [], others: [] }, inHand).own.filter(
    (lesson) => !reported || !isInReport(lesson, reported),
  )
  const its: StillWrong = { lessons, blind: heardBlind(verdicts, inHand) }
  const lines = await stillWrongLines(its, inHand, here, asked.isTitle ? undefined : work.name)
  const isBlind = its.blind.length > 0
  const beside: Beside = reported
    ? { isInWords: lessons.length > 0, isBlind, name: nameOfAll(its, lines, work.name) }
    : { isBlind, isAllTold: true }
  return [...lines, ...howToTake(lines, beside)]
}

/** The same for whoever asks for all that they said of it, which is told behind that. */
export const stillWrongBefore = (
  work: OfTitle,
  all: readonly Verdict[],
  here: Here,
  isTitle: boolean,
): Promise<string[]> => stillWrongOf(work, all, here, { isTitle })

/** The same for whoever looks at that version, above its report. */
export const stillWrongAbove = async (
  work: KeptWork,
  { records, works }: Pick<ToolHost, 'records' | 'works'>,
): Promise<string[]> =>
  stillWrongOf(work, (await verdictsRead({ records })).its, hereIn(works), { reported: work })

/** How the report on a version ends that nobody has heard yet and in which it finds nothing to put right. */
const ASKS = 'Ask the person to listen before you change more.'

/** The report on a version that was only looked at. Nobody is sent to listen again to what they called wrong before. */
export const endedAfter = (above: readonly string[], report: string): string =>
  above.length > 0 && report.endsWith(ASKS)
    ? `${report.slice(0, -ASKS.length)}See that what they called wrong before is mended, then ask the person to listen.`
    : report
