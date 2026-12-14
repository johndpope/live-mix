import { describe, expect, it } from 'vitest'

import { seededRandom } from '../../core/clips/chance'
import { Fft } from '../../core/devices/native/cleanup/fft'
import {
  atSpeed,
  bandPass,
  curve,
  dying,
  edges,
  foldRound,
  goneAt,
  highPass,
  lay,
  lowPass,
  moments,
  noise,
  ping,
  ringing,
  rmsOf,
  seldomLarge,
  soften,
  type Span,
  touch,
  wander,
  wholeCycles,
  widened,
} from '../sound/shape'

const RATE = 48_000
const span = (seconds: number, round = false): Span => ({
  rate: RATE,
  frames: Math.round(seconds * RATE),
  round,
})
const chance = (...parts: (string | number)[]) => seededRandom(7, ...parts)

/** The level in dB of the stretch of spectrum from `low` to `high` hertz. */
function bandDb(x: Float32Array, low: number, high: number, rate = RATE): number {
  const size = 2 ** Math.floor(Math.log2(x.length))
  const fft = new Fft(size)
  const re = new Float64Array(size)
  const im = new Float64Array(size)
  for (let i = 0; i < size; i += 1) {
    re[i] = x[i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size))
  }
  fft.forward(re, im)
  let power = 0
  for (let k = Math.ceil((low * size) / rate); k < (high * size) / rate; k += 1) {
    power += re[k] * re[k] + im[k] * im[k]
  }
  return 10 * Math.log10(power / (size * size) + 1e-30)
}

/** How often a second a signal crosses zero on its way up: the pitch of a plain tone. */
function crossings(x: Float32Array, from: number, to: number, rate = RATE): number {
  let first = -1
  let last = -1
  let count = 0
  for (let i = Math.max(1, from); i < to; i += 1) {
    if (x[i - 1] < 0 && x[i] >= 0) {
      const at = i - x[i] / (x[i] - x[i - 1])
      if (first < 0) first = at
      else count += 1
      last = at
    }
  }
  return (count * rate) / (last - first)
}

/** The largest step from one frame to the next, and the step from the last frame to the first. */
function steps(x: Float32Array): { most: number; join: number } {
  let most = 0
  for (let i = 1; i < x.length; i += 1) most = Math.max(most, Math.abs(x[i] - x[i - 1]))
  return { most, join: Math.abs(x[0] - x[x.length - 1]) }
}

describe('a handle that moves', () => {
  it('goes through its points, evenly spaced, and stands still at its ends', () => {
    const at = curve([0.2, 1, 0.4])
    expect([0, 0.25, 0.5, 0.75, 1].map((share) => Number(at(share).toFixed(6)))).toEqual([
      0.2, 0.6, 1, 0.7, 0.4,
    ])
    expect(at(-1)).toBe(0.2)
    expect(at(2)).toBe(0.4)
    expect(curve(0.7)(0.3)).toBe(0.7)
  })

  it('moves a pitch by equal intervals and not by equal hertz', () => {
    const at = curve([100, 1600], { ratio: true })
    expect(at(0.25)).toBeCloseTo(200, 6)
    expect(at(0.5)).toBeCloseTo(400, 6)
  })

  it('comes back to its first point in a loop, whether or not it was written to', () => {
    const open = curve([0, 1], { round: true })
    expect([0, 0.25, 0.5, 0.75, 1].map(open)).toEqual([0, 0.5, 1, 0.5, 0])
    const closed = curve([0, 1, 0], { round: true })
    expect([0, 0.25, 0.5, 0.75, 1].map(closed)).toEqual([0, 0.5, 1, 0.5, 0])
  })

  it('wanders between -1 and 1 at about the pace it is given, and comes round', () => {
    const seconds = 20
    const at = wander(chance('w'), span(seconds, true), 0.5)
    let turns = 0
    let least = 0
    let most = 0
    let before = at(0)
    for (let i = 1; i <= 4000; i += 1) {
      const now = at(i / 4000)
      if (before < 0 !== now < 0) turns += 1
      least = Math.min(least, now)
      most = Math.max(most, now)
      before = now
    }
    expect(least).toBeGreaterThanOrEqual(-1)
    expect(most).toBeLessThanOrEqual(1)
    expect(most - least).toBeGreaterThan(0.8)
    // Half a turn a second over 20 s crosses the middle some 20 times, one way or the other.
    expect(turns).toBeGreaterThan(7)
    expect(turns).toBeLessThan(40)
    expect(at(1)).toBeCloseTo(at(0), 9)
  })

  it('fits a whole number of cycles into a loop, and leaves a sound that ends alone', () => {
    expect(wholeCycles(3.3, span(2, true)) * 2).toBe(7)
    expect(wholeCycles(0.1, span(2, true)) * 2).toBe(1)
    expect(wholeCycles(3.3, span(2))).toBe(3.3)
  })
})

