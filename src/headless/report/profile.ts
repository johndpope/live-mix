// A report read beside recordings that a person chose, and not beside an even
// mix. It is laid over a report that is finished: nothing is measured again,
// and the report that is kept with what was made has none of it.

import { type JsonValue, sameJson } from '../../core/json'
import { quoted } from '../say'
import { HELD_HARD } from './heard'
import { heldSaid, LOPSIDED } from './remarks'
import { listedShort, rounded } from './say'
import {
  BALANCE_BANDS,
  type PieceReport,
  type Problem,
  type ProblemCode,
  type Remark,
  type RemarkCode,
  type Report,
  type WholeReport,
} from './types'

/**
 * What is kept of one recording: what it measures, and nothing that says which
 * one it is. A figure it does not have is null.
 */
export interface ProfileTrack {
  readonly loudness: number | null
  readonly range: number | null
  readonly width: number | null
  /** How far its peak lies over its loudness, in dB. The less that is, the denser it is. */
  readonly overLoudness: number | null
  /** Its bands beside an even mix that is as loud, as `WholeReport.balance` has them. */
  readonly balance: readonly (number | null)[]
  readonly seconds: number
}

/** Recordings of one kind of music, under what a person calls it. */
export interface Profile {
  readonly title: string
  readonly tracks: readonly ProfileTrack[]
}

/** A figure that lies past all of the recordings. */
export interface Past {
  readonly figure: string
  /**
   * How far it lies over the highest of them, or under the lowest, in dB or LU.
   * Null where all of them have some of it and this one has none.
   */
  readonly by: number | null
}

/** What a report is read beside, and where it lies beside that. */
export interface ProfileReport {
  /** What a person calls the recordings. */
  readonly title: string
  /** How many it is read beside. */
  readonly of: number
  /** How many they are with this one, where it is one of them itself. It is read beside the others then. */
  readonly oneOf?: number
  /** How far each of `BALANCE_BANDS` lies over or under their middle, in dB. */
  readonly balance: readonly (number | null)[]
  /** What lies past all of them by more than the room there is beside them, the furthest first. */
  readonly outside: readonly Past[]
  /** What lies past all of them by no more than that, which is near enough, the furthest first. */
  readonly near: readonly Past[]
  /** The figures that it has and none of them has, which are held against nothing. Absent where there is none. */
  readonly alone?: readonly string[]
  /** The figures that they have and nobody knows of it, as the loudness of a sound too short for one. Absent where there is none. */
  readonly unknown?: readonly string[]
  /**
   * How much less dense it comes to its last limiter than it has to be, in dB,
   * and how much of that the limiter can take. It has to be as dense as it is
   * now where that is near enough to them, and else as dense as the least dense
   * of them. Set only where it is more than the limiter can take.
   */
  readonly tooHigh?: { readonly by: number; readonly limiter: number }
  /** What is wrong with it and what is worth a look beside an even mix, where some of that is told otherwise beside these. */
  readonly besideEvenMix?: Pick<Report, 'problems' | 'remarks'>
}

/** Something that is held against the recordings. */
interface Figure {
  readonly name: string
  /** How far it may lie from one recording alone, in dB or LU. */
  readonly room: number
  readonly of: (track: ProfileTrack) => number | null
  /** Whether null says that there is none of it, and not that nobody knows. */
  readonly canLack?: boolean
}

export const LOUDNESS = 'loudness'
export const RANGE = 'range'
export const SIDES = 'sides'
const UPPER_MIDS = 'upper mids'
const HIGHS = 'highs'
const AIR = 'air'
/** How dense it is: the less, the denser. */
export const OVER_LOUDNESS = 'peaks over loudness'
const PEAKS: Figure = {
  ...{ name: OVER_LOUDNESS, room: 3 },
  of: ({ overLoudness }) => overLoudness,
}
/**
 * What is held against them. A band has as much room beside one recording as
 * beside an even mix, and the others about as much as pieces of one kind
 * differ. Of sixty that were made to see it, ten kinds of six, 45 lie outside
 * in one figure at most beside the five others of their kind. Beside the six
 * of another kind it is three figures or more in 472 of 540.
 */
