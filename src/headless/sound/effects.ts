// Sound through the package's effects. An effect goes on after what it is fed
// has ended, so one that ends is rendered on until nothing is left of it. What
// an effect hisses by itself, as a tape does, is no part of that: it goes when
// the sound goes. In a loop what an effect remembers of the end has to be there
// at the start, so it is fed the loop for some seconds before anything is kept.

import { type PatchDevice } from '../../core/devices/patch'
import { renderPatch } from '../../dsp/patch-render'
import { foldRound, goneAt, type Sides } from './shape'
import { type SoundEffectDevice } from './types'

/** The seconds an effect is fed a loop before it is listened to. */
const WARM_SEC = 8
/** The seconds over which the end of a loop is folded into its start, for an effect that sways at a pace of its own. */
const FOLD_SEC = 0.2
/** The first stretch rendered after a sound has ended, in seconds. Where it is not enough, four times as much. */
const AFTER_SEC = 1.5
/** An effect has rung out where it is this far under its loudest. */
const GONE_DB = 66
/** The seconds that are looked at as one where what is left of a sound is told from a hiss. */
const LOOK_SEC = 0.01
/** What hisses goes 60 dB down in so many seconds, and no sooner: a tape that stops makes no click. */
const LETS_GO_SEC = 0.15
/** Fed this little of a sound an effect hisses still. What it makes of the sound goes down with it. */
const SOFTER = 1 / 64
/** In a pause of so many seconds an effect can fall asleep, and it wakes to another hiss by how it was fed. */
const PAUSE_SEC = 0.5
/** What keeps it awake there, far under all that is heard: a hum of so many frames a turn, which comes through a reverb and a filter. */
const AWAKE = 1e-5
const TURN = 32

export interface ThroughOptions {
  readonly rate: number
  readonly round: boolean
  /** Frames at most. */
  readonly most: number
  readonly sliceMs: number
  readonly signal: AbortSignal | undefined
}

const asPatchDevice = (effect: string | SoundEffectDevice): PatchDevice => {
  if (typeof effect === 'string') return { deviceId: effect }
  const { device: deviceId, preset, params } = effect
  return {
    deviceId,
    ...(preset === undefined ? {} : { preset }),
    // The reader has made numbers of the settings that were written as words.
    ...(params === undefined ? {} : { params: params as Readonly<Record<string, number>> }),
  }
}

/** `sound` through `effects`, one after another. */
export async function throughEffects(
  sound: Sides,
  effects: readonly (string | SoundEffectDevice)[],
  options: ThroughOptions,
): Promise<Sides> {
  if (effects.length === 0) return sound
  return options.round
    ? await goneRound(sound, effects, options)
    : await untilGone(sound, effects, options)
}

async function run(
  [left, right]: Sides,
  effects: readonly (string | SoundEffectDevice)[],
  { rate, sliceMs, signal }: ThroughOptions,
  frames: number,
  skip: number,
): Promise<Sides> {
  const { channels } = await renderPatch(
    {
      id: 'sound-effects',
      name: 'Effects',
      category: 'effect',
      description: '',
      effects: effects.map(asPatchDevice),
    },
    {
      durationSec: frames / rate,
      skipSec: skip / rate,
      sampleRate: rate,
      input: { channels: [left, right], sampleRate: rate },
      alignLatency: true,
      sliceMs,
      ...(signal ? { signal } : {}),
    },
  )
  return [channels[0], channels[1]]
}

async function untilGone(
  sound: Sides,
  effects: readonly (string | SoundEffectDevice)[],
  options: ThroughOptions,
): Promise<Sides> {
  const { rate, most } = options
  const end = sound[0].length
  // One that is fed by another has a pause as well, from where that one has rung out.
  const pauses = effects.length > 1 || pauseOf(sound) >= PAUSE_SEC * rate
  const awake = pauses ? AWAKE : 0
  const { channels } = await ringsOut(end, most, rate, async (frames) => {
    const fed = (by: number, hum = 0): Promise<Sides> => {
      const of = (x: Float32Array): Float32Array => {
        const all = new Float32Array(hum === 0 ? end : frames)
        for (let i = 0; i < all.length; i += 1) {
          all[i] = by * (x[i] ?? 0) + (i % TURN < TURN / 2 ? hum : -hum)
        }
        return all
      }
      return run([of(sound[0]), of(sound[1])], effects, options, frames, 0)
    }
    return { channels: await hissLetGo({ end, rate, awake }, fed) }
  })
  return channels
}

/** The frames of the longest pause in a sound, in which nothing of it is left. */
function pauseOf([left, right]: Readonly<Sides>): number {
  let [longest, since] = [0, 0]
  for (let i = 0; i < left.length; i += 1) {
    if (Math.max(Math.abs(left[i]), Math.abs(right[i])) > AWAKE) since = i + 1
    longest = Math.max(longest, i + 1 - since)
  }
  return longest
}

