// What sounds in a part, held against tones that were made for it: every one
// has to be found at its height, at its place and for its length, and nothing
// that is no tone of its own may be told as one.

import { describe, expect, it, vi } from 'vitest'

import { seededRandom } from '../../core/clips/chance'
import { inline } from '../jobs'
import {
  type HeardTone,
  hearTones,
  type PartTones,
  thinnedTo,
  TONE_FRAME,
  TONES_RATE,
} from '../report/tones'
import { follow, Grid, parted } from '../report/tones-lines'
import { topsOf } from '../report/tones-looks'
import { settled } from '../report/tones-readings'
import { BEAT, givenOf, heardIn, type MadeTone, noiseOn, soundOf } from './harmony-support'

vi.setConfig({ testTimeout: 30_000 })

/** Eight tones of a tune, two beats each, none of them quite on its key. */
const TUNE: readonly MadeTone[] = [60.1, 62, 63.9, 67, 69.05, 64, 62, 59.95].map((note, n) => [
  note,
  2 * n,
  1.8,
])
/** The same on their keys, as they are written. */
const WRITTEN: readonly MadeTone[] = TUNE.map(([note, ...place]) => [Math.round(note), ...place])

const beatsOf = ({ from, to }: HeardTone): [from: number, to: number] => [
  (from * TONE_FRAME) / BEAT,
  (to * TONE_FRAME) / BEAT,
]
const inOrder = (tones: readonly HeardTone[]): HeardTone[] =>
  [...tones].sort((a, b) => a.from - b.from || a.note - b.note)
/** The notes that were found, to the nearest half step, by when they begin. */
const keysIn = (tones: readonly HeardTone[]): number[] =>
  inOrder(tones).map(({ note }) => Math.round(note))

describe.each(['its notes', 'ear'] as const)('the tones of a part, by %s', (way) => {
  const heard = (sounding: readonly MadeTone[], written = sounding) =>
    heardIn(sounding, way === 'ear' ? 'ear' : written)

  it('are where they sound, to a few cents and a tenth of a second', () => {
    const tones = inOrder(heard(TUNE, WRITTEN).tones)
    expect(tones).toHaveLength(TUNE.length)
    tones.forEach((tone, n) => {
      const [note, beat, beats] = TUNE[n]
      const [from, to] = beatsOf(tone)
      expect(Math.abs(tone.note - note)).toBeLessThan(0.03)
      expect(Math.abs(from - beat)).toBeLessThan(0.2)
      expect(Math.abs(to - (beat + beats))).toBeLessThan(0.35)
    })
  })

  it('are as loud beside each other as they were made', () => {
    const [loud, soft] = inOrder(
      heard([
        [60, 0, 3, { gain: 0.1 }],
        [60, 6, 3, { gain: 0.05 }],
      ]).tones,
    )
    expect(Math.max(...loud.level) - Math.max(...soft.level)).toBeCloseTo(20 * Math.log10(2), 0)
  })

  it('are one for all the partials of a tone', () => {
    const rich: readonly MadeTone[] = [
      [45, 0, 7.5, { partials: 20 }],
      [50, 8, 7.5, { partials: 20 }],
    ]
    expect(keysIn(heard(rich).tones)).toEqual([45, 50])
  })

  it('say how many of their overtones bear them out', () => {
    const overtones = [0, 2, 6]
    const tones = overtones.map((count, n): MadeTone => [60, 4 * n, 3, { partials: count + 1 }])
    expect(inOrder(heard(tones).tones).map(({ borneOut }) => borneOut)).toEqual(overtones)
  })

  it('are all of a chord, but for what an ear takes for the colour of a lower one', () => {
    const chord = (notes: readonly number[]): MadeTone[] => notes.map((note) => [note, 0, 15])
    expect(keysIn(heard(chord([48, 55, 64, 71])).tones)).toEqual([48, 55, 64, 71])
    // An octave and a twelfth over the lowest, which are its partials.
    const written = [48, 60, 64, 67]
    expect(keysIn(heard(chord(written)).tones)).toEqual(way === 'ear' ? [48, 64] : written)
  })

  it('have each the lines that lie on their own partials', () => {
    // The octave of the upper one is a third of a half step over the seventh partial of the lower.
    const near: readonly MadeTone[] = [
      [44, 0, 15],
      [66, 0, 15, { gain: 0.03 }],
    ]
    const { tones } = heard(near)
    expect(keysIn(tones)).toEqual([44, 66])
    for (const { note } of tones) expect(Math.abs(note - Math.round(note))).toBeLessThan(0.02)
  })

  it('are there in opposite phase as well', () => {
    const [note]: readonly MadeTone[] = [[60, 1, 6]]
    const sides = soundOf([note], { turned: true })
    const given = way === 'ear' ? {} : { notes: givenOf([note]) }
    expect(keysIn(hearTones({ sides, ...given }).tones)).toEqual([60])
  })

  it('say how much of them is lost where left and right are one speaker', () => {
    const [note]: readonly MadeTone[] = [[60, 1, 6]]
    const given = way === 'ear' ? {} : { notes: givenOf([note]) }
    const lostIn = (sides: readonly Float32Array[]): number[] =>
      hearTones({ sides, ...given }).tones.map(({ lost }) => lost)
    const [left, right] = soundOf([note])
    expect(lostIn([left, right])).toEqual([expect.closeTo(0, 1)])
    expect(lostIn([left, new Float32Array(left.length)])).toEqual([expect.closeTo(3, 1)])
    expect(lostIn(soundOf([note], { turned: true }))[0]).toBeGreaterThan(20)
    // Its first partials are turned over, and what is left of it is the octave of the highest of them.
    const [low] = soundOf([[60, 1, 6, { partials: [1, 2, 4], gain: 0.03 }]])
    const [high] = soundOf([[60, 1, 6, { partials: [8], gain: 0.03 }]])
    const half = [low, low.map((each) => -each)].map((side) =>
      side.map((each, n) => each + high[n]),
    )
    expect(lostIn(half)[0]).toBeLessThan(9)
  })
})

