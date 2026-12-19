// What was measured of a problem in each section that it is heard in. The figure
// that it has by itself is that of the worst of them, counts the places of all, or
// is measured over the whole piece, so it says of none of them what it is in there.
// Every sound here is plain enough to be reckoned with.

import { describe, expect, it } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type Problem, type Report } from '../report'
import { reportText } from '../report/words'
import { type MadeTone, partKnown, timeOf, toldOf } from './harmony-support'
import { STRICT } from './piece-support'
import { hum } from './report-claims'
import { Reporter } from './report-support'

type Told = Pick<Problem, 'measured' | 'wanted' | 'bySection'>

const reporter = new Reporter(
  ...[hum('mid', 1000, 'lead'), hum('high', 6300, 'pad')],
  ...[hum('deep', 60, 'bass'), hum('as deep', 80, 'pad')],
)

/** Four seconds in which both parts hold one note, and as many in which some controls are elsewhere. */
const twice = (parts: JsonObject, play: JsonObject, moves: JsonObject): JsonObject => ({
  ...{ tempo: 120, feel: STRICT, parts, form: 'A B' },
  sections: { A: { bars: 2, play }, B: { like: 'A', moves } },
})
const LEAD = { lead: { sound: 'mid' } }
const BOTH = { lead: 'C4:8', other: 'C4:8' }

const only = ({ problems }: Pick<Report, 'problems'>, code: Problem['code']): Problem => {
  const [its, ...others] = problems.filter((each) => each.code === code)
  expect(others).toEqual([])
  return its
}

/** What was measured in A and in B, and in no other section. */
function inEach({ bySection = [] }: Told): readonly number[] {
  expect(bySection.map(({ section }) => section)).toEqual(['A', 'B'])
  return bySection.map(({ measured }) => measured)
}