const FIGURES: readonly Figure[] = [
  { name: LOUDNESS, room: 3, of: ({ loudness }) => loudness },
  PEAKS,
  { name: RANGE, room: 4, of: ({ range }) => range },
  { name: SIDES, room: 6, of: ({ width }) => width, canLack: true },
  ...BALANCE_BANDS.map(([name], band) => ({
    ...{ name, room: 6, canLack: true },
    of: ({ balance }: ProfileTrack) => balance[band],
  })),
]
/** The figures that are bands. */
export const BANDS: readonly string[] = BALANCE_BANDS.map(([name]) => name)

/**
 * The loudness that a limiter takes along with the peaks grows faster than how
 * far it holds them down: with this power of it. Twelve mixes were held down by
 * 6 to 12 dB, and what 6 dB make of each was worked out from that with it. It
 * lay within half a dB of what was measured, which was 4.1 to 5.5 dB.
 */
const LOSS_GROWS = 1.5

/** What is made beside the recordings where there are any, and not beside an even mix. */
export const BESIDE: readonly RemarkCode[] = ['too_peaky', 'lopsided', 'dark', 'narrow']
/** Those of them that say no more than that a figure lies outside. */
export const figureRemarks: readonly RemarkCode[] = ['lopsided', 'dark', 'narrow']
/**
 * What some advice gives a piece more of, or less. It is left out where the
 * piece has too much of that beside the recordings already, or too little.
 */
const LEADS: Partial<Record<RemarkCode, readonly [figure: string, way: 1 | -1]>> = {
  clean: [PEAKS.name, -1],
  dry: [SIDES, 1],
  one_loudness: [RANGE, 1],
  all_play: [RANGE, 1],
}

/** The lowest that "mix.peak" can be, in dBTP. */
const LOWEST_PEAK = -12

/** What is kept of a recording that was measured. */
export const trackOf = (whole: WholeReport): ProfileTrack => {
  const { loudness, peak, range, width, balance, seconds } = whole
  const overLoudness = loudness === null || peak === null ? null : rounded(peak - loudness)
  return { loudness, range, width, overLoudness, balance, seconds }
}

/** Whether two recordings are one: what each of them measures is all that is known of it. */
export const isSameTrack = (one: ProfileTrack, other: ProfileTrack): boolean =>
  sameJson(one as unknown as JsonValue, other as unknown as JsonValue)

/**
 * A finished report as it reads beside recordings. One of them itself is read
 * beside the others. Where there is no other one it stays as it is.
 */
export function besideProfile(report: Report, { title, tracks: all }: Profile): Report {
  const its = trackOf(report.whole)
  const own = all.findIndex((track) => isSameTrack(track, its))
  const tracks = all.filter((_, n) => n !== own)
  if (tracks.length === 0) return report
  const spans = FIGURES.map((figure) => spanOf(figure, tracks))
  const profile: ProfileReport = {
    ...{ title, of: tracks.length, ...(own >= 0 && { oneOf: all.length }) },
    balance: its.balance.map((each, band) => {
      const middle = spans[spans.length - BANDS.length + band]?.middle
      return each === null || middle === undefined ? null : rounded(each - middle)
    }),
    // One that is silent lacks everything, and that is told already.
    ...(report.whole.loudest === null ? { outside: [], near: [] } : pastThem(its, spans)),
    ...notCompared(its, spans),
    ...tooHighOf(report, tracks),
  }
  const problems = problemsBeside(report, profile, spans)
  const besides = othersBeside({ ...report, problems }, profile)
  const isAsItWas =
    report.problems.every((each) => problems.includes(each)) &&
    report.remarks.every((each) => besides.includes(each))
  return {
    ...{ ...report, problems, remarks: [...remarksBeside(report, profile), ...besides] },
    profile: isAsItWas
      ? profile
      : { ...profile, besideEvenMix: { problems: report.problems, remarks: report.remarks } },
  }
}

/** The same report beside an even mix, as it was before. */
export const besideEvenMix = ({ profile, ...report }: Report): Report =>
  profile ? { ...report, remarks: others(report.remarks), ...profile.besideEvenMix } : report

