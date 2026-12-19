// A series is all in one folder whose files have the same name but for their
// numbers. A label changes what a sound is called and not what its file is, and
// a model can give any sound any name. So one of a rejected series stays out
// whatever it is called by now, and nothing goes with the series for a name that
// it was given.

import { rejectedIn } from '../tools/rejections-kept'
import { beforeEach, describe, expect, it } from 'vitest'

import { type JsonObject } from '../../core/json'
import { madeId } from '../../library/__tests__/made-sounds'
import { describeSoundsTool } from '../tools/describe-sounds'
import { type ToolHost } from '../tools/host'
import { labelSound } from '../tools/label-sound'
import { type ToolLibrary } from '../tools/library'
import { memoryRecords } from '../tools/records'
import {
  answerOf,
  instrumentIn,
  keptIn,
  kicks,
  pianoNotes,
  say,
  searched,
  WHEN,
  wrongIn,
} from './rejections-support'
import { type Filed, hostOf, kitOf, libraryOf, listed } from './tools-support'

const PACKS = '/home/me/Packs'
const MORE = '/home/me/More Packs'
const KICKS = [1, 2, 3].map(madeId)
const THUMP = madeId(4)
const ROUND = madeId(5)

let folder: (Filed | ReturnType<typeof kitOf>)[]
let library: ToolLibrary
let host: ToolHost

beforeEach(() => {
  folder = [
    ...kicks('Kicks', ['1', '2', '3'], 1),
    listed('Kicks/Deep Thump.wav', { number: 4, seconds: 0.4 }),
    listed('Kicks/Round Kick.wav', { number: 5, seconds: 0.4 }),
  ]
  library = libraryOf({ [PACKS]: folder })
  host = hostOf({ library })
})

const label = (args: JsonObject): Promise<string> => answerOf(labelSound, args, host)
const described = (sound: string): Promise<string> =>
  answerOf(describeSoundsTool, { sounds: [sound] }, host)
/** Which of these are offered. */
async function leftOf(ids: readonly string[]): Promise<readonly string[]> {
  const rejected = await rejectedIn(host)
  return ids.filter((id) => rejected.by({ id }) === undefined)
}
const ALL = [...KICKS, THUMP, ROUND]
const WHOLE = { reject: ['Kick 1'], whole: 'series', said: 'boomy' } as const

describe('a series that was rejected', () => {
  it.each([
    ['a model', false],
    ['the person', true],
  ])('keeps out one of it that %s gives another name', async (_, person) => {
    await say(host, WHOLE)
    await label({ sound: KICKS[1], name: 'Thud', person })
    const { text, own } = await searched(host, { text: 'thud', from: 'library' })
    expect(own).not.toContain(KICKS[1])
    expect(text).toContain('the series "Kick #"')
    expect(await described('Thud')).toMatch(/rejected with the series "Kick #" \("boomy"\)/)
    expect(await leftOf(ALL)).toEqual([THUMP, ROUND])
  })

  it.each([
    ['a model', false],
    ['the person', true],
  ])('takes in nothing that %s gives such a name', async (_, person) => {
    await say(host, WHOLE)
    await label({ sound: THUMP, name: 'Kick 9', person })
    const { own } = await searched(host, { text: 'kick', from: 'library' })
    expect([...own].sort()).toEqual([THUMP, ROUND])
    expect(await described('Kick 9')).not.toContain('rejected')
  })

  it('has all that its files say, whatever they are called when it is rejected', async () => {
    await label({ sound: KICKS[1], name: 'Thud' })
    await label({ sound: THUMP, name: 'Kick 9' })
    expect(await say(host, WHOLE)).toContain('That leaves out 3 sounds now')
    expect(await leftOf(ALL)).toEqual([THUMP, ROUND])
  })

  it.each([
    ['by one of it that is called something else', 'Thud'],
    ['by its path', `${PACKS}/Kicks/Kick #`],
    ['by its name', 'Kick #'],
  ])('is meant %s', async (_, asked) => {
    for (const [index, name] of ['Thud', 'Boom', 'Bang'].entries()) {
      await label({ sound: KICKS[index], name })
    }
    await say(host, { reject: [asked], whole: 'series' })
    expect(await keptIn(host)).toMatchObject([
      { what: 'series', within: PACKS, id: 'Kicks', series: 'Kick #', files: true },
    ])
    expect(await leftOf(ALL)).toEqual([THUMP, ROUND])
  })

  it('is none for a number that only a label gives', async () => {
    await label({ sound: THUMP, name: 'Boing 9' })
    expect(await wrongIn(host, { reject: ['Boing 9'], whole: 'series' })).toEqual([
      `${THUMP} "Boing 9" has no number in the name of its file, so it is of no series. "whole":"folder" rejects all that lies in its folder.`,
    ])
    expect((await wrongIn(host, { reject: ['Boing #'], whole: 'series' }))[0]).toContain(
      '"Boing #" is the name of no sound.',
    )
  })

  it('is left in by its files too, where its folder is rejected', async () => {
    await label({ sound: KICKS[1], name: 'Thud' })
    await label({ sound: THUMP, name: 'Kick 9' })
    await say(host, { reject: [`${PACKS}/Kicks`], allow: [`${PACKS}/Kicks/Kick #`] })
    expect(await leftOf(ALL)).toEqual(KICKS)
  })
})

