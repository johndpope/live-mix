// A report read beside recordings that a person chose, and not beside an even
// mix. It is laid over a report that is finished: nothing is measured again,
// and the report that is kept with what was made has none of it.

import { type JsonValue, sameJson } from '../../core/json'
import { quoted } from '../say'
import { HELD_HARD } from './heard'
import { lessToHold, peaksOf, sidesOf, tonesOf } from './nearer'
import {
  AIR,
  BAND_ROOM,
  type Figure,
  HIGHS,
  isLouder,
  LOUDNESS,
  type Past,
  PEAKS,
  type Profile,
  type ProfileReport,
  type ProfileTrack,
  RANGE,
  roomBeside,
  SIDES,
  UPPER_MIDS,
  wayOf,
} from './profile-figures'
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
