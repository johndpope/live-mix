// What a game did in a rehearsal, as text: a table each of the music, of the
// sounds and of the lines, all in the seconds that the script counts in.

import { LINEUP } from '../../game/layers'
import { type Dropped } from '../../game/types'
import { listed } from '../names'
import { amount, quoted } from '../say'
import {
  type CueReport,
  type GameReport,
  type LineReport,
  type MusicReport,
  type PassageReport,
} from './game'
import { listedShort, rounded, signed } from './say'

/** How many rows of a table are told, and how many things in one line. */
const ROWS = 24
const IN_A_LINE = 12
/** Two levels of a group or under a line that an ear tells apart, in dB, and two times that are not the same. */
const MOVED = 0.5
const FURTHER = 1
const LATER_SEC = 0.1

const DROPPED: Readonly<Record<Dropped, string>> = {
  gap: 'too soon after the one before',
  voices: 'as many of it as may sound at once were sounding',
  priority: 'too much sounded that matters more',
  silent: 'nothing was heard then',
  missing: 'it could not be had',
  late: 'it waited longer for its turn than it can',
}

/**
 * Why something was not heard, in words that follow on how often. One line is
 * heard at a time, so what stands in the way of a line is other lines.
 */
export const droppedSaid = (kind: CueReport['kind'], why: Dropped): string =>
  kind === 'line' && why === 'priority' ? 'too many others waited for their turn' : DROPPED[why]

const WHY: Readonly<Record<MusicReport['why'], string>> = {
  free: 'nothing else played',
  phrase: 'what played went on to the end of its phrase',
  cut: 'what played was left in the middle of a phrase',
  same: 'it played already',
  replaced: 'something else was asked for before it came',
  missing: 'it could not be had',
  over: 'the rehearsal was over before',
}

/** What a script has to do for a layer to come in. */
const WHEN_IN = `Who comes in is settled shortly before a phrase begins, by where the dials have got to by then: a dial takes some seconds to glide to where it is turned. No more than ${LINEUP.together} come in at one phrase, and one with a "chance" only now and then.`

/** A time from the start, as a script says it. */
export const inSeconds = (seconds: number): string => amount(rounded(seconds))

/** How often something was. */
export const howOften = (count: number): string =>
  count === 0 ? 'never' : count === 1 ? 'once' : `${count} times`

const row = (...cells: readonly string[]): string => cells.join(' | ')
const timeOf = (seconds: number | null): string => (seconds === null ? '-' : inSeconds(seconds))

/** The rows of a table under its head, as many as can be read. Nothing where there are none. */
function table(head: string, rows: readonly string[]): string[] {
  if (rows.length === 0) return []
  const more = rows.length - ROWS
  return ['', head, ...rows.slice(0, ROWS), ...(more > 0 ? [`and ${more} more in the report`] : [])]
}

/** All that a game did, under the figures of the whole. */
export function gameLines(game: GameReport): string[] {
  const { groups, music, layers, neverIn, passages, sounds, lines, missing, unasked } = game
  const loudness = Object.entries(groups).map(
    ([group, lufs]) => `${group} ${lufs?.toFixed(1) ?? 'silent'}`,
  )
  const spans = layers.map(
    ({ music: name, layer, fromSec, toSec }) =>
      `${layer} of ${name} from ${inSeconds(fromSec)} to ${inSeconds(toSec)}`,
  )
  return [
    `each group while it is heard, in LUFS: ${loudness.join(', ')}`,
    ...table(
      row('music', 'asked at', 'the one before ended', 'began', 'why then'),
      music.map(({ to, askedSec, endedSec, beganSec, why }) =>
        row(to ?? 'none', inSeconds(askedSec), timeOf(endedSec), timeOf(beganSec), WHY[why]),
      ),
    ),
    ...(spans.length > 0 ? [`layers: ${listedShort(spans, IN_A_LINE)}`] : []),
    ...(neverIn.length > 0
      ? [`never came in: ${listedShort(neverIn, IN_A_LINE)}. ${WHEN_IN}`]
      : []),
    ...table(
      row(
        ...['music', 'a section lasts, in s', 'layers that were in', 'for, in s'],
        'how loud with no line or sting over it, in LUFS',
      ),
      passages.map(passageRow),
    ),
    ...table(row('sound', 'played', 'dropped'), droppedFirst(sounds).map(cueRow)),
    ...notCalled(sounds),
    ...table(row('line', 'asked at', 'spoken', 'the rest under it, in dB'), lines.map(lineRow)),
    ...(missing.length > 1
      ? ['', ...missing.slice(0, ROWS).map((said) => `missing: ${said}`)]
      : []),
    ...(unasked.length > 0 ? ['', `never asked for: ${listedShort(unasked, IN_A_LINE)}`] : []),
  ]
}

