// A whole recipe, read: what is said of the sound, then its layers one by one.
// Whoever renders a recipe reads it here first as well, so what one was
// written by hand with is held to the same limits as what a model wrote.

import { SPACES, type SpaceName } from '../../game/spaces'
import { type JsonValue } from '../../core/json'
import { type FieldReader, type Fields, inside } from '../fields'
import { amount, shown } from '../say'
import { KINDS } from './kinds'
import {
  type AroundLayer,
  LAYER_FIELDS,
  LONGEST,
  LONGEST_LOOP,
  readEffects,
  readFade,
  readLayer,
} from './read-layer'
import { type SoundLayer, type SoundRecipe, type SoundSpace } from './types'

/** The places a sound can be in. */
export const SPACE_NAMES = Object.keys(SPACES) as SpaceName[]

const MOST_LAYERS = 16
const MOST_VARIATIONS = 32
const MOST_TAGS = 40
const LARGEST_SEED = 4294967295

const FIELDS = [
  'format',
  'title',
  'about',
  'tags',
  'seconds',
  'loop',
  'layers',
  'effects',
  'space',
  'fade',
  'level',
  'variations',
  'vary',
  'seed',
]

/** What can be said of a layer, whatever its kind, and not of the whole sound. */
const OF_A_LAYER: ReadonlySet<string> = new Set([
  ...LAYER_FIELDS,
  ...Object.values(KINDS).flatMap(({ handles }) => Object.keys(handles)),
])

const isMap = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** Where a key of a recipe belongs that is the name of a layer, or is said of one. */
function ofLayers(key: string, { [key]: value, layers }: Fields): string | undefined {
  const names = isMap(layers) ? Object.keys(layers) : []
  if (names.includes(key) || (isMap(value) && value.kind !== undefined)) {
    return `is a layer, and layers stand in "layers", as in {"layers": {${JSON.stringify(key)}: {…}}}`
  }
  if (!OF_A_LAYER.has(key)) return undefined
  const [name = 'body'] = names
  return `is said of a layer, as in {"layers": {${JSON.stringify(name)}: {${JSON.stringify(key)}: …}}}`
}

/** What `plain` made of a document as a recipe, where it is one. What is wrong with it is told to `reader`. */
export function readWhole(
  value: JsonValue | undefined,
  reader: FieldReader,
): SoundRecipe | undefined {
  if (value === undefined) {
    if (!reader.stopped) reader.wrong('', 'is nothing, where a recipe is meant')
    return undefined
  }
  const map = reader.map(value, '', 'a recipe')
  if (!map) return undefined
  reader.only(map, '', FIELDS, (key) => ofLayers(key, map))

  if (map.format !== undefined && Number(map.format) !== 1) {
    reader.wrong('format', `is ${shown(map.format)}, and the only format there is, is 1`)
  }
  const title = reader.text(map.title, 'title', 'a title')
  if (map.title === undefined || title?.trim() === '') {
    reader.wrong('title', 'is missing: one line that names the sound')
  }
  const about = reader.text(map.about, 'about', 'a line about the sound', 300)
  const tags = reader
    .list(map.tags, 'tags', 'tags', MOST_TAGS)
    ?.flatMap((tag, index) => reader.text(tag, inside('tags', index), 'a tag', 60) ?? [])

  const loop = reader.flag(map.loop, 'loop')
  const seconds = reader.number(map.seconds, 'seconds', {
    what: loop ? 'the length of a loop in seconds' : 'the length of a sound in seconds',
    least: 0.01,
    most: loop ? LONGEST_LOOP : LONGEST,
  })
  if (loop && map.seconds === undefined) {
    reader.wrong(
      'seconds',
      'is missing: a sound that goes round in a loop has to say how long it is',
    )
  }

  // A length that could not be read has been told of. It is no reason to call a repeat endless.
  const around = {
    seconds: map.seconds === undefined ? undefined : (seconds ?? LONGEST_LOOP),
    loop: loop === true,
  }
  const layers = readLayers(map.layers, reader, around)
  const effects = readEffects(map.effects, 'effects', reader)
  const space = readSpace(map.space, reader)
  const fade = readFade(map.fade, 'fade', reader)
  if (fade && loop) {
    reader.mended('fade', 'was left out: a sound that goes round has no start and no end')
  }
  const level = reader.number(map.level, 'level', {
    what: 'the peak in dBTP',
    least: -60,
    most: 0,
    bring: true,
  })
  const variations = reader.number(map.variations, 'variations', {
    what: 'how many variations there are',
    least: 1,
    most: MOST_VARIATIONS,
    whole: true,
    bring: true,
  })
  const vary = reader.number(map.vary, 'vary', {
    what: 'how unlike they are',
    least: 0,
    most: 1,
    bring: true,
  })
  const seed = reader.number(map.seed, 'seed', {
    what: 'a seed',
    least: 0,
    most: LARGEST_SEED,
    whole: true,
  })
  if (title === undefined || layers === undefined || reader.stopped) return undefined
  const said = {
    ...{ about, tags, seconds, loop, layers, effects, space },
    ...(!loop && { fade }),
    ...{ level, variations, vary, seed },
  }
  const recipe: Record<string, unknown> = { format: 1, title }
  for (const [key, one] of Object.entries(said)) if (one !== undefined) recipe[key] = one
  return recipe as unknown as SoundRecipe
}

