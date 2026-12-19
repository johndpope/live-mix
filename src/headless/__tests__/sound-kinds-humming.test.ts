// What turns or beats. What is measured is what tells an engine from a tone
// generator: strokes that can be counted where they are drawn apart, that no
// two of them are alike, and a housing that rings along.

import { describe, expect, it } from 'vitest'

import { KINDS } from '../sound'
import {
  apart,
  decibels,
  type Heard,
  joins,
  layered,
  levels,
  loudest,
  octaves,
  onsets,
  over,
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
    for (let k = Math.ceil((0.5 * pitch) / step); k * step < 20 * pitch; k += 1) {
      const nth = (k * step) / pitch
      all += power[k]
      if (Math.abs(nth - Math.round(nth)) < 0.1) on += power[k]
    }
    return 10 * Math.log10(on / all)
  }

/** How far what lies within three semitones of a pitch strays from the middle of it, in semitones. */
const spread =
  (pitch: number) =>
  ({ mid, rate }: Heard): number => {
    const { power, step } = spectrum(mid, rate)
    let [sum, mean, square] = [0, 0, 0]
    for (
      let k = Math.ceil((pitch * 2 ** (-3 / 12)) / step);
      k * step < pitch * 2 ** (3 / 12);
      k += 1
    ) {
      const off = 12 * octaves((k * step) / pitch)
      sum += power[k]
      mean += off * power[k]
      square += off * off * power[k]
    }
    return Math.sqrt(square / sum - (mean / sum) ** 2)
  }

/** How far apart the loudest and the quietest of the levels in the middle of a sound lie, in dB. */
function swings(sound: Heard): number {
  const all = levels(sound)
    .slice(20, -20)
    .sort((a, b) => a - b)
  return all[Math.floor(0.95 * all.length)] - all[Math.floor(0.05 * all.length)]
}

/** How far the strongest tone near `hz` strays, in semitones. */
const wavers =
  (hz: number) =>
  (sound: Heard): number => {
    const tones: number[] = []
    for (let at = 0.1; at + 0.2 < sound.seconds; at += 0.1) {
      tones.push(12 * octaves(strongest(part(sound, at, at + 0.2), hz * 0.6, hz * 1.5)))
    }
    return Math.max(...tones) - Math.min(...tones)
  }

/** How unlike the strokes of a slow machine are: how far their peaks stray, in dB. */
function unlike(sound: Heard): number {
  const all = levels(sound)
  const peaks = onsets(sound, 6, -40)
    .slice(1, -1)
    .map((at) => Math.max(...all.slice(Math.round(at / 0.005), Math.round(at / 0.005) + 8)))
  const mean = peaks.reduce((sum, peak) => sum + peak, 0) / peaks.length
  return Math.sqrt(peaks.reduce((sum, peak) => sum + (peak - mean) ** 2, 0) / peaks.length)
}

/** A machine so slow that what happens between two of its strokes can be heard. */
const SLOW = { pitch: 5, strokes: 1, roughness: 0, air: 0, wobble: 0, seconds: 3 }

