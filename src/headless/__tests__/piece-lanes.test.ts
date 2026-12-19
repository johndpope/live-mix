import { describe, expect, it } from 'vitest'
import { type Breakpoint, ParamLane } from '../../core/automation/ParamLane'
import { type JsonObject } from '../../core/json'
import { STOCK_DEVICES } from '../piece/sounds'
import {
  between,
  type Course,
  coursesOf,
  downSooner,
  duckingOf,
  later,
  strokesFor,
  valueOver,
} from '../piece/lanes'
import { perform } from '../piece/perform'
import { dbOf } from '../piece/series'
import { Timeline } from '../piece/timeline'
import { pieceOf, STRICT } from './piece-support'

/** Two bars of 120 are four seconds. */
const document = (more: JsonObject, a: JsonObject = {}, b: JsonObject = {}): JsonObject => ({
  feel: STRICT,
  parts: { keys: { sound: 'felt-piano' } },
  sections: {
    A: { bars: 2, play: { keys: 'C4:8' }, ...a },
    B: { bars: 2, play: { keys: 'E4:8' }, ...b },
  },
  ...more,
})

async function coursesIn(written: JsonObject): Promise<Course[]> {
  const piece = await pieceOf(written)
  return coursesOf(piece, new Timeline(piece.form, piece.loop), STOCK_DEVICES)
}

/** What points come to at `sec`, and `base` where there are none. */
const at = (points: readonly Breakpoint[], sec: number, base = NaN): number =>
  new ParamLane({ breakpoints: points, defaultValue: base }).valueAt(sec)