describe('noise', () => {
  it('falls by nothing, by 3 and by 6 dB an octave', () => {
    const falls = (['white', 'pink', 'brown'] as const).map((colour) => {
      const x = noise(span(6), chance(colour), colour)
      // The power of an octave at 200 Hz against one five octaves up. An octave of white
      // holds twice as much as the one under it.
      return (bandDb(x, 200, 400) - bandDb(x, 6400, 12_800)) / 5 + 10 * Math.log10(2)
    })
    expect(falls[0]).toBeCloseTo(0, 0)
    expect(falls[1]).toBeGreaterThan(2.6)
    expect(falls[1]).toBeLessThan(3.4)
    expect(falls[2]).toBeGreaterThan(5.6)
    expect(falls[2]).toBeLessThan(6.2)
  })

  it('has one strength whatever its colour, and is the same again from the same chance', () => {
    for (const colour of ['white', 'pink', 'brown'] as const) {
      const x = noise(span(1), chance('same'), colour)
      expect(rmsOf(x)).toBeCloseTo(1, 1)
      expect(noise(span(1), chance('same'), colour)).toEqual(x)
      expect(noise(span(1), chance('other'), colour)).not.toEqual(x)
    }
  })

  it('goes round with no step at its join', () => {
    for (const colour of ['pink', 'brown'] as const) {
      const { most, join } = steps(noise(span(1, true), chance('round'), colour))
      expect(join).toBeLessThanOrEqual(most)
    }
    // Brown moves so little from frame to frame that one which does not go round shows it.
    const flat = noise(span(1), chance('round'), 'brown')
    expect(steps(flat).join).toBeGreaterThan(steps(flat).most)
  })
})

describe('filters', () => {
  it('take off 12 dB an octave on their side of the corner and leave the other', () => {
    const through = (filter: (x: Float32Array) => Float32Array, low: number): number => {
      const x = noise(span(3), chance('filters'))
      const before = bandDb(x, low, low * 1.2)
      return bandDb(filter(x), low, low * 1.2) - before
    }
    const low = (x: Float32Array) => lowPass(x, span(3), 1000)
    const high = (x: Float32Array) => highPass(x, span(3), 1000)
    expect(through(low, 100)).toBeCloseTo(0, 0)
    expect(through(low, 4000) - through(low, 8000)).toBeGreaterThan(10)
    expect(through(high, 8000)).toBeCloseTo(0, 0)
    expect(through(high, 250) - through(high, 125)).toBeGreaterThan(10)
  })

  it('let a band through at its own level and nothing far from it', () => {
    const x = noise(span(3), chance('band'))
    const before = bandDb(x, 990, 1010)
    bandPass(x, span(3), 1000, 8)
    expect(bandDb(x, 990, 1010) - before).toBeCloseTo(0, 0)
    expect(bandDb(x, 100, 120) - before).toBeLessThan(-25)
  })

  it('follow a corner that moves', () => {
    const x = lowPass(noise(span(2), chance('moves')), span(2), curve([300, 9000], { ratio: true }))
    const start = bandDb(x.subarray(0, 16_384), 4000, 8000)
    const end = bandDb(x.subarray(x.length - 16_384), 4000, 8000)
    expect(end - start).toBeGreaterThan(30)
  })

  it('remember the end of a loop at its start', () => {
    const tone = new Float32Array(RATE)
    for (let i = 0; i < RATE; i += 1) tone[i] = Math.sin((2 * Math.PI * 100 * i) / RATE)
    const round = steps(lowPass(tone.slice(), span(1, true), 60))
    expect(round.join).toBeLessThanOrEqual(round.most * 1.01)
    // Begun from silence, the last cycle and the first are not of one tone.
    const flat = lowPass(tone.slice(), span(1), 60)
    expect(Math.abs(flat[0] - flat[RATE - 1])).toBeGreaterThan(round.join * 2)
  })
})

