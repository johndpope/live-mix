// One layer of a recipe, read. What every layer has is read here, and the
// handles of its kind by what the kind says of them, so a new kind needs
// nothing said about it in this file.

import { type FieldReader, inside, type NumberRule } from '../fields'
import { listed, nearestNames } from '../names'
import { readEffectOrChain } from '../piece/effects'
import { amount, counted, shown } from '../say'
import { effectOf, RENDERED_DEVICES } from './devices'
import { readAmount, readHandle } from './handles'
import { KINDS } from './kinds'
import { type Kind } from './kinds/kind'
import {
  KIND_NAMES,
  type LayerFields,
  MOST_EFFECTS,
  type Repeat,
  type SoundEffectDevice,
  type SoundLayer,
} from './types'

/** The longest sound that ends, and the longest that goes round, in seconds. */
export const LONGEST = 60
export const LONGEST_LOOP = 120
/** Times in one repeat. */
export const MOST_TIMES = 200

/** What a layer is read knowing of the sound it is in. */
export interface AroundLayer {
  /** How long the sound is, where it says. */
  readonly seconds: number | undefined
  readonly loop: boolean
}

type Reads = {
  readonly [Field in Exclude<keyof LayerFields, 'kind'>]-?: (
    value: unknown,
    path: string,
    reader: FieldReader,
    around: AroundLayer,
  ) => LayerFields[Field]
}

const DECIBELS = { what: 'a level in dB', least: -96, most: 24, moves: true, bring: true }
const SIDE = {
  what: 'a place from left, -1, to right, 1,',
  least: -1,
  most: 1,
  moves: true,
  bring: true,
}
const CUT = { what: 'a frequency in hertz', least: 5, most: 24_000, moves: true, bring: true }

const longest = ({ loop }: AroundLayer): number => (loop ? LONGEST_LOOP : LONGEST)

/** What every layer has, and how each is read. */
const FIELDS: Reads = {
  at: (value, path, reader, around) => {
    const rule = { what: 'when it begins, in seconds,', least: 0, most: longest(around) }
    const at = reader.number(value, path, rule)
    const over = around.seconds ?? longest(around)
    if (at === undefined || at < over) return at
    reader.wrong(path, `begins ${amount(at)} s in, and the sound is over after ${amount(over)} s`)
    return undefined
  },
  seconds: (value, path, reader, around) =>
    reader.number(value, path, {
      what: 'how long it lasts, in seconds,',
      least: 0.005,
      most: longest(around),
    }),
  level: (value, path, reader) => readAmount(value, path, DECIBELS, reader),
  pan: (value, path, reader) => readAmount(value, path, SIDE, reader),
  width: (value, path, reader) =>
    reader.number(value, path, { what: 'a width', least: 0, most: 1, bring: true }),
  fade: readFade,
  lowCut: (value, path, reader) => readAmount(value, path, CUT, reader),
  highCut: (value, path, reader) => readAmount(value, path, CUT, reader),
  reverse: (value, path, reader) => reader.flag(value, path),
  repeat: readRepeat,
  effects: readEffects,
}

/** The kind that a word with a slip in it is the name of, so that what is wrong beside it is told with it. */
function kindLike(word: unknown): Kind | undefined {
  const near = typeof word === 'string' ? nearestNames(word, KIND_NAMES) : []
  const [name] = KIND_NAMES.filter((each) => each === near[0])
  return near.length === 1 ? KINDS[name] : undefined
}

