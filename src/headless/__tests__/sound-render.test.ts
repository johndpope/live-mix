import { beforeAll, describe, expect, it, vi } from 'vitest'

import { STOCK_WASM_DEVICES } from '../../dsp/registry'
import { readRecipe, renderSound, type SoundRecipe } from '../sound'
import { readAssetsFromSource } from './support'
import {
  apart,
  band,
  brightness,
  decibels,
  type Heard,
  joins,
  lasting,
  layered,
  levels,
  likeness,
  loudest,
  octaves,
  onsets,
  part,
  RATE,
  rendered,
  rms,
  tone,
  truePeak,
} from './sound-support'

beforeAll(readAssetsFromSource)

// Seconds of sound take their time on a machine that has more to do.
vi.setConfig({ testTimeout: 30_000 })

/** A short clear tone, for what is measured by when it comes and how high it is. */
const PIP = { kind: 'tone', pitch: 1000, pluck: 0.85 }

/** One layer far louder than anything else, at the start: it alone decides how the file is scaled. */
const ANCHOR = { kind: 'tone', pitch: 400, seconds: 0.1, level: 12 }

/** What a layer measures beside the anchor, which holds still what the file is scaled by. */
async function beside(layer: object, from = 1): Promise<number> {
  const sound = await rendered({
    seconds: 4,
    layers: { anchor: ANCHOR, one: { at: from, ...layer } },
  })
  const anchor = loudest(part(sound, 0, 0.5))
  return loudest(part(sound, from - 0.05, 4)) - anchor + 12
}

