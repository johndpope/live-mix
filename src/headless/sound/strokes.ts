// A cymbal that is struck hard is not a soft one turned up: its click is
// another, and so is what rings after it. So a recipe of one is made for a soft
// stroke and for a full one as well, and a piece takes for each of its strokes
// the one that was struck about as hard.

import { KINDS } from './kinds'
import { type KindName, type SoundLayer, type SoundRecipe } from './types'

/** One way to strike what a recipe makes. */
export interface Stroke {
  readonly recipe: SoundRecipe
  /** How hard that is, 0 to 1. */
  readonly strength: number
}

/** In steps these are an `o`, an `x`, which is struck as the recipe says, and an `X`. */
const [SOFT, WRITTEN, FULL] = [0.4, 0.7, 1]

/** Whether it goes on ringing when it is struck again. */
export const ringsOn = ({ layers }: SoundRecipe): boolean =>
  Object.values(layers).some(({ kind }) => KINDS[kind].ringsOn)

/** What can be laid over a cymbal and has no note: air that is pushed at once, as a stick does that lands. */
const NOTELESS: readonly KindName[] = ['cymbal', 'burst']

/** Whether it is a cymbal and nothing with a note. With a bell laid over it, it has the note of that. */
export function isCymbal({ layers }: SoundRecipe): boolean {
  const kinds = Object.values(layers).map(({ kind }) => kind)
  return kinds.includes('cymbal') && kinds.every((kind) => NOTELESS.includes(kind))
}

/** Two mallets that roll on it go from nothing to full by themselves, and are not one stroke. */
const isStroke = ({ kind, roll }: SoundLayer): boolean =>
  KINDS[kind].ringsOn === true && !(typeof roll === 'number' && roll > 0)

/** What a recipe makes, struck as it says, softly and fully. None for one of a thing that is not struck so. */
export function strokesOf(recipe: SoundRecipe): readonly Stroke[] {
  const layers = Object.entries(recipe.layers)
  if (!layers.some(([, layer]) => isStroke(layer))) return []
  const at = (strength: number): Stroke => ({
    recipe: {
      ...recipe,
      layers: Object.fromEntries(
        layers.map(([name, layer]) => [name, isStroke(layer) ? { ...layer, strength } : layer]),
      ),
    },
    strength,
  })
  return [{ recipe, strength: WRITTEN }, at(SOFT), at(FULL)]
}
