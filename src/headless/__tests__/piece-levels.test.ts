import { describe, expect, it } from 'vitest'

import { balance, type HeardPart, powerOver } from '../piece/levels'
import { highestOf, placeOf, type Role } from '../piece/roles'
import { addTo, dbOf, gainOf, loudnessOf } from '../piece/series'

/** A part that is so loud from one tenth of a second to another, out of a minute, and has no peak to speak of. */
const part = (role: Role, meanSquare: number, from = 0, to = 600, level = 0): HeardPart => ({
  ...{ role, level },
  power: Float64Array.from({ length: 600 }, (_, n) => (n >= from && n < to ? meanSquare : 0)),
  ...{ peak: 0, drums: new Set() },
})

/** The same with its peaks so far over its loudness, in dB. */
const peaky = (its: HeardPart, over: number): HeardPart => ({
  ...its,
  peak: gainOf(loudnessOf(its.power) + over),
})

/** How loud the parts at `which` are together, as they are set. */
function loudness(parts: readonly HeardPart[], which = [...parts.keys()]): number {
  const gains = balance(parts)
  const sum = new Float64Array(600)
  for (const index of which) {
    addTo(sum, parts[index].power, 0, gains[index] * gainOf(parts[index].level), false)
  }
  return loudnessOf(sum)
}

