// What bends and what goes round, as the points that are drawn for it: how near
// they stay to a curve or to a wave, how few they are, and where they begin and
// end. What is right is a formula of its own here, and never the drawing.

import { describe, expect, it } from 'vitest'
import { type Breakpoint, ParamLane } from '../../core/automation/ParamLane'
import { type Curve, type Section, type Wave } from '../piece/format'
import { Timeline } from '../piece/timeline'
import {
  type Chance,
  onCurves,
  pointsARound,
  type Rounds,
  toAndFro,
  waveOver,
} from '../piece/waves'

const EDGE = 0.005
/** What no point of a drawing may be off by, as a share of how wide the whole of it is. */
const WITHIN = 0.01

/** What points come to, as whatever plays them reads them. */
const heardIn = (points: readonly Breakpoint[]): ((sec: number) => number) => {
  const lane = new ParamLane({ breakpoints: points })
  return (sec) => lane.valueAt(sec)
}

/** Seconds from one to another, `count` of them. */
const over = (from: number, to: number, count = 2000): number[] =>
  Array.from({ length: count + 1 }, (_, n) => from + ((to - from) * n) / count)

/** The most that `of` is anywhere from one second to another. */
const most = (from: number, to: number, of: (sec: number) => number): number =>
  over(from, to).reduce((worst, sec) => Math.max(worst, of(sec)), 0)

describe('the way from one value to the next', () => {
  const EASED: readonly (readonly [Curve, (share: number) => number])[] = [
    ['ease-in', (share) => share ** 2],
    ['ease-out', (share) => 1 - (1 - share) ** 2],
    ['ease', (share) => (1 - Math.cos(Math.PI * share)) / 2],
  ]
  const way = (by: Curve, from: number, to: number, curve: Breakpoint['curve']): Breakpoint[] =>
    onCurves(
      [
        { timeSec: 2, value: from, curve, by },
        { timeSec: 6, value: to, curve },
      ],
      EDGE,
    )

  it.each(EASED)('bends in octaves where it is heard in them: %s', (by, eased) => {
    for (const [from, to] of [
      [300, 4800],
      [4800, 300],
    ]) {
      const at = heardIn(way(by, from, to, 'exponential'))
      expect(at(2)).toBe(from)
      expect(at(6)).toBe(to)
      const octaves = Math.log2(to / from)
      const off = (sec: number): number =>
        Math.abs(Math.log2(at(sec) / from) - octaves * eased((sec - 2) / 4)) / Math.abs(octaves)
      expect(most(2, 6, off)).toBeLessThan(WITHIN)
    }
  })

  it.each(EASED)('bends evenly where it is heard evenly: %s', (by, eased) => {
    const at = heardIn(way(by, -1, 1, 'linear'))
    expect([at(2), at(6)]).toEqual([-1, 1])
    const off = (sec: number): number => Math.abs((at(sec) + 1) / 2 - eased((sec - 2) / 4))
    expect(most(2, 6, off)).toBeLessThan(WITHIN)
  })

  it('takes no more points for that than it has to', () => {
    // With one straight way less neither can be drawn that near.
    expect(way('ease-in', 0, 1, 'linear')).toHaveLength(5)
    expect(way('ease-out', 0, 1, 'linear')).toHaveLength(5)
    expect(way('ease', 0, 1, 'linear')).toHaveLength(6)
    expect(way('straight', 0, 1, 'linear')).toHaveLength(2)
    // Nor does one that stays where it is take any.
    expect(way('ease', 0.5, 0.5, 'linear')).toHaveLength(2)
  })

  it('stands until the next one is there in time, where it goes in steps', () => {
    const points = onCurves(
      [
        { timeSec: 0, value: 1, curve: 'linear', by: 'steps' },
        { timeSec: 2, value: 3, curve: 'linear', by: 'steps' },
        { timeSec: 4, value: 2, curve: 'linear', by: 'steps' },
      ],
      EDGE,
    )
    const at = heardIn(points)
    expect(over(0, 2 - EDGE, 50).every((sec) => at(sec) === 1)).toBe(true)
    expect(over(2, 4 - EDGE, 50).every((sec) => at(sec) === 3)).toBe(true)
    // It is under way before its time, and there on it.
    expect(at(2 - EDGE / 2)).toBeCloseTo(2)
    expect(at(4)).toBe(2)
  })

  it('says of each way by itself how it goes', () => {
    const at = heardIn(
      onCurves(
        [
          { timeSec: 0, value: 0, curve: 'linear', by: 'ease-in' },
          { timeSec: 4, value: 1, curve: 'linear' },
          { timeSec: 8, value: 0, curve: 'linear', by: 'ease-out' },
          { timeSec: 12, value: 1, curve: 'linear' },
        ],
        EDGE,
      ),
    )
    expect(at(2)).toBeCloseTo(0.25, 1)
    expect(at(6)).toBeCloseTo(0.5)
    expect(at(10)).toBeCloseTo(0.75, 1)
  })

  it('goes on in time where two values are nearer than an edge is long', () => {
    const points = onCurves(
      [
        { timeSec: 1, value: 1, curve: 'linear', by: 'steps' },
        { timeSec: 1.002, value: 3, curve: 'linear', by: 'ease' },
        { timeSec: 1.003, value: 3, curve: 'linear' },
      ],
      EDGE,
    )
    const times = points.map(({ timeSec }) => timeSec)
    expect(times.every((sec, n) => n === 0 || sec > times[n - 1])).toBe(true)
    expect(heardIn(points)(1.002)).toBe(3)
  })
})

