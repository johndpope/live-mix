// The words that a model has for drums, and the drums that a kit made of them
// has. Steps go by the names of the kit, so each word has to find its drum there.

import { describe, expect, it } from 'vitest'

import { drumNamed } from '../piece/drums'
import { drumMeant, type DrumWord, drumsMeant, hatOf } from '../tools/drum-words'

/** The drums of a kit made with these words, by the words. */
function meant(words: readonly string[], there?: Readonly<Record<string, number>>) {
  return Object.fromEntries(
    [...drumsMeant(words, there)].map(([word, drum]) => [word, 'near' in drum ? drum.near : drum]),
  )
}

/** Its drums by their names, as its file has them. */
const kitOf = (words: readonly string[]): Record<string, number> =>
  Object.fromEntries(
    [...drumsMeant(words).values()].map((drum) => {
      if ('near' in drum) throw new Error(`no drum: ${drum.near.join()}`)
      return [drum.name, drum.key]
    }),
  )

describe('the words for drums', () => {
  it('are those of the engine, and lie where they lie in every kit', () => {
    expect(meant(['kick', 'snare', 'closed hat', 'open hat', 'low tom', 'cowbell'])).toEqual({
      kick: { name: 'kick', key: 36, isKnown: true },
      snare: { name: 'snare', key: 38, isKnown: true },
      'closed hat': { name: 'closed hat', key: 42, isKnown: true },
      'open hat': { name: 'open hat', key: 46, isKnown: true },
      'low tom': { name: 'low tom', key: 45, isKnown: true },
      cowbell: { name: 'cowbell', key: 56, isKnown: true },
    })
    // What a stock kit has and that map has not lies where nothing else does.
    const { brush, tick } = meant(['brush', 'tick']) as Record<string, DrumWord>
    expect([brush, tick]).toMatchObject([
      { name: 'brush', key: 82 },
      { name: 'tick', key: 83 },
    ])
  })

  it('are the same drum under its other names', () => {
    for (const [name, words] of Object.entries({
      kick: ['BD', 'Bass Drum', 'kick drum'],
      snare: ['SD', 'snare drum'],
      'closed hat': [
        ...['HH', 'ch', 'hi-hat', 'hats', 'Closed Hi-Hat', 'hat closed', 'closed hats'],
        ...['hh closed', 'Closed HH', 'CHH', 'HHC', 'hihat closed', 'hats (closed)'],
      ],
      'open hat': [
        ...['OH', 'open hi hat', 'hat open', 'open-hat', 'openhat', 'hat (open)', 'open hats'],
        ...['hh open', 'Open HH', 'OHH', 'HHO', 'hihat_open', 'open hi-hats'],
      ],
      clap: ['CP', 'hand clap', 'claps'],
      rim: ['rimshot', 'RS'],
      'high tom': ['hi tom', 'hitom'],
    })) {
      for (const word of words) expect(Object.keys(kitOf([word])), word).toEqual([name])
    }
  })

  it('each find their drum in the kit that is made with them', () => {
    const all = [
      ...['BD', 'SD', 'LT', 'MT', 'HT', 'LC', 'MC', 'HC', 'RS', 'CP', 'CL', 'MA', 'CB', 'CY', 'OH'],
      ...['CH', 'pedal hat', 'hi-hat half open', 'tom 4', 'ghost snare', 'kick 2', 'bongos'],
      ...['tambourine', 'ride', 'splash', 'fx', 'finger snap', 'wobble', 'vinyl stop', 'Glas'],
    ]
    const kit = kitOf(all)
    expect(Object.keys(kit)).toHaveLength(all.length)
    expect(new Set(Object.values(kit)).size).toBe(all.length)
    const found = all.map((word) => drumNamed(word, kit))
    expect(new Set(found)).toEqual(new Set(Object.values(kit)))
  })

  it('have a key each, however many there are that nobody knows', () => {
    const all = [...Array.from({ length: 126 }, (_, i) => `blorp ${i + 1}`), 'snare', 'kick']
    const kit = kitOf(all)
    expect(Object.keys(kit)).toEqual(all)
    expect(new Set(Object.values(kit)).size).toBe(128)
    expect(kit).toMatchObject({ kick: 36, snare: 38, 'blorp 1': 82, 'blorp 47': 34 })
  })

  it('keep the names a kit was given, and lie at the key of what they are', () => {
    expect(meant(['LT', 'LC', 'bongo', 'deep snare', 'snare', 'side stick'])).toEqual({
      LT: { name: 'LT', key: 45, isKnown: true },
      LC: { name: 'LC', key: 64, isKnown: true },
      'side stick': { name: 'side stick', key: 37, isKnown: true },
      bongo: { name: 'bongo', key: 60, isKnown: true },
      'deep snare': { name: 'deep snare', key: 40, isKnown: true },
      snare: { name: 'snare', key: 38, isKnown: true },
    })
  })

  it('are asked for again where they are misspelled, and taken where nobody knows them', () => {
    expect(meant(['snarre', 'closd hat', 'kik', 'snar', 'cowbel', 'crahs'])).toEqual({
      snarre: ['snare'],
      'closd hat': ['closed hat'],
      // The library reads these two in names of files.
      kik: { name: 'kik', key: 36, isKnown: true },
      snar: { name: 'snar', key: 38, isKnown: true },
      cowbel: ['cowbell'],
      crahs: ['crash'],
    })
    expect(meant(['blorp', 'snarre 1', 'slap'])).toEqual({
      blorp: { name: 'blorp', key: 82, isKnown: false },
      'snarre 1': { name: 'snarre 1', key: 83, isKnown: false },
      // One letter away from a clap, and a word of its own.
      slap: { name: 'slap', key: 84, isKnown: false },
    })
    // A word that is known for something else than a drum is that of no drum.
    const { wobble, fx, shaker } = meant(['wobble', 'fx', 'shaker']) as Record<string, DrumWord>
    expect([wobble, fx, shaker].map(({ isKnown }) => isKnown)).toEqual([false, false, true])
  })

  it('mean the drums that a kit has already before any others', () => {
    const there = { kick: 36, 'closed hat': 42, blorp: 82, 'low tom': 45 }
    expect(meant(['bd', 'hh', 'Blorp', 'tom', 'open hat', 'buzz'], there)).toEqual({
      bd: { name: 'kick', key: 36, isKnown: true },
      hh: { name: 'closed hat', key: 42, isKnown: true },
      Blorp: { name: 'blorp', key: 82, isKnown: true },
      tom: { name: 'low tom', key: 45, isKnown: true },
      'open hat': { name: 'open hat', key: 46, isKnown: true },
      buzz: { name: 'buzz', key: 83, isKnown: true },
    })
  })

  it('mean none of a kit that they say more than, though steps play that for them', () => {
    const there = { 'closed hat': 42, 'low tom': 45, shaker: 70, rim: 37, crash: 49 }
    const others = ['pedal hat', 'mid tom', 'floor tom', 'maracas', 'side stick']
    expect(others.map((word) => drumNamed(word, there))).not.toContain(undefined)
    expect(others.map((word) => drumMeant(word, there))).toEqual(others.map(() => undefined))
    const added = meant(others, there) as Record<string, DrumWord>
    expect(Object.values(added).map(({ name }) => name)).toEqual(others)
    expect(added['pedal hat'].key).toBe(44)
    const keys = [...Object.values(there), ...Object.values(added).map(({ key }) => key)]
    expect(new Set(keys).size).toBe(10)
    for (const [word, name] of Object.entries({ HH: 'closed hat', tom: 'low tom', RS: 'rim' }))
      expect(drumMeant(word, there), word).toBe(name)
  })

  it('say which hat it is', () => {
    const hats = { open: ['open hat', 'OHH', 'hi-hat half open'], pedal: ['pedal hat', 'foot hat'] }
    for (const word of hats.open) expect(hatOf(word), word).toBe('open')
    for (const word of [...hats.pedal, 'PH']) expect(hatOf(word), word).toBe('pedal')
    for (const word of ['closed hat', 'HH', 'hat 2']) expect(hatOf(word), word).toBe('closed')
    for (const word of ['open snare', 'kick', 'closed clap'])
      expect(hatOf(word), word).toBeUndefined()
  })
})
