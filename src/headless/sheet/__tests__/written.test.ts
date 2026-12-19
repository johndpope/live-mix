import { describe, expect, test } from 'vitest'

import { type JsonObject } from '../../../core/json'
import { bowed, pieceOf, recording, STRICT } from '../../__tests__/piece-support'
import { type PartSound } from '../../piece'
import { perform } from '../../piece/perform'
import { Timeline } from '../../piece/timeline'
import { type KeyStruck, type KeyTone } from '../types'
import { writtenIn } from '../written'

const KEY = { semitones: 0, strength: 1, sure: 1, late: 0, lost: 0 }
const strikes = (key: number, ...tones: readonly KeyTone[]): KeyStruck => ({
  key,
  tones,
  strokes: 1,
})

/** What a part has on its sheet, where these keys of it were struck. */
async function written(
  document: JsonObject,
  struck: readonly KeyStruck[] = [],
  ...sounds: readonly PartSound[]
): Promise<ReturnType<typeof writtenIn>> {
  const piece = await pieceOf(
    { feel: STRICT, parts: { a: { sound: 'my-bow' } }, ...document },
    bowed(),
    ...sounds,
  )
  const timeline = new Timeline(piece.form, piece.loop)
  const [played] = perform(piece, timeline)
  return writtenIn(played, struck, timeline)
}

const song = (play: JsonObject | string, more: JsonObject = {}): JsonObject => ({
  sections: { A: { bars: 1, chords: 'Em', play: { a: play } } },
  ...more,
})

const rounded = (value: number): number => Math.round(value * 1000) / 1000
const told = ({ notes }: ReturnType<typeof writtenIn>): number[][] =>
  notes.map(({ beat, beats, note }) => [beat, beats, note].map(rounded))

describe('a part that is written', () => {
  test('comes back note for note', async () => {
    const { notes, strokes } = await written(song('E4:1 [G4 B4]:2@127 r:0.5 E5:0.5'))
    expect(notes.map(({ beat, beats, note, from }) => [beat, beats, note, from])).toEqual([
      [0, 1, 64, { is: 'written', key: 64, beat: 0 }],
      [1, 2, 67, { is: 'written', key: 67, beat: 1 }],
      [1, 2, 71, { is: 'written', key: 71, beat: 1 }],
      [3.5, 0.5, 76, { is: 'written', key: 76, beat: 3.5 }],
    ])
    expect(notes[1].strength).toBe(1)
    expect(notes[0].atSec).toBe(0)
    expect(notes[3].atSec).toBe(1.75)
    expect(strokes).toEqual([])
  })

  test('is heard where a hand plays it, and says where it is written', async () => {
    const { notes } = await written(song('r:1 E4:1', { feel: { ...STRICT, late: 25 } }))
    expect(notes[0].atSec).toBeCloseTo(0.525, 9)
    expect(notes[0].beat).toBeCloseTo(1.05, 9)
    expect(notes[0].from).toEqual({ is: 'written', key: 64, beat: 1 })
  })

  test('tells what follows the chords from what is written', async () => {
    const { notes } = await written(song({ follow: 'block' }))
    expect(new Set(notes.map(({ from }) => from.is))).toEqual(new Set(['made']))
    expect(new Set(notes.map(({ note }) => note % 12))).toEqual(new Set([4, 7, 11]))
  })

  test('ends each chord where the next begins, though a bow holds it on under that', async () => {
    const play = { a: { follow: 'chords', voices: 3, range: ['C4', 'C5'] } }
    const part = await written({
      parts: { a: { sound: 'bowed-string' } },
      sections: { A: { bars: 2, chords: 'C | F', play } },
    })
    // The C is in both of them, and goes on.
    expect(told(part).sort(([a, , low], [b, , high]) => a - b || low - high)).toEqual([
      [0, 4, 64],
      [0, 4, 67],
      [0, 8, 72],
      [4, 4, 65],
      [4, 4, 69],
    ])
  })

  test('has what it holds', async () => {
    const part = await written(song({ hold: 'E3' }))
    expect(told(part)).toEqual([[0, 4, 52]])
  })
})

