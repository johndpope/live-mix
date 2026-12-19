// What `keep_verdict` answers to {}: what has come of all that a person said so
// far. It is told to them alone, so it has their own words, cut short where they
// are long.

import { whereItIs } from '../listening/spoken-of'
import { together } from '../listening/together'
import { type Complaint, type Liked, type Tally } from '../listening/verdicts'
import { listed } from '../names'
import { type Answers, REMARKS } from '../report'
import { BESIDE } from '../report/profile'
import { listedShort } from '../report/say'
import { isSeldom } from '../report/score'
import { counted, quoted, quotedUpTo } from '../say'
import { type LeftToAsk } from './left-to-ask'

/** How long all of it can be, in characters: about a page. What they liked has the room that the rest leaves of it. */
const LONGEST = 4000

/** How many codes have a line each, and how many are named one after the other. */
const MOST_CODES = 8
const MOST_NAMED = 8
/** How many are told of what nothing looks for, of what they liked where there is room and where there is none, and of the reels that wait. */
const MOST_COMPLAINTS = 6
const MOST_LIKED = 12
const LEAST_LIKED = 1
const MOST_DISLIKED = 3
const MOST_WAITING = 3
/** How many questions about the whole of something are named, where there is room: a person is asked no more at once. */
const MOST_ASKED = 3
/** How long what they liked can be there, in characters, and what has no answer yet with the versions to ask it of. */
const LONGEST_LIKED = 72
const LONGEST_ASKED = 200

/** What is said while there is nothing to count. */
const NOTHING_YET =
  'Nothing was answered yet. Let the person hear something that was made, and keep what they say of it: {"of":"harbour-at-six@2","said":"nice, but the claps come late","wrong":["timing: late claps"]}. make_reel cuts out the seconds to ask about.'

const most = <Its>(all: Iterable<Its>, count: (its: Its) => number): Its[] =>
  [...all].sort((a, b) => count(b) - count(a))

/** `timing in 2 versions, rooms in 1 and material in 1`, the most first. */
const inVersions = (counts: ReadonlyMap<string, number>): string =>
  listedShort(
    most(counts, ([, count]) => count).map(
      ([code, count], n) => `${code} in ${n === 0 ? counted(count, 'version') : count}`,
    ),
    MOST_NAMED,
  )

/** What there is to say of it all. */
interface Score extends Tally {
  /** How many matters that nothing looks for they called fine since. The complaints have none of them. */
  readonly fineSince?: number
  /** What the reports said that is left to ask. Of what was not looked for in this folder nothing is told. */
  readonly left?: readonly LeftToAsk[]
}

/**
 * All a person said so far: in counts, and in their words what has no code.
 * `turnedDown` are lines on what they never want again, and `lessons` how what
 * they said stands: both are theirs, so they come before what there is room for.
 * `unread` are the lines on what is in none of the counts, since it cannot be read.
 */
export function scoreText(
  tally: Score,
  turnedDown: readonly string[] = [],
  lessons: readonly string[] = [],
  unread: readonly string[] = [],
): string {
  const { codes, missed, unseen, liked, disliked, blind } = tally
  const before = [
    ...unread,
    ...spokenLine(tally),
    ...codeLines(codes),
    ...(missed.size > 0 ? [`They heard what the report did not say: ${inVersions(missed)}.`] : []),
    ...complaintLines(tally),
    ...unseenLine(unseen),
    ...turnedDown,
    ...lessons,
    ...dislikedLines(disliked),
  ]
  const after = [...blindLine(blind), ...waitingLine(tally), ...openLines(tally)]
  // The newest of what they liked is told in any case, and the questions have the room behind that.
  const asks = questionLines(tally, roomBeside(before, likedLines(liked, 0), after))
  const liking = likedLines(liked, roomBeside(before, after, asks))
  const lines = [...before, ...liking, ...after, ...asks]
  return lines.length > 0 ? lines.join('\n') : NOTHING_YET
}

/** How many characters these leave of a page. */
const roomBeside = (...all: readonly (readonly string[])[]): number =>
  LONGEST - lengthOf(all.flat())

const lengthOf = (lines: readonly string[]): number =>
  lines.reduce((sum, line) => sum + line.length + 1, 0)

