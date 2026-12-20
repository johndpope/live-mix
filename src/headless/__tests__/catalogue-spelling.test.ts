// A word that is written wrong is taken for the one that was meant, and one that
// nothing has is named, so that whoever asked can say it in another way.

import { describe, expect, it } from 'vitest'

import { catalogueEntries } from '../catalogue/entries'
import { listingOf } from '../catalogue/listing'
import { searchCatalogue } from '../catalogue/search'
import { namesMeant } from '../catalogue/spelling'
import { type CatalogueEntry, type CatalogueQuery } from '../catalogue/types'

const thing = (name: string, also: Partial<CatalogueEntry> = {}): CatalogueEntry => ({
  ...{ kind: 'sound', id: name.toLowerCase().replaceAll(' ', '-'), name, about: '', family: 'pad' },
  ...also,
})

const namesOf = (entries: readonly CatalogueEntry[], query: CatalogueQuery): string[] =>
  searchCatalogue(entries, query).hits.map(({ entry }) => entry.name)

const bank = catalogueEntries()
const meantBy = (text: string): string[] =>
  namesMeant(text, listingOf(bank)).map(({ name }) => name)
const familiesOf = (text: string): string[] =>
  searchCatalogue(bank, { text }).hits.map(({ entry }) => entry.family)

describe('a word that is written wrong', () => {
  const entries = [thing('Choir of stone'), thing('Chair'), thing('Quiet lake')]

  it('is taken for the nearest there is, and said to be', () => {
    const { hits, unused } = searchCatalogue(entries, { text: 'chior' })
    expect(hits[0].entry.name).toBe('Choir of stone')
    expect(hits[0].why).toEqual(['named choir, the nearest to chior'])
    expect(unused).toEqual([])
  })

  it('is set right where people slip: a vowel, a letter twice or left out, two the wrong way round', () => {
    const slips = 'gitar vilin paino basoon saxaphone trupmet recoder orchesta'.split(' ')
    const { unused } = searchCatalogue(bank, { text: 'gitar vilin paino saxaphone trupmet' })
    expect(unused).toEqual([])
    expect(slips.map((text) => familiesOf(text)[0])).toEqual([
      ...['plucked', 'strings', 'keys', 'wind', 'wind', 'wind', 'wind', 'strings'],
    ])
    // What is found is the thing, and not only as near to it as there is.
    for (const text of ['a violn', 'a trumpit']) {
      expect(searchCatalogue(bank, { text }).hits[0].meets, text).toBeGreaterThan(0.8)
    }
  })

  it('is none that stands so in the names of sound files', () => {
    const short = 'cymb gtar guit'.split(' ')
    expect(searchCatalogue(bank, { text: short.join(' ') }).unused).toEqual([])
    expect(short.map((text) => familiesOf(text)[0])).toEqual(['drums', 'plucked', 'plucked'])
  })

  it('may be a word that nothing has, and is named as one where that is as likely', () => {
    const things = [thing('Violent'), thing('Grace'), thing('Peal')]
    for (const text of ['violet', 'grape', 'pearl']) {
      const { hits, unused } = searchCatalogue(things, { text })
      expect(unused, text).toEqual([text])
      expect(hits[0].score, text).toBeGreaterThan(0)
      expect(hits[0].meets, text).toBeLessThan(0.5)
    }
  })

  it('is a slip in a vowel sooner than in another letter', () => {
    expect(namesOf([thing('Grebe'), thing('Grave')], { text: 'greve' })[0]).toBe('Grave')
  })

  it('is taken for no word that is far from it, for a short one or for one that begins otherwise', () => {
    for (const [text, name] of [
      ['zeb', 'Zib'],
      ['zorbik', 'Zurbak'],
      ['zilvo', 'Xilvo'],
    ])
      expect(searchCatalogue([thing(name)], { text }).hits[0].score, text).toBe(0)
  })

  it('is none of those that hold a sentence together, unless that is plain', () => {
    expect(searchCatalogue(entries, { text: 'a thong' }).unused).toEqual(['thong'])
    expect(searchCatalogue(entries, { text: 'somthing like a choir' }).unused).toEqual([])
  })

  it('is left as it is where something has it', () => {
    const chiorist = thing('Chior')
    expect(namesOf([...entries, chiorist], { text: 'chior' })[0]).toBe('Chior')
  })
})

