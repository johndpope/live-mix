// When what a report says is heard. Each time has to lie where the thing it is
// of was put: a person who goes there and hears nothing wrong stops believing
// the rest.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { changePiece } from '../piece/change'
import { peaksOver } from '../piece/finish'
import { Timeline } from '../piece/timeline'
import {
  type Moment,
  type Problem,
  type ProblemCode,
  type Remark,
  type RemarkCode,
  type Report,
  reportEverywhere,
  reportSound,
  reportText,
} from '../report'
import {
  type Close,
  heardIn,
  type Spot,
  strikesOn,
  timeOf,
  whenSaid,
  withSections,
  worstOf,
} from '../report/moments'
import { FREE } from './groove-support'
import { click, recording, STRICT, take, tone } from './piece-support'
import { CLEAN_PIECES } from './report-pieces'
import { type Made, problemsIn, Reporter } from './report-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 60_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

/** A tone that goes on for as long as it is held. At its own note it is as high as `hz`. */
const hum = (id: string, hz: number, at: (sec: number) => number = () => 1) =>
  recording(
    id,
    {
      ...{ seconds: 8, note: 60 },
      takes: () => Promise.resolve([take(8, (sec) => tone(hz, 0.2)(sec) * at(sec))]),
    },
    { role: 'pad' },
  )
const grows = (sec: number): number => (sec < 4.8 ? 0.17 : 1)
const reporter = new Reporter(
  // A D of the second one lies at 208 Hz, beside the C of the first.
  ...[hum('soft', 200), hum('cover', 185), hum('plucked', 200, (sec) => Math.exp(-0.6 * sec))],
  // Of the last one little is left after a bar of the pieces below.
  ...[hum('high', 2000), hum('low', 70), hum('rumble', 40)],
  hum('fading', 200, (sec) => (sec < 2.4 ? 1 : 0.28)),
  // As the first one is, and yet another instrument.
  hum('other', 200),
  { ...hum('deep', 60), role: 'bass' },
  recording(
    'whistle',
    { seconds: 8, takes: () => Promise.resolve([take(8, tone(3000, 0.2))]) },
    { role: 'lead' },
  ),
  recording('hit', { seconds: 0.1, takes: () => Promise.resolve([take(0.1, click(0.9))]) }),
  // Soft for two bars of the pieces below and then as loud as the others, by itself and as a loop of three bars.
  hum('growing', 200, grows),
  recording(
    'round',
    {
      ...{
        seconds: 7.2,
        takes: () => Promise.resolve([take(7.2, (sec) => tone(200, 0.2)(sec) * grows(sec))]),
      },
      loop: { tempo: 100, beats: 12, seconds: 7.2, hits: false },
    },
    { role: 'pad' },
  ),
)

/** Bars of one line, each as `at` has it, counted from 1. */
const line = (bars: number, at: (bar: number) => string): string =>
  Array.from({ length: bars }, (_, n) => at(n + 1)).join(' | ')

const only = (reports: Report, code: ProblemCode): Problem => {
  const problem = reports.problems.find((each) => each.code === code)
  if (!problem) throw new Error(`no ${code} in: ${problemsIn(reports).join(', ')}`)
  return problem
}
const remarked = ({ remarks }: Report, code: RemarkCode): Remark => {
  const remark = remarks.find((each) => each.code === code)
  if (!remark) throw new Error(`no ${code} in: ${remarks.map((each) => each.code).join(', ')}`)
  return remark
}

/** The section and the bar that are played at a second, as the tempo of a piece that never changes it has them. */
function playedAt({ piece }: Report, seconds: number): Pick<Moment, 'section' | 'bar'> {
  const place = piece?.sections.find((each) => seconds >= each.startSec && seconds < each.endSec)
  if (!place) return {}
  const barSec = (place.endSec - place.startSec) / place.bars
  return {
    section: place.name,
    bar: place.bar + Math.floor((seconds - place.startSec) / barSec + 1e-3),
  }
}

/** The times of something that is said, once each of them was held against the bars of the piece. */
function timesOf(report: Report, { at = [] }: Pick<Problem, 'at'>): readonly Moment[] {
  for (const { seconds, lasts = 0, section, bar } of at) {
    expect(playedAt(report, seconds)).toEqual({ section, bar })
    expect(lasts).toBeGreaterThan(0)
    expect(seconds + lasts).toBeLessThanOrEqual(report.whole.seconds)
  }
  expect(new Set(at.map(({ bar }) => bar)).size).toBe(at.length)
  expect(at.length).toBeLessThanOrEqual(3)
  return at
}

const level = (part: string, to: number): JsonObject => ({ parts: { [part]: { level: to } } })
const moves = (section: string, to: JsonObject): JsonObject => ({
  sections: { [section]: { moves: to } },
})

/** What is said under a code of a piece, and each stretch it holds in, from one tenth of a second to another. */
async function heldIn(
  document: JsonObject,
  code: ProblemCode | RemarkCode,
): Promise<{ readonly report: Report; readonly said: string; readonly where: number[][] }> {
  const made = await reporter.of(document)
  const { report, claims } = await reportEverywhere(made.rendered, made.document, { sliceMs: 0 })
  const all = [...claims.problems, ...claims.remarks, ...claims.close]
  const found = all.find(({ its }) => its.code === code)
  if (!found) throw new Error(`no ${code} in: ${all.map(({ its }) => its.code).join(', ')}`)
  const where = found.where.map(({ startSec, endSec }) =>
    [startSec, endSec].map((sec) => Math.round(sec * 10)),
  )
  return { report, said: found.its.said, where }
}
/** A level that is somewhere else from one bar of four beats to the next. */
const steps = (...levels: readonly number[]): JsonValue =>
  levels.flatMap((each, bar) => [
    [bar * 4, each],
    [(bar + 1) * 4, each],
  ])
/** A level that goes from one point to the next: a beat and a level, and so on. */
const goes = (...points: readonly number[]): JsonValue =>
  Array.from({ length: points.length / 2 }, (_, n) => [points[2 * n], points[2 * n + 1]])

// --- A piece ------------------------------------------------------------------------

/** What is planted in a clean piece, as `report-planted.test.ts` does it, and in which sections it is heard. */
const PLANTED: readonly (readonly [
  piece: string,
  change: JsonObject,
  code: ProblemCode,
  sections: readonly string[],
])[] = [
  ['harbour', level('bass', -40), 'silent_part', ['A', 'B']],
  // B is like A, and has the moves of A as well.
  ['harbour', moves('A', { 'pad.level': -60 }), 'silent_part', ['A', 'B']],
  ['harbour', moves('A', { 'pad.level': -25 }), 'far_part', ['A', 'B']],
  ['harbour', moves('B', { 'bass.level': -24 }), 'hidden_part', ['B']],
  [
    'harbour',
    {
      parts: {
        pad: { effects: ['auto-filter', { device: 'gate', params: { threshold: 0, range: -80 } }] },
      },
    },
    ...(['silent_part', ['A', 'B']] as const),
  ],
  [
    'harbour',
    {
      sections: { C: { bars: 4, play: { keys: 'r:4 | r:4 | r:4 | r:4' } } },
      form: 'A C B',
    },
    ...(['empty_section', ['C']] as const),
  ],
  [
    'harbour',
    {
      parts: { pad: { level: 6 } },
      sections: { A: { play: { pad: { follow: 'chords', range: ['D1', 'D3'] } } } },
    },
    ...(['crowded_low_end', ['A', 'B']] as const),
  ],
  [
    'harbour',
    {
      ...{ parts: { pad: { group: 'high' } }, groups: { high: {} } },
      ...moves('A', { 'high.level': -60 }),
    },
    ...(['silent_part', ['A', 'B']] as const),
  ],
  [
    'harbour',
    {
      ...{ parts: { pad: { group: 'high' } }, groups: { high: {} } },
      ...moves('A', { 'high.level': -15, 'pad.level': -10 }),
    },
    ...(['far_part', ['A', 'B']] as const),
  ],
  [
    'station',
    { parts: { bass: { duck: { by: 'drums', down: 40, back: 4 } } } },
    ...(['silent_part', ['A', 'B']] as const),
  ],
  [
    'station',
    { parts: { air: { duck: { by: 'drums', down: 36, back: 2 } } } },
    ...(['far_part', ['A', 'B']] as const),
  ],
  ['station', level('stabs', 14), 'hidden_part', ['A', 'B']],
  ['waltz', level('harp', -12), 'hidden_part', ['A']],
  [
    'waltz',
    { parts: { harp: { group: 'high' } }, groups: { high: { level: -12.3 } } },
    ...(['hidden_part', ['A']] as const),
  ],
  [
    'waltz',
    { parts: { harp: { group: 'high' } }, groups: { high: { level: -40 } } },
    ...(['silent_part', ['A']] as const),
  ],
  [
    'arcade',
    { sections: { B: { like: 'A', moves: { 'arp.level': -20 } } }, form: 'A B' },
    ...(['hidden_part', ['B']] as const),
  ],
  ['arcade', moves('A', { 'arp.level': -14 }), 'hidden_part', ['A']],
  [
    'arcade',
    {
      ...level('arp', -4),
      ...{ sections: { B: { like: 'A', moves: { 'arp.level': -16 } } }, form: 'A B' },
    },
    ...(['hidden_part', ['B']] as const),
  ],
  ['glasshouse', level('rain', -14), 'hidden_part', ['A']],
  [
    'four',
    {
      parts: { kick: null, bass: null, chords: null, hats: null },
      sections: { A: { play: { kick: null, bass: null, chords: null, hats: null } } },
      mix: { loudness: -6, peak: -3 },
    },
    ...(['loudness_missed', ['A']] as const),
  ],
]

describe('a problem of a piece', () => {
  it.each(PLANTED)('has its times where it was put: in %s, %j', async (...planted) => {
    const [piece, change, code, sections] = planted
    const { report } = await reporter.changed(CLEAN_PIECES[piece], change)
    const problem = only(report, code)
    const at = timesOf(report, problem)
    expect(at.length).toBeGreaterThan(0)
    for (const { section } of at) expect(sections).toContain(section)
    // What is wrong with all of it is of no section.
    expect(problem.sections).toEqual(code === 'loudness_missed' ? undefined : sections)
  })
})

/**
 * A hum in A and in B, eight bars each, and another over it in some bars of
 * B, or of A where the bar has a minus before it. A bar lasts 2.4 seconds.
 */
const covered = (bars: readonly number[], more: JsonObject = {}): JsonObject => ({
  parts: { pad: { sound: 'soft', level: -4 }, cover: { sound: 'cover', level: 12 } },
  sections: {
    A: {
      bars: 8,
      play: {
        pad: line(8, () => 'C4:4'),
        cover: line(8, (bar) => (bars.includes(-bar) ? 'D4:4' : 'r:4')),
      },
    },
    B: {
      bars: 8,
      play: {
        pad: line(8, () => 'C4:4'),
        cover: line(8, (bar) => (bars.includes(bar) ? 'D4:4' : 'r:4')),
      },
    },
  },
  form: 'A B',
  ...more,
})

/**
 * One that plays only some notes of B, which may lie before that, and another
 * over it in the first two bars of B. A third one plays in all of the piece.
 */
const into = (notes: JsonValue, form = 'A B', level = -4): JsonObject => {
  const { A, B } = covered([1, 2]).sections as { A: JsonObject; B: JsonObject }
  const cover = (B.play as JsonObject).cover
  return {
    parts: {
      fill: { sound: 'soft', level },
      ...{ cover: { sound: 'cover', level: 12 }, high: 'high' },
    },
    sections: {
      A: { ...A, play: { high: line(8, () => 'C4:4') } },
      B: { ...B, pickup: 2, play: { cover, fill: { notes }, high: line(8, () => 'C4:4') } },
    },
    form,
  }
}
/** Notes that are over where B begins. */
const BEFORE: JsonValue = [
  [-2, 1, 'C4'],
  [-1, 1, 'C4'],
]

