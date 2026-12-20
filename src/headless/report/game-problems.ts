// What is wrong with a rehearsal of a game, which is what a player would miss,
// not understand or stumble over. A sound that is dropped is not among it. A
// hundred steps in a row are dropped for a reason, and how many were is in the
// report.

import { type JsonObject } from '../../core/json'
import { MUSIC } from '../../game/director'
import { LINES } from '../../game/lines'
import { type GameBank } from '../../game/types'
import { listed } from '../names'
import { amount, counted, quoted } from '../say'
import { type CueReport, type GameReport, type LineReport, type Under } from './game'
import { gapsInMusic } from './game-gaps'
import { clockOf, droppedSaid, heldSaid, howOften, inSeconds, isHeldHard } from './game-words'
import { HELD_HARD } from './heard'
import { listedShort } from './say'
import { type Problem } from './types'

/**
 * How far everything else has to lie under somebody who speaks, in LU. People
 * who were asked to set it for themselves put music at least so far down.
 */
const CLEAR = 10
/**
 * How far what is there for a moment has to lie under it by itself. Nearer than this it
 * takes more than half of what a voice bears, and the music would make way for a door.
 */
const CLEAR_ALONE = 13
/** What is turned down is turned down in steps of this, and no further than that, in dB. */
const STEP = 0.5
const FURTHEST = 40

/** What is wrong, the worst first. `mix` is how the bank has the groups now. */
export function gameProblems(game: GameReport, mix: GameBank['mix']): Problem[] {
  return [
    ...missingProblem(game),
    ...silentProblem(game),
    ...gapsInMusic(game),
    ...neverHeard(game.sounds),
    ...coveredLines(game, mix),
    ...heldHard(game),
    ...cutMusic(game),
  ]
}

function missingProblem({ missing, sounds }: GameReport): Problem[] {
  if (missing.length === 0) return []
  const [first] = missing
  const lines = sounds.filter(({ kind, dropped }) => kind === 'line' && dropped.missing)
  return [
    {
      code: 'missing',
      said:
        missing.length === 1
          ? `${first.charAt(0).toLowerCase()}${first.slice(1).replace(/\.$/, '')}`
          : `${counted(missing.length, 'thing')} could not be had, and what is wrong with each is said below`,
      ...(lines.length > 0
        ? {
            parts: lines.map(({ name }) => name),
            how: 'A recording of it goes where the bank says it is, and "folder" is the folder that such places are counted from',
          }
        : {}),
    },
  ]
}

function silentProblem({ silent }: GameReport): Problem[] {
  if (silent.length === 0) return []
  const said = `nothing is heard in ${listedShort(silent)} from start to end`
  return [{ code: 'silent', parts: silent, said }]
}

/** Why something is dropped though a game is heard and has it, what is worst first. */
const IN_THE_WAY = ['priority', 'voices', 'gap', 'late'] as const

/** What was asked for and dropped every time, where that was not since nobody heard anything then. */
function neverHeard(sounds: readonly CueReport[]): Problem[] {
  return sounds.flatMap(({ name, kind, played, dropped }): Problem[] => {
    const why = IN_THE_WAY.find((each) => dropped[each] !== undefined)
    if (played > 0 || why === undefined) return []
    const times = Object.values(dropped).reduce((sum, count) => sum + count, 0)
    return [
      {
        ...{ code: 'never_heard', parts: [name] },
        said: `the ${kind} ${quoted(name)} was asked for ${howOften(times)} and never heard: ${droppedSaid(kind, why)}`,
        how:
          kind === 'line'
            ? `A line waits ${LINES.patience} s for its turn at most: ask for fewer of them at a time, or say it with "urgent": true`
            : 'A higher "priority" in the bank keeps it when too much sounds at once',
      },
    ]
  })
}

/** How far a group lies under a line, in dB. */
type Level = readonly [Under, number]

const levelsOf = ({ under }: LineReport): Level[] => Object.entries(under) as Level[]

/** How far all of them together lie under it. */
const together = (levels: readonly Level[]): number =>
  -10 * Math.log10(levels.reduce((sum, [, db]) => sum + 10 ** (-db / 10), 0))

