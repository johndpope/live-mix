import { describe, expect, it, vi } from 'vitest'

import { asAudioContext, type HeadlessContext } from '../../headless/context'
import { contextOf, noise, playing, RATE, rendered } from '../../headless/__tests__/context-support'
import { createRooms, createWalls, type Rooms, wallsOf } from '../rooms'
import { type BankRoom } from '../types'
import { rmsDb, tone, toneDb } from './support'

// Seconds of sound take their time on a machine that has more to do.
vi.setConfig({ testTimeout: 30_000 })

const ROOMS: Record<string, BankRoom> = {
  long: { space: { decaySec: 3, predelaySec: 0, attackSec: 0 } },
  short: { space: { decaySec: 0.2, predelaySec: 0, attackSec: 0 } },
  loud: { space: { decaySec: 0.2, predelaySec: 0, attackSec: 0 }, wet: 6 },
  driven: { space: { decaySec: 0.2, predelaySec: 0, attackSec: 0, driveDb: 24 } },
  dry: {},
}

/** What comes out of the rooms of a burst of noise of a tenth of a second at each of `bursts`. */
async function heard(
  seconds: number,
  bursts: readonly number[],
  visits: readonly (readonly [number, string | null])[],
): Promise<Float32Array> {
  const context = contextOf(Math.round(seconds * RATE))
  const rooms = createRooms(asAudioContext(context), ROOMS, context.destination as never)
  for (const at of bursts) {
    const source = playing(context, [noise(7, RATE / 10)])
    source.connect(rooms.input as never)
    source.start(at)
  }
  visit(context, rooms, visits)
  const [left] = await rendered(context)
  return left
}

/** Goes from room to room at the times given, and gives the rooms a step every tenth of a second. */
function visit(
  context: HeadlessContext,
  rooms: Rooms,
  visits: readonly (readonly [number, string | null])[],
): void {
  for (const [at, name] of visits) if (at === 0) rooms.enter(name, 0)
  for (let tenth = 1; tenth * 0.1 < context.length / RATE - 0.01; tenth += 1) {
    void context.suspend(tenth / 10).then(() => {
      for (const [at, name] of visits) if (Math.round(at * 10) === tenth) rooms.enter(name, at)
      rooms.step(tenth / 10)
      return context.resume()
    })
  }
}

describe('a room', () => {
  it('is there at once where there was none, and as long as its space is', async () => {
    const left = await heard(2, [0.1], [[0, 'short']])
    expect(rmsDb(left, 0.1, 0.2)).toBeGreaterThan(-30)
    expect(rmsDb(left, 0.45, 0.6)).toBeLessThan(-90)
  })

  it('is as loud as its bank says', async () => {
    const [plain, loud] = [
      await heard(1, [0.1], [[0, 'short']]),
      await heard(1, [0.1], [[0, 'loud']]),
    ]
    expect(rmsDb(loud, 0.1, 0.3) - rmsDb(plain, 0.1, 0.3)).toBeCloseTo(6, 3)
  })

  it('is driven where its space is, and then answers with overtones nobody played', async () => {
    const overtoneOf = async (name: string): Promise<number> => {
      const context = contextOf(RATE)
      const rooms = createRooms(asAudioContext(context), ROOMS, context.destination as never)
      rooms.enter(name, 0)
      const source = playing(context, [tone(500, 1, 0.5)])
      source.connect(rooms.input as never)
      source.start()
      const [left] = await rendered(context)
      return toneDb(left, 1500, 0.5, 1) - toneDb(left, 500, 0.5, 1)
    }
    expect(await overtoneOf('driven')).toBeGreaterThan(-40)
    expect(await overtoneOf('short')).toBeLessThan(-80)
  })

  it('that was made ahead leaves nothing to be made when somebody enters', () => {
    const context = contextOf(RATE)
    const make = vi.spyOn(context, 'createBuffer')
    const rooms = createRooms(asAudioContext(context), ROOMS, context.destination as never)
    rooms.prepare('short')
    expect(make).toHaveBeenCalledTimes(1)
    rooms.enter('short', 0)
    expect(make).toHaveBeenCalledTimes(1)
  })

  it('is silent where there is no space, or no room', async () => {
    expect(rmsDb(await heard(1, [0.1], [[0, 'dry']]), 0, 1)).toBe(-Infinity)
    expect(rmsDb(await heard(1, [0.1], []), 0, 1)).toBe(-Infinity)
  })
})