describe('an instrument that sounds something else than its key', () => {
  test('is written with what sounds', async () => {
    const struck = [strikes(64, { ...KEY, semitones: -12.05, sure: 0.9 })]
    const part = await written(song('E4:4'), struck)
    expect(told(part)).toEqual([[0, 4, 51.95]])
    expect(part.notes[0]).toMatchObject({ sure: 0.9, from: { is: 'written', key: 64 } })
  })

  test('has both tones where it sounds two, the second as strong as it is beside the first', async () => {
    const struck = [strikes(64, KEY, { ...KEY, semitones: 7.02, strength: 0.5, sure: 0.8 })]
    const { notes } = await written(song('E4:4@127'), struck)
    expect(notes.map(({ note, strength, sure }) => [note, strength, sure])).toEqual([
      [64, 1, 1],
      [71.02, 0.5, 0.8],
    ])
  })

  test('has one note for a key that sounds with its own octaves', async () => {
    const struck = [strikes(64, KEY, { ...KEY, semitones: -12 }, { ...KEY, semitones: 24.1 })]
    expect(told(await written(song('E4:4'), struck))).toEqual([[0, 4, 64]])
  })

  test('is taken to sound as the nearest of the keys that were struck', async () => {
    const struck = [strikes(48, { ...KEY, semitones: 12 }), strikes(72, KEY)]
    expect(told(await written(song('C3:1 F3:1 G4:1 C5:1'), struck))).toEqual([
      [0, 1, 60],
      [1, 1, 65],
      [2, 1, 67],
      [3, 1, 72],
    ])
  })

  test('keeps the note it is heard as where that is written, though another comes before it', async () => {
    // A wrong one at once, and its own 80 ms after it.
    const struck = [strikes(64, { ...KEY, late: 0.08 }, { ...KEY, semitones: -8 })]
    expect(told(await written(song('r:1 E4:1'), struck))).toEqual([
      [1, 1, 64],
      [1, 1, 56],
    ])
  })

  test('has any other where it comes in, and none that comes when the key was let go', async () => {
    // At 120 beats a minute 0.25 s are half a beat.
    const struck = [strikes(64, KEY, { ...KEY, semitones: 3, late: 0.25 })]
    expect(told(await written(song('E4:1 E4:0.5 r:2.5'), struck))).toEqual([
      [0, 1, 64],
      [0.5, 0.5, 67],
      [1, 0.5, 64],
    ])
    // What is so little later is not told from what comes with it.
    const near = [strikes(64, KEY, { ...KEY, semitones: 3, late: 0.03 })]
    expect(told(await written(song('E4:4'), near))).toEqual([
      [0, 4, 64],
      [0, 4, 67],
    ])
  })

  test('is written as its keys, and not surely, where no tone of it could be told', async () => {
    const { notes } = await written(song('E4:4'), [strikes(64)])
    expect(notes.map(({ note, sure }) => [note, sure])).toEqual([[64, 0.5]])
  })
})

describe('a recording that is struck as an instrument is', () => {
  test('has the notes it is asked for', async () => {
    const sound = recording('a-pluck', { seconds: 1, note: 57.2 })
    const part = await written(song('E4:1 A4:3', { parts: { a: { sound: 'a-pluck' } } }), [], sound)
    // Seven semitones up a second of it is over after 0.67 s, and a fifth of a tone counts.
    expect(told(part)).toEqual([
      [0, 1, 64],
      [1, rounded(2 / 2 ** ((69 - 57.2) / 12)), 69],
    ])
  })
})

describe('a kit', () => {
  test('has its drums by name and by the usual keys', async () => {
    const { notes, strokes } = await written(
      song(
        { steps: { kick: 'x... ..x. .... ....', 'open hat': '.... .... X... ....' } },
        { parts: { a: { sound: 'drum-kit' } } },
      ),
    )
    expect(notes).toEqual([])
    expect(strokes.map(({ beat, drum, key }) => [beat, drum, key])).toEqual([
      [0, 'kick', 36],
      [1.5, 'kick', 36],
      [2, 'open hat', 46],
    ])
    // The kick is one key of the kit, which is its first.
    expect(strokes[0].from).toEqual({ is: 'written', key: 60, beat: 0 })
    expect(strokes[2].strength).toBe(0.96)
  })
})
