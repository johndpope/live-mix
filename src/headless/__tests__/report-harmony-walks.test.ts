// A bass that walks under chords that are held. By step it passes tones that
// neither the chord nor the scale has, and a part that follows the chords walks
// through such tones by itself: nobody is told of those. Of a recording that
// has such tones somebody is. And which part is a bass at all.

import { describe, expect, it } from 'vitest'

import { Scene } from '../report/harmony-scene'
import {
  changed,
  codes,
  faultsOf,
  lineFrom,
  type MadeTone,
  partHeard,
  partKnown,
  partWritten,
  section,
  timeOf,
  toldOf,
} from './harmony-support'

describe('a tone that neither the chord nor the scale has', () => {
  const inC = timeOf('C F C F', { key: 'C major' })
  const keys = [
    ...[60, 64, 67].map((note): MadeTone => [note, 0, 3.9, { gain: 0.05 }]),
    ...[60, 65, 69].map((note): MadeTone => [note, 4, 3.9, { gain: 0.05 }]),
  ]
  type Line = readonly Parameters<typeof lineFrom>[1][]
  /** What is told of a bass under a chord of C and one of F, each held for a bar. */
  const told = (...bass: Line): string[] =>
    faultsOf([partKnown('keys', keys, inC), partWritten('bass', lineFrom(0, ...bass), inC)], inC)
  // A D flat under the C of the keys, a major seventh and an octave apart.
  const rub = 'clash 60.0 37.0'
  const alone = 'outside 37.0'

  it('is passed by a bass that comes to it by a step and leaves it by one', () => {
    expect(told([36, 1], [35, 1], [37, 1], [35, 1], [41, 4])).toEqual([])
    expect(told([40, 1], [38, 1], [37, 1], [35, 1], [41, 4])).toEqual([])
    // It goes around the C from both sides before it comes back to that.
    expect(told([36, 1], [37, 1], [35, 1], [36, 1], [41, 4])).toEqual([])
  })

  it('is told where the bass leaps to it or away from it, or stays on it', () => {
    for (const line of [
      [
        [36, 1],
        [43, 1],
        [37, 1],
        [35, 1],
        [41, 4],
      ],
      [
        [36, 1],
        [35, 1],
        [37, 1],
        [43, 1],
        [41, 4],
      ],
    ] satisfies Line[]) {
      expect(told(...line)).toEqual([`${rub} at 2`, `${alone} at 2`])
    }
    expect(told([36, 1], [35, 1], [37, 1.5], [35, 0.5], [41, 4])).toContain(`${alone} at 2`)
  })

  it('may be leapt to where the next chord comes right after it', () => {
    expect(told([36, 2], [43, 1], [43, 1], [41, 4])).toEqual([])
    expect(told([36, 2], [43, 1], [39, 1], [41, 4])).toEqual([])
    expect(told([36, 1], [43, 1], [39, 1], [41, 1], [41, 4])).toContain('outside 39.0 at 2')
  })

  it('is told where another bass stays right beside it, though it is passed by steps', () => {
    // An F sharp over the G of a sub, in a key that has both.
    const inD = timeOf('G7 G7', { bars: 2, key: 'D major' })
    const line = lineFrom(0, [43, 1], [42, 1], [40, 1], [42, 1], [43, 4])
    const over = (sub: readonly MadeTone[]): string[] =>
      faultsOf([partWritten('sub', sub, inD), partWritten('bass', line, inD)], inD)
    expect(over([[31, 0, 8]])).toContain('clash 31.0 42.0 at 1')
    expect(over([[31, 4, 4]])).toEqual([])
  })

  it('is told of a recording, for which nobody chose it', () => {
    const line = lineFrom(0, [36, 1], [35, 1], [37, 1], [35, 1], [41, 4])
    const recorded = [partKnown('keys', keys, inC), partKnown('bass', line, inC)]
    expect(faultsOf(recorded, inC)).toEqual([`${rub} at 2`, `${alone} at 2`])
  })

  it('has its overtones with it', () => {
    // The third partial of the D flat is an A flat, a half step under the A that a voice holds.
    const voice = partHeard('voice', [[57, 0, 8, { gain: 0.05 }]])
    const rich = { partials: [1, 2, 3] }
    const bass = (before: number): ReturnType<typeof partHeard> =>
      partHeard('bass', [
        [36, 0, 1],
        [before, 1, 1],
        [37, 2, 1.1, rich],
        [35, 3.1, 0.9],
        [41, 4, 4],
      ])
    const over = 'clash 37.0 57.0 at 2 overtone of a low tone'
    expect(faultsOf([bass(43), voice], inC)).toContain(over)
    expect(faultsOf([bass(35), voice], inC)).toEqual([])
  })
})

