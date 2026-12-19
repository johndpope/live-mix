// The keys that recordings belong on where nobody said them: by what is heard in
// them, and by what the library has of each.

import { describe, expect, it } from 'vitest'

import { type Fact } from '../../types'
import { keysHeard, type Noted } from '../heard-keys'
import { heard, note } from './made-strokes'

const named = (value: number, from: Fact<number>['from'] = 'name'): Fact<number> => ({
  ...{ value, from, sure: 0.8 },
})
/** The keys with the names of what is on each. */
const those = (...takes: readonly Noted[]) => {
  const { keys, weak } = keysHeard(takes)
  return [keys.map(({ key, takes }) => [key, ...takes.map(({ take }) => take.name)]), weak]
}

describe('the keys that recordings are heard on', () => {
  it('are those of their notes, and two of one note are on one key', () => {
    expect(those(note(45, -20, 12), note(40, -22), note(45, -30, -20))).toEqual([
      [
        [45, '45 at -20', '45 at -30'],
        [40, '40 at -22'],
      ],
      [],
    ])
  })

  it('are in the octave that the library has them in, which is hard to hear', () => {
    expect(those({ ...note(57), known: named(45) })).toEqual([[[45, '57 at -20']], []])
  })

  it('are not far under them, where the library heard the hum of the room before', () => {
    expect(those({ ...note(78), known: named(30, 'sound') })).toEqual([
      [[78, '78 at -20']],
      ['"78 at -20" is on F#5, as it was heard, and not on F#1, as it was heard before.'],
    ])
    expect(those({ ...note(78), known: named(54, 'sound') })).toEqual([[[54, '78 at -20']], []])
    // What a file or a name says was not heard.
    expect(those({ ...note(78), known: named(30, 'file') })).toEqual([[[30, '78 at -20']], []])
  })

  it('are those that are heard where a name says another, and that is told', () => {
    expect(those({ ...note(47), known: named(45) })).toEqual([
      [[47, '47 at -20']],
      ['"47 at -20" is on B2, as it was heard, and not on A2, as its name has it.'],
    ])
    // Of many, the first three are told by their names.
    const others = [0, 1, 2, 3, 4].map((i) => ({ ...note(47 + 3 * i), known: named(45 + 3 * i) }))
    expect(those(...others.slice(0, 4))[1].slice(3)).toEqual([
      '1 more is on the key it was heard as, and not on the one it is called.',
    ])
    expect(those(...others)[1].slice(3)).toEqual([
      '2 more are on the keys they were heard as, and not on those they are called.',
    ])
  })

  const quiet = (key: number): Noted => note(key, -30, 0, 0.3)

  it('are as far from the names as those are that can be heard, where makers count octaves another way', () => {
    const { keys, right, weak } = keysHeard([
      { ...note(57), known: named(57), called: 45 },
      { ...note(60), known: named(60), called: 48 },
      { ...quiet(40), known: named(40), called: 40 },
      // The library takes this one for something else than a note.
      { ...quiet(43), called: 43 },
    ])
    expect(keys.map(({ key }) => key)).toEqual([57, 60, 52, 55])
    expect(weak).toEqual([])
    expect(right).toEqual([
      'By what is heard, the names count octaves another way, so each recording is on the key an octave over the one in its name.',
    ])
  })

  it('are told as those that are so far from their names only where they are', () => {
    const two = [
      { ...note(57), known: named(57), called: 45 },
      { ...note(60), known: named(60), called: 48 },
    ]
    const right = (...more: readonly Noted[]) => keysHeard([...two, ...more]).right[0]
    // One is heard a half step beside its name, one has no note in its name, and one is not laid.
    const beside = { ...note(63), known: named(64), called: 52 }
    expect(right(beside)).toContain(
      'so 2 of its 3 recordings are on the key an octave over the one in their names.',
    )
    expect(right(note(67))).toContain('so 2 of its 3 recordings are on the key')
    expect(right(quiet(40))).toContain('so each recording is on the key')
    // What a person said of each stands, whatever its name counts.
    const people = two.map((one, i) => ({ ...one, known: named(45 + 3 * i, 'person') }))
    expect(keysHeard(people)).toMatchObject({ keys: [{ key: 45 }, { key: 48 }], right: [] })
    const one = keysHeard([...people, { ...quiet(52), called: 40 }])
    expect(one.right[0]).toContain(
      'so 1 of its 3 recordings is on the key an octave over the one in its name.',
    )
  })

  it('are those in the names where most that can be heard bear them out', () => {
    const { keys, right } = keysHeard([
      { ...note(45), known: named(45), called: 45 },
      { ...note(48), known: named(48), called: 48 },
      // This one was heard an octave up, and not clearly.
      { ...quiet(52), known: named(52), called: 40 },
    ])
    expect([keys.map(({ key }) => key), right]).toEqual([[45, 48, 40], []])
    // One alone can be heard wrong, and tells nothing of the others.
    const one = keysHeard([
      { ...note(57), known: named(57), called: 45 },
      { ...quiet(40), known: named(40), called: 40 },
    ])
    expect([one.keys.map(({ key }) => key), one.right]).toEqual([[57, 40], []])
  })

  it('are not those of a file whose name says another, as a program can have left one in all of a set', () => {
    const filed = (value: number, sure: number): Fact<number> => ({ value, from: 'file', sure })
    const contradicted = { ...quiet(36), known: filed(65, 0.45), called: 24 }
    const { keys, right, weak } = keysHeard([
      { ...note(57), known: named(57), called: 45 },
      { ...note(60), known: named(60), called: 48 },
      contradicted,
      // This file has the note of its name, which counts octaves as the others do.
      { ...quiet(41), known: filed(29, 0.95), called: 29 },
      // This one has the C that is in a file where nobody chose a note, and its name has one too.
      { ...quiet(48), known: filed(60, 0.9), called: 36 },
    ])
    expect(keys.map(({ key }) => key)).toEqual([57, 60, 36, 41, 48])
    expect(right).toHaveLength(1)
    expect(weak).toEqual([])
    // Where nobody can tell in which octave its name is, it is on neither.
    expect(those(contradicted)).toEqual([
      [],
      [expect.stringMatching(/^No sure note was heard in "36 at -30", so it is left out/)],
    ])
    // Nothing speaks against this one.
    expect(those({ ...quiet(45), known: filed(45, 0.9) })).toEqual([[[45, '45 at -30']], []])
  })

  it('are those that somebody said, whatever is heard', () => {
    expect(those({ ...note(47), known: named(45, 'person') })).toEqual([[[45, '47 at -20']], []])
  })

  it('are not those that were heard before by an ear that was not sure either', () => {
    const before = (sure: number): Fact<number> => ({ value: 57, from: 'sound', sure })
    expect(those({ ...quiet(45), known: before(0.7) })).toEqual([[[57, '45 at -30']], []])
    expect(those({ ...quiet(45), known: before(0.4) })).toEqual([
      [],
      [expect.stringMatching(/^No sure note was heard in "45 at -30", so it is left out/)],
    ])
  })

  it('are those of a name where nobody can hear them, and one that has neither is left out', () => {
    const [a, b] = [note(45, -20, 0, 0.3), heard('hiss', {})]
    expect(those({ ...a, known: named(45) }, b)).toEqual([
      [[45, '45 at -20']],
      [
        'No sure note was heard in "hiss", so it is left out. "notes" with its key takes it in: {"<its key>":"hiss"}.',
      ],
    ])
  })

  it('are told as what they may be where nobody can be sure of them, for whoever takes them in', () => {
    const { weak } = keysHeard([quiet(76), quiet(76), heard('hiss', {}), quiet(50)])
    expect(weak).toEqual([
      'No sure note was heard in "76 at -30", "76 at -30", "hiss" and "50 at -30", so they are left out. "76 at -30" may be E5 and "76 at -30" may be E5, in that octave or another. "notes" with their keys takes them in: {"E5":["76 at -30","76 at -30"],"<its key>":"hiss"}.',
    ])
    // The key of nothing is told to nobody.
    expect(those(note(45, -20, 0, 0.2))[1]).toEqual([
      expect.stringMatching(/so it is left out\. "notes" with its key takes it in/),
    ])
  })

  it('are told with the part of a recording that they are, as a call has it', () => {
    const { take, ...measured } = quiet(65)
    const part = { ...take, name: 'Take at 2 s', from: 2 * 44_100, to: 3.5 * 44_100 }
    expect(keysHeard([{ take: part, ...measured }]).weak[0]).toContain(
      '"Take at 2 s" may be F4, in that octave or another. "notes" with its key takes it in: {"F4":{"sound":"Take","from":2,"to":3.5}}.',
    )
  })
})