describe('a part that is covered for a while', () => {
  let made: Made
  beforeAll(async () => {
    made = await reporter.of(covered([3, 4]))
  })

  it('is a problem from two bars in a row on, with a time in those and in none beside them', () => {
    const { report } = made
    expect(problemsIn(report)).toEqual(['hidden_part pad'])
    const problem = only(report, 'hidden_part')
    const at = timesOf(report, problem)
    expect(at).toHaveLength(1)
    expect(at[0].section).toBe('B')
    expect([11, 12]).toContain(at[0].bar)
    expect(problem.sections).toEqual(['B'])
    expect(problem.said).toMatch(
      /^"pad" is covered in 2 bars of B: \d\.\d% of its loudness is left/,
    )
    expect(report.close).toEqual([])
  })

  it('is told as one stretch, from where its first bar begins to where its last one ends', async () => {
    const { report } = await reporter.of(covered([3, 4], { tempo: 120 }))
    expect(only(report, 'hidden_part').at).toEqual([
      { seconds: 20, lasts: 4, section: 'B', bar: 11 },
    ])
    const long = (await reporter.of(covered([2, 3, 4, 5, 6]))).report
    expect(only(long, 'hidden_part').at).toEqual([
      { seconds: 21.6, lasts: 12, section: 'B', bar: 10 },
    ])
  })

  it('has the clock and the bar of its worst time in the text', () => {
    expect(reportText(made.report)).toMatch(
      /1\. hidden_part: "pad" is covered in 2 bars of B: .* Hz, at 0:24 \(bar 11\)\n/,
    )
  })

  it('is heard again once the change that is named is made', async () => {
    const problem = only(made.report, 'hidden_part')
    // What was turned up goes back down first.
    expect(problem.try).toEqual(level('cover', expect.any(Number) as unknown as number))
    expect(problem).not.toHaveProperty('how')
    expect(problemsIn(await reporter.answered(made, problem))).toEqual([])
  })

  it('is answered in its section where what covers it moves over the whole piece', async () => {
    const planted = await reporter.changed(covered([3, 4]), {
      parts: { cover: { moves: { level: [-2, 2] } } },
    })
    expect(problemsIn(planted.report)).toEqual(['hidden_part pad'])
    const problem = only(planted.report, 'hidden_part')
    expect(problem.said).toContain('is covered in 2 bars of B')
    // B is the second half of the piece, and has the second half of that in its other bars.
    const down = expect.any(Number) as unknown as number
    const points = [
      [0, 0],
      [8, 0.5],
      [8, down],
      [16, down],
      [16, 1],
      [32, 2],
    ]
    expect(problem.try).toEqual(moves('B', { 'cover.level': points }))
    expect(problemsIn(await reporter.answered(planted, problem))).toEqual([])
    // The long way ends there, which nobody would see in the change alone.
    expect(problem.how).toBe(
      'In B that takes the place of what "cover.level" does over the whole piece',
    )
    expect(reportText(planted.report)).toContain(
      `   change: ${JSON.stringify(problem.try)}\n   In B`,
    )
  })

  it('is told what a move in its section takes the place of, where a level moves over the whole piece', async () => {
    const howOf = async (change: JsonObject): Promise<string | undefined> => {
      const { report } = await reporter.changed(covered([3, 4]), change)
      const problem = only(report, 'hidden_part')
      expect(problem.said).toMatch(/^"pad" is covered in \d bars of B: /)
      expect(problem).not.toHaveProperty('try')
      return problem.how
    }
    const how =
      'Make room for it there alone, with a move: "pad.level" goes up in those bars, or "cover.level" goes down. In a section it takes the place of what'
    const over = (level: JsonValue): JsonObject => ({ moves: { level } })
    // No points say what a wave does.
    const wave = over({ lfo: 'sine', every: 8, from: -1, to: 1 })
    expect(await howOf({ parts: { pad: wave, cover: wave } })).toBe(
      `${how} "pad.level" and "cover.level" do over the whole piece`,
    )
    // Nor what a long way does in a section that is played twice, on another stretch of it each time.
    const twice = {
      ...{ parts: { pad: over([-2, 2]) }, form: 'A B B' },
      ...moves('B', { 'cover.level': { values: [-1, 1], curve: 'ease' } }),
    }
    expect(await howOf(twice)).toBe(`${how} "pad.level" does over the whole piece`)
  })

  it('is no problem for one bar, and has that bar among what came near', async () => {
    const { report } = await reporter.of(covered([3]))
    expect(problemsIn(report)).toEqual([])
    expect(report.close).toHaveLength(1)
    const [close] = report.close ?? []
    expect(close).toMatchObject({ code: 'hidden_part', parts: ['pad', 'cover'] })
    expect(close.said).toMatch(
      /^"pad" is covered for one bar of B: \d\.\d% of its loudness is left/,
    )
    expect(timesOf(report, close).map(({ section, bar }) => [section, bar])).toEqual([['B', 11]])
  })

  it('is no problem in many bars that are not in a row', async () => {
    const { report } = await reporter.of(covered([1, 3, 5, 7]))
    expect(problemsIn(report)).toEqual([])
    expect(report.close?.map(({ code }) => code)).toEqual(['hidden_part'])
    expect(timesOf(report, report.close?.[0] ?? {})).toHaveLength(3)
  })

  it('is no problem in bars that are over in less than two seconds, and is one once they are not', async () => {
    // A bar lasts 0.8 seconds, and what covers it comes in during the first of them.
    const fast = { tempo: 300 }
    const { report } = await reporter.of(covered([3, 4], fast))
    expect(problemsIn(report)).toEqual([])
    expect(report.close?.[0].said).toMatch(
      /^"pad" is covered in 2 bars of B, each time for a moment: /,
    )
    expect(problemsIn((await reporter.of(covered([3, 4, 5, 6], fast))).report)).toEqual([
      'hidden_part pad',
    ])
  })

  it('is told of where least of it is left first', async () => {
    const { report } = await reporter.changed(
      covered([3, 4, 6, 7]),
      moves('B', { 'cover.level': steps(0, 0, 0, 0, 0, 6, 6, 6) }),
    )
    const at = timesOf(report, only(report, 'hidden_part'))
    expect(at).toHaveLength(2)
    expect([14, 15]).toContain(at[0].bar)
    expect([11, 12]).toContain(at[1].bar)
  })

  it('is a problem where one section ends and the next begins', async () => {
    const { report } = await reporter.of(covered([-8, 1]))
    const problem = only(report, 'hidden_part')
    expect(problem.said).toMatch(/^"pad" is covered in 1 bar of A and 1 bar of B: /)
    expect(
      timesOf(report, problem)
        .map(({ section, bar }) => [section, bar])
        .sort(),
    ).toEqual([
      ['A', 8],
      ['B', 9],
    ])
  })

  it('is one from the last bar to the first of a piece that goes round, and of no other', async () => {
    const ends = [-1, 8]
    const { report } = await reporter.of(covered(ends, { loop: true }))
    expect(only(report, 'hidden_part').said).toContain('covered in 1 bar of A and 1 bar of B')
    expect(problemsIn((await reporter.of(covered(ends))).report)).toEqual([])
    // Each end by itself is one bar, wherever it is.
    for (const one of [
      [-1, 7],
      [-4, 8],
    ]) {
      expect(problemsIn((await reporter.of(covered(one, { loop: true }))).report)).toEqual([])
    }
  })

  it('has every bar of it where one section goes round', async () => {
    // The last bar and the first are in a row, and so are two in the middle.
    const { said, where } = await heldIn(
      covered([], {
        sections: {
          A: {
            bars: 12,
            play: {
              pad: line(12, () => 'C4:4'),
              cover: line(12, (bar) => ([1, 6, 7, 12].includes(bar) ? 'D4:4' : 'r:4')),
            },
          },
        },
        ...{ form: 'A', loop: true },
      }),
      'hidden_part',
    )
    expect(said).toMatch(/^"pad" is covered in 4 bars of A: /)
    expect(where).toEqual([
      [0, 24],
      [120, 168],
      [264, 288],
    ])
  })

  it('has a bar by itself among what came near, also beside two in a row', async () => {
    const { report } = await reporter.of(covered([3, 4, 7]))
    expect(problemsIn(report)).toEqual(['hidden_part pad'])
    const problem = only(report, 'hidden_part')
    expect(problem.said).toMatch(/^"pad" is covered in 2 bars of B: /)
    expect(timesOf(report, problem)).toHaveLength(1)
    expect(report.close?.map(({ said }) => said)).toEqual([
      expect.stringMatching(/^"pad" is covered for one bar of B: /),
    ])
    expect(timesOf(report, report.close?.[0] ?? {}).map(({ bar }) => bar)).toEqual([15])
  })

  it('is told of with the whole sections it is covered in first', async () => {
    const { report } = await reporter.of(covered([-3, -4, 1, 2, 3, 4, 5, 6, 7, 8]))
    const problem = only(report, 'hidden_part')
    expect(problem.said).toMatch(/^"pad" is covered in B and 2 bars of A: /)
    expect(problem.sections).toEqual(['B', 'A'])
    expect(
      timesOf(report, problem)
        .map(({ section }) => section)
        .sort(),
    ).toEqual(['A', 'B'])
  })

  it('is told of once with a part that plays the same beside it', async () => {
    // Half as loud each, so that both together are as loud as the one was.
    const along = { play: { other: line(8, () => 'C4:4') } }
    const { report } = await reporter.changed(covered([3, 4]), {
      parts: { pad: { level: -10 }, other: { sound: 'soft', level: -10 } },
      sections: { A: along, B: along },
    })
    expect(problemsIn(report)).toEqual(['hidden_part pad'])
    expect(only(report, 'hidden_part').said).toMatch(
      /^"pad", with "other" along, is covered in 2 bars of B: /,
    )
  })

  /**
   * The same with a second hum that plays with the pad, which plays in some bars
   * of B alone. Each is half as loud, so that both are as loud as the one was.
   */
  const doubled = (
    bars: readonly number[],
    pad: readonly number[],
    more: JsonObject = {},
  ): JsonObject => {
    const other = line(8, () => 'C4:4')
    const its = line(8, (bar) => (pad.includes(bar) ? 'C4:4' : 'r:4'))
    const { document } = changePiece(covered(bars, more), {
      parts: { pad: { level: -10 }, other: { sound: 'soft', level: -10 } },
      sections: { A: { play: { other } }, B: { play: { pad: its, other } } },
    })
    return document
  }

  it('is told of by itself in the bars in which the one it goes along with rests', async () => {
    const made = await reporter.of(doubled([3, 4, 6, 7, 8], [1, 3, 4]))
    const { report } = made
    expect(problemsIn(report)).toEqual(['hidden_part pad', 'hidden_part other'])
    const [first, second] = report.problems
    expect(first.said).toMatch(/^"pad", with "other" along, is covered in 2 bars of B: /)
    expect(timesOf(report, first).map(({ bar }) => bar)).toEqual([11])
    // The pad does nothing in these, and what is left there is less than of the two of them.
    expect(second.said).toMatch(/^"other" is covered in 3 bars of B: /)
    expect(timesOf(report, second).map(({ bar }) => bar)).toEqual([14])
    expect(second.measured).toBeLessThan(first.measured ?? 0)
    expect(report.close).toEqual([])
    // Each change answers its own.
    const once = await reporter.changed(made.document, first.try ?? {})
    expect(problemsIn(once.report)).toEqual(['hidden_part other'])
    expect(problemsIn(await reporter.answered(once, once.report.problems[0]))).toEqual([])
    expect(problemsIn(await reporter.answered(made, second))).toEqual(['hidden_part pad'])
  })

  it('is told of by itself in the bars that are left of a section in which both are covered', async () => {
    const { report } = await reporter.of(doubled([1, 2, 3, 4, 5, 6, 7, 8], [3, 4]))
    expect(problemsIn(report)).toEqual(['hidden_part pad', 'hidden_part other'])
    const [first, second] = report.problems
    expect(first.said).toMatch(/^"pad", with "other" along, is covered in B: /)
    expect(second.said).toMatch(/^"other" is covered in 6 bars of B: /)
    expect(
      timesOf(report, second)
        .map(({ bar }) => bar)
        .sort((a = 0, b = 0) => a - b),
    ).toEqual([9, 13])
    expect(report.close).toEqual([])
  })

  it('is told of by itself where that is as long as it has to be, and the bars beside the others are not', async () => {
    for (const [bars, pad, more, told] of [
      // A third bar is one by itself, and so are two that are over in less than two seconds.
      [[3, 4, 5], [3, 4], {}, ['pad']],
      [[3, 4, 5, 6, 7], [3, 4, 5], { tempo: 300 }, ['pad']],
      [[3, 4, 5, 6, 7, 8], [3, 4, 5], { tempo: 300 }, ['pad', 'other']],
      // Both are covered in the same bars, whatever else they do.
      [[3, 4], [1, 3, 4, 6], {}, ['pad']],
      // It is told with the other one where that is told of, and not once more for its one bar.
      [[3, 4], [1, 3], {}, ['other']],
    ] as const) {
      const { report } = await reporter.of(doubled(bars, pad, more))
      expect([problemsIn(report), report.close], JSON.stringify([bars, pad, more])).toEqual([
        told.map((name) => `hidden_part ${name}`),
        [],
      ])
    }
  })

  it('has each bar by itself among what came near, of whichever of two that go along with each other', async () => {
    const closeOf = async (bars: readonly number[], pad: readonly number[]) => {
      const { report } = await reporter.of(doubled(bars, pad))
      const close = report.close ?? []
      return close.map((each) => [
        each.parts?.[0],
        each.said.replace(/^"\w+" is covered (.*): .*$/, '$1'),
        ...timesOf(report, each).map(({ bar }) => bar),
      ])
    }
    expect(await closeOf([3], [1, 3])).toEqual([['pad', 'for one bar of B', 11]])
    expect(await closeOf([3, 6], [1, 3])).toEqual([
      ['pad', 'for one bar of B', 11],
      ['other', 'for one bar of B', 14],
    ])
    expect(await closeOf([3, 6, 8], [1, 3, 6])).toEqual([
      ['pad', 'in 2 bars of B, each time for a moment', 11, 14],
      ['other', 'for one bar of B', 16],
    ])
  })

  it('is told of beside another that is covered in the same bars and does not go along with it', async () => {
    const both = (bars: readonly number[]): JsonObject => {
      const other = line(8, () => 'C#4:4')
      const { document } = changePiece(covered(bars), {
        parts: { other: { sound: 'soft', level: -4 } },
        sections: { A: { play: { other } }, B: { play: { other } } },
      })
      return document
    }
    const barsOf = (report: Report, all: readonly (Problem | Close)[]) =>
      all.map((each) => [each.parts?.[0], ...timesOf(report, each).map(({ bar }) => bar)])
    const { report } = await reporter.of(both([3, 4]))
    expect(barsOf(report, report.problems)).toEqual([
      ['pad', 11],
      ['other', 11],
    ])
    const { report: short } = await reporter.of(both([3]))
    expect(problemsIn(short)).toEqual([])
    expect(barsOf(short, short.close ?? [])).toEqual([
      ['pad', 11],
      ['other', 11],
    ])
  })

  /** The same with the pad written as notes of so many beats, on some sound. */
  const long = (sound: string, beats = 8, bars: readonly number[] = [3, 4]): JsonObject => {
    const notes = { notes: Array.from({ length: 32 / beats }, (_, n) => [n * beats, beats, 'C4']) }
    const document = covered(bars)
    const { A, B } = document.sections as { A: JsonObject; B: JsonObject }
    return {
      ...document,
      parts: { pad: { sound, level: -4 }, cover: { sound: 'cover', level: 12 } },
      sections: {
        A: { ...A, play: { ...(A.play as JsonObject), pad: notes } },
        B: { ...B, play: { ...(B.play as JsonObject), pad: notes } },
      },
    }
  }

  it('is one while a note goes on, also in a bar in which none is struck', async () => {
    const { report } = await reporter.of(long('soft'))
    expect(problemsIn(report)).toEqual(['hidden_part pad'])
    expect(only(report, 'hidden_part').said).toContain('is covered in 2 bars of B')
  })

  it('is one while it is held, however much softer it is there than where it is strongest', async () => {
    for (const [sound, play] of [
      ['growing', { hold: 'C4' }],
      ['round', '0-12'],
    ] as const) {
      const { report } = await reporter.of({
        parts: { pad: sound, cover: { sound: 'cover', level: 6 } },
        sections: { A: { bars: 3, play: { pad: play, cover: 'D4:4 | D4:4 | r:4' } } },
      })
      expect(only(report, 'hidden_part').said).toContain('is covered in 2 bars of A')
    }
  })

  it('is one where it is struck far softer than elsewhere', async () => {
    // Twelve dB apart: it goes on as nothing there, and is struck as something.
    const soft = line(8, (bar) => (bar === 3 || bar === 4 ? 'C4:4@25' : 'C4:4@100'))
    const { report } = await reporter.changed(covered([3, 4], { feel: STRICT }), {
      sections: { B: { play: { pad: soft } } },
    })
    expect(only(report, 'hidden_part').said).toContain('is covered in 2 bars of B')
  })

  it('is none where what it struck has died away by itself', async () => {
    const { report } = await reporter.of(long('plucked'))
    expect(problemsIn(report)).toEqual([])
    // Nor does that stand in the way of a change where it is one in the bars in which it is struck.
    const all = await reporter.of(long('plucked', 16, [1, 2, 3, 4, 5, 6, 7, 8]))
    const problem = only(all.report, 'hidden_part')
    expect(problem.try).toEqual(level('cover', expect.any(Number) as unknown as number))
    expect(problemsIn(await reporter.answered(all, problem))).toEqual([])
  })

  it('is answered with a change that leaves no two bars in a row covered', async () => {
    // Where A ends and B begins three notes lie over it, and one in the bars beside those.
    const over = (bars: number, at: (bar: number) => string): JsonObject => ({
      ...{ bars, play: { pad: line(bars, () => 'C4:4'), cover: line(bars, at) } },
    })
    const three = '[C#4 D4 D#4]:4'
    const made = await reporter.of(
      covered([], {
        sections: {
          A: over(8, (bar) => (bar === 8 ? three : bar === 7 ? 'D4:4' : 'r:4')),
          B: over(8, (bar) => (bar === 1 ? three : 'D4:4')),
        },
      }),
    )
    const problem = only(made.report, 'hidden_part')
    expect(problem.said).toMatch(/^"pad" is covered in B and 2 bars of A: /)
    expect(problemsIn(await reporter.answered(made, problem))).toEqual([])
  })

  it('is asked after where it sounds, and not in a section that it only plays up to', async () => {
    // Also where nothing comes before that section, and it lies before the first bar of all.
    for (const [form, seconds, bar] of [
      ['A B', 19.2, 9],
      ['B A', 1.2, 1],
    ] as const) {
      // It is over where B begins, and the other one begins there.
      const { report } = await reporter.of(into(BEFORE, form))
      expect([problemsIn(report), report.close], form).toEqual([[], []])
      // It is struck before B, and held under the other one for two bars of it.
      const held = only((await reporter.of(into([[-1, 9, 'C4']], form))).report, 'hidden_part')
      expect(held.said).toMatch(/^"fill" is covered in B: [1-6]\.\d% of its loudness is left/)
      expect(held.at).toEqual([{ seconds, lasts: 4.8, section: 'B', bar }])
      // So is a soft one after a strong one, as near to that as it is wherever B comes.
      const strong = [-2, 1.75, 'C4', 100]
      const soft = await reporter.of(into([strong, [-0.25, 8.25, 'C4', 25]], form, 0))
      expect(only(soft.report, 'hidden_part').at).toEqual(held.at)
    }
  })

  /** The same with one that lies over all of B, or some bars of it, with their levels. */
  const under = (
    cover: number,
    pad = 0,
    bars: readonly number[] = [1, 2, 3, 4, 5, 6, 7, 8],
  ): JsonObject =>
    covered(bars, {
      parts: { pad: { sound: 'soft', level: pad }, cover: { sound: 'cover', level: cover } },
    })
  /** That one leaves the hum enough, until the level of that is moved. */
  const beside = under(-6)
  /** The same with a second one over it, which plays along with the first. */
  const twice = (document: JsonObject, level: number): JsonObject =>
    changePiece(document, {
      parts: { second: { sound: 'cover', level } },
      sections: { B: { play: { second: line(8, () => 'D4:4') } } },
    }).document
  /** The hum in a group, for that to be moved in its place. */
  const CHOIR: JsonObject = { parts: { pad: { group: 'choir' } }, groups: { choir: {} } }
  const moved = async (move: JsonValue, document = beside): Promise<Made> =>
    reporter.changed(document, moves('B', { 'pad.level': move }))

  it('is one where its level was put down, however far, until it is as good as taken out', async () => {
    expect(problemsIn((await moved(0)).report)).toEqual([])
    for (const level of [-24, -34, -40]) {
      const { report } = await moved(steps(0, 0, level, level, 0))
      const problem = only(report, 'hidden_part')
      expect(problem.said, `${level} dB`).toMatch(/^"pad" is covered in 2 bars of B: /)
      expect(problem.at).toEqual([{ seconds: 24, lasts: 4.8, section: 'B', bar: 11 }])
      expect(only((await moved(level)).report, 'hidden_part').said).toMatch(
        /^"pad" is covered in B: /,
      )
    }
    for (const out of [steps(0, 0, -60, -60, 0), -60]) {
      const { report } = await moved(out)
      expect([problemsIn(report), report.close]).toEqual([[], []])
    }
  })

  it('is one where its level goes down after a bar line and comes up before one', async () => {
    for (const ends of [0.1, 0.25]) {
      const [down, up] = [8 + ends, 16 - ends]
      const ramps = [
        [8, 0],
        [down, -30],
        [up, -30],
        [16, 0],
      ]
      const { report } = await moved(ramps)
      expect(only(report, 'hidden_part').said).toContain('is covered in 2 bars of B')
    }
  })

  it('has the bars first in which it was put down furthest', async () => {
    const { report } = await moved(steps(0, -24, -24, 0, 0, -36, -36, 0))
    expect(only(report, 'hidden_part').said).toContain('is covered in 4 bars of B')
    expect(only(report, 'hidden_part').at?.map(({ bar }) => bar)).toEqual([14, 10])
  })

  it('is one while its level goes up and down', async () => {
    // Another covers it in four bars of B, wherever its own level is.
    for (const swell of [
      [-8, -4],
      [0, -6],
      [-12, 0],
      [0, -4, 0, -4, 0],
    ]) {
      const { report } = await moved(swell, covered([3, 4, 5, 6]))
      const problem = only(report, 'hidden_part')
      expect(problem.said, swell.join()).toMatch(/^"pad" is covered in 4 bars of B: /)
      expect(problem.at).toEqual([{ seconds: 24, lasts: 9.6, section: 'B', bar: 11 }])
    }
    // And so it does where nothing but that level is the reason.
    const { report } = await moved([
      [8, 0],
      [8, -20],
      [24, -14],
      [24, 0],
    ])
    expect(only(report, 'hidden_part').said).toContain('is covered in 4 bars of B')
  })

  it('is none while it comes in or dies away, and has those bars among what came near', async () => {
    for (const [fade, first] of [
      [[-40, 0], 9],
      [[0, -40], 13],
      // It waits before it comes in.
      [
        [
          [8, -45],
          [24, 0],
        ],
        9,
      ],
      // Seventeen dB in two bars.
      [
        [
          [0, -28],
          [8, -11],
          [32, -11],
        ],
        9,
      ],
    ] as const) {
      const { report } = await moved(fade as unknown as JsonValue)
      expect(problemsIn(report), JSON.stringify(fade)).toEqual([])
      expect(report.close?.map(({ code }) => code)).toEqual(['hidden_part'])
      const [close] = report.close ?? []
      expect(close.said).toMatch(
        /^"pad" is covered in \d bars of B while it comes in or dies away there: /,
      )
      expect(close.at).toHaveLength(1)
      expect(close.at?.[0].bar).toBeLessThanOrEqual(first)
    }
    // Where another covers it the way it comes in is not the reason.
    const { report } = await moved([-20, 0], covered([5, 6]))
    expect(only(report, 'hidden_part').said).toContain('is covered in 2 bars of B')
  })

  it('has those bars by themselves for each of two parts that come in together, where one of them plays on alone', async () => {
    const both = changePiece(doubled([1, 2, 3, 4, 5, 6, 7, 8], [1, 2]), {
      parts: { pad: { level: -6 }, other: { level: -6 }, cover: { level: -9 } },
    })
    const { report } = await reporter.changed(
      both.document,
      moves('B', { 'pad.level': [-40, 0], 'other.level': [-40, 0] }),
    )
    expect(problemsIn(report)).toEqual([])
    const close = report.close ?? []
    expect(close.map(({ said }) => said.replace(/ there: .*$/, ''))).toEqual([
      '"pad" is covered in B while it comes in or dies away',
      expect.stringMatching(
        /^"other" is covered in [234] bars of B while it comes in or dies away$/,
      ),
    ])
    expect(close.map((each) => timesOf(report, each).map(({ bar }) => bar))).toEqual([[9], [11]])
  })

  /** Holds that nothing is said of a piece but that it is covered while it comes in or dies away. */
  const expectPassed = (report: Report, why: string): void => {
    expect([problemsIn(report), report.close?.map(({ code }) => code)], why).toEqual([
      [],
      ['hidden_part'],
    ])
    expect(report.close?.[0].said, why).toMatch(
      /^"pad" is covered in \d+ bars? of .* while it comes in or dies away there: /,
    )
  }

  it('is none where it dies away from a level at which it is heard or comes in to one, however soon', async () => {
    // It is heard at its level, and no more where that is five dB lower.
    const tight = under(3)
    expect(problemsIn((await moved(0, tight)).report)).toEqual([])
    expect(problemsIn((await moved(-5, tight)).report)).toEqual(['hidden_part pad'])
    for (const [document, fade] of [
      // Sixty dB in the last two bars, and in the first two.
      [tight, goes(0, 0, 24, 0, 32, -60)],
      [tight, goes(0, -60, 8, 0, 32, 0)],
      // From within the bar before those on, and up to within the one after them.
      [tight, goes(0, 0, 23, 0, 32, -60)],
      [tight, goes(0, -60, 9, 0, 32, 0)],
      // It gets there before the last of those bars is over, and is put down for all of the next one.
      [tight, goes(0, -60, 23.5, 0, 23.5, -60, 28, -60, 28, 0, 32, 0)],
      // In one bar, beside three in which it is gone.
      [beside, goes(0, 0, 16, 0, 20, -40, 32, -40)],
      [beside, goes(0, -40, 12, -40, 16, 0, 32, 0)],
      // It falls back by twelve dB on the way, from where it is not heard yet.
      [beside, goes(0, -40, 16, -16, 16, -28, 32, 0)],
    ] as const) {
      expectPassed((await moved(fade, document)).report, JSON.stringify(fade))
    }
  })

  it('is none where it is its group that comes in, or its level does so over many bars of one section', async () => {
    const choir = await reporter.changed(beside, {
      ...CHOIR,
      ...moves('B', { 'choir.level': [-40, 0] }),
    })
    expectPassed(choir.report, 'by its group')
    // A dB and a half in each bar.
    const slow = await reporter.of({
      ...beside,
      sections: {
        A: {
          bars: 16,
          play: { pad: line(16, () => 'C4:4'), cover: line(16, () => 'D4:4') },
          moves: { 'pad.level': [-24, 0] },
        },
      },
      form: 'A',
    })
    expectPassed(slow.report, 'over sixteen bars')
  })

  it('is none while it comes in over all of a section, however much longer that is than the one in which it is loudest', async () => {
    const all = [1, 2, 3, 4, 5, 6, 7, 8].flatMap((bar) => [bar, -bar])
    const { document } = changePiece(
      { ...under(-6, 0, all), form: 'C A B' },
      { sections: { C: { bars: 2, play: { pad: line(2, () => 'C4:4') } } } },
    )
    const written = {
      A: { moves: { 'pad.level': goes(0, -60, 32, -30) } },
      B: { moves: { 'pad.level': goes(0, -30, 32, 0) } },
    }
    const { report } = await reporter.changed(document, { sections: written })
    expect(problemsIn(report)).toEqual([])
    expect(report.close?.map(({ said }) => said)).toEqual([
      expect.stringMatching(
        /^"pad" is covered in A and \d bars of B while it comes in or dies away there: /,
      ),
    ])
  })

  it('is one where it comes in to a level at which it is not heard either', async () => {
    const { report } = await moved([-48, -20])
    expect(only(report, 'hidden_part').said).toMatch(/^"pad" is covered in B: /)
  })

  /** Levels that come in to one at which it is heard, and to one at which it is not, and the same the other way round. */
  const [HEARD_IN, NOT_IN] = [
    [-40, 0],
    [-40, -16],
  ]
  const [HEARD_OUT, NOT_OUT] = [HEARD_IN, NOT_IN].map((way) => [...way].reverse())
  /** Holds that it is told of in one of two sections alone, with their levels, and answered in that one. */
  const expectToldIn = async (told: 'A' | 'B', A: JsonValue, B: JsonValue): Promise<void> => {
    const both = [1, 2, 3, 4, 5, 6, 7, 8].flatMap((bar) => [bar, -bar])
    // It goes round, so that the first one comes after the second as well.
    const made = await reporter.changed(
      { ...under(-6, 0, both), loop: true },
      { sections: { A: { moves: { 'pad.level': A } }, B: { moves: { 'pad.level': B } } } },
    )
    const why = JSON.stringify([A, B])
    const problem = only(made.report, 'hidden_part')
    expect(problem.said, why).toMatch(new RegExp(`^"pad" is covered in ${told}: `))
    // It is heard in the other one, which is left as it is.
    expect(Object.keys(problem.try?.sections as JsonObject), why).toEqual([told])
    expectPassed(await reporter.answered(made, problem), why)
  }

  it('is asked after on each way by itself, where it comes in or dies away in one section after another', async () => {
    await expectToldIn('B', HEARD_IN, NOT_IN)
    await expectToldIn('A', NOT_IN, HEARD_IN)
    await expectToldIn('B', HEARD_OUT, NOT_OUT)
    await expectToldIn('A', NOT_OUT, HEARD_OUT)
  })

  it('is none while it comes in after a section in which it is covered, or dies away before one, where its level goes back between them', async () => {
    await expectToldIn('A', -20, HEARD_IN)
    await expectToldIn('B', HEARD_OUT, -20)
  })

  it('is one where it stays down for two bars before it comes in, or once it has died away', async () => {
    for (const [stays, first] of [
      [goes(0, -24, 16, -24, 24, 0, 32, 0), 9],
      [goes(0, 0, 8, 0, 16, -24, 32, -24), 12],
    ] as const) {
      const problem = only((await moved(stays)).report, 'hidden_part')
      expect(problem.said).toMatch(/^"pad" is covered in 5 bars of B: /)
      expect(problem.at?.map(({ bar }) => bar)).toEqual([first])
    }
  })

  it('is one where its level jumps, which is no part of the way on which it comes in or dies away', async () => {
    for (const [cover, jump, bars, first] of [
      // In the middle of a bar, and it stays down for three more.
      [-6, goes(0, 0, 18, 0, 18, -40, 32, -40), 3, 14],
      // It comes in over one bar, and is put down for three where that is over.
      [-6, goes(0, -40, 4, 0, 4, -40, 16, -40, 16, 0, 32, 0), 3, 10],
      // To where it is not heard any more, and it dies away from there.
      [4, goes(0, 0, 16, 0, 16, -5, 32, -45), 4, 13],
      // It waits, comes in to where it is not heard, and jumps from there to where it is.
      [3, goes(0, -45, 8, -45, 12, -8, 12, 2, 32, 2), 3, 9],
      // It comes in to where it is not heard, is put down, and is back up to where it is within a beat.
      [3, goes(0, -45, 24, -8, 24, -30, 24.75, 2, 32, 2), 6, 9],
      // It falls in each of four bars, and is back up at once in the next one.
      [
        4,
        goes(0, 0, 8, 0, 12, -14, 12, 0, 16, -14, 16, 0, 20, -14, 20, 0, 24, -14, 24, 0, 32, 0),
        4,
        11,
      ],
    ] as const) {
      const problem = only((await moved(jump, under(cover))).report, 'hidden_part')
      expect(problem.said).toMatch(new RegExp(`^"pad" is covered in ${bars} bars of B: `))
      expect(problem.at?.map(({ bar }) => bar)).toEqual([first])
    }
  })

  it('is none on both sides of where a piece goes round, once it has died away', async () => {
    const all = [1, 2, 3, 4, 5, 6, 7, 8]
    // It is gone in the last two bars and in the first two, and is there again at once after them.
    const piece = (loop: boolean): JsonObject => ({
      ...under(-6, 0, [...all, ...all.map((bar) => -bar)]),
      loop,
    })
    const levels = {
      sections: {
        A: { moves: { 'pad.level': goes(0, -40, 8, -40, 8, 0, 32, 0) } },
        B: { moves: { 'pad.level': goes(0, 0, 20, 0, 24, -40, 32, -40) } },
      },
    }
    expectPassed((await reporter.changed(piece(true), levels)).report, 'round')
    // Where it does not go round it begins with these two.
    const once = only((await reporter.changed(piece(false), levels)).report, 'hidden_part')
    expect(once.said).toMatch(/^"pad" is covered in 2 bars of A: /)
  })

  it('is none where it dies away over the end of a piece that goes round, or comes in over it', async () => {
    const tight = under(3)
    for (const [document, fade] of [
      // It is heard at the end of the sixth bar, and from the third on.
      [beside, goes(0, -16, 8, -60, 8, 0, 24, 0, 32, -16)],
      [beside, goes(0, -20, 8, 0, 24, 0, 24, -60, 32, -20)],
      // It begins to die away at the end of the last bar, or has come in within the first one.
      [tight, goes(0, -6.7, 8, -60, 8, 0, 31.25, 0, 32, -6.7)],
      [tight, goes(0, -6.7, 1, 0, 24, 0, 24, -60, 32, -6.7)],
    ] as const) {
      const why = JSON.stringify(fade)
      const made = (loop: boolean): Promise<Made> => moved(fade, { ...document, form: 'B', loop })
      expectPassed((await made(true)).report, why)
      // Where it does not go round it begins, or ends, with a level at which it is not heard.
      expect(problemsIn((await made(false)).report), why).toEqual(['hidden_part pad'])
    }
  })

  it('is said once of the bars in which it dies away, also where little is left in all of the section', async () => {
    // Over all of B what is left is a little more than has to be.
    const { report } = await moved(goes(0, 0, 24, 0, 32, -40), under(7))
    expectPassed(report, 'hardly enough')
  })

  /** The change that is named for a part that is covered, once it was made and nothing more is said of it. */
  const answer = async (made: Made): Promise<JsonObject> => {
    const problem = only(made.report, 'hidden_part')
    const report = await reporter.answered(made, problem)
    expect([problemsIn(report), report.close], JSON.stringify(problem.try)).toEqual([[], []])
    return problem.try ?? {}
  }
  /** A level that is somewhere else in the third bar and in the fourth than in the others, of eight. */
  const inTwo = (level: number): JsonValue =>
    [0, 0, level, level, 0, 0].map((each, n) => [[0, 8, 8, 16, 16, 32][n], each])
  const some = expect.any(Number) as unknown as number
  /** What a change makes of its level in B. */
  const levelIn = (change: JsonObject): JsonValue =>
    (change as { sections: { B: { moves: JsonObject } } }).sections.B.moves['pad.level']

  it('is answered in the bars in which it is covered, and stays as it is in the others', async () => {
    expect(await answer(await moved(inTwo(-24)))).toEqual(moves('B', { 'pad.level': inTwo(some) }))
    // What was turned up over it goes back down.
    const louder = await reporter.changed(beside, {
      parts: { pad: { level: -4 }, cover: { level: -2 } },
      ...moves('B', { 'cover.level': inTwo(12) }),
    })
    expect(await answer(louder)).toEqual(moves('B', { 'cover.level': inTwo(some) }))
    // Nothing moved it before: it is too soft in all of the piece, and that is heard in two bars.
    const soft = await reporter.of(
      covered([3, 4], {
        parts: { pad: { sound: 'soft', level: -14 }, cover: { sound: 'cover', level: 0 } },
      }),
    )
    expect(await answer(soft)).toEqual(moves('B', { 'pad.level': inTwo(some) }))
  })

  it('is answered in those bars with as much as in all of a section that is covered like them', async () => {
    const whole = levelIn(await answer(await moved(-24)))
    expect(levelIn(await answer(await moved(inTwo(-24))))).toEqual(inTwo(whole as number))
  })

  it('is answered in those bars with as much where it dies away over them as where it stays', async () => {
    /** What is named for its level in B where that goes so, and is under the other in the last four bars. */
    const namedFor = async (move: JsonValue): Promise<JsonValue> => {
      const { report } = await moved(move, under(0, 0, [5, 6, 7, 8]))
      return levelIn(only(report, 'hidden_part').try ?? {})
    }
    const [, , [, to]] = (await namedFor(-16)) as number[][]
    expect(to).toBeGreaterThan(-16)
    const away = goes(0, -16, 16, -16, 32, -56)
    expect(await namedFor(away)).toEqual(goes(0, -16, 16, -16, 16, to, 32, -56))
  })

  it('is answered up to where its level gets by itself, and does not fall back on the way', async () => {
    /** The level that is named for B, in place of one that is under the other in so many bars of it. */
    const heldAt = async (move: JsonValue, bars = 3): Promise<readonly (readonly number[])[]> => {
      const made = await moved(move)
      expect(only(made.report, 'hidden_part').said).toContain(`is covered in ${bars} bars of B`)
      return levelIn(await answer(made)) as number[][]
    }
    // Three dB a beat, up from the third bar to the fourth and down from the fifth to the sixth.
    const up = await heldAt([
      [0, -24],
      [8, -24],
      [16, 0],
      [32, 0],
    ])
    const [[, from]] = up
    expect(from).toBeGreaterThan(-24)
    expect(up).toEqual([
      [0, from],
      [expect.closeTo(8 + (from + 24) / 3, 1), from],
      [16, 0],
      [32, 0],
    ])
    const down = await heldAt([
      [0, 0],
      [16, 0],
      [24, -24],
      [32, -24],
    ])
    const [, to] = down[down.length - 1]
    expect(to).toBeGreaterThan(-24)
    expect(down).toEqual([
      [0, 0],
      [16, 0],
      [expect.closeTo(16 - to / 3, 1), to],
      [32, to],
    ])
    // It gets there within the last bar that is meant, and goes on from there as it was written.
    const within = await heldAt([
      [0, -24],
      [8, -24],
      [12, -10],
      [13, 0],
      [32, 0],
    ])
    const [[, least]] = within
    expect(least).toBeGreaterThan(-24)
    expect(least).toBeLessThan(-10)
    expect(within).toEqual([
      [0, least],
      [expect.closeTo(8 + (least + 24) / 3.5, 1), least],
      [12, -10],
      [13, 0],
      [32, 0],
    ])
    // It falls back a little where those bars end, and goes on from there.
    const back = await heldAt(goes(0, -24, 8, -24, 12, -16, 12, -19, 13, 0, 32, 0))
    const [[, high]] = back
    expect(high).toBeGreaterThan(-16)
    const there = expect.closeTo(12 + (high + 19) / 19, 1) as number
    expect(back).toEqual(goes(0, high, there, high, 13, 0, 32, 0))
    // It is over that for a moment between the two bars, and stays as it was written there.
    const over = await heldAt(
      [
        [0, 0],
        [8, 0],
        [8, -24],
        [11, -24],
        [12, -6],
        [13, -24],
        [16, -24],
        [16, 0],
        [32, 0],
      ],
      2,
    )
    const [, , [, level]] = over
    expect(level).toBeGreaterThan(-24)
    expect(level).toBeLessThan(-6)
    const after = (level + 24) / 18
    expect(over).toEqual([
      [0, 0],
      [8, 0],
      [8, level],
      [expect.closeTo(11 + after, 1), level],
      [12, -6],
      [expect.closeTo(13 - after, 1), level],
      [16, level],
      [16, 0],
      [32, 0],
    ])
  })

  it('is answered in the bars that are meant alone where its level is on its way and does not get there', async () => {
    const made = await moved([-20, -10], under(0, 0, [3, 4]))
    const named = levelIn(await answer(made)) as number[][]
    const [, , [, level]] = named
    expect(level).toBeGreaterThan(-10)
    expect(named).toEqual(goes(0, -20, 8, -17.5, 8, level, 16, level, 16, -15, 32, -10))
  })

  it('is answered with a lower level of what covers it where a move cannot turn it up any further', async () => {
    // A move turns it up by twelve dB at the most, and by itself it lies twice as far down.
    const low = await reporter.of(under(3, -24, [3, 4]))
    expect(await answer(low)).toEqual({
      ...level('cover', some),
      ...moves('B', { 'pad.level': inTwo(12) }),
    })
    // Its group takes ten of those, and a second one lies over it that stays as it is.
    const choir = await reporter.changed(twice(under(7), 5), {
      ...CHOIR,
      ...moves('B', { 'choir.level': -10 }),
    })
    const { parts, ...change } = await answer(choir)
    expect(Object.values(parts as JsonObject)).toEqual([{ level: some }])
    expect(change).toEqual(moves('B', { 'pad.level': 12 }))
  })

  /** Holds that a level that was written for B is brought up to another one in some of its bars, and that this answers what is said of it. */
  const expectBroughtUp = async (
    document: JsonObject,
    written: JsonValue,
    named: (to: number) => JsonValue,
  ): Promise<void> => {
    const why = JSON.stringify(written)
    const made = await moved(written, document)
    const problem = only(made.report, 'hidden_part')
    expect(problem.try, why).toEqual(moves('B', { 'pad.level': named(some) }))
    // That is one level, and the only one of them that was not written.
    const levels = (levelIn(problem.try ?? {}) as number[][]).map(([, level]) => level)
    const brought = new Set(levels.filter((level) => level > -50 && ![0, -16].includes(level)))
    expect(brought.size, why).toBe(1)
    expect(Math.max(...brought), why).toBeGreaterThan(-16)
    expectPassed(await reporter.answered(made, problem), why)
  }

  it('is answered and goes on coming in or dying away, up to a higher level', async () => {
    const louder = under(0)
    const nearly = (level: number): number => expect.closeTo(level, 0) as number
    for (const [document, written, named] of [
      [louder, goes(0, -16, 24, -16, 32, -56), (to: number) => goes(0, to, 24, to, 32, -56)],
      [louder, goes(0, -56, 8, -16, 32, -16), (to: number) => goes(0, -56, 8, to, 32, to)],
      // It does nothing else in all of the section, which is played two times.
      [{ ...louder, form: 'A B B' }, [-16, -56], (to: number) => goes(0, to, 32, -56)],
      // It waits before it comes in, is put down for a bar, and dies away in the last ones. That is played two times.
      [
        { ...louder, form: 'A B B' },
        goes(0, -56, 8, -56, 16, -16, 20, -16, 20, -24, 24, -24, 24, -16, 32, -56),
        (to: number) => goes(0, -56, 8, -56, 16, to, 24, to, 32, -56),
      ],
      // It dies away within a bar, and comes in again over the next two.
      [
        louder,
        goes(0, -16, 8, -16, 12, -56, 20, -10, 32, -10),
        (to: number) => goes(0, to, 8, to, 12, -56, 20, to, 32, to),
      ],
      // The same where it is all the way down after a bar line: there the two of them meet.
      [
        louder,
        goes(0, -16, 8, -16, 12.5, -56, 20, -10, 32, -10),
        (to: number) =>
          goes(0, to, 8, to, 12, nearly(-51.4), 12, nearly(-51.4), 12.5, -56, 20, to, 32, to),
      ],
    ] as const) {
      await expectBroughtUp(document, written as JsonValue, named)
    }
  })

  it('is answered and goes on coming in or dying away, up to a higher level, where it is gone for a bar', async () => {
    const louder = under(0)
    for (const [document, written, named] of [
      // It is gone within a bar and back at once, or is put down to wait for one.
      [
        louder,
        goes(0, -16, 16, -16, 20, -56, 20, -16, 32, -16),
        (to: number) => goes(0, to, 16, to, 20, -56, 20, to, 32, to),
      ],
      [
        louder,
        goes(0, -16, 8, -16, 8, -56, 12, -56, 16, -16, 32, -16),
        (to: number) => goes(0, to, 8, to, 8, -56, 12, -56, 16, to, 32, to),
      ],
      // It plays nothing in the section that comes between, where its level is as high as before.
      [
        changePiece(louder, {
          sections: { C: { bars: 2, play: { cover: line(2, () => 'D4:4') } } },
          form: 'A B C B',
        }).document,
        goes(0, -16, 16, -16, 32, -56),
        (to: number) => goes(0, to, 16, to, 32, -56),
      ],
    ] as const) {
      await expectBroughtUp(document, written, named)
    }
  })

  it('is answered and goes on coming in or dying away, up to a higher level, each time it is played and where a bar has another length', async () => {
    const louder = under(0)
    for (const document of [
      // It is played two times and its bars do not begin on a tenth of a second, or a hand bends the beat, or the tempo changes there.
      { ...louder, form: 'A B B', tempo: 90 },
      { ...louder, form: 'A B B', performing: true },
      changePiece(louder, { sections: { B: { tempo: [100, 70] } } }).document,
    ]) {
      const named = (to: number): JsonValue => goes(0, to, 24, to, 32, -56)
      await expectBroughtUp(document, goes(0, -16, 24, -16, 32, -56), named)
    }
  })

  it('is answered where its level is as high as it gets only right where a section begins and ends, wherever in a tenth of a second that is', async () => {
    for (const [tempo, form, own, high, down, up, isMore] of [
      [137, 'A B', -8, -8, 2, 26, false],
      [110, 'A B', -12, -4, 2, 26, false],
      // A move is not enough there, and the rest is put on the part itself.
      [112, 'A B', -12, -4, 2, 26, true],
      [122, 'A B B', -12, -4, 4, 28, true],
    ] as const) {
      const document = { ...under(0, own), tempo, form }
      const made = await moved(goes(0, high, down, -56, up, -56, 32, high), document)
      const problem = only(made.report, 'hidden_part')
      const why = `${form} at ${tempo}`
      expect(problem.try, why).toEqual({
        ...(isMore ? level('pad', some) : {}),
        ...moves('B', { 'pad.level': goes(0, some, down, -56, up, -56, 32, some) }),
      })
      expect(problemsIn(await reporter.answered(made, problem)), why).toEqual([])
    }
  })

  it('is answered by the same level however loud it was up to where it begins to come in', async () => {
    // At that tempo the end of A lies in the first tenth of a second of B.
    const named = async (inA: number): Promise<JsonObject | undefined> => {
      const written = changePiece(under(0, 0, [1, 2]), moves('A', { 'pad.level': inA })).document
      const made = await moved(goes(0, -56, 8, -16, 32, -16), { ...written, tempo: 109 })
      const problem = only(made.report, 'hidden_part')
      expect(problemsIn(await reporter.answered(made, problem)), `${inA} dB in A`).toEqual([])
      return problem.try
    }
    expect(await named(-6)).toEqual(await named(-10))
  })

  /**
   * The hum by itself in C, and under the other in A and in B. It has a level
   * of its own in each of them, which goes on from the one into the next.
   */
  const onInto = (
    [A, B]: readonly [A: JsonValue, B: JsonValue],
    form: string,
    more: JsonObject = {},
  ): Promise<Made> => {
    const both = [1, 2, 3, 4, 5, 6, 7, 8].flatMap((bar) => [bar, -bar])
    return reporter.changed(
      { ...under(0, 0, both), form },
      {
        ...more,
        sections: {
          A: { moves: { 'pad.level': A } },
          B: { moves: { 'pad.level': B } },
          C: { bars: 8, play: { pad: line(8, () => 'C4:4') } },
        },
      },
    )
  }
  /** What is written for its level in A and in B. */
  const inBoth = (A: JsonValue, B: JsonValue): JsonObject => ({
    sections: { A: { moves: { 'pad.level': A } }, B: { moves: { 'pad.level': B } } },
  })

  /** Holds that a level that goes on from A into B, or from B into A, is brought up as one and that this answers what is said of it. */
  const expectOneWay = async (form: string, A: JsonValue, B: JsonValue): Promise<void> => {
    const why = `${form} ${JSON.stringify([A, B])}`
    const made = await onInto([A, B], form, { loop: form.startsWith('A') })
    const problem = only(made.report, 'hidden_part')
    const { sections } = problem.try as { sections: Record<'A' | 'B', { moves: JsonObject }> }
    const levelsOf = (move: JsonValue): number[] =>
      Array.isArray(move) ? (move as number[][]).map(([, level]) => level) : [move as number]
    const [was, is] = [
      [A, B],
      [sections.A.moves['pad.level'], sections.B.moves['pad.level']],
    ].map((moves) => moves.flatMap(levelsOf))
    const [low, high, to] = [Math.min(...was), Math.max(...was), Math.max(...is)]
    expect(to, why).toBeGreaterThan(high)
    // The lowest level stays, the highest goes up to another one, and what lies between goes along.
    const up = (level: number): number =>
      expect.closeTo(low + ((level - low) * (to - low)) / (high - low), 0) as number
    const upIn = (move: JsonValue): JsonValue =>
      Array.isArray(move)
        ? (move as number[][]).map(([beat, level]) => [beat, up(level)])
        : up(move as number)
    expect(problem.try, why).toEqual(inBoth(upIn(A), upIn(B)))
    // All of one of the two can be among those bars, and is named by itself then.
    const report = await reporter.answered(made, problem)
    expect([problemsIn(report), report.close?.map(({ code }) => code)], why).toEqual([
      [],
      ['hidden_part'],
    ])
  }

  it('is answered and goes on so from one section into the next', async () => {
    for (const [A, B] of [
      // It dies away from the one into the other, or comes in so.
      [goes(0, -16, 16, -16, 32, -36), goes(0, -36, 16, -56, 32, -56)],
      [goes(0, -56, 16, -56, 32, -36), goes(0, -36, 16, -16, 32, -16)],
      // It is gone in all of the next one, or waits in all of the one before.
      [goes(0, -16, 16, -16, 32, -56), -56],
      [-56, goes(0, -56, 16, -16, 32, -16)],
      // In neither of them it goes far enough by itself.
      [goes(0, -16, 8, -16, 32, -30), goes(0, -30, 16, -44, 32, -44)],
    ] as const) {
      await expectOneWay('C A B', A, B)
    }
  })

  it('is answered and goes on so from one section into the next each time, and over the end of a piece that goes round', async () => {
    const [first, then] = [goes(0, -16, 16, -16, 32, -36), goes(0, -36, 16, -56, 32, -56)]
    // It is back at once where the first of the two comes again.
    await expectOneWay('C A B A B', first, then)
    // From the last section into the first.
    await expectOneWay('A C B', then, first)
    // That is one and the same section, and it is halfway down where the piece ends. The bars between are no part of that way, and most of them are softer than where it begins.
    const written = goes(0, -28, 4, -48, 8, -48, 8, -14, 20, -14, 20, -8, 24, -8, 32, -28)
    const round = await moved(written, { ...under(0, -8), form: 'B', loop: true })
    const problem = only(round.report, 'hidden_part')
    const named = levelIn(problem.try ?? {}) as number[][]
    const to = Math.max(...named.map(([, level]) => level))
    expect(to).toBeGreaterThan(-8)
    const half = expect.closeTo((to - 48) / 2, 0) as number
    expect(named).toEqual(goes(0, half, 4, -48, 8, -48, 8, to, 24, to, 32, half))
    expectPassed(await reporter.answered(round, problem), 'round')
  })

  it('is answered and goes on so in the section in which it is covered, where the rest of that way lies beside it and is heard', async () => {
    for (const [form, written, named] of [
      // It begins to die away there and goes on in the next one, or begins to come in in the one before.
      [
        'B A',
        inBoth(goes(0, -16, 16, -32, 32, -32), goes(0, -8, 16, -8, 32, -16)),
        goes(0, some, 16, some, 32, -16),
      ],
      [
        'A B',
        inBoth(goes(0, -32, 16, -32, 32, -16), goes(0, -16, 16, -8, 32, -8)),
        goes(0, -16, 16, some, 32, some),
      ],
    ] as const) {
      const made = await reporter.changed({ ...under(0, -8), form }, written)
      const problem = only(made.report, 'hidden_part')
      expect(problem.try, form).toEqual(moves('B', { 'pad.level': named }))
      expect(problemsIn(await reporter.answered(made, problem)), form).toEqual([])
    }
  })

  it('is answered where it comes in or dies away, and stays as far down as it is in the bars beside that', async () => {
    const away = goes(0, 0, 16, 0, 32, -40)
    const into = (level: number): JsonValue => goes(0, -40, 16, -40, 24, level, 32, level)
    const out = (level: number): JsonValue => goes(0, level, 8, level, 16, -40, 32, -40)
    for (const [form, loop, A, B, named] of [
      // It has died away in the section before, in which nothing covers it, and is gone for four bars yet.
      ['A B', false, away, into(-16), into(some)],
      // The same over the end of a piece that goes round.
      ['B A', true, away, into(-16), into(some)],
      // It is gone in the last bars of the one, and comes in again in the next one.
      ['B A', false, goes(0, -40, 16, 0, 32, 0), out(-16), out(some)],
    ] as const) {
      const made = await reporter.changed({ ...under(0), form, loop }, inBoth(A, B))
      const problem = only(made.report, 'hidden_part')
      expect(problem.try, form).toEqual(moves('B', { 'pad.level': named }))
      expectPassed(await reporter.answered(made, problem), form)
    }
  })

  it('is answered and goes on so over a bar in which it rests, or up to one', async () => {
    for (const [rests, written, named] of [
      [6, goes(0, 0, 8, 0, 32, -40), goes(0, some, 8, some, 32, -40)],
      // What comes after that bar is as soft as where it has died away, and stands by itself.
      [
        7,
        goes(0, 0, 8, 0, 24, -20, 32, -20),
        goes(0, some, 8, some, 24, -20, 28, -20, 28, some, 32, some),
      ],
    ] as const) {
      const { document } = changePiece(
        { ...under(0, -8), form: 'B' },
        { sections: { B: { play: { pad: line(8, (bar) => (bar === rests ? 'r:4' : 'C4:4')) } } } },
      )
      const made = await moved(written, document)
      const problem = only(made.report, 'hidden_part')
      expect(problem.try, `bar ${rests}`).toEqual(moves('B', { 'pad.level': named }))
      expectPassed(await reporter.answered(made, problem), `bar ${rests}`)
    }
  })

  it('is answered so that it is heard where a section begins that it dies away in, where that is played once more by itself', async () => {
    const away = [goes(0, -16, 16, -16, 32, -36), goes(0, -36, 16, -56, 32, -56)] as const
    const made = await onInto(away, 'C A B B')
    const problem = only(made.report, 'hidden_part')
    expect(problem.try).toEqual(
      inBoth(goes(0, some, 16, some, 32, some), goes(0, some, 16, -56, 32, -56)),
    )
    // In A it is on its way into the first of the two still, and is brought up at its end as well.
    const { sections } = problem.try as { sections: { A: { moves: JsonObject } } }
    const [, , [, end]] = sections.A.moves['pad.level'] as number[][]
    expect(end).toBeGreaterThan(-36)
    expect(problemsIn(await reporter.answered(made, problem))).toEqual([])
  })

  it('is answered and goes on so in each of two sections by itself, where all of that way leaves too little of it', async () => {
    for (const [away, loop, named] of [
      // It begins to die away two bars before the end of A, and is twelve dB down where B begins.
      [
        [goes(0, 0, 24, 0, 32, -12), goes(0, -12, 24, -48, 32, -48)],
        false,
        inBoth(some, goes(0, some, 24, -48, 32, -48)),
      ],
      // In A by itself it goes far enough as well. It is over where A ends, also in a piece that goes round.
      [
        [goes(0, -12, 8, -12, 8, 0, 24, 0, 32, -20), goes(0, -8, 16, -40, 32, -40)],
        true,
        inBoth(goes(0, some, 24, some, 32, -20), goes(0, some, 16, -40, 32, -40)),
      ],
    ] as const) {
      const made = await onInto(away, 'C A B', { ...level('cover', 9), loop })
      const problem = only(made.report, 'hidden_part')
      expect(problem.try).toEqual({ ...level('cover', some), ...named })
      expect(problemsIn(await reporter.answered(made, problem))).toEqual([])
    }
  })

  it('is answered by no more than it takes where all of a section is meant and it is heard in some of its bars', async () => {
    const louder = moves('B', { 'cover.level': goes(0, 6, 20, 6, 20, -6, 32, -6) })
    const made = await reporter.changed(under(0, -12), louder)
    expect(only(made.report, 'hidden_part').said).toMatch(/^"pad" is covered in B: /)
    // Its own level does it, since it gets louder in those bars as well.
    expect(await answer(made)).toEqual(moves('B', { 'pad.level': some }))
  })

  it('is answered with enough over all of a section where it was next to nothing there before', async () => {
    // It is covered where B is played a second time, and in all of B it is asked after only once it is louder.
    const away = [goes(0, 0, 16, 0, 32, -20), goes(0, -20, 16, -40, 32, -40)] as const
    const made = await onInto(away, 'C A B B', level('cover', 6))
    const problem = only(made.report, 'hidden_part')
    expect(problem.said).toMatch(/^"pad" is covered in 8 bars of B: /)
    expect(problemsIn(await reporter.answered(made, problem))).toEqual([])
  })

  it('is answered with as much whether or not it was next to nothing there beside where it is loudest', async () => {
    // Over all of B, in which it dies away, less of it is left than in the bars before that.
    const named = async (beside: number): Promise<JsonObject> => {
      const written = inBoth(beside, goes(0, -36, 16, -36, 32, -56))
      const made = await reporter.changed(under(0), written)
      const problem = only(made.report, 'hidden_part')
      expect(problemsIn(await reporter.answered(made, problem))).toEqual([])
      return problem.try ?? {}
    }
    const next = await named(0)
    expect(next).toEqual(moves('B', { 'pad.level': goes(0, some, 16, some, 32, -56) }))
    // Beside eight dB less in A it is more than that in B.
    expect(await named(-8)).toEqual(next)
  })

  it('is answered with enough over all of each of two sections that it is covered in, however far it dies away from the one into the other', async () => {
    for (const [its, A, B] of [
      // More than a move turns it up by, and the rest of that is put on the part.
      [-16, goes(0, 0, 16, 0, 32, -8), goes(0, -8, 16, -40, 32, -40)],
      [-24, goes(0, 0, 16, 0, 32, -8), goes(0, -8, 16, -40, 32, -40)],
      // It is next to nothing in the second one, beside the first as loud as that gets.
      [-10, goes(0, 0, 16, 0, 32, -4), goes(0, -4, 8, -36, 32, -36)],
    ] as const) {
      const made = await onInto([A, B], 'C A B', level('pad', its))
      const problem = only(made.report, 'hidden_part')
      expect(problem.said).toMatch(/^"pad" is covered in A and B: /)
      // Some bars of the second one are passed over then, and not all of it.
      expectPassed(await reporter.answered(made, problem), `${its} dB`)
    }
  })

  it('is answered by its own level where its group comes in or dies away at one of the times it is played', async () => {
    const choir = await reporter.changed({ ...under(0, -14), form: 'B B' }, CHOIR)
    for (const [group, why] of [
      [goes(0, -40, 16, 0, 64, 0), 'comes in the first time'],
      [goes(0, 0, 48, 0, 64, -40), 'dies away the second time'],
    ] as const) {
      const made = await reporter.changed(choir.document, {
        groups: { choir: { moves: { level: group } } },
      })
      const problem = only(made.report, 'hidden_part')
      expect(problem.try, why).toEqual(level('pad', some))
      // It is as loud as one that nothing moves has to be, and not so loud that it is heard where the group is gone.
      const [[, to]] = Object.entries(problem.try?.parts as Record<string, { level: number }>)
      expect(to.level, why).toBeLessThan(0)
      expectPassed(await reporter.answered(made, problem), why)
    }
  })

  it('is answered by a level that is enough each time it is played, also where its group only comes in at one of them', async () => {
    // The second time it goes down by twelve dB over those four bars, which is no dying away: it has to be heard in them to the end.
    const choir = await reporter.changed({ ...under(0, -14), form: 'B B' }, CHOIR)
    const made = await reporter.changed(choir.document, {
      groups: { choir: { moves: { level: goes(0, -40, 16, 0, 32, 0, 48, -12, 48, 0, 64, 0) } } },
    })
    const report = await reporter.answered(made, only(made.report, 'hidden_part'))
    expect(problemsIn(report)).toEqual([])
  })

  it('is answered by its own level where its group is gone at one of the times it is played, or for some bars of it', async () => {
    const choir = await reporter.changed({ ...under(0, -14), form: 'B B' }, CHOIR)
    for (const [group, why] of [
      [goes(0, -60, 32, -60, 32, 0, 64, 0), 'is there the second time'],
      [goes(0, -60, 32, -60, 40, 0, 64, 0), 'comes in the second time'],
      [goes(0, 0, 44, 0, 60, -40, 64, -40), 'dies away and is gone the second time'],
      [goes(0, 0, 32, 0, 32, -60, 48, -60, 48, 0, 64, 0), 'waits for four bars the second time'],
    ] as const) {
      const made = await reporter.changed(choir.document, {
        groups: { choir: { moves: { level: group } } },
      })
      const problem = only(made.report, 'hidden_part')
      expect(problem.try, why).toEqual(level('pad', some))
      const [[, to]] = Object.entries(problem.try?.parts as Record<string, { level: number }>)
      expect(to.level, why).toBeLessThan(0)
      expect(problemsIn(await reporter.answered(made, problem)), why).toEqual([])
    }
  })

  it('is answered by a level that is enough at both of the times it is played, whichever of them it was gone at', async () => {
    // The second time another one lies over it as well.
    const piece = changePiece(twice({ ...under(8), form: 'B B' }, 4), {
      parts: { second: { moves: { level: goes(0, -60, 32, -60, 32, 0, 64, 0) } } },
    }).document
    const named = async (first: number, then: number): Promise<JsonObject> => {
      const level = goes(0, first, 32, first, 32, then, 64, then)
      return answer(await reporter.changed(piece, { parts: { pad: { moves: { level } } } }))
    }
    const goneFirst = await named(-40, 0)
    expect(goneFirst).toEqual({ ...level('cover', some), ...moves('B', { 'pad.level': some }) })
    expect(await named(0, -40)).toEqual(goneFirst)
  })

  it('is answered by its own level with what its group turns it down by on top of that', async () => {
    const named = async (its: number, more: JsonObject): Promise<number> => {
      const made = await reporter.changed({ ...under(0, its), form: 'B' }, more)
      const { parts } = (await answer(made)) as { parts: { pad: { level: number } } }
      return parts.pad.level
    }
    const group = { ...CHOIR, groups: { choir: { level: -9 } } }
    expect(await named(0, group)).toBe((await named(-9, {})) + 9)
  })

  it('is answered by its own level, as high as a change can write it, where what covers it goes by a wave', async () => {
    const wave = moves('B', { 'cover.level': { lfo: 'sine', every: 8, from: -1, to: 1 } })
    // It plays in no other section: that is the level of the part, the same however far down it was.
    const alone = async (its: number): Promise<JsonObject> =>
      answer(await reporter.changed({ ...under(0, its), form: 'B' }, wave))
    const named = await alone(-18)
    expect(named).toEqual(level('pad', some))
    expect(named).toEqual(await alone(-10))
    // A move turns it up by twelve dB at the most, and what is missing then is put on the part.
    const low = await reporter.changed(under(0, -26), wave)
    expect(await answer(low)).toEqual({ ...level('pad', some), ...moves('B', { 'pad.level': 12 }) })
  })

  it('is answered by all of the part, turned up with what moves it, where no level in the place of that does it', async () => {
    const wave = { lfo: 'sine', every: 8, from: -6, to: 6 }
    const both = [1, 2, 3, 4, 5, 6, 7, 8].flatMap((bar) => [bar, -bar])
    for (const [document, its, named] of [
      [under(0, -28), { 'pad.level': wave }, level('pad', some)],
      [under(0, -28), { 'pad.level': wave, 'cover.level': wave }, level('pad', some)],
      // In A it is on a way over the whole piece, which nothing takes the place of.
      [
        changePiece(under(0, -28, both), { parts: { pad: { moves: { level: [0, 1] } } } }).document,
        { 'pad.level': wave },
        level('pad', some),
      ],
    ] as const) {
      const made = await reporter.changed(document, moves('B', its))
      expect(await answer(made)).toEqual(named)
      expect(only(made.report, 'hidden_part').how).toBeUndefined()
    }
    const together = { parts: { pad: { level: some }, cover: { level: some } } }
    for (const [document, its, named] of [
      // It goes higher at times than a level that is named.
      [twice(under(12), 12), goes(0, 0, 16, 12, 32, 0), together],
      // It dies away and comes in again, by points or by a deep and slow wave, and is covered between.
      [twice(under(11, -1), 10), goes(0, 11, 16, -10, 32, 11), together],
      [twice(under(6, -20), 6), { lfo: 'sine', every: 16, from: -12, to: 12 }, level('pad', some)],
    ] as const) {
      const high = await moved(its, document)
      const problem = only(high.report, 'hidden_part')
      expect([problem.try, problem.how]).toEqual([named, undefined])
      // What stays near to the limit after that is no problem.
      expect(problemsIn(await reporter.answered(high, problem))).toEqual([])
    }
  })

  it('is answered so in the bars in which it is covered, and beside those in which it is heard', async () => {
    for (const [document, written, named] of [
      // It is covered in the last four bars, and dies away in two of them.
      [
        under(0, 0, [5, 6, 7, 8]),
        goes(0, -16, 24, -16, 32, -56),
        (to: number) => goes(0, -16, 16, -16, 16, to, 24, to, 32, -56),
      ],
      // It dies away from where it is heard, and is brought up in the bars before that.
      [
        under(0),
        goes(0, -16, 16, -16, 16, 0, 24, 0, 32, -56),
        (to: number) => goes(0, to, 16, to, 16, 0, 24, 0, 32, -56),
      ],
      // The same where all of the section is meant, those bars among it.
      [
        under(0),
        goes(0, -16, 24, -16, 24, 0, 32, -56),
        (to: number) => goes(0, to, 24, to, 24, 0, 32, -56),
      ],
    ] as const) {
      await expectBroughtUp(document, written, named)
    }
  })

  it('is answered on each of two such ways by itself, where its level goes back between them', async () => {
    for (const [document, written, named] of [
      // It comes in two times, and is heard at the end of the first one, or of the second.
      [
        beside,
        goes(0, -56, 16, 0, 16, -56, 32, -16),
        (to: number) => goes(0, -56, 16, 0, 16, -56, 32, to),
      ],
      [
        beside,
        goes(0, -56, 16, -16, 16, -56, 32, 0),
        (to: number) => goes(0, -56, 16, to, 16, -56, 32, 0),
      ],
      // It is put down to come in, and back up once it has died away.
      [
        under(0),
        goes(0, -16, 16, -16, 16, -56, 32, -16),
        (to: number) => goes(0, to, 16, to, 16, -56, 32, to),
      ],
      [
        under(0),
        goes(0, -16, 16, -56, 16, -16, 32, -16),
        (to: number) => goes(0, to, 16, -56, 16, to, 32, to),
      ],
    ] as const) {
      await expectBroughtUp(document, written, named)
    }
  })

  it('is answered up to where it dies away by itself, where it stays down in the section after that', async () => {
    const both = [1, 2, 3, 4, 5, 6, 7, 8].flatMap((bar) => [bar, -bar])
    const made = await reporter.changed(under(-6, 0, both), {
      sections: {
        A: { moves: { 'pad.level': goes(0, 0, 16, 0, 32, -24) } },
        B: { moves: { 'pad.level': goes(0, -24, 8, -24, 8, 0, 32, 0) } },
      },
    })
    const change = await answer(made)
    const [[, to]] = levelIn(change) as number[][]
    expect(to).toBeGreaterThan(-24)
    expect(change).toEqual({
      sections: {
        // A dB and a half a beat, from the fifth bar on. It is heard there, and stays as it was written.
        A: {
          moves: {
            'pad.level': [
              [0, 0],
              [16, 0],
              [expect.closeTo(16 - to / 1.5, 1), to],
              [32, to],
            ],
          },
        },
        B: { moves: { 'pad.level': goes(0, to, 8, to, 8, 0, 32, 0) } },
      },
    })
  })

  it('is answered with one level where it is its group that dies away', async () => {
    for (const [cover, group, its] of [
      [0, goes(0, -10, 24, -10, 32, -50), {}],
      // Over all of the section. It is not covered for being that far down on the whole.
      [6, [0, -56], level('cover', some)],
    ] as const) {
      const choir = await reporter.changed(under(cover), {
        ...CHOIR,
        ...moves('B', { 'choir.level': group as JsonValue }),
      })
      const problem = only(choir.report, 'hidden_part')
      expect(problem.try).toEqual({ ...its, ...moves('B', { 'pad.level': some }) })
      expectPassed(await reporter.answered(choir, problem), `by its group, ${cover}`)
    }
  })

  it('is answered with one level where it has to be heard after that, or where nothing else leaves enough', async () => {
    // It is put down over two bars, and is a third as loud there as before.
    const lower = await moved(goes(0, -14, 8, -14, 16, -30, 32, -30), under(0))
    expect(await answer(lower)).toEqual(moves('B', { 'pad.level': some }))
    // It drops further down once it has died away, and is as loud there as in the other bars after that.
    const drops = await moved(goes(0, 0, 16, 0, 24, -16, 24, -32, 32, -32), under(0, -14))
    expect(await answer(drops)).toEqual(moves('B', { 'pad.level': some }))
    // Or it is so where one section ends and the next begins.
    for (const [A, B] of [
      [goes(0, -14, 16, -14, 32, -30), -30],
      [-30, goes(0, -30, 16, -14, 32, -14)],
    ] as const) {
      expect(await answer(await onInto([A, B], 'C A B'))).toEqual(inBoth(some, some))
    }
    // It begins to die away in a bar in which nothing covers it, and that one stays as it is.
    const begun = await moved(goes(0, -16, 12, -16, 32, -56), under(0, 0, [5, 6, 7, 8]))
    expect(await answer(begun)).toEqual(
      moves('B', { 'pad.level': goes(0, -16, 12, -16, 16, -24, 16, some, 32, some) }),
    )
    // It dies away over all of B under two, one of which stays as it is.
    const { parts, ...change } = await answer(await moved([0, -60], twice(under(9), 9)))
    expect(Object.values(parts as JsonObject)).toEqual([{ level: 0 }])
    expect(change).toEqual(moves('B', { 'pad.level': 6 }))
    // On its way it would have a fifth more than the least, which does for some bars and not for all of B.
    const little = await answer(await moved([-40, 0], twice(under(6), 4)))
    expect(little).toEqual({ ...level('cover', some), ...moves('B', { 'pad.level': some }) })
  })

  it('is answered with so much to spare in all of a section that it could be two dB softer, however it comes and goes', async () => {
    for (const level of [-24, [-60, 0], [0, -40]]) {
      const made = await moved(level, under(0))
      const { try: change = {} } = only(made.report, 'hidden_part')
      const { document } = await reporter.changed(made.document, change)
      const { report } = await reporter.changed(document, { parts: { pad: { level: -2 } } })
      expect(problemsIn(report), JSON.stringify(level)).toEqual([])
    }
  })

  it('is answered where it is covered, and not in a section that is like that one', async () => {
    const { A, B } = beside.sections as { A: JsonObject; B: JsonObject }
    // It is as far down there, and nothing covers it.
    const alone = { play: { cover: null } }
    const alike = await reporter.of({
      ...beside,
      sections: {
        ...{ B: { ...B, moves: { 'pad.level': inTwo(-24) } }, C: A },
        A: { like: 'B', ...alone },
        // One that says itself what the level does has nothing of it, and one that is not played is not heard.
        ...{ D: { like: 'B', ...alone, moves: { 'pad.level': 0 } }, E: { like: 'B', ...alone } },
        F: { like: 'E' },
      },
      form: 'C B A D F',
    })
    expect(only(alike.report, 'hidden_part').sections).toEqual(['B'])
    expect(await answer(alike)).toEqual({
      sections: {
        B: { moves: { 'pad.level': inTwo(some) } },
        A: { moves: { 'pad.level': inTwo(-24) } },
        F: { moves: { 'pad.level': inTwo(-24) } },
      },
    })
  })

  it('is answered by levels that leave a little more than enough, where none leave more', async () => {
    // Three lie over it, and two of them stay as they are.
    const { A, B } = covered([3, 4]).sections as { A: JsonObject; B: JsonObject }
    const { pad, cover } = B.play as JsonObject
    const made = await reporter.of({
      parts: {
        pad: { sound: 'soft', level: 0 },
        cover: { sound: 'cover', level: 12 },
        ...{ second: { sound: 'cover', level: 12 }, third: { sound: 'cover', level: 9 } },
      },
      sections: { A, B: { ...B, play: { pad, cover, second: cover, third: cover } } },
      form: 'A B',
    })
    expect(only(made.report, 'hidden_part').said).toContain('is covered in 2 bars of B')
    const { parts, ...change } = await answer(made)
    expect(Object.keys(parts as JsonObject)).toHaveLength(1)
    // It goes up itself as far as a part is turned up for that.
    expect(change).toEqual(moves('B', { 'pad.level': inTwo(6) }))
  })

  it('is answered in words where its level cannot be moved in those bars alone', async () => {
    const words =
      'No level in those bars alone makes room for it: move one of them an octave away, or let "pad" rest while "cover" plays'
    // A move turns it up as far as one goes, in every bar of the piece.
    const most = await reporter.of(
      covered([3, 4], {
        parts: { pad: { sound: 'soft', level: -30 }, cover: { sound: 'cover', level: -4 } },
      }),
    )
    const up = await reporter.changed(most.document, {
      sections: { A: { moves: { 'pad.level': 12 } }, B: { moves: { 'pad.level': 12 } } },
    })
    // It is covered in two bars of each three, more often than a move has values for.
    const often = await reporter.of({
      tempo: 240,
      parts: { pad: { sound: 'soft', level: -4 }, cover: { sound: 'cover', level: 12 } },
      sections: {
        A: {
          bars: 54,
          play: {
            pad: line(54, () => 'C4:4'),
            cover: line(54, (bar) => (bar % 3 === 0 ? 'r:4' : 'D4:4')),
          },
        },
      },
    })
    // It goes by a wave of its own, and all of it turned up would be louder beside those bars too.
    const wave = await reporter.changed(
      under(0, -28, [3, 4]),
      moves('B', { 'pad.level': { lfo: 'sine', every: 8, from: -6, to: 6 } }),
    )
    for (const { report } of [up, often, wave]) {
      const { said, how, try: change } = only(report, 'hidden_part')
      expect(said).toMatch(/^"pad" is covered in (2 bars of B|\d\d bars of A): /)
      expect([change, how]).toEqual([undefined, words])
    }
  })

  it('is answered in words where a space still holds too much of what was played over it before', async () => {
    const plays = { pad: '[C3 G3]:4', cover: '[E3 A3]:4' }
    /** Two short bars of both, beside a hall that rings for long, after eight bars of one of them. */
    const after = (before: 'pad' | 'cover'): Promise<Made> =>
      reporter.of({
        ...{ tempo: 200, form: 'A B' },
        spaces: {
          hall: { device: 'hall-reverb', level: 12, params: { lowDecay: 8, midDecay: 8 } },
        },
        parts: {
          pad: { sound: 'organ', role: 'pad' },
          cover: { sound: 'organ', role: 'chords', level: 12, send: { hall: 6 } },
        },
        sections: {
          A: { bars: 8, play: { [before]: line(8, () => plays[before]) } },
          B: {
            bars: 2,
            play: { pad: line(2, () => plays.pad), cover: line(2, () => plays.cover) },
          },
        },
      })
    const { how, try: change } = only((await after('cover')).report, 'hidden_part')
    expect([change, how]).toEqual([
      undefined,
      'No level makes room for it: move one of them an octave away, or let "pad" rest while "cover" plays',
    ])
    // With nothing of it in the hall yet there is a level that does.
    const made = await after('pad')
    const report = await reporter.answered(made, only(made.report, 'hidden_part'))
    expect(problemsIn(report)).toEqual([])
  })

  /** Organs, one of which moves under the chords of another. A few bars of those lie closer to it than the rest. */
  const organs = (
    [pad, cover]: readonly [pad: number, cover: number],
    move: readonly number[],
    chords: string,
    close: readonly number[],
    tempo: number,
  ): JsonObject => ({
    ...{ tempo, key: 'C major' },
    parts: {
      pad: { sound: 'organ', role: 'pad', level: pad },
      cover: { sound: 'organ', role: 'chords', level: cover },
      third: { sound: 'felt-piano', role: 'lead', level: -3 },
    },
    sections: {
      A: {
        bars: 4,
        play: {
          pad: line(4, (bar) => (bar % 2 === 1 ? 'E3:4' : 'G3:4')),
          third: line(4, () => 'C5:1 D5:1 E5:1 G5:1'),
        },
      },
      B: {
        bars: 8,
        play: {
          pad: line(8, (bar) => (bar % 2 === 1 ? 'C3:4' : 'D3:4')),
          cover: line(8, (bar) => (close.includes(bar) ? '[C3 D3 E3 F3]:4' : chords)),
          third: line(8, () => 'C5:1 D5:1 E5:1 G5:1'),
        },
        moves: { 'pad.level': [...move] },
      },
    },
    form: 'A B',
  })

  it.each([
    [
      'what is reckoned is a little more than what comes',
      organs([-7, 6], [0, -10], '[D3 G3]:4', [4, 5, 6], 84),
    ],
    [
      'it is the last bars that are covered most',
      organs([-3, 3], [-12, -2], '[D3 G3]:4', [5, 6, 7, 8], 84),
    ],
    [
      'a space still holds what it was sent before it was put down',
      {
        ...{ tempo: 96, spaces: { hall: 'hall-reverb' }, form: 'A B' },
        parts: {
          pad: { sound: 'organ', role: 'pad', level: -4, send: { hall: -9 } },
          cover: { sound: 'organ', role: 'chords', level: 3 },
        },
        sections: {
          A: { bars: 2, play: { pad: line(2, () => '[C3 G3]:4') } },
          B: {
            bars: 8,
            play: { pad: line(8, () => '[C3 G3]:4'), cover: line(8, () => '[E3 A3]:4') },
            moves: { 'pad.level': inTwo(-36) },
          },
        },
      },
    ],
  ])('is answered at once where %s', async (_, document) => {
    const made = await reporter.of(document)
    const report = await reporter.answered(made, only(made.report, 'hidden_part'))
    expect(problemsIn(report)).toEqual([])
  })
})

