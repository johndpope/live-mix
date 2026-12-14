// The labelled set: sounds whose truth is known because they were made here,
// rendered from the package's own instruments. Hearing is measured on it, and
// so is whatever else of the library wants a folder of sounds it knows the
// answers to.
//
// It holds what a folder of samples holds: every drum of the three stock kits
// struck once, pitched instruments struck once at two or three keys, drum
// loops, loops with notes and chords in them, and noise and weather, struck
// and going round. What is in each part, and how it was chosen, is said at the
// top of the file that lists it (./fixtures/set-*.ts).
//
// A render is a pure function of its recipe, so the set is the same samples on
// every run. All of it is some twelve minutes of sound, so a test asks for the
// parts it needs.

import { compileFromDisk } from '../../dsp/__tests__/render-support'
import { peakOf, renderPatch } from '../../dsp/patch-render'
import { beatRecipes, drumRecipes } from './fixtures/set-beats'
import { noiseRecipes } from './fixtures/set-noises'
import { noteRecipes } from './fixtures/set-notes'
import { phraseRecipes } from './fixtures/set-phrases'
import { type SetLabels, type SetRecipe } from './fixtures/set-recipe'

/** A sound of the set with its truth. */
export interface RenderedSound extends SetLabels {
  /** Left and right. */
  readonly audio: readonly Float32Array[]
  readonly sampleRate: number
}

const PARTS = {
  /** Every drum of the three stock kits, struck once. */
  drums: drumRecipes,
  /** Pitched instruments, one key struck once. */
  notes: noteRecipes,
  /** Drum loops of 1 to 4 bars, 62 to 178 beats a minute. */
  beats: beatRecipes,
  /** Lines, chords that change, and chords and keys held through, all going round. */
  phrases: phraseRecipes,
  /** Noise and weather, struck and going round. */
  noises: noiseRecipes,
} as const

export type SetPart = keyof typeof PARTS
const SET_PARTS = Object.keys(PARTS) as readonly SetPart[]

/** What most files of samples are at. */
const SAMPLE_RATE = 44100

/**
 * A sound cut where it has died away, 60 dB under its largest sample, with a
 * fade of 5 ms. One that has not by the end of its render is faded out over
 * the last quarter of a second, unless it stops there by itself.
 */
function cutWhereItDies(audio: readonly Float32Array[], stops: boolean): Float32Array[] {
  const floor = peakOf(audio) / 1000
  const whole = audio[0].length
  let frames = whole
  while (frames > 1 && audio.every((channel) => Math.abs(channel[frames - 1]) < floor)) frames -= 1
  const fade = Math.min(frames, Math.round((frames < whole || stops ? 0.005 : 0.25) * SAMPLE_RATE))
  return audio.map((channel) => {
    const out = channel.slice(0, frames)
    for (let i = 0; i < fade; i += 1) out[frames - 1 - i] *= i / fade
    return out
  })
}

async function render({ is, patch, play, cut, backwards }: SetRecipe): Promise<RenderedSound> {
  const { channels, sampleRate } = await renderPatch(patch, {
    ...play,
    sampleRate: SAMPLE_RATE,
    compile: compileFromDisk,
    sliceMs: 0,
  })
  const held = play.phrase?.notes[0].durSec ?? 0
  const audio = cut ? cutWhereItDies(channels, held >= play.durationSec) : channels
  if (backwards) for (const channel of audio) channel.reverse()
  return { ...is, audio, sampleRate }
}

/** The set, or the parts of it that are named, in the order they are named. */
export async function renderedSet(parts: readonly SetPart[] = SET_PARTS): Promise<RenderedSound[]> {
  const sounds: RenderedSound[] = []
  for (const part of parts) for (const recipe of PARTS[part]()) sounds.push(await render(recipe))
  return sounds
}
