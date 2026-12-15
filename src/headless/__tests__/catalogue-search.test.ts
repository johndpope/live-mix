// A sound is found by what a person calls it: one rule at a time, mostly on a
// few made-up things where it can be seen.

import { describe, expect, it } from 'vitest'

import { seededUnit } from '../../core/clips/chance'
import { catalogueEntries } from '../catalogue/entries'
import { searchCatalogue } from '../catalogue/search'
import {
  type CatalogueEntry,
  type CatalogueFacts,
  type CatalogueKind,
  type CatalogueQuery,
} from '../catalogue/types'

const thing = (name: string, also: Partial<CatalogueEntry> = {}): CatalogueEntry => ({
  ...{ kind: 'sound', id: name.toLowerCase().replaceAll(' ', '-'), name, about: '', family: 'pad' },
  ...also,
})

const measured = (some: Partial<CatalogueFacts>): { facts: CatalogueFacts } => ({
  facts: { loudness: -20, brightness: 500, attack: 0.1, tail: 1, seconds: 5, ...some },
})

const namesOf = (entries: readonly CatalogueEntry[], query: CatalogueQuery): string[] =>
  searchCatalogue(entries, query).hits.map(({ entry }) => entry.name)

const bank = catalogueEntries()
const familiesOf = (text: string): string[] =>
  searchCatalogue(bank, { text }).hits.map(({ entry }) => entry.family)