describe('a part that is too soft', () => {
  /** A hum and a high one, in bars of 2.4 seconds. */
  const beside = (
    one: JsonObject,
    notes: readonly string[],
    more: JsonObject = {},
  ): JsonObject => ({
    parts: { one: { sound: 'soft', ...one }, other: 'high' },
    sections: {
      A: {
        ...{
          bars: notes.length,
          play: { one: notes.join(' | '), other: line(notes.length, () => 'C4:4') },
        },
        ...more,
      },
    },
  })
  const EACH = ['C4:4', 'C4:4', 'C4:4', 'C4:4']
  const TWO_TIMES = ['C4:4', 'r:4', '[C4 E4 G4]:4', 'r:4']
  const SHUT = { device: 'gate', params: { threshold: 0, range: -80 } }

  it('is missed most where it is made strongest, whatever is done to it there', async () => {
    const down = beside({ level: -40 }, TWO_TIMES, { moves: { 'one.level': steps(0, 0, -12, 0) } })
    const shut = beside({ effects: [SHUT] }, TWO_TIMES)
    for (const document of [down, shut]) {
      const { report, where } = await heldIn(document, 'silent_part')
      expect(where).toEqual([
        [0, 24],
        [48, 72],
      ])
      expect(only(report, 'silent_part').at?.map(({ bar }) => bar)).toEqual([3, 1])
    }
  })

  it('has no time in a bar in which it is heard', async () => {
    const moved = { moves: { 'one.level': steps(0, -6, -6, -6) } }
    const { report, where } = await heldIn(beside({ level: -32 }, EACH, moved), 'silent_part')
    expect(where).toEqual([[24, 96]])
    expect(only(report, 'silent_part').at).toEqual([
      { seconds: 2.4, lasts: 7.2, section: 'A', bar: 2 },
    ])
  })

  it('has the bar in which it is softest, where it is too soft over all of it and in none by itself', async () => {
    // It is struck in the first bar and in the fourth, and next to nothing goes on in the others.
    const { report, where } = await heldIn(
      {
        ...{ feel: STRICT, parts: { one: { sound: 'fading', level: -37 }, other: 'high' } },
        sections: {
          A: {
            bars: 6,
            play: {
              one: {
                notes: [
                  [0, 12, 'C4'],
                  [12, 12, 'C4'],
                ],
              },
              other: line(6, () => 'C4:4'),
            },
            moves: { 'one.level': steps(0, 0, 0, -1.5, -1.5, -1.5) },
          },
        },
      },
      'silent_part',
    )
    expect(where).toEqual([[72, 96]])
    expect(only(report, 'silent_part').at?.map(({ bar }) => bar)).toEqual([4])
  })

  it('has the time before the first bar where all it plays leads into that', async () => {
    const { report } = await reporter.of(into(BEFORE, 'B A', -50))
    expect(only(report, 'silent_part').at).toEqual([{ seconds: 0, lasts: 1.2 }])
    // Where it goes on after that it has the bars alone.
    const held = await reporter.of(into([[-1, 9, 'C4']], 'B A', -50))
    expect(only(held.report, 'silent_part').at).toEqual([
      { seconds: 1.2, lasts: 4.8, section: 'B', bar: 1 },
    ])
    // And so where its moves take most of it there.
    const far = await reporter.changed(into(BEFORE, 'B A', 0), moves('B', { 'fill.level': -18 }))
    expect(only(far.report, 'far_part').at).toEqual([{ seconds: 0, lasts: 1.2 }])
  })

  it('is far away where its moves take most of it, and not where they leave it', async () => {
    const moved = { moves: { 'one.level': steps(-20, -14, -60, -14) } }
    const { report, where } = await heldIn(beside({}, EACH, moved), 'far_part')
    expect(where).toEqual([
      [0, 24],
      [48, 72],
    ])
    // Worst where they take most.
    expect(only(report, 'far_part').at?.map(({ bar }) => bar)).toEqual([3, 1])
  })

  it('names every section that it is so in, also one that it has no time in', async () => {
    for (const [code, level, moved] of [
      ['far_part', 0, [-20, -21, -14, -20, -22]],
      ['silent_part', -32, [-6, -6, 0, -6, -6]],
    ] as const) {
      const document = beside({ level }, ['C4:4'])
      const { A } = document.sections as { A: JsonObject }
      // It is moved by so much in each of five sections, and is heard well enough in the third.
      const sections = Object.fromEntries(
        moved.map((by, n) => ['ABCDE'[n], { ...A, moves: { 'one.level': by } }]),
      )
      const { report } = await reporter.of({ ...document, sections, form: 'A B C D E' })
      const problem = only(report, code)
      expect(timesOf(report, problem)).toHaveLength(3)
      expect(problem.sections).toEqual(['A', 'B', 'D', 'E'])
    }
  })

  it('is far away where it steps back for most of a bar', async () => {
    const { report, where } = await heldIn(
      {
        ...{
          feel: STRICT,
          sections: {
            A: {
              bars: 4,
              play: {
                one: EACH.join(' | '),
                other: line(4, () => 'C4:4'),
                beat: 'C4:2 C4:2 | C4:2 C4:2 | C4:1 C4:1 C4:1 C4:1 | C4:2 C4:2',
              },
            },
          },
        },
        parts: {
          // It is back after a little more than two beats.
          one: { sound: 'soft', duck: { by: 'beat', down: 40, back: 2.3 } },
          ...{ beat: { sound: 'high', level: -20 }, other: 'high' },
        },
      },
      'far_part',
    )
    expect(where).toEqual([[48, 72]])
    expect(only(report, 'far_part').at?.map(({ bar }) => bar)).toEqual([3])
  })

  it('is not far away for being in a group that is turned down', async () => {
    const { report } = await reporter.of({
      ...beside({ group: 'low' }, EACH),
      groups: { low: { level: -20 } },
    })
    expect([...report.problems, ...(report.close ?? [])]).toEqual([])
  })

  it('is looked at for what covers it as well while it can still be heard', async () => {
    const { report } = await reporter.of({
      parts: { one: { sound: 'soft', level: -34 }, other: 'cover' },
      sections: { A: { bars: 4, play: { one: EACH.join(' | '), other: line(4, () => 'D4:4') } } },
    })
    expect(problemsIn(report)).toEqual(['hidden_part one'])
    expect(report.close?.map(({ code }) => code)).toEqual(['silent_part'])
  })

  it('is nearly that also where its moves take much of it, or most', async () => {
    // Thirty-four dB under the other all in all, of which its moves take fourteen, or sixteen.
    for (const [level, move, said] of [
      [-20, -14, [[], ['silent_part', 'far_part']]],
      [-18, -16, [['far_part one'], ['silent_part']]],
    ] as const) {
      const moved = { moves: { 'one.level': move } }
      const { report } = await reporter.of(beside({ level }, EACH, moved))
      expect([problemsIn(report), report.close?.map(({ code }) => code)]).toEqual(said)
    }
  })
})

