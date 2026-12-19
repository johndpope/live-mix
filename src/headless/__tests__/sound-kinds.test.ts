// A burst and a tone. What is measured is what each handle says it does, and
// what is known of such a sound from outside the renderer.

import { describe, expect, it, vi } from 'vitest'

import { KINDS } from '../sound'
import {
  band,
  bright,
  decibels,
  type Heard,
  joins,
  lasting,
  layered,
  levels,
  likeness,
  octaves,
  over,
  part,
  RATE,
  rendered,
  spectrum,
  tone,
  turnsOf,
} from './sound-support'

const pitch = (sound: Heard): number => octaves(tone(sound))
const ringing = (sound: Heard): number => octaves(lasting(sound))

/** How a tone's harmonic stands to its first, in dB. */
function harmonic(sound: Heard, hz: number, which: number): number {
  const around = (at: number): number => band(sound, at * 0.97, at * 1.03)
  return around(hz * which) - around(hz)
}

describe('a burst', () => {
  turnsOf(KINDS.burst.handles, { kind: 'burst' }, [
    {
      handle: 'size',
      says: 'a building is lower than a cap, and longer',
      from: { size: 0.1 },
      to: { size: 0.95 },
      measure: bright,
      more: [-8, -2],
    },
    {
      handle: 'hardness',
      says: 'a crack is brighter than a thud',
      from: { hardness: 0.05 },
      to: { hardness: 0.95 },
      measure: (sound) => over(2000)(part(sound, 0, 0.1)),
      more: [10, 60],
    },
    {
      handle: 'rumble',
      says: 'it rolls on after it',
      from: { rumble: 0 },
      to: { rumble: 1 },
      measure: ringing,
      more: [1.5, 8],
    },
    {
      handle: 'crackle',
      says: 'parts snap after it',
      from: { crackle: 0, rumble: 0 },
      to: { crackle: 1, rumble: 0 },
      measure: (sound) => band(part(sound, 0.15, 0.6), 3000, 10_000) - band(sound, 20, 12_000),
      more: [6, 80],
    },
    {
      handle: 'distance',
      says: 'what is far away has lost its top end',
      from: { distance: 0 },
      to: { distance: 1 },
      measure: over(1000),
      more: [-90, -12],
    },
  ])

  it('is at its loudest at once when it is here, and swells when it is far away', async () => {
    const top = async (distance: number): Promise<number> => {
      const all = levels(await layered({ kind: 'burst', size: 0.8, rumble: 0.8, distance }))
      const most = all.reduce((best, level, n) => (level > all[best] ? n : best), 0)
      return most * 0.005
    }
    expect(await top(0)).toBeLessThan(0.05)
    expect(await top(1)).toBeGreaterThan(0.08)
  })

  it('rolls on duller the further away the walls are that it comes back from', async () => {
    const roll = { kind: 'burst', size: 0.8, hardness: 0.5, rumble: 0.8, crackle: 0 }
    const sound = await layered(roll)
    const high = (from: number): number => over(200)(part(sound, from, from + 0.5))
    expect(high(0.5) - high(5)).toBeGreaterThan(6)
  })

  it('is the hollow between two hands where it is small, and a blow to the ground where it is not', async () => {
    /** What lies low in it against what lies where two cupped hands sound, in dB. */
    const low = async (size: number): Promise<number> => {
      const sound = await layered({ kind: 'burst', size, hardness: 0.6, rumble: 0, crackle: 0 })
      return band(sound, 40, 500) - band(sound, 700, 4000)
    }
    expect(await low(0.12)).toBeLessThan(-12)
    expect(await low(0.5)).toBeGreaterThan(6)
  })

  it('is a blow from near by and a swell from far away, as it comes by many ways', async () => {
    /** When it is loudest, in seconds. */
    const loudestAt = async (distance: number): Promise<number> => {
      const blast = { kind: 'burst', size: 0.8, distance, rumble: 0, crackle: 0 }
      const all = levels(await layered(blast))
      return 0.005 * all.indexOf(Math.max(...all))
    }
    expect(await loudestAt(0)).toBeLessThan(0.05)
    expect(await loudestAt(0.8)).toBeGreaterThan(0.15)
  })

  it('rolls in several waves where it is thunder from far away', async () => {
    const thunder = { kind: 'burst', size: 1, distance: 0.9, rumble: 1, crackle: 0 }
    for (const seed of [1, 2, 3]) {
      const sound = await rendered({ seed, layers: { one: thunder } })
      let [waves, low, top] = [0, -Infinity, -Infinity]
      for (let at = 0; at < 7; at += 0.25) {
        const level = decibels(part(sound, at, at + 0.25).mid)
        // Up by 3 dB from where it had sunk to is another wave, once it has sunk by as much.
        if (level > low + 3) {
          if (low < top - 3) waves += 1
          ;[low, top] = [level, level]
        }
        low = Math.min(low, level)
        top = Math.max(top, level)
      }
      expect(waves, `seed ${seed}`).toBeGreaterThanOrEqual(2)
    }
  })

  it('takes no more room than it is heard for, however long its push has grown', async () => {
    /** So many bursts of 80 ms, each two octaves under the last. */
    const sinking = (times: number): Promise<Heard> => {
      const repeat = { times, every: 0.1, climb: -24, vary: 0 }
      return layered({ kind: 'burst', seconds: 0.08, repeat })
    }
    let longest = 0
    const counted = new Proxy(Float32Array, {
      construct(samples, given: unknown[], made) {
        if (typeof given[0] === 'number') longest = Math.max(longest, given[0])
        return Reflect.construct(samples, given, made) as Float32Array
      },
    })
    vi.stubGlobal('Float32Array', counted)
    // The push of the eighth lasts for more than half a minute.
    await sinking(8).finally(() => vi.unstubAllGlobals())
    expect(longest).toBeGreaterThan(0)
    expect(longest).toBeLessThan(2 * RATE)
    const { mid } = await sinking(200)
    expect(mid.every(Number.isFinite)).toBe(true)
  })
})

