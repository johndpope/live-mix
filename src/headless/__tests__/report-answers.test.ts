// How far the change goes that a problem names, and what of a piece it is
// about. That such a change answers its problem in a whole piece is held in
// `report-planted.test.ts`. Here each is as much as it has to be and no more,
// and how much that is follows from tones that lie in one place.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { changePiece } from '../piece/change'
import { type Role } from '../piece/roles'
import { type Problem } from '../report'
import { recording, take, tone } from './piece-support'
import { hum, LEAD, level, plays, tones } from './report-claims'
import { problemsIn, Reporter } from './report-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 60_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

/** Tones that lie in one band, each a little beside the others, so that together they are as strong as their powers. */
const NEAR = [990, 1000, 1010, 1020, 1030, 980, 1040]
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

/** The one problem of a piece, once the change it names has left the piece with none. */
async function answered(document: JsonObject): Promise<Problem> {
  const made = await reporter.of(document)
  const [problem, ...more] = made.report.problems
  expect(more).toEqual([])
  expect(problemsIn(await reporter.answered(made, problem))).toEqual([])
  return problem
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
    // Chords lie 4 dB under a lead, which is enough. These were turned down, and the lead was turned up.
    const parts = crowd({ lead: ['lead', 6], chords: ['chords', -8] })
    const { try: change } = await answered(tones(parts, {}, { play: allPlay('lead', 'chords') }))
    expect(change).toEqual({ parts: { chords: { level: 0 }, lead: { level: 0 } } })
  })

  it('goes 6 dB over its place at the most, and what covers it most comes down by 6 at the most', async () => {
    // A texture has to be 12 dB under what is in its place, since it only colours the air. This one
    // lies 14 dB under the whole then, and the others come to 0.9 under it, a third of it the voice.
    const others = { voice: ['voice', 0], lead: ['lead', 0], chords: ['chords', 4] } as const
    const under = (more: Parameters<typeof crowd>[0]): JsonObject => {
      const parts = crowd({ ...others, ...more, air: ['texture', 0] })
      return tones(parts, {}, { play: allPlay(...Object.keys(parts)) })
    }
    const { try: change } = await answered(under({}))
    expect(change).toEqual({
      parts: { air: { level: 6 }, voice: { level: expect.any(Number) as number } },
    })
    const { voice } = (change as { parts: Record<string, { level: number }> }).parts
    expect(voice.level).toBeGreaterThanOrEqual(-6)
    expect(voice.level).toBeLessThanOrEqual(-3)

    // With a fourth beside them they come to more than that without the voice.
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
      tones({ ...LEAD, air }, {}, { moves: { 'air.resonance': 2, 'air.pan': [-0.5, 0.5] } }),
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

  it('is named no change where one of its moves could mean the cut then as well', async () => {
    // A move that names a control alone is refused once two effects have it.
    const long = (move: string) => ({ parts: { pad: { moves: { [move]: [20_000, 2000] } } } })
    const inA = (move: string) => ({ sections: { A: { moves: { [`pad.${move}`]: 2000 } } } })
    const own = { parts: { pad: { effects: ['parametric-eq'] } } }
    for (const moves of [long, inA]) {
      const document = changePiece(beside(-6), own).document
      const problem = await answered(changePiece(document, moves('parametric-eq.highCut')).document)
      expect(problem.how).toBe('Cut it off under 200 Hz, or lay it an octave higher')
      const { report } = await reporter.of(changePiece(document, moves('highCut')).document)
      expect(report.problems).toEqual([expect.objectContaining({ how: problem.how })])
      expect(report.problems[0]).not.toHaveProperty('try')
    }
  })

  it('has to be laid higher where 300 Hz is not enough', async () => {
    for (const document of [beside(-17), beside(0, 'at the edge, with its body near it')]) {
      const { report } = await reporter.of(document)
      expect(problemsIn(report)).toEqual(['crowded_low_end pad'])
      expect(report.problems[0]).not.toHaveProperty('try')
    }
  })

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
