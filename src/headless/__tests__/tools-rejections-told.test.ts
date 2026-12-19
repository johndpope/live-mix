// What was said against each sound, where a person says several things at once:
// which of it is kept as the reason, what to send where one call cannot say it
// all, and how everything that was rejected is told of on another day.

import { rejectedIn } from '../tools/rejections-kept'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { madeId } from '../../library/__tests__/made-sounds'
import { type ToolHost } from '../tools/host'
import { keepVerdict } from '../tools/keep-verdict'
import { labelSound } from '../tools/label-sound'
import { type ToolLibrary } from '../tools/library'
import { memoryRecords } from '../tools/records'
import { rejectedList } from '../tools/say-rejected'
import { soundFoldersTool } from '../tools/sound-folders'
import { callTool } from '../tools/tool'
import { type KeptWork } from '../tools/works'
import {
  answerOf,
  instrumentIn,
  keptIn,
  kicks,
  kitWith,
  pianoNotes,
  type Said,
  say,
  searched,
  trialOf,
  wrongIn,
} from './rejections-support'
import { readAssetsFromSource } from './support'
import { hostOf, libraryOf, listed } from './tools-support'
import { soundOf, workOf } from './works-cases'

vi.setConfig({ testTimeout: 60_000 })
beforeAll(readAssetsFromSource)

const SAMPLES = '/home/me/Samples'

let library: ToolLibrary
let host: ToolHost
/** A trial of five sounds: a kick, an instrument of the package, one of a person's own, and two presets. */
let of: KeptWork
/** The instrument of their own, by its id and as an answer calls it. */
let keys: string
let called: string

beforeEach(async () => {
  library = libraryOf({
    [SAMPLES]: [
      ...pianoNotes('Bright Keys', 'Bright Keys', 200),
      ...kicks('Dusty Drums', ['1', '2', '3', 'Round'], 1),
    ],
  })
  host = hostOf({ library })
  keys = await instrumentIn(library, 'Bright Keys')
  called = `${keys} "Bright Keys"`
  of = trialOf([
    [madeId(1), 'Kick 1'],
    ['felt-piano', 'Felt Piano'],
    [keys, 'Bright Keys'],
    ['felt-piano', 'Felt Piano: Bare', 'Bare'],
    ['slowed-tape-piano', 'Slowed tape piano'],
  ])
})

/** Why each thing is rejected, by its id. */
const reasonsIn = async (its: ToolHost): Promise<Record<string, string>> =>
  Object.fromEntries((await keptIn(its)).map(({ id, preset, why }) => [preset ?? id, why]))

/** The calls that a text gives, as whoever reads it can send them. */
const callsIn = (text: string): Said[] =>
  [...text.matchAll(/\{"(?:of|said|reject)".*?\}(?=[ .])/g)].map(
    ([call]) => JSON.parse(call) as Said,
  )
/** The same with the trial itself, which a tool opens by the name in the call. */
const sent = (call: Said): Said => ({ ...call, ...('of' in call && { of }) })

// --- The reason ----------------------------------------------------------------------------------------

