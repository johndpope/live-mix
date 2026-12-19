// What plays something that was turned down says so, whatever it is called. An
// instrument whose recordings are all out is out with them: a search leaves it
// out and counts it, and whoever plays it is told as of any other sound. Where
// only some of it is out it is offered, and says how much. The same goes for
// what comes with the package and has an instrument in it.

import { rejectedIn } from '../tools/rejections-kept'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { madeId } from '../../library/__tests__/made-sounds'
import { type LibraryInstrument } from '../../library/types'
import { describeSoundsTool } from '../tools/describe-sounds'
import { type ToolHost } from '../tools/host'
import { keepVerdict } from '../tools/keep-verdict'
import { labelSound } from '../tools/label-sound'
import { type ToolLibrary } from '../tools/library'
import { makeSound } from '../tools/make-sound'
import { soundFoldersTool } from '../tools/sound-folders'
import { callTool } from '../tools/tool'
import {
  answerOf,
  beep,
  instrumentIn,
  kitWith,
  liftIn,
  NOTES,
  pianoNotes,
  pieceOf,
  type Said,
  say,
  searched,
  toldOfPiece,
  tried,
  wrongIn,
} from './rejections-support'
import { readAssetsFromSource } from './support'
import { type Filed, filed, type FiledInstrument, hostOf, libraryOf, listed } from './tools-support'
import { soundOf, workOf } from './works-cases'

vi.setConfig({ testTimeout: 60_000 })
beforeAll(readAssetsFromSource)

const SAMPLES = '/home/me/Samples'
const [KICK, SNARE, HAT, CLAP, TOM] = ['Kick', 'Snare', 'Hat', 'Clap', 'Tom'].map((name, index) =>
  filed(`Drums/${name} One.wav`, beep(36 + 5 * index)),
)
/** One that they turn down, one of nothing but its recordings, and one that has others as well, and one of those on two keys. */
const OLD = kitWith('Kits/Old Kit.sfz', [KICK, SNARE, HAT])
const BELLS = kitWith('Kits/Shed Bells.sfz', [KICK, SNARE])
const MIXED = kitWith('Kits/Mixed Kit.sfz', [KICK, CLAP, TOM, TOM])
/** The same as the second, made here. */
const MADE = kitWith('own/tape drums@1.sfz', [KICK, SNARE])
const OWN = {
  ...MADE,
  instrument: { ...MADE.instrument, name: 'tape drums', own: { version: 1 } },
} satisfies FiledInstrument

const called = ({ instrument: { id, name } }: { readonly instrument: LibraryInstrument }): string =>
  `${id} "${name}"`
const [OLD_KIT, SHED_BELLS, TAPE_DRUMS] = [OLD, BELLS, OWN].map(called)
const soundIn = ({ found }: typeof KICK): string =>
  `${found.id} "${found.place.path.replace(/^.*\/|\.wav$/g, '')}"`

let library: ToolLibrary
let host: ToolHost
beforeEach(() => {
  library = libraryOf({
    [SAMPLES]: [
      ...[KICK, SNARE, HAT, CLAP, TOM, OLD, BELLS, MIXED, OWN],
      ...pianoNotes('Old Piano', 'Piano', 100),
    ],
  })
  host = hostOf({ library })
})

/** What the library has for these words, and all that the answer says. */
const instruments = (text: string) =>
  searched(host, { text, kind: 'instrument', from: 'library', limit: 20 })
const described = (sound: string): Promise<string> =>
  answerOf(describeSoundsTool, { sounds: [sound] }, host)
const inPiece = (sound: string): Promise<string> => toldOfPiece(host, pieceOf({ hit: { sound } }))
/** The sentence on what is played all the same, with the call that has it back. */
const anyway = (path: string, was: string, handle: string): string =>
  [
    'They asked never to hear this again, and it is played all the same:',
    `- ${path}: ${was}`,
    `Take another in its place. Only if they say that it may come back does keep_verdict ${JSON.stringify({ allow: [handle] })} offer it again.`,
  ].join('\n')

