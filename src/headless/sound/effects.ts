// Sound through the package's effects. An effect goes on after what it is fed
// has ended, so one that ends is rendered on until nothing is left of it. In
// a loop what an effect remembers of the end has to be there at the start, so
// it is fed the loop for some seconds before anything is kept.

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
  return (
    await ringsOut(sound[0].length, most, rate, async (frames) => ({
      channels: await run(sound, effects, options, frames, 0),
    }))
  ).channels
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
