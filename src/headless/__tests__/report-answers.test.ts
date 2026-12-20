// How far the change goes that a problem names, and what of a piece it is
// about. That such a change answers its problem in a whole piece is held in
// `report-planted.test.ts`. Here each is as much as it has to be and no more,
// and how much that is follows from tones that lie in one place.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { changePiece } from '../piece/change'
import { type Role } from '../piece/roles'
import { type Problem, type Report, reportText } from '../report'
import { rounded } from '../report/say'
import { recording, take, tone } from './piece-support'
import { hum, LEAD, level, plays, tones } from './report-claims'
import { CLEAN_PIECES } from './report-pieces'
import { type Made, problemsIn, Reporter } from './report-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 60_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

/**
 * Tones that lie in one band, each a little beside the others, so that together they are as strong
 * as their powers. None is as far as a half step from another, which would be a problem of its own.
 */
const NEAR = [990, 1000, 1010, 1020, 1005, 995, 1015]
const high = tone(500, 0.2)
const low = tone(80, 0.2)
/** Pads of a low tone and a softer one higher up, which is most of what a cut leaves of it. */
const TWO_TONES = {
  'low in its band': [70, 400, 0.05],
  'high in its band': [100, 400, 0.05],
  'at the edge of the low end': [110, 800, 0.1],
  'at the edge, with its body near it': [110, 250, 0.05],
} as const
const reporter = new Reporter(
  ...NEAR.map((hz) =>
    recording(`near ${hz}`, {
      seconds: 4,
      takes: () => Promise.resolve([take(4, tone(hz, 0.2))]),
    }),
  ),
  ...[hum('mid', 1000, 'lead'), hum('deep', 60, 'bass'), hum('as deep', 80, 'pad')],
  hum('high', 6300, 'pad'),
  recording(
    'high, and slow to come',
    {
      seconds: 8,
      takes: () =>
        Promise.resolve([take(8, (sec) => tone(6300, 0.2)(sec) * Math.min(1, sec / 3) ** 2)]),
    },
    { role: 'pad' },
  ),
  recording(
    'high, and then a rumble',
    {
      seconds: 8,
      // 43 dB under it, and so low that nobody hears it. A file is cut from 60 dB under its loudest on.
      takes: () =>
        Promise.resolve([take(8, (sec) => (sec < 1 ? tone(6300, 0.2) : tone(30, 0.0014))(sec))]),
    },
    { role: 'pad' },
  ),
  recording(
    'deep and high',
    { seconds: 4, takes: () => Promise.resolve([take(4, (sec) => low(sec) + high(sec))]) },
    { role: 'pad' },
  ),
  ...Object.entries(TWO_TONES).map(([name, [hz, above, height]]) => {
    const [lower, higher] = [tone(hz, 0.2), tone(above, height)]
    const both = take(4, (sec) => lower(sec) + higher(sec))
    return recording(
      name,
      { ...{ seconds: 4, note: 60 }, takes: () => Promise.resolve([both]) },
      { role: 'pad' },
    )
  }),
  recording(
    'deep, and then deeper',
    {
      seconds: 8,
      takes: () =>
        Promise.resolve([
          take(8, (sec) => (sec < 4 ? tone(105, 0.2) : tone(76, 0.3))(sec) + high(sec) / 2),
        ]),
    },
    { role: 'pad' },
  ),
  recording(
    'deep, and then soft and high',
    {
      ...{ seconds: 16, note: 60 },
      takes: () => Promise.resolve([take(16, (sec) => (sec < 4 ? low(sec) : 0) + high(sec) / 10)]),
    },
    { role: 'pad' },
  ),
)

/** Two bars of a recording. What plays a piece of one goes along with nothing. */
const ALL_OF_IT = { cut: '0s-4s', at: [0] }

/** Parts in one place, each with its role and its level: none of them goes along with another. */
const crowd = (parts: Readonly<Record<string, readonly [Role, number]>>): JsonObject =>
  Object.fromEntries(
    Object.entries(parts).map(([name, [role, at]], n) => [
      name,
      { sound: `near ${NEAR[n]}`, role, level: at },
    ]),
  )
const allPlay = (...parts: readonly string[]): JsonObject =>
  Object.fromEntries(parts.map((name) => [name, ALL_OF_IT]))

/** What puts an echo of all that sounds in the place of it. */
const ECHO_ALONE = {
  mix: { effects: [{ device: 'delay', params: { timeSec: 0.3, feedback: 0, mix: 1 } }] },
}

/** How the table of the parts has the pad beside the others. */
const heardAs = (report: Report): string | undefined =>
  /^pad \|.*$/m.exec(reportText(report))?.[0].split(' | ')[4]

/** The one problem of a piece, once the change it names has left the piece with none. */
async function answered(document: JsonObject): Promise<Problem> {
  const made = await reporter.of(document)
  const [problem, ...more] = made.report.problems
  expect(more).toEqual([])
  expect(problemsIn(await reporter.answered(made, problem))).toEqual([])
  return problem
}

/** What a piece is answered with, one change after the other, until nothing is wrong with it. */
async function answers(document: JsonObject): Promise<JsonObject[]> {
  const changes: JsonObject[] = []
  let made = await reporter.of(document)
  while (made.report.problems.length > 0 && changes.length < 3) {
    const { try: change } = made.report.problems[0]
    if (!change) break
    changes.push(change)
    made = await reporter.changed(made.document, change)
  }
  expect(problemsIn(made.report)).toEqual([])
  return changes
}

// What is left of a tone beside others in its place follows from how much power
// it has beside them. Six dB under them it keeps ten and a half in a hundred of
// its loudness, which is one and a half times the least there has to be.