/** What turns down all that the bells play, and what is said of them then. */
const WAYS: readonly (readonly [how: string, no: Said, why: string])[] = [
  [
    'with another instrument',
    { reject: [OLD.instrument.id], said: 'not that kit' },
    `with ${OLD_KIT} ("not that kit")`,
  ],
  [
    'with their folder',
    { reject: [`${SAMPLES}/Drums`], said: 'boomy' },
    'with the folder "Drums" ("boomy")',
  ],
  [
    'each by itself',
    { reject: [KICK.found.id, SNARE.found.id], said: 'thin' },
    'with all that it plays ("thin")',
  ],
]

describe.each(WAYS)('an instrument whose recordings went %s', (_, no, why) => {
  beforeEach(async () => {
    await say(host, no)
  })
  const { id } = BELLS.instrument

  it('is left out of a search, and is counted by its own name', async () => {
    const { own, text } = await instruments('shed bells')
    expect(own).not.toContain(id)
    expect(text).toContain(
      `1 was left out, because it was rejected: ${SHED_BELLS} ${why}. keep_verdict {"allow":["${id}"]} offers it again.`,
    )
    await say(host, liftIn(text))
    expect((await instruments('shed bells')).own).toContain(id)
  })

  it('is told of as any other sound that was rejected', async () => {
    const was = `${SHED_BELLS} was rejected ${why}`
    expect(await inPiece(id)).toContain(anyway('parts.hit.sound', was, id))
    expect((await tried(host, [id], 'drums')).text).toContain(anyway('number 1', was, id))
    expect(await described(id)).toContain(
      `- they asked never to hear it again: it was rejected ${why}`,
    )
    expect(await described(id)).not.toContain('rejected of it')
  })

  it('is passed over by words, which say so', async () => {
    const text = await inPiece('bells from the shed')
    expect(text).toContain(
      `"bells from the shed" would be ${SHED_BELLS}, which was rejected ${why}: keep_verdict {"allow":["${id}"]} offers it again.`,
    )
    expect(text).not.toContain('They asked never to hear')
  })

  it('comes back alone where it was made here of what was there before it', async () => {
    const { id: made } = OWN.instrument
    expect((await instruments('tape drums')).text).toContain(`${TAPE_DRUMS} ${why}`)
    const said = await say(host, { allow: [made] })
    expect(said).toMatch(new RegExp(`^${made} "tape drums" is offered again\\.`))
    expect((await instruments('tape drums')).own).toContain(made)
    expect((await tried(host, [made], 'drums')).text).not.toMatch(/rejected|never to hear/)
    const rejected = await rejectedIn(host)
    expect(rejected.by({ id: KICK.found.id })).toBeDefined()
    expect(rejected.by({ id })).toBeDefined()
  })
})

