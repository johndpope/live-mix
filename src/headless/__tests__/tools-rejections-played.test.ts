// What was rejected and is played all the same, since whoever names a sound gets
// it: a part of a piece, a layer of a sound, a number of a trial, and all that
// they go through. It is told above everything else, with what to do about it.
// And what is known of one says so before it is played at all.

import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { noise } from '../../library/__tests__/fixtures/made-audio'
import { describeSoundsTool } from '../tools/describe-sounds'
import { findSoundsTool } from '../tools/find-sounds'
import { type ToolHost } from '../tools/host'
import { type ToolLibrary } from '../tools/library'
import { makeMusic } from '../tools/make-music'
import { makeReel } from '../tools/make-reel'
import { makeSound } from '../tools/make-sound'
import { measureAudio } from '../tools/measure-audio'
import { callTool, type HeadlessTool } from '../tools/tool'
import { trySounds } from '../tools/try-sounds'
import {
  answerOf,
  beep,
  instrumentIn,
  pieceOf,
  say,
  toldOfPiece,
  trialOf,
  tried,
} from './rejections-support'
import { readAssetsFromSource } from './support'
import { filed, hostOf, libraryOf, listed } from './tools-support'
import { workOf } from './works-cases'

vi.setConfig({ testTimeout: 60_000 })
beforeAll(readAssetsFromSource)

const SAMPLES = '/home/me/Samples'
const NOTES = { C3: 48, E3: 52, G3: 55, C4: 60, E4: 64, G4: 67 }
const KEYS = Object.entries(NOTES).map(([note, pitch]) =>
  filed(`Bright Keys/Bright Keys ${note}.wav`, beep(pitch)),
)
const KICK = filed('Dusty/Kick One.wav', beep(36))

let library: ToolLibrary
let host: ToolHost
/** The instrument of their own. */
let keys: string

beforeEach(async () => {
  library = libraryOf({ [SAMPLES]: [...KEYS, KICK] })
  host = hostOf({ library })
  keys = await instrumentIn(library, 'Bright Keys')
})

const ONE = 'They asked never to hear this again, and it is played all the same:'
const SEVERAL = 'They asked never to hear these again, and they are played all the same:'
const insteadOfOne = (handle: string): string =>
  `Take another in its place. Only if they say that it may come back does keep_verdict {"allow":["${handle}"]} offer it again.`
const insteadOf = (...handles: readonly string[]): string =>
  `Take others in their place. Only if they say that these may come back does keep_verdict ${JSON.stringify({ allow: handles })} offer them again.`

/** What stands in an answer between the heading and the line that says what to do. */
const toldIn = (text: string): string =>
  /(They asked never to hear .*? offer (?:it|them) again\.)\n/s.exec(text)?.[1] ?? 'nothing'

const HOT = { device: 'tape', preset: 'Hot glue' }

// --- A piece --------------------------------------------------------------------------------------------

