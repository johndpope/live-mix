// Where a control is at each second of a piece that bends it, has it go to and
// fro, or moves it over the whole of it. What is right is worked out here from
// what the document says: a wave by its formula, on the beats it is counted in.

import { describe, expect, it } from 'vitest'
import { type Breakpoint, ParamLane } from '../../core/automation/ParamLane'
import { type JsonObject, type JsonValue } from '../../core/json'
import { STOCK_DEVICES } from '../piece/sounds'
import { type Course, coursesOf, dynamicsOf, JUMP_SEC } from '../piece/lanes'
import { dbOf } from '../piece/series'
import { type Bend, Timeline } from '../piece/timeline'
import { pieceOf, STRICT } from './piece-support'

/** Sections of two bars at 120, which are four seconds each. */
const document = (
  keys: JsonObject,
  sections: JsonObject = {},
  more: JsonObject = {},
): JsonObject => ({
  feel: STRICT,
  parts: { keys: { sound: 'dusk', effects: ['auto-filter'], ...keys } },
  sections: {
    A: { bars: 2, play: { keys: 'C4:8' } },
    B: { bars: 2, play: { keys: 'E4:8' } },
    ...sections,
  },
  form: 'A B A',
  ...more,
})

async function coursesIn(written: JsonObject, bend: Bend = []): Promise<Course[]> {
  const piece = await pieceOf(written)
  const timeline = new Timeline(piece.form, piece.loop, () => bend)
  return coursesOf(piece, timeline, STOCK_DEVICES)
}

const at = (points: readonly Breakpoint[], sec: number): number =>
  new ParamLane({ breakpoints: points }).valueAt(sec)

/** Where the sine of an LFO is after so many rounds: 0 at its first end, 1 at the other. */
const sine = (rounds: number): number => (1 - Math.cos(2 * Math.PI * rounds)) / 2

/** The farthest that a course is from where it should be, at many places between two seconds. */
function farthest(
  { points }: Course,
  should: (sec: number) => number,
  [from, to]: readonly [number, number],
  heard: (value: number) => number = (value) => value,
): number {
  const lane = new ParamLane({ breakpoints: points })
  let most = 0
  for (let n = 0; n <= 2000; n += 1) {
    const sec = from + ((to - from) * n) / 2000
    most = Math.max(most, Math.abs(heard(lane.valueAt(sec)) - should(sec)))
  }
  return most
}

describe('a move with a curve', () => {
  const over = async (move: JsonValue, name = 'keys.auto-filter.cutoffHz') => {
    const A = { bars: 2, play: { keys: 'C4:8' }, moves: { [name]: move } }
    const [course] = await coursesIn(document({}, { A }))
    return course.points
  }

  it('bends in what is heard: in octaves for a frequency, in dB for a level', async () => {
    // Four octaves, of which a quarter is gone where it is slow at first and half of the time is over.
    for (const [curve, half] of [
      ['ease-in', 400],
      ['ease-out', 1600],
      ['ease', 800],
      ['straight', 800],
    ] as const) {
      const points = await over({ values: [200, 3200], curve })
      expect(at(points, 0)).toBeCloseTo(200)
      expect(Math.log2(at(points, 2) / half)).toBeCloseTo(0, 1)
      expect(at(points, 4 - JUMP_SEC)).toBeCloseTo(3200)
    }
    const level = await over({ values: [-24, 0], curve: 'ease-in' }, 'keys.level')
    expect(dbOf(at(level, 2))).toBeCloseTo(-18, 0)
  })

  it('stands at each value until the next where it goes in steps, in even shares of the section', async () => {
    const points = await over({ values: [-1, -0.5, 0.5, 1], curve: 'steps' }, 'keys.pan')
    // Two beats, which are a second, each. The way there is over on the beat.
    for (const [sec, value] of [
      ...([
        [0, -1],
        [0.99, -1],
        [1, -0.5],
        [1.99, -0.5],
      ] as const),
      ...([
        [2, 0.5],
        [2.99, 0.5],
        [3, 1],
        [3.99, 1],
      ] as const),
    ]) {
      expect(at(points, sec)).toBeCloseTo(value, 6)
    }
    expect(at(points, 1 - JUMP_SEC)).toBeCloseTo(-1, 6)
  })

  it('has a curve for one way alone', async () => {
    const points = await over([
      [0, 200, 'ease-in'],
      [4, 3200],
      [8, 200],
    ])
    expect(Math.log2(at(points, 1) / 400)).toBeCloseTo(0, 1)
    expect(Math.log2(at(points, 3) / 800)).toBeCloseTo(0, 1)
  })

  it('is back where the control stands in the next section', async () => {
    const points = await over({ values: [200, 3200], curve: 'ease' })
    expect(at(points, 4)).toBe(1000)
    expect(at(points, 7)).toBe(1000)
  })
})

