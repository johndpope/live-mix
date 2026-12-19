// What a model turned down by a label, where the person said nothing of it. It is
// left out of a search as well. But it is told as a model's word wherever it is
// told, never becomes the reason of the person, and is taken back by a label
// and not in their name. And what a label or a rejection cannot do by itself:
// bring back a sound that was turned down with its folder, and tell a library
// that cannot be written to.

import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { describeSoundsTool } from '../tools/describe-sounds'
import { soundFinder } from '../tools/finder'
import { type ToolHost } from '../tools/host'
import { keepVerdict } from '../tools/keep-verdict'
import { labelSound } from '../tools/label-sound'
import { type ToolLibrary } from '../tools/library'
import { memoryRecords } from '../tools/records'
import { callTool } from '../tools/tool'
import {
  answerOf,
  beep,
  instrumentIn,
  keptIn,
  pieceOf,
  say,
  searched,
  toldOfPiece,
  trialOf,
} from './rejections-support'
import { readAssetsFromSource } from './support'
import { filed, hostOf, libraryOf } from './tools-support'

vi.setConfig({ testTimeout: 60_000 })
beforeAll(readAssetsFromSource)

const PACKS = '/home/me/Packs'
const NOTES = { C3: 48, E3: 52, G3: 55, C4: 60, E4: 64, G4: 67 }
const KEYS = Object.entries(NOTES).map(([note, pitch]) =>
  filed(`Bright Keys/Bright Keys ${note}.wav`, beep(pitch)),
)
const KICKS = ['One', 'Two', 'Three'].map((name, index) =>
  filed(`Kicks/Kick ${name}.wav`, beep(36 + index)),
)
const [ONE, TWO, THREE] = KICKS.map(({ found }) => found.id)
const DISK = { [PACKS]: [...KEYS, ...KICKS] }

let library: ToolLibrary
let host: ToolHost
/** The instrument that the six notes make. */
let keys: string

beforeEach(async () => {
  library = libraryOf(DISK)
  host = hostOf({ library })
  keys = await instrumentIn(library, 'Bright Keys')
})

/** An answer without the days in it: what a label says of an instrument is kept with that on which it was said. */
const undated = (text = ''): string => text.replaceAll(/, on \d{4}-\d\d-\d\d/g, ', on a day')

/** What a model says of a sound, or a person where that is said. */
const label = async (args: JsonObject): Promise<string> =>
  (await callTool(labelSound, args, host)).text
const back = (id: string): string => `label_sound {"sound":"${id}","rejected":null}`
const allow = (...ids: readonly string[]): string => `keep_verdict {"allow":${JSON.stringify(ids)}}`

/** The kicks that a search gives, and what it says of those that it left out. */
async function kicks(): Promise<{ own: string[]; out: string | undefined }> {
  const { own, text } = await searched(host, { text: 'kick', from: 'library', limit: 40 })
  return { own: [...own].sort(), out: / left out, (because .*)/.exec(text)?.[1] }
}

// --- A search -------------------------------------------------------------------------------------------

