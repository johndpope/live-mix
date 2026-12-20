// What a person said and turned down, where it is kept and cannot be read. No
// tool stops for it: each answers what it answers where nothing was said, and
// says in one line, once, that something does not count and what to do. Only a
// call that would write over such a thing, or take it away, fails.

import { ofWhat } from '../tools/rejection'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { seededRandom } from '../../core/clips/chance'
import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { noise } from '../../library/__tests__/fixtures/made-audio'
import { HeldRenders } from '../piece'
import { describeSoundsTool } from '../tools/describe-sounds'
import { findSoundsTool } from '../tools/find-sounds'
import { type ToolHost } from '../tools/host'
import { keepVerdict } from '../tools/keep-verdict'
import { labelSound } from '../tools/label-sound'
import { makeMusic } from '../tools/make-music'
import { makeReel } from '../tools/make-reel'
import { makeSound } from '../tools/make-sound'
import { measureAudio } from '../tools/measure-audio'
import { memoryWorks } from '../tools/memory-works'
import {
  memoryRecords,
  type RecordKind,
  recordOf,
  type Records,
  type Unread,
} from '../tools/records'
import { soundFoldersTool } from '../tools/sound-folders'
import { callTool, type HeadlessTool } from '../tools/tool'
import { trySounds } from '../tools/try-sounds'
import { unreadSaid } from '../tools/unread'
import { answerOf, DISK, pieceOf } from './rejections-support'
import { readAssetsFromSource } from './support'
import { hostOf, libraryOf, markedWorks } from './tools-support'
import { HARBOUR, NAME, talk, TRUTH } from './verdicts-support'

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 })
beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

// --- What cannot be read --------------------------------------------------------------------------

type Lost = Extract<RecordKind, 'verdicts' | 'rejections'>

const pathOf = (kind: RecordKind, name: string): string => `/home/me/.live-mix/${kind}/${name}.json`

const closed = (kind: RecordKind): Error =>
  new Error(
    `"/home/me/.live-mix/${kind}" cannot be read: the system says EIO. See to that, then ask again.`,
  )
const newer = (kind: RecordKind, name: string): Error =>
  new Error(
    `"${pathOf(kind, name)}" was written by a newer live-mix, and this one would not understand it. Update this one, or name another folder in LIVE_MIX_HOME.`,
  )

/** What a call says where nobody can say what there is of a kind. */
const allOf = (kind: Lost): string =>
  kind === 'verdicts'
    ? `What they said before does not count here: ${closed(kind).message}`
    : `The rejections that were kept do not count here, so what was turned down may come up again: ${closed(kind).message}`

/**
 * Has these records of a kind be there no more for whoever reads them, as a
 * disk has it where a newer live-mix wrote them, or has none of that kind be
 * read at all. It gives the line that says so. `isLost` picks some of them.
 */
async function lose(
  host: ToolHost,
  kind: Lost,
  isWhole = false,
  isLost: (record: JsonObject) => boolean = () => true,
): Promise<string> {
  const records = host.records ?? memoryRecords()
  const names = (await records.all(kind)).flatMap(({ name, record }) =>
    isLost(record) ? [name] : [],
  )
  /** Fails for what is lost, and does what is asked with all else. */
  const unlessLost = <T>(asked: RecordKind, name: string, does: () => Promise<T>): Promise<T> =>
    asked === kind && names.includes(name)
      ? Promise.reject(isWhole ? closed(kind) : newer(kind, name))
      : does()
  const own: Records = {
    all: async (asked, unread) => {
      if (asked !== kind) return records.all(asked, unread)
      if (isWhole) throw closed(kind)
      const all = await records.all(asked)
      for (const name of names) unread?.({ path: pathOf(kind, name), why: 'newer' })
      return all.filter(({ name }) => !names.includes(name))
    },
    get: (asked, name) => unlessLost(asked, name, () => records.get(asked, name)),
    keep: (asked, name, record) => unlessLost(asked, name, () => records.keep(asked, name, record)),
    drop: (asked, name) => unlessLost(asked, name, () => records.drop(asked, name)),
    where: pathOf,
  }
  Object.assign(host, { records: own })
  if (isWhole) return allOf(kind)
  const [line] = unreadSaid(
    kind,
    names.map((name): Unread => ({ path: pathOf(kind, name), why: 'newer' })),
  )
  return line
}

/** What is said of something that is offered again, though a newer live-mix wrote what was kept against it. */
const comesBack = (its: string, name: string, again: string): string =>
  `${its} is left out again once what was kept against it can be read: ${newer('rejections', name).message} Then send ${again} again.`

const CANNOT = 'What this was to be read beside does not count here'

/** Has nobody be able to say what a piece goes by, or only what this one does, and gives the line that says so with what comes of it. */
function loseBeside(host: ToolHost, piece = '', so = 'it is read beside an even mix'): string {
  const { records = memoryRecords() } = host
  const get: Records['get'] = (kind, name) =>
    kind === 'beside' && name.startsWith(piece)
      ? Promise.reject(closed(kind))
      : records.get(kind, name)
  Object.assign(host, { records: { ...records, get } })
  return `${CANNOT}, so ${so}: ${closed('beside').message} "profile" in make_music names it again.`
}

/** What one recording measures, as a profile of it is kept. */
const PIANOS: JsonObject = {
  ...{ format: 1, title: 'late pianos' },
  tracks: [
    {
      ...{ loudness: -16, range: 5, width: -14, overLoudness: 14, seconds: 200 },
      balance: [0, 2, 0, 0, 0, -3, -6],
    },
  ],
}

/** Has nobody be able to say what those recordings measure, though it is known what goes by them, and gives the line that says so. */
function loseProfile(host: ToolHost): string {
  const { records = memoryRecords() } = host
  const why = newer('profiles', 'late pianos')
  const get: Records['get'] = (kind, name) =>
    kind === 'profiles' ? Promise.reject(why) : records.get(kind, name)
  Object.assign(host, { records: { ...records, get } })
  return `${why.message} This is read beside an even mix.`
}

/** What of it can be lost by which the report on a piece is read beside recordings. */
const LOST_BESIDE = [
  { what: 'what they measure', lose: loseProfile },
  { what: 'which of them it goes by', lose: (host: ToolHost) => loseBeside(host) },
] as const

/** Harbour at six with all of its bands: beside those recordings it has too much sub, and is as narrow as they are. */
const BOOMY = {
  ...HARBOUR,
  whole: { ...HARBOUR.whole, balance: [9, 2, 0, 0, 0, -3, -6] },
}