describe('a written note that lies on a partial of a lower one', () => {
  const loudest = ({ level }: HeardTone): number => Math.max(...level)

  it('is as loud as it is by itself, struck with that or after it', () => {
    // A twelfth over the lowest, and two octaves and a fifth.
    const over = (note: number, beat: number): MadeTone => [note, beat, 6, { gain: 0.05 }]
    for (const upper of [over(65, 0), over(65, 3), over(77, 3)]) {
      const [alone] = heardIn([upper], [upper]).tones
      const chord: readonly MadeTone[] = [[46, 0, 9], upper]
      const [low, high] = inOrder(heardIn(chord, chord).tones)
      expect([low.note, high.note].map(Math.round)).toEqual([46, upper[0]])
      expect(Math.abs(loudest(high) - loudest(alone))).toBeLessThan(3)
      expect(
        Math.abs(loudest(low) - loudest(heardIn([chord[0]], [chord[0]]).tones[0])),
      ).toBeLessThan(2)
    }
  })

  it('is not held to be out of tune where that partial lies beside the keys', () => {
    // The fifth partial of an E lies 14 cents under the G sharp.
    const chord: readonly MadeTone[] = [
      [40, 0, 8, { partials: 12 }],
      [68, 0, 8, { gain: 0.02 }],
      [59, 0, 8],
    ]
    const known = inOrder(heardIn(chord, chord).tones).map(({ note, isKnown }) => [
      Math.round(note),
      isKnown,
    ])
    expect(known).toEqual([
      [40, true],
      [59, true],
      [68, false],
    ])
  })
})

