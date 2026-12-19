// What brings a piece nearer to the recordings that it is read beside: what there
// is to do about each figure that lies outside, how far that goes, and what it does
// to the figures beside it. How far each of them goes was tried, and
// docs/report.md says in how many tries.

import { listed } from '../names'
import { HELD_HARD } from './heard'
import {
  AIR,
  BAND_ROOM,
  BASS,
  byOf,
  HIGHS,
  LOUDNESS,
  LOW_MIDS,
  PEAKS,
  type ProfileReport,
  roomBeside,
  SIDES,
  SUB,
  UPPER_MIDS,
  wayOf,
} from './profile-figures'
import { rounded } from './say'
import { type PieceReport, type Report } from './types'

/** The lowest that "mix.peak" can be, in dBTP. */
const LOWEST_PEAK = -12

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

/**
 * What leaves the last limiter less to do at the loudness a piece has, for
 * several and for one that does it. One that is denser than the recordings has
 * to get no denser, so its peaks need more room.
 */
export const lessToHold = (profile: ProfileReport, several: string, one: string): string =>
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
export function sidesOf(profile: ProfileReport, piece?: PieceReport): Remedy | undefined {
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
export function tonesOf(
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
