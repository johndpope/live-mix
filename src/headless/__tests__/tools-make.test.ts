// What every tool that makes something does alike: a whole document or a
// change to one that was made, what is wrong with it told at once and kept, a
// version for each that is made, and a call that does not wait for ever. What
// is made here is a tune of one number, so that nothing is rendered.

import { beforeEach, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { applyChange } from '../change'
import { type Issue } from '../issues'
import { inline } from '../jobs'
import { nearestNames } from '../names'
import { HeldRenders } from '../piece'
import { type ToolHost } from '../tools/host'
import { type Craft, makeWith } from '../tools/make'
import { Making } from '../tools/making'
import { memoryWorks } from '../tools/memory-works'
import { type ToolAnswer, type ToolRun } from '../tools/tool'
import { type KeptWork, type WorkFiles, type Works } from '../tools/works'
import { soundOf, workOf } from './works-cases'

// --- A tune of one number -------------------------------------------------------------------

const PNG = Uint8Array.of(137, 80, 78, 71)

/** What was made, by its number, in the order it was begun. */
let made: number[]
/** A making waits for this, where it is set. */
let gate: Promise<void> | undefined
let host: ToolHost

const hostOf = (works: Works, waitMs = Infinity): ToolHost => ({
  ...{ workers: inline, held: new HeldRenders(), works },
  making: new Making(waitMs),
})

const tunes: Craft<number> = {
  kind: 'piece',
  field: 'tune',
  read(document) {
    const issues: Issue[] = []
    const { title, number } = document
    if (typeof title !== 'string') {
      issues.push({ kind: 'wrong', path: 'title', message: 'is missing' })
    }
    if (typeof number !== 'number') {
      issues.push({ kind: 'wrong', path: 'number', message: 'is no number' })
    } else if (number > 9) {
      issues.push({ kind: 'mended', path: 'number', message: `is ${number}, so it is 9` })
    }
    const isWrong = issues.some(({ kind }) => kind === 'wrong')
    return Promise.resolve({
      thing: isWrong ? null : Math.min(9, number as number),
      document: typeof title === 'string' ? document : null,
      issues,
    })
  },
  change: (base, change) => ({ document: applyChange(base, change) as JsonObject, issues: [] }),
  lacks: ({ number }) => (number === undefined ? '"number"' : undefined),
  plays: () => [],
  outline: (number) => `It comes to ${number}.`,
  async make(number, { title }, _, { onProgress }) {
    made.push(number)
    onProgress(0.256, 'a quarter of it is made')
    await gate
    const { report } = workOf(title as string)
    const loudness = -10 - number
    return {
      audio: [soundOf(number)],
      report: { ...report, whole: { ...report.whole, loudness } },
      picture: PNG,
    }
  },
}

/** The same with three sounds. */
const steps: Craft<number> = {
  ...tunes,
  make: async (...its) => ({
    ...(await tunes.make(...its)),
    audio: [soundOf(1), soundOf(2), soundOf(3)],
  }),
}

/** Works that say of each that it has these files. */
function withFiles(files: WorkFiles): Works {
  const works = memoryWorks()
  return {
    ...works,
    keep: async (...its) => ({ ...(await works.keep(...its)), files }),
    open: async (name) => {
      const found = await works.open(name)
      return 'work' in found ? { work: { ...found.work, files } } : found
    },
    newest: async (its) => {
      const newest = await works.newest(its)
      return newest && { ...newest, files }
    },
  }
}

const call = (args: JsonObject, run: ToolRun = {}): Promise<ToolAnswer> =>
  makeWith(tunes, args, host, run)

/** The answer of a call that did what was asked. */
async function done(args: JsonObject): Promise<string> {
  const { text, failed } = await call(args)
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

/** Waits until all that was begun under a name is over, without hearing of it. */
const overWith = (name: string): Promise<void> =>
  vi.waitFor(() => expect(host.making.isGoingOn(name)).toBe(false))

const RAIN = { title: 'Rain', number: 3 }

beforeEach(() => {
  made = []
  gate = undefined
  host = hostOf(memoryWorks())
})

// --- A new one ----------------------------------------------------------------------------------

describe('a whole document', () => {
  it('is made and kept, and answered with its name, its report and how it is changed', async () => {
    const { text, data, pictures } = await call({ tune: RAIN })
    expect(text).toMatch(/^rain@1 is made\.\n/)
    expect(text).toContain('-13.0 LUFS')
    expect(text).toMatch(/\{"from": "rain@1", "change": \{…\}\}\.$/)
    expect(data).toMatchObject({ name: 'rain@1', report: { whole: { loudness: -13 } } })
    expect(pictures).toBeUndefined()
    expect(await keptAs('rain@1')).toMatchObject({ kind: 'piece', title: 'Rain', document: RAIN })
    expect(await keptAs('rain@1')).not.toHaveProperty('from')
  })

  it('shows its picture where that is asked, and keeps it in any case', async () => {
    await done({ tune: RAIN })
    expect(await host.works.picture('rain@1')).toEqual(PNG)
    const { pictures } = await call({ tune: { ...RAIN, number: 4 }, picture: true })
    expect(pictures).toEqual([PNG])
  })

  it('says what was filled in or mended in it', async () => {
    const text = await done({ tune: { title: 'Rain', number: 12 } })
    expect(text).toContain('filled in or mended:\n- number: is 12, so it is 9\n')
    expect(made).toEqual([9])
  })

  it('says what is as usual after all the rest and once, so that a lot of it hides nothing', async () => {
    const again: Issue[] = Array.from({ length: 14 }, (_, i) => ({
      ...{ kind: 'mended', path: `bar ${i + 1}`, message: 'comes again', usual: true },
    }))
    const last: Issue = { kind: 'mended', path: 'walk', message: 'leaves six bars empty' }
    const repeating: Craft<number> = {
      ...tunes,
      read: async (document, ...its) => {
        const read = await tunes.read(document, ...its)
        return { ...read, issues: [...again, last] }
      },
    }
    const { text } = await makeWith(repeating, { tune: RAIN }, host, {})
    const lines = text.split('\n')
    const from = lines.indexOf('filled in or mended:')
    expect(lines.slice(from + 1, from + 4)).toEqual([
      ...[
        '- walk: leaves six bars empty',
        '- bar 1, bar 2, bar 3, bar 4 and 10 more: comes again',
        '',
      ],
    ])
  })

  it('is the next version of its title, set against the one before', async () => {
    await done({ tune: RAIN })
    const text = await done({ tune: { ...RAIN, number: 5 } })
    expect(text).toMatch(/^rain@2 is made\.\n/)
    expect(text).toContain('since rain@1: ')
    // It was written anew and not changed from it.
    expect(await keptAs('rain@2')).not.toHaveProperty('from')
  })

  it('that has several sounds says what each is called, and whose figures it gives', async () => {
    const said = /\n.*rain@1-1 to rain@1-3.*first, and measure_audio measures another/
    expect((await makeWith(steps, { tune: RAIN }, host, {})).text).toMatch(said)
    expect(await done({ from: 'rain' })).toMatch(said)
    expect(await done({ tune: { ...RAIN, number: 4 } })).not.toContain('rain@2-1')
  })

  it('is not made a second time', async () => {
    await done({ tune: RAIN })
    const { text, pictures } = await call({ tune: { number: 3, title: 'Rain' }, picture: true })
    expect(text).toMatch(/^It is the same as rain@1, so nothing was made\.\n/)
    expect(text).toContain('-13.0 LUFS')
    expect(pictures).toEqual([PNG])
    expect(made).toEqual([3])
  })

  it('is made again where other recordings lie at the places it names', async () => {
    const playing = (...recordings: string[]): Craft<number> => ({
      ...tunes,
      read: async (...its) => ({ ...(await tunes.read(...its)), recordings }),
    })
    const ask = async (craft: Craft<number>): Promise<string> =>
      (await makeWith(craft, { tune: RAIN }, host, {})).text
    expect(await ask(playing('lib:kick', 'lib:rain'))).toMatch(/^rain@1 is made\./)
    // The same ones, in whatever order they are met and however often.
    for (const same of [
      playing('lib:kick', 'lib:rain'),
      playing('lib:rain', 'lib:kick', 'lib:rain'),
    ])
      expect(await ask(same)).toMatch(/^It is the same as rain@1, so nothing was made\./)
    expect(await ask(playing('lib:kick', 'lib:hail'))).toMatch(/^rain@2 is made\./)
    expect(await ask(playing('lib:kick'))).toMatch(/^rain@3 is made\./)
    expect(made).toEqual([3, 3, 3])
    expect(await keptAs('rain@1')).toMatchObject({ recordings: ['lib:kick', 'lib:rain'] })
  })

  it('is made again by another version of live-mix', async () => {
    const by = (liveMix: string | undefined): void => {
      host = { ...host, liveMix }
    }
    by('1.2.0')
    await done({ tune: RAIN })
    expect(await keptAs('rain@1')).toMatchObject({ liveMix: '1.2.0' })
    expect(await done({ tune: RAIN })).toMatch(/^It is the same as rain@1/)
    by('1.3.0')
    expect(await done({ from: 'rain@1', change: { number: 3 } })).toMatch(/^rain@2 is made\./)
    expect(await done({ tune: RAIN })).toMatch(/^It is the same as rain@2/)
    // One is told again by its name, whoever made it, and whose report it is then.
    expect(await done({ from: 'rain' })).not.toContain('live-mix 1.3.0')
    by('1.4.0')
    const again = await done({ from: 'rain' })
    expect(again).toMatch(/^This is rain@2\./)
    const older =
      'Its report is that of live-mix 1.3.0, and this is 1.4.0: {"from":"rain@2","change":{}} makes it anew, with what is known today.'
    expect(again.split('\n')).toContain(older)
    expect(await done({ from: 'rain@2', check: true })).toContain(older)
    by(undefined)
    expect(await done({ tune: RAIN })).toMatch(/^It is the same as rain@2/)
    by('1.4.0')
    expect(await done({ from: 'rain@2', change: {} })).toMatch(/^rain@3 is made\./)
  })

  it('is taken for one that was kept before it was written down who made it and of what', async () => {
    const { report } = workOf('Rain')
    await host.works.keep({ kind: 'piece', title: 'Rain', document: RAIN, report }, [soundOf(3)])
    host = { ...host, liveMix: '1.3.0' }
    const reading: Craft<number> = {
      ...tunes,
      read: async (...its) => ({ ...(await tunes.read(...its)), recordings: ['lib:rain'] }),
    }
    const { text } = await makeWith(reading, { tune: RAIN }, host, {})
    expect(text).toMatch(/^It is the same as rain@1, so nothing was made\./)
  })

  it('that comes to one that is there says what was mended on the way', async () => {
    await done({ tune: { title: 'Rain', number: 12 } })
    const text = await done({ from: 'rain', change: { number: 12 } })
    expect(text).toMatch(/^It is the same as rain@1, so nothing was made\.\n/)
    expect(text).toContain('\nfilled in or mended:\n- number: is 12, so it is 9\n')
    expect(await done({ from: 'rain' })).not.toContain('mended')
  })

  it('says what there is in it to change, where its craft does', async () => {
    const telling: Craft<number> = { ...tunes, holds: (its) => Object.keys(its).join(' and ') }
    const said = /^\S.*\ntitle and number\n/
    expect((await makeWith(telling, { tune: RAIN }, host, {})).text).toMatch(said)
    expect((await makeWith(telling, { from: 'rain' }, host, {})).text).toMatch(said)
    // So does one that was not made, which the next change goes to.
    const wrong = { from: 'rain', change: { number: 'four', about: 'sky' } }
    expect((await makeWith(telling, wrong, host, {})).text).toContain(
      '\ntitle and number and about\nIt is kept as rain@draft.',
    )
  })

  it('says where the rest of its report is, which is beside its file where it has one', async () => {
    const codes = ['dry', 'clean', 'narrow', 'dark'] as const
    const looked: Craft<number> = {
      ...tunes,
      make: async (...its) => {
        const { report, ...made } = await tunes.make(...its)
        const remarks = codes.map((code) => ({ code, said: `it is ${code}` }))
        return { ...made, report: { ...report, remarks } }
      },
    }
    const said = async (args: JsonObject): Promise<string | undefined> =>
      /^- and 1 more.*/m.exec((await makeWith(looked, args, host, {})).text)?.[0]
    const [first, again] = [{ tune: RAIN }, { from: 'rain' }]
    for (const args of [first, again]) {
      expect(await said(args)).toBe('- and 1 more in the report: dark')
    }
    host = hostOf(withFiles({ audio: ['/rain/1.wav'], document: '/rain/1.json' }))
    for (const args of [first, again]) {
      expect(await said(args)).toBe(
        '- and 1 more, whole under "report" in the .json beside its file: dark',
      )
    }
  })

  it('is told of by its files, as many as a person can use', async () => {
    const audio = [1, 2, 3].map((number) => `/rain/1-${number}.wav`)
    const files = { audio, picture: '/rain/1.png', document: '/rain/1.json' }
    host = hostOf(withFiles(files))
    const said = [...audio.map((path) => `file: ${path}`), 'picture: /rain/1.png']
    for (const args of [{ tune: RAIN }, { from: 'rain' }] as JsonObject[]) {
      const { text, data } = await makeWith(steps, args, host, {})
      expect(text.split('\n').slice(1, 5)).toEqual(said)
      expect(data).toMatchObject({ files })
    }
    const many = Array.from({ length: 9 }, (_, index) => `/rain/${index}.wav`)
    for (const [there, more] of [
      [6, []],
      [7, ['and 1 more file beside them']],
      [9, ['and 3 more files beside them']],
    ] as const) {
      host = hostOf(withFiles({ audio: many.slice(0, there), document: '/rain/1.json' }))
      const lines = (await done({ tune: RAIN })).split('\n').slice(1, -1)
      expect(lines.slice(0, lines.indexOf(''))).toEqual([
        ...many.slice(0, 6).map((path) => `file: ${path}`),
        ...more,
      ])
    }
  })

  it('is made again where a person deleted one of its sounds', async () => {
    host = hostOf(
      withFiles({ audio: ['/rain/1-1.wav', '/rain/1-3.wav'], document: '/rain/1.json' }),
    )
    const asked: JsonObject[] = [{ tune: RAIN }, { tune: RAIN }, { from: 'rain' }]
    for (const [index, args] of asked.entries()) {
      const { text } = await makeWith(steps, args, host, {})
      expect(text).toContain(`rain@${index + 1} is made.`)
    }
    expect(made).toEqual([3, 3, 3])
  })
})

// --- One with something wrong ----------------------------------------------------------------------

describe('a document with something wrong', () => {
  it('is not made, is told all that is wrong, and is kept for the change that answers it', async () => {
    const text = await refusal({ tune: { title: 'Rain', number: 'three' } })
    expect(text).toBe(
      [
        'Nothing was made: one thing is wrong.',
        '- number: is no number',
        '',
        'It is kept as rain@draft. Send only what puts it right, and null for a field that should not be there: {"from": "rain@draft", "change": {…}}',
      ].join('\n'),
    )
    expect(made).toEqual([])
    expect(await done({ from: 'rain@draft', change: { number: 3 } })).toMatch(/^rain@1 is made/)
    expect(made).toEqual([3])
  })

  it('is told with what was filled in or mended in it as well', async () => {
    expect(await refusal({ tune: { number: 12 } })).toBe(
      [
        ...['Nothing was made: one thing is wrong.', '- title: is missing', ''],
        ...['filled in or mended:', '- number: is 12, so it is 9', ''],
        'It could not be kept, so send it again whole.',
      ].join('\n'),
    )
  })

  it('says so where it could not be kept', async () => {
    const text = await refusal({ tune: { number: 'three' } })
    expect(text).toContain('Nothing was made: 2 things are wrong.')
    expect(text).toContain('It could not be kept, so send it again whole.')
  })

  it('leaves the versions there are, and what puts it right is set against the newest of them', async () => {
    await done({ tune: RAIN })
    await refusal({ from: 'rain@1', change: { number: 'four' } })
    const text = await done({ from: 'rain@draft', change: { number: 4 } })
    expect(text).toMatch(/^rain@2 is made/)
    expect(text).toContain('since rain@1: ')
    expect(await keptAs('rain@2')).toMatchObject({ from: 'rain@1' })
  })

  it('is put right as the change it was, also under another title and to an older version', async () => {
    await done({ tune: RAIN })
    await done({ tune: { ...RAIN, number: 5 } })
    for (const [title, name] of [
      ['Hail', 'hail'],
      ['Rain', 'rain'],
    ]) {
      await refusal({ from: 'rain@1', change: { title, number: 'four' } })
      // A second slip is one in the same change.
      await refusal({ from: `${name}@draft`, change: { number: null } })
      const text = await done({ from: `${name}@draft`, change: { number: 4 } })
      expect(text, name).toContain('since rain@1: ')
      expect(await keptAs(name), name).toMatchObject({ document: { title, number: 4 } })
      expect(await keptAs(name), name).toMatchObject({ from: 'rain@1' })
    }
  })

  it('is put right by a whole one as well, which is then a change to the same version', async () => {
    await done({ tune: RAIN })
    await done({ tune: { ...RAIN, number: 5 } })
    await refusal({ from: 'rain@1', change: { title: 'Hail', number: 'four' } })
    const text = await done({ from: 'hail@draft', tune: { title: 'Hail', number: 4 } })
    expect(text).toContain('since rain@1: ')
    expect(await keptAs('hail@1')).toMatchObject({ from: 'rain@1' })
  })

  it('is set against what was named beside it where it was a whole one of its own', async () => {
    await done({ tune: RAIN })
    await done({ tune: { ...RAIN, number: 5 } })
    await refusal({ from: 'rain@1', tune: { title: 'Hail', number: 'four' } })
    const text = await done({ from: 'hail@draft', change: { number: 4 } })
    expect(text).toContain('since rain@1: ')
    expect(await keptAs('hail@1')).toMatchObject({ from: 'rain@1' })
  })

  it('is set against that however often it is put right, and by whatever', async () => {
    await done({ tune: RAIN })
    await done({ tune: { ...RAIN, number: 5 } })
    await refusal({ from: 'rain@1', tune: { title: 'Hail', number: 'four' } })
    await refusal({ from: 'hail@draft', change: { number: null } })
    await refusal({ from: 'hail@draft', tune: { title: 'Hail', number: 'five' } })
    // Its name alone asks whether it is right by now.
    await refusal({ from: 'hail@draft' })
    await refusal({ from: 'hail@draft', change: { number: 'six' } })
    const text = await done({ from: 'hail@draft', change: { number: 4 } })
    expect(text).toContain('since rain@1: ')
    expect(await keptAs('hail@1')).toMatchObject({ from: 'rain@1' })
  })

  it('says what it is a change to, or what it is only set against where it is all new', async () => {
    await done({ tune: RAIN })
    const its = { kind: 'piece', name: 'rain@draft', title: 'Rain' }
    const document = { ...RAIN, number: 'four' }
    await refusal({ from: 'rain@1', change: { number: 'four' } })
    expect(await host.works.open('rain@draft')).toEqual({
      draft: { ...its, document, from: 'rain@1' },
    })
    await refusal({ from: 'rain@1', tune: document })
    expect(await host.works.open('rain@draft')).toEqual({
      draft: { ...its, document, against: 'rain@1' },
    })
  })

  it('is set against the newest of its title once it is made, where nothing else was named', async () => {
    await done({ tune: RAIN })
    await refusal({ tune: { ...RAIN, number: 'four' } })
    await refusal({ from: 'rain@draft', change: { number: null } })
    await done({ tune: { ...RAIN, number: 5 } })
    expect(await done({ from: 'rain@draft', change: { number: 4 } })).toContain('since rain@2: ')
  })

  it('is set against the newest of its title where what it was changed from is gone', async () => {
    await done({ tune: RAIN })
    const draft = { title: 'Rain', number: 'four' }
    await host.works.draft({ kind: 'piece', title: 'Rain', document: draft, from: 'hail@3' })
    // A second slip is one in the same change, and says no less of where that begins.
    await refusal({ from: 'rain@draft', change: { number: null } })
    expect(await done({ from: 'rain@draft', change: { number: 4 } })).toContain('since rain@1: ')
    // It has nothing of the newest one, which it is only set against.
    expect(await keptAs('rain@2')).toMatchObject({ from: 'hail@3' })
  })

  it('says of itself only what it was begun from, and nothing where it was written whole', async () => {
    await done({ tune: RAIN })
    await refusal({ tune: { ...RAIN, number: 'four' } })
    expect(await done({ from: 'rain@draft', change: { number: 4 } })).toContain('since rain@1: ')
    expect((await keptAs('rain@2')).from).toBeUndefined()
    // One that was only set beside another is made from that, also once this is gone.
    await host.works.draft({
      ...{ kind: 'piece', title: 'Rain', document: { ...RAIN, number: 'five' }, against: 'hail@3' },
    })
    await done({ from: 'rain@draft', change: { number: 5 } })
    expect(await keptAs('rain@3')).toMatchObject({ from: 'hail@3' })
    // One that was begun from one variation is made from the version which that is of.
    await host.works.draft({
      ...{ kind: 'piece', title: 'Rain', document: { ...RAIN, number: 'six' } },
      ...{ from: 'hail@3-2', against: 'hail@3' },
    })
    await done({ from: 'rain@draft', change: { number: 6 } })
    expect(await keptAs('rain@4')).toMatchObject({ from: 'hail@3' })
  })

  it('is not made where a change to it meant nothing, though what is left of it could be', async () => {
    await done({ tune: RAIN })
    const strict: Craft<number> = {
      ...tunes,
      change: (base) => ({
        document: { ...base, number: 4 },
        issues: [{ kind: 'wrong', path: 'bass', message: 'is not there to leave out' }],
      }),
    }
    const { text, failed } = await makeWith(strict, { from: 'rain', change: {} }, host, {})
    expect(failed).toBe(true)
    expect(text).toContain('one thing is wrong.\n- bass: is not there to leave out\n')
    expect(made).toEqual([3])
    // What the change did mean is kept, so the next one puts right only the rest.
    expect(await done({ from: 'rain@draft' })).toMatch(/^rain@2 is made/)
    expect(made).toEqual([3, 4])
  })

  it('is told once what is found twice', async () => {
    await done({ tune: RAIN })
    const twice: Craft<number> = {
      ...tunes,
      change: (base, change) => ({
        document: applyChange(base, change) as JsonObject,
        issues: [{ kind: 'mended', path: 'number', message: 'is 12, so it is 9' }],
      }),
    }
    const { text } = await makeWith(twice, { from: 'rain', change: { number: 12 } }, host, {})
    expect(text.split('number: is 12, so it is 9')).toHaveLength(2)
  })

  it('is not told of more than a model can use', async () => {
    const many = (kind: Issue['kind']): Craft<number> => ({
      ...tunes,
      read: (document) =>
        Promise.resolve({
          thing: kind === 'wrong' ? null : 1,
          document,
          issues: Array.from({ length: 30 }, (_, i) => ({
            kind,
            path: `n${i}`,
            message: `is ${i}`,
          })),
        }),
    })
    for (const [kind, told] of [
      ['wrong', 24],
      ['mended', 12],
    ] as const) {
      const { text } = await makeWith(many(kind), { tune: { title: kind } }, host, {})
      expect(text.split('\n').filter((line) => line.startsWith('- n'))).toHaveLength(told)
      expect(text).toContain(`- and ${30 - told} more\n`)
    }
  })
})

// --- A change --------------------------------------------------------------------------------------

describe('a change', () => {
  beforeEach(() => done({ tune: { ...RAIN, about: 'weather' } }))

  it('makes the next version of what it names, and leaves that one', async () => {
    const text = await done({ from: 'rain@1', change: { number: 4, about: null } })
    expect(text).toMatch(/^rain@2 is made/)
    expect(text).toContain('since rain@1: ')
    expect(await keptAs('rain@2')).toMatchObject({
      document: { ...RAIN, number: 4 },
      from: 'rain@1',
    })
    expect((await keptAs('rain@1')).document).toEqual({ ...RAIN, about: 'weather' })
  })

  it('goes to the newest version where none is named, and to an older one where that is', async () => {
    await done({ from: 'rain', change: { number: 4 } })
    await done({ from: 'Rain', change: { about: 'sky' } })
    expect((await keptAs('rain@3')).document).toEqual({ ...RAIN, number: 4, about: 'sky' })
    await done({ from: 'rain@1', change: { number: 8 } })
    expect(await keptAs('rain@4')).toMatchObject({
      document: { ...RAIN, number: 8, about: 'weather' },
      from: 'rain@1',
    })
  })

  it('that gives it another title makes a first version of that one', async () => {
    expect(await done({ from: 'rain@1', change: { title: 'Hail' } })).toMatch(/^hail@1 is made/)
    expect(await keptAs('hail@1')).toMatchObject({ from: 'rain@1' })
  })

  it('that changes nothing makes nothing', async () => {
    const text = await done({ from: 'rain@1', change: { number: 3 } })
    expect(text).toMatch(/^It is the same as rain@1, so nothing was made\.\n/)
  })

  it('to one of several sounds is refused, since it would go to all of them', async () => {
    const its = { title: 'Steps', number: 2 }
    await makeWith(steps, { tune: its }, host, {})
    const changes: JsonObject[] = [{ change: { number: 4 } }, { tune: { about: 'gravel' } }]
    for (const changed of changes) {
      const { text, failed } = await makeWith(steps, { from: 'steps@1-3', ...changed }, host, {})
      expect(failed, text).toBe(true)
      expect(text).toContain('steps@1-3 is one of the 3 variations of steps@1')
      expect(text).toContain('{"from": "steps@1", "change": {…}}')
      expect(text).toContain('{"kind":"recorded","sound":"steps@1-3"}')
    }
    expect(made).toEqual([3, 2])
    // Alone it is looked at, and the only one there is, is all there is.
    expect((await makeWith(steps, { from: 'steps@1-3' }, host, {})).text).toMatch(
      /^This is steps@1/,
    )
    expect(await done({ from: 'rain@1-1', change: { number: 4 } })).toMatch(/^rain@2 is made/)
  })

  it('to no name at all is not one to what has a title of signs alone', async () => {
    expect(await done({ tune: { title: '?!', number: 4 } })).toMatch(/^piece@1 is made/)
    for (const from of ['', '  ']) {
      expect(await refusal({ from, change: { number: 5 } })).toMatch(/^No name was given\./)
      expect(await refusal({ from })).toMatch(/^No name was given\./)
    }
    expect(await done({ from: '?!', change: { number: 5 } })).toMatch(/^piece@2 is made/)
  })

  it('to a name that leads nowhere is told of those like it', async () => {
    expect(await refusal({ from: 'rian@1', change: { number: 4 } })).toContain('rain')
    const wrong = await refusal({ from: 'rain@7', change: { number: 4 } })
    expect(wrong).toContain('"rain" has no version 7')
  })

  it('to a thing of another kind is sent to the tool that makes those', async () => {
    await host.works.keep(workOf('Thunder', 1, 'sound'), [soundOf(1)])
    expect(await refusal({ from: 'thunder@1', change: { number: 4 } })).toBe(
      'thunder@1 is a sound. A change to it goes to make_sound.',
    )
    await host.works.draft({ kind: 'rehearsal', title: 'Duel', document: {} })
    expect(await refusal({ from: 'duel@draft', change: { number: 4 } })).toBe(
      'duel@draft is a rehearsal. A change to it goes to rehearse_game_audio.',
    )
  })

  it.each([
    ['reel', 'make_reel'],
    ['trial', 'try_sounds'],
  ] as const)('to a %s is told that nothing is changed in one', async (kind, tool) => {
    await host.works.keep(workOf('Late rain', 1, kind), [soundOf(1)])
    expect(await refusal({ from: 'late-rain@1', change: { number: 4 } })).toBe(
      `late-rain@1 is a ${kind}, and nothing is changed in one. ${tool} makes another.`,
    )
  })

  it('goes to the one of its own kind where another kind has the name', async () => {
    await host.works.keep(workOf('Hail', 1, 'sound'), [soundOf(1)])
    expect(await done({ tune: { title: 'Hail', number: 2 } })).toMatch(/^hail-2@1 is made/)
    expect(await done({ from: 'hail', change: { number: 5 } })).toMatch(/^hail-2@2 is made/)
    expect((await keptAs('hail-2@2')).document).toEqual({ title: 'Hail', number: 5 })
    expect(await done({ from: 'hail' })).toMatch(/^This is hail-2@2\./)
    // A version that is written is that one and no other.
    expect(await refusal({ from: 'hail@1' })).toContain('hail@1 is a sound.')
  })

  it('with a key that no document can use is refused', async () => {
    const change = JSON.parse('{"deep": {"__proto__": {"number": 4}}}') as JsonObject
    expect(await refusal({ from: 'rain@1', change })).toBe(
      'change.deep.__proto__: is a key no document can use',
    )
  })

  it('is refused where it goes deeper than any document does, however deep that is', async () => {
    for (const depth of [101, 20_000]) {
      const change = JSON.parse(`{"deep": ${'['.repeat(depth)}${']'.repeat(depth)}}`) as JsonObject
      expect(await refusal({ from: 'rain@1', change })).toBe(
        'change.deep[0][0][0][0]: holds more than 100 lists and objects in one another: no document does',
      )
    }
  })

  it('sent in the place of a whole one is taken as what it is', async () => {
    const text = await done({ from: 'rain@1', tune: { about: 'sky' } })
    expect(text).toContain('- tune: has no "number", so it was read as a change to rain@1')
    expect((await keptAs('rain@2')).document).toEqual({ ...RAIN, about: 'sky' })
  })

  it('gives way to a whole one that says what it is set against', async () => {
    await done({ tune: { ...RAIN, number: 4 } })
    const text = await done({ from: 'rain@1', tune: { title: 'Rain', number: 5 } })
    expect(text).toContain('since rain@1: ')
    expect((await keptAs('rain@3')).document).toEqual({ title: 'Rain', number: 5 })
  })
})

describe('what goes on from an older version than the newest of its title', () => {
  /** That its answer begins with this, and what comes right after it. */
  const beginsOlder = (text: string, [from, newest]: [number, number], next = ''): void => {
    const [first, second] = text.split('\n')
    expect(first).toBe(
      `This starts from version ${from}. The newest is version ${newest}, and what was changed there is not in this one.`,
    )
    expect(second.slice(0, next.length)).toBe(next)
  }

  beforeEach(async () => {
    for (const number of [3, 4, 5]) await done({ tune: { ...RAIN, number } })
  })

  it('says so before all else, where it is made, only checked, or refused', async () => {
    const from = 'rain@1'
    const looked = await done({ from, change: { number: 6 }, check: true })
    beginsOlder(looked, [1, 3], 'Nothing is wrong with it.')
    beginsOlder(await refusal({ from, change: { number: 'six' } }), [1, 3], 'Nothing was made: one')
    beginsOlder(await done({ from, change: { number: 6 } }), [1, 3], 'rain@4 is made.')
    const next = await done({ from: 'rain@3', change: { number: 7 } })
    beginsOlder(next, [3, 4], 'rain@5 is made.')
    // Part of a whole one is a change to it.
    beginsOlder(await done({ from: 'rain@2', tune: { about: 'sky' } }), [2, 5], 'rain@6 is made.')
  })

  it('says it as well where it goes on from a draft that was begun from that', async () => {
    const from = 'rain@draft'
    await refusal({ from: 'rain@2', change: { number: 'six' } })
    beginsOlder(await refusal({ from, change: { number: null } }), [2, 3], 'Nothing was made')
    beginsOlder(await done({ from, change: { number: 6 }, check: true }), [2, 3], 'Nothing is')
    beginsOlder(await done({ from }), [2, 3], 'rain@4 is made.')
    // Nothing was newer when this one was begun, and what it was begun from is gone by now.
    await done({ from: 'rain@4', change: { number: 7 }, check: true })
    const { works } = host
    await works.keep(workOf('Rain', 8), [soundOf(8)])
    const open = (name: string) =>
      name === 'rain@4' ? Promise.resolve({ wrong: 'it is gone', near: [] }) : works.open(name)
    host = { ...host, works: { ...works, open } }
    beginsOlder(await done({ from }), [4, 5], 'rain@6 is made.')
  })

  it('says nothing of it where that is no older one, or not what it goes on from', async () => {
    const plain = async (args: JsonObject): Promise<void> => {
      const text = await done(args)
      expect(text, JSON.stringify(args)).not.toContain('This starts from version')
    }
    await plain({ from: 'rain@3', change: { number: 6 }, check: true })
    await plain({ from: 'rain', change: { number: 6 }, check: true })
    await plain({ tune: { ...RAIN, number: 6 }, check: true })
    // Under another title it is one of that, however many that has already.
    for (const number of [6, 7, 8]) {
      await plain({ from: 'rain@1', change: { title: 'Hail', number }, check: true })
      await plain({ from: 'hail@draft' })
    }
    // A whole one is only set against what is named beside it, and so is what puts that right.
    await plain({ from: 'rain@1', tune: { ...RAIN, number: 6 }, check: true })
    await plain({ from: 'rain@draft', change: { number: 7 }, check: true })
    // One that is only looked at is no new one.
    for (const check of [false, true]) await plain({ from: 'rain@1', check })
    // What comes to the very same as the newest has all in it that this has.
    for (const check of [true, false]) await plain({ from: 'rain@1', change: { number: 5 }, check })
    expect(made).toEqual([3, 4, 5, 6, 7, 8])
  })

  it('says nothing of it where that comes to the newest once a name in it is mended', async () => {
    const mending: Craft<number> = {
      ...tunes,
      read: (sent, ...its) =>
        tunes.read({ ...sent, ...(sent.about === 'skie' && { about: 'sky' }) }, ...its),
    }
    const change = { from: 'rain@1', change: { about: 'skie' } }
    beginsOlder((await makeWith(mending, change, host, {})).text, [1, 3], 'rain@4 is made.')
    for (const check of [true, false]) {
      const { text } = await makeWith(mending, { ...change, check }, host, {})
      expect(text).toMatch(check ? /^Nothing is wrong with it/ : /^It is the same as rain@4/)
    }
  })

  it('says it of one that is still to the letter what comes with the package', async () => {
    // It goes by the name of that as well, which is of no version.
    const comesAs = ({ number }: JsonObject) => (number === 3 ? 'drizzle' : undefined)
    const args = { from: 'rain@1', change: { number: 6 } }
    const { text } = await makeWith({ ...tunes, comesAs }, args, host, {})
    beginsOlder(text, [1, 3], 'rain@4 is made.')
  })

  it('says it to the call that waits for it as well, as it was when that was begun', async () => {
    let open = (): void => undefined
    host = hostOf(host.works, 1)
    gate = new Promise((resolve) => {
      open = resolve
    })
    const begun = await done({ from: 'rain@1', change: { number: 6 } })
    beginsOlder(begun, [1, 3], 'rain is being made: ')
    open()
    beginsOlder(await done({ from: 'rain@draft' }), [1, 3], 'rain@4 is made.')
  })
})

describe('a name alone', () => {
  it('tells again what was made', async () => {
    await done({ tune: RAIN })
    const { text, data, pictures } = await call({ from: 'rain', picture: true })
    expect(text).toMatch(/^This is rain@1\.\n/)
    expect(text).toContain('-13.0 LUFS')
    expect(data).toMatchObject({ name: 'rain@1' })
    expect(pictures).toEqual([PNG])
    expect((await call({ from: 'rain' })).pictures).toBeUndefined()
    expect(made).toEqual([3])
  })

  it('makes a draft that has nothing wrong', async () => {
    await done({ tune: RAIN, check: true })
    expect(await done({ from: 'rain@draft' })).toMatch(/^rain@1 is made/)
  })
})

// --- What there is to start from -------------------------------------------------------------------

describe('a craft that has something to start from', () => {
  const BANK: Readonly<Record<string, JsonObject>> = {
    drizzle: { title: 'Light rain', number: 2 },
    rain: { title: 'Rain', number: 1 },
  }
  const withBank: Craft<number> = {
    ...tunes,
    base: (name) =>
      Object.hasOwn(BANK, name)
        ? { name, document: BANK[name] }
        : {
            wrong: 'No tune that comes with it has that name.',
            near: nearestNames(name, Object.keys(BANK)),
          },
  }
  const ask = async (args: JsonObject): Promise<string> =>
    (await makeWith(withBank, args, host, {})).text

  it('makes it as it is, or with a change to it, where nothing that was made has its name', async () => {
    expect(await ask({ from: 'drizzle' })).toMatch(/^light-rain@1 is made\./)
    expect((await keptAs('light-rain@1')).document).toEqual(BANK.drizzle)
    expect(await ask({ from: 'drizzle' })).toMatch(/^It is the same as light-rain@1, so nothing/)

    const changed = await ask({ from: 'Drizzle', change: { number: 4 } })
    expect(changed).toMatch(/^light-rain@2 is made\./)
    expect(changed).toContain('since light-rain@1: ')
    expect((await keptAs('light-rain@2')).document).toEqual({ title: 'Light rain', number: 4 })
    // It is no version of anything that was made, and is none where it was a draft first.
    expect(await keptAs('light-rain@2')).not.toHaveProperty('from')
    await ask({ from: 'drizzle', change: { number: 5 }, check: true })
    expect(await ask({ from: 'light-rain@draft' })).toMatch(/^light-rain@3 is made\./)
    expect(await keptAs('light-rain@3')).not.toHaveProperty('from')
    expect(BANK.drizzle).toEqual({ title: 'Light rain', number: 2 })
  })

  it('takes a part of a whole one as a change to it', async () => {
    const text = await ask({ from: 'drizzle', tune: { about: 'sky' } })
    expect(text).toContain('- tune: has no "number", so it was read as a change to drizzle')
    expect((await keptAs('light-rain@1')).document).toEqual({ ...BANK.drizzle, about: 'sky' })
  })

  it('takes what was made under its name before it', async () => {
    await done({ tune: RAIN })
    await ask({ from: 'rain', change: { about: 'sky' } })
    expect(await keptAs('rain@2')).toMatchObject({
      document: { ...RAIN, about: 'sky' },
      from: 'rain@1',
    })
  })

  it('takes it where something of another kind has its name', async () => {
    await host.works.keep(workOf('Rain', 7, 'sound'), [soundOf(1)])
    expect(await ask({ from: 'rain' })).toMatch(/^rain-2@1 is made\./)
    expect((await keptAs('rain-2@1')).document).toEqual(BANK.rain)
  })

  it('takes it before a draft of its name, and says where that is', async () => {
    await done({ tune: { title: 'Rain', number: 8 }, check: true })
    const text = await ask({ from: 'rain', change: { about: 'sky' } })
    expect(text).toMatch(/- from: .*rain@draft/)
    expect((await keptAs('rain@1')).document).toEqual({ ...BANK.rain, about: 'sky' })
    expect(await ask({ from: 'rain@draft' })).toMatch(/^rain@2 is made/)
    expect((await keptAs('rain@2')).document).toEqual({ title: 'Rain', number: 8 })
    // So it does where nothing is changed in it.
    await done({ tune: { title: 'Drizzle', number: 8 }, check: true })
    expect(await ask({ from: 'drizzle' })).toMatch(/- from: .*drizzle@draft/)
  })

  it('tells of what is like a name that leads nowhere, there and among what was made', async () => {
    const nothing = 'There is nothing named "drizzel". No tune that comes with it has that name.'
    const asked = { from: 'drizzel', change: { number: 4 } }
    await done({ tune: { title: 'Harbour', number: 1 } })
    expect(await ask(asked)).toBe(`${nothing} Nearest: drizzle.`)
    // What was made is told of where nothing is like it, and is not called near.
    expect(await ask({ from: 'blorptang' })).toBe(
      'There is nothing named "blorptang". No tune that comes with it has that name. There is: harbour.',
    )
    await done({ tune: { title: 'Drizzling', number: 1 } })
    expect(await ask(asked)).toBe(`${nothing} Nearest: drizzling, drizzle.`)
    // A version is one of something that was made, and what comes with the package has none.
    expect(await ask({ ...asked, from: 'drizzling@7' })).toBe(
      '"drizzling" has no version 7. It has version 1. Nearest: drizzling@1.',
    )
  })

  it('says of one that has no versions how it is asked for', async () => {
    const text = await ask({ from: 'drizzle@2', change: { number: 4 } })
    expect(text).toContain('There is nothing named "drizzle@2"')
    expect(text).toContain('{"from":"drizzle"}')
    expect(made).toEqual([])
  })
})

// --- Looked at first -------------------------------------------------------------------------------

describe('a check', () => {
  it('tells what it comes to, makes nothing, and keeps it as a draft', async () => {
    expect(await done({ tune: { title: 'Rain', number: 12 }, check: true })).toBe(
      [
        'Nothing is wrong with it. It was only checked, and nothing was made.',
        '',
        'filled in or mended:',
        '- number: is 12, so it is 9',
        '',
        'It comes to 9.',
        '',
        'It is kept as rain@draft, and {"from":"rain@draft"} makes it.',
      ].join('\n'),
    )
    expect(made).toEqual([])
  })

  it('tells what is wrong as a making does', async () => {
    expect(await refusal({ tune: { title: 'Rain' }, check: true })).toContain('Nothing was made')
  })

  it('looks at a change to what was made', async () => {
    await done({ tune: RAIN })
    expect(await done({ from: 'rain@1', change: { number: 6 }, check: true })).toContain(
      'It comes to 6.',
    )
    expect(made).toEqual([3])
    expect((await keptAs('rain')).document).toEqual(RAIN)
  })

  it('reads a version anew, says which one, and leaves all that is kept as it is', async () => {
    await done({ tune: { title: 'Rain', number: 12 } })
    await done({ tune: RAIN })
    await done({ from: 'rain@2', change: { number: 6 }, check: true })
    const text = await done({ from: 'rain@1', check: true })
    expect(text).toBe(
      [
        'rain@1 was checked anew, by what live-mix knows today. Nothing is wrong with it, and nothing was made.',
        '',
        'filled in or mended:',
        '- number: is 12, so it is 9',
        '',
        'It comes to 9.',
        '',
        'What was measured of its sound is in its report, which {"from":"rain@1"} answers with. A change to it is sent as {"from": "rain@1", "change": {…}}.',
      ].join('\n'),
    )
    expect(made).toEqual([9, 3])
    // Without a version it is the newest, and the change to that one is still there to be made.
    expect(await done({ from: 'rain', check: true })).toMatch(/^rain@2 was checked anew, /)
    expect(await host.works.open('rain@draft')).toMatchObject({
      draft: { document: { number: 6 } },
    })
  })

  it('tells of a new one and of a version first what does not go together in it, which says what it comes to', async () => {
    const rubbing: Craft<number> = {
      ...tunes,
      before: () =>
        Promise.resolve({
          ...{ wrong: 'two of its notes rub', lines: ['1. B3 beside C4'] },
          outline: 'It comes to 3, less those two.',
        }),
    }
    const asked = async (args: JsonObject): Promise<string> =>
      (await makeWith(rubbing, { ...args, check: true }, host, {})).text
    expect(await asked({ tune: RAIN })).toBe(
      [
        'It can be made, but two of its notes rub. It was only checked, and nothing was made.',
        '',
        '1. B3 beside C4',
        '',
        'It comes to 3, less those two.',
        '',
        'It is kept as rain@draft, and {"from":"rain@draft"} makes it.',
      ].join('\n'),
    )
    await done({ tune: RAIN })
    expect(await asked({ from: 'rain@1' })).toBe(
      [
        'rain@1 was checked anew, by what live-mix knows today. Two of its notes rub, and nothing was made.',
        '',
        '1. B3 beside C4',
        '',
        'It comes to 3, less those two.',
        '',
        'What was measured of its sound is in its report, which {"from":"rain@1"} answers with. A change to it is sent as {"from": "rain@1", "change": {…}}.',
      ].join('\n'),
    )
  })

  it('finds in a version what was not known when it was made', async () => {
    await done({ tune: RAIN })
    await done({ from: 'rain@1', change: { number: 6 }, check: true })
    const stricter: Craft<number> = {
      ...tunes,
      read: async (...its) => ({
        ...(await tunes.read(...its)),
        ...{ thing: null, issues: [{ kind: 'wrong', path: 'number', message: 'is too few' }] },
      }),
    }
    const { text, failed } = await makeWith(stricter, { from: 'rain', check: true }, host, {})
    expect(failed).toBe(true)
    expect(text).toBe(
      [
        'rain@1 was checked anew, by what live-mix knows today.',
        'Nothing was made: one thing is wrong.',
        '- number: is too few',
        '',
        'It is kept as rain@1. Send only what puts it right, and null for a field that should not be there: {"from": "rain@1", "change": {…}}',
      ].join('\n'),
    )
    expect(await host.works.open('rain@draft')).toMatchObject({
      draft: { document: { number: 6 } },
    })
  })

  it('waits for nothing that is being made, and is of the version that is there', async () => {
    await done({ tune: RAIN })
    host = hostOf(host.works, 1)
    let open = (): void => undefined
    gate = new Promise((resolve) => {
      open = resolve
    })
    await done({ from: 'rain@1', change: { number: 5 } })
    expect(await done({ from: 'rain', check: true })).toMatch(/^rain@1 was checked anew, /)
    open()
    expect(await done({ from: 'rain' })).toMatch(/^rain@2 is made\./)
  })

  it('of a version whose sound is gone says how it is made again', async () => {
    await done({ tune: RAIN })
    const gone = {
      ...(await keptAs('rain@1')),
      files: { audio: [], document: '/made/rain@1.json' },
    }
    host = { ...host, works: { ...host.works, open: () => Promise.resolve({ work: gone }) } }
    expect(await done({ from: 'rain@1', check: true })).toMatch(
      /^Nothing is wrong with it\.[^]*\{"from":"rain@draft"\} makes it\.$/,
    )
  })
})

// --- What cannot be meant --------------------------------------------------------------------------

describe('a call that says too much or too little', () => {
  it('is told what to send', async () => {
    const asked: [JsonObject, string][] = [
      [{}, 'Send "tune" for a new one, or "from" and "change"'],
      [{ tune: RAIN, change: {} }, 'Send one of the two.'],
      [{ change: { number: 3 } }, '"change" needs "from"'],
      [{ stop: true }, '"stop" needs "from"'],
      [{ from: 'rain', stop: true }, 'Nothing is being made under the name rain.'],
      [{ from: 'rain' }, 'nothing has been made yet'],
    ]
    for (const [args, said] of asked) expect(await refusal(args)).toContain(said)
    expect(made).toEqual([])
  })
})

// --- One that takes longer than a call waits --------------------------------------------------------

describe('a making that outlasts the call', () => {
  let open: () => void

  beforeEach(() => {
    host = hostOf(memoryWorks(), 1)
    gate = new Promise((resolve) => {
      open = resolve
    })
  })

  it('goes on, and the next call waits for the same', async () => {
    const { text, data } = await call({ tune: RAIN })
    expect(text).toContain('rain is being made: 25% is done, a quarter of it is made.')
    const next = 'Call make_music again with {"from":"rain@draft"} and nothing else'
    expect(text).toContain(next)
    expect(data).toEqual({ making: 'rain', done: 0.256 })
    // By that name or by its title it is waited for, and each answer asks for the same call.
    for (const from of ['rain@draft', 'rain']) expect(await done({ from })).toContain(next)
    open()
    expect(await done({ from: 'rain@draft' })).toMatch(/^rain@1 is made/)
    expect(made).toEqual([3])
    expect(await done({ from: 'rain' })).toMatch(/^This is rain@1/)
  })

  it('has a whole one of its name made beside it, which its draft is of from then on', async () => {
    await call({ tune: RAIN })
    const { text } = await call({ from: 'rain', tune: { ...RAIN, number: 5 } })
    expect(text).toContain('again with {"from":"rain@draft"} and')
    // The first is still waited for by what was sent, and no longer by a name that is not its own.
    expect(await done({ tune: RAIN })).toContain('again with {"from":"rain"} and')
    open()
    expect(await done({ from: 'rain@draft' })).toMatch(/^rain@\d is made/)
    expect((await keptAs('rain')).document).toMatchObject({ number: 5 })
    expect(made).toEqual([3, 5])
  })

  it('is joined by the same document sent again', async () => {
    await call({ tune: RAIN })
    expect(await done({ tune: { number: 3, title: 'Rain' } })).toContain('is being made')
    open()
    expect(await done({ tune: RAIN })).toMatch(/^rain@1 is made/)
    expect(made).toEqual([3])
  })

  it('is made once also where reading what was said before takes longer than that', async () => {
    host = hostOf(memoryWorks())
    let isRead = (): void => undefined
    const reading = new Promise<string[]>((resolve) => {
      isRead = () => resolve(['They called it dull.'])
    })
    const slow: Craft<number> = {
      ...tunes,
      read: async (...its) => ({ ...(await tunes.read(...its)), before: () => reading }),
    }
    const first = call({ tune: RAIN })
    await vi.waitFor(() => expect(made).toEqual([3]))
    const again = makeWith(slow, { tune: RAIN }, host, {})
    // The second one comes as far as it can by itself.
    for (let n = 0; n < 50; n += 1) await Promise.resolve()
    open()
    expect((await first).text).toMatch(/^rain@1 is made/)
    isRead()
    expect((await again).text).toMatch(/^rain@1 is made/)
    expect(made).toEqual([3])
  })

  it('is not joined by the same document with another recording in it', async () => {
    const playing = (recording: string): Craft<number> => ({
      ...tunes,
      read: async (...its) => ({ ...(await tunes.read(...its)), recordings: [recording] }),
    })
    for (const recording of ['lib:rain', 'lib:rain', 'lib:hail'])
      await makeWith(playing(recording), { tune: RAIN }, host, {})
    open()
    expect(made).toEqual([3, 3])
  })

  it('has a change to it wait, unless the change says to which version', async () => {
    open()
    await done({ tune: RAIN })
    gate = new Promise((resolve) => {
      open = resolve
    })
    await call({ from: 'rain@1', change: { number: 4 } })
    expect(await refusal({ from: 'rain', change: { number: 5 } })).toBe(
      'rain is being made. Wait for it with {"from":"rain@draft"}, and then send the change. One to the version before it can be sent now: {"from": "rain@1", "change": {…}}.',
    )
    await call({ from: 'rain@1', change: { number: 6 } })
    open()
    expect(made).toEqual([3, 4, 6])
  })

  it('takes a change once it is there, whether or not anybody has heard of it', async () => {
    await call({ tune: RAIN })
    open()
    await overWith('piece rain')
    expect(await done({ from: 'rain', change: { number: 5 } })).toMatch(/^rain@2 is made/)
    expect((await keptAs('rain@2')).document).toMatchObject({ number: 5 })
    expect(await done({ from: 'rain' })).toMatch(/^This is rain@2/)
  })

  it('has a change to the draft that it is made from wait as well', async () => {
    await call({ tune: RAIN })
    expect(await refusal({ from: 'rain@draft', change: { number: 5 } })).toBe(
      'rain is being made. Wait for it with {"from":"rain@draft"}, and then send the change.',
    )
    open()
    await overWith('piece rain')
    expect(await done({ from: 'rain@draft', change: { number: 5 } })).toMatch(/^rain@2 is made/)
  })

  it('has its number in the order in which it was asked for, whatever is done first', async () => {
    await call({ tune: RAIN })
    gate = undefined
    await call({ tune: { ...RAIN, number: 5 } })
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(await host.works.newest({ kind: 'piece', title: 'Rain' })).toBeUndefined()
    open()
    await overWith('piece rain')
    expect((await keptAs('rain@1')).document).toMatchObject({ number: 3 })
    expect((await keptAs('rain@2')).document).toMatchObject({ number: 5 })
  })

  it('goes by its own name where something else has that of its title', async () => {
    await host.works.keep(workOf('Rain', 1, 'sound'), [soundOf(1)])
    const text = await done({ tune: RAIN })
    expect(text).toContain('rain-2 is being made: ')
    expect(text).toContain('{"from":"rain-2","stop":true} ends it.')
    expect(await done({ from: 'rain-2' })).toContain('rain-2 is being made: ')
    expect(await refusal({ from: 'rain-2', change: { number: 5 } })).toBe(
      'rain-2 is being made. Wait for it with {"from":"rain-2@draft"}, and then send the change.',
    )
    expect(await done({ from: 'rain-2', stop: true })).toBe(
      'The making of rain-2 was ended. What was made of it before is as it was, and rain-2@draft is there to go on from.',
    )
    expect(await refusal({ from: 'rain-2', stop: true })).toBe(
      'Nothing is being made under the name rain-2.',
    )
    open()
  })

  it('is asked for with its picture where that was asked for', async () => {
    const { text } = await call({ tune: RAIN, picture: true })
    expect(text).toContain('again with {"from":"rain@draft","picture":true} and nothing else')
    open()
    expect((await call({ from: 'rain@draft', picture: true })).pictures).toHaveLength(1)
  })

  it('has no version before it to change, where it is the first', async () => {
    await call({ tune: RAIN })
    expect(await refusal({ from: 'rain', change: { number: 5 } })).toBe(
      'rain is being made. Wait for it with {"from":"rain@draft"}, and then send the change.',
    )
    open()
  })

  it('is ended by "stop", and is nothing but the draft that it was begun from', async () => {
    await call({ tune: RAIN })
    expect(await done({ from: 'rain', stop: true })).toBe(
      'The making of rain was ended. What was made of it before is as it was, and rain@draft is there to go on from.',
    )
    open()
    await gate
    expect(await host.works.newest({ kind: 'piece', title: 'Rain' })).toBeUndefined()
    expect(await host.works.open('rain')).toMatchObject({ draft: { document: RAIN } })
  })

  it('is not ended by "stop" once it is there, which says what it is called', async () => {
    await call({ tune: RAIN })
    open()
    await vi.waitFor(async () => expect(await host.making.madeAs('piece rain')).toBeDefined())
    const isThere =
      'rain@1 is made already, so there is nothing to stop. {"from":"rain"} answers with its report.'
    expect(await done({ from: 'rain', stop: true })).toBe(isThere)
    // Nobody has had its report by that.
    expect(await done({ from: 'rain', stop: true })).toBe(isThere)
    expect(await done({ from: 'rain' })).toMatch(/^rain@1 is made/)
    expect(await refusal({ from: 'rain', stop: true })).toBe(
      'Nothing is being made under the name rain.',
    )
  })

  it('is ended by "stop" also where another one of its name is there by then', async () => {
    await call({ tune: RAIN })
    open()
    await vi.waitFor(async () => expect(await host.making.madeAs('piece rain')).toBeDefined())
    gate = new Promise((resolve) => {
      open = resolve
    })
    await call({ tune: { ...RAIN, number: 5 } })
    expect(await done({ from: 'rain', stop: true })).toBe(
      'The making of rain was ended. What was made of it before is as it was, and rain@draft is there to go on from.',
    )
    open()
    await gate
    const [{ versions }] = await host.works.all()
    expect(versions).toEqual([1])
  })

  /** The version is written for as long as the test says, from the call of this on. */
  function slowlyWritten(): {
    readonly begun: () => boolean
    readonly end: (error?: Error) => void
  } {
    const { keep } = host.works
    let hasBegun = false
    let end = (_?: Error): void => undefined
    const written = new Promise<void>((resolve, reject) => {
      end = (error) => (error ? reject(error) : resolve())
    })
    const works: ToolHost['works'] = {
      ...host.works,
      keep: async (...its) => {
        hasBegun = true
        await written
        return keep(...its)
      },
    }
    host = { ...host, works }
    return { begun: () => hasBegun, end: (error) => end(error) }
  }

  it('is not ended by "stop" either while its version is written, which waits for that', async () => {
    const { begun, end } = slowlyWritten()
    await call({ tune: RAIN })
    open()
    await vi.waitFor(() => expect(begun()).toBe(true))
    const stop = done({ from: 'rain', stop: true })
    end()
    expect(await stop).toMatch(/^rain@1 is made already, so there is nothing to stop\./)
    expect(await done({ from: 'rain' })).toMatch(/^rain@1 is made/)
  })

  const failing: Craft<number> = {
    ...tunes,
    make: async () => {
      await gate
      throw new Error('the disk is full')
    },
  }

  it('tells the next call why it failed, and is begun anew after that', async () => {
    await makeWith(failing, { tune: RAIN }, host, {})
    open()
    await expect(makeWith(failing, { from: 'rain' }, host, {})).rejects.toThrow('the disk is full')
    expect(await done({ tune: RAIN })).toMatch(/^rain@1 is made/)
  })

  it('tells "stop" that it had failed, and why, where nobody has heard of that', async () => {
    const said =
      'The making of rain had failed already: the disk is full\nWhat was made of it before is as it was, and rain@draft is there to go on from.'
    await makeWith(failing, { tune: RAIN }, host, {})
    open()
    await new Promise((resolve) => setTimeout(resolve))
    expect(await done({ from: 'rain', stop: true })).toBe(said)
    // It is heard by that.
    expect(await refusal({ from: 'rain', stop: true })).toBe(
      'Nothing is being made under the name rain.',
    )
    // So it is where all was made and could not be written.
    const { begun, end } = slowlyWritten()
    await call({ tune: RAIN })
    await vi.waitFor(() => expect(begun()).toBe(true))
    const stop = done({ from: 'rain', stop: true })
    end(new Error('the disk is full'))
    expect(await stop).toBe(said)
  })
})

// --- One whose program ends first -------------------------------------------------------------------

describe('what was written', () => {
  let told: string[]

  /** Calls for something that is still being made when its program ends. Another one goes on over the same works. */
  async function cutOff(args: JsonObject): Promise<string> {
    const { works } = host
    host = hostOf(works, 1)
    gate = new Promise(() => undefined)
    told = []
    const { text } = await call(args, { onKept: (name) => told.push(name) })
    // One that goes on from an older version is told so first.
    expect(text).toMatch(/^(?:This starts from version 1\. .*\n)?rain(-2)? is being made/)
    gate = undefined
    host = hostOf(works)
    return text
  }

  it('is kept before anything is made of it, and is made by its name where the program ended first', async () => {
    const text = await cutOff({ tune: RAIN })
    expect(text).toMatch(
      /\nWhat was sent is kept as rain@draft, so that call makes it where the server was ended in between\.$/,
    )
    // Whoever is not there for the answer has heard of it.
    expect(told).toEqual(['rain@draft'])
    expect(await done({ from: 'rain' })).toMatch(/^rain@1 is made\./)
    expect((await keptAs('rain@1')).document).toEqual(RAIN)

    await cutOff({ from: 'rain', change: { number: 4 } })
    expect(await done({ from: 'rain@draft', change: { about: 'sky' } })).toMatch(
      /^rain@2 is made\.[^]*since rain@1: /,
    )
    expect((await keptAs('rain@2')).document).toEqual({ ...RAIN, number: 4, about: 'sky' })
    // A whole one of its title takes the place of the last one, as one with a mistake does.
    await cutOff({ tune: { ...RAIN, number: 5 } })
    expect(await done({ from: 'rain@draft' })).toMatch(/^rain@3 is made\./)
  })

  it('is told to be nowhere else where the draft of its title is another one that was never made', async () => {
    await done({ tune: RAIN })
    await done({ from: 'rain@1', change: { number: 4 }, check: true })
    const text = await cutOff({ from: 'rain@1', change: { number: 5 } })
    expect(text).toMatch(
      /\nOnly this run of the server has what was sent, so send it again where the server was ended in between\.$/,
    )
    expect(told).toEqual([])
    expect(await host.works.open('rain@draft')).toMatchObject({
      draft: { document: { number: 4 } },
    })
  })

  it('is named where its title alone leads to the version that it was a change to', async () => {
    await done({ tune: RAIN })
    await cutOff({ from: 'rain', change: { number: 4 } })
    expect(await done({ from: 'rain' })).toMatch(
      /^This is rain@1\. A change to it that is not made yet is kept as rain@draft\.\n/,
    )
    expect(await done({ from: 'rain@1' })).toMatch(/^This is rain@1\.\n/)
    await done({ from: 'rain@draft' })
    expect(await done({ from: 'rain' })).toMatch(/^This is rain@2\.\n/)
  })

  it('is named there also where a title that comes to the same name had its draft first', async () => {
    await done({ tune: { ...RAIN, title: 'Rain!' }, check: true })
    await done({ tune: RAIN })
    await cutOff({ from: 'rain', change: { number: 4 } })
    expect(await done({ from: 'rain' })).toMatch(
      /^This is rain@1\. A change to it that is not made yet is kept as rain-2@draft\.\n/,
    )
    expect(await done({ from: 'rain-2@draft' })).toMatch(/^rain@2 is made\./)
    expect(await done({ from: 'rain' })).toMatch(/^This is rain@2\.\n/)
  })

  it('is what the call that the answer asks for leads to, whatever its title has already', async () => {
    await done({ tune: RAIN })
    await done({ from: 'rain', change: { number: 4 } })
    const sent: JsonObject[] = [
      { tune: { ...RAIN, number: 5 } },
      { from: 'rain@1', change: { number: 6 } },
      { from: 'rain', tune: { ...RAIN, number: 7 } },
    ]
    for (const args of sent) {
      const next = / again with (.*) and nothing else/.exec(await cutOff(args))?.at(1) ?? ''
      // The second goes on from an older version, which is said first.
      expect(await done(JSON.parse(next) as JsonObject)).toMatch(
        /^(?:This starts from version 1\. The newest is version 3, .*\n)?rain@\d is made\./,
      )
    }
    expect(made.slice(-6)).toEqual([5, 5, 6, 6, 7, 7])
  })

  it('is told of and kept as its own, where another kind of thing has a draft of its title', async () => {
    const noises: Craft<number> = { ...tunes, kind: 'sound', field: 'noise' }
    const noise = (args: JsonObject) => makeWith(noises, args, host, {})
    await done({ tune: RAIN, check: true })
    host = hostOf(host.works, 1)
    gate = new Promise(() => undefined)
    const { text } = await noise({ noise: { ...RAIN, number: 1 } })
    expect(text).toContain('Call make_sound again with {"from":"rain-2@draft"} and nothing else')
    expect((await noise({ from: 'rain', stop: true })).text).toMatch(
      / as it was, and rain-2@draft is there to go on from\.$/,
    )
    gate = undefined
    host = hostOf(host.works)
    await noise({ from: 'rain-2@draft' })
    // What was only checked waits for its making, whatever is made of the version meanwhile.
    await noise({ from: 'rain-2@1', change: { number: 2 }, check: true })
    await noise({ from: 'rain-2@1', change: { number: 3 } })
    expect((await noise({ from: 'rain-2@draft' })).text).toMatch(
      /^This starts from version 1\. The newest is version 2, .*\nrain-2@3 is made\./,
    )
    expect(made.slice(-1)).toEqual([2])
    expect(await done({ from: 'rain@draft' })).toMatch(/^rain@1 is made\./)
  })

  it('takes the place of no draft that was never made, where it is a change to something else', async () => {
    await done({ tune: RAIN })
    await done({ from: 'rain@1', change: { number: 6 }, check: true })
    expect(await cutOff({ from: 'rain@1', change: { number: 4 } })).not.toContain('kept')
    expect(told).toEqual([])
    expect(await done({ from: 'rain@draft' })).toMatch(/^rain@2 is made\./)
    expect((await keptAs('rain@2')).document).toEqual({ ...RAIN, number: 6 })
  })

  it('is kept again once all that was sent at one time is made, whichever of it has the draft', async () => {
    await done({ tune: RAIN })
    host = hostOf(host.works, 1)
    let open = (): void => undefined
    gate = new Promise((resolve) => {
      open = resolve
    })
    const changes = [4, 6].map((number) => ({ from: 'rain@1', change: { number } }))
    // The second leaves the draft to the first one, which is not made yet.
    for (const sent of changes) await done(sent)
    open()
    for (const sent of changes) expect(await done(sent)).toMatch(/^rain@\d is made\./)
    expect(made).toEqual([3, 4, 6])
    expect((await keptAs('rain@3')).document).toEqual({ ...RAIN, number: 6 })

    const text = await cutOff({ from: 'rain', change: { number: 5 } })
    expect(text).toContain('\nWhat was sent is kept as rain@draft, ')
    expect(await done({ from: 'rain@draft' })).toMatch(/^rain@4 is made\./)
    expect((await keptAs('rain@4')).document).toEqual({ ...RAIN, number: 5 })
  })

  it('is looked for among all versions of its title at once, with none of them opened for that', async () => {
    await done({ tune: RAIN })
    for (const number of [4, 5, 6, 7]) await done({ from: 'rain', change: { number } })
    await done({ from: 'rain@1', change: { number: 8 }, check: true })
    const opened: string[] = []
    const { works } = host
    host = { ...host, works: { ...works, open: (name) => (opened.push(name), works.open(name)) } }
    expect(await done({ from: 'rain@1', change: { number: 9 } })).toMatch(
      /^This starts from version 1\. The newest is version 5, .*\nrain@6 is made\./,
    )
    expect(opened).toContain('rain@1')
    for (const version of [2, 3, 4]) expect(opened).not.toContain(`rain@${version}`)
    expect(await host.works.open('rain@draft')).toMatchObject({
      draft: { document: { number: 8 } },
    })
  })

  it('is all that is kept: a call that only names what is there has written nothing', async () => {
    await done({ tune: RAIN, check: true })
    const drafts: unknown[] = []
    const { works } = host
    const watched: Works = { ...works, draft: (its) => (drafts.push(its), works.draft(its)) }
    host = { ...host, works: watched }
    expect(await done({ from: 'rain@draft' })).toMatch(/^rain@1 is made\./)
    expect(drafts).toEqual([])
  })

  it('is made all the same where no draft can be kept', async () => {
    const draft = (): Promise<never> => Promise.reject(new Error('no room'))
    host = { ...host, works: { ...memoryWorks(), draft } }
    expect(await cutOff({ tune: RAIN })).not.toContain('is kept')
    expect(await done({ tune: RAIN })).toMatch(/^rain@1 is made\./)
  })
})
