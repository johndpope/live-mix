import { describe, expect, it } from 'vitest'
import { type HeardSound, type SoundFamily } from '../types'
import { madeSound } from './made-sounds'

type Shares = HeardSound['shares']

/** What nearly everything is heard as that goes round in time: several hits, and a beat. */
const round = (
  family: SoundFamily = 'beat',
  sure = 0.9,
  shares: Shares = [0.05, 0.4, 0.4, 0.15],
) => ({
  seconds: 8,
  heard: {
    loop: { value: true, sure: 0.9 },
    tempo: { value: { bpm: 120, beats: 16 }, sure: 0.75 },
    onsetsSec: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5],
    family: { value: family, sure },
    shares,
  },
})

/** One stroke that is heard to end. */
const once = (family: SoundFamily = 'unknown', sure = 0.2) => ({
  seconds: 1.5,
  heard: { loop: { value: false, sure: 0.9 }, family: { value: family, sure } },
})

const is = (path: string, making: ReturnType<typeof round> | ReturnType<typeof once>) =>
  madeSound(path, making).family

describe('what goes round and what is hit once, under one name', () => {
  it('are a beat and a drum', () => {
    expect(is('Drums Kick Clap 7.wav', round())).toMatchObject({ value: 'beat', from: 'name' })
    expect(is('Drums Kick Clap 7.wav', once()).value).toBe('clap')
    expect(is('Full Drums 7.wav', round('synth', 0.4)).value).toBe('beat')
    expect(is('Breaks/Hat 9.wav', round()).value).toBe('beat')
    expect(is('Breaks/Hat 9.wav', once('hat', 0.5)).value).toBe('hat')
  })

  it('are a break and the drum that was cut out of it, whatever that is heard as', () => {
    const path = 'Breaks/Break 3 Snare.wav'
    expect(is(path, round()).value).toBe('beat')
    expect(is(path, once('tom', 0.5))).toMatchObject({ value: 'snare', from: 'name' })
    // Where none is named, the ear says which.
    const brief = { ...once('tom', 0.5), seconds: 0.4 }
    expect(is('Breaks/Break 3.wav', brief)).toMatchObject({ value: 'tom', from: 'sound' })
  })

  it('are something that plays chords and a stab', () => {
    expect(is('xy_chords_120_D.wav', round('keys', 0.5))).toMatchObject({
      value: 'keys',
      from: 'sound',
    })
    // It is no beat for being heard as one, and a guess at what else it is says so.
    expect(is('xy_chords_120_D.wav', round()).value).toBe('synth')
    expect(is('xy_chords_120_D.wav', round()).sure).toBeLessThan(0.5)
    expect(is('xy_chords_D.wav', once('pluck', 0.25)).value).toBe('stab')
  })
})

describe('a loop that is said to be music', () => {
  it('is no beat for being heard as one, and has its key', () => {
    for (const path of ['Music Loops/xy_120_G.wav', 'xy_melodic_loop_120_G.wav']) {
      const sound = madeSound(path, round())
      expect(sound.family.value).toBe('unknown')
      expect(sound.key?.value).toEqual({ root: 7, mode: 'major' })
      expect(is(path, round('synth', 0.4)).value).toBe('synth')
    }
    expect(madeSound('Drum Loops/xy_120_G.wav', round()).family.value).toBe('beat')
  })

  it('needs no word for that where its key is written in full', () => {
    expect(is('xy_120_Cm.wav', round()).value).toBe('unknown')
    expect(is('xy_120_Cm.wav', round('synth', 0.4))).toMatchObject({ value: 'synth', sure: 0.7 })
    expect(is('xy_120_C.wav', round()).value).toBe('beat')
  })
})

describe('a loop named for what is high', () => {
  const low: Shares = [0.45, 0.3, 0.2, 0.05]

  it('is a whole beat when much of it is low', () => {
    for (const word of ['Hat', 'Ride', 'Shaker', 'Clap']) {
      const path = `${word} Loop 120.wav`
      expect(is(path, round('beat', 0.9, low))).toMatchObject({
        value: 'beat',
        from: 'sound',
        also: { from: 'name' },
      })
      expect(is(path, round()).value).not.toBe('beat')
    }
    expect(is('Rim Loop 120.wav', round('beat', 0.9, low)).value).toBe('beat')
    expect(is('Kick Loop 120.wav', round('beat', 0.9, low)).value).toBe('kick')
    expect(is('Kicks/Loops/07.wav', round('beat', 0.9, low)).value).toBe('kick')
    // A quarter of it is what the hum of a room can be.
    expect(is('Hat Loop 120.wav', round('beat', 0.9, [0.25, 0.4, 0.25, 0.1])).value).toBe('hat')
    // A hat that is hit once in a room that hums is a hat.
    const hum = once('hat', 0.5)
    expect(is('Hat 120.wav', { ...hum, heard: { ...hum.heard, shares: low } }).value).toBe('hat')
  })
})

