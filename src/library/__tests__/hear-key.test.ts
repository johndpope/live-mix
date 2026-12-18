// The key of a sound with several notes.

import { describe, expect, it, vi } from 'vitest'

import { HEARING_VERSION, hearSound } from '../hear'
import { modeAt, sureOfKey } from '../key-fit'
import { signature } from '../keys'
import { playingOf } from '../playing'
import { type SoundKey } from '../types'
import {
  dying,
  harmonics,
  hertz,
  laid,
  noise,
  type Partial,
  RATE,
  shaped,
  tick,
  tone,
} from './fixtures/made-audio'

// A cadence in every key is most of a minute of sound to make and to hear.
vi.setConfig({ testTimeout: 30_000 })

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

const keyOf = (sound: Float32Array) => hearSound([sound], RATE).key

/** Chords one after another, half a second each. */
const chords = (each: readonly (readonly number[])[], cents = 0): Float32Array =>
  laid(
    0.5 * each.length,
    each.flatMap((notes, i) =>
      notes.map(
        (note) => [0.5 * i, tone(0.5, hertz(note + cents / 100), harmonics(1, 6)), 0.25] as const,
      ),
    ),
  )

const SCALES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] }

/** A line of single notes through a scale, four a second, by its steps over the root. */
const walk = (root: number, mode: SoundKey['mode'], steps: readonly number[]): Float32Array =>
  laid(
    0.25 * steps.length,
    steps.map((step, i) => {
      const note = root + SCALES[mode][(step + 7) % 7] + 12 * Math.floor(step / 7)
      return [0.25 * i, shaped(tone(0.25, hertz(note), harmonics(1, 6)), dying(1)), 0.4] as const
    }),
  )

/** The same with its root held an octave under it, struck once a second. */
function overItsRoot(line: Float32Array, root: number): Float32Array {
  const seconds = line.length / RATE
  const bass = shaped(tone(1, hertz(root - 12), harmonics(1, 6)), dying(3))
  return laid(seconds, [
    [0, line],
    ...Array.from({ length: Math.ceil(seconds) }, (_, sec) => [sec, bass, 0.4] as const),
  ])
}

/** Home, the chord on the fourth, the one on the fifth, and home again. */
function cadence(root: number, mode: 'major' | 'minor'): number[][] {
  const third = mode === 'major' ? 4 : 3
  const home = 48 + root
  return [
    [home, home + 12, home + 12 + third, home + 19],
    [home + 5, home + 12, home + 17, home + 17 + third],
    [home + 7, home + 11, home + 14, home + 19],
    [home, home + 12, home + 12 + third, home + 19],
  ]
}

