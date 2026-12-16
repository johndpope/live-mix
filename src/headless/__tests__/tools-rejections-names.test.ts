// What a name means that several things have, or that is written in one of the
// ways a person or a list writes it: the same where something is rejected and
// allowed again as where a piece or a trial plays it.

import { beforeAll, describe, expect, it, vi } from 'vitest'

import { loadFactoryPacks } from '../../dsp/factory'
import { madeId } from '../../library/__tests__/made-sounds'
import { entryOfPreset } from '../catalogue/entries'
import { readRecipe, RECIPES } from '../sound'
import { soundFinder } from '../tools/finder'
import { type ToolHost } from '../tools/host'
import { calledBy } from '../tools/say-bank'
import { type Works } from '../tools/works'
import {
  beep,
  instrumentIn,
  keptIn,
  kicks,
  PACKS,
  pianoNotes,
  pieceOf,
  type Said,
  say,
  toldOfPiece,
  trialOf,
  tried,
  wrongIn,
} from './rejections-support'
import { readAssetsFromSource } from './support'
import { filed, hostOf, libraryOf, listed } from './tools-support'
import { workOf } from './works-cases'

vi.setConfig({ testTimeout: 60_000 })
beforeAll(readAssetsFromSource)

/** What is rejected on a host, by its ids. */
const idsIn = async (host: ToolHost): Promise<readonly string[]> =>
  (await keptIn(host)).map(({ id }) => id).sort()

/** What a part of a piece plays that asks for this, by its id. */
async function playedBy(host: ToolHost, asked: string): Promise<string> {
  const found = await soundFinder(host).find(asked)
  return 'sound' in found ? found.sound.id : found.wrong
}

// --- Names that are almost the same -----------------------------------------------------------------

describe('two sounds whose names a sign alone tells apart', () => {
  const [plain, sharp] = [filed('Subs/808 C.wav', beep(48)), filed('Subs/808 C#.wav', beep(49))]
  const both = [
    { name: '808 C', its: plain.found.id, other: '808 C#' },
    { name: '808 C#', its: sharp.found.id, other: '808 C' },
  ]
  const hostNow = (): ToolHost => hostOf({ library: libraryOf({ [PACKS]: [plain, sharp] }) })

  it.each(both)('are two: $name is rejected and nothing else', async ({ name, its }) => {
    const host = hostNow()
    await say(host, { reject: [name], said: 'too thin' })
    expect(await idsIn(host)).toEqual([its])
  })

  it.each(both)('are two: $name is not said to be what the other is called too', async (each) => {
    const { name, its } = each
    const found = await soundFinder(hostNow()).find(name)
    expect(found).toMatchObject({ sound: { id: its } })
    expect(found).not.toHaveProperty('said')
    // One that is called so is told of, and the other is not counted with the two.
    const more = filed(`Kicks/${name}.wav`, beep(50))
    const library = libraryOf({ [PACKS]: [plain, sharp, more] })
    expect(await soundFinder(hostOf({ library })).find(name)).toMatchObject({
      said: expect.stringContaining(`2 sounds are called "${name}"`) as string,
    })
  })

  it.each(both)('are two: $name is played by its name once it was rejected', async (each) => {
    const { name, its } = each
    const host = hostNow()
    await say(host, { reject: [its], said: 'too thin' })
    const told = `${its} "${name}" was rejected ("too thin")`
    const piece = await toldOfPiece(host, pieceOf({ keys: { sound: name } }))
    expect(piece).toContain(`- parts.keys.sound: ${told}`)
    expect(piece).toContain(`\nkeys | ${its} |`)
    const { heard, text } = await tried(host, [name])
    expect(heard).toEqual([its])
    expect(text).toContain(`- number 1: ${told}`)
  })

  it.each(both)('are two: $name is offered again by its own name alone', async (each) => {
    const { name, its, other } = each
    const host = hostNow()
    await say(host, { reject: [its] })
    expect(await say(host, { allow: [other] })).toContain(
      `"${other}" is not rejected, so nothing was changed.`,
    )
    expect(await idsIn(host)).toEqual([its])
    expect(await say(host, { allow: [name] })).toBe(`${its} "${name}" is offered again.`)
    expect(await idsIn(host)).toEqual([])
  })
})

