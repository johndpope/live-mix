import { describe, expect, it } from 'vitest'
import { type JsonObject } from '../../core/json'
import { type HeldNote, type PlayedNote, type PlayedPart } from '../piece/perform'
import { type Sounding, stretchesOf } from '../piece/stretches'

const RATE = 1000

/** What a part plays, where that is all there is to it. An instrument plays it unless told otherwise. */
const part = (
  notes: Partial<PlayedNote>[],
  held: Partial<HeldNote>[] = [],
  plays: JsonObject = { kind: 'instrument' },
): PlayedPart =>
  ({
    part: { sound: { plays } },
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

  it('take each stroke from the takes that were struck about as hard, one after the other', () => {
    const line = [0.72, 0.42, 0.72, 0.96, 0.1, 0.72, 0.42].map((gain, atSec) => ({ atSec, gain }))
    const turnsOf = (plays: JsonObject): unknown[] =>
      stretchesOf(part(line, [], { kind: 'recording', ...plays }), RATE)[0].sounds.map(
        ({ turn }) => turn,
      )
    expect(turnsOf({ struck: [0.7, 0.4, 0.4, 1, 0.7] })).toEqual([0, 1, 4, 3, 2, 0, 1])
    // Where nothing is said of how hard, they are takes of one stroke.
    expect(turnsOf({})).toEqual([0, 1, 2, 3, 4, 5, 6])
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

  it('are cut there however much there is in the round', () => {
    // A stroke at each frame of the round, but for a second and a half in the middle.
    const strokes = Array.from({ length: 200_000 }, (_, frame) => ({
      atSec: frame / RATE,
    })).filter(({ atSec }) => atSec < 100 || atSec >= 102.5)
    const [one, ...more] = stretchesOf(part(strokes), RATE, 200_000)
    expect(more).toEqual([])
    expect(one).toMatchObject({ at: 102_500, frames: 198_499 })
    expect(one.sounds).toHaveLength(197_500)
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

  it('go round with it where one piece of a recording takes over from another all the way', () => {
    const loop = { kind: 'recording', loop: { seconds: 2, tempo: 120, beats: 4, hits: true } }
    const bed = { kind: 'recording', loop: 'bed' }
    const cut = { from: 0, to: 4, semitones: 0 }
    const [first, second] = [
      { atSec: 1, durSec: 2 },
      { atSec: 3, durSec: 3 },
    ]
    const isRing = (...of: Parameters<typeof part>): boolean => {
      const [{ ring }, ...more] = stretchesOf(part(...of), RATE, 5000)
      expect(more).toEqual([])
      return ring !== undefined
    }
    // The last of them ends where the first begins, or a frame from there.
    for (const durSec of [2.999, 3, 3.001, 3.5]) {
      const pieces = [first, { ...second, durSec }].map((each) => ({ ...each, cut }))
      expect(isRing(pieces, [], loop), `${durSec}`).toBe(true)
      expect(isRing([], [first, { ...second, durSec }], loop), `${durSec}`).toBe(true)
    }
    // Where there is a rest it is cut there, and what rings on goes over the end by itself.
    expect(isRing([first, { ...second, durSec: 2.99 }].map((each) => ({ ...each, cut })))).toBe(
      false,
    )
    expect(isRing([], [first, second], bed)).toBe(false)
    expect(isRing([first, second], [first, second])).toBe(false)
  })

  it('have the piece of a recording that comes after the render ends, which is heard before its time', () => {
    const cut = { from: 0, to: 4, semitones: 0 }
    const last = (atSec: number, each: Partial<PlayedNote>): number | undefined => {
      const drone = { atSec: 0, durSec: 5, round: true }
      const [{ sounds }] = stretchesOf(part([{ atSec, ...each }], [drone]), RATE, 5000)
      return sounds.at(-1)?.at
    }
    // The render ends 200 frames into the next round, and a piece can be heard 162 ms before it begins.
    expect(last(0.361, { cut })).toBe(17_361)
    expect(last(0.362, { cut })).toBe(12_362)
    expect(last(0.2, {})).toBe(12_200)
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