describe('what moves', () => {
  it('goes where its section says, and is back in its place in the next', async () => {
    const [level] = await coursesIn(
      document(
        { parts: { keys: { sound: 'felt-piano', level: -3 } } },
        { moves: { 'keys.level': [-12, -6, -12] } },
      ),
    )
    expect(level.target).toEqual({ kind: 'level', of: 'keys' })
    expect(dbOf(level.base)).toBeCloseTo(-3)
    const db = (sec: number): number => dbOf(at(level.points, sec))
    expect(db(0)).toBeCloseTo(-15)
    // Evenly in dB, as a level is heard.
    expect(db(1)).toBeCloseTo(-12)
    expect(db(2)).toBeCloseTo(-9)
    expect(db(3.99)).toBeCloseTo(-15, 0)
    expect(db(4)).toBeCloseTo(-3)
    expect(db(7)).toBeCloseTo(-3)
  })

  it('counts a level that moves from the level of what it moves, and nothing else', async () => {
    const courses = await coursesIn(
      document(
        {
          parts: {
            keys: {
              ...{ sound: 'felt-piano', level: 5, pan: 0.5, group: 'band' },
              send: { hall: -12 },
            },
          },
          groups: { band: { effects: ['tape'], level: 2 } },
          spaces: { hall: { device: 'hall-reverb', level: -4 } },
        },
        {
          moves: {
            ...{ 'keys.level': [-6, 0], 'band.level': [-6, 0], 'hall.level': [-6, 0] },
            ...{ 'mix.level': [-6, 0], 'keys.pan': [-0.5, 0], 'hall.mix': [0.2, 0.4] },
            'band.tape.drive': [0.1, 0.9],
          },
        },
      ),
    )
    const ends = courses.map(({ target, points }) => {
      const [from, to] = [0, 3.994].map((sec) => at(points, sec))
      return target.kind === 'level' ? [target.of, dbOf(from), dbOf(to)] : [target.of, from, to]
    })
    // From 1 under its role's place to 5 over it. The whole has no level of its own.
    expect(ends).toEqual([
      ['keys', expect.closeTo(-1, 1), expect.closeTo(5, 1)],
      ['band', expect.closeTo(-4, 1), expect.closeTo(2, 1)],
      ['hall', expect.closeTo(-10, 1), expect.closeTo(-4, 1)],
      ['mix', expect.closeTo(-6, 1), expect.closeTo(0, 1)],
      ['keys', expect.closeTo(-0.5, 2), expect.closeTo(0, 2)],
      ['hall', expect.closeTo(0.2, 2), expect.closeTo(0.4, 2)],
      ['band', expect.closeTo(0.1, 2), expect.closeTo(0.9, 2)],
    ])
  })

  it('moves a control of a group from what the group has it at', async () => {
    const [drive] = await coursesIn(
      document(
        {
          parts: { keys: { sound: 'felt-piano', group: 'band' } },
          groups: {
            band: { effects: ['analog-drive', { device: 'tape', params: { drive: 0.7 } }] },
          },
        },
        { moves: { 'band.tape.drive': [0.2, 0.4] } },
      ),
    )
    expect(drive.target).toEqual({ kind: 'control', of: 'band', device: 1, control: 'drive' })
    expect(drive.base).toBe(0.7)
    expect([0, 2, 4, 8].map((sec) => at(drive.points, sec))).toEqual([
      ...[0.2, expect.closeTo(0.3, 2), 0.7, 0.7],
    ])
  })

  it('stays where every section has it, though that is not where it was', async () => {
    const [pan] = await coursesIn(
      document({}, { moves: { 'keys.pan': 0.5 } }, { moves: { 'keys.pan': 0.5 } }),
    )
    expect(pan.base).toBe(0)
    expect([0, 3, 4, 8].map((sec) => at(pan.points, sec))).toEqual([0.5, 0.5, 0.5, 0.5])
  })

  it('moves a control between its own ends, from what the part has it at', async () => {
    const filter = { device: 'auto-filter', params: { cutoffHz: 900 } }
    const [cutoff, resonance] = await coursesIn(
      document(
        { parts: { keys: { sound: 'felt-piano', effects: [filter] } } },
        { moves: { 'keys.auto-filter.cutoffHz': [200, 3200] } },
        { moves: { 'keys.auto-filter.resonance': [1, 9] } },
      ),
    )
    expect(cutoff.base).toBe(900)
    // A frequency is heard in octaves, so half the way is the middle one.
    expect(at(cutoff.points, 2)).toBeCloseTo(800, -1)
    expect(at(cutoff.points, 6)).toBe(900)
    const usual = STOCK_DEVICES.describe('auto-filter')?.params.resonance.default
    expect(resonance.base).toBe(usual)
    expect(at(resonance.points, 1)).toBe(usual)
  })

  it('follows the tempo where that moves', async () => {
    const [level] = await coursesIn(
      document({}, { tempo: [120, 60], moves: { 'keys.level': [0, -6, 0] } }),
    )
    // The middle of eight beats, and not of the seconds they take.
    const middle = (60 / 7.5) * Math.log(120 / 90)
    expect(dbOf(at(level.points, middle))).toBeCloseTo(-6)
  })

  it('goes from beat to beat where each value has its own', async () => {
    const swell = {
      'keys.level': [
        [2, -20],
        [6, 0],
        [6, -12],
        [7, -6],
      ],
    }
    const [level] = await coursesIn(document({}, { moves: swell }))
    const db = (beat: number): number => dbOf(at(level.points, beat / 2))
    // It waits at its first value for its first beat, and stays at its last after it.
    for (const beat of [0, 1, 2]) expect(db(beat)).toBeCloseTo(-20, 3)
    expect(db(4)).toBeCloseTo(-10, 1)
    // Two values on one beat are a jump, which takes no longer than it must and is over on the beat.
    expect(db(5.99)).toBeCloseTo(0)
    expect(db(6)).toBeCloseTo(-12)
    expect([7, 7.5].map(db)).toEqual([expect.closeTo(-6, 1), expect.closeTo(-6, 1)])
    expect(db(8)).toBeCloseTo(0)
  })

  it('jumps on the first beat and on the last as on every other, and never goes back in time', async () => {
    const jumps = [
      ...[
        [0, -40],
        [0, -20],
      ],
      ...[
        [3.999, -20],
        [4, -20],
        [4, -6],
        [4.001, -6],
      ],
      ...[
        [8, -6],
        [8, -30],
      ],
    ]
    const [level] = await coursesIn(document({}, { moves: { 'keys.level': jumps } }))
    const db = (sec: number): number => Math.round(10 * dbOf(at(level.points, sec))) / 10
    expect([0, 1, 1.994, 2, 3, 3.99, 3.995, 4].map(db)).toEqual([
      ...[-20, -20, -20, -6],
      ...[-6, -6, -30, 0],
    ])
    const seconds = level.points.map(({ timeSec }) => timeSec)
    expect(seconds).toEqual([...new Set(seconds)].sort((a, b) => a - b))
  })

  it('is at its first value from the start of its section, whatever the one before ends on', async () => {
    const after = async (values: number[][]): Promise<Course> => {
      const [level] = await coursesIn(document({}, {}, { moves: { 'keys.level': values } }))
      expect(dbOf(at(level.points, 3.995))).toBeCloseTo(0)
      return level
    }
    const waits = await after([
      [2, -20],
      [8, -6],
    ])
    for (const sec of [4, 4.5, 5]) expect(dbOf(at(waits.points, sec))).toBeCloseTo(-20)
    // Of two values on its first beat the second is the first one that is heard.
    const jumps = await after([
      [0, -40],
      [0, -20],
    ])
    expect(Math.min(...jumps.points.map(({ value }) => dbOf(value)))).toBeCloseTo(-20)
  })

  it('is no control where it is how hard a part plays, which is in its notes', async () => {
    const moves = { 'keys.dynamics': ['p', 'ff'], 'keys.level': -6 }
    expect((await coursesIn(document({}, { moves }))).map(({ target }) => target)).toEqual([
      { kind: 'level', of: 'keys' },
    ])
  })
})

