// How hard the notes of a whole piece are struck once a hand plays it: what its
// player says of each note is all there is, and what the section asks for comes on
// top of that without running into the ceiling.

import { describe, expect, it } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type PlayedPart } from '../piece/perform'
import { bowed, played, STRICT } from './piece-support'

/** How hard each note of one part is struck, in units of which a full strike has 127. */
async function unitsOf(document: JsonObject, sound = 'felt-piano'): Promise<number[]> {
  const parts = { keys: { sound, role: 'chords' } }
  const { keys } = await played({ parts, ...document }, bowed('struck'))
  return keys.notes.map(({ gain }) => 127 * gain)
}

const FLAT = 'C4:1 C4:1 C4:1 C4:1 | C4:1 C4:1 C4:1 C4:1 | C4:1 C4:1 C4:1 C4:1 | C4:4'
/** Nothing strays, and the phrases go as far as they usually do. */
const PHRASED = { ...STRICT, shape: 0.5 }
const inOne = (keys: string, bars: number, more: JsonObject = {}): JsonObject => ({
  sections: { A: { bars, play: { keys }, ...more } },
})
const steps = (all: readonly number[]): number[] => all.slice(1).map((each, n) => each - all[n])

describe('a part that a hand performs', () => {
  it('leans on no first beat of a bar', async () => {
    const written = await unitsOf({ ...inOne(FLAT, 4), feel: PHRASED })
    const performed = await unitsOf({ ...inOne(FLAT, 4), feel: PHRASED, performing: true })
    // As it is written each bar begins with an accent, over the phrase that comes and goes.
    expect(steps(written)[3]).toBeGreaterThan(8)
    expect(Math.max(...steps(performed).map(Math.abs))).toBeLessThan(4)
    // It goes up to somewhere and comes home from there, once.
    const turns = steps(performed).filter((step, n, all) => n > 0 && step * all[n - 1] < 0)
    expect(turns).toHaveLength(1)
  })

  it('has its phrases once, in what its hand does', async () => {
    const rangeAt = async (shape: number): Promise<number> => {
      const all = await unitsOf({
        ...{ ...inOne(FLAT, 4), feel: { ...STRICT, shape } },
        performing: true,
      })
      return Math.max(...all) - Math.min(...all)
    }
    expect(await rangeAt(0)).toBeLessThan(0.01)
    const [half, whole] = [await rangeAt(0.5), await rangeAt(1)]
    expect(half).toBeGreaterThan(8)
    expect(half).toBeLessThan(17)
    expect(whole).toBeGreaterThan(1.7 * half)
    expect(whole).toBeLessThan(33)
  })

  it('has half of its phrases in its hand and half as they are written where a hand plays half of it', async () => {
    const feel = { ...STRICT, shape: 1 }
    const at = (amount: number): Promise<number[]> =>
      unitsOf({ ...inOne(FLAT, 4), feel, performing: { amount } })
    const [none, half, all] = [await at(0), await at(0.5), await at(1)]
    expect(none).toEqual(await unitsOf({ ...inOne(FLAT, 4), feel }))
    const [first, second, third] = [none, half, all].map((units) => steps(units)[3])
    expect(second).toBeLessThan(first)
    expect(second).toBeGreaterThan(third)
  })

  it('stands over its chords as far in a loud section as in a plain one', async () => {
    const chords = '[C4 E4 G4 C5]:2 [C4 F4 A4 C5]:2 | [B3 D4 G4 D5]:2 [C4 E4 G4 E5]:2'
    const over = async (more: JsonObject): Promise<number[]> => {
      const all = await unitsOf({
        ...{ ...inOne(chords, 2, more), feel: STRICT },
        performing: true,
      })
      const inFours = [0, 4, 8, 12].map((from) => all.slice(from, from + 4))
      expect(Math.max(...all)).toBeLessThan(127)
      return inFours.map((its) => Math.max(...its) - [...its].sort((a, b) => a - b)[2])
    }
    const plain = await over({})
    const loud = await over({ moves: { 'keys.dynamics': 'ff' } })
    expect(Math.min(...plain)).toBeGreaterThan(12)
    // As far as there is room for it: nothing is struck full, and nothing is as hard as the line.
    expect(Math.min(...loud)).toBeGreaterThan(6)
    // As it is written all of them are struck full there.
    const written = await unitsOf({
      ...inOne(chords, 2, { moves: { 'keys.dynamics': 'fff' } }),
      feel: STRICT,
    })
    expect(Math.min(...written)).toBeCloseTo(127, 9)
  })

  it('is struck softer where its section says so, note for note', async () => {
    const tune = 'C4:1 E4:1 G4:1 E4:1 | D4:1 F4:1 D4:2'
    const at = (mark: string): Promise<number[]> =>
      unitsOf({
        ...{ ...inOne(tune, 2, { moves: { 'keys.dynamics': mark } }), feel: STRICT },
        performing: true,
      })
    const [soft, plain] = [await at('p'), await at('mf')]
    soft.forEach((units, n) => expect(units / plain[n]).toBeCloseTo(49 / 80, 1))
  })

  it('has its phrases in its breath where it grows while a note is held', async () => {
    const parts = { keys: { sound: 'my-bow', role: 'lead' } }
    const document = { parts, ...inOne(FLAT, 4), feel: { ...STRICT, shape: 1 } }
    const { keys: written } = await played(document, bowed('struck'))
    const { keys } = await played({ ...document, performing: true }, bowed('struck'))
    // The last note is another matter: how long it is held is its player's.
    const until = Math.min(keys.notes[12].atSec, written.notes[12].atSec)
    const grown = ({ swell = [] }: PlayedPart): number[] =>
      swell.filter(({ timeSec }) => timeSec < until).map(({ value }) => value)
    expect(grown(keys).length).toBeGreaterThan(20)
    expect(grown(keys)).toEqual(grown(written))
  })
})