describe('the key of a sound', () => {
  it('is where a cadence comes home, in all twenty-four', () => {
    const wrong = (['major', 'minor'] as const).flatMap((mode) =>
      NAMES.flatMap((name, root) => {
        const heard = keyOf(chords(cadence(root, mode)))?.value
        return heard?.root === root && heard.mode === mode
          ? []
          : [
              `${name} ${mode} was heard as ${heard ? `${NAMES[heard.root]} ${heard.mode}` : 'none'}`,
            ]
      }),
    )
    expect(wrong).toEqual([])
  })

  it('is the same for an instrument tuned a little high', () => {
    expect(keyOf(chords(cadence(3, 'major'), 30))?.value).toEqual({ root: 3, mode: 'major' })
  })

  it('is that of a chord held alone', () => {
    expect(keyOf(chords([[50, 57, 62, 65]]))?.value).toEqual({ root: 2, mode: 'minor' })
    expect(keyOf(chords([[55, 59, 62, 67]]))?.value).toEqual({ root: 7, mode: 'major' })
  })

  it('is that of a chord over its root, where most of what sounds is the harmonics of the root', () => {
    expect(keyOf(chords([[45, 60, 64, 69]]))?.value).toEqual({ root: 9, mode: 'minor' })
    expect(keyOf(chords([[40, 56, 59, 64]]))?.value).toEqual({ root: 4, mode: 'major' })
  })

  it('is heard in a line of single notes', () => {
    const line = [57, 60, 64, 69, 64, 60, 59, 56, 57].map(
      (note, i) =>
        [0.3 * i, shaped(tone(0.3, hertz(note), harmonics(1, 5)), dying(0.8)), 0.6] as const,
    )
    expect(keyOf(laid(2.7, line))?.value).toEqual({ root: 9, mode: 'minor' })
  })

  it('is heard where a line walks through its scale over its root, and is on no note longer than on another', () => {
    const steps = [2, 4, 3, 5, 4, 6, 5, 3, 4, 2, 3, 1, 2, 0, 1, -1]
    for (const root of [45, 52, 60, 67]) {
      const line = walk(root, 'major', steps)
      const major: SoundKey = { root: root % 12, mode: 'major' }
      expect(keyOf(overItsRoot(line, root))).toEqual({ value: major, sure: 0.8 })
      // Alone it says which notes there are, and hardly which of them is home.
      const alone = keyOf(line)
      expect(alone && signature(alone.value)).toBe(signature(major))
      expect(alone?.sure).toBeLessThan(0.5)
    }
  })

  it('is that of the notes that whoever reads them finds in it, wherever a line begins', () => {
    // By nothing but how like they are to what listeners said, each was heard in a key with other notes.
    const lines: [root: number, mode: SoundKey['mode'], steps: number[]][] = [
      [52, 'major', [0, 1, 2, 4, 2, 3, 1, 2, 3, 5, 7, 6, 7, 9, 9, 8]],
      [51, 'minor', [1, -1, -2, -3, -3, -1, -3, -3, -3, -2, -1, -2, 0, -2, -1, 0]],
      [54, 'minor', [5, 6, 4, 5, 3, 1, 2, 3, 5, 7, 8, 7, 5, 6, 5, 7]],
      [57, 'minor', [5, 6, 5, 6, 5, 7, 5, 4, 6, 8, 7, 8, 9, 8, 6, 8]],
    ]
    const others: string[] = []
    for (const [root, mode, steps] of lines) {
      const line = walk(root, mode, steps)
      const name = `${NAMES[root % 12]} ${mode}`
      const its = signature({ root: root % 12, mode })
      const over = keyOf(overItsRoot(line, root))
      expect(over && signature(over.value), `${name} over its root`).toBe(its)
      expect(over?.sure, `${name} over its root`).toBeGreaterThan(0.7)

      const heard = hearSound([line], RATE)
      const { key } = playingOf([line], RATE, heard)
      expect(key && signature(key), `${name} as it is read`).toBe(its)
      // With no note under it such a line is heard with less than a half, which nobody is told.
      expect(heard.key?.sure, name).toBeLessThan(0.5)
      if (heard.key && signature(heard.key.value) !== its) others.push(name)
    }
    // Two of them keep away from their root, and are heard one note off.
    expect(others).toEqual(['F# minor', 'A minor'])
  })

  it('is not said of one note, of noise, or of drums', () => {
    expect(keyOf(tone(1, hertz(57), harmonics(1, 8)))).toBeNull()
    expect(keyOf(noise(1))).toBeNull()
    expect(
      keyOf(
        laid(
          2,
          [0, 0.5, 1, 1.5].map((at, i) => [at, tick(0.2, 0.5, i)]),
        ),
      ),
    ).toBeNull()
  })

  it('is not said of a hat that rings, whose loudest partials lie over every note', () => {
    const metal: Partial[] = [
      [830, 0.04],
      [1210, 0.05],
      [1740, 0.06],
      [3420, 0.2],
      [4100, 0.25],
      [5870, 0.3],
      [7900, 0.2],
    ]
    expect(keyOf(shaped(tone(0.6, 1, metal), dying(0.8)))).toBeNull()
  })

  it('is not said of a tone that slides, which is on no note for long', () => {
    let phase = 0
    const slide = new Float32Array(2 * RATE).map((_, i) => {
      phase += (2 * Math.PI * hertz(57 + (6 * i) / RATE)) / RATE
      return 0.4 * Math.sin(phase) + 0.2 * Math.sin(2 * phase)
    })
    expect(keyOf(slide)).toBeNull()
  })

  it('is surer for chords that come home than for two notes, which are in many keys', () => {
    const fifth = keyOf(chords([[48, 55, 60]]))
    expect(fifth?.value.root).toBe(0)
    // Which is less than any key of three notes has, however near the others come to it.
    expect(fifth?.sure).toBeLessThan(sureOfKey(0))
    expect(keyOf(chords(cadence(7, 'minor')))?.sure).toBeGreaterThan(0.7)
  })
})

