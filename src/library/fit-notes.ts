// The notes of a loop that begin and make it no louder: a string that is stopped
// anew while it sounds, a bound note of a bass or a flute, the inner voice of a
// piano. No rise of level tells them, so they are heard by the tone that is new.
//
// Two things have to agree on that. What is new shows in narrow bands: it is there
// now and was not 50 ms ago, neither there nor right beside, nor louder and dying
// away. What only moves, as notes that beat, a cymbal or a room do, was there
// before. A filter that whistles is not told so: it makes one overtone after another
// louder. So where each of the tones was there before, the second way has to tell
// more surely. And a moment that tells tones apart is too long to tell where one begins.
//
// Where it begins is told by how well a sound foretells itself. For as long as the
// same strings sound, however they beat, every frame is a sum of the ones before it,
// and from the frame on at which another begins it is not. A tremble leaves what was
// foretold by little at a time. A slide is new at every moment, and so whatever is
// taken for a note has to hold its pitch.
//
// Right before the next stroke there is no room for a moment that holds nothing of
// it. A note that begins there, as a grace note does, is told by the second way
// alone, and has to stand out more.

import { frameOf } from './fit-partials'
import { around } from './fit-round'

/** A loop is listened to at about so many frames a second, for a note has its strongest tones below 2 kHz. */
const LOW_RATE = 4000
/** What is above this part of the half of that is taken away before, by a filter that reaches over so many of its frames, a multiple of 4. */
const PASSES = 0.85
const REACHES = 4
/** A moment is so many of those frames, which tells two tones apart that are 30 Hz from one another. */
const SIZE = 256
/** And comes so long after the one before. All that is counted in steps below is counted in these. */
const STEP_SECONDS = 0.005
/** A tone hides what is new beside it, and for as long as it takes to die away by so much in a step: 30 dB in a second. */
const DIES = 10 ** -0.015
/** After so many steps, four seconds, nothing is left of it: 120 dB. */
const LASTS = 800
/** What is new is louder by so much than what was there, 5 dB, for two notes that beat come up by less in 50 ms. */
const OVER = 3
/** A note is told by the moments so many steps before it begins and after. */
const ASIDE = 5
/** What is new is still there so many steps later, or no less than half of it. So a short note is told by a moment in which it has only begun. */
const STAYS = 4
/** So much of a moment is new where a note begins, 24 dB under all of it: a softer one is not told from what trembles. */
const NEW = 1 / 250
/** For that a moment counts as no softer than 12 dB under the loudest, or a note would begin in what is all but silent. */
const SOFT = 1 / 16
/** No other moment so near is as new. And on both sides, so near and so far away, there is one that is less so by 6 dB: a slide is new all the time. */
const NEAR = 8
const [BESIDE, FAR] = [6, 12]
const LESS = 1 / 4
/** What is new holds its pitch where one of its so many strongest tones moves by less than so many cents in 20 ms. One that slides by an octave in a second moves by 24. */
const STRONGEST = 4
const HOLDS_CENTS = 2
/** One of those is no tone that was there before, or is louder by so much, 16 dB, or the note has to begin firmly. */
const LOUDER = 40
/** A frame is foretold from so many before it, enough for the tones of a chord. */
const ORDER = 48
/** How to do that is learnt from so long a time, which begins 14 ms or more after the stroke: nothing is learnt from its knock. */
const LEARNT_SECONDS = 0.08
/** A note begins where what was not foretold rises most, both in the shorter of these times and in the longer. */
const [SHORT_SECONDS, LONG_SECONDS] = [0.004, 0.012]
/** In the longer it rises by so much, 6 dB: what trembles or rings in a room rises by less. A firm one rises by 15 dB. */
const RISES = 4
const FIRM_RISES = 32
/** And then it goes on, and grows by no more than so much, 3.5 dB, or than what it rose by over the least: what slides keeps growing. */
const GROWS = 10 ** 0.35
/** Of what sounded before no less than so much is left, 13 dB: more is gone where a note is let go, which is not foretold either. */
const LEFT = 0.05
/** The place is looked for so long before the middle of the moment that is most new, and so long after it. */
const [BACK_SECONDS, ON_SECONDS] = [0.018, 0.02]
/** A note is taken from so long before the place where it was heard, for a joint inside its beginning is worse than one before it. */
const EARLY_SECONDS = 0.003
/**
 * It begins no sooner than this after the stroke before it, the first 60 ms of which are copied
 * as they are, with room for a joint after them where a loop is made shorter by a quarter.
 */