// --- What the recordings span --------------------------------------------------------

interface Span {
  /** The lowest of them and the highest. The lowest has no end where one of them has none: a sound can have as little of it as it likes. */
  readonly low: number
  readonly high: number
  /** How far past them a sound is near enough, in dB or LU. */
  readonly room: number
  readonly middle: number
  readonly canLack: boolean
}

/** What recordings span of a figure, with a room beside it that is whole around one of them and narrows with each more. */
function spanOf(
  { room, of, canLack = false }: Figure,
  tracks: Profile['tracks'],
): Span | undefined {
  const known = tracks.flatMap((track) => of(track) ?? []).sort((a, b) => a - b)
  if (known.length === 0) return undefined
  const half = (known.length - 1) / 2
  return {
    low: canLack && known.length < tracks.length ? -Infinity : known[0],
    high: known[known.length - 1],
    room: (room * 2) / (known.length + 1),
    middle: (known[Math.floor(half)] + known[Math.ceil(half)]) / 2,
    canLack,
  }
}

/** What recordings reach of a figure. `low` is null where a sound can have as little of it as it likes. */
export interface ProfileSpan {
  readonly figure: string
  readonly low: number | null
  readonly high: number
  /** How far past that is near enough, in dB or LU. */
  readonly room: number
}

/** What recordings span of each figure that any of them has. */
export const spansOf = (tracks: Profile['tracks']): readonly ProfileSpan[] =>
  FIGURES.flatMap((figure) => {
    const span = spanOf(figure, tracks)
    if (!span) return []
    const { low, high, room } = span
    return [{ figure: figure.name, low: low === -Infinity ? null : low, high, room: rounded(room) }]
  })

/** What a recording has not, by the names of the figures. */
export const lackedBy = (track: ProfileTrack): readonly string[] =>
  FIGURES.flatMap(({ name, of }) => (of(track) === null ? [name] : []))

/** How far a value lies over a span, or under it. Null for none where there has to be some, and 0 for one that is unknown. */
function beyond(value: number | null, { low, high, canLack }: Span): number | null {
  if (value === null) return canLack && low > -Infinity ? null : 0
  return rounded(value > high ? value - high : Math.min(value - low, 0))
}

/** Whether that is more than there is room for. */
const isOutside = (by: number | null, { room }: Span): boolean =>
  by === null || rounded(Math.abs(by) - room) > 0

/** What lies past the recordings, the furthest first by how much each figure is allowed. */
function pastThem(
  its: ProfileTrack,
  spans: readonly (Span | undefined)[],
): Pick<ProfileReport, 'outside' | 'near'> {
  const past = FIGURES.flatMap(({ name: figure, room, of }, n) => {
    const span = spans[n]
    const by = span ? beyond(of(its), span) : 0
    if (!span || by === 0) return []
    return [
      { said: { figure, by }, far: Math.abs(by ?? Infinity) / room, out: isOutside(by, span) },
    ]
  }).sort((a, b) => b.far - a.far)
  const those = (isOut: boolean): readonly Past[] =>
    past.flatMap(({ said, out }) => (out === isOut ? [said] : []))
  return { outside: those(true), near: those(false) }
}

/** What has nothing to be held against, on either side. What a sound has none of, and can have, is known of it. */
function notCompared(
  its: ProfileTrack,
  spans: readonly (Span | undefined)[],
): Pick<ProfileReport, 'alone' | 'unknown'> {
  const [alone, unknown] = [
    FIGURES.filter(({ of }, n) => of(its) !== null && !spans[n]),
    FIGURES.filter(({ of }, n) => of(its) === null && spans[n]?.canLack === false),
  ].map((figures) => figures.map(({ name }) => name))
  return { ...(alone.length > 0 && { alone }), ...(unknown.length > 0 && { unknown }) }
}

/**
 * How much less dense than it has to be a piece comes to its last limiter,
 * where the limiter cannot take all of that. The recordings went through one
 * as well, so the 6 dB that it can hold without a word are no lack. They are
 * worth less than that, by the loudness that goes along, and the piece itself
 * shows how much goes along. One that is denser than all of them lacks nothing.
 */
