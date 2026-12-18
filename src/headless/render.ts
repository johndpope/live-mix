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
  extends
    HeadlessRenderOptions,
    Pick<RenderScoreOptions, 'durationSec' | 'sampleRate' | 'tickSec'> {
  /**
   * The sound behind a source of the score. It has to be handed in: nothing here
   * decodes what lies at a `url`, so a source that has only that ends the render.
   * One with neither is silent.
   */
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
 * much is rendered after the end and taken off the start. Every way through
 * the mix is as late as the slowest, what comes back from a return included,
 * so all of it lands where the score has it.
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

/** A lane of more points than this is written at once. */
const LONG_LANE = 500

/**
 * A score with lanes that are written whole at the first tick of the clock, and
 * how far ahead that has to look. At each tick a lane is gone through from its
 * start as long as it has not come to its end, which takes longer than all else
 * where an LFO makes thousands of points. So its last point is after the end.
 */
function writtenAhead(score: Score, durationSec: number): { ahead: Score; lookaheadSec: number } {
  const lookaheadSec = durationSec + 1
  // The clock goes on for as long as it looks ahead, and looks as far ahead then.
  const timeSec = 4 * lookaheadSec
  const lanes = score.lanes.map((lane) => {
    const last = lane.breakpoints[lane.breakpoints.length - 1]
    if (!last) return lane
    const rest = [
      { ...last, curve: 'step' as const },
      { timeSec, value: last.value },
    ]
    return { ...lane, breakpoints: [...lane.breakpoints.slice(0, -1), ...rest] }
  })
  return { ahead: { ...score, lanes }, lookaheadSec }
}

/** The mix of a score, and how many frames late all that sounds in it comes out. */
async function bounce(
  score: Score,
  { durationSec, sampleRate, tickSec, sources, seed = 0, devices, ...render }: BounceScoreOptions,
): Promise<{ audio: PlanarAudio; late: number }> {
  const isLong = score.lanes.some(({ breakpoints }) => breakpoints.length > LONG_LANE)
  const { ahead, lookaheadSec } = isLong ? writtenAhead(score, durationSec) : { ahead: score }
  const { audio, engine, latency } = await renderScore(ahead, {
    durationSec,
    sampleRate,
    tickSec,
    ...(lookaheadSec !== undefined && { engine: { automation: { lookaheadSec } } }),
    alignLatency: { sends: true },
    createContext: headlessContext(render),
    renderer: {
      devices: devices ?? seededDevices(seed),
      resolveSource: (source) => {
        const sound = sources?.(source)
        if (sound || source.url === undefined) return sound && bufferOf(sound)
        // It would be asked of whoever it names, and could not be decoded once it is here.
        throw new DOMException(
          `live-mix: nothing here decodes what lies at the "url" of the source "${source.id}": hand its samples in through "sources"`,
          'NotSupportedError',
        )
      },
    },
  })
  engine.dispose()
  return { audio, late: latency.maxArrivalSamples }
}

function bufferOf({ channels, sampleRate }: PlanarAudio): AudioBuffer {
  const buffer = new HeadlessBuffer({
    length: channels[0].length,
    sampleRate,
    channels: [...channels],
  })
  return buffer as unknown as AudioBuffer
}
