// One person and several folders. What they say is kept by them, in one home,
// and what is made by a folder. So another piece can have the title of this one,
// a folder is moved and copied, and a number is given again once a version was
// thrown away. A word is of the very piece that they heard all the same: it is
// told to whoever goes on with that one as said of it, and to nobody else.

import {
  cp,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  realpath,
  rename,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { readAssetsFromSource } from '../../headless/__tests__/support'
import { hostOf } from '../../headless/__tests__/tools-support'
import { soundOf, workOf } from '../../headless/__tests__/works-cases'
import { type JsonObject } from '../../core/json'
import { digestIn, verdictsRead, writeVerdict } from '../../headless/listening/verdicts'
import { saidOfVersions, toldBefore } from '../../headless/tools/heard'
import { type ToolHost } from '../../headless/tools/host'
import { keepVerdict } from '../../headless/tools/keep-verdict'
import { makeMusic } from '../../headless/tools/make-music'
import { callTool, type HeadlessTool } from '../../headless/tools/tool'
import { type KeptWork } from '../../headless/tools/works'
import { OutputFolder } from '../output'
import { diskRecords } from '../records'

// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 30_000 })
beforeAll(readAssetsFromSource)

/** A folder of the test's own, in which all the others lie, and the home of the one who listens. */
let base: string
let home: string

const DAY_MS = 24 * 60 * 60 * 1000

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-14T18:00:00Z') })
  base = await realpath(await mkdtemp(join(tmpdir(), 'live-mix-folders-')))
  home = join(base, 'home')
})

afterEach(async () => {
  vi.useRealTimers()
  await rm(base, { recursive: true })
})

const TITLE = 'Main theme'
const LONG = 'it is too long'
const SHORT = 'the phrases are cut too short'

const AGAIN = 'This piece does again what they called wrong:'
const OWN = 'What they called wrong in this piece before:'
const ELSEWHERE = 'What they called wrong in a piece of this title that was made in another folder:'
const OTHERS = 'What they called wrong in others, the nearest to this one first:'
const LIKED = 'What they liked in this piece, to be kept:'
const LIKED_ELSEWHERE = 'What they liked in a piece of this title that was made in another folder:'
const LIKED_OTHERS = 'What they liked in others:'
const HEADS = [AGAIN, OWN, ELSEWHERE, OTHERS, LIKED, LIKED_ELSEWHERE, LIKED_OTHERS]

/** What is told of `words`, said of a version of the piece: here, or in another folder. */
const said = (words: string, version: number, isElsewhere = false): string =>
  `"${words}" of main-theme, last said of main-theme@${version}${isElsewhere ? ' in another folder' : ''}`
/** The same of one that the next is not made from: it is gone, or in another folder that has the piece. */
const apart = (words: string, version: number): string =>
  `${said(words, version)}, which this one is not made from`
/** The same where they heard a later one since, and were silent on it. */
const silent = (words: string, version: number, later: number): string =>
  `${said(words, version)}, not said again of main-theme@${later}`

/** A piece of one part. How many bars it has tells it from any other. */
const pieceOf = (title: string, play = 'C4:4', bars = 1): JsonObject => ({
  ...{ title, tempo: 240, parts: { keys: { sound: 'felt-piano' } } },
  sections: { A: { bars, play: { keys: play } } },
})

