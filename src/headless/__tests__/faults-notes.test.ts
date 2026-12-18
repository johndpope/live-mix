// Where a wrong note is planted, by the chord that a written one stands over.
// No piece is rendered for it. Whether each fault is what it says it is, in
// pieces that are, is in `faults.test.ts`.

import { describe, expect, it } from 'vitest'

import { wrongNote } from '../faults/notes'
import { type Report } from '../report'

/** What is said of the first wrong note that fits a line over four bars of chords. */
function wrongIn(lead: string, chords: string): string | undefined {
  const section = { bars: 4, key: 'C major', chords, play: { lead } }
  const part = { name: 'lead', range: ['C2', 'B5'], loudness: -20 }
  const report = { piece: { parts: [part], sections: [{ name: 'A', bars: 4 }] } }
  return wrongNote.plant(
    {
      document: { parts: { lead: {} }, sections: { A: section } },
      report: report as unknown as Report,
    },
    1,
    0,
  )?.said
}

describe('a wrong note', () => {
  it('is none of the chord that comes in where it begins, whatever sum its beat came from', () => {
    // G sharp is the third of the chord that comes in. Eight times three thirds of a beat come to a hair less than eight beats.
    for (const before of ['r:8', '(C4:1/3 D4 E4)*8']) {
      expect(wrongIn(`${before} G4:8`, 'Am | Am | E7 | E7')).toBe(
        '"lead" plays F#4 for 1 beat where G4 is written, in A',
      )
    }
  })
})
