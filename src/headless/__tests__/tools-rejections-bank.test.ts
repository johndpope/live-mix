// What comes with the package and is the same sound twice: a preset of an
// instrument, and a patch of the bank that plays just that with effects behind
// it. Whoever is done with the one hears no other in the second.

import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { FACTORY_PRESETS, loadFactoryPacks } from '../../dsp/factory'
import { catalogueEntries } from '../catalogue'
import { type ToolHost } from '../tools/host'
import { pieceOf, say, searched, toldOfPiece } from './rejections-support'
import { readAssetsFromSource } from './support'
import { hostOf } from './tools-support'

vi.setConfig({ testTimeout: 60_000 })
beforeAll(readAssetsFromSource)

let host: ToolHost
beforeEach(() => {
  host = hostOf()
})

/** All that a search for this tells of. */
const offered = async (text: string): Promise<readonly string[]> =>
  (await searched(host, { text, kind: 'instrument', limit: 40 })).builtIn

/** What a piece that plays a sound is told of it, where it was rejected. */
const told = async (sound: string): Promise<string | undefined> =>
  /^- parts\.a\.sound: .* was rejected.*$/m.exec(
    await toldOfPiece(host, pieceOf({ a: { sound } })),
  )?.[0]

describe('a patch that plays a preset with nothing of it changed', () => {
  it.each([
    ['drum-kit: Felt kit', ['drum-felt-small-room']],
    ['flute: Canyon flute', ['canyon-flute', 'mirror-on-d-flute-over-choir']],
    // It names no preset, and the kit comes with this one.
    ['glitch-kit: Clean clicks', ['glitch-clicks-small-room']],
  ])('goes with %s, and comes back with it', async (preset, patches) => {
    const [device, name] = preset.split(': ')
    const before = await offered(preset)
    expect(before).toEqual(expect.arrayContaining([preset, patches[0]]))

    expect(await say(host, { reject: [preset], said: 'that hat is awful' })).toBe(
      `${device} with the preset "${name}" is not offered again ("that hat is awful"). What is the same with effects behind it goes too: ${patches.join(' and ')}. ${device} is still offered with its other presets: "whole":"instrument" rejects those too.`,
    )
    const after = await offered(preset)
    expect(after.filter((each) => each === preset || patches.includes(each))).toEqual([])
    expect(after.length).toBeGreaterThan(5)
    for (const patch of patches) {
      expect(await told(patch)).toMatch(
        `was rejected with ${device} with the preset "${name}" ("that hat is awful")`,
      )
    }
    await say(host, { allow: [preset] })
    expect(await offered(preset)).toEqual(before)
  })

  it('goes with it where it is in a pack', async () => {
    const patch = 'falling-inner-line-plain-strings-one-step'
    expect(await told(patch)).toBeUndefined()
    await say(host, { reject: ['felt-piano: Still strings'], said: 'no strings' })
    expect(await told(patch)).toMatch(
      'was rejected with felt-piano with the preset "Still strings" ("no strings")',
    )
  })

  it('can come back alone, and does not take the preset along where it is rejected itself', async () => {
    const [preset, patch] = ['drum-kit: Felt kit', 'drum-felt-small-room']
    const isOffered = async (): Promise<readonly boolean[]> => {
      const all = await offered('felt drum kit')
      return [preset, patch].map((each) => all.includes(each))
    }
    expect(await isOffered()).toEqual([true, true])
    await say(host, { reject: [preset] })
    expect(await isOffered()).toEqual([false, false])
    await say(host, { allow: [patch] })
    expect(await isOffered()).toEqual([false, true])
    expect(await told(patch)).toBeUndefined()
    await say(host, { allow: [preset], reject: [patch] })
    expect(await isOffered()).toEqual([true, false])
  })
})

describe('a patch that sets something of the preset that it begins from', () => {
  it('is another sound, which comes later in a search once the preset was rejected', async () => {
    const [preset, patch] = ['drum-kit: Small and tight', 'drum-tight-small']
    const before = await offered('dry drum kit')
    expect(before).toEqual(expect.arrayContaining([preset, patch]))
    expect(await say(host, { reject: [preset] })).not.toContain(patch)
    const after = await offered('dry drum kit')
    expect(after).not.toContain(preset)
    expect(after.indexOf(patch)).toBeGreaterThan(before.indexOf(patch))
    expect(await told(patch)).toBeUndefined()
  })
})

describe('the list of all of a kind', () => {
  /** What is named in it, and what is said to be left out of it. */
  async function listOf(kind: string) {
    const { text } = await searched(host, { kind, from: 'built-in' })
    const named = [...text.matchAll(/^- [^:]+: (.*)$/gm)].flatMap(([, ids]) => ids.split(', '))
    return { named: named.sort(), out: /^.*left out, because.*$/m.exec(text)?.[0] }
  }

  it.each([
    ['instrument', 'felt-piano', 'Felt'],
    ['effect', 'tape', 'Quarter inch'],
  ])('has the %s %s for as long as only %s of it was rejected', async (kind, id, preset) => {
    const before = await listOf(kind)
    expect(before.named).toContain(id)

    const said = await say(host, { reject: [`${id}: ${preset}`], said: 'no' })
    expect(said).toContain(`${id} is still offered with its other presets`)
    const after = await listOf(kind)
    expect(after.named).toEqual(before.named)
    expect(after.out).toContain(`${id} with the preset "${preset}" ("no")`)

    await say(host, { allow: [`${id}: ${preset}`] })
    await say(host, { reject: [`${id}: ${preset}`], whole: 'instrument', said: 'not at all' })
    const none = await listOf(kind)
    expect(none.named).toEqual(before.named.filter((each) => each !== id))
    expect(none.out).toContain(`because it was rejected: ${id} ("not at all")`)
  })
})

describe('an instrument that is rejected whole', () => {
  it.each(['drum-kit', 'felt-piano', 'tape'])('says how much goes with %s', async (id) => {
    const presets = catalogueEntries().filter((each) => each.id === id && each.preset).length
    const all = [...FACTORY_PRESETS, ...(await loadFactoryPacks())]
    const sounds = all.filter(({ instrument }) => instrument.deviceId === id).length
    const [preset] = catalogueEntries().filter((each) => each.id === id && each.preset)
    const plays = sounds === 0 ? '' : `, nor the ${sounds} sounds that it plays`
    expect(
      await say(host, { reject: [`${id}: ${preset.preset}`], whole: 'instrument', said: 'no' }),
    ).toBe(`${id} is not offered again, nor any of its ${presets} presets${plays} ("no").`)
    expect(sounds > 0).toBe(id !== 'tape')
  })
})
