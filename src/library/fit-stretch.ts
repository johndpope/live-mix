// A sustained loop at another length and the same pitch.
//
// It is read in overlapping pieces and laid with the pieces closer together or
// further apart than they were. Laid so, two pieces no longer agree on where in
// its wave each note is, and where they disagree they cancel. So every piece is
// split into its partials, and each partial is turned until it goes on from
// where the piece before left it. One shift in time could do that for one note;
// a chord needs a turn for each partial.
//
// The loop goes round and so do the pieces: the last is followed by the first.
// A partial comes back to the first piece wherever it happens to, so it is
// turned a little further with every piece, never more than half a wave over
// the whole loop, and arrives where it set out.

import { Fft } from '../core/devices/native/cleanup/fft'
import { around, crossed } from './fit-round'

/** How long a piece is: a change of chord is smeared over no more than this. */
const PIECE_SECONDS = 0.17
/** How many pieces sound at once. */
const OVERLAP = 4
/** A partial stands above this many bins to each side of it. */
const BESIDE = 2
/** How many bins a partial is wide: two that are nearer in a piece are taken for one. */
const WIDE = 4
/** Up to here two notes taken for one are heard to be out of tune. */
const LOW_HZ = 250
/** A partial counts among a piece's notes when it is no more than 20 dB under the loudest. */
const NOTE = 0.01

/** The channels of a piece as spectra, two in each: one as the real part and one as the imaginary. */
interface Spectra {
  readonly re: readonly Float64Array[]
  readonly im: readonly Float64Array[]
}

/** The partials of a piece. */
interface Partials {
  /** The bin each partial's stretch of the spectrum begins at, in order; the first is 0. */
  readonly begins: Int32Array
  /** The bin each partial is loudest at. */
  readonly peaks: Int32Array
}

interface Piece extends Partials {
  /** The power of the piece as it was read. */
  readonly power: number
  /**
   * How far each partial has moved on since the piece before, for every run of
   * bins that belongs to one partial there and one here, in order: a sum of
   * products whose angle is the turn and whose size is how much it counts.
   */
  readonly re: Float64Array
  readonly im: Float64Array
}

/** The turn of each partial of a piece, as the cosine and the sine of its angle. */
interface Turns {
  readonly cos: Float64Array
  readonly sin: Float64Array
}

const wrapped = (angle: number): number => angle - 2 * Math.PI * Math.round(angle / (2 * Math.PI))

/** What reads a loop in pieces of `size` frames. */
function readerOf(audio: readonly Float32Array[], size: number) {
  const length = audio[0].length
  const fft = new Fft(size)
  const window = Float64Array.from(
    { length: size },
    (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size),
  )
  const parts = (): Float64Array[] =>
    Array.from({ length: Math.ceil(audio.length / 2) }, () => new Float64Array(size))
  return {
    fft,
    window,
    empty: (): Spectra => ({ re: parts(), im: parts() }),
    /** The piece about frame `at`. */
    read: (at: number, { re, im }: Spectra): void => {
      for (let pair = 0; pair < re.length; pair += 1) {
        const x = audio[2 * pair]
        const y = 2 * pair + 1 < audio.length ? audio[2 * pair + 1] : null
        let from = around(at - size / 2, length)
        for (let i = 0; i < size; i += 1) {
          re[pair][i] = window[i] * x[from]
          im[pair][i] = y ? window[i] * y[from] : 0
          from = from + 1 === length ? 0 : from + 1
        }
        fft.forward(re[pair], im[pair])
      }
    },
  }
}