describe('a piece', () => {
  it('is told of each part and of each effect that was rejected, at the place where it stands', async () => {
    await say(host, { reject: ['Bright Keys'], whole: 'folder', said: 'horrible' })
    await say(host, { reject: ['tape: Hot glue'], said: 'too hot' })
    await say(host, { reject: ['felt-piano'], said: 'no piano' })
    const piece = pieceOf(
      {
        low: { sound: 'sub-bass', effects: [HOT] },
        keys: { sound: keys, group: 'all' },
        piano: { sound: 'felt-piano', preset: 'Hall', group: 'all', send: { echo: -12 } },
      },
      { groups: { all: { effects: [HOT] } }, spaces: { echo: 'delay' } },
    )
    const hot = 'tape with the preset "Hot glue" was rejected ("too hot")'
    expect(toldIn(await toldOfPiece(host, piece)).split('\n')).toEqual([
      SEVERAL,
      `- parts.keys.sound: ${keys} "Bright Keys" was rejected with the folder "Bright Keys" ("horrible")`,
      '- parts.piano.sound: felt-piano with the preset "Hall" was rejected with felt-piano ("no piano")',
      `- parts.low.effects[0]: ${hot}`,
      `- groups.all.effects[0]: ${hot}`,
      insteadOf(keys, 'felt-piano: Hall', 'tape: Hot glue'),
    ])
  })

  it.each<readonly [where: string, over: JsonObject]>([
    ['mix.effects[0]', { mix: { effects: [HOT] } }],
    ['spaces.room', { spaces: { room: HOT } }],
    ['spaces.room.effects[0]', { spaces: { room: { device: 'hall-reverb', effects: [HOT] } } }],
  ])('is told of an effect in %s alone', async (where, over) => {
    const piece = pieceOf({ low: { sound: 'sub-bass', send: { room: -12 } } }, over)
    const spaces = 'spaces' in over ? over : { ...over, spaces: { room: 'hall-reverb' } }
    const whole = { ...piece, ...spaces }
    expect(toldIn(await toldOfPiece(host, whole))).toBe('nothing')
    await say(host, { reject: ['tape: Hot glue'], said: 'too hot' })
    expect(toldIn(await toldOfPiece(host, whole)).split('\n')).toEqual([
      ONE,
      `- ${where}: tape with the preset "Hot glue" was rejected ("too hot")`,
      insteadOfOne('tape: Hot glue'),
    ])
  })

  it('is told of an effect that is written as its name alone', async () => {
    await say(host, { reject: ['tape', 'delay'], said: 'too hot' })
    const piece = pieceOf(
      { low: { sound: 'sub-bass', effects: ['tape'], send: { echo: -12 } } },
      { spaces: { echo: 'delay' } },
    )
    expect(toldIn(await toldOfPiece(host, piece)).split('\n')).toEqual([
      SEVERAL,
      '- parts.low.effects[0]: tape was rejected ("too hot")',
      '- spaces.echo: delay was rejected ("too hot")',
      insteadOf('tape', 'delay'),
    ])
  })

  it('is told of six places, and how many more there are', async () => {
    await say(host, { reject: ['felt-piano'], said: 'no piano' })
    const parts = Object.fromEntries(
      ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((name) => [name, { sound: 'felt-piano' }]),
    )
    const lines = toldIn(await toldOfPiece(host, pieceOf(parts))).split('\n')
    expect(lines).toHaveLength(9)
    expect(lines[0]).toBe(ONE)
    expect(lines[6]).toBe('- parts.f.sound: felt-piano was rejected ("no piano")')
    expect(lines.slice(7)).toEqual(['- and 2 more', insteadOfOne('felt-piano')])
  })

  it('is told what is wrong with it all the same, where a part of it has no sound', async () => {
    await say(host, { reject: ['felt-piano'], said: 'no piano' })
    const piece = pieceOf({ keys: {}, low: { sound: 'felt-piano' } })
    const { text, failed } = await callTool(makeMusic, { piece }, host)
    expect(failed).toBe(true)
    expect(text).toContain('- parts.keys: names no sound')
    expect(toldIn(text)).toContain('- parts.low.sound: felt-piano was rejected ("no piano")')
  })

  it('is not told that something is played which is not where it was', async () => {
    const gone = listed('Old/Bell.wav', { number: 1, seconds: 1 })
    host = hostOf({ library: libraryOf({ [SAMPLES]: [gone] }) })
    await say(host, { reject: [gone.found.id, 'felt-piano'], said: 'no' })
    const piece = pieceOf({ high: { sound: gone.found.id }, low: { sound: 'felt-piano' } })
    const { text, failed } = await callTool(makeMusic, { piece }, host)
    expect(failed).toBe(true)
    expect(text).toContain('- parts.high.sound: "Bell" is not where it was')
    expect(toldIn(text).split('\n')).toEqual([
      ONE,
      '- parts.low.sound: felt-piano was rejected ("no")',
      insteadOfOne('felt-piano'),
    ])
  })

  it.each(['door-close', 'door close', 'Door-Close', 'Door closes'])(
    'plays a sound effect that is named as %s, and tells of it, as a trial does',
    async (name) => {
      await say(host, { reject: ['door-close'], said: 'too woody' })
      const told = 'door-close "Door closes" was rejected ("too woody")'
      const text = await toldOfPiece(host, pieceOf({ hit: { sound: name } }))
      expect(text).toContain('\nhit | door-close |')
      expect(toldIn(text).split('\n')).toEqual([
        ONE,
        `- parts.hit.sound: ${told}`,
        insteadOfOne('door-close'),
      ])
      expect(text).not.toContain('would be')
      const { heard, text: trial } = await tried(host, [name], 'snare')
      expect(heard).toEqual(['door-close'])
      expect(toldIn(trial)).toContain(`- number 1: ${told}`)
    },
  )
})

describe('a part that names a preset with its instrument', () => {
  // As words the second is nearer to another preset, and nothing is near to the third.
  it.each([
    ['felt-piano', 'Bare'],
    ['string-bass', 'Let it ring'],
    ['flute', 'Hollow pipes pad'],
  ])('plays it as an answer writes it too, and tells of it: %s, %s', async (device, preset) => {
    const written = `${device}: ${preset}`
    const called = `${device} with the preset "${preset}"`
    await say(host, { reject: [written], said: 'no' })
    for (const sound of [written, called]) {
      const text = await toldOfPiece(host, pieceOf({ low: 'sub-bass', keys: { sound } }))
      expect(text).toContain(`\nkeys | ${written} |`)
      expect(toldIn(text).split('\n')).toEqual([
        ONE,
        `- parts.keys.sound: ${called} was rejected ("no")`,
        insteadOfOne(written),
      ])
      expect(text).not.toContain('filled in or mended')
    }
  })

  it('tells nothing of a sound of their own that is called so and is played', async () => {
    const own = filed('Keys/Organ Accordion.wav', beep(60))
    host = hostOf({ library: libraryOf({ [SAMPLES]: [own] }) })
    await say(host, { reject: ['organ: Accordion'], said: 'no' })
    const text = await toldOfPiece(host, pieceOf({ keys: { sound: 'organ: Accordion' } }))
    expect(text).toContain(`\nkeys | ${own.found.id} |`)
    expect(toldIn(text)).toBe('nothing')
  })
})

