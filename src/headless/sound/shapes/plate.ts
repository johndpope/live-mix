// A thing that rings in a thousand tones at once: a cymbal, a gong, a large
// sheet of metal. Rung one after the other, frame by frame, they would take a
// good part of a second for every stroke. Here they are written side by side
// into one spectrum after another, each as the few lines that it is in it, and
// only the spectra are turned into sound. A tone then costs a dozen sums for
// every few thousandths of a second, however many frames those have.
//
// Higher up its tones lie so close together that no ear and no spectrum tells
// one from the next. That is a haze: every line of a spectrum has its share of
// it, turned another way each time.
//
// Each tone begins at rest at the frame of the stroke, so that a stroke is as
// sharp as it was struck, although a spectrum is longer than that.

import { Fft } from '../../../core/devices/native/cleanup/fft'
import { type Span } from './curves'
import { gains, type Sides } from './modes'
import { type Chance } from './noise'

/** One tone of a plate, or of its haze what lies around one place. */
export interface PlateTone {
  readonly hz: number
  /** Seconds until it has fallen 60 dB. */
  readonly ring: number
  /** Seconds in which most of what comes to it later has come. */
  readonly rise: number
  /** Where it is heard from, -1 to 1. A haze is all around. */
  readonly side: number
}

/** How strongly a stroke sets something going: at once, and after that, by what was struck. */
export interface Pushed {
  readonly now: Float64Array
  readonly later: Float64Array
}

/** What a stroke does to a plate. */
export interface PlateStroke {
  /** Seconds after the first. */
  readonly at: number
  /** To each of its tones, in their order. Under 0 it goes the other way first. */
  readonly tones: Pushed
  /** To its haze, by the lines of a spectrum: the strength of what lies between one and the next. */
  readonly haze: Pushed
}

/** How long one spectrum is, in seconds, about. It is moved on by a quarter of that. */
const SPECTRUM_SEC = 0.021
/** The lines of a spectrum that a tone is written into, to each side of it. */
const LINES = 4
/** A tone that is so far under the strongest of them is not rung any more, in dB. */
const GONE_DB = 72
/** All of it is over once what is left is so far under what there was at its loudest, in dB. */
const OVER_DB = 70
/** One over this share of the rate is not rung. */
const HIGHEST = 0.46
const SIXTY_DB = Math.log(1000)
/** How much of a haze is the same on both sides, and how much is not: about twice as wide as a point. */
const MIDDLE = 0.78
const AROUND = 0.62

/** How many lines a spectrum has at a rate, and how many hertz lie from one to the next. */
export function linesOf(rate: number): { readonly count: number; readonly step: number } {
  const size = sizeAt(rate)
  return { count: size / 2, step: rate / size }
}

const sizeAt = (rate: number): number => 2 ** Math.round(Math.log2(SPECTRUM_SEC * rate))

/** The spectra of the left and of the right as they are summed up: the real and the imaginary half of each. */
type Sums = readonly [Float64Array, Float64Array, Float64Array, Float64Array]

/** Some of what rings, as it goes on from one spectrum to the next. */
interface Bank {
  /** Writes it into the spectrum around a frame, `turn` hops after the start, and says what power is left in it. */
  next(turn: number, sums: Sums): number
}

/**
 * A plate that is struck: a left and a right, until it is over, and no longer
 * than `span`. `haze` says of each line of a spectrum how what lies there
 * rings. `breathe` is awaited now and then.
 */
export async function plate(
  { tones, haze }: { readonly tones: readonly PlateTone[]; readonly haze: readonly PlateTone[] },
  strokes: readonly PlateStroke[],
  { rate, frames }: Span,
  chance: Chance,
  breathe: () => Promise<void>,
): Promise<Sides> {
  const size = sizeAt(rate)
  const hop = size / 4
  const [left, right] = [new Float32Array(frames), new Float32Array(frames)]
  const strongest = strokes.reduce(
    (most, one) => Math.max(most, mostOf(one.tones), mostOf(one.haze)),
    0,
  )
  const course = { size, hop, rate, floor: strongest * 10 ** (-GONE_DB / 20) }
  const banks = [toneBank(tones, strokes, course), hazeBank(haze, strokes, course, chance)]
  const fft = new Fft(size)
  const [re, im] = [new Float64Array(size), new Float64Array(size)]
  const sum = (): Float64Array => new Float64Array(size / 2 + 1)
  const sums: Sums = [sum(), sum(), sum(), sum()]
  const lastAt = strokes.reduce((latest, { at }) => Math.max(latest, at), 0)
  let most = 0
  // The first begins before the stroke, or what comes right after that would lie at the edge of all.
  let turn = -1
  for (; turn * hop - size / 2 < frames; turn += 1) {
    if (turn % 64 === 0) await breathe()
    for (const each of sums) each.fill(0)
    const power = banks.reduce((all, bank) => all + bank.next(turn, sums), 0)
    turned(sums, re, im)
    fft.inverse(re, im)
    const first = turn * hop - size / 2
    const from = Math.max(0, -first)
    const to = Math.min(size, frames - first)
    for (let i = from; i < to; i += 1) {
      left[first + i] += re[i]
      right[first + i] += im[i]
    }
    most = Math.max(most, power)
    if (turn * hop > lastAt * rate && power <= most * 10 ** (-OVER_DB / 10)) break
  }
  const end = Math.min(frames, turn * hop + size / 2)
  return [left.subarray(0, end), right.subarray(0, end)]
}

