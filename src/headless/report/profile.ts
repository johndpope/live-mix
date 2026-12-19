// A report read beside recordings that a person chose, and not beside an even
// mix. It is laid over a report that is finished: nothing is measured again,
// and the report that is kept with what was made has none of it.

import { type JsonValue, sameJson } from '../../core/json'
import { listed } from '../names'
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
  /** Whether it is a stretch of a sound, and they are whole. Its range is not held against theirs then, and nothing is asked for it. */
  readonly isStretch?: boolean
  /** How far each of `BALANCE_BANDS` lies over or under their middle, in dB. */
  readonly balance: readonly (number | null)[]
  /** What lies past all of them by more than the room there is beside them, the furthest first. */
  readonly outside: readonly Past[]
  /** What lies past all of them by no more than that, which is near enough, the furthest first. */
  readonly near: readonly Past[]
  /**
   * How far its highs still are from the end of theirs that they go towards as its
   * upper mids are brought back, in dB. Set only where the upper mids lie outside
   * and the highs do not, nor are past that end.
   */
  readonly highsInside?: number
  /** The figures that it has and none of them has, which are held against nothing. Absent where there is none. */
  readonly alone?: readonly string[]
  /** The figures that they have and nobody knows of it, as the loudness of a sound too short for one. Absent where there is none. */
  readonly unknown?: readonly string[]
  /**
   * How much less dense it comes to its last limiter than it has to be, in dB,
   * and how much of that the limiter can take. It has to be as dense as it is
   * now where that is near enough to them, and else as dense as the least dense
   * of them. Set only where it is more than the limiter can take, and by half a
   * dB at least where it is near enough.
   */
  readonly tooHigh?: { readonly by: number; readonly limiter: number }
  /** Whether a text of it names each figure that lies outside, however much room the others leave it. */
  readonly isToldWhole?: boolean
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
const SUB = 'sub'
const BASS = 'bass'
const LOW_MIDS = 'low mids'
const UPPER_MIDS = 'upper mids'
const HIGHS = 'highs'
const AIR = 'air'
/** How dense it is: the less, the denser. */
export const OVER_LOUDNESS = 'peaks over loudness'
const PEAKS: Figure = {
  ...{ name: OVER_LOUDNESS, room: 3 },
  of: ({ overLoudness }) => overLoudness,
}
/** How far a band may lie from one recording alone, in dB. */
const BAND_ROOM = 6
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
    ...{ name, room: BAND_ROOM, canLack: true },
    of: ({ balance }: ProfileTrack) => balance[band],
  })),
]
/** The figures that are bands. */
export const BANDS: readonly string[] = BALANCE_BANDS.map(([name]) => name)
/** Those of them that a dull sound lacks. */
const TOP: readonly string[] = [UPPER_MIDS, HIGHS, AIR]

/**
 * The loudness that a limiter takes along with the peaks grows faster than how
 * far it holds them down: with this power of it. Twelve mixes were held down by
 * 6 to 12 dB, and what 6 dB make of each was worked out from that with it. It
 * lay within half a dB of what was measured, which was 4.1 to 5.5 dB.
 */
const LOSS_GROWS = 1.5
/** A piece that is dense enough is not made once more for less drive than this, in dB. */
const LEAST_DRIVE = 0.5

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
 * beside the others. Where there is no other one it stays as it is. A few
 * seconds of a sound have not the range that all of it has, and a stretch of
 * any recording lies outside of the whole of others as well, so of a stretch
 * it is told where it lies and nothing is made of that.
 */
