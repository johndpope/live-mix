// Throats. What is measured is what is known of them: that the pitch is the
// cords' and the vowel the mouth's, that a large mouth stands lower, and that
// a growl is a voice whose puffs are no longer alike.

import { describe, expect, it } from 'vitest'

import { KINDS } from '../sound'
import {
  apart,
  band,
  bright,
  decibels,
  type Heard,
  joins,
  layered,
  likeness,
  loudest,
  octaves,
  part,
  rendered,
  spectrum,
  strongest,
  tone,
  turnsOf,
} from './sound-support'

/** How much of it lies on the tones of one pitch and not between them, in dB of the whole. */
const onPitch =
  (pitch: number) =>
  ({ mid, rate }: Heard): number => {
    const { power, step } = spectrum(mid, rate)
    let [on, all] = [0, 0]
    for (let k = Math.ceil((0.4 * pitch) / step); k * step < 20 * pitch; k += 1) {
      const nth = (k * step) / pitch
      all += power[k]
      if (Math.abs(nth - Math.round(nth)) < 0.12) on += power[k]
    }
    return 10 * Math.log10(on / all)
  }

/** How far the pitch near `hz` strays, in semitones. */
const shakes =
  (hz: number) =>
  (sound: Heard): number => {
    const tones: number[] = []
    for (let at = 0.1; at + 0.12 < sound.seconds; at += 0.04) {
      tones.push(12 * octaves(strongest(part(sound, at, at + 0.12), hz * 0.7, hz * 1.4)))
    }
    return Math.max(...tones) - Math.min(...tones)
  }

/** How a mouth that says "a" stands to one that says "i", in dB: what lies where "i" has nothing against what lies where it has. */
const open = (sound: Heard): number => band(sound, 550, 1400) - band(sound, 1900, 3100)

/** A clear voice that holds still. */
const CLEAR = { roughness: 0, breath: 0, wobble: 0 }