describe('layers', () => {
  it('are equally loud at 0, whatever they are, and 12 dB under at -12', async () => {
    const kinds = {
      struck: { kind: 'struck', material: 'metal', width: 0.3 },
      thud: { kind: 'struck', material: 'skin', size: 0.9 },
      burst: { kind: 'burst', size: 0.7 },
      tone: { kind: 'tone', wave: 'saw', seconds: 0.5 },
      noise: { kind: 'tone', wave: 'noise', seconds: 0.5 },
      played: { kind: 'played', sound: 'mallets', notes: 'C4:0.4' },
      knocks: { kind: 'struck', repeat: { times: 4, every: 0.2 } },
    }
    for (const [name, layer] of Object.entries(kinds)) {
      const [plain, quiet] = [await beside(layer), await beside({ ...layer, level: -12 })]
      expect(Math.abs(plain), `${name} at 0 measures ${plain}`).toBeLessThan(1)
      expect(Math.abs(quiet + 12), `${name} at -12 measures ${quiet}`).toBeLessThan(1)
    }
  })

  it('are left as they were when another one changes', async () => {
    const two = (more: object) =>
      rendered({
        seconds: 2,
        layers: {
          loud: { kind: 'tone', seconds: 0.2, level: 12 },
          other: { kind: 'struck', at: 0.4, level: -10, ...more },
          kept: { kind: 'struck', material: 'glass', at: 1.2, level: -6, width: 0.5 },
        },
      })
    const [one, changed] = [
      await two({ material: 'wood', size: 0.9, ring: 0 }),
      await two({ material: 'stone', size: 0.3, ring: 0 }),
    ]
    expect(
      apart(
        one.left.subarray(0.45 * RATE, 0.8 * RATE),
        changed.left.subarray(0.45 * RATE, 0.8 * RATE),
      ),
    ).toBeGreaterThan(0.01)
    const last = (x: Float32Array): Float32Array => x.subarray(1.2 * RATE)
    expect(rms(last(one.left))).toBeGreaterThan(0.001)
    expect(apart(last(one.left), last(changed.left))).toBeLessThan(1e-6)
    expect(apart(last(one.right), last(changed.right))).toBeLessThan(1e-6)
  })

  it('are heard where they stand, and where they move to', async () => {
    const side = (sound: Heard): number => decibels(sound.right) - decibels(sound.left)
    const held = { kind: 'tone', seconds: 1, width: 0 }
    expect(side(await layered(held))).toBeCloseTo(0, 1)
    expect(side(await layered({ ...held, pan: 0.5 }))).toBeGreaterThan(4)
    expect(side(await layered({ ...held, pan: -1 }))).toBeLessThan(-60)
    const moved = await layered({ ...held, pan: [-1, 1] })
    expect(side(part(moved, 0, 0.2))).toBeLessThan(-8)
    expect(side(part(moved, 0.8, 1))).toBeGreaterThan(8)
  })

  it('are a point at no width and wide at 1', async () => {
    const struck = { kind: 'struck', material: 'metal' }
    expect(likeness(await layered({ ...struck, width: 0 }))).toBeGreaterThan(0.97)
    expect(likeness(await layered({ ...struck, width: 1 }))).toBeLessThan(0.8)
  })

  it('are cut off under and over, also where the cut moves', async () => {
    const noise = { kind: 'tone', wave: 'noise', pitch: 12_000, brightness: 1, seconds: 1 }
    const low = (sound: Heard): number => band(sound, 50, 400) - band(sound, 2000, 4000)
    const high = (sound: Heard): number => band(sound, 8000, 11_000) - band(sound, 500, 1000)
    const plain = await layered(noise)
    expect(low(await layered({ ...noise, lowCut: 1500 })) - low(plain)).toBeLessThan(-35)
    expect(high(await layered({ ...noise, highCut: 2000 })) - high(plain)).toBeLessThan(-35)
    const opens = await layered({ ...noise, highCut: [400, 12_000] })
    expect(high(part(opens, 0.8, 1)) - high(part(opens, 0, 0.2))).toBeGreaterThan(30)
  })

  it('come in, go out, swell and turn round', async () => {
    const held = { kind: 'tone', seconds: 1 }
    const faded = await layered({ ...held, fade: [0.4, 0.2] })
    expect(
      decibels(part(faded, 0.08, 0.12).mid) - decibels(part(faded, 0.5, 0.6).mid),
    ).toBeLessThan(-10)
    expect(
      decibels(part(faded, 0.95, 0.97).mid) - decibels(part(faded, 0.5, 0.6).mid),
    ).toBeLessThan(-10)
    const swell = await layered({ ...held, level: [-30, 0] })
    expect(decibels(part(swell, 0.9, 0.95).mid) - decibels(part(swell, 0.4, 0.45).mid)).toBeCloseTo(
      15,
      0,
    )
    const knock = { kind: 'struck', material: 'metal', seconds: 0.5 }
    const top = (sound: Heard): number => {
      const all = levels(sound)
      return all.indexOf(Math.max(...all)) * 0.005
    }
    expect(top(await layered(knock))).toBeLessThan(0.05)
    expect(top(await layered({ ...knock, reverse: true }))).toBeGreaterThan(0.4)
  })

  it('go through their own effects and no other', async () => {
    const echo = { device: 'tape-echo', params: {} }
    const at = async (layers: object): Promise<number> => {
      const sound = await rendered({ seconds: 3, layers })
      return decibels(part(sound, 1.5, 2.5).mid) - decibels(part(sound, 0, 0.1).mid)
    }
    const first = { ...PIP, pitch: 500 }
    const second = { ...PIP, pitch: 2000 }
    expect(await at({ first, second })).toBeLessThan(-60)
    expect(await at({ first: { ...first, effects: [echo] }, second })).toBeGreaterThan(-50)
    const sound = await rendered({
      seconds: 3,
      layers: { first: { ...first, effects: [echo] }, second },
    })
    const tail = part(sound, 1.2, 2.5)
    expect(band(tail, 450, 550) - band(tail, 1900, 2100)).toBeGreaterThan(20)
  })
})

