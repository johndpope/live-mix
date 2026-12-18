// What a request says there is to be none of, in the ways that people say it, on
// everything that ships: how far a refusal reaches, and what only sounds like one.

import { describe, expect, it } from 'vitest'

import { catalogueEntries } from '../catalogue/entries'
import { listingOf } from '../catalogue/listing'
import { readRequest, type Wish } from '../catalogue/request'
import { searchCatalogue } from '../catalogue/search'
import { NOT } from '../catalogue/sentence'

const bank = catalogueEntries()
const listing = listingOf(bank)
const wishesOf = (text: string): readonly Wish[] => readRequest(text, listing).wishes
const saidIn = (text: string, isRefused: boolean): string[] =>
  wishesOf(text)
    .filter(({ against }) => against === isRefused)
    .flatMap(({ ways }) => ways.map(({ said }) => said))
    // What has none of a thing is wished for beside it.
    .filter((said) => !/^(?:no|not) /.test(said))
/** What a text asks for, and what there is to be none of. */
const wanted = (text: string): string[] => saidIn(text, false)
const refused = (text: string): string[] => saidIn(text, true)

describe('what there is to be none of', () => {
  it.each([
    'with no hiss',
    'free of hiss',
    'free from hiss',
    'devoid of hiss',
    'minus the hiss',
    'sans hiss',
    'w/o hiss',
    'excluding hiss',
    'that avoids hiss',
    ', avoid hiss',
    ', avoiding all hiss',
    'with none of the hiss',
    'with hardly any hiss',
    'with barely any hiss',
    'rather than hiss',
    'instead of hiss',
    'as opposed to hiss',
    ', nor any hiss',
    "that won't hiss",
    "that mustn't hiss",
    "that shouldn't hiss",
  ])('may be said in many ways: %s', (how) => {
    expect(wishesOf(`a clean piano ${how}`)).toEqual(wishesOf('a clean piano without hiss'))
  })

  it('may be said of two at once', () => {
    const text = 'a pad that is neither bright nor dark'
    expect(wishesOf(text)).toEqual(wishesOf('a pad that is not bright and not dark'))
    const { hits, unused } = searchCatalogue(bank, { text })
    expect(unused).toEqual([])
    expect(hits.filter(({ score }) => !(score > 0))).toEqual([])
    expect(hits[0].entry.family).toBe('pad')
  })

  it('is asked for by no word that only says so', () => {
    const others = ['none', 'instead', 'neither nor', 'without a']
    expect([...NOT, ...others].filter((word) => wishesOf(word).length > 0)).toEqual([])
  })

  it.each([
    'hiss, hum or crackle',
    'hiss, hum, or crackle',
    'hiss, any hum or any crackle',
    'hiss, hum, crackle or any other sound',
  ])('is all of a list: %s', (list) => {
    const all = expect.arrayContaining(['hiss', 'hum', 'crackle'])
    for (const text of [`a pad without ${list}`, `a pad with no ${list}`, `a pad, no ${list}`]) {
      expect(refused(text), text).toEqual(all)
      expect(wanted(text), text).toEqual(['pad'])
    }
  })

  it.each([
    ['a pad without a drum, a bass or a voice', ['drum', 'bass', 'voice']],
    ['a forest without wind, rain and birds', ['wind', 'rain', 'birds']],
    ['a pad, not bright, harsh or metallic', ['bright', 'harsh', 'metallic']],
    ['a pad without a kick and a snare', ['kick', 'snare']],
    ['a pad, neither a piano, a harp nor a guitar', ['piano', 'harp', 'guitar']],
    ['no wind, rain or thunder, only crickets', ['wind', 'rain', 'thunder']],
    ['no piano, guitar, or strings, but a harp', ['piano', 'guitar', 'strings']],
  ])('ends where the list does: %s', (text, list) => {
    expect(refused(text)).toEqual(list)
    expect(wanted(text)).toHaveLength(1)
  })

  it.each([
    // An article begins something else, and so does whatever is no list.
    ['a kick with no click and a long tail', 'kick, long tail', 'click'],
    ['no drums, a pad or a choir', 'pad, choir', 'drums'],
    ['no drums, strings or a pad', 'strings, pad', 'drums'],
    ['no drums, bass and keys', 'bass, keys', 'drums'],
    ['no drums. Strings or pads', 'strings, pads', 'drums'],
    ['without hiss, dark and warm', 'dark, warm', 'hiss'],
    ['no hiss, dark or warm', 'dark, warm', 'hiss'],
    ['not too bright, strings or pads', 'strings, pads', 'bright'],
    ['no kick or snare, toms or congas', 'toms, congas', 'kick, snare'],
    ['a barely moving drone', 'drone', 'moving'],
    // It is no thing that is left out.
    ['nothing fancy, piano or guitar', 'piano, guitar', 'fancy'],
    ['no worries, piano or guitar', 'piano, guitar', ''],
    ['no idea, strings or pads', 'strings, pads', 'idea'],
  ])('is not what comes after it as well: %s', (text, asked, none) => {
    const inOrder = (words: string[]) => words.sort().join(', ')
    expect(inOrder(wanted(text))).toBe(inOrder(asked.split(', ')))
    expect(refused(text).join(', ')).toBe(none)
  })

  it.each([
    ['nothing but a piano', 'a piano'],
    ['none other than a piano', 'a piano'],
    ['no doubt a piano', 'a piano'],
    ['without a doubt a piano', 'a piano'],
    ['not unlike a piano', 'a piano'],
    ['no less than a piano', 'a piano'],
    ['no more than a whisper', 'a whisper'],
    ['barely a whisper', 'a whisper'],
    ['a no-nonsense kick', 'a kick'],
    ['not just a bell but a choir', 'a bell and a choir'],
    ['not only a bell but a choir', 'a bell and a choir'],
    ['second to none, a grand piano', 'a grand piano'],
  ])('is nothing, where a "no" says how much it is wanted: %s', (text, plain) => {
    expect(refused(text)).toEqual([])
    expect(wanted(text)).toEqual(expect.arrayContaining(wanted(plain)))
  })
})