describe('a name that two sounds of a library have', () => {
  const both = ['Pack A', 'Pack B'].map((pack, index) =>
    filed(`${pack}/Kick 03.wav`, beep(40 + index)),
  )

  it('is rejected as a piece plays it: once more it is of the other one', async () => {
    const host = hostOf({ library: libraryOf({ [PACKS]: both }) })
    const first = await playedBy(host, 'Kick 03')
    await say(host, { reject: ['Kick 03'], said: 'boomy' })
    const second = await playedBy(host, 'Kick 03')
    expect([first, second].sort()).toEqual(both.map(({ found }) => found.id).sort())
    expect(await say(host, { reject: ['Kick 03'], said: 'this one too' })).toContain(
      `${second} "Kick 03" is not offered again ("this one too")`,
    )
    const kept = (await keptIn(host)).map(({ id, why }) => [id, why])
    expect(new Map(kept as [string, string][])).toEqual(
      new Map([
        [first, 'boomy'],
        [second, 'this one too'],
      ]),
    )
  })

  it('is offered again where one was rejected, also by a name with a sign too many', async () => {
    const host = hostOf({ library: libraryOf({ [PACKS]: both }) })
    for (const allow of ['Kick 03', 'Kick #03']) {
      await say(host, { reject: ['Kick 03'] })
      expect(await say(host, { allow: [allow] })).toContain('"Kick 03" is offered again.')
      expect(await idsIn(host)).toEqual([])
    }
  })
})

describe('a number that something in the library is called by as well', () => {
  const library = libraryOf({
    [PACKS]: [listed('Numbered/2.wav', { number: 2 }), ...kicks('Kicks', ['1'], 11)],
  })
  const of = trialOf([
    ['felt-piano', 'Felt Piano'],
    [madeId(11), 'Kick 1'],
  ])

  it('lifts what was heard under it in the trial, and nothing else', async () => {
    const host = hostOf({ library })
    await say(host, { reject: [madeId(2), madeId(11)] })
    expect(await say(host, { of, allow: ['2'] })).toBe(`${madeId(11)} "Kick 1" is offered again.`)
    expect(await idsIn(host)).toEqual([madeId(2)])
    expect(await say(host, { of, allow: ['2'] })).toBe(
      `${madeId(11)} "Kick 1" is not rejected, so nothing was changed.`,
    )
    expect(await idsIn(host)).toEqual([madeId(2)])
  })

  it('is a number still where a folder is meant and one is called much like it', async () => {
    const host = hostOf({ library: libraryOf({ [PACKS]: kicks('33', ['1'], 1) }) })
    const [wrong] = await wrongIn(host, { reject: ['3'], whole: 'folder' })
    expect(wrong).toMatch(/^"3" is a number, and without "of" nobody knows of which trial\./)
  })
})

// --- A name of two kinds of things ----------------------------------------------------------------------

