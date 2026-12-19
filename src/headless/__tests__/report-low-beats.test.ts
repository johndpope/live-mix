// A kick and a bass that strike together. Here each is a tone of 60 Hz, so
// what the two come to is known: where they stand alike they add up, and where
// one stands against the other they take from each other. The bass has two
// takes, one of each kind, that are played in turn. What is told to be written
// is tried on the instruments of the bank.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { type JsonObject, type JsonValue } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { applyChange } from '../change'
import { type PartSound } from '../piece/format'
import { type Role } from '../piece/roles'
import { type Close } from '../report/moments'
import { recording, take, tone } from './piece-support'
import { hum } from './report-claims'
import { type Made, problemsIn, Reporter } from './report-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 60_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

/** Half a second of 60 Hz for each of `gains`. One under 0 stands against one over it. */
const struck = (id: string, role: Role, ...gains: readonly number[]): PartSound =>
  recording(
    id,
    {
      ...{ seconds: 0.5, note: 60 },
      takes: () => Promise.resolve(gains.map((gain) => take(0.5, tone(60, gain)))),
    },
    { role },
  )
const reporter = new Reporter(
  ...[struck('thump', 'kick', 0.2), struck('in turn', 'bass', 0.2, -0.2)],
  ...[hum('low', 63, 'pad'), hum('high', 1000, 'pad')],
)

const made = (piece: JsonObject, changes: readonly JsonObject[]): Promise<Made> =>
  reporter.of(changes.reduce<JsonValue>((all, each) => applyChange(all, each), piece) as JsonObject)
/** What is said of a kick and a bass, which is never more than near to being wrong. */
function saidOf({ report }: Made): readonly Close[] {
  expect(problemsIn(report)).not.toContain('crowded_low_end kick')
  return (report.close ?? []).filter(({ parts }) => parts?.join() === 'kick,bass')
}

describe('a kick and a bass on the same beat of bars with the same notes', () => {
  /** Both strike the first beat of four bars. The bass is loose by next to nothing, and can be told not to be. */
  const PIECE: JsonObject = {
    ...{ tempo: 120, feel: { loose: 0, touch: 0, shape: 0 } },
    parts: {
      kick: { sound: 'thump' },
      bass: { sound: 'in turn', level: -6, feel: { loose: 0.001 } },
    },
    sections: { A: { bars: 4, play: { kick: 'C4:1 r:3', bass: 'C4:1 r:3' } } },
  }
  const told = async (...changes: readonly JsonObject[]): Promise<readonly Close[]> =>
    saidOf(await made(PIECE, changes))
  const inA = (section: JsonObject): JsonObject => ({ sections: { A: section } })
  const bass = (part: JsonObject): JsonObject => ({ parts: { bass: part } })
  /** The bass strikes the first beat of each bar with these notes. */
  const inBars = (...notes: readonly (readonly [note: string, velocity: number])[]): JsonObject =>
    inA({ play: { bass: { notes: notes.map(([note, hard], bar) => [bar * 4, 1, note, hard]) } } })

  it('is told where it is stronger in one bar than in another: by how much, and what holds it still', async () => {
    const piece = await made(PIECE, [])
    const [close, ...more] = saidOf(piece)
    expect(more).toEqual([])
    // The two in one direction, beside the two against each other.
    const [kick, its] = piece.rendered.parts.map(({ gain, part }) => gain * 10 ** (part.level / 20))
    const apart = 20 * Math.log10((kick + its) / (kick - its))
    const [, figure] = /that is ([\d.]+) dB stronger/.exec(close.said) ?? []
    expect(Math.abs(Number(figure) - apart)).toBeLessThan(0.3)
    expect(close.code).toBe('crowded_low_end')
    // The first take has the odd bars, and the other one those between.
    const [soft, loud] = (close.at ?? []).map(({ bar }) => bar)
    expect([[2, 4].includes(soft ?? 0), [1, 3].includes(loud ?? 0)]).toEqual([true, true])
    expect(close.at?.map(({ beat }) => beat)).toEqual([1, 1])
    expect(close.said).toBe(
      `"kick" and "bass" strike beat 1 together in bars with the same notes, and under 112 Hz that is ${figure} dB stronger in bar ${loud} than in bar ${soft}. What can hold it still is "feel": {"loose": 0, "touch": 0, "shape": 0} on "bass"`,
    )
  })

  it('is told over 4 dB, which is where the one has more than a quarter of what the other has', async () => {
    const { rendered } = await made(PIECE, [])
    const [kick, its] = rendered.parts.map(({ gain }) => gain)
    /** The level of the bass with which the two are so many dB apart. */
    const levelFor = (apart: number): number => {
      const by = 10 ** (apart / 20)
      return 20 * Math.log10(((by - 1) / (by + 1)) * (kick / its))
    }
    expect(await told(bass({ level: levelFor(4.5) }))).toHaveLength(1)
    expect(await told(bass({ level: levelFor(3.5) }))).toEqual([])
  })

  it('is not held against bars with other notes, or notes that are struck harder', async () => {
    const [soft, hard, other] = [['C4', 80] as const, ['C4', 100] as const, ['D4', 80] as const]
    expect(await told(inBars(soft, soft, soft, soft))).toHaveLength(1)
    // Each take has the bars with one of the two to itself.
    expect(await told(inBars(soft, hard, soft, hard))).toEqual([])
    expect(await told(inBars(soft, other, soft, other))).toEqual([])
  })

  it('is not held against a bar in which something of the two, or of the mix, stands elsewhere', async () => {
    for (const name of ['bass.level', 'kick.level', 'mix.level']) {
      expect(await told(inA({ moves: { [name]: [-3, 0] } })), name).toEqual([])
    }
    // An LFO that goes round with the bars has them all alike.
    const round = { lfo: 'sine', every: 4, from: -3, to: 0 }
    expect(await told(inA({ moves: { 'bass.level': round } }))).toHaveLength(1)
    expect(await told({ mix: { fadeIn: 16 } })).toEqual([])
  })

  describe('that go through an effect with a setting of names', () => {
    /** Four bars in which it goes some way, and behind them one more where it is as at first, so that the render goes on. */
    const through = (
      effect: JsonObject | string,
      setting: string,
      first: string,
      way: JsonValue = first,
    ): JsonObject => ({
      groups: { deck: { effects: [effect] } },
      parts: { kick: { group: 'deck' }, bass: { group: 'deck' } },
      sections: {
        A: { moves: { [setting]: way } },
        B: { like: 'A', bars: 1, moves: { [setting]: first } },
      },
      form: 'A B',
    })
    // A record that begins to stop half a beat before the second bar, and stands still after that.
    const stops = [
      [3.5, 'Play'],
      [3.5, 'Stop'],
    ]

    it('is not held against a bar in which what was switched before it is over', async () => {
      const platter = 'deck.vinyl.platter'
      expect(await told(through('vinyl', platter, 'Play'))).toHaveLength(1)
      expect(await told(through('vinyl', platter, 'Play', stops))).toEqual([])
    })

    it('is not held against another bar in which a record that is slow to stop is still heard', async () => {
      // It takes twelve beats. With a stroke on each, the third bar and the fourth have not as much left of it.
      const slow = { device: 'vinyl', params: { spin: 6 } }
      const each = inA({ play: { kick: 'C4:1', bass: 'C4:1' } })
      expect(await told(through(slow, 'deck.vinyl.platter', 'Play', stops), each)).toEqual([])
    })

    it('is not held against it where the whole mix goes through that', async () => {
      const mix: JsonObject = { mix: { effects: ['vinyl'] } }
      const platter = 'mix.vinyl.platter'
      expect(await told(mix, through('eq3', platter, 'Play'))).toHaveLength(1)
      expect(await told(mix, through('eq3', platter, 'Play', stops))).toEqual([])
    })

    it('is told where each bar switches it on the same beats', async () => {
      const values = [0, 4, 8, 12].flatMap((bar) => [
        [bar, 'Lowpass'],
        [bar + 2, 'Highpass'],
      ])
      const turns = { values, curve: 'steps' }
      const type = 'deck.auto-filter.type'
      expect(await told(through('auto-filter', type, 'Lowpass', turns))).toHaveLength(1)
    })
  })

  it('is not told where a third part is strong down there, and told where that plays higher', async () => {
    const pad = (sound: string): JsonObject => ({
      parts: { pad: { sound, level: 6 } },
      sections: { A: { play: { pad: 'C4:16' } } },
    })
    expect(await told(pad('low'))).toEqual([])
    expect(await told(pad('high'))).toHaveLength(1)
  })

  it('is not told of a bass that strikes alone, or that somebody performs', async () => {
    expect(await told(inA({ play: { kick: 'r:1 C4:1 r:2' } }))).toEqual([])
    expect(await told({ parts: { kick: { role: 'snare' } } })).toEqual([])
    expect(await told(bass({ performing: true }))).toEqual([])
  })

  it('is not told where nothing can be written that holds it still', async () => {
    expect(await told(bass({ feel: null }))).toEqual([])
  })
})