describe('going from one room into the next', () => {
  it('lets the old one ring out, as if nobody had left', async () => {
    const stayed = await heard(4, [0.1], [[0, 'long']])
    const left = await heard(
      4,
      [0.1],
      [
        [0, 'long'],
        [0.3, 'short'],
      ],
    )
    expect(rmsDb(left, 1, 1.5)).toBeCloseTo(rmsDb(stayed, 1, 1.5), 1)
    expect(rmsDb(left, 2, 2.5)).toBeCloseTo(rmsDb(stayed, 2, 2.5), 1)
  })

  it('is done in four seconds', async () => {
    const left = await heard(
      8,
      [0.1, 2, 6],
      [
        [0, 'long'],
        [1, 'short'],
      ],
    )
    // A burst on the way is still heard in the old one, and one after it is not.
    expect(rmsDb(left, 2.6, 2.8)).toBeGreaterThan(-60)
    expect(rmsDb(left, 6, 6.2)).toBeGreaterThan(-30)
    expect(rmsDb(left, 6.6, 6.8)).toBeLessThan(-90)
  })

  it('turns round on the way where the player does', async () => {
    const left = await heard(
      6,
      [4],
      [
        [0, 'long'],
        [1, 'short'],
        [1.5, 'long'],
      ],
    )
    const stayed = await heard(6, [4], [[0, 'long']])
    expect(rmsDb(left, 4.5, 5)).toBeCloseTo(rmsDb(stayed, 4.5, 5), 1)
  })

  it('keeps the one that somebody comes back to', async () => {
    const left = await heard(
      8,
      [7],
      [
        [0, 'short'],
        [1, 'dry'],
        [2, 'short'],
      ],
    )
    expect(rmsDb(left, 7, 7.2)).toBeGreaterThan(-30)
  })

  it('takes the old one down when it has rung out, and not before', () => {
    const roomsPutUp = (back: number): number => {
      const context = contextOf(RATE)
      const put = vi.spyOn(context, 'createConvolver')
      const rooms = createRooms(asAudioContext(context), ROOMS, context.destination as never)
      rooms.enter('short', 0)
      rooms.enter('dry', 1)
      for (let time = 1; time < back; time += 0.1) rooms.step(time)
      rooms.enter('short', back)
      return put.mock.calls.length
    }
    // Four seconds to go over into the next, a fifth of one to ring out, and half of one to be sure.
    expect(roomsPutUp(5.6)).toBe(1)
    expect(roomsPutUp(5.9)).toBe(2)
  })
})

describe('walls', () => {
  it('keep out so much at half and when they are shut, and the top early on the way there', () => {
    expect(wallsOf(0)).toEqual({ hz: 16000, gain: 1, room: 1 })
    // Half the way to half shut takes 0.5 ** 0.7 of the octaves from 16000 to 900 Hz: 62 of 100.
    expect(wallsOf(0.25).hz).toBeCloseTo(16000 / 2 ** (0.6156 * Math.log2(16000 / 900)), 0)
    expect(wallsOf(0.5).hz).toBeCloseTo(900, 6)
    expect(20 * Math.log10(wallsOf(0.5).gain)).toBeCloseTo(-6, 1)
    expect(wallsOf(1).hz).toBeCloseTo(300, 6)
    expect(20 * Math.log10(wallsOf(1).gain)).toBeCloseTo(-21, 0)
  })

  /** What is left of a tone outside of walls that are shut by so much, in dB, as it is or as the room hears it. */
  const through = async (
    hz: number,
    closed: number,
    into: 'out' | 'room' = 'out',
  ): Promise<number> => {
    const context = contextOf(RATE)
    const { destination } = context
    const walls = createWalls(asAudioContext(context), destination as never, destination as never)
    walls.close(closed, 0, true)
    const source = playing(context, [tone(hz, 1)])
    source.connect(walls[into] as never)
    source.start()
    const [left] = await rendered(context)
    return rmsDb(left, 0.5, 1) + 3.01
  }

  it('take the top before the bottom', async () => {
    expect(await through(1000, 0)).toBeCloseTo(0, 1)
    expect(await through(200, 0.5)).toBeCloseTo(-6, 0)
    expect(await through(4000, 0.5)).toBeLessThan(-50)
    expect(await through(100, 1)).toBeCloseTo(-21, 0)
    expect(await through(1000, 1)).toBeLessThan(-60)
  })

  it('close while the rooms cross, and not at once', async () => {
    const context = contextOf(2 * RATE)
    const { destination } = context
    const walls = createWalls(asAudioContext(context), destination as never, destination as never)
    walls.close(1, 0.5, false)
    const source = playing(context, [tone(100, 2)])
    source.connect(walls.out as never)
    source.start()
    const [left] = await rendered(context)
    expect(rmsDb(left, 0.4, 0.5) + 3.01).toBeCloseTo(0, 1)
    // After a third of four seconds they are on their way by 1 - 1/e. Shut, they leave 0.09.
    const onTheWay = 20 * Math.log10(1 - (1 - 0.09) * (1 - Math.exp(-1)))
    expect(rmsDb(left, 0.5 + 4 / 3 - 0.02, 0.5 + 4 / 3 + 0.02) + 3.01).toBeCloseTo(onTheWay, 0)
  })

  it('leave even less of what is outside to the room: about a third at half, and next to nothing', async () => {
    expect(await through(100, 0, 'room')).toBeCloseTo(0, 1)
    expect(await through(100, 0.5, 'room')).toBeCloseTo(20 * Math.log10(0.35), 0)
    expect(await through(100, 1, 'room')).toBeLessThan(-30)
    expect(await through(4000, 0.5, 'room')).toBeLessThan(-30)
  })
})
