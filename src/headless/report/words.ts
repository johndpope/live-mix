// A report as text, for whoever made the sound and cannot hear it. What is
// wrong comes first and with what answers it, then the figures, then what may
// be looked at. It has to be read in one go and paid for at every render, so
// it stays near 2,500 characters for a piece of eight parts: what is left out
// of it is in the report itself.

import { listed } from '../names'
import { STOCK_DEVICES } from '../piece/sounds'
import { counted } from '../say'
import { atOnceIn, heardBeforeIn } from './at-once'
import { type Compared, NOTHING, problemNamed } from './compare'
import { type GameReport, type ToMend } from './game'
import { clockOf, gameLines, stretchLine } from './game-words'
import { toldInFull, twelveLine } from './harmony-words'
import { leftLines } from './left-words'
import { mendLines } from './mend-words'
import { whenSaid } from './moments'
import { throughSaid } from './on-mix'
import { type Outline } from './outline'
import { pedalSaid } from './pedals'
import { besideEvenMix, canComeDown, otherRemarks } from './profile'
import { type BesideThem, besideWhat, leftBeside, profileTold } from './profile-words'
import { clock, isHeard, listedShort, short, signed } from './say'
import {
  inTurn,
  isConfirmed,
  isFine,
  type SaidBefore,
  saidShort,
  saidWhen,
  seldomSaid,
} from './score'
import {
  BALANCE_BANDS,
  type FigureOutline,
  type PartOutline,
  type PartReport,
  type PieceOutline,
  type PieceReport,
  type Problem,
  type Remark,
  type Report,
  type SectionOutline,
  type SectionReport,
} from './types'
import { type HeardOf, unseenLines } from './unseen'

/** How many problems and remarks are told in full. */
const IN_FULL = 3
/** The same of the remarks on a rehearsal: each is of another sound of the game. */
const OF_A_GAME = 8
/** From how long on a report has no room for the places of what they heard, in characters. */
const LONGEST = 3800
/** How much longer a report may be beside recordings than it is beside an even mix, in characters. */
const LONGER = 250
/** A change longer than this is told in words alone, in characters. */
const LONGEST_TRY = 400
/** From how often the least that is heard of it on a part is clear, and from where on it stands behind the others. */
const CLEAR = 3.5
const BEHIND = 1.4
/** What is no further apart than this is as loud each time it is played, in dB: a hand and what rings on from before make so much. */
const AS_LOUD = 1.5
/** What a problem of the tones says names its worst place itself: `in A, bar 3, beat 1 (0:12)`. */
const HAS_TIME = /\(\d+:\d\d\)/
/** From how much on the lift of a piece that its last step took is told, in dB. */
const LIFT_LOST = 1.5
/** Where all of what is only named stands, of something that was made here and is kept in a folder. */
const KEPT_WHOLE = ', whole under "report" in the .json beside its file'

/**
 * What is said last of a sound that was not made here. A finished mix in which
 * no problem is found is easily taken for a good one, and most of what a person
 * complains of is in nothing that is measured.
 */
const NOT_HEARD_HERE =
  'This was measured, and not heard. Nobody looked at its notes, at its timing, or for noise and clicks in it.'

/** Another sound that this one is set against: its name, and what `compareReports` found. */
export interface Against {
  readonly name: string
  readonly changes: readonly string[]
}

export interface WordsOptions extends SaidBefore, HeardOf {
  /** The one it was changed from. */
  readonly since?: Against
  /** Any other one. */
  readonly beside?: Against
  /** It was not made here, so nobody is asked to change it. */
  readonly found?: boolean
  /** The report is kept whole beside its file, where what this leaves out can be read. */
  readonly kept?: boolean
  /**
   * Whether it names all that nobody looked at, and not the notes in recordings
   * alone. Unless that is said, it does for a piece that is changed from no other.
   */
  readonly allUnseen?: boolean
  /** What there is to put right that nobody measured. It is told once, and so it is no part of the report. */
  readonly toMend?: readonly ToMend[]
  /** The report on all of a piece, where this one can be on a stretch of it: what nobody looked at is known from there. */
  readonly cutFrom?: Report
}

