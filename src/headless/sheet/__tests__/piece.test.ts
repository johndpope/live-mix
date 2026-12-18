import { afterAll, beforeAll, describe, expect, test } from 'vitest'

import { type JsonObject } from '../../../core/json'
import { type PlanarAudio } from '../../../core/render/encode'
import { setAssetReader } from '../../../dsp/assets'
import { hiss, pieceOf, recording, STRICT, take } from '../../__tests__/piece-support'
import { readAssetsFromSource } from '../../__tests__/support'
import { inline, type Workers } from '../../jobs'
import { HeldRenders, type PartSound } from '../../piece'
import { sheetOf } from '../piece'
import { type Sheet, type SheetPart } from '../types'

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const hzOf = (note: number): number => 440 * 2 ** ((note - 69) / 12)

/** Tones that are plucked together, each with a few overtones, at so many seconds. */
const pluck = (sec: number, notes: readonly number[], dies = 4): number =>
  sec < 0
    ? 0
    : notes.reduce(
        (sum, note) =>
          sum +
          [1, 2, 3, 4].reduce(
            (all, n) => all + Math.sin(2 * Math.PI * n * hzOf(note) * sec) / n,
            0,
          ),
        0,
      ) *
      (0.2 / notes.length) *
      Math.min(1, sec / 0.004) *
      Math.exp(-dies * sec)

/** One thing after another, each for so many seconds. */
const row = (all: readonly (readonly number[])[], each: number): PlanarAudio =>
  take(all.length * each, (sec) => {
    const i = Math.min(all.length - 1, Math.floor(sec / each))
    return pluck(sec - i * each, all[i])
  })

/** A low drum with the click of what strikes it, for so many seconds and with nothing after them. */
const beaten = (seconds: number, dies: number): PlanarAudio => {
  const noise = hiss(0.5)
  return take(
    seconds,
    (sec) =>
      0.8 * Math.sin(2 * Math.PI * 55 * sec) * Math.exp(-sec / dies) +
      noise() * Math.exp(-sec / 0.01),
  )
}

const recorded = (
  id: string,
  audio: PlanarAudio,
  plays: Parameters<typeof recording>[1] | object = {},
  sound: Partial<PartSound> = {},
): PartSound =>
  recording(
    id,
    {
      seconds: audio.channels[0].length / audio.sampleRate,
      takes: () => Promise.resolve([audio]),
      ...plays,
    },
    sound,
  )

const sheetFrom = async (document: JsonObject, ...sounds: readonly PartSound[]): Promise<Sheet> =>
  sheetOf(await pieceOf({ feel: STRICT, ...document }, ...sounds))

/** The beat, the length in beats and the height of each note, to a tenth of a semitone. */
const told = ({ notes }: SheetPart): number[][] =>
  notes.map(({ beat, beats, note }) => [
    Math.round(beat * 100) / 100,
    Math.round(beats * 100) / 100,
    Math.round(note * 10) / 10,
  ])
const heights = ({ notes }: SheetPart): number[] => notes.map(({ note }) => Math.round(note))