describe('modes', () => {
  it('ring at their pitch and fall 60 dB in the time they are given', () => {
    const drive = new Float32Array(64)
    touch(drive, span(1), 0, 0.0002, 1)
    const [x] = ringing(drive, [{ hz: 440, level: 1, ring: 0.5 }], span(1))
    expect(crossings(x, 100, 12_000)).toBeCloseTo(440, 0)
    const level = (at: number): number => 20 * Math.log10(rmsOf(x.subarray(at, at + 1200)))
    // A quarter of a second is half the ring, which is 30 dB.
    expect(level(1200) - level(1200 + RATE / 4)).toBeCloseTo(30, 0)
    let most = 0
    for (const value of x) most = Math.max(most, Math.abs(value))
    expect(most).toBeGreaterThan(0.9)
    expect(most).toBeLessThan(1.01)
  })

  it('are set going the less the higher they are, by a longer touch', () => {
    const high = (seconds: number): number => {
      const drive = new Float32Array(2400)
      touch(drive, span(1), 0, seconds, 1)
      const [x] = ringing(
        drive,
        [
          { hz: 200, level: 1, ring: 0.5 },
          { hz: 3000, level: 1, ring: 0.5 },
        ],
        span(1),
      )
      return bandDb(x, 2800, 3200) - bandDb(x, 150, 250)
    }
    expect(high(0.0002)).toBeGreaterThan(-3)
    expect(high(0.002)).toBeLessThan(-25)
  })

  it('ring on over the join of a loop as if it had always gone round', () => {
    const drive = new Float32Array(RATE)
    touch(drive, span(1, true), RATE - 500, 0.001, 1)
    const modes = [{ hz: 333.3, level: 1, ring: 2.5 }]
    const [x] = ringing(drive, modes, span(1, true))
    const { most, join } = steps(x)
    expect(join).toBeLessThanOrEqual(most)
    // The touch is near the end and rings for 2.5 s: the start of the loop holds its ring.
    expect(rmsOf(x.subarray(0, 4800))).toBeGreaterThan(0.5)
    // It is what many rounds of the same touch come to.
    const long = new Float32Array(6 * RATE)
    for (let round = 0; round < 6; round += 1) long.set(drive, round * RATE)
    const [y] = ringing(long, modes, span(6))
    let apart = 0
    for (let i = 0; i < RATE; i += 1) apart = Math.max(apart, Math.abs(x[i] - y[5 * RATE + i]))
    expect(apart).toBeLessThan(0.002)
  })

  it('stand to their side', () => {
    const drive = new Float32Array(64)
    touch(drive, span(0.2), 0, 0.0002, 1)
    const sides = ringing(drive, [{ hz: 440, level: 1, ring: 0.2, side: 0.8 }], span(0.2))
    const [left, right = left] = sides
    expect(rmsOf(right)).toBeGreaterThan(rmsOf(left) * 3)
  })

  it('fall in pitch where they are told to', () => {
    const drive = new Float32Array(64)
    touch(drive, span(1), 0, 0.0002, 1)
    const bend = (seconds: number): number => 1 + Math.exp(-seconds / 0.05)
    const [x] = ringing(drive, [{ hz: 200, level: 1, ring: 2 }], span(1), bend)
    expect(crossings(x, 0, 800)).toBeGreaterThan(330)
    expect(crossings(x, 24_000, 40_000)).toBeCloseTo(200, 0)
  })

  it('can be laid in one by one, at any frame and round a loop', () => {
    const into = new Float32Array(4800)
    ping([into], { ...span(0.1), round: true }, 4700, { hz: 1000, level: 0.5, ring: 0.05 })
    expect(rmsOf(into.subarray(2400, 4700))).toBeLessThan(0.001)
    expect(rmsOf(into.subarray(0, 400))).toBeGreaterThan(0.1)
    const { most, join } = steps(into)
    expect(join).toBeLessThanOrEqual(most)
    // Where a sound ends, what comes after its end is not heard at its start.
    const ended = new Float32Array(4800)
    ping([ended], span(0.1), 4900, { hz: 1000, level: 0.5, ring: 0.05 })
    expect(rmsOf(ended)).toBe(0)
  })

  it('rise by as much as they are told to while they ring', () => {
    const into = new Float32Array(0.2 * RATE)
    ping([into], span(0.2), 0, { hz: 1000, level: 1, ring: 0.16 }, 2)
    /** Its pitch over a stretch, by how often it goes up through zero. */
    const hz = (from: number, to: number): number => {
      const ups: number[] = []
      for (let i = Math.round(from * RATE) + 1; i < to * RATE; i += 1) {
        if (into[i - 1] < 0 && into[i] >= 0) ups.push(i - into[i] / (into[i] - into[i - 1]))
      }
      return ((ups.length - 1) * RATE) / (ups[ups.length - 1] - ups[0])
    }
    // It rings for 0.2 s until it is 75 dB down, and is an octave higher by then.
    expect(hz(0, 0.01)).toBeCloseTo(1000 * 2 ** 0.025, -2)
    expect(hz(0.095, 0.105)).toBeCloseTo(1000 * 2 ** 0.5, -2)
    expect(hz(0.185, 0.195)).toBeCloseTo(1000 * 2 ** 0.95, -2)
  })
})