/**
 * A report as text. Where they heard each of many things at some of its times, it says as much of
 * that as there is room for. One that is too long without the places as well has every one.
 */
export function reportText(report: Report, options: WordsOptions = {}): string {
  const its = saidOnce(report, options)
  const text = roomiest(its, options)
  if (text.length < LONGEST) return text
  const without = roomiest(its, { ...options, isWithoutPlaces: true })
  return without.length < LONGEST ? without : text
}

/** The report without what a numbered line says already, with what to do about it. */
function saidOnce(report: Report, { toMend = [] }: WordsOptions): Report {
  const said = new Set(toMend.flatMap(({ offBeat = [] }) => offBeat))
  if (said.size === 0) return report
  const isSaid = ({ code, parts = [] }: Remark): boolean =>
    code === 'off_the_beat' && parts.length > 0 && parts.every((part) => said.has(part))
  return { ...report, remarks: report.remarks.filter((its) => !isSaid(its)) }
}

/** The same with as much of the recordings that it is read beside as there is room for. */
function roomiest(report: Report, options: WordsOptions): string {
  const texts = profileTold(report, options).map((each) => textOf(report, options, each))
  if (texts.length === 0) return textOf(report, options)
  // What they said of it stands behind that in any case, and takes none of the room for the rest.
  const besides = otherRemarks(report)
  const said = report.remarks
    .filter((its) => !besides.includes(its))
    .map((its) => saidWhen(its, options))
  const most = textOf(besideEvenMix(report), options).length + LONGER + said.join('').length
  return texts.find((text) => text.length <= most) ?? texts[texts.length - 1]
}

function textOf(report: Report, options: WordsOptions, besideThem?: BesideThem): string {
  const {
    since,
    beside,
    found: foundHere = false,
    kept = false,
    heard,
    toMend = [],
    ...before
  } = options
  const { title, problems, piece, game, credits } = report
  const { allUnseen = piece !== undefined && !since, cutFrom = report } = options
  const mends = [...toMend, ...(game?.toMend ?? [])]
  const some = [
    ...(problems.length > 0 ? [counted(problems.length, 'problem')] : []),
    ...(mends.length > 0
      ? [`${counted(mends.length, 'thing')} to put right${game ? ' in its bank' : ''}`]
      : []),
  ]
  const found = some.length === 0 ? 'no problem found' : some.join(' and ')
  // What is wrong and left to answer comes before what is only worth a look.
  const isLeft = problems.some((its) => !isFine(its, before))
  const codes = isLeft ? [] : [...heardBeforeIn(report, before), ...atOnceIn(report, before)]
  const first =
    codes.length === 0
      ? ''
      : `, ${besideThem?.found ? 'and' : 'but'} look at ${listed(codes)} first`
  // Where the rest of the problems has said where that is, it need not be said again.
  const isCut = toldInFull(problems, IN_FULL).length < problems.length
  const restOf = isCut ? ' there' : KEPT_WHOLE
  const figures = [
    ...wholeLines(report, besideThem?.line),
    ...(piece
      ? [
          ...leftLines(piece),
          ...['', ...sectionLines(piece), '', ...partLines(piece, report.whole.loudness)],
          ...levelLines(piece),
          ...twelveLine(piece),
        ]
      : [...(game ? stretchLine(game) : []), ...overTime(report)]),
    ...(game ? gameLines(game) : []),
    ...remarkLines(
      otherRemarks(report),
      kept ? restOf : ' in the report',
      before,
      game ? OF_A_GAME : besideThem?.others,
    ),
  ]
  return [
    `${title}: ${found}${besideThem?.found ?? ''}${first}. ${aboutIt(report)}`,
    ...problemLines(problems, before, { where: kept ? KEPT_WHOLE : '', game }),
    ...mendLines(mends, { after: toldInFull(problems, IN_FULL).length }),
    // One that is silent has none.
    ...(figures.length > 0 ? ['', ...figures] : []),
    ...(since ? ['', againstLine('since', since)] : []),
    ...(beside ? ['', againstLine('beside', beside)] : []),
    ...(credits ? ['', `to be said wherever it is heard: ${credits.join('; ')}`] : []),
    '',
    ...(foundHere ? [] : unseenLines(cutFrom, options, allUnseen)),
    heard ??
      (foundHere
        ? NOT_HEARD_HERE
        : askedOf(report, before, { nearer: besideThem?.nearer, isMend: mends.length > 0 })),
  ].join('\n')
}