const passageRow = (passage: PassageReport): string => {
  const { music, layers, sectionSec, seconds, loudness } = passage
  return row(
    music,
    sectionSec === null ? '-' : [...new Set(sectionSec.map(inSeconds))].join(' to '),
    layers.length === 0 ? 'none' : listed(layers),
    inSeconds(seconds),
    loudness?.toFixed(1) ?? '-',
  )
}

/** The sounds that an ambience has and did not call, which are asked for by nothing else. */
function notCalled(sounds: readonly CueReport[]): string[] {
  const names = sounds
    .filter(({ kind, played, dropped }) => kind === 'sound' && played === 0 && isWhole({ dropped }))
    .map(({ name }) => name)
  if (names.length === 0) return []
  const [each, them] = names.length === 1 ? ['it', 'it'] : ['each', 'them']
  return [
    `not called by the ambience in this time: ${listedShort(names, IN_A_LINE)}. Have the script play ${each} once, or nobody has heard ${them}.`,
  ]
}

const isWhole = ({ dropped }: Pick<CueReport, 'dropped'>): boolean =>
  Object.keys(dropped).length === 0

/** A long table is cut off, and what was dropped must not be behind the cut. */
const droppedFirst = (sounds: readonly CueReport[]): CueReport[] =>
  [...sounds].sort((a, b) => Number(isWhole(a)) - Number(isWhole(b)))

const cueRow = ({ name, kind, played, dropped }: CueReport): string =>
  row(
    kind === 'sound' ? name : `${name} (${kind})`,
    String(played),
    Object.entries(dropped)
      .map(([why, count]) => `${count}: ${droppedSaid(kind, why as Dropped)}`)
      .join('; ') || '-',
  )

const lineRow = ({ name, askedSec, fromSec, toSec, underDb, under }: LineReport): string =>
  row(
    ...[name, inSeconds(askedSec), `${inSeconds(fromSec)} to ${inSeconds(toSec)}`],
    underDb === null
      ? 'nothing else was heard'
      : `${underDb.toFixed(1)}: ${listed(Object.entries(under).map(([group, db]) => `${group} ${db.toFixed(1)}`))}`,
  )

/** What is different in what a game did, what is heard most first. */
export function gamesApart(was: GameReport, is: GameReport): string[] {
  // Rounded, since two figures a tenth apart come out a hair short of it.
  const apart = (from: number | null, to: number | null): number =>
    from === null || to === null ? 0 : rounded(to - from, 2)
  const groups = Object.entries(is.groups).flatMap(([group, lufs]) => {
    const by = apart(was.groups[group as keyof typeof was.groups], lufs)
    return Math.abs(by) >= MOVED ? [`${group} ${signed(by)} dB`] : []
  })
  const clearer = is.lines.flatMap(({ name, askedSec, underDb }) => {
    const old = was.lines.find((line) => line.name === name && line.askedSec === askedSec)
    const by = apart(old?.underDb ?? null, underDb)
    if (Math.abs(by) < FURTHER) return []
    return [
      `the rest under ${quoted(name)} ${rounded(Math.abs(by))} dB ${by > 0 ? 'further down' : 'nearer'}`,
    ]
  })
  const moved = is.music.flatMap(({ to, askedSec, beganSec }) => {
    const old = was.music.find((change) => change.to === to && change.askedSec === askedSec)
    const by = apart(old?.beganSec ?? null, beganSec)
    if (to === null || Math.abs(by) < LATER_SEC) return []
    return [`${quoted(to)} ${inSeconds(Math.abs(by))} s ${by > 0 ? 'later' : 'sooner'}`]
  })
  const counts = is.sounds.flatMap(({ name, kind, played }) => {
    const old = was.sounds.find((each) => each.name === name && each.kind === kind)
    if (!old || old.played === played) return []
    return [`${name} ${howOften(played)} where it was ${howOften(old.played)}`]
  })
  return [
    ...(groups.length > 0 ? [listedShort(groups, 5)] : []),
    ...(clearer.length > 0 ? [listedShort(clearer)] : []),
    ...(moved.length > 0 ? [`the music ${listedShort(moved)}`] : []),
    ...(counts.length > 0 ? [`heard: ${listedShort(counts)}`] : []),
  ]
}
