// Sound effects from recipes: a small document that says what happens, read
// with everything that is wrong with it at once, and made into samples, the
// same ones every time.

export { kindOf, type ReadRecipe, readRecipe, type ReadRecipeOptions } from './check'
export { recipeNamed, RECIPES } from './bank'
export { KINDS } from './kinds'
export {
  type AmountHandle,
  type FlagHandle,
  type Handle,
  type Handles,
  type Kind,
  type MapHandle,
  type PitchHandle,
  type TextHandle,
  type WordHandle,
} from './kinds/kind'
export { renderSound, type RenderSoundOptions } from './render'
export { isCymbal, ringsOn, type Stroke, strokesOf } from './strokes'
export {
  type Amount,
  KIND_NAMES,
  type KindName,
  type LayerFields,
  type Repeat,
  SOUND_EFFECT_FAMILIES,
  type SoundEffectDevice,
  type SoundEffectFamily,
  type SoundLayer,
  type SoundRecipe,
  type SoundSpace,
  type StartingRecipe,
} from './types'
