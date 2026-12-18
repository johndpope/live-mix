// Faults that were planted in pieces with nothing wrong. Each has to be found
// and named, and each change the report names has to answer it: one that does
// not would send a model round in circles. What is good is in
// `report-clean.test.ts`.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { type ProblemCode } from '../report'
import { recording, take, tone } from './piece-support'
import { CLEAN_PIECES } from './report-pieces'
import { problemsIn, Reporter } from './report-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 60_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

/** A tone that goes on for as long as it is held. */
const hum = (id: string, hz: number, role: 'bass' | 'pad') =>
  recording(
    id,
    { seconds: 8, note: 60, takes: () => Promise.resolve([take(8, tone(hz, 0.2))]) },
    { role },
  )
const reporter = new Reporter(
  ...[hum('low', 60, 'bass'), hum('under it', 80, 'pad')],
  ...[hum('bass', 160, 'bass'), hum('pad', 147, 'pad'), hum('nothing', 0, 'pad')],
)

/** What is planted in a piece, and what has to be said of it. */
interface Planted {
  readonly piece: keyof typeof CLEAN_PIECES
  readonly what: string
  readonly change: JsonObject
  /** The code of the problem, and the part or the section it is of. */
  readonly found: `${ProblemCode} ${string}` | ProblemCode
  /** What else is wrong with it, which has an answer of its own. */
  readonly beside?: readonly `${ProblemCode} ${string}`[]
  /** What of that is left once this one is answered. */
  readonly left?: readonly `${ProblemCode} ${string}`[]
  /** The change that is named. */
  readonly answer: JsonObject
}

const level = (part: string, to: number): JsonObject => ({ parts: { [part]: { level: to } } })
const moves = (section: string, to: JsonObject): JsonObject => ({
  sections: { [section]: { moves: to } },
})
const ANY = expect.any(Number) as unknown as number
/** How a part steps back for the kick when nobody says how far. */
const AS_USUAL = { by: 'drums', voice: 'kick', down: 6, back: 0.5 }