/** A talk in which that was made, a minute of it, and goes by them. */
async function talkOfBoomy(): Promise<ReturnType<typeof talk>> {
  const its = talk(hostOf())
  const channels = [1, 2].map((number) => noise(60, 0.3, number, 24_000))
  const audio = [{ channels, sampleRate: 24_000 }]
  const work = await its.made('Harbour at six', BOOMY, { audio })
  await its.host.records?.keep('profiles', 'late pianos', PIANOS)
  await its.host.records?.keep('beside', recordOf(work), { profile: 'late pianos' })
  return its
}

// --- Where it is said -----------------------------------------------------------------------------

type Where = (text: string, line: string) => string

/** The end of what an answer says first. How the notes of a piece go together belongs to that where it is only checked. */
const HEAD = /\n\n(?:Its notes go together.*\n\n)?/
/** By itself, right behind what the answer says first. */
const behindHead: Where = (text, line) => text.replace(HEAD, (end) => `${end}${line}\n\n`)
/** The same where there is more to tell of that: it is the first line of it. */
const overIt: Where = (text, line) => text.replace(HEAD, (end) => `${end}${line}\n`)
/** The last of what the answer says first. */
const endOfHead: Where = (text, line) => text.replace('\n\n', () => `\n${line}\n\n`)
const onTop: Where = (text, line) => `${line}\n\n${text}`
/** Right behind the line that says under which name it is kept. */
const behindKept: Where = (text, line) => text.replace(/^.*one-bar@draft.*$/m, `$&\n${line}`)
/** Right behind the first line. */
const second: Where = (text, line) => text.replace('\n', () => `\n${line}\n`)

interface Case {
  readonly what: string
  readonly tool: HeadlessTool
  readonly args: JsonObject
  readonly where: Where
}

const PIECE = pieceOf({ low: { sound: 'sub-bass' } })

/** What tells of a piece that was made, each time it is asked for. */
const TOLD: readonly Case[] = [
  {
    what: 'a piece',
    tool: makeMusic,
    args: { piece: { ...PIECE, tempo: 200 } },
    where: behindHead,
  },
  {
    ...{ what: 'a piece that is only checked', tool: makeMusic, where: behindHead },
    args: { piece: PIECE, check: true },
  },
  {
    ...{ what: 'a change that is kept as a draft', tool: makeMusic, where: behindHead },
    args: { from: 'one-bar@1', check: true, change: { tempo: 200 } },
  },
  {
    what: 'a piece as it was made',
    tool: makeMusic,
    args: { from: 'one-bar@1' },
    where: behindHead,
  },
  { what: 'a sound', tool: makeSound, args: { from: 'footstep-wood' }, where: behindHead },
]

/** Nothing is rendered twice here: what is held to be alike is what is told. */
const held = new HeldRenders()

/** Two hosts alike in which that piece was made. Something is said to the one of them. */
async function twoOf(
  library: () => ReturnType<typeof libraryOf>,
  say: (host: ToolHost) => Promise<void>,
) {
  const [free, own] = [1, 2].map(() => hostOf({ library: library(), held }))
  for (const each of [free, own]) await answerOf(makeMusic, { piece: PIECE }, each)
  await say(own)
  return { free, own }
}

describe('what they turned down and cannot be read', () => {
  /** These are of the package, so a library knows nothing of it. */
  const turnDown =
    (...names: readonly string[]) =>
    async (host: ToolHost): Promise<void> => {
      await answerOf(keepVerdict, { reject: [...names], said: 'never again' }, host)
    }
  const both = () => twoOf(() => libraryOf(DISK), turnDown('organ', 'felt-piano'))
  const CASES: readonly Case[] = [
    ...TOLD,
    {
      ...{ what: 'a trial', tool: trySounds, where: behindHead },
      args: { sounds: ['sub-bass'], as: 'bass' },
    },
    { what: 'a search', tool: findSoundsTool, args: { text: 'organ' }, where: onTop },
    { what: 'a search for nothing', tool: findSoundsTool, args: { text: 'zxqv' }, where: onTop },
    { what: 'what was made', tool: findSoundsTool, args: { from: 'made' }, where: onTop },
    {
      ...{ what: 'what was made and is not found', tool: findSoundsTool, where: onTop },
      args: { from: 'made', text: 'zxqv' },
    },
    {
      what: 'a sound told whole',
      tool: describeSoundsTool,
      args: { sounds: ['organ'] },
      where: onTop,
    },
    { what: 'all folders', tool: soundFoldersTool, args: {}, where: onTop },
    { what: 'one folder', tool: soundFoldersTool, args: { in: 'Kicks' }, where: onTop },
  ]

  it.each(CASES)('stops nothing, and is said once: $what', async ({ tool, args, where }) => {
    for (const isWhole of [false, true]) {
      const { free, own } = await both()
      const line = await lose(own, 'rejections', isWhole)
      expect(await answerOf(tool, args, own)).toBe(where(await answerOf(tool, args, free), line))
    }
  })

  it.each(CASES)('is said beside what still counts of it: $what', async ({ tool, args, where }) => {
    const rest = ['organ', 'sub-bass']
    const { free, own } = await twoOf(() => libraryOf(DISK), turnDown(...rest, 'felt-piano'))
    await turnDown(...rest)(free)
    const line = await lose(own, 'rejections', false, ({ id }) => id === 'felt-piano')
    const text = await answerOf(tool, args, free)
    const isPlayed = text.includes('\n\nThey asked never to hear this again')
    expect(await answerOf(tool, args, own)).toBe((isPlayed ? overIt : where)(text, line))
  })

  it('is said as well where nobody knows what is asked for', async () => {
    const { free, own } = await both()
    const line = await lose(own, 'rejections')
    const [was, is] = await Promise.all(
      [free, own].map((host) => callTool(describeSoundsTool, { sounds: ['zxqv'] }, host)),
    )
    expect(was.failed).toBe(true)
    expect(is).toEqual({ ...was, text: `${line}\n\n${was.text}` })
  })

  describe('of sounds which a library itself says that of', () => {
    /** A host in which they turned down two of their own sounds, and these. */
    async function turnedDown(...others: readonly string[]): Promise<ToolHost> {
      const host = hostOf({ library: libraryOf(DISK), held })
      for (const name of ['Kick Round', 'Dumpster', ...others]) {
        await answerOf(keepVerdict, { reject: [name], said: 'never again' }, host)
      }
      return host
    }

    it.each<Omit<Case, 'where'>>([
      { what: 'a search', tool: findSoundsTool, args: { text: 'kick round' } },
      { what: 'a sound told whole', tool: describeSoundsTool, args: { sounds: ['Kick Round'] } },
      { what: 'all folders', tool: soundFoldersTool, args: {} },
      { what: 'one folder', tool: soundFoldersTool, args: { in: 'Kicks' } },
    ])('counts, so nothing is said of it: $what', async ({ tool, args }) => {
      const host = await turnedDown()
      const before = await answerOf(tool, args, host)
      expect(before).toContain('reject')
      await lose(host, 'rejections')
      // When they said it is in the record alone.
      expect(await answerOf(tool, args, host)).toBe(before.replace(/, on \d{4}-\d\d-\d\d/, ''))
    })

    it('is among what they never want to hear again, and only what is not among it is told of', async () => {
      const host = await turnedDown('organ')
      await lose(host, 'rejections')
      const all = (await answerOf(keepVerdict, {}, host)).split('\n')
      const path = pathOf('rejections', ofWhat({ what: 'instrument', id: 'organ' }))
      expect(all.slice(0, 2)).toEqual([
        ...unreadSaid('rejections', [{ path, why: 'newer' }]),
        'What they never want to hear again, the newest first:',
      ])
      expect(all).toHaveLength(4)
    })

    it('is told of by none who allows or rejects something else, or a name of nothing', async () => {
      const calls: readonly JsonObject[] = [{ reject: ['organ'] }, { allow: ['organ', 'zxqv'] }]
      const [free, own] = [await turnedDown(), await turnedDown()]
      await lose(own, 'rejections')
      for (const args of calls) {
        expect(await callTool(keepVerdict, args, own)).toEqual(
          await callTool(keepVerdict, args, free),
        )
      }
    })
  })
})