/** What a piece comes to, as text, before any of it is made into sound, with what they said before of what it says. */
export function outlineText(
  { title, seconds, piece, remarks }: Outline,
  before: SaidBefore = {},
): string {
  const { through, asked } = piece
  return [
    `${title}: ${lengthOf(seconds)}, ${aboutPiece(piece)}`,
    ...(through
      ? [
          `mix: ${throughSaid(through)}, for ${asked.loudness} LUFS and no peak over ${asked.peak} dBTP`,
        ]
      : []),
    '',
    ...sectionLines(piece),
    '',
    ...partLines(piece, null),
    ...remarkLines(remarks, '', before),
  ].join('\n')
}

/**
 * What is asked last. Nobody listens before what is wrong is put right, but for
 * what is fine by them, and before it is nearer to recordings that it lies outside
 * of, where the text says what brings it `nearer`. And nobody listens again before
 * what they heard is answered: they called that wrong, so it is not meant.
 */
function askedOf(
  report: Report,
  before: SaidBefore,
  { nearer = false, isMend = false }: { readonly nearer?: boolean; readonly isMend?: boolean } = {},
): string {
  const { problems, remarks } = report
  // What they said of themselves is no news to them.
  const known = heardBeforeIn(report, before)
  const isMore = remarks.some((its) => !isFine(its, before) && !known.includes(its.code))
  const isOutside = nearer && (leftBeside(report, before)?.outside.length ?? 0) > 0
  const measured = 'This was measured, and nobody has heard it.'
  const left = problems.filter((its) => !isFine(its, before))
  const isSome = left.length > 0 && left.length < problems.length
  const named = [
    ...(left.length > 0 && !isSome ? ['the problems'] : []),
    ...(isMend ? ['what is to be put right'] : []),
    ...known,
  ]
  const atOnce = atOnceIn(report, before)
  const answers = [
    ...(isSome ? ['the problems, but for those the person said are fine'] : []),
    ...(named.length > 0 ? [listed(named)] : []),
    ...(atOnce.length > 0 ? [`${listed(atOnce)} unless that is meant`] : []),
  ]
  if (answers.length === 0 && !isOutside) {
    return `${measured} ${ASKS[isMore ? 'above' : 'alone']}`
  }
  const isLong = isSome || answers.length > 1 || named.length > 1
  const first =
    answers.length === 0
      ? 'Bring it nearer'
      : `Answer ${answers.join(', and ')}${isOutside ? `${isLong ? ',' : ''} and bring it nearer` : ''}`
  // What is to be brought nearer is what was worth a look, so there is nothing beside it to tell.
  const tell = isMore && answers.length > 0 ? ', and say what is left' : ''
  return `${measured} ${first}, in three rounds at most, then ask the person to listen${tell}.`
}

/** What a report asks for that finds nothing to put right: with nothing else in it, and with what is worth a look above. */
export const ASKS = {
  alone: 'Ask the person to listen before you change more.',
  above: 'Ask the person to listen, and say what is above.',
}

/** What is left, and then what is fine by them: that comes after all else, so that what is told in full is what is left. */
const leftAndFine = <T extends Problem | Remark>(
  all: readonly T[],
  before: SaidBefore,
): readonly (readonly T[])[] => [
  all.filter((its) => !isFine(its, before)),
  all.filter((its) => isFine(its, before)),
]

