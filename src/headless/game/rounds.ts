// What went round in a rehearsal: the beds of its ambiences, and the sounds that
// were held. Each is one file that is played again and again, and one that is
// held does not begin at the start of it. So a crack in one, heard at some second
// of the script, is found in its recipe only by where in its round it stood then.

import { goneAfter } from '../../game/beds'
import { beginsAt } from '../../game/held'
import { createPicker } from '../../game/pick'
import { TURN } from '../../game/session'
import { type BankFile, type GameBank } from '../../game/types'
import { type RoundReport } from '../report/game'
import { rounded } from '../report/say'
import { AT_ONCE, SEED, type ToldEvent } from './play-script'
import { type Call } from './script'

/** Two times this close are one, in seconds. */
const HAIR = 1e-6

/** What there is to know of a rehearsal for that. */
export interface Going {
  /** What the engine told, up to the end. */
  readonly told: readonly ToldEvent[]
  readonly calls: readonly Call[]
  /** The bank with what was made of it. */
  readonly made: GameBank
  readonly seconds: number
}

/** From when to when something went on, in seconds. */
interface Lasted {
  readonly name: string
  readonly from: number
  to: number
}

/** The beds and what was held, in the order that they began. */
export const roundsIn = (going: Going): RoundReport[] =>
  [...bedsIn(going), ...heldIn(going)].sort((a, b) => a.fromSec - b.fromSec)

/** What goes round from a time on, of which the first round begins `late`. */
const roundOf = (
  its: Pick<RoundReport, 'name' | 'ambience' | 'variation'>,
  { from, to }: Omit<Lasted, 'name'>,
  { frames, sampleRate }: BankFile,
  late: (roundSec: number) => number = () => 0,
): RoundReport => ({
  ...{ ...its, fromSec: rounded(from, 2), toSec: rounded(to, 2) },
  roundSec: rounded(frames / sampleRate, 3),
  startSec: rounded(from + late(frames / sampleRate), 2),
})

/** When a bed begins that is asked for: with the next turn of the engine, of which the first is not at once. One with a time of its own begins with the call. */
const beginOf = (at: number, over: number | undefined): number =>
  over === undefined ? TURN * Math.max(1, Math.ceil(at / TURN - HAIR)) : at

/** The beds of each ambience for as long as it was on. One that comes back before they are gone finds them still going. */
function bedsIn({ calls, made, seconds }: Going): RoundReport[] {
  const turns = calls.filter(({ what }) => what === 'ambience')
  // A game may say again what it said before, and means nothing by it.
  const changes = turns.filter(({ name }, index) => index === 0 || name !== turns[index - 1].name)
  const times: (Lasted & { goneAt: number })[] = []
  for (const [index, { name, at, over }] of changes.entries()) {
    // A time that is said is for all that is still heard, also of an ambience from before the last.
    const gone = over === undefined ? Infinity : at + goneAfter(over)
    for (const each of times) each.goneAt = Math.min(each.goneAt, gone)
    if (!name) continue
    const next = changes.at(index + 1)
    const to = next?.at ?? seconds
    const goneAt = to + goneAfter(next?.over)
    const before = times.filter((each) => each.name === name).at(-1)
    if (before && at < before.goneAt) Object.assign(before, { to, goneAt })
    else times.push({ name, from: beginOf(at, over), to, goneAt })
  }
  return times.flatMap(({ name: ambience, ...time }) =>
    Object.entries(made.ambience?.[ambience]?.beds ?? {}).flatMap(([name, { files = [] }]) =>
      files.length === 0 ? [] : [roundOf({ name, ambience }, time, files[0])],
    ),
  )
}

/**
 * The sounds that were held. The engine tells their names, and the script which of the things
 * with that name it was. Which of its variations came is drawn here as it is drawn there.
 */
function heldIn({ told, calls, made, seconds }: Going): RoundReport[] {
  const words = calls.filter(({ what }) => what === 'hold' || what === 'letGo')
  const held: (Lasted & { readonly id: string | undefined; readonly variation: number })[] = []
  const filesOf = (name: string): readonly BankFile[] => made.sounds?.[name]?.files ?? []
  const picker = createPicker(SEED)
  /** The variation of each sound that came last, from 0. */
  const came = new Map<string, number>()
  for (const { what, name, at } of told) {
    const { length } = filesOf(name)
    if (what === 'played' && length > 0) came.set(name, picker.next(name, length))
    if (what !== 'held' && what !== 'let go') continue
    const open = held.filter((each) => each.name === name && each.to === Infinity)
    const isOpen = ({ id }: Call): boolean => open.some((each) => each.id === id)
    const its = words.filter((each) => each.name === name && Math.abs(each.at - at) < AT_ONCE)
    if (what === 'held') {
      const word = its.find((each) => each.what === 'hold' && !isOpen(each))
      held.push({ name, id: word?.id, variation: came.get(name) ?? 0, from: at, to: Infinity })
      continue
    }
    const word = its.find((each) => each.what === 'letGo' && isOpen(each))
    // One that came down to no strength at all is let go with no word of it.
    const left = open.find(({ id }) => id === word?.id) ?? open.at(0)
    if (left) left.to = at
  }
  return held.flatMap(({ name, id, variation, from, to }) => {
    const files = filesOf(name)
    const file = files.at(variation)
    const its = { name, ...(files.length > 1 && { variation: variation + 1 }) }
    const time = { from, to: Math.min(to, seconds) }
    const late = (roundSec: number): number => (1 - beginsAt(SEED, name, id)) * roundSec
    return file ? [roundOf(its, time, file, late)] : []
  })
}
