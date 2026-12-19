// What a piece is held to before anybody listens. A lesson a person's words
// leave is checked over the written piece, and what breaks one is told the way a
// mended reading is told: the piece is still made, and whoever made it hears
// first that it does again what they said was wrong. Only matters this package
// can measure are held; the rest are told as their own words, beside this. Every
// figure here is this package's own, with its unit and its musical reason, and
// comes from nobody's recordings.

import { type Issue } from '../issues'
import { type Lesson, type Scope, scopeOfParts } from '../listening/lessons'
import { behindCode, itemsIn, namesIn } from '../listening/reading'
import { brokenLine } from '../listening/say-lesson'
import { compared } from '../listening/standing'
import { matterOfWords } from '../listening/tellings'
import { type UnseenCode } from '../report/unseen'
import { roleNamed } from './roles'
import { timelineOf } from './clock'
import { type Piece, type PiecePart } from './format'
import { perform, type PlayedPart } from './perform'
import { ringsIn } from './ringing'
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

/** How many lessons the hold answers for at once, so that it leaves room for what they said besides. */
const MOST_HELD = 4

// --- What is measured -----------------------------------------------------------------------------

/**
 * How long one bar of the piece lasts, in seconds: the shortest bar any section
 * has where it is placed. Read from the places and not from the whole, so that
 * a pickup played before the start, which lies outside every place, does not
 * stretch it; and the shortest of them, so that a piece whose tempo changes
 * holds every part to the bar that asks least of it.
 */
function barSec(timeline: Timeline): number {
  const bars = timeline.places.flatMap(({ section, startSec, endSec }) =>
    section.bars > 0 ? [(endSec - startSec) / section.bars] : [],
  )
  return bars.length > 0 ? Math.min(...bars) : 0
}

/** The longest a part sounds without a break, in seconds. Notes that join are one stretch, and a pedal joins them too. */
function longestSec(its: PlayedPart, timeline: Timeline): number {
  const keys = [...its.notes, ...its.held]
  const rings = ringsIn(its, keys, timeline)
  const spans = keys
    .map(({ atSec }, i): readonly [number, number] => [atSec, atSec + rings[i]])
    .sort(([one], [other]) => one - other)
  let from = spans[0]?.[0] ?? 0
  let to = from
  let longest = 0
  for (const [at, end] of spans) {
    if (at > to + JOINED_SEC) {
      from = at
      to = end
    } else to = Math.max(to, end)
    longest = Math.max(longest, to - from)
  }
  return longest
}

// --- The matters that can be held -----------------------------------------------------------------

/** What is found in one part that bears against a lesson, or nothing where it holds. */
type Found = (its: PlayedPart, timeline: Timeline) => string | undefined

/**
 * A matter that can be measured over a written piece. It answers to the words
 * it names and to nothing else: two matters nothing looks for are the same
 * matter only where the words are the same, which is all this package can tell,
 * since nothing here reads what words mean. They are the same with the code in
 * front of them that they fit: what is said of a phrase behind that of a room is
 * said of the room. Where a report comes to have a code for one of these, a matter
 * can be found by that code as well.
 */
interface Matter {
  readonly words: readonly string[]
  /**
   * What it is called behind that code alone. By themselves these can be meant of
   * something else: a piece that is over too soon is too short as well.
   */
  readonly behind: readonly string[]
  readonly fits: UnseenCode
  readonly found: Found
}

/** Whether a part sounds at all. A part that is silent is another complaint. */
const sounds = (its: PlayedPart): boolean => its.notes.length + its.held.length > 0

const isCutShort: Found = (its, timeline) => {
  if (!sounds(its)) return undefined
  const bar = barSec(timeline) * SHORT_OF_BAR
  const longest = longestSec(its, timeline)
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
      'chopped up',
    ],
    behind: ['too short'],
    fits: 'timing',
    found: isCutShort,
  },
]

/** What stands in front of a name and goes with it. */
const WITH_A_NAME = ['the', 'of', 'in', 'and']

/**
 * Some words without the names in them. "the phrases of the pad are cut too short"
 * says of the pad that the phrases are cut too short.
 */
