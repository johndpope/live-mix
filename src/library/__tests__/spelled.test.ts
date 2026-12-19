// How a request is written out before it is read, and what stands joined in a name.

import { describe, expect, it } from 'vitest'
import { alsoIn, asTyped, partsOf, typedAs, writtenOut } from '../spelled'
import { meaningsIn } from '../words'

describe('a request, written out', () => {
  it.each([
    ['saxaphone solo', 'saxophone solo'],
    ['Snair with a short room', 'snare with a short room'],
    ['pizzacato chello', 'pizzicato cello'],
    ['a riser of eight bars', 'a riser of 8 bars'],
    ['thirty two beats of hats', '32 beats of hats'],
    ['a woman laughing', 'a female laugh'],
    ['waves on a beach', 'ocean on a beach'],
    // Two words that are one, and two that say together what neither says alone.
    ['a thunder storm', 'a thunderstorm'],
    ['kick with low-end', 'kick with low'],
    // The last letter of a word for a thing, typed twice.
    ['felt-pianoo', 'felt-piano'],
    ['soft violinn and banjoo', 'soft violin and banjo'],
  ])('is read for what is meant: "%s"', (typed, meant) => {
    expect(writtenOut(typed)).toBe(meant)
  })

  it.each([
    'warm analog pad',
    // A wave of a synth is none of the sea, and a number that counts nothing is a word.
    'saw waves',
    'three blind mice',
    'My Last Train Alder',
    'a bell on glass',
    'bamboo and kazoo',
  ])('stays as it was typed where that is no slip: "%s"', (typed) => {
    expect(writtenOut(typed)).toBe(typed)
  })
})

describe('a word of a request, as it was typed', () => {
  it.each([
    ['girl singing', 'female', 'girl'],
    ['whispered vocals', 'whisper', 'whispered'],
    ['a synthesiser', 'synth', 'synthesiser'],
    ['hand drum loop', 'percussion', 'hand drum'],
    ['guitar arpeggio', 'arp', 'arpeggio'],
    ['a riser of eight bars', '8 bars', 'eight bars'],
    ['thunder storm', 'thunderstorm', 'thunder storm'],
  ])('is found for what was read in "%s": %s', (text, read, typed) => {
    expect(asTyped(text)(read)).toBe(typed)
  })

  it('is the word itself where nothing was typed for it', () => {
    expect(asTyped('warm pad')('warm')).toBe('warm')
    expect(asTyped('warm pad')('piano')).toBe('piano')
  })
})

describe('two words in one', () => {
  it('are looked for in no word that is longer than any, as in a file that somebody pasted', () => {
    const joined = `${'x'.repeat(20_000)}basslick`
    const began = performance.now()
    expect(partsOf(joined)).toBeNull()
    expect(meaningsIn('kick'.repeat(5000))).toEqual([])
    expect(performance.now() - began).toBeLessThan(250)
  })

  it.each([
    ['basslick', ['bass', 'lick']],
    ['congafill', ['conga', 'fill']],
    ['pianoloop', ['piano', 'loop']],
    ['guitarriff', ['guitar', 'riff']],
  ])('are taken apart where the program knows both: %s', (word, parts) => {
    expect(partsOf(word)).toEqual(parts)
  })

  it.each([
    'padlock',
    'thudding',
    'skyline',
    'doorstep',
    'snowfall',
    'zorblaxkick2',
    'cat',
    'marimba',
  ])('are not seen in a word of its own: %s', (word) => {
    expect(partsOf(word)).toBeNull()
  })

  it('say that a thing is left out by their end', () => {
    expect(partsOf('kickless')).toEqual(['no kick'])
    expect(partsOf('kickfree')).toEqual(['no kick'])
  })

  it('are handed back as they were typed, where nothing meets them', () => {
    expect([...typedAs('basslick in D')]).toEqual([
      ['bass', 'basslick'],
      ['lick', 'basslick'],
    ])
    expect(typedAs('warm pad').size).toBe(0)
  })

  it('are what a name is found by as well, and so is what a slip in it means', () => {
    expect(alsoIn('dusty basslick 3')).toEqual(['bass', 'lick'])
    expect(alsoIn('saxaphone')).toEqual(['saxophone'])
    expect(alsoIn('trp 2')).toEqual(['trumpet'])
    expect(alsoIn('dusty bass')).toEqual([])
  })
})
