// A loop with hits at another length. Each hit is moved and none is changed: it
// is copied frame for frame, and what follows it goes on so as far as it can, for
// a drum falls and a string dies away as fast in every tempo. How what is too much
// is left out, and what is missing put in, is told in fit-ring.ts. The last moment
// always runs into the next hit as it did in the file, so a hit's start is never
// faded and what led up to it still does.
//
// A soft hit that nobody marked is one too where it shows, or it would come too
// early or too late. So is a note that makes the loop no louder, where its tone is
// new (fit-notes.ts). One that leads up to the next hit, as a grace note does,
// stays as long before that as it was.
//
// A jump between two places where the waves lie alike mends a loop whose file does
// not go round, cut just anywhere or eased in and out at its ends. A hit that begins
// right there stays as it is, and what rings on gives way to it.

import { alikeness, bestOf, evened, REACH_SECONDS } from './fit-lay'
import { newNotes } from './fit-notes'
import { ringer } from './fit-ring'
import { around, crossed } from './fit-round'

/** What is copied of a hit in any case, or half the way to the next one where that is less. */
const KEPT_SECONDS = 0.06
/** A crossfade from one piece to the next: a whole wave of 50 Hz. */
const FADE_SECONDS = 0.02
/** How far an onset may be after the start of its hit, and before it: it is more often heard late. */
const LATE_SECONDS = 0.02
const EARLY_SECONDS = 0.012
/**
 * How much of the sound is compared on each side of where a hit may begin. The
 * shortest places it, and the longest, a whole wave of a low note, keeps every
 * edge of such a wave from being taken for a hit.
 */
const SIDES_SECONDS = [0.003, 0.01, 0.03]
/** A hit has begun when it is this much under what it comes to, as a power: 50 dB. */
const BEGUN = 1e-5
/** A hit stands out where the sound moves this much more in the longest side after it than before: 4.5 dB. */
const STRUCK = 2.8
/**
 * And it is taken from a hair before, for what of it is too soft to tell. Whoever
 * puts the hit itself in its place adds this again.
 */
export const BEFORE_SECONDS = 0.0005
/** A hit this near the loop's join begins at it: there is no room between the two to mend anything in. */
const NEAR_SECONDS = 0.005
/** A file that was eased in and out is whole again this far from its ends. */
const EASED_SECONDS = 0.01

/** A hit of a loop. */
export interface Hit {
  /** The frame it begins at. */
  readonly at: number
  /** Whether it stands out. A held sound cut out of a longer one has an onset at its start and no hit. */
  readonly struck: boolean
}

/**
 * What tells where a hit begins that is heard at so many seconds, and how much
 * of a rise it is: there is most after it there for what there is before it.
 */
function beginner(audio: readonly Float32Array[], sampleRate: number) {
  const length = audio[0].length
  const late = Math.round(LATE_SECONDS * sampleRate)
  const looked = late + Math.round(EARLY_SECONDS * sampleRate)
  const sides = SIDES_SECONDS.map((seconds) => Math.round(seconds * sampleRate))
  const widest = Math.max(...sides)
  // How much the sound has moved from frame to frame, added up from the first one looked at.
  // Movement and not level, so a low note that rings under a hit does not hide it.
  const moved = new Float64Array(looked + 2 * widest + 1)
  return (seconds: number): { at: number; rise: number } => {
    const from = Math.round(seconds * sampleRate) - late - widest
    for (let i = 0; i + 1 < moved.length; i += 1) {
      const at = around(from + i, length)
      let power = 0
      // The step from the loop's end to its start is the file's and not the sound's.
      for (const x of audio) if (at > 0) power += (x[at] - x[at - 1]) ** 2
      moved[i + 1] = moved[i] + power
    }
    const floors = sides.map((side) => {
      let most = 0
      for (let i = widest; i <= widest + looked; i += 1) {
        most = Math.max(most, moved[i + side] - moved[i])
      }
      return BEGUN * most
    })
    const rise = (i: number, s: number): number =>
      (moved[i + sides[s]] - moved[i]) / (moved[i] - moved[i - sides[s]] + floors[s])
    let best = widest + late
    let most = 0
    for (let i = widest; i <= widest + looked; i += 1) {
      let is = 1
      for (let s = 0; s < sides.length; s += 1) is *= rise(i, s)
      // One that is over within the shortest side has as much after it from a little before it on.
      if (is >= most) [most, best] = [is, i]
    }
    return {
      at: around(from + best - Math.round(BEFORE_SECONDS * sampleRate), length),
      rise: rise(best, sides.length - 1),
    }
  }
}

/**
 * The hits of a loop, in order: an onset says where a hit is to about 10 ms,
 * and the hit begins where there is most after it for what there is before it.
 * The loop goes round, so a hit may begin before its first frame.
 */
