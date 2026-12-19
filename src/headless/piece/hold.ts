// What keeps the peaks of a finished piece under a ceiling: a gain that is
// worked out beforehand, since the whole piece is there, and a clip for the
// little that it leaves over.
//
// The gain is a number every five milliseconds, and between two of them it
// goes in a straight line. Three things are weighed for it, each of them as
// an energy: what is still over the ceiling and will be cut off, what a gain
// that moves adds to the sound under it, and what is taken away where it is
// turned down. The gain is the one with which the three come to the least.
// The first two are something beside the music and the third is only less of
// it, so the third counts for little.
//
// So a piece is turned down where its peaks are and no longer than that takes.
// A limiter that lets go slowly holds a whole loud passage down, and what is
// loud then no longer stands over what is soft.

import { type PlanarAudio } from '../../core/render/encode'
import { type JobRun } from '../jobs'
import { gainOf } from './series'

/** Seconds from one number of the gain to the next. It is short beside the time that the gain takes to come back. */
const KNOT_SEC = 0.005
/**
 * What is taken away counts for this much of what is cut off. The more it
 * counts the shorter the gain stays down, and the more is cut off. With this
 * two thirds of a gain are back after about 80 ms. Of sixteen mixes with peaks
 * 4 dB over the ceiling none lost more than 1.2 dB of its loudest two seconds,
 * with what is added at least 45 dB under it. A seventeenth, which is one
 * stroke in silence, lost 2.6.
 */
const TAKEN = 0.002
/**
 * What a gain adds while it moves counts for this much of what is cut off.
 * That comes all at once, at the very top of a stroke, and reaches higher than
 * the stroke does. Where the two counted alike there were 3 dB more of it over
 * 2 kHz in the 40 ms after a stroke, in eight mixes with peaks 6 dB over.
 */
const MOVING = 0.5
/**
 * A gain that falls counts for this much of one that rises. A fall that comes
 * just before a peak is covered by it, and a rise after it is not. So a gain
 * goes down in about 10 ms. With 0.1 it took 25, and in the same eight mixes
 * the music was down by 1 dB and more for 15 ms before a stroke, where it is 9.
 */
const FALLING = 0.02
/** A gain that changes by less than this from one step to the next is found. It is a hundredth of a dB. */
const SAME = 0.001
/** The most steps to it. Four to ten are enough for a piece. */
const MOST_STEPS = 30
/** The energy that is counted where there is silence, so that there is a gain there too. */
const HARDLY = 1e-9
/** What a piece that goes round hears of itself before its start and after its end, in seconds: longer than a gain stays down. */
const AROUND_SEC = 1
/**
 * What is over the ceiling is cut off twice, the second time three times as
 * much as it is over by. A cut is no narrower than the sample rate has room
 * for, so it leaves some of a top that is as narrow as that. Two cuts of as
 * much as it is over by left up to 0.37 dB of the peaks, and these 0.1.
 */
const CUTS = [1, 3]
/** Places looked at from one sample to the next, and the samples on each side that say what is there. */
const PLACES = 4
const REACH = 16
/** The part of what the sample rate has room for that a cut keeps to: 22 kHz of 24. */
const ROOM = 0.92
/** Samples that are gone through before the clock is looked at again: a sixth of a second of sound. */
const AT_ONCE = 8192

/** Goes through that many samples a stretch at a time. */
type Pass = (length: number, each: (from: number, to: number) => void) => Promise<void>

/**
 * `audio` turned up by `gainDb`, with its peaks held under `ceilingDb` but for
 * a hair between the samples. One that goes `round` is held as if its end came
 * before its start.
 */
export async function heldUp(
  audio: PlanarAudio,
  gainDb: number,
  ceilingDb: number,
  round: boolean,
  run: JobRun,
): Promise<PlanarAudio> {
  const { sampleRate } = audio
  const frames = audio.channels[0].length
  const pass = passIn(run)
  const before = round ? Math.round(AROUND_SEC * sampleRate) : 0
  const channels: Float32Array[] = []
  for (const channel of audio.channels) {
    channels.push(round ? await goneRound(channel, before, pass) : channel)
  }
  const every = Math.round(KNOT_SEC * sampleRate)
  const gains = await gainsUnder(channels, gainOf(ceilingDb - gainDb), every, pass)
  const held: Float32Array[] = []
  for (const channel of channels) {
    let sound = await turnedBy(channel, gains, every, gainOf(gainDb), pass)
    for (const much of CUTS) sound = await cutAt(sound, gainOf(ceilingDb), much, pass)
    held.push(round ? sound.slice(before, before + frames) : sound)
  }
  return { sampleRate, channels: held }
}

