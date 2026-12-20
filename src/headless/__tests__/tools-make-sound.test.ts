// The tool a sound effect is made with, over the whole way from a recipe to its
// variations, its report and its picture: one that is written whole, one that
// begins with a recipe of the bank, the next version of one that was made, and
// one with a recording in it.

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { setAssetReader } from '../../dsp/assets'
import { dying, noise, RATE, shaped, tone } from '../../library/__tests__/fixtures/made-audio'
import { inline, type Jobs, type SoundJob, type Workers } from '../jobs'
import { type Report, reportSound } from '../report'
import { readRecipe, recipeNamed, renderSound, type SoundRecipe } from '../sound'
import { bankSound } from '../piece/sounds'
import { soundFinder } from '../tools/finder'
import { type ToolHost } from '../tools/host'
import { makeSound } from '../tools/make-sound'
import { callTool, type ToolAnswer, type ToolRun } from '../tools/tool'
import { type KeptWork } from '../tools/works'
import { readAssetsFromSource } from './support'
import { type Filed, filed, hostOf, libraryOf, listed } from './tools-support'
import { workOf } from './works-cases'

vi.mock('../tools/finder', { spy: true })
vi.setConfig({ testTimeout: 60_000 })
beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

/** The jobs that were done, by name, since the test began. */
let jobs: string[]
let host: ToolHost

const counting: Workers = {
  width: 1,
  run: (name, input, run) => {
    jobs.push(name)
    return inline.run(name, input, run)
  },
}

/** Workers that do each job on this thread, the way `around` says. */
const within = (
  width: number,
  around: (
    input: SoundJob,
    job: () => Promise<unknown>,
    signal: AbortSignal | undefined,
  ) => Promise<unknown>,
): Workers => ({
  width,
  run: (name, input, run) =>
    around(input as SoundJob, () => inline.run(name, input, run), run?.signal) as ReturnType<
      Jobs[typeof name]
    >,
})

beforeEach(() => {
  jobs = []
  host = hostOf({ workers: counting })
})

const call = (args: JsonObject, run: ToolRun = {}): Promise<ToolAnswer> =>
  callTool(makeSound, args, host, run)

/** The answer of a call that did what was asked. */
async function done(args: JsonObject, run: ToolRun = {}): Promise<string> {
  const { text, failed } = await call(args, run)
  expect(failed, text).toBeUndefined()
  return text
}

/** The answer of a call that did not. */
async function refusal(args: JsonObject): Promise<string> {
  const { text, failed } = await call(args)
  expect(failed, text).toBe(true)
  return text
}

async function keptAs(name: string): Promise<KeptWork> {
  const found = await host.works.open(name)
  if (!('work' in found)) throw new Error(`${name} is not there`)
  return found.work
}

/** The recipe that a work was made from, as whoever renders it takes it. */
async function recipeOf(name: string): Promise<SoundRecipe> {
  const { value } = readRecipe((await keptAs(name)).document)
  if (!value) throw new Error(`the recipe of ${name} cannot be read`)
  return value
}

function inBank(id: string): SoundRecipe {
  const starting = recipeNamed(id)
  if (!starting) throw new Error(`the bank has no ${id}`)
  return starting.recipe
}

const alone = (...channels: Float32Array[]): PlanarAudio => ({ channels, sampleRate: RATE })
/** A hit, and another one for each number. */
const hit = (seconds: number, number = 1): PlanarAudio =>
  alone(shaped(noise(seconds, 0.5, number), dying(seconds)))
const silence = (seconds: number): PlanarAudio => alone(new Float32Array(seconds * RATE))

/** A host that has these files at these places. */
function withFiles(files: Readonly<Record<string, PlanarAudio>>): Partial<ToolHost> {
  const at = (place: string): PlanarAudio => {
    if (!Object.hasOwn(files, place)) throw new Error(`There is no file "${place}".`)
    return files[place]
  }
  return {
    hearFile: (place) =>
      new Promise((resolve) => {
        resolve(filed(place, at(place)).found)
      }),
    openFile: (place) =>
      new Promise((resolve) => {
        resolve(at(place))
      }),
  }
}

const KNOCK: JsonObject = { title: 'Knock', layers: { wood: { kind: 'struck', ring: 0.1 } } }

// --- What it is learned from -------------------------------------------------------------------

describe('what a model is told of make_sound', () => {
  /** The JSON that stands alone on a line of its description. */
  const examples = makeSound.description
    .split('\n')
    .filter((line) => line.startsWith('{'))
    .map((line) => JSON.parse(line) as JsonObject)

  it('shows a whole recipe and a change to one of the bank, and both are made with nothing to mend', async () => {
    expect(examples).toHaveLength(2)
    const [sound, change] = examples
    for (const [args, name, title] of [
      [{ sound }, 'dropped-glass@1', 'Dropped glass'],
      [change, 'heavy-step@1', 'Heavy step'],
    ] as const) {
      const text = await done(args)
      expect(text).toMatch(new RegExp(`^${name} is made\\.\n`))
      expect(text).toContain(`${title}: no problem found. `)
      expect(text).not.toContain('mended')
      const { variations = 1 } = await recipeOf(name)
      const made = await host.works.audio(name)
      expect(made.map(({ channels, sampleRate }) => [channels.length, sampleRate])).toEqual(
        Array.from({ length: variations }, () => [2, 48_000]),
      )
    }
    const { layers } = inBank('footstep-gravel')
    expect((await recipeOf('heavy-step@1')).layers.step).toEqual({ ...layers.step, weight: 1 })
  })

  it('says how many layers there can be, which is how many are taken', async () => {
    expect(makeSound.description).toContain(' A recipe has up to 16 layers, ')
    const { wood } = KNOCK.layers as JsonObject
    const layers = Object.fromEntries(Array.from({ length: 17 }, (_, at) => [`wood${at}`, wood]))
    const text = await refusal({ sound: { ...KNOCK, layers } })
    expect(text).toContain('- layers: holds 17 of them, and 16 is the most there can be\n')
  })
})

// --- What is kept -------------------------------------------------------------------------------

