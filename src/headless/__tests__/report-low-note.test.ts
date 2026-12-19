// The low note of the last chord that stops before the rest of it. The sounds
// are plain tones that last for as long as they are held: one at C2, and one at
// 1000 Hz, whatever key is struck. Two low tones that begin together are in
// step, so what one of them leaves when it ends is reckoned from their levels.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { noteFrequency } from '../../dsp/note-frequency'
import { type PartSound } from '../piece/format'
import { type Role } from '../piece/roles'
import { type Remark } from '../report'
import { heardPiece } from '../report/heard'
import { lowNoteStops } from '../report/low-note'
import { measureSound } from '../report/measure'
import { UNTOLD } from '../report/told'
import { recording, STRICT, take, tone } from './piece-support'
import { type Made, problemsIn, Reporter } from './report-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 60_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const held = (id: string, role: Role, note: number, at: (sec: number) => number): PartSound =>
  recording(id, { seconds: 10, note, takes: () => Promise.resolve([take(10, at)]) }, { role })

const C2 = tone(noteFrequency(36), 0.3)
const HIGH = tone(1000, 0.1)

const reporter = new Reporter(
  held('low', 'bass', 36, C2),
  held('fading', 'bass', 36, (sec) => C2(sec) * 10 ** (-sec / 2)),
  held('high', 'pad', 60, HIGH),
  held('swelling', 'pad', 60, (sec) => HIGH(sec) + (sec > 4.6 ? C2(sec) : 0)),
  recording(
    'wash',
    { seconds: 10, isCymbal: true, takes: () => Promise.resolve([take(10, HIGH)]) },
    { role: 'texture' },
  ),
  recording(
    'tick',
    { seconds: 0.02, takes: () => Promise.resolve([take(0.02, tone(9000, 0.1))]) },
    { role: 'percussion' },
  ),
)

const CHORD = '[C4 E4 G4]:16'

/** Eight seconds of a chord, with a low note under half of it. */
const last = (play: JsonObject = {}, more: JsonObject = {}): JsonObject => ({
  ...{ tempo: 120, feel: STRICT, mix: { loudness: -24 } },
  parts: { bass: 'low', pad: 'high', other: { sound: 'low', level: -8 }, tick: 'tick' },
  sections: { A: { bars: 4, play: { bass: 'C2:8 r:8', pad: CHORD, ...play } } },
  ...more,
})

const saidIn = ({ report }: Made): Remark | undefined =>
  report.remarks.find(({ code }) => code === 'low_note_stops')

const saidOf = async (document: JsonObject): Promise<Remark | undefined> =>
  saidIn(await reporter.of(document))

