// What a person said and turned down, in files that somebody cut off, changed or
// wrote with a newer live-mix. The tools go on, and say which file it is, by its
// whole path, and what to do with it.

import { mkdir, mkdtemp, readdir, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { isJsonObject, type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { pieceOf } from '../../headless/__tests__/rejections-support'
import { readAssetsFromSource } from '../../headless/__tests__/support'
import { hostOf } from '../../headless/__tests__/tools-support'
import { soundOf, workOf } from '../../headless/__tests__/works-cases'
import { findSoundsTool } from '../../headless/tools/find-sounds'
import { type ToolHost } from '../../headless/tools/host'
import { keepVerdict } from '../../headless/tools/keep-verdict'
import { makeMusic } from '../../headless/tools/make-music'
import { makeProfile } from '../../headless/tools/make-profile'
import { makeSound } from '../../headless/tools/make-sound'
import { type RecordKind } from '../../headless/tools/records'
import { callTool, type HeadlessTool } from '../../headless/tools/tool'
import { OutputFolder } from '../output'
import { diskRecords } from '../records'

// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 60_000 })
beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

/** A folder of the test's own, and in it the one that is kept in. */
let base: string
let home: string
let host: ToolHost

beforeEach(async () => {
  base = await realpath(await mkdtemp(join(tmpdir(), 'live-mix-unread-')))
  home = join(base, 'home')
  const works = new OutputFolder(join(base, 'Made'), '0.1.0')
  host = { ...hostOf(), works, records: diskRecords(home) }
  await host.works.keep(workOf('Rain'), [soundOf(1)])
})
afterEach(async () => {
  await rm(base, { recursive: true })
})

async function told(tool: HeadlessTool, args: JsonObject): Promise<string> {
  const { text, failed } = await callTool(tool, args, host)
  expect(failed, text).toBeUndefined()
  return text
}
const say = (args: JsonObject): Promise<string> => told(keepVerdict, args)

/** Changes the one file of a kind whose name begins so, and gives its place. */
async function changed(
  kind: RecordKind,
  begins: string,
  change: (text: string) => string,
): Promise<string> {
  const [file, ...others] = (await readdir(join(home, kind))).filter((name) =>
    name.startsWith(begins),
  )
  expect(others).toEqual([])
  const path = join(home, kind, file)
  await writeFile(path, change(await readFile(path, 'utf8')))
  return path
}
const byNewer = (text: string): string => text.replace('"version":1', '"version":2')
const cutOff = (text: string): string => text.slice(0, text.length / 2)
/** The record in a file with something else in it. */
const within =
  (over: JsonObject) =>
  (text: string): string => {
    const its = JSON.parse(text) as JsonObject
    return JSON.stringify({
      ...its,
      record: { ...(isJsonObject(its.record) && its.record), ...over },
    })
  }

const NEWER = 'was written by a newer live-mix, and this one would not understand it.'
const UPDATE = 'Update this one, or name another folder in LIVE_MIX_HOME.'
const BROKEN =
  'cannot be understood: it is no record of live-mix, or was cut off. Take it away or mend it, then ask again.'
const OUT = 'so what was turned down may come up again'

describe('a rejection that cannot be read', () => {
  it('is told where a sound is found that it was of, and where all they said is asked for', async () => {
    await say({ reject: ['organ'], said: 'never again' })
    expect(await told(findSoundsTool, { text: 'organ' })).not.toMatch(/^- organ /m)
    const path = await changed('rejections', 'instrument', byNewer)
    const line = `1 rejection does not count here, ${OUT}: "${path}" ${NEWER} ${UPDATE}`
    const found = await told(findSoundsTool, { text: 'organ' })
    expect(found).toMatch(/^- organ /m)
    expect(found.split('\n\n')[0]).toBe(line)
    expect(await say({})).toBe(line)
    expect((await say({ allow: ['organ'] })).split('\n')).toEqual([
      'organ "Reed Organ" is not rejected, so nothing was changed.',
      `organ "Reed Organ" is left out again once what was kept against it can be read: "${path}" ${NEWER} ${UPDATE} Then send "allow":["organ"] again.`,
    ])
  })

  it('is written over by nobody who cannot say what a newer live-mix meant by it', async () => {
    await say({ reject: ['organ'] })
    const path = await changed('rejections', 'instrument', byNewer)
    const before = await readFile(path, 'utf8')
    const { text, failed } = await callTool(keepVerdict, { reject: ['organ'] }, host)
    expect([failed, text]).toEqual([true, `keep_verdict failed: "${path}" ${NEWER} ${UPDATE}`])
    expect(await readFile(path, 'utf8')).toBe(before)
  })

  it('is whole again once the same is said again, and is not called broken then', async () => {
    await say({ reject: ['organ'] })
    await changed('rejections', 'instrument', cutOff)
    expect(await say({ reject: ['organ'] })).not.toContain('does not count')
    expect(await told(findSoundsTool, { text: 'organ' })).not.toMatch(/^- organ /m)

    // Another one that is broken too is told of all the same.
    await changed('rejections', 'instrument', cutOff)
    await say({ reject: ['felt-piano'] })
    const files = await readdir(join(home, 'rejections'))
    for (const file of files) await writeFile(join(home, 'rejections', file), '{"version": 1,')
    const again = await say({ reject: ['organ'] })
    expect(again).toContain(`1 rejection does not count here, ${OUT}: "`)
    expect(again).toContain(BROKEN)
    expect(await say({ reject: ['felt-piano'] })).not.toContain('does not count')
  })

  it('is told where a record says no more what it is of', async () => {
    await say({ reject: ['organ'] })
    const path = await changed('rejections', 'instrument', within({ what: 'smell' }))
    const line = `1 rejection does not count here, ${OUT}: "${path}" ${BROKEN}`
    expect(await say({})).toBe(line)
  })
})

describe('what they said that cannot be read', () => {
  it('is told where all they said is asked for, and why', async () => {
    const words = { of: 'rain@1', said: 'it is not wide', wrong: ['narrow'] }
    for (const [change, why] of [
      [byNewer, `${NEWER} ${UPDATE}`],
      [cutOff, BROKEN],
      // What is written in the file is another form of what they said, or none of it.
      [within({ form: 2 }), `${NEWER} ${UPDATE}`],
      [within({ form: 'old' }), BROKEN],
      [within({ labels: 'narrow' }), BROKEN],
    ] as const) {
      await say(words)
      const path = await changed('verdicts', 'rain', change)
      expect(await say({})).toBe(`1 thing they said does not count here: "${path}" ${why}`)
      await rm(path)
    }
  })
})

describe('a file where a folder should be', () => {
  it('stops no piece, no sound and no search, and each says so once', async () => {
    await mkdir(home)
    for (const kind of ['rejections', 'verdicts'] as const) await writeFile(join(home, kind), 'x')
    const lines = [
      `The rejections that were kept do not count here, ${OUT}: "${join(home, 'rejections')}" cannot be read:`,
      `What they said before does not count here: "${join(home, 'verdicts')}" cannot be read:`,
    ]
    for (const [tool, args, count] of [
      [makeMusic, { piece: pieceOf({ low: { sound: 'sub-bass' } }) }, 2],
      [makeSound, { from: 'footstep-wood' }, 2],
      [findSoundsTool, { text: 'organ' }, 1],
      [keepVerdict, {}, 2],
    ] as const) {
      const text = await told(tool, args)
      for (const line of lines.slice(0, count)) expect(text.split(line)).toHaveLength(2)
    }
  })
})

/** Keeps a profile of one recording. */
const keep = (title: string): Promise<void> | undefined => {
  const track = { loudness: -16, range: 5, width: -14, overLoudness: 14, seconds: 200 }
  return host.records?.keep('profiles', title, {
    ...{ format: 1, title, tracks: [{ ...track, balance: [0, 2, 0, 0, 0, -3, -6] }] },
  })
}

describe('what a piece is to be read beside, which cannot be read', () => {
  const piece = pieceOf({ low: { sound: 'sub-bass' } })
  const BESIDE = '\nbeside "late pianos", one recording alone'
  const line = (path: string, why: string): string =>
    `What this was to be read beside does not count here, so it is read beside an even mix: "${path}" ${why} "profile" in make_music names it again.`
  beforeEach(async () => {
    await keep('late pianos')
    expect(await told(makeMusic, { piece, profile: 'late pianos' })).toContain(BESIDE)
  })

  it('is told with its file, and is whole again once it is named again', async () => {
    const path = await changed('beside', 'one-bar 1 ', cutOff)
    const text = await told(makeMusic, { from: 'one-bar@1' })
    expect(text.split('\n')).toContain(line(path, BROKEN))
    expect(text).not.toContain(BESIDE)
    await told(makeMusic, { from: 'one-bar@1', profile: 'late pianos' })
    const next = await told(makeMusic, { from: 'one-bar@1', change: { tempo: 200 } })
    expect(next).toContain(BESIDE)
  })

  it('is not written over where a newer live-mix wrote it', async () => {
    const path = await changed('beside', 'one-bar 1 ', byNewer)
    const before = await readFile(path, 'utf8')
    const next = await told(makeMusic, { from: 'one-bar@1', change: { tempo: 200 } })
    expect(next.split('\n')).toContain(line(path, `${NEWER} ${UPDATE}`))
    const named = await told(makeMusic, { from: 'one-bar@1', profile: 'late pianos' })
    expect(named).toContain(BESIDE)
    expect(named).toContain(`has to name it again. "${path}" ${NEWER} ${UPDATE}`)
    expect(await readFile(path, 'utf8')).toBe(before)
  })

  it('is known by the draft that it was made from, until that cannot be read either', async () => {
    const path = await changed('beside', 'one-bar 1 ', cutOff)
    const asked = await told(makeMusic, { from: 'one-bar@draft' })
    expect(asked).toContain(`goes by "late pianos", as the one before it does: "${path}" ${BROKEN}`)
    expect(asked).toContain(BESIDE)
    await changed('beside', 'one-bar draft ', cutOff)
    const again = await told(makeMusic, { from: 'one-bar@draft' })
    expect(again.split('\n')).toContain(line(path, BROKEN))
    expect(again).not.toContain(BESIDE)
  })
})

describe('a profile that cannot be read', () => {
  it('is told where all of them are asked for, and then none is said to be there no more', async () => {
    expect(await told(makeProfile, {})).toMatch(/^No profile was made yet/)
    await keep('late pianos')
    await keep('walks')
    const both = (await told(makeProfile, {})).split('\n')
    expect(both).toHaveLength(3)

    const late = await changed('profiles', 'late', byNewer)
    const line = `1 profile does not count here: "${late}" ${NEWER} ${UPDATE}`
    const one = both[0].replace('2 profiles are', 'One profile is')
    expect((await told(makeProfile, {})).split('\n')).toEqual([line, one, both[2]])

    await changed('profiles', 'walks', cutOff)
    expect(await told(makeProfile, {})).toBe(
      `2 profiles do not count here. The first: "${late}" ${NEWER} ${UPDATE}`,
    )
  })

  it('is told where one is asked for that is not there', async () => {
    const refusal = async (name: string): Promise<string> => {
      const { text, failed } = await callTool(makeProfile, { name }, host)
      expect(failed).toBe(true)
      return text
    }
    expect(await refusal('Late pianos')).toMatch(
      /^There is no profile "Late pianos"\. None was made/,
    )
    await keep('late pianos')
    const path = await changed('profiles', 'late', byNewer)
    const line = `1 profile does not count here: "${path}" ${NEWER} ${UPDATE}`
    // By another spelling of its name nobody can know it again.
    const none = 'There is no profile "Late pianos".'
    expect(await refusal('Late pianos')).toBe(`${none} ${line} With "of" one is made.`)
    await keep('walks')
    expect(await refusal('Late pianos')).toBe(
      `${none} There is "walks". ${line} With "of" one is made.`,
    )
    expect(await refusal('late pianos')).toBe(`make_profile failed: "${path}" ${NEWER} ${UPDATE}`)
  })

  it('takes no piece with it that was to be read beside it', async () => {
    await keep('late pianos')
    const path = await changed('profiles', 'late', cutOff)
    const piece = pieceOf({ low: { sound: 'sub-bass' } })
    const { text, failed } = await callTool(makeMusic, { piece, profile: 'late pianos' }, host)
    expect(failed).toBe(true)
    expect(text).toContain(`\n- profile: "${path}" ${BROKEN}\n`)
    expect(await told(makeMusic, { from: 'one-bar@draft', check: true })).toContain(
      'Nothing is wrong with it.',
    )
  })
})