/** The gain of each knot with which a sound costs the least to bring under `level`. A knot is `every` samples. */
async function gainsUnder(
  channels: readonly Float32Array[],
  level: number,
  every: number,
  pass: Pass,
): Promise<Float64Array> {
  const energy = await energyAt(channels, every, pass)
  const gains = new Float64Array(energy.length).fill(1)
  // What is over the level at one gain is not at another. Each step is the best gain for what was over at the last.
  for (let step = 0; step < MOST_STEPS; step += 1) {
    const costs = costsOf(energy, gains)
    await addOver(costs, channels, gains, level, every, pass)
    if (movedTo(gains, solved(costs)) < SAME) break
  }
  return gains
}

/** The energy of a sound at each knot. What lies between two of them is shared out by how near it is. */
async function energyAt(
  channels: readonly Float32Array[],
  every: number,
  pass: Pass,
): Promise<Float64Array> {
  const energy = new Float64Array(Math.ceil(channels[0].length / every) + 1).fill(HARDLY)
  for (const channel of channels) {
    await pass(channel.length, (from, to) => {
      for (let i = from; i < to; i += 1) {
        const knot = Math.floor(i / every)
        const on = i / every - knot
        const its = channel[i] * channel[i]
        energy[knot] += its * (1 - on)
        energy[knot + 1] += its * on
      }
    })
  }
  return energy
}

/** Where the cost of a row of gains is least: one equation for each knot, which knows itself and the two beside it. */
interface Costs {
  readonly own: Float64Array
  /** What a knot has to do with the next. */
  readonly next: Float64Array
  readonly wanted: Float64Array
}

/**
 * What it costs to turn a sound down and to move the gain. A gain that moves
 * by some part in a knot adds seven tenths of the square of that part, of the
 * energy that is there.
 */
function costsOf(energy: Float64Array, gains: Float64Array): Costs {
  const own = energy.map((its) => TAKEN * its)
  const wanted = own.slice()
  const next = new Float64Array(energy.length)
  for (let k = 0; k + 1 < energy.length; k += 1) {
    const falls = gains[k + 1] < gains[k]
    const moved = ((energy[k] + energy[k + 1]) / 2) * MOVING * (falls ? FALLING : 1)
    own[k] += moved
    own[k + 1] += moved
    next[k] = -moved
  }
  return { own, next, wanted }
}

/** Adds what it costs to cut off what is over `level` under these gains. */
async function addOver(
  { own, next, wanted }: Costs,
  channels: readonly Float32Array[],
  gains: Float64Array,
  level: number,
  every: number,
  pass: Pass,
): Promise<void> {
  for (const channel of channels) {
    await pass(channel.length, (from, to) => {
      for (let i = from; i < to; i += 1) {
        const height = Math.abs(channel[i])
        // No gain is over 1, so what is under the level now is under it with any.
        if (height <= level) continue
        const knot = Math.floor(i / every)
        const on = i / every - knot
        if (height * (gains[knot] * (1 - on) + gains[knot + 1] * on) <= level) continue
        const [here, there] = [height * (1 - on), height * on]
        own[knot] += here * here
        own[knot + 1] += there * there
        next[knot] += here * there
        wanted[knot] += level * here
        wanted[knot + 1] += level * there
      }
    })
  }
}

/** The gains at which such costs are least. */
function solved({ own, next, wanted }: Costs): Float64Array {
  const found = new Float64Array(own.length)
  const passed = new Float64Array(own.length)
  let left = 0
  let before = 0
  for (let k = 0; k < own.length; k += 1) {
    const beside = k === 0 ? 0 : next[k - 1]
    const rest = own[k] - beside * left
    left = next[k] / rest
    before = (wanted[k] - beside * before) / rest
    passed[k] = left
    found[k] = before
  }
  for (let k = own.length - 2; k >= 0; k -= 1) found[k] -= passed[k] * found[k + 1]
  return found
}