/** One folder of theirs, and what is done in it. */
function at(folder: string) {
  const host: ToolHost = {
    ...hostOf(),
    works: new OutputFolder(join(base, folder), '0.1.0'),
    records: diskRecords(home),
  }
  const call = async (tool: HeadlessTool, args: JsonObject): Promise<string> => {
    const { text, failed } = await callTool(tool, args, host)
    if (failed) throw new Error(text)
    return text
  }
  const told = async (args: JsonObject): Promise<Record<string, string[]>> => {
    const lines = (await call(makeMusic, { ...args, check: true })).split('\n')
    return Object.fromEntries(
      HEADS.flatMap((head) => {
        const from = lines.indexOf(head) + 1
        if (from === 0) return []
        const to = lines.findIndex((line, n) => n >= from && !line.startsWith('- '))
        return [[head, lines.slice(from, to).map((line) => line.slice(2))]]
      }),
    )
  }
  return {
    host,
    /** Keeps the next version of a title, whose report says that it is narrow. Its number tells it from every other one. */
    make: (number: number, title = TITLE): Promise<KeptWork> =>
      host.works.keep(workOf(title, number), [soundOf(number)]),
    /** What they say of what they heard, on another evening than what they said before. */
    hears: (args: JsonObject): Promise<string> => {
      vi.setSystemTime(Date.now() + DAY_MS)
      return call(keepVerdict, args)
    },
    /** What whoever makes a piece of this title is told of all that, under each head that is there. */
    before: (title = TITLE, play = 'C4:4') => told({ piece: pieceOf(title, play) }),
    /** The same for whoever makes the next one from a version that is there. */
    beforeFrom: (version: number) =>
      told({ from: `main-theme@${version}`, change: { tempo: 200 } }),
    /** Takes a version away with all of its files, as a person does. */
    throwAway: async (version: number): Promise<void> => {
      const shelf = join(base, folder, 'main-theme')
      const files = (await readdir(shelf)).filter((file) =>
        file.startsWith(`main-theme@${version}.`),
      )
      expect(files).not.toEqual([])
      for (const file of files) await rm(join(shelf, file))
    },
  }
}

/** Makes what they said look as it was kept before a verdict had the mark of its folder. */
async function unmarked(): Promise<void> {
  for (const file of await readdir(join(home, 'verdicts'))) {
    const path = join(home, 'verdicts', file)
    const its = JSON.parse(await readFile(path, 'utf8')) as { record: JsonObject }
    // What is undefined is not written.
    const record = { ...its.record, folder: undefined }
    await writeFile(path, JSON.stringify({ ...its, record }))
  }
}

