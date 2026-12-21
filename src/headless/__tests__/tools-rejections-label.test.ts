// What is said against a sound in two places: beside the library, as a verdict
// keeps it, and in the library, as a label does. The library cuts a long reason
// short, and knows an instrument by an id that its recordings make. So what was
// said stays whole, an instrument stays rejected once it has another id, and
// whoever takes one of the two back takes both, under every id it was kept by.

import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { madeId } from '../../library/__tests__/made-sounds'
import { type ToolHost } from '../tools/host'
import { keepVerdict } from '../tools/keep-verdict'
import { labelSound } from '../tools/label-sound'
import { type ToolLibrary } from '../tools/library'
import { memoryRecords } from '../tools/records'
import { callTool } from '../tools/tool'
import {
  beep,
  instrumentIn,
  keptIn,
  kitWith,
  pieceOf,
  say,
  searched,
  toldOfPiece,
  WHEN,
  wrongIn,
} from './rejections-support'
import { readAssetsFromSource } from './support'
import { filed, type Filed, hostOf, kitOf, libraryOf } from './tools-support'
import { soundOf, workOf } from './works-cases'

vi.setConfig({ testTimeout: 60_000 })
beforeAll(readAssetsFromSource)

const PACKS = '/home/me/Packs'
const NOTES = { C3: 48, E3: 52, G3: 55, C4: 60, E4: 64, G4: 67 }
const KEYS = Object.entries(NOTES).map(([note, pitch]) =>
  filed(`Bright Keys/Bright Keys ${note}.wav`, beep(pitch)),
)
const ANOTHER = filed('Bright Keys/Bright Keys C5.wav', beep(72))
const KICK = filed('Kicks/Kick One.wav', beep(36))
const [FIRST] = KEYS.map(({ found }) => found.id)
const HIGHEST = KEYS[5].found.id

let folder: Filed[]
let library: ToolLibrary
let host: ToolHost
/** The instrument that the six notes make. */
let keys: string

beforeEach(async () => {
  folder = [...KEYS, KICK]
  library = libraryOf({ [PACKS]: folder })
  host = hostOf({ library })
  keys = await instrumentIn(library, 'Bright Keys')
})

/** Puts one more recording into the folder, and gives the id that the instrument has from then on. */
async function withAnother(): Promise<string> {
  folder.push(ANOTHER)
  await library.add(PACKS)
  return await instrumentIn(library, 'Bright Keys')
}

/** Says what note the highest recording is, and gives the id that the instrument has from then on. */
async function noted(note: string): Promise<string> {
  await label({ sound: HIGHEST, note })
  return await instrumentIn(library, 'Bright Keys')
}

const label = async (args: JsonObject): Promise<string> => {
  const { text, failed } = await callTool(labelSound, args, host)
  if (failed) throw new Error(text)
  return text
}
const listed = async (): Promise<string> => (await callTool(keepVerdict, {}, host)).text

const SEARCH = { text: 'bright keys', from: 'library', kind: 'instrument', limit: 40 } as const
/** The instruments that a search gives. */
const offered = async (): Promise<readonly string[]> => (await searched(host, SEARCH)).own

// --- What was said ---------------------------------------------------------------------------------------

describe('a long reason', () => {
  const LONG = `${'They clack and rattle and remind me of a toy. '.repeat(5)}And that is the end of it.`

  it('is told whole, also once a part of it is offered again', async () => {
    expect(LONG.length).toBeGreaterThan(250)
    await say(host, { reject: [keys], said: LONG })
    expect(await listed()).toContain(`: ${JSON.stringify(LONG)}, on 2031-04-05`)
    await say(host, { allow: [FIRST] })
    expect(await keptIn(host)).toMatchObject([{ id: keys, why: LONG, except: [{ id: FIRST }] }])
    expect(await listed()).toContain(`: ${JSON.stringify(LONG)}, on 2031-04-05`)
  })

  it('is one with many spaces and lines as well', async () => {
    const lines = LONG.replaceAll('. ', '.\n\n  ')
    await say(host, { reject: [keys], said: lines })
    await say(host, { allow: [FIRST] })
    expect(await keptIn(host)).toMatchObject([{ why: lines }])
  })

  it('gives way to what a label says of it since', async () => {
    await say(host, { reject: [keys], said: LONG })
    await label({ sound: keys, rejected: 'it is out of tune', person: true })
    expect(await listed()).toContain(': "it is out of tune", ')
    expect(await listed()).not.toContain('They clack')
  })
})

