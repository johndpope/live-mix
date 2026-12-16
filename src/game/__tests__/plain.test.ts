import { describe, expect, it } from 'vitest'

import { createEngine } from '../../core/Engine'
import { asAudioContext, type HeadlessContext } from '../../headless/context'
import { contextOf, ones, playing, RATE, rendered } from '../../headless/__tests__/context-support'
import { createPlainDucking, createPlainLimiter, type Ducking, hasWorklets } from '../plain'
import { at, peakDb, rmsDb, tone } from './support'

/** What is left of a steady 1 that plays on a bus with the ducking on it, in dB at a time. */
async function ducked(
  seconds: number,
  cues: (ducking: Ducking, context: HeadlessContext) => void,
): Promise<(at: number) => number> {
  const context = contextOf(Math.round(seconds * RATE))
  const engine = createEngine({ context: asAudioContext(context) })
  const bus = engine.addBus('music')
  const source = playing(context, [ones(Math.round(seconds * RATE))])
  source.connect(bus.input as never)
  source.start()
  cues(createPlainDucking(asAudioContext(context), [{ bus, db: 9 }]), context)
  const [left] = await rendered(context)
  return (at) => 20 * Math.log10(left[Math.round(at * RATE)])
}

describe('ducking without worklets', () => {
  it('holds the rest down from the beginning of a line to its end, and then lets it back', async () => {
    const level = await ducked(6, (ducking) => ducking.speak(0.9, 3))
    expect(level(0.89)).toBeCloseTo(0, 3)
    expect(level(1)).toBeLessThan(-8)
    expect(level(1.2)).toBeCloseTo(-9, 1)
    expect(level(3.29)).toBeCloseTo(-9, 1)
    expect(level(3.9)).toBeGreaterThan(-4)
    expect(level(5.9)).toBeGreaterThan(-0.2)
  })

  it('stays down from one line to the next', async () => {
    const level = await ducked(6, (ducking) => {
      ducking.speak(0.9, 2)
      ducking.speak(2.25, 4)
    })
    for (const at of [1.9, 2.2, 2.3, 2.5, 3, 4.2]) expect(level(at)).toBeCloseTo(-9, 1)
    expect(level(5.9)).toBeGreaterThan(-0.5)
  })

  it('comes back when a line is cut, and stays there when its share changes after that', async () => {
    const level = await ducked(6, (ducking, context) => {
      ducking.speak(0.9, 5)
      at(context, 2, () => ducking.stop(2))
      at(context, 3, () => ducking.share(0.5, 3))
    })
    expect(level(1.9)).toBeCloseTo(-9, 1)
    expect(level(2.25)).toBeCloseTo(-9, 1)
    for (const time of [4.5, 5.9]) expect(level(time)).toBeGreaterThan(-0.4)
  })

  it('goes down by its share, which may change before a line and in the middle of it', async () => {
    const level = await ducked(6, (ducking, context) => {
      const shareAt = (value: number, time: number): void =>
        at(context, time, () => ducking.share(value, time))
      shareAt(0.5, 0.3)
      at(context, 0.6, () => ducking.speak(0.9, 4))
      shareAt(0.25, 0.8)
      shareAt(1, 2)
      shareAt(0, 3)
    })
    const under = (share: number): number => 20 * Math.log10(1 - share * (1 - 10 ** (-9 / 20)))
    expect(level(0.89)).toBeCloseTo(0, 3)
    expect(level(1.9)).toBeCloseTo(under(0.25), 2)
    expect(level(2.9)).toBeCloseTo(under(1), 2)
    for (const time of [3.9, 4.2, 5]) expect(level(time)).toBeCloseTo(0, 2)
    // On the way from the one to the other nothing clicks: each is an approach of 20 ms or slower.
    let steepest = 0
    for (let i = 1; i < 6 * RATE; i += 1) {
      steepest = Math.max(steepest, Math.abs(level(i / RATE) - level((i - 1) / RATE)))
    }
    expect(steepest).toBeLessThan(0.02)
  })

  it('whose share changes in the middle of a line lets the rest back after it all the same', async () => {
    const level = await ducked(6, (ducking, context) => {
      ducking.speak(0.9, 3)
      at(context, 2, () => ducking.share(0.5, 2))
    })
    expect(level(3.29)).toBeLessThan(-3)
    expect(level(5.9)).toBeGreaterThan(-0.2)
  })
})

describe('the ceiling without worklets', () => {
  async function through(sound: Float32Array): Promise<Float32Array> {
    const context = contextOf(sound.length)
    const limiter = createPlainLimiter(asAudioContext(context), -1, 0.12)
    const source = playing(context, [sound])
    source.connect(limiter.input as never)
    limiter.output.connect(context.destination as never)
    source.start()
    const [left] = await rendered(context)
    return left
  }

  it('leaves alone what is under it, up to 2 dB of it', async () => {
    for (const peak of [-12, -3.1]) {
      const heard = await through(tone(1000, 2, 10 ** (peak / 20)))
      expect(rmsDb(heard, 0.5, 1.5)).toBeCloseTo(peak - 3.01, 1)
    }
  })

  it('holds what is over it, from its first moment on', async () => {
    const loud = await through(tone(1000, 2, 4))
    expect(peakDb(loud, 0, 2)).toBeLessThan(-0.5)
    // It sets in 2 dB under the ceiling. Of the 15 dB over that it lets a twentieth through, which
    // is still under where the curve begins to bend.
    const left = -3 + (20 * Math.log10(4) + 3) / 20
    expect(peakDb(loud, 0.1, 2)).toBeCloseTo(left, 0)
  })

  it('holds a blow that is over before the compressor has closed', async () => {
    const blow = new Float32Array(RATE)
    blow.set(tone(1000, 0.001, 4), RATE / 2)
    expect(peakDb(await through(blow), 0, 1)).toBeLessThan(-0.5)
  })
})

describe('a context', () => {
  it('has worklets when it can load one', () => {
    const context = asAudioContext(contextOf(128))
    expect(hasWorklets(context)).toBe(true)
    expect(hasWorklets(Object.create(context, { audioWorklet: { value: undefined } }))).toBe(false)
  })
})