describe('a preset whose name is written as the id of a sound of its own as well', () => {
  // The bank has "aurora-wide-strings", which is that preset with effects behind it, and a piece plays that one.
  const WIDE = 'aurora: Wide strings'
  const playing = (part: JsonValue): JsonObject => pieceOf({ low: 'sub-bass', keys: part })
  const TOLD = [
    ONE,
    '- parts.keys.sound: aurora-wide-strings begins from aurora with the preset "Wide strings", which was rejected ("it makes me seasick")',
    insteadOfOne(WIDE),
  ]

  it.each<JsonValue>([WIDE, 'Aurora: wide strings', { sound: WIDE }])(
    'is told of in a piece that names it, and plays that sound: %j',
    async (part) => {
      const plays = '\nkeys | aurora-wide-strings |'
      const before = await toldOfPiece(host, playing(part))
      expect(before).toContain(plays)
      expect(toldIn(before)).toBe('nothing')
      await say(host, { reject: [WIDE], said: 'it makes me seasick' })
      const after = await toldOfPiece(host, playing(part))
      expect(after).toContain(plays)
      expect(toldIn(after).split('\n')).toEqual(TOLD)
    },
  )

  it('is told of once the piece is made, where that is sent again, and in a change to it', async () => {
    await say(host, { reject: [WIDE], said: 'it makes me seasick' })
    const piece = playing({ sound: WIDE })
    for (const args of [{ piece }, { piece }]) {
      expect(toldIn(await answerOf(makeMusic, args, host)).split('\n')).toEqual(TOLD)
    }
    const change = { parts: { low: { sound: WIDE } } }
    const told = toldIn(await answerOf(makeMusic, { from: 'one-bar@1', change, check: true }, host))
    expect(told.split('\n')).toEqual([ONE, TOLD[1].replace('keys', 'low'), TOLD[2]])
  })

  it('is told of where that sound is one of a pack', async () => {
    await say(host, { reject: ['clarinet: From nothing'], said: 'too breathy' })
    const text = await toldOfPiece(host, playing({ sound: 'clarinet: From nothing' }))
    expect(text).toContain('\nkeys | six-squared-clarinet-')
    expect(toldIn(text).split('\n')).toEqual([
      ONE,
      '- parts.keys.sound: six-squared-clarinet-from-nothing begins from clarinet with the preset "From nothing", which was rejected ("too breathy")',
      insteadOfOne('clarinet: From nothing'),
    ])
  })

  it('is not what is meant by the id of that sound', async () => {
    await say(host, { reject: [WIDE] })
    expect(toldIn(await toldOfPiece(host, playing('aurora-wide-strings')))).toBe('nothing')
  })

  it('is told of as what plays where it stands in a field of its own', async () => {
    await say(host, { reject: [WIDE], said: 'it makes me seasick' })
    const text = await toldOfPiece(host, playing({ sound: 'aurora', preset: 'Wide strings' }))
    expect(toldIn(text).split('\n')).toEqual([
      ONE,
      '- parts.keys.sound: aurora with the preset "Wide strings" was rejected ("it makes me seasick")',
      insteadOfOne(WIDE),
    ])
  })
})

// --- A trial -------------------------------------------------------------------------------------------------

describe('a trial', () => {
  it('is told of what was rejected by its number, before all that was measured', async () => {
    await say(host, { reject: ['felt-piano: Hall'], said: 'too far away' })
    await say(host, { reject: ['Bright Keys'], whole: 'folder', said: 'horrible' })
    const { text } = await tried(host, ['celesta', keys, 'felt-piano: Hall'])
    expect(toldIn(text).split('\n')).toEqual([
      SEVERAL,
      `- number 2: ${keys} "Bright Keys" was rejected with the folder "Bright Keys" ("horrible")`,
      '- number 3: felt-piano with the preset "Hall" was rejected ("too far away")',
      insteadOf(keys, 'felt-piano: Hall'),
    ])
    expect(text.indexOf(SEVERAL)).toBeLessThan(text.indexOf('LUFS'))
    // Each is heard as it was asked for, and its own line says no more of it.
    const lines = text.split('\n').filter((line) => /^[123]\. /.test(line))
    expect(lines).toHaveLength(3)
    expect(lines.join('\n')).not.toContain('rejected')
  })

  it('is told of a sound that an effect shares its id with, and so is a piece', async () => {
    const sound = 'overtone-singer'
    await say(host, { reject: [sound], said: 'it whistles' })
    const told = `${sound} was rejected ("it whistles")`
    const { text } = await tried(host, [sound])
    expect(toldIn(text).split('\n')).toEqual([ONE, `- number 1: ${told}`, insteadOfOne(sound)])
    const piece = await toldOfPiece(host, pieceOf({ low: { sound } }))
    expect(toldIn(piece).split('\n')).toEqual([
      ONE,
      `- parts.low.sound: ${told}`,
      insteadOfOne(sound),
    ])
  })
})

// --- A reel --------------------------------------------------------------------------------------------------

describe('a reel', () => {
  const RATE = 24_000
  /** Fourteen seconds that are the same all along, and silent for five of them where there is to be something to ask. */
  const rainOf = (isBroken: boolean): PlanarAudio => {
    const channel = noise(14, 0.1, 1, RATE)
    if (isBroken) channel.fill(0, 5 * RATE, 10 * RATE)
    return { channels: [channel], sampleRate: RATE }
  }
  const BROKEN = filed('Rain/Broken rain.wav', rainOf(true))
  const EVEN = filed('Rain/Even rain.wav', rainOf(false))
  const reelOf = async (of: string): Promise<string> =>
    (await callTool(makeReel, { of, blind: false }, host)).text

  beforeEach(() => {
    host = hostOf({ library: libraryOf({ [SAMPLES]: [BROKEN, EVEN, KICK] }) })
  })

  it.each<readonly [how: string, its: typeof KICK, called: string, then: RegExp]>([
    ['is made', BROKEN, 'Broken rain', /^reel-of-broken-rain@\d is made: /],
    ['asks nothing, and sends them to hear all of it', EVEN, 'Even rain', /Let the person hear/],
    ['is none, of what is over soon', KICK, 'Kick One', / is over in .*Let the person hear/],
  ])('is told of what it is cut out of before all else, where it %s', async (...each) => {
    const [, { found }, called, then] = each
    const { id } = found
    const before = await reelOf(id)
    expect(before.split('\n')[0]).toMatch(then)
    expect(toldIn(before)).toBe('nothing')
    await say(host, { reject: [id], said: 'horrible' })
    const after = await reelOf(id)
    const [heading, line, next, gap, first] = after.split('\n')
    expect([heading, line, next, gap]).toEqual([
      ...[ONE, `- of: ${id} "${called}" was rejected ("horrible")`, insteadOfOne(id)],
      '',
    ])
    expect(first).toMatch(then)
  })

  it('is told of what plays in something that was made here, as whoever makes that is', async () => {
    await answerOf(makeMusic, { piece: pieceOf({ low: 'sub-bass', keys: 'felt-piano' }) }, host)
    await answerOf(makeSound, { sound: { title: 'Gate', from: 'door-close' } }, host)
    expect(toldIn(await reelOf('one-bar@1'))).toBe('nothing')
    await say(host, { reject: ['felt-piano', KICK.found.id], said: 'no more' })
    expect(toldIn(await reelOf('one-bar@1')).split('\n')).toEqual([
      ONE,
      '- parts.keys.sound: felt-piano was rejected ("no more")',
      insteadOfOne('felt-piano'),
    ])
    expect(toldIn(await reelOf('gate@1'))).toBe('nothing')
    await say(host, { reject: ['gate@1'], said: 'no more' })
    expect(toldIn(await reelOf('gate@1')).split('\n')).toEqual([
      ONE,
      '- of: gate@1 was rejected ("no more")',
      insteadOfOne('gate@1'),
    ])
  })
})

