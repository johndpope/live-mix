// What holds for every layer, whatever its kind and whatever stands beside it:
// that it lasts as long as it says, is as loud as it says, goes from one place
// to another while it lasts, and is another one each time it comes.

import { beforeAll, describe, expect, it } from 'vitest'

import { loudestPower } from '../sound/loudness'
import { readAssetsFromSource } from './support'
import {
  apart,
  band,
  brightness,
  decibels,
  heard,
  type Heard,
  layered,
  loudest,
  onsets,
  part,
  rendered,
  strongest,
} from './sound-support'

beforeAll(readAssetsFromSource)

/** How much louder the right of a sound is than its left, in dB. */
const rightward = ({ left, right }: Heard): number => decibels(right) - decibels(left)

/** How much louder a layer is, alone at the right, than a steady tone at 0 is alone at the left. */
async function overTone(layer: object, whole: object = {}): Promise<number> {
  const { left, right, rate } = await rendered({
    ...whole,
    layers: {
      tone: { kind: 'tone', pitch: 1000, width: 0, pan: -1 },
      one: { width: 0, pan: 1, ...layer },
    },
  })
  return loudest(heard(right, right, rate)) - loudest(heard(left, left, rate))
}

describe('a layer beside one that comes again and again', () => {
  it('lasts as long as it did without it', async () => {
    const noise = { kind: 'tone', wave: 'noise', seconds: 8 }
    const tick = { kind: 'tone', seconds: 0.01, level: -40 }
    for (const times of [1, 200]) {
      const sound = await rendered({
        seconds: 8,
        layers: { noise, tick: { ...tick, repeat: { times, every: 0.03 } } },
      })
      const [early, late] = [part(sound, 0.5, 1.5), part(sound, 6.5, 7.5)]
      expect(Math.abs(decibels(late.mid) - decibels(early.mid)), `${times} ticks`).toBeLessThan(1)
    }
  })

  it('comes to its own end where there are many layers', async () => {
    const tone = { kind: 'tone', seconds: 60, level: -20 }
    const layers = Object.fromEntries(Array.from({ length: 16 }, (_, n) => [`l${n}`, tone]))
    const sound = await rendered({ seconds: 60, layers }, { sampleRate: 8000 })
    expect(decibels(part(sound, 58, 59).mid) - decibels(part(sound, 1, 2).mid)).toBeCloseTo(0, 1)
  })
})

describe('a layer beside others', () => {
  it('is what it was when one more is written before or after it', async () => {
    // Far louder than the rest, so that it alone decides what the file is scaled by.
    const loud = { kind: 'tone', seconds: 0.2, level: 12 }
    const kept = { kind: 'struck', material: 'glass', at: 1.2, level: -6, width: 0.5 }
    const more = { kind: 'struck', material: 'wood', ring: 0, at: 0.4, level: -10 }
    const last = async (layers: object) => part(await rendered({ seconds: 2, layers }), 1.2, 2)
    const was = await last({ loud, kept })
    expect(decibels(was.mid)).toBeGreaterThan(-60)
    for (const layers of [
      { loud, kept, more },
      { more, loud, kept },
    ]) {
      const is = await last(layers)
      expect(apart(is.left, was.left)).toBeLessThan(1e-6)
      expect(apart(is.right, was.right)).toBeLessThan(1e-6)
    }
  })
})

describe('what is heard of a layer', () => {
  it.each([
    { kind: 'struck', hardness: 1 },
    { kind: 'burst', hardness: 1, size: 0.2 },
    { kind: 'walking', shoe: 'heel', ground: 'stone' },
    { kind: 'tone', pluck: 0.8 },
    { kind: 'played', sound: 'mallets', notes: 'C5:0.5' },
  ])('is there at once where it is a click: %o', async (layer) => {
    const { mid, rate } = await layered(layer)
    const most = mid.reduce((top, sample) => Math.max(top, Math.abs(sample)), 0)
    expect(mid.findIndex((sample) => Math.abs(sample) > most / 2) / rate).toBeLessThan(0.003)
  })

  it.each(['rubbed', 'blown', 'poured', 'humming', 'voiced'])(
    'has a little of what is around it in it: %s',
    async (kind) => {
      const sound = await rendered({ seconds: 1, layers: { one: { kind, seconds: 0.4 } } })
      const [here, after] = [part(sound, 0.2, 0.35), part(sound, 0.42, 0.47)]
      expect(decibels(after.mid) - decibels(here.mid)).toBeGreaterThan(-60)
      expect(decibels(after.mid) - decibels(here.mid)).toBeLessThan(-30)
    },
  )

  it('is nothing more where it is electronic', async () => {
    const sound = await rendered({ seconds: 1, layers: { one: { kind: 'tone', seconds: 0.4 } } })
    expect(decibels(part(sound, 0.42, 0.47).mid)).toBeLessThan(-200)
  })

  it.each(['poured', 'voiced'])('leans to neither side of nothing: %s', async (kind) => {
    const { mid } = await layered({ kind, seconds: 1 })
    const mean = mid.reduce((sum, sample) => sum + sample, 0) / mid.length
    expect(20 * Math.log10(Math.abs(mean) + 1e-12) - decibels(mid)).toBeLessThan(-60)
  })
})