/** Rounds of `every` seconds, from `phase` in one on. */
const even = (every: number, toSec: number, phase = 0): Rounds => ({
  fromSec: 0,
  toSec,
  secondsAt: (round) => (round - phase) * every,
  roundAt: (sec) => phase + sec / every,
})

const share = (round: number): number => round - Math.floor(round)
/** What is drawn by chance, here so that it can be seen. */
const drawn = (round: number): number => [0.2, 0.9, 0.4, 1, 0, 0.7][((round % 6) + 6) % 6]
const CHANCE: Chance = { of: drawn, next: () => 0.3 }

const WAVES: Readonly<Record<Exclude<Wave, 'drift'>, (round: number) => number>> = {
  sine: (round) => (1 - Math.cos(2 * Math.PI * round)) / 2,
  triangle: (round) => 1 - Math.abs(1 - 2 * share(round)),
  up: share,
  down: (round) => 1 - share(round),
  square: (round) => (share(round) < 0.5 ? 0 : 1),
  random: (round) => drawn(Math.floor(round)),
}
/** The shares of a round at which each of them is somewhere else at once. */
const EDGES: Readonly<Record<keyof typeof WAVES, readonly number[]>> = {
  ...{ sine: [], triangle: [], up: [0], down: [0], square: [0, 0.5], random: [0] },
}