describe('what they said and cannot be read', () => {
  const say = async (host: ToolHost): Promise<void> => {
    const said = { said: 'it drags', wrong: ['the low one is late'], liked: ['the notes'] }
    await answerOf(keepVerdict, { of: 'one-bar@1', ...said }, host)
  }
  const both = () => twoOf(() => libraryOf({}), say)
  const CASES: readonly Case[] = [
    ...TOLD,
    { what: 'a measure', tool: measureAudio, args: { of: 'one-bar@1' }, where: endOfHead },
    {
      ...{ what: 'a measure of a stretch', tool: measureAudio, where: endOfHead },
      args: { of: 'one-bar@1', to: 0.5 },
    },
  ]

  it.each(CASES)('stops nothing, and is said once: $what', async ({ tool, args, where }) => {
    for (const isWhole of [false, true]) {
      const { free, own } = await both()
      const line = await lose(own, 'verdicts', isWhole)
      expect(await answerOf(tool, args, own)).toBe(where(await answerOf(tool, args, free), line))
    }
  })

  it.each(CASES)('is said beside what still counts of it: $what', async ({ tool, args, where }) => {
    const { free, own } = await both()
    await say(free)
    await answerOf(keepVerdict, { of: 'one-bar@1', said: 'too loud', wrong: ['too loud'] }, own)
    const line = await lose(own, 'verdicts', false, ({ said }) => said === 'too loud')
    const text = await answerOf(tool, args, free)
    const isNew = text.includes('\n\nWhat they called wrong in this piece before:')
    expect(await answerOf(tool, args, own)).toBe((isNew ? overIt : where)(text, line))
  })

  it('is said beside what they turned down, where neither can be read', async () => {
    const { free, own } = await both()
    await answerOf(keepVerdict, { reject: ['organ'] }, own)
    const lines = [await lose(own, 'rejections'), await lose(own, 'verdicts')].join('\n\n')
    const calls: readonly JsonObject[] = [{ piece: PIECE, check: true }, { from: 'one-bar@1' }]
    for (const args of calls) {
      const text = await answerOf(makeMusic, args, own)
      expect(text).toBe(behindHead(await answerOf(makeMusic, args, free), lines))
    }
  })
})

