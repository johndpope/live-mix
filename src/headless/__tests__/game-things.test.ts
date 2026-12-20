// The things of a bank: each is found first, with what is wrong with it and
// what decides how it sounds, and made into memory after that. A bake writes
// what is made to files, and a rehearsal plays it as it is, so both stand on
// what is held here.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { setAssetReader } from '../../dsp/assets'
import { type BankFile, type BankMusic, type GameBank } from '../../game/types'
import { dying, shaped } from '../../library/__tests__/fixtures/made-audio'
import { bankOf } from '../game/baked'
import { type Baked, type Thing } from '../game/thing'
import { thingsOf } from '../game/things'
import { pinned } from '../game/versions'
import { issueLine, stops } from '../issues'
import { checkPiece, renderPiece } from '../piece'
import { truePeakOf } from '../piece/finish'
import { HeldRenders } from '../piece/held'
import { dbOf } from '../piece/series'
import { STOCK_DEVICES } from '../piece/sounds'
import { readRecipe, recipeNamed, renderSound } from '../sound'
import { soundFinder } from '../tools/finder'
import { type ToolHost } from '../tools/host'
import { KNOCK, toneOf, watched, withFiles } from './game-support'
import { STRICT } from './piece-support'
import { readAssetsFromSource } from './support'
import { filed, hostOf, libraryOf } from './tools-support'
import { workOf } from './works-cases'

vi.setConfig({ testTimeout: 60_000 })
beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const RATE = 48_000

/** The things of a bank with nothing wrong in it, by their places. */
async function found(
  bank: Omit<GameBank, 'format'>,
  host: ToolHost = hostOf(),
): Promise<Record<string, Thing>> {
  const { things, issues } = await thingsOf({ format: 1, ...bank }, host)
  if (stops(issues)) throw new Error(issues.map(issueLine).join('\n'))
  return Object.fromEntries(things.map((thing) => [thing.path, thing]))
}

/** The sounds that are made of a thing. */
const soundsOf = async (thing: Thing): Promise<readonly PlanarAudio[]> =>
  (await thing.make()).sounds.map(({ audio }) => audio)

/** A variation of a recipe, as whoever asks for it alone gets it. */
async function rendered(document: JsonObject, variation = 0): Promise<PlanarAudio> {
  const { value } = readRecipe(document)
  if (!value) throw new Error('this is no recipe')
  return renderSound(value, { variation })
}

const secondsOf = ({ channels, sampleRate }: PlanarAudio): number => channels[0].length / sampleRate
const peakOf = (audio: PlanarAudio): number => dbOf(truePeakOf(audio, false))

/** A file that stands for each of so many sounds. */
const filesOf = (count: number): BankFile[] =>
  Array.from({ length: count }, (_, index) => ({
    ...{ url: `${index + 1}.wav`, start: 0, frames: 1, sampleRate: RATE },
  }))

