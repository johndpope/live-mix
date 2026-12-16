// When what a report says is heard. Each time has to lie where the thing it is
// of was put: a person who goes there and hears nothing wrong stops believing
// the rest.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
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
import { type Spot, whenSaid, worstOf } from '../report/moments'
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
const reporter = new Reporter(
  // A D of the second one lies at 208 Hz, beside the C of the first.
  ...[hum('soft', 200), hum('cover', 185), hum('plucked', 200, (sec) => Math.exp(-2 * sec))],
  ...[hum('high', 2000), hum('low', 70)],
  { ...hum('deep', 60), role: 'bass' },
  recording(
    'whistle',
    { seconds: 8, takes: () => Promise.resolve([take(8, tone(3000, 0.2))]) },
    { role: 'lead' },
  ),
  recording('hit', { seconds: 0.1, takes: () => Promise.resolve([take(0.1, click(0.9))]) }),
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
    expect(problemsIn((await reporter.of(covered([-1, 7], { loop: true }))).report)).toEqual([])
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

  /** The same with the pad written as notes of two bars, on some sound. */
  const long = (sound: string): JsonObject => {
    const notes = { notes: [0, 8, 16, 24].map((beat) => [beat, 8, 'C4']) }
    const document = covered([3, 4])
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

  it('is none where what it struck has died away by itself', async () => {
    const { report } = await reporter.of(long('plucked'))
    expect(problemsIn(report)).toEqual([])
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
    const put = [
      [0, 0],
      [8, 0],
      [8, -24],
      [16, -24],
      [16, 0],
    ]
    expect(await moved(put)).toEqual(['hidden_part pad'])
  })
})

describe('every stretch of a claim', () => {
  it('is found, and the report keeps three of them', async () => {
    const { rendered, document } = await reporter.of(
      covered([], {
        sections: {
          A: {
            bars: 4,
            play: { pad: line(4, () => 'C4:4'), cover: 'r:4 | D4:4 | D4:4 | r:4' },
          },
        },
        form: 'A A A A A',
      }),
    )
    const { report, claims } = await reportEverywhere(rendered, document, { sliceMs: 0 })
    expect(timesOf(report, only(report, 'hidden_part'))).toHaveLength(3)
    const [{ its, where }] = claims.problems
    expect(its.code).toBe('hidden_part')
    // The second and the third of four bars, five times over.
    expect(
      [...where].map(({ startSec, endSec }) =>
        [startSec, endSec].map((sec) => Math.round(sec * 10)),
      ),
    ).toEqual([0, 1, 2, 3, 4].map((round) => [round * 96 + 24, round * 96 + 72]))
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
    for (const { beat = 0 } of at) {
      expect(beat * 4).toBe(Math.round(beat * 4))
      expect(beat).toBeLessThan(5)
    }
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
    expect(remarked(report, 'silence_inside').at).toEqual([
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
    const report = await sound(8, added(within(0, 8, tone(330, 0.05)), within(3, 3.1, over)))
    expect(report.problems).toEqual([])
    const [first, ...others] = remarked(report, 'over_full_scale').at ?? []
    expect(others).toEqual([])
    expect(first.seconds).toBeGreaterThanOrEqual(3)
    expect(first.seconds).toBeLessThan(3.1)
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
  })

  it('are where in a stretch it holds most, when that is known', () => {
    const where = [spot(2, 1, { endSec: 10, worst: { startSec: 6, endSec: 8 } })]
    expect(worstOf(where, timeline)).toEqual([{ seconds: 6, lasts: 2, section: 'A', bar: 4 }])
  })

  it('have the beat of what is struck, and no bar past the last or before the first', () => {
    expect(worstOf([spot(3.5, 1, { beat: 7 })], timeline)).toEqual([
      { seconds: 3.5, lasts: 0.5, section: 'A', bar: 2, beat: 4 },
    ])
    expect(worstOf([spot(16.2, 1)], timeline)).toEqual([{ seconds: 16.2, lasts: 0.5 }])
    const led = new Timeline([{ ...FOUR, pickup: 2 }], false)
    expect(worstOf([spot(0.2, 1)], led)).toEqual([{ seconds: 0.2, lasts: 0.5 }])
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