describe('the reason that is kept', () => {
  const WORDS = 'The third is a toy, the fifth is dull, and it stops too suddenly.'

  it('is what is said beside a number, and all that was said for the others', async () => {
    const said = await say(host, { of, said: WORDS, reject: ['3: sounds like a toy', '#5.'] })
    expect(await reasonsIn(host)).toEqual({
      [keys]: 'sounds like a toy',
      'slowed-tape-piano': WORDS,
    })
    expect(said).toContain(
      `${called} is not offered again, nor the 12 recordings it plays ("sounds like a toy").`,
    )
    // A part of what was said is about the other one, which has no words of its own.
    expect(said.split('\n').at(-1)).toBe(
      'The reason that is kept is all of "said". Where only a part of it is about this, send that alone: {"of":"trial-of-keys@1","said":"…","reject":["#5."]}.',
    )
  })

  it('is what is said beside a number, whatever else goes with it', async () => {
    await say(host, { of, said: WORDS, reject: ['3: sounds like a toy'], whole: 'folder' })
    expect(await keptIn(host)).toMatchObject([{ what: 'folder', why: 'sounds like a toy' }])
  })

  it('is not read from what stands after a name, which is a preset', async () => {
    await say(host, { said: WORDS, reject: ['felt-piano: Bare'] })
    expect(await reasonsIn(host)).toEqual({ Bare: WORDS })
    const [wrong] = await wrongIn(host, { reject: ['3: sounds like a toy'] })
    expect(wrong).toMatch(/^"3" is a number, and without "of" nobody knows of which trial\./)
  })

  it.each<readonly [what: string, more: Said]>([
    ['what they liked', { liked: ['2'] }],
    ['anything else', { more: { wrong: ['it stops too suddenly'] } }],
  ])('is said to be all of it where the call says %s as well', async (_, more) => {
    const said = await say(host, { of, said: WORDS, reject: ['5'], ...more })
    const [, line] = said.split('\n')
    expect(line).toBe(
      'The reason that is kept is all of "said". Where only a part of it is about this, send that alone: {"of":"trial-of-keys@1","said":"…","reject":["5"]}.',
    )
    const [call] = callsIn(line)
    await say(host, { ...sent(call), said: 'it is dull' })
    expect(await reasonsIn(host)).toEqual({ 'slowed-tape-piano': 'it is dull' })
  })

  it('is made narrower for several numbers in one call, and for several names one by one', async () => {
    const numbers = await say(host, { of, said: WORDS, reject: ['#3', '5.'] })
    expect(numbers.split('\n').at(-1)).toBe(
      'The reason that is kept for each is all of "said". To keep for each what is about it alone, send them again with that: {"of":"trial-of-keys@1","reject":["3: …","5: …"]}.',
    )
    const [call] = callsIn(numbers)
    await say(host, sent({ ...call, reject: ['3: a toy', '5: dull'] }))
    expect(await reasonsIn(host)).toEqual({ [keys]: 'a toy', 'slowed-tape-piano': 'dull' })

    const oneByOne =
      'The reason that is kept for each is all of "said". To keep for each what is about it alone, send them again one by one with that: '
    const names = await say(host, { said: WORDS, reject: ['Kick 1', 'felt-piano: Bare'] })
    expect(names.split('\n').at(-1)).toBe(`${oneByOne}{"said":"…","reject":["Kick 1"]}.`)
    // Beside a name no words can stand, so with one among the numbers they are sent like that too.
    // What is called by a number that the trial has not is a name.
    const added = libraryOf({ [SAMPLES]: [listed('808.wav', { number: 8 })] })
    for (const [its, name] of [
      [host, 'Kick 1'],
      [hostOf({ library: added }), '808'],
    ] as const) {
      const both = await say(its, { of, said: WORDS, reject: ['5', name] })
      expect(both.split('\n').at(-1)).toBe(
        `${oneByOne}{"of":"trial-of-keys@1","said":"…","reject":["5"]}.`,
      )
    }
  })

  it('is made narrower with all that goes with it, and with what of it is offered', async () => {
    const said = await say(host, {
      ...{ of, said: WORDS, liked: ['2'] },
      ...{ reject: ['3'], whole: 'folder', allow: [madeId(203)] },
    })
    const [call] = callsIn(said)
    expect(call).toEqual({
      ...{ of: 'trial-of-keys@1', said: '…', reject: ['3'], whole: 'folder' },
      allow: [madeId(203)],
    })
    await say(host, sent(call))
    expect(await keptIn(host)).toMatchObject([
      { what: 'folder', why: '…', except: [{ id: madeId(203) }] },
    ])
  })

  it.each<readonly [what: string, said: Said]>([
    ['nothing else is said', { said: WORDS, reject: ['5'] }],
    ['nothing was said', { reject: ['3', '5'], liked: ['2'] }],
    ['each has its own', { said: WORDS, reject: ['3: a toy', '5: dull'], liked: ['2'] }],
    ['one thing is named twice', { said: WORDS, reject: ['5', 'slowed-tape-piano'] }],
  ])('has nothing more said of it where %s', async (_, said) => {
    expect(await say(host, { of, ...said })).not.toContain('The reason that is kept')
  })
})

// --- Said once more ------------------------------------------------------------------------------------------

describe('what is rejected once more', () => {
  const DULL = 'slowed-tape-piano is not offered again'
  const TRIAL = 'trial-of-keys@1'
  const once = (its: Said): Promise<string> => say(host, { reject: ['slowed-tape-piano'], ...its })
  const another = (): KeptWork => ({ ...of, name: 'trial-of-keys@2' })

  it('says what it takes the place of: what was said before, and what it was heard in', async () => {
    await once({ of, reject: ['5: sounds like a cheap toy'] })
    const again = await once({ said: 'never that one again' })
    expect(again).toContain(
      `${DULL} ("never that one again"). It was rejected already ("sounds like a cheap toy", of ${TRIAL}), and this takes the place of that.`,
    )
    expect(await keptIn(host)).toMatchObject([{ why: 'never that one again' }])
    expect((await keptIn(host))[0].of).toBeUndefined()
    // The next one takes the place of this, which was heard nowhere, and of one with no reason.
    expect(await once({ said: 'dull' })).toContain(
      '. It was rejected already ("never that one again"), and this takes the place of that.',
    )
    host = hostOf({ library })
    await once({ of })
    expect(await once({ said: 'dull' })).toContain(
      `. It was rejected already (no reason was given, of ${TRIAL}), and this takes the place of that.`,
    )
  })

  it('takes the place of the same words where they were said of something else', async () => {
    await once({ of, said: 'dull' })
    expect(await once({ of: another(), said: 'dull' })).toContain(
      `. It was rejected already ("dull", of ${TRIAL}), and this takes the place of that.`,
    )
  })

  it.each<readonly [how: string, again: () => Said]>([
    ['with no reason and of nothing they heard', () => ({})],
    ['with no reason of something else', () => ({ of: another() })],
    ['just as it was', () => ({ of, said: 'dull', when: '2031-05-01T00:00:00.000Z' })],
  ])('stays as it was said where it is said %s', async (_, again) => {
    await once({ of, said: 'dull' })
    expect(await once(again())).toContain(
      `${DULL} ("dull"). That was said already, of ${TRIAL}, and stays.`,
    )
    expect(await keptIn(host)).toMatchObject([{ why: 'dull', of: TRIAL }])
  })

  it('is told so with a folder as well, before how much that leaves out', async () => {
    const drums: Said = { reject: ['Dusty Drums'], whole: 'folder' }
    await say(host, { ...drums, said: 'too muddy' })
    expect(await say(host, drums)).toBe(
      `Nothing in the folder "${SAMPLES}/Dusty Drums" is offered again ("too muddy"). That was said already, and stays. That leaves out 4 sounds now, and what comes into it later too.`,
    )
  })

  it('stays where they had said it by a label, which has no word of what they heard', async () => {
    await answerOf(labelSound, { sound: madeId(1), rejected: 'thin', person: true }, host)
    expect(await say(host, { of, reject: ['1'] })).toBe(
      `${madeId(1)} "Kick 1" is not offered again ("thin"). That was said already, and stays.`,
    )
  })

  it('has nothing said of it where only a model or something wider had turned it down', async () => {
    const kick = { reject: [madeId(1)], said: 'dull' }
    await answerOf(labelSound, { sound: madeId(1), rejected: 'thin' }, host)
    expect(await say(host, kick)).not.toContain('already')
    host = hostOf({ library: libraryOf({ [SAMPLES]: kicks('Dusty Drums', ['1', '2'], 1) }) })
    await say(host, { reject: ['Dusty Drums'], whole: 'folder', said: 'too muddy' })
    expect(await say(host, kick)).not.toContain('already')
  })
})