describe('a name without a version that something made here shares with the package', () => {
  const OWL = RECIPES.find(({ id }) => id === 'owl')
  const document = readRecipe(OWL?.recipe).document ?? {}

  /** Works with a sound that was made of the recipe under its name, as it is or with a change. */
  async function madeOf(works: Works, change: object = {}): Promise<void> {
    const its = { ...document, title: 'Owl', ...change }
    await works.keep({ ...workOf('Owl', 1, 'sound'), document: its }, [beep(60)])
  }

  it.each(['owl', 'Owl'])('is of both, and each is told by itself: %s', async (asked) => {
    const host = hostOf()
    await madeOf(host.works)
    const said = await say(host, { reject: [asked], said: 'never again' })
    expect(said.split('\n')).toEqual([
      'owl@1 "Owl" is not offered again ("never again").',
      'owl is not offered again ("never again").',
    ])
    expect(await idsIn(host)).toEqual(['owl', 'owl@1'])
    const again = await say(host, { allow: [asked] })
    expect(again.split('\n').sort()).toEqual([
      'owl is offered again.',
      'owl@1 "Owl" is offered again.',
    ])
    expect(await idsIn(host)).toEqual([])
  })

  it.each(['Owl', 'Two owls at night'])(
    'is of the version alone where it has one, and the recipe is still offered: %s',
    async (title) => {
      const host = hostOf()
      // It can be called something else, and is the same.
      await madeOf(host.works, { title })
      const said = await say(host, { reject: ['owl@1'], said: 'never again' })
      expect(await idsIn(host)).toEqual(['owl@1'])
      const call = '{"said":"never again","reject":["owl"]}'
      expect(said).toBe(
        `owl@1 "Owl" is not offered again ("never again"). It is owl as that comes with Live Mix, which is still offered: keep_verdict ${call} rejects it too.`,
      )
      // The call does what is said of it.
      await say(host, JSON.parse(call) as Said)
      expect(await idsIn(host)).toEqual(['owl', 'owl@1'])
      // And then there is nothing left of it to tell of.
      expect(await say(host, { reject: ['owl@1'], said: 'no' })).toBe(
        'owl@1 "Owl" is not offered again ("no").',
      )
    },
  )

  it('has no reason in the call for the recipe where none was said', async () => {
    const host = hostOf()
    await madeOf(host.works)
    expect(await say(host, { reject: ['owl@1'] })).toContain(
      'keep_verdict {"reject":["owl"]} rejects it too.',
    )
  })

  it('has nothing said of the recipe where that was changed', async () => {
    const host = hostOf()
    await madeOf(host.works, { effects: ['hall-reverb'] })
    expect(await say(host, { reject: ['owl@1'], said: 'no' })).toBe(
      'owl@1 "Owl" is not offered again ("no").',
    )
  })

  it('is of the one alone that "whole" can mean something of', async () => {
    const host = hostOf()
    await host.works.keep(workOf('Felt piano', 1, 'sound'), [beep(60)])
    await say(host, { reject: ['Felt piano'], whole: 'instrument' })
    expect(await keptIn(host)).toMatchObject([{ what: 'instrument', id: 'felt-piano' }])
  })

  it('is of both where it is that of an instrument', async () => {
    const host = hostOf()
    await host.works.keep(workOf('Felt piano', 1, 'sound'), [beep(60)])
    await say(host, { reject: ['Felt piano'], said: 'never again' })
    expect(await idsIn(host)).toEqual(['felt-piano', 'felt-piano@1'])
  })

  it('is offered again without what a library that is not here has under it', async () => {
    const library = libraryOf({ [PACKS]: [listed('Felt Piano.wav', { number: 1 })] })
    const host = hostOf({ library })
    await say(host, { reject: [madeId(1), 'felt-piano'] })
    const without = hostOf({ records: host.records })
    expect(await say(without, { allow: ['Felt piano'] })).toBe('felt-piano is offered again.')
    expect(await idsIn(host)).toEqual([madeId(1)])
  })

  it('is the sound alone where what was made here is a piece', async () => {
    const host = hostOf()
    await host.works.keep(workOf('Light rain', 1, 'piece'), [beep(60)])
    await say(host, { reject: ['Light rain'] })
    expect(await idsIn(host)).toEqual(['rain-light'])
  })
})

// --- A folder ----------------------------------------------------------------------------------------------