describe('a layer that comes again', () => {
  const again = (repeat: object, more: object = {}) =>
    layered({ ...PIP, width: 0, ...more, repeat: { vary: 0, ...repeat } })

  it('comes as often as it says, as far apart as it says', async () => {
    const at = onsets(await again({ times: 5, every: 0.25 }))
    expect(at).toHaveLength(5)
    at.forEach((time, n) => {
      expect(time).toBeCloseTo(n * 0.25, 1)
    })
  })

  it('comes sooner and sooner', async () => {
    const at = onsets(await again({ times: 5, every: 0.4, quicken: 0.6 }))
    // 0.4, then 0.6 times the wait before: 0.4, 0.64, 0.784, 0.8704.
    const due = [0, 0.4, 0.64, 0.784, 0.8704]
    expect(at).toHaveLength(5)
    at.forEach((time, n) => {
      expect(Math.abs(time - due[n])).toBeLessThan(0.011)
    })
  })

  it('falls in level and climbs in pitch', async () => {
    const sound = await again({ times: 4, every: 0.3, fall: 5, climb: 3 })
    const each = [0, 1, 2, 3].map((n) => part(sound, n * 0.3, n * 0.3 + 0.2))
    each.slice(1).forEach((one, n) => {
      expect(loudest(one) - loudest(each[n])).toBeCloseTo(-5, 0)
      expect(12 * (octaves(tone(one)) - octaves(tone(each[n])))).toBeCloseTo(3, 0)
    })
  })

  it('is as loud as its first and all numbers, however much louder it gets each time', async () => {
    const pip = { ...PIP, seconds: 0.03, width: 0 }
    const once = await beside(pip)
    // The last of them would stand 960 dB over the first, 4776 and 995.
    for (const repeat of [
      { times: 41, fall: -24 },
      { times: 200, fall: -24 },
      { times: 200, fall: -5 },
    ]) {
      const louder = { ...pip, repeat: { ...repeat, every: 0.05, vary: 0 } }
      const sound = await layered(louder)
      expect(sound.mid.every(Number.isFinite), JSON.stringify(repeat)).toBe(true)
      const [before, last] = [2, 1].map((n) => {
        const at = 0.05 * (repeat.times - n)
        return loudest(part(sound, at, at + 0.03))
      })
      expect(last - before, JSON.stringify(repeat)).toBeCloseTo(-repeat.fall, 0)
    }
    for (const repeat of [
      { times: 41, fall: -24 },
      { times: 20, fall: -5, quicken: 0.95 },
      { times: 100, fall: -24, quicken: 0.97 },
    ]) {
      const louder = { ...pip, repeat: { ...repeat, every: 0.05 } }
      expect(Math.abs((await beside(louder)) - once), JSON.stringify(repeat)).toBeLessThan(1)
    }
  })

  it('stands at another place each time', async () => {
    const sides = async (spread: number): Promise<number[]> => {
      const sound = await again({ times: 8, every: 0.2, spread })
      return Array.from({ length: 8 }, (_, n) => {
        const one = part(sound, n * 0.2, n * 0.2 + 0.1)
        return decibels(one.right) - decibels(one.left)
      })
    }
    const still = await sides(0)
    expect(Math.max(...still) - Math.min(...still)).toBeLessThan(0.5)
    const apart = await sides(1)
    expect(Math.max(...apart)).toBeGreaterThan(4)
    expect(Math.min(...apart)).toBeLessThan(-4)
  })

  it('is never the same twice where it varies, and goes on until the sound ends', async () => {
    const sound = await rendered({
      seconds: 2,
      layers: {
        one: {
          kind: 'struck',
          material: 'wood',
          size: 0.5,
          ring: 0.2,
          repeat: { every: [0.2, 0.3], vary: 1 },
        },
      },
    })
    const at = onsets(sound)
    // Waits of 0.2 to 0.3 s fit 7 to 10 times into 2 s.
    expect(at.length).toBeGreaterThanOrEqual(7)
    expect(at.length).toBeLessThanOrEqual(11)
    const waits = at.slice(1).map((time, n) => time - at[n])
    expect(Math.max(...waits) - Math.min(...waits)).toBeGreaterThan(0.02)
    const highs = at.slice(0, -1).map((time) => octaves(brightness(part(sound, time, time + 0.08))))
    expect(Math.max(...highs) - Math.min(...highs)).toBeGreaterThan(0.1)
  })

  it('is as loud as one that comes once', async () => {
    const [once, often] = [
      await beside({ kind: 'struck' }),
      await beside({ kind: 'struck', repeat: { times: 12, every: 0.01 } }),
    ]
    expect(Math.abs(once - often)).toBeLessThan(1)
  })
})