// --- An instrument that a label turned down ----------------------------------------------------------------

/** Each who can say it, with what the call says of that and what a record does. */
const WHO = [
  ['the person', { person: true }, {}],
  ['a model', {}, { by: 'model' }],
] as const

/** Each way in which the instrument gets another id. */
const LATER = [
  ['one more recording comes into its folder', withAnother],
  ['the note of one of its recordings is another', () => noted('A4')],
] as const

describe.each(WHO)('an instrument that %s turned down by a label', (_, who, by) => {
  const no = async (rejected = 'like a toy'): Promise<string> =>
    await label({ sound: keys, rejected, ...who })

  it('is kept beside the library with what it plays', async () => {
    const before = Date.now()
    await no()
    const [record, ...more] = await keptIn(host)
    expect(more).toEqual([])
    expect(record).toEqual({
      ...{ what: 'instrument', id: keys, name: 'Bright Keys', ...by },
      plays: KEYS.map(({ found }) => found.id),
      ...{ why: 'like a toy', when: expect.any(String) as string },
    })
    expect(Date.parse(record.when)).toBeGreaterThanOrEqual(before)
  })

  it.each(LATER)('stays out where %s', async (__, later) => {
    await no()
    const now = await later()
    expect(now).not.toBe(keys)
    expect(await offered()).toEqual([])
    const { text } = await searched(host, SEARCH)
    expect(text).toContain(
      `${now} "Bright Keys" (${'by' in by ? 'a model said ' : ''}"like a toy")`,
    )
  })

  it('is offered again under its next id by the word that takes it back', async () => {
    await no()
    const now = await withAnother()
    const text = await label({ sound: now, rejected: null, ...who })
    const whose = 'by' in by ? 'a model' : 'a person'
    expect(text).toContain(`- rejected: no (before: "like a toy", as ${whose} said)`)
    expect(text).not.toContain('still left out')
    expect(await keptIn(host)).toEqual([])
    expect(await offered()).toEqual([now])
  })

  it('has the reason that was given last, and one record', async () => {
    await no()
    const now = await withAnother()
    await label({ sound: now, rejected: 'it hums', ...who })
    expect(await keptIn(host)).toMatchObject([{ id: now, why: 'it hums', ...by }])
    expect(await listed()).not.toContain('like a toy')
  })

  it('is taken back whole where a change that was broken off left it under two ids', async () => {
    await no()
    const [before] = await keptIn(host)
    const now = await withAnother()
    const again = { ...before, id: now } as unknown as JsonObject
    await host.records?.keep('rejections', `instrument "${now}"`, again)
    expect(await keptIn(host)).toHaveLength(2)
    await label({ sound: now, rejected: null, ...who })
    expect(await keptIn(host)).toEqual([])
    expect(await offered()).toEqual([now])
  })

  it('leaves in what of it the person allowed, whatever is said against it again, and says so', async () => {
    expect(await no()).not.toContain('still offered')
    await say(host, { allow: [FIRST] })
    const call = `keep_verdict ${JSON.stringify({ reject: [keys], said: 'it hums' })}`
    // A model does not reject in their name what they allowed.
    const left = `What they allowed of it is still offered: ${FIRST} "Bright Keys C3".${'by' in by ? '' : ` ${call} rejects that too.`}`
    expect((await no('it hums')).split('\n')).toContain(left)
    const whose = 'by' in by ? 'a model' : 'a person'
    expect((await no('it hums')).split('\n')).toEqual(
      expect.arrayContaining([`So already: rejected ("it hums", as ${whose} said).`, left]),
    )
    const { own } = await searched(host, { text: 'bright keys', from: 'library', limit: 40 })
    expect(own.filter((id) => KEYS.some(({ found }) => found.id === id))).toEqual([FIRST])
    expect(await keptIn(host)).toMatchObject([{ why: 'it hums', except: [{ id: FIRST }] }])
  })

  it('is turned down all the same where that cannot be kept beside the library, and says so', async () => {
    const records = memoryRecords()
    const why = '"/home/me/.live-mix/rejections" cannot be written: the disk is full.'
    host = hostOf({
      library,
      records: { ...records, keep: () => Promise.reject(new Error(why)) },
    })
    const text = await no()
    expect(text).toContain(`- rejected: "like a toy" (before: no)`)
    expect(text).toContain(
      `It could not be kept beside the library, so once the instrument has another recording it is offered again: ${why}`,
    )
    expect(await offered()).toEqual([])
  })
})

