// What is different between two sounds, from their reports alone. A piece is
// always brought to the loudness that was asked, so one part that was turned
// up moves all the others down. That is told once and not for each of them:
// a part has moved when it moved against the others.

import { counted, quoted } from '../say'
import { figureRemarks } from './profile'
import { listedShort, rounded, signed } from './say'
import {
  BALANCE_BANDS,
  type PartReport,
  type PieceReport,
  type Problem,
  type Remark,
  type Report,
} from './types'

/** Two loudnesses an ear can tell apart, and two levels of a part or a section beside the others, in dB. */
const LOUDER = 0.2
const MOVED = 0.5
/** What colours a sound: in one of its bands, in its peaks, and in its range and its width. */
const COLOURED = 1.5
const PEAKS = 0.5
const OPENED = 1
/** Each part that moves colours a piece, so of its bands only these many are named, those that moved most. */
const BANDS_OF_A_PIECE = 2
/** Values this near to each other count as one. */
const TOGETHER = 0.25

/** Whether one of them was changed into the other, or is another sound that it is set beside. */
export type Compared = 'since' | 'beside'

/** What is said of each kind of thing that only the first of them has, and only the second. */
interface Words {
  /** What stands before a figure of the first. */
  readonly there: string
  readonly unheld: string
  readonly parts: Pair
  readonly problems: Pair
  readonly outside: Pair
  readonly remarks: Pair
}

type Pair = readonly [first: string, second: string]

const WORDS: Readonly<Record<Compared, Words>> = {
  since: {
    there: 'before',
    unheld: 'no longer held down',
    parts: ['gone', 'new'],
    problems: ['answered', 'new'],
    outside: ['no longer outside', 'outside now'],
    remarks: ['no longer worth a look', 'worth a look now'],
  },
  beside: {
    there: 'there',
    unheld: 'not held down',
    parts: ['there alone', 'here alone'],
    problems: ['a problem there alone', 'a problem here alone'],
    outside: ['outside there alone', 'outside here alone'],
    remarks: ['worth a look there alone', 'worth a look here alone'],
  },
}

/**
 * What is different in `after`, in words, what matters most first. Nothing when
 * they measure the same. `how` is 'since' where it was made from `before`, and
 * 'beside' where that is another sound.
 */
export function compareReports(before: Report, after: Report, how: Compared = 'since'): string[] {
  const words = WORDS[how]
  const louder = change(loudnessIn(before), loudnessIn(after))
  const problems = [before, after].map((report) => report.problems.map(problemNamed))
  return [
    ...told(Math.abs(louder) >= LOUDER, `the whole ${signed(louder)} dB`),
    ...(before.piece && after.piece ? partsApart(before.piece, after.piece, louder, words) : []),
    ...(before.piece && after.piece ? sectionsApart(before.piece, after.piece, louder, words) : []),
    ...figuresApart(before, after, louder, words),
    ...inOneAlone(problems, words.problems),
    ...remarksApart(before, after, words),
  ]
}

const told = (holds: boolean, said: string): string[] => (holds ? [said] : [])

const loudnessIn = ({ whole }: Report): number | null => whole.loudness ?? whole.loudest

const change = (from: number | null, to: number | null): number =>
  from === null || to === null ? 0 : to - from

// --- The whole ----------------------------------------------------------------------

/** What is different in the figures of the whole. */
function figuresApart(before: Report, after: Report, louder: number, words: Words): string[] {
  const [was, is] = [before.whole, after.whole]
  const seconds = is.seconds - was.seconds
  const peak = change(was.peak, is.peak) - louder
  const range = change(was.range, is.range)
  const width = change(was.width, is.width)
  return [
    ...told(
      Math.abs(seconds) >= 0.05,
      `${rounded(Math.abs(seconds))} s ${seconds > 0 ? 'longer' : 'shorter'}`,
    ),
    ...balanceApart(before, after),
    ...told(Math.abs(peak) >= PEAKS, `its peaks ${signed(peak)} dB over its loudness`),
    ...(before.piece && after.piece ? heldApart(before.piece, after.piece, words) : []),
    ...told(Math.abs(range) >= OPENED, `its range ${signed(range)} LU`),
    ...told(Math.abs(width) >= OPENED, `its sides ${signed(width)} dB`),
  ]
}