describe('a low end that two parts are in', () => {
  /** A hum at 70 Hz and a bass at 60 Hz, with their levels from bar to bar. */
  const two = (
    mine: readonly number[],
    its: readonly number[],
    more: JsonObject = {},
  ): JsonObject => ({
    parts: { one: 'low', other: 'deep' },
    sections: {
      A: {
        ...{
          bars: mine.length,
          play: { one: line(mine.length, () => 'C4:4'), other: line(its.length, () => 'C4:4') },
        },
        moves: { 'one.level': steps(...mine), 'other.level': steps(...its) },
      },
      B: { bars: 2, play: { one: 'C4:4 | C4:4' }, moves: { 'one.level': 6 } },
    },
    ...more,
  })

  it('is worst where the weaker of the two is strongest', async () => {
    // In the second bar and in the fourth the bass has it to itself.
    const { report } = await reporter.of(two([12, -30, 6, -30], [-6, 0, 2, 0]))
    expect(only(report, 'crowded_low_end').at?.map(({ bar }) => bar)).toEqual([3, 1])
  })

  it('is so where the one is a little softer than the other, and not where both are soft or one plays alone', async () => {
    const { where } = await heldIn(
      two([8, 4, 4, -30], [0, 0, 0, -36], { form: 'A B' }),
      'crowded_low_end',
    )
    expect(where).toEqual([[0, 72]])
  })

  it('is not so in a bar in which the bass is well over the other, however strong both are', async () => {
    // The one is as loud there as before, and the bass is nine dB louder.
    const { where } = await heldIn(two([8, 8, 8, 9], [0, 0, 0, 9]), 'crowded_low_end')
    expect(where).toEqual([[0, 72]])
  })

  /** The two in eight bars, each in some of them, with the levels of both and of a third that is no part of it. */
  const inTurn = (
    mine: readonly number[],
    its: readonly number[],
    [level, ofBass = 0, ofThird = -60]: readonly [number, number?, number?] = [9],
    more: JsonObject = {},
  ): JsonObject => {
    const [one, other] = [mine, its].map((bars) =>
      line(8, (bar) => (bars.includes(bar) ? 'C4:4' : 'r:4')),
    )
    return {
      parts: {
        one: { sound: 'low', level },
        other: { sound: 'deep', level: ofBass },
        third: { sound: 'soft', level: ofThird },
      },
      sections: { A: { bars: 8, play: { one, other, third: line(8, () => 'C4:4') } } },
      ...more,
    }
  }
  const [ALL, LATE] = [
    [1, 2, 3, 4, 5, 6, 7, 8],
    [5, 6, 7, 8],
  ]
  /** All that is said of it, as a problem or as something that is nearly one. */
  const saidOf = async (document: JsonObject): Promise<readonly (Problem | Close)[]> => {
    const { report } = await reporter.of(document)
    return [...report.problems, ...(report.close ?? [])].filter(
      ({ code }) => code === 'crowded_low_end',
    )
  }

  it('is where both are heard, and nowhere that the bass rests', async () => {
    for (const [its, stretches] of [
      [ALL, [[0, 192]]],
      [LATE, [[96, 192]]],
      // In two stretches.
      ...[
        [
          [3, 4, 7, 8],
          [
            [48, 96],
            [144, 192],
          ],
        ] as const,
      ],
    ] as const) {
      const { where } = await heldIn(inTurn(ALL, its), 'crowded_low_end')
      expect(where, String(its)).toEqual(stretches)
    }
  })

  it('is as strong beside a bass that rests in half of the bars as beside one that plays in all', async () => {
    for (const its of [ALL, LATE]) {
      const [{ measured }] = (await saidOf(inTurn(ALL, its, [6]))) as readonly Problem[]
      expect(Math.abs((measured ?? 0) + 2.8), String(its)).toBeLessThan(0.3)
      // And a decibel less is too little for it, with either.
      expect(await saidOf(inTurn(ALL, its, [5])), String(its)).toEqual([])
    }
  })

  it('is so of a bass that is no more than a trace of the whole as well, in a bar in which it is heard', async () => {
    const [{ said, at }] = await saidOf(inTurn(ALL, LATE, [-6, -22, 6]))
    expect(said).toMatch(/^"one" is 7 dB stronger than "other" under 112 Hz/)
    expect(at?.map(({ bar = 0 }) => LATE.includes(bar))).toEqual([true])
  })

  /** The two in two sections of four bars, with a level that something has in the second. */
  const later = (moves: Readonly<Record<string, number>>): JsonObject => {
    const bars = line(4, () => 'C4:4')
    const section = { bars: 4, play: { one: bars, other: bars } }
    return {
      parts: { one: { sound: 'low', level: 12 }, other: 'deep' },
      sections: { A: section, B: { ...section, moves } },
    }
  }

  it('names the sections in which both are heard down there, and none in which the one is turned down out of hearing', async () => {
    const { report } = await reporter.of(later({ 'one.level': -60 }))
    const { sections, measured } = only(report, 'crowded_low_end')
    expect(measured).toBeGreaterThan(-3)
    expect(sections).toEqual(['A'])
  })

  it('is where the bass is strong, and not where there is no more of it than a trace', async () => {
    const { report, where } = await heldIn(later({ 'other.level': -10 }), 'crowded_low_end')
    // It is heard in the second section too, and is far softer there than the other.
    expect(only(report, 'crowded_low_end').sections).toEqual(['A', 'B'])
    expect(where).toEqual([[0, 96]])
  })

  it('is none of two that take turns, however short their bars are', async () => {
    const [EARLY, ODD, EVEN] = [
      [1, 2, 3, 4],
      [1, 3, 5, 7],
      [2, 4, 6, 8],
    ]
    for (const tempo of [100, 160]) {
      for (const [mine, its] of [
        [EARLY, LATE],
        [LATE, EARLY],
        [ODD, EVEN],
      ]) {
        expect(await saidOf(inTurn(mine, its, [9], { tempo })), String(mine)).toEqual([])
      }
    }
  })
})