describe('a sound in a folder of several things', () => {
  it('is the one of them that was heard', () => {
    expect(is('Snares & Claps/07.wav', once('clap', 0.5)).value).toBe('clap')
    expect(is('Snares & Claps/07.wav', once('snare', 0.5)).value).toBe('snare')
    expect(is('Synths and Brass/Lantern.wav', round('synth', 0.4)).value).toBe('synth')
    // The folder makes it surer, also where the things in it have no group.
    expect(is('Pads & Vocals/07.wav', once('pad', 0.3))).toMatchObject({
      ...{ value: 'pad', from: 'sound', sure: 0.65 },
    })
  })

  it('is one of them as a guess, when something else was heard', () => {
    const { value, sure } = is('Snares & Claps/07.wav', once('tom', 0.4))
    expect(['snare', 'clap']).toContain(value)
    expect(sure).toBeLessThan(0.5)
    expect(is('Synths and Brass/Lantern.wav', round()).value).toBe('synth')
    // Both of them go round together.
    expect(is('Kicks & Claps/07.wav', round()).value).toBe('beat')
  })
})

describe('a top that is hit once', () => {
  it('is what was heard of those that play above a kick, and no beat', () => {
    for (const family of ['hat', 'cymbal', 'shaker', 'percussion'] as const) {
      expect(is('One Shots/Tops/Cedar Top.wav', once(family, 0.45)).value).toBe(family)
    }
    expect(is('Loops/Tops/Cedar Top.wav', round()).value).toBe('beat')
  })

  it('is a guess of what plays above a kick and a snare, where nothing else was heard', () => {
    const top = (onsetsSec: number[]) =>
      madeSound('Drum Shots/Tops/Cedar Top 7.wav', { seconds: 0.5, heard: { onsetsSec } }).family
    for (const onsetsSec of [[0], [0, 0.2]]) {
      expect(top(onsetsSec)).toMatchObject({ value: 'hat', from: 'name' })
      expect(top(onsetsSec).sure).toBeLessThan(0.5)
    }
    expect(is('Drum Shots/Tops/Cedar Kick 7.wav', once('hat', 0.4)).value).toBe('kick')
  })

  it('is a beat where it has several strokes, as a fill has', () => {
    const { heard } = once('snare', 0.5)
    const fill = { seconds: 2, heard: { ...heard, onsetsSec: [0, 0.2, 0.4, 0.6] } }
    expect(madeSound('Slow Drum Fill.wav', fill).family.value).toBe('beat')
    expect(madeSound('Slow Drum Fill.wav', { heard }).family.value).toBe('snare')
  })
})

describe('a hit in a folder of loops', () => {
  it('is none when it is heard going round', () => {
    const sound = madeSound('Loops/Lantern Hit 3.wav', round('synth', 0.4))
    expect(sound.loop.value).toBe(true)
    expect(sound.family.value).toBe('synth')
    const hit = madeSound('Loops/Lantern Hit 3.wav', once())
    expect(hit.loop.value).toBe(false)
    expect(hit.family.value).toBe('impact')
    // Somebody who writes "one shot" has made up their mind.
    expect(madeSound('Loops/Lantern One Shot 3.wav', round()).loop.value).toBe(false)
  })
})

describe('a street or a storm in time', () => {
  const low: Shares = [0.45, 0.3, 0.2, 0.05]

  it('is the title of a beat when it is heard as one', () => {
    expect(is('Old Street 120.wav', round('beat', 0.9, low)).value).toBe('beat')
    // Rain on a roof and footsteps fall again and again as well, and have nothing low in them.
    expect(is('Old Street 120.wav', round()).value).toBe('ambience')
    expect(is('Old Street.wav', round('ambience', 0.4)).value).toBe('ambience')
    expect(is('Old Street 120.wav', round('bass', 0.4, low)).value).toBe('ambience')
    expect(is('Street Ambience 120.wav', round('beat', 0.9, low)).value).toBe('ambience')
  })
})

describe('a beat that was only heard', () => {
  it('is told as no more than likely', () => {
    const { value, from, sure } = is('xy 07.wav', round())
    expect({ value, from }).toEqual({ value: 'beat', from: 'sound' })
    // Of real loops that are heard as beats about half are, the others being shakers, basses, guitars.
    expect(sure).toBeGreaterThanOrEqual(0.5)
    expect(sure).toBeLessThan(0.65)
    expect(is('Drums/xy 07.wav', round()).sure).toBeGreaterThanOrEqual(0.8)
  })

  it('is hardly likely where a note or a key was heard in it as well', () => {
    // Of real loops that are heard so nearly all are a bass, a synth or a guitar that keeps time.
    const { seconds, heard } = round('beat', 0.7)
    const key = { value: { root: 7, mode: 'minor' as const }, sure: 0.7 }
    for (const tuned of [{ key }, { pitch: { value: 40, sure: 0.6 } }]) {
      const making = { seconds, heard: { ...heard, ...tuned } }
      expect(madeSound('xy 07.wav', making).family.value).toBe('beat')
      expect(madeSound('xy 07.wav', making).family.sure).toBeLessThan(0.3)
      // A folder of drums says what it is, and so does the ear then.
      expect(madeSound('Drums/xy 07.wav', making).family.sure).toBeGreaterThanOrEqual(0.5)
      const synth = { ...making.heard, family: { value: 'synth' as const, sure: 0.4 } }
      expect(madeSound('xy 07.wav', { seconds, heard: synth }).family.sure).toBe(0.4)
    }
  })

  it('is never certain, as nothing is that was measured', () => {
    expect(is('xy 07.wav', once('snare', 1))).toEqual({ value: 'snare', from: 'sound', sure: 0.99 })
  })
})
