import { describe, expect, test } from 'vitest'

import { type JsonObject } from '../../../core/json'
import { type PlanarAudio } from '../../../core/render/encode'
import { type LoopFacts } from '../../../library/fit'
import { hiss, pieceOf, recording, STRICT, take, tone } from '../../__tests__/piece-support'
import { inline, type Workers } from '../../jobs'
import { type PartSound } from '../../piece'
import { perform } from '../../piece/perform'
import { Timeline } from '../../piece/timeline'
import { oneByOne, readTake, takesOf } from '../readings'
import { type TakeRead } from '../recorded'

const hzOf = (note: number): number => 440 * 2 ** ((note - 69) / 12)

/** Notes that are plucked one after another, each for so many seconds. */
const plucked = (notes: readonly number[], each: number): PlanarAudio =>
  take(notes.length * each, (sec) => {
    const i = Math.min(notes.length - 1, Math.floor(sec / each))
    const inside = sec - i * each
    const wave = [1, 2, 3, 4].reduce(
      (sum, n) => sum + Math.sin(2 * Math.PI * n * hzOf(notes[i]) * inside) / n,
      0,
    )
    return 0.2 * wave * Math.min(1, inside / 0.004) * Math.exp(-4 * inside)
  })

const SCALE = [60, 62, 64, 65, 67, 69, 71, 72]

describe('a take', () => {
  test('is read for its notes, by its beats where it has any', () => {
    const { playing, seconds, struck } = readTake({
      audio: plucked(SCALE, 0.5),
      grid: { bpm: 120, beats: 8, beatsPerBar: 4 },
    })
    expect(playing.kind).toBe('line')
    expect(playing.notes.map(({ note }) => Math.round(note))).toEqual(SCALE)
    expect(seconds).toBe(4)
    expect(struck).toBeUndefined()
  })

  test('that is struck by keys is heard for what its key sounds, from where it begins', () => {
    // A tone of 233 Hz, which is A sharp, after a third of a second of nothing.
    const late = tone(hzOf(58), 0.3)
    const audio = take(1.6, (sec) => (sec < 0.3 ? 0 : late(sec) * Math.exp(-(sec - 0.3))))
    const { struck } = readTake({ audio, note: 57 })
    expect(struck).toMatchObject({ key: 57, strokes: 1 })
    expect(struck?.tones.map(({ semitones }) => Math.round(semitones * 10) / 10)).toEqual([1])
  })

  test('of noise plays no note', () => {
    const { playing } = readTake({ audio: take(1, hiss(0.2)) })
    expect(playing.notes).toEqual([])
    expect(playing.chords).toEqual([])
  })
})

const NOTHING: TakeRead = {
  playing: {
    ...{ version: 1, kind: 'nothing', sure: 1, key: null },
    ...{ notes: [], chords: [], strokes: [], phrases: [] },
  },
  seconds: 1,
}

/** What the workers are asked to read for the parts of a piece. Nothing is read of it, unless `isRead`. */
async function asked(
  document: JsonObject,
  sound: PartSound,
  isRead = false,
): Promise<{
  readonly keys: string[]
  readonly jobs: { seconds: number; [field: string]: unknown }[]
  readonly reads: TakeRead[]
}> {
  const piece = await pieceOf(
    { feel: STRICT, parts: { a: { sound: sound.id, role: 'lead' } }, ...document },
    sound,
  )
  const timeline = new Timeline(piece.form, piece.loop)
  const jobs: { seconds: number; [field: string]: unknown }[] = []
  const workers: Workers = {
    width: 1,
    run: (name, input, run) => {
      const { audio, ...rest } = input as unknown as { audio: PlanarAudio }
      jobs.push({ name, seconds: audio.channels[0].length / audio.sampleRate, ...rest })
      return isRead ? inline.run(name, input, run) : (Promise.resolve(NOTHING) as never)
    },
  }
  const all = perform(piece, timeline)
  const opening = oneByOne()
  const asks = all.flatMap((played) => takesOf(played, timeline, { workers, all, opening }))
  const reads: TakeRead[] = []
  for (const { find } of asks) reads.push(...(await find()))
  return { keys: asks.map(({ key }) => key), jobs, reads }
}

const song = (play: JsonObject | string, more: JsonObject = {}): JsonObject => ({
  sections: { A: { bars: 2, play: { a: play } } },
  ...more,
})

const loop = (facts: Partial<LoopFacts> = {}, audio = plucked(SCALE, 0.5)): PartSound =>
  recording('the-loop', {
    seconds: audio.channels[0].length / audio.sampleRate,
    loop: { seconds: 4, tempo: 120, beats: 8, hits: false, ...facts },
    takes: () => Promise.resolve([audio]),
  })

