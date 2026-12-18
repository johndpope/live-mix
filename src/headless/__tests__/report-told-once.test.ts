// One fault is told once. What is written shows some of what is wrong with a
// note, and what is heard shows more of it: the other tone, the place, and the
// change that answers it. So where both have found the same note, the first is
// silent, and it speaks where nothing was heard. A piece that is only checked
// goes by the same.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { TONE_FRAME } from '../report/tones'
import { BOTH, inShort } from './harmony-both'
import { partWritten, timeOf, toldOf } from './harmony-support'
import { STRICT } from './piece-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 40_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

/** A piece in C major whose parts sound for as long as their keys are down, a bar for each of its chords. */
const inC = (
  chords: string,
  play: Readonly<Record<string, string>>,
  lead = 'flute',
): JsonObject => ({
  ...{ tempo: 120, key: 'C major', feel: STRICT },
  parts: { keys: { sound: 'organ', role: 'chords' }, lead: { sound: lead, role: 'lead' } },
  sections: { A: { bars: chords.split('|').length, chords, play } },
})
/** The same where no chord is written. */
const unnamed = (bars: number, play: Readonly<Record<string, string>>): JsonObject => ({
  ...inC('C', {}),
  sections: { A: { bars, play } },
})
const C_TWICE = '[C4 E4 G4]:4 | [C4 E4 G4]:4'
/** The same with no fifth, and with no third. */
const NO_G = '[C4 E4]:4 | [C4 E4]:4'
const NO_E = '[C4 G4]:4 | [C4 G4]:4'

/** What stands in brackets is only worth a look. */
const TOLD: readonly (readonly [what: string, document: JsonObject, told: readonly string[]])[] = [
  [
    'a note outside chord and key, a half step beside one that sounds',
    inC('C | C', { keys: C_TWICE, lead: 'G5:4 | Ab4:4' }),
    ['clash'],
  ],
  [
    'such a note that is held where it rubs with nothing',
    inC('C | C', { keys: NO_G, lead: 'G5:4 | Ab4:4' }),
    ['tone_outside'],
  ],
  [
    'such a note that is gone before it is heard to be wrong',
    inC('C | C', { keys: NO_G, lead: 'G5:4 | Ab4:.5 G4:3.5' }),
    ['(wrong_notes)'],
  ],
  [
    'such a note that only leads to the next, beside one that sounds',
    inC('C | C', { keys: C_TWICE, lead: 'G5:4 | D#5:.5 E5:3.5' }),
    ['(wrong_notes)'],
  ],
  [
    'such a note that a line passes by half steps, beside one that sounds',
    inC('C | C', { keys: C_TWICE, lead: 'G5:4 | E5:1 D#5:1 D5:2' }),
    [],
  ],
  [
    'such a note that it passes so, where it rubs with nothing',
    inC('C | C', { keys: NO_E, lead: 'G5:4 | E5:1 D#5:1 D5:2' }),
    [],
  ],
  [
    'such a note that it comes to by a whole step, beside one that sounds',
    inC('C | G', { keys: '[C4 E4 G4]:4 | [D4 G4 B4]:4', lead: 'G5:4 | F5:1 D#5:1 E5:2' }),
    ['clash'],
  ],
  [
    'a note outside the key that is of no chord there, where none is written',
    unnamed(2, { keys: NO_G, lead: 'G5:4 | Ab4:.5 G4:3.5' }),
    ['(wrong_notes)'],
  ],
  [
    'such a note that another part plays with it',
    unnamed(2, { keys: '[C4 E4]:4 | [C4 E4 Ab4]:.5 [C4 E4]:3.5', lead: 'G5:4 | Ab4:.5 G4:3.5' }),
    [],
  ],
  [
    'a half step over a note of the chord that sounds',
    inC('C | C', { keys: C_TWICE, lead: 'G5:4 | F4:4' }),
    ['clash'],
  ],
  [
    'a half step over one that is only written',
    inC('C | C', { keys: NO_E, lead: 'G5:4 | F4:4' }),
    ['(rubbing_notes)'],
  ],
  [
    'a half step over one that sounds, which falls to it',
    inC('C | C', { keys: C_TWICE, lead: 'G5:4 | F5:1 E5:3' }),
    [],
  ],
  [
    'such a one that the line leaps to',
    inC('C | C', { keys: C_TWICE, lead: 'C5:4 | F5:1 E5:3' }),
    [],
  ],
  [
    'half steps down low in one part',
    inC('C | F', { keys: '[C2 C#2]:4 | [F2 F#2]:4' }),
    ['clash_in_part'],
  ],
  ['thirds down there', inC('C | F', { keys: '[C2 E2]:4 | [F2 A2]:4' }), ['(low_thirds)']],
  [
    'one of each',
    inC('C | F', { keys: '[C2 C#2]:4 | [F2 A2]:4' }),
    ['clash_in_part', '(low_thirds)'],
  ],
  [
    'a note that is held through the chords, right beside one of them',
    inC(
      'C | G | G | C',
      {
        keys: '[C4 E4 G4]:4 | [D4 G4 B4]:4 | [D4 G4 B4]:4 | [C4 E4 G4]:4',
        lead: 'C5:4 | C5:4 | C5:4 | C5:4',
      },
      'organ',
    ),
    ['(close_tones)'],
  ],
]

