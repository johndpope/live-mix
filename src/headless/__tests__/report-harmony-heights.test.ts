// A recording that is played in several sections, or cut into several pieces in
// one, has a height in each of them. Where one of those is wrong it is that one
// which is moved, and the others stay as they are.

import { describe, expect, it } from 'vitest'
import { type JsonObject, type JsonValue } from '../../core/json'
import { type MadeTone, toldOf } from './harmony-support'
import { recording } from './piece-support'

/** A loop of two bars at 120 BPM with nothing in it: what sounds there is said by each test. */
const hum = recording('hum', {
  seconds: 4,
  loop: { seconds: 4, tempo: 120, beats: 8, key: null, hits: true },
})

/** Four bars of D minor in which that loop plays under a chord that is held, and sections of the same after it. */
const under = (...hums: readonly JsonValue[]): JsonObject => ({
  key: 'D minor',
  parts: { hum: { sound: 'hum' }, keys: { sound: 'tine-piano' } },
  sections: Object.fromEntries(
    hums.map((play, i) => [
      'ABC'.charAt(i),
      { bars: 4, chords: 'Dm | Dm | Dm | Dm', play: { hum: play, keys: '[D4 F4 A4]:16' } },
    ]),
  ),
})

/** D, F, A and D over two bars, so many half steps higher, from a beat on. */
const sung = (beat: number, by = 0): MadeTone[] =>
  [62, 65, 69, 62].map((note, i) => [note + by, beat + 2 * i, 2] as const)

/** One note, struck again every two beats from a beat on. */
const held = (note: number, beat: number, beats: number): MadeTone[] =>
  Array.from({ length: beats / 2 }, (_, i) => [note, beat + 2 * i, 2] as const)

const cut = (at: number, semitones?: number): JsonObject => ({
  ...{ cut: '0-8', at },
  ...(semitones !== undefined && { semitones }),
})

/** What is told of that loop: how it is mended, and what the document is to say of it instead. */
async function mended(document: JsonObject, heard: readonly MadeTone[]) {
  const { problems } = await toldOf(document, { hum: heard }, hum)
  return problems.map(({ code, how, try: change }) => ({ code, how, change }))
}

describe('a recording that is out of tune', () => {
  it('in one of its sections is moved there, and stays as it is in the others', async () => {
    const heard = [...sung(0, 0.4), ...sung(8, 0.4), ...sung(16), ...sung(24)]
    expect(await mended(under({ cut: '0-8', semitones: 0.4 }, { cut: '0-8' }), heard)).toEqual([
      {
        code: 'out_of_tune',
        how: 'Moved by -0.4 semitones in A it lies where the others do',
        change: { sections: { A: { play: { hum: { cut: '0-8', semitones: 0 } } } } },
      },
    ])
  })

  it('in one of the cuts of a section is moved in that one', async () => {
    const heard = [...sung(0), ...sung(8, 0.4)]
    expect(await mended(under([cut(0), cut(8, 0.4)]), heard)).toEqual([
      {
        code: 'out_of_tune',
        how: 'Moved by -0.4 semitones in the cut at beat 8 of A it lies where the others do',
        change: { sections: { A: { play: { hum: [cut(0), cut(8, 0)] } } } },
      },
    ])
  })
})