function tooHighOf(
  { whole, piece }: Report,
  tracks: Profile['tracks'],
): Pick<ProfileReport, 'tooHigh'> {
  const before = piece?.overLoudness ?? null
  const after = trackOf(whole).overLoudness
  const span = spanOf(PEAKS, tracks)
  // The densest has the least of it, also where another one has no such figure.
  if (!piece || before === null || after === null || !span || after < span.low) return {}
  const by = rounded(before - (isOutside(beyond(after, span), span) ? span.high : after))
  const lost = Math.max(piece.limited - (before - after), 0)
  const share = Math.min(HELD_HARD / piece.limited, 1)
  const limiter = rounded(HELD_HARD - lost * share ** LOSS_GROWS)
  return by > limiter ? { tooHigh: { by, limiter } } : {}
}

// --- What is worth a look -------------------------------------------------------------

const others = (remarks: readonly Remark[]): readonly Remark[] =>
  remarks.filter(({ code }) => !BESIDE.includes(code))

/** What is worth a look in a sound, without what a text says of the recordings in a line of their own. */
export const otherRemarks = ({ profile, remarks }: Report): readonly Remark[] =>
  profile ? others(remarks) : remarks

/** What a piece would measure at the loudness it was asked for, with its peaks as high as they may be. */
const asAsked = ({ whole }: Report, { asked }: PieceReport): ProfileTrack => ({
  ...trackOf(whole),
  loudness: asked.loudness,
  overLoudness: rounded(asked.peak - asked.loudness),
})

/** What there is to do about a loudness that was missed, where one is to come no nearer to it. */
const ASK_FOR_LESS = 'Ask for what it came to'

/**
 * What is wrong with a piece. One that is too quiet beside the recordings is
 * not to ask for less. One that would be louder than they are at the loudness
 * it was asked for, or denser, is to ask for what it came to, and not to make
 * room for more.
 */
function problemsBeside(
  report: Report,
  profile: ProfileReport,
  spans: readonly (Span | undefined)[],
): readonly Problem[] {
  const { piece, problems } = report
  if (!piece) return problems
  const isTooQuiet = wayOf(profile, LOUDNESS) < 0
  const asked = pastThem(asAsked(report, piece), spans)
  const isTooMuch = wayOf(asked, LOUDNESS) > 0 || wayOf(asked, PEAKS.name) < 0
  if (!isTooQuiet && !isTooMuch) return problems
  return problems.map((problem) => {
    if (problem.code !== 'loudness_missed') return problem
    if (!isTooQuiet) return { ...problem, how: ASK_FOR_LESS }
    const how = lessToHold(profile, 'bring it there', 'brings it there')
    return { ...problem, try: undefined, how: `${how[0].toUpperCase()}${how.slice(1)}` }
  })
}

/**
 * What else is worth a look in a report whose problems are told beside the
 * recordings already, with no advice that leads away from these.
 */
const othersBeside = (
  { piece, problems, remarks }: Report,
  profile: ProfileReport,
): readonly Remark[] =>
  others(remarks).flatMap((remark) => {
    const [figure = '', way] = LEADS[remark.code] ?? []
    if (wayOf(profile, figure) === way) return []
    // Less loudness gives back what strikes, which is no way for one that has to stay as loud or as
    // dense. With room for more, one that is to ask for less would come nearer to what it asked.
    const isToAskForLess = problems.some(({ how }) => how === ASK_FOR_LESS)
    const isToComeDown = isToAskForLess || (isLouder(profile) && !profile.tooHigh)
    if (remark.code !== 'limited' || !piece || isToComeDown) return [remark]
    const how = lessToHold(profile, 'leave less to hold down', 'leaves less to hold down')
    return [{ ...remark, said: heldSaid(piece.limited, how) }]
  })

/** The code of the remark that tells what lies outside. The rest of it has none. */
function codeOf({ figure, by }: Past): RemarkCode | undefined {
  if ((by ?? -1) < 0) return figure === HIGHS ? 'dark' : figure === SIDES ? 'narrow' : undefined
  return BANDS.includes(figure) ? 'lopsided' : figure === PEAKS.name ? 'too_peaky' : undefined
}