describe('what a word is worth', () => {
  it('is more in a name than in what is said of a thing', () => {
    const entries = [
      thing('Morning', { about: 'A pad like wet velvet.' }),
      thing('Velvet', { about: 'A pad for the morning.' }),
    ]
    expect(namesOf(entries, { text: 'velvet' })).toEqual(['Velvet', 'Morning'])
    expect(namesOf(entries, { text: 'morning' })).toEqual(['Morning', 'Velvet'])
  })

  it('is more the fewer things have it', () => {
    const entries = [
      thing('Slow river'),
      thing('Velvet field'),
      ...['Slow hill', 'Slow road', 'Slow wood', 'Slow lake'].map((name) => thing(name)),
    ]
    expect(namesOf(entries, { text: 'slow velvet' })[0]).toBe('Velvet field')
  })

  it('is the same in all its forms', () => {
    const entries = [thing('Whistling hills'), thing('Bowed lake'), thing('Children of glass')]
    expect(namesOf(entries, { text: 'whistle' })[0]).toBe('Whistling hills')
    expect(namesOf(entries, { text: 'bow' })[0]).toBe('Bowed lake')
    expect(namesOf(entries, { text: 'child' })[0]).toBe('Children of glass')
    const dark = [thing('Soft hill'), thing('Dark hill')]
    expect(namesOf(dark, { text: 'darkness' })[0]).toBe('Dark hill')
  })

  it('is not that of another word that only begins like it', () => {
    const entries = [thing('Flutter'), thing('Wooden flute', { family: 'wind' })]
    expect(searchCatalogue(entries, { text: 'flute' }).hits[0].entry.name).toBe('Wooden flute')
    for (const [asked, other] of [
      ['flute', 'Flutter'],
      ['monkey', 'Two monks'],
      ['accordion', 'In slow accord'],
      ['trolley', 'A troll'],
    ]) {
      expect(searchCatalogue([thing(other)], { text: asked }).unused, asked).toEqual([asked])
    }
  })

  it('is none where all of one pack or of one instrument have it in their ids', () => {
    const entries = [
      thing('Glass', { id: 'standing-water-glass', pack: 'standing-water' }),
      thing('Warm', { id: 'aurora', preset: 'Warm', instrument: 'aurora' }),
      thing('Hill', { about: 'A hill with some water.' }),
    ]
    const { hits } = searchCatalogue(entries, { text: 'water' })
    expect(hits[0].entry.name).toBe('Hill')
    expect(hits.map(({ score }) => score > 0)).toEqual([true, false, false])
    // What plays it is something to say of it, and no name.
    expect(searchCatalogue(entries, { text: 'aurora' }).hits[0]).toMatchObject({
      ...{ entry: { name: 'Warm' }, why: ['played by aurora'] },
    })
  })

  it('is that of a thing, where a thing is asked for and it can also be said of one', () => {
    const entries = [
      thing('Glass', { family: 'texture' }),
      thing('A very old glass', { family: 'objects' }),
    ]
    expect(namesOf(entries, { text: 'glasses' })[0]).toBe('A very old glass')
    expect(namesOf(entries, { text: 'a glassy texture' })[0]).toBe('Glass')
  })

  it('is more where it stands for that first than where it can stand for it too', () => {
    const entries = [
      thing('Plucked floor', { family: 'bass' }),
      thing('Plucked window', { family: 'plucked' }),
    ]
    expect(namesOf(entries, { text: 'a pluck' })[0]).toBe('Plucked window')
    expect(namesOf(entries, { text: 'a bass pluck' })[0]).toBe('Plucked floor')
  })

  it('is little for what is only of a family where such a thing is, and least in the last of them', () => {
    const entries = [
      thing('Lantern', { family: 'keys' }),
      thing('Gears', { kind: 'recipe', family: 'machines' }),
      thing('Velvet', { family: 'texture' }),
    ]
    const { hits, unused } = searchCatalogue(entries, { text: 'a hum' })
    expect(hits.map(({ entry }) => entry.name)).toEqual(['Velvet', 'Gears', 'Lantern'])
    expect(hits[0].meets).toBeLessThan(0.5)
    expect(unused).toEqual(['hum'])
  })

  it('is little where that is the other thing that is called so', () => {
    const entries = [
      thing('Crash of a car', { family: 'drums' }),
      thing('Crash', { family: 'drums', about: 'As loud as a car.' }),
    ]
    const { hits } = searchCatalogue(entries, { text: 'a ride cymbal' })
    expect(hits.map(({ entry }) => entry.name)).toEqual(['Crash', 'Crash of a car'])
    expect(hits[0].meets).toBeGreaterThan(0.8)
    expect(hits[1].meets).toBeLessThan(0.5)
  })

  it('is much in the name of a recipe, which says what it is, whatever its family', () => {
    const entries = [
      thing('Bottle of rain'),
      thing('Cork pops', { kind: 'recipe', family: 'objects' }),
      thing('Bottle glugs', { kind: 'recipe', family: 'water' }),
    ]
    const { hits } = searchCatalogue(entries, { text: 'a bottle' })
    expect(hits.map(({ entry }) => entry.name)).toEqual([
      ...['Cork pops', 'Bottle glugs', 'Bottle of rain'],
    ])
    expect(hits[1].meets).toBeGreaterThan(0.5)
  })

  it('is that of another thing where another kind of thing is asked for', () => {
    const first = (text: string, kind?: CatalogueKind): CatalogueEntry => {
      const [{ entry, meets }] = searchCatalogue(bank, { text, kind }).hits
      expect(meets, `${text} ${kind}`).toBeGreaterThan(0.5)
      return entry
    }
    expect(first('a bell', 'sound').family).toBe('bell')
    expect(first('a bell', 'recipe').id).toBe('bell-small')
    expect(first('tape').kind).toBe('effect')
    expect(first('tape', 'sound').name).toMatch(/\btape\b/i)
  })

  it('is said with each hit', () => {
    const entries = [thing('Velvet', { about: 'It glows at dusk.' })]
    const [{ score, why }] = searchCatalogue(entries, { text: 'velvet that glows' }).hits
    expect(why).toEqual(['named velvet', 'described with glows'])
    expect(score).toBeGreaterThan(0.5)
    expect(score).toBeLessThan(1)
  })
})

