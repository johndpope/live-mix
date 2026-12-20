// What was made for one round of a game's sound is held for the next. Whoever
// writes a scene moves one thing and hears it again, many times over. What is
// held here is that nothing is made twice, and that a round out of what was
// there is to the last sample what a program makes that had nothing.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { HeldRenders } from '../piece/held'
import { type Report } from '../report'
import { bakeGameAudio } from '../tools/bake-game-audio'
import { type ToolHost } from '../tools/host'
import { rehearseGameAudio } from '../tools/rehearse-game-audio'
import { callTool } from '../tools/tool'
import { heldGames, KNOCK, toneOf, UNPACKED, watched, withFiles } from './game-support'
import { STRICT } from './piece-support'
import { readAssetsFromSource } from './support'
import { hostOf } from './tools-support'

vi.setConfig({ testTimeout: 60_000 })
beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const WIND: JsonObject = { ...KNOCK, loop: true, seconds: 0.4 }
const VILLAGE: JsonObject = {
  piece: {
    ...{ feel: STRICT, tempo: 240, form: 'a b', loop: true },
    parts: { thud: './thud.wav', bell: './bell.wav' },
    sections: {
      a: { bars: 1, play: { thud: 'x...x...x...x...', bell: 'A4:4' } },
      b: { bars: 1, play: { thud: 'x...............' } },
    },
  },
  layers: { tune: { parts: ['bell'], when: { danger: 0.5 } } },
}

/** A bank with one of everything that is made: seven things, two of which are one sound. */
const BANK: JsonObject = {
  title: 'Harbour',
  dials: { danger: 1 },
  sounds: {
    knock: { sound: KNOCK },
    step: { sound: { ...KNOCK, seed: 2, variations: 2 } },
    // It does not go round, which is told of it in each round.
    motor: { sound: { ...KNOCK, seed: 3 }, held: true },
  },
  music: { village: VILLAGE },
  ambience: {
    night: { beds: { wind: { sound: WIND } } },
    storm: { beds: { wind: { sound: WIND, level: 6 } } },
  },
  lines: { welcome: { file: './welcome.wav' } },
}
const scriptOf = (knocksAt: number): JsonObject[] => [
  { at: 0, music: 'village', ambience: 'night' },
  { at: 0.2, hold: 'motor' },
  { at: knocksAt, play: 'knock' },
  { at: 0.7, play: 'step' },
  { at: 1, say: 'welcome' },
  { at: 1.2, ambience: 'storm' },
]
const ROUND: JsonObject = { bank: BANK, script: scriptOf(0.5), seconds: 2 }

const FILES = {
  './thud.wav': toneOf(0.1, 0.5),
  './bell.wav': toneOf(0.4, 0.2),
  './welcome.wav': toneOf(0.5, 0.1),
}

/** A program that has made nothing yet, and what comes of each call to it. */
function program(over: Partial<ToolHost> = {}) {
  const { workers, jobs } = watched()
  const { games, files } = heldGames(UNPACKED)
  const host = hostOf({ workers, games, ...withFiles(FILES), ...over })
  const called = async (tool: Parameters<typeof callTool>[0], args: JsonObject) => {
    jobs.length = 0
    const { text, data, failed } = await callTool(tool, args, host)
    if (failed) throw new Error(text)
    /** How often something was made into sound for it. Measuring is none of that. */
    const made = jobs.filter((job) => job !== 'measure').length
    return { text, data, made }
  }
  const rehearse = async (args: JsonObject) => {
    const { text, data, made } = await called(rehearseGameAudio, args)
    const [{ channels }] = await host.works.audio(data?.name as string)
    const sound = Buffer.concat(channels.map((each) => Buffer.from(Float32Array.from(each).buffer)))
    return { made, took: text.split('\n')[1], sound, report: data?.report as unknown as Report }
  }
  const bake = async (args: JsonObject) => {
    const { text, made } = await called(bakeGameAudio, args)
    return { text, made, files }
  }
  return { host, rehearse, bake }
}

