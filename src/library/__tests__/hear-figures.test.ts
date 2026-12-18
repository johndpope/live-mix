// The figures of a sound that need no judgement: how loud, how bright, how
// its energy is shared out, how it starts and ends, and where it is hit.

import { describe, expect, it } from 'vitest'

import { HEARING_VERSION, hearSound } from '../hear'
import { dying, harmonics, laid, noise, RATE, shaped, tick, tone } from './fixtures/made-audio'
import { rangeOfSure } from './fixtures/set-figures'

/** Every number anywhere in a value. */
function numbersIn(value: unknown): number[] {
  if (typeof value === 'number') return [value]
  if (value === null || typeof value !== 'object') return []
  return Object.values(value).flatMap(numbersIn)
}

const click = new Float32Array(4410)
click[2000] = 1

/** A tone with one sample of another value in it. */
function withOne(value: number): Float32Array {
  const sound = tone(1, 441)
  sound[7000] = value
  return sound
}

const EDGES: Readonly<Record<string, readonly [audio: readonly Float32Array[], rate: number]>> = {
  'no channels': [[], RATE],
  'a file of no frames': [[new Float32Array(0)], RATE],
  'one sample': [[Float32Array.of(0.5)], RATE],
  'a file of one frame': [[Float32Array.of(0.5), Float32Array.of(-0.5)], RATE],
  'three samples': [[Float32Array.of(0.5, -0.2, 0.1)], RATE],
  silence: [[new Float32Array(RATE)], RATE],
  'a click': [[click], RATE],
  'a looped tone': [[tone(1, 441)], RATE],
  'a constant': [[new Float32Array(RATE).fill(0.5)], RATE],
  'a hundred samples of noise': [[noise(100 / RATE)], RATE],
  'a tone at 8 kHz': [[tone(0.5, 300, [[1, 0.5]], 8000)], 8000],
  'a tone at 192 kHz': [[tone(0.5, 300, [[1, 0.5]], 192000)], 192000],
  'a sample that is no number': [[withOne(NaN)], RATE],
  'an infinite sample': [[withOne(-Infinity), withOne(Infinity)], RATE],
  'the largest sample there is': [[withOne(3.4e38)], RATE],
}

describe('the figures of a sound', () => {
  it.each(Object.entries(EDGES))('are numbers or null for %s', (_, [audio, rate]) => {
    const heard = hearSound(audio, rate)
    expect(numbersIn(heard).filter((value) => !Number.isFinite(value))).toEqual([])
    const [least, most] = rangeOfSure([{ is: heard }])
    expect(least).toBeGreaterThanOrEqual(0)
    expect(most).toBeLessThanOrEqual(1)
    expect(heard).toMatchObject({
      version: HEARING_VERSION,
      channels: audio.length,
      sampleRate: rate,
      seconds: (audio[0]?.length ?? 0) / rate,
    })
  })

  it('are of what is around a sample that is no number, as if there were nothing in its place', () => {
    const sound = hearSound([withOne(0)], RATE)
    for (const broken of [NaN, Infinity, -Infinity]) {
      expect(hearSound([withOne(broken)], RATE)).toEqual(sound)
    }
    // One that is a number is still the largest there is: that is how the file would play.
    const { peakDb, ...others } = sound
    expect(peakDb).toBeCloseTo(-6, 1)
    const loud = expect.closeTo(200, 3) as number
    expect(hearSound([withOne(1e10)], RATE)).toEqual({ ...others, peakDb: loud })
  })

  it('are of the stretch that every channel has', () => {
    const heard = hearSound([tone(1, 440), tone(0.9, 440)], RATE)
    expect(heard.seconds).toBeCloseTo(0.9, 6)
    expect(heard.lufs).toBeCloseTo(hearSound([tone(0.9, 440), tone(0.9, 440)], RATE).lufs ?? 0, 6)
  })

  it('are of nothing for silence, and not for a very soft sound', () => {
    expect(hearSound([new Float32Array(RATE)], RATE)).toMatchObject({
      silent: true,
      lufs: null,
      loudestDb: null,
      peakDb: null,
      brightnessHz: null,
      onsetsSec: [],
      pitch: null,
      key: null,
      tempo: null,
      loop: { value: false },
      family: { value: 'unknown' },
    })
    expect(hearSound([new Float32Array(RATE).fill(0.1)], RATE).silent).toBe(true)
    const soft = hearSound([tone(1, 440, [[1, 0.001]])], RATE)
    expect(soft.silent).toBe(false)
    expect(soft.peakDb).toBeCloseTo(-60, 1)
  })
})

describe('loudness', () => {
  // A 997 Hz sine at full scale in one channel is -3.01 LUFS by the standard, in two it is 0.
  const sine = tone(3, 997, [[1, 0.1]])

  it('is that of the standard, one channel being one speaker', () => {
    expect(hearSound([sine, sine], RATE).lufs).toBeCloseTo(-20, 1)
    expect(hearSound([sine], RATE).lufs).toBeCloseTo(-23.01, 1)
  })

  it('is not given under 400 ms', () => {
    expect(hearSound([tone(0.39, 997)], RATE).lufs).toBeNull()
    expect(hearSound([tone(0.41, 997)], RATE).lufs).not.toBeNull()
  })

  it('has the loudest 50 ms as a mean level, and the largest sample', () => {
    const swelling = shaped(tone(1.2, 1000, [[1, 1]]), (sec) =>
      sec > 0.5 && sec < 0.7 ? 0.5 : 0.1,
    )
    const heard = hearSound([swelling, swelling], RATE)
    expect(heard.loudestDb).toBeCloseTo(20 * Math.log10(0.5 / Math.SQRT2), 1)
    expect(heard.peakDb).toBeCloseTo(20 * Math.log10(0.5), 1)
  })
})

