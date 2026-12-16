// One thing of the catalogue in full: what can be set on it, what it is made
// of, and what of it can be changed and written back.

import { describe, expect, it } from 'vitest'

import { FACTORY_CHAINS, FACTORY_PRESETS } from '../../dsp/factory'
import { factsOf } from '../catalogue/facts'
import { type CatalogueDescription, describeEntry } from '../catalogue/describe'
import { STOCK_DEVICES } from '../piece/sounds'
import { KINDS, readRecipe, recipeNamed } from '../sound'

type Of = CatalogueDescription['of']

/** A description, which has to be one of this. */
async function described<Wanted extends Of>(
  of: Wanted,
  ...asked: Parameters<typeof describeEntry>
): Promise<Extract<CatalogueDescription, { of: Wanted }>> {
  const found = await describeEntry(...asked)
  if (found?.of !== of) throw new Error(`${asked[0]} is described as ${found?.of ?? 'nothing'}`)
  return found as Extract<CatalogueDescription, { of: Wanted }>
}

/** A device as the engine has it. */
const deviceOf = (id: string) => {
  const device = STOCK_DEVICES.describe(id)
  if (!device) throw new Error(`There is no device ${id}`)
  return device
}

describe('a device', () => {
  it('has every control, with its range, what it usually is, its unit and what it does', async () => {
    const { controls } = await described('device', 'tape-echo')
    const { params } = deviceOf('tape-echo')
    expect(Object.keys(controls)).toEqual(Object.keys(params))
    expect(controls.feedback).toEqual({
      name: params.feedback.name,
      says: params.feedback.description,
      ...{ least: params.feedback.min, most: params.feedback.max, usual: params.feedback.default },
    })
    expect(controls.time).toMatchObject({ unit: params.time.unit })
    for (const { says, least, most } of Object.values(controls)) {
      expect(says).not.toBe('')
      expect(least).toBeLessThan(most)
    }
  })

  it('has the settings of a control by their names, where it has such', async () => {
    const { controls } = await described('device', 'filter')
    expect(controls.type.words?.length).toBeGreaterThan(2)
    expect(controls.type.words).toContain(controls.type.usual)
  })

  it('has its presets, each with how it measures', async () => {
    const { entry, presets } = await described('device', 'felt-piano')
    expect(entry).toMatchObject({ kind: 'sound', id: 'felt-piano', family: 'keys' })
    expect(entry.facts).toEqual(factsOf(entry))
    const names = Object.keys(deviceOf('felt-piano').presets ?? {})
    expect(presets.map(({ preset }) => preset)).toEqual(names)
    for (const one of presets) expect(one.facts).toEqual(factsOf(one))
  })

  it('is told as a preset of it sets it', async () => {
    const { presets = {}, params } = deviceOf('tape-echo')
    const set = presets['Dub wash']
    const { entry, controls } = await described('device', 'tape-echo', 'Dub wash')
    expect(entry).toMatchObject({ id: 'tape-echo', preset: 'Dub wash' })
    expect(Object.keys(set).length).toBeGreaterThan(2)
    for (const [name, { usual }] of Object.entries(controls)) {
      const { choices, min, default: plain } = params[name]
      const value = set[name] ?? plain
      expect(usual, name).toBe(choices ? choices[value - min] : value)
    }
  })

  it('has the drums of a kit by their names', async () => {
    expect((await described('device', 'drum-kit')).drums).toEqual(
      expect.arrayContaining(['kick', 'snare', 'closed hat', 'open hat']),
    )
    expect((await described('device', 'felt-piano')).drums).toBeUndefined()
  })
})

describe('a preset of the bank', () => {
  it('has its instrument as it is set, and what that goes through', async () => {
    const { instrument, effects } = FACTORY_PRESETS.find(
      ({ id }) => id === 'low-monks-cathedral',
    ) ?? {
      instrument: { deviceId: '' },
      effects: [],
    }
    const found = await described('preset', 'low-monks-cathedral')
    const { deviceId, ...settings } = instrument
    expect(found.instrument).toEqual({ device: deviceId, ...settings })
    expect(found.effects.map(({ device }) => device)).toEqual(
      effects.map((effect) => effect.deviceId),
    )
    expect(found.effects.length).toBeGreaterThan(0)
    expect(found.entry.facts).toEqual(factsOf(found.entry))
    expect(found.drums).toBeUndefined()
  })

  it('has the drums of the kit that plays it, and the maker that writes its notes', async () => {
    const struck = FACTORY_PRESETS.find(({ instrument }) => instrument.deviceId === 'club-kit')
    expect((await described('preset', struck?.id ?? '')).drums).toContain('cowbell')
    const made = FACTORY_PRESETS.find(({ maker }) => maker !== undefined)
    expect((await described('preset', made?.id ?? '')).maker).toEqual(made?.maker)
  })
})

describe('a chain', () => {
  it('has its devices in their order, each as it is set', async () => {
    const chain = FACTORY_CHAINS.find(({ effects }) => effects.length > 2)
    const found = await described('chain', chain?.id ?? '')
    expect(found.effects).toEqual(
      chain?.effects.map(({ deviceId, ...settings }) => ({ device: deviceId, ...settings })),
    )
    expect(found.entry.kind).toBe('effect')
    expect(found.entry.facts).toEqual(factsOf(found.entry))
  })
})

describe('a recipe', () => {
  it('is the recipe itself, which can be changed and made', async () => {
    const { recipe, entry } = await described('recipe', 'door-close')
    expect(recipe).toEqual(recipeNamed('door-close')?.recipe)
    expect(entry.facts).toEqual(factsOf(entry))
    recipe.title = 'A door far below'
    const { issues } = readRecipe({ ...recipe, space: 'cave' })
    expect(issues).toEqual([])
    // What was changed is whoever asked's own.
    expect(recipeNamed('door-close')?.recipe.title).not.toBe('A door far below')
  })

  it('has for each kind of layer in it what can be said of one', async () => {
    const { recipe, kinds } = await described('recipe', 'door-close')
    const inIt = new Set(Object.values(recipe.layers).map(({ kind }) => kind))
    expect(new Set(Object.keys(kinds))).toEqual(inIt)
    for (const kind of inIt) {
      expect(kinds[kind]).toEqual({ about: KINDS[kind].about, handles: KINDS[kind].handles })
    }
  })
})

describe('what is asked for', () => {
  it('is nothing where there is no such preset of it', async () => {
    expect(await describeEntry('felt-piano', 'qwzx')).toBeUndefined()
    expect(await describeEntry('door-close', 'Close')).toBeUndefined()
  })

  it('is a sound first, where an effect or a recipe has the same id, or what is said beside it', async () => {
    expect((await describeEntry('overtone-singer'))?.of).toBe('preset')
    expect((await describeEntry('overtone-singer', undefined, { kind: 'effect' }))?.of).not.toBe(
      'preset',
    )
    expect((await describeEntry('underwater'))?.entry.kind).toBe('effect')
    expect((await describeEntry('underwater', undefined, { kind: 'recipe' }))?.of).toBe('recipe')
    expect(await describeEntry('felt-piano', undefined, { kind: 'recipe' })).toBeUndefined()
  })
})