describe('the tones that are found by ear', () => {
  it('are one where a voice slides from one note to the next', () => {
    const { tones } = heardIn([[72, 0, 4, { slides: [73, 0.2] }]], 'ear')
    // Two of them, one after the other: never both for longer than a look is long.
    const [first, second] = inOrder(tones)
    expect(keysIn(tones)).toEqual([72, 73])
    expect((first.to - second.from) * TONE_FRAME).toBeLessThan(0.15)
  })

  it('are two where one begins as the other ends, also once another was put down to its tone', () => {
    const sides = soundOf([[45, 0, 4, { partials: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11], gain: 0.03 }]])
    const tops = topsOf(sides, 1)
    const grid = new Grid(parted(follow(tops)), tops.frames)
    const readAs = (note: readonly (readonly [frame: number, note: number, db: number])[]) => ({
      frames: Int32Array.from(note, ([frame]) => frame),
      note: Float32Array.from(note, ([, each]) => each),
      power: Float32Array.from(note, ([, , db]) => 10 ** (db / 10)),
      beside: new Float32Array(note.length).fill(1),
    })
    const still = (from: number, to: number, note: number) =>
      Array.from({ length: to - from }, (_, n) => [from + n, note, -30] as const)
    // The twelfth of a tone whose first partial is not there, and a tone that wavers as the next begins.
    const readings = settled(
      [
        readAs(still(2, 70, 64.02)),
        readAs([...still(2, 83, 90), [83, 90.8, -31], [85, 90.07, -46], [86, 89.92, -50]]),
        readAs([[84, 90.92, -31], ...still(86, 150, 91)]),
      ],
      grid,
    )
    expect(readings.map(({ note }) => Math.round(note)).sort((a, b) => a - b)).toEqual([45, 90, 91])
  })

  it('are one where a tone swings, however loud its overtones are', () => {
    const swinging: MadeTone = [62, 0, 7, { swings: 0.3, partials: [1, 2, 3, 4, 5, 6], gain: 0.05 }]
    expect(keysIn(heardIn([swinging], 'ear').tones)).toEqual([62])
  })

  it('are those of a bright sound too, whose many partials are as loud as its first', () => {
    const partials = Array.from({ length: 16 }, (_, n) => n + 1)
    const bright: readonly MadeTone[] = [
      [50, 0, 7, { partials, gain: 0.02 }],
      [57, 8, 7, { partials, gain: 0.02 }],
    ]
    expect(keysIn(heardIn(bright, 'ear').tones)).toEqual([50, 57])
  })

  it('are a soft sine, with a faint overtone as well as with none', () => {
    const rich: MadeTone = [50, 0, 7]
    const sine: MadeTone = [63, 8, 7, { partials: 1, gain: 0.055 }]
    const faint: MadeTone = [63, 8, 7, { partials: [5], gain: 0.055 / 20 }]
    expect(keysIn(heardIn([rich, sine], 'ear').tones)).toEqual([50, 63])
    expect(keysIn(heardIn([rich, sine, faint], 'ear').tones)).toEqual([50, 63])
  })

  it('are none in strokes of noise', () => {
    const beats = Array.from({ length: 16 }, (_, beat) => beat)
    expect(hearTones({ sides: noiseOn(beats), struck: true }).tones).toEqual([])
    expect(hearTones({ sides: noiseOn(beats) }).tones).toEqual([])
  })

  it('are none in hiss, and none in the low noise of wind', () => {
    const random = seededRandom(1, 'the wind of a test')
    const hiss = Float32Array.from({ length: 8 * TONES_RATE }, () => 0.2 * random() - 0.1)
    let sum = 0
    const wind = hiss.map((each) => (sum += 0.05 * (each - sum)))
    expect(hearTones({ sides: [hiss, hiss] }).tones).toEqual([])
    expect(hearTones({ sides: [wind, wind] }).tones).toEqual([])
    // Nor where an instrument was given notes and makes noise of them.
    const notes = [48, 51, 55, 58].map((note, n) => ({ atSec: 2 * n, durSec: 2, note }))
    for (const side of [hiss, wind]) {
      expect(hearTones({ sides: [side, side], notes })).toMatchObject({ tones: [], adds: [] })
    }
  })

  /** So many seconds of hiss, each sample from -1 to 1. */
  const hissOf = (seconds: number, seed: number): Float64Array => {
    const random = seededRandom(seed, 'the hiss of a test')
    return Float64Array.from({ length: seconds * TONES_RATE }, () => 2 * random() - 1)
  }
  const loudnessOf = (row: Float64Array): number =>
    Math.sqrt(row.reduce((sum, each) => sum + each * each, 0) / row.length)

  it('are none in the sound of a room, which has a hump at some low pitch', () => {
    // Noise through a resonance at 110 Hz, 30 Hz wide, and as loud as the hiss it lies in.
    const stays = Math.exp((-Math.PI * 30) / TONES_RATE)
    const turns = 2 * stays * Math.cos((2 * Math.PI * 110) / TONES_RATE)
    for (const seed of [1, 2, 3]) {
      const hiss = hissOf(30, seed)
      let [last, before] = [0, 0]
      const hump = hissOf(30, seed + 10).map((each) => {
        const now = each + turns * last - stays * stays * before
        before = last
        last = now
        return now
      })
      const by = loudnessOf(hiss) / loudnessOf(hump)
      const room = Float32Array.from(hiss, (each, i) => 0.05 * (each + by * hump[i]))
      expect(hearTones({ sides: [room, room] }).tones).toEqual([])
    }
  })

  it('are a low hum in hiss, 12 dB softer than all of that', () => {
    const hiss = hissOf(8, 1)
    const gain = Math.SQRT2 * loudnessOf(hiss) * 10 ** (-12 / 20)
    const turn = (2 * Math.PI * 73.42) / TONES_RATE
    const side = Float32Array.from(hiss, (each, i) => 0.05 * (each + gain * Math.sin(turn * i)))
    const { tones } = hearTones({ sides: [side, side] })
    expect(tones).toHaveLength(1)
    expect(Math.abs(tones[0].note - 38)).toBeLessThan(0.05)
    expect((tones[0].to - tones[0].from) * TONE_FRAME).toBeGreaterThan(7.5)
  })

  it('are none in silence', () => {
    const { tones, power } = hearTones({ sides: soundOf([]) })
    expect(tones).toEqual([])
    expect(Math.max(...power)).toBe(0)
  })

  it('are the note of a kick that is tuned, and of a hit that stands still and not of one that wanders', () => {
    const strokes = (note: number, swings: number, dies: number): MadeTone[] =>
      [0, 4, 8, 12].map((beat) => [note, beat, 1.5, { gain: 0.3, dies, partials: 1, swings }])
    expect(keysIn(heardIn(strokes(31, 0, 25), 'ear', true).tones)).toEqual([31, 31, 31, 31])
    expect(keysIn(heardIn(strokes(82.3, 0, 30), 'ear', true).tones)).toEqual([82, 82, 82, 82])
    expect(heardIn(strokes(82.3, 0.2, 30), 'ear', true).tones).toEqual([])
  })
})

