// A recording that holds several strokes, struck by notes or steps: each of
// them starts all of it again. It is told once for each part, with what plays
// it otherwise, and so is not what goes round as often as it is struck, nor
// what somebody said is one note.

import { describe, expect, it } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { madeId } from '../../library/__tests__/made-sounds'
import { issueLine } from '../issues'
import { checkPiece } from '../piece/check'
import { type PartSound } from '../piece/format'
import { type Shelf, shelfSound } from '../piece/shelf'
import { finderOf, recording } from './piece-support'
import { libraryOf, listed } from './tools-support'

const every = (apart: number, count: number): number[] =>
  Array.from({ length: count }, (_, n) => n * apart)

/** Four bars at 120 BPM, struck on every beat. */
const LOOP = recording('porch', {
  ...{ seconds: 8, onsetsSec: every(0.5, 16), note: 62 },
  loop: { tempo: 120, beats: 16, seconds: 8, hits: true },
})
/** Three knocks, and where a file ends something is heard now and then. */
const KNOCKS = recording(
  'door',
  { seconds: 1.4, onsetsSec: [0, 0.45, 0.93, 1.38] },
  { role: 'percussion' },
)

const song = (play: JsonValue, sound: PartSound, more: JsonObject = {}): JsonObject => ({
  ...{ title: 'A test', tempo: 120, parts: { a: sound.id } },
  sections: { A: { bars: 4, play: { a: play } } },
  ...more,
})

/** What is said of the part itself, and not of how its text was read. */
async function told(document: JsonObject, sound: PartSound): Promise<string[]> {
  const { issues, piece } = await checkPiece(document, { finder: finderOf(sound) })
  expect(piece).toBeDefined()
  return issues.filter(({ path }) => path === 'parts.a').map(issueLine)
}

describe('a recording of several strokes that is struck', () => {
  it('is told once of a loop, with what lets it run, cuts it and makes an instrument of it', async () => {
    const play = 'D4:1 F4:1 A4:2 | D4:4 | r:4 | r:4'
    expect(await told(song(play, LOOP), LOOP)).toEqual([
      'parts.a: "porch" is a loop of 16 beats, and each of the 4 notes here starts all of it again: "hold": true lets it run, {"cut": "0-4"} plays a piece of it, make_instrument makes an instrument of its strokes, and label_sound with "loop": false says that it is one note',
    ])
    // However often the section comes, it is one line.
    expect(await told(song(play, LOOP, { form: 'A A A' }), LOOP)).toHaveLength(1)
  })

  it('is told of one that is struck once and holds more than that, with its first stroke alone', async () => {
    expect(await told(song('x... x... x... x...', KNOCKS), KNOCKS)).toEqual([
      'parts.a: "door" holds 3 strokes, at 0, 0.45 and 0.93 s, and each of the 16 notes here starts all of them again: {"cut": "0s-0.45s"} plays the first alone, "hold": true lets it run, make_instrument makes an instrument of its strokes, and label_sound with "loop": false says that it is one note',
    ])
  })

  it('is told of a loop that has not nearly gone round, and of what is short however rarely it is struck', async () => {
    // Ten of its sixteen beats.
    const more = { sections: { A: { bars: 5, play: { a: 'D4:10 D4:10' } } } }
    expect(await told(song('', LOOP, more), LOOP)).toHaveLength(1)
    // Two seconds from one note to the next: all three knocks are over by then, and each note has all three.
    const [said] = await told(song('x... .... .... ....', KNOCKS, { form: 'A A' }), KNOCKS)
    expect(said).toContain('each of the 8 notes here starts all of them again')
  })

  it('counts a chord as one stroke, and a phrase that is played higher as over sooner', async () => {
    const rolled = song('[D4 F4]:16', LOOP, { feel: { roll: 25 } })
    expect(await told(rolled, LOOP)).toEqual([])
    // Its last stroke is at 6 s, and an octave higher that is 3 s after the first: four seconds later it is over.
    const phrase = recording('phrase', { seconds: 7, onsetsSec: every(0.5, 13), note: 60 })
    expect(await told(song('C4:8 C4:8', phrase), phrase)).toHaveLength(1)
    expect(await told(song('C5:8 C5:8', phrase), phrase)).toEqual([])
  })

  it('is let be where a loop goes round once for each, and where it is struck once', async () => {
    expect(await told(song('D4:16', LOOP), LOOP)).toEqual([])
    expect(await told(song('D4:16', LOOP, { form: 'A A' }), LOOP)).toEqual([])
    // A second on every beat: the loop is over long before the next note.
    expect(await told(song('D4:16', LOOP, { tempo: 60, form: 'A A' }), LOOP)).toEqual([])
    expect(await told(song({ hold: true }, LOOP), LOOP)).toEqual([])
    expect(await told(song('0-4 0-4', LOOP), LOOP)).toEqual([])
    expect(await told(song({ cut: '0s-.45s', at: [0, 1, 2] }, KNOCKS), KNOCKS)).toEqual([])
  })

  it('is let be where its strokes are one: a clap, a flam, and what is only its end', async () => {
    for (const onsetsSec of [[0], [0, 0.02, 0.05], [0, 0.3], [0, 0.3, 0.39], [0, 0.06, 0.12]]) {
      const hit = recording('hit', { seconds: 0.4, onsetsSec }, { role: 'snare' })
      expect(await told(song('x...', hit), hit), String(onsetsSec)).toEqual([])
    }
    // A long take that is played again when it is over has as many strokes, and is a phrase.
    const phrase = recording('phrase', { seconds: 7, onsetsSec: every(0.5, 13), note: 60 })
    expect(await told(song('C4:16', phrase, { form: 'A A' }), phrase)).toEqual([])
    expect(await told(song('C4:8 C4:8', phrase), phrase)).toHaveLength(1)
  })

  it('is let be once somebody said that it is one note', async () => {
    const id = madeId(1)
    const library = libraryOf({
      '/sounds': [
        listed('Porch 120bpm loop.wav', {
          number: 1,
          seconds: 8,
          heard: { onsetsSec: every(0.5, 16) },
        }),
      ],
    })
    const shelf: Shelf = { ...library, missing: () => Promise.resolve(null) }
    const play = { ...song('x... x... x... x...', LOOP), parts: { a: id } }
    const said = async (): Promise<string[]> => {
      const { piece, issues } = await checkPiece(play, {
        finder: {
          find: async (asked) => (await shelfSound(shelf, asked)) ?? { wrong: `has no ${asked}` },
        },
      })
      expect(piece).toBeDefined()
      return issues.filter(({ path }) => path === 'parts.a').map(issueLine)
    }
    expect((await said()).filter((line) => line.includes('starts all of it'))).toHaveLength(1)
    await library.correct(id, { by: 'model', loop: false })
    expect((await said()).filter((line) => line.includes('starts all of'))).toEqual([])
  })
})
