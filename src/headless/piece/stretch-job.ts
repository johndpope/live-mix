// One stretch of a part, made into sound: what plays it, and the effects it
// goes through. It is plain data in and plain data out, so a thread of its own
// can do it.

import { type Breakpoint } from '../../core/automation/ParamLane'
import { type Patch } from '../../core/devices/patch'
import { type PlanarAudio } from '../../core/render/encode'
import {
  type PatchMove,
  peakOf,
  renderPatch,
  type RenderPatchOptions,
} from '../../dsp/patch-render'
import { type JobRun } from '../jobs'
import { bandsOf } from './bands'
import { type AskedOf, broughtTo, type Turned } from './brought'
import { livesInContext, throughDevices } from './chain'
import { rungOut } from './ends'
import { joined } from './join'
import { INTO_EFFECTS } from './levels'
import { layRecordings, type Recordings } from './recordings'
import { gainOf, hear, type Heard, loudnessOf } from './series'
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
  /** How it is set for these, beside how it is. One with a release of its own keeps that, wherever that of the others goes. */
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
  /**
   * How many of those effects belong to what plays, and hear it as it is. The
   * others hear it at one level, whatever it is at, and leave it at its own.
   * Absent: they all belong to it.
   */
  readonly ofSound?: number
  /**
   * The gain that brings it to that level, where this is a share of something
   * that was heard whole. Absent: it is worked out from what there is of it.
   */
  readonly into?: number
  /** What the instrument plays. */
  readonly hands?: readonly Hand[]
  /** How far it goes from pp to ff. Absent: as far as it does. */
  readonly range?: AskedOf
  readonly recordings?: Recordings
  readonly moves: readonly PatchMove[]
  /** How the instrument grows and falls while its notes are held, as gains. Absent or empty where it does not. */
  readonly swell?: readonly Breakpoint[]
  /** How often the compiled ones among its effects are told where they are, that stand behind a node of the browser. Absent: as often as usual. */
  readonly tickSec?: number
  /** What the devices take from chance is drawn from this. */
  readonly seed: number
  /** Set for one that is made only to hear how loud it is: its sound is not handed back. */
  readonly onlyHeard?: boolean
  /** Set for one of those that is heard in each band as well. */
  readonly inBands?: boolean
  /** Set for one that is made only for its sound: how loud it is is not worked out, nor in which bands. */
  readonly onlySound?: boolean
}

export interface RenderedStretch extends Heard {
  readonly audio: PlanarAudio
  /** Its power in each band, as `bandsOf` gives it. Empty for one that is only heard, and not in bands. */
  readonly bands: Float32Array
  /** The gain that brought it to the level its part's own effects hear it at. Absent where it has none. */
  readonly into?: number
}

/** A tail is over once it stays this far under the loudest the stretch was, in dB. */
const OVER_DB = 70
/** What has begun before the piece comes in over this many seconds, or it would click. */
const COMES_IN_SEC = 0.002

/** Renders a stretch. */
export async function renderStretch(job: StretchJob, run: JobRun): Promise<RenderedStretch> {
  const { sampleRate, ring, before = 0 } = job
  const total = ring ? ring.before + ring.frames + ring.after : before + job.frames + job.tail
  const { channels, into } = await sounding(job, total, run)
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
  const nothing = new Float32Array(0)
  if (job.onlySound) return { audio, power: nothing, common: nothing, bands: nothing }
  const { onlyHeard = false, inBands = !onlyHeard } = job
  const heard = { ...hear(audio), bands: inBands ? bandsOf(audio) : nothing }
  if (!onlyHeard) return { audio, ...heard, ...(into !== undefined && { into }) }
  return { audio: { sampleRate, channels: channels.map(() => new Float32Array(0)) }, ...heard }
}

/** What a channel has from a frame on, which it comes in at. */
function from(channel: Float32Array, frame: number, sampleRate: number): Float32Array {
  const rest = channel.slice(frame)
  const fade = Math.round(COMES_IN_SEC * sampleRate)
  for (let i = 0; i < fade; i += 1) rest[i] *= i / fade
  return rest
}

/** `total` frames of it, through all its effects and in time, with the gain its part's own effects heard it at. */
async function sounding(
  job: StretchJob,
  total: number,
  run: JobRun,
): Promise<PlanarAudio & Pick<RenderedStretch, 'into'>> {
  const { effects } = job.patch
  const { ofSound = effects.length, ring } = job
  const audio = await through(job, await playing(job, total, run), [0, ofSound], run)
  if (ofSound === effects.length) return audio
  const into = job.into ?? intoEffects(audio, ring)
  turn(audio, into)
  const made = await through(job, audio, [ofSound, effects.length], run)
  turn(made, 1 / into)
  return { ...made, into }
}

