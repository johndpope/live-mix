// What is done with a whole sound once its layers are summed: its effects,
// its place, its peak, its loudness, and the end of a render nobody waits for.

import { beforeAll, describe, expect, it } from 'vitest'

import { readAssetsFromSource } from './support'
import {
  decibels,
  type Heard,
  heard,
  loudest,
  onsets,
  part,
  RATE,
  rendered,
  truePeak,
} from './sound-support'

beforeAll(readAssetsFromSource)

/** A short clear tone in the middle, for what is heard of it later and elsewhere. */
const PIP = { kind: 'tone', pitch: 1000, pluck: 0.85, width: 0 }

/** Says a thing once more, so many milliseconds later. */
const echo = (time: number): object => ({
  device: 'tape-echo',
  params: { time, feedback: 0, mix: 0.5 },
})

/** A loop heard twice, so that its join lies in the middle. */
function twice({ left, right, rate }: Heard): Heard {
  const two = (x: Float32Array): Float32Array => {
    const long = new Float32Array(2 * x.length)
    long.set(x)
    long.set(x, x.length)
    return long
  }
  return heard(two(left), two(right), rate)
}

/** Clicks of one sample as a sound that was recorded, at these frames. */
const clicks = (...frames: number[]) => ({
  sounds: () => {
    const x = new Float32Array(0.1 * RATE)
    for (const frame of frames) x[frame] = 1
    return { channels: [x], sampleRate: RATE }
  },
})

describe('the effects of a whole sound', () => {
  const layers = { first: PIP, second: { ...PIP, pitch: 2000, at: 0.1 } }

  it('are heard on every layer, as they are set', async () => {
    for (const time of [250, 400]) {
      const at = onsets(await rendered({ layers, effects: [echo(time)] }))
      const due = [0, 0.1, time / 1000, time / 1000 + 0.1]
      expect(at).toHaveLength(due.length)
      at.forEach((time, n) => {
        expect(Math.abs(time - due[n])).toBeLessThan(0.011)
      })
    }
  })

  it('are heard as a preset sets them', async () => {
    const of = async (more: object): Promise<number> =>
      onsets(await rendered({ layers: { PIP }, effects: [{ device: 'tape-echo', ...more }] }))[1]
    // The heads stand 380 ms apart where nothing is said, and 160 ms in this preset.
    expect(await of({})).toBeCloseTo(0.38, 1)
    expect(await of({ preset: 'Short and soft' })).toBeCloseTo(0.16, 1)
  })

  it('come before its place, which rings on evenly after what they do', async () => {
    const tail = async (effects: object[]): Promise<number[]> => {
      const space = { name: 'cathedral', wet: 0.8 }
      const sound = await rendered({ layers: { PIP }, effects, space })
      return Array.from({ length: 12 }, (_, n) =>
        decibels(part(sound, 0.3 + n * 0.05, 0.35 + n * 0.05).mid),
      )
    }
    const plain = await tail([])
    const shaken = await tail([{ device: 'tremolo', params: { rate: 5, depth: 1 } }])
    shaken.forEach((level, n) => {
      expect(Math.abs(level - plain[n])).toBeLessThan(6)
    })
  })

  it('ring until they are gone, however long that is', async () => {
    const reverb = { device: 'fdn-reverb', params: { decay: 6, mix: 0.5 } }
    const sound = await rendered({ layers: { PIP }, effects: [reverb] })
    const [start, end] = [part(sound, 0, 0.05), part(sound, sound.seconds - 0.2, sound.seconds)]
    expect(sound.seconds).toBeGreaterThan(3)
    expect(decibels(end.mid) - decibels(start.mid)).toBeLessThan(-50)
  })

  it('know at the start of a loop what came at its end', async () => {
    const loop = { seconds: 2, loop: true, layers: { pip: { ...PIP, at: 1.8 } } }
    const again = async (effects: object[]): Promise<number> => {
      const sound = await rendered({ ...loop, effects })
      return decibels(part(sound, 0.4, 0.45).mid) - decibels(part(sound, 1.8, 1.85).mid)
    }
    expect(await again([])).toBeLessThan(-100)
    expect(Math.abs(await again([echo(600)]))).toBeLessThan(4)
  })
})

describe('a place', () => {
  it.each([
    { side: 'left', pan: -1 },
    { side: 'right', pan: 1 },
  ])('answers at both sides what stands at the $side, and more there', async ({ pan }) => {
    const sound = await rendered({
      layers: { pip: { ...PIP, pan } },
      space: { name: 'hall', wet: 0.5 },
    })
    const tail = part(sound, 0.2, 0.6)
    const nearer = pan * (decibels(tail.right) - decibels(tail.left))
    expect(nearer).toBeGreaterThan(2)
    expect(nearer).toBeLessThan(15)
  })
})

describe('a loop', () => {
  /** A recorded sound whose frame 1000 comes round to be the first of the loop. */
  const over = {
    seconds: 1,
    loop: true,
    layers: { one: { kind: 'recorded', sound: 'clicks', at: 1 - 1000 / RATE } },
  }

  it('has its peak where it is asked for, also where that lies over the join', async () => {
    const sound = await rendered({ ...over, level: -3 }, clicks(999, 1000))
    expect(sound.mid[0]).toBeGreaterThan(0.5)
    expect(sound.mid[RATE - 1]).toBeGreaterThan(0.5)
    expect(truePeak(twice(sound))).toBeCloseTo(-3, 1)
  })

  it('is as loud in every variation, also where its loudest moment lies over the join', async () => {
    const pair = clicks(1000 - 0.01 * RATE, 1000 + 0.01 * RATE)
    const loud = async (variation: number): Promise<number> =>
      loudest(twice(await rendered({ ...over, vary: 1 }, { ...pair, variation })))
    const first = await loud(0)
    for (const variation of [1, 2, 3]) {
      expect(Math.abs((await loud(variation)) - first)).toBeLessThan(1)
    }
  })
})

describe('a render nobody waits for any more', () => {
  it('ends in the middle of a layer', async () => {
    const off = new AbortController()
    const layers = { one: { kind: 'tone', wave: 'noise', seconds: 2 } }
    const render = rendered({ layers }, { signal: off.signal, sliceMs: 1 })
    off.abort(new Error('called off'))
    await expect(render).rejects.toThrow('called off')
  })

  it('does not begin, however short it is', async () => {
    const signal = AbortSignal.abort(new Error('called off'))
    await expect(rendered({ layers: { PIP } }, { signal })).rejects.toThrow('called off')
  })
})