describe('an instrument that plays nothing but what was turned down', () => {
  it('is counted once with its recordings, where those are left out as well', async () => {
    const piano = await instrumentIn(library, 'Piano')
    await say(host, { reject: NOTES.map((note) => `Piano ${note}`), said: 'no more of those keys' })
    const { own, text } = await searched(host, { text: 'piano', from: 'library', limit: 20 })
    expect(own).toEqual([])
    expect(text).toContain('12 were left out, because they were rejected: ')
    expect(text).not.toContain(piano)
    // What lies in the folder is counted as a search does.
    const inFolder = await answerOf(soundFoldersTool, { in: 'Old Piano' }, host)
    expect(inFolder).toContain('12 were left out, because they were rejected: ')
    expect(inFolder).not.toContain('rejected as well')
  })

  it('is counted once with the one of its recordings that has the words as well', async () => {
    const [bell, other] = ['Bell Low', 'Rattle'].map((name, index) =>
      filed(`Drums/${name}.wav`, beep(60 + 5 * index)),
    )
    const kit = kitWith('Kits/Bell Kit.sfz', [bell, other])
    host = hostOf({ library: libraryOf({ [SAMPLES]: [bell, other, kit] }) })
    await say(host, { reject: [`${SAMPLES}/Drums`], said: 'boomy' })
    const { text } = await searched(host, { text: 'bell', from: 'library', limit: 20 })
    expect(text).toContain('1 was left out, because it was rejected: the folder "Drums" ("boomy")')
  })

  it('is told with what took all of it, whatever else was said of some of it', async () => {
    await say(host, { reject: [KICK.found.id], said: 'thin' })
    await say(host, { reject: [`${SAMPLES}/Drums`], said: 'boomy' })
    expect(await inPiece(BELLS.instrument.id)).toContain(
      `${SHED_BELLS} was rejected with the folder "Drums" ("boomy")\n`,
    )
  })

  it('comes back with what it says stays out of it', async () => {
    await say(host, { reject: [KICK.found.id], said: 'thin' })
    await say(host, { reject: [SNARE.found.id], said: 'dull' })
    const { text } = await instruments('shed bells')
    expect(text).toContain(`${SHED_BELLS} with all that it plays ("thin") and ("dull"). `)
    for (const { id, name } of [BELLS.instrument, OWN.instrument]) {
      expect(await say(host, { allow: [id] })).toBe(
        `${id} "${name}" is offered again. 2 of it are still left out, because they were rejected: ${soundIn(KICK)} ("thin") and ${soundIn(SNARE)} ("dull"). keep_verdict {"allow":["${KICK.found.id}","${SNARE.found.id}"]} offers them again.`,
      )
    }
    expect(await answerOf(keepVerdict, {}, host)).toContain(
      `- "${KICK.found.id}" ("Kick One"): "thin", on 2031-04-05, but for "${BELLS.instrument.id}" ("Shed Bells") and "${OWN.instrument.id}" ("tape drums")`,
    )
  })

  it('stays out where only one of two that keep it out is lifted', async () => {
    await say(host, { reject: [OLD.instrument.id], said: 'not that kit' })
    await say(host, { reject: [`${SAMPLES}/Kits`], said: 'no kits' })
    // The kits lie in the one, and their recordings went with the other.
    const { id } = BELLS.instrument
    expect(await say(host, { allow: [id] })).toBe(
      `${SHED_BELLS} is offered again. The rest of the folder "Kits" stays out (2 sounds). The rest of ${OLD_KIT} stays out (1 sound).`,
    )
    expect((await instruments('shed bells')).own).toContain(id)
  })

  it('is told once where it is out itself', async () => {
    await say(host, { reject: [OLD.instrument.id], said: 'not that kit' })
    await say(host, { reject: [BELLS.instrument.id], said: 'nor those' })
    const text = await inPiece(BELLS.instrument.id)
    expect(text).toContain(`${SHED_BELLS} was rejected ("nor those")\n`)
    expect(text.match(/Shed Bells/g)).toHaveLength(1)
    expect(await described(BELLS.instrument.id)).toMatch(
      /it was rejected \("nor those"\), on 2031-04-05\. Only/,
    )
  })

  it('cannot be liked in the call that turns down all of it', async () => {
    const said = { liked: ['shed bells'], reject: [OLD.instrument.id], said: 'not that kit' }
    expect(await wrongIn(host, said)).toEqual([
      `"shed bells" is in "liked", and it goes with ${OLD_KIT}, which would be rejected. "allow":["shed bells"] in the same call keeps it.`,
    ])
  })

  it('is said to end where it was allowed, once all that it plays goes again', async () => {
    const { id } = OWN.instrument
    await say(host, { reject: [OLD.instrument.id], said: 'not that kit' })
    await say(host, { allow: [id] })
    const said = await say(host, { reject: [`${SAMPLES}/Drums`], said: 'boomy' })
    expect(said).toContain(
      `That ends what was allowed of it: ${TAPE_DRUMS}. To keep that one: "allow":["${id}"] in the same call.`,
    )
    expect((await instruments('tape drums')).own).not.toContain(id)
  })

  it('is told by who turned its recordings down', async () => {
    for (const { found } of [KICK, SNARE]) {
      await answerOf(labelSound, { sound: found.id, rejected: 'it hums' }, host)
    }
    const { id } = BELLS.instrument
    const call = `label_sound {"sound":"${KICK.found.id}","rejected":null}, and the same with each of the others,`
    expect((await instruments('shed bells')).text).toContain(
      `${SHED_BELLS} with all that it plays (a model said "it hums"). ${call} offers it again.`,
    )
    expect(await inPiece(id)).toContain(
      [
        'A model turned this down, and not the person, and it is played all the same:',
        `- parts.hit.sound: ${SHED_BELLS} was rejected with all that it plays (a model said "it hums")`,
        `Take another in its place. Where that is not so any more, ${call} takes it back.`,
      ].join('\n'),
    )
  })
})

