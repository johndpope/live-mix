// What plays in something that comes with the package and goes by one name: the
// instruments in the layers of a sound effect, and those beside the one that a
// preset is of. Each of them can be rejected, and the whole is played with it.

import { asItComes } from '../piece/sounds'
import { recipeNamed, type SoundLayer } from '../sound'
import { writtenOf } from './bank-names'
import { bankNamed, type Meant, type Offered } from './sound-names'

/** What plays in something, each by itself. */
export interface Inside {
  readonly its: readonly Meant[]
  /** Whether nothing else plays in it. */
  readonly isAll: boolean
}

export const NOTHING_INSIDE: Inside = { its: [], isAll: false }

/** An instrument as it stands in something else: with a preset, or as it comes. */
const instrumentOf = ({ id, preset = asItComes(id) }: Offered): readonly Meant[] =>
  bankNamed(writtenOf({ id, preset }))
    .filter(({ kind }) => kind === 'sound')
    .slice(0, 1)

const inLayer = ({ kind, sound, preset }: SoundLayer): readonly Meant[] =>
  kind === 'played' && typeof sound === 'string'
    ? instrumentOf({ id: sound, ...(typeof preset === 'string' && { preset }) })
    : []

const recipes = new Map<string, Inside>()

/** What plays in the layers of a sound effect. It never changes, and is looked up once. */
function inRecipe(id: string): Inside {
  const known = recipes.get(id)
  if (known) return known
  const recipe = recipeNamed(id)?.recipe
  if (!recipe) return NOTHING_INSIDE
  const layers = Object.values(recipe.layers)
  const its = layers.flatMap(inLayer)
  const inside = { its, isAll: its.length === layers.length }
  recipes.set(id, inside)
  return inside
}

/** What plays in a thing of the package. Nothing for what is one instrument alone, and for what others go through. */
export function insideBank({ id, kind, beside = [] }: Offered): Inside {
  switch (kind) {
    case 'sound':
      return { its: beside.flatMap(instrumentOf), isAll: false }
    case 'effect':
      return NOTHING_INSIDE
    case 'recipe':
    case undefined:
      return inRecipe(id)
  }
}
