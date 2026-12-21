// What a person does not want to be offered again: what each name they can say
// comes to, what goes with it where they mean more than the sound alone, and
// what takes it back. All that is wrong is told before anything is kept.

import { type Rejection } from '../tools/rejection'
import { rejectedIn } from '../tools/rejections-kept'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { madeId } from '../../library/__tests__/made-sounds'
import { catalogueEntries, searchCatalogue } from '../catalogue'
import { type ToolHost } from '../tools/host'
import { labelSound } from '../tools/label-sound'
import { type ToolLibrary } from '../tools/library'
import { makeMusic } from '../tools/make-music'
import { readRejections } from '../tools/rejections'
import { callTool } from '../tools/tool'
import { type KeptWork } from '../tools/works'
import {
  answerOf,
  beep,
  DISK,
  instrumentIn,
  keptIn,
  kicks,
  liftIn,
  MORE,
  NOTES,
  PACKS,
  pieceOf,
  type Said,
  say,
  searched,
  toldOfPiece,
  trialOf,
  WHEN,
  wrongIn,
} from './rejections-support'
import { readAssetsFromSource } from './support'
import { filed, hostOf, kitOf, libraryOf, listed } from './tools-support'
import { soundOf, upTo, workOf } from './works-cases'

// The first words that are asked load all that can be found by words, and some open the packs.
vi.setConfig({ testTimeout: 60_000 })
// What is in a pack is listened to when it is found.
beforeAll(readAssetsFromSource)

/** What is said of a sound stands in the library, so each test has one of its own. */
let LIBRARY = libraryOf(DISK)
beforeEach(() => {
  LIBRARY = libraryOf(DISK)
})

/** The instrument of the library that is called this. */
const instrumentCalled = (name: string): Promise<string> => instrumentIn(LIBRARY, name)

const DOOR = '/home/me/Desktop/door.wav'

/** One of each kind that can be heard in a trial. */
async function trialOfAll(): Promise<KeptWork> {
  return trialOf([
    ['felt-piano', 'Felt Piano'],
    ['felt-piano', 'Felt Piano: Bare', 'Bare'],
    [madeId(2), 'Kick 2'],
    ['drum-kit', 'Drum Kit'],
    ['acid-dub-weight', 'Acid dub weight'],
    ['slow-drip@1', 'Slow drip'],
    [await instrumentCalled('Piano'), 'Piano'],
    [DOOR, 'door'],
    ['footstep-gravel', 'Step on gravel'],
    ['concourse-glass-wall-tines', 'Glass wall tines'],
  ])
}

const hostWith = (over: Partial<ToolHost> = {}): ToolHost => hostOf({ library: LIBRARY, ...over })

let host: ToolHost
beforeEach(async () => {
  host = hostWith()
  for (const number of [1, 2]) await host.works.keep(workOf('Slow drip', number, 'sound'), [])
  await host.works.keep(workOf('Night walk'), [])
})

// --- What a name comes to -----------------------------------------------------------------------

describe('a name that is rejected', () => {
  it.each<[asked: string, kept: Partial<Rejection>]>([
    ['felt-piano', { what: 'instrument', id: 'felt-piano', name: 'Felt Piano' }],
    ['Felt piano', { what: 'instrument', id: 'felt-piano' }],
    ['felt-piano: Bare', { what: 'preset', id: 'felt-piano', preset: 'Bare' }],
    ['Felt Piano: bare', { what: 'preset', id: 'felt-piano', preset: 'Bare' }],
    ['felt-piano with the preset "Bare"', { what: 'preset', id: 'felt-piano', preset: 'Bare' }],
    // Of the presets of all devices one alone is called this.
    ['Airport ah', { what: 'preset', id: 'choir', preset: 'Airport ah' }],
    ['acid-dub-weight', { what: 'preset', id: 'acid-bass', preset: 'acid-dub-weight' }],
    ['acid dub weight', { what: 'preset', id: 'acid-bass', preset: 'acid-dub-weight' }],
    ['acid-bass: Acid dub weight', { what: 'preset', id: 'acid-bass', preset: 'acid-dub-weight' }],
    ['concourse-glass-wall-tines', { what: 'preset', preset: 'concourse-glass-wall-tines' }],
    ['Glass wall tines', { what: 'preset', preset: 'concourse-glass-wall-tines' }],
    ['footstep-gravel', { what: 'sound', id: 'footstep-gravel' }],
    ['footstep-gravel "Step on gravel"', { what: 'sound', id: 'footstep-gravel' }],
    ['hall-reverb', { what: 'instrument', id: 'hall-reverb' }],
    [madeId(2), { what: 'sound', id: madeId(2), name: 'Kick 2' }],
    [`${madeId(2)} "Kick 2"`, { what: 'sound', id: madeId(2) }],
    ['Kick Round', { what: 'sound', id: madeId(4), name: 'Kick Round' }],
    ['More Packs/Kicks/Kick 2', { what: 'sound', id: madeId(12) }],
    ['Piano', { what: 'instrument', name: 'Piano' }],
    ['slow-drip@1', { what: 'sound', id: 'slow-drip@1', name: 'Slow drip' }],
    ['Slow drip', { what: 'sound', id: 'slow-drip@2' }],
    // The preset of an instrument and what is an instrument itself can be written almost the same.
    ['aurora: Wide strings', { what: 'preset', id: 'aurora', preset: 'Wide strings' }],
    ['aurora Wide strings', { what: 'preset', id: 'aurora', preset: 'aurora-wide-strings' }],
  ])('is %s: that is kept, and nothing else', async (asked, kept) => {
    await say(host, { reject: [asked], said: 'too dull' })
    const its = await keptIn(host)
    expect(its).toHaveLength(1)
    expect(its[0]).toMatchObject({ why: 'too dull', when: WHEN, ...kept })
    if (kept.what !== 'preset') expect(its[0]).not.toHaveProperty('preset')
  })

  it('is what was heard, where it is a number of a trial', async () => {
    const of = await trialOfAll()
    const kept: readonly Partial<Rejection>[] = [
      // It was heard as it comes, which is with this preset.
      { what: 'preset', id: 'felt-piano', preset: 'Felt' },
      { what: 'preset', id: 'felt-piano', preset: 'Bare' },
      { what: 'sound', id: madeId(2), name: 'Kick 2' },
      { what: 'preset', id: 'drum-kit' },
      { what: 'preset', id: 'acid-bass', preset: 'acid-dub-weight' },
      { what: 'sound', id: 'slow-drip@1' },
      { what: 'instrument', id: await instrumentCalled('Piano') },
      { what: 'sound', id: DOOR },
      { what: 'sound', id: 'footstep-gravel' },
      { what: 'preset', preset: 'concourse-glass-wall-tines' },
    ]
    for (const [index, its] of kept.entries()) {
      const each = hostWith()
      await say(each, { of, reject: [String(index + 1)], said: 'too dull' })
      expect(await keptIn(each)).toEqual([
        expect.objectContaining({ of: 'trial-of-keys@1', why: 'too dull', when: WHEN, ...its }),
      ])
      // An instrument that has no preset it comes with is kept as the one that has none.
      if (its.id === 'drum-kit') expect((await keptIn(each))[0]).not.toHaveProperty('preset')
    }
  })

  it.each(['#2', '2.', ' 2 '])('is a number however it is written: %j', async (asked) => {
    await say(host, { of: await trialOfAll(), reject: [asked] })
    expect(await keptIn(host)).toMatchObject([{ id: 'felt-piano', preset: 'Bare' }])
  })

  it('is a sound that is called by a number, where the trial has none of that number', async () => {
    await say(host, { of: await trialOfAll(), reject: ['808'] })
    expect(await keptIn(host)).toMatchObject([{ id: madeId(6), name: '808' }])
  })

  it.each<[asked: string, kept: Partial<Rejection>]>([
    ['felt piano', { what: 'instrument', id: 'felt-piano' }],
    ['footstep-gravel', { what: 'sound', id: 'footstep-gravel' }],
    // What a sound effect is called is no name that a part of a piece takes, so there it is the file.
    ['Step on gravel', { what: 'sound', id: madeId(53) }],
    // And what stands in quotes at the end of a name is not always what an id is called.
    ['Snare "tight"', { what: 'sound', id: madeId(55) }],
  ])('is of the package or of the library as a piece takes it: %s', async (asked, kept) => {
    const files = ['Felt Piano', 'footstep-gravel', 'Step on gravel', 'Snare', 'Snare "tight"']
    const library = libraryOf({
      [PACKS]: files.map((name, index) => listed(`${name}.wav`, { number: 51 + index })),
    })
    const its = hostWith({ library })
    await say(its, { reject: [asked] })
    expect(await keptIn(its)).toMatchObject([kept])
  })

  it('is told with what else has its name', async () => {
    const said = await say(host, { reject: ['Kick 2'] })
    expect(await keptIn(host)).toMatchObject([{ id: madeId(2) }])
    expect(said).toContain('2 sounds are called "Kick 2"')
    expect(said).toContain(madeId(12))
  })
})