describe('many small events', () => {
  it('come at random, as many as asked for', () => {
    const at = moments(chance('many'), span(20), 50)
    expect(at.length).toBeGreaterThan(900)
    expect(at.length).toBeLessThan(1100)
    const waits = at.slice(1).map((time, i) => (time - at[i]) / RATE)
    const mean = waits.reduce((sum, wait) => sum + wait, 0) / waits.length
    const spread = Math.sqrt(
      waits.reduce((sum, wait) => sum + (wait - mean) ** 2, 0) / waits.length,
    )
    // The waits of things that know nothing of each other vary as much as they are long.
    expect(spread / mean).toBeGreaterThan(0.9)
    expect(spread / mean).toBeLessThan(1.1)
  })

  it('come in bunches where asked to, as many all the same', () => {
    const even = moments(chance('bunches'), span(60), 20, 0)
    const bunched = moments(chance('bunches'), span(60), 20, 1)
    expect(bunched.length / even.length).toBeGreaterThan(0.75)
    expect(bunched.length / even.length).toBeLessThan(1.25)
    const ofSeconds = (at: readonly number[]): number => {
      const counts = new Float32Array(240)
      for (const time of at) counts[Math.floor((time / RATE) * 4)] += 1
      const mean = at.length / counts.length
      let spread = 0
      for (const count of counts) spread += (count - mean) ** 2
      return spread / counts.length / mean
    }
    // Counted in quarters of a second: as spread as there are many, and several times that.
    expect(ofSeconds(even)).toBeLessThan(1.5)
    expect(ofSeconds(bunched)).toBeGreaterThan(2)
  })

  it('come more often where the rate is higher', () => {
    const at = moments(chance('denser'), span(10), curve([0, 100]))
    const early = at.filter((time) => time < 5 * RATE).length
    // A rate that climbs from nothing has a quarter of its events in the first half.
    expect(early / at.length).toBeGreaterThan(0.18)
    expect(early / at.length).toBeLessThan(0.32)
  })

  it('are mostly small and seldom large', () => {
    const draw = chance('sizes')
    const sizes = Array.from({ length: 4000 }, () => seldomLarge(draw, 1, 100))
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(1)
    expect(Math.max(...sizes)).toBeLessThanOrEqual(100)
    sizes.sort((a, b) => a - b)
    expect(sizes[2000]).toBeLessThan(8)
    expect(sizes[3990]).toBeGreaterThan(40)
  })

  it('are laid into a longer sound, round its end in a loop and cut off in one that ends', () => {
    const one = Float32Array.from([1, 2, 3, 4])
    const ends = new Float32Array(6)
    lay(ends, one, 4, 0.5)
    expect([...ends]).toEqual([0, 0, 0, 0, 0.5, 1])
    const round = new Float32Array(6)
    lay(round, one, 4, 1, true)
    expect([...round]).toEqual([3, 4, 0, 0, 1, 2])
  })
})

