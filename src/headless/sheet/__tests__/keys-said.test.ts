import { describe, expect, test } from 'vitest'

import { struckSaid } from '../keys-said'
import { type KeyStruck, type KeyTone } from '../types'
import { note, part } from './support'

/** A tone so many semitones from its key, and so many dB beside the loudest of it. */
const tone = (semitones: number, db = 0, more: Partial<KeyTone> = {}): KeyTone => ({
  ...{ semitones, strength: 10 ** (db / 40), sure: 1, late: 0, lost: 0 },
  ...more,
})
const strikes = (key: number, ...tones: readonly KeyTone[]): KeyStruck => ({
  ...{ key, tones, strokes: 1 },
})
const said = (...struck: readonly KeyStruck[]): string =>
  struckSaid(part({ notes: [note(0, 4, 60)], struck }))

const [D4, F3] = [62, 53]

describe('a key that sounds its own note alone', () => {
  test('is not told of', () => {
    expect(said(strikes(D4, tone(0.03)))).toBe('')
    // Its octaves are no other notes.
    expect(said(strikes(D4, tone(0), tone(12, -3), tone(-12, -6)))).toBe('')
    expect(struckSaid(part({ notes: [note(0, 4, 60)] }))).toBe('')
  })

  test('is said to, where one sound is all that is asked about', () => {
    const one = part({ struck: [strikes(D4, tone(0.03))] })
    expect(struckSaid(one, { isAlone: true })).toBe(
      'Its key D4 sounds its own note alone, struck once.',
    )
  })
})

describe('a key that sounds something else', () => {
  test('is told by the note that sounds', () => {
    expect(said(strikes(F3, tone(-1.02)))).toBe('Its key F3 sounds E3, 1 semitone under its own.')
    // How far it is off that note is said of all of them, and is in the rows.
    expect(said(strikes(72, tone(3.8)))).toBe('Its key C5 sounds E5, 4 semitones over its own.')
    expect(said(strikes(69.3, tone(0)))).toBe('')
  })

  test('is told with others of which the same is true', () => {
    const low = [48, 60].map((key) => strikes(key, tone(-12)))
    expect(said(...low)).toBe('Its keys sound a note 12 semitones under their own.')
    expect(said(...low, strikes(D4, tone(0)))).toBe(
      'Its keys C3 and C4 sound a note 12 semitones under their own.',
    )
  })
})

describe('a key that sounds several notes at once', () => {
  test('is told with each of them, how loud it is beside its own and how late it comes', () => {
    expect(said(strikes(D4, tone(0, -1.2, { late: 0.08 }), tone(-8)))).toBe(
      'Its key D4 sounds 2 notes at once: its own (80 ms late) and F#3 (8 semitones under it, as loud).',
    )
    expect(said(strikes(D4, tone(0, -4), tone(-8)))).toBe(
      'Its key D4 sounds 2 notes at once: its own and F#3 (8 semitones under it, 4 dB louder).',
    )
    expect(said(strikes(D4, tone(0), tone(3, -5), tone(7, -9, { late: 0.3 })))).toBe(
      'Its key D4 sounds 3 notes at once: its own, F4 (3 semitones over it, 5 dB softer) and A4 (7 semitones over it, 9 dB softer, 300 ms late).',
    )
  })

  test('has no name for one that lies between two keys', () => {
    // The third of a bell. Its note is 20 cents high, and the third by as much.
    expect(said(strikes(D4, tone(0.2), tone(3.6, -3)))).toBe(
      'Its key D4 sounds 2 notes at once: its own and one 3.4 semitones over it (3 dB softer).',
    )
  })

  test('is said not to sound its own, where that is so', () => {
    expect(said(strikes(72, tone(-8), tone(-5, -3)))).toBe(
      'Its key C5 sounds 2 notes at once and not its own: E4 (8 semitones under it) and G4 (5 semitones under it, 3 dB softer).',
    )
  })

  test('is told with others that have the same over them, and how far those are from each other', () => {
    const fifths = [48, 60, 72].map((key, i) => strikes(key, tone(0), tone(7.02, -3 - 2 * i)))
    expect(said(...fifths)).toBe(
      'Its keys sound 2 notes at once: their own and one 7 semitones over it (3 to 7 dB softer).',
    )
    const late = [48, 60].map((key, i) => strikes(key, tone(0, 0, { late: 0.05 * i }), tone(7)))
    expect(said(...late)).toBe(
      'Its keys sound 2 notes at once: their own (up to 50 ms late) and one 7 semitones over it (as loud).',
    )
  })

  test('is one of many kinds, of which the first are told and the others counted', () => {
    const all = [1, 2, 3, 4, 5].map((over, i) => strikes(60 + i, tone(0), tone(over)))
    const text = said(...all)
    expect(text).toMatch(/^Its key C4 sounds .* Its key C#4 sounds .* Its key D4 sounds /)
    expect(text).toMatch(/ 2 more keys of it sound something else than their own note alone\.$/)
    expect(text).not.toContain('D#4 sounds')
  })
})

describe('a tone that is lost where left and right are added', () => {
  test('is said to be softer there, or gone', () => {
    expect(said(strikes(D4, tone(0, 0, { lost: 9.4 })))).toBe(
      'On one speaker, where left and right are added, its key D4 is 9 dB softer.',
    )
    expect(said(strikes(D4, tone(0, 0, { lost: 5.9 })))).toBe('')
    expect(said(strikes(D4, tone(0, 0, { lost: 31 })), strikes(64, tone(0)))).toBe(
      'On one speaker, where left and right are added, its key D4 is gone.',
    )
    const some = [48, 50].map((key, i) => strikes(key, tone(0, 0, { lost: 8 + 4 * i })))
    expect(said(...some)).toBe(
      'On one speaker, where left and right are added, its keys are 8 to 12 dB softer.',
    )
    expect(said(...some, strikes(52, tone(0)))).toBe(
      'On one speaker, where left and right are added, its keys C3 and D3 are 8 to 12 dB softer.',
    )
  })
})

describe('a key that is struck once and sounds as a phrase', () => {
  test('is said to hold several strokes', () => {
    expect(said({ ...strikes(D4, tone(0)), strokes: 5 })).toBe(
      'Its key D4 plays at least 5 strokes each time it is struck.',
    )
    const two = [60, 64].map((key) => ({ ...strikes(key, tone(0)), strokes: key === 60 ? 2 : 4 }))
    expect(said(...two)).toBe('Its keys play at least 2 to 4 strokes each time one is struck.')
  })

  test('is not said to where the notes of the phrase were counted already', () => {
    const phrase = part({
      notes: [note(0, 4, 60)],
      struck: [{ ...strikes(60, tone(0)), strokes: 3 }],
      reading: {
        ...{ kind: 'line', sure: 1, key: null, cents: 0, moved: [0], back: false, aStroke: 5 },
      },
    })
    expect(struckSaid(phrase)).toBe('')
  })
})

describe('keys of which no tone could be told', () => {
  test('are said to be so where notes are written for them', () => {
    expect(said(strikes(D4))).toBe('What its keys sound could not be told.')
    const read = { ...note(0, 4, 60), from: { is: 'read', place: 0 } as const }
    expect(struckSaid(part({ notes: [read], struck: [strikes(D4)] }))).toBe('')
  })
})
