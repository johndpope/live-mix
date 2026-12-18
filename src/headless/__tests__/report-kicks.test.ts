// What the kick of a kit rings on where a move changes its kit. What is said
// of it is held against the finished file: nothing else sounds here, so the
// note is counted off it, swing by swing.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { type PartReport, reportText } from '../report'
import { type Made, Reporter } from './report-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 60_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const reporter = new Reporter()

/** A kick strikes on the last three beats of a bar, long after what changes at the start of it. */
const AFTER_IT: JsonValue = { steps: { kick: '....x...x...x...' } }

/** A kick alone, a beat a second and one bar to a section. It is played with no looseness, so that each stroke falls on its beat. */
const kickIn = (
  moves: JsonObject,
  form: string,
  { kit = 'Deep', play = AFTER_IT }: { kit?: string; play?: JsonValue } = {},
): JsonObject => ({
  tempo: 60,
  key: 'F minor',
  feel: { loose: 0, touch: 0, shape: 0 },
  parts: { kick: { sound: 'club-kit', params: { kit, variation: 0 } } },
  sections: {
    A: { bars: 1, play: { kick: play } },
    ...Object.fromEntries(
      Object.entries(moves).map(([name, its]) => [name, { like: 'A', moves: its }]),
    ),
  },
  form,
  mix: { loudness: -24 },
})

const NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']

/** The note that the file swings at once the fall of a stroke is over: so many swings from one crossing of nothing to a later one. */
function noteAt({ rendered: { audio } }: Made, sec: number): string {
  const [left] = audio.channels
  const crossings: number[] = []
  for (
    let i = Math.round((sec + 0.1) * audio.sampleRate);
    i < (sec + 0.4) * audio.sampleRate;
    i += 1
  ) {
    if (left[i] <= 0 && left[i + 1] > 0) crossings.push(i - left[i] / (left[i + 1] - left[i]))
  }
  const [first, last] = [crossings[0], crossings[crossings.length - 1]]
  const hz = ((crossings.length - 1) * audio.sampleRate) / (last - first)
  const note = Math.round(69 + 12 * Math.log2(hz / 440))
  return `${NAMES[note % 12]}${Math.floor(note / 12) - 1}`
}

/** The notes of a bar of the file at its strokes, one after another, each once for as long as it stays. */
const notesIn = (made: Made, bar: number, beats = [1, 2, 3]): string[] =>
  beats
    .map((beat) => noteAt(made, bar * 4 + beat))
    .filter((note, stroke, all) => note !== all[stroke - 1])

const kickOf = ({ report }: Made): PartReport['kick'] => report.piece?.parts[0].kick
const lineOf = ({ report }: Made): string | undefined =>
  reportText(report)
    .split('\n')
    .find((line) => line.startsWith('  kick rings on: '))

describe('a move of the kit', () => {
  it('is told with what the kick rings on in each section', async () => {
    const made = await reporter.of(kickIn({ B: { 'kick.kit': 'Firm' }, C: {} }, 'A B C'))
    expect([0, 1, 2].map((bar) => notesIn(made, bar))).toEqual([['F1'], ['G1'], ['F1']])
    expect(kickOf(made)).toEqual([
      { section: 'A', on: ['F1'] },
      { section: 'B', on: ['G1'] },
      { section: 'C', on: ['F1'] },
    ])
    expect(lineOf(made)).toBe('  kick rings on: F1 in A and C, G1 in B')
  })

  it('is told note after note where the kick changes within a section', async () => {
    const kit: JsonValue = [
      [0, 'Deep'],
      [2.5, 'Firm'],
    ]
    const made = await reporter.of(kickIn({ B: { 'kick.kit': kit } }, 'A B'))
    expect([0, 1].map((bar) => notesIn(made, bar))).toEqual([['F1'], ['F1', 'G1']])
    expect(lineOf(made)).toBe('  kick rings on: F1 in A, F1 and then G1 in B')
  })

  it('is told also where it comes and goes again within a section', async () => {
    const kit: JsonValue = [
      [0, 'Deep'],
      [1.5, 'Firm'],
      [2.5, 'Deep'],
    ]
    const play = { steps: { kick: 'x...x...x...x...' } }
    const made = await reporter.of(kickIn({ B: { 'kick.kit': kit } }, 'A B', { play }))
    expect(notesIn(made, 1, [0, 1, 2, 3])).toEqual(['F1', 'G1', 'F1'])
    expect(lineOf(made)).toBe('  kick rings on: F1 in A, F1 and then G1 and then F1 in B')
  })

  it('is told as it is in the file, for a stroke at the very moment of the change too', async () => {
    const play = { steps: { kick: 'x...x...x...x...' } }
    const made = await reporter.of(kickIn({ B: { 'kick.kit': 'Firm' } }, 'A B B A', { play }))
    const [first, ...bars] = [0, 1, 2, 3].map((bar) => ({
      section: 'ABBA'[bar],
      on: notesIn(made, bar, [0, 1, 2, 3]),
    }))
    expect(first.on).toEqual(['F1'])
    const told = kickOf(made) ?? []
    expect(told[0]).toEqual(first)
    for (const bar of bars) expect(told).toContainEqual(bar)
    expect(told.length).toBeLessThanOrEqual(4)
  })

  it('is told of a stroke on another key too, in a section that keeps one kit', async () => {
    const play = 'C4:1 C4:1 C5:1 C4:1'
    const made = await reporter.of(kickIn({ B: { 'kick.kit': 'Firm' } }, 'A B', { play }))
    const [asWritten, moved] = [0, 1].map((bar) => notesIn(made, bar))
    expect([asWritten, moved]).toEqual([
      ['F1', 'F2', 'F1'],
      ['G1', 'G2', 'G1'],
    ])
    expect(kickOf(made)?.map(({ on }) => on.slice(-3))).toEqual([asWritten, moved])
  })

  it('is told where it leaves the kick on the note it had', async () => {
    const made = await reporter.of(kickIn({ B: { 'kick.kit': 'Bright' } }, 'A B', { kit: 'Firm' }))
    expect([0, 1].map((bar) => notesIn(made, bar))).toEqual([['G1'], ['G1']])
    expect(lineOf(made)).toBe('  kick rings on: G1 all along')
  })
})

