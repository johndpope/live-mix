// A report read beside recordings that a person chose, and not beside an even
// mix. It is laid over a report that is finished: nothing is measured again,
// and the report that is kept with what was made has none of it.

import { listed } from '../names'
import { quoted } from '../say'
import { HELD_HARD } from './heard'
import { listedShort, rounded, signed } from './say'
import {
  BALANCE_BANDS,
  type PieceReport,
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

/** A figure that lies outside what the recordings span. */
export interface Outside {
  readonly figure: string
  /** How far it lies over that, or under it, in dB or LU. Null where all of them have some of it and this one has none. */
  readonly by: number | null
}

/** What a report is read beside, and where it lies outside of that. */
export interface ProfileReport {
  /** What a person calls the recordings. */
  readonly title: string
  /** How many they are. */
  readonly of: number
  /** How far each of `BALANCE_BANDS` lies over or under their middle, in dB. */
  readonly balance: readonly (number | null)[]
  /** What lies outside of what they span, the furthest first. */
  readonly outside: readonly Outside[]
  /** The figures that it has and none of them has, which are held against nothing. Absent where there is none. */
  readonly alone?: readonly string[]
  /** The figures that they have and nobody knows of it, as the loudness of a sound too short for one. Absent where there is none. */
  readonly unknown?: readonly string[]
  /**
   * How much less dense it comes to its last limiter than it has to be, in dB,
   * and how much of that the limiter can take. It has to be as dense as it is
   * now where that is inside of what they span, and else as dense as the edge
   * of that. Set only where it is more than the limiter can take.
   */
  readonly tooHigh?: { readonly by: number; readonly limiter: number }
  /** All that is worth a look in it beside an even mix, where some of that is not so beside these. */
  readonly besideEvenMix?: readonly Remark[]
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

const LOUDNESS = 'loudness'
const RANGE = 'range'
const SIDES = 'sides'
const HIGHS = 'highs'
/** How dense it is: the less, the denser. */
const PEAKS: Figure = {
  ...{ name: 'peaks over loudness', room: 3 },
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
const BANDS: readonly string[] = BALANCE_BANDS.map(([name]) => name)

/**
 * The loudness that a limiter takes along with the peaks grows faster than how
 * far it holds them down: with this power of it. Eleven pieces were held down by
 * 6 to 12 dB, and what 6 dB make of each was worked out from that with it. It
 * lay within a dB of what was measured, which was 2.4 to 5.0 dB.
 */
const LOSS_GROWS = 1.5

/** What is made beside the recordings where there are any, and not beside an even mix. */
const BESIDE: readonly RemarkCode[] = ['too_peaky', 'lopsided', 'dark', 'narrow']
/** Those of them that say no more than that a figure lies outside. */
export const figureRemarks: readonly RemarkCode[] = ['lopsided', 'dark', 'narrow']

/** The lowest that "mix.peak" can be, in dBTP. */
const LOWEST_PEAK = -12
/** What opens a piece that is too narrow, and what brightens one that is too dark. */
const WIDER = '"pan" moves parts aside, and a space opens it'
const BRIGHTER = 'brighter sounds, a filter that opens, or an EQ that lifts "presence" and "air"'
/** So much of what the recordings are called is told in any case. */
const SHORT_NAME = 28

/** What is kept of a recording that was measured. */
export const trackOf = (whole: WholeReport): ProfileTrack => {
  const { loudness, peak, range, width, balance, seconds } = whole
  const overLoudness = loudness === null || peak === null ? null : rounded(peak - loudness)
  return { loudness, range, width, overLoudness, balance, seconds }
}

/** A finished report as it reads beside recordings. */
export function besideProfile(report: Report, { title, tracks }: Profile): Report {
  const its = trackOf(report.whole)
  const remarks = others(report.remarks)
  const spans = FIGURES.map((figure) => spanOf(figure, tracks))
  const outside = FIGURES.flatMap(({ name, room, of }, n) => {
    const by = spans[n] && beyond(of(its), spans[n])
    return by === undefined || by === 0 ? [] : [{ name, by, far: Math.abs(by ?? Infinity) / room }]
  })
  const profile: ProfileReport = {
    ...{ title, of: tracks.length },
    balance: its.balance.map((each, band) => {
      const middle = spans[spans.length - BANDS.length + band]?.middle
      return each === null || middle === undefined ? null : rounded(each - middle)
    }),
    // One that is silent lacks everything, and that is told already.
    outside:
      report.whole.loudest === null
        ? []
        : outside.sort((a, b) => b.far - a.far).map(({ name, by }) => ({ figure: name, by })),
    ...notCompared(its, spans),
    ...tooHighOf(report, tracks),
    ...(remarks.length < report.remarks.length ? { besideEvenMix: report.remarks } : {}),
  }
  return { ...report, remarks: [...remarksBeside(report, profile), ...remarks], profile }
}

/** The same report beside an even mix, as it was before. */
export const besideEvenMix = ({ profile, ...report }: Report): Report =>
  profile ? { ...report, remarks: profile.besideEvenMix ?? others(report.remarks) } : report

// --- What the recordings span --------------------------------------------------------

interface Span {
  readonly low: number
  readonly high: number
  readonly middle: number
  readonly canLack: boolean
}

/**
 * From the lowest of them to the highest, with a room on both sides that is
 * whole around one recording and narrows with each more. Where one of them has
 * none of a figure, a sound can have as little of it as it likes.
 */
function spanOf(
  { room, of, canLack = false }: Figure,
  tracks: Profile['tracks'],
): Span | undefined {
  const known = tracks.flatMap((track) => of(track) ?? []).sort((a, b) => a - b)
  if (known.length === 0) return undefined
  const beside = (room * 2) / (known.length + 1)
  const half = (known.length - 1) / 2
  return {
    low: canLack && known.length < tracks.length ? -Infinity : known[0] - beside,
    high: known[known.length - 1] + beside,
    middle: (known[Math.floor(half)] + known[Math.ceil(half)]) / 2,
    canLack,
  }
}

/** Between which figures a sound lies that is inside of what recordings span. `low` is null where it can have as little of it as it likes. */
export interface ProfileSpan {
  readonly figure: string
  readonly low: number | null
  readonly high: number
}

/** What recordings span of each figure that any of them has. */
export const spansOf = (tracks: Profile['tracks']): readonly ProfileSpan[] =>
  FIGURES.flatMap((figure) => {
    const { low, high } = spanOf(figure, tracks) ?? {}
    if (low === undefined || high === undefined) return []
    const isOpen = low === -Infinity || (figure.name === RANGE && low <= 0)
    return [{ figure: figure.name, low: isOpen ? null : rounded(low), high: rounded(high) }]
  })

/** What a recording has not, by the names of the figures. */
export const lackedBy = (track: ProfileTrack): readonly string[] =>
  FIGURES.flatMap(({ name, of }) => (of(track) === null ? [name] : []))

/** How far a value lies over a span, or under it. Null for none where there has to be some, and 0 for one that is unknown. */
function beyond(value: number | null, { low, high, canLack }: Span): number | null {
  if (value === null) return canLack && low > -Infinity ? null : 0
  return rounded(value > high ? value - high : Math.min(value - low, 0))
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
  if (!piece || before === null || after === null) return {}
  // Where nobody knows it of any of them, the densest is without end, and nothing is said.
  const densest = Math.min(...tracks.map(({ overLoudness }) => overLoudness ?? Infinity))
  if (after < densest) return {}
  const by = rounded(before - Math.min(after, spanOf(PEAKS, tracks)?.high ?? after))
  const lost = Math.max(piece.limited - (before - after), 0)
  const share = Math.min(HELD_HARD / piece.limited, 1)
  const limiter = rounded(HELD_HARD - lost * share ** LOSS_GROWS)
  return by > limiter ? { tooHigh: { by, limiter } } : {}
}

// --- What is worth a look -------------------------------------------------------------

const others = (remarks: readonly Remark[]): readonly Remark[] =>
  remarks.filter(({ code }) => !BESIDE.includes(code))

/** What is worth a look in a sound, without what `profileLines` tells of it. */
export const otherRemarks = ({ profile, remarks }: Report): readonly Remark[] =>
  profile ? others(remarks) : remarks

function remarksBeside({ remarks, whole, piece }: Report, profile: ProfileReport): Remark[] {
  const { title, of, outside } = profile
  const name = quoted(title)
  const over = outside.filter(({ figure, by }) => BANDS.includes(figure) && (by ?? 0) > 0)
  const [highs, sides] = [under(profile, HIGHS), under(profile, SIDES)]
  const words: readonly (readonly [RemarkCode, string | undefined])[] = [
    ['too_peaky', peaksSaid(piece, profile, `${of === 1 ? 'that' : 'those'} of ${name}`)?.[0]],
    [
      'lopsided',
      over.length > 0
        ? `it has more ${listedShort(over.map(({ figure, by }) => `${figure} (${by} dB)`))} than ${name} spans`
        : undefined,
    ],
    [
      'dark',
      highs &&
        `${highs.by === null ? `it has no highs, and ${name} has some` : `its highs lie ${-highs.by} dB under what ${name} spans`}: ${BRIGHTER} bring them out`,
    ],
    [
      'narrow',
      sides &&
        `${sides.by === null ? `left and right are the same, and ${name} has sides` : `its sides lie ${-sides.by} dB under what ${name} spans`}: ${WIDER}`,
    ],
  ]
  // A time that was found for another band says nothing of the one that is told of here.
  const most = whole.balance.indexOf(Math.max(...whole.balance.map((each) => each ?? -Infinity)))
  const isOther = BANDS[most] !== over[0]?.figure
  return words.flatMap(([code, said]) => {
    // Peaks that are too high are heard where they are held down.
    const timed = code === 'too_peaky' ? 'limited' : code
    const at = remarks.find((each) => each.code === timed)?.at
    const isTimed = at !== undefined && !(code === 'lopsided' && isOther)
    return said === undefined ? [] : [{ code, said, ...(isTimed ? { at } : {}) }]
  })
}

/** A figure of which a piece has less than the recordings span, or none. */
const under = ({ outside }: ProfileReport, figure: string): Outside | undefined =>
  outside.find((each) => each.figure === figure && (each.by ?? -1) < 0)

/** How far a figure lies over what the recordings span, or under it. 0 inside. */
const byOf = ({ outside }: ProfileReport, name: string): number =>
  outside.find(({ figure }) => figure === name)?.by ?? 0

/**
 * That the loudness that was asked and the density of the recordings, who are
 * `whom`, are not both to be had by the last limiter alone, and how much is
 * missing: with all there is to say, and as short as it can be said.
 */
function peaksSaid(
  piece: PieceReport | undefined,
  profile: ProfileReport,
  whom: string,
): readonly [whole: string, short: string] | undefined {
  const { tooHigh } = profile
  if (!piece || !tooHigh) return undefined
  const { by, limiter } = tooHigh
  const [what, beside] =
    byOf(profile, PEAKS.name) > 0
      ? [`it is ${by} dB less dense before its last limiter`, ` than ${whom}`]
      : [
          `its last limiter holds ${piece.limited} dB and makes it ${by} dB denser`,
          `, as dense as ${whom}`,
        ]
  const at = `at ${rounded(piece.asked.loudness)} LUFS ${what}`
  const rest = `and ${rounded(by - limiter)} dB to tape or drive`
  return [
    `${at}${beside}: leave ${limiter} dB of that to the limiter, ${rest} on parts, groups or the mix`,
    `${at}: leave ${limiter} dB to the limiter, ${rest}`,
  ]
}

// --- In words ----------------------------------------------------------------------------

/** What the balance of a sound is told beside. */
export function besideWhat({ profile }: Report): string {
  if (!profile) return 'an even mix that is as loud'
  return profile.of === 1 ? 'that recording' : 'their middle'
}

/**
 * What there is to say of the recordings a report is read beside, in one line:
 * how many they are, the codes that an answer names this by, what lies outside
 * of what they span and how far, and what brings the piece among them. The first
 * has all of it, and each of the others less than the one before it, for a text
 * that has no room for that.
 */
export function profileLines(report: Report): readonly string[] {
  const { profile, remarks } = report
  if (!profile) return []
  const { title, of } = profile
  const letters = [...title]
  const short =
    letters.length > SHORT_NAME ? `${letters.slice(0, SHORT_NAME - 3).join('')}...` : title
  const count = of === 1 ? 'one recording alone' : `${of} recordings`
  const its = listed(BESIDE.filter((each) => remarks.some(({ code }) => code === each)))
  const codes = its === '' ? '' : ` (${its})`
  return saidOf(report, profile).flatMap((said) =>
    [title, short].map((name) => `beside ${quoted(name)}, ${count}${codes}: ${said}`),
  )
}

/** What the line says, with less each time: first of what to do, and then of where it lies. */
function saidOf(report: Report, profile: ProfileReport): readonly string[] {
  const { whole, piece } = report
  if (whole.loudest === null) return ['nothing is heard in it, so there is nothing to compare']
  const [peaks, shortPeaks] =
    peaksSaid(piece, profile, profile.of === 1 ? 'that one is' : 'they are') ?? []
  const next = piece ? nextSaid(whole, piece, profile) : []
  const [all, ...fewer] = wheresSaid(profile)
  const joined = (...each: readonly (string | undefined)[]): string =>
    each.filter((one) => one !== undefined).join('; ')
  return [
    ...next.map((_, less) => joined(all, peaks, ...next.slice(0, next.length - less))),
    joined(all, peaks),
    ...[all, ...fewer].map((where) => joined(where, shortPeaks)),
  ]
}

/** What brings a piece among the recordings, where there is something that does, the shortest first. */
const nextSaid = (
  whole: WholeReport,
  piece: PieceReport,
  profile: ProfileReport,
): readonly string[] => [
  ...levelSaid(whole, piece, profile),
  ...(under(profile, SIDES) ? [WIDER] : []),
  ...(under(profile, HIGHS) ? [`${BRIGHTER} bring out its highs`] : []),
]

/** What brings it to their loudness and density. By its last limiter it gets no denser where that holds hard already. */
function levelSaid(
  { peak }: WholeReport,
  { limited, asked }: PieceReport,
  profile: ProfileReport,
): readonly string[] {
  const loudness = byOf(profile, LOUDNESS)
  const isLoose = byOf(profile, PEAKS.name) > 0
  if (loudness > 0) return ['a lower "mix.loudness" makes it quieter']
  if (limited > HELD_HARD) return []
  if (loudness < 0) {
    const denser = isLoose ? ', and denser once its peaks come to "mix.peak"' : ''
    return [`a higher "mix.loudness" makes it louder${denser}`]
  }
  // Until it is under the peaks that the piece has, nothing changes.
  const highest = Math.min(peak ?? -Infinity, asked.peak)
  return isLoose && highest > LOWEST_PEAK
    ? [`a "mix.peak" under ${highest.toFixed(1)} dBTP makes it denser`]
    : []
}

/** What the figures of a list count. The others are in dB. */
const UNITS: Readonly<Record<string, string>> = {
  ...{ loudness: 'LUFS', [RANGE]: 'LU', [SIDES]: 'dB beside the middle' },
}

/** What recordings span, in one line. */
export function spansSaid(tracks: Profile['tracks']): string {
  const said = ({ figure, low, high }: ProfileSpan): string => `${figure} ${low ?? 'up'} to ${high}`
  const spans = spansOf(tracks)
  const bands = spans.filter(({ figure }) => BANDS.includes(figure))
  return [
    ...spans.flatMap((span) =>
      bands.includes(span) ? [] : [`${said(span)} ${UNITS[span.figure] ?? 'dB'}`],
    ),
    `and beside an even mix ${bands.map(said).join(', ')} dB`,
  ].join(', ')
}

/** Where it lies beside the recordings: all of it, and then with a figure less each time, down to how many they are. */
function wheresSaid({
  of,
  outside,
  alone = [],
  unknown = [],
}: ProfileReport): readonly [string, ...string[]] {
  const without = alone.length + unknown.length
  const inside = `inside all that ${without > 0 ? 'can be compared' : of === 1 ? 'it spans' : 'they span'}`
  const named = [
    ...(alone.length > 0 ? [`it alone has ${listed(alone)}`] : []),
    ...(unknown.length > 0 ? [`it has no ${listed(unknown, 'or')}`] : []),
  ]
  const counted = without > 0 ? [`${without} cannot be compared`] : []
  const said = outside.map(({ figure, by }) =>
    by === null ? `${figure} (none)` : `${figure} ${signed(by)}`,
  )
  const lies = (less: number): string => {
    if (outside.length === 0) return inside
    const most = outside.length - less
    if (most === 0) return `outside in ${less} figures`
    // What it has none of stands first, so the last that is named has a number if any has.
    const unit = outside[most - 1].by === null ? '' : ' dB'
    return less === 0
      ? `outside in ${listed(said)}${unit}`
      : `outside in ${said.slice(0, most).join(', ')}${unit} and ${less} more`
  }
  return [
    [lies(0), ...named].join('; '),
    // One alone is named as shortly as it is counted.
    ...Array.from({ length: outside.length > 1 ? outside.length + 1 : 1 }, (_, less) =>
      [lies(less), ...counted].join('; '),
    ),
  ]
}