describe('an LFO in a section', () => {
  const swinging = (lfo: JsonObject, name = 'keys.level', more: JsonObject = {}): JsonObject =>
    document({}, { A: { bars: 2, play: { keys: 'C4:8' }, moves: { [name]: lfo } } }, more)

  it('goes from one value to the other and back, within a hundredth of its wave', async () => {
    const [level] = await coursesIn(swinging({ lfo: 'sine', every: 2, from: -12, to: 0 }))
    const should = (sec: number): number => -12 + 12 * sine(sec)
    expect(farthest(level, should, [0, 4 - JUMP_SEC], dbOf)).toBeLessThan(0.12)
    // In the next section it is as loud as the part says.
    expect(dbOf(at(level.points, 4))).toBeCloseTo(0)
    expect(dbOf(at(level.points, 7))).toBeCloseTo(0)
  })

  it('has the middle of two frequencies in octaves', async () => {
    const [cutoff] = await coursesIn(
      swinging({ lfo: 'triangle', every: 8, from: 400, to: 1600 }, 'keys.auto-filter.cutoffHz'),
    )
    expect(at(cutoff.points, 1)).toBeCloseTo(800, 0)
    expect(at(cutoff.points, 2)).toBeCloseTo(1600, 0)
  })

  it('begins at its phase each time the section is played', async () => {
    // Three beats do not go into eight.
    const lfo = { lfo: 'sine', every: 3, from: -1, to: 1, phase: 0.25 }
    const [pan] = await coursesIn(swinging(lfo, 'keys.pan'))
    const should = (sec: number): number => -1 + 2 * sine(sec / 1.5 + 0.25)
    expect(farthest(pan, should, [0, 4 - JUMP_SEC])).toBeLessThan(0.02)
    expect(farthest(pan, (sec) => should(sec - 8), [8, 12 - JUMP_SEC])).toBeLessThan(0.02)
    // Nor do so many rounds a second.
    const often = { lfo: 'sine', hz: 1.3, from: -1, to: 1 }
    const [quick] = await coursesIn(swinging(often, 'keys.pan'))
    const round = (sec: number): number => -1 + 2 * sine(1.3 * (sec - 8))
    expect(farthest(quick, round, [8, 12 - JUMP_SEC])).toBeLessThan(0.02)
  })

  it('opens while it wobbles where its ends go somewhere', async () => {
    const lfo = { lfo: 'triangle', every: 0.5, from: [200, 800], to: [800, 12800] }
    const [cutoff] = await coursesIn(swinging(lfo, 'keys.auto-filter.cutoffHz'))
    const octaves = (sec: number): readonly [number, number] => {
      const gone = sec / (4 - JUMP_SEC)
      return [Math.log2(200) + 2 * gone, Math.log2(800) + 4 * gone]
    }
    const should = (sec: number): number => {
      const [from, to] = octaves(sec)
      const round = (sec / 0.25) % 1
      return from + (to - from) * (round < 0.5 ? 2 * round : 2 - 2 * round)
    }
    // Two octaves wide at first, and four at last.
    expect(farthest(cutoff, should, [0, 4 - JUMP_SEC], Math.log2)).toBeLessThan(0.04)
  })

  it('grows to its width over the beats of its fade, from the middle', async () => {
    const lfo = { lfo: 'sine', every: 1, from: -1, to: 1, fade: 4 }
    const [pan] = await coursesIn(swinging(lfo, 'keys.pan'))
    const should = (sec: number): number => Math.min(1, sec / 2) * (2 * sine(sec * 2) - 1)
    expect(at(pan.points, 0)).toBeCloseTo(0, 6)
    expect(farthest(pan, should, [0, 4 - JUMP_SEC])).toBeLessThan(0.02)
  })

  it('goes as often in a second as it says, whatever the tempo is', async () => {
    const lfo = { lfo: 'sine', hz: 3, from: -1, to: 1 }
    const slower = document(
      {},
      { A: { bars: 2, tempo: [120, 50], play: { keys: 'C4:8' }, moves: { 'keys.pan': lfo } } },
    )
    const [pan] = await coursesIn(slower)
    const long = (60 / 8.75) * Math.log(120 / 50)
    expect(farthest(pan, (sec) => 2 * sine(3 * sec) - 1, [0, long - JUMP_SEC])).toBeLessThan(0.02)
  })

  it('stays on the beats where a player gives and takes', async () => {
    const lfo = { lfo: 'sine', every: 1, from: -1, to: 1 }
    const written = swinging(lfo, 'keys.pan', { form: 'A' })
    const bend: Bend = [
      [0, 1],
      [3, 0.6],
      [6, 1.3],
      [8, 0.8],
    ]
    const [pan] = await coursesIn(written, bend)
    const { form } = await pieceOf(written)
    const timeline = new Timeline(form, false, () => bend)
    const should = (sec: number): number => 2 * sine(timeline.beatAt(sec)) - 1
    expect(farthest(pan, should, [0, timeline.seconds - JUMP_SEC])).toBeLessThan(0.02)
    // On the beats themselves it is where it turns, which without the bend it is not.
    const plain = new Timeline(form, false)
    expect(Math.abs(plain.secondsAt(5) - timeline.secondsAt(5))).toBeGreaterThan(0.1)
    expect(at(pan.points, timeline.secondsAt(5))).toBeCloseTo(-1, 6)
    expect(at(pan.points, timeline.secondsAt(5.5))).toBeCloseTo(1, 6)
  })

  it('is over in time at an edge, which takes as long as a jump', async () => {
    const [pan] = await coursesIn(
      swinging({ lfo: 'square', every: 2, from: -1, to: 1 }, 'keys.pan'),
    )
    // From one end for a beat to the other for the next one.
    for (const [sec, value] of [
      ...([
        [0, -1],
        [0.494, -1],
        [0.5, 1],
        [0.994, 1],
        [1, -1],
        [1.494, -1],
        [1.5, 1],
      ] as const),
    ]) {
      expect(at(pan.points, sec)).toBeCloseTo(value, 6)
    }
    expect(at(pan.points, 0.5 - JUMP_SEC / 2)).toBeCloseTo(0, 6)
  })
})