describe('what a piece is to be read beside, which cannot be read', () => {
  /** The same piece in two hosts, one of which has it go by recordings. */
  const both = () =>
    twoOf(
      () => libraryOf({}),
      async (host) => {
        await host.records?.keep('profiles', 'late pianos', PIANOS)
        await answerOf(makeMusic, { from: 'one-bar@1', profile: 'late pianos' }, host)
      },
    )
  /** What goes by nothing: another kind of thing that was made, and what is all new. */
  const FREE: readonly Case[] = [
    { what: 'a sound', tool: makeSound, args: { from: 'footstep-wood' }, where: (text) => text },
    {
      ...{ what: 'a new piece', tool: makeMusic, where: (text) => text },
      args: { piece: { ...PIECE, title: 'Two bars' } },
    },
  ]
  const slower: JsonObject = { change: { tempo: 200 } }

  it.each<Case>([
    { what: 'as it was made', tool: makeMusic, args: { from: 'one-bar@1' }, where: endOfHead },
    {
      ...{ what: 'the next version', tool: makeMusic, where: endOfHead },
      args: { from: 'one-bar@1', ...slower },
    },
    {
      ...{ what: 'one written anew under its title', tool: makeMusic, where: endOfHead },
      args: { piece: { ...PIECE, tempo: 200 } },
    },
    {
      ...{ what: 'the next version, only checked', tool: makeMusic, where: behindKept },
      args: { from: 'one-bar@1', check: true, ...slower },
    },
    { what: 'a measure', tool: measureAudio, args: { of: 'one-bar@1' }, where: endOfHead },
    {
      ...{ what: 'told whole', tool: describeSoundsTool, args: { sounds: ['one-bar@1'] } },
      where: (text, line) => text.replace(/^- what was measured of it: .*$/m, `$&\n- ${line}`),
    },
    ...FREE,
  ])('stops nothing, and is said once: $what', async ({ tool, args, where }) => {
    const { free, own } = await both()
    const line = loseBeside(own)
    expect(await answerOf(tool, args, own)).toBe(where(await answerOf(tool, args, free), line))
  })

  it('is said where a change comes to what is there already, which goes by nothing itself', async () => {
    const { free, own } = await both()
    for (const host of [free, own]) {
      await answerOf(makeMusic, { piece: { ...PIECE, tempo: 200 } }, host)
    }
    const line = loseBeside(own)
    const call = { from: 'one-bar@1', ...slower }
    const text = await answerOf(makeMusic, call, own)
    expect(text).toMatch(/^It is the same as one-bar@2, so nothing was made\.\n/)
    expect(text).toBe(endOfHead(await answerOf(makeMusic, call, free), line))
  })

  it('is said of what a change comes to, where that which it is a change to goes by nothing', async () => {
    const { free, own } = await twoOf(
      () => libraryOf({}),
      async (host) => host.records?.keep('profiles', 'late pianos', PIANOS),
    )
    const call = { from: 'one-bar@1', ...slower }
    for (const host of [free, own]) await answerOf(makeMusic, call, host)
    await answerOf(makeMusic, { from: 'one-bar@2', profile: 'late pianos' }, own)
    const line = loseBeside(own, 'one-bar@2')
    expect(await answerOf(makeMusic, call, own)).toBe(
      endOfHead(await answerOf(makeMusic, call, free), line),
    )
  })

  describe('where the version before it goes by something else', () => {
    const BY = { profile: 'late pianos' }
    const OTHERS = { profile: 'early guitars' }
    const GOES_BY = 'it goes by "late pianos", as the one before it does'
    const isBeside = (title: string): RegExp => new RegExp(` beside "${title}", one recording`)

    /** The same version in two hosts, and what was said of it next. In the second that was to go by others. */
    async function twoAfter(args: JsonObject) {
      const { free, own } = await twoOf(
        () => libraryOf({}),
        () => Promise.resolve(),
      )
      for (const host of [free, own]) {
        await host.records?.keep('profiles', BY.profile, PIANOS)
        await host.records?.keep('profiles', OTHERS.profile, { ...PIANOS, title: OTHERS.profile })
        await answerOf(makeMusic, { from: 'one-bar@1', ...BY }, host)
      }
      await answerOf(makeMusic, { from: 'one-bar@1', ...args }, free)
      await answerOf(makeMusic, { from: 'one-bar@1', ...args, ...OTHERS }, own)
      return { free, own }
    }

    it('is said of a draft that is made, with what it goes by now', async () => {
      const { free, own } = await twoAfter({ check: true, ...slower })
      const line = loseBeside(own, 'one-bar@draft', GOES_BY)
      const text = await answerOf(makeMusic, { from: 'one-bar@draft' }, own)
      expect(text).toMatch(isBeside(BY.profile))
      expect(text).toBe(endOfHead(await answerOf(makeMusic, { from: 'one-bar@draft' }, free), line))
      // From then on that is what it goes by, and nothing of it is lost.
      const next = await answerOf(makeMusic, { from: 'one-bar@2', change: { tempo: 80 } }, own)
      expect(next).toMatch(isBeside(BY.profile))
      expect(next).not.toContain(CANNOT)
    })

    it('is said of a draft that stays one, which goes by that once it is made', async () => {
      const { free, own } = await twoAfter({ check: true, ...slower })
      const line = loseBeside(own, 'one-bar@draft', GOES_BY)
      const call = { from: 'one-bar@draft', check: true, change: { tempo: 80 } }
      expect(await answerOf(makeMusic, call, own)).toBe(
        behindKept(await answerOf(makeMusic, call, free), line),
      )
      expect(await answerOf(makeMusic, { from: 'one-bar@draft' }, own)).toMatch(
        isBeside(BY.profile),
      )
    })

    it('has a draft of which that is lost go by whatever the one before it does once it is made', async () => {
      const { own } = await twoAfter({ check: true, ...slower })
      const { records } = own
      loseBeside(own, 'one-bar@draft')
      const call = { from: 'one-bar@draft', check: true, change: { tempo: 80 } }
      await answerOf(makeMusic, call, own)
      Object.assign(own, { records })
      await answerOf(makeMusic, { from: 'one-bar@1', ...OTHERS }, own)
      expect(await answerOf(makeMusic, { from: 'one-bar@draft' }, own)).toMatch(
        isBeside(OTHERS.profile),
      )
    })

    it('is said of what a change comes to that is there already, and stays as it was kept', async () => {
      const { free, own } = await twoAfter(slower)
      const { records } = own
      const line = loseBeside(own, 'one-bar@2', GOES_BY)
      const call = { from: 'one-bar@1', ...slower }
      expect(await answerOf(makeMusic, call, own)).toBe(
        endOfHead(await answerOf(makeMusic, call, free), line),
      )
      Object.assign(own, { records })
      expect(await answerOf(makeMusic, { from: 'one-bar@2' }, own)).toMatch(
        isBeside(OTHERS.profile),
      )
    })
  })

  it('is said no more once it is named again, or where something else is asked for', async () => {
    const { own } = await both()
    const { records } = own
    loseBeside(own)
    for (const profile of ['late pianos', 'none']) {
      for (const [tool, args] of [
        [measureAudio, { of: 'one-bar@1', profile }],
        [makeMusic, { from: 'one-bar@1', profile, ...slower }],
      ] as const) {
        expect(await answerOf(tool, args, own)).not.toContain(CANNOT)
      }
    }
    Object.assign(own, { records })
    expect(await answerOf(makeMusic, { from: 'one-bar@1' }, own)).toContain(
      ' beside "late pianos", one recording alone',
    )
  })
})