describe('what turns or beats', () => {
  turnsOf(KINDS.humming.handles, { kind: 'humming', seconds: 2 }, [
    {
      handle: 'pitch',
      says: 'two octaves up is four times as high',
      from: { pitch: 110, strokes: 0, roughness: 0, air: 0, wobble: 0 },
      to: { pitch: 440, strokes: 0, roughness: 0, air: 0, wobble: 0 },
      measure: (sound) => octaves(tone(sound)),
      more: [1.95, 2.05],
    },
    {
      handle: 'strokes',
      says: 'strokes that are drawn apart leave it quiet between them',
      from: { pitch: 12, strokes: 0, air: 0, body: 0.2 },
      to: { pitch: 12, strokes: 1, air: 0, body: 0.2 },
      measure: swings,
      more: [8, 100],
    },
    {
      handle: 'roughness',
      says: 'an uneven one has strokes that are weak and others that are strong',
      from: { pitch: 10, strokes: 1, roughness: 0, air: 0, seconds: 5 },
      to: { pitch: 10, strokes: 1, roughness: 1, air: 0, seconds: 5 },
      measure: unlike,
      more: [1.5, 20],
    },
    {
      handle: 'brightness',
      says: 'a bright one has more over 2 kHz',
      from: { brightness: 0 },
      to: { brightness: 1 },
      measure: over(2000),
      more: [12, 80],
    },
    {
      handle: 'air',
      says: 'what is air has no pitch',
      from: { pitch: 200, roughness: 0, wobble: 0, air: 0 },
      to: { pitch: 200, roughness: 0, wobble: 0, air: 1 },
      measure: onPitch(200),
      more: [-12, -2],
    },
    {
      handle: 'wobble',
      says: 'what wavers goes up and down with its pitch',
      from: { pitch: 400, strokes: 0, roughness: 0, wobble: 0, seconds: 4 },
      to: { pitch: 400, strokes: 0, roughness: 0, wobble: 1, seconds: 4 },
      measure: wavers(400),
      more: [2, 12],
    },
    {
      handle: 'body',
      says: 'a housing rings on after each stroke',
      from: { ...SLOW, body: 0 },
      to: { ...SLOW, body: 1 },
      // How far it has fallen in the quiet before the next stroke.
      measure: swings,
      more: [-200, -10],
    },
  ])

  it('has as many strokes in a second as its pitch says', async () => {
    const beats = await layered({
      kind: 'humming',
      pitch: 8,
      strokes: 1,
      roughness: 0.2,
      wobble: 0,
      body: 0.2,
      seconds: 5,
    })
    const at = onsets(beats, 6, -30)
    expect(at.length).toBeGreaterThanOrEqual(38)
    expect(at.length).toBeLessThanOrEqual(41)
  })

  it('makes a stroke as long as it is, however seldom it comes', async () => {
    /** For how many seconds of the time from one to the next it is within 20 dB of its loudest. */
    const long = async (pitch: number): Promise<number> => {
      const bare = { ...SLOW, pitch, body: 0, seconds: 1 }
      const all = levels(part(await layered({ kind: 'humming', ...bare }), 0.3, 0.3 + 1 / pitch))
      return 0.005 * all.filter((level) => level > Math.max(...all) - 20).length
    }
    // At 4 Hz they come four times as seldom as at 16.
    expect(await long(4)).toBeLessThan(1.5 * (await long(16)))
  })

  it('speeds up as its pitch does', async () => {
    const start = await layered({
      kind: 'humming',
      pitch: [80, 320],
      strokes: 0.2,
      roughness: 0,
      air: 0,
      wobble: 0,
      seconds: 3,
    })
    const [before, after] = [part(start, 0.05, 0.4), part(start, 2.6, 2.95)].map((one) => tone(one))
    // A little over an eighth of the way from 80 Hz, and as much before 320 Hz.
    expect(before).toBeGreaterThan(80)
    expect(before).toBeLessThan(110)
    expect(after).toBeGreaterThan(235)
    expect(after).toBeLessThan(325)
  })

  it('is many at once where it is rough and runs together, as a swarm is', async () => {
    const swarm = {
      kind: 'humming',
      pitch: 220,
      strokes: 0,
      brightness: 0.8,
      air: 0,
      body: 0,
      seconds: 3,
    }
    const one = await layered({ ...swarm, roughness: 0 })
    const all = await layered({ ...swarm, roughness: 0.9 })
    expect(onPitch(220)(all)).toBeLessThan(onPitch(220)(one) - 2)
  })

  it.each([
    { what: 'gathers', roughness: [0, 0, 0.9, 0.9], many: 4, one: 0 },
    { what: 'thins out', roughness: [0.9, 0.9, 0, 0], many: 0, one: 4 },
  ])('$what as a swarm does while it gets rough or even', async ({ roughness, many, one }) => {
    const bare = { strokes: 0, brightness: 0.8, air: 0, body: 0, wobble: 0, seconds: 6 }
    const sound = await layered({ kind: 'humming', pitch: 220, ...bare, roughness })
    const [swarm, alone] = [many, one].map((at) => part(sound, at, at + 2))
    // Each of a swarm has a pitch of its own.
    expect(spread(220)(alone)).toBeLessThan(0.1)
    expect(spread(220)(swarm)).toBeGreaterThan(0.6)
    expect(Math.abs(decibels(swarm.mid) - decibels(alone.mid))).toBeLessThan(3)
  })

  it('goes round with no seam, as a tone or stroke by stroke', async () => {
    for (const strokes of [0, 1]) {
      const engine = {
        kind: 'humming',
        pitch: 30.7,
        strokes,
        roughness: 0.5,
        wobble: 0.5,
        air: 0.4,
      }
      const sound = await rendered({ loop: true, seconds: 3, layers: { engine } })
      expect(loudest(sound)).toBeGreaterThan(-50)
      joins(sound)
    }
  })

  it('never beats in step where it is many, not even where its loop begins', async () => {
    const swarm = { kind: 'humming', pitch: 230, strokes: 0, roughness: 0.8, air: 0, body: 0 }
    let [begins, goesOn] = [0, 0]
    for (let variation = 0; variation < 6; variation += 1) {
      const recipe = { loop: true, seconds: 2, layers: { swarm } }
      const { mid, rate } = await rendered(recipe, { variation })
      const square = (from: number, to: number): number =>
        mid.subarray(from * rate, to * rate).reduce((sum, x) => sum + x * x, 0) / (to - from)
      begins += square(0, 0.025) + square(1.975, 2)
      goesOn += 2 * square(0.1, 1.9)
    }
    expect(10 * Math.log10(begins / goesOn)).toBeLessThan(1)
    expect(10 * Math.log10(begins / goesOn)).toBeGreaterThan(-1)
  })

  it('runs otherwise in every variation, and as loud', async () => {
    const recipe = { layers: { one: { kind: 'humming', seconds: 1 } } }
    const [first, again, other] = [
      await rendered(recipe),
      await rendered(recipe),
      await rendered(recipe, { variation: 1 }),
    ]
    expect(apart(first.left, again.left)).toBe(0)
    expect(apart(first.left, other.left)).toBeGreaterThan(0.05)
    expect(Math.abs(loudest(first) - loudest(other))).toBeLessThan(1)
  })

  it('is one animal in each of its takes, however much it wavers', async () => {
    const wings = { kind: 'humming', pitch: 240, strokes: 0, roughness: 0.3, wobble: 0.85 }
    const recipe = {
      layers: { one: { ...wings, brightness: 0.95, body: 0, air: 0, seconds: 0.8 } },
    }
    const all: number[] = []
    for (let variation = 0; variation < 10; variation += 1) {
      const { mid, rate } = await rendered(recipe, { variation })
      const { power, step } = spectrum(mid, rate)
      // Where its lowest tone lies on average, as it sways.
      let [sum, places] = [0, 0]
      for (let k = Math.ceil(160 / step); k < 340 / step; k += 1) {
        sum += power[k]
        places += power[k] * 12 * octaves(k * step)
      }
      all.push(places / sum)
    }
    // Ten of them within two semitones: a third and more apart they are heard as others.
    expect(Math.max(...all) - Math.min(...all)).toBeLessThan(2.1)
  })
})