describe('a whole name with a slip in it', () => {
  it.each([
    ['ladder-bas', 'ladder-bass'],
    ['bowed-strng', 'bowed-string'],
    ['chord-har', 'chord-harp'],
    ['west-cost', 'west-coast'],
    ['night-drm', 'night-drum'],
    ['string-bas', 'string-bass'],
    ['felt-paino', 'felt-piano'],
    ['grian-synth', 'grain-synth'],
    ['standng-watr', 'standing-water'],
  ])('is what is called so, whatever else its words are like: %s', (text, id) => {
    const { hits, unused } = searchCatalogue(bank, { text })
    const [{ entry, score, meets, why }] = hits
    expect({ id: entry.id, score, meets }).toEqual({ id, score: 1, meets: 1 })
    expect(why).toEqual([`named ${entry.name}, the nearest to ${text}`])
    expect(unused).toEqual([])
  })

  it('is told first and no more, where it is so short that it may be another word', () => {
    for (const [text, id] of [
      ['dusc', 'dusk'],
      ['embe', 'ember'],
    ]) {
      const { hits, unused } = searchCatalogue(bank, { text, kind: 'sound' })
      expect(hits[0].entry.id).toBe(id)
      expect(hits[0].meets, text).toBeLessThan(0.5)
      expect(unused).toEqual([text])
    }
  })

  it('is none where something has all the words of it as they are, or people ask by them', () => {
    const things = ['Heart', 'Stone hearth', 'Sub bass', 'Hum, 50 Hz'].map((name) => thing(name))
    expect(namesOf(things, { text: 'hearth' })[0]).toBe('Stone hearth')
    expect(searchCatalogue(things, { text: 'dub bass' }).hits[0].meets).toBeLessThan(1)
    // A number tells one from another, and is no letter.
    expect(searchCatalogue(things, { text: 'hum-60-hz' }).hits[0].meets).toBeLessThan(1)
  })

  it('is none where each word is in a name or people ask by it, nor two letters from a short word', () => {
    const things = ['Grey sea', 'Seals in snow', 'Hollow pad'].map((name) => thing(name))
    const [first] = searchCatalogue(things, { text: 'grey seal' }).hits
    expect(first.why).not.toContain('named Grey sea, the nearest to grey seal')
    expect(searchCatalogue(things, { text: 'hollow path' }).hits[0].meets).toBeLessThan(1)
    // In the bank a soft twang is one of those that are called a twang, and not the short one.
    const { hits } = searchCatalogue(bank, { text: 'soft twang', kind: 'sound' })
    expect(hits[0].why).toEqual(['named twang'])
  })

  it('is whatever its words say where it is written as an id is, with a dash', () => {
    for (const [text, id] of [
      ['fluttering-times', 'fluttering-tines'],
      ['footsteps-wood', 'footstep-wood'],
      ['bowed-strings', 'bowed-string'],
      ['glitch-clocks-small-room', 'glitch-clicks-small-room'],
      // Of three words it can be one that sounds by itself, as a dong does.
      ['wheel-and-dong', 'wheel-and-dog'],
    ]) {
      const [{ entry, meets, why }] = searchCatalogue(bank, { text }).hits
      expect({ id: entry.id, meets }).toEqual({ id, meets: 1 })
      expect(why).toEqual([`named ${entry.name}, the nearest to ${text}`])
      expect(meantBy(text.replaceAll('-', ' ')), text).toEqual([])
    }
    // What is an id itself is right, though another is one letter from it.
    for (const id of ['glass-strings', 'evening-flock', 'metal-bars'])
      expect(meantBy(id)).toEqual([])
    // It is the id itself that is one letter off, and no name of another word or two.
    expect(meantBy('warm-brass')).toEqual([])
    expect(meantBy('slow-storm')).toEqual([])
    // Of right words two letters off are another wish: tine-tape-echo and slow-chorus-piano ship.
    expect(meantBy('thin-tape-echo')).toEqual([])
    expect(meantBy('solo-chorus-piano')).toEqual([])
  })

  it('is none that somebody made up out of words for sounds, dash or no dash', () => {
    // Each of these is one letter from something else that ships, as metal-bass is from metal-bars.
    const beside = ['metal-bass', 'wood-bass', 'electric-arp', 'sub-brass', 'footstep-glass']
    // And none of these is one letter from anything, or it is the first, which nobody mistakes.
    const far = ['dub-bass', 'soft-piano', 'warm-strings', 'glass-pad', 'hollow-kick']
    for (const text of [...beside, ...far]) expect(meantBy(text), text).toEqual([])
  })

  it('is of what is asked for alone', () => {
    const things = [thing('Glade'), thing('Glide', { kind: 'effect', family: 'echo' })]
    expect(searchCatalogue(things, { text: 'gldie', kind: 'effect' }).hits[0]).toMatchObject({
      ...{ entry: { name: 'Glide' }, meets: 1 },
    })
    expect(searchCatalogue(things, { text: 'gldie', kind: 'sound' }).hits[0].meets).toBeLessThan(1)
  })
})