// --- What goes with it -------------------------------------------------------------------------------

describe('all that goes with a sound', () => {
  it('is the folder it lies in, by the one that was named and the way from there', async () => {
    await say(host, { reject: ['Kick Round'], whole: 'folder', said: 'tinny' })
    expect(await keptIn(host)).toMatchObject([
      { what: 'folder', within: PACKS, id: 'Kicks', name: 'Kicks', why: 'tinny' },
    ])
  })

  it('is all of the folder that was named, for one that lies in no other', async () => {
    const said = await say(host, { reject: ['Dumpster'], whole: 'folder' })
    expect(await keptIn(host)).toMatchObject([
      { what: 'folder', within: PACKS, id: '', name: 'Packs' },
    ])
    // Whoever meant less can see how much that is.
    expect(said).toContain('18 sounds')
  })

  it.each(['Old Piano', 'Packs/Old Piano', `${PACKS}/Old Piano`, `${PACKS}/Old Piano/`])(
    'is a folder that is named itself: %s',
    async (asked) => {
      await say(host, { reject: [asked], whole: 'folder' })
      expect(await keptIn(host)).toMatchObject([{ what: 'folder', within: PACKS, id: 'Old Piano' }])
    },
  )

  const EMPTY = '/home/me/New Packs'
  it.each<[which: string, asked: string, kept: Partial<Rejection>]>([
    ['has only folders in it', 'Drums', { within: PACKS, id: 'Drums' }],
    ['has nothing in it yet', EMPTY, { within: EMPTY, id: '' }],
  ])('is a folder that %s', async (_, asked, kept) => {
    const library = libraryOf({ [PACKS]: kicks('Drums/Old/Kicks', ['1'], 1), [EMPTY]: [] })
    const its = hostWith({ library })
    await say(its, { reject: [asked], whole: 'folder' })
    expect(await keptIn(its)).toMatchObject([{ what: 'folder', ...kept }])
  })

  it.each(['Kicks', `${PACKS}/Kicks`])(
    'is a folder that is written just so, where another differs from it in a sign alone: %s',
    async (asked) => {
      const library = libraryOf({
        [PACKS]: [...kicks('Kicks!', ['2'], 2), ...kicks('Kicks', ['1'], 1)],
      })
      const its = hostWith({ library })
      await say(its, { reject: [asked], whole: 'folder' })
      expect(await keptIn(its)).toMatchObject([{ what: 'folder', within: PACKS, id: 'Kicks' }])
    },
  )

  it('is one of two folders of a name only where it is said which', async () => {
    const [wrong] = await wrongIn(host, { reject: ['Kicks'], whole: 'folder' })
    expect(wrong).toContain('"Kicks" is the name of 2 folders')
    expect(wrong).toContain(`"${PACKS}/Kicks"`)
    expect(wrong).toContain(`"${MORE}/Kicks"`)
    await say(host, { reject: ['More Packs/Kicks'], whole: 'folder' })
    expect(await keptIn(host)).toMatchObject([{ within: MORE, id: 'Kicks' }])
  })

  it('is its series, which is its name without the numbers in that folder', async () => {
    await say(host, { reject: ['Kick 3'], whole: 'series' })
    expect(await keptIn(host)).toMatchObject([
      { what: 'series', within: PACKS, id: 'Kicks', series: 'Kick #' },
    ])
  })

  it('is the instrument that plays a recording, and that a preset is of', async () => {
    await say(host, { reject: ['Piano C3', 'felt-piano: Bare'], whole: 'instrument' })
    expect(await keptIn(host)).toMatchObject([
      { what: 'instrument', id: 'felt-piano', name: 'Felt Piano' },
      { what: 'instrument', id: await instrumentCalled('Piano') },
    ])
    const other = hostWith()
    await say(other, { of: await trialOfAll(), reject: ['1', '5', '7'], whole: 'instrument' })
    expect((await keptIn(other)).map(({ what, id }) => `${what} ${id}`)).toEqual([
      'instrument acid-bass',
      'instrument felt-piano',
      `instrument ${await instrumentCalled('Piano')}`,
    ])
  })

  it.each<[reject: string, whole: NonNullable<Said['whole']>, wrong: RegExp]>([
    [
      'felt-piano',
      'folder',
      /felt-piano comes with Live Mix and lies in no folder\..*"instrument"/,
    ],
    ['felt-piano: Bare', 'series', /lies in no folder\..*"instrument"/],
    ['footstep-gravel', 'folder', /lies in no folder\. Leave "whole" out/],
    ['footstep-gravel', 'instrument', /is played by no instrument\. Leave "whole" out/],
    ['slow-drip@1', 'series', /was made here and lies in no folder\. Leave "whole" out/],
    ['Kick Round', 'series', /has no number in its name.*"folder"/],
    ['Kick Round', 'instrument', /is played by no instrument.*"folder"/],
  ])('is refused where %s has no %s, with what it has', async (reject, whole, wrong) => {
    const all = await wrongIn(host, { reject: [reject], whole })
    expect(all).toHaveLength(1)
    expect(all[0]).toMatch(wrong)
    expect(await keptIn(host)).toEqual([])
  })

  it('is told where the sound lies in another folder too, and is still offered from there', async () => {
    const both = kicks('Kicks', ['1'], 1)
    const library = libraryOf({ [PACKS]: both, [MORE]: both })
    const its = hostWith({ library })
    const asked = { reject: ['Kick 1'], whole: 'folder' } as const
    const said = await say(its, asked)
    expect(said).toContain(`lies in "${MORE}/Kicks" too`)
    expect((await searched(its, { text: 'kick', from: 'library' })).own).toEqual([madeId(1)])
    // The same said again is of the same folder, and does not go on to the other one.
    const again = await say(its, asked)
    expect(again.replace(' That was said already, and stays.', '')).toBe(said)
    expect(await keptIn(its)).toHaveLength(1)
    // What the answer says to do leaves it out of both.
    expect(said).toContain('Rejected without "whole" it is left out everywhere.')
    await say(its, { reject: ['Kick 1'] })
    expect((await searched(its, { text: 'kick', from: 'library' })).own).toEqual([])
    // Then it is not offered from there either, and that is not said of the folder any more.
    expect(await say(its, asked)).not.toContain('still offered')
  })

  it.each([
    ['its file', `${MORE}/Kicks/Kick 1.wav`, MORE, 'Kicks'],
    ['its name there', `${MORE}/Kicks/Kick 1`, MORE, 'Kicks'],
    ['the end of that', 'More Packs/Kicks/Kick 1', MORE, 'Kicks'],
    ['a folder further up', 'more packs/kick 1.wav', MORE, 'Kicks'],
    ['another name of its file', `${MORE}/Loose/Thump 7.wav`, MORE, 'Loose'],
    ['the first of them', `${PACKS}/Kicks/Kick 1.wav`, PACKS, 'Kicks'],
    ['its name alone', 'Kick 1', PACKS, 'Kicks'],
    ['its id', madeId(1), PACKS, 'Kicks'],
  ])('is where a path leads, for a sound in several folders: %s', async (_, asked, within, id) => {
    const kick = { number: 1, seconds: 0.4 }
    const more = [...kicks('Kicks', ['1'], 1), listed('Loose/Thump 7.wav', kick)]
    const library = libraryOf({ [PACKS]: kicks('Kicks', ['1', '2'], 1), [MORE]: more })
    for (const whole of ['folder', 'series'] as const) {
      const its = hostWith({ library })
      await say(its, { reject: [asked], whole })
      expect(await keptIn(its)).toMatchObject([{ what: whole, within, id }])
    }
  })

  it.each([
    ['its number in a trial, which another file of it has for a name', '1'],
    ['that with a slash in what was said of it, which is no path', '1: boomy/dull'],
  ])('is the first of several folders that a sound lies in, by %s', async (_, asked) => {
    const there = listed('Loose/1.wav', { number: 1, seconds: 0.4 })
    const library = libraryOf({ [PACKS]: kicks('Kicks', ['1', '2'], 1), [MORE]: [there] })
    const its = hostWith({ library })
    await say(its, { of: trialOf([[madeId(1), 'Kick 1']]), reject: [asked], whole: 'folder' })
    expect(await keptIn(its)).toMatchObject([{ within: PACKS, id: 'Kicks' }])
  })

  it('is what "reject" names, and says nothing of what is in "allow"', async () => {
    await say(host, { reject: ['felt-piano'] })
    await say(host, { reject: ['Kick 1'], whole: 'folder', allow: ['felt-piano'] })
    expect(await keptIn(host)).toMatchObject([{ what: 'folder', id: 'Kicks' }])
  })

  it('is not a folder that is called like a number of the trial', async () => {
    const its = hostWith({ library: libraryOf({ [PACKS]: kicks('1', ['Low'], 1) }) })
    const [wrong] = await wrongIn(its, { of: await trialOfAll(), reject: ['1'], whole: 'folder' })
    expect(wrong).toContain('felt-piano with the preset "Felt" comes with Live Mix')
    // Without a trial it can only be the folder.
    await say(its, { reject: ['1'], whole: 'folder' })
    expect(await keptIn(its)).toMatchObject([{ what: 'folder', id: '1' }])
  })

  it('is every instrument that plays a recording, where several do', async () => {
    const library = libraryOf({
      '/kits': [
        ...kicks('Hits', ['1', '2'], 1),
        kitOf('First.sfz', [[36, 1]]),
        kitOf('Second.sfz', [
          [36, 1],
          [38, 2],
        ]),
      ],
    })
    const its = hostWith({ library })
    await say(its, { reject: ['Kick 1'], whole: 'instrument' })
    expect((await keptIn(its)).map(({ name }) => name).sort()).toEqual(['First', 'Second'])
    expect((await searched(its, { text: 'kick', from: 'library' })).own).toEqual([])
  })

  it('is what lies in a folder of it that was named by itself as well', async () => {
    const deep = `${PACKS}/Deep`
    const library = libraryOf({
      [PACKS]: kicks('Kicks', ['1'], 1),
      [deep]: kicks('Kicks', ['2'], 2),
      [`${PACKS} and more`]: kicks('Kicks', ['3'], 3),
    })
    const its = hostWith({ library })
    await say(its, { reject: [PACKS], whole: 'folder' })
    const { own, text } = await searched(its, { text: 'kick', from: 'library' })
    expect(own).toEqual([madeId(3)])
    expect(text).toContain('2 were left out')
  })
})

