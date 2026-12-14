import { describe, expect, it } from 'vitest'
import { type Breakpoint, ParamLane } from '../../core/automation/ParamLane'
import { type JsonObject } from '../../core/json'
import { STOCK_DEVICES } from '../piece/sounds'
import { between, type Course, coursesOf, duckingOf, strokesFor, valueOver } from '../piece/lanes'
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
    expect(db(0)).toBeCloseTo(-12)
    // Evenly in dB, as a level is heard.
    expect(db(1)).toBeCloseTo(-9)
    expect(db(2)).toBeCloseTo(-6)
    expect(db(3.99)).toBeCloseTo(-12, 0)
    expect(db(4)).toBeCloseTo(-3)
    expect(db(7)).toBeCloseTo(-3)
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
    const strokes = strokesFor(duck, drums.notes, timeline)
    expect(drums.notes.length).toBeGreaterThan(strokes.length)
    expect(strokes.every(({ backSec }) => Math.abs(backSec - 0.5) < 1e-9)).toBe(true)
    expect(strokes[0].atSec).toBe(0)
  })
})
