// An instrument that was made here, as it is played: its file says how loud and
// how far out of tune each recording is, by a longer look at them than a
// library has, and which of them lie on a key. So all of that is taken as it
// stands, where any other instrument is evened and tuned by what was heard.

import { describe, expect, it } from 'vitest'

import { hearSound } from '../hear'
import { playable } from '../playable'
import { type InstrumentZone, type LibraryInstrument } from '../types'
import { dying, harmonics, hertz, RATE, shaped, tone } from './fixtures/made-audio'

/** A note that is plucked and soon over, so many dB and cents from what it is for. */
const plucked = (note: number, db: number, cents = 0): Float32Array =>
  shaped(
    tone(1, hertz(note + cents / 100), harmonics(1, 4)),
    (at) => 0.1 * 10 ** (db / 20) * dying(1)(at),
  )

interface Lying extends Partial<InstrumentZone> {
  readonly rootNote: number
  readonly made: Float32Array
}

/** What the player makes of some recordings, each on its own key alone. */
function played(lying: readonly Lying[], own?: LibraryInstrument['own']) {
  const heard = new Map(lying.map(({ made }, i) => [`take ${i}`, hearSound([made], RATE)]))
  const zones = lying.map(({ made: _, ...zone }, i) => ({
    ...{ sound: `take ${i}`, lowNote: zone.rootNote, highNote: zone.rootNote },
    ...zone,
  }))
  const family = { value: 'guitar', from: 'name', sure: 1 } as const
  return playable({ zones, family, own }, (id) => heard.get(id)).zones(0, 50)
}

const MADE = { version: 1 }

describe('an instrument that was made here', () => {
  it('has each recording as loud and as far tuned as its file says, and a soft one as loud as the hard one beside it', () => {
    const lying = [
      { rootNote: 40, made: plucked(40, 4, 20), gainDb: -4, tuneCents: -20 },
      { rootNote: 50, made: plucked(50, -3), gainDb: 3 },
      { rootNote: 60, made: plucked(60, -12), highVelocity: 63 },
      { rootNote: 60, made: plucked(60, 0), lowVelocity: 64 },
    ]
    const its = played(lying, MADE)
    expect(its.map(({ tuneCents }) => tuneCents)).toEqual([-20, undefined, undefined, undefined])
    expect(its.slice(0, 2).map(({ gainDb }) => gainDb)).toEqual([-4, 3])
    // How hard it is struck is what the sampler makes softer then.
    expect((its[2].gainDb ?? 0) - (its[3].gainDb ?? 0)).toBeCloseTo(12, 1)
  })

  describe('whose notes are soon over', () => {
    const LYING: readonly Lying[] = [
      { rootNote: 50, made: plucked(50, 0) },
      { rootNote: 52, made: plucked(52, 0) },
      { rootNote: 53, made: plucked(53, 0), turn: { group: 1, position: 1, of: 2 } },
      { rootNote: 53, made: plucked(53, 0, 1), turn: { group: 1, position: 2, of: 2 } },
      { rootNote: 54, made: plucked(54, 0), gainDb: -6 },
      { rootNote: 56, made: plucked(56, 0) },
    ]
    const onKey = (own: LibraryInstrument['own'], key: number): string[] =>
      played(LYING, own).flatMap(({ lowNote, sound }) => (lowNote === key ? [sound] : []))

    it('has the takes of the notes beside it on a key with one of its own, as any other has', () => {
      expect(onKey(MADE, 50)).toEqual(['take 0', 'take 1', 'take 2', 'take 3'])
      expect(onKey(undefined, 50)).toEqual(onKey(MADE, 50))
    })

    it('has nothing but its own takes on a key that was given several', () => {
      expect(onKey(MADE, 53)).toEqual(['take 2', 'take 3'])
      expect(onKey(undefined, 53).length).toBeGreaterThan(2)
    })

    it('has what was asked for on one key there and nowhere else, at every stroke', () => {
      const own = { ...MADE, asked: [54] }
      expect(onKey(own, 54)).toEqual(['take 4'])
      // It is the nearest one to this key, which has others all the same.
      expect(onKey(own, 56)).not.toContain('take 4')
      expect(onKey(own, 56).length).toBeGreaterThan(1)
      expect(onKey(MADE, 54).length).toBeGreaterThan(1)
      expect(onKey(MADE, 56)).toContain('take 4')
    })
  })
})