describe('the line of chords that go over into each other', () => {
  /**
   * What is struck of four chords, a bar each: the notes of each from the lowest to
   * the highest, with how far the hardest of them stands over all the others, and
   * which one of them is struck first.
   */
  async function chordsOf(
    chords: string,
    part: JsonObject,
  ): Promise<{ notes: number[]; hardest: number; over: number; first: number }[]> {
    const { a } = await played({
      ...{ feel: STRICT, performing: true, key: 'C major', parts: { a: part } },
      sections: { A: { bars: 4, chords, play: { a: { follow: 'chords', voices: 4 } } } },
    })
    return [0, 4, 8, 12].map((bar) => {
      const its = a.notes.filter(({ beat }) => beat === bar)
      const [hardest, next] = [...its].sort((one, other) => other.gain - one.gain)
      const [first] = [...its].sort((one, other) => one.atSec - other.atSec)
      return {
        notes: its.map(({ note }) => note).sort((one, other) => one - other),
        ...{ hardest: hardest.note, over: 127 * (hardest.gain - next.gain), first: first.note },
      }
    })
  }

  it.each(['chamber-strings', 'choir', 'felt-piano'])(
    'is the highest note of each, also where that falls, on %s',
    async (sound) => {
      const chords = await chordsOf('C | F | G | C', { sound })
      expect(chords.map(({ hardest }) => hardest)).toEqual([72, 69, 67, 72])
      expect(chords.map(({ first }) => first)).toEqual([72, 69, 67, 72])
      for (const { over } of chords) expect(over).toBeGreaterThan(10)
    },
  )

  it.each(['chamber-strings', 'choir'])(
    'goes on in a voice that keeps its note through the next one, on %s',
    async (sound) => {
      const [first, second, ...others] = await chordsOf('Cmaj7 | G/B | Am | G', { sound })
      // The B of the first is in the second as well, and what is struck there lies under it.
      expect(second.notes).toEqual([62, 67])
      expect(second.over).toBeLessThan(2)
      for (const [n, line] of [71, 72, 71].entries()) {
        const chord = [first, ...others][n]
        expect(chord).toMatchObject({ hardest: line, first: line })
        expect(chord.over).toBeGreaterThan(9)
      }
    },
  )

  it('is the lowest note of each in a bass, also where that rises', async () => {
    const chords = await chordsOf('C | D | E | F', { sound: 'chamber-strings', role: 'bass' })
    const lowest = chords.map(({ notes: [note] }) => note)
    expect(lowest).toEqual([55, 57, 52, 53])
    expect(chords.map(({ hardest }) => hardest)).toEqual(lowest)
    expect(chords.map(({ first }) => first)).toEqual(lowest)
    for (const { over } of chords) expect(over).toBeGreaterThan(10)
  })
})
