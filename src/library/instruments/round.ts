// The stretch of a held note that it can go round in, so that it sounds for as
// long as somebody holds it. Two places are looked for at which the note does
// the same: as loud, with the same overtones, its pitch as high and on its way
// up or down alike. Then the end of the stretch is run into what leads up to its
// beginning, over as long a time as that goes unnoticed, and what comes of it is
// held against what the note does by itself. A stretch that gives itself away is
// not taken: a note that ends is better than one that turns in circles.

import { type Beats, beatOf, beatsIn } from './beats'
import {
  alikeIn,
  countsOf,
  type Join,
  joined,
  type Moves,
  played,
  REACH,
  strangeness,
  type Stretch,
  usualMoves,
} from './joins'
import { HOP_SEC, type Moments, momentsIn, type Track } from './moments'
import { type Loop } from './own'

/** Which part of a recording is a held note, in frames: from where it begins to where it is let go. */
export interface HeldPart {
  readonly from: number
  readonly to: number
  /** Its note, where it has one that is surely heard. */
  readonly hz?: number
}

/**
 * No stretch is shorter or longer than this, in moments of 10 ms. Most of those
 * that were measured and came round sooner than once in a second went up and down
 * as often. One of ten seconds comes round seldom enough.
 */
const [SHORTEST, LONGEST] = [100, 1000]
/** What comes after so many moments of a note is not looked at. */
const LOOKED_AT = 1600
/** A note has spoken, and is not gone yet, while it is within so many dB of its middle level. What is far under its loudest is the room. */
const [NEAR_DB, ROOM_DB] = [8, 30]
/** The attack is left alone for so many moments more. */
const SPEAKS = 15
/** Over how many moments two places are compared before anything is laid over anything. */
const [SLOW, SOON] = [20, 5]
/** The fades that are tried, in moments, the longest first. */
const SHORTEST_FADE = 6
const FADES = [200, 100, 50, 25, 12, SHORTEST_FADE]
/** By how much more a join of a low note may stand out where it is worked out of its moments alone. */
const ROUGHLY = 1.3
/** Stretches are looked for from the longest on, those of about one length together, of which the best few places are tried. */
const [SHORTER, PLACES] = [0.96, 3]
/** Up to 1 a join is no more than what the note does by itself. From the second on it stands out, and no such stretch is taken. */
const [USUAL, HEARD] = [1, 1.25]
/** What a stretch has against it that is half as long: it comes round twice as often. */
const HALF_AS_LONG = 0.2
/** What one has against it whose two ends are out of step, for each 1 that they are less alike than ends in step are. */
const OUT_OF_STEP = 0.3

/** The best stretch for a note to go round in. Undefined where each that there is would stand out. */
export function roundIn(
  channels: readonly Float32Array[],
  sampleRate: number,
  { from, to, hz }: HeldPart,
): Loop | undefined {
  const last = from + LOOKED_AT * Math.round(HOP_SEC * sampleRate)
  const note = momentsIn(channels, sampleRate, { from, to: Math.min(to, last), hz })
  const steady = steadyIn(note)
  const own = part(note, steady)
  const counts = countsOf(own, note.bandCount)
  const usual = usualMoves(own, counts)
  const heardAt = hearing(note, { counts, usual, beats: beatsIn(own, counts) })
  const slow = slowly(note, counts, usual)
  // A low note is looked at for longer than the shortest join takes, and that is told less well by its moments.
  const roughly = note.size > SHORTEST_FADE * note.hop ? ROUGHLY : 1
  let best: { readonly stretch: Stretch; readonly cost: number } | undefined
  let longest = Math.min(LONGEST, steady.last - steady.first)
  while (longest > SHORTEST && !(best && best.cost <= USUAL + oftener(longest))) {
    const shortest = Math.max(SHORTEST, Math.floor(longest * SHORTER))
    for (const { end, back } of placesIn(slow, steady, { shortest, longest })) {
      for (const fade of FADES) {
        const most = Math.min(HEARD, best ? best.cost - oftener(back) : HEARD)
        if (fade > back / 2 || end - back - fade < 1 || end - fade - REACH < 1) continue
        if (most < USUAL) break
        for (const place of waveOnWave(note, { end, back, fade })) {
          const laid = { end, fade, ...place }
          const stretch = stretchOf(note, from, laid)
          const join = { ...laid, alike: alikeIn(channels[0], stretch) }
          // Worked out of the moments first, which takes far less time than out of the samples.
          if (heardAt(joined(note, join), join, most * roughly) >= most * roughly) continue
          const heard = heardAt(played(note, channels, stretch), join, most)
          if (heard >= most) continue
          const cost = Math.max(USUAL, heard) + oftener(back) + outOfStep(join)
          if (!best || cost < best.cost) best = { stretch, cost }
          break
        }
      }
    }
    longest = shortest
  }
  if (!best) return undefined
  const { start, end, fade } = best.stretch
  return { start, end, fadeSec: fade / sampleRate }
}