describe('a part that is too soft in two sections', () => {
  it('is hidden by as much in each as there is left of it there', async () => {
    // A tone that has the part `m` of the power of another in its place keeps (1 + m)^0.3 - 1 of its
    // m^0.3: at 10.5 dB under it 5 in a hundred, and at 16.5 two. A little more lies beside the other.
    const other = { sound: 'mid', role: 'chords', level: -6.5 }
    const play = { lead: 'C4:8', other: 'C#4:8' }
    const softer = { 'other.level': -6 }
    const { report } = await reporter.of(twice({ ...LEAD, other }, play, softer))
    const its = only(report, 'hidden_part')
    const [A, B] = inEach(its)
    expect(A).toBeGreaterThan(0.05)
    expect(A).toBeLessThan(0.065)
    expect(B).toBeGreaterThan(0.02)
    expect(B).toBeLessThan(0.03)
    expect(its.measured).toBe(B)
    // It has to be the same in both.
    expect(its.bySection?.map((each) => 'wanted' in each)).toEqual([false, false])
  })

  it('has to have less left of it in one in which more is heard', async () => {
    // Of five voices as loud as each other the last takes 5^0.3 - 4^0.3 of the whole, and 0.6 of that is asked for.
    const parts = {
      ...{ ...LEAD, other: { sound: 'mid', role: 'chords', level: -11 } },
      ...{ high: { sound: 'high' }, deep: { sound: 'deep' }, low: { sound: 'as deep' } },
    }
    const play = { lead: 'C4:8', other: 'C#4:8' }
    const { report } = await reporter.of({
      ...{ tempo: 120, feel: STRICT, parts, form: 'A B' },
      sections: {
        A: { bars: 2, play },
        B: { bars: 2, play: { ...play, high: 'D4:8', deep: 'D#4:8', low: 'E4:8' } },
      },
    })
    const its = only(report, 'hidden_part')
    const [A] = inEach(its)
    expect(its).toMatchObject({ measured: A, wanted: 0.07 })
    expect(its.bySection?.map(({ wanted }) => wanted)).toEqual([undefined, 0.063])
  })

  it('is not heard by as much in each as it lies under the whole there', async () => {
    // The place of a pad is 7 dB under that of a lead, which is all there is beside it.
    const other = { sound: 'high', level: -30 }
    const { report } = await reporter.of(twice({ ...LEAD, other }, BOTH, { 'other.level': -8 }))
    const its = only(report, 'silent_part')
    const [A, B] = inEach(its)
    expect(A).toBeCloseTo(-37, 0)
    expect(B).toBeCloseTo(-45, 0)
    // The mean of both powers.
    expect(its.measured).toBeCloseTo(-39.4, 0)
  })

  it('is far away by as much in each as is taken from it there', async () => {
    const other = { sound: 'high' }
    const document = twice({ ...LEAD, other }, BOTH, { 'other.level': -26 })
    const { report } = await reporter.changed(document, {
      sections: { A: { moves: { 'other.level': -16 } } },
    })
    const its = only(report, 'far_part')
    const [A, B] = inEach(its)
    expect(A).toBeCloseTo(-16, 0)
    expect(B).toBeCloseTo(-26, 0)
    expect(its.measured).toBeCloseTo(-18.6, 0)
  })

  it('has that of the worst place of a section that is played twice', async () => {
    const moves = {
      level: [
        [0, -30],
        [16, -30],
        [16, -38],
      ],
    }
    const document = twice({ ...LEAD, other: { sound: 'high', moves } }, BOTH, {})
    const its = only((await reporter.of({ ...document, form: 'A B A' })).report, 'silent_part')
    const [A, B] = inEach(its)
    expect(A).toBeCloseTo(-45, 0)
    expect(B).toBeCloseTo(-37, 0)
  })

  it('is no more than 60 dB down in one from which it was as good as taken out', async () => {
    const document = twice({ ...LEAD, other: { sound: 'high' } }, BOTH, { 'other.level': -80 })
    const { report } = await reporter.changed(document, {
      sections: { A: { moves: { 'other.level': -16 } } },
    })
    const [A, B] = inEach(only(report, 'far_part'))
    expect(A).toBeCloseTo(-16, 0)
    expect(B).toBe(-60)
  })

  it('has it of its only section too where the figure is over all of the piece', async () => {
    // In A it lies 33 dB under the whole, which is just heard, and in B 44.
    const other = { sound: 'high', level: -26 }
    const { report } = await reporter.of(twice({ ...LEAD, other }, BOTH, { 'other.level': -11 }))
    const its = only(report, 'silent_part')
    expect(its.sections).toEqual(['B'])
    expect(its.bySection?.map(({ section }) => section)).toEqual(['B'])
    expect(its.bySection?.[0].measured).toBeCloseTo(-44, 0)
    expect(its.measured).toBeCloseTo(-35.7, 0)
  })

  it('has none of its own in each where it is measured once, over all that plays', async () => {
    // The place of a pad is 5 dB under that of a bass, so with 5 more it is as loud.
    const parts = {
      ...{ ...LEAD, bass: { sound: 'deep' } },
      other: { sound: 'as deep', level: 5 },
    }
    const play = { ...BOTH, bass: 'C4:8' }
    const { report } = await reporter.of(twice(parts, play, { 'lead.level': -1 }))
    const its = only(report, 'crowded_low_end')
    expect(its.sections).toEqual(['A', 'B'])
    expect(its.bySection).toBeUndefined()
  })
})