describe('a sound of a bank', () => {
  it('is made from its recipe, as many times as that says or the bank does', async () => {
    const its = await found({
      sounds: {
        knock: { sound: KNOCK },
        knocks: { sound: KNOCK, variations: 3 },
        pair: { sound: { ...KNOCK, variations: 2 } },
      },
    })
    expect(await soundsOf(its['sounds.knock'])).toEqual([await rendered(KNOCK)])
    expect(await soundsOf(its['sounds.knocks'])).toEqual([
      ...[await rendered(KNOCK), await rendered(KNOCK, 1), await rendered(KNOCK, 2)],
    ])
    expect(await soundsOf(its['sounds.pair'])).toHaveLength(2)
  })

  it('is a recipe of the package or one that was made, by its name', async () => {
    const host = hostOf()
    const { works } = host
    const made = { ...workOf('Knock', 1, 'sound'), document: { ...KNOCK, variations: 2 } }
    await works.keep(made, [toneOf(0.1, 0.1), toneOf(0.1, 0.1)])
    // A piece can be called after a sound that is in it, and is not that sound.
    await works.keep(workOf('Footstep gravel'), [toneOf(0.1, 0.1)])
    const its = await found(
      {
        sounds: {
          step: { sound: 'footstep-gravel', variations: 1 },
          knock: { sound: 'knock' },
          second: { sound: 'knock@1-2' },
        },
      },
      host,
    )
    const step = recipeNamed('footstep-gravel')?.recipe
    expect(await soundsOf(its['sounds.step'])).toEqual([step && (await renderSound(step))])
    expect(await soundsOf(its['sounds.knock'])).toEqual([
      ...[await rendered(KNOCK), await rendered(KNOCK, 1)],
    ])
    expect(await soundsOf(its['sounds.second'])).toEqual([await rendered(KNOCK, 1)])
  })

  it('is the newest that was made under a title, and by a name the one that has it here', async () => {
    const host = hostOf()
    for (const [title, kind] of [
      ['Hatch', 'piece'],
      ['Hatch', 'sound'],
      ['Hatch 2', 'sound'],
      ['Hatch 2 1', 'sound'],
    ] as const) {
      await host.works.keep({ ...workOf(title, 1, kind), document: KNOCK }, [toneOf(0.1, 0.1)])
    }
    const meant = {
      ...{ one: 'Hatch', two: 'Hatch 2', name: 'hatch-2' },
      // A version is no title, also where one is written like it.
      version: 'Hatch 2@1',
    }
    const sounds = Object.fromEntries(
      Object.entries(meant).map(([name, sound]) => [name, { sound }]),
    )
    const its = await found({ sounds }, host)
    expect(Object.values(its).map(({ kept }) => kept)).toEqual([
      ...['hatch-2@1', 'hatch-2-2@1', 'hatch-2@1', 'hatch-2@1'],
    ])
  })

  it('is a recording as it is, at the rate of a game and never over -1 dBTP', async () => {
    const own = filed('doors/Old door.wav', toneOf(0.5, 0.1, 44_100))
    const library = { ...libraryOf({ '/mine': [own] }), credit: () => 'Doors by Ada, CC BY' }
    const host = hostOf({ library, ...withFiles({ './loud.wav': toneOf(0.5, 2) }) })
    const its = await found(
      { sounds: { soft: { sound: own.found.id }, loud: { sound: './loud.wav' } } },
      host,
    )
    const [soft] = await soundsOf(its['sounds.soft'])
    expect([soft.sampleRate, secondsOf(soft)]).toEqual([RATE, 0.5])
    expect(peakOf(soft)).toBeCloseTo(-20, 1)
    const [loud] = await soundsOf(its['sounds.loud'])
    expect(peakOf(loud)).toBeCloseTo(-1, 2)
    expect(its['sounds.soft'].uses).toEqual([
      { id: own.found.id, name: 'Old door', credit: 'Doors by Ada, CC BY' },
    ])
    expect(its['sounds.loud'].uses).toEqual([{ id: './loud.wav', name: 'loud' }])
  })
})

describe('what is wrong in a bank', () => {
  it('is told all at once, each where it stands and with what is nearest to it', async () => {
    const piece = {
      ...{ parts: { bass: 'fm-bass' }, form: 'a' },
      sections: { a: { bars: 1, play: { bass: 'C2:4' } } },
    }
    const { issues } = await thingsOf(
      {
        format: 1,
        sounds: {
          step: { sound: 'footstep-gravl' },
          gate: { sound: { title: 'Gate', layers: { hinge: { kind: 'rubed' } } } },
          done: { files: filesOf(1) },
        },
        stings: { won: { sound: KNOCK, piece } },
        music: {
          village: { piece, layers: { low: { parts: ['bas'] } } },
          chase: {
            ...{ piece, live: true },
            parts: {
              bass: { turns: [{ dial: 'danger', param: 'feedbak', from: 0, to: 1 }] },
              drums: {},
            },
          },
        },
      },
      hostOf(),
    )
    const said = issues.filter(({ kind }) => kind === 'wrong')
    const at = (path: string) => said.find((issue) => issue.path === path)
    expect(said.map(({ path }) => path)).toEqual([
      ...['sounds.step.sound', 'sounds.gate.sound.layers.hinge.kind', 'sounds.done'],
      ...['music.village.layers.low.parts[0]', 'music.chase.parts.bass.turns[0].param'],
      ...['music.chase.parts.drums', 'stings.won'],
    ])
    expect(at('sounds.step.sound')?.near).toContain('footstep-gravel')
    expect(at('sounds.done')?.message).toContain('baked already')
    expect(at('stings.won')?.message).toContain('"sound" and a "piece"')
    expect(at('music.village.layers.low.parts[0]')?.near).toEqual(['bass'])
    expect(at('music.chase.parts.bass.turns[0].param')?.near?.[0]).toBe('feedback')
  })

  it('is also a dial that turns a control further than it goes, which a game would not tell', async () => {
    const { min, max } = STOCK_DEVICES.describe('fm-bass')?.params.feedback ?? { min: 0, max: 0 }
    const piece = {
      ...{ tempo: 120, parts: { bass: 'fm-bass' }, form: 'a' },
      sections: { a: { bars: 1, play: { bass: 'C2:4' } } },
    }
    const turns = [
      { dial: 'danger', param: 'feedback', from: min, to: max + 40 },
      { dial: 'danger', param: 'feedback', from: min, to: max },
    ]
    const music = { chase: { piece, live: true, parts: { bass: { turns } } } }
    const { issues, things } = await thingsOf({ format: 1, music }, hostOf())
    expect(issues.map(({ kind, path }) => [kind, path])).toEqual([
      ['mended', 'music.chase.parts.bass.turns[0].to'],
    ])
    expect(issues[0].message).toContain(`is ${max + 40}, and feedback of fm-bass goes from`)
    expect(things).toHaveLength(1)
  })

  it('is also a piece of more sections than a game takes phrases', async () => {
    const of = (sections: number) => ({
      ...{ tempo: 240, parts: { bell: 'fm-glass' }, form: 'a '.repeat(sections).trim() },
      sections: { a: { bars: 1, meter: '1/4', play: { bell: 'C5' } } },
    })
    const music = { most: { piece: of(256) }, more: { piece: of(257) } }
    const { issues, things } = await thingsOf({ format: 1, music }, hostOf())
    expect(issues.map(issueLine)).toEqual([
      'music.more.piece: has 257 sections in its form, and music of a game has 256 at most: write fewer that are longer',
    ])
    expect(things.map(({ path }) => path)).toEqual(['music.most'])
  })

  it('is also a part that two layers name, which stays in the first of them', async () => {
    const piece = {
      ...{ tempo: 120, parts: { bass: 'fm-bass', bell: 'fm-glass' }, form: 'a' },
      sections: { a: { bars: 1, play: { bass: 'C2:4', bell: 'C5:4' } } },
    }
    const layers = { low: { parts: ['bass'] }, all: { parts: ['bell', 'bass'] } }
    const music = { village: { piece, layers } }
    const { issues, things } = await thingsOf({ format: 1, music }, hostOf())
    expect(issues.map(issueLine)).toEqual([
      'music.village.layers.all.parts[1]: "bass" is in the layer "low" already, and stays in that one alone',
    ])
    const inLayers = [
      ['bass', 'low'],
      ['bell', 'all'],
    ]
    expect(things[0].content).toMatchObject({ layers: inLayers })
  })
})

