import { describe, expect, it } from 'vitest'
import {
  inKey,
  keyName,
  pitchName,
  readKey,
  readPitch,
  readPitchClass,
  SCALES,
  stepInKey,
  usesFlats,
} from '../music/pitch'
import { type MusicKey } from '../music/types'

/** A key a test needs, which has to be there. */
function key(text: string): MusicKey {
  const read = readKey(text)
  if (!read) throw new Error(`${text} was not read`)
  return read
}

describe('the name of a note', () => {
  it('is a letter, what raises or lowers it and an octave, with C4 as 60', () => {
    const notes: Record<string, number> = {
      C4: 60,
      'F#3': 54,
      Bb2: 46,
      'E♭4': 63,
      'F♯3': 54,
      c4: 60,
      b3: 59,
      bb3: 58,
      // Twice raised and twice lowered, and the two that cross an octave's line.
      'C##4': 62,
      Dbb4: 60,
      'F♯♯4': 67,
      Fx4: 67,
      'B♭♭3': 57,
      Cb4: 59,
      'B#3': 60,
      // The two ends of what there is.
      'C-1': 0,
      G9: 127,
      '0': 0,
      '60': 60,
      '127': 127,
    }
    for (const [text, note] of Object.entries(notes)) expect(readPitch(text), text).toBe(note)
  })

  it('is nothing else, and nothing outside 0 to 127', () => {
    for (const text of [
      ...['', ' ', 'D', 'F#', 'H4', 'r', 'C 4', '4C', 'D4:1', 'D44', 'C###4', 'C#b4', 'BB4'],
      ...['C10', 'G#9', 'Cb-1', 'C-2', '128', '-1', '60.5', '1e1', 'NaN', 'constructor'],
    ]) {
      expect(readPitch(text), text).toBeUndefined()
    }
  })

  it('is a pitch class without its octave', () => {
    const classes = { D: 2, 'F#': 6, Bb: 10, 'E♭': 3, 'C♯': 1, Cb: 11, 'B#': 0, g: 7, bb: 10 }
    for (const [text, at] of Object.entries(classes)) expect(readPitchClass(text), text).toBe(at)
    for (const text of ['', 'H', 'D4', 'Dm', '2', '#']) {
      expect(readPitchClass(text), text).toBeUndefined()
    }
  })

  it('is written with sharps or with flats, and read back as the same note', () => {
    expect(pitchName(46, true)).toBe('Bb2')
    expect(pitchName(46)).toBe('A#2')
    expect(pitchName(61, true)).toBe('Db4')
    expect(pitchName(60)).toBe('C4')
    expect(pitchName(0)).toBe('C-1')
    for (let note = 0; note <= 127; note += 1) {
      expect(readPitch(pitchName(note))).toBe(note)
      expect(readPitch(pitchName(note, true))).toBe(note)
    }
  })
})