const AFTER_SECONDS = 0.11
/** And no nearer than this to another such note. */
const APART_SECONDS = 0.06
/** It begins no later than this before the next stroke, which may be heard so early. The last of that is not listened to. */
const BEFORE_SECONDS = 0.015
const CLEAR_SECONDS = 0.003
/** A moment holds nothing of the next stroke where it ends so long before it. */
const LEAD_SECONDS = 0.008
/** One that no moment has room for begins so long before the next stroke at most. */
const LATE_SECONDS = 0.09
/** There what was not foretold rises by more, 18 dB, is so much of all there is, 14 dB under it, and half of all is still there at the end. */
const LATE = { rises: 64, isNew: 0.04, left: 0.5 }

/** A loop as one channel at a rate `by` times as low. */
function lowered(audio: readonly Float32Array[], by: number): Float32Array {
  const length = audio[0].length
  const reach = REACHES * by
  const taps = Float64Array.from({ length: reach + 1 }, (_, i) => {
    const t = (Math.PI * (i - reach)) / by
    const wave = t === 0 ? PASSES : (PASSES * Math.sin(PASSES * t)) / (PASSES * t)
    return (wave * (0.5 + 0.5 * Math.cos((Math.PI * (i - reach)) / (reach + 1)))) / by
  })
  // With as much of its end before it and of its start after it as the filter reaches over.
  const all = new Float32Array(length + 2 * reach)
  all.set(audio[0], reach)
  for (const x of audio.slice(1)) for (let i = 0; i < length; i += 1) all[reach + i] += x[i]
  for (let i = 0; i < reach; i += 1) {
    all[i] = all[length + i]
    all[length + reach + i] = all[reach + i]
  }
  const out = new Float32Array(Math.floor(length / by))
  for (let k = 0; k < out.length; k += 1) {
    const from = k * by
    const to = from + 2 * reach
    // Four sums at once, for a processor waits for one of them before it goes on with it.
    let [a, b, c, d] = [taps[reach] * all[from + reach], 0, 0, 0]
    for (let i = 0; i < reach; i += 4) {
      a += taps[i] * (all[from + i] + all[to - i])
      b += taps[i + 1] * (all[from + i + 1] + all[to - i - 1])
      c += taps[i + 2] * (all[from + i + 2] + all[to - i - 2])
      d += taps[i + 3] * (all[from + i + 3] + all[to - i - 3])
    }
    out[k] = a + b + c + d
  }
  return out
}