describe('words for a character', () => {
  const all = [300, 400, 500, 600, 2000].map((brightness, n) =>
    thing(`Pad ${n}`, measured({ brightness, attack: (5 - n) / 5, tail: n, seconds: 4 + n })),
  )

  it('are met by what was measured, against others of the same family', () => {
    expect(namesOf(all, { text: 'bright pad' })[0]).toBe('Pad 4')
    expect(namesOf(all, { text: 'dark pad' })[0]).toBe('Pad 0')
    expect(namesOf(all, { text: 'pad with a soft attack' })[0]).toBe('Pad 0')
    expect(namesOf(all, { text: 'pad with a long tail' })[0]).toBe('Pad 4')
    // What is heavy has most of its power low down.
    expect(namesOf([...all].reverse(), { text: 'a heavy pad' })[0]).toBe('Pad 0')
    expect(namesOf(all, { text: 'a thin pad' })[0]).toBe('Pad 4')
    // A bass is darker than any of these pads, and not a dark bass for that.
    const basses = [100, 110, 120].map((brightness, n) =>
      thing(`Bass ${n}`, { family: 'bass', ...measured({ brightness }) }),
    )
    const [, , high] = basses
    const why = searchCatalogue([...all, ...basses], { text: 'dark' }).hits.find(
      ({ entry }) => entry === high,
    )?.why
    expect(why ?? []).toEqual([])
  })

  it('are met by what an effect does to a sound, and not by what comes out of it', () => {
    const echo = (name: string, brightness: number, brighter: number) =>
      thing(name, { kind: 'effect', family: 'echo', ...measured({ brightness, brighter }) })
    const entries = [echo('Hill', 3000, -5), echo('Lake', 1000, 5)]
    expect(namesOf(entries, { text: 'a bright echo' })[0]).toBe('Lake')
  })

  it('are met by none that measure as most of their kind do', () => {
    const even = [500, 500, 500, 500, 500, 2000].map((brightness, n) =>
      thing(`Pad ${n}`, measured({ brightness })),
    )
    const { hits, unused } = searchCatalogue(even, { text: 'a dark pad' })
    expect(hits.map(({ why }) => why)).toEqual(Array(6).fill(['named pad']))
    expect(unused).toEqual(['dark'])
  })

  it('are met better by what is like that in more than one way', () => {
    const entries = ['Slow lake', 'Dusk', 'Dark slow lake at dusk', 'Sad lake'].map((name) =>
      thing(name),
    )
    const { hits } = searchCatalogue(entries, { text: 'sad' })
    // What is called so is it, and nothing that is only like it counts for more.
    expect(hits.map(({ entry }) => entry.name).slice(0, 2)).toEqual([
      'Sad lake',
      'Dark slow lake at dusk',
    ])
    expect(hits[1].meets).toBeLessThan(1)
  })

  it('ask for a sound that is so, where nothing else is said', () => {
    const entries = [
      thing('Slow door', { kind: 'recipe', family: 'objects' }),
      thing('Slow echo', { kind: 'effect', family: 'echo' }),
      thing('Slow pad'),
    ]
    const { hits } = searchCatalogue(entries, { text: 'something sad' })
    expect(hits.map(({ entry }) => entry.name)[0]).toBe('Slow pad')
    expect(namesOf(entries, { text: 'a sad echo' })[0]).toBe('Slow echo')
  })

  it('say in what way a hit was measured to be like that', () => {
    expect(searchCatalogue(all, { text: 'dark pad' }).hits[0].why).toContain(
      'dark: darker than most of its kind',
    )
  })

  it('are worth less than a thing that is called so', () => {
    const named = thing('Dark pad', measured({ brightness: 500 }))
    expect(namesOf([...all, named], { text: 'dark pad' })[0]).toBe('Dark pad')
  })

  it('are turned round by what says that it is not to be so, as far as a "but"', () => {
    const [{ entry, why }] = searchCatalogue(all, { text: 'a pad that is not too bright' }).hits
    expect(entry.name).toBe('Pad 0')
    expect(why).toContain('not bright: darker than most of its kind')
    const bright = thing('Pad of glass', measured({ brightness: 3000 }))
    expect(namesOf([bright, ...all], { text: 'a pad, not bright' })[0]).toBe('Pad 0')
    expect(namesOf([bright, ...all], { text: 'a pad, not dark but bright' })[0]).toBe(
      'Pad of glass',
    )
    // Nobody asks for the darkest there is who wants one that is not bright.
    const even = searchCatalogue(all, { text: 'a pad that is not bright' }).hits
    const scores = new Map(even.map(({ entry, score }) => [entry.name, score]))
    expect(scores.get('Pad 1')).toBe(scores.get('Pad 0'))
    expect(scores.get('Pad 3')).toBeLessThan(scores.get('Pad 0') ?? 0)
    // "Too" is said of the next word alone, and of what an "or" joins to it.
    expect(
      searchCatalogue(all, { text: 'a pad that is not too bright or long' }).hits[0].why,
    ).toContain('not long: is over sooner than most of its kind')
    expect(familiesOf('a less bright piano')[0]).toBe('keys')
    // What says by itself that there is to be none is not turned round once more.
    expect(namesOf(all, { text: 'a pad, not loud and with no tail' })[0]).toBe('Pad 0')
    const dry = searchCatalogue(bank, { text: 'no drums and no reverb' }).hits[0]
    expect(`${dry.entry.name} ${dry.entry.about}`).toMatch(/dry|short/i)
    expect(dry.meets).toBeGreaterThan(0.8)
  })
})