describe('what an instrument sounds beside its keys', () => {
  const scale: readonly MadeTone[] = [60, 62, 64, 67, 69, 64, 62, 60].map((note, n) => [
    note,
    2 * n,
    1.8,
  ])
  const over = (by: number, gain: number, more: object = { partials: 1 }): MadeTone[] =>
    scale.map(([note, beat, beats]) => [note + by, beat, beats, { gain, ...more }])
  const addedBy = (notes: readonly MadeTone[], more: readonly MadeTone[]): string[] =>
    heardIn([...notes, ...more], notes).adds.map(({ what, by }) => `${what} ${by.toFixed(1)}`)

  it('is nothing where it sounds its keys', () => {
    expect(addedBy(scale, [])).toEqual([])
  })

  it('is a second note, and both are among its tones', () => {
    const { adds, added, tones } = heardIn([...scale, ...over(7, 0.05, { partials: 7 })], scale)
    expect(adds.map(({ what, by }) => [what, Math.round(by)])).toEqual([['second', 7]])
    expect(added).toHaveLength(scale.length)
    expect(keysIn(tones)).toEqual(scale.flatMap(([note]) => [note, note + 7]))
  })

  it('is an octave under them', () => {
    expect(addedBy(scale, over(-12, 0.1, { partials: [1, 3] }))).toEqual(['octave -12.0'])
  })

  it('is another key, where it is tuned to one', () => {
    const { adds, tones } = heardIn(
      scale.map(([note, ...place]) => [note + 1, ...place]),
      scale,
    )
    expect(adds.map(({ what, by }) => [what, Math.round(by)])).toEqual([['moved', 1]])
    expect(keysIn(tones)).toEqual(scale.map(([note]) => note + 1))
  })

  it('is heard by ear where it plays notes of its own under one key', () => {
    // Bars of metal that a wind strikes, each with its second partial, on the key that is held and on four others.
    const bars = [64, 55, 60, 69, 57, 64].flatMap((note, n): MadeTone[] => [
      [note, 2 * n, 3, { dies: 8, partials: 1 }],
      [note + 17.55, 2 * n, 3, { dies: 20, partials: 1, gain: 0.04 }],
    ])
    const { adds, tones, isFree } = heardIn(bars, [[60, 0, 16]])
    expect(keysIn(tones)).toEqual([64, 55, 60, 69, 57, 64])
    expect({ adds, isFree }).toEqual({ adds: [], isFree: true })
    // No less is heard than where no key is known.
    expect(tones).toEqual(heardIn(bars, 'ear').tones)
  })

  it('needs no overtones', () => {
    expect(addedBy(scale, over(9, 0.05))).toEqual(['second 9.0'])
    expect(addedBy(scale, over(-6, 0.05))).toEqual(['second -6.0'])
  })

  it('is no knock that dies away, no partial that lies between the keys, and nothing far over them', () => {
    expect(addedBy(scale, over(-6, 0.2, { partials: 1, dies: 60 }))).toEqual([])
    expect(addedBy(scale, over(9.4, 0.05))).toEqual([])
    expect(addedBy(scale, over(15, 0.05))).toEqual([])
    expect(addedBy(scale, [...over(9, 0.05), ...over(6.4, 0.04)])).toEqual([])
    const low = scale.map(([note, beat, beats]): MadeTone => [
      note - 28,
      beat,
      beats,
      { gain: 0.05, partials: [1, 2, 3, 36] },
    ])
    expect(addedBy(low, [])).toEqual([])
  })
})