describe('a search that leaves out what a model turned down', () => {
  it('says that a model did, and how that is taken back', async () => {
    const before = await kicks()
    await label({ sound: ONE, rejected: 'it hums' })
    expect(await kicks()).toEqual({
      own: before.own.filter((id) => id !== ONE),
      out: `because it was rejected: ${ONE} "Kick One" (a model said "it hums"). ${back(ONE)} offers it again.`,
    })
    await label({ sound: ONE, rejected: null })
    expect(await kicks()).toEqual(before)
    // It was a model that did it, so nothing is known of what the person says.
    expect(await label({ sound: ONE, rejected: 'it hums' })).toContain('kept as your word')
  })

  it('gives the call for the first of several', async () => {
    await label({ sound: ONE, rejected: 'it hums' })
    await label({ sound: TWO, rejected: 'it clicks' })
    expect((await kicks()).out).toBe(
      `because they were rejected: ${ONE} "Kick One" (a model said "it hums") and ${TWO} "Kick Two" (a model said "it clicks"). ${back(ONE)}, and the same with each of the others, offers them again.`,
    )
  })

  it('tells it apart from what the person turned down, each with its own way back', async () => {
    await say(host, { reject: [ONE], said: 'too dull' })
    await label({ sound: TWO, rejected: 'it hums' })
    expect((await kicks()).out).toBe(
      `because they were rejected: ${ONE} "Kick One" ("too dull") and ${TWO} "Kick Two" (a model said "it hums"). ${allow(ONE)} offers again what the person turned down, and ${back(TWO)} what a model did.`,
    )
    await label({ sound: THREE, rejected: 'it clicks' })
    expect((await kicks()).out).toContain(
      `"Kick Three" (a model said "it clicks") and ${TWO} "Kick Two" (a model said "it hums"). ${allow(ONE)} offers again what the person turned down, and ${back(THREE)}, and the same with each of the others, what a model did.`,
    )
  })

  it('asks for the word of the person where they turned down the folder that it lies in', async () => {
    await label({ sound: ONE, rejected: 'it hums' })
    await say(host, { reject: ['Kicks'], whole: 'folder', said: 'boomy' })
    const folder = `${PACKS}/Kicks`
    expect((await kicks()).out).toBe(
      `because they were rejected: 2 of the folder "Kicks" ("boomy") and ${ONE} "Kick One" (a model said "it hums"). ${allow(folder)} offers again what the person turned down, and ${back(ONE)} what a model did.`,
    )
    // Where it is alone in the list, a label would not bring it back, and that call is not given.
    await label({ sound: keys, rejected: 'it is out of tune' })
    await say(host, { reject: ['Bright Keys'], whole: 'folder', said: 'like a toy' })
    const playable = { text: 'bright keys', from: 'library', kind: 'instrument' }
    const { text } = await searched(host, playable)
    expect(text).toContain(
      `1 was left out, because it was rejected: ${keys} "Bright Keys" (a model said "it is out of tune"). The folder "Bright Keys" ("like a toy") was rejected as well. ${allow(keys)} offers it again.`,
    )
    await say(host, { allow: [keys] })
    expect((await searched(host, playable)).own).toEqual([keys])
  })

  it('names the instrument where that was turned down, which takes its recordings along', async () => {
    await label({ sound: keys, rejected: 'it is out of tune' })
    const { own, text } = await searched(host, { text: 'bright keys', from: 'library', limit: 40 })
    expect(own.filter((id) => [keys, ...KEYS.map(({ found }) => found.id)].includes(id))).toEqual(
      [],
    )
    expect(text).toContain(
      `${keys} "Bright Keys" (a model said "it is out of tune"). ${back(keys)} offers it again.`,
    )
  })
})

// --- What is played all the same ----------------------------------------------------------------------

describe('a piece that plays what a model turned down', () => {
  /** The blocks that tell what is played all the same. */
  const anyway = (text: string): readonly string[] =>
    text.split(/\n(?!- )/).filter((each) => /played all the same:|^Take /.test(each))

  it('is told so, and not that the person never wants to hear it again', async () => {
    await label({ sound: keys, rejected: 'it is out of tune' })
    const text = await toldOfPiece(host, pieceOf({ keys: { sound: keys } }))
    expect(anyway(text)).toEqual([
      `A model turned this down, and not the person, and it is played all the same:\n- parts.keys.sound: ${keys} "Bright Keys" was rejected (a model said "it is out of tune")`,
      `Take another in its place. Where that is not so any more, ${back(keys)} takes it back.`,
    ])
    expect(text).not.toContain('They asked never to hear')
  })

  it('is told what the person turned down before that', async () => {
    await say(host, { reject: ['tape: Hot glue'], said: 'too hot' })
    await label({ sound: ONE, rejected: 'it hums' })
    await label({ sound: TWO, rejected: 'it clicks' })
    const effects = [{ device: 'tape', preset: 'Hot glue' }]
    const parts = { low: { sound: ONE, effects }, high: { sound: TWO } }
    const text = await toldOfPiece(host, pieceOf(parts))
    expect(anyway(text)).toEqual([
      'They asked never to hear this again, and it is played all the same:\n- parts.low.effects[0]: tape with the preset "Hot glue" was rejected ("too hot")',
      `Take another in its place. Only if they say that it may come back does ${allow('tape: Hot glue')} offer it again.`,
      `A model turned these down, and not the person, and they are played all the same:\n- parts.low.sound: ${ONE} "Kick One" was rejected (a model said "it hums")\n- parts.high.sound: ${TWO} "Kick Two" was rejected (a model said "it clicks")`,
      `Take others in their place. Where that is not so any more, ${back(ONE)}, and the same with each of the others, takes it back.`,
    ])
  })

  it('names the call for the instrument, where a recording of it is played', async () => {
    await label({ sound: keys, rejected: 'it is out of tune' })
    const { id } = KEYS[2].found
    const text = await toldOfPiece(host, pieceOf({ keys: { sound: id } }))
    expect(anyway(text)).toEqual([
      `A model turned this down, and not the person, and it is played all the same:\n- parts.keys.sound: ${id} "Bright Keys G3" was rejected with ${keys} "Bright Keys" (a model said "it is out of tune")`,
      `Take another in its place. Where that is not so any more, ${back(keys)} takes it back.`,
    ])
  })
})

