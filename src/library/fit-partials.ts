// What a moment of a loop is made of: its partials, and how far each of them
// has to be turned to go on from where the moment before left it.
//
// A loop is read in overlapping pieces and laid with the pieces closer together
// or further apart than they were. Laid so, two pieces no longer agree on where
// in its wave each note is, and where they disagree they cancel. So every piece
// is split into its partials, and each partial is turned until it goes on from
// the piece before. One shift in time could do that for one note; a chord needs
// a turn for each partial.

import { Fft } from '../core/devices/native/cleanup/fft'
import { around } from './fit-round'

/** A partial stands above this many bins to each side of it. */
const BESIDE = 2

/** The channels of a piece as spectra, two in each: one as the real part and one as the imaginary. */
export interface Spectra {
  readonly re: readonly Float64Array[]
  readonly im: readonly Float64Array[]
}

/** The partials of a piece. */
export interface Partials {
  /** The bin each partial's stretch of the spectrum begins at, in order; the first is 0. */
  readonly begins: Int32Array
  /** The bin each partial is loudest at. */
  readonly peaks: Int32Array
}

/**
 * How far each partial of a piece has moved on since the piece before, for
 * every run of bins that belongs to one partial there and one here, in order: a
 * sum of products whose angle is the turn and whose size is how much it counts.
 */
export interface Moved {
  readonly re: Float64Array
  readonly im: Float64Array
}

/** The turn of each partial of a piece, as the cosine and the sine of its angle. */
export interface Turns {
  readonly cos: Float64Array
  readonly sin: Float64Array
}

/** What a piece is cut out with: a window in the middle of so many frames, which are a power of two. */
export interface Frame {
  readonly fft: Fft
  readonly window: Float64Array
}

/** A window of `length` frames in the middle of `size`. */
export function frameOf(size: number, length = size): Frame {
  const window = new Float64Array(size)
  const before = (size - length) / 2
  for (let i = 0; i < length; i += 1) {
    window[before + i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / length)
  }
  return { fft: new Fft(size), window }
}

/** What reads a loop in pieces. */
export function readerOf(audio: readonly Float32Array[], { fft, window }: Frame) {
  const frames = audio[0].length
  const size = window.length
  const parts = (): Float64Array[] =>
    Array.from({ length: Math.ceil(audio.length / 2) }, () => new Float64Array(size))
  return {
    fft,
    window,
    channels: audio.length,
    empty: (): Spectra => ({ re: parts(), im: parts() }),
    /** The piece about frame `at`. */
    read: (at: number, { re, im }: Spectra): void => {
      for (let pair = 0; pair < re.length; pair += 1) {
        const x = audio[2 * pair]
        const y = 2 * pair + 1 < audio.length ? audio[2 * pair + 1] : null
        let from = around(at - size / 2, frames)
        for (let i = 0; i < size; i += 1) {
          re[pair][i] = window[i] * x[from]
          im[pair][i] = y ? window[i] * y[from] : 0
          from = from + 1 === frames ? 0 : from + 1
        }
        fft.forward(re[pair], im[pair])
      }
    },
  }
}

/** The power of every bin of a piece, all channels together. */
export function powerOf({ re, im }: Spectra, power: Float64Array): void {
  const size = re[0].length
  power.fill(0)
  for (let pair = 0; pair < re.length; pair += 1) {
    const r = re[pair]
    const i = im[pair]
    for (let k = 0; k < power.length; k += 1) {
      const m = (size - k) & (size - 1)
      power[k] += r[k] * r[k] + i[k] * i[k] + r[m] * r[m] + i[m] * i[m]
    }
  }
}

/** Where the partials of a spectrum are, each with the bins about it up to the quietest one between two. */
export function partialsOf(power: Float64Array): Partials {
  const peaks: number[] = []
  const last = power.length - 1
  for (let k = 0; k <= last; k += 1) {
    let highest = power[k] > 0
    for (let d = 1; d <= BESIDE && highest; d += 1) {
      // Of two bins as loud, the first.
      if (k >= d && power[k - d] >= power[k]) highest = false
      if (k + d <= last && power[k + d] > power[k]) highest = false
    }
    if (highest) peaks.push(k)
  }
  if (peaks.length === 0) peaks.push(0)
  const begins = new Int32Array(peaks.length)
  for (let p = 1; p < peaks.length; p += 1) {
    let quietest = peaks[p - 1] + 1
    for (let k = quietest; k <= peaks[p]; k += 1) if (power[k] < power[quietest]) quietest = k
    begins[p] = quietest
  }
  return { begins, peaks: Int32Array.from(peaks) }
}

