import { describe, expect, it } from 'vitest'

import { balance, type HeardPart, powerOver } from '../piece/levels'
import { placeOf, type Role } from '../piece/roles'
import { addTo, gainOf, loudnessOf } from '../piece/series'

/** A part that is so loud from one tenth of a second to another, out of a minute. */
const part = (role: Role, meanSquare: number, from = 0, to = 600, level = 0): HeardPart => ({
  ...{ role, level },
  power: Float64Array.from({ length: 600 }, (_, n) => (n >= from && n < to ? meanSquare : 0)),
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