describe('a wave', () => {
  const NAMES = Object.keys(WAVES) as (keyof typeof WAVES)[]

  it.each(NAMES)('goes from its one end to the other and back: %s', (wave) => {
    for (const [every, phase] of [
      [1, 0],
      [0.5, 0.3],
      [1 / 30, 0],
    ]) {
      const rounds = even(every, every * 6.4, phase)
      const at = heardIn(waveOver(wave, rounds, CHANCE, EDGE))
      const isEdge = (sec: number): boolean =>
        EDGES[wave].some((edge) => {
          const next = Math.ceil(rounds.roundAt(sec) - edge - 1e-9) + edge
          const before = rounds.secondsAt(next) - sec
          return before < EDGE && before > 1e-9
        })
      const off = (sec: number): number =>
        // On an edge itself it is where that goes to, whatever its second was rounded to.
        isEdge(sec) ? 0 : Math.abs(at(sec) - WAVES[wave](rounds.roundAt(sec + 1e-10)))
      expect(most(0, rounds.toSec, off)).toBeLessThan(WITHIN)
    }
  })

  it('takes as few points for a round as that takes', () => {
    const inTen = (wave: Wave): number => waveOver(wave, even(1, 10), CHANCE, EDGE).length / 10
    expect(inTen('sine')).toBeLessThanOrEqual(10.1)
    expect(inTen('triangle')).toBeLessThanOrEqual(2.1)
    expect(inTen('up')).toBeLessThanOrEqual(2.1)
    expect(inTen('down')).toBeLessThanOrEqual(2.1)
    expect(inTen('square')).toBeLessThanOrEqual(4.1)
    expect(inTen('random')).toBeLessThanOrEqual(2.1)
    expect(inTen('drift')).toBeLessThanOrEqual(5.1)
    // Which is what they are counted with before they are drawn.
    for (const wave of [...NAMES, 'drift'] as const) {
      expect(Math.abs(pointsARound(wave) - inTen(wave)), wave).toBeLessThan(0.11)
    }
  })

  it('has its edges under way before their time, and is there on it', () => {
    const at = heardIn(waveOver('up', even(1, 3.5), CHANCE, EDGE))
    // It goes on up until it has to turn, which takes as long as any jump.
    expect(at(1 - EDGE)).toBeCloseTo(1 - EDGE)
    expect(at(1)).toBe(0)
    const square = heardIn(waveOver('square', even(1, 3.5), CHANCE, EDGE))
    expect([0, 0.495, 0.5, 0.995, 1, 1.495, 1.5].map(square)).toEqual([0, 0, 1, 1, 0, 0, 1])
    expect(square(0.5 - EDGE / 2)).toBeCloseTo(0.5)
  })

  it('begins where its phase is, and ends where it has come to', () => {
    const from = (wave: Wave, phase: number): number =>
      waveOver(wave, even(2, 3, phase), CHANCE, EDGE)[0].value
    expect(from('sine', 0)).toBe(0)
    expect(from('sine', 0.25)).toBeCloseTo(0.5)
    expect(from('sine', 0.5)).toBeCloseTo(1)
    expect(from('triangle', 0.25)).toBeCloseTo(0.5)
    expect(from('square', 0.5)).toBe(1)
    const points = waveOver('triangle', even(2, 2.5), CHANCE, EDGE)
    expect([points[0].timeSec, points[points.length - 1].timeSec]).toEqual([0, 2.5])
    expect(points[points.length - 1].value).toBeCloseTo(0.5)
  })

  it('stays with its rounds where the tempo changes under it', () => {
    // Over a bar and a half for each round, from 60 beats a minute to 180.
    const timeline = new Timeline([section({ bars: 8, tempo: [60, 180] })], false)
    const rounds: Rounds = {
      ...{ fromSec: 0, toSec: timeline.seconds },
      secondsAt: (round) => timeline.secondsAt(round * 6),
      roundAt: (sec) => timeline.beatAt(sec) / 6,
    }
    for (const wave of ['sine', 'triangle'] as const) {
      const at = heardIn(waveOver(wave, rounds, CHANCE, EDGE))
      const off = (sec: number): number => Math.abs(at(sec) - WAVES[wave](rounds.roundAt(sec)))
      expect(most(0, timeline.seconds, off)).toBeLessThan(WITHIN)
    }
  })

  it('stays with them where the middle of a way does not tell how it went there', () => {
    /** The most a wave is off by, and its points, where a round has so many beats of a piece. */
    const drawnOver = (timeline: Timeline, beats: number) => {
      const rounds: Rounds = {
        ...{ fromSec: 0, toSec: timeline.seconds },
        secondsAt: (round) => timeline.secondsAt(round * beats),
        roundAt: (sec) => timeline.beatAt(sec) / beats,
      }
      const points = waveOver('triangle', rounds, CHANCE, EDGE)
      const at = heardIn(points)
      const off = (sec: number): number => Math.abs(at(sec) - WAVES.triangle(rounds.roundAt(sec)))
      return { off: most(0, timeline.seconds, off), points: points.length }
    }
    // One way over four bars, of which the two in the middle are slow.
    const [quick, slow] = [section({ tempo: [180, 180] }), section({ bars: 2, tempo: [60, 60] })]
    const long = drawnOver(new Timeline([quick, slow, quick], false), 32)
    expect(long.off).toBeLessThan(WITHIN)
    expect(long.points).toBeLessThan(30)
    // One way for each beat, all of which somebody plays slower in their middle.
    const bend = Array.from({ length: 8 }, (_, beat) =>
      [0, 0.25, 0.25, 0.75, 0.75].map(
        (at, n) => [beat + at, n === 2 || n === 3 ? 0.86 : 1.3] as const,
      ),
    ).flat()
    const bent = drawnOver(new Timeline([section({ bars: 2 })], false, () => bend), 2)
    expect(bent.off).toBeLessThan(WITHIN)
  })

  it('drifts from one value to the next, and comes to where whatever is next begins', () => {
    const chance: Chance = { ...CHANCE, next: () => 1 }
    const at = heardIn(waveOver('drift', even(2, 12.6), chance, EDGE))
    // The last draw would leave a third of a round to come to the end, which would be sharp.
    for (const round of [0, 1, 2, 3, 4, 5]) expect(at(2 * round)).toBeCloseTo(drawn(round))
    expect(at(12.6)).toBe(1)
    // Half a cosine is the steepest in its middle: by 1.57 times what is straight. In half a round it is by twice as much.
    const steepest = (wave: (sec: number) => number, toSec: number): number =>
      most(0, toSec - 0.01, (sec) => Math.abs(wave(sec + 0.01) - wave(sec)) / 0.01)
    expect(steepest(at, 12.6)).toBeLessThan((1.7 * 2) / 2)
    const short = heardIn(waveOver('drift', even(2, 12.9), chance, EDGE))
    expect(steepest(short, 12.9)).toBeLessThan((1.7 * 2) / 2)
  })

  it('drifts once where it is given no longer than a round, and does not stand still', () => {
    const at = heardIn(waveOver('drift', even(8, 8), CHANCE, EDGE))
    expect([at(0), at(8)]).toEqual([0.2, 0.3])
    expect(at(4)).toBeCloseTo(0.25)
  })

  it('drifts on where nothing comes that it has to meet, and is cut short on its way', () => {
    const free: Chance = { of: drawn }
    /** Half a cosine from one draw to the next, of which so much is over. */
    const between = (round: number, gone: number): number =>
      drawn(round) + ((drawn(round + 1) - drawn(round)) * (1 - Math.cos(Math.PI * gone))) / 2
    // Two rounds and a half, a quarter of one, and the last of one, with the next draw too near to go to.
    const long = heardIn(waveOver('drift', even(2, 5), free, EDGE))
    for (const round of [0, 1, 2]) expect(long(2 * round)).toBeCloseTo(drawn(round))
    expect(long(5)).toBeCloseTo(between(2, 0.5), 1)
    const short = heardIn(waveOver('drift', even(8, 2), free, EDGE))
    expect(short(0)).toBe(drawn(0))
    expect(short(2)).toBeCloseTo(between(0, 0.25), 1)
    const late = heardIn(waveOver('drift', even(8, 0.5, 0.9), free, EDGE))
    expect(late(0)).toBe(drawn(0))
    expect(Math.abs(late(0.5) - drawn(0))).toBeGreaterThan(0.001)
  })

  it('goes somewhere and comes back where it has to end as it begins with no draw on the way', () => {
    const round: Chance = { of: drawn, next: drawn }
    for (const every of [8, 32]) {
      const at = heardIn(waveOver('drift', even(every, 8), round, EDGE))
      expect(at(0)).toBeCloseTo(drawn(0))
      expect(at(4)).toBeCloseTo(drawn(1))
      expect(at(8)).toBeCloseTo(drawn(0))
    }
  })

  it('has its error under a hundredth where it drifts, too', () => {
    const at = heardIn(waveOver('drift', even(1, 6), CHANCE, EDGE))
    const off = (sec: number): number => {
      const round = Math.min(5, Math.floor(sec))
      const [from, to] = [drawn(round), round === 5 ? 0.3 : drawn(round + 1)]
      return Math.abs(at(sec) - from - ((to - from) * (1 - Math.cos(Math.PI * (sec - round)))) / 2)
    }
    expect(most(0, 6, off)).toBeLessThan(WITHIN)
  })

  it('holds what it draws until the next draw', () => {
    const at = heardIn(waveOver('random', even(1, 5), CHANCE, EDGE))
    for (const round of [0, 1, 2, 3, 4]) {
      expect(at(round)).toBe(drawn(round))
      expect(at(round + 0.99)).toBe(drawn(round))
    }
  })
})