describe('what a thing is said to have none of', () => {
  it('is not what it has', () => {
    const entries = [
      thing('River', { about: 'A cloth without any tassels or linen under a ribbon.' }),
      thing('Hill', { about: 'A cloth with a little linen and no tassels.' }),
      thing('Lake', { about: 'A cloth in a room.' }),
    ]
    const [first, ...others] = searchCatalogue(entries, { text: 'linen' }).hits
    expect([first.entry.name, first.why]).toEqual(['Hill', ['described with linen']])
    expect(others.map(({ score }) => score)).toEqual([0, 0])
    // What comes after the next little word is something else again.
    expect(searchCatalogue(entries, { text: 'ribbon' }).hits[0].why).toEqual([
      'described with ribbon',
    ])
    // And where none of it is wanted, that is a reason.
    const none = searchCatalogue(entries, { text: 'a cloth without linen' }).hits
    expect(none.map(({ entry }) => entry.name)).toEqual(['River', 'Lake', 'Hill'])
    expect(none[0].why).toContain('described with no linen')
  })

  it('is not what means the same, and that word least of all', () => {
    const [fiddle, violin, cello] = ['fiddle', 'violin', 'cello'].map((name) =>
      thing(`Velvet ${name}`, { family: 'strings' }),
    )
    const query = { text: 'velvet strings, but no violin and no trombone' }
    const { hits, unused } = searchCatalogue([fiddle, violin, cello], query)
    expect(hits.map(({ entry }) => entry)).toEqual([cello, fiddle, violin])
    expect(hits.flatMap(({ why }) => why).join()).not.toContain('violin')
    // Nobody misses a trombone who wants none.
    expect(unused).toEqual([])
  })

  it('is said of some of the bank', () => {
    expect(searchCatalogue(bank, { text: 'a kick with no low end' }).unused).toEqual([])
    const { hits } = searchCatalogue(bank, { text: 'strings without vibrato' })
    expect(hits[0].entry.family).toBe('strings')
    expect(hits[0].entry.about).toMatch(/(?:no|without|hardly any) vibrato/i)
    for (const { entry } of hits) expect(entry.about).not.toMatch(/(?:with|and) .*vibrato/i)
  })

  it('may be near to what is wanted', () => {
    // A door that is not slammed is closed all the same.
    const { hits } = searchCatalogue(bank, { text: 'a door, not slammed, just closed gently' })
    expect(hits.slice(0, 3).map(({ entry }) => entry.id)).toContain('door-close')
  })
})

