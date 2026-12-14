import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { setAssetReader } from '../../dsp/assets'
import { asAudioContext } from '../../headless/context'
import { apart, contextOf, RATE, rendered } from '../../headless/__tests__/context-support'
import { readAssetsFromSource } from '../../headless/__tests__/support'
import { createGameAudio, type GameAudio, type GameAudioState } from '../game-audio'
import { type GameBank, type GameEvent } from '../types'
import { device, partOf } from './music-support'
import { decode, fileOf, inTurn, peakDb, shelf, tone, toneDb } from './support'

// Seconds of sound take their time on a machine that has more to do.
vi.setConfig({ testTimeout: 30_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const SECONDS = 20
const TICK = 0.05

/** The three steps there are, told apart by their pitch. */
const STEPS = [3000, 3400, 3800]

const SOUNDS = {
  'step-a.wav': tone(STEPS[0], 0.1, 0.1),
  'step-b.wav': tone(STEPS[1], 0.1, 0.1),
  'step-c.wav': tone(STEPS[2], 0.1, 0.1),
  'door.wav': tone(700, 0.2, 0.2),
  'drip.wav': tone(2500, 0.05, 0.02),
  'wind.wav': tone(150, 1, 0.05),
  'calm.wav': tone(392, 2, 0.1),
  'more.wav': tone(1175, 2, 0.05),
  'hello.wav': inTurn(0.3, tone(1000, 1.5, 0.3), 0.3),
}
const file = (url: keyof typeof SOUNDS) => fileOf(url, SOUNDS[url])

const BANK: GameBank = {
  format: 1,
  dials: { danger: 0 },
  sounds: {
    step: {
      placed: true,
      gap: 0.1,
      files: [file('step-a.wav'), file('step-b.wav'), file('step-c.wav')],
    },
    door: { placed: true, files: [file('door.wav')] },
    drip: { placed: true, files: [file('drip.wav')] },
  },
  music: {
    calm: {
      layers: { more: { when: { danger: 0.5 } } },
      phrases: ['A', 'B'].map((section) => ({
        section,
        seconds: 2,
        files: { main: file('calm.wav'), more: file('more.wav') },
      })),
    },
    tense: {
      live: true,
      parts: { low: partOf({ level: -6 }) },
      phrases: [
        {
          section: 'A',
          seconds: 2,
          notes: { low: [{ at: 0, seconds: 1.8, note: 57, velocity: 1 }] },
        },
      ],
    },
  },
  ambience: {
    street: {
      beds: { wind: { files: [file('wind.wav')] } },
      now_and_then: { drip: { every: [1, 2] } },
    },
  },
  rooms: { garage: { space: 'garage' } },
  lines: { hello: { file: 'hello.wav' } },
}

/** What somebody who plays does, and when. */
const PLAYED: [time: number, act: (audio: GameAudio) => void][] = [
  [0, (audio) => audio.ambience('street')],
  [0, (audio) => audio.music('calm')],
  ...[1, 1.4, 1.8, 2.2, 2.6, 3].map((time): [number, (audio: GameAudio) => void] => [
    time,
    (audio) => audio.play('step', { x: -0.5, distance: 2, id: 'somebody' }),
  ]),
  [4.1, (audio) => audio.dial('danger', 1)],
  [7, (audio) => audio.room('garage')],
  [7.5, (audio) => audio.play('door', { x: 0.5, distance: 4 })],
  [8.2, (audio) => audio.music('tense')],
  [15, (audio) => audio.say('hello')],
]

interface Rehearsal {
  readonly left: Float32Array
  readonly right: Float32Array
  readonly events: GameEvent[]
  readonly states: Map<number, GameAudioState>
}

/** Plays the whole of it, as a tool does that wants to know what a game sounds like. */
async function rehearse(): Promise<Rehearsal> {
  const context = contextOf(SECONDS * RATE, { decode })
  const kept = new Set<() => void>()
  const events: GameEvent[] = []
  const states = new Map<number, GameAudioState>()
  let time = 0
  const audio = createGameAudio({
    bank: BANK,
    context: () => asAudioContext(context),
    clock: {
      now: () => time,
      every(_, run) {
        kept.add(run)
        return () => kept.delete(run)
      },
    },
    load: shelf(Object.fromEntries(Object.entries(SOUNDS).map(([url, each]) => [url, [each]])))
      .load,
    device,
    seed: 7,
    onEvent: (event) => void events.push(event),
  })
  await audio.prepare({
    sounds: ['step', 'door', 'drip'],
    music: ['calm', 'tense'],
    ambience: ['street'],
    lines: ['hello'],
  })
  audio.wake()

  const cues = [...PLAYED]
  for (let tick = 0; tick * TICK < SECONDS; tick += 1) {
    void context.suspend(tick * TICK).then(() => {
      time = tick * TICK
      while (cues.length > 0 && cues[0][0] <= time + 1e-6) cues.shift()?.[1](audio)
      for (const run of [...kept]) run()
      if (tick % 20 === 0) states.set(Math.round(time), audio.state())
      return context.resume()
    })
  }
  const [left, right] = await rendered(context)
  await audio.dispose()
  return { left, right, events, states }
}

describe('a rehearsal', () => {
  let first: Rehearsal
  const curves = vi.fn()

  beforeAll(async () => {
    const param = Object.getPrototypeOf(contextOf(128).createGain().gain) as AudioParam
    const curve = vi.spyOn(param, 'setValueCurveAtTime').mockImplementation(curves)
    first = await rehearse()
    curve.mockRestore()
  }, 60_000)

  const heard = (hz: number, from: number, to: number): number => toneDb(first.left, hz, from, to)

  it('has the steps one after the other, never the same twice, on the side they are', () => {
    const which = [1, 1.4, 1.8, 2.2, 2.6, 3].map((time) => {
      const levels = STEPS.map((hz) => heard(hz, time + 0.01, time + 0.09))
      const loudest = Math.max(...levels)
      expect(loudest).toBeGreaterThan(-30)
      expect(levels.filter((level) => level > loudest - 20)).toHaveLength(1)
      return levels.indexOf(loudest)
    })
    which.slice(1).forEach((each, i) => expect(each).not.toBe(which[i]))
    const step = STEPS[which[0]]
    expect(heard(step, 1.01, 1.09)).toBeGreaterThan(toneDb(first.right, step, 1.01, 1.09) + 3)
    expect(first.states.get(5)?.played.step).toBe(6)
  })

  it('has the music change where its phrase ends, and a layer come with its dial', () => {
    expect(heard(392, 3.3, 4)).toBeCloseTo(-20, 0)
    expect(heard(1175, 3.3, 4)).toBeLessThan(-60)
    // The dial passes the mark 0.7 s after it was turned, and the next phrase begins at 6.05.
    expect(heard(1175, 8, 8.5)).toBeCloseTo(-26, 0)
    expect(first.states.get(8)?.music).toEqual({
      ...{ playing: 'calm', wished: 'calm', section: 'B', layers: ['more'], sting: null },
    })
    // The wish counts by 9, the phrase ends at 10.05, and the gap is 1.2 s.
    expect(heard(392, 9, 10)).toBeCloseTo(-20, 0)
    expect(heard(392, 12, 13)).toBeLessThan(-80)
    expect(heard(220, 10.2, 11.2)).toBeLessThan(-60)
    expect(heard(220, 12.4, 13)).toBeGreaterThan(-25)
    expect(first.events.filter(({ what }) => what === 'music')).toEqual([
      { what: 'music', name: 'calm', at: expect.closeTo(0.05, 3) as number },
      { what: 'music', name: 'tense', at: expect.closeTo(11.25, 3) as number },
    ])
  })

  it('has the room around the door, and the place it is in all the while', () => {
    expect(heard(700, 7.52, 7.68)).toBeGreaterThan(-30)
    // The garage rings for a second and a half.
    expect(heard(700, 7.9, 8.2)).toBeGreaterThan(-60)
    expect(heard(700, 11, 12)).toBeLessThan(heard(700, 7.9, 8.2) - 20)
    expect(heard(150, 8, 10)).toBeCloseTo(-26, 0)
    const drips = first.events.filter(({ what, name }) => what === 'played' && name === 'drip')
    expect(drips.length).toBeGreaterThanOrEqual(9)
    expect(drips.length).toBeLessThanOrEqual(20)
    drips.slice(1).forEach(({ at }, i) => {
      expect(at - drips[i].at).toBeGreaterThanOrEqual(1 - 1e-6)
      expect(at - drips[i].at).toBeLessThanOrEqual(2 + 1e-6)
    })
  })

  it('has the rest step back under the line, and nothing over the ceiling', () => {
    // It is said from 15.1 on, and its words are over at 16.66. The notes are held from 13.25, 15.25 and 17.25
    // for 1.8 s each.
    const [before, under, after] = [14.4, 15.9, 18.4].map((time) => heard(220, time, time + 0.6))
    expect(heard(1000, 15.4, 16.5)).toBeGreaterThan(-25)
    expect(under - before).toBeCloseTo(-9, 0)
    expect(after - before).toBeCloseTo(0, 0)
    expect(first.states.get(16)?.saying).toBe('hello')
    for (const side of [first.left, first.right]) {
      expect(peakDb(side, 0, SECONDS)).toBeLessThan(-1)
    }
  })

  it('moves every control on ramps and approaches alone', () => {
    expect(curves).not.toHaveBeenCalled()
  })

  it('is the same to the sample when the same is played again', async () => {
    const again = await rehearse()
    expect(apart(again.left, first.left)).toBe(0)
    expect(apart(again.right, first.right)).toBe(0)
    expect(again.events).toEqual(first.events)
  }, 60_000)
})