/** What tells how much of each moment of a loop is new. The moments are `step` frames apart, and go round as it does. */
function momentsOf(x: Float32Array, step: number) {
  const count = Math.floor(x.length / step)
  const bins = SIZE / 2
  const { fft, window } = frameOf(SIZE)
  const [re, im] = [new Float64Array(SIZE), new Float64Array(SIZE)]
  // One more than all their bands, so that every band has one above it: nothing is in the first of a moment.
  const power = new Float32Array(count * bins + 1)
  const total = new Float64Array(count)
  const read = (into: Float64Array, moment: number): void => {
    let at = around(moment * step - bins, x.length)
    for (let i = 0; i < SIZE; i += 1) {
      into[i] = window[i] * x[at]
      at = at + 1 === x.length ? 0 : at + 1
    }
  }
  // Two at a time, one as the real part and one as the imaginary.
  for (let t = 0; t < count; t += 2) {
    const other = (t + 1) % count
    read(re, t)
    read(im, other)
    fft.forward(re, im)
    total[t] = total[other] = 0
    for (let k = 1; k < bins; k += 1) {
      const m = SIZE - k
      const one = (re[k] + re[m]) ** 2 + (im[k] - im[m]) ** 2
      const two = (im[k] + im[m]) ** 2 + (re[m] - re[k]) ** 2
      power[t * bins + k] = one
      power[other * bins + k] = two
      total[t] += one
      total[other] += two
    }
  }
  const loudest = total.reduce((most, is) => Math.max(most, is), 0)

  // What was there up to each moment, in each band and the two beside it. The end of the loop comes before its start.
  const was = new Float32Array(count * bins)
  const there = new Float32Array(bins)
  for (let t = -Math.min(count, LASTS); t < count; t += 1) {
    const row = around(t, count) * bins
    let [below, here] = [0, power[row + 1]]
    for (let k = 1; k < bins; k += 1) {
      const above = power[row + k + 1]
      let most = there[k] * DIES
      if (here > most) most = here
      if (below > most) most = below
      if (above > most) most = above
      there[k] = most
      below = here
      here = above
    }
    if (t >= 0) was.set(there, row)
  }

  const rowOf = (moment: number): number => around(moment, count) * bins
  /** How much of band `k` is new at one moment since another, and still there at a third. */
  const newIn = (k: number, since: number, now: number, later: number): number =>
    Math.min(power[now + k], 2 * power[later + k]) - OVER * was[since + k]
  /** How high the tone near band `k` of a moment is, in bands. */
  const pitchNear = (k: number, row: number): number => {
    let top = k
    for (let i = Math.max(2, k - 2); i <= Math.min(bins - 2, k + 2); i += 1) {
      if (power[row + i] > power[row + top]) top = i
    }
    const [low, here, high] = [-1, 0, 1].map((i) => Math.log(power[row + top + i] + 1e-20))
    return top + (0.5 * (low - high)) / Math.min(low - 2 * here + high, -1e-9)
  }

  return {
    /** How much of moment `now` is new since moment `since` and is still there `later`, as a part of all there is. */
    newAt: (since: number, now: number, later: number): number => {
      const [a, b, c] = [since, now, later].map(rowOf)
      let sum = 0
      for (let k = 1; k < bins; k += 1) sum += Math.max(0, newIn(k, a, b, c))
      return sum / Math.max(total[around(now, count)], SOFT * loudest, 1e-20)
    },
    /**
     * By how much what is not foretold has to rise for that to be a note, or null where it does
     * not hold its pitch up to moment `later`.
     */
    risesFor: (since: number, now: number, later: number): number | null => {
      const [a, b, c, d] = [since, now, later, later - STAYS].map(rowOf)
      const tones: { readonly k: number; readonly is: number }[] = []
      for (let k = 2; k < bins - 2; k += 1) {
        const isTop = power[b + k] >= power[b + k - 1] && power[b + k] > power[b + k + 1]
        const is = isTop ? newIn(k, a, b, c) : 0
        if (is > 0) tones.push({ k, is })
      }
      const held = tones
        .sort((one, other) => other.is - one.is)
        .slice(0, STRONGEST)
        .filter(({ k }) => {
          const cents = 1200 * Math.log2(pitchNear(k, c) / pitchNear(k, d))
          return Math.abs(cents) < HOLDS_CENTS
        })
      if (held.length === 0) return null
      const wasThere = ({ k }: { readonly k: number }): boolean => {
        const was = power[a + k]
        const isTop = was >= power[a + k - 1] && was > power[a + k + 1]
        return isTop && power[b + k] < LOUDER * was
      }
      return held.every(wasThere) ? FIRM_RISES : RISES
    },
  }
}

