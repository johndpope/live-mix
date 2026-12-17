// What a piece lets go on for as long as it is wanted, though nobody made a loop
// of it: rain does, and a finished piece of music does not.

import { describe, expect, it } from 'vitest'

import { loopOf } from '../loop'
import { type HeardSound, type SoundFamily } from '../types'
import { type Making, madeSound } from './made-sounds'

/** Some twenty hits that keep no time, which is all that is heard of rain, and of much music. */
const HEARD: Partial<HeardSound> = {
  family: { value: 'texture', sure: 0.3 },
  onsetsSec: Array.from({ length: 20 }, (_, i) => 1.4 * i),
  loop: { value: false, sure: 0.9 },
}
const ROUND: Partial<HeardSound> = { loop: { value: true, sure: 0.8 } }
const IN_KEY: Partial<HeardSound> = { key: { value: { root: 2, mode: 'minor' }, sure: 0.5 } }

const goesOn = (path: string, making: Making = {}): boolean =>
  loopOf(madeSound(path, { seconds: 30, ...making, heard: { ...HEARD, ...making.heard } })) ===
  'bed'

describe('a sound that is called a place', () => {
  it('goes on, also where it was heard to end', () => {
    expect(goesOn('Copper Rain 3.wav')).toBe(true)
    expect(goesOn('Textures/Slow Glass.wav')).toBe(true)
    expect(goesOn('Slow Glass.wav', { corrections: [{ by: 'model', family: 'ambience' }] })).toBe(
      true,
    )
  })

  it('is played once where somebody said so', () => {
    for (const by of ['person', 'model'] as const) {
      expect(goesOn('Copper Rain 3.wav', { corrections: [{ by, loop: false }] })).toBe(false)
    }
  })

  it('ends where it was heard to and has a key or a note, since only a title names music for rain', () => {
    const heard = IN_KEY
    expect(goesOn('Copper Rain 3.wav', { heard })).toBe(false)
    expect(goesOn('Copper Rain 3.wav', { heard: { pitch: { value: 62, sure: 0.8 } } })).toBe(false)
    // One that goes round has a drone in it, a texture is often made of notes, and a person knows.
    expect(goesOn('Copper Rain 3.wav', { heard: { ...heard, ...ROUND } })).toBe(true)
    expect(goesOn('Textures/Slow Glass.wav', { heard })).toBe(true)
    const corrections = [{ by: 'person', family: 'ambience' as SoundFamily }] as const
    expect(goesOn('Copper Rain 3.wav', { heard, corrections })).toBe(true)
  })
})

describe('a sound that nothing but its figures calls a place', () => {
  it('goes on where it was heard to go round', () => {
    expect(goesOn('Recording 7.wav', { heard: ROUND })).toBe(true)
  })

  it('ends where it was heard to, as a finished piece of music does', () => {
    expect(goesOn('Slow Glass.wav')).toBe(false)
    expect(goesOn('Slow Glass.wav', { seconds: 150 })).toBe(false)
    // For so long nothing goes round unless somebody wrote that.
    expect(goesOn('Slow Glass.wav', { seconds: 150, heard: ROUND })).toBe(false)
  })
})
