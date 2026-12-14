import { describe, expect, it } from 'vitest'

import { createPicker } from '../pick'

const drawn = (seed: number, name: string, variations: number, times: number): number[] => {
  const picker = createPicker(seed)
  return Array.from({ length: times }, () => picker.next(name, variations))
}

describe('which variation comes next', () => {
  it('is the one there is, where there is one', () => {
    expect(drawn(1, 'door', 1, 5)).toEqual([0, 0, 0, 0, 0])
  })

  it.each([2, 3, 4, 5, 9])('is never the same twice in a row, with %i of them', (variations) => {
    const picks = drawn(3, 'step', variations, 400)
    expect(picks.every((pick) => pick >= 0 && pick < variations && Number.isInteger(pick))).toBe(
      true,
    )
    expect(picks.filter((pick, index) => pick === picks[index - 1])).toEqual([])
  })

  it.each([3, 4, 5, 9])('is not the one before that either, with %i of them', (variations) => {
    const picks = drawn(4, 'step', variations, 400)
    expect(picks.filter((pick, index) => index > 1 && pick === picks[index - 2])).toEqual([])
  })

  it('takes all of them about as often', () => {
    const counts = [0, 0, 0, 0, 0]
    for (const pick of drawn(5, 'step', 5, 2000)) counts[pick] += 1
    // A fifth of 2000 is 400. A fair draw of this length stays well within 15 in a hundred of it.
    for (const count of counts) expect(Math.abs(count - 400)).toBeLessThan(60)
  })

  it('is the same with the same seed, and another with another', () => {
    expect(drawn(7, 'step', 5, 40)).toEqual(drawn(7, 'step', 5, 40))
    expect(drawn(7, 'step', 5, 40)).not.toEqual(drawn(8, 'step', 5, 40))
  })

  it('is drawn for each sound by itself: what else plays does not change it', () => {
    const alone = drawn(9, 'step', 5, 20)
    const picker = createPicker(9)
    const among = alone.map(() => {
      picker.next('door', 5)
      return picker.next('step', 5)
    })
    expect(among).toEqual(alone)
    expect(drawn(9, 'door', 5, 20)).not.toEqual(alone)
  })
})
