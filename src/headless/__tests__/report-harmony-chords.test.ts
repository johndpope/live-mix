// The chord that is read of what sounds, where none is written: which of two it
// is where a wrong note speaks for one of them, and who has a say in it.

import { describe, expect, it } from 'vitest'

import { Scene } from '../report/harmony-scene'
import { TONE_FRAME } from '../report/tones'
import { faultsOf, type MadeTone, partKnown, timeOf } from './harmony-support'

/** The root of the chord that is read of some notes held for a bar, each with how loud it is, and of a drum that rings beside them. */
function rootOf(
  notes: Readonly<Record<number, number>>,
  { key = '', drum }: { key?: string; drum?: number } = {},
): number {
  const time = timeOf('', { bars: 1, ...(key !== '' && { key }) })
  const held = partKnown(
    'keys',
    Object.entries(notes).map(([note, gain]) => [Number(note), 0, 4, { gain }]),
    time,
  )
  const rings = partKnown('drums', drum === undefined ? [] : [[drum, 0, 4]], time, true)
  return new Scene([held, rings], time).chordAt(20).root
}

/** The roots of the chords of four bars in F major, of which the keys play so much and the bass that. */
function rootsOf(keys: readonly MadeTone[], bass: readonly MadeTone[] = []): number[] {
  const time = timeOf('', { key: 'F major' })
  const scene = new Scene([partKnown('keys', keys, time), partKnown('bass', bass, time)], time)
  // Early in each half bar.
  return [0, 2, 4, 6, 8, 10, 12, 14].map(
    (beat) => scene.chordAt(Math.round(time.secondsAt(beat + 0.5) / TONE_FRAME)).root,
  )
}

const [D, F, F_SHARP, G, B_FLAT] = [2, 5, 6, 7, 10]

describe('a chord that is read of what sounds', () => {
  // An F and an F sharp under an A and a C: each of the two makes a chord of them.
  const both = { 42: 0.1, 53: 0.1, 57: 0.1, 60: 0.1 }

  it('is the one in the key where a note outside it speaks for another', () => {
    expect(rootOf(both, { key: 'F major' })).toBe(F)
    expect(rootOf(both, { key: 'G major' })).toBe(F_SHARP)
    // With no key the lowest tone is the root.
    expect(rootOf(both)).toBe(F_SHARP)
    // F and B flat are of two chords of which nobody plays the third note: a C, or an E flat that the key lacks.
    expect(rootOf({ 52: 0.1, 53: 0.1, 58: 0.1, 65: 0.1 }, { key: 'F major' })).toBe(F)
  })

  it('has its root in the bass, but not for a bass outside the key', () => {
    // The F is a little softer than the F sharp under it.
    expect(rootOf({ ...both, 53: 0.07 }, { key: 'F major' })).toBe(F)
    // A D under F, A and C has a chord of its own.
    expect(rootOf({ 38: 0.1, 53: 0.1, 57: 0.1, 60: 0.1 }, { key: 'F major' })).toBe(D)
  })

  it('is none of what a drum rings on', () => {
    const minor = { 38: 0.1, 53: 0.1, 57: 0.1 }
    expect(rootOf(minor, { key: 'F major' })).toBe(D)
    expect(rootOf(minor, { key: 'F major', drum: 34 })).toBe(D)
  })

  it('stays where one note comes to it, and changes where more does', () => {
    const half = (from: number, ...notes: readonly number[]): MadeTone[] =>
      notes.map((note) => [note, from, 2])
    /** The roots of the two halves of a bar. */
    const two = (first: readonly number[], then: readonly number[]): number[] =>
      rootsOf([...half(0, ...first), ...half(2, ...then)]).slice(0, 2)
    // A D minor with a B flat over it from the third beat on, which could be of another chord.
    expect(two([38, 53, 57], [38, 53, 57, 70])).toEqual([D, D])
    expect(two([38, 53, 57], [34, 53, 57, 70])).toEqual([D, B_FLAT])
    // Its seventh may come and go.
    expect(two([38, 53, 57, 60], [38, 53, 57, 70])).toEqual([D, D])
    // The bass goes to its third.
    expect(two([38, 53, 62], [41, 53, 62])).toEqual([D, D])
    // A G minor that has only the bass of it.
    expect(two([38, 53, 57], [38, 55, 58])).toEqual([D, G])
  })

  it('may be four notes three half steps apart, on the way from one chord to the next', () => {
    const time = timeOf('', { key: 'C major' })
    const keys = [
      [60, 64, 67],
      [61, 64, 67, 70],
      [62, 65, 69],
      [60, 64, 67],
    ].flatMap((notes, bar) => notes.map((note): MadeTone => [note, 4 * bar, 3.9]))
    expect(faultsOf([partKnown('keys', keys, time)], time)).toEqual([])
  })

  it('is read without a part that lies beside the key as a whole', () => {
    const keys = [
      [57, 60],
      [57, 62],
      [58, 62],
      [55, 60],
    ].flatMap((notes, bar) => notes.map((note): MadeTone => [note, 4 * bar, 3.9]))
    const bass = [41, 45, 38, 41, 34, 38, 36, 40].map((note, i): MadeTone => [note, 2 * i, 1.9])
    const alone = rootsOf(keys)
    expect(rootsOf(keys, bass)).not.toEqual(alone)
    // The same line with every note of it a half step up.
    const higher = bass.map(([note, ...at]): MadeTone => [note + 1, ...at])
    expect(rootsOf(keys, higher)).toEqual(alone)
  })
})

describe('the scale that a chord stands in', () => {
  /** Whether a drum that rings on a note is outside, where one chord is written all along and nothing but that is played. */
  const isOutside = (chord: string, key: string, note: number): boolean => {
    const time = timeOf(chord, { key })
    const chords = { F: [65, 69, 72], Am: [64, 69, 72] }
    const played = Object.entries(chords).flatMap(([name, notes]) => (name === chord ? notes : []))
    const pad = partKnown(
      'pad',
      played.map((each): MadeTone => [each, 0, 16]),
      time,
    )
    const drum = partKnown('drum', [[note, 0, 2]], time, true)
    return faultsOf([pad, drum], time).some((each) => each.startsWith('outside'))
  }

  it('is that of the key where its chords are of several, whatever a drum rings on', () => {
    // F, A and C are of C major too, which has a B.
    expect(isOutside('F', 'F major', 35)).toBe(true)
    expect(isOutside('F', 'F major', 34)).toBe(false)
    expect(isOutside('F', 'C major', 35)).toBe(false)
  })

  it('is that of the first chord where no key is written', () => {
    expect(isOutside('F', '', 35)).toBe(true)
    expect(isOutside('F', '', 34)).toBe(false)
    // A minor has an F and a B, and neither an F sharp nor a B flat.
    expect([41, 35, 42, 34].map((note) => isOutside('Am', '', note))).toEqual([
      ...[false, false],
      ...[true, true],
    ])
  })

  it('is another one where a tune has more of that', () => {
    const inF = timeOf('F', { key: 'F major' })
    const keys = partKnown('keys', [[53, 0, 16]], inF)
    const told = (...tune: readonly MadeTone[]): string[] =>
      faultsOf([keys, partKnown('tune', tune, inF)], inF)
    const slip: MadeTone = [71, 0, 2]
    expect(told(slip, [74, 2, 2], [70, 4, 4])).toEqual(['outside 71.0 at 0'])
    expect(told(slip, [74, 2, 2], [71, 4, 4])).toEqual([])
  })
})
