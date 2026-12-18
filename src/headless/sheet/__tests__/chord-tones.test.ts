// Which tones of a chord that was read are there. The sounds are made of tones
// that are known, and what the reader says of them is given, right or wrong.

import { describe, expect, test } from 'vitest'

import { type PlanarAudio } from '../../../core/render/encode'
import {
  dying,
  harmonics,
  hertz,
  laid,
  type Partial as Overtone,
  RATE,
  shaped,
  tone,
} from '../../../library/__tests__/fixtures/made-audio'
import { type NoteHeard, type Playing } from '../../../library/playing'
import { type NoteRead, withTones } from '../chord-tones'

const LASTS = 2
/** A note that is struck and dies away. */
const struck = (note: number, partials: readonly Overtone[] = harmonics(1, 6)): Float32Array =>
  shaped(tone(LASTS, hertz(note), partials), dying(4))

/** Notes that are struck together. */
const together = (...notes: readonly Float32Array[]): PlanarAudio => ({
  channels: [
    laid(
      LASTS,
      notes.map((note) => [0, note, 0.2]),
    ),
  ],
  sampleRate: RATE,
})

const voice = (which: 'low' | 'high', note: number, more: Partial<NoteHeard> = {}): NoteHeard => ({
  ...{ atSec: 0, endSec: LASTS, note, levelDb: 0, sure: 0.5, voice: which },
  ...more,
})

/** What the reader says: a chord for as long as the sound lasts, and voices of it. */
const read = (symbol: string, notes: readonly NoteHeard[], endSec = LASTS): Playing => ({
  ...{ version: 1, kind: 'chords', sure: 0.9, key: null, notes },
  ...{ chords: [{ atSec: 0, endSec, symbol, sure: 0.9 }], strokes: [], phrases: [] },
})

const heights = (notes: readonly NoteRead[]): number[] =>
  notes.map(({ note }) => Math.round(note * 10) / 10).sort((a, b) => a - b)

describe('a tone between the lowest and the highest', () => {
  test('is told at the height it has', () => {
    // E4 and not E3 or E5, though the name of the chord does not say which.
    const audio = together(struck(48), struck(64), struck(67))
    const playing = read('C', [voice('low', 48), voice('high', 67)])
    const { notes, chords } = withTones(audio, playing)
    expect(heights(notes)).toEqual([48, 64, 67])
    const inner = notes.find(({ note }) => Math.round(note) === 64)
    expect(inner).toMatchObject({ atSec: 0, endSec: LASTS })
    expect(inner).not.toHaveProperty('symbol')
    expect(chords).toEqual(playing.chords)
  })

  test('is as strong as the louder of the two, and tuned as they are', () => {
    const by = 0.3
    const audio = together(struck(48 + by), struck(64 + by), struck(67 + by))
    const { notes } = withTones(
      audio,
      read('C', [voice('low', 48 + by, { levelDb: -9 }), voice('high', 67 + by, { levelDb: -4 })]),
    )
    const inner = notes.find(({ note }) => Math.round(note) === 64)
    expect(inner?.note).toBeCloseTo(64 + by, 1)
    expect(inner?.levelDb).toBe(-4)
  })

  test('is there where it is turned over on one side', () => {
    const [c, e, g] = [48, 64, 67].map((note) => struck(note))
    const [left] = together(c, e, g).channels
    const [right] = together(
      c,
      e.map((value) => -value),
      g,
    ).channels
    const playing = read('C', [voice('low', 48), voice('high', 67)])
    expect(
      heights(withTones({ channels: [left, right], sampleRate: RATE }, playing).notes),
    ).toEqual([48, 64, 67])
  })

  test('is told by the name alone where the lowest has a partial as loud at its height', () => {
    // The third partial of C3 is a G4, and nothing says whether one is struck there too.
    const audio = together(struck(48), struck(64), struck(67, [[1, 0.3]]))
    const { notes } = withTones(audio, read('C', [voice('low', 48)]))
    expect(heights(notes)).toEqual([48, 64, 67])
    const named = notes.filter(({ symbol }) => symbol !== undefined)
    expect(named.map(({ note, symbol }) => [Math.round(note), symbol])).toEqual([[67, 'C']])
    // No partial of it is its own that could be followed, so it stands for as long as the chord.
    expect(named[0]).toMatchObject({ atSec: 0, endSec: LASTS })
    const found = notes.find(({ note }) => Math.round(note) === 64)
    expect(named[0].sure).toBeLessThan(found?.sure ?? 0)
  })

  test('is not told where nothing rings at any of its heights', () => {
    // An A with its fifth and its octave, which was taken for a chord with a B. All of them are
    // dull: the third partial of the E, which is a B, is 19 dB softer than its first.
    const dull: readonly Overtone[] = [1, 2, 3, 4].map((n) => [n, 1 / n ** 2] as const)
    const audio = together(struck(45, dull), struck(52, dull), struck(57, dull))
    const { notes, chords } = withTones(audio, read('Asus2', [voice('low', 45)]))
    expect(heights(notes)).not.toContain(59)
    expect(heights(notes)).not.toContain(71)
    expect(heights(notes)).toContain(52)
    // Two of its three tones are there, and it is as often another chord.
    expect(chords.map(({ symbol }) => symbol)).toEqual(['Asus2'])
    expect(chords[0].sure).toBeLessThan(0.5)
  })
})

