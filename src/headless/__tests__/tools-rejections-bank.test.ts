// What comes with the package and is the same sound twice: a preset of an
// instrument, and a patch of the bank that plays just that with effects behind
// it. Whoever is done with the one hears no other in the second.

import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { FACTORY_PRESETS, loadFactoryPacks } from '../../dsp/factory'
import { catalogueEntries } from '../catalogue'
import { describeSoundsTool } from '../tools/describe-sounds'
import { type ToolHost } from '../tools/host'
import { keepVerdict } from '../tools/keep-verdict'
import { answerOf, pieceOf, say, searched, toldOfPiece, tried } from './rejections-support'
import { readAssetsFromSource } from './support'
import { hostOf } from './tools-support'

vi.setConfig({ testTimeout: 60_000 })
beforeAll(readAssetsFromSource)

let host: ToolHost
beforeEach(() => {
  host = hostOf()
})

/** All that was turned down, as whoever asks for that is told of it. */
const kept = (): Promise<string> => answerOf(keepVerdict, {}, host)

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

  it.each([
    ['ensemble-strings-hall', '', 'string-machine: Ensemble strings'],
    // It is in a pack.
    [
      'falling-inner-line-plain-strings-one-step',
      ' "Plain strings, one step"',
      'felt-piano: Still strings',
    ],
  ])('is said to go with it where that alone was left: %s', async (patch, name, preset) => {
    const [device] = preset.split(': ')
    await say(host, { reject: [device], said: 'no more of it' })
    await say(host, { allow: [patch] })
    expect(await told(patch)).toBeUndefined()

    const said = { reject: [preset], said: 'too dull' }
    expect(await say(host, said)).toContain(
      ` That ends what was allowed of it: ${patch}${name}. To keep that one: "allow":["${patch}"] in the same call.`,
    )
    expect(await told(patch)).toMatch('was rejected')
    expect(await kept()).not.toContain('but for')
    await say(host, { ...said, allow: [patch] })
    expect(await told(patch)).toBeUndefined()
    expect(await kept()).toMatch(new RegExp(`"no more of it".*, but for "${patch}"$`, 'm'))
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

  it('is not said to go with it where it was allowed in the same call', async () => {
    const said = { reject: ['flute: Canyon flute'], said: 'too airy' }
    const goes = (patches: string): string =>
      `What is the same with effects behind it goes too: ${patches}. `
    const [first, second] = ['canyon-flute', 'mirror-on-d-flute-over-choir']
    const one = await say(host, { ...said, allow: [first] })
    expect(one).toContain(`("too airy"), but for ${first}. ${goes(second)}`)
    const both = await say(host, { ...said, allow: [first, second] })
    expect(both).toContain(`("too airy"), but for ${first} and ${second} "`)
    expect(both).not.toContain('goes too')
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

describe('the preset that a patch is made of, once that patch was rejected', () => {
  const NO = 'never that one again'
  /** What is said of the patch itself, by what it is called. */
  const no = (patch: string): string => `${patch} is not offered again ("${NO}").`
  const others = (device: string): string =>
    `${device} is still offered with its other presets: "whole":"instrument" rejects those too.`

  it.each([
    ['drum-felt-small-room', 'Felt kit small room', 'drum-kit', 'Felt kit', '', 'drums'],
    // It has another level and another width.
    ['crystal-pad-drift', 'Crystal pad', 'fm-glass', 'Crystal pad', 'nearly ', 'pad'],
    // It names no preset, and the kit comes with this one.
    [
      'glitch-clicks-small-room',
      'Clean clicks small room',
      'glitch-kit',
      'Clean clicks',
      '',
      'drums',
    ],
    // It is in a pack.
    [
      'oxide-brushed-chord-worn',
      'Brushed chord, worn',
      'chord-harp',
      'Brushed chord',
      '',
      'chords',
    ],
  ])('is named with what turns it down too: %s', async (id, name, device, preset, nearly, as) => {
    const [handle, called] = [`${device}: ${preset}`, `${device} with the preset "${preset}"`]
    expect(await say(host, { reject: [id], said: NO })).toBe(
      `${no(`${id} "${name}"`)} It is ${nearly}${called} and effects behind it, and that is still offered: "reject":["${handle}"] turns it down too.`,
    )
    expect(await told(handle)).toBeUndefined()

    const behind = (where = ''): string =>
      `hey turned down ${nearly}the same${where} with effects behind it: ${id} "${name}" ("${NO}")`
    const { text, builtIn } = await searched(host, { text: handle, limit: 5 })
    expect(builtIn).toContain(handle)
    const line = text.split('\n').find((each) => each.startsWith(`- ${called}: `))
    expect(line).toMatch(new RegExp(`[^.]\\. T${escaped(behind())}\\.$`))
    expect(await answerOf(describeSoundsTool, { sounds: [handle] }, host)).toContain(
      `\n- t${behind()}\n`,
    )
    const { text: trial } = await tried(host, [handle], as)
    expect(trial).toContain(`\nT${behind(' as number 1')}.\n`)
    const parts = { a: { sound: device, preset }, b: { sound: device, preset } }
    expect(await toldOfPiece(host, pieceOf(parts))).toContain(
      `\nT${behind(' as parts.a.sound and parts.b.sound')}.\n`,
    )

    await say(host, { reject: [handle], said: 'nor this' })
    const { text: later } = await tried(host, [handle], as)
    expect(later).toContain('was rejected ("nor this")')
    expect(later).not.toContain('hey turned down')
    await say(host, { allow: [id, handle] })
    expect((await tried(host, [handle], as)).text).not.toContain('hey turned down')
  })

  it('is told where that is an instrument as it comes, which is none of its presets', async () => {
    const [patch, kit] = ['club-small-room "Small room club kit"', 'club-kit']
    const said = await say(host, { reject: ['club-small-room'], said: NO })
    expect(said).toBe(
      `${no(patch)} It is nearly ${kit} as it comes and effects behind it. ${kit} is still offered with its presets: "whole":"instrument" rejects those too.`,
    )
    expect((await searched(host, { text: kit, limit: 3 })).text).toContain(
      `They turned down nearly the same with effects behind it: ${patch} ("${NO}")`,
    )
    // What it says to add takes along the kit as it comes.
    await say(host, { reject: ['club-small-room'], whole: 'instrument', said: NO })
    expect(await told(kit)).toMatch('was rejected')
    expect(await say(host, { reject: ['club-small-room'] })).not.toContain('as it comes')
  })

  it.each([
    ['has settings of its own', 'panning-tine-keys', 'fm-glass'],
    ['has three of them', 'warm-chorus-pad', 'ember'],
    ['plays a second instrument', 'companion-voice-flute-bell', 'flute'],
  ])('is none where the patch %s', async (_, id, device) => {
    const said = await say(host, { reject: [id], said: NO })
    expect(said).toMatch(new RegExp(`^${id}( "[^"]+")? is not offered again \\("${NO}"\\)\\. `))
    expect(said.endsWith(others(device))).toBe(true)
  })

  it('is not named where it was turned down before, or goes in the same call', async () => {
    const [patch, handle] = ['drum-felt-small-room', 'drum-kit: Felt kit']
    expect(await say(host, { reject: [patch, handle], said: NO })).not.toContain('It is drum-kit')
    const said = await say(host, { reject: [patch], said: NO })
    const again = 'That was said already, and stays.'
    expect(said).toBe(`${no(`${patch} "Felt kit small room"`)} ${again} ${others('drum-kit')}`)
  })

  it('is told with each that was turned down', async () => {
    await say(host, { reject: ['murmur-turning'], said: 'eerie' })
    await say(host, { reject: ['voices-far-off'], said: NO })
    // The second of them has another level.
    expect((await tried(host, ['shortwave: Far voices'], 'pad')).text).toMatch(
      new RegExp(
        `^They turned down nearly the same as number 1 with effects behind it: murmur-turning \\("eerie"\\) and voices-far-off \\("${NO}"\\)\\.$`,
        'm',
      ),
    )
  })
})

const escaped = (text: string): string => text.replace(/[()".]/g, '\\$&')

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
    const plays = sounds === 0 ? '' : `, nor the ${sounds} sounds that play it`
    expect(
      await say(host, { reject: [`${id}: ${preset.preset}`], whole: 'instrument', said: 'no' }),
    ).toBe(`${id} is not offered again, nor any of its ${presets} presets${plays} ("no").`)
    expect(sounds > 0).toBe(id !== 'tape')
  })
})
