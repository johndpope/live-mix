// What several sources say of one thing, in order of belief, and what is made
// of it: which of them is believed, how sure that is, and what another said.

import { type NamedFacts } from './names'
import {
  type Correction,
  type Fact,
  type FactSource,
  type HeardSound,
  SOUND_FAMILIES,
  type SoundFamily,
  type SoundGroup,
  type SoundHeader,
  type SoundPlace,
} from './types'

/** Everything that is known of a sound, from every source. */
export interface Evidence {
  readonly id: string
  readonly header: SoundHeader
  readonly heard: HeardSound
  /** What its path says, or its paths when it lies in several places. */
  readonly named: NamedFacts
  /** A name to show. */
  readonly name: string
  readonly places: readonly SoundPlace[]
  /** What people and models said of it, the latest last. */
  readonly corrections: readonly Correction[]
}

/** What one source says, and how sure it is of it. */
export interface Claim<T> {
  readonly value: T
  readonly from: FactSource
  readonly sure: number
}

/** Under this a claim is a guess, and gives way to a later one that is not. */
export const GUESS = 0.5
/** From here what was heard is sure enough to doubt a name or a file. */
export const CLEARLY = 0.6
/** How sure a model's word is. A person's is 1. */
const MODEL = 0.9

export const groupOf = (family: SoundFamily): SoundGroup => SOUND_FAMILIES[family]

/** How sure something is that two sources bear out. */
export const surer = (sure: number, by: number): number => 1 - (1 - sure) * (1 - by)
const rounded = (sure: number): number => Math.round(Math.min(sure, 0.99) * 100) / 100
/** Whether it was only heard and is less than a guess, which says nothing of what else a sound has. */
export const isHardly = ({ from, sure }: Pick<Fact<unknown>, 'from' | 'sure'>): boolean =>
  from === 'sound' && sure < GUESS
/** Whether somebody said it of this very sound. No measurement makes that less sure. */
export const isTold = (from: FactSource): boolean => from === 'person' || from === 'model'

/** What was said of one thing by a person and by a model, the last word of each. */
export function told<K extends keyof Correction>(
  corrections: readonly Correction[],
  field: K,
): Claim<Exclude<Correction[K], undefined>>[] {
  return (['person', 'model'] as const).flatMap((by) => {
    const words = corrections.flatMap((each) => {
      const value = each.by === by ? each[field] : undefined
      return value === undefined ? [] : [value as Exclude<Correction[K], undefined>]
    })
    const last = words.at(-1)
    return last === undefined ? [] : [{ value: last, from: by, sure: by === 'person' ? 1 : MODEL }]
  })
}

/**
 * One fact out of claims in order of belief: the first that is more than a
 * guess, or the first. `compare` says whether two values agree (1), are near
 * (0) or cannot both be true (-1). Those that agree make it surer and those
 * that do not less sure, but for what a person or a model said.
 */
export function settle<T>(
  claims: readonly Claim<T | null>[],
  compare: (a: T, b: T) => number,
): Fact<T> | null {
  const winner = claims.find(({ sure }) => sure >= GUESS) ?? claims.at(0)
  if (winner?.value == null) return null
  const { value, from } = winner
  let { sure } = winner
  let also: Claim<T> | undefined
  for (const other of claims) {
    if (other === winner || other.value === null) continue
    const agreed = compare(other.value, value)
    if (agreed < 1 && other.sure > (also?.sure ?? 0)) also = { ...other, value: other.value }
    if (isTold(from)) continue
    if (agreed > 0) sure = surer(sure, other.sure * 0.6)
    if (agreed < 0) sure *= 1 - other.sure * 0.4
  }
  return {
    value,
    from,
    sure: isTold(from) ? sure : rounded(sure),
    ...(also && { also: { ...also, sure: isTold(also.from) ? also.sure : rounded(also.sure) } }),
  }
}