// --- What they said in a trial -----------------------------------------------------------------------------

describe('what they said against a sound of a trial', () => {
  const TRIAL = 'trial-of-keys@1'
  const says = (said: JsonObject, its = host): Promise<string> => answerOf(keepVerdict, said, its)
  const back = async (allow: string, its = host): Promise<string[]> =>
    (await says({ allow: [allow] }, its)).split('\n')
  const stays = (what: string, them: string, liked: JsonObject): string =>
    `What they said against ${what} stays until they like ${them} keep_verdict ${JSON.stringify(liked)} says so.`
  const THIRD = stays(`number 3 of ${TRIAL}`, 'it and', { of: TRIAL, liked: ['3'] })

  beforeEach(async () => {
    await host.works.keep(of, [soundOf(1)])
  })

  it('stays where that is offered again, and is told with the call that takes its place', async () => {
    await says({ of: TRIAL, said: 'not the third', wrong: ['3: a toy'], reject: ['3'] })
    expect(await back(keys)).toEqual([`${called} is offered again.`, THIRD])
    // It is so too where nothing keeps it out any more.
    const offered = `${called} is not rejected, so nothing was changed.`
    expect(await back(keys)).toEqual([offered, THIRD])
    const [, call] = /keep_verdict (\{.*\}) says so/.exec(THIRD) ?? []
    await says(JSON.parse(call) as JsonObject)
    expect(await back(keys)).toEqual([offered])
  })

  it.each<readonly [what: string, said: JsonObject]>([
    ['the words are of all of it', { said: 'the third is a toy', reject: ['3'] }],
    ['they are of another sound', { wrong: ['2: a toy'], reject: ['3'] }],
  ])('is told of nowhere where %s', async (_, said) => {
    await says({ of: TRIAL, ...said })
    expect(await back(keys)).toEqual([`${called} is offered again.`])
  })

  it('is told of nowhere where the same call says that they like it', async () => {
    await says({ of: TRIAL, wrong: ['3'], reject: ['3'] })
    const text = await says({ of: TRIAL, liked: ['3'], allow: ['3'] })
    expect(text).toContain(`${called} is offered again.`)
    expect(text).not.toContain('What they said against')
  })

  it('is told where the same call says once more that they do not', async () => {
    await says({ of: TRIAL, wrong: ['3'], reject: ['3'] })
    const text = await says({ of: TRIAL, wrong: ['3: still a toy'], allow: ['3'] })
    expect(text.split('\n').slice(-2)).toEqual([`${called} is offered again.`, THIRD])
  })

  it('is told of all of one trial that a folder offers again, whatever other folder they are in', async () => {
    const both = kicks('Kicks', ['1', '2'], 1)
    const its = hostOf({ library: libraryOf({ [SAMPLES]: both, '/home/me/More': both }) })
    const sounds = [[madeId(1), 'Kick 1'] as const, ['felt-piano', 'Felt Piano'] as const]
    await its.works.keep(trialOf([...sounds, [madeId(2), 'Kick 2']]), [soundOf(1)])
    await says({ of: TRIAL, wrong: ['1', '2', '3'] }, its)
    const folder = `${SAMPLES}/Kicks`
    await say(its, { reject: [folder] })
    expect((await back(folder, its)).at(-1)).toBe(
      stays(`numbers 1 and 3 of ${TRIAL}`, 'them and', { of: TRIAL, liked: ['1', '3'] }),
    )
  })

  it('is told of all that is offered again with a folder, in up to three trials', async () => {
    const ids = [madeId(1), madeId(2), madeId(3), 'felt-piano']
    const sounds = ids.map((id, index) => ({ number: index + 1, id, name: `Sound ${id}` }))
    for (const as of ['bass', 'pad', 'lead', 'chords', 'percussion'] as const) {
      await host.works.keep({ ...of, title: as, document: { title: as, as, sounds } }, [soundOf(1)])
      await says({ of: `${as}@1`, wrong: ['1', '3', '4'] })
    }
    await say(host, { reject: ['Dusty Drums'], whole: 'folder' })
    const [, line] = await back('Dusty Drums')
    const numbers = ['percussion', 'chords', 'lead'].map((as) => `numbers 1 and 3 of ${as}@1`)
    expect(line).toBe(
      stays(`${numbers.join(', ')} and 2 more`, 'them and a call such as', {
        of: 'percussion@1',
        liked: ['1', '3'],
      }),
    )
  })

  it('is told of a file by what was in it, wherever that lies by now', async () => {
    const path = '/home/me/Downloads/thump.wav'
    const sounds = [{ number: 1, id: path, content: madeId(1), name: 'thump' }]
    const document = { title: 'Thumps', as: 'percussion', sounds }
    await host.works.keep({ ...of, title: 'Thumps', document }, [soundOf(1)])
    await says({ of: 'thumps@1', wrong: ['1'], reject: ['1'] })
    const [, line] = await back('Kick 1')
    expect(line).toBe(stays('number 1 of thumps@1', 'it and', { of: 'thumps@1', liked: ['1'] }))
  })

  it('is told with no call where that trial is not here any more', async () => {
    await says({ of: TRIAL, wrong: ['3'], reject: ['3'] })
    const { records } = host
    const its = hostOf({ library, records })
    expect(await back(keys, its)).toEqual([
      `${called} is offered again.`,
      `What they said against number 3 of ${TRIAL} stays.`,
    ])
    // Another one has its name by now, or nobody can open it.
    await its.works.keep({ ...of, document: { ...of.document, as: 'lead' } }, [soundOf(1)])
    const open = (): Promise<never> => Promise.reject(new Error('The folder is closed.'))
    for (const works of [its.works, { ...host.works, open }]) {
      expect((await back(keys, { ...its, works })).at(-1)).toBe(
        `What they said against number 3 of ${TRIAL} stays.`,
      )
    }
  })
})