function lengthOf(seconds: number): string {
  if (seconds >= 60) return clock(seconds)
  return `${seconds < 1 ? Number(seconds.toPrecision(2)) : seconds.toFixed(1)} s`
}

const aboutIt = ({ whole: { seconds, channels, sampleRate }, piece }: Report): string =>
  `${lengthOf(seconds)}, ${piece ? aboutPiece(piece) : `${counted(channels, 'channel')}, ${sampleRate / 1000} kHz`}`

function aboutPiece({ bars, tempo: [from, to], key, loop }: PieceOutline): string {
  return [
    ...[counted(bars, 'bar'), `${from === to ? from : `${from} to ${to}`} BPM`],
    ...(key === null ? [] : [key]),
    ...(loop ? ['goes round'] : []),
  ].join(', ')
}

/** When a problem is heard worst. Its times are those of its file, and a stretch of a game is told by its script. */
function heardAt({ code, at = [] }: Problem, game: GameReport | undefined): string {
  if (at.length === 0 || !game?.stretch) return whenSaid({ code, at })
  const [from] = game.stretch
  const inScript = at.map((each) => ({ ...each, seconds: each.seconds + from }))
  return `${whenSaid({ code, at: inScript })}${clockOf(game)}`
}

/**
 * What is wrong, each with what answers it. `where` is where the rest of it can
 * be read, where that is known, and `game` the game that they are of.
 */
export function problemLines(
  problems: readonly Problem[],
  before: SaidBefore = {},
  { where = '', game }: { readonly where?: string; readonly game?: GameReport } = {},
): string[] {
  const all = leftAndFine(problems, before).flat()
  const told = leftAndFine(toldInFull(all, IN_FULL), before).flat()
  const lines = told.flatMap((problem, index) => {
    const { code, said, try: change, how } = problem
    const when = HAS_TIME.test(said) ? '' : heardAt(problem, game)
    const line = `${index + 1}. ${code}: ${said}${when}${saidWhen(problem, before)}`
    // What is fine by them stays as it is, so no change to it is told.
    if (isFine(problem, before)) return [line]
    const written = change ? JSON.stringify(change) : ''
    const short = written !== '' && written.length <= LONGEST_TRY
    return [
      line,
      ...(short ? [`   change: ${written}`] : []),
      ...(how === undefined ? [] : [`   ${how}`]),
    ]
  })
  const rest = all
    .filter((each) => !told.includes(each))
    .map((its) => `${problemNamed(its)}${saidShort(its, before)}`)
  return rest.length > 0 ? [...lines, `and${where}: ${listedShort(rest, 8)}`] : lines
}

function wholeLines(report: Report, besideThem: string | undefined): string[] {
  const { whole, piece } = report
  const { loudness, loudest, momentary = null, peak, range, width } = whole
  const { balance } = report.profile ?? whole
  const of = (value: number | null, said: (value: string) => string): string[] =>
    value === null ? [] : [said(value.toFixed(1))]
  const known = balance.flatMap((each, band) =>
    each === null ? [] : [`${BALANCE_BANDS[band][0]} ${signed(each)}`],
  )
  const figures = [
    ...of(loudness, (lufs) => `${lufs} LUFS${piece ? ` (asked ${piece.asked.loudness})` : ''}`),
    ...(piece ? [] : of(loudest, (lufs) => `loudest moment ${lufs} LUFS over 50 ms`)),
    ...(piece ? [] : of(momentary, (lufs) => `${lufs} over 400 ms`)),
    ...of(peak, (db) => `peak ${db} dBTP`),
    ...(piece && peak !== null ? [heldDownSaid(piece.limited)] : []),
    ...of(range, (lu) => `range ${lu} LU`),
    ...(width === null
      ? []
      : [`sides ${Math.abs(width).toFixed(1)} dB ${width > 0 ? 'over' : 'under'} the middle`]),
  ]
  return [
    ...(figures.length > 0 ? [`whole: ${figures.join(', ')}`] : []),
    ...liftLine(report),
    ...(piece?.through ? [`mix: ${throughSaid(piece.through)}`] : []),
    ...(besideThem === undefined ? [] : [besideThem]),
    ...(known.length > 1
      ? [`balance, in dB beside ${besideWhat(report)}: ${known.join(', ')}`]
      : []),
  ]
}