describe('a part that is covered', () => {
  it('is measured where it is covered most, and turned up until it is heard in every section', async () => {
    // The place of a pad is 7 dB under that of a lead, and 10.5 under a lead and a voice together.
    const parts = crowd({ lead: ['lead', 0], voice: ['voice', 0], pad: ['pad', -3] })
    const beside = { bars: 2, play: allPlay('lead', 'pad') }
    const problem = await answered(
      tones(parts, {
        sections: {
          ...{ A: beside, B: { bars: 2, play: allPlay('lead', 'voice', 'pad') }, C: beside },
        },
        form: 'A B C',
      }),
    )
    expect(problem).toMatchObject({ code: 'hidden_part', parts: ['pad', 'voice'] })
    expect(problem.sections).toEqual(['A', 'B', 'C'])
    // At 13.5 dB under them it keeps 3.3 in a hundred. In A and C, at 10, it keeps nearly 6.
    expect(problem.measured).toBeCloseTo(0.033, 2)
    expect(problem.try).toEqual(level('pad', 5))
  })

  it('is measured where it lacks most of what has to be left, which is less of it in a crowd', async () => {
    // Beside five others it is enough when 5.5 in a hundred are left of a pad, and beside one it
    // takes 7. So the 4.8 that are left of this one in A are further from that than the 4.3 in B.
    const others = {
      voice: ['voice', -8],
      chords: ['chords', -2],
      pluck: ['pluck', -2],
      bell: ['bell', -1],
      drone: ['drone', 1],
    } as const
    const parts = crowd({ lead: ['lead', 0], pad: ['pad', -4], ...others })
    const problem = await answered(
      tones(parts, {
        sections: {
          A: { bars: 2, play: allPlay('lead', 'pad') },
          B: { bars: 2, play: allPlay('pad', ...Object.keys(others)) },
        },
        form: 'A B',
      }),
    )
    expect(problem).toMatchObject({ code: 'hidden_part', parts: ['pad', 'lead'], wanted: 0.07 })
    expect(problem.sections).toEqual(['A', 'B'])
    expect(problem.measured).toBeCloseTo(0.048, 2)
  })

  it('goes back to its place, and what covers it to its own, where neither is enough by itself', async () => {
    // A pad lies 3 dB under chords, which is enough. This one was turned down, and the chords were turned up.
    const parts = crowd({ chords: ['chords', 8], pad: ['pad', -8] })
    const { try: change } = await answered(tones(parts, {}, { play: allPlay('chords', 'pad') }))
    expect(change).toEqual({ parts: { pad: { level: 0 }, chords: { level: 0 } } })
  })

  it('goes 6 dB over its place at the most, and what covers it most comes down by 6 at the most', async () => {
    // A texture has to be 12 dB under what is in its place, since it only colours the air. This one
    // lies 14 dB under the whole then, and the others come to 0.9 under it, a third of it the drums.
    const others = { drums: ['drums', 1], chords: ['chords', 4], pluck: ['pluck', 5] } as const
    const under = (more: Parameters<typeof crowd>[0]): JsonObject => {
      const parts = crowd({ ...others, ...more, air: ['texture', 0] })
      return tones(parts, {}, { play: allPlay(...Object.keys(parts)) })
    }
    const { try: change } = await answered(under({}))
    expect(change).toEqual({
      parts: { air: { level: 6 }, drums: { level: expect.any(Number) as number } },
    })
    const { drums } = (change as { parts: Record<string, { level: number }> }).parts
    expect(drums.level).toBeGreaterThanOrEqual(-6)
    expect(drums.level).toBeLessThanOrEqual(-2)

    // With a fourth beside them they come to more than that without the drums.
    const { report } = await reporter.of(under({ bell: ['bell', 6] }))
    expect(problemsIn(report)).toEqual(['hidden_part air'])
    expect(report.problems[0]).not.toHaveProperty('try')
    expect(report.problems[0].how).toMatch(/^No level makes room for it/)
  })

  it('is covered as far as it is soft where it is sent to a room, however much sounds that is of no part', async () => {
    // Two parts that play the very same tone come to twice as much as the two of them by themselves.
    const same = { sound: `near ${NEAR[0]}`, level: 0 } as const
    const parts = {
      ...{ lead: { ...same, role: 'lead' }, voice: { ...same, role: 'voice' } },
      pad: { sound: `near ${NEAR[1]}`, role: 'pad', level: -12, send: { hall: -8 } },
    } as const
    const problem = await answered(
      tones(parts, { spaces: { hall: 'hall-reverb' } }, { play: allPlay('lead', 'voice', 'pad') }),
    )
    expect(problem).toMatchObject({ code: 'hidden_part', parts: ['pad', expect.any(String)] })
    expect(problem.measured).toBeLessThan(0.01)
    expect(problem.try).toEqual(level('pad', 6))
  })

  it('is heard for all that its room gives back of it, also of one that is turned up', async () => {
    const parts = {
      lead: { sound: `near ${NEAR[0]}`, role: 'lead' },
      pad: { sound: `near ${NEAR[1]}`, role: 'pad', send: { hall: -12 } },
    } as const
    const heardAt = async (roomLevel: number): Promise<number> => {
      const spaces = { hall: { device: 'hall-reverb', level: roomLevel } }
      const { report } = await reporter.of(
        tones(parts, { spaces }, { play: allPlay('lead', 'pad') }),
      )
      return report.piece?.parts.find(({ name }) => name === 'pad')?.heard ?? NaN
    }
    // Turned up by 12 dB it gives back as much of the pad as there is without it: twice as much in all, to the power of 0.7.
    expect((await heardAt(12)) / (await heardAt(0))).toBeGreaterThan(1.4)
  })

  it('is turned up as far as ever where an echo over the whole is all that is heard', async () => {
    const parts = crowd({ lead: ['lead', 0], pad: ['pad', -3] })
    const document = tones(parts, {}, { play: allPlay('lead', 'pad') })
    const { try: change } = await answered(document)
    const problem = await answered(changePiece(document, ECHO_ALONE).document)
    expect(problem).toMatchObject({ code: 'hidden_part', parts: ['pad', 'lead'], try: change })
  })

  it('is told of once with what goes along with it, and by itself where that rests', async () => {
    const parts = {
      ...LEAD,
      first: { sound: 'mid', role: 'chords', level: -9.5 },
      second: { sound: 'mid', role: 'chords', level: -9.5 },
    } as const
    const { report } = await reporter.of(
      tones(parts, {
        sections: {
          A: { bars: 2, play: { lead: 'C4:8', first: 'C#4:8', second: 'C#4:8' } },
          B: { bars: 2, play: { lead: 'C4:8', second: 'C#4:8' } },
        },
        form: 'A B',
      }),
    )
    expect(report.problems.map((each) => [each.code, each.parts, each.sections])).toEqual([
      ['hidden_part', ['first', 'lead'], ['A']],
      ['hidden_part', ['second', 'lead'], ['B']],
    ])
    expect(report.problems[0].said).toMatch(/^"first", with "second" along, is covered in A:/)
  })

  it('is lost to what takes most of all that goes along with it, and where that lies', async () => {
    // One tune in two places, each under a pad of its own. Most of it is in the higher one.
    const parts = {
      tune: { sound: 'mid', role: 'lead', level: -18 },
      double: { sound: 'high', role: 'lead', level: -10 },
      over: { sound: 'mid', role: 'pad', level: 7 },
      above: { sound: 'high', role: 'pad', level: 7 },
    } as const
    const play = { tune: 'C4:8', double: 'C4:8', over: 'C#4:8', above: 'C#4:8' }
    const problem = await answered(tones(parts, {}, { play }))
    expect(problem).toMatchObject({ code: 'hidden_part', parts: ['tune', 'above'] })
    expect(problem.said).toMatch(/^"tune", with "double" along, .* lost to "above" between 5\.6k/)
  })

  it('is told of in a section where it is far down, and passed over where it is as good as taken out', async () => {
    /** A pad beside the lead for two bars, and then so far down for eight. */
    const down = async (by: number): Promise<string[]> => {
      const { report } = await reporter.of(
        tones(
          { ...LEAD, pad: { sound: 'mid', role: 'pad', level: 4 } },
          {
            sections: {
              A: { bars: 2, play: { lead: 'C4:8', pad: 'C#4:8' } },
              B: {
                bars: 8,
                play: { lead: 'C4:32', pad: 'C#4:32' },
                moves: { 'pad.level': by },
              },
            },
            form: 'A B',
          },
        ),
      )
      return report.problems.map(({ code, sections }) => [code, ...(sections ?? [])].join(' '))
    }
    // It is taken out where it lies 60 dB under where it is highest.
    expect(await down(-59)).toEqual(['hidden_part B'])
    expect(await down(-61)).toEqual([])
  })
})

describe('a part that its effects leave nothing of', () => {
  it('loses what moves in them along with them, and moves on as it did in all else', async () => {
    const shut = { device: 'gate', params: { threshold: 0, range: -80 } }
    const air = {
      ...{ sound: 'high', effects: ['auto-filter', shut] },
      moves: { 'auto-filter.cutoffHz': [2000, 8000], level: [-3, 0] },
    }
    const problem = await answered(
      tones({ ...LEAD, air }, {}, { moves: { 'air.resonance': 0.6, 'air.pan': [-0.5, 0.5] } }),
    )
    expect(problem).toMatchObject({ code: 'silent_part', parts: ['air'] })
    expect(problem.try).toEqual({
      sections: { A: { moves: { 'air.resonance': null } } },
      parts: { air: { effects: null, moves: { 'auto-filter.cutoffHz': null } } },
    })
  })
})

describe('a part that steps back too far', () => {
  it.each(['kick', 'snare'])(
    'goes on stepping back for the %s, and for no other drum',
    async (voice) => {
      const parts = {
        ...{ ...LEAD, drums: { sound: 'drum-kit' } },
        air: { sound: 'high', duck: { by: 'drums', voice, down: 30, back: 4 } },
      }
      const beats = { steps: { kick: 'x.......x.......', snare: 'x...x...x...x...' } }
      const problem = await answered(
        tones(parts, {}, { play: { lead: 'C4:8', drums: beats, air: 'C4:8' } }),
      )
      expect(problem).toMatchObject({ code: 'far_part', parts: ['air'] })
      expect(problem.try).toEqual({
        parts: { air: { duck: { by: 'drums', voice, down: 6, back: 0.5 } } },
      })
    },
  )

  it('goes on stepping back for each of several, and is told of all of them', async () => {
    const parts = {
      ...{ ...LEAD, drums: { sound: 'drum-kit' } },
      air: { sound: 'high', duck: { by: ['lead', 'snare', 'kick'], down: 30, back: 4 } },
    }
    const beats = { steps: { kick: 'x.......x.......', snare: 'x...x...x...x...' } }
    const problem = await answered(
      tones(parts, {}, { play: { lead: 'C4:8', drums: beats, air: 'C4:8' } }),
    )
    expect(problem).toMatchObject({ code: 'far_part', parts: ['air'] })
    expect(problem.said).toContain('stepping back for "lead" and "drums" takes')
    expect(problem.try).toEqual({
      parts: {
        air: { duck: { by: ['lead', 'drums.snare', 'drums.kick'], down: 6, back: 0.5 } },
      },
    })
  })

  /** Moved down where no drum is struck, and stepping back for one where nothing moves it. */
  const inTurns = (move: number, down: number, more: JsonObject = {}): JsonObject =>
    tones(
      {
        ...{ ...LEAD, drums: { sound: 'drum-kit' } },
        air: { sound: 'high', duck: { by: 'drums', down, back: 4 } },
      },
      {
        sections: {
          A: { bars: 2, play: { lead: 'C4:8', air: 'C4:8' }, moves: { 'air.level': move } },
          B: {
            ...{ bars: 2, ...more },
            play: { lead: 'C4:8', air: 'C4:8', drums: { steps: { kick: 'x...x...x...x...' } } },
          },
        },
        form: 'A B',
      },
    )

  it('is as far away where it does so at some times and is moved down at the others', async () => {
    const problem = await answered(inTurns(-24, 30))
    expect(problem).toMatchObject({ code: 'far_part', parts: ['air'] })
    // By itself either of the two takes 3 dB, since it is untouched for the other half.
    expect(problem.measured).toBeLessThan(-20)
    expect(problem.said).toMatch(
      /^"air" is far away most of the time: its moves and stepping back for "drums" take 2\d dB from it over the whole piece$/,
    )
  })

  it.each<[string, [number, number, number], string, number]>([
    [
      'its moves where these are enough by themselves',
      [-20, 6, -16],
      'its moves take 18 dB',
      -17.5,
    ],
    [
      'both where its moves by themselves only come near',
      [-14, 10, -14],
      'its moves and stepping back for "drums" take 16 dB',
      -16.5,
    ],
  ])('is told of with %s', async (_, [before, down, after], said, measured) => {
    const { report } = await reporter.of(inTurns(before, down, { moves: { 'air.level': after } }))
    expect(problemsIn(report)).toEqual(['far_part air'])
    expect(report.problems[0].said).toContain(`: ${said} from it over the whole piece`)
    expect(report.problems[0].measured).toBeCloseTo(measured, 1)
  })

  it.each<[string, [number, number, number], string]>([
    ['its moves where these come near by themselves', [-14, 1, -14], 'its moves take 14 dB'],
    [
      'both where neither does so by itself',
      [-13, 3, -13],
      'its moves and stepping back for "drums" take 14.1 dB',
    ],
  ])('comes near to being far away with %s', async (_, [before, down, after], said) => {
    const { report } = await reporter.of(inTurns(before, down, { moves: { 'air.level': after } }))
    expect(problemsIn(report)).toEqual([])
    expect(report.close?.map((close) => close.said)).toEqual([
      `${said} from "air" over the whole piece, and from 15 on it is far away`,
    ])
  })

  it('can be heard again after one of the two where both take it out of hearing', async () => {
    const problem = await answered(inTurns(-50, 60))
    expect(problem).toMatchObject({ code: 'silent_part', parts: ['air'] })
    expect(problem).toHaveProperty('try')
  })
})