describe('one time a layer comes and the next', () => {
  /** How far the twelve times a layer comes lie from each other, by what is measured of each, and how far their waits do. */
  async function spread(
    layer: object,
    vary: number,
    measure: (sound: Heard) => number,
  ): Promise<{ far: number; waits: number }> {
    const repeat = { times: 12, every: 0.5, vary }
    const sound = await rendered({ seconds: 8, layers: { one: { ...layer, repeat } } })
    const at = onsets(sound)
    expect(at).toHaveLength(12)
    const from = (all: number[]): number => Math.max(...all) - Math.min(...all)
    return {
      far: from(at.map((time) => measure(part(sound, time, time + 0.2)))),
      waits: from(at.slice(1).map((time, n) => time - at[n])),
    }
  }
  const semitones = (hz: number): number => 12 * Math.log2(hz)
  const pip = { kind: 'tone', pitch: 1000, seconds: 0.1 }
  const call = { kind: 'voiced', seconds: 0.2, breath: 0, roughness: 0, wobble: 0 }

  it.each<[string, object, (sound: Heard) => number, number]>([
    ['as high as each other', pip, (sound) => semitones(strongest(sound, 60)), 0.4],
    ['as loud as each other', pip, loudest, 2],
    // What the pitch of a throat does to its brightness is less than that: the rest is its size.
    ['of one size', call, (sound) => semitones(brightness(sound)), 3],
  ])('are %s where nothing varies, and not where all does', async (_, layer, measure, least) => {
    const [alike, unlike] = [await spread(layer, 0, measure), await spread(layer, 1, measure)]
    expect(alike.far).toBeLessThan(0.4 * least)
    expect(unlike.far).toBeGreaterThan(least)
    expect(alike.waits).toBeLessThan(0.011)
    expect(unlike.waits).toBeGreaterThan(0.05)
  })

  it('climb by what is asked for, give or take a hair, where what is struck has a note', async () => {
    const bar = { kind: 'struck', material: 'metal', size: 0.1, pitch: 600, ring: 0.5 }
    const sound = await layered({ ...bar, repeat: { times: 12, every: 0.3, climb: 1 } })
    for (let n = 0; n < 12; n += 1) {
      const hz = strongest(part(sound, 0.3 * n + 0.03, 0.3 * n + 0.29), 500, 1300)
      expect(Math.abs(12 * Math.log2(hz / 600) - n), `time ${n}`).toBeLessThan(0.25)
    }
  })

  /** How loud the first of a row of knocks is against another layer, in dB. */
  async function firstKnock(repeat: object): Promise<number> {
    const other = { kind: 'tone', pitch: 200, seconds: 0.2 }
    const knock = { kind: 'struck', material: 'metal', size: 0.12, ring: 0.5, at: 1 }
    const row = { ...knock, repeat: { every: 0.15, quicken: 0.92, ...repeat } }
    const sound = await rendered({ layers: { other, knock: row } })
    return loudest(part(sound, 1, 1.14)) - loudest(part(sound, 0, 0.3))
  }

  it('are each as loud however many they are, though they end as a crowd', async () => {
    const few = await firstKnock({ times: 6 })
    for (const times of [11, 20, 40]) {
      expect(Math.abs((await firstKnock({ times })) - few)).toBeLessThan(0.1)
    }
  })

  it('are at their level at last where each is louder than the one before, though they hurry', async () => {
    for (const times of [6, 11, 20, 40]) {
      // The first lies under the last by what each is louder.
      const last = (await firstKnock({ times, fall: -1 })) + (times - 1)
      expect(Math.abs(last), `${times} times`).toBeLessThan(2)
    }
  })

  it('are as far apart as is drawn from between two waits', async () => {
    const one = { ...pip, repeat: { every: [0.2, 0.6], vary: 0 } }
    const at = onsets(await rendered({ seconds: 8, layers: { one } }))
    const waits = at.slice(1).map((time, n) => time - at[n])
    expect(Math.min(...waits)).toBeGreaterThan(0.19)
    expect(Math.max(...waits)).toBeLessThan(0.61)
    expect(Math.max(...waits) - Math.min(...waits)).toBeGreaterThan(0.2)
  })

  it('come with those of a layer that comes as often, and not with those of one that does not', async () => {
    const sides = async (every: object, other: object): Promise<readonly [number[], number[]]> => {
      const heel = { ...pip, width: 0, pan: -1, repeat: { times: 8, vary: 1, ...every } }
      const grit = { ...pip, width: 0, pan: 1, repeat: { times: 5, vary: 1, ...other } }
      const { left, right, rate } = await rendered({ seconds: 6, layers: { heel, grit } })
      return [onsets(heard(left, left, rate)), onsets(heard(right, right, rate))]
    }
    const [heel, grit] = await sides({ every: [0.3, 0.6] }, { every: [0.3, 0.6] })
    expect(heel).toHaveLength(8)
    expect(grit).toEqual(heel.slice(0, 5))
    const [cricket, frog] = await sides({ every: [0.3, 0.6] }, { every: [0.31, 0.6] })
    expect(Math.max(...frog.map((at, n) => Math.abs(at - cricket[n])))).toBeGreaterThan(0.05)
  })

  it('stand where those of a layer that comes as often do, and not where those of one that does not', async () => {
    /** How far the second layer stands from the first at each of eight times, in dB of one side over the other. */
    const apart = async (every: number, other: number): Promise<number[]> => {
      const repeat = { times: 8, vary: 0, spread: 0.8 }
      const heel = { ...pip, width: 0, repeat: { ...repeat, every } }
      const grit = { ...pip, width: 0, at: 0.2, repeat: { ...repeat, every: other } }
      const sound = await rendered({ seconds: 5, layers: { heel, grit } })
      const stands = (at: number): number => rightward(part(sound, at, at + 0.1))
      return Array.from({ length: 8 }, (_, n) =>
        Math.abs(stands(n * every) - stands(0.2 + n * other)),
      )
    }
    expect(Math.max(...(await apart(0.5, 0.5)))).toBeLessThan(0.5)
    expect(Math.max(...(await apart(0.5, 0.51)))).toBeGreaterThan(3)
  })

  it('stand far from the one before and nowhere twice, and none further out than they are spread', async () => {
    const still = { ...pip, width: 0 }
    const repeat = { times: 8, every: 0.5, vary: 0, spread: 0.8 }
    const sound = await layered({ ...still, repeat })
    const furthest = rightward(await layered({ ...still, pan: 0.8 }))
    const places = Array.from({ length: 8 }, (_, n) => rightward(part(sound, n / 2, n / 2 + 0.1)))
    for (const [n, place] of places.entries()) {
      expect(Math.abs(place)).toBeLessThan(furthest + 0.1)
      for (const other of places.slice(0, n)) expect(Math.abs(place - other)).toBeGreaterThan(1)
      if (n > 0) expect(Math.abs(place - places[n - 1])).toBeGreaterThan(5)
    }
  })

  it('each swell and open as the layer says, while it goes from side to side once over all of them', async () => {
    const hiss = { kind: 'tone', wave: 'noise', seconds: 0.4, width: 0, fade: [0, 0] }
    const moves = { level: [-30, 0], highCut: [500, 8000], pan: [-1, 1] }
    const repeat = { times: 5, every: 0.5, vary: 0 }
    const sound = await layered({ ...hiss, ...moves, repeat })
    const each = [0, 1, 2, 3, 4].map((n) =>
      [0, 0.3].map((from) => part(sound, n * 0.5 + from, n * 0.5 + from + 0.1)),
    )
    const open = (one: Heard): number => band(one, 2000, 6000) - band(one, 100, 400)
    for (const [first, last] of each) {
      expect(decibels(last.mid) - decibels(first.mid)).toBeGreaterThan(15)
      expect(open(last) - open(first)).toBeGreaterThan(15)
    }
    const sides = each.map(([, last]) => rightward(last))
    expect(sides[0]).toBeLessThan(-8)
    for (let n = 1; n < 5; n += 1) expect(sides[n]).toBeGreaterThan(sides[n - 1] + 2)
    expect(sides[4]).toBeGreaterThan(8)
  })
})

