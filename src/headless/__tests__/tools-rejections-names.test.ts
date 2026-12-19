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
import { ownInMemory } from './own-support'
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
import { filed, hostOf, kitOf, libraryOf, listed } from './tools-support'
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

describe.each([
  ['808 C', '808 C#'],
  ['Thump 1', 'Thump (1)'],
  ['Thump 2', 'Thump #2'],
  ['Growl X1', 'Growl X-1'],
  ['Stab 5', 'Stab -5'],
])('two sounds whose names a sign alone tells apart, %s and %s,', (one, other) => {
  const [plain, sharp] = [filed(`Subs/${one}.wav`, beep(48)), filed(`Subs/${other}.wav`, beep(49))]
  const both = [
    { name: one, its: plain.found.id, other },
    { name: other, its: sharp.found.id, other: one },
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

  it.each(both)('are two: $name comes back alone where both were rejected', async (each) => {
    const { name, its } = each
    const host = hostNow()
    await say(host, { reject: [plain.found.id, sharp.found.id] })
    // Also once neither is in the library any more.
    const without = { ...host, library: libraryOf({ [PACKS]: [] }) }
    for (const now of [host, without]) {
      expect(await say(now, { allow: [name] })).toBe(`${its} "${name}" is offered again.`)
      expect(await idsIn(now)).toEqual(
        [plain, sharp].flatMap(({ found: { id } }) => (id === its ? [] : [id])),
      )
      await say(host, { reject: [its] })
    }
  })

  it.each(both)(
    'are two: $name comes back alone in another case too',
    async ({ name, its, other }) => {
      const host = hostNow()
      await say(host, { reject: [plain.found.id, sharp.found.id] })
      await say(host, { allow: [name.toUpperCase()] })
      expect(await idsIn(host)).not.toContain(its)
      expect((await keptIn(host)).map((each) => each.name)).toEqual([other])
    },
  )

  it.each(both)('are two: $name is not that of the other also once both are gone', async (each) => {
    const { name, its, other } = each
    const host = hostNow()
    await say(host, { reject: [its] })
    const now = { ...host, library: libraryOf({ [PACKS]: [] }) }
    const [wrong] = await wrongIn(now, { allow: [other] })
    expect(wrong).toContain(`"${other}" is the name of nothing that was rejected.`)
    expect(await idsIn(now)).toEqual([its])
    expect(await say(now, { allow: [name] })).toBe(`${its} "${name}" is offered again.`)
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

  it('is that of the one which is written so where only its case is another', async () => {
    const cased = ['Boom', 'BOOM'].map((name, index) => filed(`Subs/${name}.wav`, beep(50 + index)))
    const [small, large] = cased.map(({ found }) => found.id)
    const host = hostOf({ library: libraryOf({ [PACKS]: cased }) })
    await say(host, { reject: [small, large] })
    // Also once neither is in the library any more.
    for (const library of [host.library, libraryOf({ [PACKS]: [] })]) {
      await say({ ...host, library }, { allow: ['Boom'] })
      expect(await idsIn(host)).toEqual([large])
      await say(host, { reject: [small] })
    }
  })

  it('is offered again where one was rejected', async () => {
    const host = hostOf({ library: libraryOf({ [PACKS]: both }) })
    await say(host, { reject: ['Kick 03'] })
    expect(await say(host, { allow: ['Kick 03'] })).toContain('"Kick 03" is offered again.')
    expect(await idsIn(host)).toEqual([])
  })
})

describe('a name that is that of the only sound like it but for a sign', () => {
  const sound = beep(48)
  const OWN = filed('Subs/One.wav', sound).found.id
  const hostWith = (name: string): ToolHost =>
    hostOf({ library: libraryOf({ [PACKS]: [filed(`Subs/${name}.wav`, sound)] }) })

  it.each([
    ['808 C#', '808 C'],
    ['808 C', '808 C#'],
    ['Bass C-1', 'Bass C1'],
    ['bass c 1', 'Bass C-1'],
    ['Pad C-', 'Pad C'],
    ['Loop 9.0', 'Loop 90'],
    ['Take 1 1', 'Take 11'],
    ['Kick #03', 'Kick 03'],
    ['Thump (1)', 'Thump 1'],
    ['-Low Pad', 'Low Pad'],
    ['Low Pad', '- Low Pad'],
  ])('is not taken, and the near one is told: %s where there is %s', async (asked, name) => {
    const host = hostWith(name)
    // Also with its folder before it, and with the ending of its file.
    for (const each of [asked, `Subs/${asked}`, `${PACKS}/Subs/${asked}.wav`, `${asked}.wav`]) {
      const [wrong] = await wrongIn(host, { reject: [each] })
      expect(wrong, each).toContain(` Nearest: ${OWN} ("${name}")`)
    }
    await say(host, { reject: [OWN] })
    expect(await wrongIn(host, { allow: [asked] })).toEqual([
      `"${asked}" is the name of nothing that was rejected. Nearest: ${OWN} ("${name}").`,
    ])
    expect(await idsIn(host)).toEqual([OWN])
    // A piece plays what it played before, which is told of.
    expect(await playedBy(host, asked)).toBe(OWN)
  })

  /** What comes with the package and has a name of these but for a sign, and what was made here. */
  const hostWithMade = async (name: string): Promise<ToolHost> => {
    const host = hostWith(name)
    for (const title of ['Low gate', 'Bell C'])
      await host.works.keep(workOf(title, 1, 'sound'), [sound])
    return host
  }

  it.each([
    // A sound effect, an instrument, the preset of one effect, of several and of a pack, and what was made here.
    ['Owl!', 'Owl', 'owl'],
    ['Felt Piano!', 'Felt Piano', 'felt-piano'],
    ['Small Plate!', 'Small Plate', 'plate-reverb: Small plate'],
    ['Faint Sheen +', 'Faint Sheen', 'plate-reverb: Faint sheen, glimmer: Faint sheen'],
    ['Unlit Chapel?', 'Unlit Chapel', 'polar-signal-unlit-chapel'],
    ['Low Gate!', 'Low Gate', 'low-gate@1'],
  ])(
    'is not taken either where something else is as like it, and each is told: %s, %s and %s',
    async (asked, name, others) => {
      const host = await hostWithMade(name)
      expect(await wrongIn(host, { reject: [asked] })).toEqual([
        `"${asked}" is the name of no sound. Nearest: ${OWN} ("${name}"), ${others}.`,
      ])
      await say(host, { reject: [OWN] })
      expect(await wrongIn(host, { allow: [asked] })).toEqual([
        `"${asked}" is the name of nothing that was rejected. Nearest: ${OWN} ("${name}").`,
      ])
      expect(await idsIn(host)).toEqual([OWN])
    },
  )

  it.each([
    ['Owl!', 'owl'],
    ['Felt Piano!', 'felt-piano'],
    ['Small Plate!', 'plate-reverb'],
    ['Low Gate!', 'low-gate@1'],
    ['Bell C#', 'bell-c@1'],
  ])(
    'is taken for what comes with the package or was made here where the library has none: %s',
    async (asked, its) => {
      const host = await hostWithMade('Else')
      await say(host, { reject: [asked] })
      expect(await idsIn(host)).toEqual([its])
      await say(host, { allow: [asked] })
      expect(await idsIn(host)).toEqual([])
    },
  )

  it.each([
    // By its id, by its preset, by its name with that, and as an answer writes both.
    ['ducker', 'ducker!', 'ducker'],
    ['Late arrival', 'Late arrival!', 'fdn-reverb'],
    ['Tides FDN Reverb: Breathing', 'Tides FDN Reverb Breathing!', 'fdn-reverb'],
    ['fdn-reverb: Breathing', 'fdn reverb Breathing!', 'fdn-reverb'],
  ])(
    'is that of what comes with the package where the sound has the sign: %s beside %s',
    async (asked, name, its) => {
      const host = hostWith(name)
      await say(host, { reject: [asked] })
      expect(await idsIn(host)).toEqual([its])
      await say(host, { allow: [asked] })
      expect(await idsIn(host)).toEqual([])
    },
  )

  it.each(['Owl', 'Felt Piano!', 'Organ Accordion', 'Small Plate!', 'Bell C#'])(
    'is that of the sound in the library which is called just so, and of nothing else: %s',
    async (name) => {
      const host = await hostWithMade(name)
      await say(host, { reject: [name] })
      expect(await idsIn(host)).toEqual([OWN])
      await say(host, { allow: [name] })
      expect(await idsIn(host)).toEqual([])
    },
  )

  it.each([
    ['Break@170', 'Break@179'],
    ['Pluck @draft', 'Plick @draft'],
    ['Tom@2-1', 'Tom@2-9'],
  ])(
    'is that of the sound in the library where it ends as a version that nothing made has: %s',
    async (name, other) => {
      const host = await hostWithMade(name)
      for (const asked of [name, `Subs/${name}`, `${name}.wav`]) {
        await say(host, { reject: [asked] })
        expect(await idsIn(host), asked).toEqual([OWN])
        await say(host, { allow: [asked] })
        expect(await idsIn(host), asked).toEqual([])
      }
      const [wrong] = await wrongIn(host, { reject: [other] })
      expect(wrong).toMatch(/^There is nothing named /)
    },
  )

  it.each(['a sound', 'an instrument', 'a sound and an instrument'])(
    'is that of the sound in the library beside other versions here of %s',
    async (made) => {
      const library = libraryOf({ [PACKS]: [filed('Subs/Break@170.wav', sound)] })
      const instruments = ownInMemory((_, called) =>
        Promise.resolve(kitOf(`Own/${called}.sfz`, [[36, 2]]).instrument),
      )
      const host = hostOf({ library: { ...library, instruments } })
      for (const number of [1, 2]) {
        if (made.includes('a sound'))
          await host.works.keep(workOf('Break', number, 'sound'), [beep(50)])
        if (made.includes('an instrument')) await instruments.keep('break', () => `${number}`)
      }
      expect(await playedBy(host, 'Break@170')).toBe(OWN)
      await say(host, { reject: ['Break@170'] })
      expect(await idsIn(host)).toEqual([OWN])
      await say(host, { allow: ['Break@170'] })
      expect(await idsIn(host)).toEqual([])
      // The two that are here go by their own numbers.
      await say(host, { reject: ['break@1'] })
      expect(await idsIn(host)).not.toEqual([OWN])
    },
  )

  it('is that of a version that was made here before that of a sound in the library', async () => {
    const host = await hostWithMade('low-gate@1')
    await say(host, { reject: ['low-gate@1'] })
    expect(await idsIn(host)).toEqual(['low-gate@1'])
  })

  it.each([
    ['808c', '808 C'],
    ['808_c', '808 C'],
    ['kickround', 'Kick Round'],
    ['Kick-Round', 'Kick Round'],
    ['kick - round', 'Kick_Round'],
    ['Loop 1 - 2', 'Loop 1 2'],
    ['drums/kick 1', 'Old Drums/Kick 1'],
    ['Flugel', 'Flügel'],
  ])('is its own where only what divides words is otherwise: %s is %s', async (asked, name) => {
    const host = hostWith(name)
    await say(host, { reject: [asked] })
    expect(await idsIn(host)).toEqual([OWN])
    await say(host, { allow: [asked] })
    expect(await idsIn(host)).toEqual([])
  })
})

describe('the path of a sound that a sign in a folder tells from another', () => {
  const ROOT = '/home/me/By Key'
  const [plain, sharp] = [48, 49].map((pitch, index) =>
    filed(`${['Cm', 'C#m'][index]}/Slow Bass.wav`, beep(pitch)),
  )
  const both = [
    { key: 'Cm', its: plain.found.id, other: sharp.found.id },
    { key: 'C#m', its: sharp.found.id, other: plain.found.id },
  ]
  const hostNow = (files = [plain, sharp]): ToolHost =>
    hostOf({ library: libraryOf({ [ROOT]: files }) })
  const PATHS = [`${ROOT}/KEY/Slow Bass.wav`, 'By Key/KEY/Slow Bass', 'by_key/KEY/slow bass']

  it.each(both)('means that one in all that takes it: $key', async ({ key, its, other }) => {
    for (const path of PATHS.map((each) => each.replace('KEY', key))) {
      const host = hostNow()
      await say(host, { reject: [path] })
      expect(await idsIn(host), path).toEqual([its])
      // It is the one that was rejected also where the other is asked to come back.
      await say(host, { reject: [other] })
      await say(host, { allow: [path] })
      expect(await idsIn(host), path).toEqual([other])
      // Out of a folder that is out it comes back alone.
      await say(host, { reject: [ROOT] })
      await say(host, { allow: [path] })
      const [folder] = (await keptIn(host)).filter(({ what }) => what === 'folder')
      expect(folder.except, path).toMatchObject([{ what: 'sound', id: its }])
    }
  })

  it('means it where the disk goes by a letter, and the path says nothing of that', async () => {
    const own = filed('C#m/Old/Slow Bass.wav', beep(49))
    const host = hostOf({ library: libraryOf({ 'D:\\By Key': [own] }) })
    for (const path of ['D:\\By Key\\C#m\\Old\\Slow Bass.wav', '\\By Key\\C#m\\Slow Bass']) {
      await say(host, { reject: [path] })
      expect(await idsIn(host), path).toEqual([own.found.id])
      await say(host, { allow: [path] })
      expect(await idsIn(host), path).toEqual([])
    }
  })

  it('is two sounds of a trial for the two of them', async () => {
    const paths = both.map(({ key }) => `By Key/${key}/Slow Bass`)
    const { heard } = await tried(hostNow(), paths)
    expect(heard).toEqual(both.map(({ its }) => its))
  })

  it.each([
    ['C#m', 'Cm', 'Slow Bass'],
    // The name of the one that is there is the beginning of its own.
    ['A', 'A#', 'Slow Bass'],
    ['-Drums', 'Drums', 'Slow Bass'],
    // The sound has that sign in its name, and its folder has not.
    ['C#m', 'Cm', 'Pad C#m'],
  ])(
    'is that of nothing where the folder is not there, and the near one is told: %s and %s, %s',
    async (asked, key, name) => {
      const own = filed(`${key}/${name}.wav`, beep(48))
      const host = hostNow([own])
      for (const path of PATHS.map((each) => each.replace('KEY', asked))) {
        const its = path.replace(/slow bass/i, name)
        const [wrong] = await wrongIn(host, { reject: [its] })
        expect(wrong, its).toContain(` Nearest: ${own.found.id} ("${name}")`)
        await say(host, { reject: [ROOT] })
        await wrongIn(host, { allow: [its] })
        expect((await keptIn(host))[0]).not.toHaveProperty('except')
        await say(host, { allow: [ROOT] })
      }
    },
  )
})

describe('a path that is written, sign for sign, as something in a folder lies', () => {
  it.each<readonly [what: string, asked: string, other: string, files: readonly string[]]>([
    ['sound', 'Groove 01', 'Groove_01', ['Groove 01', 'Groove_01/Soft']],
    ['sound', 'Groove 01', 'groove 01', ['Groove 01', 'groove 01/Soft']],
    ['sound', 'Groove 01.wav', 'Groove_01.wav', ['Groove 01', 'Groove_01.wav/Soft']],
    ['folder', 'Groove 01', 'Groove_01', ['Groove_01', 'Groove 01/Soft']],
    ['sound', 'Kick #', 'Kick_#', ['Kick #', 'Kick_1', 'Kick_2']],
    ['series', 'Kick #', 'Kick_#', ['Kick_#', 'Kick 1', 'Kick 2']],
  ])('means the %s %s, and not %s beside it', async (what, asked, other, names) => {
    const files = names.map((name, index) => listed(`Loops/${name}.wav`, { number: index + 1 }))
    for (const folder of [`${PACKS}/Loops`, 'Loops', 'loops']) {
      const [path, beside] = [asked, other].map((name) => `${folder}/${name}`)
      const host = hostOf({ library: libraryOf({ [PACKS]: files }) })
      const outNow = async (): Promise<readonly string[]> =>
        (await keptIn(host)).map((each) => each.what)
      await say(host, { reject: [path] })
      expect(await outNow(), path).toEqual([what])
      await say(host, { reject: [beside] })
      expect(await outNow(), beside).toHaveLength(2)
      await say(host, { allow: [path] })
      expect(await outNow(), path).toHaveLength(1)
      expect(await outNow(), path).not.toContain(what)
      // What is only written like it stays out where that is out alone.
      expect(await say(host, { allow: [path] })).toContain(
        'is not rejected, so nothing was changed',
      )
      expect(await outNow(), path).toHaveLength(1)
    }
  })
})

describe('the path of a sound beside a folder that is only written like it', () => {
  describe.each(['Groove_01', 'groove 01'])('such as %s', (folder) => {
    const names = ['Groove 01', 'Groove 02', `${folder}/Kick`, `${folder}/Bass`]
    const files = names.map((name, index) => listed(`Loops/${name}.wav`, { number: index + 1 }))
    const hostNow = (): ToolHost => hostOf({ library: libraryOf({ [PACKS]: files }) })
    const PATHS = [`${PACKS}/Loops/Groove 01`, 'loops/Groove 01']

    it.each(PATHS)(
      'means the folder that the sound lies in, with all of that: %s',
      async (path) => {
        const host = hostNow()
        await say(host, { reject: [path], whole: 'folder' })
        expect(await keptIn(host)).toMatchObject([{ what: 'folder', within: PACKS, id: 'Loops' }])
      },
    )

    it.each(PATHS)('has the sound offered again once it took that away: %s', async (path) => {
      const host = hostNow()
      await say(host, { reject: [path], whole: 'folder' })
      expect(await say(host, { allow: [path] })).toContain(' is offered again')
      const [{ except }] = await keptIn(host)
      expect(except).toMatchObject([{ what: 'sound', id: madeId(1) }])
    })
  })

  it('is not that of the folder either where the sound has nothing that "whole" says', async () => {
    const files = ['Groove 01', 'Groove_01/Soft'].map((name, index) =>
      listed(`Loops/${name}.wav`, { number: index + 1 }),
    )
    const host = hostOf({ library: libraryOf({ [PACKS]: files }) })
    const [wrong] = await wrongIn(host, { reject: ['Loops/Groove 01'], whole: 'instrument' })
    expect(wrong).toContain('is played by no instrument')
    expect(await keptIn(host)).toEqual([])
    await say(host, { reject: ['Loops/Groove_01'], whole: 'instrument' })
    expect(await keptIn(host)).toMatchObject([{ what: 'folder', name: 'Groove_01' }])
  })
})

describe('the path of one of two that only their case and what divides their words tell apart', () => {
  const paths = ['kick 1', 'Kick_1', 'Loops 1/One', 'loops_1/One']
  const files = paths.map((path, index) => listed(`Case/${path}.wav`, { number: index + 1 }))

  it.each([
    ['kick 1', 'Kick_1'],
    ['Loops 1', 'loops_1'],
    ['kick #', 'Kick_#'],
  ])(
    'is that of the one which is called just so, also after a folder in another case: %s and %s',
    async (...both) => {
      for (const [index, name] of both.entries()) {
        const host = hostOf({ library: libraryOf({ [PACKS]: files }) })
        await say(host, { reject: [`case/${name}`] })
        expect(await keptIn(host)).toMatchObject([{ name }])
        await say(host, { reject: [`case/${both[1 - index]}`] })
        await say(host, { allow: [`case/${name}`] })
        expect(await keptIn(host)).toMatchObject([{ name: both[1 - index] }])
      }
    },
  )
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

describe('a number with a zero before it, as many files are called', () => {
  const [ONE, TWO, THREE] = [1, 2, 3].map(madeId)
  const library = libraryOf({
    [PACKS]: ['01', '02', '03'].map((name, i) => listed(`Hits/${name}.wav`, { number: i + 1 })),
  })
  // They were heard in another order.
  const of = trialOf([
    [THREE, '03'],
    [TWO, '02'],
    [ONE, '01'],
    ['felt-piano', 'Felt Piano'],
  ])

  it.each([
    ['01', ONE],
    ['#01', ONE],
    ['03', THREE],
    // No sound is called so, and this is the fourth.
    ['04', 'felt-piano'],
    ['1', THREE],
    ['3', ONE],
  ])('is the sound of the trial that is called just that: %s', async (asked, its) => {
    const host = hostOf({ library })
    for (const [text, why] of [
      [asked, 'no'],
      [`${asked}: too thin`, 'too thin'],
    ]) {
      await say(host, { of, reject: [text], said: 'no' })
      expect(await keptIn(host)).toMatchObject([{ id: its, why, of: of.name }])
      await say(host, { of, allow: [asked] })
      expect(await keptIn(host)).toEqual([])
    }
  })

  it('is told by that name, to be sent as it is', async () => {
    const host = hostOf({ library })
    // It would go with its folder.
    const all = { of, reject: ['03'], whole: 'folder', said: 'no' } as const
    const [wrong] = await wrongIn(host, { ...all, liked: ['01'] })
    expect(wrong).toMatch(/^01 is in "liked", .* "allow":\["01"\] in the same call keeps it\.$/)
    await say(host, { ...all, liked: ['01'], allow: ['01'] })
    expect(await keptIn(host)).toMatchObject([{ what: 'folder', except: [{ id: ONE }] }])
  })

  it('is that of two where both are called so, which have their numbers', async () => {
    const twice = trialOf([
      [THREE, '03'],
      [ONE, '01'],
      [TWO, '01'],
    ])
    for (const asked of ['01', '01: too thin']) {
      expect(await wrongIn(hostOf({ library }), { of: twice, reject: [asked] })).toEqual([
        '"01" is the name of 2 sounds in trial-of-keys@1. Send the one that is meant: "2" or "3".',
      ])
    }
  })
})

describe('a number of a trial that is written in another way', () => {
  const of = trialOf([
    ['felt-piano', 'Felt Piano'],
    [madeId(1), 'Kick 1'],
  ])
  const numbered = [...kicks('Kicks', ['1'], 1), listed('Loops/2 - Intro.wav', { number: 7 })]
  const library = libraryOf({ [PACKS]: [...numbered, listed('Pads/Soft.wav', { number: 8 })] })

  it.each([
    ['2) too soft', '2'],
    ['2. too soft', '2'],
    ['2 - too soft', '2'],
    ['2 too soft', '2'],
    ['(2)', '2'],
    ['number 2', '2'],
    ['No. 2', '2'],
    ['1, 2', '1'],
    ['1 and 2', '1'],
  ])('is told how it goes, and no other sound is named: %s', async (asked, number) => {
    const host = hostOf({ library })
    await say(host, { reject: [madeId(8)] })
    const wrong = `"${asked}" is the name of no sound. Each number of the trial goes by itself, as "${number}", or with what was said of it alone after a colon, as "${number}: …".`
    expect(await wrongIn(host, { of, reject: [asked], said: 'no' })).toEqual([wrong])
    expect(await wrongIn(host, { of, allow: [asked] })).toEqual([wrong])
  })

  it.each(['2 Kicks/Kick 9', '2 Kick.wav'])(
    'is that of a folder or a file where it is written as one: %s',
    async (asked) => {
      const host = hostOf({ library })
      await say(host, { reject: [madeId(1)] })
      const [wrong] = await wrongIn(host, { of, allow: [asked] })
      expect(wrong).toContain(`"${asked}" is the name of nothing that was rejected.`)
    },
  )

  it('is a name where something is called so, or where the trial has no such number', async () => {
    const host = hostOf({ library })
    await say(host, { of, reject: ['2 - Intro'] })
    expect(await idsIn(host)).toEqual([madeId(7)])
    const others = [
      { reject: ['2) soft'] },
      ...['3) soft', '2soft'].map((asked) => ({ of, reject: [asked] })),
    ]
    for (const said of others) {
      const [wrong] = await wrongIn(host, said)
      expect(wrong).toContain('is the name of no sound. Nearest: ')
    }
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
    const none = await say(host, { allow: [asked] })
    expect(none.split('\n').sort()).toEqual([
      'owl is not rejected, so nothing was changed.',
      'owl@1 "Owl" is not rejected, so nothing was changed.',
    ])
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
        'owl@1 "Owl" is not offered again ("no"). It was rejected already ("never again"), and this takes the place of that.',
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

describe('a title that a sound made here shares with something else that was made', () => {
  /** What is made, one after another. A title that something else has already gets a number for its name. */
  const MADE = [
    ['Foggy pier', 'piece', 'foggy-pier@1'],
    ['Foggy pier', 'sound', 'foggy-pier-2@1'],
    ['Hatch', 'piece', 'hatch@1'],
    ['Hatch', 'sound', 'hatch-2@1'],
    ['Hatch 2', 'sound', 'hatch-2-2@1'],
    ['Hatch', 'sound', 'hatch-2@2'],
  ] as const

  it.each([
    ['Foggy pier', 'foggy-pier-2@1'],
    ['foggy-pier', 'foggy-pier-2@1'],
    ['foggy-pier-2', 'foggy-pier-2@1'],
    ['Hatch', 'hatch-2@2'],
    ['Hatch 2', 'hatch-2-2@1'],
    // This is written as a name, and is that of one of them.
    ['hatch-2', 'hatch-2@2'],
    ['hatch-2-2', 'hatch-2-2@1'],
    // No title is just this, and it is read as a name.
    ['Foggy pier 2', 'foggy-pier-2@1'],
    // A version is of the one that has it in its name.
    ['hatch-2@1', 'hatch-2@1'],
    ['Hatch 2@1', 'hatch-2@1'],
  ])('is that of the sound, the newest: %s', async (asked, id) => {
    const host = hostOf()
    for (const [number, [title, kind, name]] of MADE.entries()) {
      const kept = await host.works.keep(workOf(title, number, kind), [beep(48 + number)])
      expect(kept.name).toBe(name)
    }
    expect(await playedBy(host, asked)).toBe(id)
    await say(host, { reject: [asked], said: 'no' })
    expect(await idsIn(host)).toEqual([id])
    await say(host, { allow: [asked] })
    expect(await idsIn(host)).toEqual([])
  })

  it('is of what comes with the package as well', async () => {
    const host = hostOf()
    for (const kind of ['piece', 'sound'] as const) {
      await host.works.keep(workOf('Felt piano', 1, kind), [beep(60)])
    }
    await say(host, { reject: ['Felt piano'], said: 'no' })
    expect(await idsIn(host)).toEqual(['felt-piano', 'felt-piano-2@1'])
  })
})

// --- A folder ----------------------------------------------------------------------------------------------

describe('the path of a folder', () => {
  const files = [
    ...pianoNotes('Bright Keys', 'Bright Keys', 200),
    ...kicks('Dusty Drums', ['1', '2'], 1),
    ...kicks('Choir', ['Ah'], 5),
    listed('Loose.wav', { number: 9 }),
  ]
  // A library of its own for each: it is told what was said of its sounds.
  const hostNow = (): ToolHost => hostOf({ library: libraryOf({ [PACKS]: files }) })

  it.each([
    // An instrument in it is called the same.
    [`${PACKS}/Bright Keys`, 'Bright Keys'],
    ['~/Packs/Bright Keys', 'Bright Keys'],
    ['Packs/Dusty Drums/', 'Dusty Drums'],
    // It lies further down on its disk than this says.
    ['/Packs/Dusty Drums', 'Dusty Drums'],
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

  it.each<readonly [asked: string, whole: Said['whole'], kept: object]>([
    ['Dusty Drums', 'series', { what: 'folder', id: 'Dusty Drums' }],
    ['Dusty Drums', 'instrument', { what: 'folder', id: 'Dusty Drums' }],
    // What is called so there has none of what is asked for.
    ['Bright Keys', 'series', { what: 'folder', id: 'Bright Keys' }],
    // And where it is just that, it is meant before the folder.
    ['Bright Keys', 'instrument', { what: 'instrument', name: 'Bright Keys' }],
    ['Dusty Drums/Kick 2', 'series', { what: 'series', id: 'Dusty Drums', series: 'Kick #' }],
  ])(
    'means the folder where nothing else there fits: %s, with its %s',
    async (asked, whole, kept) => {
      const host = hostNow()
      await say(host, { reject: [`${PACKS}/${asked}`], whole, said: 'no' })
      expect(await keptIn(host)).toMatchObject([kept])
    },
  )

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

  it.each([
    ['NFC', 'NFC'],
    ['NFD', 'NFC'],
    ['NFD', 'NFD'],
  ] as const)(
    'is told from the one that a sign alone sets apart, however an accent is written: %s on the disk, and asked for as %s',
    async (onDisk, asked) => {
      const files = [...kicks('C', ['1'], 1), ...kicks('C#', ['2'], 2)]
      const host = hostOf({ library: libraryOf({ ['/home/me/Müll'.normalize(onDisk)]: files }) })
      const [plain, sharp] = ['C', 'C#'].map((way) => `/home/me/Müll/${way}`.normalize(asked))
      const idsNow = async () => (await keptIn(host)).map(({ id }) => id)
      await say(host, { reject: [plain], said: 'dull' })
      expect(await idsNow()).toEqual(['C'])
      await say(host, { reject: [sharp], said: 'dull' })
      await say(host, { allow: [plain] })
      expect(await idsNow()).toEqual(['C#'])
    },
  )

  it('lifts the folder alone where a sound beside it is called the same', async () => {
    const both = [...kicks('Choir', ['Ah'], 5), listed('Choir.wav', { number: 8 })]
    const host = hostOf({ library: libraryOf({ [PACKS]: both }) })
    await say(host, { reject: [madeId(8)] })
    await say(host, { reject: [madeId(5)], whole: 'folder' })
    await say(host, { allow: [`${PACKS}/Choir`] })
    expect(await keptIn(host)).toMatchObject([{ what: 'sound', id: madeId(8) }])
  })

  it.each<Pick<Said, 'whole'>>([{}, { whole: 'folder' }])(
    'means that one where a sound beside it has the same path, and not the one around both: %o',
    async (said) => {
      const both = [...kicks('Choir', ['Ah'], 5), listed('Choir.wav', { number: 8 })]
      const host = hostOf({ library: libraryOf({ [PACKS]: both }) })
      await say(host, { ...said, reject: [`${PACKS}/Choir`] })
      expect(await keptIn(host)).toMatchObject([{ what: 'folder', within: PACKS, id: 'Choir' }])
    },
  )

  it('means the folder and not the series that is written like it', async () => {
    const files = ['C1', 'C2', 'C#/One', 'C#/Two'].map((name, index) =>
      listed(`${name}.wav`, { number: index + 1 }),
    )
    const host = hostOf({ library: libraryOf({ [PACKS]: files }) })
    const path = `${PACKS}/C#`
    const outNow = async (): Promise<unknown> =>
      (await keptIn(host))
        .map(({ what, id, except = [] }) => [what, id, ...except.map((unit) => unit.what)])
        .sort()
    await say(host, { reject: [path] })
    expect(await outNow()).toEqual([['folder', 'C#']])
    await say(host, { reject: [path], whole: 'series' })
    expect(await outNow()).toEqual([
      ['folder', 'C#'],
      ['series', ''],
    ])
    await say(host, { allow: [path] })
    expect(await outNow()).toEqual([['series', '']])
    // Also where it is out with all that is around it.
    await say(host, { reject: [PACKS] })
    await say(host, { allow: [path] })
    expect(await outNow()).toEqual([
      ['folder', '', 'folder'],
      ['series', ''],
    ])
    // An answer names the series by that path too, and where the folder is not out it brings that back.
    await say(host, { allow: [path] })
    expect(await outNow()).toEqual([['folder', '', 'folder', 'series']])
  })

  it('means the series where no folder is written just so', async () => {
    const files = ['C1', 'C2', 'c#/One'].map((name, index) =>
      listed(`${name}.wav`, { number: index + 1 }),
    )
    const host = hostOf({ library: libraryOf({ [PACKS]: files }) })
    await say(host, { reject: [`${PACKS}/C#`] })
    expect(await keptIn(host)).toMatchObject([{ what: 'series', series: 'C#' }])
    await say(host, { allow: [`${PACKS}/C#`] })
    await say(host, { reject: [`${PACKS}/c#`] })
    expect(await keptIn(host)).toMatchObject([{ what: 'folder', id: 'c#' }])
  })

  it.each(['Notes', 'Keys'])(
    'is asked for where a series is out by that name too: %s',
    async (way) => {
      const files = [`${way}/C1`, `${way}/C2`, 'Keys/C#/One'].map((name, index) =>
        listed(`${name}.wav`, { number: index + 1 }),
      )
      const host = hostOf({ library: libraryOf({ [PACKS]: files }) })
      const paths = [`${PACKS}/Keys/C#`, `${PACKS}/${way}/C#`]
      await say(host, { reject: paths.slice(0, 1) })
      await say(host, { reject: paths.slice(1), whole: 'series' })
      const [wrong] = await wrongIn(host, { allow: ['C#'] })
      expect(wrong).toBe(
        `"C#" is the name of 2 things that were rejected. Send the one that is meant: ${[...new Set(paths)].join(' or ')}.`,
      )
      await say(host, { allow: paths.slice(0, 1) })
      expect(await keptIn(host)).toMatchObject([{ what: 'series' }])
      // The one that is left is meant by the name alone.
      await say(host, { allow: ['C#'] })
      expect(await keptIn(host)).toEqual([])
      expect(await say(host, { allow: ['C#'] })).toBe(
        '"C#" is the name of 2 things, and none of them is rejected, so nothing was changed.',
      )
    },
  )

  it('is not needed for one that is called as something of the package is', async () => {
    const host = hostNow()
    await say(host, { reject: ['Choir'], whole: 'folder' })
    expect(await keptIn(host)).toMatchObject([{ what: 'folder', id: 'Choir' }])
  })

  it.each([
    ['', 'No name was given.'],
    ['/', '"/" is the name of nothing that was rejected.'],
    [`${PACKS}/Choirs`, `"${PACKS}/Choirs" is the name of nothing that was rejected.`],
  ])('lifts nothing where it is that of nothing that is out: %j', async (asked, wrong) => {
    const host = hostNow()
    await say(host, { reject: ['Dusty Drums'], whole: 'folder' })
    const [said] = await wrongIn(host, { allow: [asked] })
    expect(said).toContain(wrong)
    expect(await keptIn(host)).toHaveLength(1)
  })

  it('changes nothing where the folder is not rejected, and the rest of the call counts', async () => {
    const host = hostNow()
    const none = `The folder "${PACKS}/Choir" is not rejected, so nothing was changed.`
    expect(await say(host, { allow: [`${PACKS}/Choir`] })).toBe(none)
    await say(host, { reject: ['Dusty Drums'], whole: 'folder' })
    const both = await say(host, { allow: [`${PACKS}/Choir`, `${PACKS}/Dusty Drums`] })
    expect(both.split('\n')).toEqual([none, `The folder "${PACKS}/Dusty Drums" is offered again.`])
    expect(await keptIn(host)).toEqual([])
  })

  it('brings back nothing in it that is called the same where the folder is not rejected', async () => {
    const host = hostNow()
    await say(host, { reject: ['Bright Keys'], said: 'dull' })
    const its = await keptIn(host)
    expect(its).toMatchObject([{ what: 'instrument' }])
    expect(await say(host, { allow: [`${PACKS}/Bright Keys`] })).toContain(
      `The folder "${PACKS}/Bright Keys" is not rejected, so nothing was changed.`,
    )
    expect(await keptIn(host)).toEqual(its)
  })

  it('has it told what of a folder is out that is not rejected itself', async () => {
    const host = hostNow()
    await say(host, { reject: ['Kick 1'], said: 'boomy' })
    expect(await say(host, { allow: ['Dusty Drums'] })).toBe(
      `The folder "${PACKS}/Dusty Drums" is not rejected, so nothing was changed. 1 of it is still left out, because it was rejected: ${madeId(1)} "Kick 1" ("boomy"). keep_verdict {"allow":["${madeId(1)}"]} offers it again.`,
    )
    expect(await keptIn(host)).toHaveLength(1)
  })
})

describe('the path of a folder that a sign alone tells from another', () => {
  const ROOT = '/home/me/Loops'
  const [PLAIN, SHARP] = ['A', 'A#'].map((way) => `${ROOT}/${way}`)
  const files = ['A', 'A#'].flatMap((way, index) => [
    listed(`${way}/One.wav`, { number: 10 * index + 1 }),
    ...kicks(way, ['1', '2'], 10 * index + 2),
  ])
  const hostNow = (): ToolHost => hostOf({ library: libraryOf({ [ROOT]: files }) })
  /** What is out now: each folder with what it leaves in. */
  const outOf = async (host: ToolHost): Promise<unknown> =>
    (await keptIn(host)).map(({ id, except = [] }) => [id, ...except.map((unit) => unit.id)]).sort()

  it.each([PLAIN, SHARP])('is that of it alone, whether it is out or not: %s', async (path) => {
    const other = path === PLAIN ? SHARP : PLAIN
    const [own, others] = [path, other].map((each) => each.slice(ROOT.length + 1))
    const host = hostNow()
    await say(host, { reject: [PLAIN, SHARP] })
    await say(host, { allow: [path] })
    // The same call once more is of nothing that is out.
    expect(await say(host, { allow: [path] })).toBe(
      `The folder "${path}" is not rejected, so nothing was changed.`,
    )
    expect(await outOf(host)).toEqual([[others]])
    await say(host, { reject: [ROOT] })
    await say(host, { allow: [path] })
    expect(await outOf(host)).toEqual([['', own], [others]])
  })

  it.each(['', '/Kick #'])(
    'can come back in the call that rejects the other one: %j',
    async (end) => {
      const host = hostNow()
      const said = await say(host, { reject: [`${PLAIN}${end}`], allow: [`${SHARP}${end}`] })
      expect(said).toContain(`in "${SHARP}" is not rejected`.slice(end === '' ? 3 : 0))
      expect(await outOf(host)).toEqual([['A']])
      // Also where all that is around the two goes with it.
      await say(host, { reject: [ROOT], allow: [`${SHARP}${end}`] })
      expect(await outOf(host)).toEqual([['', 'A#'], ['A']])
    },
  )

  it.each(['', '/Kick #'])('is that of one that is gone, by the end of it too: %j', async (end) => {
    const before = hostNow()
    await say(before, { reject: [`${PLAIN}${end}`, `${SHARP}${end}`] })
    const host = { ...before, library: libraryOf({ [ROOT]: [] }) }
    await say(host, { allow: [`Loops/A#${end}`] })
    expect(await outOf(host)).toEqual([['A']])
  })

  it.each([PLAIN, SHARP])('is that of it alone with a slash at its end too: %s', async (path) => {
    const host = hostNow()
    await say(host, { reject: [`${path}/`] })
    expect(await outOf(host)).toEqual([[path.slice(ROOT.length + 1)]])
    await say(host, { allow: [`${path}/`] })
    expect(await outOf(host)).toEqual([])
  })

  it('is that of the one at the top of its disk where it begins there, and else of both', async () => {
    const roots = ['/Kits', '/home/me/Kits']
    const all = roots.map((root, index) => [root, kicks('Kicks', ['1'], index + 1)] as const)
    const host = hostOf({ library: libraryOf(Object.fromEntries(all)) })
    for (const asked of ['Kits/Kicks', '~/Kits/Kicks']) {
      const [wrong] = await wrongIn(host, { reject: [asked] })
      expect(wrong).toContain('is the name of 2 folders')
    }
    await say(host, { reject: ['/Kits/Kicks'] })
    expect(await keptIn(host)).toMatchObject([{ what: 'folder', within: '/Kits', id: 'Kicks' }])
    await say(host, { reject: ['/home/me/Kits/Kicks'] })
    const [wrong] = await wrongIn(host, { allow: ['Kits/Kicks'] })
    expect(wrong).toContain('is the name of 2 things that were rejected')
    await say(host, { allow: ['/Kits/Kicks'] })
    expect(await keptIn(host)).toMatchObject([{ within: '/home/me/Kits', id: 'Kicks' }])
  })

  it('is told by its name as well, and never by that of the other', async () => {
    const host = hostNow()
    await say(host, { reject: ['A'], whole: 'folder' })
    expect(await outOf(host)).toEqual([['A']])
    expect(await say(host, { allow: ['a#'] })).toContain(`The folder "${SHARP}" is not rejected`)
    expect(await wrongIn(host, { reject: ['A!'], whole: 'folder' })).toEqual([
      `"A!" is the name of no folder and of no sound. Nearest: "${PLAIN}", "${SHARP}".`,
    ])
  })

  it('is whole where its name has only signs, and never that of the folder around it', async () => {
    const pack = '/home/me/Pack'
    const its = ['_/One', 'Two'].map((name, index) => listed(`${name}.wav`, { number: index + 1 }))
    const host = hostOf({ library: libraryOf({ [pack]: its }) })
    await say(host, { reject: [pack] })
    await say(host, { allow: [`${pack}/_`] })
    expect(await outOf(host)).toEqual([['', '_']])
    for (const asked of [`${pack}/-`, `${pack}/__`, 'Pack/_', '_']) {
      await wrongIn(host, { allow: [asked] })
      await wrongIn(host, { reject: [asked], whole: 'folder' })
    }
    expect(await outOf(host)).toEqual([['', '_']])
  })
})

// --- A series ------------------------------------------------------------------------------------------------

describe('what every answer calls a series', () => {
  const DRUMS = `${PACKS}/Drums`
  const files = [
    ...kicks('Drums', ['1', '2', 'Round'], 1),
    ...kicks('Old Drums', ['7'], 7),
    ...kicks('Old Drums/Deep', ['8', '9'], 8),
    listed('Tuned/Tom G#2.wav', { number: 20 }),
    listed('Tuned/Tom A3.wav', { number: 21 }),
    // A sound that is called so but for the sign, and one of the package that is.
    listed('Drums/Kick.wav', { number: 22 }),
    listed('Fx/Swell 1.wav', { number: 23 }),
    // Two that are called by a number alone.
    ...['1', '2'].map((name, index) => listed(`Takes/${name}.wav`, { number: 24 + index })),
  ]
  const hostNow = (): ToolHost => hostOf({ library: libraryOf({ [PACKS]: files }) })
  const KICK = { what: 'series', within: PACKS, id: 'Drums', series: 'Kick #' }

  it.each<readonly [said: Said, kept: object]>([
    [{ reject: [`${DRUMS}/Kick #`] }, KICK],
    [{ reject: [`${DRUMS}/Kick #`], whole: 'series' }, KICK],
    [{ reject: ['Packs/Drums/Kick #'] }, KICK],
    [{ reject: ['Packs\\Drums\\Kick #'] }, KICK],
    [{ reject: ['packs/drums/KICK_#'] }, KICK],
    [
      { reject: ['Tom G##'], whole: 'series' },
      { what: 'series', id: 'Tuned', series: 'Tom G##' },
    ],
    [
      { reject: ['Swell #'], whole: 'series' },
      { what: 'series', id: 'Fx', series: 'Swell #' },
    ],
    [
      { reject: ['Takes/#'], whole: 'series' },
      { what: 'series', id: 'Takes', series: '#' },
    ],
  ])('rejects it and brings it back, also out of a folder: %j', async (said, kept) => {
    const host = hostNow()
    await say(host, { ...said, said: 'all alike' })
    expect(await keptIn(host)).toMatchObject([kept])
    await say(host, { allow: said.reject })
    expect(await keptIn(host)).toEqual([])
    await say(host, { reject: [PACKS], said: 'none of it' })
    await say(host, { allow: said.reject })
    expect(await keptIn(host)).toMatchObject([{ what: 'folder', except: [kept] }])
  })

  it('is not that of one with a minus before its number', async () => {
    const low = ['1', '2'].map((octave) =>
      listed(`Low/Bass C-${octave}.wav`, { number: 30 + Number(octave) }),
    )
    const host = hostOf({ library: libraryOf({ [PACKS]: low }) })
    await wrongIn(host, { reject: ['Bass C#'], whole: 'series' })
    await say(host, { reject: ['Bass C-#'], whole: 'series' })
    await wrongIn(host, { allow: [`${PACKS}/Low/Bass C#`] })
    expect(await keptIn(host)).toMatchObject([{ what: 'series', id: 'Low', series: 'Bass C-#' }])
  })

  it('is that of an instrument too, which lies where its recordings do', async () => {
    const host = hostOf({
      library: libraryOf({ [PACKS]: pianoNotes('Keys', 'Soft Piano 1', 60) }),
    })
    const SOFT = { what: 'series', within: PACKS, id: 'Keys', series: 'Soft Piano #' }
    await say(host, { reject: ['Soft Piano 1'], whole: 'series', said: 'soft' })
    await say(host, { reject: [`${PACKS}/Keys/Soft Piano #`], said: 'too soft' })
    expect(await keptIn(host)).toMatchObject([{ ...SOFT, why: 'too soft' }])
  })

  it('is that of several where it stands without a folder, and each is told by its path', async () => {
    const paths = ['Drums', 'Old Drums', 'Old Drums/Deep'].map((way) => `"${PACKS}/${way}/Kick #"`)
    expect(await wrongIn(hostNow(), { reject: ['Kick #'], whole: 'series' })).toEqual([
      `"Kick #" is the name of 3 series. Send the whole path of the one that is meant: ${paths[0]}, ${paths[1]} or ${paths[2]}.`,
    ])
  })

  it('is that of the folder before it, and of no other that has one called the same', async () => {
    const host = hostNow()
    await say(host, { reject: [`${DRUMS}/Kick #`], said: 'all alike' })
    expect(await say(host, { allow: ['Deep/Kick #'] })).toBe(
      `The series "Kick #" in "${PACKS}/Old Drums/Deep" is not rejected, so nothing was changed.`,
    )
    expect(await keptIn(host)).toMatchObject([KICK])
  })

  it.each(['NFC', 'NFD'] as const)(
    'is the same however a letter with its accent is written: %s',
    async (form) => {
      const own = listed('Keys/Flügel 1.wav'.normalize('NFD'), { number: 40 })
      const host = hostOf({ library: libraryOf({ [PACKS]: [own] }) })
      const called = 'Flügel #'.normalize(form)
      for (const asked of [own.found.id, called]) {
        await say(host, { reject: [asked], whole: 'series', said: 'all alike' })
        expect(await keptIn(host)).toHaveLength(1)
        await say(host, { allow: [called] })
        expect(await keptIn(host)).toEqual([])
      }
    },
  )

  it('is no drum of a kit, and says how the series is meant', async () => {
    expect(await wrongIn(hostNow(), { reject: ['Kick #'] })).toEqual([
      '"Kick #" is the name of no sound, and that of a series: "whole":"series" rejects all of it.',
    ])
  })

  it('comes back by its path before a sound that is called so, and that by the name alone', async () => {
    const own = listed('Drums/Kick #.wav', { number: 30 })
    const host = hostOf({ library: libraryOf({ [PACKS]: [...files, own] }) })
    for (const [asked, left] of [
      ['Packs/Drums/Kick #', 'sound'],
      ['Kick #', 'series'],
    ]) {
      await say(host, { reject: ['Kick 1'], whole: 'series' })
      await say(host, { reject: [madeId(30)] })
      await say(host, { allow: [asked] })
      expect(await keptIn(host), asked).toMatchObject([{ what: left }])
    }
  })

  it('is a sound first where one is called so', async () => {
    const own = listed('Drums/Kick #.wav', { number: 30 })
    const host = hostOf({ library: libraryOf({ [PACKS]: [...files, own] }) })
    const alone = { what: 'sound', id: madeId(30) }
    await say(host, { reject: [`${DRUMS}/Kick #`] })
    expect(await keptIn(host)).toMatchObject([alone])
    // Of a folder that is out it comes back alone as well, and not with the series.
    await say(host, { reject: [DRUMS] })
    await say(host, { allow: [`${DRUMS}/Kick #`] })
    expect(await keptIn(host)).toMatchObject([{ what: 'folder', except: [alone] }])
  })
})

// --- What several are called -----------------------------------------------------------------------------------

describe('a name that is only like what several are called', () => {
  const VOLUMES = [1, 2, 3, 4, 5, 6]
  const files = VOLUMES.flatMap((volume) => [
    ...kicks(`Vol. ${volume}/Kicks`, ['1', '2'], 10 * volume),
    listed(`Vol. ${volume}/Clap!.wav`, { number: 10 * volume + 5 }),
  ])
  const hostNow = (): ToolHost => hostOf({ library: libraryOf({ [PACKS]: files }) })
  /** What is told as near, in its order: a path that can stand in quotes, or an id that can have the name behind it. */
  const nearIn = (wrong: string): readonly string[] =>
    (/ Nearest: (.*)\.$/.exec(wrong)?.[1] ?? '')
      .split(', ')
      .map((each) => each.replace(/ \(".*"\)$/, '').replace(/"/g, ''))
  const pathIn = (volume: number, name: string): string => `${PACKS}/Vol. ${volume}/${name}`

  it.each([
    ['Vol 5/Kicks', 5],
    [`${PACKS}/Vol 5/Kicks`, 5],
    ['vol 6/kick', 6],
    // A letter can be wrong in it too, and the folder over those is one of their path as well.
    ['Vool 3/Kicks', 3],
    ['Pack/Vol. 4/Kick', 4],
    // Written in full, it is none that a name alone would be near to.
    ['Volume 5/Kicks', 5],
    [`${PACKS}/Volume 2/Kicks`, 2],
  ])(
    'is near to the one first whose folders are called most like it: %s',
    async (asked, volume) => {
      for (const whole of [undefined, 'folder'] as const) {
        const [wrong] = await wrongIn(hostNow(), { reject: [asked], whole })
        expect(nearIn(wrong)).toHaveLength(3)
        expect(nearIn(wrong)[0]).toBe(pathIn(volume, 'Kicks'))
      }
    },
  )

  it.each<readonly [said: Said, last: string, near: (volume: number) => string]>([
    [{ whole: 'folder' }, 'Kicks', (volume) => pathIn(volume, 'Kicks')],
    [{ whole: 'series' }, 'Kicks/Kick #', (volume) => pathIn(volume, 'Kicks/Kick #')],
    [{}, 'Clap!', (volume) => madeId(10 * volume + 5)],
  ])('is near to the same one of those that were rejected: %j, %s', async (said, last, near) => {
    const host = hostNow()
    await say(host, { ...said, reject: VOLUMES.map((volume) => pathIn(volume, last)) })
    for (const volume of [1, 3, 6]) {
      for (const folder of ['Vol', 'Volume']) {
        const [wrong] = await wrongIn(host, { allow: [`${folder} ${volume}/${last}`] })
        expect(nearIn(wrong), last).toHaveLength(3)
        expect(nearIn(wrong)[0], last).toBe(near(volume))
      }
    }
  })

  it('is near to each of them where it says nothing of a folder', async () => {
    const claps = VOLUMES.map((volume) => madeId(10 * volume + 5))
    const host = hostNow()
    const [wrong] = await wrongIn(host, { reject: ['Clapp'] })
    const near = nearIn(wrong)
    expect(claps.filter((each) => near.includes(each))).toHaveLength(3)
    await say(host, { reject: claps.slice(3) })
    const [none] = await wrongIn(host, { allow: ['Clapp'] })
    expect([...nearIn(none)].sort()).toEqual(claps.slice(3).sort())
  })

  it('is near to one by the folders that it lies in, and not by its own name once more', async () => {
    const files = [...kicks('Old/Loops', ['1'], 1), ...kicks('Loops/Loopy', ['1'], 2)]
    const host = hostOf({ library: libraryOf({ [PACKS]: files }) })
    const [wrong] = await wrongIn(host, { reject: ['Loops/Loopz'] })
    expect(nearIn(wrong)[0]).toBe(`${PACKS}/Loops/Loopy`)
  })

  it('is near to what lies in no folder first, where that is called most like it', async () => {
    const felts = [1, 2, 3].map((volume) => listed(`Vol. ${volume}/Felt.wav`, { number: volume }))
    const host = hostOf({ library: libraryOf({ [PACKS]: felts }) })
    await say(host, { reject: [madeId(1), madeId(2), madeId(3), 'felt-piano'] })
    const [wrong] = await wrongIn(host, { allow: ['Felt Pianu'] })
    expect(nearIn(wrong)).toEqual(['felt-piano', madeId(1), madeId(2)])
  })
})

describe('a name that is much like that of something that is out with others', () => {
  const NOTE_NAMES = ['C2', 'E2', 'G#2', 'C3', 'E3', 'G#3']
  const files = [
    ...pianoNotes('Attic', 'Old Piano', 100, NOTE_NAMES),
    ...kicks('Drums', ['1', '2', '3', '4'], 1),
  ]
  const said = (number: number, name: string): string => `${madeId(number)} ("${name}")`

  it.each<readonly [what: string, said: Said, asked: string, near: string]>([
    ['a folder', { reject: ['Attic'], whole: 'folder' }, 'Old Piano C1', said(100, 'Old Piano C2')],
    ['a series', { reject: ['Kick 1'], whole: 'series' }, 'Kick 5', said(1, 'Kick 1')],
    ['an instrument', { reject: ['Old Piano'] }, 'Old Piano C1', said(100, 'Old Piano C2')],
  ])('is told that one: with %s', async (_, no, asked, near) => {
    const host = hostOf({ library: libraryOf({ [PACKS]: files }) })
    await say(host, no)
    const nearest = async (): Promise<readonly string[]> => {
      const [wrong] = await wrongIn(host, { allow: [asked] })
      const [start, its] = wrong.replace(/\.$/, '').split(' Nearest: ')
      expect(start).toBe(`"${asked}" is the name of nothing that was rejected.`)
      return its.split(', ')
    }
    expect(await nearest()).toContain(near)
    // What is offered is not near to it.
    await say(host, { allow: [/"(.*)"/.exec(near)?.[1] ?? ''] })
    expect(await nearest()).not.toContain(near)
  })
})

describe('a name that is like nothing that was rejected', () => {
  it('is told some of what was all the same, up to three', async () => {
    const files = kicks('Drums', ['1', '2', '3', '4'], 1)
    const host = hostOf({ library: libraryOf({ [PACKS]: files }) })
    const all = files.map(({ found }) => found.id)
    await say(host, { reject: all })
    const [wrong] = await wrongIn(host, { allow: ['Blorptangle'] })
    const [start, near] = wrong.split(' Nearest: ')
    expect(start).toBe('"Blorptangle" is the name of nothing that was rejected.')
    const told = near.replace(/\.$/, '').split(', ')
    expect(told).toHaveLength(3)
    expect(all).toEqual(expect.arrayContaining(told.map((each) => each.split(' ')[0])))
  })
})

describe('a name that a refusal tells as near', () => {
  it('is taken as it is written there, in reject and in allow', async () => {
    const [piano, gate] = ['Piano F4', 'Low Gate'].map((name, i) => {
      const file = filed(`Mine/${name}.wav`, beep(60 + i))
      return { file, called: `${file.found.id} ("${name}")` }
    })
    const host = hostOf({ library: libraryOf({ [PACKS]: [piano.file, gate.file] }) })
    await host.works.keep(workOf('Low gate', 1, 'sound'), [beep(48)])
    const nearTo = async (said: Said): Promise<readonly string[]> => {
      const [wrong] = await wrongIn(host, said)
      return wrong.replace(/^.* Nearest: |\.$/g, '').split(', ')
    }
    const near = [
      ...(await nearTo({ reject: ['Piano F5'] })),
      ...(await nearTo({ reject: ['Low Gate!'] })),
    ]
    // Each kind there is: two of their own, an instrument, what was made here, and a preset.
    expect(near).toEqual(
      expect.arrayContaining([piano.called, gate.called, 'felt-piano', 'low-gate@1']),
    )
    expect(near.some((each) => each.includes(': '))).toBe(true)
    for (const each of near) {
      await say(host, { reject: [each], said: 'no' })
      const [{ id, preset }] = await keptIn(host)
      expect([id, `${id}: ${preset}`]).toContain(each.split(' (')[0])
      expect(await nearTo({ allow: ['Blorptangle'] })).toEqual([each])
      await say(host, { allow: [each] })
      expect(await keptIn(host), each).toEqual([])
    }
  })
})

describe('what several are called of which none was rejected', () => {
  const files = [...kicks('Drums', ['1', '2'], 1), ...kicks('Old/Drums', ['1', '3'], 11)]

  it.each([
    ['Drums', 'folders'],
    ['Kick #', 'series'],
  ])('is told once, with how many there are: %s', async (asked, kind) => {
    const host = hostOf({ library: libraryOf({ [PACKS]: files }) })
    expect(await say(host, { allow: [asked] })).toBe(
      `"${asked}" is the name of 2 ${kind}, and none of them is rejected, so nothing was changed.`,
    )
    expect(await keptIn(host)).toEqual([])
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
    ['drum-kit: felt kit: closed hat', OUT('its preset, "drum-kit: Felt kit"')],
    // By the preset alone, and as a person says it.
    ['Felt kit: closed hat', OUT('its preset, "drum-kit: Felt kit"')],
    ['the closed hat', OUT('the preset that they heard, such as "drum-kit: Felt kit"')],
    // An effect has a preset that is called so too.
    ['Muffled: closed hat', OUT('its preset, "drum-kit: Muffled"')],
    // One that the kit has not is none to be rejected.
    [
      'drum-kit: Nonsense: closed hat',
      OUT('the preset that they heard, such as "drum-kit: Felt kit"'),
    ],
  ])('is refused, with what to do instead: %s', async (asked, wrong) => {
    const host = hostOf()
    const said = 'that hi-hat is awful, never again'
    expect(await wrongIn(host, { reject: [asked], said })).toEqual([wrong])
    expect(await keptIn(host)).toEqual([])
    // What it names instead can be sent as it stands.
    const [, preset = ''] = /"drum-kit: ([^"]+)"\.$/.exec(wrong) ?? []
    await say(host, { reject: [`drum-kit: ${preset}`], said })
    expect(await keptIn(host)).toMatchObject([{ what: 'preset', id: 'drum-kit', preset }])
  })

  it('is one of a kit with effects behind it as well, which is rejected by its own id', async () => {
    const host = hostOf()
    const asked = 'drum-felt-small-room: closed hat'
    const [wrong] = await wrongIn(host, { reject: [asked], said: 'awful' })
    expect(wrong).toBe(
      '"closed hat" is one drum of a kit, and a kit is rejected whole. Keep their words with what they heard, in "wrong", and leave "closed hat" out of "steps". Or reject that kit, "drum-felt-small-room".',
    )
    await say(host, { reject: ['drum-felt-small-room'], said: 'awful' })
    expect(await keptIn(host)).toMatchObject([{ what: 'preset', preset: 'drum-felt-small-room' }])
  })

  it.each([
    ['Snare', 'Snare!', ''],
    ['Kick!', 'Kick', ''],
    ['Open Hat', 'Open Hat *', ''],
    ['the clap', 'Clap', ''],
    // A sound effect is called so as well.
    ['Click!', 'Click', ', ui-click'],
  ])(
    'is told after a sound of the library that is called so but for a sign: %s where there is %s',
    async (asked, name, others) => {
      const own = filed(`Mine/${name}.wav`, beep(48))
      const host = hostOf({ library: libraryOf({ [PACKS]: [own] }) })
      const drum = asked.replace('the ', '')
      const [wrong] = await wrongIn(host, { reject: [asked], said: 'never again' })
      expect(wrong).toContain(
        `"${asked}" is the name of no sound. Nearest: ${own.found.id} ("${name}")${others}. "${drum}" is also one drum of a kit, and a kit is rejected whole. Keep their words`,
      )
      expect(await keptIn(host)).toEqual([])
    },
  )

  it('is nothing else where its kit is written before it', async () => {
    const library = libraryOf({ [PACKS]: [listed('Mine/Snare!.wav', { number: 1 })] })
    const [wrong] = await wrongIn(hostOf({ library }), { reject: ['drum-kit: Snare'] })
    expect(wrong).toMatch(/^"Snare" is one drum of a kit, and a kit is rejected whole\. /)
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

  it.each<readonly [asked: string, told: string, kept: object]>([
    // In quotes stands what the instrument is called, or one of its presets.
    ['felt-piano "Felt Piano"', 'felt-piano: Felt', { what: 'instrument', id: 'felt-piano' }],
    ['felt-piano "Bare"', 'felt-piano: Bare', { what: 'preset', preset: 'Bare' }],
    ['felt-piano: "Bare"', 'felt-piano: Bare', { what: 'preset', preset: 'Bare' }],
  ])('means one thing wherever it is sent: %s', async (asked, told, kept) => {
    const host = hostOf()
    expect((await tried(host, [asked])).heard).toEqual([told])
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