describe('two pieces of one title, in two folders', () => {
  it('are two: what was said of the one is told to the other as said of another piece', async () => {
    const [a, b] = [at('a'), at('b')]
    await a.make(1)
    await a.hears({ of: 'main-theme@1', wrong: [LONG], liked: ['the slow start'] })
    expect(await a.before()).toEqual({
      [OWN]: [said(LONG, 1)],
      [LIKED]: ['main-theme@1: "the slow start"'],
    })
    // The second folder has nothing in it yet, and then a piece of its own.
    const told = {
      [ELSEWHERE]: [said(LONG, 1, true)],
      [LIKED_ELSEWHERE]: ['main-theme@1 in another folder: "the slow start"'],
    }
    expect(await b.before()).toEqual(told)
    await b.make(2)
    expect(await b.before()).toEqual(told)
    // To a piece of another title both are others.
    await b.hears({ of: 'main-theme@1', wrong: ['it is dull'] })
    expect(await b.before('Night ferry')).toEqual({
      [OTHERS]: [said('it is dull', 1), said(LONG, 1, true)],
      [LIKED_OTHERS]: told[LIKED_ELSEWHERE],
    })
  })

  it('are each told what was said of themselves, whatever was called fine in the other', async () => {
    for (const [one, other] of [
      ['a', 'b'],
      ['c', 'd'],
    ]) {
      const [first, second] = [at(one), at(other)]
      await first.make(1)
      await second.make(2)
      await first.hears({ of: 'main-theme@1', wrong: [LONG] })
      expect(await second.hears({ of: 'main-theme@1', fine: [LONG] })).toContain(
        `By that it is no lesson for other pieces any more: "${LONG}". Of main-theme it stands, last said of main-theme@1 in another folder, until they say so of that one.`,
      )
      // In the very same words it is off for every other piece, as between two titles. The one it was said of has it still.
      expect(await second.before()).toEqual({})
      expect(await first.before()).toEqual({ [OWN]: [said(LONG, 1)] })
      expect(await second.hears({})).not.toContain('stand by')
      expect(await first.hears({})).toContain(`\n"${LONG}" of main-theme alone, said once.`)
      await first.hears({ of: 'main-theme@1', fine: [LONG] })
      expect(await first.before()).toEqual({})
    }
  })

  it('keep a complaint each under one code, where a word on the report of the one is none on the other', async () => {
    const [a, b] = [at('a'), at('b')]
    await a.make(1)
    await b.make(2)
    await a.hears({ of: 'main-theme@1', wrong: ['narrow'] })
    // Its own report says it as well, and they do not hear it there.
    expect(await b.hears({ of: 'main-theme@1', fine: ['narrow'] })).not.toContain('takes off')
    expect(await a.before()).toEqual({ [OWN]: [said('narrow', 1)] })
    expect(await b.before()).toEqual({ [ELSEWHERE]: [said('narrow', 1, true)] })
  })

  it('are held to what both of them can be measured by', async () => {
    const [a, b] = [at('a'), at('b')]
    /** They say it of a new version, as it is kept where that has a part by this name. */
    const isShort = async (
      { host, make }: typeof a,
      about: string,
      day: number,
      title = TITLE,
    ): Promise<void> => {
      const work = await make(day, title)
      await writeVerdict(diskRecords(home), work, {
        ...{ of: work.name, kind: 'piece', title, work: work.name, digest: digestIn(work) },
        ...{ folder: await host.works.mark?.(), when: `2026-12-1${day}T18:00:00.000Z`, turn: day },
        labels: [{ words: SHORT, about, heard: true, told: false }],
      })
    }
    const cut = 'C4:0.25 r:0.75 E4:0.25 r:0.75'
    await isShort(a, 'keys', 1)
    const { [AGAIN]: broken = [], ...rest } = await b.before(TITLE, cut)
    expect(broken).toHaveLength(1)
    expect(broken[0]).toContain('last said of main-theme@1 in another folder, and')
    expect(rest).toEqual({})
    // Where it is not so in the piece in hand there is nothing to tell.
    expect(await b.before()).toEqual({})
    // They said it of the one here as well, of a part of that role that is gone: that makes no third one of both.
    await isShort(b, 'piano', 2)
    const inWords = `"${SHORT}" of piano, last said of main-theme@1`
    expect(await b.before(TITLE, cut)).toEqual({ [AGAIN]: broken, [OWN]: [inWords] })
    // Of a part that is there it is told of each.
    await isShort(b, 'keys', 3)
    const { [AGAIN]: both = [] } = await b.before(TITLE, cut)
    expect(both.map((line) => line.includes(' in another folder, and'))).toEqual([false, true])
    // Said of a piece of another title as well, it is no lesson of this title alone.
    await isShort(a, 'keys', 4, 'Night ferry')
    const { [AGAIN]: more = [] } = await b.before(TITLE, cut)
    expect(more).toEqual([...both, expect.stringContaining('last said of night-ferry@1') as string])
  })

  it('are two works where all that was said is counted, and each is named with where it is', async () => {
    const [a, b] = [at('a'), at('b')]
    await a.make(1)
    await b.make(2)
    await a.hears({ of: 'main-theme@1', wrong: [LONG], liked: ['the start'] })
    await b.hears({ of: 'main-theme@1', wrong: ['it is dull'], liked: ['the end'] })
    const score = await a.hears({})
    expect(score).toContain('They spoke of 2 works.')
    expect(score).toContain(
      `- main-theme@1 in another folder: "it is dull"\n- main-theme@1: "${LONG}"`,
    )
    expect(score).toContain(
      '- main-theme@1 in another folder: "the end"\n- main-theme@1: "the start"',
    )
  })
})

