// What a long sound does to the thread it is made on: other work gets its
// turn while it is made, silence in it takes no longer than sound, and a
// layer that comes hundreds of times is no more work than one that is long.

import { describe, expect, it, vi } from 'vitest'

import { seededRandom } from '../../core/clips/chance'
import { type RenderSoundOptions } from '../sound'
import { loudestPower } from '../sound/loudness'
import { layered, rendered } from './sound-support'

// Seconds of sound take their time on a machine that has more to do.
vi.setConfig({ testTimeout: 30_000 })

/** The least of a few runs: what a busy machine adds is not what is measured. */
async function least(run: () => number | Promise<number>): Promise<number> {
  let least = Infinity
  for (let n = 0; n < 4; n += 1) least = Math.min(least, await run())
  return least
}

/** The longest time nothing else got a turn while a sound was rendered, as a share of the whole render. */
async function held(recipe: object, sliceMs: number): Promise<number> {
  const began = performance.now()
  let last = began
  let longest = 0
  let going = true
  const turn = () => {
    const now = performance.now()
    longest = Math.max(longest, now - last)
    last = now
    if (going) setImmediate(turn)
  }
  setImmediate(turn)
  await rendered({ seconds: 8, ...recipe }, { sliceMs })
  going = false
  turn()
  return longest / (performance.now() - began)
}

const ALL_AT_ONCE = {
  layers: {
    wind: { kind: 'blown' },
    scrape: { kind: 'rubbed', seconds: 8 },
    voice: { kind: 'voiced', seconds: 8 },
  },
  space: 'hall',
}

describe('the thread', () => {
  it.each([
    ['three things in a hall', 0.3, ALL_AT_ONCE],
    ['a tone of many voices', 0.4, { layers: { one: { kind: 'tone', voices: 1, metal: 1 } } }],
    [
      'leaves by the thousand',
      0.5,
      { layers: { one: { kind: 'scattered', material: 'leaves', density: 1 } } },
    ],
    [
      'drops by the thousand',
      0.2,
      { layers: { one: { kind: 'scattered', material: 'water', density: 1, on: 'water' } } },
    ],
  ])('is given back again and again while a sound is made of %s', async (_, most, recipe) => {
    expect(await least(() => held(recipe, 5))).toBeLessThan(most)
  })

  it('is not given back where a sound is asked for in one go', async () => {
    expect(await least(() => held(ALL_AT_ONCE, 0))).toBeGreaterThan(0.9)
  })
})

/** How long a layer takes to make, in milliseconds. */
const took = (layer: object, options: RenderSoundOptions) =>
  least(async () => {
    const began = performance.now()
    await layered(layer, options)
    return performance.now() - began
  })

describe('a layer that stands still for most of its time', () => {
  it('is made as soon as one that does not', async () => {
    const rubbed = { kind: 'rubbed', seconds: 20 }
    const still = await took({ ...rubbed, speed: [0.5, 0, 0, 0, 0, 0.5] }, { sliceMs: 0 })
    expect(still / (await took({ ...rubbed, speed: 0.5 }, { sliceMs: 0 }))).toBeLessThan(3)
  }, 60_000)
})

describe('a long layer that comes again and again', () => {
  it('is made about as soon for two hundred times as for five', async () => {
    const tone = { kind: 'tone', seconds: 60 }
    const times = (count: number) =>
      took({ ...tone, repeat: { times: count, every: 0.01 } }, { sampleRate: 8000 })
    expect((await times(200)) / (await times(5))).toBeLessThan(4)
  }, 60_000)
})

describe('the loudness of a sound', () => {
  it('is found as soon where nearly all of it is silence', async () => {
    const rate = 48_000
    const [noise, click] = [new Float32Array(20 * rate), new Float32Array(20 * rate)]
    const draw = seededRandom(1, 'noise')
    for (let i = 0; i < noise.length; i += 1) noise[i] = 2 * draw() - 1
    click[10] = 1
    const found = (x: Float32Array) =>
      least(() => {
        const began = performance.now()
        loudestPower([x], rate)
        return performance.now() - began
      })
    expect((await found(click)) / (await found(noise))).toBeLessThan(3)
  })
})