describe('the notes of a sound', () => {
  const sharesOf = (sound: Float32Array) => hearSound([sound], RATE).noteShares

  it('are handed on as what share each of the twelve has, to three digits', () => {
    const { key, noteShares = [] } = hearSound([chords(cadence(7, 'minor'))], RATE)
    expect(key?.value).toEqual({ root: 7, mode: 'minor' })
    expect(noteShares).toHaveLength(12)
    expect(noteShares.every((share) => share === Number(share.toFixed(3)))).toBe(true)
    expect(noteShares.every((share) => share === Number(share.toFixed(2)))).toBe(false)
    expect(noteShares.reduce((sum, share) => sum + share, 0)).toBeCloseTo(1, 1)
    // The notes of its three chords, with the third of the last a half step up, and no others.
    const inIt = noteShares.flatMap((share, note) => (share > 0.02 ? [NAMES[note]] : []))
    expect(inIt).toEqual(['C', 'D', 'D#', 'F#', 'G', 'A', 'A#'])
  })

  it('tell major from minor at a root that is known, also where noise or one note keeps a key from being told', () => {
    for (const mode of ['major', 'minor'] as const) {
      const clear = chords(cadence(4, mode))
      const under = laid(2, [
        [0, clear],
        [0, noise(2, 0.6)],
      ])
      const third = mode === 'major' ? 68 : 67
      const onOne = [64, 64, 64, third, 64, 64, 64, 64].map(
        (note, i) =>
          [0.25 * i, shaped(tone(0.25, hertz(note), harmonics(1, 4)), dying(0.8)), 0.6] as const,
      )
      for (const [what, sound] of [
        ['under noise', under],
        ['on one note', laid(2, onOne)],
      ] as const) {
        const { key, noteShares } = hearSound([sound], RATE)
        expect(key, `${mode} ${what}`).toBeNull()
        expect(noteShares && modeAt(4, noteShares)?.value, `${mode} ${what}`).toBe(mode)
      }
    }
  })

  it('are kept of what swells and goes as one, though nothing in it begins and it has a note', () => {
    const swell =
      (seconds: number) =>
      (sec: number): number =>
        Math.sin((Math.PI * sec) / seconds) ** 2
    const bowed = (note: number, seconds: number) =>
      shaped(tone(seconds, hertz(note), [[1, 1]]), swell(seconds))
    // A long D, and over it harmonics that come and go: D, A, E, and the major or the minor third.
    const swelling = (third: number) =>
      laid(7, [
        [0, bowed(50, 7), 0.25],
        ...[62, 69, 76, third, 69].map((note, i) => [i, bowed(note, 3), 0.2] as const),
      ])
    for (const [mode, third] of [
      ['major', 66],
      ['minor', 65],
    ] as const) {
      const { pitch, onsetsSec, loop, key, noteShares } = hearSound([swelling(third)], RATE)
      expect(pitch, mode).not.toBeNull()
      expect([onsetsSec.length, loop.value, key], mode).toEqual([0, false, null])
      expect(noteShares && modeAt(2, noteShares)?.value, mode).toBe(mode)
    }
  })

  it('are heard of what was kept without them, since the version went up with them', () => {
    // The fourth kept no shares, and weighed a key with other numbers.
    expect(HEARING_VERSION).toBeGreaterThan(4)
  })

  it('are not said of what is hardly more than noise, whatever lies under it', () => {
    const under = (loud: number): Float32Array =>
      laid(2, [
        [0, chords(cadence(4, 'major')), loud],
        [0, noise(2, 0.6)],
      ])
    expect(sharesOf(under(1 / 4))).toHaveLength(12)
    expect(sharesOf(under(1 / 9))).toBeUndefined()
  })

  it('are not said of what has none, or one', () => {
    expect(sharesOf(tone(1, hertz(57), harmonics(1, 8)))).toBeUndefined()
    expect(sharesOf(new Float32Array(RATE))).toBeUndefined()
    expect(
      sharesOf(
        laid(
          2,
          [0, 0.5, 1, 1.5].map((at, i) => [at, tick(0.2, 0.5, i)]),
        ),
      ),
    ).toBeUndefined()
  })
})