describe('what goes round in a game', () => {
  it('is told of where it has an end, with what makes it go round', async () => {
    const around = { ...KNOCK, loop: true, seconds: 0.5 }
    const { channels, sampleRate } = toneOf(8, 0.1)
    const gust = { channels: [shaped(channels[0], dying(6), sampleRate)], sampleRate }
    const host = hostOf(withFiles({ './wind.wav': gust }))
    const its = await found(
      {
        sounds: { engine: { sound: around, held: true }, drill: { sound: KNOCK, held: true } },
        ambience: {
          night: { beds: { wind: { sound: './wind.wav' }, air: { sound: around, variations: 4 } } },
        },
      },
      host,
    )
    const { 'sounds.engine': engine, 'sounds.drill': drill } = its
    const { 'ambience.night.beds.wind': wind, 'ambience.night.beds.air': air } = its
    const [running, blowing, drilling, windy] = await Promise.all(
      [engine, air, drill, wind].map((thing) => thing.make()),
    )
    expect([running, blowing].map(({ sounds: [{ round }], said }) => [round, said])).toEqual([
      ...[
        [true, []],
        [true, []],
      ],
    ])
    // A game plays one of a bed, and no other.
    expect(blowing.sounds).toHaveLength(1)
    expect([drilling, windy].map(({ sounds: [{ round }] }) => round)).toEqual([false, false])
    expect(drilling.said.join()).toContain('"loop": true')
    // It is struck, and may never have been meant to go round. A bed always is.
    expect(drilling.said.join()).toMatch(
      /Where it is to sound once, take "held" away and "play" it\.$/,
    )
    expect(windy.said.join()).not.toContain('"held"')
    expect(windy.said.join()).toContain('"kind":"recorded","sound":"./wind.wav"')
  })

  it.each([
    ['is no longer than one can be', 121, 120],
    ['has something to fold its end over', 0.4, 0.2],
  ])('is told of a loop that %s, for a recording of %s s', async (_, lasts, seconds) => {
    const { channels, sampleRate } = toneOf(lasts, 0.1, 8_000)
    const gust = { channels: [shaped(channels[0], dying(lasts / 2), sampleRate)], sampleRate }
    const its = await found(
      { ambience: { night: { beds: { wind: { sound: './wind.wav' } } } } },
      hostOf(withFiles({ './wind.wav': gust })),
    )
    const [said] = (await its['ambience.night.beds.wind'].make()).said
    const loop = JSON.parse(said.slice(said.indexOf('{'), said.lastIndexOf('}') + 1)) as JsonObject
    expect(loop.seconds).toBe(seconds)
    expect(readRecipe({ title: 'Wind', ...loop }).issues).toEqual([])
  })

  it('is told to be longer as a bed, which plays for minutes, than as something that is held', async () => {
    const host = hostOf()
    const made = { ...workOf('Knock', 1, 'sound'), document: KNOCK }
    await host.works.keep(made, [toneOf(0.1, 0.1)])
    const beds = { steps: { sound: 'footstep-gravel' }, knock: { sound: 'knock' } }
    const its = await found(
      { sounds: { steps: { sound: 'footstep-gravel', held: true } }, ambience: { quay: { beds } } },
      host,
    )
    const saidOf = async (path: string) => (await its[path].make()).said.join()
    const step = '"from":"footstep-gravel","loop":true,"seconds":'
    expect(await saidOf('sounds.steps')).toContain(`{${step}4}`)
    expect(await saidOf('ambience.quay.beds.steps')).toContain(`{${step}20}`)
    const knock = '{"from":"knock@1","change":{"loop":true,"seconds":20}}'
    expect(await saidOf('ambience.quay.beds.knock')).toContain(knock)
  })
})