/** How far the limiter at the end holds the peaks down. That it holds none is told too: nobody has to wonder whether it was measured. */
const heldDownSaid = (limited: number): string =>
  limited > 0 ? `peaks held down ${limited.toFixed(1)} dB` : 'peaks held down: none'

/** What the last step took from its big sections, where that is much, and what gives it back. */
function liftLine(report: Report): string[] {
  const { liftLost: lost = 0 } = report.piece ?? {}
  if (lost < LIFT_LOST) return []
  const less = canComeDown(report) ? 'ask for a lower "mix.loudness", or ' : ''
  return [
    `lift: holding its peaks down took ${lost.toFixed(1)} dB from how far its loudest two seconds stand over the rest: ${less}hold them down in the parts they come from`,
  ]
}

/** How loud it is as it goes on, by its own seconds, or by those of the script that it is a stretch of. */
const overTime = ({ stretches = [], game }: Report): string[] => {
  const [from] = game?.stretch ?? [0]
  const each = stretches.map(
    ({ startSec, loudness }) => `${clock(from + startSec)} ${loudness?.toFixed(1) ?? 'silent'}`,
  )
  return each.length === 0 ? [] : [`over time, in LUFS: ${each.join(', ')}`]
}

/** Whether a piece was made into sound: the tables of one that was not lack what is measured. */
const isMeasured = (piece: PieceOutline | PieceReport): piece is PieceReport => 'limited' in piece

const row = (...cells: readonly string[]): string => cells.join(' | ')

const lufs = (loudness: number | null): string => loudness?.toFixed(1) ?? 'silent'

/**
 * How loud a section is, or a part in it: one figure where that is about as loud
 * each time it is played. Where something moves over the whole piece it is not.
 * Then it is the two times that are furthest apart, the first of them first.
 */
function eachTime(
  times: readonly (number | null)[],
  said: (loudness: number | null) => string,
): string {
  const levels = times.map((each) => each ?? -Infinity)
  const [least, most] = [Math.min(...levels), Math.max(...levels)]
  // All of them can be silent.
  if (least === most || most - least <= AS_LOUD) return said(times[0])
  return [least, most]
    .map((each) => levels.indexOf(each))
    .sort((a, b) => a - b)
    .map((time) => said(times[time]))
    .join(' to ')
}

/** One line for each section, wherever it is played. */
function sectionLines(piece: PieceOutline | PieceReport): string[] {
  const { sections, parts } = piece
  const names = [...new Set(sections.map(({ name }) => name))]
  const loudness = (name: string): string[] => {
    if (!isMeasured(piece)) return []
    const times = piece.sections.filter((each) => each.name === name)
    return [
      eachTime(
        times.map((each) => each.loudness),
        lufs,
      ),
    ]
  }
  return [
    row(
      ...['section', 'bars', 'starts', ...(isMeasured(piece) ? ['LUFS'] : [])],
      ...['notes a bar', 'plays'],
    ),
    ...names.map((name) => {
      const places = sections.filter((each) => each.name === name)
      const [{ bars, notesPerBar, parts: plays }] = places
      const starts = places.map(({ bar, startSec }) => `bar ${bar} (${clock(startSec)})`)
      return row(
        ...[short(name), String(bars), listedShort(starts, 3), ...loudness(name)],
        ...[notesPerBar.toFixed(notesPerBar < 10 ? 1 : 0), whoPlays(plays, parts)],
      )
    }),
  ]
}

