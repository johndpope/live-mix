// How long the music of a game takes at the most to follow a dial, which a bake tells the person.
// Each figure is held to a game that is played: its dial is turned from one end to the other and
// back, at once or after a while, at one moment of a section after another, and what the engine
// tells is when a layer came and went.

import { describe, expect, it } from 'vitest'

import { createGameAudio } from '../../game/game-audio'
import { TURN } from '../../game/session'
import { type BankLayer, type GameEvent } from '../../game/types'
import { decode, encoded, seenAs, WITHOUT_WORKLETS } from '../../game/__tests__/support'
import { followsWithin } from '../game/follows'
import { contextOf } from './context-support'

type Layers = Record<string, BankLayer>

/** Between two turns of the dial: by then it stands still and nobody comes or goes any more. */
const REST = 22
/** The dial stands at its end so soon after a turn, and is turned back while the music is about to follow. */
const SOON = 5.4
/** Where it is turned to and how long it stays there: up and down with a rest, and each with the other right behind it. */
const TURNS = [
  [1, SOON],
  [0, REST],
  [1, REST],
  [0, SOON],
  [1, REST],
  [0, REST],
] as const
/** From one moment at which it is turned to the next, in seconds. */
const APART = 0.02

/** The dials of the games here. The one that is not turned stands at 1. */
const DIALS = ['danger', 'night'] as const

/** The longest that the last layer took to come or go once a dial was turned, in a game with these sections. */
async function longestIn(
  layers: Layers,
  lasts: readonly number[],
  turnedBy: (typeof DIALS)[number],
): Promise<number> {
  const file = { url: 'a.wav', start: 0, frames: 1, sampleRate: 48_000 }
  const files = Object.fromEntries(['main', ...Object.keys(layers)].map((name) => [name, file]))
  const phrases = lasts.map((seconds, i) => ({ section: `${i}`, seconds, files }))
  const runs = new Set<() => void>()
  const events: GameEvent[] = []
  let [now, ticks] = [0, 0]
  const audio = createGameAudio({
    bank: {
      ...{ format: 1, music: { its: { layers, phrases } } },
      dials: Object.fromEntries(DIALS.map((dial) => [dial, dial === turnedBy ? 0 : 1])),
    },
    // Nothing is rendered. Its time goes by the clock as well, or what was played would be held for good.
    context: () =>
      seenAs(contextOf(1, { decode }), {
        ...WITHOUT_WORKLETS,
        get currentTime() {
          return now
        },
      }),
    load: () => Promise.resolve(encoded(new Float32Array(1))),
    clock: {
      now: () => now,
      every(_, run) {
        runs.add(run)
        return () => runs.delete(run)
      },
    },
    onEvent: (event) => void events.push(event),
  })
  const passTo = (time: number): void => {
    for (; ticks * TURN <= time; ticks += 1) {
      now = ticks * TURN
      for (const run of runs) run()
    }
    now = time
  }
  audio.music('its')
  await audio.prepare()
  audio.wake()
  passTo(REST)
  let longest = 0
  const round = lasts.reduce((sum, seconds) => sum + seconds, 0)
  for (let moment = 0; moment < round; moment += APART) {
    for (const [to, stays] of TURNS) {
      const turned = now
      events.length = 0
      audio.dial(turnedBy, to)
      passTo(turned + stays)
      const last = events.filter(({ what }) => what.startsWith('layer')).at(-1)
      longest = Math.max(longest, last ? last.at - turned : 0)
      if (stays === REST) passTo(Math.ceil(now / round) * round + moment)
    }
  }
  expect(audio.state().missing.filter((each) => !each.includes('worklet'))).toEqual([])
  return longest
}

// Each case here plays two games through, turning the dial at a moment every fiftieth of a second,
// which takes a second or two on a machine with nothing else to do and longer on a busy one.
describe('how long music takes at the most to follow a dial', () => {
  it.each<[string, Layers, number[]]>([
    [
      'that has one layer give way to another',
      { calm: { when: { danger: [0, 0.4499] } }, storm: { when: { danger: 0.5 } } },
      [3.73],
    ],
    ['that has to be all the way up', { last: { when: { danger: 1 } } }, [2.93]],
    [
      'where the longest of its sections comes, which is not the first',
      { storm: { when: { danger: 0.3 } } },
      [1.97, 3.33, 2.41],
    ],
    [
      'that brings more layers than come in at one section',
      {
        ...{ low: { when: { danger: 0.3 } }, near: { when: { danger: 0.5 } } },
        ...{ high: { when: { danger: 0.7 } } },
      },
      [2.03, 3.11],
    ],
    [
      'that only passes a layer by, which is let come in before it goes',
      { near: { when: { danger: [0.3, 0.6] }, swell: 4 } },
      [1.13],
    ],
    [
      'where a section ends on its way to the mark',
      { near: { when: { danger: [0.06, 0.87] } } },
      [2.17, 3.21],
    ],
    [
      'where the layer that was away the longest comes before the others',
      {
        ...{ calm: { when: { danger: [0, 0.4] } }, still: { when: { danger: [0, 0.5] } } },
        ...{ near: { when: { danger: [0.02, 0.68] } } },
      },
      [4.03],
    ],
    [
      'that is turned back while a layer has only begun to come in',
      { storm: { when: { danger: 0.5 }, swell: 7 } },
      [6.13],
    ],
    [
      'that stood there for good, where one that is only passed by waits behind two others',
      {
        ...{ low: { when: { danger: 0.35 } }, near: { when: { danger: 0.2 } } },
        ...{ passed: { when: { danger: [0.5, 0.95] }, swell: 10 } },
      },
      [2.03],
    ],
    [
      'that passes a layer by which comes in over more than a section',
      { near: { when: { danger: [0.3, 0.6] }, swell: 10 } },
      [9.07],
    ],
    [
      'where a second dial has its say as well',
      { storm: { when: { danger: 0.5, night: 0.5 } }, calm: { when: { night: [0, 0.4] } } },
      [2.57],
    ],
  ])(
    '%s',
    async (_, layers, lasts) => {
      const told = followsWithin(
        layers,
        lasts.map((seconds) => ({ seconds })),
      )
      const all = await Promise.all(DIALS.map((dial) => longestIn(layers, lasts, dial)))
      const longest = Math.max(...all)
      expect(longest).toBeGreaterThan(0)
      expect(longest).toBeLessThanOrEqual(told)
      // It is no longer than that can be. The engine asks who comes in at one of its turns, which can be
      // one later, and what is told is rounded up to a tenth.
      expect(longest).toBeGreaterThan(told - TURN - APART - 0.1)
    },
    60_000,
  )

  it('is long enough where a dial is turned back while the third of its layers has only begun to come in', async () => {
    const layers: Layers = {
      ...{ low: { when: { danger: 0.05 } }, near: { when: { danger: 0.1 }, swell: 0 } },
      ...{ high: { when: { danger: 0.25 }, swell: 10 } },
    }
    const longest = await longestIn(layers, [4.03], DIALS[0])
    expect(longest).toBeLessThanOrEqual(followsWithin(layers, [{ seconds: 4.03 }]))
  }, 60_000)

  it('is nothing where no layer goes by one, or none for certain', () => {
    const phrases = [{ seconds: 4 }]
    expect(followsWithin({}, phrases)).toBe(0)
    expect(followsWithin({ drums: { parts: ['kit'] } }, phrases)).toBe(0)
    expect(followsWithin({ drums: { when: { danger: 0 } } }, phrases)).toBe(0)
    expect(followsWithin({ bells: { when: { danger: 0.5 }, chance: 0.4 } }, phrases)).toBe(0)
  })
})
