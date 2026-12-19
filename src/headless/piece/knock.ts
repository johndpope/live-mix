// When a space gives back what it is sent. A part that hardly ever rests cannot
// say it: what comes back of one note is heard under the next one, and nobody can
// tell how old it is. So a space is knocked on, as a hall is measured with a shot.
// A tenth of a second of noise goes into it by itself, and what comes back is
// heard in each tenth of a second after that, from low to high, since low tones
// ring on for longer than high ones in most rooms. When a part gets back what it
// sends follows from where it lies between the two. How much it gets back does
// not: that is told by the part itself, which was tried there.

import { seededRandom } from '../../core/clips/chance'
import { type PatchDevice } from '../../core/devices/patch'
import { canonicalJson, type JsonValue } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { BAND_EDGES, BANDS, bandsOf } from './bands'
import { GOES_SEC } from './ends'
import { type PieceSpace } from './format'
import { gainOf, hear, HOP_SEC, ownLoudness } from './series'
import { heardThrough, sumOf, type Trial } from './spaces'
import { type RenderedStretch } from './stretch-job'
import { type Asked, seedFor } from './work'

/** What comes back of a knock is heard for so long after it, in seconds. */
const LISTENS_SEC = 4
/** How loud a knock is, in LUFS: about as loud as the strokes of a part are where that is tried. */
const KNOCKS_AT = -20
/** A knock is made of tones in all of the bands, so many to an octave. */
const TONES = 48
/** The last second that was heard of a fall, and the one before it, say how it goes on. */
const SECOND = Math.round(1 / HOP_SEC)
/** It goes on until it is so far under where it was loudest, in dB, and is never taken to fall by less than this in a second. */
const GONE_DB = 60
const SLOWEST_DB = 1

/** A space that is knocked on. */
export interface Knock extends Asked {
  /** How much of the knock goes in, in each band. */
  readonly into: Float32Array
}

/** What a space gives back of a knock. */
export interface Knocked {
  readonly knock: Knock
  readonly heard: Pick<RenderedStretch, 'bands'>
}

/** What has to be rendered to hear when each space gives back what it is sent, by the names of the spaces. */
export function knocksOn(
  spaces: readonly PieceSpace[],
  sampleRate: number,
  seed: number,
): Map<string, Knock> {
  if (spaces.length === 0) return new Map()
  const audio = noiseAt(sampleRate)
  const into = bandsOf(audio)
  return new Map(spaces.map(({ name, devices }) => [name, knockOn(devices, audio, into, seed)]))
}

function knockOn(
  devices: readonly PatchDevice[],
  audio: PlanarAudio,
  into: Float32Array,
  seed: number,
): Knock {
  const { sampleRate } = audio
  const drawn = seedFor(devices, seed)
  const heard = heardThrough(devices, audio, { gain: 1, seed: drawn, inBands: true })
  // What still sounds at the end of a stretch is eased away there, so it is given longer than it is heard.
  const job = { ...heard, tail: (LISTENS_SEC + GOES_SEC) * sampleRate }
  const knocked = { knocked: devices, seed: drawn, sampleRate }
  return {
    into,
    key: JSON.stringify(canonicalJson(knocked as unknown as JsonValue)),
    frames: job.frames + job.tail,
    job: () => Promise.resolve(job),
  }
}

/**
 * A tenth of a second of noise that is as loud in each band, in two channels: tones
 * that lie close together, each of which begins at some place of its wave.
 */
function noiseAt(sampleRate: number): PlanarAudio {
  const drawn = seededRandom(1)
  const noise = new Float32Array(Math.round(HOP_SEC * sampleRate))
  for (let hz = BAND_EDGES[0]; hz < BAND_EDGES[BANDS]; hz *= 2 ** (1 / TONES)) {
    const begins = drawn()
    for (let i = 0; i < noise.length; i += 1) {
      noise[i] += Math.sin(2 * Math.PI * (begins + (hz * i) / sampleRate))
    }
  }
  const channels = [noise, noise.slice()]
  const gain = gainOf(KNOCKS_AT - ownLoudness(hear({ channels, sampleRate }).power))
  return { sampleRate, channels: channels.map((channel) => channel.map((each) => each * gain)) }
}

/**
 * How much of a part a space gives back so many tenths of a second later, when
 * `back` is as much as it gives back in all: a knock says when. One that nothing
 * comes back of says nothing, as behind a gate that opens for the part alone.
 */
export function fallsOf(
  { lies }: Pick<Trial, 'lies'>,
  back: Float64Array,
  knocked: Knocked,
): Float64Array {
  const falls = goingOn(fallOf(lies, knocked))
  const sum = sumOf(falls)
  return sum > 0 ? falls.map((share) => (share * sumOf(back)) / sum) : back
}

/** What comes back of a sound that lies in the bands like this, in each tenth of a second after a knock. */
function fallOf(lies: Float64Array, { knock, heard: { bands } }: Knocked): Float64Array {
  const heard = Math.min(bands.length / BANDS, 1 + LISTENS_SEC / HOP_SEC)
  return Float64Array.from({ length: heard }, (_, late) =>
    lies.reduce((sum, its, band) => {
      const into = knock.into[band]
      // At a low rate of samples there are no such high tones, in a knock or in a part.
      return into > 0 ? sum + (its * bands[late * BANDS + band]) / into : sum
    }, 0),
  )
}

/** A fall that was not heard to its end, for as long as it would go on if it fell as it did last. */
function goingOn(heard: Float64Array): Float64Array {
  if (heard.length < 1 + LISTENS_SEC / HOP_SEC) return heard
  const [before, last] = [heard.slice(-2 * SECOND, -SECOND), heard.slice(-SECOND)].map(sumOf)
  const by = Math.min(10 ** (-SLOWEST_DB / 10), last / before)
  const gone = Math.max(...heard) * 10 ** (-GONE_DB / 10)
  const fall = Array.from(heard)
  for (let next = by * fall[fall.length - SECOND]; next > gone;) {
    fall.push(next)
    next = by * fall[fall.length - SECOND]
  }
  return Float64Array.from(fall)
}