describe('a sting', () => {
  it('is a sound, or a piece as it is finished', async () => {
    const piece = {
      ...{ feel: STRICT, tempo: 240, parts: { bell: 'fm-glass' }, form: 'a' },
      sections: { a: { bars: 1, play: { bell: 'C5:1 E5:1 G5:2' } } },
    }
    const host = hostOf()
    const its = await found({ stings: { won: { piece }, lost: { sound: KNOCK } } }, host)
    const checked = await checkPiece({ ...piece, title: 'Won' }, { finder: soundFinder(host) })
    const whole = checked.piece && (await renderPiece(checked.piece))
    expect(await soundsOf(its['stings.won'])).toEqual([whole?.audio])
    expect(await soundsOf(its['stings.lost'])).toEqual([await rendered(KNOCK)])
    // A game plays it once, so one that was written to go round has a start and an end all the same.
    const round = await found({ stings: { won: { piece: { ...piece, loop: true } } } }, host)
    const [once] = await soundsOf(round['stings.won'])
    const same = whole?.audio.channels.map(
      (each, side) =>
        each.length === once.channels[side].length &&
        each.every((x, i) => x === once.channels[side][i]),
    )
    expect(same).toEqual([true, true])
  })

  it.each<[string, JsonObject, number]>([
    ['with what leads to its first bar', { pickup: 1 }, 4.5],
    ['with the time a hand takes for its end', { performing: true }, 4.25],
  ])(
    'is said to last for as long as it is played, %s',
    async (_, { pickup = 0, ...how }, least) => {
      const piece: JsonObject = {
        ...{ feel: STRICT, tempo: 120, parts: { bell: 'fm-glass' }, form: 'a', ...how },
        sections: { a: { bars: 2, pickup, play: { bell: 'C5:1 E5 G5 E5 | F5 D5 C5:2' } } },
        // It fades out with its last bar, so nothing of it rings on after that.
        mix: { fadeOut: 1 },
      }
      const { 'stings.won': won } = await found({ stings: { won: { piece } } })
      const [sound] = await soundsOf(won)
      expect(secondsOf(sound)).toBeGreaterThanOrEqual(least)
      expect(won.lasts).toBeCloseTo(secondsOf(sound), 3)
    },
  )

  it('asks for nothing that only a report would', async () => {
    const { workers, jobs } = watched()
    const held = new HeldRenders()
    const host = hostOf({ workers, held })
    const piece = {
      ...{ title: 'Won', tempo: 240, parts: { bell: 'fm-glass' }, form: 'a' },
      ...{ sections: { a: { bars: 1, play: { bell: 'C5' } } }, mix: { effects: ['tape'] } },
    }
    const its = await found({ stings: { won: { piece } } }, host)
    await its['stings.won'].make()
    const made = jobs.length
    const checked = await checkPiece(piece, { finder: soundFinder(host) })
    if (checked.piece) await renderPiece(checked.piece, { workers, held })
    // What the tape gives back is tried only now.
    expect(jobs.slice(made)).toEqual(['stretch'])
  })
})