describe('a tone', () => {
  const held = { kind: 'tone', seconds: 1, pitch: 300, brightness: 1 }
  /** The pitch of each of many short stretches, lowest to highest, in semitones. */
  const sway = (sound: Heard): number => {
    const pitches = Array.from({ length: 36 }, (_, n) =>
      pitch(part(sound, 0.05 + n * 0.025, 0.1 + n * 0.025)),
    )
    return 12 * (Math.max(...pitches) - Math.min(...pitches))
  }
  /** How often a second a level or a pitch turns from under its middle to over it. */
  const turns = (values: readonly number[], seconds: number): number => {
    const middle = (Math.min(...values) + Math.max(...values)) / 2
    let count = 0
    for (let n = 1; n < values.length; n += 1) {
      if (values[n - 1] < middle && values[n] >= middle) count += 1
    }
    return count / seconds
  }
  const inner = (sound: Heard): Heard => part(sound, 0.1, 0.9)

  turnsOf(KINDS.tone.handles, held, [
    {
      handle: 'wave',
      says: 'a square has a third harmonic and a sine has none',
      from: { wave: 'sine', brightness: 0.4 },
      to: { wave: 'square' },
      measure: (sound) => harmonic(sound, 300, 3),
      more: [40, 300],
    },
    {
      handle: 'pitch',
      says: 'an octave up is twice as high',
      from: { pitch: 'A4' },
      to: { pitch: 'A5' },
      measure: pitch,
      more: [0.99, 1.01],
    },
    {
      handle: 'steps',
      says: 'it stands still on its way instead of gliding',
      from: { pitch: ['C4', 'C5', 'C6'] },
      to: { pitch: ['C4', 'C5', 'C6'], steps: true },
      measure: (sound) => -Math.abs(pitch(part(sound, 0.05, 0.12)) - pitch(part(sound, 0.22, 0.3))),
      more: [0.2, 1],
    },
    {
      handle: 'brightness',
      says: 'bright has more above than dull',
      from: { wave: 'saw', brightness: 0.1 },
      to: { wave: 'saw', brightness: 0.9 },
      measure: over(1500),
      more: [12, 80],
    },
    {
      handle: 'wobble',
      says: 'its pitch sways',
      from: { wobble: 0, wobbleRate: 2 },
      to: { wobble: 0.5, wobbleRate: 2 },
      measure: sway,
      more: [4, 8],
    },
    {
      handle: 'wobbleRate',
      says: 'it sways as often as it says',
      from: { wobble: 0.4, wobbleRate: 2.5 },
      to: { wobble: 0.4, wobbleRate: 7.5 },
      measure: (sound) =>
        turns(
          Array.from({ length: 160 }, (_, n) =>
            pitch(part(sound, 0.1 + n * 0.005, 0.12 + n * 0.005)),
          ),
          0.8,
        ),
      more: [3.7, 6.3],
    },
    {
      handle: 'flutter',
      says: 'its level sways down to nothing',
      from: { flutter: 0, flutterRate: 5 },
      to: { flutter: 1, flutterRate: 5 },
      measure: (sound) => {
        const all = levels(inner(sound))
        return Math.max(...all) - Math.min(...all)
      },
      more: [20, 120],
    },
    {
      handle: 'flutterRate',
      says: 'its level sways as often as it says',
      from: { flutter: 0.8, flutterRate: 5 },
      to: { flutter: 0.8, flutterRate: 15 },
      measure: (sound) => turns(levels(inner(sound)), 0.8),
      more: [8.5, 11.5],
    },
    {
      handle: 'metal',
      says: 'it has tones that are no harmonics',
      from: { metal: 0 },
      to: { metal: 1 },
      measure: (sound) => {
        const { power, step } = spectrum(sound.mid, RATE)
        let sum = 0
        for (let k = Math.ceil(330 / step); k < 4000 / step; k += 1) {
          const ratio = (k * step) / 300
          if (Math.abs(ratio - Math.round(ratio)) > 0.1) sum += power[k]
        }
        return 10 * Math.log10(sum + 1e-20)
      },
      more: [30, 200],
    },
    {
      handle: 'voices',
      says: 'many are not one sound in the middle',
      from: { voices: 0 },
      to: { voices: 1 },
      measure: (sound) => -likeness(sound),
      more: [0.1, 2],
    },
    {
      handle: 'pluck',
      says: 'it dies away the sooner',
      from: { pluck: 0.2 },
      to: { pluck: 0.9 },
      measure: ringing,
      more: [-9, -1.5],
    },
  ])

  it('has the harmonics its wave is known by', async () => {
    const of = async (wave: string, which: number): Promise<number> =>
      harmonic(await layered({ ...held, wave }), 300, which)
    // A saw falls as 1/n, a square has the odd ones of it, a triangle the odd ones as 1/n²,
    // and a pulse that is up for 0.22 of its cycle has sin(0.22πn)/n.
    expect(await of('saw', 2)).toBeCloseTo(-6, 0)
    expect(await of('saw', 3)).toBeCloseTo(-9.5, 0)
    expect(await of('square', 3)).toBeCloseTo(-9.5, 0)
    expect(await of('square', 2)).toBeLessThan(-40)
    expect(await of('triangle', 3)).toBeCloseTo(-19.1, 0)
    expect(await of('triangle', 2)).toBeLessThan(-40)
    expect(await of('pulse', 2)).toBeCloseTo(-2.3, 0)
    expect(await of('pulse', 3)).toBeCloseTo(-6.8, 0)
  })

  it('is plain as a sine up to 0.6, and the richer the further it goes above', async () => {
    const second = async (brightness: number): Promise<number> =>
      harmonic(await layered({ ...held, wave: 'sine', brightness }), 300, 2)
    expect(await second(0.6)).toBeLessThan(-60)
    const [more, most] = [await second(0.8), await second(1)]
    expect(more).toBeGreaterThan(-15)
    expect(most).toBeGreaterThan(more + 5)
  })

  it('is out of tune with itself by some cents where it is many', async () => {
    /** How far around its pitch its power lies, in cents. */
    const spread = async (voices: number): Promise<number> => {
      const sound = await layered({ ...held, brightness: 0.6, voices, width: 0, seconds: 2.7 })
      const { power, step } = spectrum(sound.mid, RATE)
      let [sum, far] = [0, 0]
      for (let k = Math.ceil(280 / step); k < 320 / step; k += 1) {
        sum += power[k]
        far += power[k] * (1200 * Math.log2((k * step) / 300)) ** 2
      }
      return Math.sqrt(far / sum)
    }
    expect(await spread(0)).toBeLessThan(3)
    expect(await spread(0.3)).toBeGreaterThan(6)
    expect(await spread(1)).toBeGreaterThan(12)
    expect(await spread(1)).toBeLessThan(40)
  })

  it('wavers a little and never evenly where a few voices are high, and does not tremble', async () => {
    for (const [pitch, voices] of [
      [600, 0.35],
      [900, 0.2],
      [900, 0.5],
      [1866, 0.35],
      [3500, 0.4],
    ]) {
      const held = { kind: 'tone', pitch, voices, seconds: 4 }
      const all = levels(part(await layered(held), 0.1, 3.9))
      const middle = all.reduce((sum, y) => sum + y, 0) / all.length
      const inOrder = [...all].sort((a, b) => a - b)
      const [low, high] = [0.05, 0.95].map((share) => inOrder[Math.floor(share * all.length)])
      expect(high - low, `${voices} at ${pitch}`).toBeGreaterThan(0.8)
      expect(high - low, `${voices} at ${pitch}`).toBeLessThan(4)
      // How often it comes up through its middle, in a second.
      const ups = all.filter((y, n) => n > 0 && y >= middle && all[n - 1] < middle)
      expect(ups.length / 3.8, `${voices} at ${pitch}`).toBeLessThan(6)
    }
  })

  it('rings as a bell though it does so for only a moment of a long move', async () => {
    const metal = Array.from({ length: 33 }, (_, n) => (n === 1 ? 1 : 0))
    const sound = await layered({ kind: 'tone', pitch: 400, metal, seconds: 3.2 })
    // A tenth of a second from one point to the next, and 2.756 is the first tone of a bar over its pitch.
    expect(harmonic(part(sound, 0.05, 0.15), 400, 2.756)).toBeGreaterThan(-12)
    expect(harmonic(part(sound, 1.05, 1.15), 400, 2.756)).toBeLessThan(-40)
  })

  it('leans to no side, however many it is and however metal', async () => {
    for (const metal of [0, 1]) {
      // Two of them, three, and so on to seven.
      for (const voices of [0.15, 0.3, 0.5, 0.7, 0.85, 1]) {
        const { left, right } = await layered({ ...held, wave: 'saw', voices, metal })
        expect(Math.abs(decibels(left) - decibels(right))).toBeLessThan(1)
      }
    }
  })

  it('leans to no side where a few of its voices are high, or climb', async () => {
    for (const pitch of [1866, [300, 2400]]) {
      for (const voices of [0.1, 0.3, 0.45]) {
        const { left, right } = await layered({ kind: 'tone', pitch, voices, seconds: 2 })
        const leans = Math.abs(decibels(left) - decibels(right))
        expect(leans, `${voices} at ${String(pitch)}`).toBeLessThan(1)
      }
    }
  })

  it('comes in over some milliseconds where it is held, and at once where it is plucked', async () => {
    /** How far up it is in its first millisecond, in dB of its loudest. */
    const first = async (pluck: number): Promise<number> => {
      const { left } = await layered({ kind: 'tone', pitch: 3000, pluck, seconds: 0.1, width: 0 })
      const most = (x: Float32Array): number => x.reduce((top, y) => Math.max(top, Math.abs(y)), 0)
      return 20 * Math.log10(most(left.subarray(0, RATE / 1000)) / most(left))
    }
    expect(await first(0)).toBeLessThan(-9)
    expect(await first(0.9)).toBeGreaterThan(-3)
  })

  it('is noise that goes up with its pitch, where noise is its wave', async () => {
    const at = async (pitch: number): Promise<number> =>
      bright(await layered({ kind: 'tone', wave: 'noise', pitch, seconds: 1 }))
    expect((await at(1600)) - (await at(100))).toBeGreaterThan(1)
  })

  it('folds nothing back from over the top of the rate', async () => {
    const sound = await layered({ ...held, wave: 'saw', pitch: 3100 })
    // What a naive saw of 3100 Hz would fold back at 24 kHz lies between its harmonics.
    const harmonics = band(sound, 3000, 3200)
    expect(band(sound, 500, 2800) - harmonics).toBeLessThan(-45)
    expect(band(sound, 3400, 5900) - harmonics).toBeLessThan(-45)
  })

  it('ends on the pitch it glides to', async () => {
    const sound = await layered({ ...held, pitch: ['A3', 'A5'] })
    expect(tone(part(sound, 0, 0.06))).toBeLessThan(260)
    expect(tone(part(sound, 0.92, 0.98))).toBeGreaterThan(780)
    // An even glide is half way by its interval, and not by its hertz, at half time.
    expect(tone(part(sound, 0.47, 0.53))).toBeGreaterThan(410)
    expect(tone(part(sound, 0.47, 0.53))).toBeLessThan(470)
  })

  it('is plucked again at each new pitch, and held where one comes twice', async () => {
    const jumps = { pitch: [500, 750, 750, 1000], steps: true, pluck: 0.5, seconds: 1.2 }
    const sound = await layered({ kind: 'tone', ...jumps })
    const [first, second, same, last] = [0, 0.3, 0.6, 0.9].map((at) =>
      decibels(part(sound, at + 0.01, at + 0.04).mid),
    )
    expect(second).toBeCloseTo(first, 0)
    expect(last).toBeCloseTo(first, 0)
    // Such a pluck falls 60 dB in half a second.
    expect(same).toBeLessThan(first - 30)
  })

  it('is brightest when it is plucked, and as metal loses its highest tones first', async () => {
    const saw = await layered({ kind: 'tone', wave: 'saw', pitch: 200, pluck: 0.5 })
    expect(over(2000)(part(saw, 0.35, 0.4))).toBeLessThan(over(2000)(part(saw, 0.01, 0.06)) - 5)
    const bell = await layered({ kind: 'tone', pitch: 300, metal: 1, pluck: 0.4 })
    /** The tone of a bar at 8.93 times its pitch against the one at 2.76. */
    const high = (from: number): number => {
      const now = part(bell, from, from + 0.15)
      return band(now, 2600, 2760) - band(now, 780, 870)
    }
    expect(high(0.5)).toBeLessThan(high(0.01) - 10)
  })

  it('has gone round a whole number of times when its loop has', async () => {
    // As it is written, 333.25 Hz would be an eighth of a cycle short after a second and a half.
    for (const more of [{}, { voices: 0.6 }, { wobble: 0.3, wobbleRate: 1.3 }, { metal: 1 }]) {
      const one = { kind: 'tone', pitch: 333.25, ...more }
      joins(await rendered({ loop: true, seconds: 1.5, layers: { one } }))
    }
    // Two and a quarter times up and down would end at its loudest and begin half way down.
    const beats = { kind: 'tone', pitch: 333.25, flutter: 1, flutterRate: 1.5 }
    const sound = await rendered({ loop: true, seconds: 1.5, layers: { beats } })
    const [end, start] = [part(sound, 1.48, 1.5), part(sound, 0, 0.02)]
    expect(Math.abs(decibels(end.mid) - decibels(start.mid))).toBeLessThan(2)
  })

  it('is plucked over what is left of it from the round before', async () => {
    // It falls 60 dB in 2.4 s, so a third of it is still there when the round of 0.4 s is over.
    const one = { kind: 'tone', pitch: 4000, pluck: 0.1 }
    const { mid } = await rendered({ loop: true, seconds: 0.4, layers: { one } })
    const round = [...mid.subarray(mid.length - 120), ...mid.subarray(0, 120)]
    const each = Array.from({ length: 10 }, (_, n) =>
      decibels(Float32Array.from(round.slice(24 * n, 24 * n + 24))),
    )
    for (const level of each) expect(level).toBeGreaterThan(each[0] - 1)
    expect(each[9]).toBeGreaterThan(each[0] + 6)
  })
})