/** The same without what remarks by some codes tell, without some bands, and without what there is to do about those. */
export const withoutCodes = (
  { tooHigh, outside, ...profile }: ProfileReport,
  codes: readonly (ProblemCode | RemarkCode)[],
  bands: readonly string[],
): ProfileReport => ({
  ...profile,
  outside: outside.filter(
    (past) => !codes.some((code) => code === codeOf(past)) && !bands.includes(past.figure),
  ),
  ...(tooHigh && !codes.includes('too_peaky') && { tooHigh }),
})

/** Which of `BALANCE_BANDS` stands out most beside an even mix. A person is asked about that one alone. */
export function strongestIn(balance: WholeReport['balance']): number {
  const over = balance.map((each) => each ?? -Infinity)
  return over.indexOf(Math.max(...over))
}

/** The bands that `lopsided` tells of: those that lie past the recordings, or far over an even mix. */
export function bandsTold({ whole: { balance }, profile }: Report): readonly string[] {
  const told = profile
    ? profile.outside.filter((past) => codeOf(past) === 'lopsided').map(({ figure }) => figure)
    : BANDS.filter((_, band) => (balance[band] ?? -Infinity) > LOPSIDED)
  // A report that was made by another limit can say it where none is past the one of now.
  return told.length > 0 ? told : BANDS.filter((_, band) => band === strongestIn(balance))
}

function remarksBeside(report: Report, profile: ProfileReport): Remark[] {
  const { remarks, whole } = report
  const { title, of, outside } = profile
  const name = quoted(title)
  const isOne = of === 1
  const over = outside.filter((past) => codeOf(past) === 'lopsided')
  const [highs, sides] = (['dark', 'narrow'] as const).map((code) =>
    outside.find((past) => codeOf(past) === code),
  )
  const isBright = !highs && over.some(({ figure }) => figure === HIGHS || figure === AIR)
  const lies = (by: number): string => `${-by} dB under ${isOne ? 'that' : 'the lowest'} of ${name}`
  const [tone, space] = [toneOf(profile, profile), sidesOf(profile)].map(
    (remedy) => remedy?.said ?? '',
  )
  const words: readonly (readonly [RemarkCode, string | undefined])[] = [
    ['too_peaky', peaksOf(report, profile, `${isOne ? 'that' : 'those'} of ${name}`)?.said],
    [
      'lopsided',
      over.length > 0
        ? `it has more ${listedShort(over.map(({ figure, by }) => `${figure} (${by} dB)`))} than ${isOne ? 'that' : 'any'} of ${name}${isBright ? `: ${tone}` : ''}`
        : undefined,
    ],
    [
      'dark',
      highs &&
        `${highs.by === null ? `it has no highs, and ${name} has some` : `its highs lie ${lies(highs.by)}`}: ${tone}`,
    ],
    [
      'narrow',
      sides &&
        `${sides.by === null ? `left and right are the same, and ${name} has sides` : `its sides lie ${lies(sides.by)}`}: ${space}`,
    ],
  ]
  // A time that was found for another band says nothing of the one that is told of here.
  const isOther = BANDS[strongestIn(whole.balance)] !== over[0]?.figure
  return words.flatMap(([code, said]) => {
    // Peaks that are too high are heard where they are held down.
    const timed = code === 'too_peaky' ? 'limited' : code
    const { at, sections } = remarks.find((each) => each.code === timed) ?? {}
    const isTimed = at !== undefined && !(code === 'lopsided' && isOther)
    const where = isTimed ? { at, ...(sections && { sections }) } : {}
    return said === undefined ? [] : [{ code, said, ...where }]
  })
}

// --- What brings it nearer ------------------------------------------------------------

/** Something that brings a piece nearer to the recordings. */
export interface Remedy {
  /** As a sentence that says what it does. */
  readonly said: string
  /** The thing itself, to be named with others. */
  readonly named: string
}

/** Which way a figure lies outside: 1 over the recordings, -1 under them, where a piece may have none of it, and 0 where it does not. */
function wayOf({ outside }: Pick<ProfileReport, 'outside'>, name: string): number {
  const past = outside.find(({ figure }) => figure === name)
  return past ? Math.sign(past.by ?? -1) : 0
}