describe('a preset that an instrument has not', () => {
  it('is near to those that were not rejected', async () => {
    const near = async (): Promise<string> =>
      (await callTool(trySounds, { sounds: ['felt-piano: Intimat'] }, host)).text
    expect(await near()).toContain('felt-piano has no preset "Intimat". Nearest: Intimate')
    await say(host, { reject: ['felt-piano: Intimate'] })
    expect(await near()).toContain('felt-piano has no preset "Intimat".')
    expect(await near()).not.toContain('Intimate')
  })
})

describe('a name with a letter wrong', () => {
  type Call = readonly [HeadlessTool, JsonObject]
  const playing = (part: JsonObject): Call => [makeMusic, { piece: pieceOf({ keys: part }) }]
  const through = (effect: JsonValue): Call => playing({ sound: 'organ', effects: [effect] })
  const INTIMATE = playing({ sound: 'felt-piano', preset: 'Intimat' })
  const HOT_GLUE = 'tape: Hot glue'
  const washed = (effects: JsonValue): Call => [makeSound, { from: 'owl', change: { effects } }]
  // A layer is called what whoever writes it likes, with a point in it too.
  const layered = (its: JsonObject): Call => [
    makeSound,
    { sound: { title: 'Hit', layers: { 'hit.low': { kind: 'played', notes: 'C4:1', ...its } } } },
  ]
  // Each of these is what something else is called too: a sound of the bank, and a recipe.
  const WIDE = playing({ sound: 'aurora', preset: 'Wide stringz' })
  const STUMBLE = 'glitch: Gentle stumble'
  const SENT = {
    'asked about': (name) => [describeSoundsTool, { sounds: [name] }],
    'made anew': (name) => [makeSound, { from: name }],
    'begun from': (name) => [makeSound, { sound: { title: 'Night', from: name } }],
    measured: (name) => [measureAudio, { of: name }],
    'cut into a reel': (name) => [makeReel, { of: name }],
    tried: (name) => [trySounds, { sounds: [name] }],
    'played in a piece': (name) => playing({ sound: name }),
  } satisfies Record<string, (name: string) => Call>

  /** What an answer tells as near, before something is rejected and after it. */
  async function nearTo([tool, args]: Call, rejected: string): Promise<readonly string[][]> {
    const near = async (): Promise<string[]> => {
      const { text } = await callTool(tool, args, host)
      return /Nearest: (.*?)\.(?: find_sounds .*)?$/m.exec(text)?.[1].split(', ') ?? []
    }
    const before = await near()
    await say(host, { reject: [rejected] })
    return [before, await near()]
  }

  it.each<readonly [asked: string, how: keyof typeof SENT, near: string, rejected: string]>([
    ['felt-pianoo', 'asked about', 'felt-piano', 'felt-piano'],
    ['drum-kit: Felt kitt', 'asked about', 'drum-kit: Felt kit', 'drum-kit: Felt kit'],
    ['owll', 'asked about', 'owl', 'owl'],
    ['lattch', 'asked about', 'latch', 'latch@1'],
    ['latch@7', 'asked about', 'latch@1', 'latch@1'],
    ['owll', 'made anew', 'owl', 'owl'],
    ['lattch', 'made anew', 'latch', 'latch@1'],
    ['latch@7', 'made anew', 'latch@1', 'latch@1'],
    ['owll', 'begun from', 'owl', 'owl'],
    // An effect is called so too.
    ['swel', 'begun from', 'swell', 'swell'],
    ['lattch', 'measured', 'latch', 'latch@1'],
    ['latch@7', 'measured', 'latch@1', 'latch@1'],
    ['kick onee', 'measured', `${KICK.found.id} ("Kick One")`, KICK.found.id],
    ['lattch', 'cut into a reel', 'latch', 'latch@1'],
    ['latch@7', 'cut into a reel', 'latch@1', 'latch@1'],
    ['kick onee', 'cut into a reel', `${KICK.found.id} ("Kick One")`, KICK.found.id],
    ['latch@7', 'tried', 'latch@1', 'latch@1'],
    ['latch@7', 'played in a piece', 'latch@1', 'latch@1'],
  ])('is near to nothing that was rejected: %s, where it is %s', async (asked, how, near, no) => {
    await host.works.keep(workOf('Latch', 1, 'sound'), [beep(60)])
    const [before, after] = await nearTo(SENT[how](asked), no)
    expect(before).toContain(near)
    expect(after).not.toContain(near)
  })

  it.each<readonly [what: string, call: Call, near: string, rejected: string]>([
    ['the preset of a part', INTIMATE, 'Intimate', 'felt-piano: Intimate'],
    ['an effect', through('tapee'), 'tape', 'tape'],
    ['the device of an effect', through({ device: 'tapee' }), 'tape', 'tape'],
    ['the preset of one', through({ device: 'Tape', preset: 'Hot gluee' }), 'Hot glue', HOT_GLUE],
    ['an effect of a sound', washed(['tapee']), 'tape', 'tape'],
    ['one that stands in no list', washed('tapee'), 'tape', 'tape'],
    [
      'the preset of one that stands in none',
      washed({ device: 'tape', preset: 'Hot gluee' }),
      ...(['Hot glue', HOT_GLUE] as const),
    ],
    ['what a layer plays', layered({ sound: 'felt-pianoo' }), 'felt-piano', 'felt-piano'],
    [
      'the preset of a layer',
      layered({ sound: 'felt-piano', preset: 'Intimat' }),
      ...(['Intimate', 'felt-piano: Intimate'] as const),
    ],
    ['a preset like the name of a sound', WIDE, 'Wide strings', 'aurora: Wide strings'],
    ['an effect like a recipe', through('glitc'), 'glitch', STUMBLE],
  ])('is near to nothing that was rejected where it is %s', async (_, call, near, rejected) => {
    const [before, after] = await nearTo(call, rejected)
    expect(before).toContain(near)
    expect(after).not.toContain(near)
  })

  it.each<readonly [asked: string, how: 'made anew' | 'measured', near: string]>([
    ['owll', 'made anew', 'owl'],
    ['lattch', 'made anew', 'latch'],
    ['lattch', 'measured', 'latch'],
    ['kick onee', 'measured', `${KICK.found.id} ("Kick One")`],
  ])('is told of where nobody can read what was rejected: %s, where it is %s', async (...each) => {
    const [asked, how, near] = each
    await host.works.keep(workOf('Latch', 1, 'sound'), [beep(60)])
    const [tool, args] = SENT[how](asked)
    const { text } = await callTool(tool, args, host)
    expect(text).toContain(near)
    const all = (): Promise<never> => Promise.reject(new Error('The folder is closed.'))
    const records = host.records && { ...host.records, all }
    expect((await callTool(tool, args, { ...host, records })).text).toBe(text)
  })

  it('is near to a part that is called like something that was rejected', async () => {
    const sections = { A: { bars: 1, play: { harpp: 'C4:4' } } }
    const piece = pieceOf({ harp: { sound: 'organ' } }, { sections })
    const [before, after] = await nearTo([makeMusic, { piece }], 'harp')
    expect(before).toEqual(['harp'])
    expect(after).toEqual(['harp'])
  })

  it('is near to another that is called so', async () => {
    const [one, other] = ['acoustic-guitar: Dark wood', 'magnet-piano: Dark wood']
    const [before, after] = await nearTo(SENT['asked about']('dark woodd'), one)
    expect(before).toContain(one)
    expect(before).not.toContain(other)
    expect(after).toContain(other)
  })
})