describe('what is asked for a part', () => {
  test('is the beats a loop has in the piece', async () => {
    const { jobs } = await asked(song({ hold: true }, { tempo: 105 }), loop())
    // At its own speed, whatever that of the piece is.
    const grid = { bpm: 120, beats: 8, beatsPerBar: 4 }
    expect(jobs).toEqual([{ name: 'read', seconds: 4, grid }])
  })

  test('is those of a cut one too', async () => {
    const { jobs } = await asked(song({ cut: '4-8 0-4' }), loop())
    expect(jobs).toEqual([
      { name: 'read', seconds: 4, grid: { bpm: 120, beats: 8, beatsPerBar: 4 } },
    ])
  })

  test('is counted in the bars of the piece where the loop has whole ones', async () => {
    const six = plucked(SCALE.slice(0, 6), 0.5)
    const sound = loop({ beats: 6, seconds: 3 }, six)
    const { jobs } = await asked(song({ hold: true }, { meter: '3/4' }), sound)
    expect(jobs[0].grid).toEqual({ bpm: 120, beats: 6, beatsPerBar: 3 })
    const other = await asked(song({ cut: '0-3' }, { meter: '3/4' }), loop())
    expect(other.jobs[0].grid).toEqual({ bpm: 120, beats: 8, beatsPerBar: 4 })
  })

  test('is what a loop has before its tail', async () => {
    const ringing = plucked([...SCALE, 72], 0.5)
    const { jobs } = await asked(song({ cut: '0-8' }), loop({ seconds: 4.5 }, ringing))
    expect(jobs[0]).toEqual({
      name: 'read',
      seconds: 4,
      grid: { bpm: 120, beats: 8, beatsPerBar: 4 },
    })
  })

  test('is the note a recording is struck at, and every take of it', async () => {
    const audio = plucked([60], 1)
    const sound = recording(
      'a-pluck',
      { seconds: 1, note: 60.1, takes: () => Promise.resolve([audio, audio]) },
      { range: [36, 84] },
    )
    const { jobs } = await asked(song('C4 E4 G4 C5 | C4 E4 G4 C5'), sound)
    expect(jobs).toEqual([
      { name: 'read', seconds: 1, note: 60.1 },
      { name: 'read', seconds: 1, note: 60.1 },
    ])
  })

  test('is the same thing at another tempo, and another for another recording', async () => {
    const [one] = (await asked(song({ hold: true }), loop())).keys
    const [slower] = (await asked(song({ hold: true }, { tempo: 110 }), loop())).keys
    const [other] = (await asked(song({ hold: true }), { ...loop(), content: 'new' })).keys
    expect(slower).toBe(one)
    expect(other).not.toBe(one)
  })

  test('is nothing for an instrument, and for a part that rests', async () => {
    const { jobs } = await asked(song('C4 E4 G4 C5', { parts: { a: { sound: 'organ' } } }), loop())
    expect(jobs).toEqual([])
    const rests = await asked(song({ cut: [] }), loop()).catch(() => ({ jobs: [] }))
    expect(rests.jobs).toEqual([])
  })
})

describe('a recording of two and a half minutes', () => {
  /** Nothing, but for a note at each of these seconds. */
  const at = (seconds: readonly number[]): PlanarAudio => {
    const sampleRate = 8000
    const channel = new Float32Array(150 * sampleRate)
    const { channels, sampleRate: rate } = plucked(SCALE.slice(0, seconds.length), 1)
    seconds.forEach((sec, i) => {
      for (let n = 0; n < sampleRate; n += 1) {
        channel[sec * sampleRate + n] = channels[0][i * rate + 6 * n]
      }
    })
    return { channels: [channel], sampleRate }
  }
  const sound = recording('long', {
    seconds: 150,
    takes: () => Promise.resolve([at([4, 91, 92, 93, 94])]),
  })

  test('is read where it is played, and its notes are where they are in the file', async () => {
    const { jobs, reads } = await asked(song({ cut: '92.5s-95s' }), sound, true)
    expect(jobs).toHaveLength(1)
    expect(jobs[0].seconds).toBeLessThanOrEqual(30)
    const [{ playing, seconds }] = reads
    expect(seconds).toBe(150)
    expect(playing.notes.map(({ note, atSec }) => [Math.round(note), Math.round(atSec)])).toEqual([
      [62, 91],
      [64, 92],
      [65, 93],
      [67, 94],
    ])
    for (const { atSec, endSec } of playing.notes) expect(endSec).toBeGreaterThan(atSec)
  })

  test('is asked for as before where a piece of it is moved a little', async () => {
    const [one] = (await asked(song({ cut: '92.5s-95s' }), sound)).keys
    const [near] = (await asked(song({ cut: '93s-95.5s' }), sound)).keys
    const [far] = (await asked(song({ cut: '2s-6s' }), sound)).keys
    expect(near).toBe(one)
    expect(far).not.toBe(one)
  })

  test('is read once for all the parts that play it', async () => {
    const parts = { a: { sound: 'long' }, b: { sound: 'long' } }
    const both = { a: { cut: '92.5s-95s' }, b: { cut: '112s-114s' } }
    const { keys, jobs } = await asked(
      { parts, sections: { A: { bars: 2, play: both } } },
      { ...sound, role: 'lead' },
    )
    expect(new Set(keys).size).toBe(1)
    // From the ninetieth second to the hundred and twentieth.
    expect(jobs.map(({ seconds }) => seconds)).toEqual([30, 30])
  })
})
