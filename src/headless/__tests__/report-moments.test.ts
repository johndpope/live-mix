// When what a report says is heard. Each time has to lie where the thing it is
// of was put: a person who goes there and hears nothing wrong stops believing
// the rest.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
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
import { type Spot, strikesOn, whenSaid, worstOf } from '../report/moments'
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
    if (problem.sections) expect(problem.sections).toEqual(sections)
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

  it('has the clock and the bar of its worst time in the text', () => {
    expect(reportText(made.report)).toMatch(
      /1\. hidden_part: "pad" is covered in 2 bars of B: .* Hz, at 0:2[4-6] \(bar 1[12]\)\n/,
    )
  })

  it('is heard again once the change that is named is made', async () => {
    const problem = only(made.report, 'hidden_part')
    // What was turned up goes back down first.
    expect(problem.try).toEqual(level('cover', expect.any(Number) as unknown as number))
    expect(problemsIn(await reporter.answered(made, problem))).toEqual([])
  })

  it('is answered in words where a level would move the bars in which nothing is wrong', async () => {
    const { report } = await reporter.changed(
      covered([1, 2, 3, 4, 5, 6, 7, 8], {
        parts: { pad: { sound: 'soft', level: 0 }, cover: { sound: 'cover', level: -6 } },
      }),
      moves('B', { 'pad.level': steps(0, 0, -24, -24, 0) }),
    )
    const problem = only(report, 'hidden_part')
    expect(problem.said).toContain('is covered in 2 bars of B')
    expect(problem).not.toHaveProperty('try')
    expect(problem.how).toBe(
      'Make room for it there alone, with a move: "pad.level" goes up in those bars, or "cover.level" goes down',
    )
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

  it('is answered in words where it is covered in one section and in some bars of another', async () => {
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
    // It takes more than a level for what covers it, and the pad plays in all of A.
    expect(problem).not.toHaveProperty('try')
    expect(problem.how).toContain('Make room for it there alone')
  })

  it('is none while it comes in or goes, and is one where its level was put down', async () => {
    const beside = covered([1, 2, 3, 4, 5, 6, 7, 8], {
      parts: { pad: { sound: 'soft', level: 0 }, cover: { sound: 'cover', level: -6 } },
    })
    const moved = async (move: JsonValue): Promise<string[]> => {
      const { report } = await reporter.changed(beside, moves('B', { 'pad.level': move }))
      return problemsIn(report)
    }
    expect(await moved(0)).toEqual([])
    expect(await moved([-40, 0])).toEqual([])
    expect(await moved([0, -40])).toEqual([])
    expect(await moved(steps(0, 0, -24, -24, 0))).toEqual(['hidden_part pad'])
    // As good as taken out there, which nobody takes for covered.
    expect(await moved(steps(0, 0, -40, -40, 0))).toEqual([])
    expect(await moved(-40)).toEqual([])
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
  const ONE_LOUD = ['C4:4', 'C4:4', '[C4 E4 G4]:4', 'C4:4']
  const SHUT = { device: 'gate', params: { threshold: 0, range: -80 } }

  it('is missed most where it is made strongest, whatever is done to it there', async () => {
    const down = beside({ level: -40 }, ONE_LOUD, { moves: { 'one.level': steps(0, 0, -12, 0) } })
    const shut = beside({ effects: [SHUT] }, ONE_LOUD)
    for (const document of [down, shut]) {
      const { report, where } = await heldIn(document, 'silent_part')
      expect(where).toEqual([[0, 96]])
      expect(only(report, 'silent_part').at?.map(({ bar }) => bar)).toEqual([3])
    }
  })

  it('has no time in a bar in which it is heard', async () => {
    const moved = { moves: { 'one.level': steps(0, -6, -6, -6) } }
    const { report, where } = await heldIn(beside({ level: -32 }, EACH, moved), 'silent_part')
    expect(where).toEqual([[24, 96]])
    expect(only(report, 'silent_part').at?.map(({ bar }) => bar)).toEqual([3])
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

  it('is far away where its moves take most of it, and not where they leave it', async () => {
    const moved = { moves: { 'one.level': steps(-10, -40, -60, -40) } }
    const { report, where } = await heldIn(beside({}, EACH, moved), 'far_part')
    expect(where).toEqual([[24, 96]])
    expect(only(report, 'far_part').at?.map(({ bar }) => bar)).toEqual([3])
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
    const { report } = await reporter.of(two([4, 12, 6, 4], [0, -6, 2, 0]))
    expect(only(report, 'crowded_low_end').at?.map(({ bar }) => bar)).toEqual([3])
  })

  it('is so where the one is a little softer than the other, and not where both are soft or one plays alone', async () => {
    const { where } = await heldIn(
      two([8, 4, 4, -30], [0, 0, 0, -36], { form: 'A B' }),
      'crowded_low_end',
    )
    expect(where).toEqual([[0, 72]])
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

  it('is over with the piece where it is held into the next round', async () => {
    const { report } = await reporter.of(
      piano(
        {
          A: {
            bars: 2,
            play: {
              keys: {
                notes: [
                  [0, 4, 'C4'],
                  [6, 4, 'F#4'],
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
          bars: 2,
          play: {
            keys: {
              notes: [
                [0, 4, 'C2'],
                [0, 4, 'E2'],
                [4, 4, 'C2'],
                [4, 4, 'E2'],
                [4, 1, 'G2'],
              ],
            },
          },
        },
      }),
    )
    expect(remarked(report, 'low_thirds').at).toEqual([
      { seconds: 2, lasts: 2, section: 'A', bar: 2, beat: 1 },
      { seconds: 0, lasts: 2, section: 'A', bar: 1, beat: 1 },
    ])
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
        ...{ feel: STRICT, tempo: 120, parts: { one: 'hit', bed: 'soft' } },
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

  it('has the silence it begins with', async () => {
    const { report } = await reporter.of(piano({ A: { bars: 2, play: { keys: 'r:4 | C4:4' } } }))
    expect(remarked(report, 'silence_before').at).toEqual([
      { seconds: 0, lasts: 2, section: 'A', bar: 1 },
    ])
  })

  it('has no time where it is true of all of it', async () => {
    const { report } = await reporter.of({
      parts: { one: 'soft', two: 'soft', three: 'soft', four: 'soft' },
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
    [
      'empty_section',
      (rest) => ({
        ...{ tempo: 120, feel: STRICT, parts: { one: 'soft' } },
        sections: { A: { bars: 2, play: { one: { notes: [[0, 8 - rest, 'C4']] } } } },
        form: 'A A',
      }),
      [5.2, 6, 6.6],
    ],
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
    expect(close.said).toMatch(/ from \d+ on | over \d+|more than \d+ LU|under \d+%/)
    expect((await reporter.of(of(wrong))).report.problems.map((each) => each.code)).toEqual([code])
  })

  it('is an end that is hardly one', async () => {
    /** A tone that falls to so many dB under its loudest and stops there. */
    const fallen = (db: number) => (sec: number) =>
      tone(330, 0.5)(sec) * 10 ** ((-db * sec) / 3 / 20)
    // The last twentieth of a second is heard a little louder than its end is.
    const near = await sound(3, fallen(32.5))
    expect(near.problems).toEqual([])
    expect(near.close).toMatchObject([{ code: 'cut_ending', at: [{ seconds: 1, lasts: 2 }] }])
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

  it('are where in a stretch it holds most, when that is known', () => {
    const where = [spot(2, 1, { endSec: 10, worst: { startSec: 6, endSec: 8 } })]
    expect(worstOf(where, timeline)).toEqual([{ seconds: 6, lasts: 2, section: 'A', bar: 4 }])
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
    expect([0, 0.13, 0.26, 1.45, 1.5].map((sec) => strikesOn(sec, timeline))).toEqual([
      ...[0, 0.25, 0.5, 2.75, 3],
    ])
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
    expect(whenSaid(at)).toBe(said)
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