describe('the balance of a piece', () => {
  it('puts each part where its role belongs, however loud it came', () => {
    const parts = [part('pad', 0.2), part('bass', 1e-5), part('lead', 0.003, 100, 300)]
    const [pad, bass, lead] = parts.map((_, index) => loudness(parts, [index]))
    expect(bass - pad).toBeCloseTo(placeOf('bass') - placeOf('pad'))
    expect(lead - pad).toBeCloseTo(placeOf('lead') - placeOf('pad'))
  })

  it('makes four parts of drums as loud together as one kit, each in its place among them', () => {
    const drums = [
      part('kick', 0.1),
      part('snare', 0.02),
      part('hats', 0.2),
      part('percussion', 0.01),
    ]
    const four = [part('pad', 0.1), ...drums]
    const one = [part('pad', 0.1), part('drums', 0.05)]
    expect(loudness(four, [1, 2, 3, 4]) - loudness(four, [0])).toBeCloseTo(
      loudness(one, [1]) - loudness(one, [0]),
    )
    expect(loudness(four, [1]) - loudness(four, [2])).toBeCloseTo(2)
    expect(loudness(four, [1]) - loudness(four, [3])).toBeCloseTo(10)
  })

  it('makes two parts of one role as loud together as one of them would be', () => {
    const two = [part('bass', 0.1), part('pad', 0.1), part('pad', 0.001)]
    const one = [part('bass', 0.1), part('pad', 0.1)]
    expect(loudness(two, [1, 2]) - loudness(two, [0])).toBeCloseTo(
      loudness(one, [1]) - loudness(one, [0]),
    )
  })

  it('hands the effects of the mix the same loudness whatever the parts are and say', () => {
    expect(loudness([part('pad', 0.2)])).toBeCloseTo(-20)
    expect(loudness([part('kick', 1e-4, 0, 50), part('lead', 3)])).toBeCloseTo(-20)
    expect(loudness([part('pad', 0.2, 0, 600, -9), part('bass', 0.1, 0, 600, 5)])).toBeCloseTo(-20)
  })

  it('counts what a part says of its level from its place', () => {
    const at = (level: number): number => {
      const parts = [part('pad', 0.2), part('lead', 0.01, 0, 600, level)]
      return loudness(parts, [1]) - loudness(parts, [0])
    }
    expect(at(-6) - at(0)).toBeCloseTo(-6)
  })

  it('puts a part in its place that was recorded so softly that it counts as silence', () => {
    // 80 dB under full scale: the drums of a room whose microphone was far away.
    const soft = part('kick', 1e-8, 0, 50)
    expect(loudnessOf(soft.power)).toBe(-Infinity)
    const at = (kick: HeardPart): number => {
      const parts = [part('pad', 0.2), kick]
      return loudness(parts, [1]) - loudness(parts, [0])
    }
    expect(at(soft)).toBeCloseTo(at(part('kick', 0.1, 0, 50)))
  })

  it('brings what is all peak no further than its role lets a peak stand', () => {
    /** How far under a pad a part lies, and how far its peaks stand over where all places are counted from. */
    const under = (its: HeardPart): readonly [lu: number, peak: number] => {
      const parts = [part('pad', 0.2), its]
      const lies = loudness(parts, [1]) - loudness(parts, [0])
      const nought = dbOf(balance(parts)[0]) + loudnessOf(parts[0].power) - placeOf('pad')
      return [lies, dbOf(balance(parts)[1] * its.peak) - nought]
    }
    const place = placeOf('percussion') - placeOf('pad')
    // A drum under a hand: its peaks stand 17 dB over it, and 11 over the mix once it has its place.
    const drum = under(peaky(part('percussion', 0.01), 17))
    expect(drum[0]).toBeCloseTo(place)
    expect(drum[1]).toBeCloseTo(11)
    // A tick, whose peaks stand 27 dB over it.
    const tick = under(peaky(part('percussion', 1e-4), 27))
    expect(tick[1]).toBeCloseTo(highestOf('percussion'))
    expect(tick[0]).toBeCloseTo(place - 9)
    // What its document says of its level still counts from there.
    expect(under(peaky(part('percussion', 1e-4, 0, 600, 5), 27))[0]).toBeCloseTo(place - 9 + 5)
  })

  it('holds back no drum of a groove on a kit, and one that is held back moves no other', () => {
    /** Drums of a kit in one part, with peaks as far over it as in the sharpest kits of the engine. */
    const kit = (role: Role, meanSquare: number, over: number, ...drums: string[]): HeardPart => ({
      ...peaky(part(role, meanSquare), over),
      drums: new Set(drums.length === 0 ? [role] : drums),
    })
    const groove = [
      ...[kit('kick', 0.1, 24.4), kit('snare', 0.02, 24.7)],
      ...[kit('hats', 0.01, 30), kit('percussion', 0.01, 29.3)],
    ]
    const bass = part('bass', 0.05)
    const flat = (its: HeardPart): HeardPart => ({ ...its, peak: 0 })
    const isAsItCame = (...its: HeardPart[]): void => {
      expect(balance([...its, bass])).toEqual(balance([...its.map(flat), bass]))
    }
    isAsItCame(...groove)
    isAsItCame(kit('drums', 0.1, 24.5, 'kick', 'snare', 'hats'))
    isAsItCame(kit('percussion', 0.1, 23.6, 'low', 'high'))
    // One drum by itself is a sound like any other, and so it is where two parts strike it.
    const [tick, drum] = [peaky(part('hats', 1e-4), 30), kit('hats', 1e-4, 30)]
    expect(balance([drum, bass])).toEqual(balance([tick, bass]))
    expect(balance([drum, drum, bass])).toEqual(balance([tick, tick, bass]))
    const [kick, snare, hats] = [0, 1, 2].map((index) => {
      const lies = (parts: readonly HeardPart[]): number =>
        loudness(parts, [index]) - loudness(parts, [4])
      return lies([...groove, bass, peaky(part('percussion', 1e-4), 40)]) - lies([...groove, bass])
    })
    // They share their place with it, which takes a little of theirs, however far it is brought.
    expect(kick).toBeCloseTo(-0.35, 1)
    expect([snare, hats]).toEqual([expect.closeTo(kick), expect.closeTo(kick)])
  })

  it('leaves a part that is never heard as it is, and out of the rest', () => {
    const parts = [part('pad', 0.2), part('lead', 0)]
    expect(balance(parts)).toEqual([balance([parts[0]])[0], 1])
    expect(balance([])).toEqual([])
    expect(balance([part('lead', 0)])).toEqual([1])
  })
})

describe('the power of a part over a piece', () => {
  it('has what is not over at the end at the start of one that goes round, and nowhere in any other', () => {
    const heard = { power: Float32Array.of(1, 2, 3), common: new Float32Array(3) }
    const over = (round: boolean): number[] => [
      ...powerOver(6, [{ atSec: 0.4, heard }], () => 0, round),
    ]
    expect(over(true)).toEqual([3, 0, 0, 0, 1, 2])
    expect(over(false)).toEqual([0, 0, 0, 0, 1, 2])
  })
})