describe('a part that is not heard', () => {
  it('is without its effects where they leave nothing of it, and without what a section moves in those', async () => {
    const problem = await answered(
      tones(
        {
          ...LEAD,
          pad: { sound: 'high', effects: [{ device: 'utility', params: { gainDb: -80 } }] },
        },
        {},
        { moves: { 'pad.utility.gainDb': [-80, -70], 'pad.level': [0, -3] } },
      ),
    )
    expect(problem).toMatchObject({ code: 'silent_part', parts: ['pad'] })
    expect(problem.try).toEqual({
      parts: { pad: { effects: null } },
      sections: { A: { moves: { 'pad.utility.gainDb': null } } },
    })
  })

  it('comes back without the moves of its own level, and what else is moved stays', async () => {
    const moves = { 'pad.level': -60, 'pad.pan': [-1, 1], 'mix.level': [0, -3] }
    const problem = await answered(tones({ ...LEAD, pad: { sound: 'high' } }, {}, { moves }))
    expect(problem).toMatchObject({ code: 'silent_part', parts: ['pad'] })
    expect(problem.try).toEqual({ sections: { A: { moves: { 'pad.level': null } } } })
  })

  it('comes back from what takes most of it: its own level, that of its group, or its moves', async () => {
    const pad = { sound: 'high', group: 'air' }
    const down = (own: number, group: number, move: number): JsonObject =>
      tones(
        { ...LEAD, pad: { ...pad, level: own } },
        { groups: { air: { level: group } } },
        { moves: { 'pad.level': move } },
      )
    expect((await answered(down(-40, -5, -8))).try).toEqual(level('pad', 0))
    expect((await answered(down(-5, -40, -8))).try).toEqual({ groups: { air: { level: 0 } } })
    const still = { sections: { A: { moves: { 'pad.level': null } } } }
    expect((await answered(down(-5, -8, -40))).try).toEqual(still)
  })

  it('comes back from its own level and then from that of its group where neither is enough', async () => {
    const pad = { sound: 'high', group: 'air', level: -40 }
    const both = tones({ ...LEAD, pad }, { groups: { air: { level: -40 } } })
    expect(await answers(both)).toEqual([level('pad', 0), { groups: { air: { level: 0 } } }])
  })

  it('is told of with nothing to change in the part where that would not bring it back', async () => {
    // The pad lies two octaves over a filter that all of it goes through.
    const through = (frequency: number): JsonObject => {
      const filter = { device: 'filter', params: { type: 'Low pass', frequency } }
      return { mix: { effects: [filter, filter] } }
    }
    const pad = (at: number): JsonObject => ({ ...LEAD, pad: { sound: 'high', level: at } })
    for (const at of [0, -6]) {
      const { document, report } = await reporter.of(tones(pad(at), through(1500)))
      expect(problemsIn(report)).toEqual(['silent_part pad'])
      expect(report.problems[0]).not.toHaveProperty('try')
      expect(report.problems[0].how).toMatch(/^What is done to the whole takes it away/)
      const unfiltered = await reporter.changed(document, { mix: { effects: null } })
      expect(problemsIn(unfiltered.report)).toEqual([])
    }
    // Where the filter takes less of it than its own level does, or than its moves do, that is what brings it back.
    expect((await answered(tones(pad(-30), through(5000)))).try).toEqual(level('pad', 0))
    const moved = tones(pad(12), through(2400), { moves: { 'pad.level': -60 } })
    const still = { sections: { A: { moves: { 'pad.level': null } } } }
    expect((await answered(moved)).try).toEqual(still)
  })

  it('is told of with nothing to change in the part where the effects of its group take it away', async () => {
    const filter = { device: 'filter', params: { type: 'Low pass', frequency: 1500 } }
    const grouped = (at: number, effects: JsonValue[], more: JsonObject = {}): JsonObject =>
      tones(
        { lead: { sound: 'mid', group: 'both' }, pad: { sound: 'high', level: at, group: 'both' } },
        { groups: { both: { effects } }, ...more },
      )
    const shut = { device: 'utility', params: { gainDb: -80 } }
    const alone = { ...LEAD, pad: { sound: 'high', group: 'one' } }
    for (const [asked, by] of [
      [grouped(0, [filter, filter]), '"both"'],
      [grouped(-6, [filter, filter]), '"both"'],
      // Without one of the two it is heard, be it this one or that one.
      [grouped(0, [filter], { mix: { effects: [filter] } }), '"both"'],
      [tones(alone, { groups: { one: { effects: [shut] } } }), '"one"'],
      [grouped(0, ['utility'], { mix: { effects: [filter, filter] } }), 'the whole'],
    ] as const) {
      const { report } = await reporter.of(asked)
      expect(problemsIn(report)).toEqual(['silent_part pad'])
      expect(report.problems[0]).not.toHaveProperty('try')
      expect(report.problems[0].how).toContain(`What is done to ${by} takes it away`)
    }
    for (const heard of [
      grouped(0, ['utility']),
      grouped(0, [filter]),
      grouped(0, ['utility'], { mix: { effects: [filter] } }),
    ]) {
      expect(problemsIn((await reporter.of(heard)).report)).toEqual([])
    }
  })

  // Each of these hides the pad by itself: two filters two octaves under it that the whole goes
  // through, a shut group, a level of -40, a move down to that, and stepping back as far.
  const filter = { device: 'filter', params: { type: 'Low pass', frequency: 1500 } }
  const ofMix = { mix: { effects: [filter, filter] } }
  const ofGroup = { groups: { air: { effects: [{ device: 'utility', params: { gainDb: -80 } }] } } }
  const quiet = level('pad', -40)
  const moves = (down: number | null): JsonObject => ({
    sections: { A: { moves: { 'pad.level': down } } },
  })
  const ducks = (down: number, back: number): JsonObject => ({
    parts: { pad: { duck: { by: 'lead', down, back } } },
  })
  it.each<[string, JsonObject[], string, change?: JsonObject]>([
    ['of the mix', [ofMix], 'the whole'],
    ['of the mix, and its level', [ofMix, quiet], 'the whole', level('pad', 0)],
    [
      'of the mix, and the level of its group',
      [ofMix, { groups: { air: { level: -40 } } }],
      'the whole',
      { groups: { air: { level: 0 } } },
    ],
    ['of the mix, and its moves', [ofMix, moves(-40)], 'the whole', moves(null)],
    ['of the mix, and stepping back', [ofMix, ducks(40, 8)], 'the whole', ducks(6, 0.5)],
    ['of its group', [ofGroup], '"air"'],
    ['of its group, and its level', [ofGroup, quiet], '"air"', level('pad', 0)],
    ['of its group and the mix', [ofGroup, ofMix], '"air" and to the whole'],
    [
      'of its group and the mix, and its level',
      [ofGroup, ofMix, quiet],
      '"air" and to the whole',
      level('pad', 0),
    ],
  ])('is told all that takes it away: the effects %s', async (_, takers, by, change) => {
    const piece = tones(
      { ...LEAD, pad: { sound: 'high', group: 'air' } },
      { groups: { air: { effects: ['utility'] } } },
      { play: { lead: 'C4:1 C4 C4 C4 C4 C4 C4 C4', pad: 'C4:8' } },
    )
    const after = (...changes: JsonObject[]): Promise<Made> =>
      reporter.of(changes.reduce((all, one) => changePiece(all, one).document, piece))
    const { report } = await after(...takers)
    expect(problemsIn(report)).toEqual(['silent_part pad'])
    const [problem] = report.problems
    const effects = {
      'the whole': 'the effects of the mix',
      '"air"': 'the effects of that group',
      '"air" and to the whole': 'the effects of both',
    }[by]
    expect(problem.how).toBe(
      change
        ? `What is done to ${by} takes it away as well: change ${effects} too`
        : `What is done to ${by} takes it away: change ${effects}, and not the part`,
    )
    expect(problem.try).toEqual(change)
    for (const one of takers) {
      expect(problemsIn((await after(one)).report)).toEqual(['silent_part pad'])
    }
    // With all of that changed, and nothing else, it is heard.
    const without = {
      ...(by.includes('whole') && { mix: { effects: null } }),
      ...(by.includes('air') && { groups: { air: { effects: null } } }),
    }
    const mended = [...takers, without, ...(change ? [change] : [])]
    expect(problemsIn((await after(...mended)).report)).toEqual([])
  })

  describe('where nothing takes it away and all else is only that much louder', () => {
    // A level of its own, that of its group and a move turn the lead up by 12 dB each, which is as far
    // as one of them goes. A texture lies 14 dB under a lead, and a pad 7.
    const under = (pad: JsonObject, moved = 12): JsonObject =>
      tones(
        { lead: { sound: 'mid', level: 12, group: 'front' }, pad: { sound: 'high', ...pad } },
        { groups: { front: { level: 12 } } },
        { moves: { 'lead.level': moved } },
      )

    it.each([
      ['by its own level', under({}), 10],
      ['by its own level, from under its place', under({ level: -6 }), 10],
      ['as far as a level goes', under({ role: 'texture' }, 7), 12],
    ])('is turned up %s', async (_, piece, to) => {
      const problem = await answered(piece)
      expect(problem).toMatchObject({ code: 'silent_part', parts: ['pad'] })
      expect(problem.try).toEqual(level('pad', to))
      expect(problem.how).toBe('Or turn down what lies over it')
    })

    it('is told of with nothing to change where a level goes no further than that', async () => {
      const { report } = await reporter.of(under({ role: 'texture' }, 8))
      expect(problemsIn(report)).toEqual(['silent_part pad'])
      const [problem] = report.problems
      expect(problem.try).toBeUndefined()
      expect(problem.how).toBe('No level of its own makes up for that: turn down what lies over it')
    })
  })

  it('is told of from the level on at which the table of the parts has it so', async () => {
    // At -28 it lies 35.0 dB under the whole, which is heard. Every figure is told to a tenth.
    for (const [at, isHeard] of [
      [-28, true],
      [-28.03, true],
      [-28.07, false],
    ] as const) {
      const { report } = await reporter.of(tones({ ...LEAD, pad: { sound: 'high', level: at } }))
      expect(problemsIn(report), `${at}`).toEqual(isHeard ? [] : ['silent_part pad'])
      expect(heardAs(report), `${at}`).toBe(isHeard ? 'clear' : 'not')
    }
  })

  describe('but for what its spaces give back of it', () => {
    const HALL = { spaces: { far: { device: 'hall-reverb', level: 12 } } }
    /** It gives back what it is sent, a little later. */
    const ECHO = {
      spaces: { far: { device: 'delay', params: { timeSec: 0.3, feedback: 0, mix: 1 } } },
    }

    it('is no problem, nor near to one, however far its own level is down', async () => {
      const pad = { sound: 'high', level: -40, send: { far: 12 } }
      const { report } = await reporter.of(tones({ ...LEAD, pad }, HALL))
      expect(problemsIn(report)).toEqual([])
      expect(report.close).toEqual([])
      expect(heardAs(report)).toBe('clear')
    })

    // Nothing of it comes out of its group. So it lies as far under the whole as it is sent less, and the 7 dB of a pad.
    it.each([
      [-24, 'clear', /^$/],
      [-25, 'clear', /^"pad" lies 32\.\d dB under the whole, and from 35 on it is not heard$/],
      [-27.95, 'clear', /^"pad" lies 35 dB under the whole, and from 35 on it is not heard$/],
      [-28.5, 'not', /^"pad" is not heard: it lies 36 dB under the whole$/],
    ])('is as far down as it is heard with that: sent %d dB, it is %s', async (sent, as, said) => {
      const pad = { sound: 'high', group: 'dry', send: { far: sent } }
      const groups = { dry: { effects: [{ device: 'utility', params: { gainDb: -80 } }] } }
      const { report } = await reporter.of(tones({ ...LEAD, pad }, { ...ECHO, groups }))
      expect(heardAs(report)).toBe(as)
      expect(problemsIn(report)).toEqual(as === 'not' ? ['silent_part pad'] : [])
      const told = [...report.problems, ...(report.close ?? [])]
      expect(told.map((its) => its.said).join('\n')).toMatch(said)
    })

    it('has a loudness with that beside its own only where it is heard through that alone', async () => {
      const withSpaces = async (at: number, sent: number): Promise<number | undefined> => {
        const pad = { sound: 'high', level: at, send: { far: sent } }
        const { report } = await reporter.of(tones({ ...LEAD, pad }, HALL))
        return report.piece?.parts[1].withSpaces
      }
      const through = await withSpaces(-40, 12)
      expect(through).toBe(rounded(through ?? 0))
      // By itself it is heard well, then only just. In the last it is not heard with that either.
      expect(await withSpaces(0, 12)).toBeUndefined()
      expect(await withSpaces(-28.03, -40)).toBeUndefined()
      expect(await withSpaces(-40, -40)).toBeUndefined()
    })

    it('is turned up by no more than it lacks with that', async () => {
      // 50 dB under the lead by itself, and with four times as much of it a little later 37.
      const document = tones(
        {
          lead: { sound: 'mid', level: 12, group: 'front' },
          pad: { sound: 'high', role: 'texture', send: { far: 12 } },
        },
        { ...ECHO, groups: { front: { level: 12 } } },
        { moves: { 'lead.level': 12 } },
      )
      const problem = await answered(document)
      expect(problem).toMatchObject({ code: 'silent_part', try: level('pad', 3) })
      expect(problem.how).toBe('Or turn down what lies over it')
    })

    it('has what an echo over the whole gives back of it no more than once', async () => {
      const pad = { sound: 'high', level: -30, send: { far: -40 } }
      const { report } = await reporter.of(tones({ ...LEAD, pad }, { ...HALL, ...ECHO_ALONE }))
      expect(problemsIn(report)).toEqual(['silent_part pad'])
      expect(report.problems[0].said).toBe('"pad" is not heard: it lies 37 dB under the whole')
    })
  })
})

