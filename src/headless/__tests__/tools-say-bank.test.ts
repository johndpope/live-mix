// One line about a thing that comes with the package. It begins with what is
// written to have it, and tells of its figures only what a piece has to reckon
// with.

import { describe, expect, it } from 'vitest'
import { type CatalogueEntry, catalogueEntries, type CatalogueFacts } from '../catalogue'
import { bankLine, bankName } from '../tools/say-bank'

const PLAIN: CatalogueFacts = { loudness: -20, brightness: 600, seconds: 2 }

const entry = (over: Partial<CatalogueEntry>): CatalogueEntry => ({
  ...{ kind: 'sound', id: 'old-upright', name: 'Old upright', about: 'A piano.', family: 'keys' },
  ...over,
})
/** What is said between what it is and what is told of it. */
const figures = (facts: Partial<CatalogueFacts>, over: Partial<CatalogueEntry> = {}): string =>
  bankLine(entry({ ...over, facts: { ...PLAIN, ...facts } }))
    .replace(/^[^:]*: [a-z ]+ \([a-z]+\)(?:, )?/, '')
    .replace(/\. A piano\.$/, '')

describe('what is written to have a thing', () => {
  it('is its id, with its preset beside it', () => {
    expect(bankName({ id: 'old-upright' })).toBe('old-upright')
    expect(bankName({ id: 'old-upright', preset: 'Next room' })).toBe(
      'old-upright with the preset "Next room"',
    )
  })

  it('begins the line, with its name where that is another', () => {
    expect(bankLine(entry({}))).toBe('old-upright: instrument (keys). A piano.')
    expect(bankLine(entry({ name: 'Grandfather' }))).toBe(
      'old-upright "Grandfather": instrument (keys). A piano.',
    )
    // What is said of a preset is said of the device it belongs to.
    expect(bankLine(entry({ name: 'Next room', preset: 'Next room' }))).toBe(
      'old-upright with the preset "Next room": instrument (keys)',
    )
    expect(bankLine(entry({ kind: 'effect', family: 'space' }))).toBe(
      'old-upright: effect (space). A piano.',
    )
    expect(bankLine(entry({ kind: 'recipe', family: 'objects' }))).toBe(
      'old-upright: sound effect (objects). A piano.',
    )
  })
})

describe('the figures of an instrument', () => {
  it('are the keys it plays, how slowly it comes in and how long it rings on', () => {
    expect(figures({ lowest: 24, highest: 108 })).toBe('C1 to C8')
    expect(figures({ attack: 0.14, tail: 0.9 })).toBe('')
    expect(figures({ attack: 0.15, tail: 1 })).toBe('comes in over 0.15 s, rings on for 1 s')
    expect(figures({ tail: 7.94 })).toBe('rings on for 7.9 s')
    expect(figures({ tail: 8 })).toBe('rings on for 8 s or more')
  })

  it('say what is dark or bright, and nothing of it of a bass', () => {
    expect(figures({ brightness: 299 })).toBe('dark')
    expect(figures({ brightness: 300 })).toBe('')
    expect(figures({ brightness: 1000 })).toBe('')
    expect(figures({ brightness: 1001 })).toBe('bright')
    expect(figures({ brightness: 90 }, { family: 'bass' })).toBe('')
  })

  it('are the drums of a kit', () => {
    const words = ['kick', 'snare', 'clap', 'hat', 'open hat', 'rim', 'tom', 'cymbal']
    expect(figures({ lowest: 24, highest: 108 }, { family: 'drums', words })).toBe(
      'kick, snare, clap, hat, open hat, rim and 2 more',
    )
  })

  it('are left out where it was not measured', () => {
    expect(bankLine(entry({ facts: undefined }))).toBe('old-upright: instrument (keys). A piano.')
  })
})

describe('the figures of a sound effect', () => {
  it('are how long it lasts, and the notes a tune can ask it for where it has one of its own', () => {
    const ofRecipe = (facts: Partial<CatalogueFacts>): string =>
      bankLine(entry({ kind: 'recipe', family: 'objects', facts: { ...PLAIN, ...facts } }))
    expect(ofRecipe({ seconds: 0.58, lowest: 67, highest: 115 })).toBe(
      'old-upright: sound effect (objects), 0.58 s, plays G4 to G8. A piano.',
    )
    expect(ofRecipe({})).toBe('old-upright: sound effect (objects), 2 s. A piano.')
  })
})

describe('the figures of an effect', () => {
  const ofEffect = (facts: Partial<CatalogueFacts>): string =>
    figures(facts, { kind: 'effect', family: 'space' })

  it('are how long it rings on and what it does to what goes through it', () => {
    expect(ofEffect({ lowest: 24, highest: 108, attack: 1, brightness: 90 })).toBe('')
    expect(ofEffect({ tail: 4.6, louder: -2.4, brighter: -3 })).toBe(
      'rings on for 4.6 s, 2.4 dB quieter, darker',
    )
    expect(ofEffect({ tail: 0.99, louder: 2, brighter: 3 })).toBe('2 dB louder, brighter')
    expect(ofEffect({ louder: 1.9, brighter: 2.9 })).toBe('')
    expect(ofEffect({ louder: -1.9, brighter: -2.9 })).toBe('')
  })
})

describe('the figures of a sound effect', () => {
  it('are how long it lasts, or that it goes round', () => {
    const recipe = { kind: 'recipe', family: 'weather' } as const
    expect(figures({ seconds: 0.52 }, { ...recipe, id: 'footstep-gravel' })).toBe('0.52 s')
    expect(figures({ seconds: 8 }, { ...recipe, id: 'rain-light' })).toBe('goes round')
  })
})

describe('a description', () => {
  it('that is long is cut off at the end of a word', () => {
    const about = `${'word '.repeat(31)}end, and more`
    expect(bankLine(entry({ about }))).toBe(
      `old-upright: instrument (keys). ${'word '.repeat(31)}end …`,
    )
    const whole = 'x'.repeat(160)
    expect(bankLine(entry({ about: whole }))).toContain(whole)
  })
})

it('is short for all that comes with the package, and begins with its id', () => {
  const entries = catalogueEntries()
  expect(entries.length).toBeGreaterThan(5000)
  const lines = entries.map((each) => ({ id: each.id, line: bankLine(each) }))
  expect(lines.filter(({ id, line }) => !line.startsWith(id))).toEqual([])
  expect(lines.filter(({ line }) => line.length > 330 || line.includes('\n'))).toEqual([])
})
