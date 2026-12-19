// Measures a thing of the catalogue: plays it, and takes its figures. Two
// things of a kind are played the same, or their figures could not be set
// against each other. What ships with the package was measured once
// (`scripts/measure-bank.mjs`), and what is in a pack is when it is found.

import { loudnessFromMeanSquare } from '../../core/analysis/loudness'
import { type Patch, type PatchDevice } from '../../core/devices/patch'
import { type PlanarAudio } from '../../core/render/encode'
import {
  CHAIN_PREVIEW_PATCH,
  type FactoryPreset,
  type FactoryPresetCategory,
  factoryChain,
  factoryPreset,
  PREVIEW_SECONDS,
  previewPhrase,
} from '../../dsp/factory'
import { type Phrase } from '../../dsp/patch-render'
import { hearSound } from '../../library/hear'
import { inline, type Workers } from '../jobs'
import { livesInContext, throughDevices } from '../piece/chain'
import { kitDrums } from '../piece/drums'
import { recipeNamed, renderSound, type StartingRecipe } from '../sound'
import { loudestPower } from '../sound/loudness'
import { heardRecipe, heardTakes } from '../tools/heard-sound'
import { INTO_EFFECTS } from './facts'
import {
  factsOfEffect,
  factsOfNotes,
  factsOfRecipe,
  type HeardNote,
  loudnessOf,
  notesThatSpeak,
} from './hear'
import { type CatalogueEntry, type CatalogueFacts, type CatalogueFamily } from './types'

export interface MeasureOptions {
  /** Who renders. Without it the calling thread does. */
  readonly workers?: Workers
  readonly signal?: AbortSignal
}

const RATE = 48_000
/** How long the key of the one note is held, and how long is listened after that. */
const HELD_SEC = 4
const AFTER_SEC = 8

/** The one note a sound is asked for, where the middle of the keys is not what it is for. */
const MIDDLES: Readonly<Partial<Record<CatalogueFamily, number>>> = {
  ...{ bass: 38, drone: 45, wind: 65, bell: 72 },
}
const MIDDLE = 60
/** Its notes are tried from a low C to a high one in steps of six semitones, each for as long as a quick note is. */
const LOWEST_TRIED = 24
const HIGHEST_TRIED = 108
const STEP = 6
const TRIED_SEC = 0.6
/** A pitch that is less sure than this is none. */
const SURE = 0.5

/** The groups the bank lists its presets under, where a family has another name. */
const CATEGORIES: Readonly<Partial<Record<CatalogueFamily, FactoryPresetCategory>>> = {
  strings: 'string',
  drums: 'drum',
}

/** Measures a thing that ships with the package, but for what is in a pack. */
export async function measureEntry(
  entry: CatalogueEntry,
  options: MeasureOptions = {},
): Promise<CatalogueFacts> {
  const { kind, id, preset, family } = entry
  switch (kind) {
    case 'sound': {
      const ofBank = preset === undefined ? factoryPreset(id) : undefined
      if (ofBank) return measurePreset(ofBank, family, options)
      const category = CATEGORIES[family] ?? (family as FactoryPresetCategory)
      const instrument = { deviceId: id, ...(preset !== undefined && { preset }) }
      return measurePreset(
        { id, name: id, description: '', category, instrument, effects: [] },
        family,
        options,
      )
    }
    case 'effect': {
      const ofBank = preset === undefined ? factoryChain(id) : undefined
      const device = { deviceId: id, ...(preset !== undefined && { preset }) }
      return measureEffects(ofBank?.effects ?? [device], options)
    }
    case 'recipe': {
      const starting = recipeNamed(id)
      if (!starting) throw new Error(`live-mix: there is no recipe "${id}"`)
      return measureRecipe(starting, options)
    }
  }
}

/** Measures a preset: the phrase it is auditioned with, then one note, then which notes it is good for. */
export async function measurePreset(
  preset: FactoryPreset,
  family: CatalogueFamily,
  { workers = inline, signal }: MeasureOptions = {},
): Promise<CatalogueFacts> {
  const render = (patch: Patch, phrase: Phrase, durationSec: number): Promise<PlanarAudio> =>
    workers.run(
      'patch',
      { patch, phrase, durationSec, sampleRate: RATE, alignLatency: true },
      { signal },
    )
  const middle = MIDDLES[family] ?? MIDDLE
  const played = await render(preset, previewPhrase(preset), PREVIEW_SECONDS)
  const note = await render(preset, held(middle, HELD_SEC), HELD_SEC + AFTER_SEC)
  const facts = factsOfNotes(played, note, HELD_SEC)
  // The keys of a kit are its drums, and none of them is higher than another.
  if (kitDrums(preset.instrument.deviceId)) return facts
  // What comes after the instrument says nothing of which notes it has.
  const alone = { ...preset, maker: undefined, effects: [] }
  const notes: HeardNote[] = []
  for (let key = LOWEST_TRIED; key <= HIGHEST_TRIED; key += STEP) {
    const { channels } = await render(alone, held(key, TRIED_SEC), TRIED_SEC)
    const [left, right] = channels
    const { pitch } = hearSound(channels, RATE)
    notes.push({
      note: key,
      loudness: loudnessFromMeanSquare(2 * loudestPower([left, right], RATE)),
      pitch: pitch && pitch.sure > SURE ? pitch.value : null,
    })
  }
  return { ...facts, ...notesThatSpeak(notes, middle) }
}

