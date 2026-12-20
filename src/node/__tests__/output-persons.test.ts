// What a person has in the output folder, and what a person does to what is kept
// there: that nothing of theirs is ever written into or over, that no link is
// followed, and what is said of something they moved, changed or deleted.

import {
  copyFile,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  realpath,
  rename,
  rm,
  symlink,
  truncate,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { encodeWav } from '../../core/render/encode'
import { expectSounds, numberOf, soundOf, upTo, workOf } from '../../headless/__tests__/works-cases'
import { type Report } from '../../headless/report/types'
import { type KeptWork, type WorkKind } from '../../headless/tools/works'
import { OutputFolder } from '../output'

// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 30_000 })

/** A folder of the test's own, and in it the one where things are kept. */
let base: string
let out: string

beforeEach(async () => {
  base = await realpath(await mkdtemp(join(tmpdir(), 'live-mix-persons-')))
  out = join(base, 'Made')
})

afterEach(() => rm(base, { recursive: true }))

const folder = (path = out) => new OutputFolder(path, '0.1.0')
const at = (path: string) => join(out, path)

/** Keeps a work, and answers it under its name. */
const keep = (title: string, number = 1, kind: WorkKind = 'piece'): Promise<KeptWork> =>
  folder().keep(workOf(title, number, kind), [soundOf(number)])
/** Keeps a draft with nothing in it, and answers its name. */
const draft = async (title: string, kind: WorkKind = 'piece'): Promise<string> =>
  (await folder().draft({ kind, title, document: {} })).name
/** Which work a name leads to. */
const found = async (name: string) => numberOf(await folder().open(name))

/** Everything in a folder that is no folder, by its path. */
async function filesIn(path: string): Promise<string[]> {
  const all = await readdir(path, { recursive: true, withFileTypes: true })
  return all
    .filter((each) => !each.isDirectory())
    .map((each) => relative(path, join(each.parentPath, each.name)))
    .sort()
}

/** Writes files that are a person's, each holding its own path. */
async function put(...paths: string[]): Promise<void> {
  for (const path of paths) {
    await mkdir(dirname(at(path)), { recursive: true })
    await writeFile(at(path), path)
  }
}

/** What went wrong, as it is said. */
const saidBy = (call: Promise<unknown>): Promise<string> =>
  call.then(
    () => 'nothing went wrong',
    (error: unknown) => (error as Error).message,
  )

describe('a name that something else has', () => {
  it('is left alone, and the next free one is taken from then on', async () => {
    await put('rain/Notes.txt', 'rain-2')
    await mkdir(at('rain-3'))
    await symlink(join(base, 'nowhere'), at('rain-4'))
    const before = await filesIn(out)
    expect((await keep('Rain', 1)).name).toBe('rain-5@1')
    expect((await keep('Rain', 2)).name).toBe('rain-5@2')
    expect(await draft('Rain')).toBe('rain-5@draft')
    expect((await filesIn(out)).filter((path) => !path.includes('rain-5'))).toEqual(before)
    expect(await readFile(at('rain/Notes.txt'), 'utf8')).toBe('rain/Notes.txt')
    expect(await readdir(at('rain-3'))).toEqual([])
    expect(await readdir(base)).toEqual(['Made'])

    expect(await found('rain-5')).toBe(2)
    expect(await folder().open('rain')).toEqual({
      wrong: 'There is nothing named "rain".',
      near: ['rain-5'],
    })
    expect(await folder().all()).toMatchObject([{ name: 'rain-5', versions: [1, 2] }])
  })

  it('is not taken by a title that went to another one, when it is free again', async () => {
    const long = 'x'.repeat(48)
    await put('rain/Notes.txt', 'rain-2', `${long}/Notes.txt`)
    await draft('Snow', 'sound')
    const went = [
      ['Rain', 'rain-3'],
      ['Snow', 'snow-2'],
      [long, `${'x'.repeat(46)}-2`],
    ]
    for (const [title, name] of went) expect((await keep(title)).name).toBe(`${name}@1`)
    for (const taken of ['rain', 'rain-2', long, '.drafts']) {
      await rm(at(taken), { recursive: true })
    }
    for (const [title, name] of went) {
      expect((await keep(title)).name).toBe(`${name}@2`)
      expect(await draft(title)).toBe(`${name}@draft`)
    }
    // It is free for another kind, and a title with a number of its own is none of these.
    expect((await keep('Rain', 1, 'sound')).name).toBe('rain@1')
    expect((await keep('Hail 2')).name).toBe('hail-2@1')
    expect((await keep('Hail')).name).toBe('hail@1')
  })

  it('is not offered, however like the one that was asked for it is', async () => {
    for (const number of upTo(70)) await mkdir(at(`samples-${number}`), { recursive: true })
    await put('Samples/Samples@1.json')
    const wrong = 'There is nothing named "samples"'
    expect(await folder().open('samples')).toEqual({
      wrong: `${wrong}: nothing that was made is in "${out}".`,
      near: [],
    })
    await keep('Rain')
    const others = ['rain']
    expect(await folder().open('samples')).toEqual({ wrong: `${wrong}.`, near: [], others })
    for (const title of ['Sample', 'Temples']) await keep(title)
    expect(await folder().open('samples')).toMatchObject({ near: ['sample', 'temples'] })
  })

  it('is not taken for ours by files that only look like it', async () => {
    // A sound with no document, a document of something else, and one that a link leads to.
    await put('rain/rain@1.wav', 'snow/snow@1.json')
    const { files } = await folder(join(base, 'Other')).keep(workOf('Hail'), [soundOf(1)])
    await mkdir(at('hail'))
    await symlink(files?.document ?? '', at('hail/hail@1.json'))
    for (const title of ['Rain', 'Snow', 'Hail']) {
      const name = title.toLowerCase()
      const before = await readdir(at(name))
      expect((await keep(title)).name).toBe(`${name}-2@1`)
      expect(await readdir(at(name))).toEqual(before)
    }
  })

  it('is not followed where a link took the place of our folder', async () => {
    await keep('Rain', 1)
    await folder().draft({ kind: 'piece', title: 'Rain', document: { number: 7 } })
    await rename(at('rain'), join(base, 'elsewhere'))
    await symlink(join(base, 'elsewhere'), at('rain'))
    const wrong = `"rain" is not opened. "${at('rain')}" is a link to another place, and only what lies in the output folder itself is read. Put the folder itself in the place of the link.`
    expect(await folder().open('rain')).toEqual({ wrong, near: [] })
    expect(await saidBy(folder().audio('rain@1'))).toBe(wrong)
    expect((await keep('Rain', 2)).name).toBe('rain-2@1')
    expect(await readdir(join(base, 'elsewhere'))).toEqual(['rain@1.json', 'rain@1.wav'])
    expect(await folder().open('rain')).toEqual({ wrong, near: ['rain-2'] })
    // Its draft lies somewhere else.
    expect(await found('rain@draft')).toBe(7)
  })

  it('keeps no draft out of the folder, nor over a file that is none', async () => {
    await mkdir(out)
    await symlink(base, at('.drafts'))
    const message = `Drafts cannot be kept: "${at('.drafts')}" is not a folder. Move it away and ask again.`
    expect(await saidBy(draft('Rain'))).toBe(message)
    await writeFile(join(base, 'rain@draft.json'), '{}')
    expect(await folder().open('rain')).toMatchObject({ near: [] })
    await rm(at('.drafts'))
    await put('.drafts')
    expect(await saidBy(draft('Rain'))).toBe(message)
    await rm(at('.drafts'))

    await put('.drafts/rain@draft.json')
    expect(await draft('Rain')).toBe('rain-2@draft')
    expect(await readFile(at('.drafts/rain@draft.json'), 'utf8')).toBe('.drafts/rain@draft.json')
    expect(await readdir(out)).toEqual(['.drafts'])
  })
})

describe('what a person did to a version', () => {
  it('is said of a document that cannot be read any more, and the others are found', async () => {
    for (const number of upTo(3)) await keep('Rain', number)
    const path = at('rain/rain@3.json')
    const text = await readFile(path, 'utf8')
    const isSaid = async (why: string | RegExp) => {
      for (const name of ['rain', 'rain@3']) {
        const answer = await folder().open(name)
        expect(answer).toMatchObject({ near: ['rain@2', 'rain@1'] })
        const { wrong } = answer as { wrong: string }
        expect(wrong).toMatch(/^"rain@3" cannot be opened\. /)
        expect(wrong).toMatch(/ Put that right, or go on from another version\.$/)
        expect(wrong).toContain(`"${path}" `)
        expect(wrong).toMatch(why)
      }
      expect(await saidBy(folder().audio('rain'))).toMatch(
        /^"rain@3" cannot be opened\..* Nearest: /,
      )
      expect(await found('rain@2')).toBe(2)
      expect(await folder().all()).toMatchObject([{ name: 'rain', versions: [1, 2, 3] }])
    }
    const { report, ...rest } = JSON.parse(text) as { readonly report: Report }
    const reportWithout = (part: keyof Report): string =>
      JSON.stringify({ ...report, [part]: undefined })
    const isListedAs = async (number: number) =>
      expect(await folder().all()).toMatchObject([{ document: { number } }])
    await isListedAs(3)
    const becomes = (content: string) => writeFile(path, content)
    await becomes(text.slice(0, 300))
    await isSaid(/ is not JSON any more: .+\. Put/)
    await isListedAs(2)
    await becomes('')
    await isSaid(/ is not JSON any more: /)
    for (const other of ['[1, 2]', 'null']) {
      await becomes(other)
      await isSaid(/ is not a document that was kept here\. /)
    }
    await becomes(text.replace('"format": 1', '"format": 2').replace('0.1.0', '0.9.0'))
    await isSaid(
      / was kept in format 2 by live-mix 0\.9\.0, and this one reads format 1: a later live-mix is needed\. /,
    )
    for (const [field, wrong] of [
      ['kind', '"song"'],
      ['title', '5'],
      ['variations', '-1'],
      ['variations', '"2"'],
      ['document', '[]'],
      ['report', 'null'],
      ['report', '{}'],
      ...(['problems', 'remarks', 'whole'] as const).map((part) => ['report', reportWithout(part)]),
    ]) {
      const fields = { ...(JSON.parse(text) as object), [field]: JSON.parse(wrong) as unknown }
      await becomes(JSON.stringify(fields))
      await isSaid(`" has no "${field}" that can be read. `)
    }
    // One that a later version said more in is whole all the same.
    const problems = [{ code: 'of_later', said: 'A later one said it.' }]
    await becomes(JSON.stringify({ ...rest, report: { ...report, problems, more: 1 } }))
    expect(await found('rain@3')).toBe(3)
    await truncate(path, 70 * 2 ** 20)
    await isSaid(/ is 70 MB large, and a document has 64 at most\. /)
    await rm(path)
    await symlink(at('rain/rain@2.json'), path)
    await isSaid(
      / is a link to another place, and only what lies in the output folder itself is read\. /,
    )
    await rm(path)
    await mkdir(path)
    await isSaid(/ is not a file\. /)

    // The folder is ours all the same, for as long as one of them can be read.
    await writeFile(at('rain/rain@1.json'), '')
    expect((await keep('Rain', 4)).name).toBe('rain@4')
    expect(await found('rain')).toBe(4)
    await rm(path, { recursive: true })
    await becomes(text)
    expect(await found('rain@3')).toBe(3)
    // Some editors begin a file with a mark of its spelling.
    await becomes(`\ufeff${text}`)
    expect(await found('rain@3')).toBe(3)
  })

  it('is said of the only version with what there is to go on from', async () => {
    await draft('Rain')
    await keep('Rain')
    const path = at('rain/rain@1.json')
    await writeFile(path, '{}')
    const said = (rather: string) =>
      `"rain@1" cannot be opened. "${path}" is not a document that was kept here. Put that right, or ${rather}.`
    expect(await folder().open('rain')).toEqual({
      wrong: said('go on from another version'),
      near: ['rain@draft'],
    })
    await rm(at('.drafts/rain@draft.json'))
    expect(await folder().open('rain')).toEqual({
      wrong: said('send the whole document again'),
      near: [],
    })
  })

  it('is said of a sound that was deleted, moved or changed, and its document is still found', async () => {
    const sounds = upTo(11).map((number) => soundOf(number))
    const { files } = await folder().keep(workOf('Footstep', 9, 'sound'), sounds)
    const pathOf = (variation: number) => at(`footstep/footstep@1-${variation}.wav`)
    expect(files?.audio).toEqual(upTo(11).map(pathOf))
    const path = pathOf(3)
    const isSaid = async (why: string) => {
      const said = `The sound of "footstep@1-3" cannot be read. "${path}" ${why} Put that right, or send a change to "footstep@1": that makes a new version with a sound of its own.`
      expect(await saidBy(folder().audio('footstep'))).toBe(said)
      expect(await saidBy(folder().audio('footstep@1-3'))).toBe(said)
      expectSounds(await folder().audio('footstep@1-2'), sounds[1])
      expect(await found('footstep@1')).toBe(9)
    }
    const bytes = await readFile(path)
    await rm(path)
    await isSaid('is not there any more: it was moved, renamed or deleted.')
    const others = upTo(11).filter((variation) => variation !== 3)
    // These are none of its sounds.
    await put(...['-0', '-03', '-12', ''].map((end) => `footstep/footstep@1${end}.wav`))
    expect(await folder().open('footstep')).toMatchObject({
      work: { files: { audio: others.map(pathOf) } },
    })
    await symlink(pathOf(1), path)
    await isSaid(
      'is a link to another place, and only what lies in the output folder itself is read.',
    )
    await rm(path)
    await writeFile(path, bytes.subarray(0, 200))
    await isSaid(
      'is no sound that can be read: This WAV file says it holds 64 frames and has 26 of them. It was cut off: copy it or export it again.',
    )
    // One that was saved again in another depth is read as it is now.
    const other = encodeWav(soundOf(8, 1, 48000), { bitDepth: 32 })
    await writeFile(path, new Uint8Array(other))
    expectSounds(await folder().audio('footstep@1-3'), soundOf(8, 1, 48000))
    // One that is alone has no number.
    const alone = (await keep('Rain')).files?.audio[0] ?? ''
    await rm(alone)
    expect(await saidBy(folder().audio('rain'))).toBe(
      `The sound of "rain@1" cannot be read. "${alone}" is not there any more: it was moved, renamed or deleted. Put that right, or send a change to "rain@1": that makes a new version with a sound of its own.`,
    )
  })

  it('takes a version away with its document, and its number is not given to another', async () => {
    for (const number of upTo(3)) await keep('Rain', number)
    await rm(at('rain/rain@2.json'))
    await rm(at('rain/rain@3.json'))
    expect(await found('rain')).toBe(1)
    expect(await folder().open('rain@3')).toEqual({
      wrong: '"rain" has no version 3. It has version 1.',
      near: ['rain@1'],
    })
    // One sound is left of each, and this one has two. So no file of it is called what one of those is.
    const two = [soundOf(4), soundOf(5)]
    expect((await folder().keep(workOf('Rain', 4), two)).name).toBe('rain@4')
    expect(await folder().open('rain@3')).toEqual({
      wrong: '"rain" has no version 3. It has versions 1 and 4.',
      near: ['rain@4', 'rain@1'],
    })
    // And the other way round.
    for (const number of [1, 2]) await folder().keep(workOf('Snow', number), two)
    await rm(at('snow/snow@2.json'))
    expect((await keep('Snow', 3)).name).toBe('snow@3')
  })

  it('can be to copy a document under a number near the highest, and then there is another name', async () => {
    await keep('Rain', 1)
    await copyFile(at('rain/rain@1.json'), at('rain/rain@999998.json'))
    expect(await folder().open('rain')).toMatchObject({ work: { name: 'rain@999998' } })
    expect((await keep('Rain', 2)).name).toBe('rain@999999')
    expect((await keep('Rain', 3)).name).toBe('rain-2@1')
    expect((await keep('Rain', 4)).name).toBe('rain-2@2')
  })

  it('puts it at the end of the list where it took away when it was made', async () => {
    for (const title of ['Rain', 'Snow', 'Hail']) {
      await keep(title)
      const path = at(`${title}/${title}@1.json`.toLowerCase())
      const its = JSON.parse(await readFile(path, 'utf8')) as object
      const made = title === 'Hail' ? undefined : `2026-0${title === 'Rain' ? 5 : 4}-01T10:00:00Z`
      await writeFile(path, JSON.stringify({ ...its, made }))
    }
    expect((await folder().all()).map(({ name }) => name)).toEqual(['rain', 'snow', 'hail'])
  })

  it('makes no difference where it put files of its own beside them', async () => {
    await keep('Rain', 1)
    await put(
      ...['rain/Notes.txt', 'rain/rain@2 copy.json', 'rain/rain@02.json', 'rain/snow@7.json'],
      ...['rain/rain@0.json', 'rain/rain@8', 'rain/.rain@9.json', 'rain/rain@1.mp3', 'rain/more/a'],
      ...['rain/rain-2@7.json', 'rain/rain@2@7.json'],
    )
    const before = await filesIn(out)
    expect(await found('rain')).toBe(1)
    expect((await keep('Rain', 2)).name).toBe('rain@2')
    expect(await filesIn(out)).toEqual([...before, 'rain/rain@2.json', 'rain/rain@2.wav'].sort())
  })

  it('is said of a draft that cannot be read any more', async () => {
    await draft('Rain')
    const path = at('.drafts/rain@draft.json')
    await writeFile(path, '{')
    for (const name of ['rain', 'rain@draft']) {
      expect(await folder().open(name)).toMatchObject({
        wrong: expect.stringMatching(
          /^"rain@draft" cannot be opened\. ".+" is not JSON any more: .+\. Put that right, or send the whole document again\.$/,
        ) as string,
        near: [],
      })
    }
    expect(await folder().all()).toEqual([])
    // It holds no name any more, and is still not written over.
    expect((await keep('Rain', 2)).name).toBe('rain@1')
    expect(await readFile(path, 'utf8')).toBe('{')
  })
})
