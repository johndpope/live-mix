import { describe, expect, it } from 'vitest'
import { turnMotif } from '../music/motif'
import { readNotes } from '../music/notes'
import { inKey, readKey } from '../music/pitch'
import { type BeatNote, type MusicKey, type Phrase } from '../music/types'

const keyOf = (name: string): MusicKey => {
  const key = readKey(name)
  if (!key) throw new Error(`no key ${name}`)
  return key
}

const motif = (text: string, beats = 4): { notes: BeatNote[]; beats: number } => ({
  notes: readNotes(text, { beatsPerBar: beats, bars: 1 }).value,
  beats,
})

const line = ({ notes }: { notes: readonly BeatNote[] }): number[] => notes.map(({ note }) => note)
const times = ({ notes }: { notes: readonly BeatNote[] }): [number, number][] =>
  notes.map(({ beat, beats }) => [beat, beats])

// D F E A, in D minor.
const tune = motif('D4:1 F4:0.5 E4:0.5 A4:2')
const minor = keyOf('D minor')

describe('a motif', () => {
  it('moves up by steps of the key, and stays in it', () => {
    // D F E A two steps up: F A G C.
    const up = turnMotif(tune, { up: 2 }, minor)
    expect(line(up)).toEqual([65, 69, 67, 72])
    expect(up.notes.every(({ note }) => inKey(minor, note))).toBe(true)
    expect(times(up)).toEqual(times(tune))
    expect(line(turnMotif(tune, { up: -7 }, minor))).toEqual([50, 53, 52, 57])
    // With no key there are no steps but semitones.
    expect(line(turnMotif(tune, { up: 2 }, null))).toEqual([64, 67, 66, 71])
  })

  it('moves by semitones, in or out of the key', () => {
    expect(line(turnMotif(tune, { semitones: 3 }, minor))).toEqual([65, 68, 67, 72])
  })

  it('turns upside down around its first note, in steps of the key', () => {
    // D, then two steps down to Bb, one to C, and four to G.
    expect(line(turnMotif(tune, { flip: true }, minor))).toEqual([62, 58, 60, 55])
    expect(line(turnMotif(tune, { flip: true }, null))).toEqual([62, 59, 60, 55])
    // A note between two of the key stays between two of the key.
    const passing = motif('D4:1 F#4:1 E4:2')
    expect(line(turnMotif(passing, { flip: true }, minor))).toEqual([62, 59, 60])
    // Around its first note and not its lowest: D stood four steps under A, and E does over it.
    expect(line(turnMotif(motif('A4:2 D4:2'), { flip: true }, minor))).toEqual([69, 76])
  })

  it('goes from its end to its start, inside its own length', () => {
    const back = turnMotif(tune, { back: true }, minor)
    expect(line(back)).toEqual([69, 64, 65, 62])
    expect(times(back)).toEqual([
      [0, 2],
      [2, 0.5],
      [2.5, 0.5],
      [3, 1],
    ])
    expect(back.beats).toBe(4)
    // A rest at its start is one at its end.
    expect(times(turnMotif(motif('r:1 D4:1 E4:2'), { back: true }, minor))).toEqual([
      [0, 2],
      [2, 1],
    ])
    // A note that rings on is cut where the motif ends.
    const ringing = { notes: [{ beat: 3, beats: 4, note: 62, velocity: 0.7 }], beats: 4 }
    expect(times(turnMotif(ringing, { back: true }, minor))).toEqual([[0, 1]])
  })

  it('is stretched, its length with it', () => {
    const slow = turnMotif(tune, { stretch: 2 }, minor)
    expect(times(slow)).toEqual([
      [0, 2],
      [2, 1],
      [3, 1],
      [4, 4],
    ])
    expect(slow.beats).toBe(8)
  })

  it('is turned upside down, then round, then stretched, then moved', () => {
    const all = turnMotif(
      tune,
      { semitones: 12, up: 1, stretch: 0.5, back: true, flip: true },
      minor,
    )
    const one = [
      { flip: true },
      { back: true },
      { stretch: 0.5 },
      { up: 1 },
      { semitones: 12 },
    ].reduce<Phrase>((turned, turn) => turnMotif(turned, turn, minor), tune)
    expect(all).toEqual(one)
    // Upside down and round it is G C Bb D, which then goes up a step and an octave.
    expect(line(all)).toEqual([69, 74, 72, 76])
    // Moved first, it would have turned around another note.
    const moved = turnMotif(turnMotif(tune, { up: 1 }, minor), { flip: true }, minor)
    expect(line(moved)).toEqual([64, 60, 62, 57])
    // A step up from D is E, and two semitones over that F#. The other way round it would be F.
    expect(line(turnMotif(motif('D4:4'), { semitones: 2, up: 1 }, minor))).toEqual([66])
  })

  it('keeps what its notes are played with, and within the notes there are', () => {
    const { notes } = turnMotif(motif('D4:4@100'), { up: 1 }, minor)
    expect(notes[0].velocity).toBe(100 / 127)
    // An octave back for each that it went too far.
    expect(line(turnMotif(tune, { semitones: 72 }, minor))).toEqual([122, 125, 124, 117])
    expect(line(turnMotif(tune, { semitones: -72 }, minor))).toEqual([2, 5, 4, 9])
    expect(turnMotif({ notes: [], beats: 4 }, { flip: true, back: true }, minor)).toEqual({
      notes: [],
      beats: 4,
    })
    expect(turnMotif(tune, {}, minor)).toEqual(tune)
  })
})