describe('what else a label turns down', () => {
  it('is kept in the library alone where that is a recording', async () => {
    for (const sound of [KICK.found.id, FIRST]) {
      await label({ sound, rejected: 'it hums', person: true })
    }
    expect(library.rejected?.()).toHaveLength(2)
    expect(await keptIn(host)).toEqual([])
  })

  it('is kept with what it plays where that is an instrument with a file of its own', async () => {
    const files = [...folder, kitOf('Kits/Dry Kit.sfz', [[36, 1]])]
    library = libraryOf({ [PACKS]: files })
    host = hostOf({ library })
    const kit = await instrumentIn(library, 'Dry Kit')
    await label({ sound: kit, rejected: 'it hums', person: true })
    expect(await keptIn(host)).toMatchObject([{ id: kit, plays: [madeId(1)], made: 'sfz' }])
    await label({ sound: kit, rejected: null, person: true })
    expect(await keptIn(host)).toEqual([])
  })

  it('is in the library alone as well where a host keeps nothing', async () => {
    host = hostOf({ library, records: undefined })
    expect(await label({ sound: keys, rejected: 'like a toy' })).not.toContain('could not be kept')
    expect(await offered()).toEqual([])
  })
})

describe('the word of a model on an instrument that the person turned down', () => {
  it('takes the place of none of theirs, also under its next id', async () => {
    await say(host, { reject: [keys], said: 'too dull' })
    const [theirs] = await keptIn(host)
    const now = await withAnother()
    for (const rejected of ['it hums', null]) {
      const { text } = await callTool(labelSound, { sound: now, rejected }, host)
      expect(text).toContain('it is rejected ("too dull"), and their word stands over yours.')
    }
    expect(await keptIn(host)).toEqual([theirs])
    expect(await offered()).toEqual([])
  })

  it('leaves theirs what it is where it is word for word the same', async () => {
    await say(host, { reject: [keys], said: 'too dull' })
    const [theirs] = await keptIn(host)
    expect(await label({ sound: keys, rejected: 'too dull' })).toContain('as a person said')
    expect(await keptIn(host)).toEqual([theirs])
    // So no model takes it back once the instrument goes by another id.
    const now = await withAnother()
    const { text } = await callTool(labelSound, { sound: now, rejected: null }, host)
    expect(text).toContain('it is rejected ("too dull"), and their word stands over yours.')
    expect(await offered()).toEqual([])
  })

  it.each<readonly [how: string, back: () => Promise<unknown>]>([
    ['keep_verdict', () => say(host, { allow: [keys] })],
    ['label_sound', () => label({ sound: keys, rejected: null, person: true })],
  ])('is kept nowhere once they took theirs back by %s', async (_, back) => {
    await say(host, { reject: [keys], said: 'too dull' })
    await back()
    const { text } = await callTool(labelSound, { sound: keys, rejected: 'it hums' }, host)
    expect(text).toContain('it is not rejected, and their word stands over yours.')
    expect(await keptIn(host)).toEqual([])
    expect(await offered()).toEqual([keys])
  })

  it('gives way to what they say after it', async () => {
    await label({ sound: keys, rejected: 'it hums' })
    await label({ sound: await withAnother(), rejected: 'too dull', person: true })
    const kept = await keptIn(host)
    expect(kept).toMatchObject([{ why: 'too dull' }])
    expect(kept[0]).not.toHaveProperty('by')
  })

  it('is theirs once they say the same of it, also where that is written in the library alone', async () => {
    await label({ sound: keys, rejected: 'it hums' })
    expect(await listed()).toMatch(/^What a model turned down/m)
    // An older live-mix keeps what a label says in no other place.
    await library.correct(keys, { by: 'person', rejected: 'it hums' })
    const text = await listed()
    expect(text).toContain(`"${keys}" ("Bright Keys") with all that it plays: "it hums"`)
    expect(text).not.toMatch(/^What a model turned down/m)
  })

  it('gives way to theirs where both are kept of the same instrument', async () => {
    const its = { what: 'instrument', id: keys, name: 'Bright Keys', when: WHEN }
    const plays = KEYS.map(({ found }) => found.id)
    await host.records?.keep('rejections', 'one', { ...its, plays, why: 'it hums', by: 'model' })
    await host.records?.keep('rejections', 'two', { ...its, plays, why: 'too dull' })
    const { text } = await callTool(labelSound, { sound: keys, rejected: null }, host)
    expect(text).toContain('it is rejected ("too dull"), and their word stands over yours.')
    expect(await keptIn(host)).toHaveLength(2)
  })
})

