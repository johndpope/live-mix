// The recipes that come with the package: to be made as they are, or to start
// from. Each family is a file, and a recipe is found by its id.

import { type StartingRecipe } from '../types'
import { CREATURES } from './creatures'
import { CYMBALS } from './cymbals'
import { FIRE } from './fire'
import { IMPACTS } from './impacts'
import { INTERFACE } from './interface'
import { MACHINES } from './machines'
import { OBJECTS } from './objects'
import { PEOPLE } from './people'
import { PLACES } from './places'
import { TRANSITIONS } from './transitions'
import { WATER } from './water'
import { WEATHER } from './weather'

/** Every recipe that ships, family by family. */
export const RECIPES: readonly StartingRecipe[] = [
  ...INTERFACE,
  ...OBJECTS,
  ...PEOPLE,
  ...CREATURES,
  ...WEATHER,
  ...WATER,
  ...FIRE,
  ...MACHINES,
  ...IMPACTS,
  ...TRANSITIONS,
  ...PLACES,
  ...CYMBALS,
]

const byId = new Map(RECIPES.map((recipe) => [recipe.id, recipe]))

/** The recipe that ships under an id. */
export function recipeNamed(id: string): StartingRecipe | undefined {
  return byId.get(id)
}