describe('a place', () => {
  const clap = {
    layers: { clap: { kind: 'burst', size: 0.2, hardness: 0.9, rumble: 0, crackle: 0 } },
  }

  it('rings after the sound, and longer in a larger one', async () => {
    const dry = lasting(await rendered(clap), 50)
    const room = lasting(await rendered({ ...clap, space: 'small room' }), 50)
    const hall = lasting(await rendered({ ...clap, space: 'hall' }), 50)
    const cathedral = lasting(await rendered({ ...clap, space: 'cathedral' }), 50)
    expect(room).toBeGreaterThan(dry)
    expect(hall).toBeGreaterThan(room * 2)
    expect(cathedral).toBeGreaterThan(hall * 1.8)
  })

  it('is heard more of where more of it is asked for, and leaves a close sound clear', async () => {
    const tail = (sound: Heard): number =>
      decibels(part(sound, 0.3, 0.6).mid) - decibels(part(sound, 0, 0.03).mid)
    const of = async (space: object | string): Promise<number> =>
      tail(await rendered({ ...clap, space }))
    const [little, usual, much] = [
      await of({ name: 'hall', wet: 0.05 }),
      await of('hall'),
      await of({ name: 'hall', wet: 0.9 }),
    ]
    expect(usual).toBeGreaterThan(little + 3)
    expect(much).toBeGreaterThan(usual + 3)
    expect(usual).toBeLessThan(-12)
  })

  it('rings round the join of a loop', async () => {
    const sound = await rendered({
      seconds: 2,
      loop: true,
      layers: { pip: { ...PIP, at: 1.9 } },
      space: { name: 'hall', wet: 0.6 },
    })
    expect(sound.seconds).toBe(2)
    // What was struck just before the join rings over it, and has died before it comes again.
    expect(decibels(part(sound, 0, 0.1).mid)).toBeGreaterThan(
      decibels(part(sound, 1.7, 1.85).mid) + 10,
    )
    joins(sound)
  })
})

describe('a loop', () => {
  it('joins with no step and no dip, whatever is in it', async () => {
    const loops: Record<string, object> = {
      tone: {
        layers: { one: { kind: 'tone', wave: 'saw', pitch: 97.3, voices: 0.6, wobble: 0.1 } },
      },
      noise: {
        layers: { one: { kind: 'tone', wave: 'noise', highCut: [300, 2000], level: [-6, 0] } },
      },
      glide: { layers: { one: { kind: 'tone', pitch: [200, 300, 250], flutter: 0.5, width: 1 } } },
      events: { layers: { one: { kind: 'struck', material: 'metal', repeat: { every: 0.31 } } } },
      effect: {
        layers: { one: { kind: 'tone', pitch: 220, effects: ['tape-echo'] } },
        effects: ['plate-reverb'],
      },
      played: { layers: { one: { kind: 'played', sound: 'mallets', notes: 'C4:1 E4:1 G4:1' } } },
    }
    for (const [name, loop] of Object.entries(loops)) {
      const sound = await rendered({ seconds: 2.37, loop: true, ...loop })
      expect(sound.seconds, name).toBeCloseTo(2.37, 4)
      try {
        joins(sound)
      } catch (error) {
        throw new Error(`${name}: ${String(error)}`, { cause: error })
      }
    }
  })

  it('has its events at even times over the join as well', async () => {
    const sound = await rendered({
      seconds: 2,
      loop: true,
      layers: { tick: { ...PIP, width: 0, repeat: { every: 0.3, vary: 0 } } },
    })
    const twice = (x: Float32Array): Float32Array => {
      const two = new Float32Array(2 * x.length)
      two.set(x)
      two.set(x, x.length)
      return two
    }
    const at = onsets({ ...sound, mid: twice(sound.mid) })
    // Every 0.3 s does not fit 2 s: the nearest that does is seven times.
    expect(at).toHaveLength(14)
    at.slice(1).forEach((time, n) => {
      expect(time - at[n]).toBeCloseTo(2 / 7, 1)
    })
  })

  it('goes on where a layer that ends would have to stop', async () => {
    const sound = await rendered({
      seconds: 3,
      loop: true,
      layers: {
        hum: { kind: 'tone', pitch: 100 },
        pip: { ...PIP, at: 1, seconds: 0.2, level: -6 },
      },
    })
    const each = [0, 0.5, 1.5, 2, 2.5].map((at) => decibels(part(sound, at, at + 0.4).mid))
    expect(Math.max(...each) - Math.min(...each)).toBeLessThan(0.5)
  })
})