describe('a written part', () => {
  test('is there note for note', async () => {
    const { parts } = await sheetFrom({
      parts: { keys: { sound: 'felt-piano' } },
      sections: { A: { bars: 2, play: { keys: 'E4:1 G4:.5 A4:.5 [C4 E4 G4]:2 | r:1 D5:3' } } },
    })
    expect(told(parts[0])).toEqual([
      [0, 1, 64],
      [1, 0.5, 67],
      [1.5, 0.5, 69],
      [2, 2, 60],
      [2, 2, 64],
      [2, 2, 67],
      [5, 3, 74],
    ])
    expect(parts[0]).toMatchObject({ name: 'keys', sound: { id: 'felt-piano' }, strokes: [] })
    expect(parts[0].sure).toBeGreaterThan(0.8)
  })

  test('on an instrument that is moved in pitch is what is heard of it', async () => {
    const down = { device: 'pitch-shifter', params: { pitchA: -12, mix: 1 } }
    const { parts } = await sheetFrom({
      parts: { keys: { sound: 'felt-piano', effects: [down] } },
      sections: { A: { bars: 1, play: { keys: 'E4:2 A4:2' } } },
    })
    expect(heights(parts[0])).toEqual([52, 57])
    expect(parts[0].notes[0].from).toMatchObject({ is: 'written', key: 64 })
    expect(parts[0].struck?.map(({ key }) => key)).toEqual([64, 69])
  })

  test('on an instrument that makes notes of its own is all that it makes', async () => {
    const { parts } = await sheetFrom({
      ...{ tempo: 120, parts: { a: { sound: 'mirror-on-d-harp-and-piano' } } },
      sections: { A: { bars: 1, play: { a: 'C4:2 F4:2' } } },
    })
    // A piano answers the harp a quarter of a second later, upside down round D: with 124 less its key.
    expect(told(parts[0])).toEqual([
      [0, 2, 60],
      [0.5, 2, 64],
      [2, 2, 65],
      [2.5, 2, 59],
    ])
    expect(parts[0].makesNotes).toBe(true)
    expect(parts[0].notes[1].from).toEqual({ is: 'made', key: 64, beat: 0.5 })
    expect(parts[0].struck?.map(({ key }) => key)).toEqual([60, 65, 59, 64])
  })

  test('on such an instrument is there where a key of it is held all the way round', async () => {
    const { parts } = await sheetFrom({
      ...{ loop: true, parts: { a: { sound: 'mirror-on-d-flute-over-choir' } } },
      sections: { A: { bars: 2, play: { a: { hold: 'C4' } } } },
    })
    expect(told(parts[0])).toEqual([
      [0, 8, 60],
      [0, 8, 64],
    ])
  })

  test('on a kit is its drums', async () => {
    const { parts } = await sheetFrom({
      parts: { kit: { sound: 'drum-kit' } },
      sections: {
        A: {
          bars: 1,
          play: { kit: { kick: 'x... .... .... ....', snare: '.... .... x... ....' } },
        },
      },
    })
    expect(parts[0].notes).toEqual([])
    expect(parts[0].strokes.map(({ beat, drum, key }) => [beat, drum, key])).toEqual([
      [0, 'kick', 36],
      [2, 'snare', 38],
    ])
  })
})

const LINE = row([[60], [62], [64], [65], [67], [69], [71], [72]], 0.5)
const C_MAJOR = { root: 0, mode: 'major' } as const
const phrase = recorded('a-phrase', LINE, {
  loop: { seconds: 4, tempo: 120, beats: 8, key: C_MAJOR, hits: false },
})

