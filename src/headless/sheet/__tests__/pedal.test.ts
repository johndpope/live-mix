// What a sheet says of a pedal: where it comes up in words, and in a MIDI file
// the pedal itself beside notes that are as long as they are written, so that
// a piano in another program plays what was meant.

import { afterAll, beforeAll, describe, expect, test } from 'vitest'

import { type JsonObject, type JsonValue } from '../../../core/json'
import { setAssetReader } from '../../../dsp/assets'
import { pianoOf } from '../../__tests__/pedal-support'
import { pieceOf, recording, STRICT, take, tone } from '../../__tests__/piece-support'
import { readAssetsFromSource } from '../../__tests__/support'
import { midiOf } from '../midi'
import { sheetOf } from '../piece'
import { sheetText } from '../text'
import { type Sheet, type SheetFoot, type SheetNote } from '../types'
import { note, notesIn, part, pedalIn, readMidi, secondsAt, sheet } from './support'

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const BEAT = 960

const sheetFrom = async (document: JsonObject): Promise<Sheet> => sheetOf(await pieceOf(document))
/** The sheet of a piano over four bars of chords, C, F, G and C, with its foot on the pedal so. */
const piano = (pedal: JsonValue, more: JsonObject = {}): Promise<Sheet> =>
  sheetFrom(pianoOf(pedal, {}, more))
/** The first part of its file. */
const trackOf = (of: Sheet) => readMidi(midiOf(of)).tracks[1]

/** A foot that is on these beats this far down, at two beats a second. */
const footOf = (...points: readonly (readonly [beat: number, depth: number])[]): SheetFoot[] =>
  points.map(([beat, depth]) => ({ beat, atSec: beat / 2, depth }))
const under = (foot: SheetFoot[], ...notes: SheetNote[]): Sheet =>
  sheet({ parts: [part({ notes, pedal: { up: [], foot } })] })

describe('a pedal in the text of a sheet', () => {
  const lineOf = (of: Sheet): string | undefined =>
    sheetText(of)
      .split('\n')
      .find((line) => line.startsWith('keys ('))

  test('is told by where it comes up', async () => {
    expect(lineOf(await piano('chords'))).toMatch(
      /^keys \(.*\): written, 16 notes, .* Its pedal is up every 4 beats in A, and what is let go while that is down rings on\.$/,
    )
    expect(lineOf(await piano('down'))).toContain('Its pedal is never up in A, and what')
  })

  test('is told of a sound that was recorded on one key as of an instrument', async () => {
    const takes = () => Promise.resolve([take(3, tone(261.63, 0.2))])
    const document = pianoOf('chords', {}, { parts: { keys: { sound: 'c4', pedal: 'chords' } } })
    const its = await sheetOf(
      await pieceOf(document, recording('c4', { seconds: 3, note: 60, takes }, { role: 'chords' })),
    )
    expect(lineOf(its)).toContain('Its pedal is up every 4 beats in A, and what')
    expect(pedalIn(trackOf(its)).filter(([, depth]) => depth === 127)).toHaveLength(4)
  })

  test('is not told of a part that uses none', async () => {
    expect(lineOf(await piano('off'))).not.toContain('pedal')
  })
})