export function besideProfile(
  report: Report,
  { title, tracks: all }: Profile,
  isStretch = false,
): Report {
  const measured = trackOf(report.whole)
  const own = all.findIndex((track) => isSameTrack(track, measured))
  const tracks = all.filter((_, n) => n !== own)
  if (tracks.length === 0) return report
  const its = isStretch ? { ...measured, range: null } : measured
  const spans = FIGURES.map((figure) =>
    isStretch && figure.name === RANGE ? undefined : spanOf(figure, tracks),
  )
  // One that is silent lacks everything, and that is told already.
  const past = report.whole.loudest === null ? { outside: [], near: [] } : pastThem(its, spans)
  const profile: ProfileReport = {
    ...{ title, of: tracks.length, ...(own >= 0 && { oneOf: all.length }) },
    ...(isStretch && { isStretch }),
    balance: its.balance.map((each, band) => {
      const middle = spans[spans.length - BANDS.length + band]?.middle
      return each === null || middle === undefined ? null : rounded(each - middle)
    }),
    ...past,
    ...insideOf(its, past, spans),
    ...notCompared(its, spans),
    ...tooHighOf(report, tracks),
  }
  const problems = problemsBeside(report, profile, spans)
  const besides = othersBeside({ ...report, problems }, profile)
  const isAsItWas =
    report.problems.every((each) => problems.includes(each)) &&
    report.remarks.every((each) => besides.includes(each))
  return {
    ...{ ...report, problems },
    remarks: isStretch ? besides : [...remarksBeside(report, profile), ...besides],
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

/** How far past so many recordings is near enough: the whole room around one of them, and less with each more. */
const roomBeside = (room: number, recordings: number): number => (room * 2) / (recordings + 1)

/** What recordings span of a figure, with the room there is beside it. */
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
    room: roomBeside(room, known.length),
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

/** How far the highs lie from the end that they go towards with upper mids that are brought back, where that is to be told. */
function insideOf(
  { balance }: ProfileTrack,
  past: Pick<ProfileReport, 'outside'>,
  spans: readonly (Span | undefined)[],
): Pick<ProfileReport, 'highsInside'> {
  const highs = balance[BANDS.indexOf(HIGHS)]
  const span = spans[FIGURES.findIndex(({ name }) => name === HIGHS)]
  const upperMids = wayOf(past, UPPER_MIDS)
  if (highs === null || !span || upperMids === 0 || wayOf(past, HIGHS) !== 0) return {}
  const inside = rounded(upperMids > 0 ? highs - span.low : span.high - highs)
  return inside >= 0 && inside < Infinity ? { highsInside: inside } : {}
}

/**
 * In so many figures one of some recordings has to lie outside the others to be
 * told of as one of another kind. It was tried on sixty pieces of ten kinds. Of
 * the 420 sets of three to six of one kind there are, 7 to 14 in 100 have such a
 * one, by how many they are. With one of another kind among them, in 3,000 sets
 * of each size, it is that one in 62 to 71 of 100 and a wrong one in 3 or 4. By
 * three figures 29 to 50 in 100 of one kind have one, and by five it is found in
 * 42 to 53.
 */
const ODD = 4

/** One of some recordings, with what it lies outside of the others in. */
export interface OddOne extends Pick<ProfileReport, 'outside'> {
  readonly track: ProfileTrack
}

/**
 * The one of three recordings or more that lies outside the others in the most
 * figures, where those are enough and more than any other of them has. A piece
 * is held against what they all span, so with it what lies between it and them
 * is as near to them as they are.
 */
export function oddOneOut(tracks: Profile['tracks']): OddOne | undefined {
  // Of two each lies as far from the other.
  if (tracks.length < 3) return undefined
  const [odd, next] = tracks
    .map((track, n) => {
      const others = tracks.filter((_, m) => m !== n)
      const spans = FIGURES.map((figure) => spanOf(figure, others))
      return { track, outside: pastThem(track, spans).outside }
    })
    .sort((a, b) => b.outside.length - a.outside.length)
  const isOdd = odd.outside.length >= ODD && odd.outside.length > next.outside.length
  return isOdd ? odd : undefined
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
  const isFar = isOutside(beyond(after, span), span)
  const by = rounded(before - (isFar ? span.high : after))
  const lost = Math.max(piece.limited - (before - after), 0)
  const share = Math.min(HELD_HARD / piece.limited, 1)
  const limiter = rounded(HELD_HARD - lost * share ** LOSS_GROWS)
  const rest = rounded(by - limiter)
  return rest > 0 && (isFar || rest >= LEAST_DRIVE) ? { tooHigh: { by, limiter } } : {}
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
 * Whether a piece can ask for less loudness to get back what its last limiter
 * took, where its problems are told beside the recordings already. That is no way
 * for one that has to stay as loud or as dense. With room for more, one that is to
 * ask for less would come nearer to what it asked.
 */
export const canComeDown = ({ problems, profile }: Pick<Report, 'problems' | 'profile'>): boolean =>
  !profile ||
  problems.some(({ how }) => how === ASK_FOR_LESS) ||
  (isLouder(profile) && !profile.tooHigh)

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
    if (remark.code !== 'limited' || !piece || canComeDown({ problems, profile })) return [remark]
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

/** The band that stands out most beside an even mix. A person is asked about that one alone. */
export function strongestIn(
  balance: WholeReport['balance'],
): (typeof BALANCE_BANDS)[number][0] | undefined {
  const over = balance.map((each) => each ?? -Infinity)
  const most = over.indexOf(Math.max(...over))
  return BALANCE_BANDS.find((_, band) => band === most)?.[0]
}

/** The bands that `lopsided` tells of: those that lie past the recordings, or far over an even mix. */
export function bandsTold({ whole: { balance }, profile }: Report): readonly string[] {
  const told = profile
    ? profile.outside.filter((past) => codeOf(past) === 'lopsided').map(({ figure }) => figure)
    : BANDS.filter((_, band) => (balance[band] ?? -Infinity) > LOPSIDED)
  // A report that was made by another limit can say it where none is past the one of now.
  const strongest = strongestIn(balance)
  return told.length > 0 || strongest === undefined ? told : [strongest]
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
  const lies = (by: number): string => `${-by} dB under ${isOne ? 'that' : 'the lowest'} of ${name}`
  const dull = outside.filter(({ figure, by }) => TOP.includes(figure) && (by ?? -1) < 0)
  /** What there is to do about some bands, where there is anything. */
  const toDo = (bands: readonly Past[]): string => {
    const { said } = tonesOf({ ...profile, outside: bands }, profile, profile, report.piece)
    return said.length > 0 ? `: ${said.join('; ')}` : ''
  }
  const words: readonly (readonly [RemarkCode, string | undefined])[] = [
    ['too_peaky', peaksOf(report, profile, `${isOne ? 'that' : 'those'} of ${name}`)?.said],
    [
      'lopsided',
      over.length > 0
        ? `it has more ${listedShort(over.map(({ figure, by }) => `${figure} (${by} dB)`))} than ${isOne ? 'that' : 'any'} of ${name}${toDo(over)}`
        : undefined,
    ],
    [
      'dark',
      highs &&
        `${highs.by === null ? `it has no highs, and ${name} has some` : `its highs lie ${lies(highs.by)}`}${toDo(dull)}`,
    ],
    [
      'narrow',
      sides &&
        `${sides.by === null ? `left and right are the same, and ${name} has sides` : `its sides lie ${lies(sides.by)}`}: ${sidesOf(profile)?.said}`,
    ],
  ]
  // A time that was found for another band says nothing of the one that is told of here.
  const isOther = strongestIn(whole.balance) !== over[0]?.figure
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
interface Remedy {
  /** As a sentence that says what it does. */
  readonly said: string
  /** The thing itself, to be named with others. */
  readonly named: string
}

/** What there is to do about a piece, told as a sentence for each or named in one with others. */
export interface Remedies {
  readonly said: readonly string[]
  readonly named: readonly string[]
}

/** How far a figure lies outside: 0 where it does not, and null where there is none of what they all have. */
function byOf({ outside }: Pick<ProfileReport, 'outside'>, name: string): number | null {
  const past = outside.find(({ figure }) => figure === name)
  return past ? past.by : 0
}

/** Which way a figure lies outside: 1 over the recordings, -1 under them, where a piece may have none of it, and 0 where it does not. */
const wayOf = (profile: Pick<ProfileReport, 'outside'>, name: string): number =>
  Math.sign(byOf(profile, name) ?? -1)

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
 * What there is to do about some of the figures in which a piece lies outside.
 * `left` is what it still has to come nearer in, without what a person said is
 * fine. A file is what it is.
 */
export function remediesFor(
  report: Report,
  left: ProfileReport,
  figures: readonly string[],
): Remedies {
  const { piece, profile: all = left } = report
  if (!piece) return { said: [], named: [] }
  const its = { ...left, outside: left.outside.filter(({ figure }) => figures.includes(figure)) }
  // How loud a piece is and how dense hang together, so what is told of one has the other in view.
  const isLevel = figures.includes(LOUDNESS) || figures.includes(PEAKS.name)
  const remedies = [
    isLevel ? levelOf(report, piece, left, all) : undefined,
    sidesOf(its, piece),
  ].flatMap((remedy) => remedy ?? [])
  const tones = tonesOf(its, left, all, piece)
  return {
    said: [...remedies.map(({ said }) => said), ...tones.said],
    named: [...remedies.map(({ named }) => named), ...tones.named],
  }
}

/** In which of the figures that lie outside something brings a piece nearer: its loudness first, which is what a person asks for, and then the furthest. */
export function dealtWith(report: Report, left: ProfileReport): readonly string[] {
  const figures = left.outside.map(({ figure }) => figure)
  return [LOUDNESS, ...figures.filter((figure) => figure !== LOUDNESS)].filter(
    (figure) => figures.includes(figure) && remediesFor(report, left, [figure]).said.length > 0,
  )
}

/** That the last limiter cannot make a piece as dense as the recordings by itself, with less of that each time. */
export interface PeaksSaid {
  /** With the knob that drives. */
  readonly inFull: string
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
  const told = (lies: string): Pick<PeaksSaid, 'inFull' | 'said'> => ({
    inFull: `${lies}: ${split} ("driveDb" of a "saturator") ${where}`,
    said: `${lies}: ${split} ${where}`,
  })
  if (wayOf(profile, PEAKS.name) > 0) {
    const lacks = `${at} it is ${by} dB less dense before its last limiter`
    return {
      ...told(`${lacks} than ${whom}`),
      shorter: `${lacks}: ${split}`,
      named: `drive that takes ${rest} off its peaks`,
    }
  }
  const isNear = near.some(({ figure }) => figure === PEAKS.name)
  const has = `${at} its last limiter holds ${piece.limited} dB and makes it ${by} dB denser`
  return {
    ...told(`${has}, ${isNear ? 'nearly ' : ''}as dense as ${whom}`),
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
 * much from them. With all parts but the bass and the drums at a "pan" of 0.5,
 * by turns to the left and to the right, eight pieces came out 1.0 to 8.0 dB
 * wider, and with a space at -4 on each of those 0.7 to 10.2. A piece is mostly
 * as wide as its sounds and its rooms are: with each "pan" at 0 ten pieces came
 * out 1.3 dB narrower at most, and one of them wider. With a "spread" at 0.5 on
 * the mix each came out 6 dB narrower, so it is told how far that has to go.
 * One that stands there can be at any place, and a report does not have which.
 * So of that one it is told how much less it has to be.
 */
function sidesOf(profile: ProfileReport, piece?: PieceReport): Remedy | undefined {
  const by = byOf(profile, SIDES)
  if (by === 0) return undefined
  if (by === null || by < 0) {
    return { said: '"pan" moves parts aside, and a space opens it', named: '"pan" or a space' }
  }
  // At 0 there are no sides, and at 1 they stay as they are.
  const width = Math.min(Math.max(10 ** (-by / 20), 0.1), 0.9).toFixed(1)
  if (piece?.through?.effects.includes('spread')) {
    const its = 'the "spread" on the mix'
    return {
      said: `${its} makes it narrower at ${width} times its "low", "mid" and "high"`,
      named: `${its} at ${width} times what it is`,
    }
  }
  return {
    said: `a "spread" on the mix with "low", "mid" and "high" at ${width} makes it narrower`,
    named: `a "spread" at ${width} on the mix`,
  }
}

/** Where a bell moves the highs most and what lies beside them least, in Hz. */
const HIGHS_AT = 6500
/** How far that bell goes up and down, in dB. */
const BELL_END = 18
/** How far each knob of the EQ goes up and down, in dB. */
const KNOB_END = 12
/** How far "presence" can take the highs along for each dB of it: in thirty tries that was 0.26 to 0.68. */
const HIGHS_ALONG = 0.5
/** How far that bell can be counted on to bring them back for each dB of it: in 29 tries that was 0.45 to 0.75. */
const BELL_GIVES = 0.5
/** How much sub "low" makes up for or takes away, in dB: of 24 pieces further out one was near enough with "low" at its end. */
const LOW_REACHES = 10
/** Where a low cut takes away more than that and the bass mostly stays, in Hz. At half of it it took 2 dB at most from ten of twelve pieces. */
const CUT_AT = 80
/** Where a low cut takes nothing, in Hz. */
const CUT_OFF = 20
/**
 * How much sub such a cut gives back for each octave that it goes down, in dB.
 * From 80 to 40 Hz it was 9 to 22 in 23 pieces, and 13 in the middle one. This
 * is a little over that: what still lacks is told again, and too much could
 * lead back to where it was.
 */
const CUT_GIVES = 15

/** A knob of an EQ, and which way the band lies outside that it moves. */
type Knob = readonly [knob: string, way: number]

/** An EQ that brings back what its knobs move, with its low cut where that has to stand, or none where there is nothing to do. */
function eqOf(knobs: readonly Knob[], cutAt?: number): readonly string[] {
  const moves = [-1, 1].flatMap((side) => {
    const names = knobs.flatMap(([knob, way]) => (way === side ? [`"${knob}"`] : []))
    return names.length > 0 ? [`${side < 0 ? 'lifts' : 'lowers'} ${listed(names)}`] : []
  })
  const all = [
    ...(cutAt === undefined ? [] : [`with "lowCut" at ${cutAt}`]),
    ...(moves.length > 0 ? [`that ${moves.join(' and ')}`] : []),
  ]
  return all.length > 0 ? [`an EQ ${all.join(' ')}`] : []
}

/**
 * How far moves turn a knob of the EQ on the mix over the whole piece the way
 * that a band lies outside, in dB. It can go back by that, and what is under 0
 * is on its way there already. How the EQ is written is not in a report.
 */
const turned = (piece: PieceReport | undefined, knob: string, way: number): number =>
  (piece?.through?.turned[`ambient-eq.${knob}`] ?? 0) * way

/** What there is to do about the sub: which way "low" goes, where "lowCut" has to stand, or what plays lower. */
function subOf(
  its: ProfileReport,
  all: ProfileReport,
  piece?: PieceReport,
): { readonly low: number; readonly cutAt?: number; readonly lower: readonly string[] } {
  const by = byOf(its, SUB) ?? -Infinity
  const way = Math.sign(by)
  const cut = turned(piece, 'lowCut', 1)
  // What a cut takes away comes back with nothing but the cut, and all of that can be far too much again.
  if (way < 0 && cut > CUT_AT / 2) {
    const cutAt = Math.max(Math.round(cut * 2 ** (by / CUT_GIVES)), CUT_OFF)
    return { low: 0, cutAt, lower: [] }
  }
  // "low" takes the bass along, and nothing brings that back. The cut leaves most of it.
  const isBassAgainst = wayOf(all, BASS) === -way
  // What was turned the other way goes back as well.
  const back = Math.max(turned(piece, 'low', way), 0) / KNOB_END
  const isFar = Math.abs(by) > LOW_REACHES * (1 + back)
  const hasBass = piece?.parts.some(({ role }) => role === 'bass')
  return {
    low: isBassAgainst || isFar ? 0 : way,
    ...(way > 0 && isFar && cut < CUT_AT && { cutAt: CUT_AT }),
    lower:
      way < 0 && (isBassAgainst || isFar)
        ? [hasBass ? 'its bass an octave lower' : 'a soft part an octave under the lowest']
        : [],
  }
}

/** How far the highs lie on the other side of upper mids that lie outside by so much, once "presence" brings those back. */
function highsAcross(
  { outside, near, highsInside = Infinity }: ProfileReport,
  upperMids: number,
): number {
  const by = [...outside, ...near].find(({ figure }) => figure === HIGHS)?.by ?? 0
  const past = by * upperMids < 0 ? Math.abs(by) : -highsInside
  return Math.max(past + HIGHS_ALONG * Math.min(Math.abs(upperMids), KNOB_END), 0)
}

/**
 * What gives a piece as much of a band as the recordings have, or takes as much
 * from it. Each was tried beside three recordings, with as much of it as a piece
 * lay outside by: 52 times on pieces that lay outside in little else, by 3 to 9
 * dB, and 43 times on some that chance picked among those 5 to 12 dB out. "low"
 * moved the sub by 0.43 to 0.86 of that, "body" the low mids by 0.38 to 0.63,
 * "presence" the upper mids by 0.72 to 0.89, a bell at 6500 Hz the highs by 0.56
 * to 0.77 and "air" the air by 0.72 to 0.91. All but four were near enough in it
 * then, and those lay 0.6 dB outside in their highs at most. In 14 another figure
 * came to lie outside, in eleven of them with "low" or "body".
 *
 * "presence" took the highs along by 0.26 to 0.68 dB for each dB of it, in thirty
 * tries. So it is for the highs only where the upper mids have to go the same way.
 * Where the highs lie on the other side the bell goes with it, by what they lack
 * after it. By itself it took the highs outside in eight of ten pieces in which they
 * were near enough there, and further out in all of ten in which they were not. With
 * the bell they stayed near enough in the first ten, and came nearer in the others.
 *
 * Highs that lie inside count from the end that they go towards. In 27 tries, on ten
 * pieces beside three, five and eight others, half of what "presence" had to do led
 * past that by more than there is room for. By itself it took the highs outside in 13,
 * and with the bell they were near enough in all. The upper mids came nearer in all.
 * They still lay outside in 15 without the bell, in 19 with one by all that the highs
 * lack, and in 16 with one by twice what is over the room, where that is less.
 *
 * Sub that lies more than 10 dB out is too far for "low". A cut at 80 Hz took 10 to
 * 24 dB of it from twelve pieces with too much, and six were near enough then. Their
 * bass 12 dB softer brought none of them there. Where it lacks there is next to
 * nothing to lift. Four pieces came 7 to 9 dB nearer with their bass an octave lower,
 * two of them near enough. Eight with no bass got a soft part an octave under the
 * lowest, 12 dB under what it goes along with, and came 8 to 25 dB nearer, four of
 * them near enough. One as loud as that went too far in 13 of 21 tries.
 *
 * Nothing is told of the bass and the mids. A bell moved the bass of ten pieces
 * by 0.15 to 0.51 of what they lay outside by, and the mids of ten by 0.23 to
 * 0.52. The part that has most of a band moved it by anything from none of that
 * to nearly all. Nor is anything told of the range, which the level of a section
 * moved by 0.54 of that at most in four.
 *
 * `its` is what this is about, `left` all that a piece still has to come nearer
 * in, and `all` has what is fine by a person as well. Nothing is done about that,
 * nor anything that takes it further out by up to half of what it mends.
 */
function tonesOf(
  its: ProfileReport,
  left: ProfileReport,
  all: ProfileReport,
  piece?: PieceReport,
): Remedies {
  const isAtEnd = (knob: string, way: number): boolean => turned(piece, knob, way) <= -KNOB_END
  const highs = wayOf(its, HIGHS)
  // Of what there is nothing at all an EQ finds nothing to lift.
  const [lowMids, upperMids, toEq, air] = [LOW_MIDS, UPPER_MIDS, HIGHS, AIR].map((band) =>
    Math.sign(byOf(its, band) ?? 0),
  )
  const { low, cutAt, lower } = subOf(its, all, piece)
  // "presence" takes the highs along, which are brought back only where they are not fine.
  const mids = byOf(left, UPPER_MIDS) ?? 0
  const isHighsAgainst = wayOf(left, HIGHS) === 0 && wayOf(all, HIGHS) === -Math.sign(mids)
  const isPresence = !isHighsAgainst && !isAtEnd('presence', Math.sign(mids))
  const across = isPresence ? highsAcross(all, mids) : 0
  const knobs = (
    [
      ['low', low],
      ['body', lowMids],
      ['presence', isPresence ? upperMids : 0],
      ['air', air],
    ] as const
  ).filter(([knob, way]) => !isAtEnd(knob, way))
  const isAlong = toEq !== 0 && isPresence && upperMids === toEq
  const isTheirs = ([knob, way]: Knob): boolean =>
    isAlong && way === toEq && (knob === 'presence' || knob === 'air')
  // Highs that are near enough stay so, where going along would leave them no room.
  const over = across - roomBeside(BAND_ROOM, all.of)
  const isKept = wayOf(left, HIGHS) === 0 && over > 0
  // Those that lie inside only have to come back to where they are near enough, and never by more than they lack.
  const size = all.highsInside === undefined ? across : Math.min(over / BELL_GIVES, across)
  const bellWay = isKept ? -upperMids : isAlong ? 0 : toEq
  const bell = (where: string): readonly string[] => {
    if (bellWay === 0) return []
    const by = across > 0 ? ` by ${Math.round(Math.min(Math.max(size, 1), BELL_END))} dB` : ''
    return [
      `a "parametric-eq"${where} that ${bellWay < 0 ? 'lifts' : 'lowers'} ${HIGHS_AT} Hz${by}`,
    ]
  }
  const forHighs = isKept
    ? bell(' on the mix').map((each) => `${each} keeps its highs`)
    : highsSaid(all, highs, isAlong ? eqOf(knobs.filter(isTheirs)) : bell(' on the mix'))
  const rest = knobs.filter((each) => !isTheirs(each))
  return {
    said: [
      ...lower.map((each) => `${each} fills its sub`),
      ...eqOf(rest, cutAt).map((each) => `${each} brings it nearer`),
      ...forHighs,
    ],
    named: [
      ...[...lower, ...eqOf(knobs, cutAt), ...bell('')],
      ...(highs !== 0 && toEq === 0 ? ['brighter sounds'] : []),
    ],
  }
}

/** What there is to do about the highs, with other sounds where those would take nothing beside the highs further out. */
function highsSaid(all: ProfileReport, highs: number, eq: readonly string[]): readonly string[] {
  if (highs === 0) return []
  const isAlone = [UPPER_MIDS, AIR].some((band) => wayOf(all, band) === -highs)
  const [does, back] = highs < 0 ? ['bring', 'out its highs'] : ['take', 'back its highs']
  if (isAlone) return eq.map((each) => `${each} ${does}s ${back}`)
  const [sounds, filter] =
    highs < 0
      ? ['brighter sounds', 'a filter that opens']
      : ['duller sounds', 'a filter that closes']
  const those = eq.length > 0 ? `${sounds}, ${filter}, or ${eq[0]}` : `${sounds} or ${filter}`
  return [`${those} ${does} ${back}`]
}
