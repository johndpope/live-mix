// A recipe made into samples. Every layer is made by itself and summed, then
// the sum goes through the effects of the whole, into its place, to its
// length and to its peak. The same recipe gives the same samples on every run,
// since all chance in it is drawn from its seed.

import { truePeakOf } from '../../core/analysis/loudness'
import { type PlanarAudio } from '../../core/render/encode'
import { FieldReader } from '../fields'
import { issueLine } from '../issues'
import { Bus } from './bus'
import { throughEffects } from './effects'
import { KINDS } from './kinds'
import { factor, loudestPower, scaled } from './loudness'
import { type Job, makeLayer } from './make-layer'
import { closeAround, inPlace } from './place'
import { plain } from './plain'
import { LONGEST } from './read-layer'
import { readWhole } from './read-recipe'
import { faded, goneAt, type Sides } from './shape'
import { type SoundRecipe } from './types'

export interface RenderSoundOptions {
  /** Which of its variations, from 0, which is the recipe as it is written. */
  variation?: number
  /**
   * The first of its variations, from whoever has rendered it: a later one is
   * brought to the loudness of it. Left out, it is rendered again for that,
   * with the sounds that are handed in for the later one.
   */
  first?: PlanarAudio
  /** 48000 unless given. */
  sampleRate?: number
  /** The sound behind a `recorded` layer's reference. */
  sounds?: (reference: string) => PlanarAudio | undefined
  /** Gives the thread back between two passes over the sound, once so many milliseconds are over (12). 0 renders in one go. */
  sliceMs?: number
  signal?: AbortSignal
}

/** The peak of a file in dBTP when the recipe names none. */
const USUAL_LEVEL = -1
/** A sound is over where it has fallen this far under its loudest. */
export const OVER_DB = 60

/**
 * Renders a recipe to a left and a right. Throws, with everything that is
 * wrong in it, when it is no recipe, and when a layer asks for a recorded
 * sound that `sounds` does not give.
 */
export async function renderSound(
  recipe: SoundRecipe,
  options: RenderSoundOptions = {},
): Promise<PlanarAudio> {
  const { variation = 0, first, sampleRate = 48_000, sounds, sliceMs = 12, signal } = options
  if (!Number.isInteger(variation) || variation < 0) {
    throw new Error(`live-mix: a variation is a whole number from 0, not ${variation}`)
  }
  if (!(sampleRate >= 8000 && sampleRate <= 192_000)) {
    throw new Error(`live-mix: a sound is rendered at 8000 to 192000 Hz, not at ${sampleRate}`)
  }
  const reader = new FieldReader()
  const read = readWhole(plain(recipe, reader), reader)
  if (!read) {
    const wrong = reader.issues.map((issue) => `- ${issueLine(issue)}`)
    throw new Error(`live-mix: this recipe cannot be rendered\n${wrong.join('\n')}`)
  }
  signal?.throwIfAborted()
  const job = (which: number): Job => ({
    recipe: read,
    variation: which,
    rate: sampleRate,
    sliceMs,
    signal,
    sounds: (reference) => sounds?.(reference),
    breathe: breather(sliceMs, signal),
  })
  const asked = job(variation)
  const sound = await mixed(asked)
  const round = read.loop === true
  const peak = factor(read.level ?? USUAL_LEVEL)
  if (variation === 0) toPeak(sound, peak, sampleRate, round)
  else await asLoudAs(await loudnessOfFirst(), sound, peak, asked)
  return { channels: [...sound], sampleRate }

  async function loudnessOfFirst(): Promise<number> {
    const [left, right = left] = first?.channels ?? []
    if (first && left) return loudestPower([left, right], first.sampleRate, round)
    const made = await mixed(job(0))
    toPeak(made, peak, sampleRate, round)
    return loudestPower(made, sampleRate, round)
  }
}

/** Gives the thread back when a slice is over, and ends a render that was called off. */
function breather(sliceMs: number, signal: AbortSignal | undefined): () => Promise<void> {
  if (sliceMs <= 0) {
    return () => {
      signal?.throwIfAborted()
      return Promise.resolve()
    }
  }
  let began = performance.now()
  return async () => {
    if (performance.now() - began < sliceMs) return
    await new Promise((resolve) => setTimeout(resolve, 0))
    signal?.throwIfAborted()
    began = performance.now()
  }
}

