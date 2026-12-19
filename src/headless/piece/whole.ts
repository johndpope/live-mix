// The whole and its effects. A reverb or an echo over all of a piece gives a
// sound back for seconds, while others play, and which of them that is of does
// not show in the finished file. So short noises go through those effects by
// themselves, and how much of each band comes out of them, and how many tenths
// of a second later, is told to whoever asks how well a part is heard. None of
// that is in the mix.

import { seededRandom } from '../../core/clips/chance'
import { canonicalJson, type JsonValue } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { BANDS, bandsOf, inEachBand } from './bands'
import { MIX } from './format'
import { type Turn, waysOf } from './groups'
import { type PreparedPiece } from './prepare'
import { HOP_SEC } from './series'
import { heardThrough, sumOf } from './spaces'
import { type RenderedStretch } from './stretch-job'
import { TAIL_SEC } from './stretches'
import { type Asked, seedFor } from './work'

/** Where in its tenth of a second a noise begins and ends, in seconds: far enough inside that none of it is measured in another one. */
const NOISE_SEC = [0.03, 0.07] as const
/** A noise of the trial: in which tenth of a second it is, and how high it goes at the most on each side. */
interface Noise {
  readonly at: number
  readonly left: number
  readonly right: number
}
/**
 * This one is hardly there. Some effects put out a hiss or a crackle by
 * themselves once anything sounds, and that is all that is heard after it.
 */
const FIRST: Noise = { at: 0, left: 0.002, right: 0.002 }
/**
 * About as loud as a mix is in its soft moments, where it comes into its
 * effects. It is on one side alone: some effects lift what is at the sides over
 * what is in the middle, or take it away.
 */
const SOFT: Noise = { at: 10, left: 0.03, right: 0 }
/**
 * As loud as its peaks are, and in the middle. It is no whole number of seconds
 * after the other: to what goes round once in each that is another moment.
 */
const LOUD: Noise = { at: 23, left: 0.6, right: 0.6 }
/** From when to when what the effects put out by themselves is measured, in tenths of a second. */
const BY_THEMSELVES = [3, 9] as const
/** What comes back of the others counts where it is this many times as strong as that, as power. */
const OVER_IT = 4

/** The effects over the whole, to be heard for each way that they stand in. */
export interface WholeTrial {
  readonly ways: readonly Asked[]
  /** From when on they stand in which. Empty where nothing moves them. */
  readonly moments: readonly Turn[]
}

/** What some effects give back of a sound that goes into them from a moment of the piece on. */
export interface Rings {
  readonly timeSec: number
  /**
   * The share of the power in each band that comes out so many tenths of a
   * second later, in rows of `BANDS`. A compressor lets less of a loud sound
   * through than of a soft one, and what makes a mix wider more of its sides
   * than of its middle. So there are two, the least and the most of what a soft
   * noise on one side gets and a loud one in the middle, and behind a gain or
   * an equaliser they are the same.
   */
  readonly least: Float32Array
  readonly most: Float32Array
  /** What they put out by themselves in each band of a tenth of a second, as power: a hiss, a crackle. */
  readonly byThemselves: Float32Array
}

/** What has to be rendered to hear what the effects over the whole give back. Nothing for a piece that has none. */
export function wholeTrialOf({
  piece,
  courses,
  sampleRate,
}: Pick<PreparedPiece, 'piece' | 'courses' | 'sampleRate'>): WholeTrial | undefined {
  const { effects } = piece.mix
  if (effects.length === 0) return undefined
  const audio = noisesAt(sampleRate, [FIRST, SOFT, LOUD])
  const { ways, moments } = waysOf({ name: MIX, effects }, courses)
  return {
    moments,
    ways: ways.map((whole): Asked => {
      const seed = seedFor(whole, piece.seed)
      const heard = heardThrough(whole, audio, { gain: 1, seed, inBands: true })
      const job = { ...heard, tail: TAIL_SEC * sampleRate }
      return {
        key: JSON.stringify(canonicalJson({ whole, seed, sampleRate } as unknown as JsonValue)),
        frames: job.frames + job.tail,
        job: () => Promise.resolve(job),
      }
    }),
  }
}

