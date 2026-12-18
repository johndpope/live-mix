import { describe, expect, test } from 'vitest'

import { type PlanarAudio } from '../../../core/render/encode'
import { hiss, take } from '../../__tests__/piece-support'
import { inline, type Workers } from '../../jobs'
import { sheetOfRecording } from '../recording'
import { type SheetPart } from '../types'

const hzOf = (note: number): number => 440 * 2 ** ((note - 69) / 12)

/** Notes that are plucked one after another, each for so many seconds. */
const plucked = (notes: readonly number[], each: number, seconds = notes.length * each) =>
  take(seconds, (sec) => {
    const i = Math.min(notes.length - 1, Math.floor(sec / each))
    const inside = sec - i * each
    const wave = [1, 2, 3, 4].reduce(
      (sum, n) => sum + Math.sin(2 * Math.PI * n * hzOf(notes[i]) * inside) / n,
      0,
    )
    return 0.2 * wave * Math.min(1, inside / 0.004) * Math.exp(-4 * inside)
  })

const SCALE = [60, 62, 64, 65, 67, 69, 71, 72]
const is = (audio: PlanarAudio) => ({ id: 'a1b2', title: 'A phrase', audio })

/** The beat and the height of each note. */
const told = ({ notes }: SheetPart): number[][] =>
  notes.map(({ beat, note }) => [Math.round(beat * 10) / 10, Math.round(note)])

describe('a recording by itself', () => {
  test('that goes by beats has bars, at its own tempo and as it is', async () => {
    const loop = { seconds: 4, tempo: 120, beats: 8, hits: false }
    const { sheet, grid } = await sheetOfRecording({ ...is(plucked(SCALE, 0.5)), loop })
    expect(grid).toEqual({ bpm: 120, beats: 8, beatsPerBar: 4 })
    expect(sheet).toMatchObject({
      ...{ title: 'A phrase', seconds: 4, beats: 8, pickup: 0, loop: true },
      sections: [{ bar: 1, bars: 2, beat: 0, beats: 8, beatsPerBar: 4, atSec: 0, durSec: 4 }],
    })
    expect(sheet.sections[0].tempo).toEqual([120, 120])
    expect(sheet.parts).toHaveLength(1)
    expect(sheet.parts[0].sound).toEqual({ id: 'a1b2', name: 'A phrase' })
    expect(told(sheet.parts[0])).toEqual(SCALE.map((note, i) => [i, note]))
    expect(sheet.parts[0].reading).toMatchObject({ kind: 'line', moved: [0], back: false })
  })

  test('has as many beats as its tempo says where nobody counted them', async () => {
    // A second at 120 beats a minute is two of them, and at 97 it is 1.6, which is no count.
    const beatsAt = async (tempo: number): Promise<number | undefined> => {
      const loop = { seconds: 1, tempo, hits: false }
      const { grid } = await sheetOfRecording({ ...is(plucked([60, 62], 0.5)), loop })
      return grid?.beats
    }
    expect(await beatsAt(120)).toBe(2)
    expect(await beatsAt(97)).toBeUndefined()
  })

  test('is told up to the end of its beats, where it rings on after them', async () => {
    const ringing = plucked(SCALE, 0.5, 5)
    const { sheet } = await sheetOfRecording({
      ...is(ringing),
      loop: { seconds: 5, tempo: 120, beats: 8, hits: false },
    })
    expect(sheet.seconds).toBe(4)
    expect(sheet.beats).toBe(8)
  })

  test('that goes by no beat has a second for each', async () => {
    const { sheet, grid, playing } = await sheetOfRecording(is(plucked([60, 64, 67], 0.7)))
    expect(grid).toBeUndefined()
    expect(sheet.loop).toBe(false)
    expect(sheet.sections[0].tempo).toEqual([60, 60])
    expect(sheet.beats).toBeCloseTo(2.1, 3)
    expect(playing.kind).toBe('line')
    expect(told(sheet.parts[0])).toEqual([
      [0, 60],
      [0.7, 64],
      [1.4, 67],
    ])
  })

  test('that lies on a key says what is heard of that key', async () => {
    const { sheet } = await sheetOfRecording({ ...is(plucked([62], 1.5)), note: 60 })
    const [{ struck = [] }] = sheet.parts
    expect(struck).toMatchObject([{ key: 60, strokes: 1 }])
    expect(struck[0].tones.map(({ semitones }) => Math.round(semitones))).toEqual([2])
  })

  test('that plays nothing is one part with nothing in it', async () => {
    const { sheet } = await sheetOfRecording(is(take(1, hiss(0.2))))
    expect(sheet.parts[0]).toMatchObject({ notes: [], chords: [], strokes: [] })
    expect(sheet.parts[0]).not.toHaveProperty('struck')
  })

  test('is read where the caller has it read', async () => {
    const asked: string[] = []
    const workers: Workers = {
      width: 1,
      run: (name, input, run) => {
        asked.push(name)
        return inline.run(name, input, run)
      },
    }
    await sheetOfRecording(is(plucked([60], 1)), { workers })
    expect(asked).toEqual(['read'])
  })
})