/** Whether a piece is louder than each of the recordings, though it may be near enough. */
const isLouder = ({ outside, near, alone = [] }: ProfileReport): boolean =>
  alone.includes(LOUDNESS) ||
  [...outside, ...near].some(({ figure, by }) => figure === LOUDNESS && (by ?? 0) > 0)

/**
 * What leaves the last limiter less to do at the loudness a piece has, for
 * several and for one that does it. One that is denser than the recordings has
 * to get no denser, so its peaks need more room.
 */
const lessToHold = (profile: ProfileReport, several: string, one: string): string =>
  wayOf(profile, PEAKS.name) < 0
    ? `a higher "mix.peak" ${one}`
    : `drive on what strikes, or softer hits, ${several}`

/**
 * What there is to do about a piece, the shortest first. `left` is what it still has
 * to come nearer in, without what a person said is fine. A file is what it is.
 */
export function remediesFor(report: Report, left: ProfileReport): readonly Remedy[] {
  const { piece, profile: all = left } = report
  if (!piece) return []
  return [levelOf(report, piece, left, all), sidesOf(left), toneOf(left, all)].flatMap(
    (remedy) => remedy ?? [],
  )
}

/** That the last limiter cannot make a piece as dense as the recordings by itself, with less of that each time. */
export interface PeaksSaid {
  readonly said: string
  readonly shorter: string
  /** The least that is said of a piece that is dense enough, but by its last limiter alone. */
  readonly least?: string
  /** What makes one denser that is not, to be named with other things that bring it nearer. */
  readonly named?: string
}

/** Whether a piece did not come to the loudness that was asked. */
const hasMissed = ({ problems }: Report): boolean =>
  problems.some(({ code }) => code === 'loudness_missed')

/**
 * That the loudness that a piece has and the density of the recordings, who are
 * `whom`, are not both to be had by the last limiter alone, and how much is
 * missing. All of that is measured at the loudness that it came to, so one that
 * was asked and missed is not named.
 */
export function peaksOf(
  report: Report,
  profile: ProfileReport,
  whom: string,
): PeaksSaid | undefined {
  const { piece, whole } = report
  const { near, tooHigh } = profile
  if (!piece || !tooHigh) return undefined
  const { by, limiter } = tooHigh
  const rest = `${rounded(by - limiter)} dB`
  const came = hasMissed(report) ? whole.loudness : null
  const at = `at ${rounded(came ?? piece.asked.loudness)} LUFS`
  const split = `leave ${limiter} dB of that to the limiter, and ${rest} to drive`
  const where = 'on parts, groups or the mix'
  if (wayOf(profile, PEAKS.name) > 0) {
    const lacks = `${at} it is ${by} dB less dense before its last limiter`
    return {
      said: `${lacks} than ${whom}: ${split} ${where}`,
      shorter: `${lacks}: ${split}`,
      named: `drive that takes ${rest} off its peaks`,
    }
  }
  const isNear = near.some(({ figure }) => figure === PEAKS.name)
  const has = `${at} its last limiter holds ${piece.limited} dB and makes it ${by} dB denser`
  return {
    said: `${has}, ${isNear ? 'nearly ' : ''}as dense as ${whom}: ${split} ${where}`,
    shorter: `${has}: ${split}`,
    least: `its last limiter makes it ${by} dB denser: leave ${rest} of that to drive`,
  }
}