describe('what is asked of them, and how a word is taken back', () => {
  /** What there still is to be answered, and how what they said goes. */
  const asked = 'No answer yet to narrow in main-theme@1'
  const off = `If they say it is fine now: keep_verdict {"of":"main-theme@1","fine":["${LONG}"]}`
  const others = 'The same in "fine" of another piece can end it for all but this one.'

  it('is on what is here alone, and on nothing that only has its name', async () => {
    const [a, b] = [at('a'), at('b')]
    await a.make(1)
    await a.hears({ of: 'main-theme@1', wrong: [LONG] })
    const own = await a.hears({})
    expect(own).toContain(asked)
    expect(own).toContain(`\n"${LONG}" of main-theme, said once. ${off}.\n`)
    // In a folder with nothing in it, and then beside another piece of that name.
    const before = await b.hears({})
    expect(before).not.toContain('No answer yet')
    expect(before).toContain(
      `said once. main-theme@1 is not in this folder. ${off} in the folder it is in. ${others}`,
    )
    await b.make(2)
    const beside = await b.hears({})
    expect(beside).not.toContain('No answer yet')
    expect(beside).toContain(
      `said once. What is called main-theme@1 here is not the one they heard. ${off} in the folder of that one. ${others}`,
    )
  })

  it('is told by its name also of a piece that is in another folder, with that it is not here', async () => {
    const [a, b] = [at('a'), at('b')]
    for (const number of [1, 2]) await a.make(number)
    await a.hears({ of: 'main-theme@1', wrong: [LONG] })
    await a.hears({ of: 'main-theme@2', said: 'better' })
    const [first, second] = [`- 2026-12-15: Wrong: "${LONG}".`, '- 2026-12-16: "better"']
    const told = (lacks: string, name: string, ...lines: readonly string[]): string =>
      [lacks, `What they said of ${name} so far, the newest first:`, ...lines].join('\n')
    const isTold = async (): Promise<void> => {
      expect(await b.hears({ of: 'main-theme@1' })).toBe(
        told('main-theme@1 is not in this folder.', 'main-theme@1', first),
      )
      for (const of of [TITLE, 'main-theme']) {
        expect(await b.hears({ of })).toBe(
          told(
            ...(['No version of main-theme is in this folder.', 'main-theme'] as const),
            second.replace(':', ', of main-theme@2:'),
            first.replace(':', ', of main-theme@1:'),
          ),
        )
      }
    }
    // In a folder with nothing in it, then beside something else, and then where it is written again and not made yet.
    await isTold()
    await b.make(3, 'Night ferry')
    await isTold()
    await b.host.works.draft({ kind: 'piece', title: TITLE, document: {} })
    await isTold()
    // Of another piece of that name which is here they said nothing, and its second version is the other one still.
    await b.make(4)
    expect(await b.hears({ of: 'main-theme@1' })).toMatch(
      /^Nothing was said of main-theme@1\. Send /,
    )
    expect(await b.hears({ of: 'main-theme@2' })).toBe(
      told('main-theme@2 is not in this folder.', 'main-theme@2', second),
    )
  })

  it('is not on what has the number of a version by now that was thrown away', async () => {
    const a = at('a')
    await a.make(1)
    await a.make(2)
    await a.hears({ of: 'main-theme@2', wrong: [LONG] })
    await a.throwAway(2)
    expect((await a.make(3)).name).toBe('main-theme@2')
    const score = await a.hears({})
    expect(score).not.toContain('No answer yet')
    // It is what was made since they said it, as whatever comes after it is, so a word on it counts by now.
    const isFineNow = { of: 'main-theme@2', fine: [LONG] }
    expect(score).toContain(
      `said once. If they say it is fine now: keep_verdict ${JSON.stringify(isFineNow)}.\n`,
    )
    expect(await a.before()).toEqual({ [OWN]: [`${said(LONG, 2)}, 1 render since`] })
    await a.make(4)
    expect(await a.before()).toEqual({ [OWN]: [`${said(LONG, 2)}, 2 renders since`] })
    await a.throwAway(3)
    expect(await a.hears(isFineNow)).toContain('That takes off')
    expect(await a.before()).toEqual({})
  })
})