export function findHits(
  audio: readonly Float32Array[],
  sampleRate: number,
  onsetsSec: readonly number[],
): Hit[] {
  const length = audio[0].length
  const beginning = beginner(audio, sampleRate)
  const found = onsetsSec.map((seconds): Hit => {
    const { at, rise } = beginning(seconds)
    return { at, struck: rise > STRUCK || seconds > EARLY_SECONDS }
  })
  // Whoever heard the onsets heard the file from its start, and where the last hits still ring
  // there the first one is easily missed. Gone round it shows, as a rise that no hit heard makes.
  const first = beginning(0)
  const late = Math.round(LATE_SECONDS * sampleRate)
  const near = 2 * late + Math.round((EARLY_SECONDS + Math.max(...SIDES_SECONDS)) * sampleRate)
  const heard = found.some(({ at }) => around(at + late, length) <= near - late)
  if (!heard && first.rise > STRUCK) found.push({ at: first.at, struck: true })
  return found.sort((a, b) => a.at - b.at)
}

/**
 * A stroke that nobody marked and that comes so shortly before the next one leads up to it, as a grace note does. It
 * stays as long before that as it was, for of the last moment before a stroke something is put in or left out.
 */
const LEADS_UP_SECONDS = 0.07
/** What tells a stroke that nobody marked is looked at in steps of 1 ms, and all that follows is counted in them. */
const STEPS_A_SECOND = 1000
/** Such a stroke is so long after the one before at least. */
const UNMARKED_AFTER = 60
/** It is told by what comes before the next one, which may be heard so long before the place where it was found. */
const UNMARKED_BEFORE = 14
/** One that is a click shows where there is this much more of the highs in 10 ms and in 30 ms after it than before: 8 dB and 6 dB. */
const CLICKS = { short: { steps: 10, rises: 6 }, long: { steps: 30, rises: 4 } }
/** And no less than 40 dB under the loudest 30 ms of the loop: notes that beat rise as fast, and have few highs. */
const CLICKS_LEAST = 1e-4
/** Where nothing in a loop has highs, a step in it is no stroke that is 70 dB under the loudest 30 ms of all there is. */
const HEARD_LEAST = 1e-7
/**
 * One that is low and soft has no highs. It shows where there is this much more of all in 25 ms, a wave of 40 Hz, than
 * in any 25 ms of the 75 before: 6 dB. Two notes that beat fall as fast before that as they rise after it. And it comes
 * so long after the stroke before it: what is blown or bowed comes up slowly, most of it later than it was heard to begin.
 */
const THUDS = { steps: 25, back: 50, rises: 4, after: 120 }

/** The power of a loop in steps of so many frames, added up from its first: of its highs, for a third difference leaves little else, and of all of it. */
function powers(audio: readonly Float32Array[], step: number) {
  const many = Math.floor(audio[0].length / step)
  const [highs, all] = [new Float64Array(many + 1), new Float64Array(many + 1)]
  for (let k = 0; k < many; k += 1) {
    let [high, whole] = [0, 0]
    for (const x of audio) {
      for (let i = k * step; i < (k + 1) * step; i += 1) {
        whole += x[i] ** 2
        if (i > 2) high += (x[i] - 3 * x[i - 1] + 3 * x[i - 2] - x[i - 3]) ** 2
      }
    }
    highs[k + 1] = highs[k] + high
    all[k + 1] = all[k] + whole
  }
  return { highs, all }
}

/**
 * The frames of a loop, begun at the first of its strokes at `starts`, at which
 * a stroke begins that nobody marked, as with a soft one soon after a loud one.
 */