const mostOf = ({ now, later }: Pushed): number =>
  now.reduce((most, each, i) => Math.max(most, Math.abs(each) + Math.abs(later[i])), 0)

/** Both sides as one spectrum, the left of which comes out as what is real and the right as what is imaginary. */
function turned([lr, li, rr, ri]: Sums, re: Float64Array, im: Float64Array): void {
  const size = re.length
  re[0] = im[0] = re[size / 2] = im[size / 2] = 0
  for (let k = 1; k < size / 2; k += 1) {
    re[k] = lr[k] - ri[k]
    im[k] = li[k] + rr[k]
    re[size - k] = lr[k] + ri[k]
    im[size - k] = rr[k] - li[k]
  }
}

interface Course {
  readonly size: number
  readonly hop: number
  readonly rate: number
  readonly floor: number
}

const array = (count: number): Float64Array => new Float64Array(count)

function toneBank(
  tones: readonly PlateTone[],
  strokes: readonly PlateStroke[],
  { size, hop, rate, floor }: Course,
): Bank {
  const count = tones.length
  // What each is now, and what is still to come to it: how far, and how it is turned.
  const [x, y, u, v] = [array(count), array(count), array(count), array(count)]
  const [cos, sin, falls, waits] = [array(count), array(count), array(count), array(count)]
  const [l, r] = [array(count), array(count)]
  const first = new Int32Array(count)
  const width = 2 * LINES
  const shapes = array(count * width)
  tones.forEach(({ hz, ring, rise, side }, i) => {
    const turn = (2 * Math.PI * hz * hop) / rate
    cos[i] = Math.cos(turn)
    sin[i] = Math.sin(turn)
    falls[i] = fallOf(ring, hop / rate)
    waits[i] = waitOf(rise, hop / rate)
    ;[l[i], r[i]] = gains(side)
    // Where it lies among the lines of a spectrum, and what the window makes of it at each of them.
    const place = (hz * size) / rate
    first[i] = Math.ceil(place - LINES)
    for (let k = 0; k < width; k += 1) {
      shapes[i * width + k] = (size / 8) * windowAt(first[i] + k, place)
    }
  })
  /** Those that still ring, or will. */
  const alive = tones.flatMap(({ hz }, i) => (hz > 0 && hz < HIGHEST * rate ? [i] : []))
  const waiting = [...strokes].sort((a, b) => a.at - b.at)
  return {
    next(turn, [lr, li, rr, ri]) {
      const at = (turn * hop) / rate
      for (const { at: from, tones: pushed } of struckBy(waiting, at)) {
        for (const i of alive) {
          const { hz, ring } = tones[i]
          const angle = 2 * Math.PI * hz * (at - from) - Math.PI / 2
          const fallen = fallOf(ring, Math.max(0, at - from))
          const [c, s] = [Math.cos(angle) * fallen, Math.sin(angle) * fallen]
          x[i] += pushed.now[i] * c
          y[i] += pushed.now[i] * s
          u[i] += pushed.later[i] * c
          v[i] += pushed.later[i] * s
        }
      }
      let kept = 0
      let power = 0
      // Those that still ring move up in their row, to a place that has been read by then.
      for (const i of alive) {
        const a = x[i]
        const b = y[i]
        const al = a * l[i]
        const bl = b * l[i]
        const ar = a * r[i]
        const br = b * r[i]
        const own = i * width
        const from = first[i]
        for (let k = Math.max(0, 1 - from); k < width && from + k < size / 2; k += 1) {
          const share = shapes[own + k]
          lr[from + k] += al * share
          li[from + k] += bl * share
          rr[from + k] += ar * share
          ri[from + k] += br * share
        }
        // On to the next: it turns, it falls, and some of what was to come has come.
        const fall = turn < 0 ? 1 : falls[i]
        const wait = turn < 0 ? 1 : waits[i]
        const c = cos[i] * fall
        const s = sin[i] * fall
        const ut = u[i] * c - v[i] * s
        const vt = u[i] * s + v[i] * c
        x[i] = a * c - b * s + (1 - wait) * ut
        y[i] = a * s + b * c + (1 - wait) * vt
        u[i] = wait * ut
        v[i] = wait * vt
        const left = Math.abs(x[i]) + Math.abs(y[i]) + Math.abs(u[i]) + Math.abs(v[i])
        power += x[i] * x[i] + y[i] * y[i] + u[i] * u[i] + v[i] * v[i]
        if (left > floor || waiting.length > 0) alive[kept++] = i
      }
      alive.length = kept
      return power
    },
  }
}

