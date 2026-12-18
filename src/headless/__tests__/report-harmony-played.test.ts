// Two notes rub where they sound, and not where they are written. A hand bends
// the clock of a piece and moves each of its notes, a part fades over the whole
// of it, and a soft note of one instrument is much softer than that of
// another. A piece that is only checked goes by all of that, as one that is
// rendered does.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { changePiece } from '../piece/change'
import { timelineOf } from '../piece/clock'
import { type Problem } from '../report/types'
import { BOTH } from './harmony-both'
import { pieceOf, STRICT } from './piece-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 60_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const CHORDS = {
  Dm: '[D4 F4 A4]:4',
  Gm: '[D4 G4 Bb4]:4',
  C: '[E4 G4 C5]:4',
  F: '[C4 F4 A4]:4',
}
const BARS = ['Dm', 'Gm', 'C', 'Dm', 'F', 'Dm', 'Dm', 'Dm'] as const
/** Seven bars of a tune. A bar of E flat comes after them, over the D minor that is held there. */
const TUNE = [
  ...['A4:1 D5:1 F5:1 A5:1', 'G5:2 F5:2', 'E5:1 F5:1 G5:1 E5:1', 'D5:4'],
  ...['A5:1 G5:1 F5:1 E5:1', 'D5:2 F5:2', 'D5:4'],
]

/** A tune of eight bars in E flat, at the ends of whose phrases a hand takes its time. */
const OVER_FLATS = [
  ...['G5:1 Bb5:1 D6:1 Bb5:1', 'G5:2 Eb5:2', 'Ab5:1 G5:1 Ab5:1 C6:1', 'F5:4'],
  ...['Bb5:1 G5:1 D6:1 Bb5:1', 'G5:2 Eb5:2', 'C6:1 Ab5:1 G5:1 Eb5:1', 'D5:4'],
].join(' | ')

/** Eight bars at 72 beats a minute, with a wrong note in the last that is struck so hard. */
const song = (voice: JsonObject = {}, more: JsonObject = {}, hard = 90): JsonObject => ({
  ...{ key: 'D minor', tempo: 72, feel: STRICT },
  parts: {
    keys: { sound: 'organ', role: 'chords' },
    voice: { sound: 'flute', role: 'lead', ...voice },
  },
  sections: {
    A: {
      ...{ bars: 8, chords: BARS.join(' | ') },
      play: {
        keys: BARS.map((chord) => CHORDS[chord]).join(' | '),
        voice: [...TUNE, `Eb5:4@${hard}`].join(' | '),
      },
    },
  },
  ...more,
})

