// What every tool that makes something does alike: a whole document or a
// change to one that was made, what is wrong with it told at once and kept, a
// version for each that is made, and a call that does not wait for ever. What
// is made here is a tune of one number, so that nothing is rendered.

import { beforeEach, describe, expect, it } from 'vitest'

import { type JsonObject } from '../../core/json'
import { applyChange } from '../change'
import { type Issue } from '../issues'
import { inline } from '../jobs'
import { HeldRenders } from '../piece'
import { type ToolHost } from '../tools/host'
import { type Craft, makeWith } from '../tools/make'
import { Making } from '../tools/making'
import { memoryWorks } from '../tools/memory-works'
import { type ToolAnswer, type ToolRun } from '../tools/tool'
import { type KeptWork, type Works } from '../tools/works'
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
  outline: (number) => `It comes to ${number}.`,
  async make(number, { title }, _, { onProgress, signal }) {
    made.push(number)
    onProgress(0.25, 'a quarter of it is made')
    await gate
    signal.throwIfAborted()
    const { report } = workOf(title as string)
    const loudness = -10 - number
    return {
      audio: [soundOf(number)],
      report: { ...report, whole: { ...report.whole, loudness } },
      picture: PNG,
    }
  },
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

  it('is the next version of its title, set against the one before', async () => {
    await done({ tune: RAIN })
    const text = await done({ tune: { ...RAIN, number: 5 } })
    expect(text).toMatch(/^rain@2 is made\.\n/)
    expect(text).toContain('since rain@1: ')
    // It was written anew and not changed from it.
    expect(await keptAs('rain@2')).not.toHaveProperty('from')
  })

  it('is not made a second time', async () => {
    await done({ tune: RAIN })
    const { text, pictures } = await call({ tune: { number: 3, title: 'Rain' }, picture: true })
    expect(text).toMatch(/^It is the same as rain@1, so nothing was made\.\n/)
    expect(text).toContain('-13.0 LUFS')
    expect(pictures).toEqual([PNG])
    expect(made).toEqual([3])
  })

  it('is made again where a person deleted its sound', async () => {
    const works = memoryWorks()
    const gone = { audio: [], document: '/rain/1.json' }
    host = hostOf({
      ...{ keep: works.keep.bind(works), draft: works.draft.bind(works) },
      ...{ open: works.open.bind(works), audio: works.audio.bind(works) },
      ...{ picture: works.picture.bind(works), all: works.all.bind(works) },
      newest: async (its) => {
        const newest = await works.newest(its)
        return newest && { ...newest, files: gone }
      },
    })
    await done({ tune: RAIN })
    expect(await done({ tune: RAIN })).toMatch(/^rain@2 is made/)
    expect(made).toEqual([3, 3])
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
        'It is kept as rain@draft. Send only what puts it right: {"from": "rain@draft", "change": {…}}',
      ].join('\n'),
    )
    expect(made).toEqual([])
    expect(await done({ from: 'rain@draft', change: { number: 3 } })).toMatch(/^rain@1 is made/)
    expect(made).toEqual([3])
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

  it('is not told of more than a model can use', async () => {
    const many: Craft<number> = {
      ...tunes,
      read: () =>
        Promise.resolve({
          thing: null,
          document: null,
          issues: Array.from({ length: 30 }, (_, i) => ({
            ...{ kind: 'wrong' as const, path: `n${i}`, message: 'is wrong' },
          })),
        }),
    }
    const { text } = await makeWith(many, { tune: {} }, host, {})
    expect(text.split('\n').filter((line) => line.startsWith('- '))).toHaveLength(25)
    expect(text).toContain('- and 6 more')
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
  })

  it('with a key that no document can use is refused', async () => {
    const change = JSON.parse('{"deep": {"__proto__": {"number": 4}}}') as JsonObject
    expect(await refusal({ from: 'rain@1', change })).toBe(
      'change.deep.__proto__: is a key no document can use',
    )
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

describe('a name alone', () => {
  it('tells again what was made', async () => {
    await done({ tune: RAIN })
    const { text, data, pictures } = await call({ from: 'rain', picture: true })
    expect(text).toMatch(/^This is rain@1\.\n/)
    expect(text).toContain('-13.0 LUFS')
    expect(data).toMatchObject({ name: 'rain@1' })
    expect(pictures).toEqual([PNG])
    expect(made).toEqual([3])
  })

  it('makes a draft that has nothing wrong', async () => {
    await done({ tune: RAIN, check: true })
    expect(await done({ from: 'rain@draft' })).toMatch(/^rain@1 is made/)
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
    expect(text).toContain('{"from":"rain"}')
    expect(data).toEqual({ making: 'rain', done: 0.25 })
    expect(await done({ from: 'rain' })).toContain('is being made')
    open()
    expect(await done({ from: 'rain' })).toMatch(/^rain@1 is made/)
    expect(made).toEqual([3])
    expect(await done({ from: 'rain' })).toMatch(/^This is rain@1/)
  })

  it('is joined by the same document sent again', async () => {
    await call({ tune: RAIN })
    open()
    expect(await done({ tune: RAIN })).toMatch(/^rain@1 is made/)
    expect(made).toEqual([3])
  })

  it('has a change to it wait, unless the change says to which version', async () => {
    open()
    await done({ tune: RAIN })
    gate = new Promise((resolve) => {
      open = resolve
    })
    await call({ from: 'rain@1', change: { number: 4 } })
    expect(await refusal({ from: 'rain', change: { number: 5 } })).toContain(
      'Another version of rain is being made. Wait for it with {"from":"rain"}',
    )
    await call({ from: 'rain@1', change: { number: 6 } })
    open()
    expect(made).toEqual([3, 4, 6])
  })

  it('is ended by "stop", and nothing of it is kept', async () => {
    await call({ tune: RAIN })
    expect(await done({ from: 'rain', stop: true })).toContain('The making of rain was ended.')
    open()
    await gate
    expect(await refusal({ from: 'rain' })).toContain('nothing has been made yet')
  })

  it('tells the next call why it failed, and is begun anew after that', async () => {
    const failing: Craft<number> = {
      ...tunes,
      make: async () => {
        await gate
        throw new Error('the disk is full')
      },
    }
    await makeWith(failing, { tune: RAIN }, host, {})
    open()
    await expect(makeWith(failing, { from: 'rain' }, host, {})).rejects.toThrow('the disk is full')
    expect(await done({ tune: RAIN })).toMatch(/^rain@1 is made/)
  })
})
