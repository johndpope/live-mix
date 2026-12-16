// How it is found out how loud a space gives back what a part sends it.

import { describe, expect, it } from 'vitest'

import { type PieceSpace } from '../piece/format'
import { hear } from '../piece/series'
import { correctionOf, type Trial, trialOf } from '../piece/spaces'
import { type RenderedStretch } from '../piece/stretch-job'
import { hiss, take } from './piece-support'

const RATE = 48_000
const HALL: PieceSpace = { name: 'hall', level: 0, devices: [{ deviceId: 'hall-reverb' }] }

/** A part made into sound: so many seconds of noise, each as loud as `at` says. */
function made(key: string, seconds: number, at: (sec: number) => number) {
  const noise = hiss(1)
  const [channel] = take(seconds, (sec) => at(sec) * noise()).channels
  const audio = { sampleRate: RATE, channels: [channel, channel.slice()] }
  const bands = new Float32Array(0)
  return { key, made: { audio, ...hear(audio), bands } satisfies RenderedStretch }
}

const trial = (...args: Parameters<typeof made>[]): Trial => {
  const found = trialOf(
    HALL,
    args.map((each) => made(...each)),
    RATE,
    1,
  )
  if (!found) throw new Error('there is nothing to try')
  return found
}

describe('a part that is tried in a space', () => {
  it('is tried with the twelve seconds of it that have the most in them', async () => {
    const loud = (sec: number): number => (sec >= 7 && sec < 19 ? 0.5 : 0.05)
    const { job, frames } = trial(['quiet', 20, () => 0.01], ['a', 25, loud])
    expect(frames).toBe(16 * RATE)
    const { recordings } = await job()
    const [left] = recordings?.takes[0].channels ?? []
    expect(left.length).toBe(12 * RATE)
    const strong = (from: number): number =>
      Math.sqrt(left.subarray(from, from + 4800).reduce((sum, x) => sum + x * x, 0) / 4800)
    expect(strong(0.1 * RATE)).toBeGreaterThan(0.2)
    expect(strong(11.8 * RATE)).toBeGreaterThan(0.2)
    // Its cut ends are no clicks.
    expect(Math.abs(left[0])).toBeLessThan(1e-3)
  })

  it('is tried at one level, however loud it was made', async () => {
    const [soft, loud] = [trial(['a', 4, () => 0.01]), trial(['b', 4, () => 0.5])]
    expect(soft.sent).toBeCloseTo(loud.sent, 5)
    const gainOf = async ({ job }: Trial) => (await job()).recordings?.hits[0].gain ?? 0
    expect((await gainOf(soft)) / (await gainOf(loud))).toBeCloseTo(50, 3)
    expect((await soft.job()).onlyHeard).toBe(true)
  })

  it('is another trial for other sound and for another space, and the same for the same', () => {
    const sounds = [made('a', 2, () => 0.1)]
    const keyOf = (space: PieceSpace, of = sounds): string | undefined =>
      trialOf(space, of, RATE, 1)?.key
    expect(keyOf({ ...HALL, name: 'another', level: -6 })).toBe(keyOf(HALL))
    expect(keyOf({ ...HALL, devices: [{ deviceId: 'plate-reverb' }] })).not.toBe(keyOf(HALL))
    expect(keyOf(HALL, [made('b', 2, () => 0.1)])).not.toBe(keyOf(HALL))
  })

  it('is not tried when it is silent', () => {
    expect(trialOf(HALL, [made('a', 2, () => 0)], RATE, 1)).toBeUndefined()
    expect(trialOf(HALL, [], RATE, 1)).toBeUndefined()
  })
})

describe('what a part is turned up by in a space', () => {
  const backWith = (share: number): number =>
    correctionOf(
      { ...trial(['a', 2, () => 0.1]), sent: 1 },
      {
        ...hear(take2(1)),
        power: Float32Array.of(share / 2, share / 2),
      },
    )

  it('is what is missing of what went in', () => {
    expect(backWith(1)).toBeCloseTo(0, 6)
    expect(backWith(0.25)).toBeCloseTo(6.02, 2)
    expect(backWith(4)).toBeCloseTo(-6.02, 2)
  })

  it('has an end, and is nothing where nothing comes back', () => {
    expect(backWith(1e-9)).toBe(24)
    expect(backWith(1e9)).toBe(-24)
    expect(backWith(0)).toBe(0)
  })
})

/** Silence in two channels. */
function take2(seconds: number) {
  const channels = [0, 1].map(() => new Float32Array(seconds * RATE))
  return { sampleRate: RATE, channels }
}