describe('the whole of a name', () => {
  const firstOf = (text: string, also: CatalogueQuery = {}) =>
    searchCatalogue(bank, { text, ...also }).hits[0]

  it('finds what is called so before all that only has words of it', () => {
    for (const [text, id, preset] of [
      ['Wind across snow', 'wind-across-snow'],
      ['Can is opened', 'can-open'],
      ['bell-small', 'bell-small'],
      ['harp/Concert harp', 'harp', 'Concert harp'],
      ['Harp: Concert harp', 'harp', 'Concert harp'],
      ['wind on stone', 'ridge-lines', 'Wind on stone'],
    ]) {
      const { entry, score, meets, why } = firstOf(text)
      expect([entry.id, entry.preset], text).toEqual([id, preset])
      expect([score, meets, why], text).toEqual([1, 1, [`named ${text}`]])
      expect(searchCatalogue(bank, { text }).unused, text).toEqual([])
    }
  })

  it('finds any that ships', () => {
    for (let n = 0; n < 40; n += 1) {
      const entry = bank[Math.floor(seededUnit(71, n) * bank.length)]
      const { id, preset, name } = entry
      const called = preset === undefined ? [name] : [name, preset, `${id} ${preset}`]
      for (const text of called.filter((each) => each.includes(' '))) {
        const { hits } = searchCatalogue(bank, { text })
        expect(hits.map((hit) => hit.entry)).toContain(entry)
      }
      if (preset === undefined) expect(firstOf(id).entry).toBe(entry)
    }
  })

  it('is no more than words where the rest of the query does not hold for what has it', () => {
    const { entry, why } = firstOf('Can is opened', { kind: 'sound' })
    expect(entry.kind).toBe('sound')
    expect(why).not.toContain('named Can is opened')
  })

  it('is not said by a text with no letter in it', () => {
    const entries = [thing('Velvet'), thing('***', { id: 'stars' })]
    for (const text of ['', '?!']) {
      expect(
        searchCatalogue(entries, { text }).hits.map(({ score, why }) => [score, why]),
        text,
      ).toEqual([
        [0, []],
        [0, []],
      ])
    }
  })

  it('is not that of a preset that is only called "Glass"', () => {
    const entries = [
      thing('Organ: Glass', { id: 'organ', preset: 'Glass', family: 'organ' }),
      thing('Glass of water', { kind: 'recipe', family: 'water' }),
      thing('Glass'),
    ]
    expect(namesOf(entries, { text: 'glass' })[0]).toBe('Glass')
    expect(namesOf(entries.slice(0, 2), { text: 'glass' })).toContain('Glass of water')
    expect(searchCatalogue(entries.slice(0, 1), { text: 'glass' }).hits[0].meets).toBeLessThan(1)
  })
})

describe('a name that says where a thing is, or what is with it', () => {
  const space = (name: string) => thing(name, { kind: 'effect', family: 'space' })

  it('is no name of that place', () => {
    const entries = [space('Ninth in a hall'), space('Hall of the ninth')]
    expect(namesOf(entries, { text: 'hall' })[0]).toBe('Hall of the ninth')
    expect(namesOf([...entries].reverse(), { text: 'hall' })[0]).toBe('Hall of the ninth')
    // What is only of its kind loses nothing by that.
    const [{ meets }] = searchCatalogue([space('Ninth')], { text: 'hall' }).hits
    expect(meets).toBeCloseTo(0.3)
    // It is in a hall all the same, and better than what has nothing to do with one.
    expect(namesOf([space('Ninth'), entries[0]], { text: 'hall' })[0]).toBe('Ninth in a hall')
    expect(searchCatalogue(bank, { text: 'huge dark hall' }).hits[0].entry.name).toMatch(/hall$/i)
  })

  it('is as good as another where the place is only said of what is asked for', () => {
    const entries = [thing('Choir in a hall'), thing('Choir of the hall')].map((entry) => ({
      ...entry,
      family: 'voice' as const,
    }))
    const { hits } = searchCatalogue(entries, { text: 'choir in a big hall' })
    expect(hits[0].score).toBe(hits[1].score)
  })

  it('is that of the thing where another word of it stands before that', () => {
    const rain = thing('Rain on the window', { family: 'weather' })
    const [{ meets }] = searchCatalogue([rain], { text: 'some rain on a window' }).hits
    expect(meets).toBeGreaterThan(0.85)
  })

  it('is all of it what a sound effect is of', () => {
    const recipe = (name: string) => thing(name, { kind: 'recipe', family: 'objects' })
    const entries = [recipe('Knock on a door'), recipe('Old door')]
    const { hits } = searchCatalogue(entries, { text: 'door' })
    expect(hits.map(({ meets }) => meets)).toEqual([hits[0].meets, hits[0].meets])
  })
})