function withoutNames(words: string, names: readonly string[]): string {
  const left: string[] = []
  for (const { text, name } of itemsIn(words, names)) {
    if (name === undefined) left.push(text)
    else while (WITH_A_NAME.includes((left.at(-1) ?? '').toLowerCase())) left.pop()
  }
  return left.join(' ')
}

/** The matter of the table that a lesson is of, where it is in it at all. `names` are those of whom it is said in it. */
function matterOf({ matter, words = '' }: Lesson, names: readonly string[]): Matter | undefined {
  const left = withoutNames(words, names)
  return MATTERS.find((its) => {
    const isCoded = matter.startsWith(matterOfWords(its.fits))
    // What they said behind another code in another piece is of that code, also where it had none here.
    if (!isCoded && matter !== matterOfWords(words)) return false
    // Of "the pad is cut too short" the "is" is left in front.
    const letters = (behindCode(left, its.fits) ?? compared(left)).replace(/^(?:is|are)/, '')
    return [...its.words, ...(isCoded ? its.behind : [])].some((each) => compared(each) === letters)
  })
}

// --- Where a lesson reaches ------------------------------------------------------------------------

/** Whether a lesson of this scope is on a part of the piece being made. */
function covers(scope: Scope, { name, role }: Pick<PiecePart, 'name' | 'role'>): boolean {
  switch (scope.of) {
    case 'parts':
      return scope.parts.includes(name)
    case 'role':
      return roleNamed(name) === scope.role || role === scope.role
    case 'piece':
      return true
    // A lesson said of a section or of one piece by name reaches no piece that
    // is being written: neither has a name here yet.
    case 'sections':
    case 'work':
      return false
  }
}

/** What a piece is measured for, and in which of its parts. */
interface Measured {
  readonly matter: Matter
  readonly scope: Scope
}

/**
 * What a piece can be held to of a lesson. Nothing where this package cannot
 * measure the matter, and where the piece has nobody that it is of. Such a lesson
 * is handed over as their own words instead, so that a matter this package can
 * measure is never quietly dropped for want of somewhere to measure it.
 */
function measuredIn(lesson: Lesson, { parts, form }: Piece): Measured | undefined {
  const { words = '', standing } = lesson
  const names = [...lesson.parts, ...parts.map(({ name }) => name)]
  const sections = form.map(({ name }) => name)
  const named = namesIn(words, sections, names).filter((name) => names.includes(name))
  const matter = matterOf(lesson, named)
  // Words with no code in front were kept as those of no part, and are of the one that they name all the same.
  const isOfThose = ['parts', 'role'].includes(lesson.scope.of) || named.length === 0
  const scope = isOfThose ? lesson.scope : scopeOfParts(named, standing)
  return matter && parts.some((its) => covers(scope, its)) ? { matter, scope } : undefined
}

/** Whether a piece is measured against a lesson. */
export const isHeld = (lesson: Lesson, piece: Piece): boolean =>
  measuredIn(lesson, piece) !== undefined

// --- The hold ----------------------------------------------------------------------------------

/** What one lesson finds in a piece, as a line that names the parts it is broken in. */
function brokenIn(
  lesson: Lesson,
  { matter, scope }: Measured,
  played: readonly PlayedPart[],
  timeline: Timeline,
): Issue[] {
  const found = played
    .filter(({ part }) => covers(scope, part))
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
      message: brokenLine({ ...lesson, scope }, says.join('; ')),
    },
  ]
}

/** What the lessons that can be measured find in a piece. */
export function holdsBroken(
  piece: Piece | null,
  lessons: readonly Lesson[],
  most = MOST_HELD,
): Issue[] {
  // A document that did not compile has its own issues, and nothing to perform.
  if (piece === null) return []
  const held = lessons.flatMap((lesson) => {
    const its = measuredIn(lesson, piece)
    return its ? [{ lesson, its }] : []
  })
  if (held.length === 0) return []
  const timeline = timelineOf(piece)
  const played = perform(piece, timeline)
  const broken = held.flatMap(({ lesson, its }) => brokenIn(lesson, its, played, timeline))
  const named = broken.slice(0, most)
  const left = broken.length - named.length
  return left > 0
    ? [...named, { kind: 'mended', path: '', message: `and ${left} more they have said before` }]
    : named
}
