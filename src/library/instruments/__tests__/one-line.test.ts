// A line that was taken for several notes at once, and chords that are some. What
// was read is given as a hand would write it down.

import { describe, expect, it } from 'vitest'

import { type NoteHeard } from '../../playing'
import { lineOf } from '../one-line'

const note = (key: number, atSec: number, endSec: number, sure = 0.7): NoteHeard => ({
  ...{ note: key, atSec, endSec, sure, levelDb: 0 },
})
const LINE = [note(74, 1, 4), note(69, 5, 9), note(72, 9, 12)]

describe('the line in what was read of a recording', () => {
  it('is all of it where that is a line', () => {
    expect(lineOf({ kind: 'line', notes: LINE })).toEqual(LINE)
  })

  it('has no hum of the room, and no overtone that was taken for a note', () => {
    const notes = [
      // Ten times as slow as the D over it, for a third of a second.
      note(34, 1.4, 1.75, 0.9),
      ...LINE,
      // The octave of the A, for all of its time.
      note(81, 5.1, 9, 0.6),
    ]
    expect(lineOf({ kind: 'chords', notes })).toEqual(LINE)
  })

  it('has none that lies far under all of it: before a soft note is there, the room is read as one', () => {
    expect(lineOf({ kind: 'chords', notes: [...LINE, note(32, 4.6, 5, 0.6)] })).toEqual(LINE)
    // Down by two octaves a line goes.
    const wide = [note(72, 1, 3), note(70, 3, 6), note(46, 6, 9)]
    expect(lineOf({ kind: 'chords', notes: wide })).toEqual(wide)
  })

  it('has the surer one of two that sound for as long', () => {
    const notes = [note(60, 1, 3, 0.9), note(72, 1, 3, 0.7), note(65, 3, 6)]
    expect(lineOf({ kind: 'chords', notes })?.map((one) => one.note)).toEqual([60, 65])
  })

  it('has notes that run into each other a little', () => {
    const notes = [note(74, 1, 4.2), note(69, 4, 7.2), note(72, 7, 10)]
    expect(lineOf({ kind: 'chords', notes })).toEqual(notes)
  })

  it('is none in chords, in two notes that are bowed at once, or in drums', () => {
    const chords = [0, 4, 7].flatMap((tone) => LINE.map((one) => ({ ...one, note: 53 + tone })))
    expect(lineOf({ kind: 'chords', notes: chords })).toBeUndefined()
    const both = [...LINE, note(65, 5, 7), note(77, 1, 2)]
    expect(lineOf({ kind: 'chords', notes: both })).toBeUndefined()
    expect(lineOf({ kind: 'strokes', notes: [] })).toBeUndefined()
  })
})
