// What a text says of the recordings that a report is read beside: which they
// are, where a piece lies beside them and what brings it nearer, with as much
// of that as there is room for.

import { listed } from '../names'
import { quoted } from '../say'
import {
  BANDS,
  BESIDE,
  LOUDNESS,
  type Past,
  peaksOf,
  type PeaksSaid,
  type Profile,
  type ProfileReport,
  type ProfileSpan,
  RANGE,
  remediesFor,
  type Remedy,
  SIDES,
  spansOf,
  withoutCodes,
} from './profile'
import { listedShort, signed } from './say'
import { fineWhen, isFine, type SaidBefore, seldomSaid } from './score'
import { type Report } from './types'

/** What the balance of a sound is told beside. */
export function besideWhat({ profile }: Report): string {
  if (!profile) return 'an even mix that is as loud'
  return profile.of === 1 ? 'that recording' : 'their middle'
}

/** What a text says of the recordings that a report is read beside. */
export interface BesideThem {
  /** What goes on after the count of its problems, where it lies outside: of what, and in which figures. */
  readonly found: string
  /** A line of its own. */
  readonly line: string
  /** How many other things that are worth a look are told in full. The line counts as one of three. */
  readonly others: number
}

/** So much of what the recordings are called is told in any case. */
const SHORT_NAME = 28
/** So many other things that are worth a look are told in full where there is room for them. */
const OTHERS = 2

/** How much of it is said. */
interface Extent {
  readonly title: string
  /** Whether the line has that name as well where the first line of the text has it. */
  readonly isNamed: boolean
  /** Whether what lies near enough is told of one that is outside in something else. */
  readonly near: boolean
  /** How many figures are named. */
  readonly figures: number
  /** Whether what cannot be compared is named, and not only counted. */
  readonly lacks: boolean
  /** Whether what is said of high peaks names the recordings and the places for drive. */
  readonly peaks: boolean
  /** Whether each thing there is to do is a sentence of its own, and how many are told. */
  readonly inFull: boolean
  readonly remedies: number
  readonly others: number
  /** Whether what lies outside is only counted. */
  readonly counted: boolean
  /** Whether it has the codes that an answer names this by. */
  readonly coded: boolean
}

/** The recordings that a report is read beside, with what it still has to come nearer in: what lies outside, but for what they said is fine. */
export const leftBeside = (
  { profile, remarks }: Report,
  before: SaidBefore,
): ProfileReport | undefined =>
  profile &&
  withoutCodes(
    profile,
    remarks.flatMap((its) => (isFine(its, before) ? [its.code] : [])),
    (before.fineBands ?? []).flatMap(({ band, at }) => (at ? [] : [band])),
  )

/**
 * What there is to say of the recordings a report is read beside: how many they
 * are, the codes that an answer names this by, with how often one was heard that
 * mostly is not and what is fine by them, what lies outside and how far, and what
 * brings the piece nearer. The first has all of it, and each of the others less
 * than the one before it, for a text that has no room for that.
 */
export function profileTold(report: Report, before: SaidBefore = {}): readonly BesideThem[] {
  const { profile, whole, remarks } = report
  const left = leftBeside(report, before)
  if (!profile || !left) return []
  const { title, outside } = profile
  if (whole.loudest === null) {
    const line = `${besideSaid(profile, title)}: nothing is heard in it, so there is nothing to compare`
    return [{ found: '', line, others: OTHERS }]
  }
  const peaks = peaksOf(report, left, profile.of === 1 ? 'that one is' : 'they are')
  const remedies = remediesFor(report, left)
  const codes = listed(
    BESIDE.flatMap((each) => remarks.filter(({ code }) => code === each)).map(
      (its) => `${its.code}${seldomSaid(its.code, before.score)}${fineWhen(its, before)}`,
    ),
  )
  const all: Extent = {
    ...{ title, isNamed: true, near: true, figures: Infinity, lacks: true },
    ...{ peaks: true, inFull: true, remedies: remedies.length, others: OTHERS },
    ...{ counted: false, coded: true },
  }
  const less: readonly Partial<Extent>[] = [
    { near: false },
    { isNamed: false },
    { title: shortName(title) },
    { figures: 5 },
    { peaks: false },
    { figures: 3, lacks: false },
    { inFull: false },
    { figures: 2 },
    { figures: 1 },
    { others: 1 },
    { counted: true },
    { others: 0 },
    ...remedies.map((_, n) => ({ remedies: remedies.length - 1 - n })),
    { coded: false },
  ]
  const extents = less.reduce<readonly Extent[]>(
    (before, each) => [...before, { ...before[before.length - 1], ...each }],
    [all],
  )
  return extents.map((extent) => {
    const names = outside.map(({ figure }) => figure)
    const whose = `${profile.oneOf === undefined ? '' : 'the others of '}${quoted(extent.title)}`
    const isNamed = extent.isNamed || names.length === 0
    return {
      found:
        names.length === 0
          ? ''
          : `, ${report.problems.length === 0 ? 'but' : 'and'} outside ${whose} in ${countOf(profile, extent) ?? listedShort(names, Math.min(extent.figures, 3))}`,
      line: `${besideSaid(profile, isNamed ? extent.title : undefined)}${extent.coded && codes !== '' ? ` (${codes})` : ''}: ${[
        ...liesSaid(profile, extent),
        ...nearerSaid(peaks, remedies.slice(0, extent.remedies), extent),
      ].join('; ')}`,
      others: extent.others,
    }
  })
}