/**
 * The gain that brings a sound to the level at which effects are told what to
 * do. Most of them do by how loud a sound is what they do to it: at 15 dB less a
 * tape is hardly one. A short stroke that stands alone is no louder than full
 * scale by then, which is what they are made for at the most.
 */
function intoEffects({ channels, sampleRate }: PlanarAudio, ring?: Ring): number {
  const peak = peakOf(channels)
  if (peak === 0) return 1
  // Of what goes round more than one round is there, and not all of each.
  const [from, to] = ring ? [ring.before, ring.before + ring.frames] : []
  const { power } = hear({ channels: channels.map((x) => x.subarray(from, to)), sampleRate })
  // As loud as it is at full scale: where it lies the softest note would count as silence.
  const loud = loudnessOf(power.map((each) => each / peak ** 2))
  return Math.min(gainOf(INTO_EFFECTS - loud), 1) / peak
}

/** What plays, before any effect hears it. */
async function playing(
  { sampleRate, patch, recordings, moves, hands = [], range, swell: points = [] }: StretchJob,
  total: number,
  run: JobRun,
): Promise<PlanarAudio> {
  let audio = recordings && layRecordings(recordings, total, sampleRate)
  const { instrument } = patch
  if (instrument) {
    for (const { notes: all, zones, settings } of hands) {
      const own = moves.filter(
        ({ device, param }) =>
          device === 'instrument' && !(param === 'release' && settings?.release !== undefined),
      )
      const play = (
        notes: readonly JobNote[],
        frames: number,
        how: Pick<RenderPatchOptions, 'moves'> & Pick<Hand, 'settings'> = {},
      ): Promise<PlanarAudio> => {
        const params = { ...instrument.params, ...settings, ...how.settings }
        return renderPatch(
          { ...patch, effects: [], instrument: { ...instrument, params } },
          {
            ...{ sampleRate, ...run, durationSec: frames / sampleRate, alignLatency: true },
            ...{ zones, moves: how.moves },
            phrase: { notes: notes.map((each) => inSeconds(each, sampleRate)) },
          },
        )
      }
      const { deviceId } = instrument
      // All that `play` goes by but for the notes. An instrument that has a range plays no recordings.
      const known =
        range && !zones ? JSON.stringify([instrument, patch.maker, settings]) : undefined
      const turned: Turned[] = range
        ? await broughtTo(range, all, { deviceId, sampleRate, known }, play)
        : [{ notes: all, gains: [] }]
      for (const { notes, gains, settings } of turned) {
        // What is set for these notes stays as it is, whatever moves it.
        const its = settings ? own.filter(({ param }) => !Object.hasOwn(settings, param)) : own
        const made = await play(notes, total, { moves: its, settings })
        swell(made, gains, 0)
        if (audio) add(audio, made)
        else audio = made
      }
    }
  }
  if (!audio) throw new Error(`live-mix: "${patch.id}" has nothing that plays`)
  swell(audio, points)
  return audio
}

/** A sound through some of the effects of a job, from one of them up to another. */
async function through(
  { sampleRate, patch, moves, seed, tickSec }: StretchJob,
  audio: PlanarAudio,
  [from, to]: readonly [number, number],
  run: JobRun,
): Promise<PlanarAudio> {
  const effects = patch.effects.slice(from, to)
  // From the first one on that lives in an audio context all of them do: the order of them is kept.
  const first = effects.findIndex(livesInContext)
  const before = first < 0 ? effects.length : first
  const movesOf = (begin: number, end: number): PatchMove[] =>
    moves.flatMap(({ device, ...move }) =>
      device === 'instrument' || device < begin || device >= end
        ? []
        : [{ ...move, device: device - begin }],
    )
  const made =
    before === 0
      ? audio
      : await renderPatch(
          { ...patch, instrument: undefined, effects: effects.slice(0, before) },
          {
            ...{ sampleRate, ...run, durationSec: audio.channels[0].length / sampleRate },
            ...{ alignLatency: true, input: audio, moves: movesOf(from, from + before) },
          },
        )
  if (before === effects.length) return made
  const how = { ...run, seed, tickSec }
  return throughDevices(made, effects.slice(before), movesOf(from + before, to), how)
}

/** Turns a sound up or down, where it lies. */
function turn({ channels }: PlanarAudio, gain: number): void {
  for (const channel of channels) for (let i = 0; i < channel.length; i += 1) channel[i] *= gain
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
