// One thing that hits another. What is measured is what tells a glass from a
// plank and a hammer from a hand: where the tones lie and how long each of
// them lasts, how many of them the touch sets going, and that a thing is the
// same thing each time it is hit, though no two hits are the same.

import { describe, expect, it } from 'vitest'

import { KINDS } from '../sound'
import { MATERIALS } from '../sound/materials'
import {
  band,
  bright,
  type Heard,
  lasting,
  layered,
  levels,
  octaves,
  onsets,
  over,
  part,
  RATE,
  strongest,
  tone,
  turnsOf,
} from './sound-support'

const ringing = (sound: Heard): number => octaves(lasting(sound))

/** How strong the tone at a frequency is, in dB. */
const at = (sound: Heard, hz: number): number => band(sound, hz * 0.96, hz * 1.04)

/** How often a sound gets louder by 3 dB or more: once for a hit, and once more for each thing that follows it. */
function rises(sound: Heard): number {
  let count = 0
  let low = -90
  let up = false
  for (const level of levels(sound)) {
    if (up && level < low) up = false
    if (!up && level > low + 3 && level > -60) {
      count += 1
      up = true
    }
    low = up ? Math.max(low, level) : Math.min(low, level)
    if (up && level < low - 0.5) {
      up = false
      low = level
    }
  }
  return count
}