/** Sets `gains` to `to`, none of them over 1, and says how far the farthest of them went. */
function movedTo(gains: Float64Array, to: Float64Array): number {
  let farthest = 0
  for (let k = 0; k < gains.length; k += 1) {
    const gain = Math.min(1, to[k])
    farthest = Math.max(farthest, Math.abs(gain - gains[k]))
    gains[k] = gain
  }
  return farthest
}

/** A sound at `gain` times the gains of its knots. */
async function turnedBy(
  channel: Float32Array,
  gains: Float64Array,
  every: number,
  gain: number,
  pass: Pass,
): Promise<Float32Array> {
  const turned = new Float32Array(channel.length)
  await pass(channel.length, (from, to) => {
    for (let i = from; i < to; i += 1) {
      const knot = Math.floor(i / every)
      const on = i / every - knot
      turned[i] = channel[i] * gain * (gains[knot] * (1 - on) + gains[knot + 1] * on)
    }
  })
  return turned
}

/**
 * A sound with what is over `ceiling` cut off, between its samples too. What
 * is taken away keeps to what the sample rate has room for, so it does not
 * come back as a tone that nobody played.
 */
async function cutAt(
  channel: Float32Array,
  ceiling: number,
  much: number,
  pass: Pass,
): Promise<Float32Array> {
  const cut = channel.slice()
  const ways = Array.from({ length: PLACES }, (_, place) => between(place / PLACES))
  await pass(channel.length, (from, to) => {
    for (let i = from; i < to; i += 1) {
      // Between two samples that are far from the ceiling nothing gets there.
      if (Math.max(Math.abs(channel[i]), Math.abs(channel[i + 1] ?? 0)) < 0.5 * ceiling) continue
      for (const way of ways) {
        let x = 0
        if (way === ways[0]) x = channel[i]
        else for (let n = 0; n < way.length; n += 1) x += way[n] * (channel[i + n - REACH] ?? 0)
        const over = Math.abs(x) - ceiling
        if (over <= 0) continue
        const off = (Math.sign(x) * over * much) / PLACES
        for (let n = 0; n < way.length; n += 1) {
          const at = i + n - REACH
          if (at >= 0 && at < cut.length) cut[at] -= off * way[n]
        }
      }
    }
  })
  return cut
}

/** What each sample has to do with the place that lies `on` of the way from one to the next. */
const between = (on: number): Float64Array =>
  Float64Array.from({ length: 2 * REACH + 1 }, (_, n) => {
    const away = n - REACH - on
    const turn = Math.PI * away
    const sinc = away === 0 ? 1 : Math.sin(ROOM * turn) / (ROOM * turn)
    const fade = Math.abs(away) / (REACH + 1)
    const window = 0.42 + 0.5 * Math.cos(Math.PI * fade) + 0.08 * Math.cos(2 * Math.PI * fade)
    return ROOM * sinc * window
  })

/** A sound with its end before it, and its start after it again, `beside` samples of each. */
async function goneRound(channel: Float32Array, beside: number, pass: Pass): Promise<Float32Array> {
  const { length } = channel
  const around = new Float32Array(length + 2 * beside)
  await pass(around.length, (from, to) => {
    for (let i = from; i < to; i += 1) {
      around[i] = channel[(((i - beside) % length) + length) % length]
    }
  })
  return around
}

/** Passes that give the thread back when they have kept it for long enough, and end when they are called off. */
function passIn({ sliceMs = 12, signal }: JobRun): Pass {
  let began = -Infinity
  return async (length, each) => {
    for (let from = 0; from < length; from += AT_ONCE) {
      if (sliceMs > 0 && performance.now() - began >= sliceMs) {
        await new Promise((resolve) => setTimeout(resolve, 0))
        began = performance.now()
      }
      signal?.throwIfAborted()
      each(from, Math.min(length, from + AT_ONCE))
    }
  }
}