describe('a layer at 0', () => {
  it.each([
    {
      where: 'it is loudest at its end',
      layer: { kind: 'tone', pluck: 0.7, seconds: 0.2, reverse: true },
    },
    { where: 'it is over in a few milliseconds', layer: { kind: 'tone', seconds: 0.008 } },
    {
      where: 'it is wide, and stands at one side',
      layer: { kind: 'tone', wave: 'noise', width: 1 },
    },
    {
      where: 'it is wide, and goes from one side to the other',
      layer: { kind: 'tone', wave: 'noise', width: 1, pan: [1, 1, 0.9] },
    },
  ])('is as loud as any other where $where', async ({ layer }) => {
    expect(Math.abs(await overTone(layer, { seconds: 1 }))).toBeLessThan(1)
  })

  it.each([{ whole: {} }, { whole: { seconds: 0.51 } }])(
    'is as loud as any other where the sound ends with it: $whole',
    async ({ whole }) => {
      const pip = { kind: 'tone', seconds: 0.005, width: 0 }
      const sound = await rendered({ ...whole, layers: { first: pip, last: { ...pip, at: 0.5 } } })
      const long = sound.seconds - 0.5
      const [first, last] = [part(sound, 0, long), part(sound, 0.5, 0.5 + long)]
      expect(Math.abs(loudest(last) - loudest(first))).toBeLessThan(0.5)
    },
  )

  it('is as loud as any other where it rings for longer than the loop it is in', async () => {
    const bell = { kind: 'struck', material: 'metal', size: 0.5, ring: 1 }
    const once = await overTone(bell, { seconds: 4, loop: true })
    const over = await overTone(bell, { seconds: 0.5, loop: true })
    expect(Math.abs(over - once)).toBeLessThan(1)
  })
})