// --- What is wrong ------------------------------------------------------------------------------------

describe('what cannot be read', () => {
  it('is told all at once, and nothing of the call is kept', async () => {
    const wrong = await wrongIn(host, {
      reject: ['felt-piano', 'Kick Rund', 'lib:zzzzzzzzzzzz', ' ', 'felt-piano: Baire'],
      allow: ['purple'],
      said: 'none of these',
    })
    expect(wrong).toHaveLength(5)
    expect(wrong[0]).toContain('"Kick Rund" is the name of no sound')
    expect(wrong[0]).toContain(`Nearest: ${madeId(4)} ("Kick Round")`)
    expect(wrong[1]).toContain('nothing with the id lib:zzzzzzzzzzzz')
    expect(wrong[2]).toContain('No name was given')
    expect(wrong[3]).toMatch(/felt-piano has no preset "Baire"\. Nearest: Bare/)
    expect(wrong[4]).toContain('"purple"')
    expect(await keptIn(host)).toEqual([])
  })

  it.each(['a felt piano', 'soft felt', 'gravel steps'])(
    'is a name that is only like one, and the near ones are told: %s',
    async (asked) => {
      const [wrong] = await wrongIn(host, { reject: [asked] })
      expect(wrong).toContain(`"${asked}" is the name of no sound`)
      expect(wrong).toMatch(/Nearest: \S+/)
    },
  )

  it('is the name of a folder without "whole", and that is told', async () => {
    const [wrong] = await wrongIn(host, { reject: ['Old Piano'] })
    expect(wrong).toBe(
      '"Old Piano" is the name of no sound, and that of a folder: "whole":"folder" rejects all that lies in it.',
    )
  })

  it('is the name of a preset that several devices have, and each of them is told', async () => {
    const [wrong] = await wrongIn(host, { reject: ['Glass morning'] })
    expect(wrong).toMatch(
      /^"Glass morning" is a preset of (clock-room and wavetable|wavetable and clock-room)\. Write the one that is meant with its instrument\. Nearest: /,
    )
    expect(wrong).toContain('clock-room: Glass morning')
    expect(wrong).toContain('wavetable: Glass morning')
  })

  it.each([DOOR, 'door.wav'])('is a file that the library has not: %s', async (asked) => {
    expect(await wrongIn(host, { reject: [asked] })).toEqual([
      `The library has no sound "${asked}". A file from elsewhere goes by its number in a trial, with the trial in "of".`,
    ])
  })

  it('is told with none near it where nothing has a word of it', async () => {
    const text = 'zzqx vrumpf'
    const own = await LIBRARY.search({ text, limit: 1 })
    const shipped = searchCatalogue(catalogueEntries(), { text, limit: 1 })
    // Whoever asks for the best of all there is gets some, however little it meets.
    expect([own, shipped].flatMap(({ hits }) => hits.map(({ meets }) => meets))).toEqual([0, 0])
    expect(await wrongIn(host, { reject: [text] })).toEqual([
      `"${text}" is the name of no sound. find_sounds finds one by words.`,
    ])
  })

  it('is told as it was written, with the quotes that are in it', async () => {
    const [wrong] = await wrongIn(host, { reject: ['purple "haze"'] })
    expect(wrong).toMatch(/^"purple \\"haze\\"" is the name of no sound\./)
  })

  it('is a number without a trial, or one that it has not', async () => {
    const [none] = await wrongIn(host, { reject: ['3'] })
    expect(none).toBe(
      '"3" is a number, and without "of" nobody knows of which trial. Send the name of the trial there, or name the sound by its id or its name.',
    )
    // The trial was forgotten more often than a sound is called by a number, and that sound has an id.
    expect(await wrongIn(host, { reject: ['808'] })).toEqual([
      `"808" is a number, and without "of" nobody knows of which trial. Send the name of the trial there, or name the sound by its id or its name. What is called so goes by its id: ${madeId(6)} "808".`,
    ])
    const piece = await host.works.open('night-walk@1')
    if (!('work' in piece)) throw new Error('there is no piece')
    const [other] = await wrongIn(host, { of: piece.work, reject: ['3'] })
    expect(other).toMatch(/"3" is a number, and night-walk@1 is a piece and no trial/)
    const [beyond] = await wrongIn(host, { of: await trialOfAll(), reject: ['11'], allow: ['0'] })
    expect(beyond).toContain('trial-of-keys@1 has no number 11. It has 10 sounds, 1 to 10.')
    const lost: KeptWork = { ...(await trialOfAll()), document: { title: 'Trial of keys' } }
    const [unread] = await wrongIn(host, { of: lost, reject: ['3'] })
    expect(unread).toMatch(/trial-of-keys@1 does not say any more what its numbers are/)
  })

  it('is what was made here and is no sound, or has none', async () => {
    const trial = await host.works.keep(await trialOfAll(), [])
    const [wrong] = await wrongIn(host, { reject: [trial.name] })
    expect(wrong).toMatch(/trial-of-keys@1 is a trial.*number/)
    await host.works.draft({ kind: 'sound', title: 'Squeak', document: {} })
    expect((await wrongIn(host, { reject: ['squeak@draft'] }))[0]).toContain('has no sound')
    expect((await wrongIn(host, { reject: ['slow-drip@7'] }))[0]).toContain(
      '"slow-drip" has no version 7',
    )
  })

  it('is one thing in both lists', async () => {
    const [wrong] = await wrongIn(host, { reject: ['felt-piano'], allow: ['Felt Piano'] })
    expect(wrong).toMatch(/felt-piano .*"reject".*"allow"/)
    // Whatever is wrong twice is told once.
    const twice = {
      reject: ['felt-piano', 'purple', 'purple'],
      allow: ['Felt Piano', 'felt-piano'],
    }
    expect(await wrongIn(host, twice)).toEqual([expect.stringContaining('"purple"'), wrong])
  })

  it('is all that goes with nothing', async () => {
    for (const said of [{}, { allow: ['felt-piano'] }]) {
      const [wrong] = await wrongIn(host, { ...said, whole: 'folder' })
      expect(wrong).toMatch(/"whole".*"reject"/)
    }
  })

  it('is nothing where nothing is said of any sound', async () => {
    expect(await say(host, {})).toBe('')
    expect(await say(host, { reject: [], allow: [], said: 'lovely' })).toBe('')
    expect(await keptIn(host)).toEqual([])
  })
})