// --- A sound effect --------------------------------------------------------------------------------------------

const made = async (args: JsonObject): Promise<string> =>
  (await callTool(makeSound, args, host)).text

describe('a sound that is made of others', () => {
  const soundOf = (sound: string, over: JsonObject = {}): JsonObject => ({
    sound: { title: 'Hit', layers: { hit: { kind: 'recorded', sound, ...over } } },
    check: true,
  })
  it.each<readonly [asked: string, called: string, handle: string]>([
    ['Kick One', `${KICK.found.id} "Kick One"`, KICK.found.id],
    ['door-close', 'door-close "Door closes"', 'door-close'],
    ['Door closes', 'door-close "Door closes"', 'door-close'],
    ['gate@1', 'gate@1', 'gate@1'],
  ])('is told of a layer that plays %s', async (asked, called, handle) => {
    await host.works.keep(workOf('Gate', 1, 'sound'), [beep(60)])
    expect(toldIn(await made(soundOf(asked)))).toBe('nothing')
    await say(host, { reject: [handle], said: 'boomy' })
    expect(toldIn(await made(soundOf(asked))).split('\n')).toEqual([
      ONE,
      `- layers.hit.sound: ${called} was rejected ("boomy")`,
      insteadOfOne(handle),
    ])
  })

  it('is told of its effects, and of those of a layer', async () => {
    await say(host, { reject: ['tape: Hot glue'], said: 'too hot' })
    const { sound } = soundOf('Kick One', { effects: [HOT] })
    const text = await made({ sound: { ...(sound as JsonObject), effects: [HOT] }, check: true })
    const hot = 'tape with the preset "Hot glue" was rejected ("too hot")'
    expect(toldIn(text).split('\n')).toEqual([
      ONE,
      `- layers.hit.effects[0]: ${hot}`,
      `- effects[0]: ${hot}`,
      insteadOfOne('tape: Hot glue'),
    ])
  })

  it.each<readonly [how: string, args: JsonObject]>([
    ['by its id', { from: 'door-close' }],
    ['by its id, with a change', { from: 'door-close', change: { title: 'Heavy door' } }],
    ['in a whole one', { sound: { title: 'Heavy door', from: 'door-close' } }],
  ])('is told of the recipe that it begins from: %s', async (_, args) => {
    expect(toldIn(await made({ ...args, check: true }))).toBe('nothing')
    await say(host, { reject: ['door-close'], said: 'too woody' })
    const told = [
      ONE,
      '- from: door-close "Door closes" was rejected ("too woody")',
      insteadOfOne('door-close'),
    ]
    expect(toldIn(await made({ ...args, check: true })).split('\n')).toEqual(told)
    expect(toldIn(await made(args)).split('\n')).toEqual(told)
  })

  it('is offered no recording of an instrument that was rejected', async () => {
    const refused = `- layers.hit.sound: "Bright Keys" is an instrument, and a layer of the kind "recorded" plays a recording`
    expect(await made(soundOf('Bright Keys'))).toContain(
      `${refused}, such as ${KEYS[0].found.id} ("Bright Keys C3"), which is one of this instrument`,
    )
    await say(host, { reject: ['Bright Keys C3'] })
    expect(await made(soundOf('Bright Keys'))).toContain(
      `${refused}, such as ${KEYS[1].found.id} (`,
    )
    await say(host, { reject: ['Bright Keys'] })
    const none = await made(soundOf('Bright Keys'))
    expect(none).toContain(`${refused}. A part of a piece plays the instrument itself`)
    // Nothing is made of it, so nothing is played.
    expect(toldIn(none)).toBe('nothing')
  })
})

