// The words that say the same for a request. They are held by what a maker of sounds means
// by them, and not by what the table happens to have.

import { describe, expect, it } from 'vitest'
import { againstOf, figuresOf, isListed, isWayOfPlaying, playersIn, sameAs } from '../same-words'
import { stem } from '../words'

const stems = (words: readonly string[]): string[] => words.map(stem)

describe('words that say the same', () => {
  it.each([
    ['plucked', 'pizz'],
    ['bowed', 'arco'],
    ['muted', 'con sordino'],
    ['short', 'staccato'],
    ['long', 'sustained'],
    ['glissando', 'slide'],
    ['room', 'verb'],
    ['street', 'traffic'],
    ['crowd', 'people'],
    ['footsteps', 'walking'],
    ['wooden', 'bamboo'],
    ['aah', 'ahh'],
    ['spoken', 'talking'],
    ['riser', 'uplifter'],
  ])('do so both ways: %s and %s', (one, other) => {
    expect(stems(sameAs(one).same)).toContain(stem(other))
    expect(stems(sameAs(other).same)).toContain(stem(one))
  })

  it('are found by any form of a word', () => {
    expect(sameAs('plucks')).toEqual(sameAs('pluck'))
    expect(sameAs('footsteps')).toEqual(sameAs('footstep'))
  })

  it.each([
    ['rain', 'storm'],
    ['wooden', 'woodblock'],
    ['street', 'crowd'],
    ['whisper', 'breath'],
    // Voices are a choir's and a crowd's, and those of one who speaks as well.
    ['crowd', 'voices'],
    ['choir', 'voices'],
    // A hat that is closed is not said to be dry.
    ['dry', 'close'],
    ['verse', 'hook'],
    ['glass', 'bottle'],
  ])('are told apart from what is only near: %s and %s', (word, near) => {
    const { same, near: others } = sameAs(word)
    expect(stems(others)).toContain(stem(near))
    expect(stems(same)).not.toContain(stem(near))
  })

  it.each([
    ['drum machine', '808', '909'],
    ['latin', 'samba', 'salsa'],
    ['world', 'arabic', 'indian'],
    ['shout', 'hey', 'yeah'],
  ])('go for all of a kind and for no other of it: %s, %s and %s', (all, one, other) => {
    expect(stems(sameAs(all).same)).toEqual(expect.arrayContaining([stem(one), stem(other)]))
    expect(stems(sameAs(one).same)).not.toContain(stem(other))
    expect(stems(sameAs(one).same)).not.toContain(stem(all))
    expect(stems(sameAs(one).near)).toEqual(expect.arrayContaining([stem(all), stem(other)]))
  })

  it('are others beside a drum, which is ambient where it was recorded in a room', () => {
    expect(sameAs('ambient').same).not.toContain('room')
    expect(sameAs('ambient', 'drums').same).toContain('room')
    // What nothing else is said of beside a drum says what it always does.
    expect(sameAs('plucked', 'drums')).toEqual(sameAs('plucked'))
  })

  it('are none for a word that nothing is known of, nor for one inside another', () => {
    expect(sameAs('zorblax')).toEqual({ same: [], near: [] })
    // What somebody recorded is no record with a crackle.
    expect(stems(sameAs('vinyl').same)).not.toContain(stem('recording'))
  })

  it('never hold the word itself, nor one of them on both sides', () => {
    for (const word of ['pluck', 'vinyl', 'rain', 'aah', 'short', 'street']) {
      const { same, near } = sameAs(word)
      expect(stems([...same, ...near])).not.toContain(stem(word))
      expect(stems(near).filter((each) => stems(same).includes(each))).toEqual([])
    }
  })
})

describe('words that exclude each other', () => {
  it.each([
    ['section', 'solo'],
    ['staccato', 'legato'],
    ['room', 'dry'],
    ['clean', 'distorted'],
    ['female', 'male'],
  ])('do so both ways: %s and %s', (one, other) => {
    expect(againstOf(one).has(stem(other))).toBe(true)
    expect(againstOf(other).has(stem(one))).toBe(true)
  })

  it('are none of those that only differ', () => {
    expect(againstOf('dusty').size).toBe(0)
    expect(againstOf('section').has(stem('ensemble'))).toBe(false)
  })
})

describe('what a word says of a sound', () => {
  it('is how many play, for a section and a solo', () => {
    expect(['section', 'ensemble', 'tutti', 'orchestra'].map(playersIn)).toEqual(
      Array.from({ length: 4 }, () => 'many'),
    )
    expect(['solo', 'soloist'].map(playersIn)).toEqual(['one', 'one'])
    expect(playersIn('violin')).toBeUndefined()
  })

  it('is how something is played, and not what it is made of or where it is', () => {
    expect(['pizz', 'con sordino', 'strummed'].every(isWayOfPlaying)).toBe(true)
    expect(['wooden', 'street', 'warm'].some(isWayOfPlaying)).toBe(false)
  })

  it('is in figures where that is measured: what is plucked is soon over and begins at once', () => {
    expect(figuresOf('plucked')).toEqual([
      ['tail', -1],
      ['attack', -1],
    ])
    expect(figuresOf('bowed')).toEqual([['attack', 1]])
    expect(figuresOf('street')).toEqual([])
  })

  it('is known only as it is written, so that no part of another word is taken for it', () => {
    expect(isListed('pizz')).toBe(true)
    expect(isListed('pizzeria')).toBe(false)
  })
})