describe('an instrument of which some recordings were turned down', () => {
  it('is offered, and says how many', async () => {
    const { id } = MIXED.instrument
    const line = async (): Promise<string | undefined> =>
      (await instruments('mixed kit')).text.split('\n').find((each) => each.includes(id))
    expect(await line()).toMatch(/, in "Kits"$/)
    await say(host, { reject: [OLD.instrument.id], said: 'not that kit' })
    expect(await line()).toMatch(/, in "Kits", 1 of its 3 recordings was rejected$/)
    expect(await answerOf(soundFoldersTool, { in: 'Kits' }, host)).toMatch(
      new RegExp(`^- ${id}.*1 of its 3 recordings was rejected$`, 'm'),
    )
    await say(host, { reject: [CLAP.found.id], said: 'thin' })
    expect(await line()).toMatch(/, in "Kits", 2 of its 3 recordings were rejected$/)
  })

  it('stands under what they liked with what is left of it', async () => {
    const { id } = MIXED.instrument
    const { text } = await tried(host, [id], 'drums')
    await say(host, { reject: [KICK.found.id, CLAP.found.id], said: 'thin' })
    const [of = ''] = /[\w-]+@\d+/.exec(text) ?? []
    const like = await answerOf(keepVerdict, { of, liked: ['1'], said: 'lovely' }, host)
    expect(like).toContain(`A part plays it with {"sound":"${id}"}.`)
    expect(like).not.toContain('left out')
    expect(await answerOf(keepVerdict, {}, host)).toContain(`"Mixed Kit", as drums, in ${of}`)
  })

  it('comes back without a series of its recordings that was turned down by itself', async () => {
    const piano = await instrumentIn(library, 'Piano')
    const [C2, E2] = [100, 101].map(madeId)
    await say(host, { reject: [C2], whole: 'series', said: 'it thuds' })
    await say(host, { reject: [piano], said: 'no' })
    await say(host, { allow: [piano] })
    const rejected = await rejectedIn(host)
    expect([piano, E2, C2].map((id) => rejected.by({ id })?.what)).toEqual([
      ...[undefined, undefined, 'series'],
    ])
  })

  it('is told of one that went with another instrument', async () => {
    await say(host, { reject: [OLD.instrument.id], said: 'not that kit' })
    const { id } = MIXED.instrument
    expect(await inPiece(id)).toContain(
      `- parts.hit.sound: ${id} "Mixed Kit" plays ${soundIn(KICK)} too, which was rejected with ${OLD_KIT} ("not that kit")`,
    )
    expect(await described(id)).toContain(
      `- rejected of it: ${soundIn(KICK)} with ${OLD_KIT} ("not that kit")`,
    )
  })
})

