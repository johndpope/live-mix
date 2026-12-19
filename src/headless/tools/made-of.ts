// What a sound that they turned down is made of: a preset of its instrument, with
// effects behind it and next to nothing changed. They did not hear that by
// itself, so it is offered, and whoever takes it is told.

import { factoryPreset } from '../../dsp/factory'
import { type MadeOf, madeOf } from '../catalogue/entries'
import { packedPreset } from '../catalogue/packs'
import { asItComes } from '../piece/sounds'
import { isByName } from './bank-names'
import { type Rejected } from './rejected'
import { type Rejection } from './rejections'
import { type Offered } from './sound-names'

/**
 * What a rejected sound is made of, with the preset that an instrument comes
 * with where it names none. Undefined for all that has no id of its own.
 */
export async function madeOfRejected({
  what,
  id,
  preset,
}: Pick<Rejection, 'what' | 'id' | 'preset'>): Promise<MadeOf | undefined> {
  if (what !== 'preset' || preset === undefined || isByName(id, preset)) return undefined
  const its = factoryPreset(preset) ?? (await packedPreset(preset))
  const made = its && madeOf(its)
  return made && { preset: asItComes(id), ...made }
}

/** What they turned down that is made of one sound. */
export interface MadeOfIt {
  readonly by: readonly Rejection[]
  /** Whether each of them has nothing changed. */
  readonly isSame: boolean
}

/** All that they turned down and that is this with effects behind it. Undefined where nothing is, and where this is out itself. */
export async function madeOfIt(its: Offered, rejected: Rejected): Promise<MadeOfIt | undefined> {
  const { id, kind, instrument, preset = asItComes(id) } = its
  if (kind !== 'sound' || instrument !== undefined || rejected.by(its)) return undefined
  const found = await Promise.all(
    rejected.ofPresets(id).map(async (rejection) => {
      const made = await madeOfRejected(rejection)
      return made && made.preset === preset ? [{ rejection, isSame: made.isSame }] : []
    }),
  )
  const all = found.flat()
  if (all.length === 0) return undefined
  return { by: all.map(({ rejection }) => rejection), isSame: all.every(({ isSame }) => isSame) }
}
