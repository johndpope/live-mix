// A recording without its clicks, as a worn record or a bad cut has them.
//
// A click is over in a millisecond or two. While it lasts it is as loud and as
// wide as the stroke of a drum, and the wave breaks there as it does where a
// note begins, so it would be told as either. Nothing that is played is gone so
// soon: the shortest hat can still be heard some milliseconds later, be it ever
// so far under its stick. What was under a click is drawn from the wave a little
// before it or after it, from where it goes on best with what lies on both sides.

/** The sound is looked at in blocks of this long. */
const BLOCK_SEC = 0.0005
/** A click lasts no longer than so many blocks on either side of its loudest one. */
const CLICK = 4
/**
 * Beside a click, from this many blocks away to this many, at least half of them
 * are so many dB under it, on either side. The other half leaves room for a
 * second click.
 */
const BESIDE = { from: 3, to: 20 }
const OVER_DB = 15
/**
 * What is struck goes on: it has this many times as much of the highs after its
 * loudest block as there was before it, and no further than so many dB under it.
 */
const GOES_ON = { louder: 2, underDb: 26 }
/** It lasts while a block has this many times what is usual beside it. */
const LASTS = 2
/** No click is so far under the sound. Where a tone stops growing its wave breaks as well, but further under it. */
const HEARD_DB = 40
/** What a click hid is asked for no further away than this. */
const FURTHEST_SEC = 0.025
/** It has to go on with the wave for this long on either side of the click. */
const CONTEXT_SEC = 0.005
/** The wave is held against itself at about this many places in a second. */
const PLACES = 11025
/** Nothing is drawn there whose highs do not have this many times less. */
const LESS = 4

/** How much the highs have of each block: what is left of the wave when a straight line is taken off at every sample. */
function highsOf(samples: Float32Array, block: number): Float64Array {
  return Float64Array.from({ length: Math.floor(samples.length / block) }, (_, i) => {
    const to = Math.min(samples.length - 1, (i + 1) * block)
    let sum = 0
    for (let n = Math.max(1, i * block); n < to; n += 1) {
      const bend = samples[n - 1] - 2 * samples[n] + samples[n + 1]
      sum += bend * bend
    }
    return sum
  })
}

/** The least the highs of a block have in a click: so far under what a noise as loud as the sound would have there. */
function leastOf(samples: Float32Array, block: number): number {
  let power = 0
  for (const value of samples) power += value * value
  return ((6 * block * power) / samples.length) * 10 ** (-HEARD_DB / 10)
}

/** What a click hid, from which sample to which, and the most its highs have in a block. */
interface Hole {
  readonly from: number
  readonly to: number
  readonly most: number
}

/** Every click there is. */
function holesOf(samples: Float32Array, highs: Float64Array, block: number): Hole[] {
  const over = 10 ** (OVER_DB / 10)
  const least = leastOf(samples, block)
  const at = (i: number): number => highs[i] ?? 0
  /** What half of the blocks on one side of one are under. */
  const usual = (i: number, side: 1 | -1): number => {
    const count = BESIDE.to - BESIDE.from + 1
    const its = Float64Array.from({ length: count }, (_, k) => at(i + side * (BESIDE.from + k)))
    return its.sort()[count >> 1]
  }
  const holes: Hole[] = []
  highs.forEach((most, i) => {
    if (most <= least) return
    for (let k = 1; k <= CLICK; k += 1) if (at(i - k) > most || at(i + k) >= most) return
    const [before, after] = [usual(i, -1), usual(i, 1)]
    const beside = Math.max(before, after)
    if (most <= over * beside) return
    if (after > GOES_ON.louder * before && after * 10 ** (GOES_ON.underDb / 10) > most) return
    let first = i
    let last = i
    while (first > i - CLICK && at(first - 1) > LASTS * beside) first -= 1
    while (last < i + CLICK && at(last + 1) > LASTS * beside) last += 1
    holes.push({
      from: Math.max(1, first * block - (block >> 1)),
      to: Math.min(samples.length - 2, (last + 1) * block + (block >> 1)),
      most,
    })
  })
  return holes
}

