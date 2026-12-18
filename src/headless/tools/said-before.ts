// What a person said before, as whoever makes a piece is told it: what the
// piece does again that they called wrong, what they said of this very piece and
// of others, and what they liked. It is told while the piece is read, before
// anybody listens, and it never stops the piece being made.

import { issueLine } from '../issues'
import { type InHand, lessonsFor, likedFor, madeSince } from '../listening/for-piece'
import { type Lesson, lessonsOf, wrongIn } from '../listening/lessons'
import { makerLine } from '../listening/say-lesson'
import { type Liked, verdictsRead } from '../listening/verdicts'
import { type Piece } from '../piece'
import { holdsBroken, isHeld } from '../piece/holds'
import { counted, quoted, quotedUpTo } from '../say'
import { type ToolHost } from './host'
import { inSeries, nameOfTitle } from './works'

/** How many are told of what they said of this very piece, and how many of what they said of others. */
const MOST_OWN = 8
const MOST_OTHERS = 5
/** How many are told of what they liked, in this piece and in others. */
const MOST_LIKED_OWN = 6
const MOST_LIKED = 3
/** How much of their words on this very piece a line holds, in characters. Those on others are cut shorter. */
const LETTERS = 160
const LETTERS_LIKED = 100

const toldUnder = (head: string, all: readonly string[], most: number): string[] => [
  ...(all.length > 0 ? [head] : []),
  ...all.slice(0, most).map((line) => `- ${line}`),
  ...(all.length > most ? [`- and ${all.length - most} more`] : []),
]

const likedLine = ({ of, sound, as, words }: Liked): string => {
  const what = sound === undefined || as === undefined ? of : `${quoted(sound)}, as ${as}, in ${of}`
  return `${what}${words === undefined ? '' : `: ${quotedUpTo(words, LETTERS_LIKED)}`}`
}

/** Whether a lesson has all in it that another one is of: the same matter, in the same versions. */
const isIn = ({ matter, versions }: Lesson, lesson: Lesson): boolean =>
  matter === lesson.matter && versions.every((version) => lesson.versions.includes(version))

/** All of it in lines, with what cannot be read of it before all else, and none where they said nothing yet. */
export async function saidBefore(
  piece: Piece,
  host: Pick<ToolHost, 'records' | 'works'>,
): Promise<string[]> {
  const { its: verdicts, unread } = await verdictsRead(host)
  if (verdicts.length === 0) return [...unread]
  const inHand: InHand = {
    name: nameOfTitle(piece.title, 'piece'),
    roles: piece.parts.map(({ role }) => role),
    // A folder that cannot be read says so where something is kept in it.
    made: await host.works.all().catch(() => []),
  }
  const lessons = lessonsOf(verdicts)
  const own = wrongIn(inSeries(inHand.name).series, verdicts)
  // What they said of this very piece stands by itself, whatever they said of others since. A lesson
  // that is of nothing else is that same one.
  const ofThis = own.filter(isHeld)
  const ofOthers = lessons.filter(isHeld).filter((its) => !ofThis.some((one) => isIn(its, one)))
  const broken = holdsBroken(piece, [...ofThis, ...ofOthers]).map(issueLine)
  // One that can be measured is told where the piece breaks it, and has been kept where it does not.
  const isLeft = (its: Lesson): boolean => !isHeld(its)
  const said = lessonsFor({ own: own.filter(isLeft), others: lessons.filter(isLeft) }, inHand)
  const ownLine = (lesson: Lesson): string => {
    const since = madeSince(lesson.versions.at(-1) ?? '', inHand)
    const made = since > 0 ? `, ${counted(since, 'render')} since` : ''
    return `${makerLine(lesson, LETTERS)}${made}`
  }
  const liked = likedFor(verdicts, inHand)
  const wrong = [
    ...toldUnder('This piece does again what they called wrong:', broken, broken.length),
    ...toldUnder('What they called wrong in this piece before:', said.own.map(ownLine), MOST_OWN),
    ...toldUnder(
      'What they called wrong in others, the nearest to this one first:',
      said.others.map((lesson) => makerLine(lesson)),
      MOST_OTHERS,
    ),
  ]
  return [
    ...unread,
    ...wrong,
    ...toldUnder(
      'What they liked in this piece, to be kept:',
      liked.own.map(likedLine),
      MOST_LIKED_OWN,
    ),
    ...toldUnder('What they liked in others:', liked.others.map(likedLine), MOST_LIKED),
    ...howToTake(wrong),
  ]
}

/** How what they called wrong is to be taken, with what a mark on a line means only where one has it. */
function howToTake(wrong: readonly string[]): string[] {
  if (wrong.length === 0) return []
  const has = (mark: string): boolean => wrong.some((line) => line.includes(mark))
  const said = [
    'Nothing here measures what has no figure beside it, so act on their words.',
    ...(has(', not said again of ')
      ? ['Not said again means they were silent on it, and not that it is mended.']
      : []),
    ...(wrong.some((line) => /, \d+ renders? since$/.test(line))
      ? ['A render since may have answered it already: look at what was changed for it first.']
      : []),
    'Only their own word takes one off. keep_verdict with a name in "of" tells all they said of it.',
  ]
  return [said.join(' ')]
}