/** A layer that was read, or nothing when it cannot be told what it is. */
export function readLayer(
  value: unknown,
  path: string,
  reader: FieldReader,
  around: AroundLayer,
): SoundLayer | undefined {
  const map = reader.map(value, path, 'a layer')
  if (!map) return undefined
  if (map.kind === undefined) {
    reader.wrong(path, `does not say its kind, which is one of ${listed(KIND_NAMES, 'or')}`)
  }
  const name = reader.word(map.kind, inside(path, 'kind'), 'a kind of layer', KIND_NAMES)
  const kind = name === undefined ? undefined : KINDS[name]
  const meant = kind ?? kindLike(map.kind)
  if (meant) reader.only(map, path, ['kind', ...Object.keys(FIELDS), ...Object.keys(meant.handles)])

  let layer: Record<string, unknown> = { kind: name }
  for (const field of Object.keys(FIELDS) as (keyof typeof FIELDS)[]) {
    const read = FIELDS[field](map[field], inside(path, field), reader, around)
    if (read !== undefined) layer[field] = read
  }
  for (const [handle, what] of Object.entries(meant?.handles ?? {})) {
    const read = readHandle(handle, what, map[handle], inside(path, handle), reader)
    if (read !== undefined) layer[handle] = read
  }
  if (meant?.check) {
    layer = { ...layer, ...meant.check(layer, path, reader, heardFor(layer, around)) }
  }
  if (kind && layer.fade !== undefined && goesRound(kind, layer, around)) {
    delete layer.fade
    reader.mended(
      inside(path, 'fade'),
      'was left out: this layer goes round with the loop, and has no start and no end',
    )
  }
  if (layer.repeat && !reader.stopped) reachesEnd(layer, path, reader, around)
  return layer as unknown as SoundLayer
}

/** How many seconds of a layer are heard at most: as many as it says, and none after the sound it is in is over. */
function heardFor(
  { at = 0, seconds = LONGEST }: Pick<LayerFields, 'at' | 'seconds'>,
  around: AroundLayer,
): number {
  // In a loop what passes the end comes round.
  return around.loop ? seconds : Math.min(seconds, (around.seconds ?? LONGEST) - at)
}

/**
 * Says so where a layer does not come as often as it is to: the sound is over
 * before the last of so many times, or it goes on after a layer that is to
 * come until the end has come as often as one may.
 */
function reachesEnd(
  { at = 0, repeat }: Pick<LayerFields, 'at' | 'repeat'>,
  path: string,
  reader: FieldReader,
  { seconds, loop }: AroundLayer,
): void {
  if (!repeat) return
  const { times, every, quicken = 1 } = repeat
  const over = seconds ?? LONGEST
  const until = loop ? over : over - at
  const most = times ?? MOST_TIMES
  let wait = typeof every === 'number' ? every : (every[0] + every[1]) / 2
  let comes = 0
  let heard = 1
  for (let n = 1; n <= most; n += 1) {
    comes += Math.max(SHORTEST_WAIT, wait)
    wait *= quicken
    // Ten waits of a tenth come to a hair less than one, as a computer adds them up.
    if (n < most && comes < until - SHORTEST_WAIT) heard += 1
  }
  if (times === undefined && comes < until) {
    reader.mended(
      inside(path, 'repeat'),
      `comes ${MOST_TIMES} times at most, so it is over after about ${(at + comes).toFixed(0)} s, and the sound goes on for ${amount(over)} s`,
    )
  }
  if (times !== undefined && heard < times) {
    const longest = seconds === undefined ? ', the longest one can be' : ''
    reader.mended(
      inside(path, 'repeat'),
      `comes about ${counted(heard, 'time')} and not ${times}, as the ${loop ? 'loop' : 'sound'} is over after ${amount(over)} s${longest}`,
    )
  }
}

/** Whether a layer is as long as the loop it is in, so that its end is its start: it goes on, comes once, and nothing cuts it short. */
export function goesRound(
  kind: Kind,
  layer: Pick<LayerFields, 'seconds' | 'repeat'>,
  { seconds, loop }: AroundLayer,
): boolean {
  if (!loop || seconds === undefined || layer.repeat !== undefined) return false
  if (layer.seconds === undefined) return kind.lasts === 'goes on'
  return kind.lasts !== 'rings out' && layer.seconds >= seconds
}

/** What a layer has whatever its kind. */
export const LAYER_FIELDS: readonly string[] = ['kind', ...Object.keys(FIELDS)]

