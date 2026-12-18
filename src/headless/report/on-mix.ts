// What the whole of a piece goes through, as its report has it. A document
// keeps a ready chain written out, and its name no more. What a change turned
// in it stands apart from it, among what moves. So each answer says in one
// line which chain is on and what was turned in it, and nobody has to lay
// twenty numbers side by side.

import { type PatchDevice } from '../../core/devices/patch'
import { type JsonObject } from '../../core/json'
import { chainThatIs } from '../piece/effects'
import { MIX, type Move, type Piece } from '../piece/format'
import { MIX_PRESETS } from '../piece/mix-presets'
import { STOCK_DEVICES } from '../piece/sounds'
import { amount, quoted } from '../say'
import { listedShort } from './say'
import { type MixOutline } from './types'

/** How many effects, and how many of what was turned, a line names. */
const MOST = 8

/** What the whole goes through. Undefined where nothing is on it. */
export function throughOf({ mix, moves, form }: Piece): MixOutline | undefined {
  const { effects, into } = mix
  if (effects.length === 0) return undefined
  const chain = chainThatIs(effects, STOCK_DEVICES)
  const turned = (all: readonly Move[]): ReturnType<typeof turnedBy> =>
    all.flatMap((move) => turnedBy(move, effects))
  const own = form.flatMap(({ moves }) => turned(moves).map(([name]) => name))
  return {
    ...(chain && { chain: chain.name }),
    effects: effects.map(({ deviceId }) => deviceId),
    ...(into !== chain?.mix.into && { into: into ?? null }),
    turned: Object.fromEntries(turned(moves)),
    inSections: [...new Set(own)],
  }
}

/** What a move turns in the effects of the mix, by the name that a change has for it. */
function turnedBy(
  { target, values, lfo }: Move,
  effects: readonly PatchDevice[],
): [name: string, to: number | null][] {
  if (target.of !== MIX || target.kind !== 'control') return []
  const { deviceId } = effects[target.device]
  const same = effects.slice(0, target.device).filter((other) => other.deviceId === deviceId)
  const name = same.length === 0 ? deviceId : `${deviceId} ${same.length + 1}`
  return [[`${name}.${target.control}`, lfo || values.length > 1 ? null : values[0]]]
}

/** What a ready chain has on one of its knobs by itself: what is written there is a value too, and no step from this. */
function ownOf(chain: string | undefined, name: string): string {
  const [device, control] = name.split('.')
  const { effects = [] } = MIX_PRESETS.find((each) => each.name === chain)?.mix ?? {}
  const { params } = effects.find((each) => each.device === device) ?? {}
  const own = (params as JsonObject | undefined)?.[control]
  return typeof own === 'number' ? ` (${amount(own)} in the chain)` : ''
}

/** What is on the mix, in words: the ready chain by its name, or its own effects by theirs. */
export function throughSaid({ chain, effects, into, turned, inSections }: MixOutline): string {
  const on = chain === undefined ? listedShort(effects, MOST) : `the chain ${quoted(chain)}`
  const its = Object.entries(turned).map(([name, to]) => {
    const all = to === null ? `${name} that moves` : `${name} at ${amount(to)}${ownOf(chain, name)}`
    return inSections.includes(name) ? `${all} where no section turns it` : all
  })
  if (into !== undefined) its.unshift(into === null ? 'no "into"' : `"into" at ${amount(into)}`)
  its.push(
    ...inSections.filter((name) => !(name in turned)).map((name) => `${name} that sections turn`),
  )
  return `${on}${its.length > 0 ? `, with ${listedShort(its, MOST)}` : ''}`
}
