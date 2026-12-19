// What is believed of a sound that lasts too long for what it is called, or is counted in
// beats that make no bars: it is something else, or it is doubted, and the doubt says what
// to do about it.

import { describe, expect, it } from 'vitest'

import { searchLibrary } from '../search'
import { type Correction, type HeardSound, type SoundFamily } from '../types'
import { type Making, madeSound } from './made-sounds'

/** So many strokes, evenly over a length. */
const strokes = (count: number, seconds: number): number[] =>
  Array.from({ length: count }, (_, i) => (i * seconds) / count)

const heardAs = (value: SoundFamily, sure = 0.5): Pick<HeardSound, 'family'> => ({
  family: { value, sure },
})

describe('one stroke of a drum, or one stab, that lasts for more than ten seconds', () => {
  const of = (path: string, making: Making = {}) => madeSound(path, { seconds: 14, ...making })

  it.each<[path: string, says: SoundFamily, strikes: number]>([
    // What its own name says besides.
    ['Copper/Claps/Clap Build 3.wav', 'riser', 20],
    ['Copper/Hits/Kick Boom 3.wav', 'impact', 1],
    // Nothing: strokes in a row are a beat, and one that rings is a blow.
    ['Copper/Snares/Snare 3.wav', 'beat', 12],
    ['Copper/Hats/Hat 3.wav', 'beat', 40],
    ['Copper/Kicks/Kick 3.wav', 'impact', 1],
    // Four of them are a row, and three are not.
    ['Copper/Snares/Snare 4.wav', 'beat', 4],
    ['Copper/Snares/Snare 5.wav', 'impact', 3],
    // Something that plays notes, and nobody says which.
    ['Copper/Stabs/Stab 3.wav', 'synth', 1],
    ['Copper/Chord 3.wav', 'synth', 1],
  ])('is no such thing in %s, but %s', (path, says, strikes) => {
    const { family, loop } = of(path, { heard: { onsetsSec: strokes(strikes, 14) } })
    expect(loop.value).toBe(false)
    expect(family.value).toBe(says)
    // What it is called is kept beside that.
    expect(family.also?.value).toMatch(/clap|snare|hat|kick|stab/)
  })

  it('is what nobody knows where it was only heard to be one', () => {
    for (const heard of ['stab', 'clap', 'hat', 'kick', 'snare'] as const) {
      const sound = of('Copper/041-090.wav', { heard: heardAs(heard) })
      expect(sound.family.value).toBe('unknown')
      expect(sound.doubts).toHaveLength(1)
      expect(sound.doubts[0]).toMatch(
        new RegExp(`^The measuring says ${heard}, and it lasts 14 seconds`),
      )
    }
  })

  it('is doubted, with what it may be', () => {
    expect(
      of('Copper/Snares/Snare 3.wav', { heard: { onsetsSec: strokes(12, 14) } }).doubts,
    ).toEqual([
      'Its name says snare, and it lasts 14 seconds. One snare is over within 5: ' +
        'it may be a loop, or several in one file.',
    ])
  })

  it('is still found by what it is called', () => {
    const sounds = [
      of('Copper/Claps/Clap Build 3.wav', { number: 1 }),
      of('Copper/Snares/Snare 3.wav', { number: 2 }),
      of('Copper/Risers/Riser 3.wav', { number: 3 }),
    ]
    const library = {
      ...{ sounds: () => sounds, instruments: () => [] },
      get: (id: string) => sounds.find((one) => one.id === id),
    }
    const first = (text: string) => searchLibrary(library, { text }).hits[0]
    expect(first('clap build').entry.name).toBe('Clap Build 3')
    expect(first('clap build').meets).toBeGreaterThan(0.5)
    expect(first('snare').entry.name).toBe('Snare 3')
    expect(first('snare').meets).toBeGreaterThan(0.5)
  })

  it('is that all the same where it is shorter, goes round or somebody said so', () => {
    expect(of('Copper/Claps/Clap 3.wav', { seconds: 10 }).family.value).toBe('clap')
    const seconds = 16
    const round = { loop: { value: true, sure: 0.98 }, onsetsSec: strokes(32, seconds) }
    const loop = of('Copper/Claps/Clap Loop 120.wav', { seconds, heard: round })
    expect(loop.loop.value).toBe(true)
    expect(loop.family.value).toBe('clap')
    for (const by of ['person', 'model'] as const) {
      const corrections: Correction[] = [{ by, family: 'stab' }]
      expect(of('Copper/xy 3.wav', { corrections })).toMatchObject({
        ...{ family: { value: 'stab', from: by }, doubts: [] },
      })
    }
  })

  it('leaves what may ring so long, and an instrument that is named with it', () => {
    expect(of('Copper/Cymbals/Crash 3.wav').family.value).toBe('cymbal')
    expect(of('Copper/808s/808 Long C1.wav').family.value).toBe('bass')
    expect(of('Copper/Brass Stab 3.wav').family.value).toBe('brass')
  })
})