describe('the path of a folder', () => {
  const library = libraryOf({
    [PACKS]: [
      ...pianoNotes('Bright Keys', 'Bright Keys', 200),
      ...kicks('Dusty Drums', ['1', '2'], 1),
      ...kicks('Choir', ['Ah'], 5),
      listed('Loose.wav', { number: 9 }),
    ],
  })
  const hostNow = (): ToolHost => hostOf({ library })

  it.each([
    // An instrument in it is called the same.
    [`${PACKS}/Bright Keys`, 'Bright Keys'],
    ['~/Packs/Bright Keys', 'Bright Keys'],
    ['Packs/Dusty Drums/', 'Dusty Drums'],
    [PACKS, ''],
  ])('means the folder with nothing said of how much is meant: %s', async (asked, id) => {
    const host = hostNow()
    await say(host, { reject: [asked], said: 'horrible' })
    expect(await keptIn(host)).toMatchObject([{ what: 'folder', within: PACKS, id }])
    // It is offered again by the same path.
    await say(host, { allow: [asked] })
    expect(await keptIn(host)).toEqual([])
  })

  it('leads to a sound where it goes on to one', async () => {
    const host = hostNow()
    await say(host, { reject: [`${PACKS}/Dusty Drums/Kick 2`] })
    expect(await keptIn(host)).toMatchObject([{ what: 'sound', id: madeId(2) }])
  })

  it('is said to be none where it is neither, with the folders that are called much like it', async () => {
    const host = hostNow()
    const near = `Nearest: "${PACKS}/Dusty Drums".`
    expect(await wrongIn(host, { reject: ['~/Packs/Dusty Drum'] })).toEqual([
      `"~/Packs/Dusty Drum" is no folder of the library, and no sound in one. ${near}`,
    ])
    expect(await wrongIn(host, { reject: ['~/Packs/Zither'] })).toEqual([
      '"~/Packs/Zither" is no folder of the library, and no sound in one. sound_folders lists its folders.',
    ])
    for (const asked of ['Dusty Drum', `${PACKS}/Dusty Drum`]) {
      expect(await wrongIn(host, { reject: [asked], whole: 'folder' })).toEqual([
        `"${asked}" is the name of no folder and of no sound. ${near}`,
      ])
    }
  })

  it('lifts the folder alone where a sound beside it is called the same', async () => {
    const both = [...kicks('Choir', ['Ah'], 5), listed('Choir.wav', { number: 8 })]
    const host = hostOf({ library: libraryOf({ [PACKS]: both }) })
    await say(host, { reject: [madeId(8)] })
    await say(host, { reject: [madeId(5)], whole: 'folder' })
    await say(host, { allow: [`${PACKS}/Choir`] })
    expect(await keptIn(host)).toMatchObject([{ what: 'sound', id: madeId(8) }])
  })

  it('is not needed for one that is called as something of the package is', async () => {
    const host = hostNow()
    await say(host, { reject: ['Choir'], whole: 'folder' })
    expect(await keptIn(host)).toMatchObject([{ what: 'folder', id: 'Choir' }])
  })

  it.each([
    ['', 'No name was given.'],
    ['/', '"/" is the name of nothing that was rejected.'],
    [`${PACKS}/Choir`, `"${PACKS}/Choir" is the name of nothing that was rejected.`],
  ])('lifts nothing where it is that of nothing that is out: %j', async (asked, wrong) => {
    const host = hostNow()
    await say(host, { reject: ['Dusty Drums'], whole: 'folder' })
    const [said] = await wrongIn(host, { allow: [asked] })
    expect(said).toContain(wrong)
    expect(await keptIn(host)).toHaveLength(1)
  })
})

// --- One drum of a kit ---------------------------------------------------------------------------------------

describe('one drum of a kit', () => {
  const OUT = (kit: string): string =>
    `"closed hat" is one drum of a kit, and a kit is rejected whole. Keep their words with what they heard, in "wrong", and leave "closed hat" out of "steps". Or reject the kit with ${kit}.`

  it.each([
    ['closed hat', OUT('the preset that they heard, such as "drum-kit: Felt kit"')],
    ['drum-kit: closed hat', OUT('the preset that they heard, such as "drum-kit: Felt kit"')],
    ['drum-kit: Felt kit: closed hat', OUT('its preset, "drum-kit: Felt kit"')],
  ])('is refused, with what to do instead: %s', async (asked, wrong) => {
    const host = hostOf()
    const said = 'that hi-hat is awful, never again'
    expect(await wrongIn(host, { reject: [asked], said })).toEqual([wrong])
    expect(await keptIn(host)).toEqual([])
    // What it names instead can be sent as it stands.
    const kit = /"(drum-kit: [^"]+)"\.$/.exec(wrong)?.[1] ?? ''
    await say(host, { reject: [kit], said })
    expect(await keptIn(host)).toMatchObject([{ what: 'preset', preset: 'Felt kit' }])
  })

  it('is a folder too where one is called so', async () => {
    const library = libraryOf({ [PACKS]: kicks('Closed Hat', ['1'], 1) })
    const host = hostOf({ library })
    const [wrong] = await wrongIn(host, { reject: ['closed hat'] })
    expect(wrong).toContain('There is a folder "closed hat" too: "whole":"folder" rejects that.')
    await say(host, { reject: ['closed hat'], whole: 'folder' })
    expect(await keptIn(host)).toMatchObject([{ what: 'folder', id: 'Closed Hat' }])
  })
})