describe.each(BOTH)('of all that could name one note, %s,', (_, tellOf) => {
  it.each(TOLD)('%s is told by one', async (_what, document, told) => {
    expect(inShort(await tellOf(document))).toEqual(told)
  })

  it.each([
    ['struck at once', { keys: '[D4 F#4 A4 C5]:4 | [C4 E4 G4]:4', lead: 'A5:2 F#5:2 | G5:4' }],
    ['broken into its notes', { keys: 'D3:.5 A3 F#4 C5 F#4 A3 F#4 C5 | [C4 E4 G4]:4' }],
  ])(
    'a chord of another key is told by none where nobody wrote which it is, %s',
    async (_how, play) => {
      expect(inShort(await tellOf(unnamed(2, play)))).toEqual([])
    },
  )

  it('a note that is written twice, and heard to rub once, is told with that', async () => {
    const { problems, remarks } = await tellOf(
      inC('C | C', { keys: '[C4 E4]:4 | [C4 E4 G4]:4', lead: 'Ab4:4 | Ab4:4' }),
    )
    expect(problems.map(({ said }) => said)).toEqual([
      expect.stringMatching(
        /^"lead" rubs with "keys": G#4 beside G4, .* in A, bar 2, beat 1 \(0:02\), and 1 more of its tones is outside chord and scale$/,
      ),
    ])
    expect(remarks).toEqual([])
  })

  it('two notes that rub for a bar are one place, though an organ sounds each in two octaves', async () => {
    const { problems } = await tellOf(inC('C | C', { keys: C_TWICE, lead: 'G5:4 | F4:4' }))
    expect(problems.map(({ said }) => said)).toEqual([
      expect.stringMatching(
        /^"lead" rubs with "keys": F4 beside E4, .* in A, bar 2, beat 1 \(0:02\)$/,
      ),
    ])
  })

  it('a low note whose key is still down as the pedal goes down again is told by one', async () => {
    /** A piano that strikes an A on that beat and holds it for less than half a beat into B flat. */
    const held = (from: number): JsonObject => ({
      ...{ tempo: 72, feel: STRICT, parts: { keys: { sound: 'felt-piano', pedal: 'chords' } } },
      sections: {
        A: {
          ...{ bars: 2, chords: 'Am | Bb' },
          play: {
            keys: {
              notes: [
                [from, 4.4 - from, 'A2', 110],
                ...['E3', 'C4'].map((name) => [0, 3.8, name, 70]),
                ...['Bb3', 'D4', 'F4'].map((name) => [4, 3.8, name, 70]),
              ],
            },
          },
        },
      },
    })
    expect(inShort(await tellOf(held(2)))).toEqual(['clash_in_part'])
    // Struck at the start it is too soft by then to be told by more than what is written.
    expect(inShort(await tellOf(held(0)))).toEqual(['(muddy_pedal)'])
  })
})

it.each([
  ['another one', 'Ab4:.5 G5:3.5', [68, 79]],
  ['the next one of its line, which another part plays as well', 'D#5:.5 E5:3.5', [75, 76]],
])('a wrong note that only rings on beside %s has no reason by that', async (_, line, its) => {
  const document = inC('C', { keys: 'r:.5 [C4 E4 G4]:3.5', lead: line })
  const time = timeOf('C', { bars: 1, key: 'C major' })
  const lead = partWritten(
    'lead',
    [
      [its[0], 0, 1.5],
      [its[1], 0.5, 3.5],
    ],
    time,
  )
  // It is let go when the chord comes, and is heard for another beat.
  const [wrong, right] = lead.tones
  const tones = [{ ...wrong, down: time.secondsAt(0.5) / TONE_FRAME }, right]
  const { problems, slips } = await toldOf(document, { lead: { ...lead, tones } })
  expect([...problems, ...slips].map(({ code }) => code)).toEqual(['wrong_notes'])
})