describe('a part that is played only where the whole mix is down', () => {
  // The place of a pad is 7 dB under that of a lead. 40 dB further down nobody hears it, and it is no
  // silence yet. It is over before the mix is up again, or its end would be heard.
  const parts = { ...LEAD, pad: { sound: 'high' } }
  const sections = {
    A: { bars: 2, play: { pad: 'C4:6 r:2' } },
    B: { bars: 2, play: { lead: 'C4:8' } },
  }
  const DOWN = -40

  it('is heard once nothing over the whole piece moves the mix, and steps back for no part', async () => {
    const mix = {
      moves: {
        level: [
          [0, DOWN],
          [8, DOWN],
          [8, 0],
        ],
      },
    }
    const problem = await answered(tones(parts, { sections, form: 'A B B', mix }))
    expect(problem).toMatchObject({ code: 'silent_part', parts: ['pad'] })
    expect(problem.try).toEqual({ mix: { moves: { level: null } } })
    expect(problem.how).toBe('Or let the mix go down less where it plays')
  })

  it('is heard once nothing moves the mix in the section it plays in, and all other moves stay', async () => {
    const moving = {
      A: { ...sections.A, moves: { 'mix.level': DOWN } },
      B: { ...sections.B, moves: { 'mix.level': [0, -3] } },
    }
    const mix = { moves: { level: { lfo: 'sine', every: 4, from: 0, to: -1 } } }
    const pad = { ...parts.pad, moves: { level: { lfo: 'sine', every: 4, from: 0, to: -3 } } }
    const problem = await answered(
      tones({ ...parts, pad }, { sections: moving, form: 'A B B', mix }),
    )
    expect(problem).toMatchObject({ code: 'silent_part', parts: ['pad'] })
    expect(problem.try).toEqual({ sections: { A: { moves: { 'mix.level': null } } } })
  })

  // Two bars are over where a tenth of a second begins, and at 0.67, 0.34, 0.1 and 0.92 of one.
  describe.each([120, 121, 122, 126, 130])(
    'whose section is over in the midst of a tenth of a second at %d',
    (tempo) => {
      const LOST = { 'mix.level': -60 }
      /** What brings the pad back, among what else is wrong with the piece. */
      const change = async (pad: JsonObject, its: JsonObject): Promise<JsonValue | undefined> => {
        const { report } = await reporter.of(
          tones({ ...LEAD, pad: { ...parts.pad, ...pad } }, { ...its, tempo }),
        )
        return report.problems.find(({ code }) => code === 'silent_part')?.try
      }

      it('is heard once nothing moves the mix there, be it before what is loud or after it', async () => {
        const still = (name: string): JsonObject => ({
          sections: { [name]: { moves: { 'mix.level': null } } },
        })
        const quiet = { ...sections.A, moves: LOST }
        const before = { A: quiet, B: sections.B }
        expect(await change({}, { sections: before, form: 'A B B' })).toEqual(still('A'))
        const after = { A: sections.B, B: quiet }
        expect(await change({}, { sections: after, form: 'A B' })).toEqual(still('B'))
      })

      it('is heard once it is at its place where it is too soft before the mix goes down as well', async () => {
        const play = { lead: 'C4:8', pad: 'C4:8' }
        const down = { A: { bars: 2, play }, B: { bars: 2, play, moves: LOST } }
        expect(await change({ level: -40 }, { sections: down, form: 'A B' })).toEqual(
          level('pad', 0),
        )
      })
    },
  )

  it('is heard once it is at its place where its own level takes more from it than the mix does', async () => {
    // The mix takes 25 dB from the pad, and 10 of them from the rest as well.
    const pad = { sound: 'high', level: -20 }
    const down = {
      A: { ...sections.A, moves: { 'mix.level': -25 } },
      B: { ...sections.B, moves: { 'mix.level': -10 } },
    }
    const asked = tones({ ...LEAD, pad }, { sections: down, form: 'A B B' })
    expect(await answers(asked)).toEqual([level('pad', 0)])
  })

  it('comes back from what moves the mix first where its own level and that of its group each take less', async () => {
    // Without the move of the mix it lies 39 dB under the whole.
    const pad = { sound: 'high', level: -16, group: 'air' }
    const down = { A: { ...sections.A, moves: { 'mix.level': -25 } }, B: sections.B }
    const groups = { air: { level: -16 } }
    const asked = tones({ ...LEAD, pad }, { groups, sections: down, form: 'A B B' })
    const still = { sections: { A: { moves: { 'mix.level': null } } } }
    expect(await answers(asked)).toEqual([still, level('pad', 0)])
  })

  // From here on the lead plays along where the mix is down, or nothing would be left there of anything.
  const both = { bars: 2, play: { lead: 'C4:8', pad: 'C4:6 r:2' } }
  const without = (move: string): JsonObject => ({ sections: { A: { moves: { [move]: null } } } })

  it('is heard once its own level does not move there where that takes more from it than the mix does', async () => {
    // Each of the two would be enough by itself.
    const down = { A: { ...both, moves: { 'pad.level': -25, 'mix.level': -20 } }, B: sections.B }
    const asked = tones(parts, { sections: down, form: 'A B B' })
    expect((await answered(asked)).try).toEqual(without('pad.level'))
  })

  it.each<[order: string, its: number, moves: JsonObject, changes: JsonObject[]]>([
    ['the mix, then its level', -30, { 'mix.level': -35 }, [without('mix.level'), level('pad', 0)]],
    ['its level, then the mix', -35, { 'mix.level': -30 }, [level('pad', 0), without('mix.level')]],
    [
      'the mix, then what moves it',
      -8,
      { 'mix.level': -45, 'pad.level': -40 },
      [without('mix.level'), without('pad.level')],
    ],
  ])(
    'comes back from what takes most of it first where one is not enough: %s',
    async (_, its, moves, changes) => {
      const down = { A: { ...both, moves }, B: sections.B }
      const pad = { ...parts.pad, level: its }
      const asked = tones({ ...LEAD, pad }, { sections: down, form: 'A B B' })
      expect(await answers(asked)).toEqual(changes)
    },
  )

  it('is heard once it is at its place where the mix takes nothing from it and much from the rest', async () => {
    // Behind these two filters it would not be heard beside a lead from which nothing is taken.
    const filter = { device: 'filter', params: { type: 'Low pass', frequency: 2100 } }
    const down = {
      A: { bars: 2, play: { lead: 'C4:8' }, moves: { 'mix.level': -20 } },
      B: { ...both, moves: { 'lead.level': -20 } },
    }
    const pad = { ...parts.pad, level: -30 }
    const mix = { effects: [filter, filter] }
    const asked = tones({ ...LEAD, pad }, { sections: down, form: 'A B', mix })
    expect((await answered(asked)).try).toEqual(level('pad', 0))
  })

  it('is heard once nothing moves the mix there where all that it plays is one short stroke as the mix goes down', async () => {
    // The step of the mix is in the tenth of a second right before it.
    const down = {
      A: { bars: 2, play: { lead: 'C4:8' } },
      B: { bars: 1, play: { lead: 'C4:4', pad: 'C4:0.1 r:3.9' }, moves: { 'mix.level': DOWN } },
    }
    const still = { sections: { B: { moves: { 'mix.level': null } } } }
    expect((await answered(tones(parts, { sections: down, form: 'A B' }))).try).toEqual(still)
  })
})

