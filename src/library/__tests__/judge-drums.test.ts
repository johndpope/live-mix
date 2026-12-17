import { describe, expect, it } from 'vitest'
import { keyName } from '../entry'
import { judge } from '../judge'
import { mergeNames, readName } from '../names'
import { type HeardSound, type SoundFamily } from '../types'
import { madeFile, madeSound } from './made-sounds'

/** One stroke, heard as a family. */
const hit = (family: SoundFamily = 'unknown', sure = 0.2) => ({
  seconds: 0.3,
  heard: { loop: { value: false, sure: 0.95 }, family: { value: family, sure } },
})

/** Sixteen beats at 120, heard as a family. */
const loop = (family: SoundFamily = 'unknown', more: Partial<HeardSound> = {}) => ({
  seconds: 8,
  heard: {
    loop: { value: true, sure: 0.95 },
    onsetsSec: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5],
    family: { value: family, sure: 0.6 },
    ...more,
  },
})

describe('two drums that a name joins', () => {
  const path = 'Copper Drums/Snares/xy Snares & Claps - 012.wav'

  it('are the first of them and no surer than a guess, with the other told beside it', () => {
    const { family } = madeSound(path, hit())
    expect(family).toMatchObject({ value: 'snare', from: 'name' })
    expect(family.sure).toBeLessThanOrEqual(0.55)
    expect(family.also).toEqual({ value: 'clap', from: 'name', sure: 0.5 })
  })

  it('are the one that was heard, where that is one of them', () => {
    expect(madeSound(path, hit('clap', 0.4)).family).toMatchObject({ value: 'clap', from: 'sound' })
    expect(madeSound(path, hit('clap', 0.4)).family.also?.value).toBe('snare')
    expect(madeSound(path, hit('snare', 0.4)).family.value).toBe('snare')
    // Neither of them is a hat, however it sounds.
    expect(madeSound(path, hit('hat', 0.7)).family).toEqual(madeSound(path, hit()).family)
  })

  it('are what the file is filed under before either', () => {
    const filed = { ...hit('clap', 0.4), facts: { kinds: ['Snare'] } }
    expect(madeSound(path, filed).family).toMatchObject({ value: 'snare', from: 'file' })
  })

  it('are two instruments in the same way', () => {
    const { family } = madeSound('Copper/Bass & Guitar 3.wav', hit())
    expect(family).toMatchObject({ value: 'bass', also: { value: 'guitar' } })
    expect(family.sure).toBeLessThanOrEqual(0.55)
  })
})

describe('the key of drums', () => {
  const told = (path: string, making: ReturnType<typeof loop>) => {
    const { key } = madeSound(path, making)
    return key && { key: keyName(key.value), sure: key.sure }
  }

  it('is none that their folder has', () => {
    const kit = 'Copper Loops/lantern_120_Cm'
    const noisy = loop('beat', { tonal: 0.2 })
    for (const name of ['xy_120_lantern_top', 'Drums', 'Hats', 'Perc Loop', 'xy_120_drums']) {
      expect(told(`${kit}/${name}.wav`, noisy)).toBeNull()
    }
    // Nor of a loop that is heard to be a beat and that nothing says more of.
    expect(told(`${kit}/xy_120_lantern.wav`, noisy)).toBeNull()
    expect(told(`${kit}/Bass.wav`, loop())?.key).toBe('C minor')
  })

  it('is no surer than a guess where their own name has one', () => {
    for (const name of ['Drum Loop 120 Abm', 'xy_claps_120bpm_Abm', 'Tops 120 Abm']) {
      const found = told(`Copper Loops/${name}.wav`, loop('beat'))
      expect(found).toEqual({ key: 'Ab minor', sure: 0.6 })
    }
    expect(told('Copper Loops/Bass Loop 120 Abm.wav', loop())?.sure).toBeGreaterThan(0.8)
  })

  it('is not doubted for a key that was heard in them', () => {
    const heard = loop('beat', { key: { value: { root: 1, mode: 'major' }, sure: 0.9 } })
    expect(madeSound('Copper Loops/Drum Loop 120 Abm.wav', heard).doubts).toEqual([])
    expect(madeSound('Copper Loops/Bass Loop 120 Abm.wav', heard).doubts).toHaveLength(1)
  })

  it('is told of a kick or a tom as the note that it is tuned to', () => {
    const pitch = { value: 37.1, sure: 0.7 }
    const tuned = { ...hit('kick', 0.6), heard: { ...hit('kick', 0.6).heard, pitch } }
    expect(madeSound('Copper Drums/Kick Lantern C#.wav', tuned)).toMatchObject({
      note: { value: 37, from: 'name' },
      key: null,
    })
    expect(madeSound('Copper Drums/Tom Lantern C#1.wav', hit())).toMatchObject({
      note: { value: 25, from: 'name' },
      key: null,
    })
  })
})

describe('one sound that lies in two places', () => {
  it('can be a whole beat where the name that is believed says so', () => {
    const names = ['Loops/Robot Lantern 120.wav', 'Loops/xy_9.wav'].map((path) => readName(path))
    const { id, header, heard, place } = madeFile('Loops/Robot Lantern 120.wav', {
      ...loop('beat', { shares: [0.6, 0.2, 0.1, 0.1] }),
    })
    const named = mergeNames([names[0], names[1]])
    const sound = judge({
      ...{ id, header, heard, named, name: 'Robot Lantern', places: [place], corrections: [] },
    })
    expect(sound.family.value).toBe('beat')
  })
})
