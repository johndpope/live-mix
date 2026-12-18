// How far the strokes of a part of ticks peak over all that sounds with them.
// What is said of it is held against the finished piece itself: these ticks
// fall on every beat, so everybody can read off the file how high it goes on
// a beat, and how high between two of them.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { type PartSound } from '../piece/format'
import { reportText } from '../report'
import { type PieceReport } from '../report/types'
import { recording, take, tone } from './piece-support'
import { type Made, Reporter } from './report-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 60_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

/** A sound with one loudness for as long as it lasts, or with one that falls. */
const sound = (
  id: string,
  role: 'pad' | 'hats' | 'kick',
  seconds: number,
  at: (sec: number) => number,
  note: number | null = null,
): PartSound =>
  recording(id, { seconds, note, takes: () => Promise.resolve([take(seconds, at)]) }, { role })

/** So long are a tick and a beat, in seconds. */
const TICK = 0.01
const BEAT = 0.5
const reporter = new Reporter(
  sound('hum', 'pad', 8, tone(200, 0.2), 60),
  sound('tick', 'hats', 0.4, (sec) => (sec < TICK ? tone(3000, 0.9)(sec) : 0)),
  sound('thud', 'kick', 0.4, (sec) => Math.exp(-sec / 0.08) * tone(90, 0.9)(sec)),
  // It is struck like a tick and rings on up to the next one.
  sound('ring', 'hats', BEAT, (sec) => tone(500, sec < 0.004 ? 0.9 : 0.12)(sec)),
)

/** One hum over each of two sections, with something on every beat. In B the hum is softer by six dB. */
const beside = (part: JsonObject): JsonObject => ({
  tempo: 60 / BEAT,
  parts: { hum: 'hum', part },
  sections: {
    A: { bars: 4, play: { hum: 'C4:16', part: { steps: 'x...x...x...x...' } } },
    B: { like: 'A', moves: { 'hum.level': -6 } },
  },
  form: 'A B',
})

const pieceIn = ({ report }: Made): PieceReport => {
  if (!report.piece) throw new Error('nothing was made')
  return report.piece
}
const partIn = (made: Made, name: string) => pieceIn(made).parts.find((part) => part.name === name)

/** Every stroke of a part is as hard as the others, and on its beat. */
const EVEN = { loose: 0, touch: 0, shape: 0 }

/** How high the file goes on the beats and how high between them, from one second on up to another. */
function peaksIn({ rendered: { audio } }: Made, from: number, to: number) {
  let [on, between] = [0, 0]
  for (const channel of audio.channels) {
    for (let i = from * audio.sampleRate; i < to * audio.sampleRate; i += 1) {
      const since = (i / audio.sampleRate) % BEAT
      const its = Math.abs(channel[i])
      if (since < TICK) on = Math.max(on, its)
      else if (since > 5 * TICK && since < BEAT - TICK) between = Math.max(between, its)
    }
  }
  return { on, between }
}

/** How far a tick goes over all else, in dB. In the file it lies on that, and in the worst case adds up with it. */
function overIn(made: Made, from: number, to: number): number {
  const { on, between } = peaksIn(made, from, to)
  return 20 * Math.log10((on - between) / between)
}

