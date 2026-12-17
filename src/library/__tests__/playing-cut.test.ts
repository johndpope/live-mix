// Lines that somebody has cut up. Each note ends at once, and between two of
// them is a silence that is shorter than the look which finds a pitch: that
// look sees the note before it and the one after.

import { describe, expect, it, vi } from 'vitest'
import { burst, heardIn, SAMPLE_RATE, type Tone, tones, wrongIn } from './played-set'

// Others may use the machine as well, and then a test of many sounds takes a while.
vi.setConfig({ testTimeout: 30_000 })

const STRING = [1, 0.7, 0.5, 0.35, 0.25, 0.18, 0.12]
const STEPS = [0, 3, 7, 5, 3, 0, -2, 0, 4, 9, 2, -3]

describe('a low line that somebody has chopped', () => {
  it('is its notes and no drums, though each comes out of silence with a noise of its own', () => {
    const made = [0, 0, 3, 7, 5, 3, 10, 7, 12, 7, 5, 3].map((step, i): Tone => {
      const is = { partials: STRING, attackSec: 0.004, fadeSec: 0.003 }
      const level = (sec: number): number => 2 * Math.exp(-sec / 0.4)
      return { atSec: 0.3 * i, endSec: 0.3 * i + 0.17, note: 28 + step, level, ...is }
    })
    for (const loud of [0.1, 0.3]) {
      const noise = new Float32Array(Math.round(3.6 * SAMPLE_RATE))
      burst(noise, 0, loud, 100, 1)
      const sound = tones(3.6, made).map((value, i) => (value === 0 ? 0 : value + noise[i]))
      const playing = heardIn([sound])
      expect(wrongIn(playing, made), `${loud}`).toEqual([])
      expect(playing.strokes, `${loud}`).toEqual([])
    }
  })
})

describe('a line whose notes are cut off', () => {
  /** How long before the next one each is cut off, and how long that takes. */
  const CUTS = [
    [0.06, 0.003],
    [0.1, 0.003],
    [0.15, 0.05],
  ] as const
  const cut = (low: number, rest: number, fadeSec: number): Tone[] =>
    STEPS.map((step, i) => ({
      ...{ atSec: 0.3 * i, endSec: 0.3 * (i + 1) - rest, note: low + step },
      ...{ partials: STRING, attackSec: 0.005, fadeSec },
    }))

  it('has each note where it begins, and none in the silence before it', () => {
    // The click a cut makes looks like a beginning.
    for (const [rest, fadeSec] of CUTS) {
      for (const low of rest < 0.1 ? [38, 57, 72] : [38]) {
        const made = cut(low, rest, fadeSec)
        expect(wrongIn(heardIn([tones(3.6, made)]), made), `from ${low}, ${rest} s`).toEqual([])
      }
    }
  })

  it('has the same where the silence hisses', () => {
    for (const [rest, fadeSec] of CUTS) {
      const made = cut(57, rest, fadeSec)
      const sound = tones(3.6, made)
      burst(sound, 0, 0.0005, 1e6, 1)
      expect(wrongIn(heardIn([sound]), made), `${rest} s`).toEqual([])
    }
  })

  it('has no snares where the hiss under it is cut off with each note', () => {
    for (const [low, loud] of [
      [38, 0.2],
      [57, 0.05],
    ]) {
      const made = cut(low, 0.13, 0.003)
      const hiss = new Float32Array(Math.round(3.6 * SAMPLE_RATE))
      burst(hiss, 0, loud, 1e6, 1)
      const sound = tones(3.6, made).map((value, i) => (value === 0 ? 0 : value + hiss[i]))
      const playing = heardIn([sound])
      expect(wrongIn(playing, made), `from ${low}`).toEqual([])
      expect(playing.strokes, `from ${low}`).toEqual([])
    }
  })

  it('has its soft notes as well, which are no silence', () => {
    for (const low of [45, 69]) {
      const made = STEPS.map((step, i): Tone => ({
        ...{ atSec: 0.4 * i, endSec: 0.4 * i + 0.38, note: low + step, partials: STRING },
        ...{ attackSec: 0.005, fadeSec: 0.01, level: () => (i % 4 === 2 ? 0.0125 : 1) },
      }))
      // Under the end of a loud one a soft one is not seen at once.
      expect(wrongIn(heardIn([tones(4.8, made)]), made, 40), `from ${low}`).toEqual([])
    }
  })

  it('has a long note once where the others are short, though it breathes', () => {
    let atSec = 0
    const made = STEPS.map((step, i): Tone => {
      const long = i % 4 === 3 ? 1 : 0.2
      const tone = { atSec, endSec: atSec + long - 0.1, note: 57 + step, partials: STRING }
      atSec += long
      return { ...tone, attackSec: 0.01, fadeSec: 0.02 }
    })
    const breath = new Float32Array(Math.round(atSec * SAMPLE_RATE))
    burst(breath, 0, 0.012, 1e6, 3)
    const sound = tones(atSec, made).map((value, i) => (value === 0 ? 0 : value + breath[i]))
    expect(wrongIn(heardIn([sound]), made)).toEqual([])
  })

  it('has none for the end of another that a cut has left before one of them', () => {
    for (const low of [57, 64, 72]) {
      const made = STEPS.map((step, i): Tone => {
        return { atSec: 0.4 * i + 0.035, endSec: 0.4 * i + 0.3, note: low + step, partials: STRING }
      })
      const left = STEPS.map((step, i): Tone => {
        const note = low + step + (i % 2 ? 4 : -3)
        return { atSec: 0.4 * i, endSec: 0.4 * i + 0.035, note, partials: STRING, fadeSec: 0.005 }
      })
      // Each is told from where something sounds, which is that much before it.
      const playing = heardIn([tones(4.8, [...left, ...made])])
      expect(wrongIn(playing, made, 60), `from ${low}`).toEqual([])
    }
  })

  it('has a note where it begins after a rest, though the one before that bends up to it', () => {
    for (const low of [50, 62]) {
      const last = { atSec: 0.88, endSec: 1.5, note: low + 5, partials: STRING }
      const { notes } = heardIn([
        tones(1.6, [
          { atSec: 0, endSec: 0.3, note: low - 3, partials: STRING },
          // It goes up by a semitone and is let go.
          {
            ...{ atSec: 0.5, endSec: 0.58, note: (sec) => low + sec / 0.08, partials: STRING },
            ...{ attackSec: 0.005, fadeSec: 0.01 },
          },
          last,
        ]),
      ])
      const heard = notes[notes.length - 1]
      expect(Math.round(heard.note), `from ${low}`).toBe(last.note)
      expect(Math.abs(heard.atSec - last.atSec), `from ${low}`).toBeLessThan(0.05)
    }
  })
})