const held = (note: number, durSec: number): Phrase => ({ notes: [{ atSec: 0, durSec, note }] })

// --- Effects ------------------------------------------------------------------------

/** How long something goes into an effect, and how long is listened after that. */
const INPUT_SEC = 6
/** It is cut while it still sounds, over this long, so that nothing but the effect rings on. */
const CUT_SEC = 0.01
/** A beat lies this far under the chords that go in with it, in dB. */
const BEAT_UNDER = 3

/** Chords with gaps between them, the last one held until it is cut. */
const CHORDS: Phrase = {
  notes: [
    { atSec: 0, durSec: 1.2, note: 57 },
    { atSec: 0.6, durSec: 1.2, note: 64 },
    { atSec: 1.2, durSec: 1.2, note: 72 },
    { atSec: 2.4, durSec: 1.5, note: 69 },
    { atSec: 2.4, durSec: 1.5, note: 53 },
    { atSec: 4, durSec: 1, note: 76, gain: 0.6 },
    { atSec: 5.5, durSec: 1, note: 57 },
    { atSec: 5.5, durSec: 1, note: 64 },
    { atSec: 5.5, durSec: 1, note: 72 },
  ],
}

/** Kick and snare in turn every half a second, and a hat between them. */
const BEAT: Phrase = {
  notes: Array.from({ length: 24 }, (_, n) => ({
    ...{ atSec: n / 4, durSec: 0.1 },
    ...(n % 2 === 1 ? { note: 66, gain: 0.5 } : { note: n % 4 === 0 ? 60 : 62, gain: 0.9 }),
  })),
}

let into: Promise<PlanarAudio> | undefined

/** What goes through every effect: it has a low end and an edge, and struck sounds and held ones. */
async function madeInput({ workers = inline }: MeasureOptions): Promise<PlanarAudio> {
  const render = (patch: Patch, phrase: Phrase): Promise<PlanarAudio> =>
    workers.run('patch', { patch, phrase, durationSec: INPUT_SEC, sampleRate: RATE })
  const chords = await render(CHAIN_PREVIEW_PATCH, CHORDS)
  const beat = await render({ ...CHAIN_PREVIEW_PATCH, instrument: { deviceId: 'drum-kit' } }, BEAT)
  const inputFrames = INPUT_SEC * RATE
  const gainTo = (audio: PlanarAudio, lufs: number): number =>
    10 ** ((lufs - loudnessOf(audio, inputFrames)) / 20)
  const under = gainTo(chords, 0)
  const beside = gainTo(beat, -BEAT_UNDER)
  const mixed = {
    sampleRate: RATE,
    channels: chords.channels.map((channel, side) => {
      const struck = beat.channels[side]
      const out = new Float32Array((INPUT_SEC + AFTER_SEC) * RATE)
      const cut = CUT_SEC * RATE
      for (let i = 0; i < inputFrames; i += 1) {
        const left = Math.min(1, (inputFrames - i) / cut)
        out[i] = left * (under * channel[i] + beside * struck[i])
      }
      return out
    }),
  }
  const gain = gainTo(mixed, INTO_EFFECTS)
  for (const channel of mixed.channels) {
    for (let i = 0; i < inputFrames; i += 1) channel[i] *= gain
  }
  return mixed
}

/** Measures what a chain of effects does to one phrase, the same one for every chain. */
async function measureEffects(
  effects: readonly PatchDevice[],
  options: MeasureOptions,
): Promise<CatalogueFacts> {
  const { workers = inline, signal } = options
  into ??= madeInput(options)
  const input = await into
  const after = effects.some(livesInContext)
    ? await throughDevices(input, effects, [], { seed: 1, signal })
    : await workers.run(
        'patch',
        {
          patch: { ...CHAIN_PREVIEW_PATCH, instrument: undefined, effects },
          ...{ input, durationSec: INPUT_SEC + AFTER_SEC, sampleRate: RATE, alignLatency: true },
        },
        { signal },
      )
  return factsOfEffect(input, after, INPUT_SEC)
}

// --- Recipes ------------------------------------------------------------------------

/** Measures a sound effect as it is written, and which notes a part can ask it for. What goes round is held, and plays no tune. */
async function measureRecipe(
  starting: StartingRecipe,
  { workers = inline, signal }: MeasureOptions,
): Promise<CatalogueFacts> {
  const { recipe } = starting
  const audio = await renderSound(recipe, { sampleRate: RATE, signal })
  if (recipe.loop === true) return factsOfRecipe(audio, true)
  const read = (): Promise<readonly PlanarAudio[]> => Promise.resolve([audio])
  const { range } = await heardRecipe(await heardTakes([audio], workers), starting, read)
  const facts = factsOfRecipe(audio, false)
  return range ? { ...facts, lowest: range[0], highest: range[1] } : facts
}