function hazeBank(
  haze: readonly PlateTone[],
  strokes: readonly PlateStroke[],
  { size, hop, rate }: Course,
  chance: Chance,
): Bank {
  const count = Math.min(haze.length, size / 2)
  const [x, u] = [array(count), array(count)]
  const falls = haze.map(({ ring }) => fallOf(ring, hop / rate))
  const waits = haze.map(({ rise }) => waitOf(rise, hop / rate))
  const waiting = [...strokes].sort((a, b) => a.at - b.at)
  const draw = drawing(chance)
  const drawn = [array(count + 2), array(count + 2), array(count + 2), array(count + 2)]
  return {
    next(turn, sums) {
      const at = (turn * hop) / rate
      for (const { haze: pushed } of struckBy(waiting, at)) {
        for (let k = 0; k < count; k += 1) {
          x[k] = Math.hypot(x[k], pushed.now[k])
          u[k] = Math.hypot(u[k], pushed.later[k])
        }
      }
      let power = 0
      for (let k = 1; k < count; k += 1) {
        const strength = x[k] * size * Math.SQRT1_2
        power += x[k] * x[k] + u[k] * u[k]
        const mr = MIDDLE * strength * draw()
        const mi = MIDDLE * strength * draw()
        const sr = AROUND * strength * draw()
        const si = AROUND * strength * draw()
        drawn[0][k] = mr + sr
        drawn[1][k] = mi + si
        drawn[2][k] = mr - sr
        drawn[3][k] = mi - si
        const fall = turn < 0 ? 1 : falls[k]
        const wait = turn < 0 ? 1 : waits[k]
        const to = u[k] * fall
        x[k] = x[k] * fall + (1 - wait) * to
        u[k] = wait * to
      }
      // The same through a window: what each line has goes to the two beside it as well.
      drawn.forEach((from, n) => {
        const sum = sums[n]
        for (let k = 1; k < count; k += 1) {
          sum[k] += 0.5 * from[k] - 0.25 * (from[k - 1] + from[k + 1])
        }
      })
      return power
    },
  }
}

/** Takes the strokes from the row that have been struck by a second. The first is there before it, as if it had always been. */
function struckBy(waiting: PlateStroke[], at: number): PlateStroke[] {
  let count = 0
  while (count < waiting.length && waiting[count].at <= Math.max(0, at)) count += 1
  return waiting.splice(0, count)
}

const fallOf = (ring: number, seconds: number): number =>
  Math.exp((-SIXTY_DB * seconds) / Math.max(0.001, ring))

const waitOf = (rise: number, seconds: number): number => Math.exp(-seconds / Math.max(1e-4, rise))

/**
 * What a window that swells and ebbs makes of a tone at a line of the
 * spectrum, where the tone lies at `place` among them: 1 at the tone itself.
 * It stands in the middle of the spectrum, which turns every other line round.
 */
function windowAt(line: number, place: number): number {
  const off = line - place
  const near = off * (1 - off * off)
  if (Math.abs(near) > 1e-6) return -Math.sin(Math.PI * place) / (Math.PI * near)
  // At the tone, and one line to each side of it, that is nothing over nothing.
  return (line % 2 === 0 ? 1 : -1) * (Math.abs(off) < 0.5 ? 1 : 0.5)
}

/** Draws from -1 to 1 by the hundred thousand, from a seed. */
function drawing(chance: Chance): Chance {
  let state = Math.floor(chance() * 4294967295) + 1
  return () => {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    return state / 2147483648
  }
}
