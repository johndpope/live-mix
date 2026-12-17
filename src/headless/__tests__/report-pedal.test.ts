// What a report says and shows of a pedal: where it comes up, in words and
// under the notes of its part.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonValue } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { type Outline, outlineText } from '../report'
import { drawnOf } from '../report/drawn'
import { laneStrips } from '../report/lanes'
import { pedalSaid } from '../report/pedals'
import { type PictureLane, type Strip } from '../report/picture'
import { LOW, outlineOf } from './pedal-support'
import { STRICT } from './piece-support'
import { Reporter } from './report-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 30_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

/** Down, up for a moment from beat 3.5 on, and half down. */
const BY_HAND: JsonValue = [
  [0, 1],
  [3.5, 0],
  [4, 0.5],
]

describe('where a pedal is', () => {
  const pedalOf = ({ piece }: Outline): unknown => piece.parts[0].pedal

  it('is told by the beats of each section on which it comes up', async () => {
    const play = { keys: LOW }
    const sections = {
      A: { bars: 4, chords: '| C | F G | C | % |', play },
      B: { bars: 4, play, pedal: { keys: 'down' } },
      C: { bars: 4, play, pedal: { keys: 'off' } },
      D: { bars: 4, play, pedal: { keys: BY_HAND } },
      E: { bars: 4, pedal: { keys: 'bars' }, play: { tines: 'C4:4' } },
    }
    const parts = { keys: { sound: 'felt-piano', pedal: 'chords' }, tines: 'tine-piano' }
    const outline = await outlineOf('chords', {}, { parts, sections, form: 'A B C D A E' })
    expect(pedalOf(outline)).toEqual([
      { section: 'A', beats: 16, changes: [0, 4, 6, 8] },
      { section: 'B', beats: 16, changes: [0] },
      { section: 'D', beats: 16, changes: [3.5] },
    ])
    expect(outline.piece.parts[1]).not.toHaveProperty('pedal')
  })

  it('is told by the beat that is written, however late the hand is', async () => {
    const outline = await outlineOf('bars', {}, { feel: { ...STRICT, late: 40 } })
    expect(pedalOf(outline)).toEqual([{ section: 'A', beats: 16, changes: [0, 4, 8, 12] }])
  })

  it.each<[string, number[]]>([
    ['up on beat 0', [0]],
    ['up on beats 0 and 4', [0, 4]],
    ['up every 4 beats', [0, 4, 8]],
    ['up every beat', Array.from({ length: 12 }, (_, beat) => beat)],
    ['up on beats 0, 3 and 6', [0, 3, 6]],
    ['up on beats 0, 4 and 9', [0, 4, 9]],
    ['up on beats 4, 8 and 12', [4, 8, 12]],
    ['never up', []],
  ])('is said as %s, of a section of twelve beats', (said, changes) => {
    expect(pedalSaid([{ section: 'A', beats: 12, changes }])).toBe(`${said} in A`)
  })

  it('is a line of text under the part', async () => {
    const play = { keys: LOW }
    const sections = {
      A: { bars: 4, play, pedal: { keys: 'bars' } },
      B: { bars: 4, play, pedal: { keys: [0, 4, 6] } },
      C: { like: 'A' },
      D: { bars: 4, play, pedal: { keys: [[0, 1]] } },
    }
    const text = outlineText(await outlineOf('off', {}, { sections, form: 'A B C D' })).split('\n')
    const row = text.findIndex((line) => line.startsWith('keys | '))
    expect(text[row + 1]).toBe(
      '  pedal: up every 4 beats in A and C, up on beats 0, 4 and 6 in B, never up in D',
    )
  })

  it('is no line of text for a part without one, or with one only where it rests', async () => {
    expect(outlineText(await outlineOf('off'))).not.toContain('pedal')
    const sections = {
      A: { bars: 4, play: { keys: LOW } },
      B: { bars: 4, play: { keys: 'r | r | r | r' }, pedal: { keys: 'bars' } },
    }
    const outline = await outlineOf('off', {}, { sections, form: 'A B' })
    expect(outline.piece.parts[0]).not.toHaveProperty('pedal')
    expect(outlineText(outline)).not.toContain('pedal')
  })
})