describe('a recipe', () => {
  it('is said to be made of layers where a text stands in the place of one', async () => {
    const text = await refusal({ sound: 'a gate' })
    expect(text).toMatch(/^make_sound was not run:\n- "sound": expected object, got string\. /)
    expect(text).toContain('{"title": "…", "layers": {…}}')
  })

  it('is kept whole, with the one of the bank that it names written out', async () => {
    const change = { latch: 'off', slab: { size: 0.9 } }
    await done({ sound: { from: 'door-close', title: 'Heavy door', layers: change } })
    const bank = inBank('door-close')
    const { slab, air, frame } = bank.layers
    expect((await keptAs('heavy-door@1')).document).toEqual({
      ...{ ...bank, title: 'Heavy door' },
      layers: { slab: { ...slab, size: 0.9 }, air, frame },
    })
  })

  it('is told all that is wrong with it at once, and is put right by a change', async () => {
    const layers = {
      hinge: { kind: 'rubed', material: 'metal', seconds: 0.2 },
      latch: { kind: 'struck', material: 'wod', size: 0.3 },
      rain: { kind: 'recorded', sound: '/nowhere/rain.wav' },
    }
    host = { ...host, ...withFiles({}) }
    const text = await refusal({ sound: { title: 'Gate', layers } })
    expect(text).toContain('Nothing was made: 3 things are wrong.')
    expect(text).toMatch(/- layers\.hinge\.kind: .*Nearest: rubbed/)
    expect(text).toMatch(/- layers\.latch\.material: .*Nearest: wood/)
    expect(text).toContain('- layers.rain.sound: There is no file "/nowhere/rain.wav".')
    expect(text).toContain('It is kept as gate@draft.')
    expect(jobs).toEqual([])

    const right = { hinge: { kind: 'rubbed' }, latch: { material: 'wood' }, rain: null }
    await done({ from: 'gate@draft', change: { layers: right } })
    expect((await keptAs('gate@1')).document.layers).toEqual({
      hinge: { kind: 'rubbed', material: 'metal', seconds: 0.2 },
      latch: { kind: 'struck', material: 'wood', size: 0.3 },
    })
  })

  it('that begins with one of the bank is written out where it has a mistake as well', async () => {
    const layers = { air: null, frame: 'off', slab: { size: 'huge' } }
    expect(await refusal({ sound: { from: 'door-close', layers } })).toContain('- layers.slab.size')
    const bank = inBank('door-close')
    const { slab, latch } = bank.layers
    const found = await host.works.open('door-closes@draft')
    expect('draft' in found && found.draft.document).toEqual({
      ...{ ...bank, layers: { slab: { ...slab, size: 'huge' }, latch } },
    })
  })

  it('is not held to a layer that it left out, once that was told', async () => {
    const layers = { gone: null, hush: 'off', wood: { kind: 'struck', material: 'wod' } }
    expect(await refusal({ sound: { title: 'Gate', layers } })).toContain('2 things are wrong')
    await done({ from: 'gate@draft', change: { layers: { wood: { material: 'wood' } } } })
    expect((await keptAs('gate@1')).document.layers).toEqual({
      wood: { kind: 'struck', material: 'wood' },
    })
  })

  it('with a key that nothing can be kept under is not kept', async () => {
    const layers = JSON.parse(
      '{"hit":{"kind":"struck"},"__proto__":{"kind":"struck"}}',
    ) as JsonObject
    const text = await refusal({ sound: { title: 'Gate', layers } })
    expect(text).toContain('- layers.__proto__: ')
    expect(text).toContain('It could not be kept, so send it again whole.')
  })

  it('that names no recipe there is keeps what it says, until a change names one', async () => {
    const layers = { latch: 'off', slab: { size: 0.9 } }
    const text = await refusal({ sound: { from: 'dor-close', title: 'Heavy door', layers } })
    expect(text).toContain('- from: there is no recipe "dor-close". Nearest: door-close')
    const change = { from: 'door-close', layers: { air: null } }
    await done({ from: 'heavy-door@draft', change })
    const bank = inBank('door-close')
    expect((await keptAs('heavy-door@1')).document.layers).toEqual({
      slab: { ...bank.layers.slab, size: 0.9 },
      frame: bank.layers.frame,
    })
  })

  it('keeps what stands beside an effect until the change that puts its recipe or its name right', async () => {
    const glued = { device: 'tape', preset: 'Hot glue', params: { drive: 0.7 } }
    const effectsOf = async (from: string, sound: JsonObject, right: JsonObject) => {
      await refusal({ sound: { title: 'Gate', from, ...sound } })
      await done({ from: 'gate@draft', change: right })
      return (await keptAs('gate')).document.effects
    }
    const turned = { effects: { device: 'tape', params: { drive: 0.4 } } }
    expect(
      await effectsOf('dor-close', { effects: [glued] }, { from: 'door-close', ...turned }),
    ).toEqual([{ ...glued, params: { drive: 0.4 } }])
    const slip = { effects: [{ ...glued, device: 'taep' }] }
    expect(await effectsOf('door-close', slip, { effects: { device: 'tape' } })).toEqual([glued])
  })

  it('that begins with a sound that was made is told how that one is changed', async () => {
    await done({ sound: KNOCK })
    const text = await refusal({ sound: { from: 'knock@1', title: 'Big knock', level: -6 } })
    expect(text).toContain('Nothing was made: one thing is wrong.')
    expect(text).toContain('- from: knock@1 was made here')
    expect(text).toContain('{"from": "knock@1", "change": {…}}')
    // A call has the whole of a name, also of one that is as long as it can be.
    const long = 'a-slow-knock-on-the-wooden-door-of-a-garden-shed'
    await host.works.keep(workOf(long, 1, 'sound'), [hit(0.3)])
    expect(await refusal({ sound: { from: `${long}@1`, title: 'Big knock' } })).toContain(
      `{"from": "${long}@1", "change": {…}}`,
    )
    // No change to a piece is sent to this tool.
    await host.works.keep(workOf('Harbour'), [hit(0.3)])
    expect(await refusal({ sound: { from: 'harbour@1', title: 'Big harbour' } })).toContain(
      '- from: there is no recipe "harbour@1"',
    )
  })

  it('that loops is measured as one that has no end', async () => {
    const layers = { hum: { kind: 'humming', pitch: 100 } }
    const text = await done({ sound: { title: 'Hum', seconds: 1, loop: true, layers } })
    expect(text).toContain('Hum: no problem found. 1.0 s')
  })

  it('has its picture, which is shown where that is asked', async () => {
    const { pictures = [] } = await call({ sound: KNOCK, picture: true })
    expect(pictures.map((png) => [...png.slice(0, 4)])).toEqual([[137, 80, 78, 71]])
    expect(await host.works.picture('knock@1')).toEqual(pictures[0])
  })

  it('with a title of signs alone is kept as a sound', async () => {
    expect(await done({ sound: { ...KNOCK, title: '?!' } })).toMatch(/^sound@1 is made\./)
  })

  it('that is asked for twice at once is made once', async () => {
    const both = await Promise.all([done({ sound: KNOCK }), done({ sound: KNOCK })])
    for (const text of both) expect(text).toMatch(/^knock@1 is made\./)
    expect(jobs.filter((job) => job === 'sound')).toHaveLength(1)
  })
})