describe('a recording', () => {
  test('that goes round has the notes that were read in it, where the piece has them', async () => {
    const { parts } = await sheetFrom(
      {
        ...{ tempo: 100, key: 'D major', parts: { tune: { sound: 'a-phrase' } } },
        sections: { A: { bars: 2, play: { tune: { hold: true } } } },
      },
      phrase,
    )
    expect(heights(parts[0])).toEqual([62, 64, 66, 67, 69, 71, 73, 74])
    expect(parts[0].notes.map(({ beat }) => Math.round(beat))).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
    expect(parts[0].reading).toMatchObject({ kind: 'line', moved: [2], cents: 0, back: false })
  })

  test('that is cut has those of its pieces', async () => {
    const { parts } = await sheetFrom(
      {
        parts: { tune: { sound: 'a-phrase' } },
        sections: { A: { bars: 1, play: { tune: { cut: '4-6 0-2' } } } },
      },
      phrase,
    )
    expect(heights(parts[0])).toEqual([67, 69, 60, 62])
  })

  test('of one note is the notes that are written for it, each as it sounds there', async () => {
    // Named an A, and 30 cents over it.
    const long = take(3, (sec) => pluck(sec, [69.3], 1))
    const pipe = recorded('a-pipe', long, { note: 69 }, { range: [45, 93], role: 'lead' })
    const { parts } = await sheetFrom(
      {
        parts: { pipe: { sound: 'a-pipe' } },
        sections: { A: { bars: 1, play: { pipe: 'A4:1 C5:1 E4:2' } } },
      },
      pipe,
    )
    expect(told(parts[0])).toEqual([
      [0, 1, 69.3],
      [1, 1, 72.3],
      [2, 2, 64.3],
    ])
    expect(parts[0].struck).toMatchObject([{ key: 69 }])
    expect(parts[0].reading).toMatchObject({ kind: 'line', moved: [-5, 0, 3], cents: 30 })
  })

  test('of two notes in one stroke plays both of them under every note that is written', async () => {
    // It is named a D, and an F sharp under it is as loud and comes first.
    const two = take(2, (sec) => pluck(sec, [54], 1) + pluck(sec - 0.08, [62], 1))
    const reed = recorded('a-reed', two, { note: 62 }, { range: [45, 84], role: 'lead' })
    const { parts } = await sheetFrom(
      {
        parts: { reed: { sound: 'a-reed' } },
        sections: { A: { bars: 1, play: { reed: 'D4:2 F4:2' } } },
      },
      reed,
    )
    expect(told(parts[0])).toEqual([
      [0, 2, 54],
      [0, 2, 62],
      [2, 2, 57],
      [2, 2, 65],
    ])
    const [{ key, tones, strokes }] = parts[0].struck ?? []
    // Each of the two is heard to begin.
    expect([key, strokes]).toEqual([62, 2])
    expect(tones.map(({ semitones }) => Math.round(semitones) + 0)).toEqual([0, -8])
    expect(tones[0].late).toBeGreaterThan(0.06)
  })

  test('of a chord in one stroke plays its notes as high as they sound', async () => {
    const stab = recorded(
      ...(['a-stab', take(2, (sec) => pluck(sec, [55, 60, 64], 1)), { note: 60 }] as const),
      { range: [45, 84], role: 'chords' },
    )
    const { parts } = await sheetFrom(
      {
        parts: { stab: { sound: 'a-stab' } },
        sections: { A: { bars: 1, play: { stab: 'C4:2 D4:2' } } },
      },
      stab,
    )
    expect(heights(parts[0])).toEqual([55, 60, 64, 57, 62, 66])
    expect(parts[0].notes.every(({ from }) => from.is === 'written')).toBe(true)
  })

  test('of a whole phrase that is struck plays all of it, and says so', async () => {
    const lick = recorded('a-lick', row([[60], [64], [67]], 0.5), { note: 60 }, { range: [36, 84] })
    const { parts } = await sheetFrom(
      {
        parts: { lick: { sound: 'a-lick' }, keys: { sound: 'organ' } },
        sections: { A: { bars: 2, play: { lick: 'C4:4 | D4:4', keys: 'C4:8' } } },
      },
      lick,
    )
    expect(heights(parts[0])).toEqual([60, 64, 67, 62, 66, 69])
    // Each is over when the next one comes.
    expect(parts[0].struck).toMatchObject([{ key: 60, tones: [{}], strokes: 3 }])
    expect(parts[0].reading).toMatchObject({ kind: 'line', aStroke: 3 })
  })

  test('of one drum is that drum, and no note where it has none that stands still', async () => {
    const falls = (sec: number): number => 40 * sec + 11.2 * (1 - Math.exp(-sec / 0.08))
    const thud = take(
      0.4,
      (sec) => 0.8 * Math.sin(2 * Math.PI * falls(sec)) * Math.exp(-sec / 0.08),
    )
    const kick = recorded('Kick 12 low', thud, { note: null }, { role: 'kick' })
    const clap = recorded('Big clap', thud, { note: null }, { role: 'snare' })
    const { parts } = await sheetFrom(
      {
        parts: { low: { sound: 'Kick 12 low' }, back: { sound: 'Big clap' } },
        sections: {
          A: { bars: 1, play: { low: 'x... .... .... x...', back: '.... .... x... ....' } },
        },
      },
      kick,
      clap,
    )
    const strokes = parts.map((part) =>
      part.strokes.map(({ beat, drum, key }) => [beat, drum, key]),
    )
    expect(strokes).toEqual([
      [
        [0, 'kick', 36],
        [3, 'kick', 36],
      ],
      [[2, 'clap', 39]],
    ])
    expect(parts.flatMap(({ notes }) => notes)).toEqual([])
  })

  test('of one drum by its name is none where it plays notes, and none where it is a place', async () => {
    const noise = hiss(1)
    const rolls = take(6, (sec) => 0.2 * noise() * (1 + 0.3 * Math.sin(4 * sec)))
    const place = recorded('Long bus ride', rolls, { note: null }, { role: 'hats' })
    // It falls to a C and stays there.
    const falls = (sec: number): number => 32.7 * sec + 8 * (1 - Math.exp(-sec / 0.03))
    const deep = take(1.5, (sec) => Math.sin(2 * Math.PI * falls(sec)) * Math.exp(-sec / 0.8))
    const kick = recorded('Kick long', deep, { note: 24 }, { role: 'kick', range: [12, 48] })
    const short = take(0.2, (sec) => noise() * Math.exp(-sec / 0.05))
    const shaker = recorded('Small shaker', short, { note: null }, { role: 'percussion' })
    const { parts } = await sheetFrom(
      {
        parts: {
          bus: { sound: 'Long bus ride', role: 'texture' },
          swell: { sound: 'Long bus ride', role: 'effect' },
          bass: { sound: 'Kick long' },
          low: { sound: 'Kick long' },
          dust: { sound: 'Small shaker', role: 'texture' },
          rhythm: { sound: 'Small shaker' },
        },
        sections: {
          A: {
            bars: 1,
            play: {
              ...{ bus: 'x... .... .... ....', swell: 'x... .... .... ....' },
              ...{ bass: 'C1 Eb1 F1 G1', low: 'x... x... x... x...' },
              ...{ dust: '..x. ..x. ..x. ..x.', rhythm: 'x.x. x.x. x.x. x.x.' },
            },
          },
        },
      },
      ...[place, kick, shaker],
    )
    const told = parts.map(({ name, strokes }) => [
      ...[name, strokes.length, new Set(strokes.map(({ drum }) => drum))],
    ])
    expect(told).toEqual([
      ['bus', 0, new Set()],
      ['swell', 1, new Set(['ride'])],
      ['bass', 0, new Set()],
      ['low', 4, new Set(['kick'])],
      ['dust', 4, new Set(['shaker'])],
      ['rhythm', 8, new Set(['shaker'])],
    ])
    expect(parts[0].notes).toEqual([])
    const line = parts[2].notes.map(({ beat, note, from }) => [beat, Math.round(note), from.is])
    expect(line).toEqual([
      [0, 24, 'written'],
      [1, 27, 'written'],
      [2, 29, 'written'],
      [3, 31, 'written'],
    ])
  })

  test('of one drum is struck by a piece of it too, whatever is read there', async () => {
    const noise = hiss(1)
    // It swells up, so that nothing in it begins.
    const swells = take(4, (sec) => noise() * Math.min(1, sec / 0.8) * Math.exp(-sec / 1.5))
    const crash = recorded('Crash long', swells, { note: null }, { role: 'hats' })
    const kick = recorded('Kick 12 low', beaten(0.5, 0.1), { note: null }, { role: 'kick' })
    const cut = (piece: string, at: number): JsonObject => ({ cut: piece, at })
    const { parts } = await sheetFrom(
      {
        parts: { crash: { sound: 'Crash long' }, low: { sound: 'Kick 12 low' } },
        sections: {
          A: {
            bars: 4,
            play: {
              // From its start, from the middle of it, and backwards to its start.
              crash: [cut('0s-2s', 0), cut('2s-3s', 6), cut('4s-0s', 8)],
              // A stroke that was played a moment before a cut is heard as early as it was.
              low: [cut('0s-0.4s', 0), cut('0.02s-0.4s', 3), cut('0.2s-0.4s', 5)],
            },
          },
        },
      },
      crash,
      kick,
    )
    const strokes = parts.map((part) =>
      part.strokes.map(({ beat, drum }) => [Math.round(beat * 100) / 100, drum]),
    )
    expect(strokes).toEqual([
      [
        [0, 'crash'],
        [8, 'crash'],
      ],
      [
        [0, 'kick'],
        [2.96, 'kick'],
      ],
    ])
    expect(parts[1].strokes[1].from).toEqual({ is: 'written', key: 60, beat: 3 })
  })

  test('of one drum that breaks off while it sounds is one stroke, and none where it ends', async () => {
    const kick = recorded('Kick 12 low', beaten(0.31, 0.2), { note: null }, { role: 'kick' })
    const { parts } = await sheetFrom(
      {
        parts: { low: { sound: 'Kick 12 low' } },
        sections: {
          A: { bars: 1, play: { low: [{ cut: '0s-0.15s' }, { cut: '0s-0.31s', at: 2 }] } },
        },
      },
      kick,
    )
    expect(parts[0].strokes.map(({ beat, drum }) => [beat, drum])).toEqual([
      [0, 'kick'],
      [2, 'kick'],
    ])
  })

  test('of several strokes of a drum has each of them where it is cut', async () => {
    const noise = hiss(1)
    const four = take(2, (sec) => noise() * Math.exp(-(sec % 0.5) / 0.05))
    const hands = recorded('Hand drums', four, { note: null }, { role: 'percussion' })
    const { parts } = await sheetFrom(
      {
        parts: { hands: { sound: 'Hand drums' } },
        sections: { A: { bars: 1, play: { hands: { cut: '0s-2s', at: 0 } } } },
      },
      hands,
    )
    const beats = parts[0].strokes.map(({ beat }) => Math.round(beat * 10) / 10)
    expect([...new Set(beats)]).toEqual([0, 1, 2, 3])
  })

  test('of a drum that rings on a note is that note too, for as long as it rings', async () => {
    // The first two modes of a bar of wood, on an E flat.
    const wood = take(0.5, (sec) => pluck(sec, [75], 25) + 0.3 * pluck(sec, [92.57], 50))
    const block = recorded('Small woodblock', wood, { note: null }, { role: 'percussion' })
    const { parts } = await sheetFrom(
      {
        parts: { wood: { sound: 'Small woodblock' } },
        sections: { A: { bars: 1, play: { wood: 'x... .... x... ....' } } },
      },
      block,
    )
    const [{ notes, strokes, chords, struck }] = parts
    expect(strokes.map(({ beat, drum }) => [beat, drum])).toEqual([
      [0, 'woodblock'],
      [2, 'woodblock'],
    ])
    expect(heights(parts[0])).toEqual([75, 75])
    expect(notes.map(({ beat }) => Math.round(beat * 10) / 10)).toEqual([0, 2])
    for (const { durSec, from } of notes) {
      expect(from.is).toBe('read')
      expect(durSec).toBeGreaterThan(0.05)
      expect(durSec).toBeLessThan(0.3)
    }
    expect([chords, struck]).toEqual([[], undefined])
  })

  test('of a low chord that is struck as a drum is every tone of the chord', async () => {
    const low = take(1.4, (sec) => pluck(sec, [43, 47, 50], 1.5))
    const hit = recorded('Low hit', low, { note: null }, { role: 'percussion' })
    const { parts } = await sheetFrom(
      {
        parts: { hit: { sound: 'Low hit' } },
        sections: { A: { bars: 1, play: { hit: 'x... .... .... ....' } } },
      },
      hit,
    )
    const classes = new Set(heights(parts[0]).map((height) => height % 12))
    expect([...classes].sort((a, b) => a - b)).toEqual([2, 7, 11])
    expect(parts[0].chords).toEqual([])
  })
})

