// A score rendered where there is no browser: the engine and the score's own
// renderer, as they are, on the offline context of `./context`.

import { seededRandom } from '../core/clips/chance'
import {
  CONVOLVER_REVERB_DESCRIPTOR,
  createConvolverReverb,
  DeviceRegistry,
  NODE_DEVICES,
  RACK_DESCRIPTOR,
} from '../core/devices'
import { type PlanarAudio } from '../core/render/encode'
import { type OfflineContextFactory } from '../core/render/OfflineRenderer'
import { registerStockWasmDevices } from '../dsp/registry'
import { renderScore, type RenderScoreOptions } from '../score/renderScore'
import { type Score, type ScoreSource } from '../score/schema'
import { asAudioContext, HeadlessBuffer, HeadlessContext } from './context'

export interface HeadlessRenderOptions {
  /** The thread is given back this often, in ms (default 12). 0 renders in one go. */
  sliceMs?: number
  /** Ends the render, which then rejects with the signal's reason. */
  signal?: AbortSignal
  /** Told how much is done, from 0 to 1, each time the thread is given back. */
  onProgress?: (done: number) => void
}

/**
 * What makes the context of a render without a browser: the `createContext`
 * of `renderOffline` and `renderScore`.
 */
export function headlessContext(options: HeadlessRenderOptions = {}): OfflineContextFactory {
  return ({ now, ...size }) =>
    asAudioContext(new HeadlessContext({ ...options, ...size, clock: now }))
}

/**
 * Every stock device, in a registry of its own. The one that makes its sound
 * from chance, the convolver reverb, makes it from `seed` here, so that a
 * render is the same each time.
 */
export function seededDevices(seed: number): DeviceRegistry {
  return registerStockWasmDevices(new DeviceRegistry([...NODE_DEVICES, RACK_DESCRIPTOR])).register(
    {
      ...CONVOLVER_REVERB_DESCRIPTOR,
      create: (context, options) =>
        createConvolverReverb(context, {
          random: seededRandom(seed, CONVOLVER_REVERB_DESCRIPTOR.id),
          ...options,
        }),
    },
    { replace: true },
  )
}

export interface BounceScoreOptions
  extends HeadlessRenderOptions, Pick<RenderScoreOptions, 'durationSec' | 'sampleRate'> {
  /** The sound behind a source of the score. A source with none is looked for at its `url`. */
  sources?: (source: ScoreSource) => PlanarAudio | undefined
  /** What chance is drawn from (default 0). */
  seed?: number
  /** Where devices come from (default: `seededDevices(seed)`). */
  devices?: DeviceRegistry
}

/**
 * The mix of a score, with no browser. The same score, sounds and seed give
 * the same samples every time.
 */
export async function bounceScore(score: Score, options: BounceScoreOptions): Promise<PlanarAudio> {
  return (await bounce(score, options)).audio
}

/** How much longer a render is at first, for what the devices on its way make late. */
const SPARE_SEC = 0.5

/**
 * The mix of a score in time with it. A look-ahead, or a device that hears a
 * window at once, hands its sound on some thousands of frames late; here that
 * much is rendered after the end and taken off the start. It is measured on
 * the tracks, so what comes back from a return is as late as that return is.
 */
export async function bounceOnTime(
  score: Score,
  options: BounceScoreOptions,
): Promise<PlanarAudio> {
  const { durationSec, sampleRate = 48_000 } = options
  const frames = Math.round(durationSec * sampleRate)
  const render = (spareSec: number): ReturnType<typeof bounce> =>
    bounce(score, { ...options, durationSec: durationSec + spareSec })
  let { audio, late } = await render(SPARE_SEC)
  if (late > SPARE_SEC * sampleRate) ({ audio, late } = await render(late / sampleRate))
  return { sampleRate, channels: audio.channels.map((each) => each.slice(late, late + frames)) }
}

/** The mix of a score, and how many frames late the tracks come out. */
async function bounce(
  score: Score,
  { durationSec, sampleRate, sources, seed = 0, devices, ...render }: BounceScoreOptions,
): Promise<{ audio: PlanarAudio; late: number }> {
  const { audio, engine, latency } = await renderScore(score, {
    durationSec,
    sampleRate,
    createContext: headlessContext(render),
    renderer: {
      devices: devices ?? seededDevices(seed),
      resolveSource: (source) => {
        const sound = sources?.(source)
        return sound ? bufferOf(sound) : source.url
      },
    },
  })
  engine.dispose()
  const tracks = latency.paths.filter(({ kind }) => kind === 'track')
  return { audio, late: Math.max(0, ...tracks.map(({ latencySamples }) => latencySamples)) }
}

function bufferOf({ channels, sampleRate }: PlanarAudio): AudioBuffer {
  const buffer = new HeadlessBuffer({
    length: channels[0].length,
    sampleRate,
    channels: [...channels],
  })
  return buffer as unknown as AudioBuffer
}