// --- A change -----------------------------------------------------------------------------------

describe('a change to a sound that was made', () => {
  const THREE = {
    wood: { kind: 'struck', size: 0.6, level: -3 },
    tick: { kind: 'struck', material: 'metal', ring: 0.1 },
    tock: { kind: 'struck', ring: 0.1 },
  }

  beforeEach(() => done({ sound: { title: 'Knock', layers: THREE } }))

  it('takes out a layer that is null or off, and what a layer had as another kind', async () => {
    const layers = { tick: null, tock: 'off', wood: { kind: 'tone', seconds: 0.1 } }
    const text = await done({ from: 'knock', change: { layers } })
    expect(text).toMatch(/^knock@2 is made\./)
    expect(text).toMatch(
      /- layers\.wood: was "struck" and is "tone" now, so it lost its size\n(?!.*lost its)/s,
    )
    expect(text).toContain('since knock@1: ')
    expect((await keptAs('knock@2')).document.layers).toEqual({
      wood: { kind: 'tone', seconds: 0.1, level: -3 },
    })
    expect((await keptAs('knock@1')).document.layers).toEqual(THREE)
  })

  it('that goes wrong is kept with all that it did say', async () => {
    const layers = { squeak: 'off', tick: 'off', wood: { kind: 'tone', pitch: 'H4' } }
    const text = await refusal({ from: 'knock@1', change: { layers } })
    expect(text).toContain('Nothing was made: 2 things are wrong.')
    expect(text).toMatch(/- layers\.squeak: is "off", and there is no such layer/)
    expect(text).toContain('- layers.wood.pitch: ')
    const right = { layers: { wood: { pitch: 'A4', seconds: 0.1 } } }
    expect(await done({ from: 'knock@draft', change: right })).toMatch(/^knock@2 is made\./)
    expect((await keptAs('knock@2')).document.layers).toEqual({
      wood: { kind: 'tone', pitch: 'A4', seconds: 0.1, level: -3 },
      tock: THREE.tock,
    })
  })

  it('to a layer that is not there is told so, with those that are', async () => {
    const there = '\nlayers: wood (struck), tick (struck), tock (struck)'
    const changed = (tack: JsonValue): JsonObject => ({
      from: 'knock@1',
      change: { layers: { tack } },
    })
    const unsaid = await refusal(changed({ level: -9 }))
    expect(unsaid).toContain('- layers.tack: does not say its kind')
    // It is in what was kept, until the next change takes it out or says what it is.
    expect(unsaid).toContain(`${there}, tack (no kind)\nIt is kept as knock@draft.`)
    const off = await refusal(changed('off'))
    expect(off).toContain('- layers.tack: is "off", and there is no such layer to leave out')
    expect(off).toContain(`${there}\nIt is kept as knock@draft.`)
    // Where it is null, what was asked for is what there is, so that is no mistake.
    const gone = await done(changed(null))
    expect(gone).toMatch(/^It is the same as knock@1, so nothing was made\./)
    expect(gone).toContain(
      `${there}\n\nfilled in or mended:\n- layers.tack: is null, and there is no such layer to take out\n`,
    )
    expect(await done({ from: 'knock@1', change: { layers: { tick: null } } })).not.toContain(
      'mended',
    )
  })

  it('with something else in the place of its layers leaves those that are there', async () => {
    const wrong: [JsonValue, string][] = [
      [
        [{ name: 'tock', level: -8 }],
        '- layers: is a list of 1, where the layers by name is meant',
      ],
      [{ tock: 'quieter' }, '- layers.tock: is "quieter", where a layer is meant'],
    ]
    for (const [index, [layers, said]] of wrong.entries()) {
      const text = await refusal({ from: 'knock@1', change: { layers } })
      expect(text).toContain(said)
      expect(text).toContain('\nlayers: wood (struck), tick (struck), tock (struck)\nIt is kept as')
      // What puts it right is then all there is to send.
      const tock = { ...THREE.tock, level: -8 - index }
      await done({ from: 'knock@draft', change: { layers: { tock: { level: tock.level } } } })
      const { document } = await keptAs(`knock@${index + 2}`)
      expect(document.layers).toEqual({ ...THREE, tock })
    }
  })

  it('that names a field there is none of is put right with null for that one', async () => {
    const text = await refusal({ from: 'knock@1', change: { layers: { tock: { volume: -8 } } } })
    expect(text).toContain('- layers.tock.volume: there is no "volume" here')
    expect(text).toContain('and null for a field that should not be there: {"from": "knock@draft"')
    const tock = { volume: null, level: -8 }
    await done({ from: 'knock@draft', change: { layers: { tock } } })
    expect((await keptAs('knock@2')).document.layers).toEqual({
      ...THREE,
      tock: { ...THREE.tock, level: -8 },
    })
  })

  it('that gives a layer a kind there is none of takes nothing from it', async () => {
    const turned = (kind: string): JsonObject => ({ layers: { wood: { kind } } })
    expect(await refusal({ from: 'knock@1', change: turned('stuck') })).toContain('Nearest: struck')
    expect(await done({ from: 'knock@draft', change: turned('struck') })).toContain(
      'It is the same as knock@1',
    )
  })

  it('that is larger than any recipe changes nothing', async () => {
    const text = await refusal({ from: 'knock', change: { about: 'a'.repeat(150_001) } })
    expect(text).toContain('- about: is where this comes to more than ')
    const found = await host.works.open('knock@draft')
    expect('draft' in found && found.draft.document).toEqual((await keptAs('knock@1')).document)
  })

  it('that leaves no layer makes nothing', async () => {
    const layers = { wood: null, tick: 'off', tock: null }
    const text = await refusal({ from: 'knock@1', change: { layers } })
    expect(text).toContain('- layers: is empty')
    expect(text).toContain('\nlayers: none\nIt is kept as knock@draft.')
    await done({ from: 'knock@draft', change: { layers: { tap: { kind: 'struck' } } } })
    expect((await keptAs('knock@2')).document.layers).toEqual({ tap: { kind: 'struck' } })
  })

  it('cannot put another recipe under it, and is told what can', async () => {
    const change = { from: 'cork-pop', level: 'loud', layers: { squeak: 'off' } }
    const text = await refusal({ from: 'knock@1', change })
    expect(text).toContain('Nothing was made: 3 things are wrong.')
    expect(text).toMatch(
      /- from: .*\{"from": "cork-pop", "change": \{…\}\}\n- layers\.squeak: .*\n- level: /,
    )
    expect((await keptAs('knock')).name).toBe('knock@1')
    expect(await done({ from: 'cork-pop', change: { level: -6 } })).toMatch(/^cork-pops@1 is made/)
  })

  it('is known by what it lacks where a whole recipe is sent', async () => {
    const partly: [JsonObject, string][] = [
      [{ layers: { tick: { level: -12 } } }, '"title"'],
      [{ from: null, title: 'Knock', level: -6 }, '"layers"'],
      [{ title: 'Knock', layers: { tock: { level: -9 } } }, '"kind" for its layer "tock"'],
    ]
    for (const [sound, lacks] of partly) {
      expect(await done({ from: 'knock@1', sound, check: true })).toContain(
        `- sound: has no ${lacks}, so it was read as a change to knock@1`,
      )
    }
    // One that begins with a recipe of the bank has from there what it does not say.
    const sound = { from: 'cork-pop', title: 'Knock', level: -6 }
    const text = await done({ from: 'knock@1', sound, check: true })
    expect(text).not.toContain('was read as a change')
  })
})