describe('the word of a model on what the person asked for out of all that they turned down', () => {
  const STAYS =
    'The person asked for this one, so it stays on offer. If they say otherwise now, send it again with "person": true.'
  /** All that is offered of the folder. */
  const left = async (): Promise<readonly string[]> => {
    const { own } = await searched(host, { text: 'bright keys', from: 'library', limit: 40 })
    return own
  }

  it.each(['one recording', 'the instrument'])('does not take it away: %s', async (what) => {
    const its = what === 'the instrument' ? () => keys : () => FIRST
    await say(host, { reject: ['Bright Keys'], whole: 'folder', said: 'too dull', allow: [its()] })
    const [kept, before] = [await keptIn(host), await left()]
    expect(before).toContain(its())
    const { text } = await callTool(labelSound, { sound: its(), rejected: 'muddy' }, host)
    expect(text).toBe(`Nothing was changed. ${STAYS}`)
    // All else that it says of it counts.
    const both = await label({ sound: its(), rejected: 'muddy', family: 'bell', tags: ['warm'] })
    expect(both).toContain('- family: bell (before: ')
    expect(both).toContain('- tags: "warm" put on')
    expect(both).not.toContain('muddy')
    expect(both.split('\n')).toContain(STAYS)
    expect(await label({ sound: its(), tags: ['soft'] })).not.toContain('asked for this one')
    expect(await keptIn(host)).toEqual(kept)
    expect(await left()).toEqual(before)
    // What they say themselves is their later word.
    const theirs = await label({ sound: its(), rejected: 'muddy', person: true })
    expect(theirs).not.toMatch(/asked for this one|still offered/)
    expect(await left()).not.toContain(its())
  })

  it('does not take it away once the instrument goes by another id', async () => {
    await say(host, { reject: ['Bright Keys'], whole: 'folder', allow: [keys] })
    const now = await withAnother()
    const { text } = await callTool(labelSound, { sound: now, rejected: 'muddy' }, host)
    expect(text).toBe(`Nothing was changed. ${STAYS}`)
  })

  it('takes no recording out of an instrument that they asked for', async () => {
    await say(host, { reject: ['Bright Keys'], whole: 'folder', said: 'too dull', allow: [FIRST] })
    await say(host, { allow: [keys] })
    const [kept, before] = [await keptIn(host), await left()]
    for (const { found } of KEYS) {
      const { text } = await callTool(labelSound, { sound: found.id, rejected: 'muddy' }, host)
      // They asked for the first of them by itself as well.
      const wanted = `${keys} "Bright Keys", which plays this one`
      const its = found.id === FIRST ? STAYS : STAYS.replace('this one', wanted)
      expect(text).toBe(`Nothing was changed. ${its}`)
    }
    expect(await keptIn(host)).toEqual(kept)
    expect(await left()).toEqual(before)
  })

  it('counts where they turned that down again, and for all they did not name', async () => {
    await say(host, { reject: ['Bright Keys'], whole: 'folder', said: 'too dull', allow: [keys] })
    await say(host, { reject: [keys], said: 'no, not that either' })
    const [, second] = KEYS.map(({ found }) => found.id)
    expect(await label({ sound: second, rejected: 'muddy' })).toContain('- rejected: "muddy"')
    // They can have asked for one of what a model had turned down.
    host = hostOf({ library: libraryOf({ [PACKS]: folder }) })
    await label({ sound: keys, rejected: 'too dull' })
    await say(host, { allow: [HIGHEST] })
    expect(await label({ sound: FIRST, rejected: 'muddy' })).toContain('- rejected: "muddy"')
    const { text } = await callTool(labelSound, { sound: HIGHEST, rejected: 'muddy' }, host)
    expect(text).toContain(STAYS)
  })

  it('counts where that went with something else since', async () => {
    await say(host, { reject: ['Bright Keys'], whole: 'folder', said: 'too dull', allow: [FIRST] })
    await say(host, { reject: [keys], said: 'no, none of that one' })
    expect(await label({ sound: FIRST, rejected: 'muddy' })).toContain('- rejected: "muddy"')
  })
})