describe('when a tone between them is heard', () => {
  /** A note that is held for so long and let go. */
  const held = (note: number, sec: number): Float32Array =>
    shaped(tone(sec, hertz(note), harmonics(1, 6)), (at) =>
      Math.min(1, at / 0.005, (sec - at) / 0.02),
    )
  const innerOf = (audio: PlanarAudio, playing: Playing): readonly NoteRead[] =>
    withTones(audio, playing).notes.filter(({ note }) => Math.round(note) === 64)

  test('is from its stroke until it is let go, and not for as long as the chord stands', () => {
    const channel = laid(3, [
      [0.4, held(48, 2), 0.2],
      [0.7, held(64, 0.9), 0.2],
      [0.4, held(67, 2), 0.2],
    ])
    const span = { atSec: 0.4, endSec: 2.4 }
    const voices = [voice('low', 48, span), voice('high', 67, span)]
    const inner = innerOf({ channels: [channel], sampleRate: RATE }, read('C', voices, 3))
    expect(inner).toHaveLength(1)
    expect(Math.abs(inner[0].atSec - 0.7)).toBeLessThan(0.02)
    expect(Math.abs(inner[0].endSec - 1.6)).toBeLessThan(0.05)
  })

  test('is again where a voice is struck again and it with it', () => {
    // The lowest four times, and the tone over it with the first of them and with the third.
    const plucked = (note: number): Float32Array =>
      shaped(tone(1, hertz(note), harmonics(1, 6)), dying(2))
    const lows = [0, 0.5, 1, 1.5]
    const channel = laid(LASTS, [
      ...lows.map((at) => [at, plucked(48), 0.2] as const),
      ...[0, 1].flatMap((at) => [64, 67].map((note) => [at, plucked(note), 0.2] as const)),
    ])
    const inner = innerOf(
      { channels: [channel], sampleRate: RATE },
      read('C', [
        ...lows.map((atSec) => voice('low', 48, { atSec, endSec: atSec + 0.5 })),
        ...[0, 1].map((atSec) => voice('high', 67, { atSec, endSec: atSec + 1 })),
      ]),
    )
    // It is still dying away where the next one begins, so the first is over there.
    expect(inner.map(({ atSec, endSec }) => [atSec, endSec])).toEqual([
      [0, 1],
      [1, LASTS],
    ])
  })
})

describe('a note by itself', () => {
  /** A low string: its third and its fifth partial are louder than the first. */
  const LOW = [0.3, 0.5, 1, 0.3, 0.9, 0.3, 0.5].map((gain, i): Overtone => [i + 1, gain])

  test('is no chord, whatever its partials would be the tones of', () => {
    // G2, and with it D4 and B4: a chord of G, and its highest voice a B.
    const audio = together(struck(43, LOW))
    const playing = read('G', [voice('low', 43), voice('high', 71)])
    const { kind, chords, notes } = withTones(audio, playing)
    expect(kind).toBe('line')
    expect(chords).toEqual([])
    expect(heights(notes)).toEqual([43])
  })

  test('leaves the chords beside it as they are', () => {
    const channel = laid(2 * LASTS, [
      [0, struck(43, LOW), 0.2],
      ...[48, 64, 67].map((note) => [LASTS, struck(note), 0.2] as const),
    ])
    const later = { atSec: LASTS, endSec: 2 * LASTS }
    const { kind, chords, notes } = withTones(
      { channels: [channel], sampleRate: RATE },
      {
        ...read('G', [voice('low', 43), voice('low', 48, later), voice('high', 67, later)]),
        chords: [
          { atSec: 0, endSec: LASTS, symbol: 'G', sure: 0.9 },
          { ...later, symbol: 'C', sure: 0.9 },
        ],
      },
    )
    expect(kind).toBe('chords')
    expect(chords.map(({ symbol }) => symbol)).toEqual(['C'])
    expect(heights(notes)).toEqual([43, 48, 64, 67])
  })
})