/** What a program answers that had nothing of it. */
const anew = (args: JsonObject, over?: Partial<ToolHost>) => program(over).rehearse(args)

/** Whether two rounds sound the same and are told of alike. */
function expectSame(
  one: Pick<Awaited<ReturnType<typeof anew>>, 'sound' | 'report'>,
  other: typeof one,
): void {
  expect(one.sound.equals(other.sound)).toBe(true)
  expect(one.report).toEqual(other.report)
}

describe('a round after another one', () => {
  it('makes nothing where only its script is another, and is what it would be made anew', async () => {
    const { rehearse } = program()
    const first = await rehearse(ROUND)
    // Two of them sound the same, and were made at once. Neither was there from before.
    expect(first.took).toBe('7 things were made for it.')
    const moved = { script: scriptOf(0.9), seconds: 2 }
    const next = await rehearse({ from: 'harbour@1', ...moved })
    expect(next.took).toBe('Nothing had to be made for it: 7 were there from before.')
    expect(next.made).toBe(0)
    expect(next.sound.equals(first.sound)).toBe(false)
    expectSame(next, await anew({ bank: BANK, ...moved }))
  })

  it('makes the one sound that is another, and no other', async () => {
    const { rehearse } = program()
    await rehearse(ROUND)
    const change = { sounds: { knock: { sound: { ...KNOCK, seed: 9 } } } }
    const next = await rehearse({ from: 'harbour@1', change })
    expect(next.took).toBe('Of its 7 things 1 was made, and 6 were there from before.')
    expect(next.made).toBe(1)
    const sounds = { ...(BANK.sounds as JsonObject), ...change.sounds }
    expectSame(next, await anew({ ...ROUND, bank: { ...BANK, sounds } }))
  })

  it('has a recording anew that is another one by now under the same name', async () => {
    const files = { ...FILES }
    const { rehearse } = program(withFiles(files))
    const first = await rehearse(ROUND)
    files['./welcome.wav'] = toneOf(0.5, 0.05)
    const moved = { script: scriptOf(0.9), seconds: 2 }
    const next = await rehearse({ from: 'harbour@1', ...moved })
    expect(next.took).toBe('Of its 7 things 1 was made, and 6 were there from before.')
    expect(next.sound.equals(first.sound)).toBe(false)
    expectSame(next, await anew({ bank: BANK, ...moved }, withFiles(files)))
  })

  it('is told of a layer that came to music which sounds as it did', async () => {
    const { rehearse } = program()
    await rehearse(ROUND)
    const change = { music: { village: { layers: { more: { when: { danger: 0.9 } } } } } }
    const { report } = await rehearse({ from: 'harbour@1', change })
    expect(report.remarks.map(({ said }) => said).join('\n')).toContain(
      'The layer "more" is silent',
    )
  })

  it('goes on from what was made before one that failed', async () => {
    const { workers } = watched()
    let isFailing = true
    const run: typeof workers.run = (name, input, how) =>
      isFailing && name === 'stretch'
        ? (Promise.reject(new Error('It was ended.')) as ReturnType<
            typeof workers.run<typeof name>
          >)
        : workers.run(name, input, how)
    const { rehearse } = program({ workers: { ...workers, run } })
    await expect(rehearse(ROUND)).rejects.toThrow('music.village could not be made: It was ended.')
    isFailing = false
    const next = await rehearse(ROUND)
    expect(next.took).toBe('Of its 7 things 1 was made, and 6 were there from before.')
    expectSame(next, await anew(ROUND))
  })
})

