// A recipe as somebody wrote it, made whole and checked. One may be written as
// a change to a recipe that comes with the package, which is how most sounds
// begin: what comes out of here names no other recipe, so a sound that was
// kept stays as it was when the package's own change.

import { type JsonObject, type JsonValue } from '../../core/json'
import { applyChange } from '../change'
import { type Checked, FieldReader, inside } from '../fields'
import { listed, nearestNames } from '../names'
import { quoted, shown } from '../say'
import { recipeNamed, RECIPES } from './bank'
import { LAYER_FIELDS } from './read-layer'
import { plain } from './plain'
import { readWhole } from './read-recipe'
import { type SoundRecipe } from './types'

export interface ReadRecipeOptions {
  /** The recipe a `from` names. The package's own, unless given. */
  from?: (name: string) => SoundRecipe | undefined
}

/** A layer that is left out of the recipe a change is made to. */
const OFF = 'off'

/**
 * Reads a recipe, and tells everything there is to say about it at once. It
 * never throws. The value is whole: no `from`, every layer written out. It is
 * null when anything is wrong, since what was meant would be a guess.
 */
export function readRecipe(
  value: unknown,
  options: ReadRecipeOptions = {},
): Checked<SoundRecipe | null> {
  const reader = new FieldReader()
  const written = plain(value, reader)
  const recipe = readWhole(isMap(written) ? madeWhole(written, options, reader) : written, reader)
  return { value: recipe ?? null, issues: reader.issues }
}

function isMap(value: JsonValue | undefined): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** `written` with what it is made from under it, and without what it leaves out. */
function madeWhole(
  written: JsonObject,
  { from = (name) => recipeNamed(name)?.recipe }: ReadRecipeOptions,
  reader: FieldReader,
): JsonValue {
  const { from: name, ...change } = written
  const asked = reader.text(name ?? undefined, 'from', 'the id of a recipe to start from')
  const found = asked === undefined ? undefined : from(asked)
  if (name !== undefined && name !== null && !found) {
    if (asked !== undefined) {
      const ids = RECIPES.map(({ id }) => id)
      reader.wrong('from', `there is no recipe ${quoted(asked)}`, nearestNames(asked, ids, 3, true))
    }
    return alone(change)
  }
  const base = found ? (plain(found, reader) ?? {}) : {}
  const layers = isMap(base) && isMap(base.layers) ? base.layers : {}
  if (isMap(change.layers)) change.layers = layersOf(change.layers, layers, reader)
  return applyChange(base, change)
}

/**
 * The layers of a change, ready to be put into `base`: one that is off is
 * taken out of both, and one that is of another kind now loses the handles it
 * had, which would mean nothing on it.
 */
function layersOf(change: JsonObject, base: JsonObject, reader: FieldReader): JsonObject {
  const layers: JsonObject = {}
  for (const [name, layer] of Object.entries(change)) {
    const was = Object.hasOwn(base, name) ? base[name] : undefined
    const path = inside('layers', name)
    if (layer === OFF) {
      if (was === undefined) {
        const names = [...Object.keys(base), ...Object.keys(change)].filter((one) => one !== name)
        reader.wrong(
          path,
          'is "off", and there is no such layer to leave out',
          nearestNames(name, names),
        )
      }
      // A key that is null is taken away.
      layers[name] = null
      continue
    }
    layers[name] = layer
    if (!isMap(layer) || !isMap(was) || layer.kind === undefined || layer.kind === was.kind)
      continue
    const lost = Object.keys(was).filter((key) => !LAYER_FIELDS.includes(key))
    const left = lost.filter((key) => !Object.hasOwn(layer, key))
    if (left.length > 0) {
      reader.mended(
        path,
        `was ${shown(was.kind)} and is ${shown(layer.kind)} now, so it lost its ${listed(left)}`,
      )
    }
    layers[name] = { ...Object.fromEntries(left.map((key) => [key, null])), ...layer }
  }
  return layers
}

/**
 * What can be said of a change whose recipe was not found. What leans on that
 * recipe is left out: one slip in a name is one mistake.
 */
function alone(change: JsonObject): JsonObject {
  const layers = isMap(change.layers) ? Object.entries(change.layers) : []
  const whole = layers.filter(([, layer]) => isMap(layer) && layer.kind !== undefined)
  return {
    title: 'Not found',
    ...change,
    layers: whole.length > 0 ? Object.fromEntries(whole) : { any: { kind: 'tone' } },
  }
}