/** The bands that are stronger or weaker, the lowest first: in a piece those that moved most. */
function balanceApart(before: Report, after: Report): string[] {
  const moved = after.whole.balance.flatMap((each, band) => {
    const by = change(before.whole.balance[band], each)
    return Math.abs(by) >= COLOURED ? [{ band, by }] : []
  })
  const most = before.piece && after.piece ? BANDS_OF_A_PIECE : moved.length
  const named = [...moved]
    .sort((a, b) => Math.abs(b.by) - Math.abs(a.by))
    .slice(0, most)
    .sort((a, b) => a.band - b.band)
    .map(({ band, by }) => `${BALANCE_BANDS[band][0]} ${signed(by)}`)
  const more = moved.length - named.length
  return told(
    moved.length > 0,
    `in its balance ${listedShort(named, 7)} dB${more > 0 ? `, and in ${counted(more, 'more band')}` : ''}`,
  )
}

/** How far the last limiter holds its peaks down, which its loudness and its peak do not tell. */
const heldApart = (
  { limited: was }: PieceReport,
  { limited: is }: PieceReport,
  { there, unheld }: Words,
): string[] =>
  told(
    Math.abs(is - was) >= PEAKS,
    is > 0
      ? `its peaks held down ${is.toFixed(1)} dB, ${there} ${was.toFixed(1)}`
      : `its peaks ${unheld}, ${there} ${was.toFixed(1)} dB`,
  )

// --- The parts ----------------------------------------------------------------------

function partsApart(
  was: PieceReport,
  is: PieceReport,
  louder: number,
  { parts: [first, second] }: Words,
): string[] {
  const before = new Map(was.parts.map((part) => [part.name, part]))
  const left = new Set(is.parts.map(({ name }) => name))
  const both = is.parts.flatMap((part) => {
    const old = before.get(part.name)
    return old ? [{ old, part, by: change(old.loudness, part.loudness) }] : []
  })
  const resounded = both.filter(({ old, part }) => old.sound !== part.sound)
  const reset = both.filter(({ old, part }) => old.sound === part.sound && isReset(old, part))
  // In another form each of them plays more of it or less.
  const rewritten = isSameForm(was, is)
    ? both.filter(({ old, part }) => played(old) !== played(part))
    : []
  // Those that nobody touched say how far the others were moved with them.
  const untouched = both.filter(
    (each) =>
      each.old.level === each.part.level &&
      each.old.role === each.part.role &&
      ![resounded, reset, rewritten].some((changed) => changed.includes(each)),
  )
  const all = usual((untouched.length > 0 ? untouched : both).map(({ by }) => by))
  const moved = both.filter(({ by }) => Math.abs(by - all) >= MOVED)
  const named = (names: readonly string[]): string => listedShort(names.map(quoted), 6)
  const namesOf = (some: typeof both): string => named(some.map(({ part }) => part.name))
  const fresh = is.parts.flatMap(({ name }) => (before.has(name) ? [] : [name]))
  const gone = was.parts.flatMap(({ name }) => (left.has(name) ? [] : [name]))
  const by = moved.map((each) => `${quoted(each.part.name)} ${signed(each.by - all)} dB`)
  return [
    ...told(fresh.length > 0, `${named(fresh)} ${second}`),
    ...told(gone.length > 0, `${named(gone)} ${first}`),
    ...told(resounded.length > 0, `another sound for ${namesOf(resounded)}`),
    ...told(reset.length > 0, `another preset for ${namesOf(reset)}`),
    ...told(
      rewritten.length > 0,
      `${namesOf(rewritten)} ${rewritten.length === 1 ? 'plays' : 'play'} something else`,
    ),
    ...told(moved.length > 0, `${listedShort(by, 8)} against the rest`),
    ...told(
      moved.length > 0 && Math.abs(all - louder) >= MOVED,
      `the rest ${signed(all - louder)} dB against the whole`,
    ),
  ]
}

