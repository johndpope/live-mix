// What a game did in a rehearsal, as text: a table each of the music, of the
// sounds and of the lines, all in the seconds that the script counts in.

import { LINEUP } from '../../game/layers'
import { type Dropped } from '../../game/types'
import { listed } from '../names'
import { amount, quoted } from '../say'
import {
  type CueReport,
  type GameReport,
  type HeldDown,
  type HeldMoment,
  type LineReport,
  type Loud,
  type MusicReport,
  type PassageReport,
  type RoundReport,
} from './game'
import { HELD_HARD } from './heard'
import { listedShort, rounded, signed } from './say'

/** How many rows of a table are told, how many things in one line, and how many of what is loud at once. */
const ROWS = 24
const IN_A_LINE = 12
const AT_ONCE = 3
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
  given: 'it was given a time of its own',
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

/** Which stretch of a script it is, where it is not all of it, and how the times under it are to be read. */
export const stretchLine = ({ stretch }: GameReport): string[] => {
  if (!stretch) return []
  const [from, to] = stretch.map(amount)
  return [
    `heard is the script from ${from} to ${to} s, and the file begins at ${from}. Everything from here on goes by the seconds of the script. What began before and still sounded is counted with the rest.`,
  ]
}

/** By which clock a time is told above that line, in a problem: a file that begins later than its script has another one. */
export const clockOf = ({ stretch }: GameReport): string => (stretch ? ' of the script' : '')

/** A bed by its name and by that of its ambience, since two of these can have one of a name. */
export const bedName = (name: string, ambience: string | undefined): string =>
  ambience === undefined ? name : `${name} of ${ambience}`

/** What goes round by its name, and which of its variations it is where it has more than one. */
const roundName = ({ name, ambience, variation }: RoundReport): string =>
  `${bedName(name, ambience)}${variation === undefined ? '' : ` (variation ${variation})`}`

/** At which second of its file what goes round is at a time. */
export const standsAt = ({ startSec, roundSec }: RoundReport, sec: number): number =>
  (((sec - startSec) % roundSec) + roundSec) % roundSec

/** What was loud at a time, group by group. What goes round is told with where in its round it was. */
function loudSaid(loud: Loud, sec: number, rounds: readonly RoundReport[] = []): string {
  const said = (name: string): string => {
    const its = rounds.filter(
      (each) =>
        bedName(each.name, each.ambience) === name && each.fromSec <= sec && sec < each.toSec,
    )
    if (its.length === 0) return name
    const each = [...new Set(its.map(roundName))].map((one) => {
      const same = its.filter((round) => roundName(round) === one)
      const at = same.map((round) => inSeconds(standsAt(round, sec)))
      return `${one} at ${listed(at)} of its ${inSeconds(same[0].roundSec)} s`
    })
    return listed(each)
  }
  return loud
    .map(({ group, names }) =>
      names.length === 0 ? group : `${group}: ${listedShort(names.map(said), AT_ONCE)}`,
    )
    .join('; ')
}

/** The loudest moments, and who made them. */
function loudestLine({ loudest = [], rounds }: GameReport): string[] {
  const said = loudest.map(
    ({ sec, lufs, loud }) =>
      `${lufs.toFixed(1)} LUFS at ${inSeconds(sec)} s (${loudSaid(loud, sec, rounds)})`,
  )
  return said.length === 0 ? [] : [`loudest, each time over 400 ms: ${said.join(', ')}`]
}

/** When the end held peaks down, by how much, what was loud then, and for how long there were such peaks in all. */
export function heldSaid(
  { seconds, moments }: HeldDown,
  { rounds }: Pick<GameReport, 'rounds'>,
  clock = '',
): string {
  const said = moments.map(
    ({ sec, db, loud }, index) =>
      `${db.toFixed(1)} dB at ${inSeconds(sec)} s${index === 0 ? clock : ''} (${loudSaid(loud, sec, rounds)})`,
  )
  return `${said.join(', ')}. In all there were such peaks for ${inSeconds(seconds)} s`
}

/** What the end held down of a game, where that is something and no problem: one tells it by itself. */
function heldLine({ heldDown, rounds }: GameReport): string[] {
  const [worst] = heldDown?.moments ?? []
  if (!heldDown || !worst || isHeldHard(worst)) return []
  return [
    `held down at the end, since no peak comes out over ${heldDown.ceiling} dBTP: ${heldSaid(heldDown, { rounds })}`,
  ]
}

