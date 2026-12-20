// After how long nothing new comes in some music: once the last of its sections was
// heard, whatever the order in which the form has them after that, and one figure
// for whoever tells it.

import { describe, expect, it } from 'vitest'
import { comesAgainAfter, firstRound, lastsOnce } from '../game/comes-again'

/** Sections of ten seconds each, in the order of a form. */
const played = (form: string) => form.split(' ').map((section) => ({ section, seconds: 10 }))

describe('the round of a piece of music', () => {
  it.each([
    ['A A', 1],
    ['A B A B', 2],
    ['A A B B', 3],
    ['A B A C', 4],
    ['A B A', 2],
    ['A A B A', 3],
    // The last that is new comes late, and all before it is part of the way there.
    ['A B A C B A C B A C', 4],
    ['A A2 A A3 A A2', 4],
    ['A B A C B D', 6],
    // Shuffled to its end, a form is longer and has nothing new.
    ['A B A A B B A B', 2],
    ['A B C B A B C A', 3],
    ['A C B A C C B B A A B C A B C', 3],
  ])('of %s has %i of its sections', (form, sections) => {
    expect(comesAgainAfter(played(form))).toBe(10 * sections)
  })

  it('is written on from where it began, up to the last section that is new', () => {
    const names = (form: string): string =>
      firstRound(played(form))
        .map(({ section }) => section)
        .join(' ')
    expect(names('A B A B')).toBe('A B')
    expect(names('A B A C B A C B A C')).toBe('A B A C')
    expect(names('A B A C')).toBe('A B A C')
  })

  it.each([
    ['A A A', 1],
    ['A B A B', 2],
    // It is late that the last one is new here, and there is no more of it for that.
    ['A B C A B C A B C D C D A B C D C D', 4],
    ['A B A C B D', 4],
  ])('of %s has %i that are different, however late the last of them comes', (form, sections) => {
    expect(lastsOnce(played(form))).toBe(10 * sections)
  })

  it('is one figure to the hundredth, so that nobody who rounds it on says another second', () => {
    // Added up, these are 29.950000000000003, which is 30 to one decimal, where 29.95 is 29.9.
    const phrases = [17.35, 12.6].map((seconds, i) => ({ section: `${i}`, seconds }))
    expect(phrases[0].seconds + phrases[1].seconds).not.toBe(29.95)
    expect(comesAgainAfter(phrases)).toBe(29.95)
    expect(lastsOnce(phrases)).toBe(29.95)
  })
})
