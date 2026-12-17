// What the tests of a pedal share: a piano over four chords and what is said
// of it, and an instrument that somebody recorded key by key.

import { type JsonObject, type JsonValue } from '../../core/json'
import { type PartSound } from '../piece/format'
import { type Outline, outlinePiece } from '../report'
import { pieceOf, STRICT } from './piece-support'

/** Broken chords with a low tone each: C, F, G and C again, a bar for each. */
export const CHORDS = '| C | F | G | C |'
export const LOW =
  'C2:1 G3:1 E4:1 G3:1 | F2:1 C4:1 A4:1 C4:1 | G2:1 D4:1 B4:1 D4:1 | C2:1 G3:1 E4:1 G3:1'

/** A piece for one piano that plays this with its foot on the pedal so, as it is written. */
export const pianoOf = (
  pedal: JsonValue,
  section: JsonObject = {},
  more: JsonObject = {},
): JsonObject => ({
  ...{ key: 'C major', feel: STRICT, parts: { keys: { sound: 'felt-piano', pedal } } },
  sections: { A: { bars: 4, chords: CHORDS, play: { keys: LOW }, ...section } },
  ...more,
})

/** What comes of it before it is made into sound. */
export const outlineOf = async (...written: Parameters<typeof pianoOf>): Promise<Outline> =>
  outlinePiece(await pieceOf(pianoOf(...written)))

/** The keys of a piano that somebody recorded, or whatever else has a zone for each: `my-keys`. */
export const recorded = (role: PartSound['role'], swells?: 'struck'): PartSound => ({
  ...{ id: 'my-keys', name: 'My keys', role },
  plays: {
    kind: 'instrument',
    patch: {
      ...{ id: 'my-keys', name: 'My keys', category: 'keys', description: '' },
      ...{ instrument: { deviceId: 'zone-sampler' }, effects: [] },
    },
    zones: () => Promise.resolve([]),
    ...(swells && { swells }),
  },
})