describe('a piece that stays the one they heard', () => {
  it('is that one where its folder has another name or another place by now', async () => {
    const a = at('a')
    for (const number of [1, 2, 3]) {
      await a.make(number)
      await a.hears({ of: `main-theme@${number}`, wrong: [`fault ${number}`] })
    }
    // What was thrown away before that went with it.
    await a.throwAway(3)
    await rename(join(base, 'a'), join(base, 'moved'))
    const [here, gone] = [silent('fault 2', 2, 3), apart('fault 3', 3)]
    expect(await at('moved').before()).toEqual({
      [OWN]: [here, `${silent('fault 1', 1, 3)}, 1 render since`, gone],
    })
    // What they say from now on is of the folder where it is now.
    await at('moved').hears({ of: 'main-theme@2', fine: ['fault 1'] })
    expect(await at('moved').before()).toEqual({ [OWN]: [here, gone] })
  })

  it('is that one in both places where a person made a copy of it', async () => {
    const [a, b] = [at('a'), at('b')]
    await a.make(1)
    await a.hears({ of: 'main-theme@1', wrong: [LONG] })
    await b.make(5, 'Low tide')
    await cp(join(base, 'a', 'main-theme'), join(base, 'b', 'main-theme'), { recursive: true })
    for (const each of [a, b]) expect(await each.before()).toEqual({ [OWN]: [said(LONG, 1)] })
  })

  it('is that one where it is reached by a link', async () => {
    const a = at('a')
    await a.make(1)
    await a.make(2)
    await symlink(join(base, 'a'), join(base, 'link'))
    await at('link').hears({ of: 'main-theme@1', wrong: [LONG] })
    await a.throwAway(1)
    await a.throwAway(2)
    await a.make(3)
    for (const each of [a, at('link')]) {
      expect(await each.before()).toEqual({ [OWN]: [`${said(LONG, 1)}, 1 render since`] })
    }
  })

  it('is in the same folder before anything is kept there and after that', async () => {
    await mkdir(join(base, 'work'))
    await symlink(join(base, 'work'), join(base, 'link'))
    // The folder that it will lie in is not there yet either.
    const both = ['work/new/music', 'link/new/music'].map(at)
    const marks = (): Promise<(string | undefined)[]> =>
      Promise.all(both.map(async ({ host }) => host.works.mark?.()))
    const before = await marks()
    await both[0].make(1)
    expect(new Set([...before, ...(await marks())]).size).toBe(1)
    expect(await at('music').host.works.mark?.()).not.toBe(before[0])
  })

  it('has what they said of a version that was thrown away, also once its number is given again', async () => {
    const a = at('a')
    await a.make(1)
    await a.make(2)
    await a.hears({ of: 'main-theme@2', fine: ['narrow'], wrong: [LONG] })
    const fine = async ({ name, report, variations }: KeptWork): Promise<string | undefined> => {
      const { saidNo } = await toldBefore(name, a.host, { report, variations })
      return saidNo?.(report.remarks[0])
    }
    await a.throwAway(2)
    const again = await a.make(3)
    expect(again.name).toBe('main-theme@2')
    // By its number alone it would be read as the one that the report is on.
    expect(await fine(again)).toBe('main-theme@2 (thrown away since)')
    expect(await fine(await a.make(4))).toBe('main-theme@2')
    expect(await a.before()).toEqual({ [OWN]: [`${said(LONG, 2)}, 2 renders since`] })
    // Another folder comes to that number by itself, with a piece that they never heard.
    const b = at('b')
    await b.make(5)
    const { name, report, variations } = await b.make(6)
    const { saidNo } = await toldBefore(name, b.host, { report, variations })
    expect([name, saidNo?.(report.remarks[0])]).toEqual(['main-theme@2', undefined])
  })

  it('has no part in what they said of another one beside it', async () => {
    const a = at('a')
    await a.make(1)
    await a.make(2, 'Low tide')
    for (const of of ['main-theme@1', 'low-tide@1']) await a.hears({ of, fine: ['narrow'] })
    const { its } = await verdictsRead(a.host)
    const own = await saidOfVersions('low-tide@1', its, a.host.works)
    expect(own.map(({ of }) => of)).toEqual(['low-tide@1'])
  })
})