const PLANTED: readonly Planted[] = [
  {
    piece: 'harbour',
    what: 'a part that is turned down out of hearing',
    change: level('bass', -40),
    found: 'silent_part bass',
    answer: level('bass', 0),
  },
  {
    piece: 'harbour',
    what: 'a part that is moved out of hearing',
    change: moves('A', { 'pad.level': -60 }),
    found: 'silent_part pad',
    answer: moves('A', { 'pad.level': null }),
  },
  {
    piece: 'harbour',
    what: 'a part that is far away in the section that is played most',
    change: moves('A', { 'pad.level': -25 }),
    found: 'far_part pad',
    answer: moves('A', { 'pad.level': null }),
  },
  {
    piece: 'harbour',
    what: 'a part behind a gate that never opens',
    change: {
      parts: {
        pad: { effects: ['auto-filter', { device: 'gate', params: { threshold: 0, range: -80 } }] },
      },
    },
    found: 'silent_part pad',
    answer: { parts: { pad: { effects: null } } },
  },
  {
    piece: 'harbour',
    what: 'a section of rests',
    change: {
      sections: { C: { bars: 4, play: { keys: 'r:4 | r:4 | r:4 | r:4' } } },
      form: 'A C B',
    },
    found: 'empty_section C',
    answer: { form: ['A', 'B'] },
  },
  {
    piece: 'harbour',
    what: 'a pad an octave too low, as strong as the bass',
    change: {
      parts: { pad: { level: 6 } },
      sections: { A: { play: { pad: { follow: 'chords', range: ['D1', 'D3'] } } } },
    },
    found: 'crowded_low_end pad',
    // Its A2 is a major seventh over the Bb1 of the bass, however thin it is cut. The E1 under its own F2 goes with the cut.
    beside: ['clash pad', 'clash_in_part pad'],
    left: ['clash pad'],
    answer: {
      parts: {
        pad: { effects: ['auto-filter', { device: 'parametric-eq', params: { lowCut: ANY } }] },
      },
    },
  },
  {
    piece: 'station',
    what: 'a bass that steps back and never comes back',
    change: { parts: { bass: { duck: { by: 'drums', down: 40, back: 4 } } } },
    found: 'silent_part bass',
    answer: { parts: { bass: { duck: AS_USUAL } } },
  },
  {
    piece: 'station',
    what: 'a part that steps back too far',
    change: { parts: { air: { duck: { by: 'drums', down: 36, back: 2 } } } },
    found: 'far_part air',
    answer: { parts: { air: { duck: AS_USUAL } } },
  },
  {
    piece: 'station',
    what: 'a part that covers another',
    change: level('stabs', 14),
    found: 'hidden_part air',
    answer: level('stabs', ANY),
  },
  {
    piece: 'waltz',
    what: 'a part that is too soft beside the rest',
    change: level('harp', -12),
    found: 'hidden_part harp',
    answer: level('harp', ANY),
  },
  {
    piece: 'waltz',
    what: 'a part whose group is too soft beside the rest',
    change: { parts: { harp: { group: 'high' } }, groups: { high: { level: -12.3 } } },
    found: 'hidden_part harp',
    answer: level('harp', ANY),
  },
  {
    piece: 'waltz',
    what: 'a grouped part, its group turned down out of hearing',
    change: { parts: { harp: { group: 'high' } }, groups: { high: { level: -40 } } },
    found: 'silent_part harp',
    answer: { groups: { high: { level: 0 } } },
  },
  {
    piece: 'harbour',
    what: 'a grouped part, its group moved out of hearing',
    change: {
      ...{ parts: { pad: { group: 'high' } }, groups: { high: {} } },
      ...moves('A', { 'high.level': -60 }),
    },
    found: 'silent_part pad',
    answer: moves('A', { 'high.level': null }),
  },
  {
    piece: 'harbour',
    what: 'a grouped part, moved far away with its group',
    change: {
      ...{ parts: { pad: { group: 'high' } }, groups: { high: {} } },
      ...moves('A', { 'high.level': -15, 'pad.level': -10 }),
    },
    found: 'far_part pad',
    answer: moves('A', { 'high.level': null, 'pad.level': null }),
  },
  {
    piece: 'harbour',
    what: 'a part that is moved out of hearing over the whole piece',
    change: { parts: { pad: { moves: { level: -60 } } } },
    found: 'silent_part pad',
    answer: { parts: { pad: { moves: { level: null } } } },
  },
  {
    piece: 'harbour',
    what: 'a grouped part, moved far away with its group over the whole piece',
    change: {
      parts: { pad: { group: 'high', moves: { 'pad.level': -10 } } },
      groups: { high: { moves: { level: -15 } } },
    },
    found: 'far_part pad',
    answer: {
      parts: { pad: { moves: { 'pad.level': null } } },
      groups: { high: { moves: { level: null } } },
    },
  },
  {
    piece: 'arcade',
    what: 'a part that a move over the whole piece hides wherever it plays',
    change: { parts: { arp: { moves: { level: -14 } } } },
    found: 'hidden_part arp',
    answer: moves('A', { 'arp.level': ANY }),
  },
  {
    piece: 'arcade',
    what: 'a part that a move hides in one of two sections',
    change: { sections: { B: { like: 'A', moves: { 'arp.level': -20 } } }, form: 'A B' },
    found: 'hidden_part arp',
    answer: moves('B', { 'arp.level': ANY }),
  },
  {
    piece: 'arcade',
    what: 'a part that a move hides wherever it plays',
    change: moves('A', { 'arp.level': -14 }),
    found: 'hidden_part arp',
    answer: moves('A', { 'arp.level': ANY }),
  },
  {
    piece: 'arcade',
    what: 'a part under its place that a move hides in one of two sections',
    change: {
      ...level('arp', -4),
      ...{ sections: { B: { like: 'A', moves: { 'arp.level': -16 } } }, form: 'A B' },
    },
    found: 'hidden_part arp',
    answer: moves('B', { 'arp.level': ANY }),
  },
  {
    piece: 'glasshouse',
    what: 'rain that is no more than a thought',
    change: level('rain', -18),
    found: 'hidden_part rain',
    answer: level('rain', ANY),
  },
  {
    piece: 'four',
    what: 'a tick that cannot be as loud as was asked',
    change: {
      parts: { kick: null, bass: null, chords: null, hats: null },
      sections: { A: { play: { kick: null, bass: null, chords: null, hats: null } } },
      mix: { loudness: -6, peak: -3 },
    },
    found: 'loudness_missed',
    answer: { mix: { loudness: ANY } },
  },
]

describe('a fault that was planted', () => {
  it.each(PLANTED)('in $piece: $what', async ({ piece, change, found, answer, ...more }) => {
    const { beside = [], left = [] } = more
    const planted = await reporter.changed(CLEAN_PIECES[piece], change)
    expect(problemsIn(planted.report)).toEqual([found, ...beside])
    const [problem] = planted.report.problems
    expect(problem.try).toEqual(answer)
    // It is written into a document, so no number in it is finer than a tenth.
    expect(JSON.stringify(problem.try)).not.toMatch(/\.\d\d/)
    expect(problemsIn(await reporter.answered(planted, problem))).toEqual(left)
  })
})

describe('a part that a move hides', () => {
  it('comes back up no further than it has to, counted from its own level', async () => {
    const backTo = async (own: number, move: number): Promise<number> => {
      const change = { ...level('arp', own), ...moves('A', { 'arp.level': move }) }
      const { report } = await reporter.changed(CLEAN_PIECES.arcade, change)
      const { sections } = report.problems[0].try as {
        sections: { A: { moves: { 'arp.level': number } } }
      }
      return sections.A.moves['arp.level']
    }
    // Both lie 14 dB under the place of the part, and are heard again from one height on.
    const [back, lower] = [await backTo(0, -14), await backTo(-4, -10)]
    expect(back).toBeGreaterThan(-14)
    expect(back).toBeLessThan(0)
    expect(lower).toBe(back + 4)
  })
})