describe('the length of a sound', () => {
  it('is what it says, or until the sound is gone', async () => {
    const bell = { kind: 'struck', material: 'metal', size: 0.4 }
    expect((await rendered({ seconds: 0.8, layers: { bell } })).seconds).toBe(0.8)
    const sound = await layered(bell)
    const all = levels(sound)
    const end = all.slice(-12, -4).reduce((sum, level) => sum + level, 0) / 8
    expect(end - Math.max(...all)).toBeLessThan(-50)
    expect(end - Math.max(...all)).toBeGreaterThan(-75)
    expect((await rendered({ seconds: 3, layers: { pip: PIP } })).seconds).toBe(3)
  })

  it('ends at nothing and begins with no step', async () => {
    for (const layer of [
      { kind: 'struck', material: 'metal', hardness: 1 },
      { kind: 'burst', hardness: 1 },
      { kind: 'tone', wave: 'square', pluck: 1 },
      { kind: 'tone', wave: 'saw', pitch: 60, seconds: 0.2 },
    ]) {
      for (const seconds of [undefined, 0.1]) {
        const sound = await rendered({ ...(seconds ? { seconds } : {}), layers: { layer } })
        for (const x of [sound.left, sound.right]) {
          expect(x[x.length - 1]).toBe(0)
          let most = 0
          for (const sample of x) most = Math.max(most, Math.abs(sample))
          // A fifth of a millisecond in, next to nothing has happened yet.
          for (let i = 0; i < 0.0002 * RATE; i += 1)
            expect(Math.abs(x[i])).toBeLessThan(0.15 * most)
          expect(Math.abs(x[x.length - 2])).toBeLessThan(0.02 * most)
        }
      }
    }
  })

  it('comes in and dies away as it is asked to, with its place, and its peak is where it was', async () => {
    const bell = { kind: 'struck', material: 'metal', size: 0.4 }
    const held = { kind: 'tone', pitch: 300, seconds: 3 }
    const of = { seconds: 3, layers: { bell, held }, space: { name: 'cathedral', wet: 0.4 } }
    const [plain, fading] = [await rendered(of), await rendered({ ...of, fade: [0.5, 1] })]
    expect(fading.seconds).toBe(3)
    expect(truePeak(fading)).toBeCloseTo(-1, 1)
    const at = (sound: Heard, from: number): number => decibels(part(sound, from, from + 0.02).mid)
    /** How far under the plain one it is there, but for what its peak lets it be louder. */
    const under = (from: number): number =>
      at(fading, from) - at(plain, from) - (at(fading, 1.2) - at(plain, 1.2))
    expect(under(1.8)).toBeCloseTo(0, 1)
    // Half way through either fade half of it is left, and at its end next to nothing.
    expect(under(0.24)).toBeCloseTo(-6, 0)
    expect(under(2.49)).toBeCloseTo(-6, 0)
    expect(at(fading, 2.98) - at(fading, 1.8)).toBeLessThan(-50)
  })

  it('fades over no more than there is of it', async () => {
    const layers = { held: { kind: 'tone', seconds: 1 } }
    const sound = await rendered({ seconds: 1, layers, fade: [30, 10] })
    const each = Array.from({ length: 10 }, (_, n) =>
      decibels(part(sound, n / 10, (n + 1) / 10).mid),
    )
    // Three quarters of it come in, and the last of them goes out.
    expect(each.indexOf(Math.max(...each))).toBe(7)
    expect(each[0]).toBeLessThan(each[7] - 20)
    expect(each[9]).toBeLessThan(each[7] - 10)
  })

  it('is never over a minute, however long its layers go on', async () => {
    const started = performance.now()
    const bell = { kind: 'struck', material: 'metal', size: 0.8, ring: 1 }
    const sound = await layered(
      { ...bell, repeat: { times: 200, every: 20 } },
      { sampleRate: 8000 },
    )
    expect(sound.seconds).toBeLessThanOrEqual(60)
    expect(performance.now() - started).toBeLessThan(6000)
  })
})

describe('the peak', () => {
  it('lies between the samples at the level asked for', async () => {
    const bell = { layers: { bell: { kind: 'struck', material: 'metal', hardness: 1 } } }
    expect(truePeak(await rendered(bell))).toBeCloseTo(-1, 1)
    expect(truePeak(await rendered({ ...bell, level: -9 }))).toBeCloseTo(-9, 1)
    const loop = {
      seconds: 1,
      loop: true,
      layers: { one: { kind: 'tone', wave: 'saw' } },
      level: -3,
    }
    expect(truePeak(await rendered(loop))).toBeCloseTo(-3, 1)
  })
})