// --- What is kept -------------------------------------------------------------------------------------

describe('a rejection', () => {
  it('is kept once it is asked to be, and not before', async () => {
    const read = await readRejections({ when: WHEN, reject: ['felt-piano'] }, host)
    expect(await keptIn(host)).toEqual([])
    if ('keep' in read) await read.keep()
    expect(await keptIn(host)).toHaveLength(1)
  })

  it('is one record however often it is said, with what was said last', async () => {
    const of = await trialOfAll()
    await say(host, { of, reject: ['2'], said: 'too dark' })
    const twice = await say(host, {
      reject: ['felt-piano: Bare', 'Felt Piano: Bare'],
      said: 'and it clacks',
      when: '2031-05-01T00:00:00.000Z',
    })
    expect(twice.split('\n')).toHaveLength(1)
    expect(await keptIn(host)).toMatchObject([
      { preset: 'Bare', why: 'and it clacks', when: '2031-05-01T00:00:00.000Z' },
    ])
    // Said again with no word for it, it is still for what was said before.
    const again = await say(host, { reject: ['felt-piano: Bare'] })
    expect(await keptIn(host)).toMatchObject([{ why: 'and it clacks' }])
    expect(again).toContain('("and it clacks")')
  })

  it('is one record as well where it is said twice at once', async () => {
    const said = { reject: ['felt-piano'], said: 'too dark' }
    await Promise.all([say(host, said), say(host, said)])
    expect(await keptIn(host)).toHaveLength(1)
    await Promise.all([say(host, { allow: ['felt-piano'] }), say(host, { allow: ['felt-piano'] })])
    expect(await keptIn(host)).toEqual([])
  })

  it('says that no reason was given where none was', async () => {
    const said = await say(host, { reject: ['felt-piano'], said: '  ' })
    expect(said).toContain('(no reason was given)')
    expect((await keptIn(host))[0].why).toBe('')
    expect((await searched(host, { text: 'felt piano', kind: 'instrument' })).text).toContain(
      'felt-piano (no reason was given)',
    )
  })

  it('has the words as they were said, whatever is in them, and tells them cut short', async () => {
    const words = `zu "dünn" 🎹\nund ${'viel '.repeat(30)}zu laut`
    const said = await say(host, { reject: ['felt-piano'], said: words })
    expect((await keptIn(host))[0].why).toBe(words)
    expect(said).toContain(`("zu \\"dünn\\" 🎹 und ${'viel '.repeat(20)}…")`)
    expect(said.split('\n')).toHaveLength(1)
  })

  it('tells them whole where they have just room', async () => {
    const words = `${'viel '.repeat(23)}laut.`
    expect(words).toHaveLength(120)
    expect(await say(host, { reject: ['felt-piano'], said: words })).toContain(`("${words}")`)
  })

  it('tells them cut short also where there is no space in them', async () => {
    const words = '声'.repeat(130)
    expect(await say(host, { reject: ['felt-piano'], said: words })).toContain(
      `("${'声'.repeat(120)} …")`,
    )
  })

  it('is told by what it is, and by what stays', async () => {
    const of = await trialOfAll()
    const lines = async (said: Said): Promise<string> => say(hostWith(), { ...said, said: 'no' })
    expect(await lines({ of, reject: ['1'] })).toBe(
      'felt-piano with the preset "Felt" is not offered again ("no"). felt-piano is still offered with its other presets: "whole":"instrument" rejects those too.',
    )
    expect(await lines({ of, reject: ['5'] })).toBe(
      'acid-dub-weight is not offered again ("no"). acid-bass is still offered with its other presets: "whole":"instrument" rejects those too.',
    )
    expect(await lines({ of, reject: ['4'] })).toBe(
      'drum-kit as it comes is not offered again ("no"). drum-kit is still offered with its presets: "whole":"instrument" rejects those too.',
    )
    expect(await lines({ reject: ['footstep-gravel'] })).toBe(
      'footstep-gravel "Step on gravel" is not offered again ("no").',
    )
    expect(await lines({ reject: [madeId(2)] })).toBe(
      `${madeId(2)} "Kick 2" is not offered again ("no").`,
    )
    const piano = await instrumentCalled('Piano')
    expect(await lines({ reject: [piano] })).toBe(
      `${piano} "Piano" is not offered again, nor the 12 recordings it plays ("no").`,
    )
    expect(await lines({ reject: ['Old Piano'], whole: 'folder' })).toBe(
      `Nothing in the folder "${PACKS}/Old Piano" is offered again ("no"). That leaves out 12 sounds now, and what comes into it later too.`,
    )
    expect(await lines({ reject: ['Kick 1'], whole: 'series' })).toContain(
      `Nothing of the series "Kick #" in "${PACKS}/Kicks" is offered again ("no"). That leaves out 3 sounds now, and what comes into it later too.`,
    )
  })

  it('counts a recording once that an instrument plays on several of its keys', async () => {
    const library = libraryOf({
      '/kits': [
        ...kicks('Hits', ['1', '2'], 1),
        kitOf('Kit.sfz', [
          [36, 1],
          [37, 1],
          [38, 2],
        ]),
      ],
    })
    expect(await say(hostWith({ library }), { reject: ['Kit'] })).toContain(
      ', nor the 2 recordings it plays',
    )
  })

  it('is said of what has no presets, and of what is all rejected, without what would not be so', async () => {
    // A chain of effects has no presets, and nothing is said of any.
    expect(await say(host, { reject: ['singing-hall'], said: 'no' })).toBe(
      'singing-hall is not offered again ("no").',
    )
    // The other presets are not offered where the instrument was rejected before.
    await say(host, { reject: ['felt-piano'] })
    expect(await say(host, { reject: ['felt-piano: Bare'], said: 'it clacks' })).toBe(
      'felt-piano with the preset "Bare" is not offered again ("it clacks").',
    )
  })

  it('is of a sound effect, and not of the effect that has the same id', async () => {
    const effect = { text: 'glitch', kind: 'effect' }
    const recipe = { text: 'glitch', kind: 'one-shot', from: 'built-in' }
    expect((await searched(host, effect)).builtIn).toContain('glitch')
    expect((await searched(host, recipe)).builtIn).toContain('glitch')
    await say(host, { reject: ['glitch'] })
    expect((await searched(host, effect)).builtIn).toContain('glitch')
    expect((await searched(host, recipe)).builtIn).not.toContain('glitch')
  })

  it('is of a sound of a trial, and not of the effect that has the same id', async () => {
    const effect = { text: 'overtone singer', kind: 'effect' }
    const instrument = { text: 'overtone singer', kind: 'instrument', from: 'built-in' }
    expect((await searched(host, instrument)).builtIn).toContain('overtone-singer')
    const of = trialOf([['overtone-singer', 'Overtone singer']])
    await say(host, { of, reject: ['1'], said: 'it whistles' })
    expect((await searched(host, effect)).builtIn).toContain('overtone-singer')
    expect((await searched(host, instrument)).builtIn).not.toContain('overtone-singer')
  })

  it('is of every variation of a sound made here, or of one of them', async () => {
    await host.works.keep(
      workOf('Step', 1, 'sound'),
      upTo(4).map((number) => soundOf(number)),
    )
    const isOut = async (id: string): Promise<boolean> =>
      (await rejectedIn(host)).by({ id }) !== undefined
    await say(host, { reject: ['step@1-3'] })
    expect(await keptIn(host)).toMatchObject([{ what: 'sound', id: 'step@1-3' }])
    expect([await isOut('step@1-3'), await isOut('step@1-2'), await isOut('step@1')]).toEqual([
      true,
      false,
      false,
    ])
    await say(host, { allow: ['step@1-3'] })
    await say(host, { reject: ['step@1'] })
    expect([await isOut('step@1-3'), await isOut('step@1'), await isOut('step@2')]).toEqual([
      true,
      true,
      false,
    ])
    // The only sound that a version has is that version, also where it is asked for by its number.
    await host.works.keep(workOf('Tap', 1, 'sound'), [soundOf(5)])
    await say(host, { reject: ['tap@1-1'] })
    expect(await isOut('tap@1')).toBe(true)
  })

  it('is kept nowhere where a host keeps nothing, and that is said', async () => {
    const without = hostWith({ records: undefined })
    const said = await say(without, { reject: ['felt-piano'], said: 'no' })
    expect(said).toMatch(/nothing is kept here/i)
    expect((await searched(without, { text: 'felt piano' })).builtIn).toContain('felt-piano')
    // What is wrong is told all the same.
    expect(await wrongIn(without, { reject: ['purple'] })).toHaveLength(1)
  })

  it('is looked for in the library as it is now', async () => {
    let isFresh = false
    const fresh: ToolLibrary = {
      ...LIBRARY,
      refresh: () => {
        isFresh = true
        return Promise.resolve()
      },
      get: (id) => (isFresh ? LIBRARY.get(id) : undefined),
    }
    await say(hostWith({ library: fresh }), { reject: [madeId(2)] })
    // One that cannot be opened is in the way of nothing that comes with the package.
    const broken = {
      ...LIBRARY,
      refresh: () => Promise.reject(new Error('it is of a later version')),
    }
    await say(hostWith({ library: broken }), { reject: ['felt-piano'] })
  })
})

