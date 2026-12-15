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
  /**
   * By how much its peaks are too high to make it as dense as the densest of
   * them, in dB, and how much of that the last limiter can take. Set only where
   * it is more than that.
   */
  readonly tooHigh?: { readonly by: number; readonly limiter: number }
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

const PEAKS = 'peaks over loudness'
const RANGE = 'range'
const SIDES = 'sides'
const HIGHS = 'highs'
/**
 * What is held against them. A band has as much room beside one recording as
 * beside an even mix, and the others about as much as pieces of one kind
 * differ. Of sixty that were made to see it, ten kinds of six, 45 lie outside
 * in one figure at most beside the five others of their kind. Beside the six
 * of another kind it is three figures or more in 472 of 540.
 */
const FIGURES: readonly Figure[] = [
  { name: 'loudness', room: 3, of: ({ loudness }) => loudness },
  { name: PEAKS, room: 3, of: ({ overLoudness }) => overLoudness },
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

/**
 * The longest line about the recordings, in characters, and the codes in it come
 * on top of that. With such a line, and with what the balance is told beside, a
 * report is no more than 250 longer without them.
 */
const LONGEST_LINE = 248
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
    ...tooHighOf(report, tracks),
  }
  return {
    ...report,
    remarks: [...remarksBeside(report, profile), ...others(report.remarks)],
    profile,
  }
}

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

/**
 * By how much the peaks of a piece are too high, where the last limiter cannot
 * take all of it. The recordings went through one as well, so the 6 dB that it
 * can hold without a word are no lack. They are worth less than that, by the
 * loudness that goes along, and the piece itself shows how much goes along.
 */
function tooHighOf(
  { whole, piece }: Report,
  tracks: Profile['tracks'],
): Pick<ProfileReport, 'tooHigh'> {
  const before = piece?.overLoudness ?? null
  const after = trackOf(whole).overLoudness
  if (!piece || before === null || after === null) return {}
  // Where nobody knows it of any of them, this is without end, and nothing is said.
  const densest = Math.min(...tracks.flatMap(({ overLoudness }) => overLoudness ?? []))
  const by = rounded(before - densest)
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
  const under = (figure: string): Outside | undefined =>
    outside.find((each) => each.figure === figure && (each.by ?? -1) < 0)
  const [highs, sides] = [under(HIGHS), under(SIDES)]
  const words: readonly (readonly [RemarkCode, string | undefined])[] = [
    ['too_peaky', peaksSaid(piece, profile, `${of === 1 ? 'that of' : 'the densest of'} ${name}`)],
    [
      'lopsided',
      over.length > 0
        ? `it has more ${listedShort(over.map(({ figure, by }) => `${figure} (${by} dB)`))} than ${name} spans`
        : undefined,
    ],
    [
      'dark',
      highs &&
        `${highs.by === null ? `it has no highs, and ${name} has some` : `its highs lie ${-highs.by} dB under what ${name} spans`}: brighter sounds, a filter that opens, or an EQ that lifts "presence" and "air" bring them out`,
    ],
    [
      'narrow',
      sides &&
        `${sides.by === null ? `left and right are the same, and ${name} has sides` : `its sides lie ${-sides.by} dB under what ${name} spans`}: "pan" moves parts aside, and a space opens it`,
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

/** That the loudness that was asked cannot be had as dense as the recordings are, and how much is missing. */
const peaksSaid = (
  piece: PieceReport | undefined,
  { tooHigh }: ProfileReport,
  densest: string,
): string | undefined =>
  piece && tooHigh !== undefined
    ? `at ${rounded(piece.asked.loudness)} LUFS its peaks are ${tooHigh.by} dB too high to be as dense as ${densest}: ${tooHigh.limiter} for the last limiter, ${rounded(tooHigh.by - tooHigh.limiter)} for tape or drive on parts, groups or the mix`
    : undefined

// --- In words ----------------------------------------------------------------------------

/** What the balance of a sound is told beside. */
export function besideWhat({ profile }: Report): string {
  if (!profile) return 'an even mix that is as loud'
  return profile.of === 1 ? 'that recording' : 'their middle'
}

/**
 * What there is to say of the recordings a report is read beside, in one line:
 * how many they are, the codes that an answer names this by, what lies outside
 * of what they span and how far, and what makes it as dense as they are. Where
 * not all of it has room, what lies furthest outside is named, and the rest is
 * counted.
 */
export function profileLines(report: Report): readonly string[] {
  const { profile, piece, remarks } = report
  if (!profile) return []
  const { title, of, outside } = profile
  const peaks = peaksSaid(piece, profile, of === 1 ? 'that' : 'the densest')
  const isLoose = outside.some(({ figure, by }) => figure === PEAKS && (by ?? 0) > 0)
  const denser = peaks ?? (piece && isLoose ? 'a lower "mix.peak" makes it denser' : undefined)
  // Where its peaks lie is told with how much has to come off them.
  const figures = outside.filter(({ figure }) => peaks === undefined || figure !== PEAKS)
  const letters = [...title]
  const short =
    letters.length > SHORT_NAME ? `${letters.slice(0, SHORT_NAME - 3).join('')}...` : title
  const its = listed(BESIDE.filter((each) => remarks.some(({ code }) => code === each)))
  const codes = its === '' ? '' : ` (${its})`
  const lines = wheresSaid(report, figures).flatMap((where) =>
    [title, short].map((name) => {
      const count = of === 1 ? 'one recording alone' : `${of} recordings`
      const said = [where, denser].filter((each) => each !== undefined).join('; ')
      return `beside ${quoted(name)}, ${count}${codes}: ${said}`
    }),
  )
  const room = LONGEST_LINE + codes.length
  return [lines.find(({ length }) => length <= room) ?? lines[lines.length - 1]]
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

/** Where it lies beside the recordings: all of it, and then with a figure less each time. */
function wheresSaid(
  { whole, profile }: Report,
  figures: readonly Outside[],
): readonly (string | undefined)[] {
  if (whole.loudest === null) return ['nothing is heard in it, so there is nothing to compare']
  if (profile?.outside.length === 0) {
    return [`inside all that ${profile.of === 1 ? 'it spans' : 'they span'}`]
  }
  if (figures.length === 0) return [undefined]
  const said = figures.map(({ figure, by }) =>
    by === null ? `${figure} (none)` : `${figure} ${signed(by)}`,
  )
  return figures.map((_, less) => {
    const most = figures.length - less
    // What it has none of stands first, so the last that is named has a number if any has.
    const unit = figures[most - 1].by === null ? '' : ' dB'
    return less === 0
      ? `outside in ${listed(said)}${unit}`
      : `outside in ${said.slice(0, most).join(', ')}${unit} and ${less} more`
  })
}
