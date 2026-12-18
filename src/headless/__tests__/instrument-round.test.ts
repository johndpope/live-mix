// Which part of a recording is looked at for a stretch that a held note goes round
// in: from where the note begins to where it is let go, or to where its end is
// faded. A stretch that reached into that would get softer each time it came by.

import { describe, expect, it } from 'vitest'

import { type Stroke } from '../../library/instruments/stroke'
import { inline, type Jobs, type Workers } from '../jobs'
import { assembledInRounds } from '../tools/instrument-round'

const RATE = 48_000
const STROKE: Stroke = {
  ...{ silent: false, from: RATE, to: 6 * RATE, db: -20, soonDb: -20, loudestDb: -18 },
  ...{ note: { value: 60, sure: 0.9 }, bends: 0, ringsSec: 5 },
}

/** How many frames of a stroke are looked at. */
async function lookedAt(over: Partial<Stroke>): Promise<number[]> {
  const seen: number[] = []
  const workers: Workers = {
    ...inline,
    run: (name, input, run) => {
      if (name === 'round') seen.push((input as Parameters<Jobs['round']>[0]).to)
      return inline.run(name, input, run)
    },
  }
  const silence = { channels: [new Float32Array(8 * RATE)], sampleRate: RATE }
  await assembledInRounds(
    [{ key: 60, takes: [{ take: { sound: 'a', name: 'a' }, stroke: { ...STROKE, ...over } }] }],
    {},
    true,
    { library: { audio: () => Promise.resolve(silence) }, workers },
    { signal: new AbortController().signal, onProgress: () => {}, onKept: () => {} },
  )
  return seen
}

describe('the part of a recording that is looked at for a stretch to go round in', () => {
  it('is all of a note that ends by itself', async () => {
    expect(await lookedAt({})).toEqual([5 * RATE])
  })

  it('ends where the end of one that was cut is faded', async () => {
    expect(await lookedAt({ fade: 960 })).toEqual([5 * RATE - 960])
  })

  it('ends where the note was let go', async () => {
    const letGo = { at: 4 * RATE, goneAt: 5 * RATE, ringsOn: false }
    expect(await lookedAt({ fade: 960, letGo })).toEqual([3 * RATE])
  })
})