// --- The bank --------------------------------------------------------------------------------------

describe('a recipe of the bank', () => {
  it('is made as it is, or with a change, under its id', async () => {
    expect(await done({ from: 'cork-pop' })).toMatch(/^cork-pops@1 is made\./)
    expect((await keptAs('cork-pops@1')).document).toEqual(inBank('cork-pop'))
    const change = { title: 'Cork pop', level: -6 }
    expect(await done({ from: 'cork-pop', change })).toMatch(/^cork-pop@1 is made\./)
    expect((await keptAs('cork-pop@1')).document).toEqual({ ...inBank('cork-pop'), ...change })
  })

  it('gives its id to a sound that was made and is called so', async () => {
    await done({ sound: { ...KNOCK, title: 'Cork pop' } })
    expect(await done({ from: 'cork-pop' })).toMatch(/^This is cork-pop@1\./)
    await done({ from: 'cork-pop', change: { level: -6 } })
    expect((await keptAs('cork-pop@2')).document).toMatchObject({ layers: KNOCK.layers, level: -6 })
    // By its own name within a recipe it is the one of the bank all the same.
    const wrong = await refusal({ sound: { from: 'cork-pop', level: 'loud' } })
    expect(wrong).toContain('one thing is wrong.\n- level: ')
    await done({ sound: { from: 'cork-pop' } })
    expect((await keptAs('cork-pops@1')).document).toEqual(inBank('cork-pop'))
  })

  it('is told of by its layers, which a change to it names', async () => {
    const { layers } = inBank('cork-pop')
    const named = Object.entries(layers).map(([name, { kind }]) => `${name} (${kind})`)
    for (const [from, said] of [
      ['cork-pop', 'cork-pops@1 is made.'],
      ['cork-pops', 'This is cork-pops@1.'],
    ]) {
      const [start, ...lines] = (await done({ from })).split('\n')
      expect(start).toBe(said)
      expect(lines).toContain(`layers: ${named.join(', ')}`)
    }
  })

  it('is told of where a name is nearly its id, with where to look for others', async () => {
    const text = await refusal({ from: 'cork-pup', change: { level: -6 } })
    expect(text).toContain('There is nothing named "cork-pup"')
    expect(text).toMatch(/Nearest: cork-pop/)
    expect(text).toContain('find_sounds')
  })
})

// --- Variations -----------------------------------------------------------------------------------

describe('the variations of a sound', () => {
  it('are made side by side once there is a first, as many at once as there are workers, and kept in their order', async () => {
    let atOnce = 0
    let most = 0
    let third = (): void => undefined
    const thirdIsMade = new Promise<void>((resolve) => {
      third = resolve
    })
    const workers = within(3, async ({ variation }, job) => {
      atOnce += 1
      most = Math.max(most, atOnce)
      if (variation === 1) await thirdIsMade
      const made = await job()
      if (variation === 2) third()
      atOnce -= 1
      return made
    })
    host = hostOf({ workers })
    await done({ sound: { ...KNOCK, variations: 5 } })
    expect(most).toBe(3)
    const recipe = await recipeOf('knock@1')
    const made = await host.works.audio('knock@1')
    expect(made).toHaveLength(5)
    for (const [variation, audio] of made.entries()) {
      expect(audio).toEqual(await renderSound(recipe, { variation }))
    }
  })

  it('are reported by the first of them, with what is wrong with others alone', async () => {
    const takes = [hit(0.3), silence(0.3), hit(0.3, 2), silence(0.3)]
    await host.works.keep(workOf('Tap', 1, 'sound'), takes)
    const tap = { kind: 'recorded', sound: 'tap@1' }
    const text = await done({ sound: { title: 'Taps', variations: 2, layers: { tap } } })
    expect(text).toContain('Taps: 1 problem.')
    const silent = '1. silent: in variation 2: nothing is heard in it from its start to its end'
    expect(text).toContain(`${silent}\n`)
    const { whole } = (await keptAs('taps@1')).report
    expect(whole.loudest).not.toBeNull()
    const [audio] = await host.works.audio('taps@1')
    const { picture } = await reportSound('Taps', { audio })
    expect(await host.works.picture('taps@1')).toEqual(await picture())

    expect(await done({ from: 'taps@1', change: { variations: 6 } })).toContain(
      `${silent}. The same is wrong with variations 4 and 6\n`,
    )
  })

  it('are told once of what is wrong with the first of them as well', async () => {
    await host.works.keep(workOf('Tap', 1, 'sound'), [silence(0.3)])
    const tap = { kind: 'recorded', sound: 'tap@1' }
    const text = await done({ sound: { title: 'Taps', variations: 3, layers: { tap } } })
    expect(text).toContain('Taps: 1 problem.')
    expect(text).toContain('1. silent: nothing is heard in it')
  })
})

// --- Recordings --------------------------------------------------------------------------------------