describe('a pedal in the file of a sheet', () => {
  test.each([
    ['has a pedal of its own', 'felt-piano'],
    ['has none, and whose notes ring on for it', 'tine-piano'],
  ])('goes beside notes as long as they are written, for one that %s', async (_, sound) => {
    const track = trackOf(await piano('chords', { parts: { keys: { sound, pedal: 'chords' } } }))
    // Each of the sixteen is a beat long, however long it rings.
    expect(notesIn(track).map(([at, end]) => [at, end])).toEqual(
      Array.from({ length: 16 }, (_, n) => [n * BEAT, (n + 1) * BEAT]),
    )
    // It is up with the first stroke of each bar, down a moment later, and up for good at the end.
    const moves = pedalIn(track)
    const [ups, downs] = [0, 127].map((depth) => moves.filter(([, is]) => is === depth))
    expect(ups.slice(0, -1).map(([at]) => at / BEAT)).toEqual([0, 4, 8, 12])
    expect(downs.map(([at]) => Math.floor(at / BEAT))).toEqual([0, 4, 8, 12])
    for (const [at] of downs) expect((at / BEAT) % 4).toBeLessThan(0.5)
    expect(moves.at(-1)?.[1]).toBe(0)
  })

  test('comes up once all that it holds has died away, and never does where the piece goes round', async () => {
    // Its last note is struck half a second before the end of eight, and dies away over eight more.
    const once = await piano('chords')
    const file = readMidi(midiOf(once))
    const last = pedalIn(file.tracks[1]).at(-1) ?? []
    expect(secondsAt(file, last[0])).toBeCloseTo(7.5 + 8, 3)
    const round = pedalIn(trackOf(await piano('chords', { loop: true })))
    expect(round.at(-1)?.[1]).toBe(127)
    expect(round.every(([at]) => at < 16 * BEAT)).toBe(true)
  })

  test('is as deep as it goes, on the channel of its part', async () => {
    const half = await piano({ change: 'bars', depth: 0.5 })
    // Half of 127 is 63.5.
    expect(new Set(pedalIn(trackOf(half)).map(([, depth]) => depth))).toEqual(new Set([0, 64]))
    const second = sheet({
      parts: [
        part({ notes: [note(0, 1, 72)] }),
        part({ notes: [note(0, 1, 48)], pedal: { up: [], foot: footOf([0, 1], [4, 0]) } }),
      ],
    })
    expect(pedalIn(readMidi(midiOf(second)).tracks[2])).toEqual([
      [0, 127, 2],
      [4 * BEAT, 0, 2],
    ])
  })

  test.each([
    ['three parts have one', [2, 16, 19], [1, 1, 1]],
    // One channel is left for the three that are too many and for the parts without one.
    [
      'more parts have one than can be alone',
      Array.from({ length: 17 }, (_, i) => i + 1),
      [...Array<number>(14).fill(1), 6, 6, 6],
    ],
  ])(
    'has a channel for its part alone, where there are more parts than channels and %s',
    (_, footed: readonly number[], onIt: readonly number[]) => {
      const parts = Array.from({ length: 20 }, (_, i) =>
        part({
          ...{ name: `p${i}`, notes: [note(0, 1, 60)] },
          ...(footed.includes(i) && { pedal: { up: [], foot: footOf([0, 1], [4, 0]) } }),
        }),
      )
      const [, ...tracks] = readMidi(midiOf(sheet({ parts }))).tracks
      const channels = tracks.map((track) => notesIn(track)[0][4])
      const feet = footed.map((at) => pedalIn(tracks[at])[0][2])
      expect(feet).toEqual(footed.map((at) => channels[at]))
      expect(feet.map((foot) => channels.filter((channel) => channel === foot).length)).toEqual(
        onIt,
      )
      // None is left empty, and the drums have the tenth.
      expect([...new Set(channels)].sort((a, b) => a - b)).toEqual(
        Array.from({ length: 16 }, (_, i) => i + 1).filter((channel) => channel !== 10),
      )
    },
  )

  test('comes up before what ends and begins on its tick', () => {
    const [track] = [
      trackOf(under(footOf([0, 1], [4, 0], [4.2, 1]), note(0, 4, 48), note(4, 4, 50))),
    ]
    const there = track.filter(({ at }) => at === 4 * BEAT).map(({ status }) => status >> 4)
    // The controller, the key that is let go, and the one that is struck.
    expect(there).toEqual([11, 8, 9])
  })

  test('catches a note that is written too short for that while it is changed', () => {
    const foot = footOf([0, 1], [4, 0], [4.3, 1])
    const track = trackOf(under(foot, note(0, 1, 48), note(4, 0.1, 50), note(6, 0.1, 52)))
    expect(notesIn(track).map(([at, end]) => [at / BEAT, end / BEAT])).toEqual([
      [0, 1],
      // Until the pedal is down again. One that is struck under it is let go as it is written.
      [4, 4.3],
      [6, 6.1],
    ])
  })

  test('is none for drums, which ring out by themselves', async () => {
    const { parts } = await sheetFrom({
      ...{ feel: STRICT, parts: { kit: { sound: 'drum-kit' } } },
      sections: { A: { bars: 1, play: { kit: { kick: 'x... .... x... ....' } } } },
    })
    expect(parts[0].pedal).toBeUndefined()
  })
})
