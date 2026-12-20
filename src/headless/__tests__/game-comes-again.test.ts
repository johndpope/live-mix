// After how long all of some music comes again: one row of its sections, however
// often the form says that row, and one figure for whoever tells it.

import { describe, expect, it } from 'vitest'
import { comesAgainAfter } from '../game/comes-again'

/** Sections of ten seconds each, in the order of a form. */
const played = (form: string) => form.split(' ').map((section) => ({ section, seconds: 10 }))

describe('the round of a piece of music', () => {
  it.each([
    ['A A', 1],
    ['A B A B', 2],
    ['A A B B', 4],
    ['A B A C', 4],
    ['A B A', 3],
  ])('of %s has %i of its sections', (form, sections) => {
    expect(comesAgainAfter(played(form))).toBe(10 * sections)
  })

  it('is one figure to the hundredth, so that nobody who rounds it on says another second', () => {
    // Added up, these are 29.950000000000003, which is 30 to one decimal, where 29.95 is 29.9.
    const phrases = [17.35, 12.6].map((seconds, i) => ({ section: `${i}`, seconds }))
    expect(phrases[0].seconds + phrases[1].seconds).not.toBe(29.95)
    expect(comesAgainAfter(phrases)).toBe(29.95)
  })
})