/** The parts of a section, or the ones that rest in it where those are fewer. */
function whoPlays(plays: SectionOutline['parts'], parts: readonly PartOutline[]): string {
  const rest = parts.flatMap(({ name }) => (plays.includes(name) ? [] : [name]))
  if (plays.length === 0) return 'nobody'
  if (rest.length === 0) return plays.length > 1 ? 'all' : plays[0]
  return rest.length < plays.length && plays.length > 2
    ? `all but ${listedShort(rest, 6)}`
    : listedShort(plays, 6)
}

/** One line for each part: how it measures beside the `whole`, or the level it has where nothing is measured. Its pedal is a line under it, and so is what its kick rings on where that changes. */
function partLines(piece: PieceOutline | PieceReport, whole: number | null): string[] {
  const line = (
    part: PartOutline & Partial<PartReport>,
    ...measured: readonly string[]
  ): string[] => [
    row(
      ...[short(part.name), soundSaid(part), part.role, ...measured],
      ...[strikes(part), playsFrom(part)],
      barsOf(part),
    ),
    ...(part.pedal ? [`  pedal: ${pedalSaid(part.pedal)}`] : []),
    ...(part.kick ? [`  kick rings on: ${kickSaid(part.kick)}`] : []),
  ]
  const head = (...measured: readonly string[]): string =>
    row('part', 'sound', 'role', ...measured, 'notes', 'what', 'bars')
  return isMeasured(piece)
    ? [
        head('LUFS', 'heard'),
        ...piece.parts.flatMap((part) => line(part, loudAs(part), heardAs(part, whole))),
      ]
    : [head('level'), ...piece.parts.flatMap((part) => line(part, signed(part.level)))]
}

/** `F1 in A and C, F1 and then G1 in B`: the sections in which it rings on the same are told together. */
function kickSaid(kick: NonNullable<PartReport['kick']>): string {
  const [note, another] = new Set(kick.flatMap(({ on }) => on))
  if (another === undefined) return `${note} all along`
  const sections = new Map<string, string[]>()
  for (const { section, on } of kick) {
    const notes = on.length > 3 ? listedShort(on, 3) : on.join(' and then ')
    sections.set(notes, [...(sections.get(notes) ?? []), short(section)])
  }
  return [...sections].map(([notes, names]) => `${notes} in ${listedShort(names)}`).join(', ')
}

/** How loud a part is, and where its ticks stand out of all else, which that does not say. */
function loudAs({ loudness, withSpaces, peaks }: PartReport): string {
  const inAll = withSpaces === undefined ? '' : `, ${lufs(withSpaces)} with its spaces`
  const ticks = peaks ? `, peaks ${peaks.over} dB over the rest in ${short(peaks.section)}` : ''
  return `${lufs(loudness)}${inAll}${ticks}`
}

/**
 * What a part plays, by the name under which that alone is turned down and
 * tried: an instrument with its preset, also where it is the one it comes with,
 * for its own name is that of all its presets. A name that is cut short leads
 * nowhere, so this one never is.
 */
const soundSaid = ({ sound, preset }: PartOutline): string =>
  preset && STOCK_DEVICES.describe(sound)?.category === 'instrument' ? `${sound}: ${preset}` : sound

/** How clear a part is beside the others. */
function heardAs({ loudness, withSpaces, heard }: PartReport, whole: number | null): string {
  if (!isHeard(withSpaces ?? loudness, whole)) return 'not'
  return heard >= CLEAR ? 'clear' : heard >= BEHIND ? 'behind' : 'faint'
}

/**
 * How loud each part is in each section, which is what a mix is made by. In a
 * piece of one section the table of the parts has it already.
 */