describe('what is told to be written', () => {
  /** A kick on each beat of eight bars, and with it a bass of the bank. */
  const withBass = (bass: JsonObject, play: string): JsonObject => ({
    tempo: 117,
    parts: { kick: { sound: 'drum-kit', role: 'kick' }, bass },
    sections: { A: { bars: 8, play: { kick: { steps: { kick: 'x...' } }, bass: play } } },
  })
  const still = { loose: 0, touch: 0, shape: 0 }
  const STILL = { parts: { kick: { feel: still }, bass: { feel: still } } }
  const SHORT = { parts: { bass: { params: { release: 0.05 } } } }

  it('holds a bass still that goes on with its wave', async () => {
    const loosest = withBass({ sound: 'sub-bass', feel: { loose: 1 } }, 'A1:0.5 r:0.5')
    const [{ said }] = saidOf(await made(loosest, []))
    expect(said).toMatch(
      /\. What can hold it still is "feel": \{"loose": 0, "touch": 0, "shape": 0\} on both, and "params": \{"release": 0\.05\} on "bass" with a rest of 0\.12 seconds before that note$/,
    )
    expect(saidOf(await made(loosest, [STILL, SHORT]))).toEqual([])
  })

  it('takes one whose waves never begin anew out of the way of the kick', async () => {
    const usual = withBass({ sound: 'ladder-bass' }, 'A1:0.5')
    const [{ said }] = saidOf(await made(usual, []))
    const duck = { by: 'kick', down: 9 }
    expect(said).toMatch(
      /\. The waves of "bass" run on from note to note, so what can make it less is "duck": \{"by": "kick", "down": 9\} on "bass"$/,
    )
    expect(saidOf(await made(usual, [{ parts: { bass: { duck } } }]))).toEqual([])
  })

  it('is not told again of a bass that steps back that far already', async () => {
    // One this loud is still far from alike with it, and nothing else holds these waves.
    const loud = withBass({ sound: 'ladder-bass', level: 12 }, 'A1:0.5')
    const stepsBack = (down: number): JsonObject => ({
      parts: { bass: { duck: { by: 'kick', down } } },
    })
    expect(saidOf(await made(loud, [stepsBack(8.5)]))).toHaveLength(1)
    expect(saidOf(await made(loud, [stepsBack(9)]))).toEqual([])
  })
})