/**
 * What of the `many` frames of `x` from frame `to` on is not foretold by those
 * before them. It is learnt from the `long` frames before `to` as a linear
 * prediction: each frame is a sum of the ones before it, and of the ones after
 * it backwards, with the weights that leave the least of those frames over.
 */
function unforetold(x: Float32Array, to: number, long: number, many: number): Float64Array {
  const order = Math.min(ORDER, long >> 1)
  const ahead = Float64Array.from({ length: long }, (_, i) => x[around(to - long + i, x.length)])
  const back = ahead.slice()
  // A hair of noise under it, or a pure tone would be foretold so well that any change stands out.
  const hair = 2e-5 * ahead.reduce((sum, v) => sum + v * v, 0) + 1e-30
  let [weights, next] = [new Float64Array(order + 1), new Float64Array(order + 1)]
  weights[0] = 1
  let [both, each] = [0, hair]
  for (let i = 1; i < long; i += 1) {
    both += ahead[i] * back[i - 1]
    each += ahead[i] ** 2 + back[i - 1] ** 2
  }
  for (let m = 1; m <= order; m += 1) {
    const by = (-2 * both) / each
    for (let i = 0; i <= m; i += 1) next[i] = weights[i] + by * weights[m - i]
    ;[weights, next] = [next, weights]
    // What this order leaves over of each frame, and in the same go how much of that the next one takes away.
    both = 0
    each = hair
    let [other, left] = [back[m - 1], 0]
    for (let i = m; i < long; i += 1) {
      const one = ahead[i]
      const now = one + by * other
      if (i > m) {
        both += now * left
        each += now * now + left * left
      }
      left = other + by * one
      other = back[i]
      ahead[i] = now
      back[i] = left
    }
  }
  const its = Float64Array.from({ length: many + order }, (_, i) => {
    return x[around(to - order + i, x.length)]
  })
  const out = new Float64Array(many)
  for (let i = 0; i < many; i += 1) {
    let sum = 0
    for (let j = 0; j <= order; j += 1) sum += weights[j] * its[order + i - j]
    out[i] = sum
  }
  return out
}

/** What tells where in `x` a note begins, all in frames of it. */
function beginner(x: Float32Array, rate: number) {
  const [short, long, learnt, clear] = [
    SHORT_SECONDS,
    LONG_SECONDS,
    LEARNT_SECONDS,
    CLEAR_SECONDS,
  ].map((seconds) => Math.round(seconds * rate))
  const powerOf = (from: number, to: number): number => {
    let sum = 1e-12
    for (let i = from; i < to; i += 1) sum += x[around(i, x.length)] ** 2
    return sum / (to - from)
  }

  /**
   * The frame from `from` to `to` at which a note begins before the stroke at `next`, or -1 where
   * none does. What is not foretold rises there by `enough` or more. One `isLate` that no moment
   * had room for.
   */
  return (from: number, to: number, next: number, enough: number, isLate: boolean): number => {
    if (to <= from) return -1
    const told = from - long - short
    const end = Math.min(to + 2 * long, next - clear)
    const sums = new Float64Array(end - told + 1)
    unforetold(x, told, learnt, end - told).forEach((v, i) => {
      sums[i + 1] = sums[i] + v * v
    })
    const sum = (one: number, other: number): number => sums[other - told] - sums[one - told]
    const rise = (at: number, by: number): number => sum(at, at + by) / (sum(at - by, at) + 1e-12)
    let at = -1
    let most = 0
    for (let i = from; i <= to; i += 1) {
      const is = rise(i, short) * rise(i, long)
      if (is > most) [most, at] = [is, i]
    }
    // What rises up to where the next stroke is too near for a note is how that one begins.
    if (at < 0 || (at > to - short && end === next - clear)) return -1

    const [isNew, over] = [sum(at, at + long), Math.min(end, at + 2 * long)]
    const rest = over - at - long
    const grows = rest < short ? 0 : (sum(at + long, over) * long) / (rest * isNew)
    const rises = rise(at, long)
    if (rises < enough || grows > Math.max(GROWS, rises / RISES)) return -1
    const before = powerOf(at - long, at)
    if (powerOf(at + (long >> 1), over) < LEFT * before) return -1
    const isThere =
      isNew > LATE.isNew * long * powerOf(at, at + long) &&
      powerOf(end - (long >> 1), end) > LATE.left * before
    return isLate && !isThere ? -1 : at
  }
}