// --- What one call cannot say -----------------------------------------------------------------------------

describe('all that goes with several sounds', () => {
  const said = 'Two and four are nice. Three and five never again, nor that pack.'

  it('is asked for in two calls where one of them lies in no folder', async () => {
    const more: JsonObject = { chosen: '2' }
    const [why, calls] = await wrongIn(host, {
      ...{ of, said, liked: ['2', '4'], more },
      ...{ reject: ['3', '5'], whole: 'folder' },
    })
    expect(why).toBe('slowed-tape-piano comes with Live Mix and lies in no folder.')
    const [first, second] = [
      {
        of: 'trial-of-keys@1',
        said,
        chosen: '2',
        liked: ['2', '4'],
        reject: ['3'],
        whole: 'folder',
      },
      { of: 'trial-of-keys@1', said, reject: ['5'] },
    ].map((each) => JSON.stringify(each))
    expect(calls).toBe(`Send it as two calls: ${first} and ${second}.`)
    expect(await keptIn(host)).toEqual([])

    // Sent as they stand, they come to what was meant, and what they liked is still offered.
    for (const call of callsIn(calls)) await say(host, sent(call))
    expect(await keptIn(host)).toMatchObject([
      { what: 'folder', id: 'Bright Keys' },
      { what: 'preset', preset: 'slowed-tape-piano' },
    ])
  })

  it('is asked for in two calls where one of them is of no series, with what is allowed', async () => {
    const wrong = await wrongIn(host, {
      ...{ reject: ['Kick 1', 'Kick Round'], whole: 'series', allow: ['Kick 3'] },
    })
    expect(wrong).toEqual([
      `${madeId(4)} "Kick Round" has no number in its name, so it is of no series.`,
      'Send it as two calls: {"reject":["Kick 1"],"whole":"series","allow":["Kick 3"]} and {"reject":["Kick Round"]}.',
    ])
  })

  it('is refused by itself where none of them has it', async () => {
    const none =
      'comes with Live Mix and lies in no folder. Leave "whole" out to reject it alone. "whole":"instrument" rejects felt-piano with all its presets.'
    expect(await wrongIn(host, { of, reject: ['4', '5'], whole: 'folder' })).toEqual([
      `felt-piano with the preset "Bare" ${none}`,
      `slowed-tape-piano ${none}`,
    ])
  })

  it.each<readonly [asked: Said, wrong: string, kept: JsonObject]>([
    [
      { liked: ['4'], reject: ['2'], whole: 'instrument' },
      '4 is in "liked", and it goes with felt-piano, which would be rejected. "allow":["4"] in the same call keeps it.',
      { what: 'instrument', id: 'felt-piano', except: [{ what: 'preset', preset: 'Bare' }] },
    ],
    [
      { liked: ['1: warm'], reject: ['Kick 2'], whole: 'folder' },
      '1 is in "liked", and it goes with the folder "Dusty Drums", which would be rejected. "allow":["1"] in the same call keeps it.',
      { what: 'folder', id: 'Dusty Drums', except: [{ what: 'sound', id: madeId(1) }] },
    ],
    // By what it is called, and by its id.
    [
      { liked: ['Dusty Drums/Kick 1'], reject: ['Kick 2'], whole: 'series' },
      '"Dusty Drums/Kick 1" is in "liked", and it goes with the series "Kick #", which would be rejected. "allow":["Dusty Drums/Kick 1"] in the same call keeps it.',
      { what: 'series', series: 'Kick #', except: [{ what: 'sound', id: madeId(1) }] },
    ],
    [
      { liked: [madeId(3)], reject: [`${SAMPLES}/Dusty Drums`] },
      `"${madeId(3)}" is in "liked", and it goes with the folder "Dusty Drums", which would be rejected. "allow":["${madeId(3)}"] in the same call keeps it.`,
      { what: 'folder', id: 'Dusty Drums', except: [{ what: 'sound', id: madeId(3) }] },
    ],
  ])('is refused where that takes in what they liked: %j', async (asked, wrong, kept) => {
    expect(await wrongIn(host, { of, ...asked })).toEqual([wrong])
    expect(await keptIn(host)).toEqual([])
    const [, allow] = /("allow":\[.*?\])/.exec(wrong) ?? []
    await say(host, { of, ...asked, ...(JSON.parse(`{${allow}}`) as Said) })
    expect(await keptIn(host)).toMatchObject([kept])
  })

  it('is refused with the name of what they liked where a sound is called by a number', async () => {
    const own = [...kicks('Loud', ['1'], 1), listed('Loud/77.wav', { number: 9 })]
    host = hostOf({ library: libraryOf({ [SAMPLES]: own }) })
    expect(await wrongIn(host, { of, liked: ['77'], reject: [`${SAMPLES}/Loud`] })).toEqual([
      '"77" is in "liked", and it goes with the folder "Loud", which would be rejected. "allow":["77"] in the same call keeps it.',
    ])
  })

  it('leaves alone what they liked that does not go with it', async () => {
    await say(host, { of, liked: ['1', 'the way it ends'], reject: ['3'], whole: 'folder' })
    expect(await keptIn(host)).toMatchObject([{ what: 'folder', id: 'Bright Keys' }])
    // One and the same number in both is told by the tool, which knows its own fields.
    await say(host, { of, liked: ['2'], reject: ['2'] })
    expect(await keptIn(host)).toHaveLength(2)
    // What was left out before does not go with it either.
    await say(host, { of, liked: ['3'], reject: ['1'] })
    expect(await keptIn(host)).toHaveLength(3)
  })

  it('takes a word for a kind of sound for no name of one', async () => {
    const own = [...kicks('Loud', ['1'], 1), listed('Loud/Kick.wav', { number: 9 })]
    host = hostOf({ library: libraryOf({ [SAMPLES]: own }) })
    await say(host, { liked: ['kick'], reject: [`${SAMPLES}/Loud`], said: 'the kick was fine' })
    expect(await keptIn(host)).toMatchObject([{ what: 'folder', id: 'Loud' }])
    expect(await keptIn(host)).not.toMatchObject([{ except: expect.anything() as unknown }])
  })
})