describe('the peaks of a sound over a level', () => {
  const HOP = 4800
  /** The peaks of some channels of a third of a second, each with samples that are something at some frames. */
  const over = (round: boolean, ...channels: readonly Readonly<Record<number, number>>[]) =>
    peaksOver(
      {
        channels: channels.map((at) =>
          Float32Array.from({ length: 3 * HOP }, (_, n) => at[n] ?? 0),
        ),
        sampleRate: 48_000,
      },
      0.5,
      round,
    ).map(({ atSec, over: db }) => [Math.round(atSec * 48_000), Math.round(db)])

  it('are the highest of each tenth of a second, up or down, in whatever channel', () => {
    expect(over(false, { 700: -1 })).toEqual([[700, 6]])
    expect(over(false, { 700: 1, 900: 0.7 }, { 800: 0.7, 6000: 1 })).toEqual([
      [700, 6],
      [6000, 6],
    ])
    expect(over(false, { 700: 0.4 })).toEqual([])
  })

  it('are where they are struck, also in the last samples of a tenth', () => {
    expect(over(false, { [HOP - 2]: 1 })).toEqual([[HOP - 2, 6]])
  })

  it('are heard at the very end, and across it in a sound that goes round', () => {
    const [last, seam] = [{ [3 * HOP - 1]: 1 }, { 0: 0.45, [3 * HOP - 1]: 0.45 }]
    expect(over(false, last)).toEqual([[3 * HOP - 1, 6]])
    // Between two samples it is higher than either.
    expect(over(false, { [3 * HOP - 2]: 0.45, [3 * HOP - 1]: 0.45 })).toEqual([[3 * HOP - 2, 1]])
    expect(over(false, seam)).toEqual([])
    expect(over(true, seam).length).toBeGreaterThan(0)
  })
})

