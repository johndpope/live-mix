// An instrument out of recordings that were measured: each is put right, has
// the keys that it is played on, and all that is to be said of it is gathered.

import { evened, type MeasuredKey } from './even'
import { type OwnInstrument, type OwnKey, spread } from './own'
import { type Known, told } from './told'

/** A key with the ones it is played on, where these are to stay as they are. */
export interface PlacedKey extends MeasuredKey {
  readonly low?: number
  readonly high?: number
}

/** What there is to say of an instrument beside what is measured. */
export interface Beside extends Partial<Pick<OwnInstrument, 'right' | 'weak'>>, Known {}

/** The instrument that some keys make. */
export function assembled(keys: readonly PlacedKey[], said: Beside = {}): OwnInstrument {
  const sorted = [...keys].sort((a, b) => a.key - b.key || (a.low ?? 0) - (b.low ?? 0))
  const even = evened(sorted)
  const { right, weak, ...others } = told(even, sorted, said)
  return {
    keys: placed(even),
    stops: said.stops ?? {},
    right: [...right, ...(said.right ?? [])],
    weak: [...(said.weak ?? []), ...weak],
    ...others,
  }
}

/** Each key with those it is played on: as far as halfway to the next, and a drum on its own alone. */
function placed(keys: readonly PlacedKey[]): readonly OwnKey[] {
  const own = keys.map((one) => ({ ...one, takes: one.takes.map(({ take }) => take) }))
  const isPlaced = (one: (typeof own)[number]): one is (typeof own)[number] & OwnKey =>
    one.low !== undefined && one.high !== undefined
  if (own.every(isPlaced)) return own
  return own.every(({ drum }) => drum !== undefined)
    ? own.map((one) => ({ ...one, low: one.key, high: one.key }))
    : spread(own)
}