describe('the spectrum', () => {
  it('has its centre between two tones of equal power', () => {
    const pair = tone(1, 400, [
      [1, 0.3],
      [3, 0.3],
    ])
    const heard = hearSound([pair], RATE).brightnessHz
    expect(heard).toBeGreaterThan(790)
    expect(heard).toBeLessThan(810)
  })

  it('has the same centre whatever quiet follows the sound', () => {
    const hit = shaped(tone(0.5, 2000), dying(0.3))
    const alone = hearSound([hit], RATE).brightnessHz ?? 0
    const inAir = laid(4, [
      [0, hit],
      [0, noise(4, 0.0005)],
    ])
    const heard = hearSound([inAir], RATE).brightnessHz ?? 0
    expect(Math.abs(heard / alone - 1)).toBeLessThan(0.03)
  })

  it('is found where a short hit stands alone in a minute of nothing', () => {
    const hit = tick(0.05)
    const alone = hearSound([hit], RATE)
    const lost = hearSound([laid(60, [[31.31, hit]])], RATE)
    expect(Math.abs((lost.brightnessHz ?? 0) / (alone.brightnessHz ?? 1) - 1)).toBeLessThan(0.03)
    alone.shares.forEach((share, i) => expect(lost.shares[i]).toBeCloseTo(share, 1))
  })

  it('is shared out by power under 150 Hz, to 2 kHz, to 8 kHz and over', () => {
    const shares = [0.4, 0.3, 0.2, 0.1]
    const sound = tone(
      1,
      60,
      [60, 600, 4000, 12000].map((hz, i) => [hz / 60, 0.5 * Math.sqrt(shares[i])] as const),
    )
    const heard = hearSound([sound], RATE).shares
    shares.forEach((share, i) => expect(Math.abs(heard[i] - share)).toBeLessThan(0.02))
    expect(heard[0] + heard[1] + heard[2] + heard[3]).toBeCloseTo(1, 6)
  })

  it('is tonal for a tone, high or low, and for a chord, and not for noise', () => {
    const chord = laid(1, [
      [0, tone(1, 262, harmonics(1, 6)), 0.3],
      [0, tone(1, 330, harmonics(1, 6)), 0.3],
      [0, tone(1, 392, harmonics(1, 6)), 0.3],
    ])
    expect(hearSound([tone(1, 3000)], RATE).tonal).toBeGreaterThan(0.9)
    expect(hearSound([tone(1, 45, harmonics(1, 20))], RATE).tonal).toBeGreaterThan(0.9)
    expect(hearSound([chord], RATE).tonal).toBeGreaterThan(0.8)
    expect(hearSound([noise(1)], RATE).tonal).toBeLessThan(0.2)
    expect(hearSound([tick(0.2)], RATE).tonal).toBeLessThan(0.25)
  })
})

describe('how a sound starts and ends', () => {
  it('is timed from where it begins to its full level', () => {
    const slow = shaped(tone(1.5, 500), (sec) => Math.min(1, sec / 0.4))
    const late = laid(2, [[0.5, slow]])
    for (const sound of [slow, late]) {
      const { attackSec } = hearSound([sound], RATE)
      expect(attackSec).toBeGreaterThan(0.33)
      expect(attackSec).toBeLessThan(0.42)
    }
    expect(hearSound([shaped(tone(1, 500), dying(0.6))], RATE).attackSec).toBeLessThan(0.02)
  })

  it('is timed from its full level to 40 dB under it, or to its end', () => {
    // 60 dB in 1.2 seconds is 40 dB in 0.8.
    const struck = hearSound([shaped(tone(2, 500), dying(1.2))], RATE)
    expect(struck.tailSec).toBeGreaterThan(0.74)
    expect(struck.tailSec).toBeLessThan(0.86)
    expect(hearSound([tone(1, 500)], RATE).tailSec).toBeGreaterThan(0.95)
    expect(hearSound([tone(1, 500)], RATE).tailSec).toBeLessThanOrEqual(1)
  })

  it.each([
    ['a little over the middle', (value: number) => value + 0.014],
    ['under the middle by a step of 8 bits', (value: number) => Math.round(128 * value - 1) / 128],
  ])('is timed as well in a file that comes to rest %s', (_, moved) => {
    // Some recorders leave a constant in every sample. It cannot be heard.
    const late = laid(2.5, [[0.3, shaped(tone(2, 500), dying(1.2))]])
    const { attackSec, tailSec } = hearSound([late.map(moved)], RATE)
    expect(attackSec).toBeLessThan(0.02)
    expect(tailSec).toBeGreaterThan(0.7)
    expect(tailSec).toBeLessThan(0.86)
  })

  it('has its hits where they are, to 10 ms', () => {
    const at = [0, 0.5, 1.02, 1.37, 1.75]
    const hits = laid(
      2,
      at.map((sec, i) => [sec, tick(0.15, 0.5, i)] as const),
    )
    const heard = hearSound([hits], RATE).onsetsSec
    expect(heard).toHaveLength(at.length)
    at.forEach((sec, i) => expect(Math.abs(heard[i] - sec)).toBeLessThan(0.01))
  })
})
