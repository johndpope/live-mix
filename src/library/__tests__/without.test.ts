// The ways to say that there is to be none of something.

import { describe, expect, it } from 'vitest'
import { refusalsIn } from '../without'

describe('what is refused', () => {
  it.each([
    ['pad apart from strings', 'pad without strings'],
    ['drums except the hats', 'drums without the hats'],
    ['drums, excluding hats', 'drums, without hats'],
    ['a pad lacking strings', 'a pad without strings'],
    ['a pad free of noise', 'a pad without noise'],
    ['nothing with drums', 'without drums'],
    ['pad with zero hiss', 'pad without hiss'],
    ['loop with no bass, zero drums', 'loop with no bass,  without drums'],
    ["a loop that can't have drums", 'a loop that without drums'],
    ['a loop that must not have drums', 'a loop that without drums'],
  ])('is said by "without": "%s"', (typed, read) => {
    expect(refusalsIn(typed)).toBe(read)
  })

  it.each([
    ['noise-free pad', 'pad'],
    ['zero hiss pad', 'pad'],
    ['noise free pad, warm', 'pad'],
  ])('is said behind what is wanted, where one word says it: "%s"', (typed, wanted) => {
    const read = refusalsIn(typed)
    expect(read).toMatch(/pad without (?:noise|hiss)/)
    expect(read.indexOf(wanted)).toBeLessThan(read.indexOf('without'))
  })

  it.each([
    'zero gravity pad',
    'royalty-free drum loop',
    'free jazz drums',
    // What costs nothing, and what is only called so.
    'trap drums free',
    'ground zero kick',
    'sub zero bass',
    'warm pad',
    'a pad without strings',
  ])('is nothing in words that say something else: "%s"', (typed) => {
    expect(refusalsIn(typed)).toBe(typed)
  })

  it('is nothing in what something is called', () => {
    const isCalledSo = (name: string): boolean => name === 'zero kick'
    expect(refusalsIn('zero kick', isCalledSo)).toBe('zero kick')
    expect(refusalsIn('zero hiss', isCalledSo)).toMatch(/^\s*without hiss$/)
    // Beside something else that is asked for it is refused all the same.
    expect(refusalsIn('loop with zero kick', () => true)).toBe('loop without kick')
  })
})