/** The whole sound at whatever level it comes out. */
async function mixed(job: Job): Promise<Sides> {
  const { recipe, rate, breathe, sliceMs, signal } = job
  const round = recipe.loop === true
  const most = Math.round((recipe.seconds ?? LONGEST) * rate)
  const bus = new Bus(most, round)
  const close = new Bus(most, round)
  let air = false
  for (const [name, layer] of Object.entries(recipe.layers)) {
    const { sound, at } = await makeLayer(name, layer, job)
    bus.add(sound, at)
    const around = KINDS[layer.kind].air
    if (around > 0) {
      close.add(sound, at, around)
      air = true
    }
  }
  const heard = { rate, round, most, breathe }
  if (air) bus.add(await closeAround(close.sides, heard), 0)

  let sound = bus.sides
  if (sound[0].length === 0) sound = [new Float32Array(1), new Float32Array(1)]
  sound = await throughEffects(sound, recipe.effects ?? [], { rate, round, most, sliceMs, signal })
  if (recipe.space !== undefined) sound = await inPlace(sound, recipe.space, heard)
  return round ? sound : ended(sound, recipe, rate)
}

/** Seconds in which what is left of a sound that is over is let go of. */
const REST_SEC = 0.01

/** The seconds in which a sound is let go of that is stopped after so many while it still rings. */
export const letGoSec = (seconds: number): number => Math.min(0.15, seconds / 10)

/** A sound cut to its length, coming in and going out as it is asked to, its last sample nothing. */
function ended(sound: Sides, { seconds, fade = [0, 0] }: SoundRecipe, rate: number): Sides {
  const most = Math.round((seconds ?? LONGEST) * rate)
  const gone = goneAt(sound, rate, OVER_DB)
  const after = Math.min(sound[0].length, gone + Math.round(REST_SEC * rate))
  const frames = seconds === undefined ? Math.max(1, after) : most
  // One that is stopped while it rings is let go of over a tenth of its length.
  // One that came to its own end is left as it is up to there: the last thing
  // in it may be a click, which is no longer than a fade.
  const out = gone >= most ? letGoSec(most / rate) : Math.min(REST_SEC, (frames - gone) / rate)
  const cut = (x: Float32Array): Float32Array => {
    const y = new Float32Array(frames)
    y.set(x.subarray(0, frames))
    return y
  }
  const whole: Sides = [cut(sound[0]), cut(sound[1])]
  faded(whole, fade[0], Math.max(fade[1], out), rate)
  for (const y of whole) y[frames - 1] = 0
  return whole
}

function toPeak(sound: Sides, peak: number, rate: number, round: boolean): void {
  const is = truePeakOf(sound, rate, round)
  if (is > 0) scaled(sound, peak / is)
}

/** How often a variation is brought up again at most, after what its peaks lost. */
const TURNS = 12
/** A peak this many times too high is close enough: the whole is brought down by that last tenth of a decibel. */
const CLOSE = 1.01

/**
 * Brings a variation to the loudness of the first, the power of its loudest
 * moment. One with sharper peaks would pass the level of the file, so they are
 * held down, and the rest of it left alone. That takes some loudness with it,
 * so the whole is brought up again until it comes out right.
 */
async function asLoudAs(
  goal: number,
  sound: Sides,
  peak: number,
  { recipe, rate, breathe }: Job,
): Promise<void> {
  const round = recipe.loop === true
  // What lies between two samples stands higher than they do, so they are held a little lower.
  let most = peak
  for (let turn = 0; ; turn += 1) {
    await breathe()
    const is = loudestPower(sound, rate, round)
    if (is === 0) return
    scaled(sound, Math.sqrt(goal / is))
    const high = truePeakOf(sound, rate, round)
    if (high <= CLOSE * peak || turn === TURNS) {
      if (high > peak) scaled(sound, peak / high)
      return
    }
    held(sound, most, rate, round)
    most *= Math.min(1, peak / truePeakOf(sound, rate, round))
  }
}

/** Seconds before and after a peak over which it is held down. */
const HOLD_SEC = 0.0015

/** Holds what passes `most`, in place, with a gain that goes down before a peak and comes up after it. */
function held([left, right]: Sides, most: number, rate: number, round: boolean): void {
  const frames = left.length
  const reach = Math.max(1, Math.round(HOLD_SEC * rate))
  // How much has to go where, spread as a hump around each peak. Humps that meet do not add up.
  const down = new Float32Array(frames)
  for (let i = 0; i < frames; i += 1) {
    const high = Math.max(Math.abs(left[i]), Math.abs(right[i]))
    if (high <= most) continue
    const off = 1 - most / high
    for (let k = -reach; k <= reach; k += 1) {
      let at = i + k
      if (round) at = (at + frames) % frames
      else if (at < 0 || at >= frames) continue
      const hump = off * (0.5 + 0.5 * Math.cos((Math.PI * k) / (reach + 1)))
      if (hump > down[at]) down[at] = hump
    }
  }
  for (let i = 0; i < frames; i += 1) {
    left[i] *= 1 - down[i]
    right[i] *= 1 - down[i]
  }
}