describe('every stretch of a claim', () => {
  /** A hum that another one covers at some level, in so many bars. In the third of them it is moved by so much. */
  const under = (level: number, bars: number, third = 0): JsonObject => ({
    parts: { one: { sound: 'soft' }, other: { sound: 'cover', level } },
    sections: {
      A: {
        bars,
        play: { one: line(bars, () => 'C4:4'), other: line(bars, () => 'D4:4') },
        moves: { 'other.level': steps(0, 0, third, 0) },
      },
    },
  })

  it('is found, and the report keeps three of them', async () => {
    const { report, where } = await heldIn(
      covered([], {
        sections: {
          A: {
            bars: 4,
            play: { pad: line(4, () => 'C4:4'), cover: 'r:4 | D4:4 | D4:4 | r:4' },
          },
        },
        form: 'A A A A A',
      }),
      'hidden_part',
    )
    const problem = only(report, 'hidden_part')
    expect(problem.said).toMatch(/^"pad" is covered in 2 bars of A: /)
    expect(timesOf(report, problem)).toHaveLength(3)
    // The second and the third of four bars, five times over.
    expect(where).toEqual([0, 1, 2, 3, 4].map((round) => [round * 96 + 24, round * 96 + 72]))
  })

  it('leaves out a bar in which a part is heard, where a section is covered as a whole', async () => {
    const { said, where } = await heldIn(under(9, 6, -3), 'hidden_part')
    expect(said).toMatch(/^"one" is covered in A: /)
    expect(where).toEqual([
      [0, 48],
      [72, 144],
    ])
  })

  it('is all of a section in which little more of a part is left than has to be', async () => {
    const { said, where } = await heldIn(under(7.5, 4), 'hidden_part')
    expect(said).toMatch(/ is left beside the rest in A, and under \d+% it is covered$/)
    expect(where).toEqual([[0, 96]])
  })

  it('is one bar of such a section alone, where the part is covered in that', async () => {
    const { report, said, where } = await heldIn(under(7.2, 6, 3), 'hidden_part')
    expect(said).toMatch(/^"one" is covered for one bar of A: /)
    expect(where).toEqual([[48, 72]])
    expect(report.close).toHaveLength(1)
  })
})

// --- Notes --------------------------------------------------------------------------

/** A piano that plays by the letter, in C. */
const piano = (sections: JsonObject, more: JsonObject = {}): JsonObject => ({
  ...{ key: 'C major', tempo: 120, feel: STRICT, parts: { keys: 'felt-piano' } },
  sections,
  ...more,
})

describe('a note', () => {
  it('is found in its bar, and so is a low third', async () => {
    const bars = line(8, (bar) =>
      bar === 5 ? 'C4:2 F#4:2' : bar === 7 ? '[C2 E2]:4' : '[C4 E4]:4',
    )
    const { report } = await reporter.of(piano({ A: { bars: 8, play: { keys: bars } } }))
    expect(timesOf(report, remarked(report, 'wrong_notes'))).toEqual([
      { seconds: 9, lasts: expect.closeTo(1, 1) as number, section: 'A', bar: 5, beat: 3 },
    ])
    const [third, ...others] = timesOf(report, remarked(report, 'low_thirds'))
    expect(others).toEqual([])
    expect(third).toEqual({ seconds: 12, lasts: 2, section: 'A', bar: 7, beat: 1 })
  })

  it('has every bar in which it is played, the longest first', async () => {
    const notes = 'C4:3 F#4:1 | F#4:2 C4:2 | C4:4'
    const { report } = await reporter.of(
      piano({ A: { bars: 3, play: { keys: notes } } }, { form: 'A A' }),
    )
    expect(
      timesOf(report, remarked(report, 'wrong_notes')).map(({ bar, beat }) => [bar, beat]),
    ).toEqual([
      [2, 1],
      [5, 1],
      [1, 4],
    ])
  })

  it('that is wrong says whose it is, where others that have one are not meant', async () => {
    const at = async (
      code: 'wrong_notes' | 'rubbing_notes',
      play: Readonly<Record<string, string>>,
      feel: JsonObject = { feel: STRICT },
    ): Promise<unknown> => {
      const names = Object.keys(play)
      const { report } = await reporter.of({
        ...{ key: 'C major', tempo: 120, ...feel },
        parts: Object.fromEntries(names.map((name) => [name, 'soft'])),
        sections: { A: { bars: 3, chords: 'C | C | C', play } },
      })
      const remark = remarked(report, code)
      return [remark.parts, ...timesOf(report, remark).map(({ bar, parts }) => [bar, parts])]
    }
    // Each has one of its own, and then both have one on the same beat.
    expect(
      await at('wrong_notes', {
        one: 'F#4:4 | C4:4 | F#4:2 C4:2',
        two: 'C4:4 | C#4:3 C4:1 | D#4:1 C4:3',
        three: 'C4:4 | C4:4 | C4:4',
      }),
    ).toEqual([
      ['one', 'two'],
      [1, ['one']],
      [2, ['two']],
      [3, undefined],
    ])
    // Two of three, and nobody who has one on another beat of that bar. With a hand of its own for
    // each the two are not struck in one instant, and are on one beat all the same.
    const feels: readonly JsonObject[] = [{ feel: STRICT }, {}]
    for (const feel of feels) {
      const play = {
        one: 'F#4:4 | C4:4 | C4:4',
        two: 'C#4:1 C4:3 | C4:4 | C4:4',
        three: 'C4:3 C#4:1 | C#4:2 C4:2 | C4:4',
      }
      expect(await at('wrong_notes', play, feel), JSON.stringify(feel)).toEqual([
        ['one', 'two', 'three'],
        [1, ['one', 'two']],
        [2, ['three']],
      ])
    }
    // Nor who has one of another kind there.
    const both = { one: 'F4:4 | C4:4 | C4:4', two: 'F#4:4 | F4:2 C4:2 | C4:4' }
    expect(await at('rubbing_notes', both)).toEqual([
      ['one', 'two'],
      [1, ['one']],
      [2, ['two']],
    ])
    expect(await at('wrong_notes', both)).toEqual([['two'], [1, undefined]])
  })

  it('is over with the piece where it is held into the next round', async () => {
    // The F sharp is struck softly: as loud as the others it is told as a problem, and not here.
    const { report } = await reporter.of(
      piano(
        {
          A: {
            bars: 2,
            play: {
              keys: {
                notes: [
                  [0, 4, 'C4'],
                  [6, 4, 'F#4', 45],
                  [6, 4, 'C2'],
                  [6, 4, 'E2'],
                ],
              },
            },
          },
        },
        { loop: true },
      ),
    )
    const end = [{ seconds: 3, lasts: 1, section: 'A', bar: 2, beat: 3 }]
    expect(remarked(report, 'wrong_notes').at).toEqual(end)
    expect(remarked(report, 'low_thirds').at).toEqual(end)
  })

  it('that is low blurs from the first third of a bar to its last, and most where there are most', async () => {
    const { report } = await reporter.of(
      piano({
        A: {
          bars: 4,
          play: {
            keys: {
              notes: [
                [0, 4, 'C2'],
                [0, 4, 'E2'],
                [12, 4, 'C2'],
                [12, 4, 'E2'],
                [12, 1, 'G2'],
              ],
            },
          },
        },
      }),
    )
    expect(remarked(report, 'low_thirds').at).toEqual([
      { seconds: 6, lasts: 2, section: 'A', bar: 4, beat: 1 },
      { seconds: 0, lasts: 2, section: 'A', bar: 1, beat: 1 },
    ])
  })

  it('that is low blurs for as many bars in a row as have one, and not over the end of a section', async () => {
    const low = 'r:1 [C2 E2]:2 r:1'
    const { report } = await reporter.of(
      piano(
        {
          A: { bars: 3, play: { keys: `C4:4 | ${low} | ${low}` } },
          B: { bars: 3, play: { keys: `${low} | C4:4 | ${low}` } },
        },
        { form: 'A B' },
      ),
    )
    expect(remarked(report, 'low_thirds').said).toContain(' in 4 bars,')
    expect(remarked(report, 'low_thirds').at).toEqual([
      { seconds: 2.5, lasts: 3, section: 'A', bar: 2, beat: 2 },
      { seconds: 6.5, lasts: 1, section: 'B', bar: 4, beat: 2 },
      { seconds: 10.5, lasts: 1, section: 'B', bar: 6, beat: 2 },
    ])
    // Nor where the lower of the two is held on over that end.
    const notes = (...all: readonly (readonly [number, number, string])[]): JsonObject => ({
      ...{ bars: 2, play: { keys: { notes: all.map((each) => [...each]) } } },
    })
    const sections = { A: notes([4, 12, 'C2'], [4, 4, 'E2']), B: notes([0, 8, 'E2']) }
    const held = await reporter.of(piano(sections, { form: 'A B' }))
    expect(remarked(held.report, 'low_thirds').at).toEqual([
      { seconds: 4, lasts: 4, section: 'B', bar: 3, beat: 1 },
      { seconds: 2, lasts: 2, section: 'A', bar: 2, beat: 1 },
    ])
  })

  it('that is low blurs from where another comes beside it, in the bar and on the beat of that one', async () => {
    const at = async (sections: JsonObject, form = 'A'): Promise<unknown> => {
      const { report } = await reporter.of(piano(sections, { form }))
      const { said } = remarked(report, 'low_thirds')
      const times = timesOf(report, remarked(report, 'low_thirds'))
      const where = times.map(({ seconds, section, bar, beat }) => ({
        seconds,
        section,
        bar,
        beat,
      }))
      return [/ in (\d+) bars?,/.exec(said)?.[1], ...where]
    }
    const held = (bars: number, ...others: readonly (readonly [number, number])[]): JsonObject => ({
      bars,
      play: { keys: { notes: [[0, bars * 4, 'C2'], ...others.map((each) => [...each, 'E2'])] } },
    })
    // On another beat of one bar, and in a bar after the one in which the lower of the two is struck.
    expect(await at({ A: held(1, [2, 2]) })).toEqual([
      '1',
      { seconds: 1, section: 'A', bar: 1, beat: 3 },
    ])
    expect(await at({ A: held(4, [9, 2]) })).toEqual([
      '1',
      { seconds: 4.5, section: 'A', bar: 3, beat: 2 },
    ])
    // One that is held under several of them blurs in as many bars.
    expect(await at({ A: held(6, [4, 4], [8, 1], [20, 4]) })).toEqual([
      '3',
      { seconds: 2, section: 'A', bar: 2, beat: 1 },
      { seconds: 10, section: 'A', bar: 6, beat: 1 },
    ])
    // Two others are one before that does with the note that was struck first.
    const pair = [
      [0, 8, 'C2'],
      [4, 2, 'F#2'],
      [5, 1, 'G#2'],
      [6, 1, 'E2'],
    ]
    expect(await at({ A: { bars: 2, play: { keys: { notes: pair } } } })).toEqual([
      '1',
      { seconds: 2.5, section: 'A', bar: 2, beat: 2 },
    ])
    // It rings on into the section after its own, and is a third only there.
    const rings = { bars: 2, play: { keys: { notes: [[4, 8, 'C2']] } } }
    const after = { bars: 2, play: { keys: { notes: [[0, 4, 'E2']] } } }
    expect(await at({ A: rings, B: after }, 'A B')).toEqual([
      '1',
      { seconds: 4, section: 'B', bar: 3, beat: 1 },
    ])
  })

  it('on the first beat of a section is of that one, and of no bar after the end of the one before', async () => {
    const { report } = await reporter.of(
      piano(
        {
          A: { bars: 2, play: { keys: 'C4:4 | C4:4' } },
          B: { bars: 2, play: { keys: 'F#4:2 C4:2 | C4:4' } },
        },
        { form: 'A B' },
      ),
    )
    expect(remarked(report, 'wrong_notes').at).toMatchObject([
      { seconds: 4, section: 'B', bar: 3, beat: 1 },
    ])
    expect(remarked(report, 'wrong_notes').said).toContain('("keys" in B, bar 1, beat 1)')
  })

  it('that rubs is found where it does', async () => {
    const { report } = await reporter.of(
      piano({ A: { bars: 4, chords: 'C', play: { keys: 'C4:4 | C4:4 | E4:2 F4:2 | C4:4' } } }),
    )
    expect(remarked(report, 'rubbing_notes').at).toMatchObject([
      { seconds: 5, section: 'A', bar: 3, beat: 3 },
    ])
  })

  it('has the bar and the second of a piece that begins with a pickup', async () => {
    const { report } = await reporter.of(
      piano(
        {
          A: { ...{ bars: 2, pickup: 1 }, play: { keys: { notes: [[-1, 9, 'C4']] } } },
          B: { bars: 4, play: { keys: 'C4:4 | C4:4 | C4:2 F#4:2 | C4:4' } },
        },
        { form: 'A B' },
      ),
    )
    // One beat before the first bar, and four bars of two seconds.
    expect(remarked(report, 'wrong_notes').at).toMatchObject([
      { seconds: 9.5, section: 'B', bar: 5, beat: 3 },
    ])
  })

  it('has those of the end of a piece that goes round, for a pickup that is played over it', async () => {
    const { report } = await reporter.of(
      piano(
        {
          A: {
            ...{ bars: 2, pickup: 1 },
            play: {
              keys: {
                notes: [
                  [-1, 1, 'F#4'],
                  [0, 8, 'C4'],
                ],
              },
            },
          },
          B: { bars: 4, play: { keys: 'C4:4 | C4:4 | C4:4 | C4:4' } },
        },
        { form: 'A B', loop: true },
      ),
    )
    expect(remarked(report, 'wrong_notes').at).toMatchObject([
      { seconds: 11.5, section: 'B', bar: 6, beat: 4 },
    ])
  })

  it('has its second while the tempo changes', async () => {
    const { report } = await reporter.of(
      piano({
        A: { bars: 4, tempo: [60, 120], play: { keys: 'C4:4 | C4:4 | F#4:2 C4:2 | C4:4' } },
      }),
    )
    // From 60 to 120 in sixteen beats: beat 8 comes after 16 times the logarithm of one and a half.
    expect(remarked(report, 'wrong_notes').at).toMatchObject([
      { seconds: expect.closeTo(16 * Math.log(1.5), 1) as number, section: 'A', bar: 3, beat: 1 },
    ])
  })
})

