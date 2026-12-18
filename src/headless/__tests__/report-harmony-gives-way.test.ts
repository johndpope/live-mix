// Two parts that rub, and which of the two has to give way: the one that lies
// further outside the music around it. Where no chord is written that is what
// the others play, and what was recorded stays as it is where it can.

import { describe, expect, it } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type PartHeard } from '../report/harmony-scene'
import { type MadeTone, partKnown, section, timeOf, toldOf } from './harmony-support'
import { recording } from './piece-support'

/** What each problem of some parts says is to be done, and which part it is put down to. */
async function changesIn(chords: string, play: JsonObject): Promise<string[]> {
  const { problems } = await toldOf(section(chords, play, { key: 'F major' }))
  return problems.map(({ parts = [], how }) => `${parts.at(0)}: ${how}`)
}

describe('of two notes that rub', () => {
  it('the one outside the key gives way, where a wrong note makes another scale of all that is played', async () => {
    // The E flat over F could be of a key with one flat more, as long as nobody asks which is written.
    const play: JsonObject = {
      keys: '[F3 A3]:4 | [F3 D4]:4 | [A3 C4 F4]:4 | [F3 A3 C4 Eb4]:4',
      voice: 'D4:3 r:1 | C4:2 F4:2 | A4:4 | E4:2 A4:2',
      bass: 'D2:4 | Bb1:4 | D2:4 | F2:2 A2:2',
    }
    expect(await changesIn('Dm | Bb | Dm | F', play)).toEqual([
      'keys: Write D4 or G4 for Eb4 in A, bar 4, beat 1',
    ])
  })

  it('the one that comes to a chord that is held gives way, where none is written', async () => {
    // F and A over a D are of D minor for half a bar, and so they are with a B flat over them.
    const play: JsonObject = { keys: '[F3 A3]:4', voice: 'F4:2 Bb4:2', bass: 'D2:4' }
    expect(await changesIn('', play)).toEqual(['voice: Write A4 or C5 for Bb4 in A, bar 1, beat 3'])
  })
})

describe('of a recording and a note that is written beside it', () => {
  const loop = recording('a-loop', {
    ...{ seconds: 8, loop: { seconds: 8, tempo: 120, beats: 16, key: null, hits: true } },
  })
  /** What is told of that recording, which sounds these tones, and of a tune and a bass over it. */
  async function toldBeside(
    its: readonly MadeTone[] | PartHeard,
    play: JsonObject,
    over: JsonObject = {},
  ): Promise<string[]> {
    const parts = {
      ...{ loop: { sound: 'a-loop' }, tune: { sound: 'flute' }, bass: { sound: 'sub-bass' } },
    }
    const sections = { A: { bars: 4, play: { loop: { hold: true }, ...play } } }
    const { problems } = await toldOf({ parts, sections, ...over }, { loop: its }, loop)
    return problems.map(({ parts: [name] = [], how }) => `${name}: ${how}`)
  }
  /** F, B flat, C and A minor in one recording, softer than what is played over it, with another third to the C. */
  const four = (third = 52): MadeTone[] =>
    [
      [53, 57, 60],
      [53, 58, 62],
      [third, 55, 60],
      [52, 57, 60],
    ].flatMap((notes, bar) => notes.map((note): MadeTone => [note, 4 * bar, 4, { gain: 0.05 }]))
  const bass = 'F2:4 | Bb1:4 | C2:4 | A2:4'

  it.each<JsonObject>([{}, { key: 'F major' }])(
    'the note gives way, although it makes another chord of what is heard, with %j',
    async (key) => {
      // An F over A and C makes F major of them, and the E of the recording is of the scale alone.
      const over = (tune: string): Promise<string[]> => toldBeside(four(), { bass, tune }, key)
      expect(await over('A4:4 | F4:4 | G4:4 | F4:4')).toEqual([
        'tune: Write E4 or G4 for F4 in A, bar 4, beat 1',
      ])
      expect(await over('A4:4 | F4:4 | G4:4 | E4:4')).toEqual([])
    },
  )

  it('the recording gives way where it is not of the scale, and the note is', async () => {
    const tune = 'A4:4 | F4:4 | E4:4 | A4:4'
    expect(await toldBeside(four(51), { bass, tune }, { key: 'F major' })).toEqual([
      'loop: Leave out beats 8 to 12 of its recording, or take another one',
    ])
  })

  it('a drum gives way that rings beside a bass, although it is of the scale', async () => {
    const rings = [0, 4, 8, 12].map((beat): MadeTone => [33, beat, 2])
    const told = await toldBeside(partKnown('loop', rings, timeOf(''), true), {
      ...{ tune: '[F4 Bb4 D5]:16', bass: 'Bb1:16' },
    })
    expect(told.map((each) => each.split(':')[0])).toEqual(['loop'])
  })
})
