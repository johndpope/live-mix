// The last few rooms a sound was rendered in are kept, since its variations and
// the next sound often stand in one of them. Here it is counted how many are
// made.

import { beforeAll, describe, expect, it, vi } from 'vitest'

import { spaceImpulseChannel } from '../../core/tracks/space'
import { type SpaceName, SPACES } from '../../game/spaces'
import { readAssetsFromSource } from './support'
import { apart, rendered } from './sound-support'

vi.mock('../../core/tracks/space', { spy: true })

beforeAll(readAssetsFromSource)

/** A tone, which has no air around it: the only room is the one that is asked for. */
const layers = { pip: { kind: 'tone', seconds: 0.05 } }
const RATE = 8000

/** How many rooms are made, a left and a right each, until something is done. */
async function roomsFor(work: () => Promise<unknown>): Promise<number> {
  vi.mocked(spaceImpulseChannel).mockClear()
  await work()
  return vi.mocked(spaceImpulseChannel).mock.calls.length / 2
}

describe('the room of a sound', () => {
  const inHall = (variation = 0, sampleRate = RATE) =>
    rendered({ layers, space: 'hall' }, { variation, sampleRate })

  it('is made once for all its variations, and again at another rate', async () => {
    expect(await roomsFor(() => inHall())).toBe(1)
    expect(await roomsFor(() => Promise.all([inHall(1), inHall(2), inHall(3)]))).toBe(0)
    expect(await roomsFor(() => inHall(0, 2 * RATE))).toBe(1)
  })

  it('is the same one every time, and about as long at every rate', async () => {
    const [first, other, again] = [await inHall(), await inHall(0, 2 * RATE), await inHall()]
    expect(apart(again.left, first.left)).toBe(0)
    expect(apart(again.right, first.right)).toBe(0)
    expect(Math.abs(other.seconds / first.seconds - 1)).toBeLessThan(0.2)
  })

  it('is kept beside the few metres around a thing, for all the variations of it', async () => {
    // What is struck has air around it, which is a room too. No other test renders at this rate.
    const knock = (variation: number) =>
      rendered(
        { layers: { knock: { kind: 'struck' } }, space: 'hall' },
        { variation, sampleRate: RATE + 1000 },
      )
    expect(await roomsFor(() => knock(0))).toBe(2)
    expect(await roomsFor(() => knock(1))).toBe(0)
  })

  it('is kept for as long as it is asked for, and let go of when several others have been', async () => {
    const others = (Object.keys(SPACES) as SpaceName[]).filter((space) => space !== 'hall')
    const inOther = (space: SpaceName) => rendered({ layers, space }, { sampleRate: RATE })
    await inHall()
    const made = await roomsFor(async () => {
      for (const space of others) {
        await inOther(space)
        await inHall()
      }
    })
    expect(made).toBeLessThanOrEqual(others.length)
    for (const space of others) await inOther(space)
    expect(await roomsFor(() => inHall())).toBe(1)
  })
})
