// What a bank can hold is part of its format: one that was baked a year ago
// still has to be read, and to mean what it meant. So every number is held here
// to where it ends, every list to how much goes into it, and what could not be
// read to what goes with it. At the end is a bank that somebody made to do harm.

import { describe, expect, it } from 'vitest'

import { readBank } from '../bank'

const FILE = { url: 'a.wav', start: 0, frames: 1, sampleRate: 44100 }
const NOTE = { at: 0, seconds: 1, note: 60, velocity: 1 }
const TURN = { dial: 'danger', param: 'attack', device: 0, from: 0, to: 1 }
const PHRASE = { section: 'A', seconds: 8, files: { main: FILE }, notes: { pad: [NOTE] } }
const PART = {
  layer: 'low',
  patch: {
    instrument: { deviceId: 'glass', params: { attack: 1 } },
    maker: { makerId: 'octaves', key: { root: 0, steps: [0, 7] }, parts: {} },
    effects: [{ deviceId: 'echo' }],
  },
  turns: [TURN],
}

/** A bank with one of everything that has an end. */
const ONE = {
  title: 'A harbour',
  dials: { danger: 0.5 },
  sounds: { door: { sound: 'door-close', files: [FILE] } },
  music: {
    town: { layers: { low: { when: { danger: 0.5 } } }, phrases: [PHRASE], parts: { pad: PART } },
  },
  stings: { found: { sound: 'bell' } },
  ambience: {
    quay: {
      beds: { sea: { sound: 'sea-calm', dial: 'danger' } },
      now_and_then: { door: { every: [8, 30], when: { danger: 0.5 } } },
    },
  },
  rooms: { passage: {} },
  lines: { hello: { files: [FILE] } },
  mix: {},
}

type Place = Record<string | number, unknown> | undefined

