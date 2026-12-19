// Chords of what is bowed, blown or sung go over into each other: a voice that
// keeps its note goes on, and what is left is held until the next has come up.
// Here is what is played then and what is not played so, and how loud a section
// of strings is at its bar lines. The piece is in 3/4 at 60, a second a beat.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { renderPiece } from '../piece/render'
import { dbOf, hear, HOP_SEC } from '../piece/series'
import { pieceOf, played } from './piece-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 60_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const BAR = 3
/** Each of these takes 0.8 s to come up, and holds what it leaves for three quarters of that. */
const by = (sound: string, params: JsonObject = {}): JsonObject => ({
  sound,
  params: { attack: 0.8, ...params },
})
const HELD: JsonObject = { follow: 'chords', voices: 3, range: ['C4', 'C5'] }

/** Two sections of two bars. The part is in both, or rests in the second. */
const song = (part: JsonObject, play: JsonObject = HELD, more: JsonObject = {}): JsonObject => ({
  ...{ tempo: 60, meter: '3/4', parts: { a: part } },
  sections: {
    A: { bars: 2, chords: 'C | F', play: { a: play } },
    B: { bars: 2, chords: 'F | G', play: { a: play } },
  },
  ...more,
})

/** Each note of the part, with when it begins and how long it lasts. */
async function notesOf(document: JsonObject): Promise<string[]> {
  const { a } = await played(document)
  return a.notes.map(
    ({ note, atSec, durSec }) => `${note} at ${+atSec.toFixed(3)} for ${+durSec.toFixed(3)}`,
  )
}

/** The same chords where each is struck anew. */
const ANEW = [
  ...['64 at 0 for 3', '67 at 0 for 3', '72 at 0 for 3'],
  ...['65 at 3 for 3', '69 at 3 for 3', '72 at 3 for 3'],
  ...['65 at 6 for 3', '69 at 6 for 3', '72 at 6 for 3'],
  ...['62 at 9 for 3', '67 at 9 for 3', '71 at 9 for 3'],
]
const OVER = [
  // The C is in both chords of the first section, and the next one begins with a chord as well.
  ...['64 at 0 for 3.6', '67 at 0 for 3.6', '72 at 0 for 6.6'],
  ...['65 at 3 for 3.6', '69 at 3 for 3.6'],
  // A section has a stroke of its own. Under the end nothing comes that they could go over into.
  ...['65 at 6 for 3.6', '69 at 6 for 3.6', '72 at 6 for 3.6'],
  ...['62 at 9 for 3', '67 at 9 for 3', '71 at 9 for 3'],
]