/** The power of every bin of a piece, all channels together. */
function powerOf({ re, im }: Spectra, power: Float64Array): void {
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
function partialsOf(power: Float64Array): Partials {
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

/** Whether pieces of `size` frames take low notes of the loop for one that pieces twice as long tell apart. */
function runsTogether(audio: readonly Float32Array[], sampleRate: number, size: number): boolean {
  const length = audio[0].length
  const { empty, read } = readerOf(audio, 2 * size)
  const spectra = empty()
  const power = new Float64Array(size + 1)
  const count = Math.ceil(length / (2 * size))
  let together = 0
  for (let j = 0; j < count; j += 1) {
    read(Math.round((j * length) / count), spectra)
    powerOf(spectra, power)
    const least = NOTE * power.reduce((most, value) => Math.max(most, value), 0)
    const notes = partialsOf(power).peaks.filter((bin) => power[bin] > least)
    const low = (LOW_HZ * 2 * size) / sampleRate
    if (notes.some((bin, n) => n > 0 && bin < low && bin - notes[n - 1] < 2 * WIDE)) together += 1
  }
  return together > count / 2
}

/** The length of a piece: a power of two, short enough for the loop to hold two of them. */
function pieceSize(audio: readonly Float32Array[], sampleRate: number, frames: number): number {
  let size = 2 ** Math.round(Math.log2(PIECE_SECONDS * sampleRate))
  if (size <= frames / 4 && runsTogether(audio, sampleRate, size)) return 2 * size
  while (size > 16 && size > frames / 2) size /= 2
  return size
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
function movedOn(
  last: Spectra,
  ahead: Spectra,
  before: Int32Array,
  now: Int32Array,
): Pick<Piece, 're' | 'im'> {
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

/** The partial, of those that begin at `begins`, that bin `bin` belongs to. */
function partialAt(begins: Int32Array, bin: number): number {
  let low = 0
  let high = begins.length - 1
  while (low < high) {
    const middle = (low + high + 1) >> 1
    if (begins[middle] <= bin) low = middle
    else high = middle - 1
  }
  return low
}

/** The turns a piece takes to go on from the piece before it, whose turns are `turns`. */
function goingOn(before: Piece, turns: Turns, piece: Piece, bins: number): Turns {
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

/**
 * The turns of every piece: each partial goes on from the piece before, and
 * the last piece's go on into the first, which is not turned. The first piece
 * stands at both ends of `pieces`.
 */
function turnsRound(pieces: readonly Piece[], bins: number): Turns[] {
  const count = pieces.length - 1
  const first = pieces[0].begins.length
  const unturned: Turns = { cos: new Float64Array(first).fill(1), sin: new Float64Array(first) }
  // Once through as it comes, to see where each partial arrives.
  const free: Turns[] = [unturned]
  for (let j = 1; j <= count; j += 1) {
    free.push(goingOn(pieces[j - 1], free[j - 1], pieces[j], bins))
  }
  // How far off each partial of each piece will be when it comes round, read from the end.
  const off: Float64Array[] = []
  off[count] = free[count].sin.map((sin, p) => Math.atan2(sin, free[count].cos[p]))
  for (let j = count - 1; j > 0; j -= 1) {
    off[j] = Float64Array.from(
      pieces[j].peaks,
      (bin) => off[j + 1][partialAt(pieces[j + 1].begins, bin)],
    )
  }
  // And once more, each piece taking its part of what is left to make up.
  const turns: Turns[] = [unturned]
  for (let j = 1; j < count; j += 1) {
    const { cos, sin } = goingOn(pieces[j - 1], turns[j - 1], pieces[j], bins)
    for (let p = 0; p < cos.length; p += 1) {
      const angle = Math.atan2(sin[p], cos[p])
      const made = angle - Math.atan2(free[j].sin[p], free[j].cos[p])
      const turned = angle + wrapped(-off[j][p] - made) / (count - j + 1)
      cos[p] = Math.cos(turned)
      sin[p] = Math.sin(turned)
    }
    turns.push({ cos, sin })
  }
  return turns
}

/** Turns each partial of a piece. */
function turn({ re, im }: Spectra, begins: Int32Array, { cos, sin }: Turns): void {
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

/** A loop without hits at `frames` frames, at the pitch it has. */
export function stretchLoop(
  audio: readonly Float32Array[],
  sampleRate: number,
  frames: number,
): Float32Array[] {
  const length = audio[0].length
  const size = pieceSize(audio, sampleRate, Math.min(length, frames))
  const bins = size / 2 + 1
  const { fft, window, empty, read } = readerOf(audio, size)
  const count = Math.ceil((frames * OVERLAP) / size)
  const readAt = (j: number): number => Math.round((j * length) / count)
  const laidAt = (j: number): number => Math.round((j * frames) / count)

  // First what every piece is made of, and how far that has moved on since the one before.
  const pieces: Piece[] = []
  const ahead = empty()
  const power = new Float64Array(bins)
  let last = empty()
  let now = empty()
  for (let j = 0; j <= count; j += 1) {
    read(readAt(j), now)
    powerOf(now, power)
    const partials = partialsOf(power)
    // What lies as far before this piece as the last one is laid before it is the last one but
    // for a turn of each partial, and that turn is what joins the two.
    read(readAt(j) - (laidAt(j) - laidAt(j - 1)), ahead)
    const before = j > 0 ? pieces[j - 1].begins : partials.begins
    pieces.push({
      ...partials,
      ...movedOn(last, ahead, before, partials.begins),
      power: power.reduce((sum, value) => sum + value, 0),
    })
    ;[last, now] = [now, last]
  }

  // Then each is turned and laid.
  const out = audio.map(() => new Float64Array(frames))
  const weight = new Float64Array(frames)
  turnsRound(pieces, bins).forEach((turns, j) => {
    read(readAt(j), now)
    turn(now, pieces[j].begins, turns)
    let at = around(laidAt(j) - size / 2, frames)
    const from = at
    for (let i = 0; i < size; i += 1) {
      weight[at] += window[i] * window[i]
      at = at + 1 === frames ? 0 : at + 1
    }
    now.re.forEach((re, pair) => {
      const im = now.im[pair]
      fft.inverse(re, im)
      const x = out[2 * pair]
      const y = 2 * pair + 1 < out.length ? out[2 * pair + 1] : null
      at = from
      for (let i = 0; i < size; i += 1) {
        x[at] += window[i] * re[i]
        if (y) y[at] += window[i] * im[i]
        at = at + 1 === frames ? 0 : at + 1
      }
    })
  })
  for (const x of out) for (let i = 0; i < frames; i += 1) x[i] /= weight[i]

  // Two pieces of noise never quite agree, however they are turned, and what they make is softer.
  // So each place is brought to the power of the piece it was made from.
  const gains = pieces.map((piece, j) => {
    let made = 0
    let at = around(laidAt(j) - size / 2, frames)
    for (let i = 0; i < size; i += 1) {
      for (const x of out) made += (window[i] * x[at]) ** 2
      at = at + 1 === frames ? 0 : at + 1
    }
    return made > 0 ? Math.sqrt(piece.power / (made * size)) : 1
  })
  return out.map((x) => {
    const y = new Float32Array(frames)
    for (let j = 0; j < count; j += 1) {
      const from = laidAt(j)
      const to = laidAt(j + 1)
      for (let i = from; i < to; i += 1) {
        y[i] = x[i] * (gains[j] + crossed(i - from, to - from) * (gains[j + 1] - gains[j]))
      }
    }
    return y
  })
}
