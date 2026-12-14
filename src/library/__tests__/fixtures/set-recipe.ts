// How a sound of the labelled set is written down before it is rendered: what
// is played on which instrument, and what is true of it. The truth is the
// recipe's own (the key that was played, the tempo it was played at) and is
// never read off the sound.

import { type Patch, type PatchDevice } from '../../../core/devices/patch'
import { type RenderPatchOptions } from '../../../dsp/patch-render'
import { factoryPreset } from '../../../dsp/factory'
import { cycled, looped, type Stroke } from '../../../dsp/factory/sounds/recipe'
import { BAR_SEC, type Row, strokesOf, WRITTEN_BPM } from '../../../dsp/factory/sounds/rhythm'
import { type SoundFamily, type SoundKey } from '../../types'

/** What is true of a sound of the set. What is absent is not so, or nobody could say. */
export interface SetLabels {
  /** The instrument with its note, or the pattern with its tempo: what a list of misses is read by. */
  readonly name: string
  readonly family: SoundFamily
  /** Whether it was made to go round. */
  readonly loop: boolean
  /** The key that was played, of a sound that is one note: 69 is 440 Hz. A drum has none here. */
  readonly note?: number
  /** Beats per minute, of a sound that keeps time. */
  readonly tempo?: number
  /** How many beats it holds, of a loop that keeps time. */
  readonly beats?: number
  /** The key it is in, of a sound of several notes. */
  readonly key?: SoundKey
}

export interface SetRecipe {
  readonly is: SetLabels
  readonly patch: Patch
  readonly play: Omit<RenderPatchOptions, 'sampleRate' | 'compile' | 'sliceMs'>
  /** Cut where it has died away, as somebody who cuts sounds for a pack does. */
  readonly cut?: boolean
  /** Turned round, the end first. */
  readonly backwards?: boolean
}

export function bankPatch(id: string): Patch {
  const preset = factoryPreset(id)
  if (!preset) throw new Error(`The bank has no preset "${id}".`)
  return preset
}

export const madePatch = (
  id: string,
  instrument: PatchDevice,
  effects: readonly PatchDevice[] = [],
): Patch => ({ id, name: id, category: 'test', description: id, instrument, effects })

/** One key struck and held for `holdSec`, rendered for `longestSec`. */
export const struck = (
  note: number,
  holdSec: number,
  longestSec: number,
  gain = 0.8,
): SetRecipe['play'] => ({
  durationSec: longestSec,
  phrase: { notes: [{ atSec: 0, durSec: holdSec, note, gain }] },
})

/** Strokes written in beats, played round at `tempo`, what rings past the end lying under the start. */
export function inBeats(
  beats: number,
  tempo: number,
  strokes: readonly Stroke[],
): SetRecipe['play'] {
  const beat = 60 / tempo
  return {
    ...cycled(
      beats * beat,
      strokes.map(([at, hold, note, gain]) => [at * beat, hold * beat, note, gain] as const),
      { passes: 1, crossfadeSec: 0.03 },
    ),
    wholeFramePasses: true,
  }
}

/** `count` bars of rows of steps, played round at `tempo`. */
export function inBars(count: number, tempo: number, rows: readonly Row[]): SetRecipe['play'] {
  const beatSec = 60 / WRITTEN_BPM
  return inBeats(
    (count * BAR_SEC) / beatSec,
    tempo,
    strokesOf(count, rows).map(
      ([at, hold, note, gain]) => [at / beatSec, hold / beatSec, note, gain] as const,
    ),
  )
}

/** Keys held through a loop with no beat, its end crossfaded over its start. */
export const heldRound = (
  seconds: number,
  notes: readonly number[],
  skipSec = 2,
): SetRecipe['play'] => looped(seconds, skipSec, 1, notes)