describe('make_reel, where some of what is kept cannot be read', () => {
  /** A host in which a minute of something was made that a report has much to say of. */
  async function hostWithHarbour(): Promise<ToolHost> {
    const host = hostOf()
    const channels = [1, 2].map((number) => noise(60, 0.3, number, 24_000))
    await talk(host).made('Harbour at six', HARBOUR, { audio: [{ channels, sampleRate: 24_000 }] })
    return host
  }
  async function reelOf(host: ToolHost): Promise<string> {
    const chance = vi.spyOn(Math, 'random').mockImplementation(seededRandom(1, 'a reel'))
    try {
      return await answerOf(makeReel, { of: 'harbour-at-six@1' }, host)
    } finally {
      chance.mockRestore()
    }
  }

  it('asks what they may have answered, and says so', async () => {
    for (const isWhole of [false, true]) {
      const [free, own] = [await hostWithHarbour(), await hostWithHarbour()]
      await answerOf(keepVerdict, { of: 'harbour-at-six@1', fine: ['narrow'] }, own)
      const line = await lose(own, 'verdicts', isWhole)
      expect(await reelOf(own)).toBe(second(await reelOf(free), line))
    }
  })

  it('says so as well where there is no place to ask about', async () => {
    const [free, own] = [await hostWithHarbour(), await hostWithHarbour()]
    await answerOf(keepVerdict, { of: 'harbour-at-six@1', fine: ['one_bar'] }, own)
    const line = await lose(own, 'verdicts')
    const [told, asked] = await Promise.all(
      [own, free].map((host) =>
        callTool(makeReel, { of: 'harbour-at-six@1', only: ['narrow'] }, host),
      ),
    )
    expect(asked.text).toMatch(/^No place of .*: narrow is true of all of it\./)
    expect(told.text).toBe(`${asked.text}\n${line}`)
  })

  it('says before all else that nobody knows what they turned down', async () => {
    const [free, own] = [await hostWithHarbour(), await hostWithHarbour()]
    const line = await lose(own, 'rejections', true)
    expect(await reelOf(own)).toBe(`${line}\n\n${await reelOf(free)}`)
  })

  it.each(LOST_BESIDE)(
    'asks by a report beside an even mix, and says so: $what cannot be read',
    async ({ lose }) => {
      const [{ host: free }, { host: own }] = [await talkOfBoomy(), await talkOfBoomy()]
      Object.assign(free, { records: memoryRecords() })
      const line = lose(own)
      expect(await reelOf(own)).toBe(second(await reelOf(free), line))
    },
  )

  it.each(LOST_BESIDE)(
    'says so as well where it has nothing to ask: $what cannot be read',
    async ({ lose }) => {
      const { host } = await talkOfBoomy()
      const asked = async (only: string): Promise<string> => {
        const { text, failed } = await callTool(
          makeReel,
          { of: 'harbour-at-six@1', only: [only] },
          host,
        )
        expect(failed).toBe(true)
        return text
      }
      // Beside the recordings the report says that, and beside an even mix it does not.
      expect(await asked('lopsided')).toMatch(/^No place of .*: lopsided is true of all of it\./)
      const ofAll = await asked('one_bar')
      const line = lose(host)
      expect((await asked('lopsided')).split('\n')).toEqual([
        'The report of harbour-at-six@1 has no lopsided. It has hidden_part bass, hidden_part strings, narrow, one_bar and far_part.',
        line,
      ])
      expect(await asked('one_bar')).toBe(`${ofAll}\n${line}`)
    },
  )

  it('makes a plain one where nobody can say which were made before', async () => {
    const [free, own] = [await hostWithHarbour(), await hostWithHarbour()]
    const { records = memoryRecords() } = own
    const all: Records['all'] = (kind, unread) =>
      kind === 'reels' ? Promise.reject(closed(kind)) : records.all(kind, unread)
    Object.assign(own, { records: { ...records, all } })
    expect(await reelOf(own)).toBe(await reelOf(free))
  })
})