describe('an instrument that is allowed where some of its recordings are out', () => {
  const DRUMS = `${SAMPLES}/Drums`
  const { id } = OLD.instrument
  /** Which of the recordings are out by now. */
  async function out(): Promise<readonly Filed[]> {
    const rejected = await rejectedIn(host)
    return [KICK, SNARE, HAT, CLAP, TOM].filter(({ found }) => rejected.by({ id: found.id }))
  }
  const back = `${OLD_KIT} is offered again. The rest of the folder "Drums" stays out (2 sounds).`

  it.each([
    ['one of them was allowed before', [KICK.found.id]],
    ['none of them was', []],
    ['it was turned down as well', [KICK.found.id], [id]],
  ])('comes back with all that it plays where %s', async (_, first, also: string[] = []) => {
    await say(host, { reject: [DRUMS, ...also], said: 'boomy' })
    for (const sound of first) await say(host, { allow: [sound] })
    expect(await say(host, { allow: [id] })).toBe(back)
    expect(await out()).toEqual([CLAP, TOM])
    expect(await inPiece(id)).not.toMatch(/rejected|never to hear/)
    // By now there is nothing to take back.
    expect(await say(host, { allow: ['old kit'] })).toBe(
      `${OLD_KIT} is not rejected, so nothing was changed.`,
    )
  })

  it('comes back so beside what they heard, by the name of the part that plays it', async () => {
    const document = pieceOf({ hit: { sound: id } })
    const of = await host.works.keep({ ...workOf('Beat', 1), document }, [soundOf(1)])
    await say(host, { reject: [DRUMS], said: 'boomy' })
    await say(host, { allow: [KICK.found.id] })
    expect(await say(host, { of, allow: ['hit'] })).toBe(back)
  })

  it('is one of two that are meant where a sound that is gone was called so', async () => {
    const gone = filed('Loose/Old Kit.wav', beep(70))
    const there = [KICK, SNARE, HAT, OLD]
    host = hostOf({ library: libraryOf({ [SAMPLES]: [...there, gone] }) })
    await say(host, { reject: [gone.found.id, DRUMS], said: 'boomy' })
    await say(host, { allow: [KICK.found.id] })
    host = { ...host, library: libraryOf({ [SAMPLES]: there }) }
    expect(await wrongIn(host, { allow: ['Old Kit'] })).toEqual([
      `"Old Kit" is the name of 2 things that were rejected. Send the one that is meant: ${id} or ${gone.found.id}.`,
    ])
  })

  it('comes back without one of them that was turned down by itself, and says so', async () => {
    const still = `1 of it is still left out, because it was rejected: ${soundIn(SNARE)} ("dull"). keep_verdict {"allow":["${SNARE.found.id}"]} offers it again.`
    await say(host, { reject: [SNARE.found.id], said: 'dull' })
    expect(await say(host, { allow: [id] })).toBe(
      `${OLD_KIT} is not rejected, so nothing was changed. ${still}`,
    )
    await say(host, { reject: [DRUMS], said: 'boomy' })
    await say(host, { allow: [KICK.found.id] })
    expect(await say(host, { allow: [id] })).toBe(`${back} ${still}`)
    expect(await out()).toEqual([SNARE, CLAP, TOM])
  })

  it('has one that went with another instrument, which stays out', async () => {
    const { id: mixed } = MIXED.instrument
    await say(host, { reject: [id], said: 'not that kit' })
    expect(await say(host, { allow: [mixed] })).toBe(
      `${mixed} "Mixed Kit" is offered again. The rest of ${OLD_KIT} stays out (2 sounds).`,
    )
    expect(await out()).toEqual([SNARE, HAT])
    expect((await rejectedIn(host)).by({ id })).toBeDefined()
    // Turned down once more it takes that along again, and the other is offered still.
    const no = { reject: [id], said: 'not that kit' }
    const ofMixed = `That leaves out a part of what was allowed: ${mixed} "Mixed Kit".`
    expect(await say(host, no)).toContain(
      `${ofMixed} To keep that one: "allow":["${mixed}"] in the same call.`,
    )
    const both = [HAT.found.id, mixed]
    await say(host, { allow: both })
    expect(await say(host, no)).toContain(
      `That ends what was allowed of it: ${soundIn(HAT)}. ${ofMixed} To keep those: "allow":${JSON.stringify(both)} in the same call.`,
    )
    await say(host, { ...no, allow: both })
    expect(await out()).toEqual([SNARE])
  })

  it('has those that went with a series, unless nothing but a part of it is in that', async () => {
    const keys = pianoNotes('Old Piano', 'Piano', 100)
    const thuds = keys.filter((_, at) => at % 3 === 0)
    const ONE = kitWith('Kits/One Thud.sfz', [thuds[0], SNARE])
    const ALL = kitWith('Kits/All Thuds.sfz', thuds)
    library = libraryOf({ [SAMPLES]: [...keys, SNARE, ONE, ALL] })
    host = hostOf({ library })
    await say(host, { reject: ['Piano C2'], whole: 'series', said: 'it thuds' })
    const piano = await instrumentIn(library, 'Piano')
    expect(await say(host, { allow: [piano] })).toBe(
      `${piano} "Piano" is not rejected, so nothing was changed. 4 of it are still left out, because they were rejected: the series "Piano C#" ("it thuds"). keep_verdict {"allow":["${SAMPLES}/Old Piano/Piano C#"]} offers them again.`,
    )
    expect(await say(host, { allow: [ONE.instrument.id] })).toBe(
      `${called(ONE)} is offered again. The rest of the series "Piano C#" stays out (3 sounds).`,
    )
    expect(await say(host, { allow: [ALL.instrument.id] })).toBe(
      `${called(ALL)} is offered again. The rest of the series "Piano C#" stays out.`,
    )
  })
})

