// One stretch of a part, made into sound: what plays it, and the effects it
// goes through. It is plain data in and plain data out, so a thread of its own
// can do it.

import { type Patch } from '../../core/devices/patch'
import { type PlanarAudio } from '../../core/render/encode'
import { type PatchMove, renderPatch, type RenderPatchOptions } from '../../dsp/patch-render'
import { describeStockWasmDevice } from '../../dsp/registry'
import { type JobRun } from '../jobs'
import { bandsOf } from './bands'
import { throughDevices } from './chain'
import { rungOut } from './ends'
import { joined } from './join'
import { layRecordings, type Recordings } from './recordings'
import { hear, type Heard } from './series'
import { type Ring } from './stretches'

export interface StretchJob {
  readonly sampleRate: number
  /** Frames until what is played last is let go, and the most it may ring after that. */
  readonly frames: number
  readonly tail: number
  /** Set for one that goes round, which has no tail: it rings into its own start. */
  readonly ring?: Ring
  /** What plays, and the effects after it. Without an instrument the recordings are what goes through them. */
  readonly patch: Patch
  /** What the instrument plays, in frames from the start of the render. */
  readonly notes?: readonly {
    readonly at: number
    readonly frames: number
    readonly note: number
    readonly gain: number
  }[]
  readonly zones?: RenderPatchOptions['zones']
  readonly recordings?: Recordings
  readonly moves: readonly PatchMove[]
  /** What the devices take from chance is drawn from this. */
  readonly seed: number
  /** Set for one that is made only to hear how loud it is: its sound is not handed back. */
  readonly onlyHeard?: boolean
}

export interface RenderedStretch extends Heard {
  readonly audio: PlanarAudio
  /** Its power in each band, as `bandsOf` gives it. Empty for one that is only heard. */
  readonly bands: Float32Array
}

/** A tail is over once it stays this far under the loudest the stretch was, in dB. */
const OVER_DB = 70

/** Renders a stretch. */
export async function renderStretch(job: StretchJob, run: JobRun): Promise<RenderedStretch> {
  const { sampleRate, ring } = job
  const total = ring ? ring.before + ring.frames + ring.after : job.frames + job.tail
  const { channels } = await sounding(job, total, run)
  const audio = {
    sampleRate,
    channels: ring
      ? joined(
          channels.map((channel) => channel.subarray(ring.before)),
          ring.frames,
          ring.after,
        )
      : rungOut(channels, sampleRate, OVER_DB),
  }
  const heard = hear(audio)
  if (!job.onlyHeard) return { audio, ...heard, bands: bandsOf(audio) }
  const nothing = channels.map(() => new Float32Array(0))
  return { audio: { sampleRate, channels: nothing }, ...heard, bands: new Float32Array(0) }
}

/** `total` frames of it, through all its effects and in time. */
async function sounding(job: StretchJob, total: number, run: JobRun): Promise<PlanarAudio> {
  const { sampleRate, patch, notes = [], recordings, zones, moves, seed } = job
  const first = patch.effects.findIndex(({ deviceId }) => !describeStockWasmDevice(deviceId))
  const before = first < 0 ? patch.effects.length : first
  const input = recordings && layRecordings(recordings, total, sampleRate)
  const own = moves.filter(({ device }) => device === 'instrument' || device < before)
  const audio =
    patch.instrument || before > 0
      ? await renderPatch(
          { ...patch, effects: patch.effects.slice(0, before) },
          {
            ...{ sampleRate, input, zones, moves: own, ...run },
            durationSec: total / sampleRate,
            phrase: { notes: notes.map((each) => inSeconds(each, sampleRate)) },
            alignLatency: true,
          },
        )
      : input
  if (!audio) throw new Error(`live-mix: "${patch.id}" has nothing that plays`)
  if (before === patch.effects.length) return audio
  // From the first one on that lives in an audio context: the order of them is kept.
  const after = moves.flatMap(({ device, ...move }) =>
    device === 'instrument' || device < before ? [] : [{ ...move, device: device - before }],
  )
  return throughDevices(audio, patch.effects.slice(before), after, { ...run, seed })
}

/** A note as `renderPatch` takes it. One that began before the render did is struck at its start. */
function inSeconds(
  { at, frames, note, gain }: NonNullable<StretchJob['notes']>[number],
  sampleRate: number,
): { atSec: number; durSec: number; note: number; gain: number } {
  const from = Math.max(0, at)
  return { atSec: from / sampleRate, durSec: (at + frames - from) / sampleRate, note, gain }
}