// --- What is in a pack ----------------------------------------------------------------------------------

describe('a search for a word that only the packs have', () => {
  it('tells the next best of them in place of one that was rejected', async () => {
    const asked = { text: 'oboe', from: 'built-in' }
    const { builtIn: before } = await searched(host, { ...asked, limit: 9 })
    expect(before).toHaveLength(9)
    await say(host, { reject: [before[0]] })
    expect((await searched(host, asked)).builtIn).toEqual(before.slice(1))
  })

  it('does not bring back what was rejected of all the rest', async () => {
    const asked = { text: 'bassoon', from: 'built-in' }
    expect((await searched(host, asked)).builtIn).toContain('ridge-lines-low-sun-reed')
    await say(host, { reject: ['ridge-lines-low-sun-reed'] })
    expect((await searched(host, asked)).builtIn).not.toContain('ridge-lines-low-sun-reed')
  })
})

// --- What takes it back ---------------------------------------------------------------------------------

describe('what is offered again', () => {
  it.each<[what: string, said: Said, search: JsonObject]>([
    ['a sound of the library', { reject: [madeId(2)] }, { text: 'kick', from: 'library' }],
    ['an instrument of the library', { reject: ['Piano'] }, { text: 'piano', from: 'library' }],
    [
      'a folder',
      { reject: ['Old Piano'], whole: 'folder' },
      { text: 'piano', from: 'library', kind: 'one-shot' },
    ],
    [
      'all of a folder that was named',
      { reject: ['Dumpster'], whole: 'folder' },
      { text: 'kick', from: 'library' },
    ],
    ['a series', { reject: ['Kick 1'], whole: 'series' }, { text: 'kick', from: 'library' }],
    ['an instrument of the package', { reject: ['felt-piano'] }, { text: 'felt piano' }],
    ['a preset', { reject: ['felt-piano: Bare'] }, { text: 'felt piano' }],
    ['an instrument as it comes', { reject: ['1'] }, { text: 'drum kit', kind: 'instrument' }],
    ['a preset with an id', { reject: ['acid-dub-weight'] }, { text: 'acid dub weight' }],
    ['a sound effect', { reject: ['footstep-gravel'] }, { text: 'footsteps on gravel' }],
    ['something made here', { reject: ['slow-drip@2'] }, { text: 'slow drip' }],
    ['one of a pack', { reject: ['Nose of the court oboe'] }, { text: 'oboe' }],
  ])('is %s, by the call that a search gives', async (_, said, search) => {
    const before = await searched(host, search)
    await say(host, { of: trialOf([['drum-kit', 'Drum Kit']]), ...said })
    const without = await searched(host, search)
    expect(without.text).not.toBe(before.text)
    const lift = liftIn(without.text)
    expect(lift.allow).toHaveLength(1)
    const lifted = await say(host, lift)
    expect(lifted).toMatch(/offered again/)
    expect(await keptIn(host)).toEqual([])
    expect(await searched(host, search)).toEqual(before)
  })

  it.each<[rejected: Said, allowed: Said]>([
    [{ reject: ['felt-piano: Bare'] }, { allow: ['Felt Piano: Bare'] }],
    [{ reject: ['felt-piano'], whole: 'instrument' }, { allow: ['Felt Piano'] }],
    [{ reject: ['1'] }, { allow: ['1'] }],
    [{ reject: ['1'] }, { allow: ['felt-piano'] }],
    [{ reject: ['3'] }, { allow: ['Kick 2'] }],
    [{ reject: ['Kick 2'], whole: 'folder' }, { allow: [`${PACKS}/Kicks/`] }],
    [{ reject: ['Old Piano'], whole: 'folder' }, { allow: ['Old Piano'] }],
    [{ reject: ['Kick 2'], whole: 'series' }, { allow: ['Kick #'] }],
    [{ reject: ['7'] }, { allow: ['Piano'] }],
  ])('is what %j took away, by %j', async (rejected, allowed) => {
    const of = await trialOfAll()
    await say(host, { of, ...rejected })
    expect(await keptIn(host)).toHaveLength(1)
    await say(host, { of, ...allowed })
    expect(await keptIn(host)).toEqual([])
  })

  it('is told, with what else still keeps some of it out', async () => {
    await say(host, { reject: [madeId(2)], said: 'too dull' })
    await say(host, { reject: [madeId(2)], whole: 'folder', said: 'tinny' })
    await say(host, { reject: [madeId(1)], whole: 'series', said: 'all alike' })
    const said = await say(host, { allow: [`${PACKS}/Kicks`] })
    expect(said).toContain(`The folder "${PACKS}/Kicks" is offered again.`)
    expect(said).toContain('3 of it are still left out')
    expect(said).toContain(`${madeId(2)} "Kick 2" ("too dull")`)
    expect(said).toContain('2 of the series "Kick #" ("all alike")')
    expect(said).toContain(
      `keep_verdict {"allow":["${PACKS}/Kicks/Kick #","${madeId(2)}"]} offers them again.`,
    )
    expect(await keptIn(host)).toHaveLength(2)
  })

  it('is a whole instrument, and its presets that were rejected by themselves are not', async () => {
    await say(host, { reject: ['felt-piano: Bare'], said: 'it clacks' })
    await say(host, { reject: ['felt-piano'], said: 'too dark' })
    const said = await say(host, { allow: ['felt-piano'] })
    expect(said).toContain('felt-piano is offered again.')
    expect(said).toContain('felt-piano with the preset "Bare" ("it clacks")')
    expect(await keptIn(host)).toMatchObject([{ what: 'preset', preset: 'Bare' }])
  })

  it('is one of two presets, and the other one is no part of it', async () => {
    await say(host, { reject: ['felt-piano: Bare', 'felt-piano: Hall'] })
    expect(await say(host, { allow: ['felt-piano: Bare'] })).toBe(
      'felt-piano with the preset "Bare" is offered again.',
    )
    expect(await keptIn(host)).toMatchObject([{ what: 'preset', preset: 'Hall' }])
  })

  it('is named once, where it is what was rejected, also by its number', async () => {
    const of = await trialOfAll()
    const called = new Map([
      ['2', 'felt-piano with the preset "Bare"'],
      ['3', `${madeId(2)} "Kick 2"`],
      ['4', 'drum-kit as it comes'],
      ['5', 'acid-dub-weight'],
    ])
    for (const [number, its] of called) {
      await say(host, { of, reject: [number] })
      expect(await say(host, { of, allow: [number] })).toBe(`${its} is offered again.`)
    }
  })

  it('is counted against what is rejected in the same call', async () => {
    await say(host, { reject: ['Old Piano'], whole: 'folder' })
    const said = await say(host, { allow: [`${PACKS}/Old Piano`], reject: ['Piano C3'] })
    expect(said).toContain('1 of it is still left out')
    expect(await keptIn(host)).toMatchObject([{ what: 'sound', name: 'Piano C3' }])
  })

  it('is nothing where it was not rejected, and that is no mistake', async () => {
    const said = await say(host, { allow: ['felt-piano', 'Kick 2'] })
    expect(said).toContain('felt-piano is not rejected, so nothing was changed.')
    expect(said).toContain(`${madeId(2)} "Kick 2" is not rejected, so nothing was changed.`)
    await say(host, { reject: ['felt-piano: Bare'], said: 'it clacks' })
    const some = await say(host, { allow: ['felt-piano'] })
    expect(some).toContain('felt-piano is not rejected')
    expect(some).toContain('felt-piano with the preset "Bare" ("it clacks")')
    expect(await keptIn(host)).toHaveLength(1)
  })

  it('is refused for a name that nothing rejected has, with those that are', async () => {
    await say(host, { reject: ['Old Piano'], whole: 'folder' })
    const [wrong] = await wrongIn(host, { allow: ['Old Pianos'] })
    expect(wrong).toContain('"Old Pianos"')
    expect(wrong).toContain(`Nearest: ${PACKS}/Old Piano`)
    const [far] = await wrongIn(host, { allow: ['purple'] })
    expect(far).toContain(`${PACKS}/Old Piano`)
    // Where nothing is rejected there is nothing to name.
    const [none] = await wrongIn(hostWith(), { allow: ['purple'] })
    expect(none).toContain('Nothing is rejected')
  })

  it('is a number only where it is said of which trial', async () => {
    await say(host, { reject: ['felt-piano'] })
    const [wrong] = await wrongIn(host, { allow: ['3'] })
    expect(wrong).toMatch(/^"3" is a number, and without "of" nobody knows of which trial\./)
  })

  it('is one of two that have the same name only where it is said which', async () => {
    await say(host, { reject: ['Kick 2', 'More Packs/Kicks/Kick 2'] })
    expect(await keptIn(host)).toHaveLength(2)
    const [wrong] = await wrongIn(host, { allow: ['Kick 2'] })
    expect(wrong).toContain('"Kick 2" is the name of 2 things that were rejected.')
    expect(wrong).toContain(madeId(2))
    expect(wrong).toContain(madeId(12))
    await say(host, { allow: [madeId(12)] })
    expect(await keptIn(host)).toMatchObject([{ id: madeId(2) }])
  })

  it('is what was heard by a number, also where another that was rejected is called by it', async () => {
    const its = hostWith({
      library: libraryOf({ [PACKS]: [listed('Hits/2.wav', { number: 30 })] }),
    })
    const of = await trialOfAll()
    await say(its, { of, reject: ['2', madeId(30)] })
    await say(its, { of, allow: ['2'] })
    expect(await keptIn(its)).toMatchObject([{ id: madeId(30), name: '2' }])
  })

  it('is what is called just so, where names differ only in what is no letter', async () => {
    const [plain, keys, fire] = ['Kicks/Kick', 'Signs/🎹', 'Signs/🔥'].map((path, index) =>
      listed(`${path}.wav`, { number: 30 + index }),
    )
    const library = libraryOf({ [PACKS]: [...kicks('Kicks', ['1', '2'], 1), plain, keys, fire] })
    const its = hostWith({ library })
    // A search by name takes the two signs for one, so they are rejected by their ids.
    await say(its, { reject: [madeId(31), madeId(32)] })
    await say(its, { allow: ['🎹'] })
    expect(await keptIn(its)).toMatchObject([{ what: 'sound', name: '🔥' }])
    // The series is of those with a number, and one without lies beside them.
    await say(its, { reject: ['Kick 1'], whole: 'series' })
    expect(await say(its, { allow: ['Kick'] })).toBe(
      `${madeId(30)} "Kick" is not rejected, so nothing was changed.`,
    )
    expect(await keptIn(its)).toHaveLength(2)
    await say(its, { allow: ['Kick #', '🔥'] })
    expect(await keptIn(its)).toEqual([])
  })

  it('can be what is not in the library any more', async () => {
    await say(host, { reject: ['Kick Round'] })
    await say(host, { reject: ['Old Piano'], whole: 'folder' })
    const { records } = host
    const gone = hostOf({ records, library: libraryOf({ [MORE]: DISK[MORE] }) })
    const lifted = new Map([
      [madeId(4), `${madeId(4)} "Kick Round" is offered again.`],
      [`${PACKS}/Old Piano`, `The folder "${PACKS}/Old Piano" is offered again.`],
    ])
    for (const [allow, line] of lifted) expect(await say(gone, { allow: [allow] })).toBe(line)
    expect(await keptIn(gone)).toEqual([])
    // With no library at all as well.
    await say(host, { reject: ['Kick Round'] })
    await say(hostOf({ records }), { allow: ['Kick Round'] })
    expect(await keptIn(host)).toEqual([])
  })
})