describe('keep_verdict, where some of what is kept cannot be read', () => {
  let host: ToolHost
  let own: ReturnType<typeof talk>
  beforeEach(async () => {
    host = hostOf({ library: libraryOf(DISK) })
    own = talk(host)
    await own.made('Harbour at six', HARBOUR)
  })
  const say = (args: JsonObject): Promise<string> => answerOf(keepVerdict, args, host)

  it.each([false, true])(
    'tells all else of what they said so far (all of it: %s)',
    async (isWhole) => {
      await say({ reject: ['organ'] })
      const turnedDown = await say({})
      await say({ of: 'harbour-at-six@1', wrong: ['narrow'] })
      const all = await say({})
      expect(all).toContain(`\n${turnedDown}\n`)
      const line = await lose(host, 'rejections', isWhole)
      expect(await say({})).toBe(all.replace(turnedDown, () => line))
    },
  )

  it.each([false, true])(
    'tells what they turned down all the same (all of it: %s)',
    async (isWhole) => {
      await say({ reject: ['organ'] })
      const turnedDown = await say({})
      await say({ of: 'harbour-at-six@1', wrong: ['narrow'] })
      const line = await lose(host, 'verdicts', isWhole)
      expect(await say({})).toBe(`${line}\n${turnedDown}`)
    },
  )

  it('tells what still counts of both, and what does not', async () => {
    const of = 'harbour-at-six@1'
    await say({ reject: ['organ'] })
    await say({ of, wrong: ['narrow'] })
    const all = await say({})
    await say({ reject: ['felt-piano'] })
    await say({ of, said: 'too loud', wrong: ['too loud'] })
    const said = await lose(host, 'verdicts', false, (its) => its.said === 'too loud')
    const turnedDown = await lose(host, 'rejections', false, ({ id }) => id === 'felt-piano')
    const list = '\nWhat they never want to hear again'
    expect(await say({})).toBe(`${said}\n${all.replace(list, () => `\n${turnedDown}${list}`)}`)
  })

  it('never says that nothing was answered yet where that is only not known', async () => {
    await say({ reject: ['organ'] })
    const line = await lose(host, 'rejections')
    expect(await say({})).toBe(line)
    await say({ of: 'harbour-at-six@1', wrong: ['narrow'] })
    const lines = [await lose(host, 'verdicts'), line]
    expect(await say({})).toBe(lines.join('\n'))
  })

  it('goes on telling what a library itself says, whatever is kept beside it', async () => {
    const [{ entry }] = (await host.library?.search({ named: 'Kick 1' }))?.hits ?? []
    await host.library?.correct(entry.id, { by: 'person', rejected: 'too short' })
    const turnedDown = await say({})
    expect(turnedDown).toContain('too short')
    const line = await lose(host, 'rejections', true)
    expect(await say({})).toBe(`${line}\n${turnedDown}`)
    const found = await answerOf(findSoundsTool, { text: 'kick', in: 'Kicks' }, host)
    expect(found).not.toContain(`- ${entry.id}`)
  })

  it('says of one thing what it knows, and that it is not all', async () => {
    const alone = await callTool(keepVerdict, { of: 'harbour-at-six@1' }, host)
    expect(alone.text).toContain('Nothing was said of harbour-at-six@1.')
    await say({ of: 'harbour-at-six@1', wrong: ['narrow'] })
    const all = (await say({ of: 'harbour-at-six@1' })).split('\n')
    const line = await lose(host, 'verdicts')
    expect((await say({ of: 'harbour-at-six@1' })).split('\n')).toEqual([line, all.at(-1)])
    // Of what nothing is known it says no more than that, and what the name leads to.
    const nowhere = await callTool(keepVerdict, { of: 'rain@1' }, host)
    expect(nowhere.text).toBe(`${line}\nThere is nothing named "rain@1". There is: harbour-at-six.`)
  })

  it('says so as well of what they heard in another folder, and has no more room with that', async () => {
    for (let n = 1; n <= 120; n += 1) await say({ of: 'harbour-at-six@1', said: `take ${n}` })
    const line = await lose(host, 'verdicts', false, ({ said }) => said === 'take 1')
    const there = { ...host, works: markedWorks('another-folder') }
    const told = async (of: string): Promise<string[]> =>
      (await answerOf(keepVerdict, { of }, there)).split('\n')
    const one = await told('harbour-at-six@1')
    expect(one.slice(0, 2)).toEqual([line, 'harbour-at-six@1 is not in this folder.'])
    const all = await told('harbour-at-six')
    expect(all.slice(0, 2)).toEqual([line, 'No version of harbour-at-six is in this folder.'])
    expect(all.join('\n').length).toBeLessThan(4200)
    expect(one.length).toBeGreaterThan(all.length)
  })

  it('keeps what they say now, and says that what they said before does not count', async () => {
    await say({ of: 'harbour-at-six@1', wrong: ['narrow'] })
    const line = await lose(host, 'verdicts')
    const [first, ...others] = (await say({ of: 'harbour-at-six@1', fine: ['one_bar'] })).split(
      '\n',
    )
    expect(first).toBe('Kept for harbour-at-six@1.')
    expect(others[0]).toBe(line)
    expect(others.length).toBeGreaterThan(1)
    expect(others.slice(1)).not.toContain(line)
  })

  it('goes by what they said last once all of it can be read again', async () => {
    const of = 'harbour-at-six@1'
    await say({ of, wrong: ['narrow'] })
    await say({ of, fine: ['narrow'] })
    const { records } = host
    await lose(host, 'verdicts')
    await say({ of, wrong: ['narrow'], said: 'it is narrow after all' })
    Object.assign(host, { records })
    const [, newest, ...others] = (await say({ of })).split('\n')
    expect(newest).toContain('"it is narrow after all" Wrong: "narrow".')
    expect(others[0]).toContain('Fine: "narrow".')
    expect(await say({})).toContain('\n- narrow: heard 1 time\n')
  })

  it('rejects and allows, and says first what does not count of what was rejected before', async () => {
    const calls: readonly JsonObject[] = [
      { reject: ['felt-piano'], said: 'too soft' },
      { allow: ['felt-piano'] },
    ]
    const free: string[] = []
    for (const call of calls) free.push(await say(call))
    await say({ reject: ['organ'] })
    const line = await lose(host, 'rejections')
    for (const [index, call] of calls.entries()) {
      expect(await say(call)).toBe(`${line}\n${free[index]}`)
    }
  })

  it('says of what they want back that it is left out again once what they said can be read', async () => {
    const names = ['organ', 'Kick Round', 'felt-piano']
    const free = await say({ allow: names })
    await say({ reject: names, said: 'never again' })
    const before = host.records
    const [entry] = (await host.library?.search({ named: 'Kick Round' }))?.hits ?? []
    const { id } = entry.entry
    await lose(host, 'rejections')
    const others = unreadSaid(
      'rejections',
      names.slice(2).map((name) => ({
        path: pathOf('rejections', ofWhat({ what: 'instrument', id: name })),
        why: 'newer',
      })),
    )
    // It is told for each by the call that brings it back, and of the third as of any other.
    const kick = `${id} "Kick Round"`
    expect((await say({ allow: ['organ', 'Kick Round'] })).split('\n')).toEqual([
      ...others,
      free.split('\n')[0],
      `${kick} is offered again.`,
      comesBack(
        'organ "Reed Organ"',
        ofWhat({ what: 'instrument', id: 'organ' }),
        '"allow":["organ"]',
      ),
      comesBack(kick, ofWhat({ what: 'sound', id }), '"allow":["Kick Round"]'),
    ])

    // So it is, and then it is offered for good.
    Object.assign(host, { records: before })
    const search = () => answerOf(findSoundsTool, { text: 'kick round' }, host)
    expect(await search()).toContain(`it was rejected: ${kick}`)
    expect(await say({ allow: ['Kick Round'] })).toBe(`${kick} is offered again.`)
    expect(await search()).toContain(`- ${kick}`)
  })

  it('says of what is offered again that what they said against it may not be known', async () => {
    const trial = await own.trial()
    await say({ of: trial.name, liked: ['1'], wrong: ['2'] })
    const line = await lose(host, 'verdicts')
    // They liked it in no trial that anybody can read, nor the other way round.
    const free = await say({ reject: ['felt-piano'] })
    expect(free).not.toContain(line)
    const again = (await say({ allow: ['felt-piano'] })).split('\n')
    expect(again.filter((each) => each === line)).toHaveLength(1)
  })

  it.each([false, true])(
    'says of what they choose in a trial that what they turned down may not be known (all of it: %s)',
    async (isWhole) => {
      const { name: of } = await own.trial()
      await say({ reject: ['organ'] })
      const [first, ...others] = (await say({ of, liked: ['1'] })).split('\n')
      const line = await lose(host, 'rejections', isWhole)
      expect((await say({ of, liked: ['1'] })).split('\n')).toEqual([first, line, ...others])
      if (isWhole) return
      // A call that rejects or allows something as well has said what cannot be read of that.
      const { message } = newer('rejections', ofWhat({ what: 'instrument', id: 'organ' }))
      const onSounds: readonly JsonObject[] = [{ reject: ['sub-bass'] }, { allow: ['organ'] }]
      for (const more of onSounds) {
        expect((await say({ of, liked: ['1'], ...more })).split(message)).toHaveLength(2)
      }
    },
  )

  it('fails where nothing could be kept, or where all of it is asked for', async () => {
    await say({ of: 'harbour-at-six@1', wrong: ['narrow'] })
    await say({ reject: ['organ'] })
    await lose(host, 'verdicts', true)
    const { text, failed } = await callTool(keepVerdict, { of: 'harbour-at-six@1' }, host)
    expect([failed, text]).toEqual([true, `keep_verdict failed: ${closed('verdicts').message}`])
    await lose(host, 'rejections', true)
    const again = await callTool(keepVerdict, { allow: ['organ'] }, host)
    expect([again.failed, again.text]).toEqual([
      true,
      expect.stringContaining(closed('verdicts').message) as string,
    ])
  })
})