describe('a part of ticks', () => {
  it('is told where it peaks over the rest by most, however soft it is by its loudness', async () => {
    const made = await reporter.of(beside({ sound: 'tick', level: -18 }))
    const { peaks } = partIn(made, 'part') ?? {}
    expect(peaks?.section).toBe('B')
    // The hum of the first section rings on for a moment.
    expect(Math.abs((peaks?.over ?? 0) - overIn(made, 9, 16))).toBeLessThan(1)
    expect(overIn(made, 9, 16)).toBeGreaterThan(overIn(made, 1, 8) + 4)
    const [, B] = pieceIn(made).sections
    expect(B.levels.part).toBeLessThan(-5)
    expect(reportText(made.report)).toContain(`, peaks ${peaks?.over} dB over the rest in B | `)
  })

  it('is told so where the strongest of them is the very beginning of the piece', async () => {
    const all = beside({ sound: 'tick', level: -9 })
    const made = await reporter.of({ ...all, feel: EVEN, form: 'A' })
    const { peaks } = partIn(made, 'part') ?? {}
    expect(peaks?.section).toBe('A')
    expect(Math.abs((peaks?.over ?? 0) - overIn(made, 1, 8))).toBeLessThan(1)
  })

  it('is told by the time at which it is strongest where its section is played twice', async () => {
    const louder = {
      level: [
        [0, 0],
        [15.8, 0],
        [15.9, 6],
      ],
    }
    const all = beside({ sound: 'tick', level: -18, moves: louder })
    const made = await reporter.of({ ...all, feel: EVEN, form: 'A A' })
    const { peaks } = partIn(made, 'part') ?? {}
    expect(Math.abs((peaks?.over ?? 0) - overIn(made, 9, 16))).toBeLessThan(1)
    expect(overIn(made, 9, 16)).toBeGreaterThan(overIn(made, 1, 8) + 4)
  })

  it('is told by some of its seconds in a long section, as many before a change as after it', async () => {
    // The hum is softer by six dB in the last two of its five parts, so the second in the middle is a loud one.
    const softer = {
      'hum.level': [
        [0, 0],
        [47.8, 0],
        [47.9, -6],
      ],
    }
    const { sections, ...piece } = beside({ sound: 'tick', level: -9 }) as Record<
      string,
      JsonObject
    >
    const steps = { steps: 'x...x...x...x...' }
    const long = { bars: 20, play: { hum: 'C4:16 '.repeat(5), part: steps }, moves: softer }
    const document = { ...piece, feel: EVEN, sections: { ...sections, long }, form: 'long' }
    const made = await reporter.of(document)
    const { peaks } = partIn(made, 'part') ?? {}
    expect(Math.abs((peaks?.over ?? 0) - overIn(made, 9, 16))).toBeLessThan(1)
    expect(overIn(made, 33, 39)).toBeGreaterThan(overIn(made, 9, 16) + 4)
  })

  it('is not where it is alone, and stands out of nothing', async () => {
    const { sections, ...piece } = beside({ sound: 'tick', level: 0 }) as Record<string, JsonObject>
    const alone = { bars: 4, play: { part: { steps: 'x...x...x...x...' } } }
    const made = await reporter.of({ ...piece, sections: { ...sections, C: alone }, form: 'C' })
    expect(partIn(made, 'part')).not.toHaveProperty('peaks')
  })

  it('is told as high as the finished piece goes where a limiter holds its strokes down', async () => {
    const loud = beside({ sound: 'tick', level: 0 })
    const made = await reporter.of({ ...loud, feel: EVEN, form: 'B', mix: { loudness: -6 } })
    expect(pieceIn(made).limited).toBeGreaterThan(6)
    const { peaks } = partIn(made, 'part') ?? {}
    expect(Math.abs((peaks?.over ?? 0) - overIn(made, 1, 8))).toBeLessThan(3)
  })

  it.each([-25, -30])('is not where its strokes are no 3 dB over the rest: %d', async (level) => {
    const made = await reporter.of(beside({ sound: 'tick', level }))
    expect(overIn(made, 9, 16)).toBeLessThan(3)
    expect(partIn(made, 'part')).not.toHaveProperty('peaks')
    expect(reportText(made.report)).not.toContain('over the rest in')
  })
})

describe('any other part', () => {
  it.each(['thud', 'ring'])(
    'is not told of, since its loudness says how strong it is: %s',
    async (its) => {
      const made = await reporter.of(beside({ sound: its, level: 9 }))
      const { on, between } = peaksIn(made, 9, 16)
      expect(on).toBeGreaterThan(1.5 * between)
      for (const name of ['part', 'hum']) expect(partIn(made, name)).not.toHaveProperty('peaks')
    },
  )
})