/** Of how much they spoke. Two versions of one work are counted by themselves, and are no two works. */
function spokenLine({ versions, works, trials, undecided }: Tally): string[] {
  const spoke = [
    ...(versions > 0
      ? [
          `spoke of ${versions > works ? `${counted(versions, 'version')} of ` : ''}${counted(works, 'work')}`,
        ]
      : []),
    ...(trials > 0 ? [`chose in ${counted(trials, 'trial')}`] : []),
  ]
  const said = [
    ...(spoke.length > 0 ? [`They ${spoke.join(', and ')}.`] : []),
    ...(undecided > 0 ? [`In ${counted(undecided, 'trial')} they chose nothing yet.`] : []),
  ]
  return said.length > 0 ? [said.join(' ')] : []
}

/** How often each code was heard where a report said it, those with the most answers first. */
function codeLines(codes: Tally['codes']): string[] {
  const all = ({ heard, not }: Answers): number => heard + not
  const answered = most(codes, ([, answers]) => all(answers)).filter(
    ([, answers]) => all(answers) > 0,
  )
  if (answered.length === 0) return []
  const heard = answered.reduce((sum, [, answers]) => sum + answers.heard, 0)
  const said = answered.reduce((sum, [, answers]) => sum + all(answers), 0)
  const rest = answered
    .slice(MOST_CODES)
    .map(([code, answers]) => `${code} ${answers.heard} of ${all(answers)}`)
  return [
    `What the reports said was right ${heard} of ${counted(said, 'time')}. Each code counts once for each version:`,
    ...answered.slice(0, MOST_CODES).map(codeLine),
    ...(rest.length > 0
      ? [`- and how often the others were heard: ${listedShort(rest, MOST_NAMED)}`]
      : []),
  ]
}

function codeLine([code, answers]: readonly [string, Answers & { readonly open: number }]): string {
  const { heard, not, open } = answers
  const counts = [
    `heard ${counted(heard, 'time')}`,
    ...(not > 0 ? [`not heard ${counted(not, 'time')}`] : []),
    ...(open > 0 ? [`no answer ${counted(open, 'time')}`] : []),
  ]
  // A problem keeps its place, and so does what is part of the line on recordings.
  const isLast = Object.hasOwn(REMARKS, code) && isSeldom(answers)
  const where = [
    ...(isLast ? ['It is told after the other remarks now'] : []),
    ...(isLast && BESIDE.some((each) => each === code)
      ? ['Beside recordings it stays in the line on them, with this count']
      : []),
  ]
  return [`- ${code}: ${counts.join(', ')}`, ...where].join('. ')
}

/**
 * What nothing looks for, and how one of them is taken off again: by its very
 * words, which "of" alone tells whole, of the newest version, which is what they
 * hear now. Two works in two other folders can have one line, and that is told
 * once.
 */
function complaintLines({ complaints, fineSince = 0 }: Score): string[] {
  if (complaints.length === 0) return []
  const lineOf = (its: Complaint) => `- ${its.work}${whereItIs(its)}: ${quoted(its.words)}`
  const all = [...new Map(complaints.map((its) => [lineOf(its), its]))]
  const told = all.slice(0, MOST_COMPLAINTS)
  const more = all.length - told.length
  const there = told.some(([, { isElsewhere }]) => isElsewhere)
    ? ' One in another folder is taken off there.'
    : ''
  return [
    'What nothing looks for, in their words, the newest first:',
    ...told.map(([line]) => line),
    ...(more > 0 ? [`- and ${more} more`] : []),
    ...(fineSince > 0 ? [`${counted(fineSince, 'other')} they called fine since.`] : []),
    `One is taken off by its very words in "fine", with the newest version of that title in "of". The name in front of it in "of" alone tells them whole. One with no version here stays.${there}`,
  ]
}

function unseenLine(unseen: Tally['unseen']): string[] {
  if (unseen.size === 0) return []
  const highest = Math.max(...unseen.values())
  const first = [...unseen].flatMap(([code, count]) => (count === highest ? [code] : []))
  return [
    `Of what a report does not look at they spoke of ${inVersions(unseen)}: a look at ${listed(first, 'or')} would have caught most.`,
  ]
}

/** A line for each thing that they liked or did not, each line once. */
const linesOn = (all: readonly Liked[]): readonly string[] => [
  ...new Set(
    all.map((its) => {
      const { sound, as, words } = its
      const of = `${its.of}${whereItIs(its)}`
      const what =
        sound === undefined || as === undefined ? of : `${quoted(sound)}, as ${as}, in ${of}`
      return `- ${what}${words === undefined ? '' : `: ${quotedUpTo(words, LONGEST_LIKED)}`}`
    }),
  ),
]

