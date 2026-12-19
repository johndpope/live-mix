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

import {
  frameOf,
  goingOn,
  type Moved,
  movedOn,
  partialAt,
  type Partials,
  partialsOf,
  powerOf,
  readerOf,
  turn,
  type Turns,
  unturned,
} from './fit-partials'
import { around, crossed } from './fit-round'

/** How long a piece is: a change of chord is smeared over no more than this. */
const PIECE_SECONDS = 0.17
/** How many pieces sound at once. */
const OVERLAP = 4
/** How many bins a partial is wide: two that are nearer in a piece are taken for one. */
const WIDE = 4
/** Up to here two notes taken for one are heard to be out of tune. */
const LOW_HZ = 250
/** A partial counts among a piece's notes when it is no more than 20 dB under the loudest. */
const NOTE = 0.01

interface Piece extends Partials, Moved {
  /** The power of the piece as it was read. */
  readonly power: number
}

const wrapped = (angle: number): number => angle - 2 * Math.PI * Math.round(angle / (2 * Math.PI))

/** Whether pieces of `size` frames take low notes of the loop for one that pieces twice as long tell apart. */
function runsTogether(audio: readonly Float32Array[], sampleRate: number, size: number): boolean {
  const length = audio[0].length
  const { empty, read } = readerOf(audio, frameOf(2 * size))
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

/**
 * The turns of every piece: each partial goes on from the piece before, and
 * the last piece's go on into the first, which is not turned. The first piece
 * stands at both ends of `pieces`.
 */
function turnsRound(pieces: readonly Piece[], bins: number): Turns[] {
  const count = pieces.length - 1
  const first = unturned(pieces[0].begins.length)
  // Once through as it comes, to see where each partial arrives.
  const free: Turns[] = [first]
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
  const turns: Turns[] = [first]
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

/** A loop without hits at `frames` frames, at the pitch it has. */
export function stretchLoop(
  audio: readonly Float32Array[],
  sampleRate: number,
  frames: number,
): Float32Array[] {
  const length = audio[0].length
  const size = pieceSize(audio, sampleRate, Math.min(length, frames))
  const bins = size / 2 + 1
  const { fft, window, empty, read } = readerOf(audio, frameOf(size))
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
