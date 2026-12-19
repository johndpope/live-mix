// A sound effect as a model writes it: layers by name, each of one physical
// kind (something is struck, something is poured, air is blown), with plain
// handles that say what the thing is like. A model knows that a heavy oak
// door is large, hollow and wooden. It does not know the frequencies of its
// modes, and never has to.
//
// A sound counts in seconds, where a piece counts in beats.

import { type SpaceName } from '../../game/spaces'

/**
 * How much of something: a number, mostly from 0 to 1, or several that it
 * moves through while the layer lasts, evenly spaced: `[0.2, 0.9, 0.4]`.
 */
export type Amount = number | readonly number[]

/** The kinds of layer there are. Each is a file of `./kinds`. */
export const KIND_NAMES = [
  'struck',
  'cymbal',
  'rubbed',
  'scattered',
  'burst',
  'blown',
  'poured',
  'humming',
  'walking',
  'voiced',
  'tone',
  'played',
  'recorded',
] as const
export type KindName = (typeof KIND_NAMES)[number]

/**
 * A layer again and again: knocks at a door, a ball that comes to rest, birds
 * now and then. Layers with the same `every` come together and from one side,
 * as the parts of one event do: the ball and the floor it meets. For that their
 * `quicken`, `vary` and `spread` have to be the same too, and in a loop all of
 * them say how many `times`, or none does.
 *
 * While a layer repeats, its `pan` moves once over all the times it comes. Its
 * `level`, `lowCut`, `highCut` and the handles of its kind move once in each.
 */
export interface Repeat {
  /** How often in all, where the sound does not end before that. Left out, until it ends. */
  times?: number
  /** Seconds from one to the next. Two numbers: somewhere between them, drawn each time. */
  every: number | readonly [number, number]
  /** Each wait is this many times the one before it: 0.7 for a ball that comes to rest. */
  quicken?: number
  /** Each one is this many dB under the one before it. */
  fall?: number
  /** Each one is this many semitones over the one before it. */
  climb?: number
  /** How unlike each other they are, 0 to 1 (0.3). */
  vary?: number
  /** How far apart they stand from side to side, 0 to 1 (0). */
  spread?: number
}

/** Effects in one place, at most. */
export const MOST_EFFECTS = 6

/** An effect of the package on a layer or on the whole sound. */
export interface SoundEffectDevice {
  device: string
  preset?: string
  params?: Readonly<Record<string, number | string>>
}

/** What every layer has, whatever its kind. The handles of its kind stand beside these. */
export interface LayerFields {
  kind: KindName
  /** When it begins, in seconds (0). */
  at?: number
  /** How long it lasts. What rings out by itself is cut off there. Left out, its kind says. */
  seconds?: number
  /**
   * In dB. Layers at 0 are equally loud, whatever their kind: each is brought
   * to the same loudness before this counts, at its loudest moment. A list is
   * a move, for a sound that swells or dies away.
   */
  level?: Amount
  /** Left -1 to right 1 (0). */
  pan?: Amount
  /** From a point, 0, to all around, 1. What it usually is depends on the kind. */
  width?: number
  /** Seconds to come in and to go out. */
  fade?: readonly [number, number]
  /** Nothing under, and nothing over, so many hertz. */
  lowCut?: Amount
  highCut?: Amount
  /** Played backwards. */
  reverse?: boolean
  repeat?: Repeat
  effects?: readonly (string | SoundEffectDevice)[]
}

/** A layer as it is kept: its fields, and the handles of its kind by name. */
export type SoundLayer = LayerFields & Readonly<Record<string, unknown>>

/** Where a sound is heard: in a place by its name, in one that rings so long, or both. */
export interface SoundSpace {
  name?: SpaceName
  /** Seconds in which its ring falls by 60 dB. Left out, as many as the place has. */
  decaySec?: number
  /** How much of it is the place, 0 to 1. */
  wet?: number
}

/** A sound effect, whole: nothing in it points at another one. */
export interface SoundRecipe {
  format: 1
  title: string
  /** One line: what it is, for whoever looks for it. */
  about?: string
  tags?: readonly string[]
  /** How long it is. Left out, as long as its layers ring. A sound that loops has to say. */
  seconds?: number
  /** It goes round with no seam. */
  loop?: boolean
  layers: Readonly<Record<string, SoundLayer>>
  effects?: readonly (string | SoundEffectDevice)[]
  space?: SpaceName | SoundSpace
  /** Seconds in which the whole comes in and goes out, with its effects and its place. A loop has none. */
  fade?: readonly [number, number]
  /** The peak of the file in dBTP (-1). */
  level?: number
  /** How many different ones are wanted (1). */
  variations?: number
  /** How unlike each other those are, 0 to 1 (0.3). */
  vary?: number
  seed?: number
}

/** A recipe that comes with the package, to be made as it is or to start from. */
export interface StartingRecipe {
  /** `door-close` */
  readonly id: string
  readonly family: SoundEffectFamily
  readonly recipe: SoundRecipe & { readonly about: string; readonly tags: readonly string[] }
}

/** What the recipes that ship are grouped by. All but the last are sound effects. A part of a piece plays any of them. */
export const SOUND_EFFECT_FAMILIES = [
  'interface',
  'objects',
  'people',
  'creatures',
  'weather',
  'water',
  'fire',
  'machines',
  'impacts',
  'transitions',
  'places',
  'drums',
] as const
export type SoundEffectFamily = (typeof SOUND_EFFECT_FAMILIES)[number]