/** Whether it plays another preset of its instrument. A report from before that was kept does not tell. */
const isReset = ({ preset: was }: PartReport, { preset: is }: PartReport): boolean =>
  was !== undefined && is !== undefined && was !== is

/** What is counted of all that a part plays. */
const played = ({ notes, bars, different, pieces, range, drums }: PartReport): string =>
  JSON.stringify([notes, bars, different, pieces, range, drums])

const formOf = ({ sections }: PieceReport): string[] => sections.map(({ name }) => name)

const isSameForm = (was: PieceReport, is: PieceReport): boolean =>
  formOf(was).join('\n') === formOf(is).join('\n')

function sectionsApart(
  was: PieceReport,
  is: PieceReport,
  louder: number,
  { there }: Words,
): string[] {
  const [before, after] = [formOf(was), formOf(is)]
  if (!isSameForm(was, is)) {
    return [`its form ${listedShort(after, 12)}, ${there} ${listedShort(before, 12)}`]
  }
  const names = [...new Set(after)]
  const off = names.flatMap((name) => {
    const at = after.indexOf(name)
    const by = change(was.sections[at].loudness, is.sections[at].loudness) - louder
    return told(Math.abs(by) >= MOVED, `${name} ${signed(by)} dB`)
  })
  return told(off.length > 0, `section ${listedShort(off, 6)} against the whole`)
}

// --- What is wrong and what is worth a look ------------------------------------------

/**
 * What is worth a look in one of them alone. Of two that are read beside the same
 * recordings, each figure that lies outside of those in one of them alone is
 * named, and so is no remark that says it of such a figure.
 */
function remarksApart(before: Report, after: Report, words: Words): string[] {
  const both = [before, after]
  const [was, is] = both.map(({ profile }) => profile?.title)
  const isBesideOne = was !== undefined && was === is
  const outside = both.map(({ profile }) =>
    isBesideOne && profile ? profile.outside.map(({ figure }) => figure) : [],
  )
  const remarks = both.map((report) =>
    report.remarks
      .filter(({ code }) => !(isBesideOne && figureRemarks.includes(code)))
      .map(problemNamed),
  )
  return [...inOneAlone(outside, words.outside), ...inOneAlone(remarks, words.remarks)]
}

/** Those that only the first of two has and those that only the second has, each under what is said of it. */
function inOneAlone(names: readonly (readonly string[])[], [first, second]: Pair): string[] {
  const [was, is] = names.map((all) => [...new Set(all)])
  const left = was.filter((each) => !is.includes(each))
  const came = is.filter((each) => !was.includes(each))
  return [
    ...told(left.length > 0, `${first}: ${listedShort(left)}`),
    ...told(came.length > 0, `${second}: ${listedShort(came)}`),
  ]
}

/** A problem or a remark in a word or two: its code, and the part or the sections it is of. */
export function problemNamed(its: Problem | Remark): string {
  const { code, parts = [] } = its
  const sections = 'sections' in its ? (its.sections ?? []) : []
  return [code, ...(parts.length > 0 ? [quoted(parts[0])] : sections)].join(' ')
}

/** The change that most of them share: the one that has the most others beside it, and of several the smallest. */
function usual(changes: readonly number[]): number {
  const beside = (one: number): number =>
    changes.filter((other) => Math.abs(other - one) <= TOGETHER).length
  return changes.reduce((best, each) => {
    const more = beside(each) - beside(best)
    return more > 0 || (more === 0 && Math.abs(each) < Math.abs(best)) ? each : best
  }, changes[0] ?? 0)
}
