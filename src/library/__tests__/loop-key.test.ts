// What a piece is told of the key of a loop: which it is in, that it has none, as
// drums have, or that nobody knows it.

import { describe, expect, it } from 'vitest'

import { planFit } from '../fit'
import { loopOf } from '../loop'
import { type HeardSound, type SoundKey } from '../types'
import { type Making, madeSound } from './made-sounds'

const A_MINOR: SoundKey = { root: 9, mode: 'minor' }
const E_MINOR: SoundKey = { root: 4, mode: 'minor' }

/** Eight beats that were heard as those of drums. */
const BEAT: Partial<HeardSound> = {
  family: { value: 'beat', sure: 0.9 },
  onsetsSec: Array.from({ length: 16 }, (_, i) => i / 4),
  tempo: { value: { bpm: 120, beats: 8 }, sure: 0.8 },
  loop: { value: true, sure: 0.9 },
}
const TUNED = { ...BEAT, key: { value: A_MINOR, sure: 0.7 } }
const STRINGS = { value: 'strings', sure: 0.7 } as const

function keyIn(path: string, making: Making): SoundKey | null | undefined {
  const loop = loopOf(madeSound(path, { seconds: 4, ...making }))
  if (loop === undefined || loop === 'bed') throw new Error('It is no loop.')
  const plan = planFit(loop, { bpm: 120, key: E_MINOR })
  const said = 'said' in plan ? plan.said : plan.refused
  expect(said.includes('its key is not known for sure, so its pitch is left')).toBe(
    loop.key === undefined,
  )
  return loop.key
}

describe('the key of a loop that is heard as a beat', () => {
  it('is none where it is one by all that is known', () => {
    expect(keyIn('xy 07.wav', { heard: BEAT })).toBeNull()
    expect(keyIn('Drums/xy 07.wav', { heard: TUNED })).toBeNull()
    const corrections = [{ by: 'person', family: 'beat' }] as const
    expect(keyIn('xy 07.wav', { heard: TUNED, corrections })).toBeNull()
  })

  it('is the one that was heard in it where that is clear, for nine of ten of those are no drums', () => {
    expect(keyIn('xy 07.wav', { heard: TUNED })).toEqual(A_MINOR)
  })

  it('is not known where only a note was heard in it, or a key with more doubt than that', () => {
    const pitch = { value: 40, sure: 0.6 }
    expect(keyIn('xy 07.wav', { heard: { ...BEAT, pitch } })).toBeUndefined()
    const key = { value: A_MINOR, sure: 0.5 }
    expect(keyIn('xy 07.wav', { heard: { ...BEAT, key } })).toBeUndefined()
  })

  it('is not known where it was hardly heard as one', () => {
    const family = { value: 'beat', sure: 0.4 } as const
    expect(keyIn('xy 07.wav', { heard: { ...BEAT, family } })).toBeUndefined()
  })

  it('is the one it is in where its name says that it is something else', () => {
    expect(keyIn('Bass Loop Am.wav', { heard: TUNED })).toEqual(A_MINOR)
  })
})

describe('a loop that is known by the root of its key alone', () => {
  const loopIn = (path: string, heard: Partial<HeardSound> = {}) =>
    loopOf(madeSound(path, { seconds: 4, heard: { ...BEAT, family: STRINGS, ...heard } }))

  it('has that root, and no key', () => {
    const loop = loopIn('Cello Loop C.wav')
    expect(loop).toMatchObject({ keyRoot: 0 })
    expect(loop).not.toHaveProperty('key')
  })

  it('has none where its key is known, where it is drums, and where nothing says it', () => {
    const noteShares = [1, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0].map((share) => share / 3)
    expect(loopIn('Cello Loop C.wav', { noteShares })).toMatchObject({
      key: { root: 0, mode: 'minor' },
    })
    for (const path of ['Cello Loop Cm.wav', 'Drum Loop C.wav', 'Cello Loop.wav']) {
      expect(loopIn(path)).not.toHaveProperty('keyRoot')
    }
  })
})
