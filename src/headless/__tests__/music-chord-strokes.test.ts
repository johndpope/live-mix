// How hard each note of a chord is struck. What stands behind the bracket is
// for all of them, and a note inside it can say so for itself.

import { describe, expect, it } from 'vitest'
import { readNotes } from '../music/notes'
import { VELOCITY } from '../music/types'

/** Notes as `[note, beat, beats, how hard]`, the last as a whole number from 1 to 127. */
const struck = (text: string, bars = 1): number[][] => {
  const { value, issues } = readNotes(text, { bars, beatsPerBar: 4 })
  expect(issues, text).toEqual([])
  return value.map(({ note, beat, beats, velocity }) => [
    ...[note, beat, beats],
    Math.round(velocity * 127),
  ])
}
const saidOf = (text: string): string[] =>
  readNotes(text, { bars: 1, beatsPerBar: 4 }).issues.map(
    ({ kind, message }) => `${kind} ${message}`,
  )
const PLAIN = Math.round(VELOCITY.plain * 127)

describe('a note in the bracket of a chord', () => {
  it('is struck as hard as it says, and one that says nothing as hard as the bracket does', () => {
    expect(struck('[D3@40 F#4@90]:4')).toEqual([
      [50, 0, 4, 40],
      [66, 0, 4, 90],
    ])
    expect(struck('[C4@p E4 G4@100]:4@60')).toEqual([
      [60, 0, 4, 49],
      [64, 0, 4, 60],
      [67, 0, 4, 100],
    ])
    expect(struck('[C4, E4@90]:4')).toEqual([
      [60, 0, 4, PLAIN],
      [64, 0, 4, 90],
    ])
  })

  it('says it for this chord alone, each time that a group plays it', () => {
    expect(struck('([C4@40 E4]:1 [C4 E4])*2')).toEqual([
      ...[0, 2].flatMap((beat) => [
        [60, beat, 1, 40],
        [64, beat, 1, PLAIN],
        [60, beat + 1, 1, PLAIN],
        [64, beat + 1, 1, PLAIN],
      ]),
    ])
  })

  it('goes on as it was struck where a tie holds it over', () => {
    expect(struck('[C4@40 E4@90]:2~ [C4@100 G4@20]:2')).toEqual([
      [60, 0, 4, 40],
      [64, 0, 2, 90],
      [67, 2, 2, 20],
    ])
  })

  it('is as it was where none of them says anything', () => {
    expect(struck('[C4 E4 G4]:2@80 [60 64]')).toEqual([
      ...[60, 64, 67].map((note) => [note, 0, 2, 80]),
      ...[60, 64].map((note) => [note, 2, 2, PLAIN]),
    ])
  })

  it('has no length and no tie of its own', () => {
    for (const text of ['[C4:2 E4:2]', '[C4@40:4 E4]:4', '[C4 E4~]:4']) {
      expect(saidOf(text), text).toEqual([
        `wrong "${text}" says how long inside the bracket, and that stands after it, as in [C4 E4]:2. A note inside can say how hard it is struck: [C4@50 E4@90]:2`,
      ])
    }
  })

  it('is told that a number by itself is a note, where others stand there by their names', () => {
    const note = (number: string, name: string): string[] => [
      `mended "${number}" was read as a note, ${name}, since a number by itself is one: how hard a note of a chord is struck stands behind its @, as in [C4@50 E4@90]:2`,
    ]
    for (const text of ['[D3,40 F#4,90]:4', '[D3 40 F#4 90]:4', '[D3@60 40]:4']) {
      expect(saidOf(text), text).toEqual(note('40', 'E2'))
    }
    expect(saidOf('[C4 E4 90]:2 [C4 E4 90]')).toEqual(note('90', 'F#6'))
    // One too low to be a note that anyone means has an answer of its own already.
    expect(saidOf('[C4 4 7]:4')).toEqual([expect.stringMatching(/^mended "4" was read as a note/)])
    for (const text of ['[60, 64, 67]:4', '[60@40 64@90]:4', '[C4@40, E4@90]:4', '[C4 64@90]:4']) {
      expect(saidOf(text), text).toEqual([])
    }
  })

  it('is told that a second number behind the bracket is a note as well, where the others have names', () => {
    const [note] = ['"90" was read as a note, F#6, since a number by itself is one']
    for (const text of ['[D3 F#4]:3@40,90:1', '[D3 F#4]:2@40,90', '[D3 F#4]@mf,90:3']) {
      expect(saidOf(text), text).toEqual([
        `mended ${note}: how hard a note of a chord is struck stands behind its @, as in [C4@50 E4@90]:2`,
      ])
    }
    // Two where a bar has room for one, and the way out beside it.
    expect(saidOf('[D3 F#4]@40,90:4')).toEqual([
      expect.stringMatching(/^wrong holds 5 beats/),
      expect.stringContaining(note),
    ])
    for (const text of [
      ...['[50 66]:3@40,90:1', '[D3 F#4]:3@40, 90:1', '[D3 F#4]:3@40 90:1', '[D3 F#4]:3@40,F#6:1'],
      ...['D3:3@40,90:1', '[D3 F#4]:3,90:1'],
    ]) {
      expect(saidOf(text), text).toEqual([])
    }
  })

  it('is told where nobody can read how hard it is', () => {
    const level =
      'has a level that is no whole number from 1 to 127 and no mark from ppp to fff, as in C4@80 or C4@mf'
    expect(saidOf('[C4@200 E4]:4')).toEqual([`wrong "C4@200" ${level}`])
    expect(saidOf('[C4@loud E4@]:4')).toEqual([`wrong "C4@loud" ${level}`, `wrong "E4@" ${level}`])
    expect(saidOf('[C4 @40 E4]:4')).toEqual([
      'wrong "@40" stands alone in "[C4 @40 E4]", and belongs right after a note, as in C4@80',
    ])
    expect(saidOf('[H4@40 E4]:4')).toEqual([
      expect.stringMatching(/^wrong "H4" is no note, .* in "\[H4@40 E4\]"$/),
    ])
    expect(saidOf('[C4@.5 E4]:4')).toEqual([
      expect.stringMatching(/^mended the level in "C4@\.5" was read as a share of full, @64/),
    ])
  })
})