describe('a layer that plays a recording', () => {
  const kick = hit(0.4, 5)
  const library = libraryOf({
    '/music': [
      filed('Drums/Kick 01.wav', kick),
      filed('Drums/Snare Dusty.wav', hit(0.3, 2)),
      listed('Gone/Kick 09.wav', { number: 3 }),
      // Each at the note it is named for, as files have to be that are one instrument together.
      ...Object.entries({ C3: 48, E3: 52, G3: 55, C4: 60, E4: 64 }).map(([note, key]) =>
        filed(`Cello/Cello ${note}.wav`, alone(tone(0.5, 440 * 2 ** ((key - 69) / 12)))),
      ),
    ],
  })
  const ofKick = filed('', kick).found.id
  /** A sound of one layer that plays this. */
  const playing = (sound: string, over: JsonObject = {}): JsonObject => ({
    sound: { title: 'Boom', layers: { hit: { kind: 'recorded', sound, ...over } } },
  })
  /** What the layer of a sound that was made plays. */
  const playedBy = async (name: string): Promise<unknown> => (await recipeOf(name)).layers.hit.sound
  /** What the first variation is, where its layer plays `sound`. */
  const expected = async (name: string, sound: PlanarAudio): Promise<PlanarAudio> =>
    renderSound(await recipeOf(name), { sounds: () => sound })

  it('plays a file by its place, a sound of the library and something that was made', async () => {
    const own = hit(0.5, 6)
    host = { ...host, library, ...withFiles({ '~/Takes/door 2.wav': own }) }
    await host.works.keep(workOf('Tap', 1, 'sound'), [hit(0.3, 7), hit(0.3, 8)])
    for (const [version, [asked, id, sound]] of (
      [
        ['~/Takes/door 2.wav', '~/Takes/door 2.wav', own],
        [ofKick, ofKick, kick],
        ['kick 01', ofKick, kick],
        ['tap@1-2', 'tap@1-2', hit(0.3, 8)],
      ] as const
    ).entries()) {
      // Two names of one sound come to one recipe, which is not made twice.
      await done({ sound: { ...(playing(asked).sound as JsonObject), seed: version } })
      const name = `boom@${version + 1}`
      expect(await playedBy(name), asked).toBe(id)
      expect((await host.works.audio(name))[0], asked).toEqual(await expected(name, sound))
    }
  })

  /** What a sound that was made is told of its sides, and how far it leans. */
  const sidesOf = async (name: string) => {
    const { problems, whole } = (await keptAs(name)).report
    return { told: problems.filter(({ code }) => code === 'one_sided'), lean: whole.lean }
  }
  /** Files that have a hit and a thump on their left, and nothing on their right. */
  const onTheLeft = (): Partial<ToolHost> => {
    const thump = shaped(tone(0.5, 55), dying(0.5))
    const files = [hit(0.5, 6).channels[0], thump].map((own, index) => [
      ['./left.wav', './low.wav'][index],
      alone(own, new Float32Array(own.length)),
    ])
    return withFiles(Object.fromEntries(files) as Record<string, PlanarAudio>)
  }

  it('and has one side alone is told of, with a width that puts it in the middle however low it is', async () => {
    host = { ...host, ...onTheLeft() }
    for (const [version, sound] of [
      [1, './left.wav'],
      [3, './low.wav'],
    ] as const) {
      await done(playing(sound))
      const [told] = (await sidesOf(`boom@${version}`)).told
      expect(told.said).toBe('nothing is on its right side')
      expect(told.try).toEqual({ layers: { hit: { width: 0 } } })
      await done({ from: `boom@${version}`, change: told.try ?? {} })
      expect(await sidesOf(`boom@${version + 1}`)).toEqual({ told: [], lean: 0 })
    }
    // A layer that is put on a side is there for a reason.
    await done(playing('./left.wav', { pan: -1 }))
    expect((await sidesOf('boom@5')).told).toEqual([])
  })

  it('and has one side alone is told what goes through where it has all the effects it can have', async () => {
    host = { ...host, ...onTheLeft() }
    const boom = playing('./low.wav').sound as JsonObject
    const five = Array.from({ length: 5 }, () => 'ambient-eq')
    for (const [version, last] of [
      [1, 'ambient-eq'],
      [3, 'stereo-widener'],
    ] as const) {
      const effects = [...five, last]
      await done({ sound: { ...boom, effects } })
      const [told] = (await sidesOf(`boom@${version}`)).told
      expect(told.try).toEqual({ layers: { hit: { width: 0 } } })
      await done({ from: `boom@${version}`, change: told.try ?? {} })
      expect(await sidesOf(`boom@${version + 1}`)).toEqual({ told: [], lean: 0 })
    }
    // Behind the six there is no room for one that does the same.
    const change = { effects: [...five, 'ambient-eq', 'stereo-widener'] }
    expect(await refusal({ from: 'boom@1', change })).toContain('6 is the most there can be')
  })

  it('is made again where another recording lies at the place it names', async () => {
    const door = '~/Takes/door 2.wav'
    const [before, since] = [hit(0.5, 6), hit(0.5, 9)]
    const files = { [door]: before }
    host = { ...host, ...withFiles(files) }
    expect(await done(playing(door))).toMatch(/^boom@1 is made\./)
    expect(await done(playing(door))).toMatch(/^It is the same as boom@1, so nothing was made\./)
    files[door] = since
    const replaced = await done(playing(door))
    expect(replaced).toMatch(/^boom@2 is made\./)
    expect(replaced).toContain('\nsince boom@1: another recording for "hit"; ')
    for (const [name, sound] of [
      ['boom@1', before],
      ['boom@2', since],
    ] as const) {
      expect((await keptAs(name)).recordings, name).toEqual([filed('', sound).found.id])
      expect((await host.works.audio(name))[0], name).toEqual(await expected(name, sound))
    }
  })

  it('plays a piece by its name, where nothing that sounds by itself is called so', async () => {
    host = { ...host, library }
    const [piece, tap] = [hit(0.5, 9), hit(0.3, 4)]
    for (const title of ['Harbour at six', 'Kick 01', 'Cork pop']) {
      await host.works.keep(workOf(title), [piece])
    }
    expect(await done(playing('harbour-at-six'))).toContain(
      '- layers.hit.sound: "harbour-at-six" is the piece harbour-at-six@1\n',
    )
    expect(await playedBy('boom@1')).toBe('harbour-at-six@1')
    expect(await done(playing('harbour-at-six@1'))).not.toContain('mended')
    expect((await host.works.audio('boom@1'))[0]).toEqual(await expected('boom@1', piece))
    // A piece is often called after what is in it, and then that is meant.
    for (const [asked, id] of [
      ['Kick 01', ofKick],
      ['cork-pop', 'cork-pop'],
    ]) {
      await done(playing(asked))
      expect(await playedBy('boom')).toBe(id)
    }
    // A sound of the same title has a number after its name.
    expect((await host.works.keep(workOf('Harbour at six', 2, 'sound'), [tap])).name).toBe(
      'harbour-at-six-2@1',
    )
    expect(await done(playing('Harbour at six'))).toContain(
      '- layers.hit.sound: "Harbour at six" is the sound harbour-at-six-2@1\n',
    )
    expect((await host.works.audio('boom'))[0]).toEqual(await expected('boom', tap))
    // Another can have a title that is written like that name.
    await host.works.keep(workOf('Harbour at six 2', 3, 'sound'), [tap])
    for (const [asked, id] of [
      ['harbour-at-six-2', 'harbour-at-six-2@1'],
      ['Harbour at six 2', 'harbour-at-six-2-2@1'],
    ]) {
      await done(playing(asked))
      expect(await playedBy('boom')).toBe(id)
    }
  })

  it('is kept with what was found for it, and what was taken is told', async () => {
    host = { ...host, library }
    const text = await done(playing('a dusty snare'))
    const { id } = filed('', hit(0.3, 2)).found
    expect(text).toContain(
      `- layers.hit.sound: "a dusty snare" is the name of no sound, and the nearest to it in the library was taken: ${id} ("Snare Dusty")`,
    )
    expect(await playedBy('boom@1')).toBe(id)
  })

  it('is told with what is to be said of it, once for all that plays it', async () => {
    const credit = (id: string) => (id === ofKick ? 'A drummer, of a pack' : undefined)
    host = { ...host, library: { ...library, credit } }
    const [kick, snare] = ['Kick 01', 'Snare Dusty'].map((sound) => ({ kind: 'recorded', sound }))
    const again = { ...kick, at: 0.2 }
    const text = await done({ sound: { title: 'Boom', layers: { kick, snare, again } } })
    expect(text).toContain('\nto be said wherever it is heard: A drummer, of a pack\n')
    expect(await done(playing('Snare Dusty'))).not.toContain('to be said')
  })

  /** Expects that each variation of what was made plays the next one of these takes. */
  const expectInTurn = async (name: string, takes: readonly PlanarAudio[]): Promise<void> => {
    const its = await recipeOf(name)
    const made = await host.works.audio(name)
    expect(made.length).toBeGreaterThan(takes.length)
    for (const [variation, audio] of made.entries()) {
      const sounds = (): PlanarAudio => takes[variation % takes.length]
      // Each is as loud as the first, which plays a take of its own.
      expect(audio).toEqual(await renderSound(its, { variation, sounds, first: made[0] }))
    }
  }

  it('plays another take in each variation, where there are several', async () => {
    const takes = [hit(0.3, 7), hit(0.3, 8)]
    await host.works.keep(workOf('Tap', 1, 'sound'), takes)
    const tap = { kind: 'recorded', sound: 'tap@1' }
    await done({ sound: { title: 'Taps', variations: 3, layers: { tap } } })
    await expectInTurn('taps@1', takes)
  })

  it('plays one stroke of a cymbal in all of them, and none of its softer and fuller ones', async () => {
    const [one, other, soft, full] = [7, 8, 9, 10].map((number) => hit(0.3, number))
    const plays = {
      ...({ kind: 'recording', seconds: 0.3, note: null, struck: [0.7, 0.7, 0.4, 1] } as const),
      takes: () => Promise.resolve([one, other, soft, full]),
    }
    const sound = { id: 'ride-cymbal', name: 'Ride cymbal', role: 'hats', plays } as const
    vi.mocked(soundFinder).mockReturnValueOnce({ find: () => Promise.resolve({ sound }) })
    const ride = { kind: 'recorded', sound: 'ride-cymbal' }
    await done({ sound: { title: 'Rides', variations: 4, layers: { ride } } })
    await expectInTurn('rides@1', [one, other])
  })

  it('is told where it is over before the loop it is to go round in, and what loop has no gap', async () => {
    // One turns on where its start goes on from its end, and one is cut in the middle of a turn.
    const round = filed('Field/Round.wav', alone(tone(2, 220)))
    const cut = filed('Field/Cut.wav', alone(tone(2, 220.3)))
    host = { ...host, library: libraryOf({ '/music': [round, cut] }) }
    const looped = (sound: string, seconds: number): Promise<string> =>
      done({
        sound: { title: 'Hum', loop: true, seconds, layers: { hum: { kind: 'recorded', sound } } },
      })
    const over = 'layers.hum.sound: is over after'
    expect(await looped('Cut', 2)).toContain(
      `- ${over} 2 s in a loop of 2 s, so it is heard once in each round, with a gap before the next. A loop of 1.75 s has none\n`,
    )
    expect(await looped('Cut', 1.75)).not.toContain(over)
    expect(await looped('Round', 2)).not.toContain(over)
    expect(await looped('Round', 3)).toContain(`- ${over} 2 s in a loop of 3 s`)
  })

  it('leaves out the takes that are over where it begins in them, and says so', async () => {
    const takes = [0.2, 0.4, 0.3, 0.25, 0.4].map(hit)
    await host.works.keep(workOf('Tap', 1, 'sound'), takes)
    // All that plays one sound in a variation plays one take of it.
    const layers = {
      end: { kind: 'recorded', sound: 'tap@1', start: 0.3 },
      tap: { kind: 'recorded', sound: 'tap@1', at: 0.1 },
      late: { kind: 'recorded', sound: 'tap@1', start: 0.2 },
    }
    const text = await done({ sound: { title: 'Taps', variations: 3, layers } })
    expect(text).toContain(
      '\n- layers.end.start: the takes of tap@1 that are over by 0.3 s are left out, which leaves 2\n',
    )
    expect(text).not.toContain('layers.late.start')
    const its = await recipeOf('taps@1')
    expect(its.layers.end).toEqual(layers.end)
    const made = await host.works.audio('taps@1')
    for (const [variation, audio] of made.entries()) {
      const sounds = (): PlanarAudio => takes[[1, 4][variation % 2]]
      expect(audio).toEqual(await renderSound(its, { variation, sounds, first: made[0] }))
    }
    // No take is longer than 0.4 s. A layer that begins sooner in the same sound is none the worse for it.
    const wrong = { ...layers, end: { ...layers.end, start: 0.4 } }
    const refused = await refusal({ sound: { title: 'Taps', layers: wrong } })
    expect(refused).toContain('- layers.end.start: is 0.4 s into a sound that is 0.4 s long\n')
    expect(refused).toContain(
      '- layers.late.start: the takes of tap@1 that are over by 0.2 s are left out, which leaves 4\n',
    )
  })

  it('plays a note that could be held as it was recorded', async () => {
    const viola = filed('Strings/Viola A3.wav', alone(tone(1, 220)))
    const { header } = viola.found
    const loop = { startFrame: 10_000, endFrame: 40_000 }
    const held: Filed = {
      ...viola,
      found: { ...viola.found, header: { ...header, facts: { ...header.facts, loop } } },
    }
    host = { ...host, library: libraryOf({ '/music': [held] }) }
    await done(playing('Viola A3'))
    expect(await playedBy('boom@1')).toBe(viola.found.id)
    const file = {
      hearFile: () => Promise.resolve(held.found),
      openFile: () => Promise.resolve(alone(tone(1, 220))),
    }
    host = { ...host, library: undefined, ...file }
    // How long it is, nobody knows before it is read.
    await done(playing('viola.wav', { start: 0.2 }))
    expect(await playedBy('boom@2')).toBe('viola.wav')
    expect(await refusal(playing('viola.wav', { start: 1.5 }))).toContain(
      '- layers.hit.start: is 1.5 s into a sound that is 1 s long\n',
    )
    for (const name of ['boom@1', 'boom@2']) {
      const [made] = await host.works.audio(name)
      expect(made, name).toEqual(await expected(name, alone(tone(1, 220))))
    }
  })

  it('refuses an instrument that comes with the package, and shows a layer that plays it', async () => {
    // Its name is no place of a file either, where files are read.
    host = { ...host, ...withFiles({}) }
    const text = await refusal(playing('mallets'))
    expect(text).toMatch(/- layers\.hit\.sound: .*mallets.* is an instrument/)
    const [example] = /\{"kind":"played".*?\}/.exec(text) ?? []
    const layers = { hit: JSON.parse(example ?? '{}') as JsonObject }
    expect(await done({ from: 'boom@draft', change: { layers } })).toContain('no problem found')
  })

  it('shows the instrument that was found as it is set', async () => {
    const played = (text: string): unknown =>
      JSON.parse(/\{"kind":"played".*\}/.exec(text)?.[0] ?? '{}')
    const pad = bankSound('synced-saw-pad')
    const { instrument } = pad?.plays.kind === 'instrument' ? pad.plays.patch : {}
    const { deviceId: sound, preset, params } = instrument ?? {}
    expect(Object.keys(params ?? {})).not.toEqual([])
    expect(played(await refusal(playing('synced-saw-pad')))).toMatchObject({
      sound,
      preset,
      params,
    })
    // Words can lead to one of the presets of an instrument.
    expect(played(await refusal(playing('deep and slow')))).toMatchObject({
      ...{ sound: 'drum-kit', preset: 'Deep and slow' },
    })
  })

  it('says of a preset called by its name what it is, and only the way that a layer plays it', async () => {
    const layers = { hit: { kind: 'recorded', sound: 'Driven grand' } }
    expect(await refusal({ sound: { title: 'Grand', layers } })).toContain(
      '- layers.hit.sound: "Driven grand" is a preset of felt-piano. That is an instrument, and a layer of the kind "recorded" plays a recording. One that plays notes on it is {"kind":"played","sound":"felt-piano","preset":"Driven grand","notes":"C4:1"}',
    )
  })

  it('refuses an instrument that no layer can play, and says what can', async () => {
    const text = await refusal(playing('grain-synth'))
    expect(text).toContain('A part of a piece plays it, with make_music')
    expect(text).not.toContain('"kind":"played"')
  })

  it('refuses an instrument of the library, and names a recording of it', async () => {
    host = { ...host, library }
    const text = await refusal(playing('Cello'))
    expect(text).toMatch(/- layers\.hit\.sound: "Cello" is an instrument/)
    const [, id = '', name] = /such as (lib:[a-z2-7]{12}) \("(Cello [CEG]\d)"\)/.exec(text) ?? []
    expect(library.get(id)?.name).toBe(name)
    await done({ from: 'boom@draft', change: { layers: { hit: { sound: id } } } })
    expect(await playedBy('boom@1')).toBe(id)
  })

  it('is refused where it is not there', async () => {
    host = { ...host, library, ...withFiles({}) }
    // Where nothing is near, it is told where to look.
    for (const [asked, said] of [
      ['blorptangle', 'there is no sound "blorptangle" here. find_sounds '],
      [
        'lib:aaaaaaaaaaaa',
        'the library has nothing with the id lib:aaaaaaaaaaaa. find_sounds finds one by words, and add_sounds with the folder it lay in takes it in again\n',
      ],
      ['tap@3', 'There is nothing named "tap@3". find_sounds '],
    ]) {
      expect(await refusal(playing(asked))).toContain(`- layers.hit.sound: ${said}`)
    }
    await host.works.keep(workOf('Tap', 1, 'sound'), [hit(0.3)])
    for (const [asked, said] of [
      ['Kick 09', '- layers.hit.sound: "Kick 09" is not where it was'],
      ['./gone.wav', '- layers.hit.sound: There is no file "./gone.wav".'],
      ['top@3', '- layers.hit.sound: There is nothing named "top@3". Nearest: tap.'],
      ['tap@3', '- layers.hit.sound: "tap" has no version 3. It has version 1. Nearest: tap@1.'],
    ]) {
      expect(await refusal(playing(asked))).toContain(said)
    }
    expect(jobs.filter((job) => job === 'sound')).toEqual([])
    // It is told with all else that is wrong, however its kind is written.
    const both = await refusal(playing('Kick 09', { kind: 'Recorded', level: 'loud' }))
    expect(both).toContain('- layers.hit.level: ')
    expect(both).toContain('- layers.hit.sound: "Kick 09" is not where it was')
  })

  it('takes words for what they say, and a name that is not there for no words', async () => {
    host = { ...host, library, ...withFiles({}) }
    // Made in another folder, say. As words it is nearest to a horse.
    for (const asked of ['lab-hooves', 'lab_hooves', 'Lab.Hooves']) {
      const words = asked.replace(/[_.-]/, ' ')
      expect(await refusal(playing(asked))).toContain(
        `- layers.hit.sound: there is no sound "${asked}" here. One that was made in another folder is named by the place of its file. As words, "${words}" would find horse-gallop. find_sounds finds a recording by words\n`,
      )
    }
    // That holds here also where each of its words says something of a sound.
    expect(await refusal(playing('deep-kick'))).toContain('there is no sound "deep-kick" here')
    expect(jobs.filter((job) => job === 'sound')).toEqual([])
    const change = (sound: string): JsonObject => ({
      ...{ from: 'boom@draft', check: true },
      change: { layers: { hit: { sound } } },
    })
    // It is kept, and words put it right, as what is called so but for its signs does.
    for (const asked of ['lab hooves', 'horse_gallop']) {
      expect(await done(change(asked))).toContain(
        `"${asked}" is the name of no sound, and the nearest to it was taken: horse-gallop`,
      )
    }
  })

  it('is told of the name that is spelled most like it, whatever its words would find', async () => {
    host = { ...host, library, ...withFiles({}) }
    for (const [asked, meant] of [
      ['leves-up', 'level-up'],
      ['ui-cofirm', 'ui-confirm'],
      ['picrup', 'pickup'],
    ]) {
      expect(await refusal(playing(asked))).toMatch(
        new RegExp(
          `^- layers\\.hit\\.sound: there is no sound "${asked}" here.* Nearest: ${meant}[,.]`,
          'm',
        ),
      )
    }
  })

  it('is refused with those like it, and how they are called, where its file is gone', async () => {
    const { hits } = await library.search({ type: 'instrument' })
    const near = [...hits.map(({ entry }) => entry.id), ofKick]
    const said = '"Snare Dusty" cannot be played: its file is not there any more.'
    const missing = () => Promise.resolve({ said, near })
    host = { ...host, library: { ...library, missing } }
    expect(await refusal(playing('Snare Dusty'))).toContain(
      `- layers.hit.sound: ${said} Nearest: ${ofKick} ("Kick 01").\n`,
    )
  })

  it('is told of nothing near that it could not play either', async () => {
    const { hits } = await library.search({ type: 'instrument' })
    const own = hits.map(({ entry: { id, name } }) => `${id} ("${name}")`)
    expect(own).toHaveLength(1)
    const instruments = [...own, 'felt-piano', 'drum-kit with the preset "Deep and slow"']
    const near = (names: readonly string[]): void => {
      const find = () => Promise.resolve({ wrong: 'nothing is "felt pianos"', near: names })
      vi.mocked(soundFinder).mockReturnValueOnce({ find })
    }
    host = { ...host, library }
    near(instruments)
    const line = '- layers.hit.sound: nothing is "felt pianos".'
    expect(await refusal(playing('felt pianos'))).toContain(
      `${line} find_sounds finds a recording by words\n`,
    )
    const kicks = `${ofKick} ("Kick 01")`
    near([...instruments, kicks])
    expect(await refusal(playing('felt pianos'))).toContain(`${line} Nearest: ${kicks}.\n`)
  })

  it('is refused where it would begin after the end of it', async () => {
    host = { ...host, library }
    for (const start of [0.4, 0.5]) {
      expect(await refusal(playing(ofKick, { start }))).toContain(
        `- layers.hit.start: is ${start} s into a sound that is 0.4 s long\n`,
      )
    }
    expect(await done(playing(ofKick, { start: 0.3 }))).toMatch(/^boom@1 is made\./)
  })
})

