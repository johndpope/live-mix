// The note of a sound that has one, and none for a sound that has not.

import { describe, expect, it } from 'vitest'

import { hearSound } from '../hear'
import {
  dullNoise,
  dying,
  harmonics,
  hertz,
  laid,
  noise,
  type Partial,
  RATE,
  shaped,
  thump,
  tick,
  tone,
} from './fixtures/made-audio'

/** Twenty notes from 28 Hz to 3.9 kHz, none of them on a key. */
const NOTES = Array.from({ length: 20 }, (_, i) => 21.2 + 4.5 * i)

const noteOf = (sound: Float32Array, rate = RATE) => hearSound([sound], rate).pitch

/** How far what is heard is from the note, in cents. */
function centsOff(sound: Float32Array, note: number, rate = RATE): number {
  const heard = noteOf(sound, rate)
  return heard ? Math.abs(heard.value - note) * 100 : Infinity
}

describe('the note of a steady tone', () => {
  const tones: Readonly<Record<string, readonly Partial[]>> = {
    'a pure tone': [[1, 0.5]],
    'a full tone': harmonics(1, 12),
    'harmonics two to eight with the fundamental taken out': harmonics(2, 8),
    'harmonics three to ten': harmonics(3, 10),
    'a fundamental 40 dB under its octave': [
      [1, 0.005],
      [2, 0.5],
      [3, 0.3],
      [4, 0.2],
      [5, 0.1],
    ],
    'odd harmonics alone': [
      [1, 0.5],
      [3, 0.2],
      [5, 0.1],
      [7, 0.07],
    ],
    'pipes in octaves, each as loud as the lowest': [
      [1, 0.2],
      [2, 0.2],
      [4, 0.2],
      [8, 0.2],
    ],
  }

  it.each(Object.entries(tones))('is right to 5 cents for %s, at twenty notes', (_, partials) => {
    const off = NOTES.map((note) => centsOff(tone(1, hertz(note), partials), note))
    const misses = NOTES.flatMap((note, i) => (off[i] < 5 ? [] : [`${note}: ${off[i]} cents off`]))
    expect(misses).toEqual([])
  })

  it('is right at any rate', () => {
    for (const rate of [8000, 22050, 48000, 96000]) {
      expect(centsOff(tone(1, hertz(60.3), harmonics(1, 8), rate), 60.3, rate)).toBeLessThan(5)
    }
  })

  it('is the middle of a vibrato', () => {
    let phase = 0
    const sung = new Float32Array(1.5 * RATE).map((_, i) => {
      phase += (2 * Math.PI * hertz(62 + 0.4 * Math.sin((2 * Math.PI * 5 * i) / RATE))) / RATE
      return 0.4 * Math.sin(phase) + 0.2 * Math.sin(2 * phase) + 0.1 * Math.sin(3 * phase)
    })
    // It swings 40 cents to each side: this is nearer to its middle than to either end.
    expect(centsOff(sung, 62)).toBeLessThan(20)
  })

  it('is heard where one side is the other turned over, which a plain mix would cancel', () => {
    const side = tone(1, hertz(57), harmonics(1, 5))
    const heard = hearSound([side, side.map((value) => -value)], RATE).pitch
    expect(heard?.value).toBeCloseTo(57, 1)
  })

  it('is surer for a clean tone than for one in noise', () => {
    const clean = tone(1, hertz(50), harmonics(1, 6))
    const noisy = laid(1, [
      [0, clean],
      [0, noise(1, 0.8)],
    ])
    const sure = noteOf(clean)?.sure ?? 0
    expect(sure).toBeGreaterThan(0.85)
    expect(noteOf(noisy)?.sure ?? 0).toBeLessThan(sure)
  })
})

describe('the note of a struck sound', () => {
  /** Partials that each die on their own, the higher the sooner. */
  const struck = (note: number, partials: readonly Partial[], sec: number): Float32Array =>
    laid(
      1.5 * sec,
      partials.map(([ratio, gain]) => [
        0,
        shaped(tone(1.5 * sec, hertz(note), [[ratio, gain]]), dying(sec / Math.sqrt(ratio))),
      ]),
    )

  it('is right for a stiff string, whose partials lie wide', () => {
    for (const note of [28, 40, 52, 64, 76]) {
      const string = harmonics(1, 10).map(
        ([h, gain]) => [h * Math.sqrt(1 + 0.0004 * h * h), gain] as const,
      )
      expect(centsOff(struck(note, string, 1.5), note)).toBeLessThan(15)
    }
  })

  it('is the lowest partial of a struck bar', () => {
    const free: Partial[] = [
      [1, 0.5],
      [2.76, 0.3],
      [5.4, 0.15],
      [8.93, 0.1],
    ]
    const tuned: Partial[] = [
      [1, 0.5],
      [3.98, 0.15],
      [10.2, 0.05],
    ]
    for (const note of [60, 69, 79, 88]) {
      for (const bar of [free, tuned]) {
        expect(centsOff(struck(note, bar, 1), note)).toBeLessThan(15)
      }
    }
  })

  it('is heard in 80 ms of it', () => {
    for (const note of [57, 69, 81]) {
      expect(
        centsOff(shaped(tone(0.08, hertz(note), harmonics(1, 5)), dying(0.12)), note),
      ).toBeLessThan(30)
    }
  })

  it('is still the one of a tom that sags a semitone and a half as it dies', () => {
    const heard = noteOf(thump(hertz(45.6), hertz(44), 0.66, 0.1))
    expect(heard?.value).toBeGreaterThan(44)
    expect(heard?.value).toBeLessThan(44.8)
  })

  it('is the one a bass drum settles on, when it stays there', () => {
    const boom = noteOf(thump(160, 55, 1.6, 0.02))
    expect(boom?.value).toBeGreaterThan(32.7)
    expect(boom?.value).toBeLessThan(33.3)
  })
})

