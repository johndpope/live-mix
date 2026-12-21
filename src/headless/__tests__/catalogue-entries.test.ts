// The catalogue holds everything that ships with the package, once, under a
// family a person would look in, and whatever it says to write can be written.

import { describe, expect, it } from 'vitest'

import { NODE_DEVICES } from '../../core/devices'
import { type JsonObject } from '../../core/json'
import { FACTORY_CHAINS, FACTORY_PRESETS } from '../../dsp/factory'
import { STOCK_WASM_DEVICES } from '../../dsp/registry'
import { catalogueEntries } from '../catalogue/entries'
import { familyOfInstrument, sortedInstruments } from '../catalogue/families'
import { CATALOGUE_FAMILIES, type CatalogueEntry } from '../catalogue/types'
import { issueLine } from '../issues'
import { checkPiece } from '../piece'
import { readRecipe, recipeNamed, RECIPES } from '../sound'

const entries = catalogueEntries()
const devices = [...STOCK_WASM_DEVICES, ...NODE_DEVICES]
const presetsOf = (some: typeof devices): number =>
  some.reduce((sum, { presets = {} }) => sum + Object.keys(presets).length, 0)

const written = ({ kind, id, preset }: Pick<CatalogueEntry, 'kind' | 'id' | 'preset'>): string =>
  [kind, id, preset].join(' / ')
const byName = new Map(entries.map((entry) => [written(entry), entry]))
const named = (kind: CatalogueEntry['kind'], id: string, preset?: string): CatalogueEntry => {
  const found = byName.get(written({ kind, id, preset }))
  if (!found) throw new Error(`The catalogue has no ${kind} ${id} ${preset ?? ''}`)
  return found
}

/** The most parts and the most spaces a piece has. */
const PARTS = 32
const SPACES = 8

/** What is said about pieces in which each of these is a part that plays a note. */
async function saidOf(parts: readonly JsonObject[]): Promise<string[]> {
  const said: string[] = []
  for (let at = 0; at < parts.length; at += PARTS) {
    const some = Object.fromEntries(parts.slice(at, at + PARTS).map((part, n) => [`p${n}`, part]))
    const play = Object.fromEntries(Object.keys(some).map((name) => [name, 'C4:4']))
    const { piece, issues } = await checkPiece({
      ...{ title: 'All of it', tempo: 120, parts: some },
      ...{ sections: { A: { bars: 1, play } }, form: 'A' },
    })
    said.push(...issues.map(issueLine), ...(piece ? [] : [`no piece came of those from ${at}`]))
  }
  return said
}

