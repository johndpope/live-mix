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
    const low = round('beat', 0.9, [0.45, 0.3, 0.2, 0.05])
    expect(is('Copper Groove 7.wav', low)).toMatchObject({ value: 'beat', from: 'name' })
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
    // Nothing that has a key in full and is called a chord is a drum, however it sounds.
    expect(is('xy_slow_chord_Dmin.wav', once('clap', 0.6)).value).toBe('stab')
    expect(is('Chords/xy_slow_Dmin.wav', once('clap', 0.6)).value).toBe('stab')
    // Without one the word can be of a title.
    expect(is('xy_slow_chord.wav', once('clap', 0.6)).value).toBe('clap')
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

describe('a loop named for one kind of drum', () => {
  const low: Shares = [0.45, 0.3, 0.2, 0.05]

  it.each<[name: string, family: SoundFamily]>([
    ['Hat Loop 120', 'hat'],
    ['Ride Loop 120', 'cymbal'],
    ['Shaker Loop 120', 'shaker'],
    ['Claps57_120bpm', 'clap'],
    ['Rim Loop 120', 'rim'],
    ['Conga Loop 120', 'percussion'],
    ['Kick Loop 120', 'kick'],
    // On top of a beat, and the top of one, is one drum by itself.
    ['Copper Claps Topper 120', 'clap'],
    ['Shaker Top Lantern 120', 'shaker'],
  ])('is no beat, however much of %s is low: it is the %s', (name, family) => {
    expect(is(`${name}.wav`, round('beat', 0.9, low))).toMatchObject({
      value: family,
      from: 'name',
    })
    expect(is(`Drum Loops/${name}.wav`, round('beat', 0.9, low)).value).toBe(family)
  })

  it('is a whole beat where its name says that too, and a bass drum plays in it', () => {
    for (const name of [
      ...['Hat Groove 120', 'Snare Fill 120', 'Shaker Beat 120', 'Top Kick 120'],
      ...['Drums Ride 120', 'Drum Kit Ride 120', 'Kick Full 120'],
    ]) {
      expect(is(`${name}.wav`, round('beat', 0.9, low))).toMatchObject({
        value: 'beat',
        from: 'sound',
        also: { from: 'name' },
      })
      // A quarter of it is what the hum of a room can be.
      expect(is(`${name}.wav`, round('beat', 0.9, [0.25, 0.4, 0.25, 0.1])).value).not.toBe('beat')
      expect(is(`${name}.wav`, round('synth', 0.4, low)).value).not.toBe('beat')
    }
    // So it is where it lies among whole ones, and not for the title of a pack.
    const full = 'Drum Loops/Full Loops/Kick Lantern 120.wav'
    expect(is(full, round('beat', 0.9, low)).value).toBe('beat')
    expect(is(full.replace('Full', 'Kick'), round('beat', 0.9, low)).value).toBe('kick')
    expect(is('Drum Loops/Tops/Hat 120.wav', round('beat', 0.9, low)).value).toBe('beat')
    for (const pack of ['Copper Fill', 'Full Bell']) {
      expect(is(`${pack}/Loops/Kick 120.wav`, round('beat', 0.9, low)).value).toBe('kick')
    }
    expect(is('Kick Loops/Copper Drums 120.wav', round('beat', 0.9, low)).value).toBe('kick')
    // Nor among breaks, where its name says that it is no more than what goes on top of one.
    expect(is('Breaks/Copper Claps Topper 120.wav', round('beat', 0.9, low)).value).toBe('clap')
    // One stroke of it in a room that hums is the drum.
    const hum = once('hat', 0.5)
    const heard = { ...hum.heard, shares: low }
    expect(is('Hat Groove 120.wav', { ...hum, heard }).value).toBe('hat')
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
    // The word for a thing is hardly a word against that.
    const robot = is('Loops/Robot Lantern 120.wav', round('beat', 0.9, low))
    expect(robot).toMatchObject({ value: 'beat', from: 'sound' })
    expect(robot.sure).toBeGreaterThan(0.6)
    // A pack that is called after a drum says nothing against that.
    expect(is('Kick Season/Copper/Old Street 120.wav', round('beat', 0.9, low)).value).toBe('beat')
    // Rain on a roof and footsteps fall again and again as well, and have nothing low in them.
    expect(is('Old Street 120.wav', round()).value).toBe('ambience')
    expect(is('Old Street.wav', round('ambience', 0.4)).value).toBe('ambience')
    expect(is('Old Street 120.wav', round('bass', 0.4, low)).value).toBe('ambience')
    expect(is('Street Ambience 120.wav', round('beat', 0.9, low)).value).toBe('ambience')
    // Nobody calls a beat after a voice that sings one.
    expect(is('Beatbox 120.wav', round('beat', 0.9, low)).value).toBe('voice')
  })
})

