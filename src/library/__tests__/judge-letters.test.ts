import { describe, expect, it } from 'vitest'
import { type HeardSound, type SoundKey } from '../types'
import { madeSound } from './made-sounds'

/** How long `beats` last at a tempo. */
const secondsOf = (beats: number, bpm: number): number => (beats * 60) / bpm

const round = { loop: { value: true, sure: 0.8 } }
const heardIn = (root: number, mode: SoundKey['mode']) => ({
  key: { value: { root, mode }, sure: 0.6 },
})

describe('a letter beside the tempo of a folder', () => {
  const inKit = (path: string, heard: Partial<HeardSound> = {}) =>
    madeSound(path, { seconds: secondsOf(16, 124), heard: { ...round, ...heard } })

  it('is the key of the kit in it, with the mode that was heard', () => {
    expect(inKit('Copper Kits/Lantern_B_124/Vox.wav').key).toMatchObject({
      value: { root: 11, mode: 'major' },
      from: 'name',
    })
    const minor = inKit('Copper Kits/KIT_7_124BPM_F/Slow Guitar.wav', heardIn(8, 'major'))
    expect(minor.key?.value).toEqual({ root: 5, mode: 'minor' })
    // Its own letter says the same, which makes it surer.
    const twice = inKit('Copper Kits/Lantern_B_124/Vox_124_B.wav').key?.sure ?? 0
    expect(twice).toBeGreaterThan(inKit('Copper Kits/Lantern/Vox_124_B.wav').key?.sure ?? 1)
  })

  it('gives way to a key of its own, and is none of drums', () => {
    const own = inKit('Copper Kits/Lantern_B_124/Vox Am.wav').key
    expect(own?.value).toEqual({ root: 9, mode: 'minor' })
    expect(own?.sure).toBe(inKit('Copper Kits/Lantern_124/Vox Am.wav').key?.sure)
    // Its own letter comes first too.
    expect(inKit('Copper Kits/Lantern_B_124/Vox_124_A.wav').key?.value.root).toBe(9)
    expect(inKit('Copper Kits/Lantern_B_124/Shaker.wav').key).toBeNull()
  })

  it('is no note of what is struck once in it', () => {
    const { note, key } = madeSound('Copper Kits/Lantern_B_124/Bass Shot 2.wav', {
      seconds: 0.9,
      heard: { pitch: { value: 33, sure: 0.8 } },
    })
    expect(note).toMatchObject({ value: 33, from: 'sound' })
    expect(key).toBeNull()
  })

  it('says nothing where no tempo is by it, or where it tells one kit from another', () => {
    for (const folder of ['Lantern B', 'Kit B 124', 'Side_B_124', 'Lantern B Takes 124']) {
      expect(inKit(`Copper Kits/${folder}/Vox.wav`).key).toBeNull()
    }
  })
})

describe('a letter beside the tempo of a name, in a folder that has a key in full', () => {
  const keyIn = (path: string, heard: Partial<HeardSound> = {}) =>
    madeSound(path, { seconds: secondsOf(16, 124), heard: { ...round, ...heard } }).key?.value

  it('is the key where it is another, with the mode that was heard', () => {
    const path = 'Copper Loops Am/Slow Guitar_124_G.wav'
    expect(keyIn(path)).toEqual({ root: 7, mode: 'major' })
    expect(keyIn(path, heardIn(10, 'major'))).toEqual({ root: 7, mode: 'minor' })
    // The word is no key at all in the title of a pack.
    expect(keyIn('Up Am Late/Bass/xy_Eb_124_Bass_Cedar.wav')).toMatchObject({ root: 3 })
  })

  it('has the mode of the folder where it is the same, and else tells two files apart', () => {
    expect(keyIn('Copper Loops Gm/Slow Guitar_124_G.wav')).toEqual({ root: 7, mode: 'minor' })
    expect(keyIn('Copper Loops Am/Slow Guitar 3 G.wav')).toEqual({ root: 9, mode: 'minor' })
    // Its own key stands whatever letter is in the name as well.
    expect(keyIn('Copper Loops Am/Slow Guitar_124_G_Dm.wav')).toEqual({ root: 2, mode: 'minor' })
  })
})

describe('a letter with a sign in a name that does not say what plays', () => {
  const heard = { ...round, family: { value: 'beat', sure: 0.9 }, onsetsSec: [0, 1, 2, 3] } as const
  const said = (name: string) =>
    madeSound(`Copper Pack/${name}.wav`, { seconds: secondsOf(32, 96), heard })

  it('is the key of something that plays notes, though a beat was heard', () => {
    expect(said('xy_96_F#_Lantern_3')).toMatchObject({
      family: { value: 'unknown' },
      key: { value: { root: 6 } },
    })
  })

  it('is no more than a letter by drums, and a bare one tells two loops apart', () => {
    expect(said('xy_96_F#_Lantern_Drums')).toMatchObject({ family: { value: 'beat' }, key: null })
    expect(said('xy_Lantern_96_B')).toMatchObject({ family: { value: 'beat' }, key: null })
  })
})

describe('a letter in a folder that says that its sounds are tuned', () => {
  it('is the note of one though the ear took another for it, and a guess in any other folder', () => {
    const heard = {
      loop: { value: false, sure: 0.7 },
      pitch: { value: 52, sure: 0.75 },
    }
    const note = (folder: string) => madeSound(`${folder}/xy_Slow_1_B.wav`, { heard }).note
    expect(note('Tin Scenes/Tuned Bowls')).toMatchObject({ value: 47, from: 'name' })
    expect(note('Tin Scenes/Bowls')).toMatchObject({ value: 52, from: 'sound' })
  })
})