export function unmarked(
  audio: readonly Float32Array[],
  sampleRate: number,
  starts: readonly number[],
): number[] {
  const step = Math.round(sampleRate / STEPS_A_SECOND)
  const { highs, all } = powers(audio, step)
  const sum = (of: Float64Array, from: number, to: number): number => of[to] - of[Math.max(0, from)]
  const { short, long } = CLICKS
  const loudest = (of: Float64Array): number => {
    let most = 0
    for (let to = long.steps; to < of.length; to += 1)
      most = Math.max(most, sum(of, to - long.steps, to))
    return most
  }
  const [mostHighs, most] = [highs, all].map(loudest)
  const rise = (of: Float64Array, at: number, steps: number): number =>
    sum(of, at, at + steps) / (sum(of, at - steps, at) + 1e-12)
  /** How much of a click begins at step `at`, up to step `last`, and nought where none does. */
  const clicks = (at: number, last: number): number => {
    const steps = Math.min(long.steps, last - at)
    if (steps < short.steps) return 0
    const is = sum(highs, at, at + steps)
    if (is < CLICKS_LEAST * mostHighs || is < HEARD_LEAST * most) return 0
    const [one, other] = [rise(highs, at, short.steps), rise(highs, at, steps)]
    return one >= short.rises && other >= long.rises ? one * other : 0
  }
  const thuds = (at: number, last: number): number => {
    const { steps, back, rises } = THUDS
    const is = at + steps > last ? 0 : sum(all, at, at + steps)
    if (is < CLICKS_LEAST * most) return 0
    let before = 1e-12
    for (let to = at - back; to <= at; to += 5) before = Math.max(before, sum(all, to - steps, to))
    return is >= rises * before ? is / before : 0
  }

  const beginning = beginner(audio, sampleRate)
  const found: number[] = []
  starts.forEach((start, k) => {
    const last = Math.floor((starts[k + 1] ?? audio[0].length) / step) - UNMARKED_BEFORE
    let since = Math.ceil(start / step)
    let [best, worth] = [-1, 0]
    const take = (): void => {
      if (best >= 0) found.push(beginning((best * step) / sampleRate).at)
      since = best
      ;[best, worth] = [-1, 0]
    }
    for (let at = since + UNMARKED_AFTER; at < last; at += 1) {
      if (best >= 0 && at - best > long.steps) take()
      const is = Math.max(clicks(at, last), at - since < THUDS.after ? 0 : thuds(at, last))
      if (is > worth && at - since >= UNMARKED_AFTER) [best, worth] = [at, is]
    }
    take()
  })
  return found
}

/** The loop `x`, which goes round, begun at its frame `at`. */
function begunAt(x: Float32Array, at: number): Float32Array {
  const from = around(at, x.length)
  const y = new Float32Array(x.length)
  y.set(x.subarray(from))
  y.set(x.subarray(0, from), x.length - from)
  return y
}

/**
 * A loop at `frames` frames with its `hits` moved and what rings on between
 * them made to fit. Each hit's place is its old one by the ratio.
 */
export function cutLoop(
  audio: readonly Float32Array[],
  sampleRate: number,
  hits: readonly Hit[],
  frames: number,
): Float32Array[] {
  const length = audio[0].length
  const [{ at: first }] = hits
  // Begun at its first hit the loop ends where that one comes again, and no slice goes round.
  const begun = audio.map((x) => begunAt(x, first))
  const marked = hits.map(({ at }) => at - first)
  const loud = unmarked(begun, sampleRate, marked)
  const found = new Set([
    ...loud,
    ...newNotes(
      begun,
      sampleRate,
      [...marked, ...loud].sort((a, b) => a - b),
    ),
  ])
  const starts = [...marked, ...found].sort((a, b) => a - b)
  // A start is a hair before its hit, and it is the hit that has its place by the ratio.
  const before = Math.round(BEFORE_SECONDS * sampleRate)
  const placeOf = (start: number): number =>
    Math.round(((first + start + before) * frames) / length) - before
  const near = Math.round(LEADS_UP_SECONDS * sampleRate)
  const places = starts.map((start, i) => {
    const next = starts[i + 1] ?? length
    if (!found.has(start) || next - start > near) return placeOf(start) - placeOf(0)
    // As long before the next one as it was, with half of the way there left to the one before.
    const half = (placeOf(starts[i - 1]) + placeOf(next)) >> 1
    return Math.max(half, placeOf(next) - (next - start)) - placeOf(0)
  })
  const ring = ringer(begun, sampleRate)
  const out = audio.map(() => new Float32Array(frames))
  starts.forEach((start, i) => {
    const end = starts[i + 1] ?? length
    const long = (places[i + 1] ?? frames) - places[i]
    const kept = Math.min(
      Math.round(KEPT_SECONDS * sampleRate),
      (end - start) >> 1,
      // Made half as long it still has something to ring on in.
      Math.floor((long * 2) / 3),
    )
    ring({ start, end, long, kept }).forEach((x, c) => out[c].set(x, places[i]))
  })
  return out.map((y) => begunAt(y, -placeOf(0)))
}

/**
 * How sharp a corner `x`, gone round, has at frame `i`: a third difference. A
 * step or a bend stands out of it by far, and a loud low note does not.
 */
function cornerAt(x: Float32Array, i: number): number {
  const at = (before: number): number => x[around(i - before, x.length)]
  return Math.abs(at(0) - 3 * at(1) + 3 * at(2) - at(3))
}

/**
 * Whether the end of `x` and its start, played one after the other, make a
 * corner far sharper than any from `back` frames before there to `on` after.
 */
function breaks(x: Float32Array, back: number, on: number): boolean {
  let join = 0
  let near = 0
  for (let i = -back; i < on; i += 1) {
    if (i >= 0 && i < 3) join = Math.max(join, cornerAt(x, i))
    else near = Math.max(near, cornerAt(x, i))
  }
  return join > 2 * near
}