describe('what a sound begins from', () => {
  const GATE = {
    title: 'Gate',
    layers: { latch: { kind: 'struck', material: 'metal', size: 0.3 } },
  }
  const change = { title: 'Low gate' }
  const more = (layer: JsonValue): JsonObject => ({ layers: { more: layer } })
  const DOOR = 'door-close "Door closes"'

  const reject = (...names: readonly string[]): Promise<string> =>
    say(host, { reject: names, said: 'no more' })
  const toldOf = (called: string, handle = called, at = 'from'): string =>
    [ONE, `- ${at}: ${called} was rejected ("no more")`, insteadOfOne(handle)].join('\n')
  /** What each of some calls is told of what was rejected, one call after another. */
  async function toldEach(...calls: readonly JsonObject[]): Promise<readonly string[]> {
    const told: string[] = []
    for (const args of calls) told.push(toldIn(await made(args)))
    return told
  }

  it.each<readonly [how: string, args: JsonObject]>([
    ['alone', { from: 'gate@1' }],
    ['by its title', { from: 'Gate' }],
    ['with a change', { from: 'gate@1', change }],
    ['with one that is only checked', { from: 'gate', change, check: true }],
  ])('is told each time where it was made here and rejected: %s', async (_, args) => {
    await made({ sound: GATE })
    expect(await toldEach(args)).toEqual(['nothing'])
    await reject('gate@1')
    expect(await toldEach(args, args)).toEqual([toldOf('gate@1'), toldOf('gate@1')])
  })

  it('is told of the recipe that it is, also once that goes by a name of its own', async () => {
    await reject('door-close')
    const calls: readonly JsonObject[] = [
      ...[{ from: 'door-close' }, { from: 'door-close' }, { from: 'Door closes' }],
      ...[{ from: 'door-closes@1' }, { from: 'door-closes@1', change }],
    ]
    expect(await toldEach(...calls)).toEqual(calls.map(() => toldOf(DOOR, 'door-close')))
  })

  it('is told of both where a recipe and what was made of it have one name', async () => {
    await made({ from: 'owl' })
    await reject('owl')
    const calls: readonly JsonObject[] = [
      ...[{ from: 'owl' }, { from: 'owl@1' }],
      ...[
        { from: 'owl', change },
        { from: 'owl', change },
      ],
    ]
    const both = [
      SEVERAL,
      ...['owl@1', 'owl'].map((name) => `- from: ${name} was rejected ("no more")`),
      insteadOf('owl@1', 'owl'),
    ].join('\n')
    expect(await toldEach(...calls)).toEqual(calls.map(() => both))
  })

  it('is another sound once it was changed, which is offered and told nothing of', async () => {
    await made({ from: 'owl' })
    await reject('owl')
    // One of them takes over the name.
    await toldEach({ from: 'owl', change }, { from: 'owl', change: { seconds: 1 } })
    expect(await toldEach({ from: 'low-gate' }, { from: 'owl' })).toEqual(['nothing', 'nothing'])
    const offered = await answerOf(findSoundsTool, { text: 'low gate', from: 'made' }, host)
    expect(offered).toContain('low-gate@1')
  })

  it.each<readonly [what: string, first: JsonObject, called: string, handle: string]>([
    ['a recipe', { from: 'door-close', change }, DOOR, 'door-close'],
    ['one in a whole sound', { sound: { ...change, from: 'door-close' } }, DOOR, 'door-close'],
    [
      'one in a whole sound that is set beside another',
      { from: 'gate@1', sound: { ...change, from: 'door-close' } },
      DOOR,
      'door-close',
    ],
    ['what was made here', { from: 'gate@1', change }, 'gate@1', 'gate@1'],
    ['what was made of a recipe', { from: 'door-closes@1', change }, DOOR, 'door-close'],
  ])('is told of until all that is wrong is right: %s', async (_, first, called, handle) => {
    await toldEach({ sound: GATE }, { from: 'door-close' })
    await reject(handle)
    const wrong = Object.entries(first).map(([field, its]) => [
      field,
      typeof its === 'string' ? its : { ...(its as JsonObject), ...more({ kind: 'sung' }) },
    ])
    expect(
      await toldEach(
        Object.fromEntries(wrong) as JsonObject,
        { from: 'low-gate@draft', change: more({ kind: 'hummed' }) },
        { from: 'low-gate@draft', change: more(null) },
      ),
    ).toEqual([1, 2, 3].map(() => toldOf(called, handle)))
    expect(await host.works.open('low-gate@1')).toHaveProperty('work')
  })

  it('is nothing that was named for a recipe by mistake, once one is named', async () => {
    await made({ sound: GATE })
    await reject('gate@1')
    const calls: readonly JsonObject[] = [
      { sound: { ...change, from: 'gate@1' } },
      { from: 'low-gate@draft', change: { from: 'door-close' } },
    ]
    expect(await toldEach(...calls)).toEqual(['nothing', 'nothing'])
    expect(await host.works.open('low-gate@1')).toHaveProperty('work')
  })

  it('is the recipe that is named in the place of a name there is none under', async () => {
    await reject('door-close')
    const calls: readonly JsonObject[] = [
      { sound: { ...change, from: 'dor-close', ...more({ kind: 'sung' }) } },
      { from: 'low-gate@draft', change: { from: 'door-close' } },
      { from: 'low-gate@draft', change: more(null) },
    ]
    const told = toldOf(DOOR, 'door-close')
    expect(await toldEach(...calls)).toEqual(['nothing', told, told])
  })

  it('is that recipe still where something else was made under its name since', async () => {
    await reject('owl')
    await toldEach(
      { from: 'owl', change: more({ kind: 'sung' }) },
      { from: 'owl', change: { seconds: 1 } },
    )
    expect(
      await toldEach(
        { from: 'owl@draft', change: more({ kind: 'hummed' }) },
        { from: 'owl@draft', change: more(null) },
      ),
    ).toEqual([toldOf('owl'), toldOf('owl')])
  })

  it('is one variation where that is named, and nothing is told of the others', async () => {
    await made({ sound: { ...GATE, variations: 2 } })
    await reject('gate@1-2')
    expect(await toldEach({ from: 'gate@1-2' }, { from: 'gate@1-1' }, { from: 'gate@1' })).toEqual([
      toldOf('gate@1-2'),
      ...['nothing', 'nothing'],
    ])
  })

  it('is told of where what comes of it is there and was rejected', async () => {
    await toldEach({ from: 'door-close' }, { sound: GATE })
    await reject('door-closes@1', 'gate@1')
    expect(await toldEach({ from: 'door-close' }, { sound: GATE })).toEqual([
      toldOf('door-closes@1'),
      toldOf('gate@1', 'gate@1', 'sound'),
    ])
    // Once, though it is what was named and what comes of it.
    expect(await toldEach({ from: 'gate@1', sound: { title: 'Gate' } })).toEqual([toldOf('gate@1')])
    // One that is all new begins from nothing, whatever it is set beside.
    const sound = { ...GATE, ...change }
    expect(await toldEach({ from: 'gate@1', sound })).toEqual(['nothing'])
  })

  const latch = { kind: 'struck', material: 'wood' }
  const right = { ...change, layers: { latch } }
  const wrong = { ...change, layers: { latch, more: { kind: 'sung' } } }
  it.each<readonly [how: string, first: readonly JsonObject[], its: JsonObject]>([
    ['beside one', [], { from: 'low-gate@1', sound: wrong }],
    ['beside one, and only checked', [], { from: 'low-gate@1', sound: right, check: true }],
    ['under the title of one', [], { sound: wrong }],
    [
      'in the place of a change to one',
      [{ from: 'low-gate@1', change: more({ kind: 'sung' }) }],
      { from: 'low-gate@draft', sound: wrong },
    ],
  ])('is nothing where it is all new, also once that is a draft: %s', async (_, first, its) => {
    await made({ sound: { ...GATE, ...change } })
    await reject('low-gate@1')
    for (const args of first) await made(args)
    expect(
      await toldEach(
        its,
        { from: 'low-gate@draft', change: more({ kind: 'hummed' }) },
        { from: 'low-gate@draft', change: more(null) },
      ),
    ).toEqual(['nothing', 'nothing', 'nothing'])
    expect(await host.works.open('low-gate@2')).toHaveProperty('work')
  })

  it('is told of before what plays in it', async () => {
    await reject('door-close', 'tape: Hot glue')
    const text = toldIn(await made({ from: 'door-close', change: { effects: [HOT] } }))
    expect(text.split('\n').slice(0, 3)).toEqual([
      SEVERAL,
      `- from: ${DOOR} was rejected ("no more")`,
      '- effects[0]: tape with the preset "Hot glue" was rejected ("no more")',
    ])
  })

  it('is told of where that is a piece as well', async () => {
    const piece = pieceOf({ low: 'sub-bass' })
    await answerOf(makeMusic, { piece }, host)
    await reject('one-bar@1')
    const calls: readonly JsonObject[] = [
      { from: 'one-bar' },
      { from: 'one-bar@1', change: { tempo: 200 } },
    ]
    for (const args of calls) {
      expect(toldIn(await answerOf(makeMusic, args, host))).toBe(toldOf('one-bar@1'))
    }
  })

  it('is nothing where a piece is all new, also once that is a draft', async () => {
    const piece = pieceOf({ low: 'sub-bass' })
    await answerOf(makeMusic, { piece }, host)
    await reject('one-bar@1')
    const calls: readonly JsonObject[] = [
      { from: 'one-bar@1', piece: { ...piece, tempo: 'fast' } },
      { from: 'one-bar@draft', change: { tempo: 200 } },
    ]
    const told: string[] = []
    for (const args of calls) told.push(toldIn((await callTool(makeMusic, args, host)).text))
    expect(told).toEqual(['nothing', 'nothing'])
    expect(await host.works.open('one-bar@2')).toHaveProperty('work')
  })
})