/**
 * The frames of a loop, begun at the first of its strokes at `starts`, at which
 * a note begins that makes it no louder.
 */
export function newNotes(
  audio: readonly Float32Array[],
  sampleRate: number,
  starts: readonly number[],
): number[] {
  const by = Math.max(1, Math.round(sampleRate / LOW_RATE))
  const rate = sampleRate / by
  const gaps = starts.map((start, k) => {
    const [from, next] = [start / by, (starts[k + 1] ?? audio[0].length) / by]
    const first = Math.ceil(from + AFTER_SECONDS * rate)
    return { next, first, last: Math.floor(next - BEFORE_SECONDS * rate) }
  })
  if (gaps.every(({ first, last }) => last <= first)) return []

  const x = lowered(audio, by)
  const step = Math.round(STEP_SECONDS * rate)
  const { newAt, risesFor } = momentsOf(x, step)
  const beginning = beginner(x, rate)
  return gaps.flatMap(({ next, first, last }) => {
    if (last <= first) return []
    // The last moment that holds nothing of the next stroke.
    const end = Math.floor((next - LEAD_SECONDS * rate - SIZE / 2) / step)
    const begin = Math.max(0, Math.ceil((first - BACK_SECONDS * rate) / step) - FAR)
    const its = Float64Array.from({ length: Math.max(0, end - ASIDE - begin + 1) }, (_, i) => {
      const at = begin + i
      return newAt(at - ASIDE, at + ASIDE, Math.min(end, at + ASIDE + STAYS))
    })
    const isNewAt = (at: number): number => its[at - begin] ?? 0
    /** Whether there is a moment so far to one side of another that is less new than `is`. */
    const falls = (at: number, side: number, is: number): boolean => {
      for (let i = BESIDE; i <= FAR; i += 1) if (isNewAt(at + side * i) < LESS * is) return true
      return false
    }
    const found: { readonly at: number; readonly is: number }[] = []
    const take = (is: number, one: number, other: number, enough: number, isLate = false): void => {
      const [low, high] = [Math.max(first, Math.round(one)), Math.min(last, Math.round(other))]
      const at = beginning(low, high, Math.floor(next), enough, isLate)
      if (at >= 0) found.push({ at, is })
    }
    const [back, on] = [BACK_SECONDS * rate, ON_SECONDS * rate]
    for (let at = Math.ceil((first - back) / step); at <= (last + on) / step; at += 1) {
      const is = isNewAt(at)
      if (is < NEW || !falls(at, -1, is) || !falls(at, 1, is)) continue
      let isTop = true
      for (let i = 1; i <= NEAR; i += 1) {
        if (isNewAt(at - i) >= is || isNewAt(at + i) > is) isTop = false
      }
      if (!isTop) continue
      const enough = risesFor(at - ASIDE, at + ASIDE, Math.min(end, at + ASIDE + STAYS))
      if (enough !== null) take(is, at * step - back, at * step + on, enough)
    }
    const late = next - LATE_SECONDS * rate
    if (!found.some(({ at }) => at > late)) {
      take(newAt(end - 2 * ASIDE, end, end), late, last, LATE.rises, true)
    }
    // Where two are too near one another the one counts of which there is more.
    const near = APART_SECONDS * rate
    const kept: number[] = []
    for (const { at } of found.sort((one, other) => other.is - one.is)) {
      if (!kept.some((other) => Math.abs(other - at) < near)) kept.push(at)
    }
    return kept
      .sort((one, other) => one - other)
      .map((at) => Math.round((at - EARLY_SECONDS * rate) * by))
  })
}