describe('what a control is at a second of the piece', () => {
  const pan = { kind: 'pan', of: 'keys' } as const
  const level = { kind: 'level', of: 'keys' } as const

  it('is where it moves to, and what it is said to be where nothing moves it', async () => {
    const courses = await coursesIn(document({}, { moves: { 'keys.pan': [-1, 1] } }))
    const at = valueOver(courses, pan, 0)
    expect([0, 1, 2, 3, 5].map((sec) => at(sec))).toEqual([
      -1,
      expect.closeTo(-0.5, 2),
      expect.closeTo(0, 2),
      expect.closeTo(0.5, 2),
      0,
    ])
    expect(valueOver(courses, level, 0.25)(1)).toBe(0.25)
  })

  it('comes round with a piece that loops', async () => {
    const courses = await coursesIn(document({}, { moves: { 'keys.pan': [-1, 1] } }))
    const at = valueOver(courses, pan, 0, 8)
    expect(at(9)).toBeCloseTo(at(1), 6)
    expect(at(27)).toBeCloseTo(at(3), 6)
  })
})

describe('a stretch of what moves', () => {
  const points: Breakpoint[] = [
    { timeSec: 2, value: 0 },
    { timeSec: 4, value: 1 },
    { timeSec: 4.5, value: 0 },
  ]
  const course = { base: 0, points }

  it('begins and ends with what it has come to there, in its own seconds', () => {
    const cut = between(course, 3, 4.25)
    expect(cut[0]).toMatchObject({ timeSec: 0, value: 0.5 })
    expect(cut[cut.length - 1]).toMatchObject({ timeSec: 1.25, value: 0.5 })
    expect(at(cut, 1)).toBe(1)
  })

  it('is nothing where nothing moves', () => {
    expect(between(course, 0, 2)).toEqual([])
    expect(between(course, 5, 9)).toEqual([])
    expect(between({ base: 0, points: [] }, 0, 9)).toEqual([])
    // Where it stands still in another place, it has to be told so.
    expect(between({ base: 1, points }, 5, 9)).toMatchObject([{ timeSec: 0, value: 0 }])
  })

  it('goes round with a piece that loops', () => {
    const lap = between(course, -2, 11, 5)
    for (const sec of [2.2, 3, 3.9, 4.3]) {
      const first = at(points, sec)
      expect(at(lap, sec + 2)).toBeCloseTo(first, 6)
      expect(at(lap, sec + 7)).toBeCloseTo(first, 6)
    }
    // Before its start it is what it comes to at its end.
    expect(at(lap, 1)).toBeCloseTo(at(points, 4), 6)
  })

  it('goes round with as many points as the LFOs of a piece can have', () => {
    const many = Array.from({ length: 500_000 }, (_, i) => ({ timeSec: i / 1000, value: i % 2 }))
    const lap = between({ base: 0, points: many }, -1, 1, 500)
    const values = [0.5, 0.501, 1.5, 1.501].map((sec) => Number(at(lap, sec).toFixed(6)))
    expect(values).toEqual([0, 1, 0, 1])
  })
})

describe('a level that is moved in time', () => {
  // It comes up at two seconds, and goes down again at the end of a round of four.
  const points: Breakpoint[] = [
    { timeSec: 0, value: 0.5 },
    { timeSec: 1.875, value: 0.5 },
    { timeSec: 2, value: 1 },
    { timeSec: 3.875, value: 1 },
  ]
  const path = { base: 0.5, points }

  it('goes the same way later, or sooner', () => {
    for (const sec of [0.25, -0.25]) {
      const other = later(path, sec)
      expect(other.base).toBe(0.5)
      for (const was of [0.5, 1.9375, 3]) expect(at(other.points, was + sec)).toBe(at(points, was))
    }
  })

  it('goes down sooner, over the end of a round as well, and comes up when it did', () => {
    const levels = (of: readonly Breakpoint[], ...secs: number[]) => secs.map((sec) => at(of, sec))
    const round = downSooner(path, 0.5, 4).points
    expect(levels(round, 0, 1.875, 2, 3.375, 3.5, 3.875)).toEqual([0.5, 0.5, 1, 1, 0.5, 0.5])
    // With no round it has nowhere to go down to.
    expect(levels(downSooner(path, 0.5).points, 0, 1.875, 2, 3.875)).toEqual([0.5, 0.5, 1, 1])

    const falls = { base: 1, points: points.map((each) => ({ ...each, value: 1.5 - each.value })) }
    const sooner = downSooner(falls, 0.5, 4).points
    expect(levels(sooner, 0, 1.375, 1.5, 3.875)).toEqual([1, 1, 0.5, 0.5])
  })
})