describe('a pedal in the picture', () => {
  it('is down from where the dampers are off the strings to where they are on them again', async () => {
    const { rendered } = await new Reporter().of({
      ...{
        tempo: 120,
        feel: STRICT,
        parts: { keys: { sound: 'felt-piano' }, tines: 'tine-piano' },
      },
      sections: {
        A: {
          ...{ bars: 2, play: { keys: 'C4:8', tines: 'C5:8' } },
          pedal: { keys: BY_HAND },
        },
      },
    })
    const { lanes } = drawnOf(rendered, new Float32Array())
    expect(lanes[0].pedal).toEqual([
      { atSec: 0, durSec: 1.75, depth: 1 },
      { atSec: 2, durSec: expect.any(Number), depth: 0.5 },
    ])
    expect(lanes[1]).not.toHaveProperty('pedal')
  })

  it('goes on to the end of a piece that loops', async () => {
    const { rendered } = await new Reporter().of({
      ...{ tempo: 120, loop: true, parts: { keys: { sound: 'felt-piano', pedal: 'down' } } },
      sections: { A: { bars: 1, play: { keys: 'C4:4' } } },
    })
    const { lanes } = drawnOf(rendered, new Float32Array())
    expect(lanes[0].pedal).toEqual([{ atSec: 0, durSec: 2, depth: 1 }])
  })

  // --- One lane ---

  interface Bar {
    readonly x: number
    readonly y: number
    readonly wide: number
    readonly high: number
    readonly colour: string
  }
  /** What a strip draws of eight seconds, with so many columns for each of them. */
  const barsIn = (strip: Strip, each = 100): Bar[] => {
    const bars: Bar[] = []
    const column = (sec: number): number => Math.floor(Math.min(8, Math.max(0, sec)) * each)
    strip.draw(
      {
        fill: (x, y, wide, high, colour) => bars.push({ x, y, wide, high, colour }),
        write: () => undefined,
      },
      { from: 0, to: 8 * each, seconds: 8, column },
    )
    return bars
  }
  const NOTES = [60, 72].map((note, n) => ({ atSec: n, durSec: 1, note, gain: 0.7 }))
  const lane = (...pedal: NonNullable<PictureLane['pedal']>): PictureLane => ({
    ...{ name: 'keys', notes: NOTES, pedal },
  })
  const [WITHOUT] = laneStrips([{ name: 'keys', notes: NOTES }], 1000, false)

  it('is a line under the notes, free wherever it is changed', () => {
    const [strip] = laneStrips(
      [lane({ atSec: 0.1, durSec: 1.9, depth: 1 }, { atSec: 2.15, durSec: 2, depth: 1 })],
      ...([1000, false] as const),
    )
    const [notes, line] = [barsIn(WITHOUT), barsIn(strip).slice(2)]
    expect(barsIn(strip).slice(0, 2)).toEqual(notes)
    expect(line.map(({ x, wide }) => [x, wide])).toEqual([
      [10, 190],
      [215, 200],
    ])
    // Under the lowest note, and beside its own name.
    const named = strip.marks?.find(({ text }) => text === 'pedal')
    for (const { y, high } of line) {
      expect(y).toBeGreaterThan(Math.max(...notes.map((note) => note.y + note.high)))
      expect(y + high).toBeLessThan(strip.high)
      expect(y + high / 2).toBeCloseTo(named?.middle ?? NaN, 0)
    }
    expect(WITHOUT.marks?.some(({ text }) => text === 'pedal')).toBe(false)
    expect(strip.high).toBeGreaterThan(WITHOUT.high)
  })

  it('has a free dot or two at a change that is shorter than a column', () => {
    const [strip] = laneStrips(
      [lane({ atSec: 0, durSec: 4, depth: 1 }, { atSec: 4.15, durSec: 3, depth: 1 })],
      ...([1000, false] as const),
    )
    const [one, other] = barsIn(strip, 5).slice(2)
    expect(other.x - (one.x + one.wide)).toBeGreaterThanOrEqual(2)
  })

  it('is thinner where it is half down, and goes on where it only goes deeper', () => {
    const [strip] = laneStrips(
      [lane({ atSec: 0, durSec: 4, depth: 0.5 }, { atSec: 4, durSec: 4, depth: 1 })],
      ...([1000, false] as const),
    )
    const [half, whole] = barsIn(strip).slice(2)
    expect(half.high).toBe(whole.high / 2)
    expect(whole.x).toBe(half.x + half.wide)
  })

  it('finds room among many parts', () => {
    const lanes = Array.from({ length: 24 }, () => lane({ atSec: 0, durSec: 8, depth: 1 }))
    const strips = laneStrips(lanes, 1130, false)
    expect(strips.reduce((sum, { high }) => sum + high, 0)).toBeLessThanOrEqual(1130)
    expect(strips).toHaveLength(24)
  })
})