describe('what lies beside something that was rejected', () => {
  const besideOf = async (id: string) => {
    const entry = library.get(id)
    if (!entry) throw new Error(`there is no ${id}`)
    return (await rejectedIn(host)).beside(entry)
  }

  it('is of its series by the names of both files', async () => {
    await say(host, { reject: [KICKS[0]] })
    await label({ sound: KICKS[0], name: 'Boom' })
    await label({ sound: KICKS[1], name: 'Thud' })
    await label({ sound: THUMP, name: 'Kick 9' })
    expect(await besideOf(KICKS[1])).toEqual({ folder: 1, series: 1 })
    expect(await besideOf(KICKS[2])).toEqual({ folder: 1, series: 1 })
    expect(await besideOf(THUMP)).toEqual({ folder: 1, series: 0 })
  })

  it('has it beside itself once, under however many names that lies there', async () => {
    folder.push(listed('Kicks/Copy 1.wav', { number: 1, seconds: 0.4 }))
    await library.add(PACKS)
    await say(host, { reject: [KICKS[0]] })
    expect(await besideOf(KICKS[1])).toEqual({ folder: 1, series: 1 })
  })
})

describe('a sound that lies in several places', () => {
  it('is of the series of each of its files in a folder', async () => {
    // By its place it comes before the other, and is what the sound is called.
    folder.unshift(listed('Kicks/A Boom.wav', { number: 2, seconds: 0.4 }))
    library = libraryOf({ [PACKS]: folder })
    host = hostOf({ library })
    expect(library.get(KICKS[1])?.name).toBe('A Boom')
    await say(host, WHOLE)
    expect(await leftOf(ALL)).toEqual([THUMP, ROUND])
  })

  it('is offered from a folder where its file is of another', async () => {
    library = libraryOf({
      [PACKS]: folder,
      [MORE]: [
        listed('Best/Kick 7.wav', { number: 1, seconds: 0.4 }),
        listed('Best/Boom.wav', { number: 2, seconds: 0.4 }),
      ],
    })
    host = hostOf({ library })
    await say(host, { reject: [`${PACKS}/Kicks/Kick #`, `${MORE}/Best/Kick #`] })
    expect(await leftOf(ALL)).toEqual([KICKS[1], THUMP, ROUND])
    const entry = library.get(KICKS[1])
    if (!entry) throw new Error('it is not there')
    expect((await rejectedIn(host)).left(entry).places).toMatchObject([{ path: 'Best/Boom.wav' }])
  })
})

describe('an instrument', () => {
  it('is of a series by its own name', async () => {
    folder.push(kitOf('Kits/Grand 1.sfz', [[36, 4]]), kitOf('Kits/Grand 2.sfz', [[36, 5]]))
    library = libraryOf({ [PACKS]: folder })
    host = hostOf({ library })
    const { hits } = await library.search({ type: 'instrument', limit: Infinity })
    const ids = hits.map(({ entry }) => entry.id)
    expect(ids).toHaveLength(2)
    await say(host, { reject: [ids[0]], whole: 'series' })
    expect(await keptIn(host)).toMatchObject([{ what: 'series', id: 'Kits', series: 'Grand #' }])
    expect(await leftOf(ids)).toEqual([])
  })

  it('is so where the names of its recordings make it, and by none of those', async () => {
    folder.push(...pianoNotes('Kits', 'Grand 1', 100))
    library = libraryOf({ [PACKS]: folder })
    host = hostOf({ library })
    const id = await instrumentIn(library, 'Grand 1')
    await say(host, { reject: [id], whole: 'series' })
    expect(await keptIn(host)).toMatchObject([{ what: 'series', id: 'Kits', series: 'Grand #' }])
    expect(await leftOf([id])).toEqual([])
  })
})

