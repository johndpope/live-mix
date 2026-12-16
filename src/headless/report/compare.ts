// What is different between two sounds, from their reports alone. A piece is
// always brought to the loudness that was asked, so one part that was turned
// up moves all the others down. That is told once and not for each of them:
// a part has moved when it moved against the others.

import { quoted } from '../say'
import { listedShort, rounded, signed } from './say'
import {
  BALANCE_BANDS,
  type PieceReport,
  type Problem,
  type Report,
  type WholeReport,
} from './types'
import { NO_MIDDLE } from './whole'

/** Two loudnesses an ear can tell apart, and two levels of a part or a section beside the others, in dB. */
const LOUDER = 0.2
const MOVED = 0.5
/** What colours a sound: in one of its bands, in its peaks, and in its range and its width. */
const COLOURED = 1.5
const PEAKS = 0.5
const OPENED = 1
/** In a piece that is told after what its parts did, and only where it is much more than that. */
const IN_A_PIECE = 3
/** Values this near to each other count as one. */
const TOGETHER = 0.25

/** What is different in `after`, in words, what matters most first. Nothing when they measure the same. */
export function compareReports(before: Report, after: Report): string[] {
  const louder = change(loudnessIn(before), loudnessIn(after))
  const both = before.piece && after.piece
  return [
    ...told(Math.abs(louder) >= LOUDER, `the whole ${signed(louder)} dB`),
    ...(before.piece && after.piece ? partsApart(before.piece, after.piece, louder) : []),
    ...(before.piece && after.piece ? sectionsApart(before.piece, after.piece, louder) : []),
    ...figuresApart(before, after, louder, both ? IN_A_PIECE : 1),
    ...problemsApart(before, after),
  ]
}

const told = (holds: boolean, said: string): string[] => (holds ? [said] : [])

const loudnessIn = ({ whole }: Report): number | null => whole.loudness ?? whole.loudest

const change = (from: number | null, to: number | null): number =>
  from === null || to === null ? 0 : to - from

// --- The whole ----------------------------------------------------------------------

/** What is different in the figures of the whole, where it is more than `times` what is heard at all. */
function figuresApart(
  { whole: was }: Report,
  { whole: is }: Report,
  louder: number,
  times: number,
): string[] {
  const seconds = is.seconds - was.seconds
  const peak = change(was.peak, is.peak) - louder
  const range = change(was.range, is.range)
  const bands = is.balance.flatMap((each, band) => {
    const by = change(was.balance[band], each)
    return told(Math.abs(by) >= COLOURED * times, `${BALANCE_BANDS[band][0]} ${signed(by)}`)
  })
  return [
    ...told(
      Math.abs(seconds) >= 0.05,
      `${rounded(Math.abs(seconds))} s ${seconds > 0 ? 'longer' : 'shorter'}`,
    ),
    ...told(bands.length > 0, `in its balance ${listedShort(bands, 7)} dB`),
    ...told(Math.abs(peak) >= PEAKS * times, `its peaks ${signed(peak)} dB over its loudness`),
    ...told(Math.abs(range) >= OPENED * times, `its range ${signed(range)} LU`),
    ...sidesApart(was, is, times),
  ]
}

/** How strong the sides are beside the middle, or that one of the two came or went. */
function sidesApart(was: WholeReport, is: WholeReport, times: number): string[] {
  // One that is silent has neither, and that is a problem which is told.
  if ([was, is].some(({ loudest }) => loudest === null)) return []
  const onlyIn = (one: WholeReport, other: WholeReport): string[] => [
    ...told(one.width !== null && other.width === null, 'sides'),
    ...told(one.width !== NO_MIDDLE && other.width === NO_MIDDLE, 'middle'),
  ]
  const apart = [
    ...onlyIn(was, is).map((what) => `its ${what} gone`),
    ...onlyIn(is, was).map((what) => `its ${what} new`),
  ]
  if (apart.length > 0) return apart
  const width = change(was.width, is.width)
  return told(Math.abs(width) >= OPENED * times, `its sides ${signed(width)} dB`)
}