function coveredLines(game: GameReport, mix: GameBank['mix']): Problem[] {
  const covered = game.lines
    .flatMap((line) => (line.underDb === null ? [] : [{ ...line, underDb: line.underDb }]))
    .filter(({ underDb }) => underDb < CLEAR)
    .sort((a, b) => a.underDb - b.underDb)
  if (covered.length === 0) return []
  const [worst] = covered
  const { name, underDb, fromSec } = worst
  const names = [...new Set(covered.map((line) => line.name))]
  const change = turnedDown(covered, mix)
  const passing = covered.filter(isPassingNear)
  const its = new Set(
    passing.flatMap((line) =>
      nearest(passingOf(line), CLEAR_ALONE).flatMap((group) =>
        group === 'effects' ? line.effects : line.stings,
      ),
    ),
  )
  return [
    {
      ...{ code: 'covered_line', parts: names, measured: underDb, wanted: CLEAR },
      said: `${
        names.length === 1
          ? `while ${quoted(name)} is spoken`
          : `${counted(names.length, 'line')} can hardly be understood, the worst of them ${quoted(name)}: while it is spoken`
      } at ${inSeconds(fromSec)} s${clockOf(game)} the rest is ${
        underDb < 0 ? `${amount(-underDb)} dB over it` : `only ${amount(underDb)} dB under it`
      }, and from ${CLEAR} dB on a voice is clear. What is nearest is ${listed(nearest(levelsOf(worst)))}`,
      ...(change && { try: change }),
      ...(passing.length > 0 && {
        how: `Keep quiet the effects and stings that play while somebody speaks, or give them a lower "level"${
          its.size > 0 ? `. Here that is ${listedShort([...its])}` : ''
        }`,
      }),
    },
  ]
}

/** The groups that are too near to a line by themselves, or the nearest where only all of them together are. */
function nearest(levels: readonly Level[], clear = CLEAR): Under[] {
  const its = [...levels].sort(([, a], [, b]) => a - b)
  const near = its.filter(([, db]) => db < clear)
  return (near.length > 0 ? near : its.slice(0, 1)).map(([group]) => group)
}

/**
 * Whether what is in the way in a group is there for a moment: an effect always
 * is, and a sting is laid over the music, in its group.
 */
const isPassing = ({ stings }: LineReport, group: Under): boolean =>
  group === 'effects' || (group === 'music' && stings.length > 0)

const passingOf = (line: LineReport): Level[] =>
  levelsOf(line).filter(([group]) => isPassing(line, group))

/** Whether what is there for a moment is in the way of a line by itself. */
const isPassingNear = (line: LineReport): boolean => together(passingOf(line)) < CLEAR_ALONE

/**
 * A change to the mix that makes way for every one of some lines, by turning down
 * each group as far as it is in the way of one. What is there for a moment is left as
 * it is, since the mix would turn down all of its group for good. It counts for all
 * that, unless it is in the way by itself and has to be kept quiet.
 */
function turnedDown(lines: readonly LineReport[], mix: GameBank['mix'] = {}): JsonObject | null {
  const down = new Map<Under, number>()
  for (const line of lines) {
    const lasting = levelsOf(line).filter(([group]) => !isPassing(line, group))
    const beside = isPassingNear(line) ? [] : passingOf(line)
    const at = (far: number): Level[] => lasting.map(([group, db]) => [group, Math.max(db, far)])
    let far = CLEAR
    while (together([...at(far), ...beside]) < CLEAR) far += STEP
    for (const [group, db] of lasting) {
      const by = Math.ceil((far - db) / STEP) * STEP
      if (by > FURTHEST) return null
      if (by > (down.get(group) ?? 0)) down.set(group, by)
    }
  }
  if (down.size === 0) return null
  return {
    mix: Object.fromEntries([...down].map(([group, by]) => [group, (mix[group] ?? 0) - by])),
  }
}

/** Peaks that the end holds so far down that whatever else sounds goes down with them. */
function heldHard(game: GameReport): Problem[] {
  const { heldDown } = game
  const [worst] = heldDown?.moments ?? []
  if (!heldDown || !worst || !isHeldHard(worst)) return []
  return [
    {
      ...{ code: 'held_down', measured: worst.db, wanted: HELD_HARD },
      said: `the end holds peaks down by up to ${amount(worst.db)} dB, so that none comes out over ${heldDown.ceiling} dBTP, and all that sounds beside them goes down as far for a moment: ${heldSaid(heldDown, game, clockOf(game))}`,
      how: 'Give what is loud there a lower "level" in the bank, or turn all four groups down alike in "mix"',
    },
  ]
}

/** Music that was left in the middle of a phrase. */
function cutMusic(game: GameReport): Problem[] {
  let plays: string | null = null
  const cut = new Map<string, number>()
  for (const { to, endedSec, beganSec, why } of game.music) {
    if (why === 'cut' && plays !== null && endedSec !== null) cut.set(plays, endedSec)
    if (beganSec !== null) plays = to
  }
  return [...cut].map(([name, sec]) => ({
    ...{ code: 'cut_music', parts: [name] },
    said: `the music ${quoted(name)} was left in the middle of a phrase at ${inSeconds(sec)} s${clockOf(game)}: no phrase of it ended in the ${MUSIC.wait} s that a change waits`,
    how: 'Make its sections shorter, of 2 to 8 bars. Where one of them ends the music can change',
  }))
}
