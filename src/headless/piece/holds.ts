// What a piece is held to before anybody listens. A lesson a person's words
// leave is checked over the written piece, and what breaks one is told the way a
// mended reading is told: the piece is still made, and whoever made it hears
// first that it does again what they said was wrong. Only matters this package
// can measure are held; the rest are handed over as their own words. Every
// figure here is this package's own, with its unit and its musical reason, and
// comes from nobody's recordings.

import { type Issue } from '../issues'
import { type Lesson, lessonsIn, type Scope } from '../listening/lessons'
import { compared } from '../listening/standing'
import { brokenLine, wordsOfLessons } from '../listening/say-lesson'
import { type ToolHost } from '../tools/host'
import { roleNamed } from './roles'
import { timelineOf } from './clock'
import { type Piece } from './format'
import { perform, type PlayedPart } from './perform'
import { type Timeline } from './timeline'

/**
 * How near two sounds must be to be one phrase: a twentieth of a second, which
 * is under the shortest gap a listener hears as a break between notes.
 */
const JOINED_SEC = 0.05

/** How near two figures in seconds count as the same: seconds counted from beats do not land exactly. */
const HAIR_SEC = 1e-6

/**
 * How much of a bar a part sounds through at a stretch, at least, before it is
 * cut too short: nine tenths of one bar of the piece itself. A bar, because a
 * part that never sounds through a whole bar is heard as strokes and not as a
 * phrase, and one of this piece, so that the figure follows its own tempo and
 * metre. Nine tenths of it, because a player lifts a note before the next one,
 * so a phrase written to fill a bar sounds a hair under it. The figure is this
 * package's own and comes from nobody's recordings.
 */
const SHORT_OF_BAR = 0.9

/** How many parts a broken lesson names before the rest are counted. */
const NAMED = 3

/** How many lessons the hold answers for at once, so it cannot fill the list of what was mended. */
const MOST_HELD = 4

// --- What is measured -----------------------------------------------------------------------------

/** How long a bar of the piece lasts, in seconds, over the whole of it. */
function barSec(timeline: Timeline): number {
  const bars = timeline.places.reduce((sum, { section }) => sum + section.bars, 0)
  return bars > 0 ? timeline.seconds / bars : 0
}

/** The longest a part sounds without a break, in seconds. Notes that join are one stretch. */
function longestSec(its: PlayedPart): number {
  const spans = [...its.notes, ...its.held]
    .map(({ atSec, durSec }): readonly [number, number] => [atSec, atSec + durSec])
    .sort(([one], [other]) => one - other)
  let longest = 0
  let from: number | undefined
  let to = 0
  for (const [at, end] of spans) {
    if (from === undefined || at > to + JOINED_SEC) {
      longest = Math.max(longest, to - (from ?? to))
      from = at
      to = end
    } else to = Math.max(to, end)
  }
  return Math.max(longest, to - (from ?? to))
}

// --- The matters that can be held -----------------------------------------------------------------

/** What is found in one part that bears against a lesson, or nothing where it holds. */
type Found = (its: PlayedPart, timeline: Timeline) => string | undefined

/** A matter that can be measured over a written piece. */
interface Matter {
  /**
   * The words it answers to. A matter with no code of the report is the same
   * matter only where the words are the same, which is all this package can
   * tell: nothing here reads what words mean.
   */
  readonly words: readonly string[]
  readonly code?: string
  readonly found: Found
}

/** Whether a part sounds at all. A part that is silent is another complaint. */
const sounds = (its: PlayedPart): boolean => its.notes.length + its.held.length > 0

const isCutShort: Found = (its, timeline) => {
  if (!sounds(its)) return undefined
  const bar = barSec(timeline) * SHORT_OF_BAR
  const longest = longestSec(its)
  if (bar <= 0 || longest >= bar - HAIR_SEC) return undefined
  return `the longest ${its.part.name} sounds without a break is ${longest.toFixed(2)} s, under the ${bar.toFixed(2)} s that is nine tenths of a bar here`
}

/**
 * Every matter this package can hold a piece to. A matter that is not here
 * answers no issue: their words are handed over instead, for whoever makes the
 * piece to read.
 */
const MATTERS: readonly Matter[] = [
  {
    words: [
      'the phrases are cut too short',
      'the phrases are too short',
      'phrases cut too short',
      'cut too short',
      'too short',
      'chopped up',
    ],
    found: isCutShort,
  },
]

/** The matter of the table a lesson is of, where it is in it at all. */
const matterOf = ({ matter, code }: Lesson): Matter | undefined =>
  MATTERS.find(
    (its) =>
      (code !== undefined && its.code === code) ||
      its.words.some((words) => matter === `words ${compared(words)}`),
  )

// --- Where a lesson reaches ------------------------------------------------------------------------

/** Whether a lesson of this scope is on a part of the piece being made. */
function covers(scope: Scope, its: PlayedPart): boolean {
  switch (scope.of) {
    case 'part':
      return its.part.name === scope.part
    case 'role':
      return roleNamed(its.part.name) === scope.role || its.part.role === scope.role
    case 'piece':
      return true
    // A lesson said of a section or of one piece by name reaches no piece that
    // is being written: neither has a name here yet.
    case 'section':
    case 'work':
      return false
  }
}

// --- The hold ----------------------------------------------------------------------------------

/** What one lesson finds in a piece, as a line that names the parts it is broken in. */
function brokenIn(lesson: Lesson, played: readonly PlayedPart[], timeline: Timeline): Issue[] {
  const matter = matterOf(lesson)
  if (matter === undefined) return []
  const found = played
    .filter((its) => covers(lesson.scope, its))
    .flatMap((its) => {
      const said = matter.found(its, timeline)
      return said === undefined ? [] : [{ part: its.part.name, said }]
    })
  if (found.length === 0) return []
  const named = found.slice(0, NAMED)
  const left = found.length - named.length
  const says = [...named.map(({ said }) => said), ...(left > 0 ? [`and ${left} more`] : [])]
  return [
    {
      kind: 'mended',
      path: found.length === 1 ? `parts.${found[0].part}` : '',
      message: brokenLine(lesson, says.join('; ')),
    },
  ]
}

/** What the lessons that can be measured find in a piece. */
export function holdsBroken(
  piece: Piece | undefined,
  lessons: readonly Lesson[],
  most = MOST_HELD,
): Issue[] {
  // A document that did not compile has its own issues, and nothing to perform.
  if (piece === undefined) return []
  const held = lessons.filter((lesson) => matterOf(lesson) !== undefined)
  if (held.length === 0) return []
  const timeline = timelineOf(piece)
  const played = perform(piece, timeline)
  const broken = held.flatMap((lesson) => brokenIn(lesson, played, timeline))
  const named = broken.slice(0, most)
  const left = broken.length - named.length
  return left > 0
    ? [...named, { kind: 'mended', path: '', message: `and ${left} more they have said before` }]
    : named
}

/** The matters this package cannot measure, which are handed over as their own words. */
const asWords = (lessons: readonly Lesson[]): Issue[] => {
  const message = wordsOfLessons(lessons.filter((lesson) => matterOf(lesson) === undefined))
  return message === undefined ? [] : [{ kind: 'mended', path: '', message }]
}

/**
 * What a person's standing words make of this piece: what it does that they
 * said was wrong, and what they said that nothing here measures. Each is
 * `mended`, so nothing of it stops the piece being made.
 */
export async function heldBy(
  piece: Piece | undefined,
  host: Pick<ToolHost, 'records'>,
): Promise<Issue[]> {
  const lessons = await lessonsIn(host)
  return [...holdsBroken(piece, lessons), ...asWords(lessons)]
}