describe.each(WHO)('what they asked for in an instrument that %s turns down', (_, who, by) => {
  const { found: kick } = KICK
  /** What of these is offered. */
  const left = async (...ids: readonly string[]): Promise<readonly string[]> => {
    const { own } = await searched(host, { in: PACKS, kind: 'one-shot', limit: 40 })
    return ids.filter((id) => own.includes(id))
  }
  const stays = (id: string, name: string, whole: string): string => {
    const call = `keep_verdict ${JSON.stringify({ reject: [whole], said: 'cheap' })}`
    return `What they allowed of it is still offered: ${id} "${name}".${'by' in by ? '' : ` ${call} rejects that too.`}`
  }

  it('is still offered, and that is said: one that names make', async () => {
    await say(host, { reject: ['Bright Keys'], whole: 'folder', said: 'dull', allow: [FIRST] })
    const said = await label({ sound: keys, rejected: 'cheap', ...who })
    expect(said.split('\n')).toContain(stays(FIRST, 'Bright Keys C3', keys))
    expect(await left(FIRST, HIGHEST)).toEqual([FIRST])
    expect(await keptIn(host)).toMatchObject([
      { what: 'folder', except: [{ id: FIRST }] },
      { what: 'instrument', why: 'cheap', except: [{ id: FIRST }] },
    ])
  })

  it('is still offered, and that is said: one with a file of its own', async () => {
    const kit = kitWith('Kits/Dry Kit.sfz', [KICK, KEYS[0]])
    library = libraryOf({ [PACKS]: [...folder, kit] })
    host = hostOf({ library })
    await say(host, { reject: ['Kicks'], whole: 'folder', said: 'dull', allow: [kick.id] })
    const { id } = kit.instrument
    const said = await label({ sound: id, rejected: 'cheap', ...who })
    expect(said.split('\n')).toContain(stays(kick.id, 'Kick One', id))
    expect(await left(kick.id, FIRST)).toEqual([kick.id])
    // It is taken back with all that was kept of it.
    await label({ sound: id, rejected: null, ...who })
    expect(await left(kick.id, FIRST)).toEqual([kick.id, FIRST])
    expect(await keptIn(host)).toMatchObject([{ what: 'folder' }])
  })

  it('is still offered, and that is said: another instrument that plays the same', async () => {
    const notes = [1, 2, 3].map((note) => filed(`Upright/Soft ${note}.wav`, beep(40 + note)))
    const [long, short] = ['Long', 'Short'].map((name) => kitWith(`Upright/${name}.sfz`, notes))
    library = libraryOf({ [PACKS]: [...folder, ...notes, long, short] })
    host = hostOf({ library })
    const { id } = long.instrument
    await say(host, { reject: ['Upright'], whole: 'folder', said: 'dull', allow: [id] })
    const said = await label({ sound: short.instrument.id, rejected: 'cheap', ...who })
    expect(said.split('\n')).toContain(stays(id, 'Long', short.instrument.id))
    const { own } = await searched(host, { in: PACKS, kind: 'instrument', limit: 40 })
    expect(own).toContain(id)
    expect(own).not.toContain(short.instrument.id)
    const ids = notes.map(({ found }) => found.id)
    expect(await left(...ids)).toEqual(ids)
    expect((await keptIn(host)).map(({ except = [] }) => except.map((each) => each.id))).toEqual([
      [id],
      [id],
    ])
  })

  it.each<readonly [how: string, said: () => Promise<unknown>]>([
    [
      'turned down by itself, and allowed since',
      async () => {
        await say(host, { reject: [FIRST], said: 'it squeaks' })
        await say(host, { allow: [FIRST] })
      },
    ],
    [
      'turned down by itself, and said to be of use by a label since',
      async () => {
        await label({ sound: FIRST, rejected: 'it squeaks', person: true })
        await label({ sound: FIRST, rejected: null, person: true })
      },
    ],
  ])('is still offered, and that is said: a recording that was %s', async (__, said) => {
    await said()
    expect(await keptIn(host)).toEqual([])
    expect((await label({ sound: keys, rejected: 'cheap', ...who })).split('\n')).toContain(
      stays(FIRST, 'Bright Keys C3', keys),
    )
    expect(await left(FIRST, HIGHEST)).toEqual([FIRST])
    // What went with something wider since is not on offer, and nobody is told that it is.
    await say(host, { reject: ['Bright Keys'], whole: 'folder', said: 'none of it' })
    expect(await label({ sound: keys, rejected: 'poor', ...who })).not.toContain('still offered')
  })

  it('is offered as before once the folder that took it along is, whatever was said meanwhile', async () => {
    await label({ sound: keys, rejected: 'dull', ...who })
    await say(host, { allow: [FIRST] })
    await say(host, { reject: ['Bright Keys'], whole: 'folder', said: 'none of it' })
    expect(await label({ sound: keys, rejected: 'cheap', ...who })).not.toContain('still offered')
    expect(await left(FIRST)).toEqual([])
    await say(host, { allow: [`${PACKS}/Bright Keys`] })
    expect(await left(FIRST, HIGHEST)).toEqual([FIRST])
  })

  it('goes with it where nothing can be kept beside the library, and that is said', async () => {
    await say(host, { reject: ['Bright Keys'], whole: 'folder', said: 'dull', allow: [FIRST] })
    const { records = memoryRecords() } = host
    const why = '"/home/me/.live-mix/rejections" cannot be written: the disk is full.'
    host = hostOf({ library, records: { ...records, keep: () => Promise.reject(new Error(why)) } })
    expect((await label({ sound: keys, rejected: 'cheap', ...who })).split('\n')).toContain(
      `It could not be kept beside the library that they asked for ${FIRST} "Bright Keys C3", so that is left out with it: ${why}`,
    )
    expect(await left(FIRST)).toEqual([])
  })
})