describe.each(BOTH)('two notes that rub, %s,', (_, tellOf) => {
  const clashIn = async (document: JsonObject): Promise<Problem | undefined> =>
    (await tellOf(document)).problems.find(({ code }) => code === 'clash')

  it('are told at the time at which a hand has them sound', async () => {
    const document = song({}, { performing: true })
    const [clock, plain] = [timelineOf(await pieceOf(document)), timelineOf(await pieceOf(song()))]
    // The hand has held on to the ends of its phrases: it is there most of a second later.
    expect(plain.secondsAt(28)).toBeCloseTo(23.33, 2)
    expect(clock.secondsAt(28)).toBeGreaterThan(24)
    const [place] = (await clashIn(document))?.at ?? []
    expect(place).toMatchObject({ section: 'A', bar: 8, beat: 1 })
    expect(Math.abs((place.seconds ?? 0) - clock.secondsAt(28))).toBeLessThan(0.15)
    const [byClock] = (await clashIn(song()))?.at ?? []
    expect(Math.abs((byClock.seconds ?? 0) - plain.secondsAt(28))).toBeLessThan(0.15)
  })

  it.each(['flute', 'organ', 'sub-bass'])(
    'are told on the beat they are written on where that is short, though a %s takes a while to be clear',
    async (sound) => {
      // A quarter of a beat is 63 ms at this tempo, and an organ needs 50 of them.
      const low = sound === 'sub-bass'
      const held = low ? '[D2 A2]:4' : '[D5 F5 A5]:4'
      const wrong = low ? 'Eb2' : 'Eb5'
      const { problems } = await tellOf({
        ...{ tempo: 240, key: 'D minor' },
        parts: { keys: { sound: low ? 'tine-piano' : 'organ' }, voice: { sound } },
        sections: {
          A: {
            ...{ bars: 3, chords: 'Dm | Dm | Dm' },
            play: {
              keys: [held, held, held].join(' | '),
              voice: `r:2 ${wrong}:2 | r:1 ${wrong}:3 | ${wrong}:4`,
            },
          },
        },
      })
      const at = problems.find(({ code }) => code === 'clash')?.at ?? []
      expect(new Set(at.map(({ bar, beat }) => `${bar}.${beat}`))).toEqual(
        new Set(['1.3', '2.2', '3.1']),
      )
    },
  )

  /** What is named for the one clash there is. After that change nothing is told any more. */
  const answerTo = async (document: JsonObject): Promise<string | undefined> => {
    const { problems } = await tellOf(document)
    expect(problems.map(({ code }) => code)).toEqual(['clash'])
    const [{ how, try: change = {} }] = problems
    const { document: changed, issues } = changePiece(document, change)
    expect(issues).toEqual([])
    expect((await tellOf(changed)).problems).toEqual([])
    return how
  }

  it.each([
    ['a hand plays it', true, false],
    ['a hand plays it with a tune that slows it down', true, true],
    ['nobody plays it', false, false],
  ])(
    'are parted by the change that is named for a part that follows the chords, where %s',
    async (_who, performing, isSung) => {
      // The D of the last chord lies low, right under the E flat that is held there.
      const row = 'Ebmaj9 | Cm9 | Fm9'
      const document: JsonObject = {
        ...{ key: 'Eb major', tempo: 72, feel: STRICT, performing },
        parts: {
          keys: { sound: 'tine-piano', role: 'chords' },
          voice: { sound: 'organ', role: 'pad' },
          ...(isSung && { tune: { sound: 'flute', role: 'lead' } }),
        },
        sections: {
          A: {
            ...{ bars: 8, chords: `${row} | Bb13 | ${row} | Ebmaj9` },
            play: {
              keys: { follow: 'chords', voices: 3, range: ['G2', 'G4'] },
              voice: 'r | r | r | r | r | r | r | Eb3:4',
              ...(isSung && { tune: OVER_FLATS }),
            },
          },
        },
      }
      expect(await answerTo(document)).toMatch(/^It follows the chords: let it play from /)
    },
  )

  it.each([
    ['tine-piano', 5, 'E2:1 r:2 E2:1', '3 notes of each'],
    ['ember', 3, 'r:1 E2:1 r:1 E2:1', 'from C#3 to C#5'],
  ])(
    'are parted by it for as long as a pedal holds on what the %s has struck',
    async (sound, voices, bass, change) => {
      // It is the F of the chord and the E of the bass, which comes in while that F still rings.
      const document: JsonObject = {
        ...{ key: 'C major', tempo: 72, feel: STRICT },
        parts: {
          keys: { sound, role: 'chords', pedal: 'chords' },
          bass: { sound: 'string-bass', role: 'bass' },
        },
        sections: {
          A: {
            ...{ bars: 2, chords: 'Fmaj7 | Fmaj7' },
            play: {
              keys: { follow: 'arp', rhythm: 'x...x...x...x...', voices, range: ['F2', 'F4'] },
              bass: `${bass} | r:4`,
            },
          },
        },
      }
      expect(await answerTo(document)).toContain(`let it play ${change}, `)
    },
  )

  /** One bar of `Fmaj7` that goes round, with an E3 on its first beat, in which a piano never lifts its pedal. */
  const round = (keys: JsonObject): JsonObject => ({
    ...{ key: 'C major', tempo: 120, feel: STRICT, loop: true },
    parts: {
      keys: { sound: 'tine-piano', role: 'chords', pedal: 'down' },
      bass: { sound: 'string-bass', role: 'bass' },
    },
    sections: { A: { bars: 1, chords: 'Fmaj7', play: { keys, bass: 'E3:1 r:3' } } },
  })

  it('are told of a note that rings over the end of a piece that goes round by how loud it is by then', async () => {
    const struckOn = (beat: number): JsonObject => round({ notes: [[beat, 1, 'F4', 90]] })
    expect((await clashIn(struckOn(3)))?.at).toMatchObject([{ bar: 1, beat: 1 }])
    // Struck a beat sooner it has died away for a second, and lies too far under the bass.
    expect(await clashIn(struckOn(2))).toBeUndefined()
  })

  it('are parted by the smallest change that does it where they ring over that end', async () => {
    // A half step higher it strikes the F as F4 on the third beat, which has died away by the first one.
    const rhythm = 'x...x...x...x...'
    const keys = { follow: 'arp', rhythm, voices: 3, range: ['C3', 'C5'] }
    expect(await answerTo(round(keys))).toContain('let it play from C#3 to C#5, ')
  })

  it('do not where one of them has faded by then, over the whole piece', async () => {
    const fades = (to: number): JsonObject => song({ moves: { level: { from: 0, to } } })
    expect(await clashIn(fades(-60))).toBeUndefined()
    // A part that comes down by a little is still there.
    expect(await clashIn(fades(-4))).toBeDefined()
  })

  it('do not where one of them is struck so softly that nobody hears it beside the other', async () => {
    // With 40 dB from the softest stroke to the hardest it is gone. The flute by itself has far less.
    expect(await clashIn(song({ range: 40 }, {}, 25))).toBeUndefined()
    expect(await clashIn(song({}, {}, 25))).toBeDefined()
  })
})