/** What they give back, from what was heard of each of their ways. */
export function ringsOf(
  { ways, moments }: WholeTrial,
  heard: (way: Asked) => Pick<RenderedStretch, 'bands'>,
  sampleRate: number,
): Rings[] {
  const sent = inEachBand(bandsOf(noisesAt(sampleRate, [{ at: 0, left: 1, right: 0 }])))
  const all = ways.map((way) => comesOutOf(heard(way).bands, sent))
  return (moments.length > 0 ? moments : [{ timeSec: 0, way: 0 }]).map(({ timeSec, way }) => ({
    timeSec,
    ...all[way],
  }))
}

/** What comes out of the noises, where `sent` is what one that goes as high as can be has in each band on one side. */
function comesOutOf(bands: Float32Array, sent: Float64Array): Omit<Rings, 'timeSec'> {
  const [from, to] = BY_THEMSELVES
  const own = inEachBand(bands.subarray(from * BANDS, to * BANDS)).map((sum) => sum / (to - from))
  /** What a noise has in a band as it goes in. */
  const has = ({ left, right }: Noise, band: number): number =>
    sent[band] * (left ** 2 + right ** 2)
  const shares = (noise: Noise, until?: number): Float32Array =>
    bands.subarray(noise.at * BANDS, until).map((power, n) => {
      const band = n % BANDS
      return power > own[band] * OVER_IT ? (power - own[band]) / has(noise, band) : 0
    })
  const [told, loud] = [shares(SOFT, LOUD.at * BANDS), shares(LOUD)]
  const [ofSoft, ofLoud] = [told, loud].map((each) => sumOf(each.filter((_, at) => told[at] > 0)))
  /** How much more comes back of the soft one than of the loud one, where both are told. */
  const more = ofLoud > 0 ? ofSoft / ofLoud : 1
  const soft = loud.map((share, at) => {
    // Once the loud one is there, what still comes of the soft one is not told from it. It is taken to be as much.
    if (at >= told.length) return share
    // Where what they put out by themselves would hide it, it is taken to be as much more as elsewhere.
    const [band, would] = [at % BANDS, share * more]
    const isHidden = would * has(SOFT, band) < own[band] * OVER_IT
    return isHidden ? would : told[at]
  })
  return {
    least: loud.map((share, at) => Math.min(share, soft[at])),
    most: loud.map((share, at) => Math.max(share, soft[at])),
    byThemselves: Float32Array.from(own),
  }
}

/**
 * What is given back of a sound that goes in at some second, the least or the
 * most that it can be, or what they put out by themselves there. Between two
 * moments that is the least or the most of both: a filter on its way lets a
 * tone through until it comes to it, and then no more, and when that is shows
 * in the file.
 */
export function ringsAt(
  rings: readonly Rings[],
  which: 'least' | 'most' | 'byThemselves',
  sec: number,
): Float32Array {
  const next = rings.findIndex(({ timeSec }) => timeSec > sec)
  // In a pickup the first of them is still to come.
  if (next <= 0) return rings[next === 0 ? 0 : rings.length - 1][which]
  const [from, to] = [rings[next - 1][which], rings[next][which]]
  if (from === to) return from
  const either = which === 'least' ? Math.min : Math.max
  const longer = from.length > to.length ? from : to
  return longer.map((_, at) => either(from[at] ?? 0, to[at] ?? 0))
}

/** The same short noise for each of some, up to the end of the tenth of a second in which the last is. */
function noisesAt(sampleRate: number, noises: readonly Noise[]): PlanarAudio {
  const hop = Math.round(HOP_SEC * sampleRate)
  const [from, to] = NOISE_SEC.map((sec) => Math.round(sec * sampleRate))
  const frames = (Math.max(...noises.map(({ at }) => at)) + 1) * hop
  const channels = [new Float32Array(frames), new Float32Array(frames)]
  const drawn = seededRandom(1)
  for (let i = from; i < to; i += 1) {
    const each = drawn() * 2 - 1
    for (const { at, left, right } of noises) {
      channels[0][at * hop + i] = each * left
      channels[1][at * hop + i] = each * right
    }
  }
  return { sampleRate, channels }
}
