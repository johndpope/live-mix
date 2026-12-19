// What make_sound takes that has one reading, and what its answer tells beside
// the report: a sound of the bank in a layer of notes, what was made and lost
// its file, a length that cuts off the space, and how loud each variation is.

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { bankSound } from '../piece/sounds'
import { BALANCE_BANDS } from '../report'
import { readRecipe, renderSound } from '../sound'
import { soundFinder } from '../tools/finder'
import { type ToolHost } from '../tools/host'
import { makeMusic } from '../tools/make-music'
import { makeSound } from '../tools/make-sound'
import { callTool, type HeadlessTool } from '../tools/tool'
import { type TakesReport } from '../tools/variations-report'
import { readAssetsFromSource } from './support'
import { hostOf } from './tools-support'

// The first search by words goes through all that the package has.
vi.setConfig({ testTimeout: 120_000 })
beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

let host: ToolHost
beforeEach(() => {
  host = hostOf()
})

const answer = async (
  tool: HeadlessTool,
  args: JsonObject,
): Promise<{ text: string; failed: boolean }> => {
  const { text, failed = false } = await callTool(tool, args, host, {})
  return { text, failed }
}

/** The answer of a call that did what was asked. */
async function done(args: JsonObject, tool = makeSound): Promise<string> {
  const { text, failed } = await answer(tool, args)
  expect(failed, text).toBe(false)
  return text
}

/** The answer of a call that did not. */
async function refusal(args: JsonObject, tool = makeSound): Promise<string> {
  const { text, failed } = await answer(tool, args)
  expect(failed, text).toBe(true)
  return text
}

async function keptAs(name: string) {
  const found = await host.works.open(name)
  if (!('work' in found)) throw new Error(`${name} is not there`)
  return found.work
}

const TAP: JsonObject = {
  ...{ title: 'Tap', variations: 2 },
  layers: { wood: { kind: 'struck', ring: 0.1 } },
}

describe('a layer of notes', () => {
  const playing = (sound: string, more: JsonObject = {}): JsonObject => ({
    sound: { title: 'Sign', layers: { bars: { kind: 'played', sound, notes: 'C4:0.2', ...more } } },
  })

  it('plays a sound of the bank, which is written out in what is kept', async () => {
    const bank = bankSound('short-wood-marimba')
    const { instrument, effects } =
      bank?.plays.kind === 'instrument' ? bank.plays.patch : { instrument: undefined, effects: [] }
    const text = await done(playing('short-wood-marimba'))
    expect(text).toContain(
      '- layers.bars.sound: "Short wood marimba" is a sound of the bank: modal-bells with settings and effects of its own, which were written in its place\n',
    )
    const { document } = await keptAs('sign@1')
    expect(document.layers).toEqual({
      bars: {
        ...{ kind: 'played', sound: instrument?.deviceId, preset: instrument?.preset },
        ...{ params: instrument?.params, notes: 'C4:0.2' },
        effects: effects.map(({ deviceId, ...set }) => ({ device: deviceId, ...set })),
      },
    })
    // What is written out is the whole of it.
    expect(readRecipe(document)).toMatchObject({ document, issues: [] })
  })

  it.each([
    [
      'a recipe',
      'horse-gallop',
      '"horse-gallop" is a recording, and a layer of the kind "played" plays notes on an instrument. One that plays a recording is {"kind":"recorded","sound":"horse-gallop"}',
    ],
    [
      'nearly the name of one',
      'short-wood-marimbas',
      'there is no instrument "short-wood-marimbas". Nearest: short-wood-marimba.',
    ],
    [
      'one that is handed its sounds',
      'low-tape-pad',
      '"low-tape-pad" is played by sampler, which plays a sound it is given',
    ],
    [
      'nothing',
      'blorptangle',
      'there is no instrument "blorptangle". find_sounds with "kind": "instrument"',
    ],
  ])('is told what plays instead where it names %s', async (_what, asked, said) => {
    expect(await refusal(playing(asked))).toContain(`- layers.bars.sound: ${said}`)
  })

  it('is shown how a sound of a pack is written out, which can be sent as it stands', async () => {
    const text = await refusal(playing('soft-pedal-low-marimba-roll'))
    const [, layer] = /is written out in a layer: (\{.*\})/.exec(text) ?? []
    const bars = JSON.parse(layer ?? '{}') as JsonObject
    expect(bars).toMatchObject({ kind: 'played', sound: 'mallets', notes: 'C4:0.2' })
    expect(await done({ sound: { title: 'Roll', layers: { bars } }, check: true })).not.toContain(
      'mended',
    )
  })
})

