// The numbers of the old machines of drums in a path: with the letters before them they
// mean drums, and the letters of the drums count there. By itself the best-known number is
// a bass, but where a folder says that it holds what the machine plays.

import { describe, expect, it } from 'vitest'

import { readName } from '../names'
import { searchLibrary } from '../search'
import { type SoundFamily } from '../types'
import { madeSound } from './made-sounds'

const once = (path: string): SoundFamily | null => readName(path).once.family?.value ?? null
const round = (path: string): SoundFamily | null => readName(path).round.family?.value ?? null
const tags = (path: string): readonly string[] => readName(path).tags

describe('the number of a machine with its letters before it', () => {
  it.each([
    ['TR-808 Kit/MA01.wav', 'shaker', 'maraca'],
    ['Copper/TR808/MA01.wav', 'shaker', 'maraca'],
    ['Copper/TR 808/LC50.wav', 'percussion', 'conga'],
    ['Copper/tr_808/CL.wav', 'percussion', 'claves'],
    ['Copper/TR-909/CH 2.wav', 'hat', 'closed'],
    // And by itself, where a folder is of its hits or of its kit.
    ['Tape 808 One Shots/LC50.wav', 'percussion', 'conga'],
    ['Tape 808 One Shots/MA01.wav', 'shaker', 'maraca'],
    ['Copper/808 Kit/HC 2.wav', 'percussion', 'conga'],
  ])('has the letters of its drums read in %s', (path, drum, tag) => {
    expect(once(path)).toBe(drum)
    expect(tags(path)).toContain(tag)
  })

  it.each(['TR808', 'TR-808', 'tr 808', 'TR909'])('is drums in the name of a loop: %s', (its) => {
    expect(round(`Copper/ZR_${its}_Loop_120_Basic.wav`)).toBe('beat')
    expect(tags(`Copper/ZR_${its}_Loop_120_Basic.wav`)).toContain(its.slice(-3))
  })

  it('finds such a loop by "drum machine loop"', () => {
    const sounds = ['Copper/ZR_TR808_Loop_120_Basic', 'Copper/ZR_Bass_Loop_120_Basic'].map(
      (name, number) =>
        madeSound(`${name}.wav`, {
          number,
          seconds: 8,
          heard: { loop: { value: true, sure: 0.9 } },
        }),
    )
    const library = {
      ...{ sounds: () => sounds, instruments: () => [] },
      get: (id: string) => sounds.find((one) => one.id === id),
    }
    const [first, ...rest] = searchLibrary(library, { text: 'drum machine loop' }).hits
    expect(first.entry.name).toBe('ZR_TR808_Loop_120_Basic')
    expect(first.meets).toBeGreaterThan(0.8)
    expect(rest.every(({ meets }) => meets < 0.5)).toBe(true)
  })

  it.each([
    ['Copper/808 Long C.wav', 'bass'],
    ['Copper/808s/xy 3.wav', 'bass'],
    ['Copper/808 Kit/808 Long C.wav', 'bass'],
    ['Copper/TR808 Bass C.wav', 'bass'],
    ['Copper/TR-808/Sub C.wav', 'bass'],
    // Letters that are none of a drum where nothing but basses lies there.
    ['Copper/808 Basses/LC50.wav', 'bass'],
  ])('leaves a bass that is called after the number: %s', (path, says) => {
    expect(once(path)).toBe(says)
  })
})