describe('a kick among other drums', () => {
  /** A kick as above, with whatever is struck beside it, whose kit is another in B. */
  const beside = (
    sound: string,
    [kit, other]: readonly string[],
    drums: JsonObject,
  ): JsonObject => ({
    ...kickIn({ B: { 'kick.kit': other } }, 'A B', {
      play: { steps: { kick: '....x...x...x...', ...drums } },
    }),
    parts: { kick: { sound, params: { kit, variation: 0 } } },
  })

  it.each([
    ['a hand drum that is struck while it rings', 'club-kit', ['Firm', 'Deep'], 'low conga'],
    ['a deep tom that is struck with it', 'drum-kit', ['Tight', 'Deep'], 'low tom'],
    ['a snare that is struck while it rings', 'drum-kit', ['Deep', 'Paper'], 'snare'],
  ])('is told by its own note beside %s', async (_, sound, kits, drum) => {
    const alone = await reporter.of(beside(sound, kits, {}))
    const rings = [0, 1].map((bar) => ({ section: 'AB'[bar], on: notesIn(alone, bar) }))
    expect(rings[0].on).not.toEqual(rings[1].on)
    const among = await reporter.of(beside(sound, kits, { [drum]: 'XXXXXXXXXXXXXXXX' }))
    expect([alone, among].map(kickOf)).toEqual([rings, rings])
  })

  it('is not told where they leave no time to measure it', async () => {
    const piece = beside('club-kit', ['Firm', 'Deep'], { 'low conga': 'XXXXXXXXXXXXXXXX' })
    const { report } = await reporter.of({ ...piece, tempo: 120 })
    expect(report.piece?.parts[0]).not.toHaveProperty('kick')
  })
})

describe('any other move', () => {
  it('is told where it tunes the kick', async () => {
    const made = await reporter.of(kickIn({ B: { 'kick.tune': 3 } }, 'A B'))
    expect([0, 1].map((bar) => notesIn(made, bar))).toEqual([['F1'], ['Ab1']])
    expect(lineOf(made)).toBe('  kick rings on: F1 in A, Ab1 in B')
  })

  it.each<[string, number, JsonValue, string]>([
    // A kit has no kick that swings less than 24 times a second, which is a little under G0.
    ['as low as that goes', -12, AFTER_IT, 'G0'],
    ['an octave higher', 12, AFTER_IT, 'F2'],
    ['as high as that goes, on its key an octave up', 12, 'r:1 C5:1 C5:1 C5:1', 'F3'],
  ])('is told where it tunes the kick %s', async (_, tune, play, note) => {
    const made = await reporter.of(kickIn({ B: { 'kick.tune': tune } }, 'A B', { play }))
    const [asWritten, moved] = [0, 1].map((bar) => notesIn(made, bar))
    expect(moved).toEqual([note])
    expect(lineOf(made)).toBe(`  kick rings on: ${asWritten[0]} in A, ${note} in B`)
  })

  it('is not where the kick stays as it is tuned', async () => {
    const others: readonly JsonObject[] = [{ 'kick.tone': 0.9 }, { 'kick.level': 3 }]
    for (const moves of others) {
      const made = await reporter.of(kickIn({ B: moves }, 'A B'))
      expect([0, 1].map((bar) => notesIn(made, bar))).toEqual([['F1'], ['F1']])
      expect(made.report.piece?.parts[0]).not.toHaveProperty('kick')
      expect(lineOf(made)).toBeUndefined()
    }
  })
})