describe('one recording cut into parts, each in a layer', () => {
  const door = { kind: 'recorded', sound: 'door-close' }
  const cutAt3000 = (title: string, upper: JsonObject = {}, lower: JsonObject = {}): JsonObject => {
    const layers = {
      lower: { ...door, highCut: 3000, ...lower },
      upper: { ...door, lowCut: 3000, ...upper },
    }
    return { sound: { title, layers } }
  }
  /** How far what lies over 4 kHz is over an even mix, in dB. */
  const highs = async (name: string): Promise<number> => {
    const { balance } = (await keptAs(name)).report.whole
    return balance[BALANCE_BANDS.findIndex(([band]) => band === 'highs')] ?? NaN
  }

  it('is told at which level the softer part comes back as it was', async () => {
    await done({ sound: { title: 'Whole', layers: { door } } })
    const text = await done(cutAt3000('Halves'))
    const [, softer, level] =
      /- layers\.upper: is another part of the recording that "lower" plays, .* it is ([\d.]+) dB softer than that one: "level": (-[\d.]+) puts the two together as they were\n/.exec(
        text,
      ) ?? []
    expect(level, text).toBe(`-${softer}`)
    expect(text).not.toContain('layers.lower')
    expect(await highs('halves@1')).toBeGreaterThan((await highs('whole@1')) + 8)
    const put = await done(cutAt3000('Put together', { level: Number(level) }))
    expect(put).not.toContain('layers.upper')
    expect(Math.abs((await highs('put-together@1')) - (await highs('whole@1')))).toBeLessThan(2.5)
    // It counts from the level of the other one.
    expect(await done({ ...cutAt3000('Softer', {}, { level: -3 }), check: true })).toContain(
      `"level": ${(Number(level) - 3).toFixed(1).replace(/\.0$/, '')} puts`,
    )
  })

  it('is no part where it is heard at another time, or whole', async () => {
    for (const [upper, lower] of [
      [{ at: 0.5 }, {}],
      [{}, { highCut: null }],
    ] as const) {
      const { sound } = cutAt3000('Apart', upper, lower)
      expect(await done({ sound, check: true })).not.toContain('another part')
    }
  })
})

describe('what was made and lost its file', () => {
  /** The host without the sound of what is called so, as if a person had thrown its file away. */
  function lose(name: string): void {
    const { works } = host
    const audio = (asked: string) =>
      asked.startsWith(name)
        ? Promise.reject(new Error(`The sound of "${asked}" cannot be read.`))
        : works.audio(asked)
    host = { ...host, works: { ...works, audio } }
  }

  it('is made again from its recipe where a layer plays it, and that is said', async () => {
    await done({ sound: TAP })
    const [, second] = await host.works.audio('tap@1')
    lose('tap')
    const hit = { kind: 'recorded', sound: 'tap@1-2' }
    expect(await done({ sound: { title: 'Boom', layers: { hit } } })).toContain(
      '- layers.hit.sound: the sound of tap@1-2 is not there any more, so it was made again from its recipe\n',
    )
    const { value } = readRecipe((await keptAs('boom@1')).document)
    if (!value) throw new Error('the recipe of boom@1 cannot be read')
    const [boom] = await host.works.audio('boom@1')
    expect(boom).toEqual(await renderSound(value, { sounds: () => second }))
  })

  it('is played by a piece as well, in as many takes as it had', async () => {
    await done({ sound: TAP })
    const before = await host.works.audio('tap@1')
    lose('tap')
    const found = await soundFinder(host).find('tap')
    if ('wrong' in found || found.sound.plays.kind !== 'recording') throw new Error('not found')
    expect(found.said).toBe(
      '"tap" is tap@1. The sound of that is not there any more, so it was made again from its recipe',
    )
    expect(await found.sound.plays.takes()).toEqual(before)
  })

  it('is refused where it is a piece, which is asked for by itself', async () => {
    const piece = {
      ...{ title: 'Tune', tempo: 120, parts: { keys: { sound: 'mallets' } } },
      ...{ sections: { A: { bars: 1, play: { keys: { notes: 'C4:4' } } } }, form: ['A'] },
    }
    await done({ piece }, makeMusic)
    lose('tune')
    const hit = { kind: 'recorded', sound: 'tune@1' }
    expect(await refusal({ sound: { title: 'Boom', layers: { hit } } })).toContain(
      '- layers.hit.sound: The sound of "tune@1" cannot be read.',
    )
  })
})

