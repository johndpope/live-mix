// How the tests of sound effects measure what they hear. Everything here goes
// by the samples a recipe renders to and by definitions from outside the
// renderer, so that a kind can be made another way and its test still stands.

import { beforeAll, expect, it } from 'vitest'

import { Biquad, kWeightingCoefficients, TruePeakDetector } from '../../core/analysis/loudness'
import { Fft } from '../../core/devices/native/cleanup/fft'
import { type Fields } from '../fields'
import {
  type Handles,
  readRecipe,
  recipeNamed,
  type RenderSoundOptions,
  renderSound,
  type Repeat,
  type StartingRecipe,
} from '../sound'
import { readAssetsFromSource } from './support'

/** Half of what a file has: twice as quick, and everything up to 12 kHz is there. */
export const RATE = 24_000

/** A sound that was made, with its middle. */
export interface Heard {
  readonly left: Float32Array
  readonly right: Float32Array
  readonly mid: Float32Array
  readonly rate: number
  readonly seconds: number
}

/** What a written recipe renders to. It has to read with nothing wrong. */
export async function rendered(value: object, options: RenderSoundOptions = {}): Promise<Heard> {
  const { value: recipe, issues } = readRecipe({ title: 'Test', ...value })
  if (!recipe) throw new Error(issues.map((one) => `${one.path}: ${one.message}`).join('\n'))
  const { channels, sampleRate } = await renderSound(recipe, { sampleRate: RATE, ...options })
  const [left, right] = channels
  return heard(left, right, sampleRate)
}

/** One layer alone. */
export const layered = (layer: object, options: RenderSoundOptions = {}): Promise<Heard> =>
  rendered({ layers: { one: layer } }, options)

const kept = new Map<string, Promise<Heard>>()

/** A starting recipe, as it is or one of its variations. One that several tests measure is rendered once. */
export function made(id: string, variation = 0): Promise<Heard> {
  const found = recipeNamed(id)
  if (!found) throw new Error(`There is no recipe "${id}".`)
  const name = `${id} ${variation}`
  // In one go: nothing else waits for the thread, and the whole bank is made here.
  const sound = kept.get(name) ?? rendered(found.recipe, { variation, sliceMs: 0 })
  kept.set(name, sound)
  return sound
}

export function heard(left: Float32Array, right: Float32Array, rate: number): Heard {
  const mid = new Float32Array(left.length)
  for (let i = 0; i < mid.length; i += 1) mid[i] = (left[i] + right[i]) / 2
  return { left, right, mid, rate, seconds: left.length / rate }
}

/** A stretch of a sound, in seconds. */
export function part({ left, right, rate }: Heard, from: number, to: number): Heard {
  const cut = (x: Float32Array): Float32Array =>
    x.subarray(Math.round(from * rate), Math.round(to * rate))
  return heard(cut(left), cut(right), rate)
}

export function rms(x: Float32Array): number {
  let sum = 0
  for (let i = 0, count = x.length; i < count; i += 1) sum += x[i] * x[i]
  return Math.sqrt(sum / Math.max(1, x.length))
}

/** The level of a stretch of one channel in dB. */
export const decibels = (x: Float32Array): number => 20 * Math.log10(rms(x) + 1e-12)

/** The power at each frequency, of at most the first 2.7 s at 24 kHz, and the hertz from one to the next. */
export function spectrum(x: Float32Array, rate: number): { power: Float64Array; step: number } {
  const size = 2 ** Math.min(16, Math.ceil(Math.log2(Math.max(1024, x.length))))
  const re = new Float64Array(size)
  const im = new Float64Array(size)
  const count = Math.min(size, x.length)
  for (let i = 0; i < count; i += 1) re[i] = x[i] * Math.sin((Math.PI * (i + 0.5)) / count) ** 2
  new Fft(size).forward(re, im)
  const power = new Float64Array(size / 2)
  for (let k = 0; k < power.length; k += 1) power[k] = re[k] * re[k] + im[k] * im[k]
  return { power, step: rate / size }
}

/** Where the weight of a sound lies, in hertz: half way between its low and its high, as an ear counts. */
export function brightness({ mid, rate }: Heard): number {
  const { power, step } = spectrum(mid, rate)
  let sum = 0
  let weighed = 0
  for (let k = Math.ceil(20 / step); k < power.length; k += 1) {
    // By octaves and not by hertz, as noise that is even in hertz is not even to an ear.
    const weight = power[k] / k
    sum += weight
    weighed += weight * Math.log2(k * step)
  }
  return 2 ** (weighed / sum)
}

