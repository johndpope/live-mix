// Which word of a request names the thing, and what is only said of what stands beside it.

import { describe, expect, it } from 'vitest'
import { readWords } from '../names'
import { thingOf } from '../search-thing'

const read = (text: string) => thingOf(text, readWords(text))
const familyOf = (text: string): string | undefined => read(text).families.at(0)?.family

describe('the thing that is asked for', () => {
  it.each([
    ['snare with a short room', 'snare'],
    ['bassline for deep house', 'bass'],
    ['clap for a house track', 'clap'],
    ['piano like rain', 'piano'],
    ['kick without a click', 'kick'],
    ['cowbell of a drum machine', 'percussion'],
    ['rain on a window', 'ambience'],
  ])('is what stands before the first word that joins it to another: "%s"', (text, family) => {
    expect(familyOf(text)).toBe(family)
  })

  it.each([
    ['vinyl chords', 'stab'],
    ['vinyl chords with a filter', 'stab'],
    ['the sound of rain', 'ambience'],
  ])('is the chords of a record, and what a sound is of: "%s"', (text, family) => {
    expect(familyOf(text)).toBe(family)
  })

  it('is what a stab is played on, whichever of the two comes first', () => {
    expect(familyOf('organ stab')).toBe('organ')
    expect(familyOf('a stab from an organ')).toBe('organ')
  })

  it('is the last of the words that no family is known for', () => {
    expect(read('copper lantern').word).toBe('lantern')
    // What it does and what it is like name nothing.
    expect(read('lantern glowing warm').word).toBe('lantern')
    // Where a family is known, that is the thing.
    expect(read('copper snare').word).toBeUndefined()
  })

  it('has what is said of another thing apart: a snare with a short room is no short snare', () => {
    expect([...read('snare with a short room').beside]).toEqual(['short'])
    expect([...read('short snare').beside]).toEqual([])
  })
})
