// A recipe as somebody wrote it, made whole and checked. One may be written as
// a change to another, most often to one that comes with the package, which is
// how most sounds begin: what comes out of here names no other recipe, so a
// sound that was kept stays as it was when the package's own change.

import { type JsonObject, type JsonValue } from '../../core/json'
import { applyChange } from '../change'
import { type Checked, FieldReader, inside } from '../fields'
import { listed, nearestNames, sameName } from '../names'
import { effectsReady } from '../piece/change-device'
import { quoted, shown } from '../say'
import { recipeNamed, RECIPES } from './bank'
import { LAYER_FIELDS } from './read-layer'
import { plain } from './plain'
import { readWhole } from './read-recipe'
import { KIND_NAMES, type KindName, type SoundRecipe } from './types'

export interface ReadRecipeOptions {
  /** The recipe a `from` names. The package's own, unless given. */
  from?: (name: string) => SoundRecipe | undefined
}

/** A recipe that was read. Its value is null when anything is wrong, since what was meant would be a guess. */
export interface ReadRecipe extends Checked<SoundRecipe | null> {
  /**
   * What to keep of it: the recipe, or, where something is wrong with that,
   * what was written, with what it is made from written out and what it leaves
   * out gone. Null where it holds what no document can.
   */
  readonly document: JsonObject | null
}

/** A layer that is left out of the recipe a change is made to. */
const OFF = 'off'

/**
 * Reads a recipe, and tells everything there is to say about it at once. It
 * never throws. What it gives is whole: no `from`, every layer written out.
 */
export function readRecipe(value: unknown, options: ReadRecipeOptions = {}): ReadRecipe {
  const reader = new FieldReader()
  const written = plain(value, reader)
  const isWhole = reader.issues.length === 0
  const { read, kept } = isMap(written)
    ? madeWhole(written, options, reader)
    : { read: written, kept: null }
  const recipe = readWhole(read, reader) ?? null
  const document = isWhole ? ((recipe as JsonObject | null) ?? kept) : null
  return { value: recipe, document, issues: reader.issues }
}

function isMap(value: JsonValue | undefined): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** The kind that a layer says it is, in capitals or not. Undefined where there is no such kind. */
export function kindOf(layer: JsonValue | undefined): KindName | undefined {
  const kind = isMap(layer) ? layer.kind : undefined
  return typeof kind === 'string' ? sameName(kind, KIND_NAMES) : undefined
}

/** `written` with what it is made from under it, and without what it leaves out: what is read of it and what is kept. */
function madeWhole(
  written: JsonObject,
  { from = (name) => recipeNamed(name)?.recipe }: ReadRecipeOptions,
  reader: FieldReader,
): { read: JsonValue; kept: JsonObject } {
  const { from: name = null, ...change } = written
  const asked = reader.text(name ?? undefined, 'from', 'the id of a recipe to start from')
  const found = asked === undefined ? undefined : from(asked)
  if (name !== null && !found) {
    if (asked !== undefined) {
      const ids = RECIPES.map(({ id }) => id)
      reader.wrong('from', `there is no recipe ${quoted(asked)}`, nearestNames(asked, ids, 3, true))
    }
    // What it leaves out is still to be taken from the recipe that is meant.
    return { read: alone(change), kept: written }
  }
  const base = found ? (plain(found, reader) as JsonObject) : {}
  for (const { kind, path, message } of effectsReady(base, change)) reader[kind](path, message)
  const before = isMap(base.layers) ? base.layers : undefined
  if (isMap(change.layers)) change.layers = layersOf(change.layers, before ?? {}, reader)
  else if (before && (change.layers ?? null) !== null) {
    // A slip in the place of them all, which takes none of them away.
    reader.map(change.layers, 'layers', 'the layers by name')
    delete change.layers
  }
  const whole = applyChange(base, change) as JsonObject
  return { read: whole, kept: whole }
}

/**
 * The layers of a change, ready to be put into `base`: one that is off is
 * taken out of both, one that is of another kind now loses the handles it had,
 * which would mean nothing on it, and what is no layer takes nothing from one.
 */
function layersOf(change: JsonObject, base: JsonObject, reader: FieldReader): JsonObject {
  const layers: JsonObject = {}
  for (const [name, layer] of Object.entries(change)) {
    const was = Object.hasOwn(base, name) ? base[name] : undefined
    const path = inside('layers', name)
    if (layer === OFF || layer === null) {
      if (was === undefined && layer === OFF) {
        // Meant was one that is there, in the recipe or in the change itself.
        reader.wrong(path, 'is "off", and there is no such layer to leave out', () =>
          nearestNames(name, [
            ...Object.keys(base),
            ...Object.keys(change).filter((one) => isMap(change[one])),
          ]),
        )
      } else if (was === undefined) {
        reader.mended(path, 'is null, and there is no such layer to take out')
      }
      // A key that is null is taken away.
      layers[name] = null
    } else if (!isMap(was)) layers[name] = layer
    else if (isMap(layer)) layers[name] = turned(was, layer, path, reader)
    else reader.map(layer, path, 'a layer')
  }
  return layers
}

/** The change to one layer, with what it had as another kind taken away. One that was of no kind loses nothing. */
function turned(was: JsonObject, layer: JsonObject, path: string, reader: FieldReader): JsonObject {
  const [before, now] = [kindOf(was), kindOf(layer)]
  if (!before || !now || before === now) return layer
  const lost = Object.keys(was).filter(
    (key) => !LAYER_FIELDS.includes(key) && !Object.hasOwn(layer, key),
  )
  if (lost.length === 0) return layer
  reader.mended(
    path,
    `was ${shown(before)} and is ${shown(now)} now, so it lost its ${listed(lost)}`,
  )
  return { ...Object.fromEntries(lost.map((key) => [key, null])), ...layer }
}

/**
 * What can be said of a change whose recipe was not found. What leans on that
 * recipe is left out: one slip in a name is one mistake. What the change takes
 * away with null is one of those, and no mistake of its own.
 */
function alone(change: JsonObject): JsonObject {
  const its = applyChange({}, change) as JsonObject
  const layers = isMap(its.layers) ? Object.entries(its.layers) : []
  const whole = layers.filter(([, layer]) => isMap(layer) && layer.kind !== undefined)
  return {
    title: 'Not found',
    ...its,
    layers: whole.length > 0 ? Object.fromEntries(whole) : { any: { kind: 'tone' } },
  }
}