describe('a part that begins once the file has ended', () => {
  // It ends where all that is left of a piece lies 60 dB under the loudest of it: here with the lead, two seconds sooner.
  const late = (pad: JsonObject, moves: JsonObject = {}, more: JsonObject = {}): JsonObject =>
    tones(
      { ...LEAD, pad: { sound: 'high', ...pad } },
      {
        sections: {
          A: { bars: 2, play: { lead: 'C4:8' } },
          B: { bars: 2, play: { pad: 'r:4 C4:4' }, moves },
        },
        ...{ form: 'A B', ...more },
      },
    )
  const without = (move: string): JsonObject => ({ sections: { B: { moves: { [move]: null } } } })
  /**
   * Where the pad plays the lead is struck on, and nobody hears it. What steps back for its first note is back once
   * the file ends. It is struck a beat before the pad as well, or the first of that would still be in the file.
   */
  const STRUCK = {
    A: { bars: 4, play: { lead: 'C4:16' } },
    B: {
      ...{ bars: 2, play: { lead: 'r:3 C4:1 | C4:1 C4:1 C4:1 C4:1', pad: 'r:4 C4:4' } },
      moves: { 'lead.level': -60, 'mix.level': -25 },
    },
  }
  /** The file ends within the pad's first tenth of a second, which has next to nothing in it. */
  const SLOW = { ...STRUCK, B: { bars: 2, play: { pad: 'C4:8' }, moves: { 'mix.level': -60 } } }
  const down = [
    [0, 0],
    [8, 0],
    [8, -60],
  ]

  it.each<[by: string, document: JsonObject, changes: JsonObject[]]>([
    ['a move of the mix there', late({}, { 'mix.level': -60 }), [without('mix.level')]],
    [
      'a move of the mix there, though it is soft without that as well,',
      late({ level: -20 }, { 'mix.level': -60 }),
      [without('mix.level')],
    ],
    [
      'a move of the mix over the whole piece',
      late({}, {}, { mix: { moves: { level: down } } }),
      [{ mix: { moves: { level: null } } }],
    ],
    ['a move of its own', late({}, { 'pad.level': -60 }), [without('pad.level')]],
    [
      'the lead that it steps back for',
      late({ duck: { by: 'lead', down: 40, back: 16 } }, {}, { sections: STRUCK }),
      [{ parts: { pad: { duck: { by: 'lead', down: 6, back: 0.5 } } } }],
    ],
    [
      'a move of the mix, of which only the first is still in the file,',
      late({ sound: 'high, and slow to come' }, {}, { sections: SLOW }),
      [without('mix.level')],
    ],
    [
      'its own level and that of its group',
      late({ level: -40, group: 'air' }, {}, { groups: { air: { level: -40 } } }),
      [level('pad', 0), { groups: { air: { level: 0 } } }],
    ],
    [
      'a move of the mix there and its own level',
      late({ level: -40 }, { 'mix.level': -60 }),
      [without('mix.level'), level('pad', 0)],
    ],
  ])('comes back once %s no longer takes it away', async (_, document, changes) => {
    const { report } = await reporter.of(document)
    expect(problemsIn(report)).toEqual(['silent_part pad'])
    expect(report.problems[0].said).toBe(
      '"pad" is not heard: it lies more than 60 dB under the whole',
    )
    expect(await answers(document)).toEqual(changes)
  })

  it('is told of with nothing to change in it where the effects of its group take it away', async () => {
    const shut = { device: 'utility', params: { gainDb: -80 } }
    const { report } = await reporter.of(
      late({ group: 'one' }, {}, { groups: { one: { effects: [shut] } } }),
    )
    expect(problemsIn(report)).toEqual(['silent_part pad'])
    expect(report.problems[0]).not.toHaveProperty('try')
    expect(report.problems[0].how).toContain('What is done to "one" takes it away')
  })

  it('is told of with the effects of the mix too where they take it away as well', async () => {
    const filter = { device: 'filter', params: { type: 'Low pass', frequency: 1500 } }
    const { report } = await reporter.of(
      late({}, { 'mix.level': -60 }, { mix: { effects: [filter, filter] } }),
    )
    expect(problemsIn(report)).toEqual(['silent_part pad'])
    expect(report.problems[0].try).toEqual(without('mix.level'))
    expect(report.problems[0].how).toBe(
      'Or let the mix go down less where it plays. What is done to the whole takes it away as well: change the effects of the mix too',
    )
  })

  it('is told of as silent where no sound was made for it', async () => {
    const shut = { device: 'gate', params: { threshold: 0, range: -80 } }
    const { report } = await reporter.of(late({ effects: [shut] }, { 'mix.level': -60 }))
    expect(problemsIn(report)).toEqual(['silent_part pad'])
    expect(report.problems[0].said).toMatch(/makes no sound that can be heard/)
  })
})