describe('a part that asks in words for what a model turned down', () => {
  it('gets the next one, and the call that takes that back', async () => {
    /** The id of what a part gets that asks for a kick, and what is said of it. */
    const kick = async (): Promise<readonly [string, string | undefined]> => {
      const its = await soundFinder(host).find('kick')
      if ('wrong' in its) throw new Error(its.wrong)
      return [its.sound.id, its.said]
    }
    const [first] = await kick()
    await label({ sound: first, rejected: 'it hums' })
    const [next, said] = await kick()
    expect(next).not.toBe(first)
    expect(said).toContain(
      `"kick" would be ${first} "${library.get(first)?.name ?? ''}", which was rejected (a model said "it hums"): ${back(first)} offers it again. The next nearest was taken: ${next} (`,
    )
  })
})

// --- What is known of it ------------------------------------------------------------------------------

describe('all that is known of a sound that a model turned down', () => {
  const known = async (sound: string): Promise<string | undefined> =>
    (await answerOf(describeSoundsTool, { sounds: [sound] }, host))
      .split('\n')
      .find((line) => line.includes('reject'))

  it('says that it was not the person', async () => {
    await label({ sound: ONE, rejected: 'it hums' })
    expect(await known(ONE)).toBe(
      `- it was rejected (a model said "it hums"), and not by the person. ${back(ONE)} takes that back.`,
    )
    await label({ sound: keys, rejected: 'it is out of tune' })
    expect(undated(await known(KEYS[0].found.id))).toBe(
      `- it was rejected with ${keys} "Bright Keys" (a model said "it is out of tune"), on a day, and not by the person. ${back(keys)} takes that back.`,
    )
  })

  it('begins with what the person turned down, where that is so of something wider', async () => {
    await label({ sound: ONE, rejected: 'it hums' })
    await say(host, { reject: ['Kicks'], whole: 'folder', said: 'boomy' })
    expect(await known(ONE)).toBe(
      `- they asked never to hear it again: it was rejected with the folder "Kicks" ("boomy"), on 2031-04-05, and by itself (a model said "it hums"). Only if they say that it may come back does ${allow(ONE)} offer it again.`,
    )
    await say(host, { allow: [ONE] })
    expect(await known(ONE)).toBeUndefined()
  })

  it('is said once of what else has its name', async () => {
    const door = filed('Doors/Door close.wav', beep(62))
    library = libraryOf({ [PACKS]: [door] })
    host = hostOf({ library })
    await label({ sound: door.found.id, rejected: 'it hums' })
    const text = await answerOf(describeSoundsTool, { sounds: ['door-close'] }, host)
    const [line] = text.split('\n').filter((each) => each.includes(door.found.id))
    expect(line).toContain('not to be used, as a model said ("it hums")')
    expect(line).not.toContain('It was rejected')
  })
})