describe('levels', () => {
  it('come in and go out with no step', () => {
    const x = edges(new Float32Array(4800).fill(1), RATE, 0.01, 0.02)
    expect(x[0]).toBeCloseTo(0, 3)
    expect(x[240]).toBeCloseTo(0.5, 1)
    expect(x[2400]).toBe(1)
    expect(x[4800 - 480]).toBeCloseTo(0.5, 1)
    expect(x[4799]).toBe(0)
  })

  it('die away by 60 dB in the time given', () => {
    const x = dying(new Float32Array(RATE).fill(1), RATE, 0.5)
    expect(20 * Math.log10(x[RATE / 2])).toBeCloseTo(-60, 1)
    expect(x[0]).toBeCloseTo(1, 3)
  })

  it('are held softly, and a small one is left as it was', () => {
    const x = soften(Float32Array.from([0.001, -0.001, 5, -5]), 1)
    expect(x[0]).toBeCloseTo(0.001, 5)
    expect(x[1]).toBeCloseTo(-0.001, 5)
    expect(x[2]).toBeLessThanOrEqual(1)
    expect(x[3]).toBeGreaterThanOrEqual(-1)
  })

  it('say where a sound has gone', () => {
    const x = dying(new Float32Array(RATE).fill(1), RATE, 0.5)
    expect(goneAt([x], RATE, 60) / RATE).toBeCloseTo(0.5, 1)
    expect(goneAt([x], RATE, 30) / RATE).toBeCloseTo(0.25, 1)
    expect(goneAt([new Float32Array(100)], RATE, 60)).toBe(0)
  })
})

describe('a sound made wide', () => {
  it('is as it was in the middle, and differs from side to side', () => {
    const mid = noise(span(1), chance('wide'))
    const [left, right] = widened(mid, span(1), chance('side'))
    let apart = 0
    let dot = 0
    let ll = 0
    let rr = 0
    for (let i = 0; i < mid.length; i += 1) {
      apart = Math.max(apart, Math.abs((left[i] + right[i]) / 2 - mid[i]))
      dot += left[i] * right[i]
      ll += left[i] * left[i]
      rr += right[i] * right[i]
    }
    expect(apart).toBeLessThan(1e-5)
    expect(Math.abs(dot / Math.sqrt(ll * rr))).toBeLessThan(0.4)
  })
})

describe('a sound read at another speed', () => {
  it('is higher and shorter by as much', () => {
    const tone = new Float32Array(RATE)
    for (let i = 0; i < RATE; i += 1) tone[i] = Math.sin((2 * Math.PI * 440 * i) / RATE)
    const up = atSpeed(tone, 1.5, { frames: 30_000 })
    expect(crossings(up, 1000, 29_000)).toBeCloseTo(660, 1)
    expect(rmsOf(up.subarray(1000, 29_000))).toBeCloseTo(Math.SQRT1_2, 2)
    const down = atSpeed(tone, 0.5, { frames: 60_000 })
    expect(crossings(down, 1000, 59_000)).toBeCloseTo(220, 1)
  })

  it('lets nothing fold over when it is read faster', () => {
    const high = new Float32Array(RATE)
    for (let i = 0; i < RATE; i += 1) high[i] = Math.sin((2 * Math.PI * 17_000 * i) / RATE)
    // Twice as fast it would be at 34 kHz, which is over what the rate can hold.
    expect(rmsOf(atSpeed(high, 2, { frames: 20_000 }).subarray(500, 19_500))).toBeLessThan(0.01)
  })

  it('glides where the speed moves', () => {
    const tone = new Float32Array(2 * RATE)
    for (let i = 0; i < tone.length; i += 1) tone[i] = Math.sin((2 * Math.PI * 300 * i) / RATE)
    const glide = atSpeed(tone, curve([2, 0.5], { ratio: true }), { frames: RATE })
    expect(crossings(glide, 200, 3000)).toBeGreaterThan(560)
    expect(crossings(glide, RATE - 4000, RATE - 200)).toBeLessThan(165)
  })
})

describe('a stretch folded into a loop', () => {
  it('joins with no step and no dip, whether its ends are alike or not', () => {
    for (const make of [
      () => noise(span(2.2), chance('fold')),
      () => Float32Array.from({ length: 2.2 * RATE }, (_, i) => Math.sin(i / 9)),
    ]) {
      const x = make()
      const [loop] = foldRound([x], 2 * RATE)
      expect(loop).toHaveLength(2 * RATE)
      const { most, join } = steps(loop)
      expect(join).toBeLessThanOrEqual(most)
      const level = (from: number, to: number): number =>
        20 * Math.log10(rmsOf(loop.subarray(from, to)))
      expect(Math.abs(level(0, 4800) - level(48_000, 52_800))).toBeLessThan(1)
      expect(Math.abs(level(4800, 9600) - level(48_000, 52_800))).toBeLessThan(1)
    }
  })
})
