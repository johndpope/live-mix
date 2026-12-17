// Sound through devices that live in an audio context: one track of a score,
// with the devices on its strip. Most devices need no such thing and are run
// one after another (`renderPatch`).

import { type Clip } from '../../core/clips/Clip'
import { type PatchDevice } from '../../core/devices/patch'
import { type PlanarAudio } from '../../core/render/encode'
import { isWasmDescriptor } from '../../dsp/descriptor'
import { type PatchMove } from '../../dsp/patch-render'
import { describeStockWasmDevice } from '../../dsp/registry'
import {
  createScore,
  defaultStrip,
  masterDestination,
  type Score,
  type ScoreDevice,
} from '../../score/schema'
import { type BounceScoreOptions, bounceOnTime, type HeadlessRenderOptions } from '../render'

/** Whether a device has to have an audio context: it is a node of the browser, or a worklet with no module. */
export function livesInContext({ deviceId }: PatchDevice): boolean {
  const descriptor = describeStockWasmDevice(deviceId)
  return descriptor === undefined || !isWasmDescriptor(descriptor)
}

/** A device as a score has it. */
export const scoreDevice = (
  id: string,
  { deviceId, preset, params = {}, bypass = false }: PatchDevice,
): ScoreDevice => ({
  ...{ id, deviceId, params: { ...params }, bypass },
  ...(preset === undefined ? {} : { preset }),
})

/** A sound that a track plays once and as it is, from `offsetSec` into it to its end. */
export const clipOf = (
  id: string,
  sourceId: string,
  startSec: number,
  durationSec: number,
  offsetSec = 0,
): Clip => ({
  ...{ id, sourceId, startSec, durationSec, offsetSec, gainDb: 0 },
  ...{ fadeInSec: 0, fadeOutSec: 0, fadeCurve: 'linear' },
})

/**
 * How long devices are there before anything goes through them, in seconds. A
 * compressor of the browser is shut when it is made, and takes a third of a
 * second to open with nothing to hold down.
 */
export const REST_SEC = 1

/**
 * `audio` as it comes out of `devices`, as long as it was and in time with
 * itself. `moves` name a device by its place in the list. What a device takes
 * from chance is drawn from `seed`.
 */
export async function throughDevices(
  audio: PlanarAudio,
  devices: readonly PatchDevice[],
  moves: readonly PatchMove[],
  {
    seed,
    ...run
  }: HeadlessRenderOptions & Pick<BounceScoreOptions, 'tickSec'> & { readonly seed: number },
): Promise<PlanarAudio> {
  const { channels, sampleRate } = audio
  const durationSec = channels[0].length / sampleRate
  const inserts = devices.map((device, index) => scoreDevice(`${index}`, device))
  const score: Score = {
    ...createScore({ id: 'chain' }),
    sources: [{ id: 'sound', durationSec }],
    tracks: [
      {
        ...{ kind: 'audio', id: 'track', name: 'track', destination: masterDestination() },
        strip: defaultStrip({ inserts }),
        clips: [clipOf('clip', 'sound', REST_SEC, durationSec)],
      },
    ],
    lanes: moves.map(({ device, param, points }, index) => ({
      id: `${index}`,
      target: { kind: 'device', device: `${device}`, param },
      breakpoints: points.map((each) => ({ ...each, timeSec: each.timeSec + REST_SEC })),
    })),
  }
  const made = await bounceOnTime(score, {
    ...{ ...run, sampleRate, seed, durationSec: REST_SEC + durationSec },
    sources: () => audio,
  })
  const from = Math.round(REST_SEC * sampleRate)
  return { sampleRate, channels: made.channels.map((channel) => channel.subarray(from)) }
}