describe('what is in the catalogue', () => {
  it('has every instrument and effect, each of their presets, every preset and chain of the bank and every recipe', () => {
    const instruments = devices.filter(({ category }) => category === 'instrument')
    const effects = devices.filter(({ category }) => category !== 'instrument')
    const count = (kind: CatalogueEntry['kind']): number =>
      entries.filter((entry) => entry.kind === kind).length
    expect(count('sound')).toBe(
      instruments.length + presetsOf(instruments) + FACTORY_PRESETS.length,
    )
    expect(count('effect')).toBe(effects.length + presetsOf(effects) + FACTORY_CHAINS.length)
    expect(count('recipe')).toBe(RECIPES.length)
  })

  it('is one list, however often it is asked for', () => {
    expect(catalogueEntries()).toBe(entries)
  })

  it('has nothing twice, and for all of it a name, a line and a family', () => {
    expect(byName.size).toBe(entries.length)
    const families = new Set<string>(CATALOGUE_FAMILIES)
    const lacking = entries.filter(
      ({ name, about, family }) => name === '' || about === '' || !families.has(family),
    )
    expect(lacking).toEqual([])
  })

  it('says of a preset of the bank what plays it and what that goes through', () => {
    const said = FACTORY_PRESETS.map(({ id }) => {
      const { instrument, through } = named('sound', id)
      return { id, instrument, through }
    })
    expect(said).toEqual(
      FACTORY_PRESETS.map(({ id, instrument, effects }) => ({
        ...{ id, instrument: instrument.deviceId },
        through: effects.map(({ deviceId }) => deviceId),
      })),
    )
  })

  it('says of a preset of the bank which one of its instrument it plays, where it changes nothing of that', () => {
    const plays = (id: string) => named('sound', id).plays
    expect(plays('drum-felt-small-room')).toEqual({ preset: 'Felt kit' })
    // It begins from a preset as well, and sets something of it.
    expect(plays('drum-tight-small')).toBeUndefined()
    // One that writes a setting just as the preset has it changes nothing.
    expect(plays('whistle-in-a-booth')).toEqual({ preset: 'One whistle' })
    // With no name it is the kit as that comes.
    expect(plays('glitch-clicks-small-room')).toEqual({})
    const silent = FACTORY_PRESETS.filter(({ instrument: { params = {} } }) =>
      Object.values(params).every((value) => value === undefined),
    )
    expect(silent.length).toBeGreaterThan(100)
    expect(silent.filter(({ id }) => plays(id) === undefined)).toEqual([])
  })

  it('calls a preset by its instrument as well, and says in one sentence what that is', () => {
    const plain = named('sound', 'atmosphere')
    const { name, about } = named('sound', 'atmosphere', 'Bonfire')
    expect(name).toBe(`${plain.name}: Bonfire`)
    const [first, second] = plain.about.split('. ')
    expect(second).toBeDefined()
    expect(about).toBe(`A preset of ${plain.name}. ${first}.`)
  })

  it('has the drums of a kit, the devices of a chain and the tags of a recipe as words to find it by', () => {
    expect(named('sound', 'club-kit').words).toEqual(expect.arrayContaining(['kick', 'cowbell']))
    expect(named('sound', 'club-kit', 'Tight and dry').words).toContain('kick')
    expect(named('sound', 'felt-piano').words).toBeUndefined()
    const [{ id, effects }] = FACTORY_CHAINS
    expect(named('effect', id).words).toEqual(effects.map(({ deviceId }) => deviceId))
    expect(named('recipe', 'door-close').words).toEqual(recipeNamed('door-close')?.recipe.tags)
  })

  it('has every instrument in the table of families, and nothing there that is no instrument', () => {
    const instruments = devices.filter(({ category }) => category === 'instrument')
    expect(sortedInstruments().sort()).toEqual(instruments.map(({ id }) => id).sort())
    // One that is new can be found before somebody puts it there.
    expect(familyOfInstrument('qwzx')).toBe('pad')
  })

  it('puts each under the family a person would look in', () => {
    const family = (kind: CatalogueEntry['kind'], id: string, preset?: string) =>
      named(kind, id, preset).family
    expect(family('sound', 'felt-piano')).toBe('keys')
    expect(family('sound', 'felt-piano', 'Intimate')).toBe('keys')
    expect(family('sound', 'string-bass')).toBe('bass')
    expect(family('sound', 'low-monks-cathedral')).toBe('voice')
    expect(family('sound', 'solo-cello-cathedral')).toBe('strings')
    expect(family('sound', 'club-kit')).toBe('drums')
    expect(family('effect', 'hall-reverb')).toBe('space')
    expect(family('effect', 'distance')).toBe('space')
    expect(family('effect', 'tape-echo', 'Dub wash')).toBe('echo')
    expect(family('effect', 'tape')).toBe('colour')
    expect(family('effect', 'compressor')).toBe('colour')
    expect(family('effect', 'empty-stairwell')).toBe('space')
    expect(family('effect', 'clean-ping-pong')).toBe('echo')
    expect(family('effect', 'worn-cassette')).toBe('colour')
    expect(family('recipe', 'door-close')).toBe('objects')
  })

  it('takes a preset of an instrument for what its name says it is', () => {
    const family = (id: string, preset: string) => named('sound', id, preset).family
    expect(family('ridge-lines', 'Dune bass')).toBe('bass')
    expect(family('ridge-lines', 'Winter bells')).toBe('bell')
    expect(family('flame-organ', 'Furnace choir')).toBe('voice')
    expect(family('dusk', 'Shimmer organ')).toBe('organ')
    // Of two things that its name says, it is the last.
    expect(family('bowed-string', 'Cello drone')).toBe('drone')
    expect(family('horns', 'Low brass choir')).toBe('voice')
    // What these are called is not what they are.
    expect(family('organ', 'Chapel flutes')).toBe('organ')
    expect(family('west-coast', 'Thumb piano')).toBe('plucked')
    expect(family('string-bass', 'Dark flat strings')).toBe('bass')
  })
})

describe('what the catalogue says to write', () => {
  // Every sound of the catalogue is written into a piece and read back, a batch at a time.
  it('is a sound that a part can have', async () => {
    const sounds = entries.filter(({ kind }) => kind === 'sound')
    const parts = sounds.map(({ id, preset }) => ({ sound: id, ...(preset && { preset }) }))
    expect(await saidOf(parts)).toEqual([])
  }, 30_000)

  it('is an effect that a part can go through', async () => {
    const effects = entries.filter(({ kind }) => kind === 'effect')
    const parts = effects.map(({ id, preset }) => ({
      sound: 'sub-bass',
      effects: [preset === undefined ? id : { device: id, preset }],
    }))
    expect(await saidOf(parts)).toEqual([])
  })

  it('is an effect that a space can be, and that the mix can go through', async () => {
    const effects = entries.filter(({ kind }) => kind === 'effect')
    const said: string[] = []
    for (let at = 0; at < effects.length; at += SPACES) {
      const some = effects
        .slice(at, at + SPACES)
        .map(({ id, preset }) => (preset === undefined ? id : { device: id, preset }))
      const spaces = Object.fromEntries(some.map((effect, n) => [`s${n}`, effect]))
      const send = Object.fromEntries(Object.keys(spaces).map((name) => [name, -6]))
      const { piece, issues } = await checkPiece({
        ...{ title: 'All of it', tempo: 120, parts: { a: { sound: 'sub-bass', send } } },
        ...{ spaces, mix: { effects: some } },
        ...{ sections: { A: { bars: 1, play: { a: 'C2:4' } } }, form: 'A' },
      })
      said.push(...issues.map(issueLine), ...(piece ? [] : [`no piece came of those from ${at}`]))
    }
    expect(said).toEqual([])
  })

  it('is a recipe that can be made', () => {
    const recipes = entries.filter(({ kind }) => kind === 'recipe')
    const said = recipes.flatMap(({ id }) => readRecipe(recipeNamed(id)?.recipe).issues)
    expect(said.map(issueLine)).toEqual([])
  })
})