describe('a part whose group is moved down further than it can be turned up', () => {
  it('is covered, and the group is named for it', async () => {
    const { report } = await reporter.changed(CLEAN_PIECES.waltz, {
      parts: { harp: { group: 'high' } },
      groups: { high: { level: 0 } },
      sections: { B: { like: 'A', moves: { 'high.level': -20 } } },
      form: 'A B',
    })
    expect(problemsIn(report)).toEqual(['hidden_part harp'])
    expect(report.problems[0]).not.toHaveProperty('try')
    expect(report.problems[0].how).toBe(
      'The group it is in, "high", is 20 dB down there, and no level of its own makes up for that: turn the group up',
    )
  })
})

describe('a piece that comes to nothing', () => {
  it('is said to be silent, and nothing more', async () => {
    const { report } = await reporter.of({
      parts: { it: 'nothing' },
      sections: { A: { bars: 2, play: { it: 'C4:4 | C4:4' } } },
    })
    expect(problemsIn(report)).toEqual(['silent'])
    expect(report.remarks).toEqual([])
  })
})

describe('two tones in one place', () => {
  /** Two parts that hold a note each in one section, and the first of them alone in another. */
  const both = (low: JsonObject, other: JsonObject, note = 'C4'): JsonObject => ({
    parts: { low, other },
    sections: {
      A: { bars: 2, play: { low: 'C4:4 | C4:4', other: `${note}:4 | ${note}:4` } },
      B: { bars: 2, play: { low: 'C4:4 | C4:4' } },
    },
    form: 'A B',
  })

  it('are one that covers the other, where and in which sections, until their levels are changed', async () => {
    // Sixteen dB over it: a pad belongs five under a bass. Its D lies at 165 Hz, beside 160.
    const planted = await reporter.of(
      both({ sound: 'bass', level: -9 }, { sound: 'pad', level: 12 }, 'D4'),
    )
    expect(problemsIn(planted.report)).toEqual(['hidden_part low'])
    const [problem] = planted.report.problems
    expect(problem).toMatchObject({ parts: ['low', 'other'], sections: ['A'] })
    expect(problem.said).toMatch(/^"low" is covered in A: 6\.\d% of its loudness is left/)
    expect(problem.said).toMatch(/most of it lost to "other" between 140 and 180 Hz$/)
    expect(problemsIn(await reporter.answered(planted, problem))).toEqual([])
  })

  it('are told apart by a part itself where a move alone cannot turn it up that far', async () => {
    const planted = await reporter.of(
      both({ sound: 'bass', level: -20 }, { sound: 'pad', level: 12 }, 'D4'),
    )
    expect(problemsIn(planted.report)).toEqual(['hidden_part low'])
    const [problem] = planted.report.problems
    expect(problem.try).toEqual({ ...level('low', ANY), ...moves('A', { 'low.level': 12 }) })
    expect(problemsIn(await reporter.answered(planted, problem))).toEqual([])
  })

  it('are told apart by the one that covers the other, however far its group is turned up', async () => {
    const tones = both({ sound: 'bass' }, { sound: 'pad', group: 'back' }, 'D4')
    const planted = await reporter.changed(tones, {
      ...{ groups: { back: { level: 12 } } },
      ...moves('A', { 'back.level': 12 }),
    })
    expect(problemsIn(planted.report)).toEqual(['hidden_part low'])
    const [problem] = planted.report.problems
    expect(problem.try).toEqual(level('other', ANY))
    expect(problemsIn(await reporter.answered(planted, problem))).toEqual([])
  })

  it('are beyond what a level does beside a third, and no group is named that is hardly down', async () => {
    const loud = { sound: 'pad', level: 12 }
    const [held, above] = ['C4:4 | C4:4', 'C#4:4 | C#4:4']
    const { report } = await reporter.of({
      parts: { low: { sound: 'bass', role: 'pad', group: 'soft' }, other: loud, third: loud },
      groups: { soft: { level: -1 } },
      sections: { A: { bars: 2, play: { low: held, other: above, third: above } } },
    })
    expect(problemsIn(report)).toEqual(['hidden_part low'])
    expect(report.problems[0]).not.toHaveProperty('try')
    expect(report.problems[0].how).toMatch(
      /^No level makes room for it: move one of them an octave away, or let "low" rest while "(other|third)" plays$/,
    )
  })

  it('are one that no cut-off takes out of the way of a bass, so that it has to be moved', async () => {
    const { report } = await reporter.of(both({ sound: 'low' }, { sound: 'under it', level: 6 }))
    expect(problemsIn(report)).toEqual(['crowded_low_end other'])
    expect(report.problems[0]).not.toHaveProperty('try')
    expect(report.problems[0].how).toBe('Lay it an octave higher: no cut-off leaves it its body')
  })
})