describe('the loudest moment of a layer', () => {
  it('holds two clicks less than 50 ms apart, wherever they lie', () => {
    const rate = 48_000
    const loud = (...at: number[]): number => {
      const x = new Float32Array(rate)
      for (const ms of at) x[Math.round((ms / 1000) * rate)] = 1
      return 10 * Math.log10(loudestPower([x], rate))
    }
    for (let ms = 100; ms < 105; ms += 0.5) {
      // Twice the power is 3 dB more.
      expect(loud(ms, ms + 48.5) - loud(ms), `at ${ms} ms`).toBeCloseTo(3.01, 1)
    }
  })
})

describe('a level that moves', () => {
  it('comes to every point it is given, however many there are', async () => {
    const level = Array.from({ length: 60 }, (_, n) => (n === 30 ? -5 : 0))
    const { mid, rate } = await layered({ kind: 'tone', pitch: 1000, seconds: 3, level })
    const at = (seconds: number): number =>
      decibels(mid.subarray((seconds - 0.002) * rate, (seconds + 0.002) * rate))
    // A point every 51 ms: the lower one is reached, and half way to it half of it.
    expect(at(1) - at((30 / 59) * 3)).toBeCloseTo(5, 0)
    expect(at(1) - at((29.5 / 59) * 3)).toBeCloseTo(2.5, 0)
  })
})

describe('a layer that goes from side to side', () => {
  const pip = { kind: 'tone', seconds: 1, width: 0, pan: [-1, 1] }

  it.each([
    { where: 'a sound', whole: { seconds: 8 }, at: 3 },
    { where: 'a loop', whole: { seconds: 8, loop: true }, at: 3 },
    { where: 'a loop, over its join', whole: { seconds: 8, loop: true }, at: 7.5 },
  ])('is there when it ends, in $where', async ({ whole, at }) => {
    const sound = await rendered({ ...whole, layers: { pip: { ...pip, at } } })
    const end = (at + 0.9) % 8
    expect(rightward(part(sound, at, at + 0.1))).toBeLessThan(-12)
    expect(rightward(part(sound, end, end + 0.08))).toBeGreaterThan(12)
  })

  it('goes there and back where it goes round with the loop', async () => {
    const hum = { kind: 'tone', width: 0, at: 1, pan: [-1, 1] }
    const sound = await rendered({ seconds: 4, loop: true, layers: { hum } })
    // It sets out at 1 s, is at the right half a loop later, and at the left again after a whole one.
    expect(rightward(part(sound, 1, 1.1))).toBeLessThan(-12)
    expect(rightward(part(sound, 2.95, 3.05))).toBeGreaterThan(12)
    expect(rightward(part(sound, 0.9, 1))).toBeLessThan(-12)
    expect(Math.abs(rightward(part(sound, 3.95, 4)))).toBeLessThan(1)
  })
})