/** What brings it to their loudness, and to their density by the way. */
function levelOf(
  report: Report,
  { limited, asked }: PieceReport,
  profile: ProfileReport,
  all: ProfileReport,
): Remedy | undefined {
  const [loudness, peaks] = [LOUDNESS, PEAKS.name].map((figure) => wayOf(profile, figure))
  if (loudness > 0) {
    // One that has to stay as dense keeps what the last limiter holds, and so does one whose peaks are fine as they are.
    return peaks > 0 || all.tooHigh
      ? {
          said: 'a lower "mix.loudness" and "mix.peak" make it quieter',
          named: 'a lower "mix.loudness" and "mix.peak"',
        }
      : { said: 'a lower "mix.loudness" makes it quieter', named: 'a lower "mix.loudness"' }
  }
  if (loudness < 0) {
    const louder = 'a higher "mix.loudness"'
    // By asking for more it gets no louder where its peaks are held hard, and denser where they are held at all.
    if (limited > HELD_HARD || (limited > 0 && peaks < 0)) {
      // What was asked is told where it was missed, with what brings it there.
      if (hasMissed(report)) return undefined
      const first = profile.tooHigh ? 'that makes' : lessToHold(profile, 'make', 'makes')
      return {
        said: `${first} room for ${louder}`,
        named: `${louder} after ${profile.tooHigh ? 'that' : peaks < 0 ? 'a higher "mix.peak"' : 'drive on what strikes'}`,
      }
    }
    const denser = peaks > 0 ? ', and denser once its peaks come to "mix.peak"' : ''
    return { said: `${louder} makes it louder${denser}`, named: louder }
  }
  // Until it is under the peaks that the piece has, nothing changes.
  const highest = Math.min(report.whole.peak ?? -Infinity, asked.peak)
  if (peaks <= 0 || limited > HELD_HARD || highest <= LOWEST_PEAK) return undefined
  const lower = `a "mix.peak" under ${highest.toFixed(1)} dBTP`
  return { said: `${lower} makes it denser`, named: lower }
}

/**
 * What gives a piece as much of its sides as the recordings have, or takes as
 * much from them. A piece is mostly as wide as its sounds and its rooms are.
 * With each "pan" at 0 ten pieces came out 1.3 dB narrower at most, and one of
 * them wider. With a "spread" at 0.5 on the mix each came out 6 dB narrower.
 */
function sidesOf(profile: ProfileReport): Remedy | undefined {
  const way = wayOf(profile, SIDES)
  if (way === 0) return undefined
  return way < 0
    ? { said: '"pan" moves parts aside, and a space opens it', named: '"pan" or a space' }
    : {
        said: 'a "spread" on the mix with "low", "mid" and "high" under 1 makes it narrower',
        named: 'a "spread" under 1 on the mix',
      }
}

/**
 * What gives a piece as much of its highs and its air as the recordings have,
 * or takes as much from them. Of an EQ, 6 dB of "presence" moved the highs of
 * six pieces by 1.8 to 3.9 dB and their upper mids by 4.8 to 5.5. 6 dB of "air"
 * moved their highs by 0.3 to 1.6 dB and their air by 4.7 to 5.6. What `left` has
 * not and `all` has is fine by a person: nothing is done about it, and what is
 * done about its neighbours takes it no further out.
 */
function toneOf(left: ProfileReport, all: ProfileReport): Remedy | undefined {
  const [mids, highs, air] = [UPPER_MIDS, HIGHS, AIR].map((band) => wayOf(left, band))
  if (highs === 0 && air === 0) return undefined
  const isInItsWay = (band: string): boolean =>
    wayOf(left, band) === 0 && wayOf(all, band) === -highs
  const lifts = (way: number): string => (way < 0 ? 'lifts' : 'lowers')
  const over = air !== 0 ? air : isInItsWay(AIR) ? 0 : highs
  // It takes the upper mids along, which is no way where those lie outside on the other side.
  const presence = isInItsWay(UPPER_MIDS) || (mids === -highs && over === highs) ? 0 : highs
  if (presence === 0 && over === 0) return undefined
  const moves =
    presence === over
      ? `${lifts(over)} "presence" and "air"`
      : [
          ...(presence === 0 ? [] : [`${lifts(presence)} "presence"`]),
          ...(over === 0 ? [] : [`${lifts(over)} "air"`]),
        ].join(' and ')
  const named = `an EQ that ${moves}`
  // Other sounds would take all of that along.
  if (highs !== over || isInItsWay(UPPER_MIDS)) return { said: `${named} brings it nearer`, named }
  return highs < 0
    ? { said: `brighter sounds, a filter that opens, or ${named} bring out its highs`, named }
    : { said: `duller sounds, a filter that closes, or ${named} take back its highs`, named }
}