/** A section with nothing in it. */
const section = (more: Partial<Section>): Section => ({
  ...{ name: 'A', bars: 1, beatsPerBar: 4, pickup: 0, tempo: [120, 120] },
  ...{ chords: [], lines: new Map(), moves: [], ...more },
})

describe('what goes to and fro', () => {
  const still = (value: number, curve: Breakpoint['curve'] = 'exponential'): Breakpoint[] => [
    { timeSec: 0, value, curve },
    { timeSec: 8, value, curve },
  ]
  const goes = (from: number, to: number): Breakpoint[] => [
    { timeSec: 0, value: from, curve: 'exponential' },
    { timeSec: 8, value: to, curve: 'exponential' },
  ]
  const grown: Breakpoint[] = [{ timeSec: 0, value: 1 }]

  it('goes from the one to the other as its wave does, in what is heard', () => {
    const wave = waveOver('triangle', even(4, 8), CHANCE, EDGE)
    const hertz = heardIn(toAndFro(still(400), still(1600), wave, grown))
    expect([0, 1, 2, 3, 4].map(hertz).map(Math.round)).toEqual([400, 800, 1600, 800, 400])
    const pan = heardIn(toAndFro(still(-0.4, 'linear'), still(0.4, 'linear'), wave, grown))
    expect(pan(1)).toBeCloseTo(0)
    expect(pan(2)).toBeCloseTo(0.4)
  })

  it('reaches both its ends to the last bit', () => {
    // By sums alone the higher one would be passed by a bit: past what a control can go to, perhaps.
    expect(440 * (8000 / 440)).toBeGreaterThan(8000)
    const wave = waveOver('sine', even(2, 8), CHANCE, EDGE)
    const values = toAndFro(still(440), still(8000), wave, grown).map(({ value }) => value)
    expect(Math.min(...values)).toBe(440)
    expect(Math.max(...values)).toBe(8000)
  })

  it('opens while it wobbles where its ends go somewhere themselves', () => {
    const [low, high] = [goes(200, 900), goes(700, 7000)]
    // Once in as long as they take, and sixteen times.
    for (const every of [8, 0.5]) {
      for (const wave of ['triangle', 'sine'] as const) {
        const rounds = even(every, 8)
        const at = heardIn(toAndFro(low, high, waveOver(wave, rounds, CHANCE, EDGE), grown))
        const octaves = (sec: number): number => {
          const bottom = Math.log2(200) + (Math.log2(900 / 200) * sec) / 8
          const top = Math.log2(700) + (Math.log2(7000 / 700) * sec) / 8
          return bottom + (top - bottom) * WAVES[wave](rounds.roundAt(sec))
        }
        const widest = Math.log2(7000 / 900)
        const off = (sec: number): number => Math.abs(Math.log2(at(sec)) - octaves(sec)) / widest
        expect(most(0, 8, off)).toBeLessThan(WITHIN)
      }
    }
  })

  it('grows from the middle to its full width', () => {
    const grows: Breakpoint[] = [
      { timeSec: 0, value: 0 },
      { timeSec: 4, value: 1 },
    ]
    const rounds = even(1, 8)
    const at = heardIn(
      toAndFro(still(400), still(1600), waveOver('sine', rounds, CHANCE, EDGE), grows),
    )
    const off = (sec: number): number => {
      const width = 2 * Math.min(1, sec / 4)
      const exact = Math.log2(800) + width * (WAVES.sine(rounds.roundAt(sec)) - 0.5)
      return Math.abs(Math.log2(at(sec)) - exact) / 2
    }
    expect(at(0)).toBeCloseTo(800)
    expect(most(0, 8, off)).toBeLessThan(WITHIN)
  })

  it('grows while its two ends come together, and is off no further for that', () => {
    // All three go somewhere in one half of a round. In the middle of that it lies between where it begins and ends.
    const line = (from: number, to: number): Breakpoint[] => [
      { timeSec: 0, value: from, curve: 'linear' },
      { timeSec: 8, value: to, curve: 'linear' },
    ]
    const wave = waveOver('triangle', even(16, 8), CHANCE, EDGE)
    const at = heardIn(toAndFro(line(-1, 0), line(1, 0), wave, line(0, 1)))
    const off = (sec: number): number => {
      const gone = sec / 8
      return Math.abs(at(sec) - 2 * (1 - gone) * (gone - 0.5) * gone) / 2
    }
    expect(most(0, 8, off)).toBeLessThan(WITHIN)
  })

  it('is one still value where it has no width, and goes with its ends where they go together', () => {
    const wave = waveOver('sine', even(0.1, 8), CHANCE, EDGE)
    expect(toAndFro(still(440), still(440), wave, grown)).toEqual(still(440))
    expect(toAndFro(goes(200, 900), goes(200, 900), wave, grown)).toEqual(goes(200, 900))
  })
})