describe('keep_verdict, where they answered a blind reel while what its places were could not be read', () => {
  /** A talk with such a reel, and what has nobody be able to say what its places were, or has them know it again. */
  async function blind() {
    const its = talk(hostOf())
    await its.made('Harbour at six', HARBOUR)
    await its.blindReel()
    const { records = memoryRecords() } = its.host
    const get: Records['get'] = (kind, name) =>
      kind === 'reels' ? Promise.reject(newer(kind, name)) : records.get(kind, name)
    return {
      ...its,
      lose: () => Object.assign(its.host, { records: { ...records, get } }),
      find: () => Object.assign(its.host, { records }),
    }
  }
  const again = (call: JsonObject): string =>
    `what each place was could not be read when they answered, and can be now. Send this again: ${JSON.stringify(call)}`
  const some = (call: JsonObject): string => `Not all of that counts yet: ${again(call)}`
  const one = (call: JsonObject): string =>
    `1 blind reel they answered does not count here: ${again(call)}`

  it('says how it is sent again once that can be read, and then it counts', async () => {
    const { told, lose, find } = await blind()
    lose()
    await told({ of: NAME, yes: [2], unsure: [1] })
    await told({ of: NAME, no: [3] })
    find()
    const call = { of: NAME, yes: [2], no: [3], unsure: [1] }
    expect(await told({})).toEqual([one(call)])
    const [line, open] = (await told({ of: NAME })).slice(-2)
    expect(line).toBe(some(call))
    expect(open).toMatch(/^None of its places has an answer yet: 1, 2 and 3 are open\. /)

    expect(await told(call)).toContain('Now it can be told what each place was:')
    expect(await told({})).toEqual([
      'In blind reels they said yes to what was spoilt 1 time in 1 and to what the report speaks of 0 times in 1.',
    ])
    expect((await told({ of: NAME })).join()).not.toContain('Not all of that counts')
  })

  it('says so beside what else cannot be read of what they said', async () => {
    const { host, told, lose: loseReel } = await blind()
    await told({ of: 'harbour-at-six@1', wrong: ['narrow'] })
    loseReel()
    await told({ of: NAME, yes: [2], no: [1, 3] })
    const line = await lose(host, 'verdicts', false, ({ of }) => of !== NAME)
    expect(await told({})).toEqual([
      line,
      expect.stringMatching(
        /^1 blind reel they answered does not count here: ".*" was written by /,
      ),
    ])
  })

  it('names what they answered last of each place, and nothing that counts', async () => {
    const { told, lose, find } = await blind()
    await told({ of: NAME, yes: [3] })
    lose()
    await told({ of: NAME, no: [2, 3] })
    await told({ of: NAME, no: [1] })
    find()
    await told({ of: NAME, unsure: [2] })
    const call = { of: NAME, no: [1, 3] }
    expect(await told({})).toEqual([
      one(call),
      `A blind reel counts once each of its places has an answer. Still open: ${NAME} at 1.`,
    ])
    const [line, open] = (await told({ of: NAME })).slice(-2)
    expect(line).toBe(some(call))
    expect(open).toMatch(/^Of its places 2 and 3 have answers, and 1 is open\. /)
  })

  it('says it of that one alone where they answered another one as well', async () => {
    const { blindReel, told, lose, find } = await blind()
    const { name } = await blindReel()
    expect(name).not.toBe(NAME)
    await told({ of: NAME, yes: [2] })
    lose()
    await told({ of: name, yes: [3] })
    find()
    const lines = await told({})
    expect(lines.filter((line) => line.includes('again'))).toEqual([one({ of: name, yes: [3] })])
  })

  it('says nothing of it where they could not tell, or knew by then what each place was', async () => {
    const answers: readonly JsonObject[] = [{ unsure: [1] }, { yes: [2], no: [1, 3] }]
    for (const before of answers) {
      const { told, lose, find } = await blind()
      await told({ of: NAME, ...before })
      const all = [await told({}), (await told({ of: NAME })).at(-1)]
      lose()
      await told({ of: NAME, ...before })
      find()
      expect([await told({}), (await told({ of: NAME })).at(-1)]).toEqual(all)
      expect((await told({ of: NAME })).join()).not.toContain('Not all of that counts')
    }
  })

  it('has nobody send it for another one that has its name since', async () => {
    const { host, told, lose, find } = await blind()
    lose()
    await told({ of: NAME, yes: [2], no: [1, 3] })
    find()
    const later = talk({ ...host, works: memoryWorks() })
    await later.made('Harbour at six', HARBOUR)
    await later.blindReel({ ...TRUTH, when: new Date(Date.now() + 1000).toISOString() })
    const calls: readonly JsonObject[] = [{}, { of: NAME }]
    for (const args of calls) {
      expect((await later.told(args)).join()).not.toContain('Send this again')
    }
  })
})