// --- The parts ----------------------------------------------------------------------

function partsApart(was: PieceReport, is: PieceReport, louder: number): string[] {
  const before = new Map(was.parts.map((part) => [part.name, part]))
  const left = new Set(is.parts.map(({ name }) => name))
  const both = is.parts.flatMap((part) => {
    const old = before.get(part.name)
    return old ? [{ old, part, by: change(old.loudness, part.loudness) }] : []
  })
  // Those that nobody touched say how far the others were moved with them.
  const untouched = both.filter(
    ({ old, part }) =>
      old.level === part.level && old.role === part.role && old.sound === part.sound,
  )
  const all = usual((untouched.length > 0 ? untouched : both).map(({ by }) => by))
  const moved = both.filter(({ by }) => Math.abs(by - all) >= MOVED)
  const resounded = both.filter(({ old, part }) => old.sound !== part.sound)
  const named = (names: readonly string[]): string => listedShort(names.map(quoted), 6)
  const fresh = is.parts.flatMap(({ name }) => (before.has(name) ? [] : [name]))
  const gone = was.parts.flatMap(({ name }) => (left.has(name) ? [] : [name]))
  const by = moved.map((each) => `${quoted(each.part.name)} ${signed(each.by - all)} dB`)
  return [
    ...told(fresh.length > 0, `${named(fresh)} new`),
    ...told(gone.length > 0, `${named(gone)} gone`),
    ...told(
      resounded.length > 0,
      `another sound for ${named(resounded.map(({ part }) => part.name))}`,
    ),
    ...told(moved.length > 0, `${listedShort(by, 8)} against the rest`),
    ...told(
      moved.length > 0 && Math.abs(all - louder) >= MOVED,
      `the rest ${signed(all - louder)} dB against the whole`,
    ),
  ]
}

function sectionsApart(was: PieceReport, is: PieceReport, louder: number): string[] {
  const [before, after] = [was, is].map(({ sections }) => sections.map(({ name }) => name))
  if (before.join('\n') !== after.join('\n')) {
    return [`its form ${listedShort(after, 12)}, before ${listedShort(before, 12)}`]
  }
  const names = [...new Set(after)]
  const off = names.flatMap((name) => {
    const at = after.indexOf(name)
    const by = change(was.sections[at].loudness, is.sections[at].loudness) - louder
    return told(Math.abs(by) >= MOVED, `${name} ${signed(by)} dB`)
  })
  return told(off.length > 0, `section ${listedShort(off, 6)} against the whole`)
}

// --- The problems -------------------------------------------------------------------

function problemsApart(before: Report, after: Report): string[] {
  const [was, is] = [before, after].map(({ problems }) => problems.map(problemNamed))
  const answered = was.filter((each) => !is.includes(each))
  const fresh = is.filter((each) => !was.includes(each))
  return [
    ...told(answered.length > 0, `answered: ${listedShort(answered)}`),
    ...told(fresh.length > 0, `new: ${listedShort(fresh)}`),
  ]
}

/** A problem in a word or two: its code, and the part or the sections it is of. */
export const problemNamed = ({ code, parts = [], sections = [] }: Problem): string =>
  [code, ...(parts.length > 0 ? [quoted(parts[0])] : sections)].join(' ')

/** The change that most of them share: the one that has the most others beside it, and of several the smallest. */
function usual(changes: readonly number[]): number {
  const beside = (one: number): number =>
    changes.filter((other) => Math.abs(other - one) <= TOGETHER).length
  return changes.reduce((best, each) => {
    const more = beside(each) - beside(best)
    return more > 0 || (more === 0 && Math.abs(each) < Math.abs(best)) ? each : best
  }, changes[0] ?? 0)
}
