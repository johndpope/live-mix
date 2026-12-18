// How loud a note comes to be says whether it is heard to rub: by how hard its
// key goes down, by the range that its part is given, by the hand that plays it,
// and by the swell of what is held. All of it is known before anything is rendered.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { BOTH, inShort } from './harmony-both'
import { STRICT } from './piece-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 30_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

/** A pianist who strikes each note as hard as it is written, and does nothing else but go deep. */
const DEEP: JsonObject = {
  ...{ hand: 'piano', lead: 0, spread: 0, voice: 0, contour: 0 },
  ...{ bend: 0, close: 0, length: 0 },
}

describe.each(BOTH)('a note that lies a half step beside a chord, %s', (_, toldOf) => {
  /** What is told of an E flat over D minor whose key goes down so hard, in a part of such a range. */
  const struck = async (hard: number, more: JsonObject = {}): Promise<string[]> =>
    inShort(
      await toldOf({
        ...{ tempo: 120, feel: STRICT, key: 'D minor' },
        parts: { keys: { sound: 'tine-piano' }, voice: { sound: 'flute', ...more } },
        sections: {
          A: {
            ...{ bars: 4, chords: 'Dm | Dm | Dm | Dm' },
            play: {
              keys: Array.from({ length: 4 }, () => '[D4 F4 A4]:4').join(' | '),
              voice: {
                notes: [
                  ...[
                    [0, 4, 'A4', 110],
                    [4, 4, 'F4', 110],
                  ],
                  ...[
                    [8, 3, 'Eb4', hard],
                    [12, 4, 'A4', 110],
                  ],
                ],
              },
            },
          },
        },
      }),
    )

  it('is told where it is struck softly, and not in a part whose soft notes go under', async () => {
    expect(await struck(40)).toEqual(['clash'])
    expect(await struck(40, { range: 12 })).toEqual(['clash'])
    // It is outside the chord and the key all the same, as anybody can read.
    expect(await struck(40, { range: 48 })).toEqual(['(wrong_notes)'])
    expect(await struck(110, { range: 48 })).toEqual(['clash'])
  })

  it('is told by how hard it is struck in the end, where a hand plays that goes deep', async () => {
    const behind: JsonObject = { sound: 'felt-piano', level: -12 }
    expect(await struck(50, behind)).toEqual(['clash'])
    // It is struck softer than it is meant, and that key is softer for it than most instruments are.
    const deep: JsonObject = { ...behind, performing: DEEP }
    expect(await struck(50, deep)).toEqual(['(wrong_notes)'])
    expect(await struck(110, deep)).toEqual(['clash'])
  })

  it('is told where it is held, and not once it has gone down to nothing', async () => {
    const held = async (more: JsonObject = {}): Promise<string[]> =>
      inShort(
        await toldOf({
          ...{ tempo: 120, feel: STRICT, key: 'G minor' },
          parts: { keys: { sound: 'tine-piano' }, voice: { sound: 'bowed-string' } },
          sections: {
            A: {
              ...{ bars: 4, chords: 'Cm | Cm | Cm | Dm', ...more },
              play: {
                keys: '[C4 G4]:4 | [C4 G4]:4 | [C4 G4]:4 | [D4 F4 A4]:4',
                voice: 'Eb4:15 r:1',
              },
            },
          },
        }),
      )
    expect(await held()).toEqual(['clash'])
    const down = { 'voice.dynamics': ['fff', 'fff', 'ppp', 'ppp'] }
    expect(await held({ moves: down })).toEqual([])
  })
})
