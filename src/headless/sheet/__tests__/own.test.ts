// The sheet of a piece that is played on a person's own instrument and on a kit
// of theirs, both made of recordings: its notes are the ones that are heard, and
// its drums have their names, each for as long as the others leave it.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../../core/json'
import { setAssetReader } from '../../../dsp/assets'
import {
  CLOSED,
  type Drum,
  KICK,
  type Kit,
  kitOf,
  OPEN,
  pieceWith,
  RINGS_SEC,
  steady,
} from '../../__tests__/kit-support'
import { readAssetsFromSource } from '../../__tests__/support'
import { midiOf } from '../midi'
import { sheetOf } from '../piece'
import { sheetText } from '../text'
import { type Sheet, type SheetPart } from '../types'
import { notesIn, readMidi } from './support'

vi.setConfig({ testTimeout: 60_000 })
beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const hzOf = (note: number): number => 440 * 2 ** ((note - 69) / 12)

/** A piano of three recordings, each of which is played on the keys around its own. They sound so many semitones over that. */
const pianoOf = (over: number): Promise<Kit> => {
  const recordings = [
    [48, 'C3'],
    [60, 'C4'],
    [72, 'C5'],
  ] as const
  const keys: readonly Drum[] = recordings.map(([note, name]) =>
    steady(`Attic/Piano ${name}.wav`, hzOf(note + over), 3),
  )
  const ranges = ['lokey=36 hikey=53', 'lokey=54 hikey=65', 'lokey=66 hikey=84']
  return kitOf(
    ranges.map((range, i) => `${range} pitch_keycenter=${recordings[i][0]}`),
    keys,
    'Attic piano',
  )
}

const sheetFrom = async (kit: Kit, play: JsonObject | string): Promise<Sheet> =>
  sheetOf(
    await pieceWith(
      {
        parts: { it: { sound: kit.id } },
        sections: { A: { bars: 2, play: { it: play } } },
      },
      kit,
    ),
  )

const heights = ({ notes }: SheetPart): number[] => notes.map(({ note }) => Math.round(note))

describe('an instrument of their own', () => {
  it('has the notes that its keys are written with where its recordings are on them', async () => {
    const sheet = await sheetFrom(await pianoOf(0), 'E3:1 G3 C4 E4 | [G4 C5]:4')
    const [part] = sheet.parts
    expect(heights(part)).toEqual([52, 55, 60, 64, 67, 72])
    expect(part.strokes).toEqual([])
    expect(sheetText(sheet)).toContain('\nit: E3:1 G3:1 C4:1 E4:1 | [G4 C5]:4')
  })

  it('has those that are heard where its recordings are not, and says so', async () => {
    const sheet = await sheetFrom(await pianoOf(1), 'E3:1 G3 C4 E4 | [G4 C5]:4')
    const [part] = sheet.parts
    expect(heights(part)).toEqual([53, 56, 61, 65, 68, 73])
    expect(part.notes.map(({ from }) => from.is === 'written' && from.key)).toEqual([
      ...[52, 55, 60, 64, 67, 72],
    ])
    expect(sheetText(sheet)).toContain('Its keys sound a note 1 semitone over their own.')
  })
})

describe('a kit of their own', () => {
  // An open hat that the closed one ends after half a second, and one that nothing ends.
  const steps: JsonObject = {
    ...{ kick: 'x... .... x... .... | x... .... x... ....' },
    ...{ 'open hat': 'x... .... .... .... | x... .... .... ....' },
    ...{ 'closed hat': '.... x... .... .... | .... .... .... ....' },
  }

  it('has its drums by their names, each for as long as the others leave it', async () => {
    const sheet = await sheetFrom(await kitOf(), { steps })
    const [{ notes, strokes }] = sheet.parts
    expect(notes).toEqual([])
    const hats = strokes.filter(({ drum }) => drum !== 'kick')
    expect(hats.map(({ drum, key, beat }) => [drum, key, beat])).toEqual([
      ['open hat', OPEN, 0],
      ['closed hat', CLOSED, 1],
      ['open hat', OPEN, 4],
    ])
    const [ended, , rings] = hats
    expect(ended.durSec).toBeCloseTo(0.5, 6)
    expect(rings.durSec).toBeCloseTo(RINGS_SEC, 6)
    expect(sheetText(sheet).split('\n').slice(-3)).toEqual([
      ...['it kick: x... .... x... ....', 'it open hat: x... .... .... ....'],
      'it closed hat: .... x... .... .... | .... .... .... ....',
    ])
  })

  it('is on the channel of the drums in a MIDI file, by the keys that others know them by', async () => {
    const sheet = await sheetFrom(await kitOf(), { steps })
    const { tracks, division } = readMidi(midiOf(sheet))
    expect(tracks).toHaveLength(2)
    const strokes = notesIn(tracks[1])
    expect(new Set(strokes.map(([, , key]) => key))).toEqual(new Set([KICK, CLOSED, OPEN]))
    expect(new Set(strokes.map(([, , , , channel]) => channel))).toEqual(new Set([10]))
    // A drum is struck there and not held, however long it rings.
    expect(Math.max(...strokes.map(([at, until]) => until - at))).toBe(division / 4)
  })
})