describe('a spoken line', () => {
  it('has 30 ms of silence at each end, and the level that every other line has', async () => {
    const spoken = (gain: number): PlanarAudio => {
      const audio = toneOf(2, gain)
      const [samples] = audio.channels
      samples.fill(0, 0, RATE)
      samples.fill(0, 1.5 * RATE)
      return audio
    }
    const files = { 'said/hello.wav': spoken(0.2), 'said/bye.wav': spoken(0.02) }
    const { things, missing } = await thingsOf(
      {
        format: 1,
        lines: { hello: { file: 'hello.wav' }, bye: { file: 'bye.wav' }, lost: { file: 'no.wav' } },
      },
      hostOf(withFiles(files)),
      { folder: 'said' },
    )
    const made = await Promise.all(things.map((thing) => thing.make()))
    for (const { sounds } of made) expect(secondsOf(sounds[0].audio)).toBeCloseTo(0.56, 2)
    const [hello, bye] = made.map(({ baked }) => baked(filesOf(1)).levelDb ?? 0)
    expect(bye - hello).toBeCloseTo(20, 1)
    // A line that is not there yet is no reason to make none of the others.
    expect([...missing]).toEqual([['lines.lost', 'There is no file "said/no.wav".']])
  })

  it('is in the folder that is given, unless it says the whole of its place', async () => {
    const files = { 'said/hello.wav': toneOf(0.5, 0.2), '~/voices/bye.wav': toneOf(0.5, 0.2) }
    const lines = { hello: { file: 'hello.wav' }, bye: { file: '~/voices/bye.wav' } }
    const host = hostOf(withFiles(files))
    const { things, missing } = await thingsOf({ format: 1, lines }, host, { folder: 'said/' })
    expect([things.map(({ path }) => path), [...missing]]).toEqual([
      ['lines.hello', 'lines.bye'],
      [],
    ])
  })

  it('is missing where no files are read, and that is said of it', async () => {
    const { missing } = await thingsOf({ format: 1, lines: { hello: { file: 'a.wav' } } }, hostOf())
    expect([...missing]).toEqual([['lines.hello', 'No files are read here.']])
  })
})

describe('the music of a bank', () => {
  const files = withFiles({ './thud.wav': toneOf(0.1, 0.5), './bell.wav': toneOf(0.4, 0.2) })
  const village = {
    piece: {
      ...{ feel: STRICT, tempo: 240, form: 'a b a', loop: true },
      parts: { thud: './thud.wav', bell: './bell.wav' },
      sections: {
        a: { bars: 1, play: { thud: 'x...x...x...x...', bell: 'A4:4' } },
        b: { bars: 1, play: { thud: 'x...............' } },
      },
    },
    layers: { tune: { parts: ['bell'], when: { danger: 0.5 } } },
    level: -3,
  }

  it('has a file for each layer of each phrase, and one for what comes twice', async () => {
    const bank: GameBank = { format: 1, dials: { danger: 0 }, music: { village } }
    const { 'music.village': thing } = await found(bank, hostOf(files))
    const { sounds, baked } = await thing.make()
    expect(sounds.map(({ end }) => end)).toEqual(['/1-a', '/1-a_tune', '/2-b'])
    const [a, tune, b] = filesOf(3)
    const its = baked([a, tune, b])
    const { phrases, levelDb = 0 } = its
    expect(phrases).toEqual([
      { section: 'a', seconds: 1, files: { main: a, tune } },
      { section: 'b', seconds: 1, files: { main: b } },
      { section: 'a', seconds: 1, files: { main: a, tune } },
    ])
    const { music } = bankOf(bank, new Map<string, Baked>([['music.village', its]])).bank
    expect(music?.village).toEqual({
      layers: { tune: { when: { danger: 0.5 } } },
      level: expect.closeTo(levelDb - 3, 2) as number,
      phrases,
    })
  })

  it('is written as notes where it is live, and has no file then', async () => {
    const piece = {
      ...{ feel: STRICT, tempo: 120, parts: { bass: 'fm-bass' }, form: 'a' },
      sections: { a: { bars: 1, play: { bass: 'C2:4' } } },
    }
    const its = await found({ music: { chase: { piece, live: true } } })
    const { sounds, baked } = await its['music.chase'].make()
    expect(sounds).toEqual([])
    const { phrases, parts } = baked([])
    expect(phrases?.[0].notes?.bass).toMatchObject([{ at: 0, seconds: 2, note: 36 }])
    expect(parts?.bass.patch?.instrument).toEqual({ deviceId: 'fm-bass' })
  })
})