// --- What a list calls it --------------------------------------------------------------------------------------

describe('what a list calls a sound', () => {
  it('is a preset of a pack, for all that takes a name', async () => {
    const all = await loadFactoryPacks()
    // Some of the many there are, from everywhere in them.
    const some = all.filter((_, index) => index % 3001 === 0).map(entryOfPreset)
    expect(some.length).toBeGreaterThan(5)
    for (const entry of some) {
      const host = hostOf()
      const called = calledBy(entry)
      expect(called).toBe(`${entry.id} "${entry.name}"`)
      expect(await playedBy(host, called)).toBe(entry.id)
      await say(host, { reject: [called] })
      expect(await keptIn(host)).toMatchObject([{ what: 'preset', preset: entry.id }])
      await say(host, { allow: [called] })
      expect(await keptIn(host)).toEqual([])
    }
  })

  it('is heard in a trial, and not what the words of it are near to', async () => {
    const own = filed('Winds/Unlit Chapel Bells.wav', beep(60))
    const host = hostOf({ library: libraryOf({ [PACKS]: [own] }) })
    const { heard } = await tried(host, ['polar-signal-unlit-chapel "Unlit chapel"'], 'pad')
    expect(heard).toEqual(['polar-signal-unlit-chapel'])
  })

  it('is words still where it is what such a preset is called, written with a hyphen', async () => {
    const own = filed('Bells/Tower Bell Close.wav', beep(60))
    const host = hostOf({ library: libraryOf({ [PACKS]: [own] }) })
    expect(await playedBy(host, 'static-cathedral-tower-bell')).toBe('static-cathedral-tower-bell')
    expect(await playedBy(host, 'tower-bell')).toBe(own.found.id)
  })

  it.each<readonly [asked: string, id: string, kept: object]>([
    // In quotes stands what the instrument is called, or one of its presets.
    ['felt-piano "Felt Piano"', 'felt-piano', { what: 'instrument', id: 'felt-piano' }],
    ['felt-piano "Bare"', 'felt-piano: Bare', { what: 'preset', preset: 'Bare' }],
    ['felt-piano: "Bare"', 'felt-piano: Bare', { what: 'preset', preset: 'Bare' }],
  ])('means one thing wherever it is sent: %s', async (asked, id, kept) => {
    const host = hostOf()
    expect((await tried(host, [asked])).heard).toEqual([id])
    await say(host, { reject: [asked] })
    expect(await keptIn(host)).toMatchObject([kept])
    const piece = await toldOfPiece(host, pieceOf({ keys: { sound: asked } }))
    expect(piece).toContain('They asked never to hear this again')
    await say(host, { allow: [asked] })
    expect(await keptIn(host)).toEqual([])
  })

  it.each<readonly [asked: string, preset: string]>([
    ['aurora "Wide strings"', 'Wide strings'],
    ['aurora: Wide strings', 'Wide strings'],
    ['aurora-wide-strings', 'aurora-wide-strings'],
  ])(
    'is told from what has an instrument and its preset in its name: %s',
    async (asked, preset) => {
      const host = hostOf()
      await say(host, { reject: [asked] })
      expect(await keptIn(host)).toMatchObject([{ what: 'preset', id: 'aurora', preset }])
    },
  )

  it('is an instrument of a library as well', async () => {
    const library = libraryOf({ [PACKS]: pianoNotes('Bright Keys', 'Bright Keys', 200) })
    const host = hostOf({ library })
    const id = await instrumentIn(library, 'Bright Keys')
    await say(host, { reject: [`${id} "Bright Keys"`] })
    expect(await keptIn(host)).toMatchObject([{ what: 'instrument', id }])
  })
})
