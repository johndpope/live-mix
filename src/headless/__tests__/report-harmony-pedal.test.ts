// A pedal and the tones that ring on under it. Such a tone is in the way for
// as long as its pedal is down and no longer, which is known before anything is
// rendered. Its note is right, so what is told is that the pedal comes up, and
// that is told once.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { changePiece } from '../piece/change'
import { type Problem } from '../report/types'
import { BOTH } from './harmony-both'
import { STRICT } from './piece-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 40_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

interface Told {
  /** What is wrong with the tones. */
  readonly problems: readonly Problem[]
  /** Which of the parts is told of for its pedal besides. */
  readonly muddy: readonly string[]
}

/** A bar of F that ends on its root, and one of C with its third a half step under that, twice. */
const F_AND_C = 'A2:3 F3:1 | [C3 E3]:4 | A2:3 F3:1 | [C3 E3]:4'
/** An electric piano, whose notes are held on for it by whoever plays them. */
const piano = (pedal: JsonValue, play: JsonValue = F_AND_C, more: JsonObject = {}): JsonObject => ({
  ...{ tempo: 120, key: 'C major', feel: STRICT },
  parts: { keys: { sound: 'tine-piano', pedal } },
  sections: { A: { bars: 4, chords: 'F | C | F | C', play: { keys: play } } },
  ...more,
})

describe.each(BOTH)('a tone that its pedal holds on, %s', (_, tellOf) => {
  const toldOf = async (document: JsonObject): Promise<Told> => {
    const { problems, remarks } = await tellOf(document)
    return { problems, muddy: remarks.map(({ said }) => said) }
  }

  it('is told where it rubs with the harmony after it, and once', async () => {
    const { problems, muddy } = await toldOf(piano('down'))
    expect(problems).toMatchObject([
      {
        code: 'clash_in_part',
        parts: ['keys'],
        said: expect.stringMatching(
          /^two notes of "keys" rub: F3 beside E3, a half step apart, for 4\.\d beats in A, bar 2, beat 1 \(0:02\), and in 1 more place: A, bar 4, beat 1 \(0:06\)$/,
        ),
        how: 'Only its pedal holds that on: "chords" lets it up where the harmony changes',
        try: { parts: { keys: { pedal: 'chords' } } },
      },
    ])
    // The A2 that rings on beside it is let go by the same change.
    expect(muddy).toEqual([])
  })

  it('is told where it is only a colour of the chord that comes', async () => {
    const struck = 'r:3 [E3 G3 C4]:1 | [F3 A3 D4]:4'
    /** What is told where an E is held on under an F, an A and a D, and what is to be done. */
    const told = async (chords: string, pedal: string, keys: JsonValue): Promise<unknown> => {
      const sections = { A: { bars: 2, chords, play: { keys } } }
      const { problems } = await toldOf(piano(pedal, '', { key: 'F major', sections }))
      return problems.map(({ said, try: change }) => [said.slice(0, said.indexOf(', for')), change])
    }
    const rub = 'two notes of "keys" rub: E3 beside F3, a half step apart'
    const up = { parts: { keys: { pedal: 'chords' } } }
    expect(await told('Am7 | Bbmaj7', 'down', struck)).toEqual([[rub, up]])
    expect(await told('Am7 | Bbmaj7', 'chords', struck)).toEqual([])
    // This one has an E of its own, and this one goes on.
    expect(await told('Am7 | Fmaj7', 'down', struck)).toEqual([])
    expect(await told('Dm | Dm', 'down', struck)).toEqual([])
    // A finger that stays on the E for two beats of the next chord means it.
    const comes = ['F3', 'A3', 'D4'].map((note) => [4, 4, note])
    const held = { notes: [[1, 5, 'E3'], [3, 1, 'G3'], [3, 1, 'C4'], ...comes] }
    expect(await told('Am7 | Bbmaj7', 'off', held)).toEqual([])
  })

  it('is gone with the change that is told', async () => {
    const [{ try: change = {} }] = (await toldOf(piano('down'))).problems
    const { document } = changePiece(piano('down'), change)
    expect(await toldOf(document)).toEqual({ problems: [], muddy: [] })
  })

  it.each(['chords', 'off'])('is none where the pedal is %s', async (pedal) => {
    expect(await toldOf(piano(pedal))).toEqual({ problems: [], muddy: [] })
  })

  it('is told as well of an instrument that has a pedal of its own', async () => {
    const felt = (pedal: JsonValue): JsonObject =>
      piano(pedal, F_AND_C, { parts: { keys: { sound: 'felt-piano', pedal } } })
    const { problems, muddy } = await toldOf(felt('down'))
    expect(problems.map(({ code, try: change }) => [code, change])).toEqual([
      ['clash_in_part', { parts: { keys: { pedal: 'chords' } } }],
    ])
    expect(muddy).toEqual([])
    expect(await toldOf(felt('chords'))).toEqual({ problems: [], muddy: [] })
  })

  it('is told for its low tones where none of the higher ones rubs', async () => {
    const { problems, muddy } = await toldOf(piano('down', 'F2:1 C4:3 | C3:1 E4:3 | F2:4 | C3:4'))
    expect(problems).toEqual([])
    expect(muddy).toEqual([
      expect.stringContaining('F2 under C (A, bar 2, beat 1) and F2 under C (A, bar 4, beat 1)'),
    ])
  })

  it('has its key let go sooner where that is still down as the pedal goes down again', async () => {
    const notes = [
      ...[
        [0, 3, 'A2'],
        [3, 1.6, 'F3'],
      ],
      ...[
        [4, 4, 'C3'],
        [4, 4, 'E3'],
      ],
    ]
    const { problems } = await toldOf(piano('bars', { notes }))
    expect(problems.map(({ code, how, try: change }) => [code, how, change])).toEqual([
      [
        'clash_in_part',
        'Its key is still down as its pedal goes down again, so it rings on: let it go with the change, by a "hold" of 1 or less or a shorter note',
        undefined,
      ],
    ])
  })

  it('is changed in the one section in which its pedal does not come up', async () => {
    const sections = {
      A: { bars: 2, chords: 'F | C', play: { keys: 'A2:3 F3:1 | [C3 E3]:4' } },
      B: { like: 'A', pedal: { keys: 'down' } },
    }
    const { problems } = await toldOf(piano('chords', '', { sections, form: 'A B' }))
    expect(problems.map(({ try: change }) => change)).toEqual([
      { sections: { B: { pedal: { keys: 'chords' } } } },
    ])
  })

  it('is told at the start of a piece that goes round, over whose end it rings', async () => {
    const sections = {
      A: { bars: 2, chords: 'C | F', play: { keys: '[C3 E3]:4 | A2:3 F3:1' } },
    }
    const { problems, muddy } = await toldOf(piano('down', '', { loop: true, sections }))
    expect(problems.map(({ code, at }) => [code, at?.[0].bar, at?.[0].beat])).toEqual([
      ['clash_in_part', 1, 1],
    ])
    expect(muddy).toEqual([])
  })
})