// --- What a list of folders says ------------------------------------------------------------------------------

describe('a list of folders', () => {
  const folders = (args: JsonObject = {}): Promise<string> => answerOf(soundFoldersTool, args, host)
  const lineOf = (text: string, start: string): string =>
    text.split('\n').find((line) => line.startsWith(start)) ?? ''

  it('marks a folder that was rejected with the reason, and counts what was rejected in the others', async () => {
    expect(await folders()).not.toContain('rejected')
    await say(host, { reject: ['Bright Keys'], whole: 'folder', said: 'horrible, all of it' })
    await say(host, { reject: ['Kick 1', 'Kick 3'], said: 'boomy' })
    const text = await folders()
    expect(lineOf(text, '- Bright Keys: ')).toMatch(
      /12 sounds, 1 instrument: keys 12\. It was rejected \("horrible, all of it"\)\.$/,
    )
    expect(lineOf(text, '- Dusty Drums: ')).toMatch(
      /4 sounds: kick 4\. 2 of these were rejected\.$/,
    )
    // The instrument is made of the twelve, and is no sound more.
    expect(lineOf(text, `"${SAMPLES}" has`)).toMatch(
      /16 sounds, 1 instrument: .* 14 of these were rejected\./,
    )
  })

  it('counts as many of a folder as an instrument in it takes along', async () => {
    const all = [
      ...pianoNotes('Old Piano', 'Piano', 100),
      listed('Old Piano/Parlour.wav', { number: 9 }),
      listed('Hits/Boom.wav', { number: 10 }),
    ]
    library = libraryOf({ [SAMPLES]: all })
    host = hostOf({ library })
    await say(host, { reject: [await instrumentIn(library, 'Piano')], said: 'tinny' })
    const text = await folders()
    expect(lineOf(text, `"${SAMPLES}" has`)).toMatch(
      /14 sounds, 1 instrument: .* 12 of these were rejected\./,
    )
    expect(lineOf(text, '- Old Piano: ')).toMatch(
      /13 sounds, 1 instrument: .* 12 of these were rejected\.$/,
    )
  })

  it('marks it with the wider one that was rejected, and with what of it is offered', async () => {
    const all = [...kicks('Drums/Old', ['1', '2'], 1), ...kicks('Drums/New', ['3', '4'], 3)]
    host = hostOf({ library: libraryOf({ [SAMPLES]: all }) })
    const said = {
      reject: ['Drums'],
      whole: 'folder',
      said: 'none of it',
      allow: ['Kick 3'],
    } as const
    await say(host, said)
    const text = await folders()
    expect(lineOf(text, '- Drums/Old: ')).toMatch(
      /2 sounds: kick 2\. It was rejected with the folder "Drums" \("none of it"\), but for .*"Kick 3"\.$/,
    )
    await say(host, { ...said, reject: [SAMPLES] })
    expect(lineOf(await folders(), `"${SAMPLES}" has`)).toBe(
      `"${SAMPLES}" has 4 sounds: kick 4. It was rejected ("none of it"), but for ${madeId(3)} "Kick 3".`,
    )
  })

  it('leaves out what was rejected, and gives something else for an example', async () => {
    const example = 'A part plays one with {"sound":'
    expect(await folders({ in: 'Bright Keys' })).toContain(`${example}"Bright Keys C2"}`)
    await say(host, { reject: [keys], said: 'like a toy' })
    const all = await folders({ in: SAMPLES })
    expect(all).not.toContain(`- ${keys}`)
    expect(all).toContain(`1 was left out, because it was rejected: ${called} ("like a toy").`)
    expect(all).toContain(`${example}"${madeId(1)}"}`)

    // Where nothing else is there, there is no example.
    const none = await folders({ in: 'Bright Keys' })
    expect(none.split('\n\n')).toEqual([
      expect.stringContaining('has 12 sounds, 1 instrument'),
      expect.stringMatching(/^1 was left out, because it was rejected/),
      expect.stringMatching(/^Rejected, by name\. .*\n- keys \(12\): .*\n- instrument \(1\): /),
    ])
  })

  /** What an answer says of what was left out: how it is all offered again, and the names. */
  const outIn = (text: string) => {
    const [out, named, ...others] = text
      .split('\n\n')
      .filter((each) => / left out|^Rejected/.test(each))
    expect(others).toEqual([])
    return { out, named: named?.split('\n') }
  }
  const oneBack = (name: string): string =>
    `Rejected, by name. keep_verdict {"allow":["${name}"]} offers one of them alone:`

  it('names what is out where one place is asked for, with the call for one of them', async () => {
    await say(host, { reject: ['Bright Keys'], whole: 'folder', said: 'horrible' })
    const notes = ['C2', 'C3', 'C4', 'C5', 'E2', 'E3', 'E4', 'E5', 'G#2', 'G#3', 'G#4']
    expect(outIn(await folders({ in: 'Bright Keys' }))).toEqual({
      out: `12 were left out, because they were rejected: the folder "Bright Keys" ("horrible"). keep_verdict {"allow":["${SAMPLES}/Bright Keys"]} offers them again.`,
      named: [
        oneBack('Bright Keys C2'),
        `- keys (12): ${notes.map((note) => `"Bright Keys ${note}"`).join(', ')} and "Bright Keys G#5"`,
        '- instrument (1): "Bright Keys"',
      ],
    })

    await say(host, { allow: ['Bright Keys C2'] })
    const text = await folders({ in: 'Bright Keys' })
    expect(text).toContain(`\n- ${madeId(200)} "Bright Keys C2": `)
    expect(outIn(text).named).toEqual([
      oneBack('Bright Keys C3'),
      expect.stringMatching(/^- keys \(11\): "Bright Keys C3", /),
      '- instrument (1): "Bright Keys"',
    ])
    // A search names none of them.
    const { text: found } = await searched(host, { in: 'Bright Keys', limit: 40 })
    expect(found).toContain('11 were left out')
    expect(found).not.toContain('Bright Keys C3')
  })

  it('names what comes back by that, whatever else is called so', async () => {
    // Of these two come with the package, one was made here, and two are numbers that no trial has.
    const names = ['Bells', 'choir', 'Door', '808', '01']
    const odd = names.map((name, index) => listed(`Odd/${name}.wav`, { number: 1 + index }))
    host = hostOf({
      library: libraryOf({ [SAMPLES]: [...odd, listed('Few/1.wav', { number: 9 })] }),
    })
    await host.works.keep(workOf('Door', 1, 'sound'), [soundOf(1)])
    await say(host, { reject: ['Odd'], whole: 'folder', said: 'cheap' })
    for (const [index, name] of names.entries()) {
      const { named = [] } = outIn(await folders({ in: 'Odd' }))
      expect(named.join('\n')).toContain(`: ${JSON.stringify(name)}`)
      expect(await say(host, { allow: [name] })).toMatch(
        new RegExp(`^${madeId(1 + index)} "${name}" is offered again\\.`),
      )
    }
    expect((await keptIn(host))[0].except).toHaveLength(names.length)
  })

  it('has the call by the id of one whose name is that of another that is out as well', async () => {
    const all = [
      ...kicks('Kicks', ['1', '2'], 1),
      ...kicks('Others', ['1'], 11),
      // The first of these two is written just as the id of a sound of the package.
      ...['owl', 'zebra'].map((name, at) => listed(`Animals/${name}.wav`, { number: 21 + at })),
    ]
    host = hostOf({ library: libraryOf({ [SAMPLES]: all }) })
    await say(host, { reject: ['owl'], said: 'no hoots' })
    for (const folder of ['Kicks', 'Others', 'Animals']) {
      await say(host, { reject: [folder], whole: 'folder', said: 'cheap' })
    }
    for (const [folder, id, name] of [
      ['Kicks', madeId(1), 'Kick 1'],
      ['Animals', madeId(21), 'owl'],
    ]) {
      expect(outIn(await folders({ in: folder })).named?.[0]).toBe(oneBack(id))
      expect(await say(host, { allow: [id] })).toBe(
        `${id} "${name}" is offered again. The rest of the folder "${folder}" stays out (1 sound).`,
      )
    }
    // By now that is the name of one alone, and nothing was taken back of the one of the package.
    expect(outIn(await folders({ in: 'Others' })).named?.[0]).toBe(oneBack('Kick 1'))
    expect((await rejectedIn(host)).by({ id: 'owl' })?.why).toBe('no hoots')
  })

  it('has no call by a number that a sound in a trial can have, which goes by its id', async () => {
    const few = ['1', '2'].map((name, index) => listed(`Few/${name}.wav`, { number: 1 + index }))
    host = hostOf({ library: libraryOf({ [SAMPLES]: few }) })
    await say(host, { reject: ['Few'], whole: 'folder', said: 'cheap' })
    const [heading] = outIn(await folders({ in: 'Few' })).named ?? []
    expect(heading).toBe(oneBack(madeId(1)))
    const [wrong] = await wrongIn(host, { allow: ['1'] })
    expect(wrong).toMatch(/^"1" is a number, and without "of" nobody knows of which trial\./)
    const [id] = /lib:\w+/.exec(wrong) ?? []
    expect(await say(host, { allow: [id ?? ''] })).toMatch(`${madeId(1)} "1" is offered again.`)
  })

  it('names those of a series beside what is left of the folder', async () => {
    await say(host, { reject: ['Kick 1'], whole: 'series', said: 'boomy' })
    const text = await folders({ in: 'Dusty Drums' })
    expect(text).toContain(`\n- ${madeId(4)} "Kick Round": `)
    expect(outIn(text)).toEqual({
      out: expect.stringMatching(/^3 were left out, .* the series "Kick #" \("boomy"\)/) as unknown,
      named: [oneBack('Kick 1'), '- kick (3): "Kick 1", "Kick 2" and "Kick 3"'],
    })
  })

  it('names nothing twice, where each was rejected by itself and is told with its reason', async () => {
    await say(host, { reject: ['Kick 1', 'Kick 2', 'Kick 3'], said: 'boomy' })
    const { out, named } = outIn(await folders({ in: 'Dusty Drums' }))
    for (const number of [1, 2, 3]) expect(out).toContain(`"Kick ${number}" ("boomy")`)
    expect(named).toBeUndefined()
    // Of four one is only counted there.
    await say(host, { reject: ['Kick Round'], said: 'dull' })
    expect(outIn(await folders({ in: 'Dusty Drums' }))).toEqual({
      out: expect.stringMatching(/ and 1 more\. /) as unknown,
      named: [oneBack('Kick 1'), '- kick (4): "Kick 1", "Kick 2", "Kick 3" and "Kick Round"'],
    })
  })

  it('names the recordings of an instrument that lie in the place, and not that', async () => {
    const all = [
      ...pianoNotes('Old Piano', 'Piano', 100, ['C2', 'E2', 'G#2', 'C3']),
      ...pianoNotes('Old Piano/More', 'Piano', 104, ['E3']),
    ]
    library = libraryOf({ [SAMPLES]: [...all, kitWith('Kits/Keys.sfz', all)] })
    host = hostOf({ library })
    await say(host, { reject: ['Keys'], said: 'tinny' })
    // It is one alone, and the reason tells of the instrument.
    expect(outIn(await folders({ in: 'Old Piano/More' }))).toEqual({
      out: expect.stringContaining('1 was left out') as unknown,
      named: [oneBack('Piano E3'), '- piano (1): "Piano E3"'],
    })
  })

  it('names some of many', async () => {
    const some = (folder: string, count: number, from: number) =>
      kicks(
        folder,
        Array.from({ length: count }, (_, i) => String(from + i)),
        from,
      )
    host = hostOf({
      library: libraryOf({ [SAMPLES]: [...some('Old', 40, 1), ...some('New', 40, 100)] }),
    })
    await say(host, { reject: ['Old'], whole: 'folder', said: 'old' })
    const { named = [] } = outIn(await folders({ in: SAMPLES }))
    expect(named[1]).toMatch(/^- kick \(40\): "Kick 1", "Kick 2", .*, "Kick 12" and 28 more$/)
  })

  it('names fewer of each kind where that would be long', async () => {
    const long = ['Kick', 'Snare', 'Clap', 'Tom', 'Rim'].flatMap((kind, at) =>
      Array.from({ length: 12 }, (_, index) =>
        listed(`Old/${kind} ${index + 1} ${'of an old machine '.repeat(6)}end.wav`, {
          ...{ number: 20 * at + index + 1, seconds: 0.4 },
        }),
      ),
    )
    host = hostOf({ library: libraryOf({ [SAMPLES]: long }) })
    await say(host, { reject: ['Old'], whole: 'folder', said: 'old' })
    const { named = [] } = outIn(await folders({ in: 'Old' }))
    const [, ...lines] = named.map((line) => line.replace(/"[^"]+"/g, '"…"'))
    expect(lines.sort()).toEqual(
      ['clap', 'kick', 'rim', 'snare', 'tom'].map(
        (kind) => `- ${kind} (12): ${'"…", '.repeat(5)}"…" and 6 more`,
      ),
    )
  })

  it('has the call for one that they turned down, and none for what a model did', async () => {
    const byModel = async (...numbers: readonly number[]): Promise<void> => {
      for (const number of numbers) {
        await answerOf(labelSound, { sound: madeId(number), rejected: 'it hums' }, host)
      }
    }
    const all = '- kick (4): "Kick 1", "Kick 2", "Kick 3" and "Kick Round"'
    await byModel(1)
    await say(host, { reject: ['Kick 2', 'Kick 3', 'Kick Round'], said: 'boomy' })
    expect(outIn(await folders({ in: 'Dusty Drums' })).named).toEqual([oneBack('Kick 2'), all])
    const drums = kicks('Dusty Drums', ['1', '2', '3', 'Round'], 1)
    host = hostOf({ library: libraryOf({ [SAMPLES]: drums }) })
    await byModel(1, 2, 3, 4)
    expect(outIn(await folders({ in: 'Dusty Drums' })).named).toEqual(['Rejected, by name:', all])
  })

  it('tells of a sound only from the folders it is still offered from', async () => {
    const drums = (folder: string, count: number, from: number) =>
      kicks(
        `Drums/${folder}`,
        Array.from({ length: count }, (_, index) => String(from + index)),
        from,
      )
    // The three in the old folder are copies of the first ones in the new one.
    const all = [...drums('New', 8, 1), ...drums('Newer', 6, 9), ...drums('Old', 3, 1)]
    host = hostOf({ library: libraryOf({ [SAMPLES]: all }) })
    expect(await folders({ in: 'Drums' })).toContain('Its folders: New 8, Newer 6, Old 3.')
    await say(host, { reject: ['Drums/Old'], whole: 'folder', said: 'all of it is old' })
    const old = await folders({ in: 'Drums/Old' })
    expect(old).not.toContain(`${madeId(1)} "Kick 1"`)
    expect(old).toContain('3 were left out, because they were rejected')
    // From another folder each of them is offered, and its name brings back nothing.
    expect(outIn(old).named).toEqual([
      'Rejected, by name:',
      '- kick (3): "Kick 1", "Kick 2" and "Kick 3"',
    ])
    const wider = await folders({ in: 'Drums' })
    expect(wider).toContain('"Kick 1"')
    expect(wider).toContain('Its folders: New 8, Newer 6.')
  })
})

// --- All there is ------------------------------------------------------------------------------------------------

describe('the list of all that is rejected', () => {
  const on = (day: number): string => `2031-04-${String(day).padStart(2, '0')}T06:07:08.000Z`

  it('has each as it is allowed again, with the whole reason, where it was heard and when', async () => {
    const reason = `${'It sounds like a toy, and '.repeat(8)}it clacks.`
    await say(host, { reject: ['tape: Hot glue'], when: on(1) })
    await say(host, { of, reject: ['5'], said: `  ${reason}\n`, when: on(2) })
    await say(host, { of, reject: ['3'], said: 'horrible', when: on(3) })
    await say(host, { reject: ['Kick 1'], whole: 'series', said: 'boomy', when: on(4) })
    await say(host, {
      ...{ reject: ['Bright Keys'], whole: 'folder', said: 'the whole pack', when: on(5) },
      allow: [madeId(203), madeId(205)],
    })
    const [heading, ...lines] = await rejectedList(host)
    expect(heading).toBe('What they never want to hear again, the newest first:')
    const but = `, but for "${madeId(203)}" ("Bright Keys C3") and "${madeId(205)}" ("Bright Keys G#3")`
    expect(lines).toEqual([
      `- "${SAMPLES}/Bright Keys" with all that lies in it: "the whole pack", on 2031-04-05${but}`,
      `- "${SAMPLES}/Dusty Drums/Kick #", which is a series: "boomy", on 2031-04-04`,
      // It would keep those two out as well.
      `- "${keys}" ("Bright Keys") with all that it plays: "horrible", heard in trial-of-keys@1, on 2031-04-03${but}`,
      `- "slowed-tape-piano": ${JSON.stringify(reason)}, heard in trial-of-keys@1, on 2031-04-02`,
      '- "tape: Hot glue": no reason was given, on 2031-04-01',
    ])
    // Each goes as it stands there.
    for (const line of [...lines].reverse()) {
      const [, handle] = /^- "(.*?)"/.exec(line) ?? []
      await say(host, { allow: [handle] })
    }
    expect(await rejectedList(host)).toEqual([])
  })

  it('has an instrument that was made here without what it plays, which is offered as before', async () => {
    const sounds = kicks('Attic', ['1', '2', '3', '4', '5'], 1)
    const { instrument, ...its } = kitWith('Kits/attic box@1.sfz', sounds, 60)
    const own = { ...instrument, own: { version: 1 } }
    host = hostOf({ library: libraryOf({ [SAMPLES]: [...sounds, { ...its, instrument: own }] }) })
    await say(host, { reject: [own.id], said: 'a toy', when: on(1) })
    const [, ...lines] = await rejectedList(host)
    expect(lines).toEqual([`- "${own.id}" ("attic box@1"): "a toy", on 2031-04-01`])
    expect((await searched(host, { text: 'kick' })).own).toContain(madeId(1))
  })

  it('has a dozen in full, the newest of them, and counts the others', async () => {
    // They are not said in the order of their days.
    for (const day of [14, 1, 13, 2, 12, 3, 11, 4, 10, 5, 9, 6, 8, 7]) {
      await say(host, { reject: [day > 12 ? madeId(day - 12) : madeId(199 + day)], when: on(day) })
    }
    const [, ...lines] = await rejectedList(host)
    expect(lines).toHaveLength(13)
    expect(lines[0]).toContain('on 2031-04-14')
    expect(lines[11]).toContain('on 2031-04-03')
    expect(lines[12]).toBe('- and 2 more, from before that')
  })

  it('is told by keep_verdict where that is sent nothing', async () => {
    const all = async (): Promise<string> => (await callTool(keepVerdict, {}, host)).text
    const nothing = await all()
    await say(host, { reject: ['tape: Hot glue'], said: 'too hot', when: on(1) })
    expect(await all()).toBe(
      'What they never want to hear again, the newest first:\n- "tape: Hot glue": "too hot", on 2031-04-01',
    )
    await say(host, { allow: ['tape: Hot glue'] })
    expect(await all()).toBe(nothing)
  })

  it('is empty where nothing was, and where a host keeps nothing', async () => {
    expect(await rejectedList(host)).toEqual([])
    expect(await rejectedList({ records: undefined, library })).toEqual([])
    expect(await rejectedList({ records: memoryRecords(), library: undefined })).toEqual([])
  })
})