// --- What has no label ----------------------------------------------------------------------------------------

describe('what is no sound of their own and is turned down by a label', () => {
  const refusal = async (args: JsonObject): Promise<string> => {
    const { text, failed } = await callTool(labelSound, args, host)
    expect(failed).toBe(true)
    return text
  }
  const callIn = (text: string): JsonObject =>
    JSON.parse(/keep_verdict (\{.*?\})/.exec(text)?.[1] ?? '{}') as JsonObject

  it.each<readonly [sound: string, isFolder: boolean, start: string, no: string]>([
    ['Kicks', true, '"Kicks" is a folder', 'Nothing in the folder "/home/me/Packs/Kicks" is'],
    ['felt-piano', false, '"felt-piano" comes with Live Mix.', 'felt-piano is not'],
    ['door@1', false, 'door@1 is a sound that was made here', 'door@1 "Door" is not'],
  ])(
    'is told which tool does that, with their word in the call: %s',
    async (sound, isFolder, start, no) => {
      await host.works.keep(workOf('Door', 1, 'sound'), [soundOf(1)])
      const text = await refusal({ sound, rejected: 'too muddy', person: true })
      const whole = isFolder ? ',"whole":"folder"' : ''
      const call = `keep_verdict {"said":"too muddy","reject":["${sound}"]${whole}}`
      expect(text.startsWith(start)).toBe(true)
      expect(text).toContain(`What the person never wants to hear again is kept by ${call}.`)
      expect(await keptIn(host)).toEqual([])
      expect((await callTool(keepVerdict, callIn(text), host)).text).toContain(
        `${no} offered again`,
      )

      // What a model says is not the word of the person.
      expect(callIn(await refusal({ sound, rejected: 'too muddy' }))).toMatchObject({ said: '…' })
      // It is taken back by the same tool, and where nothing is said of that no word is lost on it.
      const allow = `keep_verdict {"allow":["${sound}"]}`
      expect(await refusal({ sound, rejected: null })).toContain(
        `Only if they say that it may come back does ${allow} offer it again.`,
      )
      const back = await refusal({ sound, rejected: null, person: true })
      expect(back).toContain(`. ${allow} offers it again.`)
      expect((await callTool(keepVerdict, callIn(back), host)).failed).toBeFalsy()
      expect(await keptIn(host)).toEqual([])
      expect(await refusal({ sound, name: 'Other' })).not.toContain('keep_verdict')
    },
  )

  it('is told of no tool where it was only checked, since nothing turns that down', async () => {
    await toldOfPiece(host, pieceOf({ keys: 'felt-piano' }))
    const text = await refusal({ sound: 'one-bar@draft', rejected: 'too muddy', person: true })
    expect(text).toMatch(/^one-bar@draft is a piece that was made here, /)
    expect(text).not.toContain('keep_verdict')
    expect(await wrongIn(host, { reject: ['one-bar@draft'], said: 'too muddy' })).toHaveLength(1)
  })
})