describe('keep_verdict, where the recordings cannot be read that a report was told beside', () => {
  const OF = 'harbour-at-six@1'
  const open = (codes: string, does = 'that does', it = 'it'): string =>
    `Whether the report said ${codes} is not known until that can be read, so ${does} not count. Send ${it} again then.`

  it.each(LOST_BESIDE)(
    'counts nothing as missed that the report can have said, nor as no answer: $what',
    async ({ lose }) => {
      const { host, told, labels } = await talkOfBoomy()
      const line = lose(host)
      expect(await told({ of: OF, wrong: ['lopsided'] })).toEqual([
        `Kept for ${OF}.`,
        line,
        open('lopsided'),
      ])
      expect(await labels()).toEqual(['+lopsided aside'])
      expect(await told({ of: OF, fine: ['too_peaky', 'lopsided'] })).toEqual([
        `Kept for ${OF}.`,
        line,
        open('too_peaky and lopsided', 'they do', 'them'),
      ])
      expect(await labels()).toEqual(['-too_peaky aside', '-lopsided aside'])
      expect((await told({})).join('\n')).not.toMatch(/did not say|Each code counts/)
    },
  )

  it.each(LOST_BESIDE)('counts all else that they say, and says so: $what', async ({ lose }) => {
    const { host, told, labels } = await talkOfBoomy()
    const line = lose(host)
    // No recordings change whether the report says these, and it says the last beside an even mix too.
    const words = { wrong: ['low_thirds', 'hidden_part'], fine: ['silent_part', 'narrow'] }
    expect((await told({ of: OF, ...words })).slice(0, 6)).toEqual([
      `Kept for ${OF}.`,
      line,
      'The report was right about hidden_part of "bass" and hidden_part of "strings".',
      'They heard low_thirds, which the report did not say: it missed that.',
      'They did not hear narrow, which the report said.',
      'The report did not say silent_part, so there is nothing to answer in that.',
    ])
    expect(await labels()).toEqual([
      ...['+low_thirds', '+hidden_part bass told', '+hidden_part strings told'],
      ...['-silent_part', '-narrow told'],
    ])
  })

  it.each(LOST_BESIDE)(
    'counts it once it is sent again where that can be read: $what',
    async ({ lose }) => {
      const { host, told } = await talkOfBoomy()
      const { records } = host
      const words = { of: OF, wrong: ['lopsided'] }
      lose(host)
      await told(words)
      Object.assign(host, { records })
      expect(await told(words)).toContain('The report was right about lopsided.')
      expect(await told({})).toContain(
        'What the reports said was right 1 of 1 time. Each code counts once for each version:',
      )
    },
  )

  it.each(LOST_BESIDE)('takes back what they said before all the same: $what', async ({ lose }) => {
    const { host, made, told, labels } = await talkOfBoomy()
    await told({ of: OF, wrong: ['lopsided', 'too_peaky'] })
    const line = lose(host)
    expect(await told({ of: OF, fine: ['lopsided', 'dark'] })).toEqual([
      `Kept for ${OF}.`,
      line,
      'That takes back what they said before: lopsided.',
      open('dark'),
    ])
    expect(await labels()).toEqual(['-lopsided', '-dark aside'])
    // Of a later version it takes off the lesson.
    const { name } = await made('Harbour at six', BOOMY)
    await host.records?.keep('beside', name, {})
    expect(await told({ of: name, fine: ['too_peaky'] })).toContain(
      `That takes off the lesson from what they said of ${OF}: too_peaky.`,
    )
  })

  it('counts all of it where they were forgotten: that they are gone is known', async () => {
    const { host, told, labels } = await talkOfBoomy()
    await host.records?.drop('profiles', 'late pianos')
    expect((await told({ of: OF, wrong: ['lopsided'] })).slice(0, 2)).toEqual([
      `Kept for ${OF}.`,
      'They heard lopsided, which the report did not say: it missed that.',
    ])
    expect(await labels()).toEqual(['+lopsided'])
  })

  it.each(LOST_BESIDE)(
    'says so of words on a reel that was cut from it: $what',
    async ({ lose }) => {
      const { host, reel, told, labels } = await talkOfBoomy()
      await reel()
      const line = lose(host)
      // What its places ask about is what the report said, whatever that says now.
      expect(
        (await told({ of: NAME, yes: [1], no: [2], wrong: ['lopsided'] })).slice(0, 6),
      ).toEqual([
        `Kept for ${NAME}, which was cut from ${OF}.`,
        line,
        'The report was right about hidden_part of "bass" (place 1).',
        'They did not hear narrow (place 2), which the report said.',
        '3 and 4 have no answer yet: one they cannot tell goes to "unsure".',
        open('lopsided'),
      ])
      expect(await labels()).toEqual(['+lopsided aside', '+hidden_part bass told', '-narrow told'])
    },
  )
})

describe('label_sound, where what was turned down cannot be read', () => {
  /** A kick that the person turned down twice over: its label says so, and so does a record. */
  async function kick() {
    const host = hostOf({ library: libraryOf(DISK) })
    const [{ entry }] = (await host.library?.search({ named: 'Kick Round' }))?.hits ?? []
    await answerOf(keepVerdict, { reject: [entry.id], said: 'too short' }, host)
    const back = { sound: entry.id, person: true, rejected: null }
    const labelled = () => host.library?.get(entry.id)?.rejected
    expect(labelled()?.value).toBe('too short')
    return { host, id: entry.id, labelled, take: () => callTool(labelSound, back, host) }
  }

  it.each<[string, string[], boolean]>([
    ['its record', [], false],
    ['its record and that of another one', ['organ'], false],
    ['any of them', [], true],
  ])(
    'changes the label, and says that it is left out again once this can be read: %s',
    async (_, others, isWhole) => {
      const free = await kick()
      const own = await kick()
      const [name] = (await own.host.records?.all('rejections'))?.map((each) => each.name) ?? []
      if (others.length > 0) await answerOf(keepVerdict, { reject: others }, own.host)
      const line = await lose(own.host, 'rejections', isWhole)
      const paths = others.map((id) => pathOf('rejections', ofWhat({ what: 'instrument', id })))
      const [is, wouldBe] = [await own.take(), await free.take()]
      expect(is.failed).toBeUndefined()
      expect(own.labelled()).toBeUndefined()
      const again = '"rejected":null'
      const still = isWhole
        ? [
            line,
            // Why that is so is in that line already.
            `It is left out again once what was kept against it can be read. Then send ${again} again.`,
          ]
        : [
            ...unreadSaid(
              'rejections',
              paths.map((path) => ({ path, why: 'newer' })),
            ),
            comesBack('It', name, again),
          ]
      const lines = is.text.split('\n')
      const at = lines.indexOf(still[0])
      expect(lines.slice(at, at + still.length)).toEqual(still)
      const without = [...lines.slice(0, at), ...lines.slice(at + still.length)]
      expect(without).toEqual(wouldBe.text.split('\n'))
    },
  )

  it('says why a rejection could not be taken away that can be read', async () => {
    const { host, id, labelled, take } = await kick()
    const why = `"${pathOf('rejections', 'it')}" cannot be written: the system says EROFS. See to that, then ask again.`
    Object.assign(host, {
      records: { ...host.records, drop: () => Promise.reject(new Error(why)) },
    })
    const { text, failed } = await take()
    expect([failed, labelled()]).toEqual([undefined, undefined])
    const at = text.split('\n').indexOf(why)
    expect(text.split('\n')[at + 1]).toMatch(/^It was rejected .*"too short".* is still left out\./)
    expect(text).toContain(`{"allow":["${id}"]}`)
  })

  it('says so as well where the sound is gone by now', async () => {
    const { host, id, take } = await kick()
    const line = await lose(host, 'rejections')
    const why = line.slice(line.indexOf('"'))
    Object.assign(host, { library: { ...host.library, correct: () => Promise.resolve(undefined) } })
    const { text, failed } = await take()
    const gone = `${id} is not in the library any more. What you said of it is kept, for when it is there again.`
    expect([failed, text]).toEqual([true, `${gone} ${why}`])
  })

  it('changes nothing where it cannot know what the person said against it', async () => {
    const { host, id } = await kick()
    // Another library has the sound, and none of what was said of it there.
    const library = libraryOf(DISK)
    await library.refresh()
    const anew = { ...host, library }
    await lose(anew, 'rejections', true)
    const { text, failed } = await callTool(labelSound, { sound: id, rejected: null }, anew)
    expect([failed, text]).toEqual([true, `label_sound failed: ${closed('rejections').message}`])
  })
})