describe('one piece, on both sides of a change of its folder', () => {
  const DRAGS = 'it drags'
  const move = async (): Promise<string> => {
    await rename(join(base, 'a'), join(base, 'moved'))
    return 'moved'
  }
  const copy = async (): Promise<string> => {
    await cp(join(base, 'a'), join(base, 'copy'), { recursive: true })
    return 'copy'
  }
  const mark = async (): Promise<string> => {
    await unmarked()
    return 'a'
  }

  it.each<[string, () => Promise<string>]>([
    ['before a verdict had the mark of it, and since', mark],
    ['before it was moved, and after that', move],
    ['in it, and in a copy of it', copy],
  ])('is one work, seen from any other folder: %s', async (_, change) => {
    const a = at('a')
    await a.make(1)
    await a.hears({ of: 'main-theme@1', wrong: [LONG, DRAGS, 'narrow'] })
    const now = at(await change())
    await now.make(2)
    await now.hears({ of: 'main-theme@2', wrong: [DRAGS], fine: ['narrow'] })
    expect(await now.before()).toEqual({
      [OWN]: [said(DRAGS, 2), `${silent(LONG, 1, 2)}, 1 render since`],
    })
    // What they took back there is told nowhere, and what they said twice is no lesson of two pieces.
    const told = [
      said(DRAGS, 2, true),
      `${said(LONG, 1, true)}, not said again of main-theme@2 there`,
    ]
    const other = at('other')
    expect(await other.before()).toEqual({ [ELSEWHERE]: told })
    expect(await other.before('Night ferry')).toEqual({ [OTHERS]: told })
    const score = await other.hears({})
    expect(score).toContain('They spoke of 2 versions of 1 work.')
    expect(score).toContain(`"${DRAGS}" of main-theme, said of 2 versions.`)
    expect(score).toContain(
      '1 matter they spoke of again and no longer call wrong: "narrow" (main-theme@1 in another folder).',
    )
  })

  it('has in the folder it was copied from what they said of it in the copy', async () => {
    const a = at('a')
    await a.make(1)
    await a.hears({ of: 'main-theme@1', wrong: [LONG, DRAGS] })
    const b = at(await copy())
    await b.make(2)
    await b.hears({ of: 'main-theme@2', wrong: [SHORT], fine: [DRAGS] })
    expect(await a.before()).toEqual({ [OWN]: [silent(LONG, 1, 2), apart(SHORT, 2)] })
  })

  it.each<[string, (now: ReturnType<typeof at>) => Promise<unknown>, string]>([
    [
      'they spoke of it again before that',
      (now) => now.hears({ of: 'main-theme@2', said: 'nice' }),
      `${silent(LONG, 1, 2)}, 1 render since`,
    ],
    [
      'it came with something else that they heard',
      () => Promise.resolve(),
      `${said(LONG, 1)}, 1 render since`,
    ],
  ])(
    'is that one in a moved folder, once what they heard of it is thrown away, where %s',
    async (_, then, told) => {
      const a = at('a')
      for (const number of [1, 2, 3]) await a.make(number)
      await a.make(4, 'Low tide')
      await a.hears({ of: 'main-theme@1', wrong: [LONG], fine: ['narrow'] })
      await a.hears({ of: 'low-tide@1', said: 'nice' })
      const now = at(await move())
      await then(now)
      await now.throwAway(1)
      await now.throwAway(2)
      expect(await now.before()).toEqual({ [OWN]: [told] })
      // Its report does not say again what they said is fine either.
      const { name, report, variations } = await now.make(5)
      const { saidNo } = await toldBefore(name, now.host, { report, variations })
      expect([name, saidNo?.(report.remarks[0])]).toEqual(['main-theme@4', 'main-theme@1'])
    },
  )

  it('is told as one of another folder, where nothing that they heard in it is left after it was moved', async () => {
    const a = at('a')
    await a.make(1)
    await a.make(2)
    await a.hears({ of: 'main-theme@1', wrong: [LONG] })
    const now = at(await move())
    await now.throwAway(1)
    expect(await now.before()).toEqual({ [ELSEWHERE]: [said(LONG, 1, true)] })
  })
})