describe('words that nothing has', () => {
  const entries = [thing('Velvet'), thing('Stone lake')]

  it('are named, and the others are answered', () => {
    const { hits, unused } = searchCatalogue(entries, { text: 'qwzx velvet' })
    expect(hits[0].entry.name).toBe('Velvet')
    expect(unused).toEqual(['qwzx'])
  })

  it('are all named where there are no others, and the nearest are answered', () => {
    const { hits, unused } = searchCatalogue(entries, { text: 'qwzx bvrrk' })
    expect(hits).toHaveLength(2)
    expect(unused).toEqual(['qwzx', 'bvrrk'])
  })

  it('bring what is spelt most like them first, where they are all there is', () => {
    const things = [...entries, thing('Marimba')]
    const { hits, unused } = searchCatalogue(things, { text: 'mrmb' })
    expect(hits[0]).toMatchObject({ entry: { name: 'Marimba' }, score: 0, why: [] })
    expect(unused).toEqual(['mrmb'])
  })

  it('are none of the words that only hold a sentence together', () => {
    const { unused } = searchCatalogue(entries, {
      text: "Can you give me something that's like velvet, please?",
    })
    expect(unused).toEqual([])
  })

  it('are no form of another word, where they hold a sentence together', () => {
    const entries = ['Bees', 'Wee stone', 'Running', 'Velvet'].map((name) => thing(name))
    for (const text of ['it has to be velvet', 'we need velvet', 'run it through velvet']) {
      const { hits, unused } = searchCatalogue(entries, { text })
      expect(hits[0].entry.name, text).toBe('Velvet')
      expect(
        hits.slice(1).flatMap(({ why }) => why),
        text,
      ).toEqual([])
      expect(unused, text).toEqual([])
    }
  })

  it('are all of them, where they are all there is', () => {
    const { hits, unused } = searchCatalogue(entries, { text: 'Could you do that?' })
    expect(hits).toHaveLength(2)
    expect(unused).toEqual(['could', 'you', 'do', 'that'])
    expect(searchCatalogue(entries, {}).unused).toEqual([])
  })

  it('are none of those that do so only where they stand together', () => {
    const gentle = thing('Gentle little stone')
    const whyOf = (text: string) =>
      searchCatalogue([gentle], { text }).hits.flatMap(({ why }) => why)
    expect(whyOf('a kind little stone')).toEqual([
      'named stone',
      'named little',
      'kind: named gentle',
    ])
    expect(whyOf('a little bit of some kind of stone')).toEqual(['named stone'])
  })
})