describe('the list of all that was turned down', () => {
  const all = async (): Promise<string> => (await callTool(keepVerdict, {}, host)).text

  it('has what a model did after what the person did, and how that is taken back', async () => {
    await label({ sound: ONE, rejected: 'it hums' })
    const models = [
      'What a model turned down, and they did not:',
      `- "${ONE}" ("Kick One"): "it hums"`,
      'label_sound with "rejected":null takes one of these back.',
    ]
    expect((await all()).split('\n').slice(-3)).toEqual(models)
    expect(await all()).not.toContain('What they never want to hear again')
    await say(host, { reject: [TWO], said: 'too dull' })
    expect((await all()).split('\n').slice(-5)).toEqual([
      'What they never want to hear again, the newest first:',
      `- "${TWO}" ("Kick Two"): "too dull", on 2031-04-05`,
      ...models,
    ])
  })

  it('has it from a library that nobody has opened before, whatever is kept beside that', async () => {
    await label({ sound: ONE, rejected: 'it hums' })
    const closed = (): ToolLibrary => {
      let isOpen = false
      return {
        ...library,
        refresh: () => {
          isOpen = true
          return library.refresh()
        },
        rejected: () => (isOpen ? (library.rejected?.() ?? []) : []),
      }
    }
    host = hostOf({ library: closed() })
    const its = `- "${ONE}" ("Kick One"): "it hums"`
    expect(await all()).toContain(its)
    const records = { ...memoryRecords(), all: () => Promise.reject(new Error('It is locked.')) }
    host = hostOf({ library: closed(), records })
    const text = await all()
    expect(text).toContain('The rejections that were kept do not count here')
    expect(text).toContain(its)
  })

  it('is told without what only a library knows that cannot be opened', async () => {
    await say(host, { reject: ['tape: Hot glue'], said: 'too hot' })
    const shut = { ...library, refresh: () => Promise.reject(new Error('It is written wrong')) }
    host = hostOf({ library: shut, records: host.records })
    expect(await all()).toContain('- "tape: Hot glue": "too hot", on 2031-04-05')
  })
})

// --- Whose word stands --------------------------------------------------------------------------------

describe('the word of the person', () => {
  it('has no reason where they gave none, whatever a model said of it before', async () => {
    await label({ sound: ONE, rejected: 'it hums' })
    expect(await say(host, { reject: [ONE] })).toContain('(no reason was given)')
    expect(await keptIn(host)).toEqual([expect.objectContaining({ id: ONE, why: '' })])
    expect(library.get(ONE)?.rejected).toMatchObject({ value: '', from: 'person' })
    expect((await kicks()).out).toBe(
      `because it was rejected: ${ONE} "Kick One" (no reason was given). ${allow(ONE)} offers it again.`,
    )
  })

  it('stands where the library is another one, and has only heard of a model since', async () => {
    await say(host, { reject: [ONE], said: 'too dull' })
    library = libraryOf(DISK)
    host = hostOf({ library, records: host.records })
    await label({ sound: ONE, rejected: 'it hums' })
    expect((await kicks()).out).toContain(`${ONE} "Kick One" ("too dull"). ${allow(ONE)} `)
  })

  it('is not taken back by a model there either', async () => {
    await say(host, { reject: [ONE], said: 'too dull' })
    library = libraryOf(DISK)
    host = hostOf({ library, records: host.records })
    expect(await label({ sound: ONE, rejected: null })).toContain(
      'The person has said that it is rejected ("too dull"), and their word stands over yours.',
    )
    expect(await keptIn(host)).toHaveLength(1)
    expect((await kicks()).own).not.toContain(ONE)
    await label({ sound: ONE, rejected: null, person: true })
    expect(await keptIn(host)).toEqual([])
    expect((await kicks()).own).toContain(ONE)
  })

  it('that allows one recording leaves an instrument turned down by the model that did it', async () => {
    const [first] = KEYS.map(({ found }) => found.id)
    const all = { text: 'bright keys', from: 'library', limit: 40 }
    const before = await searched(host, all)
    expect(before.own).toContain(keys)
    await label({ sound: keys, rejected: 'it is out of tune' })
    expect((await searched(host, all)).own).toEqual([])
    await say(host, { allow: [first] })
    const { own, text } = await searched(host, all)
    expect(own).toEqual([first])
    expect(text).toContain('(a model said "it is out of tune")')
    // Once that is taken back nothing of it is left, and nothing was the word of the person.
    await label({ sound: keys, rejected: null })
    expect(await keptIn(host)).toEqual([])
    expect((await searched(host, all)).own).toEqual(before.own)
  })
})