describe('a voice that was read', () => {
  test('is surer where the sound bears it out', () => {
    const audio = together(struck(48), struck(64), struck(69))
    const { notes } = withTones(audio, read('Am/C', [voice('low', 48), voice('high', 69)]))
    const voices = notes.filter((note) => note.voice !== undefined)
    expect(voices.map(({ sure }) => sure >= 0.9)).toEqual([true, true])
  })

  test('is there where it lies on a partial of the lowest, if the chord has it', () => {
    // The third partial of C3 is as high as G4: nothing there says that a G4 is struck, or not.
    const audio = together(struck(48), struck(64), struck(67))
    const { notes } = withTones(audio, read('C', [voice('low', 48), voice('high', 67)]))
    const highest = notes.filter(({ note }) => note === 67)
    expect(highest).toEqual([{ ...voice('high', 67), sure: expect.any(Number) }])
    expect(highest[0].sure).toBeLessThan(0.9)
  })

  test('is more likely there than not where its chord has it, and else as sure as it was', () => {
    const audio = together(struck(48), struck(64), struck(69))
    const [early, late] = [
      { atSec: 0, endSec: 1.2 },
      { atSec: 1.2, endSec: LASTS },
    ]
    const notes = [voice('low', 48), voice('high', 69, early)]
    const sureOf = (last: number): number | undefined =>
      withTones(
        audio,
        read('Am/C', [...notes, voice('high', last, { ...late, sure: 0.4 })]),
      ).notes.find(({ atSec, note }) => atSec === late.atSec && note === last)?.sure
    expect(sureOf(76)).toBeGreaterThan(0.7)
    expect(sureOf(74)).toBe(0.4)
  })

  test('is less sure under drums, whose own tones are read as low notes', () => {
    const audio = together(struck(48), struck(64), struck(69))
    const strokes = [0, 1].map((atSec) => ({
      ...{ atSec, endSec: atSec + 1, drums: ['kick'] as const },
      ...{ levelDb: 0, drumsDb: [0], sure: 0.9 },
    }))
    const another = voice('low', 45, { atSec: 1.5, sure: 0.4 })
    const playing = read('Am/C', [voice('low', 48, { endSec: 1.5 }), another, voice('high', 69)])
    const sures = (its: Playing): number[] =>
      withTones(audio, its)
        .notes.filter(({ note }) => note !== 64)
        .map(({ sure }) => sure)
    const [low, high, late] = sures({ ...playing, strokes })
    const [alone] = sures(playing)
    expect(low).toBeLessThan(alone)
    expect(high).toBeLessThan(alone)
    expect(late).toBe(0.4)
  })

  test('is dropped where it is an overtone of what is under it', () => {
    // B5 is the third partial of E4, and C4 the second of C3, which is the lowest.
    const audio = together(struck(48), struck(64), struck(67))
    const { notes } = withTones(audio, read('C', [voice('low', 60), voice('high', 83)]))
    expect(heights(notes)).toEqual([48, 64, 67])
    expect(notes[0].voice).toBe('low')
  })

  test('stays where most of it sounds in another chord', () => {
    const audio = together(struck(48), struck(64), struck(67))
    const long = voice('high', 84, { atSec: 1.5, endSec: 5 })
    const { notes } = withTones(audio, read('C', [voice('low', 48), long]))
    expect(notes).toContainEqual(expect.objectContaining({ note: 84, sure: 0.5 }))
  })
})

describe('what is not looked at', () => {
  test('is a chord that is over at once: it keeps its name and its voices', () => {
    const audio = together(struck(48), struck(64), struck(67))
    const playing = read('C', [voice('low', 48, { endSec: 0.15 })], 0.15)
    const { chords, notes } = withTones(audio, playing)
    expect(chords).toEqual(playing.chords)
    expect(notes.map(({ note, voice: which }) => [note, which])).toEqual([[48, 'low']])
  })

  test.each([
    ['broken into its notes', { ...read('C', [{ ...voice('low', 48), voice: undefined }]) }],
    ['a line', { ...read('C', [voice('low', 48)]), kind: 'line' as const, chords: [] }],
  ])('is one that is %s', (_, playing) => {
    expect(withTones(together(struck(48)), playing)).toBe(playing)
  })
})
