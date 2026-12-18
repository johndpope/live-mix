import { describe, expect, test } from 'vitest'

import { laidSaid } from '../chords-said'
import { type SheetChord, type SheetNote } from '../types'
import { note, part } from './support'

const chord = (beat: number, beats: number, symbol: string, sure = 0.9): SheetChord => ({
  ...{ beat, beats, atSec: beat / 2, durSec: beats / 2, symbol, root: 0, bass: 0 },
  ...{ tones: [0, 4, 7], cents: 0, strength: 1, sure, place: beat },
})
const read = (beat: number, beats: number, pitch: number, sure = 0.9): SheetNote =>
  note(beat, beats, pitch, { from: { is: 'read', place: beat }, sure })
/** Notes that sound together. */
const several = (beat: number, beats: number, ...pitches: readonly number[]): SheetNote[] =>
  pitches.map((pitch) => read(beat, beats, pitch))

const said = (chords: readonly SheetChord[], ...notes: readonly SheetNote[]): string =>
  laidSaid(part({ chords, notes }))

describe('the chords of a recording', () => {
  test('are told note by note from the lowest up, each in brackets as a piece has it', () => {
    expect(
      said(
        [chord(0, 4, 'C'), chord(4, 4, 'Dm7')],
        ...several(0, 4, 67, 48, 64),
        ...several(4, 4, 50, 60, 65, 69),
      ),
    ).toBe('Its chords from the lowest note up: C [C3 E4 G4] and Dm7 [D3 C4 F4 A4].')
  })

  test('are told once for each way they are laid', () => {
    const all = [chord(0, 4, 'C'), chord(4, 4, 'C'), chord(8, 4, 'C')]
    expect(
      said(
        all,
        ...several(0, 4, 48, 64, 67),
        ...several(4, 4, 48, 64, 67),
        ...several(8, 4, 52, 60, 67),
      ),
    ).toBe('Its chords from the lowest note up: C [C3 E4 G4] and C [E3 C4 G4].')
  })

  test('are told as they stand where the most of their notes sound at once', () => {
    // The lowest comes half a beat late, and the highest goes on to another note.
    const notes = [read(0.5, 3.5, 48), read(0, 4, 64), read(0, 2, 67), read(2, 2, 71)]
    expect(said([chord(0, 4, 'C')], ...notes)).toContain(': C [C3 E4 G4].')
  })

  test('have a mark where they or a note of them are not sure', () => {
    expect(said([chord(0, 4, 'C', 0.4)], read(0, 4, 48), read(0, 4, 64, 0.3))).toBe(
      'Its chords from the lowest note up: C? [C3 E4?]. A ? is behind what is less than 60 percent sure.',
    )
  })

  test('are not told where there are none, or where no two of their notes sound together', () => {
    expect(said([], ...several(0, 4, 48, 64))).toBe('')
    const broken = [48, 52, 55].map((pitch, i) => read(i, 1, pitch))
    expect(said([chord(0, 4, 'C')], ...broken)).toBe('')
  })

  test('are not all told where there are many', () => {
    const many = Array.from({ length: 20 }, (_, i) => i)
    const text = said(
      many.map((i) => chord(4 * i, 4, 'C')),
      ...many.flatMap((i) => several(4 * i, 4, 48 + i, 60 + i)),
    )
    expect(text).toMatch(/ and 8 more\.$/)
  })
})