describe('how well a hit is the thing that was asked for', () => {
  const first = (text: string, also: CatalogueQuery = {}) =>
    searchCatalogue(bank, { text, kind: 'sound', ...also }).hits[0]

  it('is told apart from everything else that was said of it', () => {
    const { entry, score, meets } = first(
      'a harp that is angry, orange and seven hundred years old',
    )
    expect(entry.family).toBe('plucked')
    expect(meets).toBeGreaterThan(0.8)
    expect(score).toBeLessThan(meets)
  })

  it('is under a half for another thing that only has the word in its name', () => {
    const entries = [thing('Slow door'), thing('Velvet')]
    expect(searchCatalogue(entries, { text: 'a door' }).hits[0]).toMatchObject({
      entry: entries[0],
      why: ['named door'],
    })
    expect(searchCatalogue(entries, { text: 'a door' }).hits[0].meets).toBeLessThan(0.5)
    expect(searchCatalogue(entries, { text: 'velvet' }).hits[0].meets).toBe(1)
  })

  it('is over a half for what is played and has the whole of it in its name, whatever its family', () => {
    const entries = [
      thing('Vibraphone for a bow'),
      thing('Cold bowed vibraphone'),
      thing('Vibes', { family: 'bell' }),
      thing('Slow door'),
    ]
    const { hits } = searchCatalogue(entries, { text: 'an old bowed vibraphone' })
    expect(hits[0].entry.name).toBe('Cold bowed vibraphone')
    expect(hits[0].meets).toBeGreaterThan(0.8)
    const other = hits.find(({ entry }) => entry.name === 'Vibraphone for a bow')
    expect(other?.meets).toBeLessThan(0.5)
    // A pad is no door.
    expect(searchCatalogue(entries, { text: 'a slow door' }).hits[0].meets).toBeLessThan(0.5)
    for (const [text, name] of [
      ['bowed vibraphone', 'Bowed vibraphone'],
      ['a saw lead that cuts through', 'Raw saw lead'],
      ['a jaw harp', 'Jaw harp echoes'],
    ]) {
      const three = searchCatalogue(bank, { text }).hits.slice(0, 3)
      expect(three.map(({ entry }) => entry.name.toLowerCase()).join(), text).toContain(
        name.toLowerCase(),
      )
    }
  })

  it('is over a half for the nearest there is to something the bank has not', () => {
    const { meets, why } = first('sitar')
    expect(why[0]).toMatch(/^sitar: the nearest is /)
    expect(meets).toBeGreaterThan(0.5)
  })

  it('is of what a part plays, where a sound is asked for', () => {
    const { entry, meets } = first('a phaser on an electric piano')
    expect(entry.family).toBe('keys')
    expect(meets).toBeGreaterThan(0.5)
  })

  it('is of a choir in "a choir of ghosts", and of bees in "a swarm of bees"', () => {
    expect(first('choir of ghosts')).toMatchObject({ entry: { family: 'voice' } })
    expect(first('choir of ghosts').meets).toBeGreaterThan(0.8)
    const swarm = searchCatalogue(bank, { text: 'a swarm of bees' }).hits[0]
    expect(swarm.entry.family).toBe('creatures')
    expect(swarm.meets).toBeGreaterThan(0.8)
  })
})