// --- Taken back ----------------------------------------------------------------------------------------------

describe('an instrument that has another id since it was rejected', () => {
  it('is offered again by its label, and nothing is left of what was kept', async () => {
    await say(host, { reject: [keys], said: 'like a toy' })
    const now = await withAnother()
    const text = await label({ sound: now, rejected: null, person: true })
    expect(text).toContain('- rejected: no (before: "like a toy", as a person said)')
    expect(text).not.toContain('still left out')
    expect(await keptIn(host)).toEqual([])
    expect(await offered()).toEqual([now])
  })

  it.each<readonly [how: string, back: (id: string) => Promise<unknown>]>([
    ['keep_verdict', (id) => say(host, { allow: [id] })],
    ['label_sound', (id) => label({ sound: id, rejected: null, person: true })],
  ])('stays offered by %s once its recordings are what they were', async (_, back) => {
    await say(host, { reject: [keys], said: 'like a toy' })
    await back(await noted('A4'))
    expect(await noted('G4')).toBe(keys)
    expect(await offered()).toEqual([keys])
    expect(library.rejected?.()).toEqual([])
  })

  it.each<readonly [what: string, said: () => object]>([
    ['was rejected once more under that', () => ({ reject: ['Bright Keys'], said: 'too dull' })],
    ['had a part of it allowed under that', () => ({ allow: [FIRST] })],
  ])('stays offered as well where it %s', async (_, said) => {
    await say(host, { reject: [keys], said: 'like a toy' })
    const now = await noted('A4')
    await say(host, said())
    expect(await keptIn(host)).toMatchObject([{ id: now, when: WHEN }])
    await say(host, { allow: [now] })
    expect(await noted('G4')).toBe(keys)
    expect(await offered()).toEqual([keys])
  })

  it('stays turned down in the library too while something else is said', async () => {
    await say(host, { reject: [keys], said: 'like a toy' })
    await noted('A4')
    await say(host, { reject: [KICK.found.id], said: 'boomy' })
    expect(await noted('G4')).toBe(keys)
    const ids = library.rejected?.().map(({ id }) => id)
    expect(ids?.sort()).toEqual([keys, KICK.found.id].sort())
  })
})
