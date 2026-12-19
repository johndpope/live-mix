import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest'

import { seededRandom } from '../../../core/clips/chance'
import { type JsonObject } from '../../../core/json'
import { setAssetReader } from '../../../dsp/assets'
import { type DrumHeard, type Playing } from '../../../library/playing'
import { cymbalOf } from '../../__tests__/cymbal-support'
import { pieceOf, recording, STRICT, take } from '../../__tests__/piece-support'
import { readAssetsFromSource } from '../../__tests__/support'
import { type PartSound, type PiecePart, renderPiece } from '../../piece'
import { kitDrums } from '../../piece/drums'
import { cymbalsIn, playsCymbal, strokesOfCymbal } from '../cymbals'
import { sheetOf } from '../piece'
import { readTake } from '../readings'
import { sheetOfRecording } from '../recording'
import { sheetText } from '../text'
import { type SheetPart } from '../types'

vi.setConfig({ testTimeout: 60_000 })
beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

type Played = Pick<PiecePart, 'role' | 'sound'>

/** A recording of this name, as a part in the role that it has by itself. */
const called = (
  name: string,
  {
    role = 'hats',
    seconds = 1,
    ...plays
  }: { role?: PiecePart['role']; seconds?: number } & Partial<Parameters<typeof recording>[1]> = {},
): Played => ({ role, sound: recording(name, { seconds, ...plays }, { role: 'hats' }) })

describe('what is known to be a cymbal', () => {
  test.each([
    ...['Ride 3', 'Ride bell', 'Crash long', 'Splash', 'China 18', 'Sizzle', 'Cymbal swell'],
    ...['Hat open 3', 'HH 01', 'Hi-hat loop', 'Crash hit 2', 'Cymbal wash'],
  ])('is %s, by its name', (name) => {
    expect(playsCymbal(called(name))).toBe(true)
  })

  test.each([
    ...['Cowbell', 'Gong', 'Triangle', 'Low tom', 'Take 14', 'Splash of water'],
    ...['Bell and cymbal', 'Kick and hat loop', 'Tom and hat', 'Drum loop ride'],
    ...['Boom crash', 'Crash with a thud', 'Cymbal drone'],
  ])('is not %s, whatever its role', (name) => {
    expect(playsCymbal(called(name))).toBe(false)
  })

  test('is what was made as one, whatever it is called', () => {
    expect(playsCymbal(called('Take 14', { isCymbal: true }))).toBe(true)
  })

  test('is nothing that was computed as something else, and by its name what was made of recordings', () => {
    const { role, sound } = called('Small splash')
    const made = (ofRecordings: boolean): Played => ({
      role,
      sound: { ...sound, made: { as: 'sound effect', ofRecordings } },
    })
    expect(playsCymbal(made(false))).toBe(false)
    expect(playsCymbal(made(true))).toBe(true)
  })

  test('is no ride on a bus, and nothing that plays notes', () => {
    expect(playsCymbal(called('Bus ride', { role: 'texture', seconds: 40 }))).toBe(false)
    expect(playsCymbal(called('Bus ride', { role: 'texture', seconds: 2 }))).toBe(true)
    expect(playsCymbal(called('Ride', { role: 'lead', note: 70 }))).toBe(false)
    expect(playsCymbal(called('Ride', { role: 'hats', note: 70 }))).toBe(true)
  })

  test('is in a kit what the rows of it call so', () => {
    const cymbalsOf = (drums: Record<string, number>): string[] => {
      const keys = cymbalsIn(drums)
      return Object.keys(drums).filter((name) => keys.has(drums[name]))
    }
    const club = cymbalsOf(kitDrums('club-kit') ?? {})
    expect(club.sort()).toEqual(['closed hat', 'crash', 'open hat', 'ride'])
    const others = ['pedal hat', 'crash 2', 'ride 2', 'ride bell', 'splash', 'china']
    const struck = [...others, 'cowbell', 'tambourine', 'low tom', 'kick', 'triangle']
    const all = Object.fromEntries(struck.map((name, i) => [name, 60 + i]))
    expect(cymbalsOf(all)).toEqual(others)
  })
})