describe('a section that is silent for most of its time', () => {
  it('is told of by the longest of its silences where it is played twice', async () => {
    // What is played in A is held for two seconds more, into the second B, which is silent for 6 then.
    // It takes an A at the end as well, since a file ends with its last sound.
    const heldFor = (beats: number): JsonObject => ({
      play: { lead: { notes: [[0, beats, 'C4']] } },
    })
    const { report } = await reporter.of(
      tones(LEAD, {
        sections: { A: { bars: 1, ...heldFor(8) }, B: { bars: 4, ...heldFor(0.5) } },
        form: 'B A B A',
      }),
    )
    expect(problemsIn(report)).toEqual(['empty_section B'])
    expect(report.problems[0].measured).toBeCloseTo(7.7, 1)
  })

  it('is told of at the end of a piece that fades out, and not where the file ends with the last sound', async () => {
    const endsIn = async (mix: JsonObject): Promise<string[]> => {
      const sections = {
        A: { bars: 1, play: { lead: 'C4:4' } },
        B: { bars: 4, play: { lead: { notes: [[0, 1, 'C4']] } } },
      }
      const { report } = await reporter.of(tones(LEAD, { sections, form: 'A B', mix }))
      return problemsIn(report)
    }
    expect(await endsIn({})).toEqual([])
    expect(await endsIn({ fadeOut: 2 })).toEqual(['empty_section B'])
  })

  it('is left out where the rest is as long as what moves over the whole piece', async () => {
    // Without the section there are 16 beats, and a value on a later one would be refused.
    const sections = { A: { bars: 2, play: { lead: 'C4:8' } }, B: { bars: 4 } }
    const mix = { moves: { level: [-3, 0] } }
    const moving = (level: JsonValue): JsonObject =>
      tones({ lead: { sound: 'mid', moves: { level } } }, { sections, form: 'A B A', mix })
    const ways = (beat: number): JsonValue[] => {
      const to: JsonValue = [
        [0, -3],
        [beat, 0],
      ]
      return [to, { lfo: 'sine', every: 4, from: -3, to }]
    }
    for (const way of ways(16)) {
      const { code, try: change, how } = await answered(moving(way))
      expect([code, change]).toEqual(['empty_section', { form: ['A', 'A'] }])
      expect(how).toBe('Leave it out, or give it something to play')
    }
    for (const way of ways(17)) {
      const { report } = await reporter.of(moving(way))
      expect(problemsIn(report)).toEqual(['empty_section B'])
      expect(report.problems[0]).not.toHaveProperty('try')
      expect(report.problems[0].how).toBe(
        'Leave it out and bring what moves over the whole piece into the 16 beats that are left, or give it something to play',
      )
    }
  })

  // The pad is played in both times of A, and only something else takes it away in the second.
  const parts = { ...LEAD, pad: { sound: 'high' } }
  const sections = { A: { bars: 2, play: { pad: 'C4:8' } }, B: { bars: 2, play: { lead: 'C4:8' } } }
  const twice = (more: JsonObject, pad: JsonObject = {}): JsonObject =>
    tones({ ...parts, pad: { ...parts.pad, ...pad } }, { sections, form: 'A B A B', ...more })
  /** Down from beat 16 on, which is where A is played again. */
  const down = (by: number): JsonValue => [
    [0, 0],
    [16, 0],
    [16, by],
  ]
  const gone = { moves: { level: null } }

  it.each<[of: string, document: JsonObject, change: JsonObject, named: string]>([
    [
      'a part',
      twice({}, { moves: { level: down(-60) } }),
      { parts: { pad: gone } },
      '"pad.level" does',
    ],
    [
      'a group',
      twice({ groups: { far: { moves: { level: down(-60) } } } }, { group: 'far' }),
      { groups: { far: gone } },
      '"far.level" does',
    ],
    [
      'the mix, and not what the part does beside that',
      twice(
        { mix: { moves: { level: down(-60) } } },
        { moves: { level: { lfo: 'sine', every: 4, from: 0, to: -3 } } },
      ),
      { mix: gone },
      '"mix.level" does',
    ],
    [
      'two at once, where each takes enough of it',
      twice({ mix: { moves: { level: down(-50) } } }, { moves: { level: down(-45) } }),
      { mix: gone, parts: { pad: gone } },
      '"mix.level" and "pad.level" do',
    ],
    [
      'the mix, for a part that only its space makes heard',
      twice(
        {
          mix: { moves: { level: down(-60) } },
          spaces: { hall: { device: 'hall-reverb', level: 12 } },
        },
        { level: -40, send: { hall: 12 } },
      ),
      { mix: gone },
      '"mix.level" does',
    ],
  ])(
    'is heard again once %s moves no more over the whole piece',
    async (_, document, change, named) => {
      const problem = await answered(document)
      expect(problem).toMatchObject({ code: 'empty_section', sections: ['A'] })
      expect(problem.try).toEqual(change)
      expect(problem.how).toBe(`Or let what ${named} over the whole piece take less from it there`)
    },
  )

  it('is left out where it is silent and nowhere else', async () => {
    // A filter that shuts over the whole piece leaves nothing of a tone at 6,300 Hz.
    const shuts = {
      effects: ['auto-filter'],
      moves: {
        'auto-filter.cutoffHz': [
          [0, 18000],
          [16, 18000],
          [16, 20],
        ],
      },
    }
    const problem = await answered(twice({}, shuts))
    expect(problem).toMatchObject({ code: 'empty_section', sections: ['A'] })
    expect(problem.try).toEqual({ form: ['A', 'B', 'B'] })
    expect(problem.how).toBe('Leave it out there, or let something be heard in it')
  })

  // The pad comes in after more than half of A, and is held into what is played next.
  const late: JsonObject = { bars: 4, play: { pad: { notes: [[9, 8, 'C4']] } } }
  const full: JsonObject = { bars: 4, play: { pad: 'C4:16' } }
  const other = (beats = 16): JsonObject => ({
    ...{ bars: 4, play: { lead: { notes: [[0, beats, 'C4']] } } },
  })
  /** With a filter over the whole piece, which leaves nothing of the pad while it is shut. */
  const behind = (cutoffHz: JsonValue): JsonObject => ({
    parts: {
      ...parts,
      pad: {
        ...{ ...parts.pad, effects: ['auto-filter'] },
        moves: { 'auto-filter.cutoffHz': cutoffHz },
      },
    },
  })
  const filtered = (...hz: readonly (readonly [beat: number, hz: number])[]): JsonObject =>
    behind(hz.map((point) => [...point]))
  const [WHOLE, THERE, BESIDE] = [
    'Leave it out, or give it something to play',
    'Leave it out there, or let something be heard in it',
    'Leave it out there and right beside that, where it would be as silent then, or let something be heard in it',
  ]
  /** A strike, and nothing after it, so that nothing rings on into what is played next. */
  const struck = (bars: number): JsonObject => ({ bars, play: { pad: { notes: [[0, 1, 'C4']] } } })
  /** The same with a bar of its own that leads into it. */
  const ledInto: JsonObject = {
    ...{ bars: 2, pickup: 4 },
    play: {
      pad: {
        notes: [
          [-4, 4, 'C4'],
          [0, 1, 'C4'],
        ],
      },
    },
  }
  /** Two bars struck on their first and their last beat, and on the first of those that lead into them. */
  const struckLate: JsonObject = {
    ...{ bars: 2, pickup: 4 },
    play: { pad: { notes: [-4, 0, 7].map((beat) => [beat, 1, 'C4']) } },
  }
  /** Twelve seconds under a recording of sixteen: over in the second time, and struck anew in the third. */
  const held: JsonObject = { bars: 6, play: { pad: { hold: true } } }
  /** One second that is heard, and then what is in the file and is not. */
  const rumbling: JsonObject = {
    parts: { ...parts, pad: { sound: 'high, and then a rumble' } },
    sections: { A: { bars: 4, play: { pad: 'C4:16' } }, B: other() },
  }
  /** Four bars, and one that leads into them. */
  const leading: JsonObject = {
    ...{ bars: 4, pickup: 4 },
    play: { lead: { notes: [[-4, 20, 'C4']] } },
  }
  /** Its level is somewhere else each time it is played: nearly nothing the second time, for this seed. */
  const drawn: JsonObject = {
    ...full,
    moves: { 'pad.level': { lfo: 'random', every: 16, from: -60, to: 0 } },
  }

  it.each<[form: string, left: readonly string[], how: string, more: JsonObject]>([
    ['A A B', ['B'], WHOLE, { sections: { A: late, B: other() } }],
    ['B A A A B', ['B', 'B'], WHOLE, { sections: { A: late, B: other() } }],
    // Something else covers that of the last time.
    ['A A B A', ['B', 'A'], BESIDE, { sections: { A: late, B: other(24) } }],
    // The second time comes to lie where the filter is shut.
    [
      ...(['A A B', ['B'], WHOLE] as const),
      { sections: { A: full, B: other() }, ...filtered([0, 20], [16, 20], [16, 18000]) },
    ],
    ['A B A', ['B'], WHOLE, { sections: { A: late, B: other() }, loop: true }],
    // Right behind the last time comes the first one of the next round.
    ['A B A A', ['B'], WHOLE, { sections: { A: late, B: other() }, loop: true }],
    // The first time stays where it is, and is not shut there.
    [
      ...(['A B A', ['A', 'B'], THERE] as const),
      {
        ...{ sections: { A: full, B: other() }, loop: true },
        ...filtered([0, 18000], [16, 18000], [16, 20]),
      },
    ],
    // So it does with a level of its own.
    ['A B A', ['A', 'B'], THERE, { sections: { A: drawn, B: full }, loop: true, seed: 4 }],
    // The file is over with its last sound, so the last time has no silence after it.
    ['B A A', ['B', 'A'], THERE, { sections: { A: struck(2), B: other() } }],
    ['B A A A', ['B', 'A'], THERE, { sections: { A: struck(4), B: other() } }],
    ['A A', ['A'], THERE, { sections: { A: struck(4) } }],
    ['A A B', ['A', 'B'], THERE, { sections: { A: struck(4), B: { bars: 4 } } }],
    // So it is where a recording that is held goes on into it from the time before, which is not the last.
    ['A A A', ['A', 'A'], THERE, { sections: { A: held } }],
    ['B A A A', ['B', 'A', 'A'], THERE, { sections: { A: held, B: other() } }],
    ['A A A B', ['A', 'B'], BESIDE, { sections: { A: held, B: other() } }],
    // It has one where the file goes on with what nobody hears.
    ['B A A', ['B'], WHOLE, rumbling],
    // One that fades out goes on for as long as it is written, and so does one that goes round.
    ['B A A', ['B'], WHOLE, { sections: { A: struck(4), B: other() }, mix: { fadeOut: 2 } }],
    ['A A A', ['A'], BESIDE, { sections: { A: held }, mix: { fadeOut: 2 } }],
    ['B A A', ['B'], WHOLE, { sections: { A: struck(4), B: other() }, loop: true }],
    // The filter is shut from the second time on, so the file is over long before the last, and what is
    // left would lie where it is silent. Or it is shut the first time, and nothing would be heard there.
    ...[['B A A A', 18000, 20] as const, ['B A A', 20, 18000] as const].map(
      ([form, from, to]): [string, readonly string[], string, JsonObject] => [
        ...([form, ['B'], WHOLE] as const),
        {
          sections: { A: { bars: 4, play: { pad: { notes: [[9, 2, 'C4']] } } }, B: other() },
          ...behind({ lfo: 'square', every: 64, from, to }),
        },
      ],
    ),
    // What leads into the next section is heard in the last time, whichever that is.
    ['A A B', ['A', 'B'], THERE, { sections: { A: struck(2), B: leading } }],
    ['A A A B A B', ['A', 'B', 'A', 'B'], THERE, { sections: { A: struck(2), B: leading } }],
    ['A B A', ['A', 'B'], THERE, { sections: { A: struck(2), B: leading }, loop: true }],
    ['B A A', ['B', 'A'], THERE, { sections: { A: struck(2), B: leading }, loop: true }],
    // It is as silent then as well where that leaves more than half of it.
    ['A A B', ['B'], WHOLE, { sections: { A: struck(4), B: leading } }],
    // What rings on into the last time is no such lead, and is gone with the first, whether it is held
    // through all of it or only into the bar that leads into B.
    ...[9.5, 6.5].map((beats): [string, readonly string[], string, JsonObject] => [
      ...(['A A B', ['B'], WHOLE] as const),
      {
        sections: {
          A: { bars: 2, play: { pad: { notes: [[6.5, beats, 'C4']] } } },
          B: { ...leading, play: { lead: { notes: [[-1, 17, 'C4']] } } },
        },
      },
    ]),
    // What leads into the second time is gone with that.
    ['B A A B', ['B', 'B'], WHOLE, { sections: { A: ledInto, B: other() } }],
    ['B A A A B', ['B', 'B'], WHOLE, { sections: { A: ledInto, B: other() } }],
    ['B A A B A', ['B', 'B', 'A'], BESIDE, { sections: { A: ledInto, B: other() } }],
    ['B A A', ['B', 'A'], THERE, { sections: { A: { ...ledInto, bars: 4 }, B: other() } }],
    // A hand slows down at the end, so the last time takes longer than the one before it.
    ['B A A', ['B'], WHOLE, { sections: { A: struckLate, B: other() }, performing: true }],
    [
      ...(['B A A A', ['B', 'A'], BESIDE] as const),
      {
        performing: true,
        sections: { A: { bars: 2, play: { pad: { notes: [[6, 2.5, 'C4']] } } }, B: other(20) },
      },
    ],
    // One that is loose strikes what leads into the next a hair before its beat.
    [
      ...(['A A A B', ['B'], WHOLE] as const),
      { sections: { A: struckLate, B: other() }, feel: { loose: 1 }, tempo: 100 },
    ],
  ])('is left out of %s with each that is as silent then: %j', async (form, left, how, more) => {
    const problem = await answered(tones(parts, { form, ...more }))
    expect(problem).toMatchObject({ code: 'empty_section', sections: ['A'] })
    expect(problem.try).toEqual({ form: left })
    expect(problem.how).toBe(how)
  })

  it('is given something to play where nothing else is left', async () => {
    const { report } = await reporter.of(tones(parts, { sections: { A: late }, form: 'A A A' }))
    expect(problemsIn(report)).toEqual(['empty_section A'])
    expect(report.problems[0]).not.toHaveProperty('try')
    expect(report.problems[0].how).toBe('Give it something to play')
  })
})

