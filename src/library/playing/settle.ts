// Every note looked at once more, as a whole.
//
// The way through the pitches goes by looks short enough to say when. Once it
// is known from when to when a note lasts, one look can be as long as the note,
// and tells a low note from the one a semitone beside it. It is also the place
// to ask whether a note is really there or only the one an octave over it: a
// note has partials of its own at one, three and five times its pitch, which
// the higher one leaves empty.

import { Fft } from '../../core/devices/native/cleanup/fft'
import { type Ground, HOP_SEC, sampleAt, topBetween } from './ground'
import { HIGHEST, hzOf, LOWEST, SHARES } from './pitches'

const LONGEST_SEC = 0.3
const SHORTEST_SEC = 0.06
/** What comes in with a hammer or a bow is left out of the look. */
const SKIP_SEC = 0.03
/** A note whose own partials are less than this beside those it shares with its octave is its octave. */
const OWN_LEAST = 0.37
const FINE_STEP = 0.1
/** How much of what sounded before a note is taken to be still there in it. */
const EARLIER = 0.3
/** With less than this left when that is taken off, nothing new can be told from it. */
const FRESH_LEAST = 0.3
/** A first partial under this much of the strongest is missing, and one of the others under this is not there. */
const FIRST_LEAST = 0.3
const OTHERS_LEAST = 0.2
/** A partial is looked for this far from where a pitch has it, in semitones. */
const BESIDE = 0.5

export interface Settled {
  /** MIDI note with its fraction. */
  readonly note: number
  /** How strong it is in the one look, 1 at best. */
  readonly strength: number
  /** How strong the strongest other pitch is, that is neither beside it nor an octave from it. */
  readonly other: number
}

export class Settle {
  private readonly size: number
  private readonly fft: Fft
  private readonly re: Float64Array
  private readonly im: Float64Array
  private readonly roots: Float32Array
  private readonly whole: Float32Array
  private readonly earlier: Float32Array

  constructor(private readonly ground: Ground) {
    this.size = 2 ** Math.ceil(Math.log2(1.6 * LONGEST_SEC * ground.rate))
    this.fft = new Fft(this.size)
    this.re = new Float64Array(this.size)
    this.im = new Float64Array(this.size)
    this.roots = new Float32Array(this.size / 2)
    this.whole = new Float32Array(this.size / 2)
    this.earlier = new Float32Array(this.size / 2)
  }

  /**
   * The pitch of what sounds from one moment to another. Where something
   * sounded before it, what that still gives is taken off: a room carries a
   * note on into the next one, and two notes together have a third under them
   * that nobody played.
   */
  over(from: number, to: number): Settled {
    const { roots, whole, earlier } = this
    const { round } = this.ground
    const length = this.look(from, to, whole)
    let all = 0
    let fresh = 0
    if (from > 2 || round) {
      this.look(from - 1 - Math.ceil(length / HOP_SEC), from - 1, earlier, length)
      for (let k = 1; k < whole.length; k += 1) {
        const left = Math.max(0, whole[k] - EARLIER * earlier[k])
        all += whole[k]
        fresh += left
        roots[k] = left
      }
    }
    const asNew = fresh > FRESH_LEAST * all
    let sum = 0
    for (let k = 1; k < whole.length; k += 1) {
      if (!asNew) roots[k] = whole[k]
      sum += roots[k]
    }
    const scale = 1 / Math.sqrt(sum + 1e-9)
    for (let k = 1; k < whole.length; k += 1) roots[k] = Math.sqrt(roots[k]) * scale
    const count = Math.round((HIGHEST - LOWEST + 1) / FINE_STEP)
    const strengths = new Float32Array(count)
    let best = 1
    for (let i = 0; i < count; i += 1) {
      strengths[i] = this.strength(hzOf(LOWEST - 0.5 + i * FINE_STEP))
      if (strengths[i] > strengths[best]) best = i
    }
    const noteAt = (i: number): number => LOWEST - 0.5 + i * FINE_STEP
    if (this.hollow(hzOf(noteAt(best)))) {
      let next = -1
      for (let i = 1; i < count - 1; i += 1) {
        const here = strengths[i]
        if (here < strengths[i - 1] || here < strengths[i + 1] || here < 0.5 * strengths[best])
          continue
        if (next >= 0 && here <= strengths[next]) continue
        if (!this.hollow(hzOf(noteAt(i)))) next = i
      }
      if (next >= 0) best = next
    }
    let note = noteAt(best)
    if (this.own(hzOf(note)) < OWN_LEAST && note + 12 < HIGHEST) {
      const from12 = best + Math.round(11.4 / FINE_STEP)
      const to12 = Math.min(count - 1, best + Math.round(12.6 / FINE_STEP))
      let over = from12
      for (let i = from12; i <= to12; i += 1) if (strengths[i] > strengths[over]) over = i
      best = over
      note = noteAt(over)
    }
    const strength = strengths[best]
    if (best > 0 && best < count - 1) {
      note += FINE_STEP * topBetween(strengths[best - 1], strength, strengths[best + 1])
    }
    note = this.byPartials(note)
    let other = 0
    for (let i = 0; i < count; i += 1) {
      const apart = Math.abs(noteAt(i) - note)
      if (apart < 1.5 || Math.abs(apart - 12) < 1 || Math.abs(apart - 24) < 1) continue
      if (strengths[i] > other) other = strengths[i]
    }
    return { note, strength, other }
  }