describe('what comes with the package and has an instrument in it', () => {
  const builtIn = (text: string) => searched(host, { text, from: 'built-in', limit: 5 })
  const CHIMES = 'fm-glass with the preset "Chime bars"'

  it('is offered where something else plays in it, and is told wherever it is', async () => {
    expect(await described('level-up')).not.toContain('rejected')
    await say(host, { reject: ['fm-glass'], whole: 'instrument', said: 'no more of that glass' })
    const why = 'with fm-glass "Glass" ("no more of that glass")'
    const { builtIn: found, text } = await builtIn('level up')
    expect(found).toContain('level-up')
    expect(text).toMatch(
      new RegExp(
        `^- level-up.*\\. It plays ${CHIMES} too, which was rejected ${escaped(why)}\\.$`,
        'm',
      ),
    )
    const said = `level-up plays ${CHIMES} too, which was rejected ${why}`
    const told = (path: string): string =>
      [
        'Something that was rejected is in what is played here:',
        `- ${path}: ${said}`,
        'Take another sound in its place.',
      ].join('\n')
    expect(await inPiece('level-up')).toContain(told('parts.hit.sound'))
    expect((await tried(host, ['level-up'], 'effect')).text).toContain(told('number 1'))
    expect(await described('level-up')).toContain(`- rejected of it: ${CHIMES} ${why}`)
  })

  it('is told by its layers where another one begins from it, and not where they are left out', async () => {
    await say(host, { reject: ['fm-glass'], whole: 'instrument', said: 'no more of that glass' })
    await say(host, { reject: ['mallets'], whole: 'instrument', said: 'no more wood' })
    const toldOf = (from: string, over: JsonObject = {}): Promise<string> =>
      answerOf(makeSound, { from, check: true, ...over }, host)
    const some = await toldOf('level-up')
    expect(some).toContain(`- layers.chord.sound: ${CHIMES} was rejected with fm-glass "Glass"`)
    expect(some.match(/no more of that glass/g)).toHaveLength(1)
    // Nothing but this plays in the other one, which goes with it.
    expect((await toldOf('ui-cancel')).match(/^- .*no more wood.*$/gm)).toEqual([
      expect.stringMatching(/^- layers\./),
      expect.stringMatching(/^- layers\./),
    ])
    const change = { layers: { chord: 'off' } }
    expect(await toldOf('level-up', { change })).not.toContain('rejected')
  })

  it('is not what a folder is that has its name', async () => {
    const ping = listed('level-up/Ping.wav', { number: 1 })
    host = hostOf({ library: libraryOf({ [SAMPLES]: [ping] }) })
    await say(host, { reject: [SAMPLES] })
    await say(host, { allow: [`${SAMPLES}/level-up`] })
    const said = await say(host, { reject: ['fm-glass'], whole: 'instrument' })
    expect(said).not.toContain('what was allowed')
  })

  it('is out where nothing else plays in it, and comes back alone', async () => {
    await say(host, { reject: ['mallets'], whole: 'instrument', said: 'no more wood' })
    const { builtIn: found, text } = await builtIn('cancel')
    expect(found).not.toContain('ui-cancel')
    expect(text).toContain('ui-cancel "Cancel" with mallets ("no more wood")')
    expect(await inPiece('ui-cancel')).toContain(
      anyway(
        'parts.hit.sound',
        'ui-cancel "Cancel" was rejected with mallets ("no more wood")',
        'ui-cancel',
      ),
    )
    // Of these two one is a tone, and that is left.
    expect((await builtIn('confirm')).builtIn).toContain('ui-confirm')
    expect(await say(host, { allow: ['ui-cancel'] })).toBe(
      'ui-cancel "Cancel" is offered again. The rest of mallets stays out.',
    )
    expect((await builtIn('cancel')).builtIn).toContain('ui-cancel')
    expect((await builtIn('mallets')).builtIn).not.toContain('mallets')
  })

  it('is out with each preset that plays in it', async () => {
    await say(host, { reject: ['mallets: Resonator bells'], said: 'thin' })
    expect((await builtIn('cancel')).text).toMatch(
      /^- ui-cancel .*It plays mallets with the preset "Resonator bells" too, which was rejected \("thin"\)\.$/m,
    )
    await say(host, { reject: ['mallets: Soft marimba'], said: 'dull' })
    expect((await builtIn('cancel')).text).toContain(
      'ui-cancel "Cancel" with all that it plays ("thin") and ("dull")',
    )
    // A list of all of its kind has it once: with what was left out of that.
    const { text } = await searched(host, { kind: 'recipe' })
    expect(text.match(/\bui-\w+/g)).toContain('ui-confirm')
    expect(text.match(/.*\bui-cancel\b.*/g)).toEqual([
      expect.stringMatching(/^1 was left out, because it was rejected: ui-cancel "Cancel" /),
    ])
  })

  it('is near to its name with a letter too many where something else plays in it', async () => {
    const nearest = async (from: string): Promise<string | undefined> => {
      const { text } = await callTool(makeSound, { from, check: true }, host)
      return / Nearest: (.*)\.$/m.exec(text)?.[1]
    }
    const both = () => Promise.all(['level-upp', 'ui-cancell'].map(nearest))
    expect(await both()).toEqual(['level-up', 'ui-cancel'])
    await say(host, { reject: ['fm-glass', 'mallets'], whole: 'instrument', said: 'no more' })
    expect(await both()).toEqual(['level-up', undefined])
  })

  it('is told of a second instrument that a preset has', async () => {
    const preset = 'mirror-on-d-harp-and-piano'
    await say(host, { reject: ['felt-piano'], whole: 'instrument', said: 'no pianos' })
    const piano =
      'felt-piano with the preset "Felt" too, which was rejected with felt-piano ("no pianos")'
    expect(await inPiece(preset)).toContain(`plays ${piano}`)
    expect(await described(preset)).toContain('- rejected of it: felt-piano with the preset "Felt"')
    const { builtIn: found, text } = await builtIn(preset.replaceAll('-', ' '))
    expect(found).toContain(preset)
    expect(text).toContain(`It plays ${piano}.`)
  })

  it.each([
    ['level-up', 'level-up', 'fm-glass', 'fm-glass "Glass"'],
    [
      'mirror-on-d-harp-and-piano',
      'mirror-on-d-harp-and-piano "Harp meets its fall"',
      'felt-piano',
      'felt-piano',
    ],
  ])('may be played whole where they ask for it: %s', async (id, name, instrument, called) => {
    const no = { reject: [instrument], whole: 'instrument', said: 'no more of that' } as const
    await say(host, no)
    expect(await say(host, { allow: [id] })).toBe(
      `${name} is offered again. The rest of ${called} stays out.`,
    )
    expect(await inPiece(id)).not.toContain('rejected')
    expect((await rejectedIn(host)).by({ id: instrument, kind: 'sound' })).toBeDefined()
    expect(await say(host, no)).toContain(
      `That leaves out a part of what was allowed: ${name}. To keep that one: "allow":["${id}"] in the same call.`,
    )
  })
})

const escaped = (text: string): string => text.replace(/[()".]/g, '\\$&')