describe('variations', () => {
  const recipe = {
    vary: 0.5,
    variations: 4,
    layers: {
      wood: { kind: 'struck', material: 'wood', size: 0.6 },
      latch: { kind: 'struck', material: 'metal', size: 0.2, at: 0.08, level: -6 },
      air: { kind: 'burst', size: 0.3, level: -8 },
    },
    space: 'small room',
  }

  it('differ from each other, are as loud as the first, and come out the same again', async () => {
    const four = []
    for (let variation = 0; variation < 4; variation += 1) {
      four.push(await rendered(recipe, { variation }))
    }
    for (let a = 0; a < 4; a += 1) {
      for (let b = 0; b < a; b += 1) expect(apart(four[a].left, four[b].left)).toBeGreaterThan(0.05)
      expect(Math.abs(loudest(four[a]) - loudest(four[0]))).toBeLessThan(1)
      expect(truePeak(four[a])).toBeLessThan(-0.9)
    }
    const again = await rendered(recipe, { variation: 3 })
    expect(again.left).toEqual(four[3].left)
    expect(again.right).toEqual(four[3].right)
    expect((await rendered(recipe)).left).toEqual(four[0].left)
    expect((await rendered({ ...recipe, seed: 5 })).left).not.toEqual(four[0].left)
  })

  it('are nearer to the recipe the less they vary', async () => {
    const far = async (vary: number): Promise<number> => {
      const wide = []
      for (let variation = 0; variation < 8; variation += 1) {
        const sound = await rendered(
          { vary, layers: { one: { kind: 'tone', pitch: 1000, seconds: 0.2 } } },
          { variation },
        )
        wide.push(octaves(tone(sound)))
      }
      return Math.max(...wide) - Math.min(...wide)
    }
    expect(await far(0)).toBeLessThan(0.001)
    expect(await far(1)).toBeGreaterThan(2 * (await far(0.2)))
  })
})

/** A recipe that was read, for a render that is asked for by hand. */
function readOf(value: object): SoundRecipe {
  const { value: recipe } = readRecipe({ title: 'Read', ...value })
  if (!recipe) throw new Error('this recipe has something wrong with it')
  return recipe
}

describe('a render', () => {
  const recipe = {
    layers: {
      knock: { kind: 'struck', repeat: { times: 3, every: 0.2 } },
      pad: { kind: 'tone', wave: 'saw', voices: 0.5, effects: ['chorus'], seconds: 0.6 },
      notes: { kind: 'played', sound: 'mallets', notes: 'C5:0.1 G5:0.2' },
    },
    space: 'hall',
  }

  it('gives the same samples again, and the same in one go as in slices', async () => {
    const [one, two, whole] = [
      await rendered(recipe),
      await rendered(recipe, { sliceMs: 1 }),
      await rendered(recipe, { sliceMs: 0 }),
    ]
    expect(two.left).toEqual(one.left)
    expect(whole.left).toEqual(one.left)
    expect(whole.right).toEqual(one.right)
  })

  // What the reader lets through has to render. It refuses what needs an audio context or a sound of its own.
  it.each([
    { role: 'effect', least: 90 },
    { role: 'instrument', least: 80 },
  ])('can be made with every $role a recipe may name', async ({ role, least }) => {
    let count = 0
    for (const { id, category } of STOCK_WASM_DEVICES) {
      if ((category === 'instrument') !== (role === 'instrument')) continue
      const { value } = readRecipe({
        title: id,
        seconds: 0.1,
        ...(role === 'instrument'
          ? { layers: { one: { kind: 'played', sound: id, notes: 'C4:0.05' } } }
          : { layers: { one: { kind: 'tone' } }, effects: [id] }),
      })
      if (!value) continue
      const { channels } = await renderSound(value, { sampleRate: RATE })
      expect(channels[0].every((sample) => Number.isFinite(sample))).toBe(true)
      count += 1
    }
    expect(count).toBeGreaterThan(least)
  })

  it('leaves the recipe as it was', async () => {
    const read = readOf(recipe)
    const before = JSON.stringify(read)
    await renderSound(read, { sampleRate: RATE })
    expect(JSON.stringify(read)).toBe(before)
  })

  it('can be called off', async () => {
    const off = new AbortController()
    const render = renderSound(readOf(recipe), { signal: off.signal, sliceMs: 1 })
    off.abort(new Error('called off'))
    await expect(render).rejects.toThrow('called off')
  })

  it('says everything that is wrong with a recipe nobody read first', async () => {
    const bad = {
      format: 1,
      title: 'Bad',
      layers: { a: { kind: 'struck', sise: 1 }, b: { kind: 'gong' } },
    }
    const render = renderSound(bad as unknown as SoundRecipe)
    await expect(render).rejects.toThrow(/layers\.a\.sise[^]*layers\.b\.kind/)
  })

  it('is at 48 kHz unless asked otherwise, on two channels', async () => {
    const { channels, sampleRate } = await renderSound(readOf({ layers: { pip: PIP } }))
    expect(sampleRate).toBe(48_000)
    expect(channels).toHaveLength(2)
    expect(channels[0].length).toBe(channels[1].length)
  })
})