/** The newest of what they liked, as many as there is room for in so many characters. */
function likedLines(liked: readonly Liked[], room: number): string[] {
  if (liked.length === 0) return []
  const each = linesOn(liked)
  const all = ['What they liked, the newest first:', ...each.slice(0, MOST_LIKED)]
  const lines = all.filter((_, n) => n <= LEAST_LIKED || lengthOf(all.slice(0, n + 1)) <= room)
  const more = each.length + 1 - lines.length
  return [...lines, ...(more > 0 ? [`- and ${more} more`] : [])]
}

/** What they did not like in trials. All of it is offered still, so it is none of what they turned down. */
function dislikedLines(disliked: readonly Liked[]): string[] {
  if (disliked.length === 0) return []
  const each = linesOn(disliked)
  const more = each.length - MOST_DISLIKED
  return [
    'What they did not like in trials, the newest first:',
    ...each.slice(0, MOST_DISLIKED),
    ...(more > 0 ? [`- and ${more} more`] : []),
  ]
}

/** How often they said yes to each kind of place, which tells an ear that hears a fault from one that says yes to all. */
function blindLine(blind: Tally['blind']): string[] {
  const kinds = [
    ['what was spoilt', blind.spoilt],
    ['what the report speaks of', blind.found],
    ['what was clean', blind.clean],
  ] as const
  const said = kinds.flatMap(([what, { heard, not }]) =>
    heard + not > 0 ? [`to ${what} ${counted(heard, 'time')} in ${heard + not}`] : [],
  )
  return said.length === 0 ? [] : [`In blind reels they said yes ${listed(said)}.`]
}

/** The blind reels that are not told yet, by nothing but their open places. */
function waitingLine({ waiting }: Tally): string[] {
  if (waiting.length === 0) return []
  const open = waiting.map(({ of, open }) => `${of} at ${listed(open.map(String))}`)
  return [
    `A blind reel counts once each of its places has an answer. Still open: ${listedShort(open, MOST_WAITING)}.`,
  ]
}

/**
 * What the reports said and they never spoke of, or else what they spoke of in some
 * versions alone: what a reel has a place for, and what it has none for.
 */
function openIn({ codes, left = [] }: Score): readonly (readonly LeftToAsk[])[] {
  const never = left.filter(({ code }) => {
    const { heard = 0, not = 0 } = codes.get(code) ?? {}
    return heard + not === 0
  })
  const asked = never.length > 0 ? never : left
  return [true, false].map((is) => asked.filter(({ isInPlace }) => isInPlace === is))
}

/** What has no answer yet, and how it gets one. */
function openLines(score: Score): string[] {
  const [inPlaces, ofAll] = openIn(score)
  return [
    ...(inPlaces.length > 0
      ? [`No answer yet to ${inNewest(inPlaces)}: make_reel cuts out the seconds to ask about.`]
      : []),
    ...(ofAll.length > 0
      ? [
          `No answer yet to ${inNewest(ofAll)}, which no place shows by itself. Ask it of the whole piece: a yes goes to "wrong", and a no to "fine".`,
        ]
      : []),
  ]
}

/** What to ask of the whole piece, each behind its code as `make_reel` has it, as far as there is room for so many characters. */
function questionLines(score: Score, room: number): readonly string[] {
  const [, ofAll] = openIn(score)
  return inMostVersions(ofAll)
    .flatMap(({ code, questions = [] }) => questions.map((each) => `${code}: ${each}`))
    .slice(0, MOST_ASKED)
    .filter((_, n, all) => lengthOf(all.slice(0, n + 1)) <= room)
}

const inMostVersions = (all: readonly LeftToAsk[]): readonly LeftToAsk[] =>
  most(all, ({ count }) => count)

/**
 * `low_thirds (5 versions) and dry in rain@8 and to narrow in snow@1`: each with
 * the newest version to ask it of. What is in most of them comes first, and what
 * there is no room for is counted.
 */
function inNewest(all: readonly LeftToAsk[]): string {
  const each = inMostVersions(all).map(({ code, of, count }, n) => ({
    of,
    said: count > 1 ? `${code} (${n === 0 ? counted(count, 'version') : count})` : code,
  }))
  const first = (n: number): string => {
    const named = together(each.slice(0, n), ({ of }) => [of])
    const those = named.map((its) => `${listed(its.map(({ said }) => said))} in ${its[0].of}`)
    const more = each.length > n ? [`${each.length - n} more`] : []
    return listed([...those, ...more].map((its, n) => (n === 0 ? its : `to ${its}`)))
  }
  let n = Math.min(each.length, MOST_NAMED)
  while (n > 1 && first(n).length > LONGEST_ASKED) n -= 1
  return first(n)
}