describe('a piece that was not written for a game', () => {
  const piece = {
    ...{ feel: STRICT, tempo: 120, parts: { bass: 'fm-bass' }, form: 'a' },
    motifs: { walk: 'C2:1 D2:1' },
    sections: { a: { bars: 1, play: { bass: { motif: 'walk', at: [0, 2] } } } },
  }
  const saidOf = async (more: JsonObject): Promise<string[]> => {
    const bank: GameBank = { format: 1, music: { chase: { piece: { ...piece, ...more } } } }
    return (await thingsOf(bank, hostOf())).issues.map(issueLine)
  }

  it('goes round all the same where it says that it does not, which is told', async () => {
    expect(await saidOf({ loop: false })).toEqual([
      'music.chase.piece.loop: is false, and a game plays its music round and round: after the last section comes the first. For one that is to end, write a section with nothing in it at its end, as long as the last notes ring, and ask for no music there',
    ])
    expect(await saidOf({ loop: true })).toEqual([])
    expect(await saidOf({})).toEqual([])
  })

  it('is played where a motif of it begins less than a hundredth of a beat too soon', async () => {
    const early = (at: number): JsonObject => ({
      sections: { a: { bars: 1, play: { bass: { motif: 'walk', at: [at, 2] } } } },
    })
    expect(await saidOf(early(-0.003))).toEqual([
      'music.chase.piece.sections.a.play.bass.at[0]: is -0.003, less than 0.01 beats before the section, and was taken to begin with it',
    ])
    expect((await saidOf(early(-0.02)))[0]).toMatch(/at\[0\]: is -0\.02, and /)
  })

  it('begins with its pickup where a motif of it begins a hair before that', async () => {
    const sections = (at: number): JsonObject => ({
      a: { bars: 1, pickup: 1, play: { bass: { motif: 'walk', at: [at, 2] } } },
    })
    /** The beats of its notes, as they are written down for a game that plays them live. */
    const beatsOf = async (at: number): Promise<unknown> => {
      const its = await found({
        music: { chase: { piece: { ...piece, sections: sections(at) }, live: true } },
      })
      const { baked } = await its['music.chase'].make()
      return baked([]).phrases?.[0].notes?.bass
    }
    expect(await beatsOf(-1.003)).toEqual(await beatsOf(-1))
    expect(await beatsOf(-1)).not.toEqual(await beatsOf(0))
  })
})

