// What is heard in a piece at once, all three of it in one piece: each is told
// beside the others, the surest first and before all else that is worth a
// look. What each is of stands first in its words, because a person's words
// on one part are held against those.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { type Claim, subjectOf } from '../listening/labels'
import { STRICT } from './piece-support'
import { reporter } from './report-claims'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 60_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

/** Eight bars with a tick, a noise that never stops and a take beside a drum. */
const ALL: JsonObject = {
  ...{ tempo: 120, feel: STRICT, mix: { loudness: -24 } },
  parts: {
    ...{ floor: 'low', take: { sound: 'strayed 41', level: -10 } },
    ...{ rain: { sound: 'rain', level: 10 }, ticks: { sound: 'tick', level: -6 } },
    kick: { sound: 'clack', role: 'kick', level: -16 },
  },
  sections: {
    A: {
      bars: 8,
      play: {
        ...{ floor: 'C4:32', rain: 'C4:32' },
        ...{ take: { cut: '0s-4s 0s-4s 0s-4s 0s-4s' }, kick: { steps: 'x...x...x...x...' } },
        ticks: 'x.......x.......',
      },
    },
  },
}

/** Whom each of them is of, as a person's words are held against it. */
const whoIn = (claims: readonly Claim[]): (readonly [string, ...string[]])[] =>
  claims.map(({ code, of }) => [code, ...of] as const)

describe('what is heard in a piece at once', () => {
  it('is all told where all of it is there, the surest first and before all else', async () => {
    const { report } = await reporter.of(ALL)
    const [tick, noise, beat, ...others] = whoIn(subjectOf(report).claims)
    expect([tick, noise, beat]).toEqual([
      ['ringing_stroke', 'ticks'],
      ['held_noise', 'rain'],
      ['off_the_beat', 'take'],
    ])
    expect(others.map(([code]) => code)).toContain('dry')
    // With a noise in it nobody is told as well that it is too clean.
    expect(others.map(([code]) => code)).not.toContain('clean')
    const soft = await reporter.changed(ALL, { parts: { rain: { level: -30 } } })
    expect(soft.report.remarks.map(({ code }) => code)).toContain('clean')
  })
})
