// How loud a space gives back what a part sends it. One gives back twice as
// much and another a tenth, and a hall that short strokes hardly wake builds
// up under held chords until it is louder than they are. So a `send` says
// nothing about what will be heard until the two were heard together. Every
// part is tried in each space it is sent to, with the part of its own sound
// that has the most in it, and is turned up or down there by what is missing.
// A part that is sent to a space at -12 dB then has it 12 dB under itself,
// whichever space it is and whatever the part plays.

import { canonicalJson, type JsonValue } from '../../core/json'
import { type PatchDevice } from '../../core/devices/patch'
import { type PlanarAudio } from '../../core/render/encode'
import { BAND_WEIGHTS } from '../report/ear'
import { BANDS, inEachBand } from './bands'
import { fade } from './ends'
import { type PieceSpace } from './format'
import { gainOf, type Heard, HOP_SEC, ownLoudness } from './series'
import { type RenderedStretch, type StretchJob } from './stretch-job'
import { type Asked, seedFor } from './work'

/** How much is tried of what plays, and how long the devices may ring after it. */
export const TRIED_SEC = 12
const RINGS_SEC = 4
/** The most that is rendered of a part in a space. */
export const TRIAL_SEC = TRIED_SEC + RINGS_SEC
/** How loud a part is when it is tried, in LUFS: some spaces give back less of what is loud. */
const TRIED_AT = -30
/** What is cut out of a sound to be tried is eased over this at its ends. */
export const EDGE_SEC = 0.01
/** The most that what comes out of devices is turned up by, in dB. What gives back still less is meant to be that soft. */
export const MOST_DB = 24
/** How often it is put right when what is sent comes back. After as many it is told by the tenth of a second. */
const ROUNDS = 30

/** A part in a space, to be heard. */
export interface Trial extends Asked {
  /** How much of the part goes in: the sum of its power. */
  readonly sent: number
  /** The same in each tenth of a second. */
  readonly into: Float32Array
  /**
   * How it is spread from low to high: how much of it lies in each band, as the
   * ear weighs it. What lies above the highest band counts as in that.
   */
  readonly lies: Float64Array
}

/** How much of a sound there is in all. */
export function sumOf(power: Float32Array | Float64Array): number {
  let sum = 0
  for (const each of power) sum += each
  return sum
}

/** What has to be rendered to hear a part, made into `sounds`, in a space. Nothing for a part that is silent. */
export function trialOf(
  { devices }: PieceSpace,
  sounds: readonly { readonly key: string; readonly made: RenderedStretch }[],
  sampleRate: number,
  seed: number,
): Trial | undefined {
  const [most] = sounds
    .map((sound) => ({ ...sound, ...fullest(sound.made.power) }))
    .sort((a, b) => b.sum - a.sum)
  if (!most) return undefined
  const { key: of, made, from, to } = most
  const power = made.power.subarray(from, to)
  const gain = gainOf(TRIED_AT - ownLoudness(power))
  const sent = sumOf(power) * gain * gain
  if (!Number.isFinite(sent)) return undefined
  const into = power.map((each) => each * gain * gain)
  const hop = Math.round(HOP_SEC * sampleRate)
  const start = from * hop
  const end = Math.min(to * hop, made.audio.channels[0].length)
  const drawn = seedFor(devices, seed)
  const tried = { space: devices, of, from, sampleRate, seed: drawn }
  return {
    ...{ sent, into, lies: lying(power, made.bands.subarray(from * BANDS, to * BANDS)) },
    key: JSON.stringify(canonicalJson(tried as unknown as JsonValue)),
    frames: end - start + RINGS_SEC * sampleRate,
    job: () => {
      const channels = made.audio.channels.map((channel) => channel.slice(start, end))
      fade(channels, EDGE_SEC * sampleRate, EDGE_SEC * sampleRate)
      return Promise.resolve(heardThrough(devices, { channels, sampleRate }, { gain, seed: drawn }))
    },
  }
}