// --- What else is said of a piece ----------------------------------------------------

/** The second at which one that was held down by nothing is highest. */
async function highestOf(document: JsonObject, change: JsonObject): Promise<number> {
  const { rendered } = await reporter.changed(document, change)
  const { channels, sampleRate } = rendered.audio
  let [most, at] = [0, 0]
  for (const channel of channels) {
    channel.forEach((x, n) => {
      if (Math.abs(x) > most) [most, at] = [Math.abs(x), n]
    })
  }
  return at / sampleRate
}

/**
 * A hit that comes as far up as its loudness alone would bring it. It is all peak, and an effect is
 * brought no further up than to 12 dB over the mix by that, which holds this one back by so many dB.
 */
const hitUp = (heldBack: number): JsonObject => ({ sound: 'hit', level: heldBack })

describe('what is worth a look in a piece', () => {
  it('has the time of the peak that was held down most', async () => {
    const { report } = await reporter.changed(CLEAN_PIECES.four, { mix: { loudness: -13 } })
    const highest = await highestOf(CLEAN_PIECES.four, { mix: { loudness: -30 } })
    const at = timesOf(report, remarked(report, 'limited'))
    expect(at[0].seconds).toBeGreaterThanOrEqual(highest - 0.1)
    expect(at[0].seconds).toBeLessThanOrEqual(highest + 0.1)
    expect(at).toHaveLength(3)
    // Struck on a beat or between two of them, and never past the end of its bar.
    for (const { beat = NaN } of at) {
      expect(beat * 4).toBe(Math.round(beat * 4))
      expect(beat).toBeGreaterThanOrEqual(1)
      expect(beat).toBeLessThan(5)
    }
  })

  it('has no time of a peak that was held down a little beside one that was held down hard', async () => {
    const { report, where } = await heldIn(
      {
        ...{ feel: STRICT, tempo: 120, parts: { one: hitUp(6.5), bed: 'soft' } },
        sections: {
          A: {
            bars: 4,
            play: { one: 'C4:4@80 | C4:4@80 | C4:4@127 | C4:4@80', bed: line(4, () => 'C4:4') },
          },
        },
        mix: { loudness: -24 },
      },
      'limited',
    )
    expect(where).toEqual([[40, 41]])
    expect(remarked(report, 'limited').at).toMatchObject([{ bar: 3, beat: 1 }])
  })

  it('has the times of all that were held down hard, also under a lower ceiling than usual', async () => {
    // Twelve dB, and four less where it is struck more softly.
    const { report, where } = await heldIn(
      {
        ...{ feel: STRICT, tempo: 120, parts: { one: hitUp(7.8), bed: 'soft' } },
        sections: {
          A: {
            bars: 4,
            play: {
              ...{ one: 'C4:4@80 | C4:4@50 | C4:4@127 | C4:4@50', bed: line(4, () => 'C4:4') },
            },
          },
        },
        mix: { loudness: -24, peak: -3 },
      },
      'limited',
    )
    expect(report.piece?.limited).toBeCloseTo(12, 0)
    expect(where).toEqual([
      [0, 1],
      [40, 41],
    ])
  })

  it('has the bar that a peak is struck for, also where a hand comes a little before it', async () => {
    const before: boolean[] = []
    for (const seed of [2, 5, 6, 8]) {
      const { report, rendered } = await reporter.of({
        ...{ tempo: 120, seed, parts: { one: { sound: 'hit', level: 14 }, bed: 'soft' } },
        sections: {
          A: { bars: 2, play: { bed: 'C4:4 | C4:4' } },
          B: { bars: 2, play: { bed: 'C4:4 | C4:4', one: 'C4:1@127 r:3 | C4:1@60 r:3' } },
        },
        form: 'A B',
        mix: { loudness: -10 },
      })
      const hit = rendered.parts.find(({ part }) => part.name === 'one')
      before.push((hit?.notes[0].atSec ?? NaN) < 4)
      for (const said of [only(report, 'loudness_missed'), remarked(report, 'limited')]) {
        expect(said.at?.[0]).toMatchObject({ seconds: 4, section: 'B', bar: 3, beat: 1 })
      }
    }
    expect(new Set(before).size).toBe(2)
  })

  it('has the time of the peak that kept it from its loudness', async () => {
    const tick = {
      parts: { kick: null, bass: null, chords: null, hats: null },
      sections: { A: { play: { kick: null, bass: null, chords: null, hats: null } } },
    }
    const { report } = await reporter.changed(CLEAN_PIECES.four, {
      ...tick,
      mix: { loudness: -6, peak: -3 },
    })
    const highest = await highestOf(CLEAN_PIECES.four, { ...tick, mix: { loudness: -40 } })
    const [worst] = timesOf(report, only(report, 'loudness_missed'))
    expect(Math.abs(worst.seconds - highest)).toBeLessThan(0.1)
  })

  it('has the bars in which one place of the sound is over all others', async () => {
    const { report } = await reporter.of({
      parts: { keys: { sound: 'felt-piano', level: -6 }, one: { sound: 'whistle', level: 6 } },
      sections: {
        A: {
          bars: 8,
          play: {
            keys: line(8, () => '[C3 E3 G3]:4'),
            one: line(8, (bar) => (bar === 5 || bar === 6 ? 'C4:4' : 'r:4')),
          },
        },
      },
    })
    const at = timesOf(report, remarked(report, 'lopsided'))
    expect(at.length).toBeGreaterThan(0)
    for (const { bar } of at) expect([5, 6]).toContain(bar)
  })

  it('has all of those bars, for a low place as for a high one, and none that is next to silent', async () => {
    for (const [sound, strong, faint, chord] of [
      ['whistle', 'C4:4', 'C4:4@ppp', '[C3 E3 G3]:4'],
      ['rumble', 'C4:4', 'C4:4@ppp', '[C3 E3 G3]:4'],
      // One at 400 Hz, beside notes that all lie over it.
      ['soft', 'C5:4', 'r:4', '[C5 E5 G5]:4'],
    ]) {
      const { where } = await heldIn(
        {
          parts: { keys: { sound: 'felt-piano', level: -6 }, one: { sound, level: 6 } },
          sections: {
            A: {
              bars: 8,
              play: {
                keys: line(8, (bar) => (bar === 8 ? 'r:4' : chord)),
                one: line(8, (bar) =>
                  bar === 5 || bar === 6 ? strong : bar === 8 ? faint : 'r:4',
                ),
              },
            },
          },
        },
        'lopsided',
      )
      expect(where).toEqual([[96, 144]])
    }
  })

  it('has a time in a section that is over in less than two seconds', async () => {
    const { report } = await reporter.of({
      ...{ tempo: 120, parts: { one: 'whistle' } },
      sections: { A: { bars: 1, meter: '3/4', play: { one: 'C4:3' } } },
    })
    expect(remarked(report, 'lopsided').at).toMatchObject([{ seconds: 0, section: 'A', bar: 1 }])
  })

  it('has the silence that most of a section is, from where it begins to where it ends', async () => {
    const { report } = await reporter.of({
      ...{ tempo: 120, feel: STRICT, parts: { one: 'soft' }, form: 'A A' },
      sections: {
        A: {
          bars: 4,
          play: {
            one: {
              notes: [
                [0, 1, 'C4'],
                [14, 2, 'C4'],
              ],
            },
          },
        },
      },
    })
    const at = timesOf(report, only(report, 'empty_section'))
    expect(at).toHaveLength(2)
    for (const { seconds, lasts = 0 } of at) {
      expect(seconds % 8).toBeGreaterThanOrEqual(0.5)
      expect(seconds % 8).toBeLessThan(2)
      expect((seconds + lasts) % 8).toBeCloseTo(7, 1)
    }
  })

  it('has the times from which on it was heard too often', async () => {
    const { report } = await reporter.of(
      piano(
        {
          A: { bars: 2, play: { keys: 'C4:4 | E4:4' } },
          B: { bars: 2, play: { keys: 'G4:4 | E4:4' } },
        },
        { form: 'A A B A A' },
      ),
    )
    // The third time and the fourth. What comes last was heard most often before.
    expect(remarked(report, 'same_again').at).toEqual([
      { seconds: 16, lasts: 4, section: 'A', bar: 9 },
      { seconds: 12, lasts: 4, section: 'A', bar: 7 },
    ])
  })

  it('has the twelfth time of a bar that is all there is', async () => {
    const { report } = await reporter.of(
      piano({ A: { bars: 14, play: { keys: line(14, () => '[C4 E4]:4') } } }),
    )
    expect(remarked(report, 'one_bar').at).toEqual([
      { seconds: 22, lasts: 6, section: 'A', bar: 12 },
    ])
  })

  it('has the parts that are meant at each time, where one of them came in later', async () => {
    const bars = (count: number): string => line(count, () => 'C4:4')
    const { report } = await reporter.of({
      ...{ tempo: 120, parts: { first: 'high', later: 'low' }, form: 'A B' },
      sections: {
        A: { bars: 16, play: { first: bars(16) } },
        B: { bars: 16, play: { first: bars(16), later: bars(16) } },
      },
    })
    const { parts, at } = remarked(report, 'one_bar')
    expect(parts).toEqual(['first', 'later'])
    expect(at).toEqual([
      { seconds: 32, lasts: 32, section: 'B', bar: 17, parts: ['first'] },
      { seconds: 22, lasts: 10, section: 'A', bar: 12, parts: ['first'] },
      // By then both have played it for twelve bars.
      { seconds: 54, lasts: 10, section: 'B', bar: 28 },
    ])
  })

  it('names every section that it is heard in, also one that it has no time in', async () => {
    const low = 'F#4:2 C4:2 | r:1 [C2 E2]:2 r:1'
    const { report } = await reporter.of(
      piano(
        {
          A: { bars: 2, play: { keys: low } },
          B: { bars: 3, play: { keys: `${low} | C4:4` } },
          C: { bars: 2, play: { keys: 'C4:4 | C4:4' } },
          D: { bars: 4, play: { keys: `C4:4 | ${low} | C4:4` } },
          E: { bars: 5, play: { keys: `${low} | C4:4 | C4:4 | C4:4` } },
        },
        { form: 'C A B D A E A' },
      ),
    )
    for (const code of ['wrong_notes', 'low_thirds'] as const) {
      const its = remarked(report, code)
      expect(timesOf(report, its)).toHaveLength(3)
      expect(its.sections).toEqual(['A', 'B', 'D', 'E'])
    }
    // Its times are all in the one that comes too often.
    expect(remarked(report, 'same_again')).not.toHaveProperty('sections')
    expect(remarked(await sound(12, within(2, 12, tone(330, 0.1))), 'sudden_end')).toEqual({
      ...{ code: 'sudden_end', said: expect.any(String) as string },
      at: [{ seconds: 10, lasts: 2 }],
    })
  })

  it('has the silence it begins with', async () => {
    const { report } = await reporter.of(piano({ A: { bars: 2, play: { keys: 'r:4 | C4:4' } } }))
    expect(remarked(report, 'silence_before').at).toEqual([
      { seconds: 0, lasts: 2, section: 'A', bar: 1 },
    ])
  })

  it('has no time where it is true of all of it', async () => {
    const { report } = await reporter.of({
      parts: { one: 'soft', two: 'other', three: 'soft', four: 'soft' },
      sections: {
        A: { bars: 1, play: { one: 'C4:4', two: 'E4:4', three: 'G4:4', four: 'C5:4' } },
        B: { like: 'A' },
      },
      form: 'A B A',
    })
    const whole = ['dark', 'dry', 'clean', 'narrow', 'one_loudness', 'all_play'] as const
    for (const code of whole) expect(remarked(report, code)).not.toHaveProperty('at')
    expect(reportText(report)).not.toContain(' at 0:')
  })

  it('has no time where it is a habit of a part, and true of all that it plays', async () => {
    const free = { follow: 'chords', rhythm: FREE.slice(0, 8).join(' ') }
    const { report } = await reporter.of(
      piano(
        { A: { bars: 8, chords: 'Am | F', play: { keys: free, drum: { steps: 'x...' } } } },
        { parts: { keys: 'felt-piano', drum: { sound: 'hit', role: 'kick' } }, form: 'A A' },
      ),
    )
    for (const code of ['struck_at_once', 'one_touch', 'no_figure', 'bare'] as const) {
      const { parts, ...its } = remarked(report, code)
      expect(parts).toEqual(['keys'])
      expect(its).not.toHaveProperty('at')
    }
  })
})

// --- After the last sound ---------------------------------------------------------------

describe('a time in a section that goes on after the last sound of a piece', () => {
  /** Bars of one note, the last of which is over after a beat. */
  const short = (count: number, note: string): string =>
    line(count, (bar) => (bar < count ? `${note}:4` : `${note}:1 r:3`))
  const parts = { one: 'soft' }

  it.each<[code: ProblemCode | RemarkCode, from: number, document: JsonObject]>([
    [
      ...(['same_again', 16] as const),
      {
        ...{ parts, form: 'A A A' },
        sections: { A: { bars: 4, play: { one: 'C4:4 | r:4 | r:4 | r:4' } } },
      },
    ],
    [
      ...(['one_bar', 22] as const),
      { parts, sections: { A: { bars: 14, play: { one: line(14, () => 'C4:1 r:3') } } } },
    ],
    [
      ...(['hidden_part', 0] as const),
      {
        parts: { pad: { sound: 'soft', level: -4 }, cover: { sound: 'cover', level: 12 } },
        sections: { A: { bars: 4, play: { pad: short(4, 'C4'), cover: short(4, 'D4') } } },
      },
    ],
    [
      ...(['crowded_low_end', 0] as const),
      {
        parts: { low: { sound: 'low', level: 6 }, bass: 'deep' },
        sections: { A: { bars: 4, play: { low: short(4, 'C4'), bass: short(4, 'C4') } } },
      },
    ],
  ])('ends where that does: %s', async (code, from, document) => {
    const { report } = await reporter.of({ tempo: 120, ...document })
    const said = [...report.problems, ...report.remarks].find((each) => each.code === code)
    const [{ seconds, lasts = 0 }] = timesOf(report, said ?? {})
    expect(seconds).toBe(from)
    expect(seconds + lasts).toBeCloseTo(Math.floor(report.whole.seconds * 10) / 10, 6)
    // The last bar itself goes on for more than a second after it.
    expect(report.piece?.sections.at(-1)?.endSec).toBeGreaterThan(report.whole.seconds + 1)
  })

  it('ends there too where it only came near to being a problem', async () => {
    // One bar alone is covered, the last.
    const { report } = await reporter.of({
      ...{ tempo: 120, parts: { pad: 'soft', cover: { sound: 'cover', level: 12 } } },
      sections: {
        A: { bars: 4, play: { pad: 'r:4 | r:4 | r:4 | C4:1 r:3', cover: short(4, 'D4') } },
      },
    })
    expect(problemsIn(report)).toEqual([])
    expect(report.close?.map(({ code }) => code)).toEqual(['hidden_part'])
    const [{ seconds, lasts = 0 }] = timesOf(report, report.close?.[0] ?? {})
    expect(seconds).toBe(6)
    expect(seconds + lasts).toBeCloseTo(Math.floor(report.whole.seconds * 10) / 10, 6)
    expect(report.piece?.sections.at(-1)?.endSec).toBeGreaterThan(report.whole.seconds + 1)
  })

  it('is left out where all of it comes after that', async () => {
    // Nothing is left of the fourth time.
    const level = goes(0, 0, 24, 0, 24, -60, 32, -60)
    const { report } = await reporter.of({
      ...{ tempo: 120, parts: { one: { sound: 'soft', moves: { level } } } },
      sections: { A: { bars: 2, play: { one: 'C4:4 | r:4' } } },
      ...{ form: 'A A A A', mix: { moves: { level } } },
    })
    const at = timesOf(report, remarked(report, 'same_again'))
    expect(at.map(({ seconds, bar }) => [seconds, bar])).toEqual([[8, 5]])
    expect(at[0].lasts).toBeLessThan(2.5)
  })

  it('is none where that is so of every time of it', async () => {
    const { report } = await reporter.of({
      ...{ tempo: 120, parts: { one: 'soft', two: { sound: 'high', level: -60 } } },
      sections: {
        A: {
          bars: 4,
          play: { one: 'C4:4 | r:4 | r:4 | r:4', two: 'r:4 | r:4 | r:4 | C4:4' },
        },
      },
      mix: { moves: { level: goes(0, 0, 8, 0, 8, -60, 16, -60) } },
    })
    expect(report.whole.seconds).toBeLessThan(6)
    const silent = only(report, 'silent_part')
    expect(silent.parts).toEqual(['two'])
    expect(silent).not.toHaveProperty('at')
  })
})

// --- Sounds with no bars --------------------------------------------------------------

const sound = async (
  seconds: number,
  at: (sec: number) => number,
  round = false,
): Promise<Report> =>
  (await reportSound('a sound', { audio: take(seconds, at), round }, { sliceMs: 0 })).report
/** What is heard from one second to another, let in and out. */
const within =
  (from: number, to: number, heard: (sec: number) => number) =>
  (sec: number): number =>
    sec < from || sec >= to ? 0 : heard(sec) * Math.min(1, (sec - from) / 0.01, (to - sec) / 0.01)
const added =
  (...all: readonly ((sec: number) => number)[]) =>
  (sec: number): number =>
    all.reduce((sum, each) => sum + each(sec), 0)