describe('an edge of a level', () => {
  /** How steep a level is at the most, as a share of its loudest in a second. */
  const steepest = ({ points }: Course): number => {
    const lane = new ParamLane({ breakpoints: points })
    const [step, end] = [JUMP_SEC / 200, points[points.length - 1].timeSec]
    let [most, before] = [0, lane.valueAt(0)]
    for (let sec = step; sec <= end; sec += step) {
      const value = lane.valueAt(sec)
      most = Math.max(most, Math.abs(value - before) / step)
      before = value
    }
    return most / Math.max(...points.map(({ value }) => value))
  }
  const course = async (name: string, move: JsonValue): Promise<Course> => {
    const A = { bars: 2, play: { keys: 'C4:8' }, moves: { [name]: move } }
    const [only] = await coursesIn(document({}, { A }))
    return only
  }

  it('goes up and down over all of its time, however far it goes', async () => {
    // A straight way from nothing to full goes 1 in `JUMP_SEC`. In dB it goes seven times as steep.
    const gates: JsonValue[] = [
      { lfo: 'square', every: 0.5, from: -60, to: 0 },
      { lfo: 'up', every: 1, from: -60, to: 0 },
      { lfo: 'down', every: 1, from: -80, to: 0 },
      { lfo: 'random', every: 0.25, from: -60, to: 0 },
      { values: [-60, 0, -80, 0], curve: 'steps' },
    ]
    for (const gate of gates) {
      expect(steepest(await course('keys.level', gate)), JSON.stringify(gate)).toBeLessThan(
        2 / JUMP_SEC,
      )
    }
  })

  it('does so where a section has another word than the whole piece, however plain both are', async () => {
    const own = (level: number): JsonObject => ({
      B: { bars: 2, play: { keys: 'E4:8' }, moves: { 'keys.level': level } },
    })
    for (const [long, there] of [
      [-60, 0],
      [0, -60],
    ]) {
      const [level] = await coursesIn(document({ moves: { level: long } }, own(there)))
      expect(steepest(level)).toBeLessThan(2 / JUMP_SEC)
      // It is there on the beat, and was where it had been until it set out.
      const ends = [4 - JUMP_SEC, 4, 8 - JUMP_SEC, 8].map((sec) => dbOf(at(level.points, sec)))
      expect(ends.map(Math.round)).toEqual([long, there, there, long])
    }
  })

  it('begins and ends where it did, and stays there as long', async () => {
    const { points } = await course('keys.level', { lfo: 'square', every: 2, from: -60, to: 0 })
    const levels = [0.5 - JUMP_SEC, 0.5, 0.75, 1 - JUMP_SEC, 1, 1.25].map((sec) =>
      Math.round(dbOf(at(points, sec))),
    )
    // Half a round is a beat, which is half a second.
    expect(levels).toEqual([-60, 0, 0, 0, -60, -60])
    // A thousandth of a second before it is there it has gone most of the way: a half at the least.
    expect(at(points, 0.499)).toBeGreaterThan(0.5)
  })

  it('is as it was for a jump of a few dB, and for one that is written as two values on a beat', async () => {
    // Halfway through either it is halfway in dB.
    const small = await course('keys.level', { lfo: 'square', every: 4, from: -12, to: 0 })
    expect(dbOf(at(small.points, 1 - JUMP_SEC / 2))).toBeCloseTo(-6, 6)
    const jump: JsonValue = [
      [0, -60],
      [4, -60],
      [4, 0],
    ]
    const { points } = await course('keys.level', jump)
    expect(dbOf(at(points, 2 - JUMP_SEC / 2))).toBeCloseTo(-30, 6)
  })

  it('leaves a frequency the way it goes in octaves', async () => {
    const wide = { lfo: 'square', every: 4, from: 100, to: 10_000 }
    const { points } = await course('keys.auto-filter.cutoffHz', wide)
    expect(at(points, 1 - JUMP_SEC / 2)).toBeCloseTo(1000, 6)
  })
})

