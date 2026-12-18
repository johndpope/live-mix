// The sheet of a piece that is performed. A hand moves each of its notes and
// bends the clock of all of them, so a sheet that went by the tempo as it is
// written would have every note of its file somewhere else than it is heard.

import { afterAll, beforeAll, describe, expect, test } from 'vitest'

import { type JsonObject } from '../../../core/json'
import { setAssetReader } from '../../../dsp/assets'
import { pieceOf, recording, take, tone } from '../../__tests__/piece-support'
import { readAssetsFromSource } from '../../__tests__/support'
import { type PartSound } from '../../piece'
import { timelineOf } from '../../piece/clock'
import { perform } from '../../piece/perform'
import { midiOf } from '../midi'
import { sheetOf } from '../piece'
import { notesIn, readMidi, secondsAt } from './support'

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const LINE = 'C5:1 D5:1 E5:1 G5:1 | A5:2 G5:2 | F5:1 E5:1 D5:1 C5:1 | D5:4'

/** Four bars of a line over held notes, twice, at 90 beats a minute, played by a hand. */
const song = (section: JsonObject = {}, more: JsonObject = {}): JsonObject => ({
  ...{ key: 'C major', tempo: 90, performing: true },
  parts: { keys: 'felt-piano', low: { sound: 'organ', role: 'pad' } },
  sections: {
    A: { bars: 4, play: { keys: LINE, low: 'C3:4 | F3:4 | D3:4 | G3:4' }, ...section },
  },
  form: 'A A',
  ...more,
})

/** The second at which each note of the first part is heard, and the one it has in the file of its sheet. */
async function secondsOf(document: JsonObject, ...sounds: readonly PartSound[]) {
  const piece = await pieceOf(document, ...sounds)
  const [{ notes }] = perform(piece, timelineOf(piece))
  const sheet = await sheetOf(piece)
  const file = readMidi(midiOf(sheet))
  return {
    ...{ sheet, file, heard: notes.map(({ atSec }) => atSec) },
    written: notesIn(file.tracks[1]).map(([at]) => secondsAt(file, at)),
  }
}

/** Every tempo of a file, with the beat of the file from which it is that. */
const tempi = ({ tracks, division }: ReturnType<typeof readMidi>): (readonly number[])[] =>
  tracks[0].filter(({ kind }) => kind === 0x51).map(({ at, bytes }) => [at / division, ...bytes])

describe('the sheet of a piece that is performed', () => {
  test.each([
    ['', {}],
    [', after a pickup', { pickup: 3, play: { keys: `G4:1 A4:1 B4:1 | ${LINE}` } }],
    [', while the tempo goes from one to another', { tempo: [96, 72] }],
  ])('has each note in its file where it is heard%s', async (_, section) => {
    const { heard, written } = await secondsOf(song(section))
    // Eleven notes or more, twice.
    expect(written.length).toBeGreaterThanOrEqual(22)
    expect(written).toHaveLength(heard.length)
    heard.forEach((second, i) => expect(Math.abs(written[i] - second)).toBeLessThan(0.001))
  })

  test('has it there too where one part is performed over another that is not', async () => {
    // What lies behind the rest keeps no time, so the hand may give and take.
    const parts = {
      keys: { sound: 'felt-piano', performing: true },
      low: { sound: 'organ', role: 'drone' },
    }
    const { heard, written, file } = await secondsOf(song({}, { performing: false, parts }))
    expect(written).toHaveLength(heard.length)
    heard.forEach((second, i) => expect(Math.abs(written[i] - second)).toBeLessThan(0.001))
    expect(tempi(file).length).toBeGreaterThan(20)
  })

  test('has it there because the clock of the file bends as that of the hand does', async () => {
    const { heard, file } = await secondsOf(song())
    const plain = await secondsOf(song({}, { performing: false, feel: { loose: 0 } }))
    // At one tempo all along the last note would be struck a good part of a second too soon.
    expect(tempi(plain.file)).toHaveLength(1)
    expect(tempi(file).length).toBeGreaterThan(20)
    expect((heard.at(-1) ?? 0) - (plain.heard.at(-1) ?? 0)).toBeGreaterThan(0.1)
  })

  test('tells of no pulse where a loop plays, which keeps one tempo', async () => {
    const hum = recording('hum', {
      ...{ seconds: 8, loop: { seconds: 8, tempo: 90, beats: 12, key: null, hits: true } },
      takes: () => Promise.resolve([take(8, tone(110, 0.2))]),
    })
    const { sheet, file } = await secondsOf(
      song(
        {},
        {
          parts: { keys: 'felt-piano', low: { sound: 'organ', role: 'pad' }, hum: 'hum' },
          sections: {
            A: { bars: 4, play: { keys: LINE } },
            B: { bars: 4, play: { keys: LINE, hum: { hold: true } } },
          },
          form: 'A B',
        },
      ),
      hum,
    )
    expect(sheet.sections.map(({ pulse }) => pulse !== undefined)).toEqual([true, false])
    // From the sixteenth beat on it is that of 90 beats a minute: 666,667 microseconds each.
    expect(tempi(file).filter(([beat]) => beat >= 16)).toEqual([[16, 0x0a, 0x2c, 0x2b]])
  })

  test('has a section that comes again as it is played then, and not as it was the first time', async () => {
    const { heard, written } = await secondsOf(song({}, { feel: { loose: 1 } }))
    const half = heard.length / 2
    const [first, second] = [written.slice(0, half), written.slice(half)]
    const steps = (all: readonly number[]): number[] => all.slice(1).map((at, i) => at - all[i])
    const apart = steps(first).map((step, i) => Math.abs(step - steps(second)[i]))
    // No hand does the same twice: some note lies ten milliseconds elsewhere.
    expect(Math.max(...apart)).toBeGreaterThan(0.01)
    // The clock of the file is set anew each quarter of a beat, and goes evenly between two of those.
    heard.forEach((at, i) => expect(Math.abs(written[i] - at)).toBeLessThan(0.003))
  })
})