function readRepeat(
  value: unknown,
  path: string,
  reader: FieldReader,
  { seconds }: AroundLayer,
): Repeat | undefined {
  const map = reader.map(value, path, 'a repeat')
  if (!map) return undefined
  reader.only(map, path, ['times', 'every', 'quicken', 'fall', 'climb', 'vary', 'spread'])
  const read = (key: string, rule: NumberRule): number | undefined =>
    reader.number(map[key], inside(path, key), rule)
  const times = read('times', {
    what: 'how often it comes',
    least: 1,
    most: MOST_TIMES,
    whole: true,
    bring: true,
  })
  const every = readEvery(map.every, inside(path, 'every'), reader)
  const more = {
    quicken: read('quicken', { what: 'a ratio of one wait to the next', least: 0.1, most: 4 }),
    fall: read('fall', { what: 'a fall in dB', least: -24, most: 60, bring: true }),
    climb: read('climb', { what: 'a climb in semitones', least: -24, most: 24, bring: true }),
    vary: read('vary', { what: 'how unlike they are', least: 0, most: 1, bring: true }),
    spread: read('spread', { what: 'how far apart they stand', least: 0, most: 1, bring: true }),
  }
  if (map.times === undefined && seconds === undefined) {
    reader.wrong(
      path,
      'has no end: it needs how many `times`, or the whole sound how many `seconds`',
    )
  }
  if (every === undefined) return undefined
  const repeat: Record<string, unknown> = times === undefined ? { every } : { times, every }
  for (const [key, one] of Object.entries(more)) if (one !== undefined) repeat[key] = one
  return repeat as unknown as Repeat
}

/** The shortest wait between two times, in seconds. */
export const SHORTEST_WAIT = 0.005

function readEvery(value: unknown, path: string, reader: FieldReader): Repeat['every'] | undefined {
  const rule = {
    what: 'the seconds from one to the next',
    least: SHORTEST_WAIT,
    most: LONGEST_LOOP,
  }
  if (value === undefined) {
    reader.wrong(
      path,
      'is missing: the seconds from one to the next, or two numbers to draw between',
    )
    return undefined
  }
  if (!Array.isArray(value)) return reader.number(value, path, rule)
  if (value.length !== 2) {
    reader.wrong(path, `is ${shown(value)}, where one number is meant, or two to draw between`)
    return undefined
  }
  const [a, b] = value.map((one, index) => reader.number(one, inside(path, index), rule))
  return a === undefined || b === undefined ? undefined : [Math.min(a, b), Math.max(a, b)]
}

/** How a layer, or the whole of a sound, comes in and goes out. */
export function readFade(
  value: unknown,
  path: string,
  reader: FieldReader,
): readonly [number, number] | undefined {
  if (value === undefined) return undefined
  const two = Array.isArray(value) && value.length === 2 ? (value as unknown[]) : undefined
  if (!two) {
    reader.wrong(
      path,
      `is ${shown(value)}, where two numbers are meant: the seconds to come in and to go out`,
    )
    return undefined
  }
  const rule = { what: 'a fade in seconds', least: 0, most: LONGEST_LOOP, bring: true }
  const [into, out] = two.map((one, index) => reader.number(one, inside(path, index), rule))
  return into === undefined || out === undefined ? undefined : [into, out]
}

/**
 * The effects in one place, each kept by its name alone where nothing on it is
 * set. A chain of the bank is written out as the effects in it, as in a piece.
 */
export function readEffects(
  value: unknown,
  path: string,
  reader: FieldReader,
): LayerFields['effects'] {
  const kept: (string | SoundEffectDevice)[] = []
  const list = reader.list(value, path, 'effects', MOST_EFFECTS)
  list?.forEach((one, index) => {
    // One that stands in no list is told of at the place where it stands.
    const at = Array.isArray(value) ? inside(path, index) : path
    const its = typeof one === 'string' ? { device: one } : one
    kept.push(...readEffectOrChain(its, at, RENDERED_DEVICES, reader).map(effectOf))
  })
  if (kept.length > MOST_EFFECTS) {
    const message = `comes to ${kept.length} effects with those that a chain stands for, and ${MOST_EFFECTS} are the most`
    reader.wrong(path, message)
  }
  return list && kept
}