describe('a sound with a length of its own in a space', () => {
  const dropped = (title: string, layer: JsonObject, more: JsonObject): JsonObject => ({
    sound: { title, ...more, layers: { it: { kind: 'struck', ...layer } } },
  })
  const stone: JsonObject = { material: 'stone', ring: 0.1 }

  it.each<[string, string, JsonObject, number, JsonObject]>([
    ['the space', 'the space "cave"', stone, 1, { space: { name: 'cave', wet: 0.4 } }],
    // One that is told by its length alone has no name.
    ['its ring', 'its space', stone, 0.6, { space: { decaySec: 2, wet: 0.4 } }],
    // The bar rings for longer than the box around it, the last of it slower than the first.
    ['itself', 'the space "box"', { material: 'metal', ring: 0.8 }, 1, { space: 'box' }],
    // Right before it is cut off this one dies away slower than it does later on.
    ['what is left', 'the space "cave"', { material: 'stone' }, 1, { space: 'cave' }],
  ])(
    'is told that it cuts off %s, and how long it would be without',
    async (_what, where, layer, seconds, space) => {
      const text = await done(dropped('Cut', layer, { seconds, ...space }))
      const said = `- its "seconds" end it while it still rings in ${where}, `
      expect(text).toContain(said)
      const [, under, about] =
        /^([\d.]+) dB under its loudest moment\. With "fade": \[0, [\d.]+\] beside them it dies away by then\. Without "seconds" it is over after about ([\d.]+) s\n/.exec(
          text.slice(text.indexOf(said) + said.length),
        ) ?? []
      expect(Number(under)).toBeGreaterThan(5)
      expect(Number(under)).toBeLessThan(50)
      expect(await done(dropped('Free', layer, space))).not.toContain('still rings')
      const free = (await keptAs('free@1')).report.whole.seconds
      expect(free).toBeGreaterThan(seconds)
      expect(Math.abs(Number(about) - free)).toBeLessThan(0.06)
      // One that ends where it is over by itself has nothing to be told.
      const whole = await done(dropped('Whole', layer, { seconds: free, ...space }))
      expect(whole).not.toContain('still rings')
    },
  )

  it('is told the fade with which it dies away by then, and with it nothing more', async () => {
    const more = { seconds: 3, space: 'cathedral' }
    const text = await done(dropped('Cut', { material: 'metal' }, more))
    const [, fade] = /With "fade": (\[0, [\d.]+\]) beside them/.exec(text) ?? []
    expect(fade).toBe('[0, 1]')
    const gone = dropped('Gone', { material: 'metal' }, { ...more, fade: [0, 1] })
    const faded = await done(gone)
    expect(faded).not.toContain('still rings')
    expect(faded).not.toMatch(/ends? .*sudden|cut off/i)
    expect((await keptAs('gone@1')).report.whole.seconds).toBe(3)
    // A fade of no more than what lets go of it anyway changes nothing, and is told as none is.
    const short = dropped('Short', { material: 'metal' }, { ...more, fade: [0, 0.1] })
    expect(await done(short)).toContain('still rings')
  })

  it.each<[string, JsonObject, string]>([
    ['a layer that has no end of its own', { wind: { kind: 'blown' } }, '"wind" goes'],
    ['one that is over no sooner', { wind: { kind: 'blown', seconds: 2 } }, '"wind" goes'],
    [
      'those that come again until then',
      {
        ...{ one: { kind: 'struck', ring: 0.1, repeat: { every: 0.4 } } },
        // This one is over by itself.
        ...{ last: { kind: 'struck', ring: 0.1, at: 1 } },
        two: { kind: 'struck', ring: 0.1, repeat: { every: 0.5 } },
      },
      '"one" and "two" go',
    ],
  ])('is told that %s leaves the space no time', async (_what, layers, who) => {
    const sound = { title: 'Gust', seconds: 2, space: 'cave', layers }
    const text = await done({ sound })
    expect(text).toMatch(
      /still rings in the space "cave", [\d.]+ dB under its loudest moment\. With "fade": \[0, 0\.7\] beside them it dies away by then\. "[^\n]+ the space rings out\n/,
    )
    expect(text).toContain(` ${who} on to the end, which leaves the space no time.`)
  })

  it('is told nothing where nobody would miss what is cut off', async () => {
    const sound = { title: 'Gust', seconds: 2, layers: { wind: { kind: 'blown' } } }
    // A small room is gone in a moment, and one that is not heard is not there.
    for (const space of ['small room', { name: 'cave', wet: 0 }]) {
      expect(await done({ sound: { ...sound, space } })).not.toContain('still rings')
    }
  })
})

describe('the variations of a sound', () => {
  it('are said to be equally loud, with the peak of each, and that is kept', async () => {
    const text = await done({ sound: { ...TAP, variations: 3 } })
    const { takes = [] } = (await keptAs('tap@1')).report as TakesReport
    expect(takes).toHaveLength(3)
    const loudest = takes.map((take) => take.loudest ?? NaN)
    expect(Math.max(...loudest) - Math.min(...loudest)).toBeLessThan(0.5)
    const each = (levels: readonly (number | null)[]): string => {
      const [one, two, three] = levels.map((level) => level?.toFixed(1))
      return `${one}, ${two} and ${three}`
    }
    expect(text).toContain(
      `They are brought to one loudness, and their peaks come out as they do: loudest moment ${each(loudest)} LUFS, peak ${each(takes.map(({ peak }) => peak))} dBTP.\n`,
    )
    expect(await done({ sound: { ...TAP, title: 'One tap', variations: 1 } })).not.toContain(
      'brought to one loudness',
    )
  })
})