describe('a bake after a rehearsal', () => {
  it('packs and writes what was rehearsed, and makes nothing', async () => {
    const { rehearse, bake } = program()
    await rehearse(ROUND)
    const { text, made, files } = await bake({ from: 'harbour' })
    expect(made).toBe(0)
    expect(text.split('\n')[0]).toBe(
      'harbour is baked: nothing was made anew, since 7 things had been made before and were only packed and written.',
    )
    expect(text).not.toContain('\nmade: ')
    const other = await program().bake({ bank: BANK })
    expect(other.text).not.toContain('had been made before')
    expect([...files.keys()].sort()).toEqual([...other.files.keys()].sort())
    for (const [name, content] of files) expect(other.files.get(name), name).toEqual(content)
  })

  it('leaves what it made for the rehearsal after it', async () => {
    const { rehearse, bake } = program()
    await bake({ bank: BANK })
    const { made, took } = await rehearse(ROUND)
    expect(made).toBe(0)
    expect(took).toBe('Nothing had to be made for it: 7 were there from before.')
  })
})

describe('what is held of the rounds', () => {
  it('is made once for two that are asked for at the same time', async () => {
    const { host, rehearse } = program()
    const town = rehearse({ ...ROUND, bank: { ...BANK, title: 'Town' } })
    const harbour = rehearse(ROUND)
    const all = [await town, await harbour]
    const [one, other] = all.map(({ took }) => /^(?:Of its )?(\d+) things? .*\bmade/.exec(took))
    // One of them made all that the other waited for.
    expect([one, other].filter((its) => its !== null).map(([, count]) => count)).toEqual(['7'])
    expect(all[0].sound.equals(all[1].sound)).toBe(true)
    expect(host.held.bytes).toBeGreaterThan(0)
  })

  it('is what a round played, before what its music was made of, where there is no room for both', async () => {
    const whole = program()
    await whole.rehearse(ROUND)
    // A little less than all of it: the sounds are made first, and are not to go for what comes after them.
    const held = new HeldRenders(0.9 * whole.host.held.bytes)
    const { rehearse } = program({ held })
    await rehearse(ROUND)
    const next = await rehearse({ from: 'harbour@1', script: scriptOf(0.9), seconds: 2 })
    expect(next.took).toBe('Nothing had to be made for it: 7 were there from before.')
  })

  it('is taken before anything is made that could push it out', async () => {
    const bankOf = (...seeds: readonly number[]): JsonObject => ({
      title: 'Harbour',
      sounds: Object.fromEntries(seeds.map((seed) => [`s${seed}`, { sound: { ...KNOCK, seed } }])),
    })
    const round = (...seeds: readonly number[]): JsonObject => ({
      ...{ bank: bankOf(...seeds), seconds: 1 },
      script: seeds.map((seed, index) => ({ at: index / 10, play: `s${seed}` })),
    })
    const two = program()
    await two.rehearse(round(1, 2))
    const { rehearse } = program({ held: new HeldRenders(1.2 * two.host.held.bytes) })
    await rehearse(round(1, 2))
    const { took } = await rehearse(round(3, 1, 2))
    expect(took).toBe('Of its 3 things 1 was made, and 2 were there from before.')
  })

  it('counts with a line all of the recording that it is a stretch of', async () => {
    const spoken = toneOf(4, 0.1)
    // Four seconds, in which a quarter of one is said.
    spoken.channels[0].fill(0, 0, 48_000).fill(0, 60_000)
    const { host, rehearse } = program(withFiles({ './long.wav': spoken }))
    const bank = { title: 'Harbour', lines: { long: { file: './long.wav' } } }
    await rehearse({ bank, script: [{ at: 0, say: 'long' }], seconds: 1 })
    expect(host.held.bytes).toBeGreaterThan(4 * 48_000 * Float32Array.BYTES_PER_ELEMENT)
  })

  it('is never more than it may be, whatever is asked for one after the other', async () => {
    const most = 400_000
    const { host, rehearse } = program({ held: new HeldRenders(most) })
    for (let seed = 1; seed <= 50; seed += 1) {
      const sounds = { knock: { sound: { ...KNOCK, seed } }, step: { sound: KNOCK } }
      const script = [
        { at: 0, play: 'knock' },
        { at: 0.2, play: 'step' },
      ]
      await rehearse({ bank: { title: 'Harbour', sounds }, script, seconds: 1 })
      expect(host.held.bytes).toBeLessThanOrEqual(most)
    }
    expect(host.held.bytes).toBeGreaterThan(most / 2)
  })
})
