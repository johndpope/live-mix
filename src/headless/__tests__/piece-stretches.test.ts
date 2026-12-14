import { describe, expect, it } from 'vitest'
import { type HeldNote, type PlayedNote, type PlayedPart } from '../piece/perform'
import { type Sounding, stretchesOf } from '../piece/stretches'

const RATE = 1000

/** What a part plays, where that is all there is to it. */
const part = (notes: Partial<PlayedNote>[], held: Partial<HeldNote>[] = []): PlayedPart =>
  ({
    notes: notes.map((each) => ({ durSec: 1, note: 60, gain: 0.5, ...each })),
    held: held.map((each) => ({ durSec: 1, note: 48, round: false, bpm: 120, ...each })),
  }) as unknown as PlayedPart

const places = (sounds: readonly Sounding[]): [number, number][] =>
  sounds.map(({ at, frames }) => [at, frames])

describe('the stretches of a part', () => {
  it('are cut where everything has rung out, and counted from their own start', () => {
    const [first, second, ...more] = stretchesOf(
      part([{ atSec: 1 }, { atSec: 3, durSec: 4 }, { atSec: 5 }, { atSec: 19.5 }, { atSec: 20 }]),
      RATE,
    )
    expect(more).toEqual([])
    expect(first).toMatchObject({ at: 1000, frames: 6000 })
    expect(places(first.sounds)).toEqual([
      [0, 1000],
      [2000, 4000],
      [4000, 1000],
    ])
    expect(second).toMatchObject({ at: 19500, frames: 1500 })
    expect(second.sounds.map(({ turn }) => turn)).toEqual([3, 4])
  })

  it('are the same wherever they are in the piece', () => {
    const here = stretchesOf(part([{ atSec: 1 }, { atSec: 2 }], [{ atSec: 1.5 }]), RATE)
    const there = stretchesOf(part([{ atSec: 91 }, { atSec: 92 }], [{ atSec: 91.5 }]), RATE)
    expect(there[0].at - here[0].at).toBe(90_000)
    expect({ ...there[0], at: 0 }).toEqual({ ...here[0], at: 0 })
  })

  it('say which notes are on one bow with another, in a piece that goes round as well', () => {
    const line = [{ atSec: 1, goesOn: true }, { atSec: 2, slurred: true }, { atSec: 3 }]
    const drone = { atSec: 0, durSec: 5, round: true }
    for (const [held, lap] of [[[]], [[], 40_000], [[drone], 5000]] as const) {
      const [{ sounds }] = stretchesOf(part(line, [...held]), RATE, lap)
      const ofLine = sounds.filter(({ hold }) => !hold).slice(-3)
      expect(ofLine.map(({ goesOn }) => goesOn === true)).toEqual([true, false, false])
      expect(ofLine.map(({ slurred }) => slurred === true)).toEqual([false, true, false])
    }
  })

  it('hold nothing for a part that plays nothing, and one thing for a short touch', () => {
    expect(stretchesOf(part([]), RATE)).toEqual([])
    const [one] = stretchesOf(part([{ atSec: 0, durSec: 0.0001 }]), RATE)
    expect(one.frames).toBe(1)
  })

  it('have what is held with what a loop is fitted to', () => {
    const [one] = stretchesOf(part([], [{ atSec: 2, durSec: 8, bpm: 93 }]), RATE)
    expect(one.sounds).toEqual([
      {
        ...{ at: 0, frames: 8000, note: 48, gain: 0.72 },
        hold: { round: false, bpm: 93, key: undefined },
      },
    ])
  })
})

describe('the stretches of a part in a piece that loops', () => {
  it('are cut at the longest rest of the round, which may be anywhere in it', () => {
    // It rests from 11 to 30 s, and plays on over the end of the piece.
    const [one, ...more] = stretchesOf(
      part([{ atSec: 0 }, { atSec: 10 }, { atSec: 30 }, { atSec: 39, durSec: 2 }]),
      RATE,
      40_000,
    )
    expect(more).toEqual([])
    expect(one).toMatchObject({ at: 30_000, frames: 21_000 })
    expect(places(one.sounds)).toEqual([
      [0, 1000],
      [9000, 2000],
      [10_000, 1000],
      [20_000, 1000],
    ])
  })

  it('are as many as there are such rests', () => {
    const stretches = stretchesOf(part([{ atSec: 5 }, { atSec: 25 }, { atSec: 60 }]), RATE, 80_000)
    // From the one after the longest rest on, and the others a round later.
    expect(stretches.map(({ at }) => at)).toEqual([60_000, 85_000, 105_000])
  })

  it('do not take a rest under a long note for one', () => {
    const [one] = stretchesOf(
      part([{ atSec: 0, durSec: 25 }, { atSec: 10 }, { atSec: 26 }]),
      RATE,
      40_000,
    )
    expect(one.at).toBe(0)
  })

  it('take what strays over the end at the start', () => {
    const [one] = stretchesOf(part([{ atSec: 40.01 }]), RATE, 40_000)
    expect(one.at).toBe(10)
  })

  it('go round with the piece where something never ends', () => {
    const [one, ...more] = stretchesOf(
      part([{ atSec: 3, durSec: 2 }], [{ atSec: 0, durSec: 5, round: true }]),
      RATE,
      5000,
    )
    expect(more).toEqual([])
    expect(one).toMatchObject({ at: 0, frames: 5000 })
    expect(one.ring).toEqual({ before: 12_000, frames: 5000, after: 200 })
    const [drone, ...strokes] = one.sounds
      .filter(({ hold }) => hold)
      .concat(one.sounds.filter(({ hold }) => !hold))
    // It is held from the first frame of the render to the last.
    expect(drone).toMatchObject({ at: 0, frames: 17_200 })
    // The note that is still held where the render begins, and one in each round after that.
    expect(strokes.map(({ at }) => at)).toEqual([0, 5000, 10_000, 15_000])
    expect(strokes.every(({ turn, frames }) => turn === 0 && frames === 2000)).toBe(true)
  })

  it('have what is sounding from before the render begins', () => {
    const [one] = stretchesOf(
      part([{ atSec: 0, durSec: 9 }], [{ atSec: 0, durSec: 5, round: true }]),
      RATE,
      5000,
    )
    const strokes = one.sounds.filter(({ hold }) => !hold)
    // Rounds begin at 12 s, 7 s, 2 s and so on: the ones at -3 and -8 s have not all been let go by 0.
    expect(strokes.map(({ at }) => at)).toEqual([-8000, -3000, 2000, 7000, 12_000, 17_000])
  })
})