/** The keys that lead to a place, as in `music.town.phrases[0].seconds`. */
const keysOf = (path: string): (string | number)[] =>
  path.split(/[.[]/).map((key) => (key.endsWith(']') ? Number(key.slice(0, -1)) : key))

const at = (bank: unknown, keys: (string | number)[]): unknown =>
  keys.reduce((one, key) => (one as Place)?.[key], bank)

/** Reads that bank with `value` at a place, or with nothing there. */
function readWith(path: string, value: unknown) {
  // Through JSON, as a bank comes: the file above is in three places, and each has its own.
  const bank: unknown = JSON.parse(JSON.stringify(ONE))
  const keys = keysOf(path)
  const around = at(bank, keys.slice(0, -1)) as NonNullable<Place>
  const last = keys[keys.length - 1]
  if (value === undefined) delete around[last]
  else around[last] = value
  return readBank(bank)
}

it('starts from a bank with nothing wrong in it', () => {
  expect(readBank(ONE).issues).toEqual([])
})

describe('a number in a bank', () => {
  // With how far past each end it is tried. What is too much of something is brought to the end.
  // Anything else outside is wrong.
  it.each<[string, number, number, number, 'brought' | 'wrong']>([
    ['dials.danger', 0, 1, 0.01, 'wrong'],
    ['sounds.door.level', -60, 24, 0.1, 'brought'],
    ['sounds.door.gap', 0, 3600, 0.1, 'wrong'],
    ['sounds.door.voices', 1, 32, 1, 'brought'],
    ['sounds.door.priority', 0, 10, 0.1, 'brought'],
    ['sounds.door.variations', 1, 32, 1, 'brought'],
    ['sounds.door.files[0].start', 0, 1e9, 1, 'wrong'],
    ['sounds.door.files[0].frames', 1, 1e9, 1, 'wrong'],
    ['sounds.door.files[0].sampleRate', 3000, 768_000, 1, 'wrong'],
    ['music.town.level', -60, 24, 0.1, 'brought'],
    ['music.town.layers.low.chance', 0, 1, 0.01, 'wrong'],
    ['music.town.layers.low.swell', 0, 10, 0.1, 'brought'],
    ['music.town.layers.low.when.danger', 0, 1, 0.01, 'wrong'],
    ['music.town.phrases[0].seconds', 0.1, 3600, 0.01, 'wrong'],
    ['music.town.phrases[0].notes.pad[0].at', 0, 3600, 0.1, 'wrong'],
    ['music.town.phrases[0].notes.pad[0].seconds', 0, 3600, 0.1, 'wrong'],
    ['music.town.phrases[0].notes.pad[0].note', 0, 127, 0.1, 'wrong'],
    ['music.town.phrases[0].notes.pad[0].velocity', 0, 1, 0.01, 'wrong'],
    ['music.town.parts.pad.level', -60, 24, 0.1, 'brought'],
    ['music.town.parts.pad.pan', -1, 1, 0.01, 'brought'],
    ['music.town.parts.pad.room', -60, 24, 0.1, 'brought'],
    // The instrument and one effect.
    ['music.town.parts.pad.turns[0].device', 0, 1, 1, 'wrong'],
    ['music.town.parts.pad.turns[0].from', -1e6, 1e6, 1, 'wrong'],
    ['music.town.parts.pad.turns[0].to', -1e6, 1e6, 1, 'wrong'],
    ['music.town.parts.pad.patch.instrument.params.attack', -1e6, 1e6, 1, 'wrong'],
    ['music.town.parts.pad.patch.maker.key.root', 0, 11, 1, 'wrong'],
    ['music.town.parts.pad.patch.maker.key.steps[0]', 0, 11, 1, 'wrong'],
    ['stings.found.level', -60, 24, 0.1, 'brought'],
    ['stings.found.under', 0, 60, 0.1, 'brought'],
    ['ambience.quay.beds.sea.level', -60, 24, 0.1, 'brought'],
    ['ambience.quay.now_and_then.door.level', -60, 24, 0.1, 'brought'],
    ['rooms.passage.wet', -60, 24, 0.1, 'brought'],
    ['rooms.passage.muffle', 0, 1, 0.01, 'wrong'],
    ['lines.hello.level', -60, 40, 0.1, 'brought'],
    ['mix.music', -60, 24, 0.1, 'brought'],
    // Whoever needs a lower one than there is would ship what is too loud, so it is not brought to the end.
    ['mix.ceiling', -6, -0.5, 0.1, 'wrong'],
  ])('at %s goes from %d to %d', (path, least, most, past, outside) => {
    for (const end of [least, most]) expect(readWith(path, end).issues).toEqual([])
    for (const [number, end] of [
      [least - past, least],
      [most + past, most],
    ]) {
      const { value, issues } = readWith(path, number)
      expect(issues).toMatchObject([{ kind: outside === 'brought' ? 'mended' : 'wrong', path }])
      if (outside === 'brought') expect(at(value, keysOf(path))).toBe(end)
    }
  })

  it('is a tenth of a second to an hour from one of what happens now and then to the next', () => {
    const path = 'ambience.quay.now_and_then.door.every'
    const wrong = (least: number, most: number) =>
      readWith(path, [least, most]).issues.map((issue) => issue.path.replace(path, ''))
    expect(wrong(0.1, 3600)).toEqual([])
    expect(wrong(0.09, 3600)).toEqual(['[0]'])
    expect(wrong(0.1, 3601)).toEqual(['[1]'])
  })
})

describe('a list in a bank', () => {
  const list = (one: unknown) => (count: number) => Array<unknown>(count).fill(one)
  const names = (one: unknown) => (count: number) =>
    Object.fromEntries(Array.from({ length: count }, (_, index) => [`name ${index}`, one]))

  it.each<[string, number, (count: number) => unknown]>([
    ['dials', 64, names(0)],
    ['stings', 64, names({ sound: 'bell' })],
    ['ambience', 64, names({})],
    ['rooms', 64, names({})],
    ['sounds.door.files', 32, list(FILE)],
    ['lines.hello.files', 32, list(FILE)],
    ['ambience.quay.beds', 16, names({ sound: 'sea-calm' })],
    ['ambience.quay.now_and_then', 64, names({ every: [8, 30] })],
    ['music.town.layers', 16, names({})],
    ['music.town.layers.low.parts', 32, list('pad')],
    ['music.town.phrases', 256, list(PHRASE)],
    // `main` and every layer.
    ['music.town.phrases[0].files', 17, names(FILE)],
    ['music.town.phrases[0].notes', 32, names([NOTE])],
    ['music.town.phrases[0].notes.pad', 10_000, list(NOTE)],
    ['music.town.parts', 32, names(PART)],
    ['music.town.parts.pad.turns', 32, list(TURN)],
    ['music.town.parts.pad.patch.effects', 32, list({ deviceId: 'echo' })],
    ['music.town.parts.pad.patch.instrument.params', 200, names(1)],
    ['music.town.parts.pad.patch.maker.parts', 32, names({ deviceId: 'glass' })],
    ['music.town.parts.pad.patch.maker.key.steps', 12, list(0)],
  ])('at %s holds %d at most', (path, most, holding) => {
    // What is called on may be gone now. That is told of where it is called on.
    const said = (count: number) =>
      readWith(path, holding(count)).issues.flatMap((issue) =>
        issue.path === path ? [issue.message] : [],
      )
    expect(said(most)).toEqual([])
    expect(said(most + 1)).toEqual([
      expect.stringMatching(new RegExp(`^holds ${most + 1} .*, and ${most} is the most there can`)),
    ])
  })

  it.each([
    ['title', 200],
    ['sounds.door.sound', 500],
    ['sounds.door.files[0].url', 500],
    ['lines.hello.who', 200],
    ['lines.hello.text', 2000],
  ])('of letters, the text at %s, has %d at most', (path, most) => {
    expect(readWith(path, 'a'.repeat(most)).issues).toEqual([])
    expect(readWith(path, 'a'.repeat(most + 1)).issues).toMatchObject([{ kind: 'wrong', path }])
  })
})

describe('something in a bank that could not be read', () => {
  // A bed that has lost its dial would always be heard, a layer that has lost its mark would always
  // be in, and a patch that has lost a device is another sound. So none of them is kept.
  it.each<[string, unknown, string]>([
    ['ambience.quay.beds.sea.dial', 7, 'ambience.quay.beds.sea'],
    ['ambience.quay.now_and_then.door.when.danger', 'high', 'ambience.quay.now_and_then.door'],
    ['ambience.quay.now_and_then.door.every', [8, 20, 30], 'ambience.quay.now_and_then.door'],
    ['sounds.door.files[0].url', undefined, 'sounds.door.files'],
    ['music.town.phrases[0].seconds', undefined, 'music.town.phrases'],
    ['music.town.phrases[0].notes.pad[0].note', 'C', 'music.town.phrases[0].notes.pad[0]'],
    ['music.town.parts.pad.layer', 'lo', 'music.town.parts.pad'],
    ['music.town.parts.pad.layer', 7, 'music.town.parts.pad'],
    ['music.town.parts.pad.turns[0].device', 2, 'music.town.parts.pad.turns[0]'],
    ['music.town.parts.pad.patch', undefined, 'music.town.parts.pad'],
    ['music.town.parts.pad.patch.effects[0].deviceId', undefined, 'music.town.parts.pad'],
    ['music.town.parts.pad.patch.maker.makerId', undefined, 'music.town.parts.pad'],
    ['music.town.parts.pad.patch.maker.key.root', 'C', 'music.town.parts.pad.patch.maker.key'],
    [
      'music.town.parts.pad.patch.maker.key.steps',
      undefined,
      'music.town.parts.pad.patch.maker.key',
    ],
  ])('is told, and %s at %j takes with it %s', (path, value, gone) => {
    expect(at(readBank(ONE).value, keysOf(gone))).toBeDefined()
    const { value: bank, issues } = readWith(path, value)
    expect(issues).toMatchObject([{ kind: 'wrong', path }])
    expect(at(bank, keysOf(gone))).toBeUndefined()
  })

  it('takes nothing with it where the rest can do without, as a phrase without its section', () => {
    const { value: bank, issues } = readWith('music.town.phrases[0].section', undefined)
    expect(issues).toMatchObject([
      {
        path: 'music.town.phrases[0].section',
        message: 'is missing: the section of the piece it is',
      },
    ])
    expect(bank?.music?.town.phrases).toMatchObject([{ section: '', seconds: 8 }])
  })
})

describe('a bank from a stranger', () => {
  /** The bank that was read, and of each thing said its place, its words and the nearest name. */
  const read = (value: unknown) => {
    const { value: bank, issues } = readBank(value)
    const said = issues.map(({ path, message, near = [] }) => [path, message, ...near.slice(0, 1)])
    return { bank, said }
  }

  it.each(['__proto__', 'constructor', 'prototype'])('is not read with %s in it', (key) => {
    const deep = `{"sounds":{"door":{"sound":{"layers":[{"${key}":{"x":1}}]}}}}`
    expect(read(JSON.parse(deep))).toEqual({
      bank: null,
      said: [[`sounds.door.sound.layers[0].${key}`, 'is a key no document can use']],
    })
    expect(Object.hasOwn(Object.prototype, 'x')).toBe(false)
  })

  it.each([
    [undefined, 'nothing'],
    [null, 'null'],
    [7, '7'],
    ['a bank', '"a bank"'],
    [[], 'a list of 0'],
  ])('is none when it is %j', (value, shown) => {
    expect(read(value)).toEqual({
      bank: null,
      said: [['', `is ${shown}, where a bank is meant, written as an object`]],
    })
  })

  /** So many entries, each with a name as long as a name can be. */
  const entries = (count: number, entry: unknown) =>
    Object.fromEntries(
      Array.from({ length: count }, (_, index) => [`${index} `.padEnd(48, 'abcdefg'), entry]),
    )

  it('has so many sounds, pieces of music and lines at most', () => {
    const sounds = (count: number) => entries(count, { sound: 'x' })
    const music = (count: number) => entries(count, { piece: 'x' })
    const lines = (count: number) => entries(count, { file: 'x' })
    const full = { sounds: sounds(500), music: music(64), lines: lines(2000) }
    expect(read(full)).toEqual({ bank: { format: 1, ...full }, said: [] })
    expect(read({ sounds: sounds(501), music: music(65), lines: lines(2001) })).toEqual({
      bank: { format: 1, sounds: {}, music: {}, lines: {} },
      said: [
        ['sounds', 'holds 501 of them, and 500 is the most there can be'],
        ['music', 'holds 65 of them, and 64 is the most there can be'],
        ['lines', 'holds 2001 of them, and 2000 is the most there can be'],
      ],
    })
  })

  it('is not followed down for ever', () => {
    const nested = JSON.parse(`${'['.repeat(100_000)}${']'.repeat(100_000)}`) as unknown
    const round: Record<string, unknown> = {}
    round.sounds = { door: { sound: round } }
    for (const bank of [{ sounds: { door: { sound: { layers: nested } } } }, round]) {
      const { bank: none, said } = read(bank)
      expect(none).toBeNull()
      expect(said).toHaveLength(1)
      expect(said[0][1]).toBe('lies deeper than anything in a bank does')
    }
  })

  it('is refused for a size no bank has, before any of it is read', () => {
    const row = Array<number>(10_000).fill(0)
    expect(read({ sounds: entries(101, { sound: { row } }) })).toEqual({
      bank: null,
      said: [['', 'holds more than 1000000 values, and no bank has so many']],
    })
    expect(read({ sounds: { door: { sound: 'x'.repeat(50_001) } } })).toEqual({
      bank: null,
      said: [
        [
          'sounds.door.sound',
          'is 50001 characters long, and no text in a bank has more than 50000',
        ],
      ],
    })
    expect(read({ sounds: { ['k'.repeat(101)]: 1 } })).toEqual({
      bank: null,
      said: [['sounds', `has a key 101 characters long, which begins "${'k'.repeat(45)}..."`]],
    })
  })

  // Each of these four thousand names could be looked for among four hundred others, which would
  // take minutes. Past the time limit of a test this one fails.
  it('is told of sixty mistakes and of how many more there are', () => {
    const happening = entries(62, { every: [1, 2] })
    const strangers = Object.fromEntries(
      Object.entries(happening).map(([name, moment]) => [name.replace('abc', 'xyz'), moment]),
    )
    const { bank, said } = read({
      sounds: entries(400, { sound: 'x' }),
      ambience: entries(64, { now_and_then: strangers }),
    })
    expect(said).toHaveLength(61)
    expect(said[0]).toHaveLength(3)
    expect(said[60]).toEqual(['', `and ${64 * 62 - 60} more`])
    expect(Object.keys(bank?.sounds ?? {})).toHaveLength(400)
  })

  it('is told of ever so many keys that nothing knows', () => {
    const strange = Object.fromEntries(
      Array.from({ length: 200_000 }, (_, index) => [`${index}`.padStart(90, 'voices'), 1]),
    )
    const { said } = read({ sounds: { door: { sound: 'x', ...strange } } })
    expect(said).toHaveLength(61)
    expect(said[60]).toEqual(['', 'and 199940 more'])
  })
})