describe('one note with a little of something else', () => {
  const full = (note: number, sec = 1.6) => tone(sec, hertz(note), harmonics(1, 6))
  /** A bell's third, at 1.2, is loud and has its octave. */
  const bell: Partial[] = [
    [1, 0.5],
    [1.2, 0.4],
    [1.5, 0.15],
    [2, 0.5],
    [2.4, 0.1],
    [3, 0.2],
    [4, 0.1],
  ]
  const held: Readonly<Record<string, Float32Array>> = {
    'with another 16 dB under it': laid(1.6, [
      [0, full(57)],
      [0, full(72), 0.16],
    ]),
    'with another over it for a fifth of a second': laid(1.6, [
      [0, full(57)],
      [0.6, full(72, 0.2)],
    ]),
    'with a softer pipe an octave under it': laid(1.6, [
      [0, full(57)],
      [0, full(45), 0.4],
    ]),
    'in a bell': shaped(tone(1.6, hertz(57), bell), dying(1.2)),
  }

  it.each(Object.entries(held))('is still heard %s', (_, sound) => {
    expect(centsOff(sound, 57)).toBeLessThan(5)
  })
})

describe('no note', () => {
  const chord = (notes: readonly number[], partials: readonly Partial[]): Float32Array =>
    laid(
      1,
      notes.map((note) => [0, tone(1, hertz(note), partials), 0.3]),
    )

  /** One note after another, each two fifths of a second long. */
  const line = (notes: readonly number[]): Float32Array =>
    laid(
      0.4 * notes.length,
      notes.map((note, i) => [0.4 * i, tone(0.36, hertz(note), harmonics(1, 6))]),
    )

  const without: Readonly<Record<string, Float32Array>> = {
    'white noise': noise(1),
    'a rumble': dullNoise(1),
    'a hat': tick(0.15),
    'a bass drum gone before its fall is over': thump(180, 50, 0.22, 0.03),
    'a major chord': chord([60, 64, 67], harmonics(1, 6)),
    'a minor chord': chord([45, 52, 57, 60], harmonics(1, 8)),
    'a chord of pure tones': chord([60, 64, 67], [[1, 1]]),
    'a minor chord over its root': chord([45, 60, 64, 69], harmonics(1, 6)),
    'a major chord over its root': chord([40, 56, 59, 64], harmonics(1, 12)),
    'a fourth and a fifth over their root': chord([50, 62, 67, 69], harmonics(1, 8)),
    'a chord 10 dB under its root': laid(1, [
      [0, chord([45], harmonics(1, 6))],
      [0, chord([60, 64, 69], harmonics(1, 6)), 0.32],
    ]),
    'a ninth over its root, of odd harmonics': chord(
      [43, 55, 57, 62],
      [
        [1, 0.5],
        [3, 0.17],
        [5, 0.1],
        [7, 0.07],
      ],
    ),
    'a third': chord([57, 61], harmonics(1, 6)),
    'a fifth': chord([48, 55], harmonics(1, 8)),
    'two notes one after the other': laid(1.6, [
      [0, tone(0.8, hertz(57), harmonics(1, 6))],
      [0.8, tone(0.8, hertz(62), harmonics(1, 6))],
    ]),
    'a bass line that keeps coming back to its lowest note': line([33, 33, 45, 33, 40, 33, 43, 45]),
    'a line that leaves its note twice in eight': line([40, 40, 40, 40, 40, 40, 43, 45]),
    // Over the highest note of a piano nobody names one, and none of the notes under it is there.
    'a beep of 5 kHz': tone(1, 5000),
    'a beep of 10 kHz': tone(1, 10_000),
    'a cricket': shaped(tone(1, 6500), (sec) => Math.max(0, Math.sin(2 * Math.PI * 20 * sec))),
    'a triangle': tone(1, 5230, [
      [1, 0.3],
      [1.68, 0.2],
      [2.35, 0.1],
    ]),
  }

  it.each(Object.entries(without))('is heard in %s', (_, sound) => {
    expect(noteOf(sound)).toBeNull()
  })

  it('is not the answer for one note struck eight times', () => {
    expect(centsOff(line([40, 40, 40, 40, 40, 40, 40, 40]), 40)).toBeLessThan(5)
  })
})