describe('a sound from anywhere', () => {
  it('has the second at which it was cut off, and says so in its text', async () => {
    const cut = (sec: number): number => Math.max(-1, Math.min(1, tone(330, 1.5)(sec)))
    const report = await sound(
      8,
      added(within(0, 2.5, tone(330, 0.3)), within(2.5, 2.6, cut), within(2.6, 8, tone(330, 0.3))),
    )
    const [first, ...others] = only(report, 'clipped').at ?? []
    expect(others).toEqual([])
    expect(first.seconds).toBeGreaterThanOrEqual(2.5)
    expect(first.seconds + (first.lasts ?? 0)).toBeLessThanOrEqual(2.61)
    expect(first).not.toHaveProperty('bar')
    expect(reportText(report)).toMatch(/clipped: .*, at 2\.5 s\n/)
  })

  /** A soft tone that is far over full scale for some stretches, and cut off there. */
  const cutOff =
    (...stretches: readonly (readonly [from: number, to: number])[]) =>
    (sec: number): number => {
      const isOver = stretches.some(([from, to]) => sec >= from && sec < to)
      return Math.max(-1, Math.min(1, tone(330, isOver ? 1.5 : 0.1)(sec)))
    }

  it('has the times at which it was cut off most, two seconds apart at least', async () => {
    const stretches = cutOff([1, 1.08], [4, 5], [7, 7.03], [10, 10.05])
    const report = await sound(12, within(0, 12, stretches))
    const at = only(report, 'clipped').at ?? []
    // All of the fifth second is as bad, and one time of it is enough.
    expect(at.map(({ seconds }) => Math.floor(seconds))).toEqual([4, 1, 10])
    expect(reportText(report)).toMatch(/clipped: .*, worst at 4\.\d s\n/)
  })

  it('has its last two seconds where it stops, and all of it where it is shorter', async () => {
    const long = await sound(5, tone(330, 0.5))
    expect(only(long, 'cut_ending').at).toEqual([{ seconds: 3, lasts: 2 }])
    const short = await sound(1, tone(330, 0.5))
    expect(only(short, 'cut_ending').at).toEqual([{ seconds: 0, lasts: 1 }])
    // In the text it stops when it does, and not where one begins to listen for that.
    for (const [report, end] of [
      [long, '5.0 s'],
      [short, '1.0 s'],
      [await sound(70, tone(330, 0.5)), '1:10'],
    ] as const) {
      expect(reportText(report)).toContain(` under its loudest, with no end to it, at ${end}\n`)
    }
  })

  it('has the last two seconds of what is heard where it does not die away', async () => {
    const report = await sound(16, within(0, 12, tone(330, 0.3)))
    expect(remarked(report, 'sudden_end').at).toEqual([{ seconds: 10, lasts: 2 }])
  })

  it('has the silence before it, and every long one inside it with the longest first', async () => {
    const heard = tone(330, 0.3)
    const report = await sound(
      20,
      added(within(1.5, 3, heard), within(7, 9, heard), within(15, 20, heard)),
    )
    expect(remarked(report, 'silence_before').at).toEqual([{ seconds: 0, lasts: 1.5 }])
    const inside = remarked(report, 'silence_inside')
    expect(inside.said).toBe('it is silent for 6 seconds from 0:09')
    expect(inside.at).toEqual([
      { seconds: 9, lasts: 6 },
      { seconds: 3, lasts: 4 },
    ])
  })

  it('has both ends of the silence over which it goes round', async () => {
    const report = await sound(12, within(2, 10, tone(330, 0.3)), true)
    expect(remarked(report, 'silence_inside').at).toEqual([
      { seconds: 10, lasts: 2 },
      { seconds: 0, lasts: 2 },
    ])
  })

  it('has the second at which it goes over full scale between its samples', async () => {
    // A quarter of the rate, with every sample halfway to the peak of its wave.
    const over = (sec: number): number =>
      1.3 * Math.sin((Math.PI / 2) * Math.round(sec * 48_000) + Math.PI / 4)
    const heard = added(within(0, 8, tone(330, 0.05)), within(3, 3.1, over))
    const report = await sound(8, heard)
    expect(report.problems).toEqual([])
    const [first, ...others] = remarked(report, 'over_full_scale').at ?? []
    expect(others).toEqual([])
    expect(first.seconds).toBeGreaterThanOrEqual(3)
    expect(first.seconds).toBeLessThan(3.1)
    // Its first and its last sample are under it, and where it goes round what lies between them is not.
    const ends = (sec: number): number =>
      [0, 8 * 48_000 - 1].includes(Math.round(sec * 48_000)) ? 0.9 : 0
    for (const [round, seconds] of [
      [false, [3]],
      [true, [0, 3, 7]],
    ] as const) {
      const { at = [] } = remarked(await sound(8, added(heard, ends), round), 'over_full_scale')
      expect(at.map((each) => Math.floor(each.seconds)).sort()).toEqual(seconds)
    }
  })

  it('has its times in minutes where it lasts for one', async () => {
    const report = await sound(70, within(0, 70, cutOff([64, 64.05])))
    expect(reportText(report)).toMatch(/clipped: .*, at 1:04\n/)
  })
})

// --- What came near --------------------------------------------------------------------

describe('what came near to being a problem', () => {
  it('is in every report, also where nothing did', async () => {
    const { report } = await reporter.of(CLEAN_PIECES.alone)
    expect(report.close).toEqual([])
    expect((await sound(3, within(0, 3, tone(330, 0.3)))).close).toEqual([])
  })

  it('is not in the text', async () => {
    const { report } = await reporter.of(covered([3]))
    expect(reportText(report)).not.toMatch(/hidden_part|covered/)
  })

  /** Two parts in four bars, each of them one note a bar. */
  const both = (one: JsonObject, other: JsonObject, more: JsonObject = {}): JsonObject => ({
    parts: { one, other },
    sections: {
      A: {
        bars: 4,
        play: { one: line(4, () => 'C4:4'), other: line(4, () => 'C4:4') },
        ...more,
      },
    },
  })
  const HIT = line(4, () => 'C4:1 C4:1 C4:1 C4:1')
  /** So many bars twice, with nothing in the last so many beats of them. */
  const resting =
    (bars: number) =>
    (beats: number): JsonObject => ({
      ...{ tempo: 120, feel: STRICT, parts: { one: 'soft' }, form: 'A A' },
      sections: { A: { bars, play: { one: { notes: [[0, 4 * bars - beats, 'C4']] } } } },
    })
  /** What it is, how it is made with a figure, and the figure where nothing is near, where it nearly is one, and where it is one. */
  const NEAR: readonly (readonly [
    code: ProblemCode,
    of: (figure: number) => JsonObject,
    figures: readonly [none: number, near: number, wrong: number],
  ])[] = [
    ['silent_part', (to) => both({ sound: 'soft', level: to }, { sound: 'high' }), [-30, -34, -37]],
    [
      'far_part',
      (to) => both({ sound: 'soft' }, { sound: 'high' }, { moves: { 'one.level': to } }),
      [-13, -14, -16],
    ],
    ['crowded_low_end', (to) => both({ sound: 'low', level: to }, { sound: 'deep' }), [1, 2.5, 4]],
    // By how long the silence is, and by how much of the section.
    ['empty_section', resting(2), [5.2, 6, 6.6]],
    ['empty_section', resting(4), [7, 7.8, 8.6]],
    [
      'loudness_missed',
      (loudness) => ({
        parts: { one: 'hit' },
        sections: { A: { bars: 4, play: { one: HIT } } },
        mix: { loudness },
      }),
      [-29.6, -29.45, -29.2],
    ],
    [
      'hidden_part',
      (to) => ({
        parts: { one: { sound: 'soft' }, other: { sound: 'cover', level: to } },
        sections: {
          A: { bars: 4, play: { one: line(4, () => 'C4:4'), other: line(4, () => 'D4:4') } },
        },
      }),
      [6, 7.5, 9],
    ],
  ]

  it.each(NEAR)('is what comes near to %s, and says from where on it is one', async (...near) => {
    const [code, of, [none, nearly, wrong]] = near
    const nothing = (await reporter.of(of(none))).report
    expect([problemsIn(nothing), nothing.close]).toEqual([[], []])
    const { report } = await reporter.of(of(nearly))
    expect(problemsIn(report)).toEqual([])
    expect(report.close?.map((each) => each.code)).toEqual([code])
    const [close] = report.close ?? []
    expect(timesOf(report, close).length).toBeGreaterThan(0)
    expect(close.said).toMatch(
      / from \d+ on | over \d+|more than \d+ LU|under \d+%|with less than \d+ between them/,
    )
    expect((await reporter.of(of(wrong))).report.problems.map((each) => each.code)).toEqual([code])
  })

  it('is an end that is hardly one', async () => {
    /** A tone that falls to so many dB under its loudest and stops there. */
    const fallen = (db: number) => (sec: number) =>
      tone(330, 0.5)(sec) * 10 ** ((-db * sec) / 3 / 20)
    // The last twentieth of a second is heard a little louder than its end is.
    const near = await sound(3, fallen(32.5))
    expect(near.problems).toEqual([])
    expect(near.close).toEqual([
      {
        code: 'cut_ending',
        said: expect.stringMatching(
          /^it stops 3[0-2](\.\d)? dB under its loudest, and with less than 30 it would have no end$/,
        ) as string,
        at: [{ seconds: 1, lasts: 2 }],
      },
    ])
    expect((await sound(3, fallen(37))).close).toEqual([])
    expect(problemsIn(await sound(3, fallen(28)))).toEqual(['cut_ending'])
  })
})

// --- How a time is said ----------------------------------------------------------------

describe('the worst times', () => {
  const FOUR = {
    ...{ name: 'A', bars: 8, beatsPerBar: 4, pickup: 0, tempo: [120, 120] as const },
    ...{ chords: [], lines: new Map(), moves: [] },
  }
  const timeline = new Timeline([FOUR], false)
  const spot = (startSec: number, weight: number, more: Partial<Spot> = {}): Spot => ({
    ...{ startSec, endSec: startSec + 0.5, weight },
    ...more,
  })

  it('are three, by how much it holds there and then by when they come', () => {
    const where = [spot(8, 1), spot(2, 1), spot(4, 3), spot(12, 1), spot(6, 2)]
    expect(worstOf(where, timeline).map(({ seconds }) => seconds)).toEqual([4, 6, 2])
  })

  it('are in a bar of their own each, and where there are none two seconds from each other', () => {
    const where = [spot(4, 5), spot(5, 4), spot(5.9, 3), spot(6, 2), spot(9, 1)]
    expect(worstOf(where, timeline).map(({ bar }) => bar)).toEqual([3, 4, 5])
    expect(worstOf(where).map(({ seconds }) => seconds)).toEqual([4, 6, 9])
  })

  it('are the worst of all, then the worst of each other section, and then what is left', () => {
    // Four sections of 16 seconds each, the first of which comes again.
    const form = ['A', 'B', 'A', 'C'].map((name) => ({ ...FOUR, name }))
    const four = new Timeline(form, false)
    const times = (...where: readonly Spot[]): number[] =>
      worstOf(where, four).map(({ seconds }) => seconds)
    const inA = [spot(2, 9), spot(6, 8), spot(34, 7)]
    expect(times(...inA, spot(20, 3), spot(52, 5))).toEqual([2, 52, 20])
    expect(times(...inA, spot(20, 3), spot(24, 4))).toEqual([2, 24, 6])
    expect(times(...inA)).toEqual([2, 6, 34])
    // Before the first section and after the last it is in none, and comes by how bad it is.
    const led = new Timeline(
      form.map((each, n) => (n === 0 ? { ...each, pickup: 2 } : each)),
      false,
    )
    const where = [spot(0.2, 9), spot(3, 8), spot(66, 7), spot(21, 1)]
    expect(worstOf(where, led).map(({ section }) => section)).toEqual([undefined, 'A', 'B'])
    expect(worstOf(where.slice(1), led).map(({ section }) => section)).toEqual([
      ...['A', 'B', undefined],
    ])
  })

  it('come with every section that they are of, in the order in which those are played', () => {
    const form = ['A', 'B', 'C', 'D', 'A'].map((name) => ({ ...FOUR, name }))
    const its: Remark = { code: 'low_thirds', said: 'it blurs' }
    const where = [spot(52, 9), spot(20, 7), spot(66, 5), spot(36, 3), spot(37, 2)]
    const { at = [], sections } = withSections({ its, where }, new Timeline(form, false))
    expect(at.map(({ section }) => section)).toEqual(['D', 'B', 'A'])
    expect(sections).toEqual(['B', 'C', 'D', 'A'])
  })

  it('are in tenths of a second that lie inside what they are of', () => {
    expect(worstOf([spot(1.2345, 1, { endSec: 1.98 })])).toEqual([{ seconds: 1.3, lasts: 0.6 }])
    expect(worstOf([spot(1.2, 1, { endSec: 1.9 })])).toEqual([{ seconds: 1.2, lasts: 0.7 }])
    // What is over before a whole one has passed is told by the one it begins in.
    expect(worstOf([spot(1.27, 1, { endSec: 1.37 })])).toEqual([{ seconds: 1.2, lasts: 0.1 }])
    expect(worstOf([spot(1.3, 1, { endSec: 1.31 })])).toEqual([{ seconds: 1.3, lasts: 0.1 }])
    // And the last sample of a sound of eight seconds by its last.
    expect(worstOf([spot(8 - 1 / 48_000, 1, { endSec: 8 })])).toEqual([
      { seconds: 7.9, lasts: 0.1 },
    ])
  })

  it('have the bar that is played when they begin, also just after its line', () => {
    expect(worstOf([spot(2.01, 1, { endSec: 2.05 })], timeline)).toEqual([
      { seconds: 2, lasts: 0.1, section: 'A', bar: 2 },
    ])
    const slow = new Timeline([{ ...FOUR, tempo: [84, 84] as const }], false)
    // The second bar of four beats at 84 begins at 2.857 seconds.
    expect(worstOf([spot(2.86, 1, { endSec: 2.89 })], slow)).toEqual([
      { seconds: 2.8, lasts: 0.1, section: 'A', bar: 2 },
    ])
    // A sum that comes out a hair before a line is of the section that begins there.
    const two = new Timeline([FOUR, { ...FOUR, name: 'B' }], false)
    expect(worstOf([spot(16 - 1e-9, 1)], two)).toEqual([
      { seconds: 16, lasts: 0.5, section: 'B', bar: 9 },
    ])
  })

  it('are none of what begins just as the sound ends', () => {
    const its = { code: 'one_bar', said: 'one bar' } as const
    const where = [spot(7, 1, { endSec: 9 }), spot(8, 2, { endSec: 9 })]
    expect(heardIn({ its, where }, 8)).toEqual({ its, where: [spot(7, 1, { endSec: 8 })] })
  })

  it('are from where a stretch begins for as long as it goes on', () => {
    expect(worstOf([spot(2, 1, { endSec: 10 })], timeline)).toEqual([
      { seconds: 2, lasts: 8, section: 'A', bar: 2 },
    ])
  })

  it('have the beat of what is struck, and no bar past the last or before the first', () => {
    expect(worstOf([spot(3.6, 1, { beat: 7.25 })], timeline)).toEqual([
      { seconds: 3.6, lasts: 0.5, section: 'A', bar: 2, beat: 4.25 },
    ])
    expect(worstOf([spot(16.2, 1)], timeline)).toEqual([{ seconds: 16.2, lasts: 0.5 }])
    const led = new Timeline([{ ...FOUR, pickup: 2 }], false)
    expect(worstOf([spot(0.2, 1)], led)).toEqual([{ seconds: 0.2, lasts: 0.5 }])
  })
})

describe('the beat that something is struck on', () => {
  it('is to a quarter of one, and never one of the next bar', () => {
    const three = { name: 'A', bars: 2, beatsPerBar: 3, pickup: 0, tempo: [120, 120] as const }
    const timeline = new Timeline([{ ...three, chords: [], lines: new Map(), moves: [] }], false)
    // Half a second is a beat, and a bar has three of them.
    expect([0, 0.13, 0.26, 1.45, 1.5].map((sec) => strikesOn(sec, timeline).beat)).toEqual([
      ...[0, 0.25, 0.5, 2.75, 3],
    ])
  })

  it('is the first of the bar that begins so soon after it that a hand has only strayed from that', () => {
    const four = { bars: 2, beatsPerBar: 4, pickup: 0, chords: [], lines: new Map(), moves: [] }
    for (const tempo of [60, 97, 120, 180]) {
      const [A, B] = ['A', 'B'].map((name) => ({ ...four, name, tempo: [tempo, tempo] as const }))
      const [once, round] = [false, true].map((loop) => new Timeline([A, B], loop))
      const barSec = 240 / tempo
      const before = (bar: number, ms: number, timeline = once): readonly [number, number] => {
        const { startSec, beat } = strikesOn(bar * barSec - ms / 1000, timeline)
        return [startSec, beat]
      }
      for (const bar of [1, 2, 3]) {
        for (const ms of [1e-9, 1, 10, 29]) {
          expect(before(bar, ms)).toEqual([expect.closeTo(bar * barSec, 9), bar * 4])
          expect(before(bar, ms, round)).toEqual([expect.closeTo(bar * barSec, 9), bar * 4])
        }
        expect(before(bar, 31)).toEqual([bar * barSec - 0.031, bar * 4 - 0.25])
      }
      // After the last bar comes the first one again, also where it is the same, or none.
      expect(before(4, 10, round)).toEqual([0, 0])
      expect(before(1, 10, new Timeline([{ ...A, bars: 1 }], true))).toEqual([0, 0])
      expect(before(4, 10)).toEqual([4 * barSec - 0.01, 15.75])
      // Before the first comes what leads into it, which has no bar of its own.
      const led = new Timeline([{ ...A, pickup: 4 }], false)
      expect(before(1, 10, led)).toEqual([expect.closeTo(barSec, 9), 0])
      expect(before(1, 31, led)[1]).toBeCloseTo((-0.031 * tempo) / 60, 9)
    }
  })

  it('is the first of a piece, or of a section, where it comes a hair after that begins', () => {
    const four = { bars: 2, beatsPerBar: 4, pickup: 0, chords: [], lines: new Map(), moves: [] }
    for (let tempo = 60; tempo <= 180; tempo += 1) {
      const [A, B] = ['A', 'B'].map((name) => ({ ...four, name, tempo: [tempo, tempo] as const }))
      const timeline = new Timeline([A, B], false)
      // A peak that is struck there stands highest up to 30 ms later.
      for (let sample = 1; sample < 1440; sample += 47) {
        const struck = timeline.places.flatMap((place) => {
          const struck = strikesOn(place.startSec + sample / 48_000, timeline)
          return worstOf([{ ...struck, endSec: struck.startSec + 0.1, weight: 1 }], timeline)
        })
        const where = struck.map(({ section, bar, beat }) => [section, bar, beat])
        expect(where, `${sample} samples after it, at ${tempo} BPM`).toEqual([
          ['A', 1, 1],
          ['B', 3, 1],
        ])
      }
    }
  })
})

describe('a time as it is said', () => {
  it.each<[readonly Moment[] | undefined, string]>([
    [undefined, ''],
    [[], ''],
    [[{ seconds: 43.2, bar: 17, section: 'B' }], ', at 0:43 (bar 17)'],
    [
      [
        { seconds: 43.2, bar: 17 },
        { seconds: 3, bar: 2 },
      ],
      ', worst at 0:43 (bar 17)',
    ],
    [[{ seconds: 0.44 }], ', at 0.4 s'],
    [[{ seconds: 59.96 }], ', at 1:00'],
    [[{ seconds: 125 }, { seconds: 3 }], ', worst at 2:05'],
  ])('%j is "%s"', (at, said) => {
    expect(whenSaid({ code: 'clipped', at })).toBe(said)
  })

  it.each(['cut_ending', 'sudden_end'] as const)('is the very end, for %s', (code) => {
    // Its last seconds are what one has to hear for it, and it is wrong once they are over: bars after they begin.
    const at: Moment = { seconds: 43.2, lasts: 2, bar: 17 }
    expect(timeOf(code, at)).toBe('0:45')
    expect(whenSaid({ code: 'cut_ending', at: [at] })).toBe(', at 0:45')
    expect(timeOf('dark', at)).toBe('0:43 (bar 17)')
    // A short sound is told to the tenth, as anywhere.
    expect(timeOf(code, { seconds: 1.4, lasts: 2 })).toBe('3.4 s')
    expect(timeOf(code, { seconds: 1.4 })).toBe('1.4 s')
  })
})

describe('the text of a report', () => {
  it('has a time after what is wrong and before what answers it', async () => {
    const { report } = await reporter.changed(CLEAN_PIECES.station, level('stabs', 14))
    const [first, second] = reportText(report).split('\n').slice(1)
    expect(first).toMatch(/^1\. hidden_part: .* Hz, worst at 0:\d\d \(bar \d+\)$/)
    expect(second).toMatch(/^ {3}change: /)
  })

  it('has the worst time of each of three problems, and of nothing else that has one', async () => {
    const { report } = await reporter.changed(CLEAN_PIECES.station, level('stabs', 14))
    const times: Moment[] = [
      { seconds: 643.2, lasts: 4, section: 'B', bar: 117 },
      { seconds: 3, lasts: 4, section: 'A', bar: 2 },
    ]
    const said = 'as it was measured'
    const textAt = (at?: readonly Moment[]): string =>
      reportText({
        ...report,
        problems: Array.from({ length: 5 }, () => ({ ...report.problems[0], at })),
        remarks: [{ code: 'limited', said, at }],
        close: [{ code: 'silent_part', said, at }],
      })
    const worst = ', worst at 10:43 (bar 117)'
    expect(textAt(times).split(worst)).toHaveLength(4)
    expect(textAt(times).replaceAll(worst, '')).toBe(textAt())
  })
})