describe('a key', () => {
  it('is read the ways people write it', () => {
    const keys: Record<string, [root: number, scale: string]> = {
      'D minor': [2, 'minor'],
      Dm: [2, 'minor'],
      'D min': [2, 'minor'],
      'd minor': [2, 'minor'],
      'D MINOR': [2, 'minor'],
      'D aeolian': [2, 'minor'],
      'F# major': [6, 'major'],
      Bb: [10, 'major'],
      'Bb maj': [10, 'major'],
      'B♭ Major': [10, 'major'],
      'C ionian': [0, 'major'],
      CM: [0, 'major'],
      B: [11, 'major'],
      Bm: [11, 'minor'],
      'bb minor': [10, 'minor'],
      'D dorian': [2, 'dorian'],
      'E Phrygian': [4, 'phrygian'],
      'F lydian': [5, 'lydian'],
      'G mixolydian': [7, 'mixolydian'],
      'B locrian': [11, 'locrian'],
      'D harmonic minor': [2, 'harmonic minor'],
      'A melodic-minor': [9, 'melodic minor'],
      'C major pentatonic': [0, 'major pentatonic'],
      'A minor pentatonic': [9, 'minor pentatonic'],
      'E blues': [4, 'blues'],
    }
    for (const [text, [root, scale]] of Object.entries(keys)) {
      expect(readKey(text), text).toEqual({ root, scale, steps: SCALES[scale] })
    }
  })

  it('is nothing that names no tonic or no scale there is', () => {
    for (const text of ['', 'minor', 'H minor', 'D4 minor', 'D mi nor', 'D foo', 'D toString']) {
      expect(readKey(text), text).toBeUndefined()
    }
  })

  it('has the notes of its scale', () => {
    // Each written out from its tonic by what makes it: the modes as the white keys from D, E
    // and so on, the harmonic minor with a raised seventh, the melodic with a raised sixth too.
    const white = [0, 2, 4, 5, 7, 9, 11]
    const from = (degree: number): number[] =>
      white.map((_, i) => white[(degree + i) % 7] + (degree + i >= 7 ? 12 : 0) - white[degree])
    expect(SCALES).toEqual({
      major: from(0),
      dorian: from(1),
      phrygian: from(2),
      lydian: from(3),
      mixolydian: from(4),
      minor: from(5),
      locrian: from(6),
      'harmonic minor': from(5).map((step, i) => (i === 6 ? step + 1 : step)),
      'melodic minor': from(5).map((step, i) => (i >= 5 ? step + 1 : step)),
      'major pentatonic': from(0).filter((_, i) => i !== 3 && i !== 6),
      'minor pentatonic': from(5).filter((_, i) => i !== 1 && i !== 5),
      blues: [0, 3, 5, 6, 7, 10],
    })
    const minor = key('D minor')
    // D E F G A Bb C, in any octave.
    expect([50, 64, 41, 67, 69, 58, 36].map((note) => inKey(minor, note))).toEqual(
      Array.from({ length: 7 }, () => true),
    )
    expect([51, 66, 44, 71, 37].map((note) => inKey(minor, note))).toEqual(
      Array.from({ length: 5 }, () => false),
    )
  })

  it('is written with flats where its signature has flats', () => {
    const flats = ['F', 'Bb', 'Eb', 'Ab', 'Db', 'Dm', 'Gm', 'Cm', 'Fm', 'Bbm', 'Ebm']
    flats.push('G dorian', 'D harmonic minor', 'C blues', 'D minor pentatonic', 'F mixolydian')
    for (const text of flats) expect(usesFlats(key(text)), text).toBe(true)
    const sharps = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'Am', 'Em', 'Bm', 'F#m', 'C#m', 'G#m']
    sharps.push('D dorian', 'F lydian', 'E harmonic minor', 'A blues', 'G major pentatonic')
    for (const text of sharps) expect(usesFlats(key(text)), text).toBe(false)
  })

  it('has a name that reads back as itself', () => {
    expect(keyName(key('Bb maj'))).toBe('Bb major')
    expect(keyName(key('D♯m'))).toBe('Eb minor')
    expect(keyName(key('f# DORIAN'))).toBe('F# dorian')
    for (let root = 0; root < 12; root += 1) {
      for (const [scale, steps] of Object.entries(SCALES)) {
        expect(readKey(keyName({ root, scale, steps }))).toEqual({ root, scale, steps })
      }
    }
  })
})

describe('a note moved by steps of a key', () => {
  it('lands on the scale, across octaves, up and down', () => {
    const minor = key('D minor')
    expect(stepInKey(minor, 62, 0)).toBe(62)
    expect(stepInKey(minor, 62, 2)).toBe(65)
    expect(stepInKey(minor, 62, -1)).toBe(60)
    expect(stepInKey(minor, 62, 7)).toBe(74)
    expect(stepInKey(minor, 62, -8)).toBe(48)
    // Bb3 to C4: the tonic's octave and the keyboard's are not the same.
    expect(stepInKey(minor, 58, 1)).toBe(60)
    // Five notes to the octave.
    expect(stepInKey(key('A minor pentatonic'), 57, 5)).toBe(69)
    expect(stepInKey(key('A minor pentatonic'), 57, 1)).toBe(60)
  })

  it('keeps its distance above the scale note under it when it is not in the scale', () => {
    const major = key('C major')
    // C#4 stands one above C4: a step up it stands one above D4, and two up one above E4.
    expect(stepInKey(major, 61, 1)).toBe(63)
    expect(stepInKey(major, 61, 2)).toBe(65)
    expect(stepInKey(major, 61, -1)).toBe(60)
    expect(stepInKey(key('D minor'), 61, 0)).toBe(61)
  })
})