// --- What is played all the same ------------------------------------------------------------------------

describe('a piece that names a sound that was rejected', () => {
  const [low, high] = [
    filed('Beeps/Beep Low.wav', beep(48)),
    filed('Beeps/Beep High.wav', beep(72)),
  ]
  const OWN = libraryOf({ [PACKS]: [low, high] })

  /** What is told of a piece whose one part plays this. */
  const told = (its: ToolHost, part: JsonObject): Promise<string> =>
    toldOfPiece(its, pieceOf({ keys: part }))
  const HEADING = 'They asked never to hear this again, and it is played all the same:'

  it.each<[said: Said, part: JsonObject, line: string, lift: string]>([
    [{ reject: ['felt-piano'] }, { sound: 'felt-piano' }, 'felt-piano was rejected', 'felt-piano'],
    [
      { reject: ['felt-piano'] },
      { sound: 'Felt Piano', preset: 'Bare' },
      'felt-piano with the preset "Bare" was rejected with felt-piano',
      'felt-piano: Bare',
    ],
    [
      { reject: ['felt-piano: Bare'] },
      { sound: 'felt-piano', preset: 'Bare' },
      'felt-piano with the preset "Bare" was rejected',
      'felt-piano: Bare',
    ],
    // As it comes, an instrument has one of its presets.
    [
      { reject: ['felt-piano: Felt'] },
      { sound: 'felt-piano' },
      'felt-piano was rejected',
      'felt-piano',
    ],
    // A preset with an id of its own, and the instrument that plays it with that beside it, are one sound.
    [
      { reject: ['acid-dub-weight'] },
      { sound: 'acid-bass', preset: 'Acid dub weight' },
      'acid-dub-weight was rejected',
      'acid-dub-weight',
    ],
    [
      { reject: ['acid-bass'] },
      { sound: 'acid-dub-weight' },
      'acid-dub-weight was rejected with acid-bass',
      'acid-dub-weight',
    ],
    [
      { reject: ['Nose of the court oboe'] },
      { sound: 'Nose of the court oboe' },
      'reeds-never-stop-nose-of-the-court-oboe "Nose of the court oboe" was rejected',
      'reeds-never-stop-nose-of-the-court-oboe',
    ],
    [
      { reject: ['footstep-gravel'] },
      { sound: 'footstep-gravel' },
      'footstep-gravel "Step on gravel" was rejected',
      'footstep-gravel',
    ],
    [{ reject: ['beep@1'] }, { sound: 'beep@1' }, 'beep@1 was rejected', 'beep@1'],
    [
      { reject: ['Beep Low'] },
      { sound: low.found.id },
      `${low.found.id} "Beep Low" was rejected`,
      low.found.id,
    ],
    [
      { reject: ['Beep Low'], whole: 'folder' },
      { sound: 'beep high' },
      `${high.found.id} "Beep High" was rejected with the folder "Beeps"`,
      high.found.id,
    ],
  ])('is told so after %j, where it plays %j', async (said, part, line, lift) => {
    const its = hostWith({ library: OWN })
    await its.works.keep(workOf('Beep', 1, 'sound'), [beep(60)])
    expect(await told(its, part)).not.toContain('was rejected')
    await say(its, { ...said, said: 'too dark' })
    // What to do comes first, and how it is had again is for when the person says so.
    expect(await told(its, part)).toContain(
      `\n\n${HEADING}\n- parts.keys.sound: ${line} ("too dark")\nTake another in its place. Only if they say that it may come back does keep_verdict ${JSON.stringify({ allow: [lift] })} offer it again.\n\n`,
    )
    await say(its, { allow: [lift] })
    expect(await told(its, part)).not.toContain('was rejected')
  })

  it('is made, and is told so again where it is asked for again', async () => {
    await say(host, { reject: ['felt-piano'], said: 'too dark' })
    const lines = `${HEADING}\n- parts.keys.sound: felt-piano was rejected ("too dark")\n`
    const piece = pieceOf({ keys: { sound: 'felt-piano' } })
    const made = await answerOf(makeMusic, { piece }, host)
    expect(made).toMatch(/^one-bar@1 is made\./)
    expect(made).toContain(lines)
    // What they asked never to hear stands above all that was measured of it.
    expect(made.indexOf(HEADING)).toBeLessThan(made.indexOf('One bar: '))
    const again = await answerOf(makeMusic, { piece }, host)
    expect(again).toContain('It is the same as one-bar@1')
    expect(again).toContain(lines)
  })

  it('is told nothing of an effect, which no part can play', async () => {
    await say(host, { reject: ['hall-reverb'] })
    const piece = pieceOf({ keys: { sound: 'hall-reverb' } })
    const { text, failed } = await callTool(makeMusic, { piece }, host)
    expect(failed).toBe(true)
    expect(text).toContain('parts.keys.sound')
    expect(text).not.toContain('was rejected')
  })

  it('is told of it before all that was mended, and also where something is wrong', async () => {
    await say(host, { reject: ['felt-piano'] })
    const piece = pieceOf(
      { bass: { sound: 'sub-bass', pan: 40 }, keys: { sound: 'felt-piano' } },
      { sections: { A: { bars: 1, play: { keys: 'C4:2 H4:2' } } } },
    )
    const { text, failed } = await callTool(makeMusic, { piece }, host)
    expect(failed).toBe(true)
    const [, anyway = '', mended = ''] = text.split(/\n(?=They asked never|filled in or mended:)/)
    expect(anyway).toContain('- parts.keys.sound: felt-piano was rejected (no reason was given)')
    // It is nothing that was mended, and does not stand among that.
    expect(mended).toMatch(/^filled in or mended:\n- parts\.bass\.pan: /)
    expect(mended).not.toContain('was rejected')
  })
})