  /** The magnitudes of one look, as long as what lasts from one moment to the other; the seconds it took. */
  private look(from: number, to: number, into: Float32Array, as?: number): number {
    const { ground, re, im, size } = this
    const { samples, rate, round } = ground
    const n = samples.length
    const length = (to - from) * HOP_SEC
    const skip = as === undefined ? Math.min(SKIP_SEC, Math.max(0, length - SHORTEST_SEC)) : 0
    const seconds = as ?? Math.min(LONGEST_SEC, Math.max(SHORTEST_SEC, length - skip))
    const start = sampleAt(ground, from) + Math.round(skip * rate)
    const count = Math.min(size, Math.round(seconds * rate))
    re.fill(0)
    im.fill(0)
    for (let i = 0; i < count; i += 1) {
      const at = round ? (((start + i) % n) + n) % n : start + i
      const part = 0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / count)
      re[i] = (samples[at] ?? 0) * part
    }
    this.fft.forward(re, im)
    for (let k = 1; k < into.length; k += 1) into[k] = Math.hypot(re[k], im[k])
    return seconds
  }

  /**
   * A pitch as its partials have it: the loud ones count for the most, and the
   * high ones, which tell it finer. How strong a pitch is has a broad top low
   * down, and what is taken off for the note before it pushes that to one side.
   * Where the partials of the whole look are loudest stays where it is.
   */
  private byPartials(note: number): number {
    const { whole } = this
    const hz = hzOf(note)
    const perHz = this.size / this.ground.rate
    let sum = 0
    let all = 0
    for (let multiple = 1; multiple <= SHARES.length; multiple += 1) {
      const from = Math.ceil(multiple * hz * perHz * 2 ** (-BESIDE / 12))
      const to = Math.floor(multiple * hz * perHz * 2 ** (BESIDE / 12))
      if (to + 1 >= whole.length) break
      let top = from
      for (let k = from; k <= to; k += 1) if (whole[k] > whole[top]) top = k
      if (whole[top] < whole[top - 1] || whole[top] < whole[top + 1]) continue
      const at = top + topBetween(whole[top - 1], whole[top], whole[top + 1])
      const part = multiple * whole[top]
      sum += part * 12 * Math.log2(at / (multiple * hz * perHz))
      all += part
    }
    return all > 0 ? note + sum / all : note
  }

  private read(hz: number): number {
    const at = (hz * this.size) / this.ground.rate
    const low = Math.floor(at)
    if (low + 1 >= this.roots.length) return 0
    return this.roots[low] + (at - low) * (this.roots[low + 1] - this.roots[low])
  }

  private strength(hz: number): number {
    let sum = 0
    let squares = 0
    for (let multiple = 1; multiple <= SHARES.length; multiple += 1) {
      if (multiple * hz > 0.48 * this.ground.rate) break
      const each = SHARES[multiple - 1] / Math.sqrt(multiple)
      sum +=
        each *
        (this.read(multiple * hz) -
          0.5 * (this.read((multiple - 0.5) * hz) + this.read((multiple + 0.5) * hz)))
      squares += 1.5 * each * each
    }
    return squares > 0 ? sum / Math.sqrt(squares) : 0
  }

  /** How much stands out at one multiple of a pitch. */
  private partial(hz: number, multiple: number): number {
    if (multiple * hz > 0.48 * this.ground.rate) return 0
    let most = 0
    for (let off = -0.25; off < 0.26; off += 0.05) {
      most = Math.max(most, this.read(multiple * hz * 2 ** (off / 12)))
    }
    const between = this.read((multiple - 0.5) * hz) + this.read((multiple + 0.5) * hz)
    return Math.max(0, most - 0.5 * between)
  }

  /** A pitch's own partials beside those it shares with its octave. */
  private own(hz: number): number {
    const odd = this.partial(hz, 1) + this.partial(hz, 3) + this.partial(hz, 5)
    const even = this.partial(hz, 2) + this.partial(hz, 4) + this.partial(hz, 6)
    return odd / (even + 1e-6)
  }

  /**
   * Whether a pitch is only what two others have in common: a note whose first
   * partial is missing still has the ones over it, and a root under two notes
   * that ring together has but a few of them.
   */
  private hollow(hz: number): boolean {
    const partials = [1, 2, 3, 4, 5, 6].map((multiple) => this.partial(hz, multiple))
    const most = partials.reduce((a, b) => Math.max(a, b), 0)
    if (partials[0] > FIRST_LEAST * most) return false
    // The partials of a high note lie over what can be seen, and then all that can be are asked for.
    const seen = Math.floor((0.48 * this.ground.rate) / hz) - 1
    const there = partials.filter((value, i) => i > 0 && value > OTHERS_LEAST * most).length
    return there < Math.max(3, Math.min(4, seen))
  }
}