function levelLines({ sections, parts }: PieceReport): string[] {
  const names = [...new Set(sections.map(({ name }) => name))]
  if (names.length < 2) return []
  const levels = names.map((name) =>
    sections.filter((each) => each.name === name).map((each) => each.levels),
  )
  const level = (name: string, times: readonly SectionReport['levels'][]): string => {
    const its = times.flatMap((at) => (Object.hasOwn(at, name) ? [at[name]] : []))
    if (its.length === 0) return '.'
    return eachTime(its, (db) => (db === null ? 'silent' : String(Math.round(db))))
  }
  return [
    '',
    'each part in each section, in dB beside the whole of it:',
    row('part', ...names.map(short)),
    ...parts.map(({ name }) => row(short(name), ...levels.map((times) => level(name, times)))),
  ]
}

function strikes({ notes, pieces = 0, inside = 0 }: PartOutline & Partial<PartReport>): string {
  if (pieces === 0) return notes > 0 ? String(notes) : 'held'
  const all = listed([...(notes > 0 ? [String(notes)] : []), counted(pieces, 'piece')])
  return inside === 0
    ? all
    : `${all}, ${inside} ${inside === 1 ? 'begins' : 'begin'} inside a phrase`
}

function playsFrom({ range, drums = [] }: PartOutline): string {
  if (range) return range[0] === range[1] ? range[0] : range.join(' to ')
  return drums.length === 0 ? '-' : listedShort(drums, 3)
}

/** In how many bars it plays, how many of those are unlike each other, and the rhythm that goes round in them. */
function barsOf({ bars, different, figure }: PartOutline): string {
  if (bars < 2) return String(bars)
  if (different === 1) return `${bars}, all alike`
  return `${bars}, ${different} different${figure ? `, ${figureSaid(figure)}` : ''}`
}

/** A figure of so many bars, or several where each section has its own, and how often it comes back where that is not all the time. */
function figureSaid({ bars, stretches, near, again }: FigureOutline): string {
  const back = Math.max(near, again)
  const said = `${bars}-bar ${again > near ? 'figures' : 'figure'}`
  return back < stretches ? `${said} ${back} of ${stretches}` : said
}

/**
 * What may be looked at. `where` is where the rest of it is, when that can be
 * read. Then it was made into sound, and the codes stand over it: a person can
 * answer it, and an answer names what it is on by its code. There is `room` for so
 * many of them in full. What the person heard comes first, and is told in full
 * where there is no room for anything else.
 */
function remarkLines(
  remarks: readonly Remark[],
  where: string,
  before: SaidBefore = {},
  room = IN_FULL,
): string[] {
  if (remarks.length === 0) return []
  const { score } = before
  const heard = remarks.filter((its) => isConfirmed(its, before))
  const others = remarks.filter((its) => !heard.includes(its))
  const told = [heard, ...leftAndFine(others, before)].flatMap((some) => inTurn(some, score))
  const most = Math.max(room, Math.min(heard.length, IN_FULL))
  const more = told
    .slice(most)
    .map((its) => `${its.code}${seldomSaid(its.code, score)}${saidShort(its, before)}`)
  const codes = listed([...new Set(told.slice(0, most).map(({ code }) => code))])
  const rest = most > 0 ? `and ${more.length} more` : String(more.length)
  return [
    ...['', `worth a look${where === '' || most === 0 ? '' : ` (${codes})`}:`],
    ...told
      .slice(0, most)
      .map((its) => `- ${its.said}${seldomSaid(its.code, score)}${saidWhen(its, before)}`),
    ...(more.length > 0 ? [`- ${rest}${where}: ${listedShort([...new Set(more)], 6)}`] : []),
  ]
}

/** It ends with no more than was looked at: a preset or a few notes can be others in the same figures. */
const againstLine = (how: Compared, { name, changes }: Against): string => {
  const figure = changes.length === 0 ? 'no figure' : 'no other figure'
  const alike = how === 'since' ? 'moved by much' : 'is much different'
  // Where nothing is another, no figure is.
  const rest = changes[0]?.startsWith(NOTHING) ? [] : [`${figure} ${alike}`]
  return `${how} ${name}: ${[...changes, ...rest].join('; ')}`
}