/** What is against a stretch of so many moments: the shorter it is, the oftener it comes round. */
const oftener = (moments: number): number => HALF_AS_LONG * Math.log2(LONGEST / moments)

/** What is against a join whose two parts of the wave do not lie on each other. */
const outOfStep = ({ alike }: Join): number => OUT_OF_STEP * Math.max(0, IN_STEP - alike)

/** How far a join stands out, given what is played around it: its moves alone, where these are too much already. */
const hearing =
  (note: Moments, { counts, usual, beats }: { counts: Float64Array; usual: Moves; beats: Beats }) =>
  (around: Track, join: Join, most: number): number => {
    const moves = strangeness(around, counts, usual)
    return moves >= most ? moves : Math.max(moves, beatOf(once(note, around, join), beats))
  }

/** What a note does from once to the next where it goes round: around its join as it is played there, and elsewhere as in the recording. */
function once(note: Moments, around: Track, { end, back, fade }: Join): Track {
  const width = note.bandCount
  const [level, bands] = [new Float64Array(back), new Float64Array(back * width)]
  const pitch = note.pitch && new Float64Array(back)
  const joins = back - fade - REACH
  for (let i = 0; i < back; i += 1) {
    const isOwn = i >= REACH && i < joins
    const from: Track = isOwn ? note : around
    const at = isOwn ? end - back + i : i < REACH ? fade + REACH + i : i - joins
    level[i] = from.level[at]
    if (pitch && from.pitch) pitch[i] = from.pitch[at]
    for (let b = 0; b < width; b += 1) bands[i * width + b] = from.bands[at * width + b]
  }
  return { count: back, level, bands, ...(pitch && { pitch }) }
}

function stretchOf(
  { hop }: Moments,
  from: number,
  { end, back, fade, shift }: Omit<Join, 'alike'>,
): Stretch {
  const last = from + end * hop
  return { start: last - back * hop - shift, end: last, fade: fade * hop }
}

const part = (note: Moments, { first, last }: Steady): Track => ({
  count: last - first,
  level: note.level.subarray(first, last),
  bands: note.bands.subarray(first * note.bandCount, last * note.bandCount),
  ...(note.pitch && { pitch: note.pitch.subarray(first, last) }),
})

/** The moments of a note between its first and its end. */
interface Steady {
  readonly first: number
  readonly last: number
}

/** From where a note has spoken to where it goes. */
function steadyIn({ level, count }: Moments): Steady {
  const smooth = means(level, 1, 10)
  const most = smooth.reduce((top, one) => Math.max(top, one), -Infinity)
  const sounding = Array.from(smooth.filter((one) => one > most - ROOM_DB)).sort((a, b) => a - b)
  const middle = sounding[Math.floor(sounding.length / 2)]
  let [first, last] = [0, count - 1]
  while (first < count && smooth[first] < middle - NEAR_DB) first += 1
  while (last > 0 && smooth[last] < middle - NEAR_DB) last -= 1
  return { first: Math.min(first + SPEAKS, last), last }
}

/** The mean of the so many moments before each. */
function means(values: Float64Array, width: number, span: number): Float64Array {
  const out = new Float64Array(values.length)
  const sums = new Float64Array(width)
  for (let i = 0; i < values.length; i += 1) {
    sums[i % width] += values[i]
    if (i >= span * width) sums[i % width] -= values[i - span * width]
    out[i] = sums[i % width] / Math.min(span, Math.floor(i / width) + 1)
  }
  return out
}

/** What a note does more slowly, against which two places of it are held. */
interface Slowly {
  readonly level: Float64Array
  readonly pitch?: Float64Array
  /** The bands that count, each as far apart from the next moment as it counts. */
  readonly bands: Float64Array
  readonly width: number
  readonly turns?: Float64Array
}

/** Everything in what is usual for it, so that a difference of 1 is no more than it does by itself. */
function slowly(note: Moments, counts: Float64Array, usual: Moves): Slowly {
  const { bandCount, count } = note
  const used = Array.from(counts.keys()).filter((b) => counts[b] > 0)
  const all = means(note.bands, bandCount, SLOW)
  const bands = new Float64Array(count * used.length)
  used.forEach((b, i) => {
    const share = Math.sqrt(counts[b]) / usual.bands[2]
    for (let m = 0; m < count; m += 1) bands[m * used.length + i] = all[m * bandCount + b] * share
  })
  const level = means(note.level, 1, SLOW).map((one) => one / usual.level[2])
  const soon = note.pitch && means(note.pitch, 1, SOON).map((one) => one / usual.pitch[1])
  const turns = soon?.map((one, m) => (one - soon[Math.max(0, m - SOON)]) / Math.SQRT2)
  return { level, bands, width: used.length, ...(soon && { pitch: soon, turns }) }
}