// --- What is said of a sound by its label -------------------------------------------------------------

describe('a sound of the library that is turned down', () => {
  const KICK = madeId(2)
  const label = async (args: JsonObject): Promise<string> =>
    (await callTool(labelSound, args, host)).text
  const kicks = async (): Promise<string[]> =>
    (await searched(host, { text: 'kick', from: 'library', limit: 40 })).own

  it('by its label is left out of a search, until the call that the search gives', async () => {
    const before = await kicks()
    await label({ sound: KICK, rejected: 'a click in it', person: true })
    const { own, text } = await searched(host, { text: 'kick', from: 'library', limit: 40 })
    // What lies beside it comes later now, so the order is another one.
    expect([...own].sort()).toEqual(before.filter((id) => id !== KICK).sort())
    expect(text).toContain(
      `1 was left out, because it was rejected: ${KICK} "Kick 2" ("a click in it"). keep_verdict {"allow":["${KICK}"]} offers it again.`,
    )
    expect(await say(host, liftIn(text))).toBe(`${KICK} "Kick 2" is offered again.`)
    expect(await kicks()).toEqual(before)
    expect(LIBRARY.get(KICK)).not.toHaveProperty('rejected')
  })

  it('by a verdict is so wherever the library tells of it, until its label takes that back', async () => {
    const before = await kicks()
    await say(host, { reject: ['Kick 2'], said: 'too dull' })
    expect(LIBRARY.get(KICK)?.rejected).toMatchObject({ value: 'too dull', from: 'person' })
    // A model does not take back what a person said.
    expect(await label({ sound: KICK, rejected: null })).toContain('their word stands over yours')
    expect(await kicks()).not.toContain(KICK)
    await label({ sound: KICK, rejected: null, person: true })
    expect(await kicks()).toEqual(before)
    expect(await keptIn(host)).toEqual([])
    expect(await say(host, { allow: [KICK] })).toContain('is not rejected')
  })

  it('by a model is left out too, and the person has the last word', async () => {
    await label({ sound: KICK, rejected: 'it clips' })
    expect(await kicks()).not.toContain(KICK)
    expect(await say(host, { allow: ['Kick 2'] })).toContain('is offered again')
    expect(await label({ sound: KICK, rejected: 'it clips' })).toContain('stands over yours')
    expect(await kicks()).toContain(KICK)
  })

  it('is so for the reason that was given last, whoever was told it', async () => {
    await say(host, { reject: [KICK], said: 'too dull' })
    await label({ sound: KICK, rejected: 'it is out of tune', person: true })
    const search = { text: 'kick', from: 'library' } as const
    expect((await searched(host, search)).text).toContain('("it is out of tune")')
    await say(host, { reject: [KICK] })
    expect((await searched(host, search)).text).toContain('("it is out of tune")')
    await say(host, { reject: [KICK], said: 'too long' })
    expect((await searched(host, search)).text).toContain('("too long")')
    // One that only has a label gets a record of when, with the reason that the label gave.
    const other = madeId(1)
    await label({ sound: other, rejected: 'it clicks', person: true })
    await say(host, { reject: [other] })
    expect(await keptIn(host)).toContainEqual(
      expect.objectContaining({ id: other, why: 'it clicks', when: WHEN }),
    )
  })

  it('is told with no reason where none was given', async () => {
    await say(host, { reject: [KICK] })
    const { text } = await searched(host, { text: 'kick', from: 'library' })
    expect(text).toContain(`${KICK} "Kick 2" (no reason was given)`)
    expect(await label({ sound: KICK, family: 'kick' })).toMatch(
      /"Kick 2": not to be used, as a person said, /,
    )
  })

  it('takes the recordings of an instrument along, as a verdict does', async () => {
    const piano = await instrumentCalled('Piano')
    const pianos = async (): Promise<string[]> =>
      (await searched(host, { text: 'piano', from: 'library', limit: 40 })).own
    expect(await pianos()).toContain(piano)
    await label({ sound: piano, rejected: 'honky', person: true })
    const recordings = NOTES.map((_, index) => madeId(100 + index))
    expect((await pianos()).filter((id) => [piano, ...recordings].includes(id))).toEqual([])
  })

  it('by a verdict is offered again with all its recordings once its label says so, as an instrument', async () => {
    const piano = await instrumentCalled('Piano')
    const pianos = async (): Promise<string[]> =>
      (await searched(host, { text: 'piano', from: 'library', limit: 40 })).own
    const before = await pianos()
    await say(host, { reject: [piano], said: 'honky' })
    expect(await pianos()).not.toContain(piano)
    await label({ sound: piano, rejected: null, person: true })
    expect(await keptIn(host)).toEqual([])
    expect(await pianos()).toEqual(before)
  })

  it('sets back what lies beside it, as a verdict does', async () => {
    const [here, there] = [madeId(1), madeId(11)]
    const order = async (): Promise<string[]> =>
      (await kicks()).filter((id) => [here, there].includes(id))
    expect(await order()).toEqual([here, there])
    await label({ sound: KICK, rejected: 'thin', person: true })
    expect(await order()).toEqual([there, here])
    await label({ sound: KICK, rejected: null, person: true })
    expect(await order()).toEqual([here, there])
  })
})