// --- What a label does not bring back -------------------------------------------------------------------

describe('a label that says a sound can be used, where something wider was turned down', () => {
  it('says that it is still left out, and by what', async () => {
    await say(host, { reject: ['Kicks'], whole: 'folder', said: 'boomy' })
    const text = await label({ sound: ONE, rejected: null, person: true })
    expect(text).toContain(
      `It was rejected with the folder "Kicks" ("boomy"), on 2031-04-05, and is still left out. ${allow(ONE)} offers it again.`,
    )
    expect(text).not.toContain('So already')
    expect((await kicks()).own).toEqual([])
    await say(host, { allow: [ONE] })
    expect((await kicks()).own).toEqual([ONE])
    // It is so already from then on.
    const again = await label({ sound: ONE, rejected: null, person: true })
    expect(again).toContain('So already: rejected (no)')
    expect(again).not.toContain('still left out')
  })

  it('says so beside what it did take back', async () => {
    await say(host, { reject: [ONE], said: 'it clicks' })
    await say(host, { reject: ['Kicks'], whole: 'folder', said: 'boomy' })
    const text = await label({ sound: ONE, rejected: null, person: true })
    expect(text).toContain('- rejected: no (before: "it clicks", as a person said)')
    expect(text).toContain('It was rejected with the folder "Kicks" ("boomy"), on 2031-04-05, and')
  })

  it('leaves it to the person, where a model says so', async () => {
    await say(host, { reject: ['Kicks'], whole: 'folder', said: 'boomy' })
    expect(await label({ sound: ONE, rejected: null })).toContain(
      `and is still left out. Only if they say that it may come back does ${allow(ONE)} offer it again.`,
    )
  })

  it('names the instrument that a model turned down', async () => {
    await label({ sound: keys, rejected: 'it is out of tune' })
    expect(undated(await label({ sound: KEYS[0].found.id, rejected: null }))).toContain(
      `It was rejected with ${keys} "Bright Keys" (a model said "it is out of tune"), on a day, and is still left out. ${back(keys)} takes that back.`,
    )
  })

  it('says nothing of it where the call is about something else', async () => {
    await say(host, { reject: ['Kicks'], whole: 'folder', said: 'boomy' })
    expect(await label({ sound: ONE, family: 'kick' })).not.toContain('still left out')
  })
})

// --- A library that cannot be told ----------------------------------------------------------------------

describe('a library that cannot be written to', () => {
  const WHY = 'The folder of the library was written by a newer live-mix. Update this one.'
  const UNTOLD = `The library itself could not be told: ${WHY} What is kept here counts all the same. Send this again once that is mended, and the library knows it too.`
  const closed = (): void => {
    host = hostOf({
      library: { ...library, correct: () => Promise.reject(new Error(WHY)) },
      ...{ records: host.records, works: host.works },
    })
  }

  it('keeps nobody from saying no, nor their words', async () => {
    const of = trialOf([[ONE, 'Kick One']])
    await host.works.keep(of, [beep(60)])
    closed()
    const args = { of: of.name, said: 'too dull', wrong: ['1'], reject: ['1'] }
    const { text, failed } = await callTool(keepVerdict, args, host)
    expect(failed).toBeFalsy()
    expect(text.split('\n').at(-1)).toBe(UNTOLD)
    expect(await keptIn(host)).toEqual([expect.objectContaining({ id: ONE, why: 'too dull' })])
    expect(await host.records?.all('verdicts')).toHaveLength(1)
    expect((await kicks()).own).not.toContain(ONE)
  })

  it('goes on leaving out what they allow again, and that is told', async () => {
    await say(host, { reject: [ONE, TWO], said: 'too dull' })
    closed()
    const { text } = await callTool(keepVerdict, { allow: [ONE] }, host)
    expect(text.split('\n').at(-1)).toBe(`${UNTOLD} Until then ${ONE} "Kick One" stays left out.`)
    expect((await kicks()).own).toEqual([THREE])
  })

  it('is no matter where nothing of it was spoken of', async () => {
    closed()
    const { text } = await callTool(keepVerdict, { reject: ['tape: Hot glue'] }, host)
    expect(text).not.toContain('could not be told')
  })
})