/** The pairs of places at which the note does the most alike, with a stretch between them of about one length. */
function placesIn(
  { level, bands, width, pitch, turns }: Slowly,
  { first, last }: Steady,
  { shortest, longest }: { shortest: number; longest: number },
): { end: number; back: number }[] {
  const best: { end: number; back: number; cost: number }[] = []
  let worst = Infinity
  for (let back = longest; back > shortest; back -= 2)
    for (let end = first + back; end <= last; end += 2) {
      const start = end - back
      let cost = (level[end] - level[start]) ** 2
      if (pitch && turns)
        cost += (pitch[end] - pitch[start]) ** 2 + (turns[end] - turns[start]) ** 2
      const [here, there] = [end * width, start * width]
      for (let b = 0; b < width && cost < worst; b += 1)
        cost += (bands[here + b] - bands[there + b]) ** 2
      if (cost >= worst) continue
      const near = best.findIndex((one) => Math.abs(one.end - end) < SLOW)
      if (near >= 0 && best[near].cost <= cost) continue
      if (near >= 0) best.splice(near, 1)
      best.push({ end, back, cost })
      best.sort((a, b) => a.cost - b.cost)
      if (best.length > PLACES) best.pop()
      if (best.length === PLACES) worst = best[PLACES - 1].cost
    }
  return best
}

/** Two places of a note, as the moments between them and those that the one runs into the other. */
interface Places {
  readonly end: number
  readonly back: number
  readonly fade: number
}

/** So many moments to either side of a place are looked at for one where the two parts of the wave are in step, by how alike they are there, up to 1. */
const [BESIDE, IN_STEP] = [3, 0.9]

/**
 * How far back a stretch has to go for the two parts of the wave to lie on each
 * other, in moments and in frames beside that: the best way first. The wave of a
 * low note takes longer than a moment does, so the moments beside the one that
 * was found are looked at as well. So they are where several pipes or strings
 * sound a little apart from each other, whose waves go in and out of step. There
 * the note does less alike than at the place that was found, which comes after it.
 */
function waveOnWave(
  note: Moments,
  { end, back, fade }: Places,
): { readonly back: number; readonly shift: number }[] {
  const { hop, hz, sampleRate } = note
  const wave = hz ? sampleRate / hz : hop
  const low = Math.max(0, Math.ceil((wave / hop - 1) / 2))
  const most = Math.ceil(Math.min(hop, wave) / 2)
  const here = { back, ...shiftOf(note, { end, back, fade }, most) }
  if (low === 0 && here.alike >= IN_STEP) return [here]
  const beside = Math.max(low, BESIDE)
  let best = here
  for (let at = back - beside; at <= Math.min(back + beside, end - fade - 1); at += 1) {
    const its = shiftOf(note, { end, back: at, fade }, most)
    if (its.alike > best.alike) best = { back: at, ...its }
  }
  return low > 0 || best === here ? [best] : [best, here]
}

/** By how many frames further back the two parts of the wave are the most alike, up to so many to either side, and how alike they are there. */
function shiftOf(
  note: Moments,
  { end, back, fade }: Places,
  most: number,
): { shift: number; alike: number } {
  const { channels, kept, turns, re, im } = note
  const all = kept.length * channels
  const [x, y] = [new Float64Array(kept.length), new Float64Array(kept.length)]
  let [one, other] = [0, 0]
  for (let j = 0; j <= fade; j += 1) {
    const a = j / fade
    const weight = a * (1 - a)
    if (weight === 0) continue
    const [here, there] = [(end - fade + j) * all, (end - fade + j - back) * all]
    for (let n = 0; n < all; n += 1) {
      const p = n % kept.length
      const [r, i, u, v] = [re[here + n], im[here + n], re[there + n], im[there + n]]
      x[p] += weight * (r * u + i * v)
      y[p] += weight * (i * u - r * v)
      one += weight * (r * r + i * i)
      other += weight * (u * u + v * v)
    }
  }
  // Each place is turned on by one frame at a time.
  const [cos, sin] = [turns.map(Math.cos), turns.map(Math.sin)]
  for (let p = 0; p < kept.length; p += 1) {
    const [c, s] = [Math.cos(turns[p] * most), Math.sin(turns[p] * most)]
    ;[x[p], y[p]] = [x[p] * c + y[p] * s, y[p] * c - x[p] * s]
  }
  let [best, alike] = [0, -Infinity]
  for (let shift = -most; shift <= most; shift += 1) {
    let sum = 0
    for (let p = 0; p < kept.length; p += 1) {
      sum += x[p]
      const turned = x[p] * cos[p] - y[p] * sin[p]
      y[p] = y[p] * cos[p] + x[p] * sin[p]
      x[p] = turned
    }
    if (sum > alike) [best, alike] = [shift, sum]
  }
  return { shift: best, alike: alike / Math.sqrt(Math.max(one * other, Number.MIN_VALUE)) }
}