describe('what they say of a version once one with a higher number was thrown away', () => {
  const BELLS = 'the bells'
  const off = (version: number): string =>
    `That takes off the lesson from what they said of main-theme@${version}: "${LONG}".`

  it('is the newest word there is, also where that number is given again', async () => {
    const a = at('a')
    for (const number of [1, 2, 3]) await a.make(number)
    await a.hears({ of: 'main-theme@3', wrong: [LONG], liked: [BELLS] })
    await a.throwAway(3)
    await a.throwAway(2)
    expect((await a.make(4)).name).toBe('main-theme@2')
    const lines = await a.hears({ of: 'main-theme@2', fine: [LONG], wrong: [BELLS] })
    expect(lines).toContain(off(3))
    expect(lines).not.toContain('made later')
    expect(await a.before()).toEqual({ [OWN]: [said(BELLS, 2)] })
    expect((await a.make(5)).name).toBe('main-theme@3')
    expect(await a.before()).toEqual({ [OWN]: [`${said(BELLS, 2)}, 1 render since`] })
    // What has that number now they called neither wrong nor fine, and what they say of it is the newest again.
    await a.hears({ of: 'main-theme@3', liked: [BELLS] })
    expect(await a.before()).toEqual({ [LIKED]: [`main-theme@3: "${BELLS}"`] })
  })

  it('is that too where the one before it is all there is left', async () => {
    const a = at('a')
    for (const number of [1, 2]) await a.make(number)
    await a.hears({ of: 'main-theme@2', wrong: [LONG] })
    await a.throwAway(2)
    expect(await a.hears({ of: 'main-theme@1', fine: [LONG] })).toContain(off(2))
    expect(await a.before()).toEqual({})
  })

  it('is none on what has that number by now, whose report goes by what they said since', async () => {
    const a = at('a')
    for (const number of [1, 2]) await a.make(number)
    await a.hears({ of: 'main-theme@2', wrong: ['narrow'] })
    await a.throwAway(2)
    const { name, report, variations } = await a.make(3)
    await a.make(4)
    await a.hears({ of: 'main-theme@3', fine: ['narrow'] })
    const { saidNo } = await toldBefore(name, a.host, { report, variations })
    expect([name, saidNo?.(report.remarks[0])]).toEqual(['main-theme@2', 'main-theme@3'])
  })

  it('names none that had it right and is there no more to whoever goes on from an older one', async () => {
    const a = at('a')
    const make = (bars: number) =>
      a.host.works.keep({ ...workOf(TITLE), document: pieceOf(TITLE, 'C4:4', bars) }, [soundOf(1)])
    for (const bars of [1, 2]) await make(bars)
    await a.hears({ of: 'main-theme@1', wrong: [LONG] })
    await a.hears({ of: 'main-theme@2', fine: [LONG] })
    const right = `${said(LONG, 1)}, in main-theme@2 they called it fine`
    expect(await a.beforeFrom(1)).toEqual({ [OWN]: [right] })
    await a.throwAway(2)
    expect(await a.beforeFrom(1)).toEqual({ [OWN]: [said(LONG, 1)] })
    // Nobody has heard the one that has its number by now.
    await make(3)
    expect(await a.beforeFrom(1)).toEqual({ [OWN]: [said(LONG, 1)] })
  })
})