describe('chords that go over into each other', () => {
  it('have a voice go on that keeps its note, and hold what is left until the next is there', async () => {
    expect(await notesOf(song(by('chamber-strings')))).toEqual(OVER)
  })

  it.each(['bowed-string', 'horns', 'hand-horn', 'flute', 'clarinet', 'choir'])(
    'are those of %s as well',
    async (sound) => {
      expect(await notesOf(song(by(sound)))).toEqual(OVER)
    },
  )

  it('are written to end where the next begins, which is what the report goes by', async () => {
    const strings = by('chamber-strings')
    // A hand strikes the notes of a chord one after the other, and what is written is the same.
    for (const part of [strings, { ...strings, performing: true }]) {
      const { a } = await played(song(part))
      const lasts = a.notes.map(({ beat, note, writtenSec = 0 }) => [beat, note, writtenSec])
      expect(
        lasts.filter(([beat]) => beat < 2 * BAR).sort(([a1, a2], [b1, b2]) => a1 - b1 || a2 - b2),
      ).toEqual(
        [
          [0, 64, 3],
          [0, 67, 3],
          [0, 72, 6],
          [BAR, 65, 3],
          [BAR, 69, 3],
        ].map((each) => each.map((value) => expect.closeTo(value, 6) as number)),
      )
    }
  })

  it('hold nothing for longer than a quarter of the next one, however slowly that comes up', async () => {
    const slow = await notesOf(song(by('horns', { attack: 6 })))
    expect(slow.slice(0, 3)).toEqual(['64 at 0 for 3.75', '67 at 0 for 3.75', '72 at 0 for 6.75'])
  })

  it('go by the chord that comes next at the end of a section as well', async () => {
    const quick = song(by('horns'))
    const [first, second] = Object.values(quick.sections as JsonObject) as JsonObject[]
    // Each of these is a beat long, and what is left before the first of them is held for a quarter of one.
    const sections = { A: first, B: { ...second, chords: 'Dm G Dm | G' } }
    const its = await notesOf({ ...quick, sections })
    expect(its.slice(3, 5)).toEqual(['65 at 3 for 3.25', '69 at 3 for 3.25'])
  })

  it('end in time where no chord comes after them in their section', async () => {
    const rests = song(by('flute'))
    const [first, second] = Object.values(rests.sections as JsonObject) as JsonObject[]
    const sections = { A: { ...first, bars: 3, chords: 'C | F | N.C.' }, B: second }
    const its = await notesOf({ ...rests, sections })
    expect(its.slice(2, 5)).toEqual(['72 at 0 for 6', '65 at 3 for 3', '69 at 3 for 3'])
  })

  it('end in time where the part rests after them, and go round with a piece that loops', async () => {
    const rests = song(by('flute'))
    const [first, second] = Object.values(rests.sections as JsonObject) as JsonObject[]
    const alone = { ...rests, sections: { A: first, B: { ...second, play: {} } } }
    expect(await notesOf(alone)).toEqual([
      ...['64 at 0 for 3.6', '67 at 0 for 3.6', '72 at 0 for 6'],
      ...['65 at 3 for 3', '69 at 3 for 3'],
    ])
    const round = await notesOf({ ...rests, loop: true })
    expect(round.slice(-3)).toEqual(['62 at 9 for 3.6', '67 at 9 for 3.6', '71 at 9 for 3.6'])
  })
})

describe('chords that are struck anew', () => {
  it.each([
    ['a piano', { sound: 'felt-piano' }],
    ['an organ, which is played from its keys', by('organ')],
    ['a pad', by('dusk')],
    ['a string that is plucked', by('bowed-string', { mode: 0 })],
  ])('are those of %s', async (_, part) => {
    expect(await notesOf(song(part))).toEqual(ANEW)
  })

  it('are those of strings that are told how they are struck, or how long each is held', async () => {
    const told: JsonObject[] = [{ hold: 1 }, { every: BAR }, { rhythm: 'x...........', step: 0.25 }]
    for (const how of told) {
      expect(await notesOf(song(by('chamber-strings'), { ...HELD, ...how }))).toEqual(ANEW)
    }
  })
})

describe('a section of strings with a new chord in every bar', () => {
  /** How far it falls around each of its bar lines under how loud it is in the bars beside it, in dB. */
  async function fallsOf(play: JsonObject): Promise<number[]> {
    const { audio } = await renderPiece(await pieceOf(song(by('chamber-strings'), play)), {
      sliceMs: 0,
    })
    const { power } = hear(audio)
    const rows = (from: number, to: number): number[] =>
      Array.from(power.slice(Math.round(from / HOP_SEC), Math.round(to / HOP_SEC)))
    return [1, 2, 3].map((bar) => {
      const at = bar * BAR
      const beside = [...rows(at - 1.8, at - 0.6), ...rows(at + 1.2, at + 2.4)]
      const usual = beside.reduce((sum, each) => sum + each, 0) / beside.length
      return dbOf(Math.sqrt(Math.min(...rows(at - 0.2, at + 1)) / usual))
    })
  }

  it('has no hole at a bar line, where it has one with each chord struck anew', async () => {
    const [over, anew] = [await fallsOf(HELD), await fallsOf({ ...HELD, hold: 1 })]
    expect(Math.min(...over)).toBeGreaterThan(-6)
    expect(Math.max(...anew)).toBeLessThan(-10)
  })
})