/**
 * What effects give that are fed a sound which is over at `end`, with what they
 * hiss by themselves let go of as the sound goes. What an effect makes of a
 * sound turns over with it, and what is the same either way up is a hiss, if it
 * is there under a softer sound as well: a few rattle or fold what they are fed.
 */
async function hissLetGo(
  { end, rate, awake }: { readonly end: number; readonly rate: number; readonly awake: number },
  fed: (by: number, hum?: number) => Promise<Sides>,
): Promise<Sides> {
  const out = await fed(1)
  const frames = out[0].length
  const size = Math.max(1, Math.round(LOOK_SEC * rate))
  const start = Math.ceil(end / size) * size
  if (goneAt(out, rate, GONE_DB) <= start + size) return out
  /** How strong each look after the end is, of whatever `at` gives. */
  const powers = (at: (side: number, i: number) => number): number[] =>
    Array.from({ length: Math.ceil((frames - start) / size) }, (_, n) => {
      const from = start + n * size
      const to = Math.min(frames, from + size)
      let sum = 0
      for (let i = from; i < to; i += 1) sum += at(0, i) ** 2 + at(1, i) ** 2
      return sum / (to - from)
    })
  const [up, down] = [awake === 0 ? out : await fed(1, awake), await fed(-1, awake)]
  const itself = (side: number, i: number): number => (up[side][i] - down[side][i]) / 2
  const same = (side: number, i: number): number => out[side][i] - itself(side, i)
  const hiss = powers(same)
  const left = powers(itself)
  if (hiss.every((power, n) => power <= left[n])) return out
  const softer = await fed(SOFTER)
  const all = (looks: readonly number[]): number => looks.reduce((sum, power) => sum + power, 0)
  if (all(powers((side, i) => softer[side][i])) < 2 * SOFTER ** 2 * all(hiss)) return out
  // An echo that is still to come is left of the sound too.
  for (let n = left.length - 2; n >= 0; n -= 1) left[n] = Math.max(left[n], left[n + 1])
  // From the end on a hiss is no louder than what is left, and gets there without a click.
  const slowest = 10 ** ((-6 * LOOK_SEC) / LETS_GO_SEC)
  let may = hiss[0]
  const gains = hiss.map((power, n) => {
    may = Math.max(left[n], n === 0 ? power : slowest * may)
    return power > may ? Math.sqrt(may / power) : 1
  })
  for (let i = start; i < frames; i += 1) {
    const at = (i - start) / size
    const n = Math.floor(at)
    const goes = 1 - gains[n] - ((gains[n + 1] ?? gains[n]) - gains[n]) * (at - n)
    if (goes === 0) continue
    const [l, r] = [same(0, i), same(1, i)]
    out[0][i] -= goes * l
    out[1][i] -= goes * r
  }
  return out
}

/**
 * What `render` gives of something that goes on after it has ended at `end`:
 * as many frames as it takes to ring out, and `most` at most. Nothing says
 * beforehand how long that is, so it is rendered again for longer where it
 * was not enough.
 */
export async function ringsOut(
  end: number,
  most: number,
  rate: number,
  render: (frames: number) => Promise<{ readonly channels: readonly Float32Array[] }>,
): Promise<{ channels: Sides }> {
  for (let after = AFTER_SEC * rate; ; after *= 4) {
    const frames = Math.max(1, Math.min(most, Math.round(end + after)))
    const [left, right = left] = (await render(frames)).channels
    const gone = goneAt([left, right], rate, GONE_DB)
    if (frames < most && gone > frames - 0.1 * rate) continue
    const last = Math.max(1, Math.min(frames, gone))
    return { channels: [left.slice(0, last), right.slice(0, last)] }
  }
}

async function goneRound(
  sound: Sides,
  effects: readonly (string | SoundEffectDevice)[],
  options: ThroughOptions,
): Promise<Sides> {
  const { rate } = options
  const frames = sound[0].length
  const warm = Math.round(WARM_SEC * rate)
  const fold = Math.min(frames, Math.round(FOLD_SEC * rate))
  const fed = (x: Float32Array): Float32Array => {
    const long = new Float32Array(warm + frames + fold)
    let place = (frames - (warm % frames)) % frames
    for (let i = 0; i < long.length; i += 1) {
      long[i] = x[place]
      place += 1
      if (place === frames) place = 0
    }
    return long
  }
  const out = await run([fed(sound[0]), fed(sound[1])], effects, options, frames + fold, warm)
  const [left, right = left] = foldRound(out, frames)
  return [left, right]
}
