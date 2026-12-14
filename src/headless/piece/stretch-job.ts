// One stretch of a part, made into sound: what plays it, and the effects it
// goes through. It is plain data in and plain data out, so a thread of its own
// can do it.

import { type Breakpoint } from '../../core/automation/ParamLane'
import { type Patch } from '../../core/devices/patch'
import { type PlanarAudio } from '../../core/render/encode'
import { type PatchMove, renderPatch, type RenderPatchOptions } from '../../dsp/patch-render'
import { type JobRun } from '../jobs'
import { bandsOf } from './bands'
import { livesInContext, throughDevices } from './chain'
import { rungOut } from './ends'
import { joined } from './join'
import { layRecordings, type Recordings } from './recordings'
import { hear, type Heard } from './series'
import { type Ring } from './stretches'
import { swell } from './swell'

/** A note of a job, in frames from the start of its render. */
export interface JobNote {
  readonly at: number
  readonly frames: number
  readonly note: number
  readonly gain: number
}

/**
 * Some of what an instrument plays, and what it needs for that. An instrument
 * has several hands where one of it holds fewer recordings than it is asked
 * for, or where it is set otherwise for some of its notes.
 */
export interface Hand {
  readonly notes: readonly JobNote[]
  readonly zones?: RenderPatchOptions['zones']
  /** How it is set for these, beside how it is. */
  readonly settings?: Readonly<Record<string, number>>
}

export interface StretchJob {
  readonly sampleRate: number
  /** Frames until what is played last is let go, and the most it may ring after that. */
  readonly frames: number
  readonly tail: number
  /** Frames that are rendered before those and not handed back: what is played in them began before the piece does. */
  readonly before?: number
  /** Set for one that goes round, which has no tail: it rings into its own start. */
  readonly ring?: Ring
  /** What plays, and the effects after it. Without an instrument the recordings are what goes through them. */
  readonly patch: Patch
  /** What the instrument plays. */
  readonly hands?: readonly Hand[]
  readonly recordings?: Recordings
  readonly moves: readonly PatchMove[]
  /** How the instrument grows and falls while its notes are held, as gains. Absent or empty where it does not. */
  readonly swell?: readonly Breakpoint[]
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
/** What has begun before the piece comes in over this many seconds, or it would click. */
const COMES_IN_SEC = 0.002

/** Renders a stretch. */
export async function renderStretch(job: StretchJob, run: JobRun): Promise<RenderedStretch> {
  const { sampleRate, ring, before = 0 } = job
  const total = ring ? ring.before + ring.frames + ring.after : before + job.frames + job.tail
  const { channels } = await sounding(job, total, run)
  const audio = {
    sampleRate,
    channels: ring
      ? joined(
          channels.map((channel) => channel.subarray(ring.before)),
          ring.frames,
          ring.after,
        )
      : rungOut(
          before > 0 ? channels.map((each) => from(each, before, sampleRate)) : channels,
          sampleRate,
          OVER_DB,
        ),
  }
  const heard = hear(audio)
  if (!job.onlyHeard) return { audio, ...heard, bands: bandsOf(audio) }
  const nothing = channels.map(() => new Float32Array(0))
  return { audio: { sampleRate, channels: nothing }, ...heard, bands: new Float32Array(0) }
}

/** What a channel has from a frame on, which it comes in at. */
function from(channel: Float32Array, frame: number, sampleRate: number): Float32Array {
  const rest = channel.slice(frame)
  const fade = Math.round(COMES_IN_SEC * sampleRate)
  for (let i = 0; i < fade; i += 1) rest[i] *= i / fade
  return rest
}

/** `total` frames of it, through all its effects and in time. */
async function sounding(job: StretchJob, total: number, run: JobRun): Promise<PlanarAudio> {
  const { sampleRate, patch, recordings, moves, hands = [], swell: points = [], seed } = job
  const first = patch.effects.findIndex(livesInContext)
  const before = first < 0 ? patch.effects.length : first
  const render = (
    through: Patch,
    options: Pick<RenderPatchOptions, 'input' | 'zones' | 'moves' | 'phrase'>,
  ): Promise<PlanarAudio> =>
    renderPatch(through, {
      ...{ sampleRate, ...run, ...options },
      ...{ durationSec: total / sampleRate, alignLatency: true },
    })
  const played = ({ notes, zones }: Hand) => ({
    phrase: { notes: notes.map((each) => inSeconds(each, sampleRate)) },
    zones,
  })
  let input = recordings && layRecordings(recordings, total, sampleRate)
  let source: Partial<Patch> = patch
  const { instrument } = patch
  if (instrument && (points.length > 0 || hands.length > 1 || hands[0]?.settings)) {
    // What grows and falls, and what several hands play, is whole before its effects hear it.
    const of = moves.filter(({ device }) => device === 'instrument')
    for (const hand of hands) {
      const params = { ...instrument.params, ...hand.settings }
      const alone = { ...patch, effects: [], instrument: { ...instrument, params } }
      const made = await render(alone, { ...played(hand), moves: of })
      if (input) add(input, made)
      else input = made
    }
    source = { ...patch, instrument: undefined }
  }
  if (input) swell(input, points)
  const own = moves.filter(({ device }) =>
    device === 'instrument' ? source.instrument !== undefined : device < before,
  )
  const audio =
    source.instrument || before > 0
      ? await render(
          { ...patch, ...source, effects: patch.effects.slice(0, before) },
          { ...(source.instrument && hands[0] ? played(hands[0]) : {}), input, moves: own },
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

/** Adds a render to another of the same length. */
function add({ channels }: PlanarAudio, other: PlanarAudio): void {
  channels.forEach((channel, c) => {
    const its = other.channels[c]
    for (let i = 0; i < channel.length; i += 1) channel[i] += its[i]
  })
}

/** A note as `renderPatch` takes it. One that began before the render did is struck at its start. */
function inSeconds(
  { at, frames, note, gain }: JobNote,
  sampleRate: number,
): { atSec: number; durSec: number; note: number; gain: number } {
  const from = Math.max(0, at)
  return { atSec: from / sampleRate, durSec: (at + frames - from) / sampleRate, note, gain }
}