/** A bar on the D sharp over C5, with a second line that is no overtone of it. */
const bar = take(1, (sec) => {
  const line = (hz: number, dies: number): number =>
    Math.sin(2 * Math.PI * hz * sec) * Math.exp(-dies * sec)
  return 0.3 * Math.min(1, sec / 0.002) * (line(622.25, 4) + 0.4 * line(1717, 9))
})

describe('the sheet of a cymbal', () => {
  const ride = cymbalOf()
  const partOf = async (
    name: string,
    audio = ride,
    plays: JsonObject = {},
    own: Partial<PartSound> = { role: 'hats' },
  ): Promise<{ part: SheetPart; said: string }> => {
    const seconds = audio.channels[0].length / audio.sampleRate
    const takes = () => Promise.resolve([audio])
    const sheet = await sheetOf(
      await pieceOf(
        {
          feel: STRICT,
          parts: { top: { sound: name } },
          sections: { A: { bars: 1, play: { top: 'x... x... x... x...' } } },
        },
        recording(name, { seconds, takes, ...plays }, own),
      ),
    )
    const said = sheetText(sheet).split('\n')
    return { part: sheet.parts[0], said: said.find((line) => line.startsWith('top (')) ?? '' }
  }

  test('has its strokes and no note, and says so in one sentence', async () => {
    const { part, said } = await partOf('Ride 3')
    expect(part).toMatchObject({ cymbal: 'known', notes: [], chords: [], sure: 1 })
    expect(part.strokes.map(({ beat, drum }) => [beat, drum])).toEqual([
      ...[
        [0, 'ride'],
        [1, 'ride'],
        [2, 'ride'],
        [3, 'ride'],
      ],
    ])
    expect(said).toBe(
      'top (Ride 3): written, 4 strokes: 4 of ride. It is a cymbal and has no note.',
    )
  })

  test('is no tune that is only called one, and what is made as one is one whatever is read in it', async () => {
    // Two bars at 120 BPM, which only the name says a word of a cymbal of.
    const tune = [57, 60, 64, 60, 57, 60, 64, 59]
    const loop = take(4, (sec) => {
      const since = sec % 0.5
      const hz = 440 * 2 ** ((tune[Math.floor(sec / 0.5)] - 69) / 12)
      const wave = [1, 2, 3, 4].reduce(
        (sum, n) => sum + Math.sin(2 * Math.PI * n * hz * sec) / n,
        0,
      )
      return 0.2 * wave * Math.min(1, since / 0.005, (0.5 - since) / 0.02) * Math.exp(-2 * since)
    })
    const facts = { seconds: 4, tempo: 120, beats: 8, key: null, hits: true }
    const whole = async (plays: JsonObject = {}): Promise<SheetPart> => {
      const seconds = 4
      const takes = () => Promise.resolve([loop])
      const sheet = await sheetOf(
        await pieceOf(
          {
            ...{ tempo: 120, feel: STRICT, parts: { top: { sound: 'Joy Ride' } } },
            sections: { A: { bars: 2, play: { top: { hold: true } } } },
          },
          recording('Joy Ride', { seconds, loop: facts, takes, ...plays }, { role: 'lead' }),
        ),
      )
      return sheet.parts[0]
    }
    const called = await whole()
    expect(called).not.toHaveProperty('cymbal')
    expect(called.notes.map(({ note }) => Math.round(note))).toEqual(tune)
    expect(await whole({ isCymbal: true })).toMatchObject({ cymbal: 'known', notes: [] })
    const asked = { id: 'joy-ride', title: 'Joy Ride', audio: loop, loop: facts, isCymbal: true }
    const { sheet, playing } = await sheetOfRecording(asked)
    expect(sheet.parts[0]).not.toHaveProperty('cymbal')
    expect(playing.notes).toHaveLength(tune.length)
  })

  test('is no chord that is surely read, though its lows are cut away and as many lines ring over it', async () => {
    const piece = await pieceOf({
      ...{ tempo: 60, parts: { pad: { sound: 'high-pass-saw-veil' } } },
      sections: { A: { bars: 1, play: { pad: '[C4 E4 G4]:4' } } },
    })
    const { audio } = await renderPiece(piece)
    const { playing, isCymbal } = readTake({ audio })
    expect(isCymbal).toBeUndefined()
    expect(playing.chords.map(({ symbol }) => symbol)).toEqual(['C'])
    expect(playing.notes).not.toEqual([])
  })

  test('is known by the ear where no name says what it is', async () => {
    const { part, said } = await partOf('Take 14')
    expect(part).toMatchObject({ cymbal: 'heard', notes: [], chords: [] })
    expect(said).toBe(
      'top (Take 14): written, 4 strokes: 4 of closed hat. ' +
        'It rings on many lines at once, as a cymbal does, and has no note.',
    )
  })

  test('is known in a file that is so long that no more is read of it than is played', async () => {
    const [sound] = ride.channels
    const long = new Float32Array(61 * ride.sampleRate)
    long.set(sound)
    const { part } = await partOf('Take 19', { ...ride, channels: [long] })
    expect(part).toMatchObject({ cymbal: 'heard', notes: [], chords: [] })
  })

  test('has none of what was read in it, where it was made as one and is no drum by its name', async () => {
    const chord = take(1.5, (sec) => {
      const line = (note: number): number =>
        Math.sin(2 * Math.PI * 440 * 2 ** ((note - 69) / 12) * sec) * Math.exp(-2 * sec)
      return 0.2 * Math.min(1, sec / 0.002) * (line(60) + line(64) + line(67))
    })
    const read = await partOf('Take 17', chord, {}, { role: 'pad' })
    expect(read.said).toContain('each stroke plays')
    const { part, said } = await partOf('Take 17', chord, { isCymbal: true }, { role: 'pad' })
    expect(part).toMatchObject({ cymbal: 'known', notes: [], chords: [] })
    expect(said).not.toContain('each stroke plays')
    expect(said).toMatch(/It is a cymbal and has no note\.$/)
  })

  test.each([
    ['A3', 220],
    ['A1', 55],
  ])('is known by how it begins, though what is left of it reads as an %s', async (_, hz) => {
    const long = cymbalOf({ seconds: 5 })
    // This is faint beside the stroke, and dies away so slowly that it is alone in the end.
    const left = take(5, (sec) => {
      const line = (n: number): number =>
        10 ** ((-3 * n) / 20) * Math.sin(2 * Math.PI * hz * n * sec)
      return 0.007 * 10 ** (-sec / 20) * (line(1) + line(2) + line(3) + line(4))
    })
    const both = left.channels[0].map((value, n) => value + long.channels[0][n])
    const { part } = await partOf('Take 18', { ...left, channels: [both] })
    expect(part).toMatchObject({ cymbal: 'heard', notes: [], chords: [] })
  })

  test('leaves the note of a low drum under it', async () => {
    const drum = take(3, (sec) => {
      const fades = Math.min(1, sec / 0.005) * Math.exp(-1.5 * sec)
      return 0.5 * fades * Math.sin(2 * Math.PI * 65.4 * sec)
    })
    const both = drum.channels[0].map((value, n) => 0.5 * value + 1.5 * ride.channels[0][n])
    const { part } = await partOf('Take 16', { ...drum, channels: [both] })
    expect([...new Set(part.notes.map(({ note }) => Math.round(note)))]).toEqual([36])
    expect(part).not.toHaveProperty('cymbal')
  })

  test('is none of a bar that rings on its note, whatever its role', async () => {
    const { part, said } = await partOf('Take 15', bar)
    expect(part).not.toHaveProperty('cymbal')
    expect([...new Set(part.notes.map(({ note }) => Math.round(note)))]).toEqual([75])
    expect(said).toMatch(/It rings on D#5\.$/)
  })

  test('of one recording alone is the same', async () => {
    const asked = { id: 'one', title: 'One', audio: ride }
    const heard = await sheetOfRecording(asked)
    expect(heard.sheet.parts[0]).toMatchObject({ cymbal: 'heard', notes: [], chords: [] })
    expect(heard.playing).toMatchObject({ notes: [], chords: [] })
    const known = await sheetOfRecording({ ...asked, note: 70, isCymbal: true })
    expect(known.sheet.parts[0]).toMatchObject({ cymbal: 'known', notes: [], chords: [] })
    expect(known.sheet.parts[0]).not.toHaveProperty('struck')
    expect(known.playing).toMatchObject({ notes: [], chords: [] })
  })
})

describe('a stroke of a cymbal', () => {
  /** A noise with a body that dies away, struck twice: as full as a crash is, and a snare. */
  const random = seededRandom(5, 'a crash')
  let body = 0
  const full = take(3, (sec) => {
    const since = sec % 1.5
    body += 0.15 * (2 * random() - 1 - body)
    return 1.5 * body * Math.min(1, since / 0.002) * Math.exp(-6 * since)
  })
  const strokesOf = async (title: string, isCymbal?: boolean) => {
    const { sheet, playing } = await sheetOfRecording({ id: 'one', title, audio: full, isCymbal })
    return {
      heard: playing.strokes.map(({ drums, drumsDb }) => [drums, drumsDb.length]),
      told: sheet.parts[0].strokes.map(({ drum, key }) => [drum, key]),
    }
  }

  test('is one of that and no snare where it is known to be of one', async () => {
    const snare = [['snare'], 1]
    expect(await strokesOf('Take 20')).toEqual({
      ...{ heard: [snare, snare] },
      told: [
        ['snare', 38],
        ['snare', 38],
      ],
    })
    const cymbal = [['cymbal'], 1]
    expect(await strokesOf('Crash 2', true)).toEqual({
      ...{ heard: [cymbal, cymbal] },
      told: [
        ['cymbal', 49],
        ['cymbal', 49],
      ],
    })
  })

  test('is as sure as it is by itself, since that nothing has a note under it is known', async () => {
    const { playing } = await sheetOfRecording({ id: 'one', title: 'One', audio: full })
    const doubted: Playing = { ...playing, sure: 0 }
    const [{ sure }] = doubted.strokes
    expect(sure).toBeGreaterThan(0.5)
    expect(strokesOfCymbal({ ...doubted, strokes: [doubted.strokes[0]] }, 'Splash').sure).toBe(sure)
    expect(strokesOfCymbal({ ...doubted, strokes: [] }, 'Splash').sure).toBe(0)
  })

  test('of a hat is open or closed, as it is heard', async () => {
    const { playing } = await sheetOfRecording({ id: 'one', title: 'One', audio: full })
    const [stroke] = playing.strokes
    const heard = (...drums: DrumHeard[]): Playing => ({
      ...playing,
      strokes: [{ ...stroke, drums, drumsDb: drums.map(() => -3), levelDb: -2 }],
    })
    const those = (its: Playing) => its.strokes.map(({ drums, drumsDb }) => [drums, drumsDb])
    expect(those(strokesOfCymbal(heard('open hat'), 'Hat 3'))).toEqual([[['open hat'], [-3]]])
    expect(those(strokesOfCymbal(heard('snare', 'hat'), 'Hat 3'))).toEqual([[['hat'], [-2]]])
    expect(those(strokesOfCymbal(heard('hat'), 'Ride 3'))).toEqual([[['cymbal'], [-2]]])
  })
})

describe('a recording of several strokes', () => {
  test('has the note of a bar that is struck after a cymbal', () => {
    const { sampleRate } = bar
    const sound = new Float32Array(3 * sampleRate)
    sound.set(cymbalOf({ seconds: 1.5 }).channels[0])
    sound.set(bar.channels[0], 2 * sampleRate)
    const read = readTake({ audio: { channels: [sound], sampleRate } })
    expect(read).not.toHaveProperty('isCymbal')
    expect(read.playing.notes.map(({ note }) => Math.round(note))).toContain(75)
  })
})