describe('a sound that is a part of a file', () => {
  it('is of a series by its own name, and not with all that lies in that file', async () => {
    const parts = ['Tom 1', 'Tom 2', 'Rim'].map((name, index): Filed => {
      const { found } = listed('Kits/Take 7.wav', { number: 6 + index })
      const stretch = { from: 100 * index, to: 100 * index + 100 }
      return { found: { ...found, name, place: { ...found.place, stretch } } }
    })
    library = libraryOf({ [PACKS]: [...folder, ...parts] })
    host = hostOf({ library })
    const ids = parts.map(({ found }) => found.id)
    await say(host, { reject: [ids[0]], whole: 'series' })
    expect(await keptIn(host)).toMatchObject([{ what: 'series', id: 'Kits', series: 'Tom #' }])
    expect(await leftOf(ids)).toEqual([ids[2]])
  })
})

describe('a series that was kept by what its sounds were called', () => {
  const OLDER: JsonObject = {
    ...{ what: 'series', within: PACKS, folder: 'folder 1', id: 'Kicks' },
    ...{ series: 'Tom #', name: 'Tom #', why: 'dull', when: WHEN },
  }
  const keep = async (record: JsonObject): Promise<void> => {
    const records = memoryRecords()
    await records.keep('rejections', 'an older one', record)
    host = hostOf({ library, records })
    await library.correct(THUMP, { by: 'model', name: 'Tom 1' })
    await library.correct(ROUND, { by: 'person', name: 'Tom 2' })
  }

  it('goes on by that, while no file there has its name', async () => {
    await keep(OLDER)
    expect(await leftOf(ALL)).toEqual(KICKS)
    expect((await rejectedIn(host)).isAny).toBe(true)
    folder.push(listed('Kicks/Tom 7.wav', { number: 7, seconds: 0.4 }))
    await library.add(PACKS)
    expect(await leftOf([...ALL, madeId(7)])).toEqual(ALL)
  })

  it('is lifted by its name, as it was', async () => {
    await keep(OLDER)
    await say(host, { allow: [`${PACKS}/Kicks/Tom #`] })
    expect(await keptIn(host)).toEqual([])
    expect(await leftOf(ALL)).toEqual(ALL)
  })

  it('is left in by that too, where its folder is rejected', async () => {
    const { what, id, within, folder: root, series, name } = OLDER
    const [folderName, why, when] = ['Kicks', 'dull', WHEN]
    await keep({
      ...{ what: 'folder', within, folder: root, id, name: folderName, why, when },
      except: [{ what, id, within, folder: root, series, name }],
    })
    expect(await leftOf(ALL)).toEqual([THUMP, ROUND])
    // It is left in as it was once something else is allowed as well.
    await say(host, { allow: [KICKS[0]] })
    expect(await leftOf(ALL)).toEqual([KICKS[0], THUMP, ROUND])
  })

  it('is looked for among all files, which no other rejection asks for', async () => {
    let asked = 0
    const counted: ToolLibrary = {
      ...library,
      search: (query) => {
        asked += 1
        return library.search(query)
      },
    }
    await say(host, WHOLE)
    host = { ...host, library: counted }
    await leftOf(ALL)
    expect(asked).toBe(0)
    await keep(OLDER)
    host = { ...host, library: counted }
    await leftOf(ALL)
    expect(asked).toBe(1)
  })

  it('goes by what is known of it in a library that cannot be looked through', async () => {
    await keep(OLDER)
    host = { ...host, library: { ...library, search: () => Promise.reject(new Error('locked')) } }
    expect(await leftOf(ALL)).toEqual(KICKS)
  })
})
