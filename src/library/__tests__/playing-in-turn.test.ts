// The lowest voice and the highest as one row: where a chord is broken into its
// notes, both of them find the same notes, and where a bass goes under a tune
// they do not.

import { describe, expect, it } from 'vitest'
import { inTurn } from '../playing/in-turn'
import { type VoiceNote } from '../playing/voices'

/** A note as one of the two voices finds it, a quarter of a second to a step. */
const found = (step: number, note: number, voice: 'low' | 'high', is = {}): VoiceNote => {
  const atSec = step / 4
  return { atSec, endSec: atSec + 0.5, note, voice, levelDb: 0, sure: 0.9, struck: 0.8, ...is }
}
const inOrder = (notes: readonly VoiceNote[]): VoiceNote[] =>
  [...notes].sort((a, b) => a.atSec - b.atSec)

/** Two chords, each broken up and down: the lowest voice has the lower notes of them, and the highest the others. */
const NOTES = [45, 52, 57, 60, 57, 52, 43, 50, 55, 59, 55, 50]
const BROKEN = inOrder(
  NOTES.flatMap((note, step) => [
    ...(step % 6 < 3 ? [found(step, note, 'low')] : []),
    ...(step % 6 > 1
      ? [found(step + 0.1, note, 'high', { endSec: step / 4 + 0.8, struck: 0.95 })]
      : []),
  ]),
)
const names = (notes: readonly VoiceNote[], chords = 2): number[] | undefined =>
  inTurn(notes, chords)?.map(({ note }) => note)

describe('a chord that both voices found the notes of', () => {
  it('is each note once, for as long as either voice has it, and as sure as its being struck', () => {
    const row = inTurn(BROKEN, 2)
    expect(row?.map(({ note }) => note)).toEqual(NOTES)
    expect(row?.[2]).toEqual({ atSec: 0.5, endSec: 1.3, note: 57, levelDb: 0, sure: 0.95 })
  })

  it('is without the notes that are hardly struck, which only ring on', () => {
    const ringing = found(5.5, 60, 'high', { struck: 0.4 })
    expect(names(inOrder([...BROKEN, ringing]))).toEqual(NOTES)
  })
})

describe('two voices', () => {
  it('are no row where many of their notes are struck together', () => {
    const under = [0, 3, 6, 9].map((step) => found(step, 33, 'low'))
    expect(names(inOrder([...BROKEN, ...under]))).toBeUndefined()
  })

  it('are no row where their notes do not come one as long after another', () => {
    const places = [0, 1, 4, 5, 5.5, 8, 9, 13, 14, 14.5, 18, 20]
    const loose = BROKEN.map((note): VoiceNote => {
      const step = Math.floor(4 * note.atSec)
      const by = (places[step] - step) / 4
      return { ...note, atSec: note.atSec + by, endSec: note.endSec + by }
    })
    expect(names(loose)).toBeUndefined()
  })

  it('are no row where hardly a note is in both of them', () => {
    const apart = NOTES.map((note, step) => found(step, note, step % 2 === 0 ? 'low' : 'high'))
    expect(names(apart)).toBeUndefined()
  })

  it('are no row where there are fewer than three notes to a chord', () => {
    expect(names(BROKEN, 4)).toEqual(NOTES)
    expect(names(BROKEN, 5)).toBeUndefined()
  })
})
