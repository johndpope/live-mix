// What every handle keeps, whatever it is a handle of: at nothing it is not
// there, a hair above nothing it is hardly there, and between its ends there
// is no stretch in which turning it does nothing.

import { describe, expect, it } from 'vitest'

import {
  band,
  brightness,
  decibels,
  type Heard,
  layered,
  loudest,
  octaves,
  part,
  spectrum,
} from './sound-support'

/** How much of `two` is not in `one`, in dB of the whole of `one`. */
function added(one: Heard, two: Heard): number {
  let [rest, whole] = [0, 0]
  for (const side of ['left', 'right'] as const) {
    const [a, b] = [one[side], two[side]]
    for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
      rest += ((b[i] ?? 0) - (a[i] ?? 0)) ** 2
      whole += (a[i] ?? 0) ** 2
    }
  }
  return 10 * Math.log10(rest / whole + 1e-12)
}

describe('a handle that says how much there is of something', () => {
  it.each([
    { kind: 'struck', handle: 'rattle' },
    { kind: 'burst', handle: 'crackle' },
    { kind: 'blown', handle: 'whistle' },
    { kind: 'blown', handle: 'gust' },
    { kind: 'poured', handle: 'vessel' },
    { kind: 'poured', handle: 'foam' },
    { kind: 'humming', handle: 'air' },
    { kind: 'humming', handle: 'body' },
    { kind: 'walking', handle: 'wet' },
    { kind: 'walking', handle: 'scuff' },
    { kind: 'voiced', handle: 'breath' },
    { kind: 'voiced', handle: 'many' },
    { kind: 'tone', handle: 'metal' },
    { kind: 'tone', handle: 'flutter' },
  ])('begins at nothing: $handle of $kind', async ({ kind, handle }) => {
    const [none, hair] = [
      await layered({ kind, [handle]: 0 }),
      await layered({ kind, [handle]: 0.01 }),
    ]
    expect(added(none, hair)).toBeLessThan(-27)
  })
})

describe('the brightness of a tone', () => {
  it.each([110, 440, 1760])('goes up with every step of it, at %i Hz', async (pitch) => {
    const over: number[] = []
    for (const brightness of [0, 0.2, 0.4, 0.6, 0.8, 1]) {
      const saw = { kind: 'tone', wave: 'saw', seconds: 0.3, pitch, brightness }
      const sound = await layered(saw, { sampleRate: 48_000 })
      over.push(band(sound, 8000, 16_000) - band(sound, 0.5 * pitch, 1.5 * pitch))
    }
    const steps = over.slice(1).map((one, n) => one - over[n])
    const all = over[over.length - 1] - over[0]
    expect(all).toBeGreaterThan(20)
    // Five even steps are a fifth each. None of them is next to nothing.
    for (const step of steps) expect(step, steps.join(' ')).toBeGreaterThan(all / 25)
  })
})

describe('the speed of air', () => {
  it('is a breath of it at nothing, and not silence', async () => {
    const [breath, wind] = [
      await layered({ kind: 'blown', speed: 0 }),
      await layered({ kind: 'blown', speed: 0.5 }),
    ]
    expect(decibels(breath.mid)).toBeGreaterThan(-40)
    expect(octaves(brightness(wind)) - octaves(brightness(breath))).toBeGreaterThan(0.5)
  })
})

describe('the breath of a voice', () => {
  const voice = { kind: 'voiced', pitch: 200, roughness: 0, wobble: 0, width: 0 }

  it.each(['a', 'u'])('takes over with every step of it, in an %s', async (vowel) => {
    /** What lies between the tones of the voice, which is air, against the tones, in dB. */
    const air = async (breath: number): Promise<number> => {
      const { mid, rate } = await layered({ ...voice, vowel, breath, seconds: 2.7 })
      const { power, step } = spectrum(mid, rate)
      let [tones, rest] = [0, 0]
      for (let k = Math.ceil(150 / step); k < 3000 / step; k += 1) {
        const which = Math.round((k * step) / 200)
        if (Math.abs(k * step - 200 * which) < 2 + 0.6 * which) tones += power[k]
        else rest += power[k]
      }
      return 10 * Math.log10(rest / tones)
    }
    const all: number[] = []
    for (const breath of [0, 0.2, 0.4, 0.6, 0.8, 1]) all.push(await air(breath))
    // What is between the tones is all air at 1, and none of the steps there is next to nothing.
    all.slice(1).forEach((one, n) => {
      expect(one - all[n], `step ${n + 1}`).toBeGreaterThan(1.5)
    })
  })

  it('leaves a voice about as loud that turns to breath', async () => {
    const sound = await layered({ ...voice, breath: [0, 0, 1, 1], seconds: 3 })
    const [first, last] = [part(sound, 0.1, 0.9), part(sound, 2.1, 2.9)]
    expect(Math.abs(loudest(last) - loudest(first))).toBeLessThan(6)
  })
})

describe('how many throats there are', () => {
  it('begins at one, and the next comes in by degrees', async () => {
    // How wide it is goes by how many there are. Held at a point, only the throats are left.
    const of = (many: number) => layered({ kind: 'voiced', many, width: 0 })
    const one = await of(0)
    const others: number[] = []
    for (const many of [0.04, 0.08, 0.12]) others.push(added(one, await of(many)))
    expect(others[0]).toBeGreaterThan(-45)
    expect(others[0]).toBeLessThan(-12)
    expect(others[1]).toBeGreaterThan(others[0] + 3)
    expect(others[2]).toBeGreaterThan(others[1] + 3)
  })
})

describe('a knock that is higher than can be heard', () => {
  it('is nothing, also where its pitch falls after the hit', async () => {
    const climbs = { times: 4, every: 0.2, climb: 12 }
    const pip = { kind: 'struck', pitch: 6000, hollow: 0, bend: 0.5 }
    const sound = await layered({ ...pip, repeat: climbs })
    expect(sound.left.every((sample) => Number.isFinite(sample))).toBe(true)
    expect(decibels(sound.mid)).toBeGreaterThan(-60)
  })
})