describe('what was heard, beside a name that says something else', () => {
  it('is believed after it, however sure it is', () => {
    expect(is('Copper White Noise.wav', once('cymbal', 0.95))).toMatchObject({
      ...{ value: 'noise', from: 'name' },
      also: { value: 'cymbal', from: 'sound', sure: 0.95 },
    })
  })

  it('makes it less sure, but for a beat that is only heard in an effect', () => {
    const sureOf = (path: string, family: SoundFamily) => is(path, round(family, 0.5)).sure
    const [guitar, effect] = ['Guitars/Copper 3.wav', 'FX/Copper 3.wav']
    expect(sureOf(guitar, 'beat')).toBeLessThan(sureOf(guitar, 'unknown'))
    expect(sureOf(effect, 'beat')).toBe(sureOf(effect, 'unknown'))
    expect(sureOf(effect, 'synth')).toBeLessThan(sureOf(effect, 'unknown'))
  })
})

describe('an effect that ticks', () => {
  const low: Shares = [0.45, 0.3, 0.2, 0.05]

  it.each<[path: string, family: SoundFamily]>([
    ['Copper Pack/fx/120/xy_fx120_lantern.wav', 'effect'],
    ['Copper Pack/fx/xy_120_lantern.wav', 'effect'],
    ['Copper Pack/FX Loops/Falls/xy_fx120_lantern.wav', 'fall'],
    ['Copper Pack/FX Loops/Robot 120.wav', 'effect'],
    ['Copper Pack/Sweeps/xy_120_lantern.wav', 'whoosh'],
    ['Copper Pack/Atmos/xy_120_lantern.wav', 'texture'],
    ['Loops/Lantern EFX 120.wav', 'effect'],
  ])('is no beat for that in %s, where a word says what it is: the %s', (path, family) => {
    const { family: found, tempo } = madeSound(path, round('beat', 0.9, low))
    expect(found).toMatchObject({ value: family, from: 'name' })
    // What was heard is no word against it.
    expect(found.sure).toBeGreaterThanOrEqual(0.5)
    expect(tempo?.value).toBe(120)
  })

  it('can go round all the same', () => {
    for (const path of ['FX/xy_fx120_lantern.wav', 'FX Loops/Falls/xy_fx120_lantern.wav']) {
      expect(madeSound(path, round('beat', 0.9, low)).loop.value).toBe(true)
    }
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

  it('is told as well where it rings, as a bass drum does, and nothing gives it a key', () => {
    const { seconds, heard } = round()
    const { family } = madeSound('xy 07.wav', { seconds, heard: { ...heard, tonal: 0.9 } })
    expect(family).toEqual(is('xy 07.wav', round()))
  })

  it('is no family where a note or a key was heard in it as well', () => {
    // Of real loops that are heard so nearly all are a bass, a synth or a guitar that keeps time.
    const { seconds, heard } = round('beat', 0.7)
    const key = { value: { root: 7, mode: 'minor' as const }, sure: 0.7 }
    for (const tuned of [{ key }, { pitch: { value: 40, sure: 0.6 } }]) {
      const making = { seconds, heard: { ...heard, ...tuned } }
      expect(madeSound('xy 07.wav', making).family.value).toBe('unknown')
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