// --- How it goes ---------------------------------------------------------------------------------------

describe('a call of make_sound', () => {
  it('tells what a recipe comes to with nothing rendered', async () => {
    const sound = {
      ...{ title: 'Night watch', seconds: 8, variations: 2 },
      layers: {
        steps: { kind: 'walking', at: 1.5, seconds: 4 },
        owl: { kind: 'voiced', repeat: { times: 3, every: [1.5, 2] } },
        chime: { kind: 'struck', at: 6 },
      },
      ...{ space: { name: 'forest', wet: 0.2 }, effects: ['tape', { device: 'chorus' }] },
    }
    const text = await done({ sound, check: true })
    expect(text).toContain('It was only checked, and nothing was made.')
    expect(text).toMatch(/\nNight watch: 8 s, 2 variations, .*"forest".*tape and chorus\n/)
    expect(text).toMatch(/\n- steps: walking, at 1\.5 s, for 4 s\n/)
    expect(text).toMatch(/\n- owl: voiced, at 0 s, 3 times, every 1\.5 to 2 s\n/)
    expect(text).toMatch(/\n- chime: struck, at 6 s\n/)
    expect(jobs).toEqual([])

    const loop = { title: 'Hum', seconds: 4, loop: true, layers: { hum: { kind: 'humming' } } }
    const round = await done({ sound: loop, check: true })
    expect(round).toContain('\nHum: goes round every 4 s, 1 variation\n')
    const ringing = await done({ sound: KNOCK, check: true })
    expect(ringing).toContain('\nKnock: as long as it rings, 1 variation\n')
  })

  it('says how far it is, from the first variation to the picture', async () => {
    const heard: [number, string][] = []
    const onProgress = (far: number, said: string): void => void heard.push([far, said])
    await done({ sound: { ...KNOCK, variations: 3 } }, { onProgress })
    const dones = heard.map(([far]) => far)
    expect(dones[0]).toBe(0)
    // Each is further than the one before it.
    expect(dones).toEqual([...new Set(dones)].sort((a, b) => a - b))
    expect(dones.every((far) => far < 1)).toBe(true)
    expect(heard.map(([, said]) => said)).toEqual([
      ...[0, 1, 2].map((made) => `${made} of 3 variations are made`),
      'drawing',
    ])
  })

  it('ends what it has running, and keeps nothing but what was sent', async () => {
    const end = new AbortController()
    const ended = new Error('the person stopped it')
    const signals: (AbortSignal | undefined)[] = []
    const workers = within(1, (_, job, signal) => {
      signals.push(signal)
      if (signals.length === 3) end.abort(ended)
      return job()
    })
    host = hostOf({ workers })
    const asked = call({ sound: { ...KNOCK, variations: 8 } }, { signal: end.signal })
    await expect(asked).rejects.toBe(ended)
    expect(signals.every((signal) => signal?.aborted)).toBe(true)
    expect(signals.length).toBeLessThan(8)
    expect(await host.works.newest({ kind: 'sound', title: 'Knock' })).toBeUndefined()
    const sent = { ...KNOCK, variations: 8 }
    expect(await host.works.open('knock')).toMatchObject({ draft: { document: sent } })
  })

  it('ends the others where one of them fails, and says why', async () => {
    const signals: (AbortSignal | undefined)[] = []
    const workers = within(3, async ({ variation }, job, signal) => {
      // What is called off before it begins is not begun, as in a pool.
      signal?.throwIfAborted()
      if (variation !== undefined) signals.push(signal)
      if (variation === 1) throw new Error('the thread ran out of memory')
      return job()
    })
    host = hostOf({ workers })
    const text = await refusal({ sound: { ...KNOCK, variations: 12 } })
    expect(text).toBe(
      'make_sound failed: the thread ran out of memory\nWhat was sent is kept as knock@draft.',
    )
    // The first is made by then. The one beside it, which was begun already, is ended, and no other one is begun.
    expect(signals.map((signal) => signal?.aborted)).toEqual([true, true, true])
  })

  it('gives a program the report and the name', async () => {
    const { data } = await call({ sound: KNOCK })
    const { report, name } = data as { report: unknown; name: string }
    expect(name).toBe('knock@1')
    expect(report as Report).toEqual((await keptAs('knock@1')).report)
  })
})
