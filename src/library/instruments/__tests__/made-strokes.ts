// Recordings of an instrument as they were measured, made up from figures: what is
// worked out from those needs no sound.

import { type Measured } from '../even'
import { type Take } from '../own'
import { type Stroke } from '../stroke'

export const RATE = 44100
export const FRAMES = 2 * RATE

/** A recording as it was measured. */
export function heard(name: string, stroke: Partial<Stroke>, take: Partial<Take> = {}): Measured {
  return {
    take: { sound: `lib:${name}`, name, ...take },
    ...{ frames: FRAMES, sampleRate: RATE },
    stroke: {
      ...{ silent: false, from: 0, to: FRAMES, db: -20, soonDb: stroke.db ?? -20, loudestDb: -14 },
      ...{ note: null, bends: 0, ringsSec: 1.8, ...stroke },
    },
  }
}

/** A recording of a note that was struck so hard, and is so many cents off. */
export const note = (key: number, db = -20, cents = 0, sure = 0.9): Measured =>
  heard(`${key} at ${db}`, {
    ...{ db, loudestDb: db + 6 },
    note: { value: key + cents / 100, sure },
  })