describe('a part that walks by itself', () => {
  const keys = { follow: 'chords', range: ['E3', 'C5'] }
  const bass = { follow: 'bass', line: 'walk' }

  it.each([
    ['F major', 'Fmaj7 | Dm7 | Gm9 | C13'],
    ['Bb major', 'Ebmaj9 | Edim7 | Bb/F | F13b9'],
    ['A minor', 'Am7 D7 | Bm7b5 | E7b9 | Am6'],
  ])('is told of nowhere in %s, however often it comes', async (key, chords) => {
    // It goes another way each time.
    const document = {
      ...section(chords, { keys, bass }, { key }),
      form: Array(12).fill('A').join(' '),
    }
    expect((await toldOf(document)).problems).toEqual([])
  })

  it('is given another range where it rubs with a second bass, and no fewer notes', async () => {
    // It leads on to the G that the other one stays on.
    const chords = 'Gmaj7 | Em7 | Am7 | D7'
    const parts = { sub: { sound: 'sub-bass' }, bass: { sound: 'string-bass' } }
    const play = { sub: 'G1:4 | E1:4 | A1:4 | D2:4', bass }
    const document = { ...section(chords, play, { key: 'G major' }), parts }
    const told = await toldOf(document)
    expect(codes(told)).toEqual(['clash bass'])
    const [problem] = told.problems
    expect(problem.how).toMatch(/^It follows the chords: let it play from \S+ to \S+, /)
    expect((await toldOf(changed(told, problem))).problems).toEqual([])
  })

  it('has its notes written out where one of them rubs that does not lie too low', async () => {
    // A B over the C of a sub, two octaves apart but for a half step, which C7 has not and the bass only leaps to.
    const play = { sub: 'C1:4 | F1:4', bass }
    const parts = { sub: { sound: 'sub-bass' }, bass: { sound: 'string-bass' } }
    const document = { ...section('C7 | F7', play, { key: 'F major' }), parts }
    const line = lineFrom(0, [48, 1], [43, 1], [47, 1], [43, 1], [41, 4])
    const { problems } = await toldOf(document, { bass: line })
    expect(problems).toMatchObject([
      { code: 'clash', how: 'It follows the chords: write out its notes there' },
    ])
    expect(problems[0].try).toBeUndefined()
  })
})

describe('a bass', () => {
  /** Whether a part of some notes, a beat each, is one beside others. */
  const isBass = (notes: readonly number[], ...others: readonly (readonly number[])[]): boolean => {
    const time = timeOf('')
    const lines = [notes, ...others].map((line, i) =>
      partKnown(
        `part ${i}`,
        line.map((note, beat): MadeTone => [note, beat, 1]),
        time,
      ),
    )
    const [first] = new Scene(lines, time).tones
    return first.isBass
  }
  const TENOR = [53, 55, 57, 48, 50, 52, 53, 48]

  it('is a part that lies low, or the lowest line', () => {
    expect(isBass([41, 45, 48, 43], [60, 62, 64, 65])).toBe(true)
    expect(isBass(TENOR, [60, 62, 64, 65])).toBe(true)
    expect(isBass([45, 48, 43, 41], [33, 36, 31, 29])).toBe(true)
  })

  it('is no line over another one, and none that lies as high as a tune', () => {
    expect(isBass(TENOR, [41, 45, 48, 43])).toBe(false)
    expect(isBass(TENOR.map((note) => note + 5))).toBe(false)
  })

  it('is no part that plays chords, but where they are low', () => {
    const chords = (...notes: readonly number[]): boolean => {
      const time = timeOf('')
      const held = [0, 4, 8].flatMap((beat) => notes.map((note): MadeTone => [note, beat, 4]))
      const [first] = new Scene([partKnown('keys', held, time)], time).tones
      return first.isBass
    }
    expect(chords(48, 52, 55, 59)).toBe(false)
    expect(chords(36, 40, 43, 48)).toBe(true)
  })
})
