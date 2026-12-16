import { describe, expect, it } from 'vitest'
import { type HeardSound } from '../types'
import { madeSound } from './made-sounds'

/** How long `beats` last at a tempo. */
const secondsOf = (beats: number, bpm: number): number => (beats * 60) / bpm

const round = { loop: { value: true, sure: 0.8 } }
const once = { loop: { value: false, sure: 0.8 } }
/** Something with a few strokes in it that was heard to end. */
const line = { ...once, onsetsSec: [0, 0.4, 1.1] }

const tempo = (path: string, seconds: number, heard: Partial<HeardSound>) =>
  madeSound(path, { seconds, heard }).tempo

describe('a number joined to a word, where the ear counts another tempo', () => {
  const heardAt = (bpm: number, beats: number) => ({
    ...round,
    tempo: { value: { bpm, beats }, sure: 0.75 },
  })

  it('is right where it makes four, eight or sixteen beats and the ear counts in threes', () => {
    const sound = madeSound('Paper Beats/drum116_dusty.wav', {
      seconds: secondsOf(16, 116),
      heard: heardAt(87, 12),
    })
    expect(sound).toMatchObject({
      tempo: { value: 116, from: 'name', also: { value: 87 } },
      beats: { value: 16 },
    })
    expect(tempo('Paper Beats/drum96_dusty.wav', secondsOf(8, 96), heardAt(144, 12))?.value).toBe(
      96,
    )
    expect(tempo('Paper Beats/drum120_dusty.wav', secondsOf(4, 120), heardAt(90, 3))?.value).toBe(
      120,
    )
  })

  it('gives way where the threes are its own, or the ear counts none', () => {
    expect(tempo('Paper Beats/drum93_dusty.wav', secondsOf(6, 93), heardAt(124, 8))?.value).toBe(
      124,
    )
    // Twenty beats at 110 and sixteen at 88: neither is three bars.
    expect(tempo('drum110_dusty.wav', secondsOf(20, 110), heardAt(88, 16))?.value).toBe(88)
    // Twelve beats and a half, and the ear is not sure of its twelve.
    const heard = { ...round, tempo: { value: { bpm: 96, beats: 12 }, sure: 0.55 } }
    expect(tempo('drum100_dusty.wav', secondsOf(12, 96), heard)?.value).toBe(96)
  })
})

describe('two numbers of a name that both make whole beats', () => {
  it('are believed by what was heard, and where that is neither by how they are written', () => {
    const heardAt = (bpm: number) => ({ ...round, tempo: { value: { bpm, beats: 8 }, sure: 0.75 } })
    const path = 'xy_90_Lantern_120_Cm.wav'
    expect(tempo(path, 4, heardAt(120))?.value).toBe(120)
    expect(tempo(path, 4, heardAt(90))?.value).toBe(90)
    expect(tempo(path, 4, round)?.value).toBe(90)
    // One that is said to be a tempo stands.
    expect(tempo('xy_90bpm_Lantern_120.wav', 4, heardAt(120))?.value).toBe(90)
  })

  it('are as nothing beside one with bpm by it, where only the length speaks for them', () => {
    const path = 'Copper Guitars/Guitar 90bpm 75.wav'
    expect(tempo(path, secondsOf(16, 75), line)).toMatchObject({ value: 90, from: 'name' })
    expect(tempo('Vocals 120bpm/Copper Vox 75.wav', secondsOf(4, 75), line)?.value).toBe(120)
    // The ear says that it is another.
    const heard = { ...round, tempo: { value: { bpm: 75, beats: 16 }, sure: 0.75 } }
    expect(tempo(path, secondsOf(16, 75), heard)?.value).toBe(75)
  })
})

describe('a number that is joined to a word and stands alone in a folder', () => {
  it('is the tempo where the length is whole beats at it', () => {
    const stroke = { ...once, pitch: { value: 31.7, sure: 0.84 } }
    const path = 'Paper Wav/fx/109/pws_fx109_slow.wav'
    expect(madeSound(path, { seconds: secondsOf(8, 109), heard: stroke })).toMatchObject({
      loop: { value: false },
      tempo: { value: 109, from: 'name' },
    })
    expect(tempo(path, secondsOf(8.4, 109), stroke)).toBeNull()
    expect(
      madeSound('Paper Wav/tines loops/slow_104_G/pws_line104_slow_G.wav', {
        seconds: secondsOf(32, 104),
        heard: stroke,
      }),
    ).toMatchObject({ loop: { value: true }, tempo: { value: 104 }, beats: { value: 32 } })
  })
})

describe('a number in the name of a line that is sung', () => {
  it('is its tempo at any whole number of beats, if they are exact', () => {
    expect(tempo('Slow_Vox_wet_107.wav', secondsOf(9, 107), line)).toMatchObject({
      value: 107,
      from: 'name',
    })
    expect(tempo('Slow_Vox_wet_107.wav', secondsOf(9.02, 107), line)).toBeNull()
    // Bells are cut to bars, and these nine beats only happen to be whole.
    expect(tempo('Slow_Bells_wet_107.wav', secondsOf(9, 107), line)).toBeNull()
  })

  it('is its tempo beside a key, whatever tail it has, and is told as a guess', () => {
    const sung = tempo('Slow_Vocal_93_F#maj.wav', secondsOf(4.67, 93), line)
    expect(sung).toMatchObject({ value: 93, from: 'name' })
    expect(sung?.sure).toBeLessThan(0.8)
    expect(tempo('Slow_Chord_93_F#maj.wav', secondsOf(4.67, 93), line)).toBeNull()
    expect(tempo('Slow_Vocal_93_F#.wav', secondsOf(4.67, 93), line)).toBeNull()
  })
})