describe('chance', () => {
  const random = (seed: number, more: JsonObject = {}): JsonObject => {
    const lfo = { lfo: 'random', every: 1, from: -1, to: 1 }
    const moves = { 'keys.pan': lfo, 'keys.resonance': { ...lfo, from: 0 } }
    return document({}, { A: { bars: 2, play: { keys: 'C4:8' }, moves } }, { seed, ...more })
  }
  /** What a course holds in each beat of eight. */
  const heldIn = ({ points }: Course, from = 0): number[] =>
    Array.from({ length: 8 }, (_, beat) => at(points, from + beat / 2 + 0.2))

  it('is the same with the same seed, and other with another', async () => {
    const [pan] = await coursesIn(random(5))
    const [again] = await coursesIn(random(5))
    const [other] = await coursesIn(random(6))
    expect(again).toEqual(pan)
    expect(heldIn(other)).not.toEqual(heldIn(pan))
    expect(new Set(heldIn(pan)).size).toBe(8)
    for (const value of heldIn(pan)) expect(Math.abs(value)).toBeLessThanOrEqual(1)
  })

  it('is another for each control, and each time the section is played', async () => {
    const [pan, resonance] = await coursesIn(random(5))
    expect(heldIn(resonance)).not.toEqual(heldIn(pan).map((value) => (value + 1) / 2))
    expect(heldIn(pan, 8)).not.toEqual(heldIn(pan))
  })

  it('glides from where the section before it ends where that drifts too', async () => {
    const lfo = { lfo: 'drift', every: 2, from: -1, to: 1 }
    const A = { bars: 2, play: { keys: 'C4:8' }, moves: { 'keys.pan': lfo } }
    const [pan] = await coursesIn(document({}, { A }, { form: 'A A A' }))
    for (const sec of [4, 8]) {
      expect(at(pan.points, sec - 0.05)).toBeCloseTo(at(pan.points, sec + 0.05), 1)
    }
    const values = Array.from({ length: 1200 }, (_, n) => at(pan.points, n / 100))
    // No faster than half a cosine over the one second of a round is at its steepest, over the farthest there is.
    const steepest = values.slice(1).map((value, n) => Math.abs(value - values[n]) * 100)
    expect(Math.max(...steepest)).toBeLessThan(((Math.PI / 2) * 2 * 2) / 1)
    expect(Math.max(...values) - Math.min(...values)).toBeGreaterThan(0.5)
  })
})