// --- What is known of one -----------------------------------------------------------------------------------------

describe('all that is known of a sound', () => {
  /** What is told of each that is asked about, by its first words, where it was rejected. */
  async function known(...sounds: readonly string[]): Promise<readonly (string | undefined)[]> {
    const text = await answerOf(describeSoundsTool, { sounds: [...sounds] }, host)
    return text
      .split(/\n\n(?=\S)/)
      .map((each) => each.split('\n').find((line) => /^- .*reject/.test(line)))
      .slice(0, sounds.length)
  }
  const NEVER = '- they asked never to hear it again: it was rejected'
  const again = (handle: string): string =>
    `Only if they say that it may come back does keep_verdict {"allow":["${handle}"]} offer it again.`

  it('begins with why it was rejected, when, and what it was heard in', async () => {
    const of = trialOf([
      [KICK.found.id, 'Kick One'],
      ['felt-piano', 'Felt Piano: Hall', 'Hall'],
      ['footstep-gravel', 'Step on gravel'],
    ])
    await host.works.keep(workOf('Gate', 1, 'sound'), [beep(60)])
    const all = [KICK.found.id, 'felt-piano: Hall', 'footstep-gravel', 'gate@1', 'tape: Hot glue']
    expect(await known(...all)).toEqual(all.map(() => undefined))

    await say(host, { of, reject: ['1', '2', '3'], said: 'boomy' })
    await say(host, { reject: ['gate@1', 'tape: Hot glue'] })
    const heard = '("boomy"), heard in trial-of-keys@1, on 2031-04-05.'
    expect(await known(...all)).toEqual([
      `${NEVER} ${heard} ${again(KICK.found.id)}`,
      `${NEVER} ${heard} ${again('felt-piano: Hall')}`,
      `${NEVER} ${heard} ${again('footstep-gravel')}`,
      `${NEVER} (no reason was given), on 2031-04-05. ${again('gate@1')}`,
      `${NEVER} (no reason was given), on 2031-04-05. ${again('tape: Hot glue')}`,
    ])
    const text = await answerOf(describeSoundsTool, { sounds: [KICK.found.id] }, host)
    expect(text.split('\n')[1]).toContain(NEVER)
  })

  it('tells of something wider that was rejected, and of each that was', async () => {
    await say(host, { reject: ['Bright Keys C4'], said: 'it clicks' })
    await say(host, { reject: ['Bright Keys'], whole: 'folder', said: 'horrible' })
    const id = KEYS[3].found.id
    expect(await known(id, keys)).toEqual([
      `${NEVER} ("it clicks"), on 2031-04-05, and with the folder "Bright Keys" ("horrible"), on 2031-04-05. ${again(id)}`,
      `${NEVER} with the folder "Bright Keys" ("horrible"), on 2031-04-05. ${again(keys)}`,
    ])
    // What else of the folder is offered is said of that, and not of each that lies in it.
    await say(host, { allow: [KEYS[0].found.id] })
    expect(await known(keys)).toEqual([
      `${NEVER} with the folder "Bright Keys" ("horrible"), on 2031-04-05. ${again(keys)}`,
    ])
    // And of one that is offered all the same no more than what in it is not.
    await say(host, { allow: [keys] })
    expect(await known(keys)).toEqual([`- rejected of it: ${id} "Bright Keys C4" ("it clicks")`])
    await say(host, { allow: [id] })
    expect(await known(keys)).toEqual([undefined])
  })

  it('is said of what else has its name, at the end of the line of that', async () => {
    const own = filed('Doors/Door closes.wav', beep(62))
    host = hostOf({ library: libraryOf({ [SAMPLES]: [own] }) })
    await say(host, { reject: ['door-close'], said: 'too woody' })
    const text = await answerOf(describeSoundsTool, { sounds: ['Door closes'] }, host)
    const line = text.split('\n').find((each) => each.startsWith('- door-close "Door closes"'))
    expect(line).toMatch(/\w\. It was rejected \("too woody"\)\.$/)
  })

  it('is near to no name that nothing has, once it was rejected', async () => {
    const near = async (): Promise<string> =>
      (await callTool(describeSoundsTool, { sounds: ['dusty kick'] }, host)).text
    expect(await near()).toContain(`Nearest: ${KICK.found.id} ("Kick One")`)
    await say(host, { reject: [KICK.found.id] })
    expect(await near()).not.toContain(KICK.found.id)
  })

  it('is near to no words either, where it comes with the package', async () => {
    const near = async (): Promise<string> =>
      (await callTool(describeSoundsTool, { sounds: ['a door that closes'] }, host)).text
    expect(await near()).toContain('Nearest: door-close, door-open')
    await say(host, { reject: ['door-close'] })
    expect(await near()).toContain('Nearest: door-open')
  })

  it('has of an instrument of the package what of it was rejected', async () => {
    await say(host, { reject: ['felt-piano: Hall'], said: 'too far away' })
    await say(host, { reject: ['felt-piano: Felt'], said: 'too soft' })
    expect(await known('felt-piano')).toEqual([
      '- rejected of it: felt-piano with the preset "Felt" ("too soft") and felt-piano with the preset "Hall" ("too far away")',
    ])
    await say(host, { reject: ['felt-piano'], said: 'no piano', allow: ['felt-piano: Bare'] })
    const text = await answerOf(describeSoundsTool, { sounds: ['felt-piano'] }, host)
    expect(text.split('\n').slice(1, 3)).toEqual([
      `${NEVER} ("no piano"), on 2031-04-05, but for felt-piano with the preset "Bare". ${again('felt-piano')}`,
      '- rejected of it: felt-piano with the preset "Felt" ("too soft") and felt-piano with the preset "Hall" ("too far away")',
    ])
    expect(await known('felt-piano: Bare')).toEqual([undefined])
  })
})
