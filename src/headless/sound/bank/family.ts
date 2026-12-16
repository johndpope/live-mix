// How a file of the recipes that ship is written: the recipes by their ids, with
// what is the same in all of them said once.

import { type SoundEffectFamily, type SoundRecipe, type StartingRecipe } from '../types'

/** A recipe that ships, as its file holds it. */
export type BankRecipe = Omit<SoundRecipe, 'format'> & {
  readonly about: string
  readonly tags: readonly string[]
}

/** The recipes of one family, by id. */
export function family(
  name: SoundEffectFamily,
  recipes: Readonly<Record<string, BankRecipe>>,
): readonly StartingRecipe[] {
  return Object.entries(recipes).map(([id, recipe]) => ({
    id,
    family: name,
    recipe: { format: 1, ...recipe },
  }))
}