describe('a name in a bank', () => {
  const BAR: JsonObject = {
    ...{ feel: STRICT, tempo: 240, form: 'a' },
    sections: { a: { bars: 1, play: { knock: 'x...............' } } },
  }
  const knocks = (number: number) => ({
    ...workOf('Knock', number, 'sound'),
    document: { ...KNOCK, seed: number, variations: 2 },
  })

  it('is kept as that of the version it means now, wherever it stands', async () => {
    const own = filed('doors/Old door.wav', toneOf(0.5, 0.1))
    const host = hostOf({ library: libraryOf({ '/mine': [own] }) })
    const { works } = host
    const two = [toneOf(0.1, 0.1), toneOf(0.1, 0.1)]
    for (const number of [1, 2]) await works.keep(knocks(number), two)
    const piece = { ...BAR, title: 'Harbour at six', parts: { knock: 'knock@1' } }
    await works.keep({ ...workOf('Harbour at six'), document: piece }, [toneOf(0.1, 0.1)])
    const slam = { title: 'Slam', layers: { it: { kind: 'recorded', sound: 'knock' } } }
    const bank: GameBank = {
      format: 1,
      sounds: {
        knock: { sound: 'knock' },
        second: { sound: 'Knock@1-2' },
        door: { sound: 'Old door' },
        step: { sound: 'footstep-gravel' },
        slam: { sound: slam },
      },
      music: {
        village: { piece: 'harbour-at-six' },
        yard: { piece: { ...BAR, parts: { knock: { sound: 'knock', level: -3 } } } },
      },
      stings: { won: { piece: 'harbour-at-six', level: -3 }, lost: { sound: 'knock' } },
      ambience: { night: { beds: { wind: { sound: 'knock' } } } },
      lines: { hello: { file: './hello.wav' } },
    }
    const { things, issues } = await thingsOf(bank, host)
    expect(pinned(bank, things)).toEqual({
      ...bank,
      sounds: {
        knock: { sound: 'knock@2' },
        second: { sound: 'knock@1-2' },
        door: { sound: own.found.id },
        step: { sound: 'footstep-gravel' },
        slam: { sound: { ...slam, layers: { it: { kind: 'recorded', sound: 'knock@2' } } } },
      },
      music: {
        village: { piece: 'harbour-at-six@1' },
        yard: {
          piece: expect.objectContaining({
            ...{ tempo: 240, parts: { knock: { sound: 'knock@2', level: -3 } } },
          }) as JsonObject,
        },
      },
      stings: { won: { piece: 'harbour-at-six@1', level: -3 }, lost: { sound: 'knock@2' } },
      ambience: { night: { beds: { wind: { sound: 'knock@2' } } } },
    })
    const said = issues.filter(({ kind }) => kind === 'mended').map(issueLine)
    expect(said).toContain('sounds.knock.sound: "knock" is knock@2')
    expect(said).toContain('music.village.piece: "harbour-at-six" is harbour-at-six@1')
    expect(said.some((line) => line.startsWith('sounds.step'))).toBe(false)
  })

  it('that is of a piece is told with what plays in it now in the place of what did', async () => {
    const own = filed('doors/Old door.wav', toneOf(0.5, 0.1))
    const library = libraryOf({ '/mine': [own] })
    const [was, is] = ['lib:aaaaaaaaaaaa', own.found.id]
    const get: typeof library.get = (id) => library.get(id === was ? is : id)
    const host = hostOf({ library: { ...library, get } })
    for (const [number, sound] of [is, was].entries()) {
      const document = { ...BAR, title: 'Harbour', parts: { knock: { sound } } }
      await host.works.keep({ ...workOf('Harbour', number + 1), document }, [toneOf(0.1, 0.1)])
    }
    const music = { first: { piece: 'harbour@1' }, second: { piece: 'harbour@2' } }
    const { issues } = await thingsOf({ format: 1, music }, host)
    expect(issues.map(issueLine)).toEqual([
      'music.first.piece: is harbour@1, and harbour@2 is newer: to hear that one, change this to "harbour@2"',
      `music.second.piece.parts.knock.sound: ${was} is ${is} "Old door" now, since its recordings or their notes have changed`,
    ])
  })

  it('that is of an older version is told of as that', async () => {
    const host = hostOf()
    for (const number of [1, 2, 3]) await host.works.keep(knocks(number), [toneOf(0.1, 0.1)])
    const sounds = { knock: { sound: 'knock@1' }, newest: { sound: 'knock@3' } }
    const { issues } = await thingsOf({ format: 1, sounds }, host)
    expect(issues.map(issueLine)).toEqual([
      'sounds.knock.sound: is knock@1, and knock@3 is newer: to hear that one, change this to "knock@3"',
    ])
  })

  /** A host on which two versions of a piece were made, the second of them quicker. */
  const withHarbour = async (): Promise<ToolHost> => {
    const host = hostOf()
    await host.works.keep(knocks(1), [toneOf(0.1, 0.1)])
    const sections = { a: { bars: 1, play: { knock: 'x...............', low: 'C2:4' } } }
    for (const [index, tempo] of [200, 240].entries()) {
      const document: JsonObject = {
        ...{ ...BAR, title: 'Harbour', tempo, sections },
        parts: { knock: 'knock@1', low: { sound: 'fm-bass', level: -3 } },
      }
      await host.works.keep({ ...workOf('Harbour', index + 1), document }, [toneOf(0.1, 0.1)])
    }
    return host
  }

  it('can have a change to its piece beside it, and the bank has that piece whole from then on', async () => {
    const host = await withHarbour()
    const change = {
      tempo: 120,
      form: 'a a',
      parts: { low: null },
      sections: { a: { play: { low: null } } },
    }
    const bank = {
      format: 1,
      music: {
        hall: { piece: { from: 'harbour@1', change } },
        // As a sound of a bank has it: what is different stands beside its name. It is put in
        // after the change, since what a bake says of such a piece is laid there.
        yard: {
          piece: { from: 'harbour', tempo: 120, form: 'a a', change: { form: 'a', tempo: 90 } },
        },
      },
      stings: { won: { piece: { from: 'harbour@2', change: { tempo: 120 } }, level: -3 } },
    } as unknown as GameBank
    const { things, issues } = await thingsOf(bank, host)
    const kept = pinned(bank, things) as unknown as GameBank
    const { music, stings } = kept
    const [hall, yard, won] = [music?.hall.piece, music?.yard.piece, stings?.won.piece]
    const whole = { tempo: 120, form: 'a a', parts: { knock: { sound: 'knock@1' } } }
    expect(hall).toMatchObject({
      ...whole,
      sections: { a: { play: { knock: 'x...............' } } },
    })
    expect(JSON.stringify(hall)).not.toMatch(/low|from|change/)
    const both = { ...whole, parts: { ...whole.parts, low: { sound: 'fm-bass', level: -3 } } }
    expect(yard).toMatchObject(both)
    expect(won).toMatchObject({ ...both, form: 'a' })
    // The next bake has it from there, and what it is made from is no longer asked for.
    const again = await thingsOf(kept, hostOf({ works: await knocksAlone() }))
    expect(stops(again.issues)).toBe(false)

    const said = issues.map(issueLine)
    const isWhole =
      'with this change. A rehearsal keeps all of it in the bank, so the next change there needs no "from"'
    expect(said).toContain(`music.hall.piece: is harbour@1 ${isWhole}`)
    expect(said).toContain(
      'music.hall.piece.from: is harbour@1, and harbour@2 is newer: to hear that one, change this to "harbour@2"',
    )
    expect(said).toContain(`music.yard.piece: is harbour@2 ${isWhole}`)
    expect(said).toContain(`stings.won.piece: is harbour@2 ${isWhole}`)
  })

  /** What was made on a host that has the knock, and no piece. */
  const knocksAlone = async (): Promise<ToolHost['works']> => {
    const { works } = hostOf()
    await works.keep(knocks(1), [toneOf(0.1, 0.1)])
    return works
  }

  it('that stands alone in a "from" is that piece as it is', async () => {
    const bank = {
      format: 1,
      music: { hall: { piece: { from: 'harbour@2' } } },
    } as unknown as GameBank
    const { things, issues } = await thingsOf(bank, await withHarbour())
    expect(issues.filter(({ path }) => path.startsWith('music.hall.piece'))).toEqual([])
    expect(pinned(bank, things).music).toEqual({ hall: { piece: 'harbour@2' } })
  })

  it.each<[string, JsonObject, RegExp]>([
    [
      'nobody made',
      { from: 'harbor@7', change: {} },
      /^music\.hall\.piece\.from: There is nothing named/,
    ],
    [
      'is of a sound',
      { from: 'knock@1', change: {} },
      /^music\.hall\.piece\.from: knock@1 is a sound/,
    ],
    [
      'is missing',
      { change: { tempo: 120 } },
      /^music\.hall\.piece\.from: is the name of the piece that is to be changed/,
    ],
    [
      'has a word beside it that is no change',
      { from: 'harbour', change: 'slower' },
      /^music\.hall\.piece\.change: names what is to be different in that piece/,
    ],
    [
      'has a change with a slip in it',
      { from: 'harbour', change: { parts: { low: { sound: 'no-such-bass' } } } },
      /^music\.hall\.piece\.parts\.low\.sound: /,
    ],
  ])('that %s is told at its place', async (_, piece, line) => {
    const bank = { format: 1, music: { hall: { piece } } } as unknown as GameBank
    const { issues } = await thingsOf(bank, await withHarbour())
    const wrong = issues.filter(({ kind }) => kind === 'wrong').map(issueLine)
    expect(wrong).toEqual([expect.stringMatching(line)])
  })
})

