// What a part loses where each phrase begins with its instrument at rest: how
// loud it is there beside how loud it is in the piece. All that is not the
// instrument's own doing has to be left out of that.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { renderMusic } from '../game/music'
import { HeldRenders } from '../piece/held'
import { RATE, SOUNDS, WIRE } from './game-support'
import { pieceOf, STRICT } from './piece-support'
import { readAssetsFromSource } from './support'

// Whole pieces take their time on a machine that has more to do.
vi.setConfig({ testTimeout: 60_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const RUN = { sampleRate: RATE, sliceMs: 0, held: new HeldRenders() }

/** How far each part of a piece is in a phrase from how loud it is there, where that is most, in dB. */
async function offIn(document: JsonObject): Promise<Record<string, number>> {
  const piece = await pieceOf({ feel: STRICT, loop: true, ...document }, ...SOUNDS, WIRE)
  const { partsDb } = await renderMusic(piece, RUN)
  return Object.fromEntries([...partsDb].map(([name, db]) => [name, Math.abs(db)]))
}

/** Two sections for glass that is sent back to where it began by each new key. */
const turning = (how = ''): Record<string, string> => ({
  a: `C4:2${how} G4:1${how} r:1 | Eb4:1${how} r:1 D4:2${how}`,
  b: `F4:1${how} r:1 Ab4:2${how} | G4:1${how} r:0.5 B3:1${how} r:1.5`,
})

const GLASS: JsonObject = {
  ...{ tempo: 107, parts: { glass: 'turned-time', bell: 'bell' } },
  sections: {
    a: { bars: 2, play: { glass: turning().a, bell: 'C5:4 | E5:4' } },
    b: { bars: 2, play: { glass: turning().b, bell: 'G5:2 D5:2 | C5:4' } },
  },
}

describe('a part in the phrases of a game', () => {
  it.each(['a b', 'a a'])(
    'is far from what it was where its instrument does something to what it still has in it, in %s',
    async (form) => {
      const { glass, bell } = await offIn({ ...GLASS, form })
      expect(glass).toBeGreaterThan(1)
      expect(bell).toBeLessThan(0.1)
    },
  )

  it('is so where a section comes again as well, by more than a hand plays it another way there', async () => {
    const { gong, bell } = await offIn({
      ...{ tempo: 107, loop: false, seed: 1, feel: { loose: 0, touch: 0.2, shape: 0 } },
      ...{ parts: { gong: 'climbing-gong', bell: 'bell' }, form: 'a a' },
      sections: { a: { bars: 1, play: { gong: 'C3:4', bell: 'C5:4' } } },
    })
    expect(gong).toBeGreaterThan(1)
    expect(bell).toBeLessThan(0.1)
  })

  it.each<[string, JsonObject]>([
    [
      'something is held through several of them',
      {
        ...{ parts: { it: 'organ' }, form: 'a b c' },
        sections: {
          a: { bars: 1, play: { it: { hold: 'C4' } } },
          b: { bars: 1, play: { it: { hold: 'C4' } } },
          c: { bars: 1, play: { it: 'F4:2 r:2' } },
        },
      },
    ],
    [
      'what it played in one still rings over the next',
      {
        ...{ parts: { it: { sound: 'long-wire', pedal: 'down' } }, form: 'a b' },
        sections: {
          a: { bars: 1, play: { it: 'C4:4@ff' } },
          b: { bars: 1, play: { it: 'r:2 E4:2@pp' } },
        },
      },
    ],
    [
      'it rests in one, and what a hand played before that still rings there',
      {
        ...{ feel: { loose: 0, touch: 1, shape: 0 }, parts: { it: 'bell' }, form: 'a b a b a b' },
        sections: {
          a: { bars: 1, play: { it: [[3, 4, 'C5']] } },
          b: { bars: 1, play: {} },
        },
      },
    ],
    [
      'a hand strikes the first of the next one before that begins',
      {
        // Twenty milliseconds before it, with this seed.
        ...{ seed: 12, feel: { loose: 1, touch: 0, shape: 0 } },
        ...{ parts: { it: 'bell' }, form: 'a b' },
        sections: {
          a: { bars: 1, play: { it: 'C5:0.5@pp r:3.5' } },
          b: { bars: 1, play: { it: 'C5:4@ff' } },
        },
      },
    ],
    [
      'its sections are over too soon for anybody to tell',
      {
        ...{ tempo: 300, parts: { it: 'organ' }, form: 'a b c' },
        sections: {
          a: { bars: 1, meter: '1/4', play: { it: 'C4' } },
          b: { bars: 1, meter: '1/4', play: { it: 'G4' } },
          c: { bars: 1, meter: '1/4', play: { it: 'Eb4' } },
        },
      },
    ],
    [
      'the piece has a pickup at its start that a game has at its end',
      {
        ...{ loop: false, parts: { it: 'bell' }, form: 'a b' },
        sections: {
          a: {
            ...{ bars: 1, pickup: 1 },
            play: {
              it: [
                [-1, 1, 'C5'],
                [0, 1, 'C5'],
              ],
            },
          },
          b: { bars: 1, play: { it: 'C5:1 r:3' } },
        },
      },
    ],
    [
      'a pickup is longer than what is before it, and begins at the end of a game',
      {
        ...{ loop: false, parts: { it: 'bell' }, form: 'a b c' },
        sections: {
          a: { bars: 1, meter: '1/4', play: { it: 'C5' } },
          b: {
            ...{ bars: 1, pickup: 3 },
            play: {
              it: [
                [-3, 1, 'C5'],
                [0, 1, 'C5'],
              ],
            },
          },
          c: { bars: 1, play: { it: 'C5:1 r:3' } },
        },
      },
    ],
    [
      'the piece rings on after its end, and a game goes into its next round there',
      {
        ...{ loop: false, parts: { it: { sound: 'long-wire', pedal: 'down' } }, form: 'a' },
        sections: { a: { bars: 1, play: { it: 'C4:1 r:3' } } },
      },
    ],
    [
      'a hand slows down for the end of the piece, and nobody does in a game',
      {
        ...{ loop: false, performing: 'piano', parts: { it: 'bell' }, form: 'a b' },
        sections: {
          a: { bars: 2, play: { it: 'C4:1 E4 G4 E4 | F4 A4 G4 E4' } },
          b: { bars: 2, play: { it: 'C4:1@30 E4@30 G4@30 E4@30 | D4@30 F4@30 r C4@120' } },
        },
      },
    ],
    [
      'a hand plays a section another way each time it comes',
      {
        ...{ feel: { loose: 0, touch: 1, shape: 0 }, parts: { it: 'bell' }, form: 'a a a a a a' },
        sections: { a: { bars: 1, play: { it: 'C5:0.25 r:1.75 C5:2' } } },
      },
    ],
    [
      'a hand plays it a little harder, and that is a good deal louder',
      {
        ...{ seed: 2, feel: { loose: 0, touch: 0.2, shape: 0 } },
        ...{ parts: { it: { sound: 'bell', range: 40 } }, form: 'a a a a' },
        sections: { a: { bars: 1, play: { it: 'C5:4' } } },
      },
    ],
    [
      'its chords lie another way each time they come',
      {
        ...{ tempo: 107, key: 'C minor', parts: { it: 'bell' }, form: 'a a a' },
        sections: {
          a: { bars: 3, chords: ['Abmaj7', 'Cm9', 'Ebmaj7'], play: { it: { follow: 'chords' } } },
        },
      },
    ],
    [
      'it is hardly heard beside what it plays elsewhere',
      {
        ...{ tempo: 107, loop: false, form: 'a b c' },
        parts: { it: { sound: 'turned-time', range: 40 } },
        sections: {
          a: { bars: 2, play: { it: turning('@1').a } },
          b: { bars: 2, play: { it: turning('@1').b } },
          c: { bars: 2, play: { it: 'C4:4@ff | r:4' } },
        },
      },
    ],
  ])('is as loud as it was where %s', async (_, document) => {
    expect((await offIn(document)).it).toBeLessThan(0.1)
  })
})