/** The level in dB of what lies between two frequencies. */
export function band({ mid, rate }: Heard, low: number, high: number): number {
  const { power, step } = spectrum(mid, rate)
  let sum = 0
  for (let k = Math.ceil(low / step); k < Math.min(power.length, high / step); k += 1) {
    sum += power[k]
  }
  return 10 * Math.log10(sum + 1e-20)
}

/** How much of a sound lies over a frequency, in dB of the whole. */
export const over =
  (hz: number) =>
  (sound: Heard): number =>
    band(sound, hz, RATE / 2) - band(sound, 20, RATE / 2)

/** The lowest clear tone of a stretch, in hertz: the first peak within 14 dB of the highest. */
export function tone({ mid, rate }: Heard): number {
  const { power, step } = spectrum(mid, rate)
  let most = 0
  for (let k = 2; k < power.length; k += 1) if (power[k] > power[most]) most = k
  let k = Math.max(2, Math.floor(15 / step))
  while (k < most && (power[k] < power[most] / 25 || power[k] < power[k + 1])) k += 1
  const [a, b, c] = [power[k - 1], power[k], power[k + 1]].map((value) => Math.log(value + 1e-30))
  return (k + (a - c) / (2 * (a - 2 * b + c) || 1)) * step
}

/** The strongest tone of a stretch between two frequencies, in hertz. */
export function strongest({ mid, rate }: Heard, low = 20, high = rate / 2): number {
  const { power, step } = spectrum(mid, rate)
  let most = Math.ceil(low / step)
  for (let k = most; k < Math.min(power.length, high / step); k += 1) {
    if (power[k] > power[most]) most = k
  }
  return most * step
}

/** The level of every 5 ms, in dB. */
export function levels({ mid, rate }: Heard): number[] {
  const size = Math.round(rate * 0.005)
  const all: number[] = []
  for (let at = 0; at + size <= mid.length; at += size) {
    all.push(decibels(mid.subarray(at, at + size)))
  }
  return all
}

/** Seconds from its loudest moment until a sound stays `db` under it. */
export function lasting(sound: Heard, db = 30): number {
  const all = levels(sound)
  let top = 0
  for (let n = 0; n < all.length; n += 1) if (all[n] > all[top]) top = n
  let last = all.length - 1
  while (last > top && all[last] < all[top] - db) last -= 1
  return (last - top) * 0.005
}

/** When events begin, in seconds: where a sound is `db` louder than it was in the 30 ms before. */
export function onsets(sound: Heard, db = 9, floor = -45): number[] {
  const all = levels(sound)
  let top = -Infinity
  for (const level of all) top = Math.max(top, level)
  const at: number[] = []
  for (let n = 0; n < all.length; n += 1) {
    let before = -Infinity
    for (let k = Math.max(0, n - 6); k < n; k += 1) before = Math.max(before, all[k])
    const begins = all[n] > top + floor && all[n] > before + db
    if (begins && (at.length === 0 || n * 0.005 - at[at.length - 1] > 0.02)) at.push(n * 0.005)
  }
  return at
}

/** The weighted level of the loudest 50 ms over both channels, in dB, by the standard's own filter. */
export function loudest({ left, right, rate }: Heard): number {
  const { shelf, highpass } = kWeightingCoefficients(rate)
  const power = new Float64Array(left.length)
  for (const x of [left, right]) {
    const [one, two] = [new Biquad(shelf), new Biquad(highpass)]
    for (let i = 0; i < x.length; i += 1) power[i] += two.process(one.process(x[i])) ** 2
  }
  const size = Math.min(power.length, Math.round(rate * 0.05))
  let sum = 0
  let most = 0
  for (let i = 0; i < power.length; i += 1) {
    sum += power[i] - (i >= size ? power[i - size] : 0)
    if (i >= size - 1) most = Math.max(most, sum)
  }
  return 10 * Math.log10(most / size + 1e-12)
}

/** How alike left and right are: 1 for one sound in the middle, 0 for two with nothing in common. */
export function likeness({ left, right }: Heard): number {
  let [both, l, r] = [0, 0, 0]
  for (let i = 0; i < left.length; i += 1) {
    both += left[i] * right[i]
    l += left[i] * left[i]
    r += right[i] * right[i]
  }
  return both / Math.sqrt(l * r + 1e-20)
}

/** The peak between the samples, in dBTP. */
export function truePeak({ left, right, rate }: Heard): number {
  let peak = 0
  for (const x of [left, right]) peak = new TruePeakDetector(rate).pushBlock(x, x.length, peak)
  return 20 * Math.log10(peak)
}