describe('a drift of rounds that are longer than what it goes over', () => {
  const lfo = { lfo: 'drift', every: 32, from: -1, to: 1 }
  /** The course of its one move in the first 4 seconds, and where that is at the end of them all. */
  const looks = ({ points }: Course, toSec: number): number[] =>
    Array.from({ length: 9 }, (_, n) => at(points, (n * toSec) / 8))
  const width = (values: readonly number[]): number => Math.max(...values) - Math.min(...values)

  it('is the beginning of a longer one, and does not stand still', async () => {
    const own = async (bars: number, form: string): Promise<Course> => {
      const A = { bars, play: { keys: 'C4:4' }, moves: { 'keys.pan': lfo } }
      const [pan] = await coursesIn(document({}, { A }, { form }))
      return pan
    }
    const [short, long] = [await own(2, 'A B'), await own(32, 'A')]
    expect(width(looks(short, 4 - JUMP_SEC))).toBeGreaterThan(0.01)
    looks(short, 4 - JUMP_SEC).forEach((value, n) => {
      expect(value).toBeCloseTo(looks(long, 4 - JUMP_SEC)[n], 3)
    })
    // The same over a whole piece: what comes after its end changes nothing before it.
    const over = async (form: string): Promise<Course> => {
      const [pan] = await coursesIn(document({ moves: { pan: lfo } }, {}, { form }))
      return pan
    }
    const [piece, more] = [await over('A B A'), await over('A B A B A B A B A B A B')]
    expect(width(looks(piece, 12 - JUMP_SEC))).toBeGreaterThan(0.01)
    looks(piece, 12 - JUMP_SEC).forEach((value, n) => {
      expect(value).toBeCloseTo(looks(more, 12 - JUMP_SEC)[n], 3)
    })
  })

  it('goes away and comes back where a piece goes round', async () => {
    const [pan] = await coursesIn(document({ moves: { pan: lfo } }, {}, { loop: true }))
    const ends = [0, 12 - JUMP_SEC].map((sec) => at(pan.points, sec))
    expect(ends[1]).toBeCloseTo(ends[0], 6)
    expect(width(looks(pan, 12 - JUMP_SEC))).toBeGreaterThan(0.01)
  })
})