/**
 * Whether a file was eased in and out at its ends, as an editor does it by
 * itself: the moment about the join is less than half as loud as any other of
 * the loop, `whole` frames and more from there. Where a sound comes and goes,
 * or has a gap before every note, there are others as soft.
 */
function wasEased(audio: readonly Float32Array[], whole: number): boolean {
  const length = audio[0].length
  const step = Math.ceil(whole / 20)
  const about = (at: number): number => {
    let power = 0
    for (const x of audio) {
      for (let i = at - 2 * step; i < at + 2 * step; i += 1) power += x[i < 0 ? i + length : i] ** 2
    }
    return power
  }
  const join = about(0)
  for (let at = whole; at <= length - whole; at += step) if (about(at) <= 2 * join) return false
  return true
}

/**
 * A loop with a hit at its join. The hit stays as it is, and where what rings
 * on before it breaks off, the last moment of that goes to where the hit
 * begins from. The last `wave` frames are a whole wave of what rings on.
 */
function givingWay(audio: readonly Float32Array[], wave: number): readonly Float32Array[] {
  const length = audio[0].length
  const powerAt = (i: number): number => audio.reduce((sum, x) => sum + x[i] * x[i], 0)
  let mean = 0
  let most = 0
  for (let i = length - wave; i < length; i += 1) {
    const power = powerAt(i)
    mean += power / wave
    most = Math.max(most, power)
  }
  const jump = audio.reduce((sum, x) => sum + cornerAt(x, 0) ** 2, 0)
  // The step is the hit's own where it is small beside what rings on, where it goes further than
  // that does, and where the hit goes on with others like it.
  if (jump < 0.001 * mean || powerAt(0) > most) return audio
  const frames = wave >> 2
  if (!audio.some((x) => breaks(x, frames, frames >> 2))) return audio
  return audio.map((x) => {
    const y = x.slice()
    for (let i = 0; i < frames; i += 1) {
      const at = length - frames + i
      const on = crossed(i, frames)
      y[at] = (1 - on) * x[at] + on * x[0]
    }
    return y
  })
}

/**
 * A loop that goes round. One whose file was cut anywhere has a step from its
 * end to its start, and one that was eased in and out there has a hole: a
 * piece of it that lies in phase with both is laid across, over its last
 * moment more than over its first. No hit is touched by that, and none is in
 * the piece, or it would be heard twice.
 */
export function mendJoin(
  audio: readonly Float32Array[],
  sampleRate: number,
  hits: readonly Hit[],
): readonly Float32Array[] {
  const length = audio[0].length
  const starts = hits.filter(({ struck }) => struck).map(({ at }) => at)
  const fade = Math.min(Math.round(FADE_SECONDS * sampleRate), length >> 3)
  if (fade < 4) return audio
  const near = Math.round(NEAR_SECONDS * sampleRate)
  if (starts.some((start) => around(start + near, length) < 2 * near)) {
    return givingWay(audio, fade)
  }

  // Half of what follows the last hit is that hit's own.
  const since = starts.length > 0 ? (length - starts[starts.length - 1]) >> 1 : length
  const left = starts[0] ?? length
  const before = Math.min(fade, since >> 1)
  const after = Math.min(before >> 2, left)
  // A hole is filled only where no hit is near enough to be laid over or laid again.
  const whole = Math.round(EASED_SECONDS * sampleRate)
  const room = Math.min(since >> 1, left) >= 4 * whole
  const hole = room && wasEased(audio, whole) ? whole : 0
  if (hole === 0 && !audio.some((x) => breaks(x, before >> 1, Math.min(before >> 1, left)))) {
    return audio
  }
  // The piece is laid so that its frame `at` comes where the loop begins again. It goes on alone
  // from the one side of a hole to the other.
  const reach = 2 * Math.round(REACH_SECONDS * sampleRate)
  const furthest = Math.min(2 * hole + before + reach, since - hole - before)
  const ending = (at: number, step: number): number =>
    alikeness(audio, length - hole - before, audio, at - hole - before, before, step)
  const starting = (at: number, step: number): number =>
    alikeness(audio, at + hole, audio, hole, after, step)
  const at = bestOf(
    length - furthest,
    length - 2 * hole - after,
    (place, step) => ending(place, step) + starting(place, step),
  )
  const leaves = ending(at, 1)
  const meets = starting(at, 1)
  return audio.map((x) => {
    const y = x.slice()
    for (let i = 0; i < before; i += 1) {
      const on = crossed(i, before)
      const as = i - hole - before
      y[length + as] = evened(on, leaves) * ((1 - on) * x[length + as] + on * x[at + as])
    }
    for (let i = -hole; i < hole; i += 1) y[around(i, length)] = x[at + i]
    for (let i = hole; i < hole + after; i += 1) {
      const on = crossed(i - hole, after)
      y[i] = evened(on, meets) * ((1 - on) * x[at + i] + on * x[i])
    }
    return y
  })
}