describe('what was kept before a verdict said of which folder it is', () => {
  it('is of what is here where that is the piece they heard, and by its number where that was thrown away', async () => {
    const a = at('a')
    for (const number of [1, 2, 3, 4]) {
      await a.make(number)
      await a.hears({ of: `main-theme@${number}`, wrong: [`fault ${number}`] })
    }
    await a.throwAway(2)
    await a.throwAway(4)
    // With the mark of this folder all of it is of this piece.
    expect(await a.before()).toEqual({
      [OWN]: [
        silent('fault 3', 3, 4),
        `${silent('fault 2', 2, 4)}, 1 render since`,
        `${silent('fault 1', 1, 4)}, 1 render since`,
        apart('fault 4', 4),
      ],
    })
    await unmarked()
    // Without it nobody can tell a number that nothing here has come to from one of another folder.
    const four = { [ELSEWHERE]: [said('fault 4', 4, true)] }
    expect(await a.before()).toEqual({
      [OWN]: [
        said('fault 3', 3),
        `${silent('fault 2', 2, 3)}, 1 render since`,
        `${silent('fault 1', 1, 3)}, 1 render since`,
      ],
      ...four,
    })
    // And here is another one under that number, which they did not hear.
    await a.make(5)
    expect(await a.before()).toEqual({
      [OWN]: [
        `${said('fault 3', 3)}, 1 render since`,
        `${silent('fault 2', 2, 3)}, 2 renders since`,
        `${silent('fault 1', 1, 3)}, 2 renders since`,
      ],
      ...four,
    })
    // Where nothing of the name is, all of it is of another folder.
    expect(await at('b').before()).toEqual({
      [ELSEWHERE]: [
        ...four[ELSEWHERE],
        ...[3, 2, 1].map(
          (n) => `${said(`fault ${n}`, n, true)}, not said again of main-theme@4 there`,
        ),
      ],
    })
  })

  it('is of another folder where what they said later of that very piece says so', async () => {
    const [a, b] = [at('a'), at('b')]
    await a.make(1)
    await b.make(2)
    await b.make(3)
    await b.throwAway(1)
    await a.hears({ of: 'main-theme@1', wrong: [LONG] })
    await unmarked()
    // A first version was thrown away here, and nobody can tell yet that this was another one.
    expect(await b.before()).toEqual({ [OWN]: [`${said(LONG, 1)}, 1 render since`] })
    await a.hears({ of: 'main-theme@1', wrong: [SHORT] })
    expect(await b.before()).toEqual({ [ELSEWHERE]: [said(SHORT, 1, true), said(LONG, 1, true)] })
    expect(await a.before()).toEqual({ [OWN]: [said(SHORT, 1), said(LONG, 1)] })
    await b.hears({ of: 'main-theme@2', said: 'nice' })
    expect(await b.hears({})).toContain('They spoke of 2 works.')
  })
})

describe('the record of what they said', () => {
  /** What there is of the folder in each, in the order in which they said it, and the text of all of them. */
  const kept = async (): Promise<{ marks: [folder: unknown, was: unknown][]; text: string }> => {
    const folder = join(home, 'verdicts')
    const texts = await Promise.all(
      (await readdir(folder)).map((file) => readFile(join(folder, file), 'utf8')),
    )
    const records = texts.map((text) => (JSON.parse(text) as { record: JsonObject }).record)
    records.sort((one, other) => Number(one.turn) - Number(other.turn))
    return { marks: records.map(({ folder, was }) => [folder, was]), text: texts.join('\n') }
  }

  it('has the mark of the folder and no place on the computer', async () => {
    const [a, b] = [at('a'), at('b')]
    await a.make(1)
    await b.make(2)
    for (const each of [a, b, a]) await each.hears({ of: 'main-theme@1', wrong: [LONG] })
    const { marks, text } = await kept()
    expect(new Set(marks.map(([folder]) => folder)).size).toBe(2)
    for (const [folder, was] of marks) {
      expect(folder).toMatch(/^[a-z0-9]{12}$/)
      // Another piece of its title is no state of this one.
      expect(was).toBeUndefined()
    }
    expect(text).not.toContain(base)
  })

  it('has the mark that the folder had before, where they go on with that very piece', async () => {
    const [a, moved, copy] = ['a', 'moved', 'copy'].map(at)
    await a.make(1)
    await a.make(2, 'Low tide')
    await a.hears({ of: 'main-theme@1', wrong: [LONG] })
    await rename(join(base, 'a'), join(base, 'moved'))
    // They never spoke of the other one there.
    await moved.hears({ of: 'low-tide@1', wrong: [LONG] })
    await moved.hears({ of: 'main-theme@1', wrong: [LONG] })
    await cp(join(base, 'moved'), join(base, 'copy'), { recursive: true })
    await copy.hears({ of: 'main-theme@1', wrong: [LONG] })
    const { marks, text } = await kept()
    const [first, , second, third] = marks.map(([folder]) => folder)
    expect(new Set([first, second, third]).size).toBe(3)
    expect(marks).toEqual([
      [first, undefined],
      [second, undefined],
      [second, [first]],
      [third, [first, second]],
    ])
    expect(text).not.toContain(base)
  })
})