describe('a loop whose section holds a text that is none of its pieces', () => {
  const heard = [...sung(0, 0.4), ...sung(8, 0.4)]
  const [code, how] = ['out_of_tune', 'Moved by -0.4 semitones it lies where the others do']
  const riff = { motifs: { riff: 'D4:8 D4:8' } }

  it.each(['x...............', '(x...............)*2', 'riff', 'bass'])(
    'is given no change that a document refuses where it is started by %s',
    async (play) => {
      const none = 'It needs -0.4 semitones, which nothing of it sets: give it another sound'
      expect(await mended({ ...riff, ...under(play) }, heard)).toEqual([
        { code, how: none, change: undefined },
      ])
      // The pieces that are laid beside that stay where they are as well.
      expect(await mended({ ...riff, ...under(['0-8 0-8', play]) }, heard)).toEqual([
        { code, how: none, change: undefined },
      ])
    },
  )

  it.each(['off', ['off']])('is left at rest where that says %j', async (rest) => {
    const change = { sections: { A: { play: { hum: { cut: '0-8 0-8', semitones: -0.4 } } } } }
    expect(await mended(under('0-8 0-8', rest), heard)).toEqual([{ code, how, change }])
  })

  it('is cut where that lets it run, however the word is written', async () => {
    const change = { sections: { A: { play: { hum: { cut: '0-8', semitones: -0.4 } } } } }
    expect(await mended(under('hold'), heard)).toEqual([{ code, how, change }])
    expect(await mended(under('Hold'), heard)).toEqual([{ code, how, change }])
  })
})

describe('a recording that rubs', () => {
  it('in one of the cuts of a section is moved in that one', async () => {
    const heard = [...sung(0, 1), ...sung(8)]
    expect(await mended(under([cut(0, 1), cut(8)]), heard)).toEqual([
      {
        code: 'clash',
        how: 'Its tones fit what the others play 1 semitone down in the cut at beat 0 of A',
        change: { sections: { A: { play: { hum: [cut(0, 0), cut(8)] } } } },
      },
    ])
  })

  it('in all of the cuts of a section is moved as a whole', async () => {
    const heard = [...sung(0, 1), ...sung(8, 1)]
    expect(await mended(under([cut(0, 1), cut(8, 1)]), heard)).toEqual([
      {
        code: 'clash',
        how: 'Its tones fit what the others play 1 semitone down',
        change: { sections: { A: { play: { hum: [cut(0, 0), cut(8, 0)] } } } },
      },
    ])
  })

  it('in one of its cuts is moved to where another lies, though both would fit further away', async () => {
    // Both would fit 2 semitones up, as F and E.
    const heard = [...held(75, 0, 8), ...held(74, 8, 8)]
    expect(await mended(under([cut(0, 1), cut(8)]), heard)).toEqual([
      {
        code: 'clash',
        how: 'Its tones fit what the others play 1 semitone down in the cut at beat 0 of A',
        change: { sections: { A: { play: { hum: [cut(0, 0), cut(8)] } } } },
      },
    ])
  })

  it('in two of its cuts is moved to where the third lies, and not to where the other rubs', async () => {
    // The first would fit where the second lies, as E, and the second where the first does, as F.
    const short = (at: number, semitones: number): JsonObject => ({ cut: '0-4', at, semitones })
    const heard = [...held(75, 0, 4), ...held(78, 4, 4), ...held(74, 8, 4)]
    expect(await mended(under([short(0, 3), short(4, 4), short(8, 0)]), heard)).toEqual([
      {
        code: 'clash',
        how: 'Its tones fit what the others play 3 semitones down and 4 semitones down in the cuts at beats 0 and 4 of A',
        change: { sections: { A: { play: { hum: [short(0, 0), short(4, 0), short(8, 0)] } } } },
      },
    ])
  })

  it('and is out of tune as well is put right by one change, which answers both', async () => {
    // A half step and 20 cents too high in A and 20 cents in B, and in C as it should be.
    const at = (semitones: number): JsonObject => ({ cut: '0-8', semitones })
    const heard = [0, 8, 16, 24, 32, 40].flatMap((beat, i) => sung(beat, [1.2, 0.2, 0][i >> 1]))
    const change = { sections: { A: { play: { hum: at(0) } }, B: { play: { hum: at(0) } } } }
    expect(await mended(under(at(1.2), at(0.2), at(0)), heard)).toEqual([
      {
        code: 'clash',
        how: 'Its tones fit what the others play 1 semitone down. The change tunes it by -0.2 semitones as well',
        change,
      },
      {
        code: 'out_of_tune',
        how: 'The change that answers its clash puts it in tune as well',
        change,
      },
    ])
  })
})