describe('a move over the whole piece', () => {
  it('goes from its first beat to its last, through every section', async () => {
    const [level, cutoff] = await coursesIn(
      document({
        moves: {
          level: [-12, 0],
          'auto-filter.cutoffHz': { values: [200, 3200], curve: 'ease-in' },
        },
      }),
    )
    const should = (sec: number): number => -12 + sec
    expect(farthest(level, should, [0, 12], dbOf)).toBeLessThan(0.02)
    expect(Math.log2(at(cutoff.points, 6) / 400)).toBeCloseTo(0, 1)
    expect(at(cutoff.points, 12)).toBeCloseTo(3200)
  })

  it('leaves a section its own word, and goes on after it where it would have been', async () => {
    const own = (pan: JsonValue): JsonObject => ({
      bars: 2,
      play: { keys: 'E4:8' },
      moves: { 'keys.pan': pan },
    })
    // Three beats do not go into the sixteen until the third section begins.
    const long = { pan: { lfo: 'sine', every: 3, from: -0.5, to: 0.5 } }
    const should = (sec: number): number => sine(sec / 1.5) - 0.5
    const [pan] = await coursesIn(document({ moves: long }, { B: own([0.9, 0.7]) }))
    expect(farthest(pan, should, [0, 4 - JUMP_SEC])).toBeLessThan(0.01)
    expect(
      farthest(pan, (sec) => 0.9 - (0.2 * (sec - 4)) / (4 - JUMP_SEC), [4, 8 - JUMP_SEC]),
    ).toBeLessThan(0.001)
    expect(farthest(pan, should, [8, 12 - JUMP_SEC])).toBeLessThan(0.01)
    // Values do the same.
    const [level] = await coursesIn(document({ moves: { pan: [-1, 1] } }, { B: own(0) }))
    expect(at(level.points, 4 - JUMP_SEC)).toBeCloseTo(-1 / 3, 2)
    expect([4, 6, 7.99].map((sec) => at(level.points, sec))).toEqual([0, 0, 0])
    expect(at(level.points, 8)).toBeCloseTo(1 / 3, 2)
  })

  it('has no seam where one section goes over into the next', async () => {
    const lfo = { lfo: 'sine', every: 3, from: -1, to: 1 }
    const [pan] = await coursesIn(document({ moves: { pan: lfo } }))
    expect(farthest(pan, (sec) => 2 * sine(sec / 1.5) - 1, [0, 12 - JUMP_SEC])).toBeLessThan(0.02)
    // As many points as its rounds take: none is there for a section.
    expect(pan.points.length).toBeLessThanOrEqual(8 * 10 + 2)
  })

  it('counts its beats and its rounds from the first beat, and is there already in a pickup', async () => {
    const A = { bars: 2, pickup: 1, play: { keys: 'r:3 G4:1 | C4:8' } }
    const pickup = { ...A, play: { keys: 'C4:8' } }
    const lfo = { lfo: 'sine', every: 4, from: -1, to: 1 }
    const [pan, level] = await coursesIn(
      document({ moves: { pan: lfo, level: [-12, 0] } }, { A: pickup }, { form: 'A B' }),
    )
    // Half a second of it comes before the first beat.
    expect(farthest(pan, (sec) => 2 * sine((sec - 0.5) / 2) - 1, [0, 8.5 - JUMP_SEC])).toBeLessThan(
      0.02,
    )
    expect(dbOf(at(level.points, 0))).toBeCloseTo(-12)
    expect(dbOf(at(level.points, 0.5))).toBeCloseTo(-12)
    expect(dbOf(at(level.points, 4.5))).toBeCloseTo(-6, 1)
  })

  it('begins again with every round of a piece that loops, and is back in time for it', async () => {
    const [level] = await coursesIn(document({ moves: { level: [-12, 0] } }, {}, { loop: true }))
    expect(dbOf(at(level.points, 0))).toBeCloseTo(-12)
    expect(dbOf(at(level.points, 12 - JUMP_SEC))).toBeCloseTo(0)
  })

  it('moves a group, a space and the whole as well, each from where it stands', async () => {
    const written = document(
      { group: 'band', send: { hall: -12 } },
      {},
      {
        groups: {
          band: {
            effects: ['auto-filter'],
            level: 2,
            moves: { level: [-6, 0], 'auto-filter.cutoffHz': [500, 2000] },
          },
        },
        spaces: {
          hall: { device: 'hall-reverb', level: -4, moves: { level: [-6, 0], midDecay: [1, 5] } },
        },
        mix: { moves: { level: [-3, 0] } },
      },
    )
    const ends = (await coursesIn(written)).map(({ target, points }) => {
      const [from, to] = [0, 12].map((sec) => at(points, sec))
      return target.kind === 'level' ? [target.of, dbOf(from), dbOf(to)] : [target.of, from, to]
    })
    expect(ends).toEqual([
      ['band', expect.closeTo(-4), expect.closeTo(2)],
      ['band', expect.closeTo(500), expect.closeTo(2000)],
      ['hall', expect.closeTo(-10), expect.closeTo(-4)],
      ['hall', expect.closeTo(1), expect.closeTo(5)],
      ['mix', expect.closeTo(-3), expect.closeTo(0)],
    ])
  })

  it('says how hard a part plays as well, where a section does not', async () => {
    const own = { bars: 2, play: { keys: 'E4:8' }, moves: { 'keys.dynamics': 'ff' } }
    const piece = await pieceOf(document({ moves: { dynamics: ['p', 'f'] } }, { B: own }))
    const points = dynamicsOf('keys', new Timeline(piece.form, false), piece)
    // As a share of how hard its notes say, which is 0.72 of full for one that says nothing.
    const marked = (mark: number): number => mark / 127 / 0.72
    expect(at(points, 0)).toBeCloseTo(marked(49))
    expect(at(points, 5)).toBeCloseTo(marked(112))
    expect(at(points, 8)).toBeCloseTo(marked(49 * (96 / 49) ** (2 / 3)), 2)
    expect(at(points, 12)).toBeCloseTo(marked(96))
    const still = await pieceOf(document({}))
    expect(dynamicsOf('keys', new Timeline(still.form, false), still)).toEqual([])
  })
})