describe('a throat', () => {
  turnsOf(KINDS.voiced.handles, { kind: 'voiced', seconds: 1 }, [
    {
      handle: 'pitch',
      says: 'two octaves up is four times as high',
      from: { ...CLEAR, pitch: 110, vowel: 'u' },
      to: { ...CLEAR, pitch: 440, vowel: 'u' },
      measure: (sound) => octaves(tone(sound)),
      more: [1.95, 2.05],
    },
    {
      handle: 'size',
      says: 'a giant is lower than a mouse at the same pitch',
      from: { ...CLEAR, pitch: 90, size: 0.2 },
      to: { ...CLEAR, pitch: 90, size: 1 },
      measure: bright,
      more: [-5, -1],
    },
    {
      handle: 'vowel',
      says: 'an "a" stands open where an "i" is shut',
      from: { ...CLEAR, vowel: 'i' },
      to: { ...CLEAR, vowel: 'a' },
      measure: open,
      more: [12, 60],
    },
    {
      handle: 'roughness',
      says: 'a growl has no clear pitch',
      from: { ...CLEAR, pitch: 120 },
      to: { ...CLEAR, pitch: 120, roughness: 1 },
      measure: onPitch(120),
      more: [-12, -1.5],
    },
    {
      handle: 'breath',
      says: 'what is all breath hisses and has no pitch',
      from: { ...CLEAR, pitch: 200 },
      to: { ...CLEAR, pitch: 200, breath: 1 },
      measure: onPitch(200),
      more: [-12, -2],
    },
    {
      handle: 'wobble',
      says: 'a voice that shakes goes up and down with its pitch',
      from: { ...CLEAR, pitch: 300, vowel: 'u', seconds: 2 },
      to: { ...CLEAR, pitch: 300, vowel: 'u', wobble: 1, seconds: 2 },
      measure: shakes(300),
      more: [1.5, 12],
    },
    {
      handle: 'many',
      says: 'one voice is in one place, and a crowd is all around',
      from: { many: 0 },
      to: { many: 0.5 },
      measure: likeness,
      more: [-1, -0.2],
    },
  ])

  it('lets its vowel out where a grown mouth does', async () => {
    // A low voice has a tone every 90 Hz, so that the bands of the mouth show.
    const at = async (vowel: string, low: number, high: number): Promise<number> =>
      strongest(
        await layered({ kind: 'voiced', ...CLEAR, pitch: 90, vowel, seconds: 1.5 }),
        low,
        high,
      )
    expect(await at('a', 400, 1000)).toBeGreaterThan(540)
    expect(await at('a', 400, 1000)).toBeLessThan(830)
    expect(await at('i', 150, 1000)).toBeLessThan(420)
    expect(await at('i', 1500, 2700)).toBeGreaterThan(1900)
    expect(await at('u', 150, 1000)).toBeLessThan(420)
  })

  it('opens its mouth where its voice goes over what it says', async () => {
    const large = { kind: 'voiced', ...CLEAR, size: 0.8, pitch: 400, vowel: 'i' }
    const sound = await layered(large)
    expect(band(sound, 380, 420)).toBeGreaterThan(band(sound, 20, 12_000) - 3)
  })

  it('goes from one vowel to the next', async () => {
    const meow = await layered({ kind: 'voiced', ...CLEAR, vowel: ['i', 'a'], seconds: 1 })
    expect(open(part(meow, 0.8, 0.98)) - open(part(meow, 0.02, 0.2))).toBeGreaterThan(8)
  })

  it('falls as its pitch does', async () => {
    const sigh = await layered({
      kind: 'voiced',
      ...CLEAR,
      pitch: [440, 220],
      vowel: 'u',
      seconds: 2,
    })
    const [first, last] = [part(sigh, 0.05, 0.3), part(sigh, 1.7, 1.95)].map((one) => tone(one))
    expect(octaves(last) - octaves(first)).toBeGreaterThan(-1)
    expect(octaves(last) - octaves(first)).toBeLessThan(-0.7)
  })

  it('beats at half its pitch where it growls, as every second puff fails', async () => {
    /** How far a tone half way between its first and its second stands over the noise beside it, in dB. */
    const half = async (roughness: number): Promise<number> => {
      const voice = await layered({ kind: 'voiced', ...CLEAR, pitch: 160, roughness, seconds: 2 })
      const around = (nth: number): number => band(voice, (nth - 0.04) * 160, (nth + 0.04) * 160)
      return around(1.5) - Math.max(around(1.34), around(1.66))
    }
    expect(await half(0)).toBeLessThan(1)
    expect(await half(0.5)).toBeGreaterThan(3)
  })

  it('is a whistle where it is too high for cords', async () => {
    const bird = await layered({ kind: 'voiced', ...CLEAR, pitch: 3000, size: 0.1, seconds: 0.5 })
    expect(tone(bird) / 3000).toBeCloseTo(1, 1)
    expect(band(bird, 2700, 3300) - band(bird, 5000, 11_000)).toBeGreaterThan(20)
  })

  it('still cries with all its tones where a person could only whistle, if it is small', async () => {
    /** How the second tone of a cry at 1200 Hz stands to its first, in dB. */
    const second = async (size: number): Promise<number> => {
      const cry = await layered({ kind: 'voiced', ...CLEAR, pitch: 1200, size, seconds: 0.5 })
      return band(cry, 2300, 2500) - band(cry, 1100, 1300)
    }
    // Short cords open and shut the sooner: a gull at this pitch is no flute, and no dull cry either.
    expect(await second(0.3)).toBeGreaterThan(-8)
    expect(await second(0.5)).toBeLessThan(-30)
  })

  it('has a pitch for every one of a crowd, and not one for all of them', async () => {
    const crowd = { kind: 'voiced', ...CLEAR, pitch: 200, vowel: 'u', many: 0.7, seconds: 2 }
    const sound = await layered(crowd)
    // A call goes up by half of its pitch at most: what is over that is somebody else.
    expect(band(sound, 300, 420) - band(sound, 100, 420)).toBeGreaterThan(-4)
  })

  it('has as many of a crowd on one side as on the other, whoever they are', async () => {
    for (const seed of [4, 5, 6]) {
      const voices = { kind: 'voiced', many: 0.7, vowel: ['a', 'e', 'o'], seconds: 3 }
      const { left, right } = await rendered({ seed, layers: { voices } })
      expect(Math.abs(decibels(left) - decibels(right))).toBeLessThan(2)
    }
  })

  it('has an "s" now and then between its vowels where it is a crowd', async () => {
    const talk = { kind: 'voiced', many: 0.6, vowel: ['a', 'e', 'o', 'i'], seconds: 3 }
    const crowd = await layered(talk)
    const hisses = Array.from({ length: 59 }, (_, n) => {
      const now = part(crowd, n / 20, (n + 1) / 20)
      return band(now, 5000, 9000) - band(now, 100, 3000)
    })
    // What cords send up there through a mouth is 35 dB and more under the rest of it.
    expect(Math.max(...hisses)).toBeGreaterThan(-28)
  })

  it('hisses where teeth do, and not at the top of what a file holds', async () => {
    const talk = { kind: 'voiced', many: 0.8, vowel: ['a', 'e', 'o'], seconds: 2 }
    const crowd = await layered(talk, { sampleRate: 48_000 })
    expect(band(crowd, 5000, 10_000) - band(crowd, 12_000, 20_000)).toBeGreaterThan(5)
  })

  it('never stops talking where it is a crowd', async () => {
    const crowd = await layered({ kind: 'voiced', many: 0.7, vowel: ['a', 'e', 'o'], seconds: 3 })
    expect(decibels(crowd.mid)).toBeGreaterThan(-50)
    for (let at = 0; at < 3; at += 0.25) {
      expect(decibels(part(crowd, at, at + 0.25).mid)).toBeGreaterThan(decibels(crowd.mid) - 8)
    }
  })

  it('goes round with no seam, one or many', async () => {
    for (const many of [0, 0.4]) {
      const voices = { kind: 'voiced', pitch: 141, many, roughness: 0.3, wobble: 0.5 }
      const sound = await rendered({ loop: true, seconds: 3, layers: { voices } })
      expect(decibels(sound.mid)).toBeGreaterThan(-50)
      joins(sound)
    }
  })

  it.each([
    { vowel: ['a', 'i', 'u'], why: 'the last goes on into the first' },
    {
      vowel: ['a', 'i', 'u', 'a'],
      why: 'and one that is written to come back does not stand still',
    },
  ])('goes round with its vowels, $vowel: $why', async ({ vowel }) => {
    const voice = { kind: 'voiced', ...CLEAR, vowel }
    const sound = await rendered({ loop: true, seconds: 3, layers: { voice } })
    // A third of the loop from one to the next, so a tenth of a second changes little.
    expect(Math.abs(bright(part(sound, 2.9, 3)) - bright(part(sound, 0, 0.1)))).toBeLessThan(0.2)
    const stands = [0, 1, 2].map((at) => open(part(sound, at, at + 0.1)))
    expect(stands[0] - stands[1]).toBeGreaterThan(8)
    expect(stands[2] - stands[1]).toBeGreaterThan(8)
  })

  it('calls otherwise in every variation, and as loud', async () => {
    const recipe = { layers: { one: { kind: 'voiced', seconds: 1 } } }
    const [first, again, other] = [
      await rendered(recipe),
      await rendered(recipe),
      await rendered(recipe, { variation: 1 }),
    ]
    expect(apart(first.left, again.left)).toBe(0)
    expect(apart(first.left, other.left)).toBeGreaterThan(0.02)
    expect(Math.abs(loudest(first) - loudest(other))).toBeLessThan(1)
  })
})