/** The partial, of those that begin at `begins`, that bin `bin` belongs to. */
export function partialAt(begins: Int32Array, bin: number): number {
  let low = 0
  let high = begins.length - 1
  while (low < high) {
    const middle = (low + high + 1) >> 1
    if (begins[middle] <= bin) low = middle
    else high = middle - 1
  }
  return low
}

/** Calls `each` for every run of bins that belongs to one partial of `before` and one of `now`. */
function eachRun(
  before: Int32Array,
  now: Int32Array,
  bins: number,
  each: (run: number, was: number, is: number, from: number, to: number) => void,
): void {
  let was = 0
  let is = 0
  let from = 0
  for (let run = 0; from < bins; run += 1) {
    const wasEnd = was + 1 < before.length ? before[was + 1] : bins
    const isEnd = is + 1 < now.length ? now[is + 1] : bins
    const to = Math.min(wasEnd, isEnd)
    each(run, was, is, from, to)
    if (wasEnd === to) was += 1
    if (isEnd === to) is += 1
    from = to
  }
}

/** How each partial of a piece has moved on from `last`, the piece before, to `ahead`. */
export function movedOn(last: Spectra, ahead: Spectra, before: Int32Array, now: Int32Array): Moved {
  const size = last.re[0].length
  const re = new Float64Array(before.length + now.length)
  const im = new Float64Array(before.length + now.length)
  eachRun(before, now, size / 2 + 1, (run, _was, _is, from, to) => {
    for (let pair = 0; pair < last.re.length; pair += 1) {
      const a = last.re[pair]
      const b = last.im[pair]
      const c = ahead.re[pair]
      const d = ahead.im[pair]
      for (let k = from; k < to; k += 1) {
        const m = (size - k) & (size - 1)
        re[run] += a[k] * c[k] + b[k] * d[k] + a[m] * c[m] + b[m] * d[m]
        im[run] += b[k] * c[k] - a[k] * d[k] - b[m] * c[m] + a[m] * d[m]
      }
    }
  })
  return { re, im }
}

/** The turns of a piece that is laid as it is. */
export const unturned = (count: number): Turns => ({
  cos: new Float64Array(count).fill(1),
  sin: new Float64Array(count),
})

/** The turns a piece takes to go on from the piece before it, whose turns are `turns`. */
export function goingOn(
  before: Partials,
  turns: Turns,
  piece: Partials & Moved,
  bins: number,
): Turns {
  const count = piece.begins.length
  const cos = new Float64Array(count)
  const sin = new Float64Array(count)
  eachRun(before.begins, piece.begins, bins, (run, was, is) => {
    cos[is] += piece.re[run] * turns.cos[was] - piece.im[run] * turns.sin[was]
    sin[is] += piece.re[run] * turns.sin[was] + piece.im[run] * turns.cos[was]
  })
  for (let p = 0; p < count; p += 1) {
    const size = Math.hypot(cos[p], sin[p])
    cos[p] = size > 0 ? cos[p] / size : 1
    sin[p] = size > 0 ? sin[p] / size : 0
  }
  return { cos, sin }
}

/** Turns each partial of a piece. */
export function turn({ re, im }: Spectra, begins: Int32Array, { cos, sin }: Turns): void {
  const size = re[0].length
  for (let pair = 0; pair < re.length; pair += 1) {
    const r = re[pair]
    const i = im[pair]
    for (let p = 0; p < begins.length; p += 1) {
      const c = cos[p]
      const s = sin[p]
      const to = p + 1 < begins.length ? begins[p + 1] : size / 2
      // The very lowest and highest bins have no angle to turn.
      for (let k = Math.max(1, begins[p]); k < to; k += 1) {
        const m = size - k
        const up = r[k] * c - i[k] * s
        i[k] = r[k] * s + i[k] * c
        r[k] = up
        const down = r[m] * c + i[m] * s
        i[m] = i[m] * c - r[m] * s
        r[m] = down
      }
    }
  }
}