describe('what a thing is known by', () => {
  it('is the same for as long as it sounds the same, and no longer', async () => {
    const content = async (sound: JsonObject, over: JsonObject = {}): Promise<string> => {
      const its = await found({ sounds: { knock: { sound, ...over } } })
      return JSON.stringify(its['sounds.knock'].content)
    }
    const known = await content(KNOCK)
    expect(await content({ ...KNOCK, title: 'A knock', about: 'On wood' })).toBe(known)
    expect(await content(KNOCK, { level: -6, gap: 1, placed: true })).toBe(known)
    expect(await content({ ...KNOCK, seed: 2 })).not.toBe(known)
    expect(await content(KNOCK, { variations: 2 })).not.toBe(known)
  })

  it('is another for music whose parts are in other layers, or are turned otherwise by a dial', async () => {
    const piece = {
      ...{ feel: STRICT, tempo: 240, parts: { low: 'fm-bass', high: 'fm-glass' }, form: 'a' },
      sections: { a: { bars: 1, play: { low: 'C2:4', high: 'C5:4' } } },
    }
    const content = async (its: BankMusic): Promise<string> => {
      const music = { chase: { ...its, piece } }
      return JSON.stringify((await found({ dials: { danger: 0 }, music }))['music.chase'].content)
    }
    const layered = (part: string, danger: number): Promise<string> =>
      content({ layers: { more: { parts: [part], when: { danger } } } })
    const known = await layered('low', 0.5)
    // When a layer comes in is told to the game by the bank, and is in no file.
    expect(await layered('low', 0.8)).toBe(known)
    expect(await layered('high', 0.5)).not.toBe(known)

    const turned = (to: number): Promise<string> => {
      const turns = [{ dial: 'danger', param: 'feedback', from: 0, to }]
      return content({ live: true, parts: { low: { turns } } })
    }
    expect(await turned(0.2)).toBe(await turned(0.2))
    expect(await turned(0.4)).not.toBe(await turned(0.2))
  })

  it('is another for a line that was recorded anew under the same name', async () => {
    const files = { 'hello.wav': toneOf(0.5, 0.2) }
    const content = async (): Promise<string> => {
      const lines = { hello: { file: 'hello.wav' } }
      return JSON.stringify(
        (await found({ lines }, hostOf(withFiles(files))))['lines.hello'].content,
      )
    }
    const known = await content()
    expect(await content()).toBe(known)
    files['hello.wav'] = toneOf(0.5, 0.1)
    expect(await content()).not.toBe(known)
  })
})