function readLayers(
  value: unknown,
  reader: FieldReader,
  around: AroundLayer,
): Readonly<Record<string, SoundLayer>> | undefined {
  if (value === undefined) {
    reader.wrong('layers', 'is missing: a sound is made of at least one layer')
    return undefined
  }
  const map = reader.map(value, 'layers', 'the layers by name')
  if (!map) return undefined
  if (Object.keys(map).length === 0) {
    reader.wrong('layers', 'is empty: a sound is made of at least one layer')
    return undefined
  }
  const layers: Record<string, SoundLayer> = {}
  for (const [name, one] of reader.named(map, 'layers', 'a layer', MOST_LAYERS)) {
    const layer = readLayer(one, inside('layers', name), reader, around)
    if (layer) layers[name] = layer
  }
  return layers
}

function readSpace(value: unknown, reader: FieldReader): SpaceName | SoundSpace | undefined {
  if (value === undefined) return undefined
  if (typeof value === 'string') return reader.word(value, 'space', 'a place', SPACE_NAMES)
  const map = reader.map(value, 'space', 'a place')
  if (!map) return undefined
  reader.only(map, 'space', ['name', 'decaySec', 'wet'])
  const name = reader.word(map.name, 'space.name', 'a place', SPACE_NAMES)
  const decaySec = reader.number(map.decaySec, 'space.decaySec', {
    what: 'how long it rings in seconds',
    ...{ least: 0.1, most: 30, bring: true },
  })
  if (map.name === undefined && map.decaySec === undefined) {
    reader.wrong('space', 'names no place, as in {"name": "hall"}')
  }
  const wet = readWet(map.wet, reader)
  return {
    ...(name === undefined ? {} : { name }),
    ...(decaySec === undefined ? {} : { decaySec }),
    ...(wet === undefined ? {} : { wet }),
  }
}

/**
 * How much of a sound is its place. That is a share here, and a level in dB in
 * a room of a bank, so a number under nothing is taken for the other one, and
 * nothing at all is told: to a bank it is as much as there usually is.
 */
function readWet(value: unknown, reader: FieldReader): number | undefined {
  const what = 'how much of it is the place'
  const level = typeof value === 'string' ? Number(value) : value
  if (typeof level === 'number' && level < 0) {
    const share = Math.round((2000 / Math.PI) * Math.atan(10 ** (level / 20))) / 1000
    reader.mended(
      'space.wet',
      `${what} goes from 0 to 1: ${amount(level)} was read as the place ${amount(-level)} dB under the sound itself, which is ${amount(share)}`,
    )
    return share
  }
  const wet = reader.number(value, 'space.wet', { what, least: 0, most: 1, bring: true })
  if (wet === 0) {
    reader.mended(
      'space.wet',
      'is 0, so nothing is heard of the place: it is a share here, and left out it is as much as usual',
    )
  }
  return wet
}