describe('what is wrong between tones in two sections', () => {
  const IN_D = { key: 'D minor', form: 'A B' }
  /** Two sections of so many bars of D minor, or of these chords, in which these parts play. */
  const inTwo = (
    [A, B]: readonly JsonObject[],
    { chords = 'Dm | Dm', parts = PARTS, ...more }: { chords?: string; parts?: JsonObject } = {},
  ): JsonObject => ({
    ...{ ...IN_D, parts },
    sections: Object.fromEntries(
      [A, B].map((play, index) => [index === 0 ? 'A' : 'B', { bars: 2, chords, play }]),
    ),
    ...more,
  })
  const PARTS = {
    ...{ keys: { sound: 'tine-piano' }, voice: { sound: 'flute' }, bass: { sound: 'string-bass' } },
  }

  it.each<[code: Problem['code'], A: JsonObject, B: JsonObject]>([
    [
      'clash',
      { keys: '[D4 F4]:8', voice: 'Eb4:2 r:6' },
      { keys: '[D4 F4]:8', voice: 'Eb4:2 r:2 F#4:2 r:2' },
    ],
    ['clash_in_part', { keys: '[C3 C#4]:2 r:6' }, { keys: '[C3 C#4]:2 r:2 [C3 C#4]:2 r:2' }],
    [
      'tone_outside',
      { keys: '[D4 F4]:8', voice: 'G#4:2 r:6' },
      { keys: '[D4 F4]:8', voice: 'G#4:2 r:2 G#4:2 r:2' },
    ],
  ])('is counted in each: %s', async (code, ...each) => {
    const its = only(await toldOf(inTwo(each)), code)
    expect(inEach(its)).toEqual([1, 2])
    expect(its).toMatchObject({ measured: 3, wanted: 0 })
    // Of one section it is what the problem has by itself.
    const alone = only(await toldOf({ ...inTwo(each), form: 'B' }), code)
    expect(alone.measured).toBe(2)
    expect(alone.bySection).toBeUndefined()
  })

  it('is as far over the new chord in each as the old one is louder there', async () => {
    // Beside the E flat that comes under it the D is twice as loud in A, and four times in B.
    const play = { keys: 'D3:4 r:4', bass: 'r:4 Eb3:4' }
    const keys: MadeTone[] = [
      [50, 0, 4.9, { gain: 0.2 }],
      [50, 8, 4.9, { gain: 0.4 }],
    ]
    const bass: MadeTone[] = [4, 12].map((beat) => [51, beat, 4, { gain: 0.1 }])
    const document = inTwo([play, play], { chords: 'Dm | Eb' })
    const its = only(await toldOf(document, { keys, bass }), 'chord_rings_on')
    expect(inEach(its)).toEqual([6, 12])
    // By itself it has that of the place that is told first, and both last as long.
    expect(its.at?.[0].section).toBe('A')
    expect(its.measured).toBe(6)
  })

  it('is as far off in each as its worst tone is there', async () => {
    const play = { voice: 'A4:4 D4:2 F4:2', keys: '[D4 F4 A4]:8' }
    const voice = [68.8, 68.6].flatMap((flat, index): MadeTone[] => [
      [flat, 8 * index, 4],
      ...([62, 65] as const).map((note, n): MadeTone => [note, 8 * index + 4 + 2 * n, 2]),
    ])
    const its = only(await toldOf(inTwo([play, play]), { voice }), 'out_of_tune')
    expect(inEach(its)).toEqual([20, 40])
    expect(its.measured).toBe(40)
  })

  it('has one figure for all of it where it is so of a part as a whole', async () => {
    const play = { voice: 'A4:8', keys: '[D4 F4 A4]:8' }
    const line: MadeTone[] = [0, 8].map((beat) => [69, beat, 8])
    const part = partKnown('voice', line, timeOf('Dm | Dm | Dm | Dm'))
    const voice = { ...part, tones: part.tones.map((tone) => ({ ...tone, lost: 10 })) }
    const its = only(await toldOf(inTwo([play, play]), { voice }), 'gone_in_mono')
    expect(its.measured).toBe(10)
    expect(its.at?.map(({ section }) => section)).toEqual(['A', 'B'])
    expect(its.bySection).toBeUndefined()
  })
})

describe('the text of a report', () => {
  it('has nothing of what it was in each section', async () => {
    const parts = { ...LEAD, other: { sound: 'high', level: -30 } }
    const { report } = await reporter.of(twice(parts, BOTH, { 'other.level': -8 }))
    const without = report.problems.map(({ bySection, ...its }) => {
      expect(bySection).toHaveLength(2)
      return its
    })
    expect(reportText(report)).toBe(reportText({ ...report, problems: without }))
  })
})