/** The largest difference between two channels of one length. */
export function apart(a: Float32Array, b: Float32Array): number {
  let most = 0
  for (let i = 0; i < Math.min(a.length, b.length); i += 1) {
    most = Math.max(most, Math.abs(a[i] - b[i]))
  }
  return most
}

/** One handle of a kind, turned: what is measured of a sound, and how that has to differ. */
export interface Turn {
  /** The handle, as the kind names it. */
  readonly handle: string
  /** What the line of the handle says, as it is measured here. */
  readonly says: string
  readonly from: object
  readonly to: object
  readonly measure: (sound: Heard) => number
  /** Between what and what the second measures, taking the first away from it. */
  readonly more: readonly [least: number, most: number]
}

/**
 * A test for each turn, one more where the handle can be turned while the
 * layer lasts, and one that every handle of the kind has a turn: a handle
 * that does nothing would be the model's to find out.
 */
export function turnsOf(handles: Handles, base: object, turns: readonly Turn[]): void {
  it('has every handle tried', () => {
    expect([...new Set(turns.map(({ handle }) => handle))].sort()).toEqual(
      Object.keys(handles).sort(),
    )
  })
  const holds = (one: number, two: number, [least, most]: Turn['more']): void => {
    expect(two - one, `from ${one} to ${two}`).toBeGreaterThanOrEqual(least)
    expect(two - one, `from ${one} to ${two}`).toBeLessThanOrEqual(most)
  }
  it.each(turns)('$handle: $says', async ({ from, to, measure: measured, more }) => {
    const one = measured(await layered({ ...base, ...from }))
    holds(one, measured(await layered({ ...base, ...to })), more)
  })
  const moves = turns.filter(({ handle }) => {
    const turned = handles[handle]
    return 'moves' in turned && turned.moves
  })
  it.each(moves)(
    '$handle, turned while it lasts: $says',
    async ({ handle, from, to, measure: measured, more }) => {
      const [first, then] = [from, to].map((turn): Fields => ({ ...base, ...turn }))
      // Held, turned and held again, each for as long as the two above last.
      const long = Number(first.seconds)
      const points = [first[handle], first[handle], then[handle], then[handle]]
      const sound = await layered({ ...first, [handle]: points, seconds: 3 * long })
      holds(measured(part(sound, 0, long)), measured(part(sound, 2 * long, 3 * long)), more)
    },
  )
}

/** The octaves from one frequency to another, for a measure that has to grow by a ratio. */
export const octaves = (hz: number): number => Math.log2(hz)
/** Where the weight of a sound lies, so counted. */
export const bright = (sound: Heard): number => octaves(brightness(sound))

/** Whether a move is written as one stretch of it, two times or more: `[0, 0.9, 0.2, 0, 0.9, 0.2, 0]`. */
function overAndOver(move: unknown): boolean {
  if (!Array.isArray(move)) return false
  const steps = move.length - 1
  const rounds = Array.from({ length: Math.floor(steps / 2) }, (_, n) => n + 2)
  return rounds.some((times) => {
    const long = steps / times
    return long >= 2 && move.every((point, n) => n + long > steps || point === move[n + long])
  })
}

/**
 * Every recipe of a family held to what every recipe has to keep. None may last
 * over `longest` seconds. `machines` are those in which something comes again
 * exactly as it was, as only a machine or a circuit does it.
 */
