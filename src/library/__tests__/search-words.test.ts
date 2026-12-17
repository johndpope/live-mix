// What one word of a request says by itself: that something goes on, which kind of a thing
// it is, the opposite of another word, or the name of a thing in the world.

import { describe, expect, it } from 'vitest'
import {
  asksToGoOn,
  canBeThing,
  isOtherThan,
  isThingOf,
  oppositeOf,
  saysSo,
  saysWhich,
} from '../search-words'
import { type SoundFamily } from '../types'

describe('a word for how something is played', () => {
  it.each([
    ...['groove', 'phrase', 'lick', 'riff', 'melody', 'pattern', 'progression', 'bassline'],
    ...['arp', 'arpeggio', 'sequence', 'riffs'],
  ])('asks for what goes on: "%s"', (word) => {
    expect(asksToGoOn(word)).toBe(true)
  })

  it.each(['single', 'singles', 'stab', 'stabs', 'note'])(
    'asks for what is struck once: "%s"',
    (word) => {
      expect(asksToGoOn(word)).toBe(false)
    },
  )

  it.each(['chord', 'kick', 'warm', 'notes'])('leaves that open: "%s"', (word) => {
    expect(asksToGoOn(word)).toBeUndefined()
  })

  it('leaves it open for a note where it is said how long one is in a bar', () => {
    for (const before of ['quarter', 'eighth', 'sixteenth', 'triplet', 'dotted', 'th', 'nd']) {
      expect(asksToGoOn('note', before), before).toBeUndefined()
    }
    for (const before of ['4', '8', '16', '32']) {
      expect(asksToGoOn('note', before), before).toBeUndefined()
    }
    for (const before of ['piano', 'long', 'whole', 'one', '3']) {
      expect(asksToGoOn('note', before), before).toBe(false)
    }
    expect(asksToGoOn('stab', 'eighth')).toBe(false)
  })
})

describe('a tag of a family', () => {
  it.each<[family: SoundFamily, tag: string]>([
    ['strings', 'cello'],
    ['snare', 'roll'],
    ['bass', 'upright'],
    ['cymbal', 'reverse'],
  ])('names a kind of %s that is a thing of its own: "%s"', (family, tag) => {
    expect(isThingOf(family, tag)).toBe(true)
  })

  it.each<[family: SoundFamily, tag: string]>([
    // What one of them is like.
    ['hat', 'closed'],
    ['noise', 'white'],
    // A thing of another family.
    ['brass', 'cello'],
    // Whatever of the family goes on.
    ['bass', 'bassline'],
    ['beat', 'groove'],
  ])('is no such kind of %s: "%s"', (family, tag) => {
    expect(isThingOf(family, tag)).toBe(false)
  })
})

describe('what does not say of which kind it is', () => {
  it.each(['trombone', 'violin', 'spoken', 'snap', 'french horn', 'upright', 'break'])(
    'is most likely no "%s"',
    (kind) => {
      expect(saysSo(kind)).toBe(true)
    },
  )

  it.each([
    ...['female', 'male', 'singing', 'chop', 'acapella', 'backing'],
    ...['string', 'horn', 'grand', 'bass guitar', 'hand drum', 'strum'],
  ])('may be one all the same: "%s"', (kind) => {
    expect(saysSo(kind)).toBe(false)
  })
})

describe('the opposite of a word', () => {
  it.each([
    ['open', 'closed'],
    ['female', 'male'],
    ['acoustic', 'electric'],
    ['dry', 'wet'],
    ['high', 'low'],
    ['long', 'short'],
    ['bright', 'dark'],
    ['soft', 'hard'],
  ])('of "%s" is "%s", and the other way round', (one, other) => {
    expect(oppositeOf(one)).toBe(other)
    expect(oppositeOf(other)).toBe(one)
  })

  it('is nothing where a word has none', () => {
    expect(oppositeOf('dusty')).toBeUndefined()
  })
})

describe('a word for how something is made, or for one of two that exclude each other', () => {
  it.each(['acoustic', 'electric', 'synth', 'closed', 'female'])('says which: "%s"', (word) => {
    expect(saysWhich(word)).toBe(true)
  })

  it.each(['warm', 'dark', 'trombone', 'dusty'])('is not "%s"', (word) => {
    expect(saysWhich(word)).toBe(false)
  })

  it('excludes the others, and not itself nor what says nothing of that', () => {
    expect(isOtherThan('acoustic', 'electric')).toBe(true)
    expect(isOtherThan('acoustic', 'synth')).toBe(true)
    expect(isOtherThan('closed', 'open')).toBe(true)
    expect(isOtherThan('acoustic', 'acoustic')).toBe(false)
    expect(isOtherThan('acoustic', 'upright')).toBe(false)
    expect(isOtherThan('closed', 'synth')).toBe(false)
  })
})

describe('a word that says nothing of any sound', () => {
  it.each(['train', 'glass', 'dust', 'grit'])(
    'may be the name of a thing in the world: "%s"',
    (word) => {
      expect(canBeThing(word)).toBe(true)
    },
  )

  it.each([
    ['of a family', 'kick'],
    ['for a kind of music', 'house'],
    ['for what is measured', 'warm'],
    ['for how it feels', 'sad'],
    ['for what is made of a thing', 'glassy'],
    ['for what nobody can record', 'dream'],
    ['for what it is in', 'room'],
  ])('is no word %s: "%s"', (_, word) => {
    expect(canBeThing(word)).toBe(false)
  })
})