/** How far from each other two stretches of so many samples are. */
function between(samples: Float32Array, one: number, other: number, count: number, every = 1) {
  let off = 0
  for (let k = 0; k < count; k += every) off += (samples[one + k] - samples[other + k]) ** 2
  return off
}

/** Whether the same click is there again a little before it or after it, as each pulse of a low tone is. */
function isItsOwn(
  samples: Float32Array,
  { from, to, most }: Hole,
  highs: Float64Array,
  block: number,
): boolean {
  const reach = Math.round(FURTHEST_SEC / BLOCK_SEC)
  const step = (n: number): number => samples[n + 1] - samples[n]
  let energy = 0
  for (let n = from; n < to; n += 1) energy += step(n) ** 2
  const at = highs.indexOf(most, Math.floor(from / block))
  for (let i = Math.max(1, at - reach); i <= Math.min(highs.length - 2, at + reach); i += 1) {
    if (Math.abs(i - at) <= CLICK || highs[i] * LESS < most || highs[i] > LESS * most) continue
    if (highs[i - 1] > highs[i] || highs[i + 1] > highs[i]) continue
    for (let away = (i - at - 1) * block; away <= (i - at + 1) * block; away += 1) {
      if (from + away < 0 || to + away >= samples.length) continue
      let off = 0
      for (let n = from; n < to && 2 * off < energy; n += 1) off += (step(n) - step(n + away)) ** 2
      if (2 * off < energy) return true
    }
  }
  return false
}

/** How far away from a hole the wave goes on as it does beside it, with no such click there. */
function likeIt(
  samples: Float32Array,
  { from, to, most }: Hole,
  highs: Float64Array,
  block: number,
  sampleRate: number,
): number | undefined {
  const context = Math.round(CONTEXT_SEC * sampleRate)
  const furthest = Math.round(FURTHEST_SEC * sampleRate)
  const every = Math.max(1, Math.round(sampleRate / PLACES))
  let best: number | undefined
  let least = Infinity
  const ask = (away: number): void => {
    if (Math.min(from, from + away) < context) return
    if (Math.max(to, to + away) + context >= samples.length) return
    const before = from - context
    const off =
      between(samples, before, before + away, context, every) +
      between(samples, to + 1, to + 1 + away, context, every)
    if (off >= least) return
    const last = Math.floor((to + away) / block)
    for (let i = Math.floor((from + away) / block); i <= last; i += 1) {
      if (highs[i] * LESS > most) return
    }
    least = off
    best = away
  }
  // What is asked beside the hole must not be the click itself: it lies a hole and its context away.
  for (let lag = to - from + 1 + context; lag <= furthest; lag += every) {
    ask(-lag)
    ask(lag)
  }
  if (best === undefined) return undefined
  // Roughly at first, and then to the sample.
  const roughly = best
  for (let k = 1 - every; k < every; k += 1) ask(roughly + k)
  return best
}

/** The sound with what its clicks hid drawn in their place. Where it has none it is handed back as it is. */
export function withoutClicks(samples: Float32Array, sampleRate: number): Float32Array {
  const block = Math.max(1, Math.round(BLOCK_SEC * sampleRate))
  const highs = highsOf(samples, block)
  const holes = holesOf(samples, highs, block)
  if (holes.length === 0) return samples
  const out = samples.slice()
  for (const hole of holes) {
    if (isItsOwn(samples, hole, highs, block)) continue
    const away = likeIt(out, hole, highs, block, sampleRate)
    if (away === undefined) continue
    const { from, to } = hole
    // It is moved a little so that it meets the wave at both ends.
    const before = out[from - 1] - out[from - 1 + away]
    const after = out[to + 1] - out[to + 1 + away]
    for (let n = from; n <= to; n += 1) {
      const way = (n - from + 1) / (to - from + 2)
      out[n] = out[n + away] + before * (1 - way) + after * way
    }
  }
  return out
}