/** Whether a peak was held so far down that it is heard on all that sounds beside it. */
export const isHeldHard = ({ db }: HeldMoment): boolean => db > HELD_HARD

/** The rows of a table under its head, as many as can be read. Nothing where there are none. */
function table(head: string, rows: readonly string[]): string[] {
  if (rows.length === 0) return []
  const more = rows.length - ROWS
  return ['', head, ...rows.slice(0, ROWS), ...(more > 0 ? [`and ${more} more in the report`] : [])]
}

/** What two rows of music are held against each other for. One alone has nothing beside it. */
const BESIDE = ' (a danger wants 6 dB over the calm)'

/** How long a round has to be depends on how long it plays, so the head of the column has the measure. */
const AGAIN =
  'all of it comes again after, in s (what plays for ten minutes wants a minute or more)'

/** All that a game did, under the figures of the whole and the line on its stretch. */
export function gameLines(game: GameReport): string[] {
  const { groups, music, layers, neverIn, passages, sounds, rounds = [] } = game
  const { lines, missing, unasked } = game
  const loudness = Object.entries(groups).map(
    ([group, lufs]) => `${group} ${lufs?.toFixed(1) ?? 'silent'}`,
  )
  const spans = layers.map(
    ({ music: name, layer, fromSec, toSec, swellSec }) =>
      `${layer} of ${name} from ${inSeconds(fromSec)} to ${inSeconds(toSec)}${swellSec === undefined ? '' : ` (swells in over ${amount(swellSec)} s)`}`,
  )
  return [
    `each group while it is heard, in LUFS: ${loudness.join(', ')}`,
    ...loudestLine(game),
    ...heldLine(game),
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
        ...['music', 'a section lasts, in s', AGAIN, 'layers that were in', 'for, in s'],
        `how loud with no line or sting over it, in LUFS${passages.length > 1 ? BESIDE : ''}`,
      ),
      passages.map(passageRow),
    ),
    ...table(row('sound', 'played', 'dropped'), droppedFirst(sounds).map(cueRow)),
    ...notCalled(sounds),
    ...table(
      row('goes round', 'from', 'to', 'a round lasts, in s', 'the first whole one begins at'),
      rounds.map(roundRow),
    ),
    ...table(row('line', 'asked at', 'spoken', 'the rest under it, in dB'), lines.map(lineRow)),
    ...(missing.length > 1
      ? ['', ...missing.slice(0, ROWS).map((said) => `missing: ${said}`)]
      : []),
    ...(unasked.length > 0 ? ['', `never asked for: ${listedShort(unasked, IN_A_LINE)}`] : []),
  ]
}

const passageRow = (passage: PassageReport): string => {
  const { music, layers, sectionSec, roundSec = null, seconds, loudness } = passage
  return row(
    music,
    sectionSec === null ? '-' : [...new Set(sectionSec.map(inSeconds))].join(' to '),
    timeOf(roundSec),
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

const cueRow = ({ name, kind, played, dropped, atSec = [] }: CueReport): string =>
  row(
    kind === 'sound' ? name : `${name} (${kind})`,
    `${played}${atSec.length > 0 ? `, at ${listedShort(atSec.map(inSeconds), IN_A_LINE)}` : ''}`,
    Object.entries(dropped)
      .map(([why, count]) => `${count}: ${droppedSaid(kind, why as Dropped)}`)
      .join('; ') || '-',
  )

const roundRow = (round: RoundReport): string =>
  row(
    ...[roundName(round), inSeconds(round.fromSec), inSeconds(round.toSec)],
    ...[amount(round.roundSec), inSeconds(round.startSec)],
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
  const [before, now] = [was, is].map(({ heldDown }) =>
    heldDown ? (heldDown.moments[0]?.db ?? 0) : null,
  )
  const held = apart(before, now)
  return [
    ...(groups.length > 0 ? [listedShort(groups, 5)] : []),
    ...(Math.abs(held) >= FURTHER
      ? [
          `its peaks are held down ${rounded(Math.abs(held))} dB ${held > 0 ? 'further' : 'less far'} at the end`,
        ]
      : []),
    ...(clearer.length > 0 ? [listedShort(clearer)] : []),
    ...(moved.length > 0 ? [`the music ${listedShort(moved)}`] : []),
    ...(counts.length > 0 ? [`heard: ${listedShort(counts)}`] : []),
  ]
}