describe('single notes that lie far apart, and go round by nothing but their length', () => {
  /** Eight notes, two seconds apart, as somebody plays them to be cut. */
  const notes = (count: number, apart: number, from: Partial<HeardSound> = {}): Making => ({
    seconds: count * apart,
    heard: {
      ...{ tonal: 0.95, ...heardAs('synth', 0.4), onsetsSec: strokes(count, count * apart) },
      loop: { value: true, sure: 0.75 },
      tempo: { value: { bpm: 120, beats: (count * apart) / 0.5 }, sure: 0.8 },
      ...from,
    },
  })

  it('stay a loop, with a doubt that says what to do', () => {
    const sound = madeSound('Copper/Lantern Take 3.wav', notes(8, 2))
    expect(sound).toMatchObject({
      ...{ loop: { value: true }, tempo: { value: 120 }, beats: { value: 32 } },
      doubts: [
        'It goes round by its length alone, and is 8 single sounds about 2 seconds apart: ' +
          'say that it is no loop where each of them is to be played by itself, and cut it there.',
      ],
    })
  })

  it('are as even as a hand plays them, and have a tone', () => {
    const doubts = (heard: Partial<HeardSound>) =>
      madeSound('Copper/Lantern Take 3.wav', notes(8, 2, heard)).doubts
    expect(doubts({ onsetsSec: [0, 2.1, 4, 5.9, 8, 10.2, 12.1, 14] })).toHaveLength(1)
    // Two notes and a rest are a figure of its own.
    expect(doubts({ onsetsSec: [0, 1.5, 4, 5.5, 8, 9.5, 12, 13.5] })).toEqual([])
    // Strokes of a drum so far apart are a slow beat.
    expect(doubts({ tonal: 0.3 })).toEqual([])
  })

  it('are not doubted where the name calls it a loop, or they lie closer', () => {
    expect(madeSound('Copper/Lantern Loop 3.wav', notes(8, 2)).doubts).toEqual([])
    expect(madeSound('Copper/Lantern Take 3.wav', notes(16, 0.5)).doubts).toEqual([])
    // A phrase is not even.
    const uneven = { onsetsSec: [0, 0.5, 1, 3, 6, 6.5, 9, 14] }
    expect(madeSound('Copper/Lantern Take 3.wav', notes(8, 2, uneven)).doubts).toEqual([])
    const said: Correction[] = [{ by: 'person', loop: true }]
    const told = madeSound('Copper/Lantern Take 3.wav', { ...notes(8, 2), corrections: said })
    expect(told.doubts).toEqual([])
  })
})

describe('a tempo that somebody gave and that makes no bars of the length', () => {
  const seconds = (21 * 60) / 96

  it.each(['person', 'model'] as const)('is believed of a %s, and doubted', (by) => {
    const sound = madeSound('Copper/Lantern Loop.wav', {
      ...{ seconds, corrections: [{ by, tempo: 96 }] },
    })
    expect(sound.tempo).toMatchObject({ value: 96, from: by })
    expect(sound.beats?.value).toBe(21)
    expect(sound.doubts).toEqual([
      `A ${by} says 96 BPM, and at that it holds 21 beats, which is no whole number of bars: ` +
        'say how many beats it holds where it rings on after the last of them.',
    ])
  })

  it('is not doubted where it makes bars, or the beats were said too', () => {
    const at = (corrections: Correction[], beats = 21) =>
      madeSound('Copper/Lantern Loop.wav', { seconds: (beats * 60) / 96, corrections }).doubts
    expect(at([{ by: 'person', tempo: 96 }], 16)).toEqual([])
    expect(at([{ by: 'person', tempo: 96 }], 6)).toEqual([])
    expect(at([{ by: 'person', tempo: 96, beats: 20 }])).toEqual([])
    expect(at([{ by: 'person', tempo: 96, beats: 21 }])).toEqual([])
  })
})