/** How much of a sound lies in each band, out of its power in all and in rows of bands. */
function lying(power: Float32Array, bands: Float32Array): Float64Array {
  const lies = inEachBand(bands).map((its, band) => its * BAND_WEIGHTS[band])
  // Noise has a third of its power above the highest band.
  lies[BANDS - 1] += Math.max(0, sumOf(power) - sumOf(lies))
  return lies
}

/**
 * The job that hears how loud a sound comes out of some devices, in each band
 * too where that is asked, and hands back nothing else. What comes out in its
 * first `before` frames is not counted: in those the devices get to work.
 */
export function heardThrough(
  devices: readonly PatchDevice[],
  audio: PlanarAudio,
  {
    gain,
    seed,
    before = 0,
    inBands,
  }: { gain: number } & Pick<StretchJob, 'seed' | 'before' | 'inBands'>,
): StretchJob {
  const { channels, sampleRate } = audio
  const frames = channels[0].length
  return {
    ...{ sampleRate, before, frames: frames - before, tail: RINGS_SEC * sampleRate },
    ...{ seed, moves: [], onlyHeard: true, inBands },
    patch: { id: 'trial', name: '', category: '', description: '', effects: devices },
    recordings: {
      takes: [audio],
      hits: [{ at: 0, frames, turn: 0, semitones: 0, gain }],
      held: [],
    },
  }
}

/** The `TRIED_SEC` of a sound that have the most in them, in tenths of a second, and how much that is. */
export function fullest(power: ArrayLike<number>): { from: number; to: number; sum: number } {
  const width = Math.round(TRIED_SEC / HOP_SEC)
  let best = { from: 0, to: 0, sum: -Infinity }
  let sum = 0
  for (let n = 0; n < power.length; n += 1) {
    sum += power[n] - (n < width ? 0 : power[n - width])
    if (sum > best.sum) best = { from: Math.max(0, n + 1 - width), to: n + 1, sum }
  }
  return best
}

/**
 * What comes back of a sound in each tenth of a second, when so much of it is
 * sent there and each share of that comes back so many tenths later.
 */
function comingBack(into: Float32Array, shares: Float64Array): Float64Array {
  const back = new Float64Array(shares.length)
  into.forEach((power, at) => {
    if (power === 0) return
    for (let late = 0; at + late < back.length; late += 1) back[at + late] += power * shares[late]
  })
  return back
}

/**
 * When a space gives back what a part sends it: how much of it so many tenths
 * of a second later. What went in is known, and what came out, so these are the
 * shares that make the one of the other. Each is put right by how much more
 * came out than they make, where it has a part in that, over and over.
 */
export function sharesBack({ sent, into }: Trial, { power }: Heard): Float64Array {
  let shares = new Float64Array(power.length).fill(1)
  for (let round = 0; round < ROUNDS; round += 1) {
    const back = comingBack(into, shares)
    shares = shares.map((share, late) => {
      let sum = 0
      for (let at = 0; at < into.length && at + late < power.length; at += 1) {
        if (back[at + late] > 0) sum += (into[at] * power[at + late]) / back[at + late]
      }
      return (share * sum) / sent
    })
  }
  return shares
}

/**
 * A part in a space that it is sent to so loud, in dB: what it is turned up by
 * there, and how much of it comes back so many tenths of a second later.
 */
export function setInSpace(
  trial: Trial,
  heard: Heard,
  send: number,
): { readonly turned: number; readonly back: Float64Array } {
  const turned = gainOf(correctionOf(trial, heard))
  const sent = gainOf(send) * turned
  return { turned, back: sharesBack(trial, heard).map((share) => share * sent * sent) }
}

/** What a part is turned up by in a space so that it gets back as much as it sends, in dB. */
export function correctionOf({ sent }: Trial, { power }: Heard): number {
  const missing = 10 * Math.log10(sent / sumOf(power))
  // One that gives back nothing at all is left as it is: there is nothing to turn up.
  return Number.isFinite(missing) ? Math.max(-MOST_DB, Math.min(MOST_DB, missing)) : 0
}