describe('the sound that is looked at', () => {
  it('has the same tones at any rate it was rendered at', () => {
    const tones: readonly MadeTone[] = [[60.1, 1, 6]]
    for (const rate of [48_000, 44_100]) {
      const sides = thinnedTo({ channels: soundOf(tones, { rate, beats: 8 }), sampleRate: rate })
      const [heard, ...more] = hearTones({ sides }).tones
      expect(more).toEqual([])
      expect(Math.abs(heard.note - 60.1)).toBeLessThan(0.03)
    }
  })

  it('has the same tones however loud it is, each as much louder or softer', () => {
    // A second note under each key, which in a soft part is a very soft one.
    const under = TUNE.map(([note, beat, beats]): MadeTone => [
      note - 8,
      beat,
      beats,
      { gain: 0.03 },
    ])
    const sides = soundOf([...TUNE, ...under])
    const notes = givenOf(WRITTEN)
    const usual = hearTones({ sides, notes })
    const soft = hearTones({ sides: sides.map((side) => side.map((x) => x / 32)), notes })
    expect(usual.adds.map(({ what }) => what)).toEqual(['second'])
    const told = ({ tones, adds }: PartTones): unknown => [
      adds.map(({ what, by }) => [what, by.toFixed(3)]),
      tones.map(({ from, to, note }) => [from, to, note.toFixed(3)]),
    ]
    expect(told(soft)).toEqual(told(usual))
    const down = 20 * Math.log10(32)
    for (const [n, { level, partials }] of soft.tones.entries()) {
      expect(usual.tones[n].level[4] - level[4]).toBeCloseTo(down, 2)
      expect(usual.tones[n].partials[0] - partials[0]).toBeCloseTo(down, 2)
    }
    expect(usual.power[100] / soft.power[100]).toBeCloseTo(32 ** 2, 0)
  })

  it('has the tones of a note that began before it did, and none of those that were over by then', () => {
    const sides = soundOf([
      [57, 0, 3],
      [64, 4, 2],
    ])
    const written = givenOf([
      [57, -2, 5],
      [64, 4, 2],
    ])
    const over = givenOf([52, 55, 59].map((note, n): MadeTone => [note, 2 * n - 16, 1]))
    const { tones } = hearTones({ sides, notes: [...over, ...written] })
    expect(inOrder(tones).map(({ key, from }) => [key, from > 0])).toEqual([
      [57, false],
      [64, true],
    ])
  })

  it('has none of what lies over its own rate', () => {
    // 9 kHz would be heard at 3 kHz if it were not taken out first.
    const high = [
      Float32Array.from({ length: 48_000 }, (_, n) => 0.3 * Math.sin((3 * Math.PI * n) / 8)),
    ]
    const [side] = thinnedTo({ channels: high, sampleRate: 48_000 })
    expect(side).toHaveLength(12_000)
    expect(Math.max(...side.subarray(100, 11_900).map(Math.abs))).toBeLessThan(0.001)
  })

  it('says the same on another thread, and the same twice', async () => {
    const job = { sides: soundOf(TUNE), notes: givenOf(WRITTEN) }
    const once = await inline.run('tones', structuredClone(job))
    expect(structuredClone(once)).toEqual(hearTones(job))
  })
})