describe('the sheet of a piece', () => {
  test('has its sections with their bars, their tempi, their keys and their chords', async () => {
    const sheet = await sheetFrom({
      ...{ title: 'Two rooms', key: 'G major', parts: { keys: { sound: 'organ' } }, form: 'A B' },
      sections: {
        A: { bars: 2, chords: 'G | Em7:2 C:2', play: { keys: 'G4:4 | E4:4' } },
        B: { bars: 1, meter: '3/4', tempo: [120, 60], key: 'E minor', play: { keys: 'E4:3' } },
      },
    })
    expect(sheet).toMatchObject({ title: 'Two rooms', beats: 11, pickup: 0, loop: false })
    const [a, b] = sheet.sections
    expect(a).toMatchObject({
      ...{ name: 'A', bar: 1, bars: 2, beat: 0, beats: 8, beatsPerBar: 4 },
      ...{ atSec: 0, durSec: 4, tempo: [120, 120], key: { root: 7 } },
      chords: [
        { beat: 0, beats: 4, symbol: 'G' },
        { beat: 4, beats: 2, symbol: 'Em7' },
        { beat: 6, beats: 2, symbol: 'C' },
      ],
    })
    expect(b).toMatchObject({
      ...{ name: 'B', bar: 3, bars: 1, beat: 8, beats: 3, beatsPerBar: 3 },
      ...{ atSec: 4, tempo: [120, 60], key: { root: 4 } },
    })
    expect(sheet.seconds).toBeCloseTo(4 + b.durSec, 9)
  })

  test('counts its bars as the document does, also where others are as long', async () => {
    const { sections } = await sheetFrom({
      ...{ meter: '6/8', parts: { keys: { sound: 'organ' } }, form: 'A B C' },
      sections: {
        A: { bars: 1, play: { keys: 'G4:3' } },
        B: { bars: 1, meter: '3/4', play: { keys: 'G4:3' } },
        C: { bars: 1, meter: '2/2', play: { keys: 'G4:4' } },
      },
    })
    expect(sections.map(({ beatsPerBar, countedIn }) => [beatsPerBar, countedIn])).toEqual([
      [3, 8],
      [3, 4],
      [4, 2],
    ])
  })

  test('has every part, one that rests too', async () => {
    const { parts } = await sheetFrom({
      parts: { keys: { sound: 'organ' }, rests: { sound: 'organ' } },
      sections: { A: { bars: 1, play: { keys: 'G4:4' } } },
    })
    expect(parts.map(({ name, notes }) => [name, notes.length])).toEqual([
      ['keys', 1],
      ['rests', 0],
    ])
  })

  test('opens one file at a time, however many there are to listen', async () => {
    let [open, most] = [0, 0]
    const audio = row([[60]], 1)
    const takes = async (): Promise<PlanarAudio[]> => {
      open += 1
      most = Math.max(most, open)
      for (let i = 0; i < 20; i += 1) await Promise.resolve()
      open -= 1
      return [audio]
    }
    const names = ['one', 'two', 'three']
    const piece = await pieceOf(
      {
        ...{
          feel: STRICT,
          parts: Object.fromEntries(names.map((name) => [name, { sound: name }])),
        },
        sections: {
          A: { bars: 1, play: Object.fromEntries(names.map((name) => [name, { cut: '0s-1s' }])) },
        },
      },
      ...names.map((name) => recorded(name, audio, { takes }, { role: 'lead' })),
    )
    const { parts } = await sheetOf(piece, { workers: { ...inline, width: 3 } })
    expect(parts.map(heights)).toEqual([[60], [60], [60]])
    expect(most).toBe(1)
  })

  test('asks the workers again for nothing that it has been told', async () => {
    const jobs: string[] = []
    const workers: Workers = {
      width: 1,
      run: (name, input, run) => {
        jobs.push(name)
        return inline.run(name, input, run)
      },
    }
    const held = new HeldRenders()
    const document = (keys: string, tempo = 120): JsonObject => ({
      ...{ feel: STRICT, tempo, parts: { tune: { sound: 'a-phrase' }, keys: { sound: 'organ' } } },
      sections: { A: { bars: 2, play: { tune: { hold: true }, keys } } },
    })
    await sheetOf(await pieceOf(document('C4:4 E4:4'), phrase), { workers, held })
    expect([...jobs].sort()).toEqual(['read', 'strike', 'strike'])
    jobs.length = 0
    await sheetOf(await pieceOf(document('E4:2 C4:2 F4:4', 110), phrase), { workers, held })
    expect(jobs).toEqual(['strike'])
  })
})