describe('a part that steps back', () => {
  const down = (points: readonly Breakpoint[], sec: number): number => dbOf(at(points, sec, 1))

  it('is down with each stroke and comes back', () => {
    const points = duckingOf(6, [{ atSec: 1, backSec: 0.5 }], 0, 4)
    expect(down(points, 0.99)).toBeCloseTo(0)
    expect(down(points, 1.005)).toBeCloseTo(-6)
    expect(down(points, 1.255)).toBeCloseTo(-3)
    expect(down(points, 1.51)).toBeCloseTo(0)
    expect(duckingOf(6, [{ atSec: 1, backSec: 0.5 }], 2, 4)).toEqual([])
    expect(duckingOf(6, [], 0, 4)).toEqual([])
  })

  it('goes down again from where it has come to', () => {
    const strokes = [1, 1.002, 1.255].map((atSec) => ({ atSec, backSec: 0.5 }))
    const points = duckingOf(6, strokes, 0, 4)
    expect(down(points, 1.2549)).toBeCloseTo(-3, 1)
    expect(down(points, 1.26)).toBeCloseTo(-6)
    expect(down(points, 1.765)).toBeCloseTo(0)
    // It only ever goes one way between two strokes.
    const values = Array.from({ length: 50 }, (_, i) => down(points, 1.26 + i * 0.01))
    expect(values.every((value, i) => i === 0 || value >= values[i - 1])).toBe(true)
    const secs = points.map(({ timeSec }) => timeSec)
    expect(secs).toEqual([...secs].sort((a, b) => a - b))
  })

  it('is still down at the start of a piece that loops, from a stroke at its end', () => {
    const points = duckingOf(6, [{ atSec: 3.9, backSec: 0.395 }], 0, 8, 4)
    expect(down(points, 0)).toBeCloseTo(-4.557, 2)
    expect(down(points, 4)).toBeCloseTo(-4.557, 2)
    expect(down(points, 3.905)).toBeCloseTo(-6)
  })

  it('counts the one drum it is told of', async () => {
    const piece = await pieceOf({
      feel: STRICT,
      parts: {
        drums: { sound: 'drum-kit' },
        pad: { sound: 'felt-piano', duck: { by: 'drums.kick', down: 6, back: 1 } },
      },
      sections: {
        A: { bars: 1, play: { drums: { steps: { kick: 'x...x...', snare: '..x...x.' } } } },
      },
    })
    const timeline = new Timeline(piece.form, piece.loop)
    const [drums] = perform(piece, timeline)
    const { duck } = piece.parts[1]
    if (!duck) throw new Error('it steps back for nothing')
    const strokes = strokesFor(duck, [drums], timeline)
    expect(drums.notes.length).toBeGreaterThan(strokes.length)
    expect(strokes.every(({ backSec }) => Math.abs(backSec - 0.5) < 1e-9)).toBe(true)
    expect(strokes[0].atSec).toBe(0)
  })

  it('counts the strokes of several in the order in which they fall', async () => {
    const piece = await pieceOf({
      feel: STRICT,
      parts: {
        drums: { sound: 'drum-kit' },
        keys: { sound: 'felt-piano' },
        pad: { sound: 'felt-piano', duck: { by: ['keys', 'kick'], down: 6, back: 0.25 } },
      },
      sections: {
        A: {
          bars: 1,
          play: {
            drums: { steps: { kick: 'x.......x.......', snare: '....x.......x...' } },
            keys: 'r:1.5 [C4 E4]:0.5 r:1.5 G4:0.5',
          },
        },
      },
    })
    const timeline = new Timeline(piece.form, piece.loop)
    const { duck } = piece.parts[2]
    if (!duck) throw new Error('it steps back for nothing')
    const strokes = strokesFor(duck, perform(piece, timeline), timeline)
    // The kick on one and three, and between them the hand, whose chord is two notes.
    expect(strokes.map(({ atSec }) => atSec)).toEqual([0, 0.75, 0.75, 1, 1.75])
    const points = duckingOf(duck.down, strokes, 0, 2)
    for (const at of [0, 0.75, 1, 1.75]) expect(down(points, at + 0.005)).toBeCloseTo(-6)
    for (const at of [0.5, 0.99, 1.5]) expect(down(points, at)).toBeCloseTo(0)
  })
})