describe('a piece that cannot come to its loudness', () => {
  it('is to ask for what it came to, and for no more than a tenth of a dB less', async () => {
    // Two strokes a bar, with 12 dB taken off each of them, which is the most there is.
    const strokes = await reporter.changed(CLEAN_PIECES.four, {
      parts: { kick: null, bass: null, chords: null, hats: null },
      sections: { A: { play: { kick: null, bass: null, chords: null, hats: null } } },
      mix: { loudness: -6, peak: -3 },
    })
    const [problem, ...more] = strokes.report.problems
    expect([problem.code, more]).toEqual(['loudness_missed', []])
    const { loudness } = (problem.try as { mix: { loudness: number } }).mix
    expect(strokes.rendered.loudness - loudness).toBeGreaterThanOrEqual(0)
    expect(strokes.rendered.loudness - loudness).toBeLessThan(0.1)
    expect(problemsIn(await reporter.answered(strokes, problem))).toEqual([])
  })
})

describe('a part in the way of a bass', () => {
  // The bass is at 60 Hz, and the deep tone of the pad at 80. A cut at 150, 200, 250 or 300 takes 11,
  // 16, 20 or 23 dB of that. It is two fifths of the pad's loudness, so 2 to 3 dB come back with all
  // the rest, and 4 dB under the bass is where it is taken to.
  it.each([
    [2, 0, 150],
    [8, -6, 200],
    [12, -10, 250],
    [15, -13, 300],
  ])('that is %d dB over it is cut off no higher than it has to be', async (over, bass, cut) => {
    const problem = await answered(beside(bass))
    expect(problem).toMatchObject({ code: 'crowded_low_end', parts: ['pad', 'bass'] })
    expect(problem.said).toMatch(new RegExp(`^"pad" is ${over} dB stronger than "bass" under`))
    expect(Math.round(problem.measured ?? NaN)).toBe(over)
    expect(problem.try).toEqual({
      parts: { pad: { effects: [{ device: 'parametric-eq', params: { lowCut: cut } }] } },
    })
  })
  const beside = (bass: number, pad = 'deep and high'): JsonObject =>
    tones(
      { ...{ ...LEAD, bass: { sound: 'deep', level: bass } }, pad: { sound: pad, level: 12 } },
      {},
      { play: { lead: 'C4:8', bass: 'C4:8', pad: ALL_OF_IT } },
    )

  // A cut at 200 Hz takes 18 dB of a tone at 70 Hz, 12 of one at 100 and 11 of one at 110. When it
  // is gone the rest is all there is of the pad, and comes up by 11 dB, or by 6 where it is as loud
  // again. So these come to 2.5, 0.5 and 5.2 dB under the bass, and with 250 Hz to 5.6, 2.7 and 8.3.
  it.each([
    ['low in its band', 6, 0, 250],
    ['high in its band', 3, 2, 300],
    ['at the edge of the low end', 1, 1, 200],
  ])('and lies %s is cut off where it lies', async (pad, over, bass, cut) => {
    const problem = await answered(beside(bass, pad))
    expect(problem).toMatchObject({ code: 'crowded_low_end', parts: ['pad', 'bass'] })
    expect(Math.round(problem.measured ?? NaN)).toBe(over)
    expect(problem.try).toEqual({
      parts: { pad: { effects: [{ device: 'parametric-eq', params: { lowCut: cut } }] } },
    })
  })

  it('is cut off with a decibel to spare', async () => {
    // At 200 Hz it would come to 3.5 dB under the bass, where 3 is enough. This is reckoned and not tried.
    const { try: change } = await answered(beside(1, 'low in its band'))
    expect(JSON.stringify(change)).toContain('"lowCut":250')
  })

  it('is cut off no higher beside a bass that rests in half of the bars', async () => {
    // By all four bars the bass is three dB softer than where it is heard, and the cut would be at 250 Hz.
    const parts = {
      ...{ ...LEAD, bass: { sound: 'deep', level: -6 } },
      pad: { sound: 'deep and high', level: 12 },
    }
    const play = { lead: 'C4:16', bass: 'r:8 C4:8', pad: { ...ALL_OF_IT, at: [0, 8] } }
    const { measured, try: change } = await answered(tones(parts, {}, { bars: 4, play }))
    expect(Math.round(measured ?? NaN)).toBe(8)
    expect(JSON.stringify(change)).toContain('"lowCut":200')
  })

  it('is cut off where it lies while the bass plays, and not where it lies elsewhere', async () => {
    // Fourteen seconds later, and without the bass, it plays a tone that a cut takes far more of.
    const parts = {
      ...{ ...LEAD, bass: { sound: 'deep' } },
      pad: { sound: 'deep, and then deeper', level: 9 },
    }
    const { try: change } = await answered(
      tones(parts, {
        sections: {
          A: { bars: 2, play: { lead: 'C4:8', bass: 'C4:8', pad: ALL_OF_IT } },
          B: { bars: 7, play: { lead: 'C4:28' } },
          C: { bars: 2, play: { lead: 'C4:8', pad: { cut: '4s-8s', at: [0] } } },
        },
        form: 'A B C',
      }),
    )
    expect(JSON.stringify(change)).toContain('"lowCut":200')
  })

  it('is cut off where it lies while it is loud, and not where it is turned down', async () => {
    // It is 30 dB further down where it plays a tone that a cut takes far more of.
    const parts = {
      ...{ ...LEAD, bass: { sound: 'deep', level: -4 } },
      pad: { sound: 'deep, and then deeper', level: 12 },
    }
    const play = (cut: string) => ({
      play: { lead: 'C4:8', bass: 'C4:8', pad: { cut, at: [0] } },
    })
    const { try: change } = await answered(
      tones(parts, {
        sections: {
          A: { bars: 2, ...play('0s-4s') },
          B: { bars: 2, ...play('4s-8s'), moves: { 'pad.level': -30 } },
        },
        form: 'A B',
      }),
    )
    expect(JSON.stringify(change)).toContain('"lowCut":250')
  })

  it.each([
    // All of it is heard, half of it at the start, so it takes the cut that it took where nothing went round.
    ['past the end', 'low in its band', [4, 8, 'C4'], 0, 250],
    // It is heard over itself: once deep and soft, and once only soft.
    ['on over its start', 'deep, and then soft and high', [0, 16, 'C4'], 3, 300],
  ])(
    'that rings %s in a piece that goes round is cut off for all that is heard of it',
    async (_, pad, note, bass, cut) => {
      const parts = {
        ...{ ...LEAD, bass: { sound: 'deep', level: bass } },
        pad: { sound: pad, level: 12 },
      }
      const play = { lead: 'C4:8', bass: 'C4:8', pad: { notes: [note] } }
      const { try: change } = await answered(tones(parts, { loop: true }, { play }))
      expect(JSON.stringify(change)).toContain(`"lowCut":${cut}`)
    },
  )

  it('comes up as far as it is softer without what is cut off, where it was loud', async () => {
    // It is as loud as the two bars in which it is deep: the others are too soft to count. Without
    // the deep tone they all count, and it comes up by 18 dB. Out of all bars alike it would be 11.
    const parts = {
      ...{ ...LEAD, bass: { sound: 'deep' } },
      pad: { sound: 'deep, and then soft and high', level: 6 },
    }
    const play = (pad: JsonObject, bass = 'off', lead = 'C4:24') => ({ play: { lead, bass, pad } })
    const { try: change } = await answered(
      tones(parts, {
        sections: {
          A: { bars: 2, ...play(ALL_OF_IT, 'C4:8', 'C4:8') },
          B: { bars: 6, ...play({ cut: '4s-16s', at: [0] }) },
        },
        form: 'A B',
      }),
    )
    expect(JSON.stringify(change)).toContain('"lowCut":300')
  })

  it('comes up by all that was made for it, also after the end of the piece', async () => {
    // It is alone in the last two bars and turned all the way down, so the piece is over before them.
    // They count for how loud it is all the same: cut off at 200 Hz it comes up by 1.5 dB more than it
    // would by the bars that are heard, and is still in the way.
    const parts = {
      ...{ ...LEAD, bass: { sound: 'deep', level: 8 } },
      pad: { sound: 'deep, and then soft and high', level: 12 },
    }
    const { try: change } = await answered(
      tones(parts, {
        sections: {
          A: { bars: 2, play: { lead: 'C4:8', bass: 'C4:8', pad: ALL_OF_IT } },
          B: { bars: 2, play: { pad: { cut: '4s-8s', at: [0] } }, moves: { 'pad.level': -80 } },
        },
        form: 'A B',
      }),
    )
    expect(JSON.stringify(change)).toContain('"lowCut":250')
  })

  it('is cut off by another effect where one of its moves could mean the cut then as well', async () => {
    // A move that names a control alone is refused once two effects have it.
    const long = (move: string) => ({ parts: { pad: { moves: { [move]: [20_000, 2000] } } } })
    const inA = (move: string) => ({ sections: { A: { moves: { [`pad.${move}`]: 2000 } } } })
    const own = { parts: { pad: { effects: ['parametric-eq'] } } }
    const filter = { device: 'filter', params: { type: 'High pass', frequency: 200 } }
    for (const moves of [long, inA]) {
      const document = changePiece(beside(-6), own).document
      const problem = await answered(changePiece(document, moves('parametric-eq.highCut')).document)
      expect(problem.how).toBe('Cut it off under 200 Hz, or lay it an octave higher')
      expect(JSON.stringify(problem.try)).toContain('"lowCut":200')
      const alone = await answered(changePiece(document, moves('highCut')).document)
      expect(alone.how).toBe(problem.how)
      expect(alone.try).toEqual({ parts: { pad: { effects: ['parametric-eq', filter] } } })
    }
  })

  it('has to be laid higher where 300 Hz is not enough', async () => {
    for (const document of [beside(-17), beside(0, 'at the edge, with its body near it')]) {
      const { report } = await reporter.of(document)
      expect(problemsIn(report)).toEqual(['crowded_low_end pad'])
      expect(report.problems[0]).not.toHaveProperty('try')
    }
  })

  it('is cut off by another effect where a section moves what an equaliser of its own has', async () => {
    const own = { device: 'parametric-eq', params: { highCut: 9000 } }
    const problem = await answered(cutting([own], { 'pad.highCut': [900, 9000] }))
    expect(problem).toMatchObject({ code: 'crowded_low_end', parts: ['pad', 'bass'] })
    const filter = { device: 'filter', params: { type: 'High pass', frequency: 150 } }
    expect(problem.try).toEqual({ parts: { pad: { effects: [own, filter] } } })
  })
  const cutting = (effects: JsonValue[], moves: JsonObject = {}): JsonObject => {
    const pad = { sound: 'deep and high', level: 12, effects }
    const play = { lead: 'C4:8', bass: 'C4:8', pad: ALL_OF_IT }
    return tones({ ...LEAD, bass: { sound: 'deep' }, pad }, {}, { play, moves })
  }

  it('is told of with no change where nothing that cuts it off can stand there', async () => {
    const [equaliser, filter] = [{ device: 'parametric-eq' }, { device: 'filter' }]
    for (const document of [
      cutting(Array<JsonValue>(16).fill('utility')),
      cutting([equaliser, filter], {
        'pad.highCut': [9000, 12000],
        'pad.frequency': [9000, 12000],
      }),
    ]) {
      const { report } = await reporter.of(document)
      expect(problemsIn(report)).toEqual(['crowded_low_end pad'])
      expect(report.problems[0]).not.toHaveProperty('try')
      expect(report.problems[0].how).toMatch(/^Cut it off under \d+ Hz, or /)
    }
  })

  it('is told of as what its group makes of it, and not once that cuts it off', async () => {
    const through = (params: JsonObject): JsonObject => ({
      parts: { lead: { group: 'both' }, pad: { group: 'both' } },
      groups: { both: { effects: [{ device: 'parametric-eq', params }] } },
    })
    const crowded = beside(0)
    const { report } = await reporter.changed(crowded, through({ lowCut: 200 }))
    expect(problemsIn(report)).toEqual([])
    const clear = tones({ ...LEAD, bass: { sound: 'deep' }, pad: { sound: 'as deep', level: 0 } })
    expect(problemsIn((await reporter.of(clear)).report)).toEqual([])
    const lifted = await reporter.changed(clear, through({ band1Freq: 80, band1Gain: 9 }))
    expect(problemsIn(lifted.report)).toEqual(['crowded_low_end pad'])
  })

  /** Some parts, with those that are named in one group. */
  const grouped = (names: readonly string[], parts: Record<string, JsonObject>): JsonObject =>
    Object.fromEntries(
      Object.entries(parts).map(([name, part]) => [
        name,
        names.includes(name) ? { ...part, group: 'one' } : part,
      ]),
    )

  // A group is made as loud as its parts are. What a cut leaves of one comes up with all of the
  // group, where its effects let less of that through, and what else is in it does as well.
  const dull = { device: 'filter', params: { type: 'Low pass', frequency: 300 } }
  const deep = { device: 'parametric-eq', params: { band1Freq: 80, band1Gain: 12 } }
  it.each<[string, readonly string[], JsonObject, string, number, number]>([
    ['takes the rest away', ['lead', 'pad'], dull, 'high in its band', -4, 300],
    ['lifts it there', ['lead', 'pad'], deep, 'high in its band', 2, 300],
    ['has nothing else in it', ['pad'], deep, 'low in its band', 4, 200],
    ['has the bass in it too', ['pad', 'bass'], deep, 'high in its band', 8, 300],
  ])(
    'is cut off as far as it has to be where its group %s',
    async (_, names, effect, pad, level, cut) => {
      const each = { lead: { sound: 'mid' }, bass: { sound: 'deep' }, pad: { sound: pad, level } }
      const groups = { one: { effects: [effect] } }
      const problem = await answered(tones(grouped(names, each), { groups }))
      expect(problem).toMatchObject({ code: 'crowded_low_end', parts: ['pad', 'bass'] })
      expect(JSON.stringify(problem.try)).toContain(`"lowCut":${cut}`)
    },
  )

  it('is told of and cut off as ever where an echo over the whole is all that is heard', async () => {
    const pad = { sound: 'high in its band', level: -8 }
    const each = { lead: { sound: 'mid' }, bass: { sound: 'deep' }, pad }
    // The weaker of the two is stronger in B, which is told of first.
    const play = { lead: 'C4:8', bass: 'C4:8', pad: ALL_OF_IT }
    const document = tones(grouped(['lead', 'pad'], each), {
      groups: { one: { effects: [dull] } },
      sections: { A: { bars: 2, play, moves: { 'bass.level': -3 } }, B: { bars: 2, play } },
      form: 'A B',
    })
    const { said, at, try: change } = await answered(document)
    const problem = await answered(changePiece(document, ECHO_ALONE).document)
    expect(problem).toMatchObject({ code: 'crowded_low_end', said, at, try: change })
  })

  it.each(['pad', 'bass'])(
    'is cut off no less far where "%s" is in a group that goes through no effect',
    async (name) => {
      // It is 20 dB further down where a cut takes far more of it. No group comes up for that.
      const each = {
        ...{ ...LEAD, bass: { sound: 'deep', level: -4 } },
        pad: { sound: 'deep, and then deeper', level: 7 },
      }
      const play = (cut: string) => ({
        play: { lead: 'C4:8', bass: 'C4:8', pad: { cut, at: [0] } },
      })
      const { try: change } = await answered(
        tones(grouped([name], each), {
          ...{ groups: { one: {} }, form: 'A B' },
          sections: {
            A: { bars: 2, ...play('0s-4s') },
            B: { bars: 2, ...play('4s-8s'), moves: { 'pad.level': -20 } },
          },
        }),
      )
      expect(JSON.stringify(change)).toContain('"lowCut":200')
    },
  )

  it('is one where both play, and not where the bass rests', async () => {
    const parts = { ...LEAD, bass: { sound: 'deep' }, pad: { sound: 'as deep', level: 5 } }
    const document = tones(parts, {
      sections: {
        A: { bars: 2, play: { lead: 'C4:8', bass: 'C4:8', pad: 'C4:8' } },
        B: { bars: 2, play: { lead: 'C4:8', pad: 'C4:8' } },
      },
      form: 'A B',
    })
    const [problem, ...more] = (await reporter.of(document)).report.problems
    expect(more).toEqual([])
    expect(problem).toMatchObject({ code: 'crowded_low_end', sections: ['A'] })
    // As loud as the bass to an ear, which takes 80 Hz for 1.2 dB louder than 60.
    expect(problem.measured).toBeCloseTo(-1.2, 0)
    const { report } = await reporter.changed(document, plays('A', { pad: 'off' }))
    expect(problemsIn(report)).toEqual([])
  })
})