export function bankOf(
  recipes: readonly StartingRecipe[],
  longest = 60,
  machines: readonly string[] = [],
): void {
  // Any of them may play an instrument or an effect of the package.
  beforeAll(readAssetsFromSource)

  it('each have an id, a line and at least four words to be found by', () => {
    const ids = recipes.map(({ id }) => id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const { id, recipe } of recipes) {
      expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
      expect(recipe.about.length, id).toBeGreaterThan(10)
      expect(new Set(recipe.tags).size, id).toBeGreaterThanOrEqual(4)
    }
  })

  it('have parts of one event that stay together, however often it comes', () => {
    for (const { id, recipe } of recipes) {
      const again = Object.entries(recipe.layers).flatMap(([name, { at = 0, repeat }]) =>
        repeat ? [{ name, at, repeat }] : [],
      )
      // Layers that come as often as each other draw the same waits and the same sides. What else goes into those has to be alike too.
      const comes = ({ every, times, quicken = 1, vary = 0.3, spread = 0 }: Repeat): object => {
        const stretched = recipe.loop === true && times === undefined
        return { every, quicken, vary, spread, stretched }
      }
      for (const [n, one] of again.entries()) {
        for (const other of again.slice(n + 1)) {
          const asOften = String(one.repeat.every) === String(other.repeat.every)
          // What a bed begins with may be anything in it, and two parts of a machine keep step by themselves.
          const begins = Math.min(one.at, other.at) > 0 || !recipe.loop
          const drifts = one.repeat.vary !== 0 || other.repeat.vary !== 0
          const atOnce = Math.abs(one.at - other.at) < 0.04 && begins && drifts
          if (!asOften && !atOnce) continue
          expect(comes(other.repeat), `${id}: ${one.name} and ${other.name}`).toEqual(
            comes(one.repeat),
          )
        }
      }
    }
  })

  it('have nothing that comes again exactly as it was, but for what a machine makes', () => {
    const exact = recipes.filter(({ recipe }) =>
      Object.values(recipe.layers).some(
        ({ repeat, ...handles }) => repeat?.vary === 0 || Object.values(handles).some(overAndOver),
      ),
    )
    expect(exact.map(({ id }) => id).sort()).toEqual([...machines].sort())
  })

  it.each(recipes)('$id', async ({ id, recipe }) => {
    const { issues } = readRecipe(recipe)
    expect(issues).toEqual([])
    const sound = await made(id)
    for (const x of [sound.left, sound.right]) {
      expect(x.every((sample) => Number.isFinite(sample))).toBe(true)
    }
    expect(truePeak(sound)).toBeCloseTo(recipe.level ?? -1, 1)
    if (recipe.seconds !== undefined) expect(sound.seconds).toBeCloseTo(recipe.seconds, 3)
    expect(sound.seconds).toBeLessThanOrEqual(longest)
    if (recipe.loop) joins(sound)
    else {
      expect(Math.abs(sound.left[sound.left.length - 1])).toBe(0)
      expect(Math.abs(sound.right[sound.right.length - 1])).toBe(0)
      // It is over when nothing is left of it, and does not go on in silence.
      const end = part(sound, Math.max(0, sound.seconds - 0.5), sound.seconds)
      expect(decibels(end.mid)).toBeGreaterThan(Math.max(...levels(sound)) - 70)
    }
    // No side of it is the nearer one, unless it goes from one to the other.
    if (!Object.values(recipe.layers).some(({ pan }) => Array.isArray(pan))) {
      expect(Math.abs(decibels(sound.left) - decibels(sound.right))).toBeLessThan(3.5)
    }
    // A bed is all around. What goes round sooner is one thing, as an alarm is.
    if (recipe.loop && sound.seconds > 10) expect(likeness(sound)).toBeLessThan(0.95)
  })
}

/** How sharply a loop turns between two of its frames, at most: by the change in how its bend changes. */
function turning(x: Float32Array, from: number, to: number): number {
  const at = (i: number): number => x[(i + x.length) % x.length]
  let most = 0
  for (let i = from; i < to; i += 1) {
    most = Math.max(most, Math.abs(at(i + 1) - 3 * at(i) + 3 * at(i - 1) - at(i - 2)))
  }
  return most
}

/** Holds a loop to its join: no larger a step than beside it, no click, and no dip. */
export function joins(sound: Heard): void {
  const { rate } = sound
  const near = Math.round(0.02 * rate)
  const brief = Math.round(0.001 * rate)
  for (const x of [sound.left, sound.right]) {
    const frames = x.length
    let beside = 0
    for (let i = 1; i < near; i += 1) {
      beside = Math.max(beside, Math.abs(x[i] - x[i - 1]))
      beside = Math.max(beside, Math.abs(x[frames - i] - x[frames - i - 1]))
    }
    expect(Math.abs(x[0] - x[frames - 1])).toBeLessThanOrEqual(beside * 1.05 + 1e-6)
    // A leap that a filter has smoothed is no step any more and clicks all the same.
    const sharpest = Math.max(turning(x, -near, -brief), turning(x, brief, near))
    expect(turning(x, -brief, brief)).toBeLessThanOrEqual(4 * sharpest + 1e-6)
  }
  const level = (middle: number, width: number): number => {
    const frames = sound.left.length
    let sum = 0
    const half = Math.round((width / 2) * rate)
    for (let i = -half; i < half; i += 1) {
      const at = (((Math.round(middle * rate) + i) % frames) + frames) % frames
      sum += sound.left[at] ** 2 + sound.right[at] ** 2
    }
    return 10 * Math.log10(sum / (4 * half) + 1e-12)
  }
  // Around the join as around other places near it, where a sound moves by itself.
  const places = [-0.4, -0.3, -0.2, -0.1, 0.1, 0.2, 0.3, 0.4].map((at) => level(at, 0.05))
  const at = level(0, 0.05)
  expect(at).toBeGreaterThanOrEqual(Math.min(...places) - 2)
  expect(at).toBeLessThanOrEqual(Math.max(...places) + 2)
}