describe('something struck', () => {
  turnsOf(KINDS.struck.handles, { kind: 'struck' }, [
    {
      handle: 'material',
      says: 'metal rings much longer than wood',
      from: { material: 'wood' },
      to: { material: 'metal' },
      measure: ringing,
      more: [2, 7],
    },
    {
      handle: 'size',
      says: 'a large thing is lower than a small one',
      from: { size: 0.2 },
      to: { size: 0.8 },
      measure: bright,
      more: [-6, -1.2],
    },
    {
      handle: 'pitch',
      says: 'two octaves up is four times as high',
      from: { material: 'metal', pitch: 'C4' },
      to: { material: 'metal', pitch: 'C6' },
      measure: (sound) => octaves(tone(sound)),
      more: [1.9, 2.1],
    },
    {
      handle: 'hardness',
      says: 'a hammer is brighter than a hand',
      from: { hardness: 0.1 },
      to: { hardness: 0.95 },
      measure: over(2000),
      more: [10, 60],
    },
    {
      handle: 'ring',
      says: 'what is free rings longer than what is held',
      from: { material: 'metal', ring: 0 },
      to: { material: 'metal', ring: 1 },
      measure: ringing,
      more: [2, 8],
    },
    {
      handle: 'hollow',
      says: 'a box is lower than a block',
      from: { hollow: 0 },
      to: { hollow: 1 },
      measure: bright,
      more: [-3, -0.4],
    },
    {
      handle: 'rattle',
      says: 'loose parts go on hitting after the hit',
      from: { rattle: 0, ring: 0.2 },
      to: { rattle: 1, ring: 0.2 },
      measure: rises,
      more: [4, 60],
    },
    {
      handle: 'bend',
      says: 'the pitch falls after the hit',
      from: { material: 'skin', pitch: 60, bend: 0, ring: 0.9, hardness: 0.3 },
      to: { material: 'skin', pitch: 60, bend: 1, ring: 0.9, hardness: 0.3 },
      measure: (sound) => bright(part(sound, 0, 0.04)) - bright(part(sound, 0.15, 0.4)),
      more: [0.7, 3],
    },
  ])

  it.each([
    // What a free bar and the rim of a glass ring in, as multiples of their lowest tone.
    { thing: 'a bar of metal', of: { material: 'metal', hollow: 0 }, second: 2.756, third: 5.404 },
    { thing: 'a bell of it', of: { material: 'metal', hollow: 1 }, second: 2.32, third: 4.25 },
    { thing: 'a glass', of: { material: 'glass', hollow: 0 }, second: 2.32, third: 4.25 },
  ])('rings in tones that are no harmonics: $thing', async ({ of, second, third }) => {
    const hit = { kind: 'struck', size: 0.1, pitch: 600, ring: 0.8, hardness: 0.9, ...of }
    const rings = part(await layered(hit), 0.01, 0.6)
    expect(Math.abs(strongest(rings, 900, 2000) / 600 / second - 1)).toBeLessThan(0.03)
    expect(Math.abs(strongest(rings, 2000, 3800) / 600 / third - 1)).toBeLessThan(0.03)
  })

  it('booms where it is hollow, as the air in it sounds under its walls', async () => {
    // A log of this size sounds at 171 Hz, and the walls of a barrel of it at 120.
    const under = async (hollow: number): Promise<number> => {
      const hit = await layered({ kind: 'struck', material: 'wood', size: 0.7, hollow })
      return band(hit, 20, 105) - band(hit, 20, RATE / 2)
    }
    expect(await under(0)).toBeLessThan(-25)
    expect(await under(1)).toBeGreaterThan(-6)
  })

  it('rings the longer the less its material loses, whatever its size', async () => {
    const lasts = new Map<string, number>()
    for (const material of ['wood', 'plastic', 'stone', 'ceramic', 'glass', 'metal']) {
      // The same tone of each, so that only what it is made of differs.
      lasts.set(material, lasting(await layered({ kind: 'struck', material, pitch: 1000 })))
    }
    const of = (material: string): number => lasts.get(material) ?? NaN
    expect(of('plastic')).toBeLessThan(of('stone'))
    expect(of('wood')).toBeLessThan(of('ceramic'))
    expect(of('stone')).toBeLessThan(of('ceramic'))
    expect(of('ceramic')).toBeLessThan(of('glass'))
    expect(of('glass')).toBeLessThan(of('metal'))
  })

  it('loses its high tones before its low ones', async () => {
    /** How much more of the top than of the bottom is gone between two moments, in dB. */
    const darker = async (layer: object, early: number, late: number): Promise<number> => {
      const sound = await layered({ kind: 'struck', hardness: 0.9, ...layer })
      const tilt = (from: number): number =>
        band(part(sound, from, from + 0.02), 3000, 9000) -
        band(part(sound, from, from + 0.02), 150, 800)
      return tilt(early) - tilt(late)
    }
    expect(await darker({ material: 'wood', size: 0.6 }, 0, 0.03)).toBeGreaterThan(4)
    expect(await darker({ material: 'metal', size: 0.6 }, 0, 0.5)).toBeGreaterThan(12)
    expect(await darker({ material: 'skin', size: 0.6, ring: 0.8 }, 0, 0.06)).toBeGreaterThan(10)
  })

  it.each(MATERIALS)(
    'rings in more of its high tones the harder it is hit, if it is of %s',
    async (material) => {
      /** How much lies over the lowest tone of a thing, in dB of the whole, for a few hits. */
      const high = async (hardness: number, pitch: number): Promise<number> => {
        const hit = { kind: 'struck', material, pitch, hardness }
        let sum = 0
        for (const variation of [0, 1, 2]) {
          sum += over(1.5 * pitch)(await layered(hit, { variation })) / 3
        }
        return sum
      }
      const [hand, stick, hammer] = [
        await high(0.2, 800),
        await high(0.5, 800),
        await high(0.8, 800),
      ]
      expect(stick - hand, 'a stick against a hand').toBeGreaterThan(4)
      expect(hammer - stick, 'a hammer against a stick').toBeGreaterThan(4)
      // A hand is too slow for a small thing: it sets next to nothing going but the lowest tone.
      expect(await high(0.2, 2000), 'a hand on a small thing').toBeLessThan(-21)
    },
  )

  it('rings in the same tones however softly it is hit', async () => {
    const lid = { kind: 'struck', material: 'metal', size: 0.2, ring: 0.3 }
    const [soft, hard] = [
      strongest(await layered({ ...lid, hardness: 0 })),
      strongest(await layered({ ...lid, hardness: 0.6 })),
    ]
    expect(octaves(soft)).toBeCloseTo(octaves(hard), 1)
  })

  it('grates for a moment where the two meet', async () => {
    // All its other tones lie higher than anything that can be heard here.
    const hit = await layered({ kind: 'struck', material: 'metal', size: 0.1, pitch: 8000 })
    const under = (from: number): number => {
      const now = part(hit, from, from + 0.01)
      return band(now, 300, 6000) - at(now, 8000)
    }
    expect(under(0)).toBeGreaterThan(-35)
    expect(under(0.05)).toBeLessThan(under(0) - 8)
  })

  it('beats where it is round, and dies evenly where it is a skin', async () => {
    /** How far a tone strays from an even fall, in dB. */
    const strays = async (material: string, pitch: number): Promise<number> => {
      const sound = await layered({ kind: 'struck', material, size: 0.1, pitch, ring: 1 })
      const falls = Array.from({ length: 20 }, (_, n) =>
        at(part(sound, 0.05 * (n + 1), 0.05 * (n + 2)), pitch),
      )
      const even = (falls[19] - falls[0]) / 19
      return Math.max(...falls.map((level, n) => Math.abs(level - falls[0] - n * even)))
    }
    expect(await strays('glass', 1000)).toBeGreaterThan(4)
    expect(await strays('skin', 100)).toBeLessThan(1)
  })

  it('is one thing however often it is hit, and never hit the same way twice', async () => {
    const bar = { kind: 'struck', material: 'metal', size: 0.1, pitch: 'A5', hardness: 0.9 }
    const sound = await layered({ ...bar, hollow: 0, repeat: { times: 8, every: 0.4, vary: 0 } })
    const hits = Array.from({ length: 8 }, (_, n) => part(sound, 0.4 * n + 0.02, 0.4 * n + 0.35))
    // Its lowest tone, which is 880 Hz, and two over it: of one bar and not of eight.
    const tones = (hit: Heard): number[] => [
      strongest(hit, 800, 1300),
      strongest(hit, 2000, 3000),
      strongest(hit, 4000, 5500),
    ]
    const first = tones(hits[0])
    expect(first[0]).toBeCloseTo(880, -1)
    for (const hit of hits.slice(1)) {
      tones(hit).forEach((hz, n) => expect(Math.abs(hz / first[n] - 1)).toBeLessThan(0.004))
    }
    // Each is hit at another place of it, and so each rings in another mixture of the same tones.
    const mixed = hits.map((hit) => at(hit, first[2]) - at(hit, first[0]))
    const mean = mixed.reduce((sum, level) => sum + level / 8, 0)
    const strays = Math.sqrt(mixed.reduce((sum, level) => sum + (level - mean) ** 2 / 8, 0))
    expect(strays).toBeGreaterThan(2.5)
  })

  it('is heard as that one thing also where nothing says how unlike its hits are', async () => {
    const thing = { kind: 'struck', material: 'metal', size: 0.4, hardness: 0.4, ring: 0.2 }
    const sound = await layered({ ...thing, repeat: { times: 12, every: 0.3 } })
    // Its lowest tone lies near 1000 Hz, and the next one over 2000.
    const lows = onsets(sound).map(
      (from) => 12 * octaves(strongest(part(sound, from, from + 0.25), 600, 1600)),
    )
    expect(lows).toHaveLength(12)
    // Twelve things of one size, each its own, would lie a third and more apart.
    expect(Math.max(...lows) - Math.min(...lows)).toBeLessThan(3.5)
    expect(Math.max(...lows) - Math.min(...lows)).toBeGreaterThan(0.2)
  })

  it('is loose in many parts where it is large, and not in one that sings', async () => {
    const gate = { kind: 'struck', material: 'metal', size: 0.82, hardness: 0.8, ring: 0.2 }
    for (const variation of [0, 1, 2]) {
      // Once the gate itself is as good as over, what is heard is what is loose on it.
      const sound = await layered({ ...gate, rattle: 0.9 }, { variation })
      const loose = part(sound, 0.08, 0.4)
      const most = strongest(loose, 300, 8000)
      const line = band(loose, most * 2 ** -0.12, most * 2 ** 0.12)
      expect(line - band(loose, 300, 8000), `variation ${variation}`).toBeLessThan(-3)
    }
  })

  it('has no tone in what is loose on it where it is held still', async () => {
    const held = { kind: 'struck', material: 'metal', size: 0.4, hardness: 0.8, rattle: 0.6 }
    /** Milliseconds in which the last tick has fallen by 25 dB. */
    const last = async (ring: number): Promise<number> => {
      const all = levels(await layered({ ...held, ring }))
      const top = Math.max(...all)
      const loud = all.reduce((last, level, n) => (level > top - 25 ? n : last), 0)
      const over = all.findIndex((level, n) => n > loud && level < all[loud] - 25)
      return 5 * ((over < 0 ? all.length : over) - loud)
    }
    expect(await last(0)).toBeLessThan(35)
    expect(await last(0.3)).toBeGreaterThan(60)
  })
})