describe('the low note of the last chord', () => {
  it('is said to stop before the rest, and is not once it is as long as is named', async () => {
    const made = await reporter.of(last())
    const { said = '', parts, at } = saidIn(made) ?? {}
    expect(said).toMatch(
      /^"bass" lets go of C2 under the last chord, the rest of which rings on for 4\.\d s, and what lies from 30 to 120 Hz falls by \d\d dB more than that rest: write that note 8 beats longer, or end the others with it$/,
    )
    expect(parts).toEqual(['bass'])
    expect(at).toMatchObject([{ seconds: 4, bar: 3 }])
    const longer = { sections: { A: { play: { bass: 'C2:16' } } } }
    expect(saidIn(await reporter.changed(made.document, longer))).toBeUndefined()
  })

  it('stops where what is left down there lies 10 dB lower and more', async () => {
    const left = (level: number): JsonObject =>
      last(
        { other: 'C2:16' },
        { parts: { bass: 'low', pad: 'high', other: { sound: 'low', level } } },
      )
    // One that is 8 dB softer than another lies 11 dB under the two of them together, and one that
    // is 5 dB softer 9. So low a tone is a little louder at one moment than at the next.
    expect((await saidOf(left(-8)))?.said).toMatch(/ falls by 1[12] dB more /)
    expect(await saidOf(left(-5))).toBeUndefined()
  })

  it('stops by so much more than the rest does in the same moment', async () => {
    // One low tone is left that is 8 dB softer than the other, so all that lies down there falls by
    // 11. Where what lies over it is turned down by 10 at that moment, the ground hardly goes.
    const play = { bass: 'C2:8 r:8', pad: CHORD, other: 'C2:16' }
    const under = (moves: JsonObject): JsonObject =>
      last({}, { sections: { A: { bars: 4, play, moves } } })
    expect((await saidOf(under({})))?.said).toMatch(/ falls by 1[12] dB more /)
    const down = [
      [0, 0],
      [7.8, 0],
      [8.2, -10],
    ]
    expect(await saidOf(under({ 'pad.level': down }))).toBeUndefined()
  })

  it('is over once the pedal lets go of it, and is told by how much its key is to be held longer', async () => {
    const pedal = {
      bass: [
        [0, 1],
        [8, 0],
      ],
    }
    const play = { bass: 'C2:1 r:15', pad: CHORD }
    const parts = { bass: { sound: 'organ', role: 'bass' }, pad: 'high' }
    const made = await reporter.of(last({}, { parts, sections: { A: { bars: 4, play, pedal } } }))
    expect(saidIn(made)).toMatchObject({ at: [{ seconds: 4 }] })
    expect(saidIn(made)?.said).toContain(': write that note 15 beats longer, ')
    const longer = { sections: { A: { play: { bass: 'C2:16' } } } }
    expect(saidIn(await reporter.changed(made.document, longer))).toBeUndefined()
  })

  it('is the last to be struck where only a noise comes after it', async () => {
    const tick = { steps: `${'.'.repeat(48)}x${'.'.repeat(15)}` }
    const parts = { bass: 'low', pad: 'high', tick: { sound: 'tick', role: 'effect' } }
    expect((await saidOf(last({ tick }, { parts })))?.parts).toEqual(['bass'])
  })

  it('is low by what is heard where its piece tunes it, and is called by the key that is written', async () => {
    const { rendered, document } = await reporter.of(last({ bass: 'C3:8 r:8' }))
    const heard = heardPiece(rendered, document, measureSound({ audio: rendered.audio }))
    const tuned = (by: number): string[] =>
      lowNoteStops(heard, { ...UNTOLD, tunedBy: (part) => (part === 'bass' ? by : 0) }).map(
        ({ its }) => its.said,
      )
    expect(tuned(0)).toEqual([])
    expect(tuned(-12)).toEqual([
      expect.stringMatching(/^"bass" lets go of C3 under the last chord/),
    ])
  })

  it('is not said to stop where it is told to be another note, which comes first', async () => {
    const over = (low: string): JsonObject => ({
      ...{ tempo: 100, key: 'A minor', feel: STRICT },
      parts: { bass: 'sub-bass', pad: { sound: 'organ', role: 'pad' } },
      sections: {
        A: {
          ...{ bars: 3, chords: 'F | Am | Am' },
          play: { bass: `F1:4 | ${low}:4 | r:4`, pad: '[A3 C4 F4]:4 | [A3 C4 E4]:8' },
        },
      },
    })
    const [right, wrong] = [await reporter.of(over('A1')), await reporter.of(over('Bb1'))]
    expect(problemsIn(right.report)).toEqual([])
    expect(saidIn(right)?.said).toContain('"bass" lets go of A1 under the last chord')
    expect(problemsIn(wrong.report)).toEqual(['clash bass'])
    expect(saidIn(wrong)).toBeUndefined()
  })

  it.each<[string, JsonObject, JsonObject?]>([
    ['is held for less than a second', { bass: 'C2:1.8 r:14.2' }],
    ['is no low one', { bass: 'C3:8 r:8' }],
    ['lies under one other key alone', { pad: 'C4:16' }],
    ['ends with the rest, or so shortly before it', { pad: '[C4 E4 G4]:10.6 r:5.4' }],
    [
      'ends with the rest, whose room rings on',
      { pad: '[C4 E4 G4]:8 r:8' },
      {
        parts: { bass: 'low', pad: { sound: 'high', send: { hall: 6 } } },
        spaces: { hall: { device: 'plate-reverb', params: { decay: 0.95 } } },
      },
    ],
    [
      'ends with the rest, over which a cymbal rings on',
      { pad: '[C4 E4 G4]:8 r:8', wash: 'C4:16' },
      { parts: { bass: 'low', pad: 'high', wash: 'wash' } },
    ],
    ['comes back by itself', {}, { parts: { bass: 'low', pad: 'swelling' } }],
    ['dies away while it is held', {}, { parts: { bass: 'fading', pad: 'high' } }],
    ['is not the last to be struck', { tick: { steps: `${'.'.repeat(48)}x${'.'.repeat(15)}` } }],
    ['is followed by the first one', {}, { loop: true }],
  ])('is not said to stop where it %s', async (_, play, more) => {
    expect(await saidOf(last(play, more))).toBeUndefined()
  })
})