/** A name, or its beginning where it takes more room than there is once it is written: some signs are written as two. */
function shortName(title: string): string {
  const room = (text: string): number => JSON.stringify(text).length - 2
  if (room(title) <= SHORT_NAME) return title
  const letters = [...title]
  while (room(letters.join('')) > SHORT_NAME - 3) letters.pop()
  return `${letters.join('')}...`
}

/** What brings it nearer, each in a sentence of its own or all in one. */
function nearerSaid(
  peaks: PeaksSaid | undefined,
  remedies: readonly Remedy[],
  extent: Extent,
): readonly string[] {
  if (extent.inFull) {
    return [
      ...(peaks ? [extent.peaks ? peaks.said : peaks.shorter] : []),
      ...remedies.map(({ said }) => said),
    ]
  }
  const names = [peaks?.named, ...remedies.map(({ named }) => named)].flatMap((name) => name ?? [])
  return [
    ...(peaks?.least === undefined ? [] : [peaks.least]),
    ...(names.length === 0
      ? []
      : [`${listed(names)} ${names.length === 1 ? 'brings' : 'bring'} it nearer`]),
  ]
}

/** Beside what it is read, by its name where that is given. */
function besideSaid({ of, oneOf }: ProfileReport, title: string | undefined): string {
  const [isOne, name] = [of === 1, title === undefined ? undefined : quoted(title)]
  if (oneOf !== undefined) {
    const rest = isOne ? 'the other one alone, which is little to go by' : `the other ${of}`
    return name === undefined
      ? `beside ${isOne ? 'the other recording alone, which is little to go by' : `the other ${of} of the ${oneOf} recordings`}`
      : `beside ${name}: it is one of the ${oneOf}, and is read beside ${rest}`
  }
  if (name === undefined)
    return `beside ${isOne ? 'that recording alone' : `those ${of} recordings`}`
  return `beside ${name}, ${isOne ? 'one recording alone' : `${of} recordings`}`
}

/** How many figures lie outside, where that is all there is room for. One is named as shortly as it is counted. */
const countOf = ({ outside }: ProfileReport, { counted }: Extent): string | undefined =>
  counted && outside.length > 1 ? `${outside.length} figures` : undefined

/** Where it lies beside the recordings, and what cannot be compared with them. */
function liesSaid(profile: ProfileReport, extent: Extent): readonly string[] {
  const { of, outside, near, alone = [], unknown = [] } = profile
  const from = of === 1 ? 'from it' : 'from the nearest'
  const without = alone.length + unknown.length
  const all = without > 0 ? 'all that can be compared' : undefined
  const lies =
    outside.length > 0
      ? [
          `outside in ${countOf(profile, extent) ?? farSaid(outside, extent.figures, from)}`,
          ...(extent.near && near.length > 0 ? [`near enough in ${farSaid(near, Infinity)}`] : []),
        ]
      : near.length > 0
        ? [`near enough in ${all ?? 'all'}, with ${farSaid(near, extent.figures, from)}`]
        : [`inside ${all ?? `all that ${of === 1 ? 'it spans' : 'they span'}`}`]
  if (!extent.lacks && without > 0) return [...lies, `${without} cannot be compared`]
  return [
    ...lies,
    ...(alone.length > 0 ? [`it alone has ${listed(alone)}`] : []),
    ...(unknown.length > 0 ? [`it has no ${listed(unknown, 'or')}`] : []),
  ]
}

/** Figures with how far each lies past the recordings, and how many there are more than are to be named. */
function farSaid(figures: readonly Past[], most: number, from = ''): string {
  const said = figures.map(({ figure, by }) =>
    by === null ? `${figure} (none)` : `${figure} ${signed(by)}`,
  )
  const more = said.length - most
  // What it has none of stands first, so the last that is named has a number if any has.
  const { by } = figures[Math.min(most, said.length) - 1]
  const unit = by === null ? '' : ` dB${from === '' ? '' : ` ${from}`}`
  return more > 0
    ? `${said.slice(0, most).join(', ')}${unit}, and ${more} more`
    : `${listed(said)}${unit}`
}

/** What the figures are counted in. The others are in dB. */
const UNITS: Readonly<Record<string, string>> = {
  ...{ [LOUDNESS]: 'LUFS', [RANGE]: 'LU', [SIDES]: 'dB beside the middle' },
}

/** What recordings span, from the lowest to the highest of them, in one line. */
export function spansSaid(tracks: Profile['tracks']): string {
  const said = ({ figure, low, high }: ProfileSpan): string =>
    `${figure} ${low === high ? '' : `${low ?? 'up'} to `}${high}`
  const spans = spansOf(tracks)
  const isBand = ({ figure }: ProfileSpan): boolean => BANDS.includes(figure)
  return [
    ...spans.flatMap((span) =>
      isBand(span) ? [] : [`${said(span)} ${UNITS[span.figure] ?? 'dB'}`],
    ),
    `and beside an even mix ${spans.filter(isBand).map(said).join(', ')} dB`,
  ].join(', ')
}

/** How far past that a piece is near enough, in one line. What most of them have is told last. */
export function roomSaid(tracks: Profile['tracks']): string {
  const rooms = new Map<string, readonly string[]>()
  for (const { figure, room } of spansOf(tracks)) {
    const said = `${room} ${figure === RANGE ? 'LU' : 'dB'}`
    rooms.set(said, [...(rooms.get(said) ?? []), figure])
  }
  const few = [...rooms].sort(([, one], [, other]) => one.length - other.length)
  return listed(
    few.map(([room, figures], n) => {
      const isRest = n > 0 && n === few.length - 1
      return `${room} in ${isRest ? 'the others' : listed(figures)}`
    }),
  )
}