// --- Names of every kind ------------------------------------------------------------------------------

describe('names in another alphabet, with quotes and with signs', () => {
  const NAMES = ['Flügel „alt“ 1', 'Τύμπανο 2', '太鼓 3', 'Kick "hot" 4', '🥁 boom 5']
  const FOLDER = 'Größe "XL" 🎹'
  const inSpelling = (form: 'NFC' | 'NFD'): ToolLibrary =>
    libraryOf({
      '/home/me/Müll': NAMES.map((name, index) =>
        listed(`${FOLDER}/${name}.wav`.normalize(form), { number: 40 + index, seconds: 0.4 }),
      ),
    })

  it('are rejected and offered again as any other', async () => {
    const its = hostWith({ library: inSpelling('NFC') })
    for (const name of NAMES) {
      for (const whole of [undefined, 'series', 'folder'] as const) {
        await say(its, { reject: [name], ...(whole && { whole }), said: 'nein, „so“ nicht' })
        const { own, text } = await searched(its, { in: FOLDER, limit: 40 })
        expect(own).toHaveLength(whole === 'folder' ? 0 : NAMES.length - 1)
        await say(its, liftIn(text))
        expect((await searched(its, { in: FOLDER, limit: 40 })).own).toHaveLength(NAMES.length)
      }
    }
  })

  it('are the same however a letter with its accent is written', async () => {
    const its = hostWith({ library: inSpelling('NFD') })
    await say(its, { reject: ['Flügel „alt“ 1'], whole: 'folder' })
    const other = hostOf({ records: its.records, library: inSpelling('NFC') })
    expect((await searched(other, { in: FOLDER })).own).toEqual([])
    await say(other, { allow: [`/home/me/Müll/${FOLDER}`] })
    expect(await keptIn(other)).toEqual([])
  })
})

// --- What was changed by hand -----------------------------------------------------------------------------

describe('a record that cannot be read', () => {
  const WHOLE = { what: 'instrument', id: 'felt-piano', name: 'Felt Piano', why: 'no', when: WHEN }
  const LEFT = { what: 'preset', id: 'felt-piano', preset: 'Hall', name: 'Felt Piano: Hall' }
  const without = (field: string): JsonObject =>
    Object.fromEntries(Object.entries(WHOLE).filter(([name]) => name !== field))
  const UNREAD =
    '1 rejection does not count here, so what was turned down may come up again: "by hand" cannot be understood: it is no record of live-mix, or was cut off. Take it away or mend it, then ask again.'

  it.each<[string, JsonObject]>([
    ['has a unit that nobody knows', { ...WHOLE, what: 'maker' }],
    ['has no unit', without('what')],
    ['has no id', without('id')],
    ['has a number for an id', { ...WHOLE, id: 7 }],
    ['has no name', without('name')],
    ['has nothing that was said', without('why')],
    ['has a preset that is no text', { ...WHOLE, what: 'preset', preset: ['Felt'] }],
    ['has one without its effects that is no text', { ...LEFT, dry: 7, why: 'no', when: WHEN }],
    ['says what it was made from in no text', { ...WHOLE, what: 'sound', digest: 7 }],
    ['is of a folder in none', { ...WHOLE, what: 'folder' }],
    ['is of a series that is not said', { ...WHOLE, what: 'series', within: PACKS }],
    ['says what it plays in no list', { ...WHOLE, plays: 12 }],
    ['says what lay in it in no list', { ...WHOLE, holds: 'much' }],
    ['says the way to one of those in no text', { ...WHOLE, ways: ['Old', 1] }],
    ['says where a copy of it lay in no list', { ...WHOLE, elsewhere: '/home/me/Other' }],
    ['says which one in it was found in no text', { ...WHOLE, part: ['/home/me/Other'] }],
    ['says how many each stands for in no list', { ...WHOLE, counts: 3 }],
    ['says how many each stands for in no number', { ...WHOLE, counts: ['3'] }],
  ])('stops no search, which says that it does not count: it %s', async (_, record) => {
    const before = await searched(host, { text: 'felt piano' })
    await host.records?.keep('rejections', 'by hand', record)
    const text = [UNREAD, before.text].join('\n\n')
    expect(await searched(host, { text: 'felt piano' })).toEqual({ ...before, text })
    // It can be the very one that they want back.
    const none = 'Nothing is rejected, and "purple" is the name of no sound.'
    expect(await wrongIn(host, { allow: ['purple'] })).toEqual([UNREAD, none])
    expect(await wrongIn(host, { reject: ['purple'] })).not.toContain(UNREAD)
    await say(host, { reject: ['felt-piano'] })
    expect((await searched(host, { text: 'felt piano' })).builtIn).not.toContain('felt-piano')
  })

  it.each(
    ['except', 'twins'].flatMap((field): [string, string, JsonValue][] => [
      ['one of four', field, [null, 'felt-piano', { ...WHOLE, id: 7 }, LEFT]],
      ['none', field, 'much'],
    ]),
  )('leaves in what can be read of what they allowed: %s in "%s"', async (_, field, all) => {
    await host.records?.keep('rejections', 'by hand', { ...WHOLE, [field]: all })
    const { builtIn } = await searched(host, { text: 'felt piano', limit: 40 })
    const left = builtIn.filter((name) => name.split(':')[0] === 'felt-piano')
    expect(left).toEqual(Array.isArray(all) ? ['felt-piano: Hall'] : [])
  })

  it.each<[string, JsonValue]>([
    ['one of three', [null, '/home/me/Other', LEFT]],
    ['none', '/home/me/Other'],
  ])('counts without what cannot be read of where it lay before: %s', async (_, lay) => {
    const before = await searched(host, { text: 'felt piano' })
    await host.records?.keep('rejections', 'by hand', { ...WHOLE, lay })
    const { builtIn, text } = await searched(host, { text: 'felt piano' })
    expect(before.builtIn).toContain('felt-piano')
    expect(builtIn).not.toContain('felt-piano')
    expect(text).not.toContain('by hand')
  })

  it('is taken away under whatever name it was kept', async () => {
    await host.records?.keep('rejections', 'a copy of it', WHOLE)
    await host.records?.keep('rejections', 'and another', WHOLE)
    expect((await searched(host, { text: 'felt piano' })).builtIn).not.toContain('felt-piano')
    await say(host, { allow: ['felt-piano'] })
    expect((await searched(host, { text: 'felt piano' })).builtIn).toContain('felt-piano')
    expect(await host.records?.all('rejections')).toEqual([])
  })

  it('gives way to what is said of the same later, which is never gone in between', async () => {
    const { records } = host
    if (!records) throw new Error('the host has no records')
    const dropped: string[] = []
    const watched = hostWith({
      records: {
        ...records,
        drop: (kind, name) => {
          dropped.push(name)
          return records.drop(kind, name)
        },
      },
    })
    await records.keep('rejections', 'a copy of it', WHOLE)
    for (const said of ['too dark', 'and it clacks']) {
      await say(watched, { reject: ['felt-piano'], said })
      expect(await keptIn(host)).toMatchObject([{ id: 'felt-piano', why: said }])
    }
    expect(dropped).toEqual(['a copy of it'])
  })
})
