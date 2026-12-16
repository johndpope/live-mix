import { describe, expect, it } from 'vitest'

import { asAudioContext } from '../../headless/context'
import { contextOf, ones, RATE, rendered } from '../../headless/__tests__/context-support'
import { placeOf } from '../place'
import { playVoice, type Voice, type VoiceOptions } from '../voices'
import { at, peakDb, together, tone, toneDb } from './support'

/** What a voice gives to the mix, on the left, and what to the room, on the right. */
async function heardOf(
  seconds: number,
  samples: Float32Array,
  options: Partial<VoiceOptions>,
  cues: readonly (readonly [number, (voice: Voice) => void])[] = [],
): Promise<Float32Array[]> {
  const context = contextOf(Math.round(seconds * RATE), { numberOfChannels: 2 })
  const heard = context.createChannelMerger(2)
  heard.connect(context.destination)
  const [out, room] = [context.createGain(), context.createGain()]
  // What has a side is measured as if it had none.
  for (const node of [out, room]) {
    node.channelCount = 1
    node.channelCountMode = 'explicit'
  }
  out.connect(heard, 0, 0)
  room.connect(heard, 0, 1)
  const buffer = context.createBuffer(1, samples.length, RATE)
  buffer.copyToChannel(samples, 0)
  const voice = playVoice(asAudioContext(context), {
    ...{ buffer: buffer as never, to: { out: out as never, room: room as never } },
    ...{ at: 0, gainDb: 0, place: null },
    ...options,
  })
  for (const [time, act] of cues) at(context, time, () => act(voice))
  return rendered(context)
}

const spot = (distance: number, behind = false) =>
  placeOf({ x: 0, distance, behind }, { placed: true })

describe('a voice', () => {
  it('that goes away is softer, darker and more of it in the room, and not at once', async () => {
    const sound = together(tone(440, 0.5, 0.2), tone(8000, 0.5, 0.2))
    const [out, room] = await heardOf(9, sound, { held: true, place: spot(1) }, [
      [3, (voice) => voice.follow(0, spot(32), 3)],
    ])
    const moved = (samples: Float32Array, hz: number): number =>
      toneDb(samples, hz, 8, 9) - toneDb(samples, hz, 2.5, 3)
    // Five doublings at 3.5 dB, and for the room 2.2 times as much as what is left of it.
    expect(moved(out, 440)).toBeCloseTo(-17.5, 1)
    expect(moved(room, 440)).toBeCloseTo(-17.5 + 20 * Math.log10(2.2), 1)
    // A low-pass of two poles at 5 kHz takes 8 dB or so of 8 kHz.
    expect(moved(out, 8000)).toBeLessThan(-17.5 - 7)
    expect(toneDb(out, 440, 3, 3.1) - toneDb(out, 440, 2.5, 3)).toBeGreaterThan(-4)
  })

  it('cut out of a recording comes and goes without a click', async () => {
    const [heard] = await heardOf(1, ones(RATE), {
      ...{ at: 0.1, from: 0.2, seconds: 0.3 },
      ...{ fadeIn: 0.004, fadeOut: 0.012 },
    })
    const level = (time: number): number => heard[Math.round(time * RATE)]
    const levels = [0.099, 0.102, 0.104, 0.388, 0.394, 0.401].map(level)
    expect(levels).toEqual([0, 0.5, 1, 1, 0.5, 0].map((each) => expect.closeTo(each, 2) as number))
  })

  it('is heard as it was recorded, also where its time falls between two samples', async () => {
    const bright = tone(12000, 0.5, 0.5)
    // Halfway from one sample to the next each would be the mean of two, which takes 3 dB of 12 kHz.
    const [heard] = await heardOf(1, bright, { at: 0.1 + 0.5 / RATE })
    expect(toneDb(heard, 12000, 0.2, 0.5)).toBeCloseTo(20 * Math.log10(0.5), 2)
  })

  it('that is stopped is gone as soon as it was told to, and never begins if it has not by then', async () => {
    const [cut] = await heardOf(2, ones(2 * RATE), {}, [[0.48, (voice) => voice.stop(0.48, 0.4)]])
    expect(peakDb(cut, 0.4, 0.48)).toBeCloseTo(0, 3)
    // To 1/e in a seventh of that time, so it is 60 dB down where it ends.
    expect(cut[Math.round((0.48 + 0.4 / 7) * RATE)]).toBeCloseTo(Math.exp(-1), 2)
    expect(peakDb(cut, 0.88, 2)).toBe(-Infinity)
    const [never] = await heardOf(2, ones(RATE), { at: 1 }, [
      [0.5, (voice) => voice.stop(0.5, 0.4)],
    ])
    expect(peakDb(never, 0, 2)).toBe(-Infinity)
  })

  it('that is stopped again is gone no later for that', async () => {
    let until = Number.NaN
    await heardOf(1, ones(RATE), {}, [
      [
        0.5,
        (voice) => {
          voice.stop(0.5, 0.1)
          voice.stop(0.55, 0.4)
          ;({ until } = voice)
        },
      ],
    ])
    expect(until).toBeCloseTo(0.6, 6)
  })

  it('that is held gets louder a little faster than it gets softer', async () => {
    const [heard] = await heardOf(9, ones(RATE), { held: true }, [
      [3, (voice) => voice.follow(-20, null, 3)],
      [6, (voice) => voice.follow(0, null, 6)],
    ])
    const level = (time: number): number => heard[Math.round(time * RATE)]
    // It comes in with a time constant of 0.35 s, falls with one of 0.45, and rises again with the first.
    expect(level(0.35)).toBeCloseTo(1 - Math.exp(-1), 2)
    expect(level(3.45)).toBeCloseTo(0.1 + 0.9 * Math.exp(-1), 2)
    expect(level(6.35)).toBeCloseTo(1 - 0.9 * Math.exp(-1), 2)
  })
})
