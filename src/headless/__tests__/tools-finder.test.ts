// What a part of a piece is played by, wherever it is: in the library, in a
// file, among what was made, in the bank of sound effects, or where plain words
// lead.

import { beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import {
  dying,
  harmonics,
  noise,
  RATE,
  shaped,
  tone,
} from '../../library/__tests__/fixtures/made-audio'
import { madeId } from '../../library/__tests__/made-sounds'
import { catalogueEntries } from '../catalogue'
import { inline, type Workers } from '../jobs'
import { type AskingPart, type FoundSound, type PartSound } from '../piece'
import { type RecordedSound } from '../piece/format'
import { type PieceReport } from '../report/types'
import { messageOf } from '../say'
import { recipeNamed, renderSound } from '../sound'
import { soundFinder } from '../tools/finder'
import { type ToolHost } from '../tools/host'
import { memoryWorks } from '../tools/memory-works'
import { say } from './rejections-support'
import { filed, hostOf, libraryOf, listed } from './tools-support'
import { workOf } from './works-cases'

// The first words that are asked load all that can be found by words.
vi.setConfig({ testTimeout: 30_000 })

const audioOf = (...channels: Float32Array[]): PlanarAudio => ({ channels, sampleRate: RATE })
/** A hit, and another one for each number. */
const hit = (seconds: number, number = 1): PlanarAudio =>
  audioOf(shaped(noise(seconds, 0.5, number), dying(seconds)))
const levelOf = (x: Float32Array): number => Math.sqrt(x.reduce((sum, v) => sum + v * v, 0))
/** How much of a sound is high: how far it goes from one sample to the next, beside how far it goes at all. */
const highIn = (x: Float32Array): number => levelOf(x.slice(1).map((v, n) => v - x[n])) / levelOf(x)
/** How far one sound is the other over again, however loud each is: 1 for the same one. */
const sameIn = (a: Float32Array, b: Float32Array): number =>
  Math.abs(a.reduce((sum, v, n) => sum + v * (b[n] ?? 0), 0)) / (levelOf(a) * levelOf(b))
/** What goes on as it is. */
const steady = (seconds: number, number = 1): PlanarAudio => audioOf(noise(seconds, 0.2, number))

const found = (host: Partial<ToolHost>, asked: string): Promise<FoundSound> =>
  soundFinder(hostOf(host)).find(asked)

async function taken(host: Partial<ToolHost>, asked: string): Promise<PartSound> {
  const its = await found(host, asked)
  if ('wrong' in its) throw new Error(its.wrong)
  return its.sound
}

function recordingOf({ plays }: PartSound): RecordedSound {
  if (plays.kind !== 'recording') throw new Error('it is no recording')
  return plays
}

/** A host with these files, and how often each was read for its samples. */
function withFiles(files: Readonly<Record<string, PlanarAudio>>) {
  const read: string[] = []
  const at = (place: string): PlanarAudio => {
    if (!Object.hasOwn(files, place)) throw new Error(`There is no file "${place}".`)
    return files[place]
  }
  const host: Partial<ToolHost> = {
    hearFile: (place) =>
      new Promise((resolve) => {
        resolve(filed(place, at(place)).found)
      }),
    openFile: (place) =>
      new Promise((resolve) => {
        read.push(place)
        resolve(at(place))
      }),
  }
  return { host, read }
}

describe('a sound of the library', () => {
  const deep = hit(0.5, 7)
  const library = libraryOf({
    '/music': [
      filed('Clean Drums/Kick 01.wav', deep),
      filed('Tape Drums/Kick 01.wav', hit(0.4, 8)),
      listed('Gone/Kick 09.wav', { number: 3 }),
    ],
  })

  it('is found by its id and by its name, and others of its name are told of', async () => {
    const { id } = filed('', deep).found
    const sound = await taken({ library }, id)
    expect(sound).toMatchObject({ id, name: 'Kick 01', content: id, role: 'kick' })
    expect((await recordingOf(sound).takes())[0]).toEqual(deep)

    expect(await found({ library }, 'Clean Drums/Kick 01')).toMatchObject({ sound: { id } })
    expect(await found({ library }, 'kick 01')).toMatchObject({
      sound: { name: 'Kick 01' },
      said: expect.stringContaining('2 sounds are called "kick 01"') as string,
    })
  })

  it('is found as every answer names it, with its name after its id', async () => {
    const own = libraryOf({ '/music': [filed('Thud 01.wav', deep)] })
    const its = await found({ library: own }, 'Thud @07')
    const [near = ''] = 'near' in its ? (its.near ?? []) : []
    expect(near).toBe(`${filed('', deep).found.id} ("Thud 01")`)
    // As what is near is told, and as a line of a list begins.
    for (const asked of [near, near.replace(/[()]/g, '')]) {
      const sound = await found({ library: own }, asked)
      expect(sound, asked).toMatchObject({ sound: { name: 'Thud 01' } })
      expect(sound, asked).not.toHaveProperty('said')
    }
    // One that is called so has the brackets in its name.
    const hard = libraryOf({ '/music': [filed('Thud ("Hard").wav', deep)] })
    expect(await taken({ library: hard }, 'Thud ("Hard")')).toMatchObject({ name: 'Thud ("Hard")' })
  })

  it('is found by what any of its files is called', async () => {
    const copies = ['Places/A copy of the glass.wav', 'Tones/Glass C4.wav']
    const own = libraryOf({ '/music': copies.map((path) => filed(path, deep)) })
    expect(await found({ library: own }, 'Glass C4')).toMatchObject({
      sound: { id: filed('', deep).found.id },
      said: '"Glass C4" is a file of what the library calls "A copy of the glass"',
    })
  })

  it('that is not where it was, and an id that nobody has, are refused', async () => {
    expect(await found({ library }, 'Kick 09')).toMatchObject({
      wrong: '"Kick 09" is not where it was',
    })
    expect(await found({ library }, madeId(99))).toMatchObject({
      wrong: `the library has nothing with the id ${madeId(99)}. find_sounds finds one by words, and add_sounds with the folder it lay in takes it in again`,
    })
    expect(await found({}, madeId(99))).toEqual({
      wrong: `${madeId(99)} is the id of a sound in a library, and there is none here`,
    })
  })

  it('can have a name that ends as the name of a version does', async () => {
    const files = [filed('Loops/kick @120.wav', deep), filed('Toms/Tom 7.wav', hit(0.4, 9))]
    const own = libraryOf({ '/music': files })
    const works = memoryWorks()
    const isOwn = async (asked: string): Promise<void> => {
      expect((await taken({ library: own, works }, asked)).id, asked).toBe(files[0].found.id)
    }
    for (const asked of ['kick @120', 'Loops/kick @120', 'Kick @120.wav']) await isOwn(asked)
    for (const title of ['Kick', 'Tom']) await works.keep(workOf(title, 1, 'sound'), [hit(0.2, 4)])
    await isOwn('kick @120')
    // A version that was made is meant before any other sound, and one that was not is no sound that has its number.
    expect((await taken({ library: own, works }, 'kick @1')).id).toBe('kick@1')
    expect(await found({ library: own, works }, 'tom@7')).toEqual({
      wrong: '"tom" has no version 7. It has version 1.',
      near: ['tom@1', `${files[1].found.id} ("Tom 7")`],
    })
  })

  it('is told of where it is like the name of a version that nothing has', async () => {
    // Under a beat of that tempo, so it is struck once in a folder of loops as well.
    const kick = filed('Loops/kick @120.wav', hit(0.4, 7))
    const own = libraryOf({ '/music': [kick] })
    const works = memoryWorks()
    await works.keep(workOf('Harbour at six', 1, 'sound'), [hit(0.2, 4)])
    // What was made is nothing like this one.
    expect(await found({ library: own, works }, 'kick @130')).toEqual({
      wrong: 'There is nothing named "kick @130".',
      near: [`${kick.found.id} ("kick @120")`],
    })
    expect(await found({ library: own, works }, 'harbor-at-six@2')).toEqual({
      wrong: 'There is nothing named "harbor-at-six@2".',
      near: ['harbour-at-six'],
    })
  })

  it('is looked for once it is known what lies in its folders now', async () => {
    const late = libraryOf({ '/music': [filed('Tom 4.wav', deep)] }, [])
    let looked = 0
    const refresh = async (): Promise<void> => {
      looked += 1
      await new Promise((resolve) => setTimeout(resolve, 20))
      await late.add('/music')
    }
    const finder = soundFinder(hostOf({ library: { ...late, refresh } }))
    const asked = await Promise.all(['Tom 4', 'tom 4.wav'].map((each) => finder.find(each)))
    expect(asked).toMatchObject([{ sound: { name: 'Tom 4' } }, { sound: { name: 'Tom 4' } }])
    expect(looked).toBe(1)
  })

  it("is in nobody's way where the library cannot be opened", async () => {
    const refresh = () => Promise.reject(new Error('it was written by a later version'))
    const closed = { library: { ...library, refresh } }
    expect(await found(closed, 'door-close')).toMatchObject({ sound: { id: 'door-close' } })
    expect(await found(closed, 'footsteps on gravel')).toMatchObject({
      sound: { id: 'footstep-gravel' },
    })
  })
})

describe('a file that is named by its place', () => {
  it('is played as what its name and its sound say it is', async () => {
    const { host, read } = withFiles({
      '~/Field/Rain/storm 02.wav': steady(5),
      'C:\\Drums\\Snare 3.wav': hit(0.3),
      './takes/hum.wav': audioOf(tone(2, 220)),
    })
    const rain = await taken(host, '~/Field/Rain/storm 02.wav')
    expect(rain).toMatchObject({ id: '~/Field/Rain/storm 02.wav', name: 'storm 02' })
    expect(recordingOf(rain)).toMatchObject({ loop: 'bed', seconds: 5 })
    expect(read).toEqual([])
    expect(await recordingOf(rain).takes()).toEqual([steady(5)])
    expect(await taken(host, 'C:\\Drums\\Snare 3.wav')).toMatchObject({ role: 'snare' })
    expect(recordingOf(await taken(host, './takes/hum.wav')).note).toBeCloseTo(57, 1)
  })

  it('is one with no ending to its name too, and its folder says what it does not', async () => {
    const { host } = withFiles({ '~/Old Disk/Snares/07': hit(0.3) })
    expect(await taken(host, '~/Old Disk/Snares/07')).toMatchObject({
      ...{ id: '~/Old Disk/Snares/07', name: '07', role: 'snare' },
    })
  })

  it('is the one of the library where that has it too', async () => {
    const file = filed('Field/rain.wav', steady(5))
    const { host } = withFiles({ '/elsewhere/untitled.wav': steady(5) })
    const its = { ...host, library: libraryOf({ '/music': [file] }) }
    expect(await found(its, '/elsewhere/untitled.wav')).toMatchObject({
      sound: { id: file.found.id, name: 'rain' },
      said: `"/elsewhere/untitled.wav" is in the library, as ${file.found.id}`,
    })
  })

  it('can lie beside the piece, once nothing in the library has its name', async () => {
    const { host } = withFiles({ 'kick.wav': hit(0.3), 'own/snare.wav': hit(0.2, 2) })
    const library = libraryOf({ '/music': [filed('Kick.wav', hit(0.4, 5))] })
    expect(await taken({ ...host, library }, 'kick.wav')).toMatchObject({ name: 'Kick' })
    expect(await taken(host, 'kick.wav')).toMatchObject({ id: 'kick.wav', role: 'kick' })
    expect(await taken({ ...host, library }, 'own/snare.wav')).toMatchObject({
      id: 'own/snare.wav',
    })
  })

  it('is refused in the words of whoever could not read it, and where no files are read', async () => {
    const { host } = withFiles({})
    for (const place of ['/nowhere/kick.wav', 'kick.wav']) {
      expect(await found(host, place)).toEqual({ wrong: `There is no file "${place}".` })
      expect(await found({}, place)).toEqual({
        wrong: `"${place}" is the place of a file, and no files are read here`,
      })
    }
  })
})

describe('something that was made', () => {
  const works = memoryWorks()
  const steps = [hit(0.3, 1), hit(0.5, 2), hit(0.4, 3)]
  const made = (title: string, number: number, over: JsonObject = {}) => {
    const work = workOf(title, number, 'sound')
    return { ...work, document: { ...work.document, ...over } }
  }

  beforeAll(async () => {
    await works.keep(made('Footstep', 1), [hit(0.2, 9)])
    await works.keep(made('Footstep', 2), steps)
    await works.keep(made('Footstep', 3), [...steps.slice(0, 2), hit(0.4, 4)])
    await works.keep(made('Drizzle', 1, { loop: true }), [steady(6)])
    const piece = { key: 'F# dorian', tempo: [90, 90], loop: true } as unknown as PieceReport
    const keep = async (title: string, its: PieceReport): Promise<void> => {
      const song = workOf(title, 1)
      await works.keep({ ...song, report: { ...song.report, piece: its } }, [steady((8 * 60) / 90)])
    }
    await keep('Tide', piece)
    await keep('Ebb', { ...piece, key: null, tempo: [90, 120] })
    await works.keep(made('Motor', 1, { loop: true }), [audioOf(tone(6, 110, harmonics(1, 3)))])
    await works.draft({ kind: 'sound', title: 'Squeak', document: {} })
  })

  it('is found by its name, and plays its variations in turn', async () => {
    const sound = await taken({ works }, 'footstep@2')
    expect(sound).toMatchObject({ id: 'footstep@2', name: 'Footstep' })
    const plays = recordingOf(sound)
    expect(plays).toMatchObject({ seconds: 0.5, loop: undefined })
    expect(await plays.takes()).toEqual(steps)
    const third = await taken({ works }, 'footstep@2-3')
    expect(third.id).toBe('footstep@2-3')
    expect(await recordingOf(third).takes()).toEqual([steps[2]])
  })

  it('is its newest version where none is named, and that is said', async () => {
    expect(await found({ works }, 'Footstep')).toMatchObject({
      sound: { id: 'footstep@3' },
      said: '"Footstep" is footstep@3',
    })
  })

  it('is known from another by all that it plays', async () => {
    const [second, third] = await Promise.all(
      ['footstep@2', 'footstep@3'].map((name) => taken({ works }, name)),
    )
    expect(second.content).not.toBe(third.content)
  })

  it('is known for what it is, and for whether something that was recorded is in it', async () => {
    const own = memoryWorks()
    const taped = [filed('Door.wav', hit(0.3)).found.id]
    await own.keep(made('Gate', 1), [hit(0.2)])
    await own.keep({ ...made('Door', 1), recordings: taped }, [hit(0.3)])
    const [plain, played] = [workOf('Tide', 1), workOf('Reel', 1)]
    const material = [{ code: 'material', parts: ['keys'] }] as const
    await own.keep({ ...plain, recordings: taped }, [steady(4)])
    await own.keep({ ...played, report: { ...played.report, unseen: material } }, [steady(4)])
    const madeAs = async (name: string) => (await taken({ works: own }, name)).made
    expect(await madeAs('gate@1')).toEqual({ as: 'sound effect', ofRecordings: false })
    expect(await madeAs('door@1')).toEqual({ as: 'sound effect', ofRecordings: true })
    // What tells the sounds of a piece from others is kept of what was computed too, and its report says what was recorded.
    expect(await madeAs('tide@1')).toEqual({ as: 'piece', ofRecordings: false })
    expect(await madeAs('reel@1')).toEqual({ as: 'piece', ofRecordings: true })
  })

  it('goes round as it was made to', async () => {
    for (const name of ['drizzle@1', 'motor@1']) {
      const sound = await taken({ works }, name)
      expect(sound.role).toBe('texture')
      expect(recordingOf(sound).loop).toBe('bed')
    }
    const { seconds, loop } = recordingOf(await taken({ works }, 'tide@1'))
    expect(loop).toMatchObject({ seconds, tempo: 90, beats: 8, key: { root: 4, mode: 'major' } })
    // Its beats are not all of one length, so nothing says how it would fit another piece.
    expect(recordingOf(await taken({ works }, 'ebb@1')).loop).not.toMatchObject({ tempo: 90 })
  })

  it('rings on when it is struck again where it is a cymbal, and is struck in one way', async () => {
    const own = memoryWorks()
    const of = async (title: string, layer: JsonObject, over: JsonObject = {}) => {
      const document = { title, layers: { it: layer }, ...over }
      await own.keep({ ...workOf(title, 1, 'sound'), document }, [hit(0.5)])
      return recordingOf(await taken({ works: own }, title))
    }
    const ride = await of('My ride', { kind: 'cymbal', size: 0.9 })
    expect(ride).toMatchObject({ ringsOn: true, seconds: 0.5 })
    expect(ride).not.toHaveProperty('struck')
    expect(await of('My gate', { kind: 'struck' })).not.toHaveProperty('ringsOn')
    // What goes round has no end that it could ring to.
    const rolls = await of('My roll', { kind: 'cymbal' }, { loop: true, seconds: 2 })
    expect(rolls).not.toHaveProperty('ringsOn')
  })

  it('has no note where it is a cymbal, and keeps that of a bell which is laid over one', async () => {
    const own = memoryWorks()
    const of = async (title: string, layers: JsonObject, over: JsonObject = {}) => {
      const document = { title, layers, ...over }
      await own.keep({ ...workOf(title, 1, 'sound'), document }, [hit(0.5)])
      return recordingOf(await taken({ works: own }, title))
    }
    const plate = { kind: 'cymbal', size: 0.9 }
    expect(await of('My plate', { plate })).toHaveProperty('isCymbal', true)
    const [stick, bell] = [{ kind: 'burst' }, { kind: 'struck', pitch: 'A5' }]
    expect(await of('My stick', { plate, stick })).toHaveProperty('isCymbal', true)
    expect(await of('My roll', { plate }, { loop: true, seconds: 2 })).toHaveProperty('isCymbal')
    const both = await of('My bell', { plate, bell })
    expect(both).toHaveProperty('ringsOn', true)
    expect(both).not.toHaveProperty('isCymbal')
    expect(await of('My gate', { bell })).not.toHaveProperty('isCymbal')
  })

  it('is taken for a piece only under the name of a version', async () => {
    const own = filed('Tide.wav', steady(4, 5))
    const library = libraryOf({ '/music': [own] })
    expect((await taken({ works, library }, 'Tide')).id).toBe(own.found.id)
    expect((await taken({ works, library }, 'tide@1')).id).toBe('tide@1')
  })

  it('is left for what has a sound, where there is only a draft of it', async () => {
    const own = filed('Squeak.wav', hit(0.2, 6))
    const library = libraryOf({ '/music': [own] })
    expect((await taken({ works, library }, 'Squeak')).id).toBe(own.found.id)
  })

  it('is refused where it has no sound, or is not there', async () => {
    expect(await found({ works }, 'squeak@draft')).toEqual({
      wrong:
        '"squeak@draft" has no sound: a draft is a document alone. Make it, and ask for the version it becomes.',
    })
    expect(await found({ works }, 'footstep@7')).toMatchObject({
      wrong: '"footstep" has no version 7. It has versions 1 to 3.',
      near: ['footstep@3', 'footstep@2', 'footstep@1'],
    })
  })

  it('is near to a name that nothing has where it would be played, as it is written for that', async () => {
    const works = memoryWorks()
    for (const kind of ['sound', 'piece'] as const) {
      await works.draft({
        kind,
        title: `Slip string ${kind === 'sound' ? 'base' : 'bass'}`,
        document: {},
      })
    }
    // In a layer of a sound effect a name is a name, and nothing that its words would find.
    const near = async (asked: string, namesAreNames: boolean): Promise<readonly string[]> => {
      const its = await soundFinder(hostOf({ works }), { namesAreNames }).find(asked)
      return 'near' in its ? (its.near ?? []) : []
    }
    const asked = ['sting-bass', 'sting-bass@2', 'slip-string-base@2']
    for (const name of asked) {
      expect((await near(name, false)).join(), name).not.toContain('slip-string-bas')
    }
    // A sound effect is played by its name. That of a piece is no sound, and a version of it is.
    await works.keep(workOf('Slip string brass', 1, 'sound'), [hit(0.2, 4)])
    for (const number of [1, 2]) await works.keep(workOf('Slip string basso', number), [hit(0.3)])
    for (const name of asked.slice(0, 2)) {
      for (const namesAreNames of [false, true]) {
        const made = (await near(name, namesAreNames)).filter((each) => each.startsWith('slip-'))
        expect(made.sort(), name).toEqual(['slip-string-basso@2', 'slip-string-brass'])
        for (const each of made) {
          const { id } = await taken({ works }, each)
          expect(id).toBe(each.includes('@') ? each : `${each}@1`)
        }
      }
    }
  })

  it('is near to such a name behind as many drafts as an answer has names, which are nearer', async () => {
    const works = memoryWorks()
    await works.keep(workOf('String brass', 1, 'sound'), [hit(0.2)])
    for (const title of ['Sting basa', 'Sting basc', 'Sting basd', 'Sting base']) {
      await works.draft({ kind: 'sound', title, document: {} })
    }
    for (const asked of ['sting-bass', 'sting-bass@1']) {
      for (const namesAreNames of [false, true]) {
        const its = await soundFinder(hostOf({ works }), { namesAreNames }).find(asked)
        const near = 'near' in its ? (its.near ?? []) : []
        expect(
          near.filter((each) => /^str?ing-/.test(each)),
          asked,
        ).toEqual(['string-brass'])
      }
    }
  })
})

describe('a sound effect of the bank', () => {
  /** Workers that count what they do. */
  const counting = () => {
    const done: Record<string, number> = {}
    const workers: Workers = {
      width: 1,
      run: (name, input, run) => {
        done[name] = (done[name] ?? 0) + 1
        return inline.run(name, input, run)
      },
    }
    return { done, workers }
  }

  it('is another take at each stroke, and is made once', async () => {
    const { done, workers } = counting()
    const first = await taken({ workers }, 'footstep-wood')
    expect(first).toMatchObject({ id: 'footstep-wood' })
    const takes = await recordingOf(first).takes()
    expect(done.sound).toBe(takes.length)
    expect(takes.length).toBeGreaterThanOrEqual(4)
    const recipe = recipeNamed('footstep-wood')?.recipe
    if (!recipe) throw new Error('the bank has no such recipe')
    expect(takes[1]).toEqual(await renderSound(recipe, { variation: 1 }))

    // Another piece knows what it is at once, and has it made again where it plays it.
    const again = await taken({ workers }, 'footstep-wood')
    expect(again).toMatchObject({ content: first.content, name: first.name })
    expect(done.sound).toBe(takes.length)
    expect(await recordingOf(again).takes()).toEqual(takes)
    // It was asked for by its own name.
    expect(await found({ workers }, 'footstep-wood')).not.toHaveProperty('said')
  })

  it('is no recording, as a file or a sound of the library is', async () => {
    const effect = { as: 'sound effect', ofRecordings: false }
    for (const id of ['switch-flick', 'cat-purr'])
      expect((await taken({}, id)).made, id).toEqual(effect)
    const { host } = withFiles({ './door.wav': hit(0.3) })
    expect((await taken(host, './door.wav')).made).toBeUndefined()
    const library = libraryOf({ '/music': [filed('Kick 01.wav', hit(0.4))] })
    expect((await taken({ library }, 'Kick 01')).made).toBeUndefined()
  })

  it('that goes round is one take, for as long as it is wanted', async () => {
    const { done, workers } = counting()
    const purr = await taken({ workers }, 'cat-purr')
    expect(purr.role).toBe('texture')
    expect(recordingOf(purr).loop).toBe('bed')
    expect(await recordingOf(purr).takes()).toHaveLength(1)
    expect(done.sound).toBe(1)
  })

  it('that could not be made is tried again', async () => {
    const broken: Workers = {
      width: 1,
      run: () => {
        throw new Error('out of memory')
      },
    }
    await expect(found({ workers: broken }, 'door-knock')).rejects.toThrow('out of memory')
    const knock = await taken({}, 'door-knock')
    expect(knock.id).toBe('door-knock')
    // Nothing in this one says how many of it there are.
    expect(await recordingOf(knock).takes()).toHaveLength(4)
  })

  it('that is a cymbal is struck as written, softly and fully, and each four times', async () => {
    const splash = await taken({}, 'splash-cymbal')
    expect(splash.role).toBe('hats')
    const { struck = [], takes } = recordingOf(splash)
    expect(struck).toEqual([0.7, 0.4, 1].flatMap((each) => [each, each, each, each]))
    const made = await takes()
    expect(made).toHaveLength(struck.length)
    // How much of a take is high, and how loud it is: a soft one is dark, and no softer by itself.
    const [bright, loud] = [highIn, levelOf].map((of) =>
      [0, 4, 8].map((from) => made.slice(from, from + 4).map(({ channels }) => of(channels[0]))),
    )
    const [written, soft, full] = bright
    expect(Math.max(...soft)).toBeLessThan(Math.min(...written))
    expect(Math.max(...written)).toBeLessThan(Math.min(...full))
    expect(Math.max(...loud.flat()) / Math.min(...loud.flat())).toBeLessThan(1.5)
    // And none of them is another one, struck harder.
    const begins = made.map(({ channels }) => channels[0].slice(0, 0.3 * 48_000))
    const same = begins.flatMap((one, n) => begins.slice(n + 1).map((other) => sameIn(one, other)))
    expect(Math.max(...same)).toBeLessThan(0.6)
  })

  it('that is a cymbal rings on when it is struck again, as nothing else does', async () => {
    const { done, workers } = counting()
    const door = recordingOf(await taken({}, 'door-knock'))
    expect(door).not.toHaveProperty('ringsOn')
    expect(door).not.toHaveProperty('struck')
    // Two mallets roll on this one, so it comes in one strength, and rings on as the others do.
    const swell = recordingOf(await taken({ workers }, 'cymbal-swell'))
    expect(swell).toMatchObject({ ringsOn: true, isCymbal: true })
    expect(swell).not.toHaveProperty('struck')
    expect(done.sound).toBe(4)
  })
})

describe('an instrument of the package with one of its presets', () => {
  it('is found as a person writes the two and as an answer does, and nothing is said of it', async () => {
    const presets = catalogueEntries().flatMap(({ kind, id, preset }) =>
      kind === 'sound' && preset !== undefined ? [{ id, preset }] : [],
    )
    expect(presets.length).toBeGreaterThan(1000)
    const finder = soundFinder(hostOf())
    const others: string[] = []
    for (const { id, preset } of presets) {
      for (const asked of [`${id}: ${preset}`, `${id} with the preset "${preset}"`]) {
        const its = await finder.find(asked)
        const isIt = 'sound' in its && its.sound.id === id && its.preset === preset
        if (!isIt || its.said !== undefined) others.push(asked)
      }
    }
    // One of a pack is called so too, and a piece plays that one.
    expect(others).toEqual(['clarinet: From nothing'])
  })

  it('is found by the name of the preset alone too, and what is said of that is taken with nothing to say', async () => {
    for (const [asked, id, preset] of [
      ['Driven grand', 'felt-piano', 'Driven grand'],
      ['warm-pad', 'ember', 'Warm pad'],
    ]) {
      const written = `${id}: ${preset}`
      expect(await found({}, asked)).toMatchObject({
        ...{ sound: { id }, preset },
        said: `"${asked}" is a preset of ${id}, which was taken with it: write "${written}"`,
      })
      const again = await found({}, written)
      expect(again).toMatchObject({ sound: { id }, preset })
      expect(again).not.toHaveProperty('said')
    }
  })

  it('is no words, which a sound of the library could meet', async () => {
    const note = audioOf(shaped(tone(1, 220, harmonics(1, 2)), dying(1)))
    const library = libraryOf({ '/music': [filed('Keys/Accordion Organ.wav', note)] })
    expect(await taken({ library }, 'an accordion organ')).toMatchObject({
      name: 'Accordion Organ',
    })
    for (const asked of [
      'organ: Accordion',
      'Organ: accordion',
      'organ with the preset "Accordion"',
    ]) {
      expect(await found({ library }, asked)).toMatchObject({
        sound: { id: 'organ' },
        preset: 'Accordion',
      })
    }
  })

  it('is none where the preset is that of an effect, though a sound has the id of that too', async () => {
    const its = await found({}, 'overtone-singer: Overtone melody')
    expect(its).toMatchObject({
      sound: { id: 'overtone-singer' },
      said: expect.stringContaining(
        '"overtone-singer: Overtone melody" is the name of no sound',
      ) as unknown,
    })
    expect(its).not.toHaveProperty('preset')
  })
})

describe('plain words', () => {
  const voice = audioOf(shaped(tone(1, 220, harmonics(1, 2)), dying(1)))
  const library = libraryOf({
    '/music': [
      filed('Drums/Snare Dusty.wav', hit(0.3, 2)),
      filed('Loops/Dusty snare loop 90bpm.wav', hit((8 * 60) / 90, 3)),
      filed('Grooves/Smoky groove loop 80bpm.wav', hit((8 * 60) / 80, 4)),
      listed('Drums/Snare Dusty Away.wav', { number: 4 }),
      filed('Brass/Trombone C3.wav', audioOf(tone(1, 130.81, harmonics(1, 4)))),
      filed('Voices/Vox 12.wav', voice),
    ],
  })

  it('take what a person has before what ships with the engine', async () => {
    const its = await found({ library }, 'a dusty snare')
    const { id } = filed('', hit(0.3, 2)).found
    expect(its).toMatchObject({
      sound: { id },
      said: `"a dusty snare" is the name of no sound, and the nearest to it in the library was taken: ${id} ("Snare Dusty")`,
    })
    expect(await found({}, 'a dusty snare')).not.toMatchObject({ sound: { id } })
  })

  it('take the next nearest where the nearest is not where it was', async () => {
    const knock = filed('Knocks/Snare Knock Two.wav', hit(0.2, 11))
    const gone = ['One', 'Three'].map((name, index) =>
      listed(`Knocks/Snare Knock ${name}.wav`, { number: 40 + index }),
    )
    const knocks = libraryOf({ '/music': [gone[0], knock, gone[1]] })
    const asked = 'a snare knock'
    const [nearest] = (await knocks.search({ text: asked, limit: 1 })).hits
    expect(gone.map(({ found: { id } }) => id)).toContain(nearest.entry.id)
    expect(await found({ library: knocks }, asked)).toMatchObject({
      sound: { id: knock.found.id },
    })
  })

  it('are the name of what ships where they have a slip in it, though a person has what is like them', async () => {
    const held = filed('Strings/String Ensemble C3.wav', audioOf(tone(2, 130.8)))
    const own = libraryOf({ '/music': [held] })
    expect(await taken({ library: own }, 'a string')).toMatchObject({ id: held.found.id })
    expect(await found({ library: own }, 'string-bas')).toMatchObject({
      sound: { id: 'string-bass' },
      said: '"string-bas" is the name of no sound, and the nearest to it was taken: string-bass',
    })
  })

  it('are a name and no wish where a dash holds them together, and lead nowhere unless it has a slip in it', async () => {
    for (const asked of ['own-kick-c2', 'own_hat', 'Lab.Hooves']) {
      const words = asked.replace(/[-_.]/g, ' ')
      const { id } = await taken({}, words)
      expect(await found({}, asked)).toMatchObject({
        wrong: expect.stringContaining(
          `there is no sound "${asked}" here. One that was made in another folder is named by the place of its file. As words, "${words}" would find ${id}`,
        ) as string,
      })
    }
    expect(await taken({}, 'felt-pino')).toMatchObject({ id: 'felt-piano' })
  })

  it('are words still where a dash holds them together and what they lead to has each of them', async () => {
    const bell = filed('Bells/Tower Bell Close.wav', voice)
    const own = libraryOf({ '/music': [bell] })
    const { id } = bell.found
    expect(await found({ library: own }, 'tower-bell')).toMatchObject({
      sound: { id },
      said: `"tower-bell" is the name of no sound, and the nearest to it in the library was taken: ${id} ("Tower Bell Close")`,
    })
    expect(await found({ library: own }, 'tower-bell-c2')).toHaveProperty('wrong')
    // It is read as that word with an ending, and not as one with a slip in it.
    expect(await taken({ library: own }, 'felt-pianoo')).toMatchObject({ id: 'felt-piano' })
  })

  it('are a name all the same in a layer that is recorded, though a sound has each of them', async () => {
    const bell = filed('Bells/Tower Bell Close.wav', voice)
    const { id } = bell.found
    const finder = soundFinder(hostOf({ library: libraryOf({ '/music': [bell] }) }), {
      namesAreNames: true,
    })
    expect(await finder.find('tower-bell')).toMatchObject({
      wrong: expect.stringContaining(
        `there is no sound "tower-bell" here. One that was made in another folder is named by the place of its file. As words, "tower bell" would find ${id}`,
      ) as string,
    })
    expect(await finder.find('tower bell')).toMatchObject({ sound: { id } })
  })

  it('that are one name are told the sound of their own that is spelled most like it, unless it was rejected', async () => {
    const hooves = filed('Field/lab-hooves-01.wav', voice)
    const ladder = filed('Glass/Glass_Ladder.wav', hit(0.2, 5))
    const host = hostOf({ library: libraryOf({ '/music': [hooves, ladder] }) })
    const { id } = hooves.found
    const near = async (
      namesAreNames: boolean,
      asked = 'lab-hoves-01',
    ): Promise<readonly string[] | undefined> => {
      const its = await soundFinder(host, { namesAreNames }).find(asked)
      return 'wrong' in its ? its.near : undefined
    }
    for (const isLayer of [false, true]) {
      expect(await near(isLayer)).toContain(`${id} ("lab-hooves-01")`)
    }
    // Its words find this one as well, and it is told once.
    const those = await near(true, 'Glass_Ladders')
    expect(those?.filter((each) => each.includes('Ladder'))).toEqual([
      `${ladder.found.id} ("Glass_Ladder")`,
    ])
    await say(host, { reject: [id], said: 'too wet' })
    for (const isLayer of [false, true]) {
      expect((await near(isLayer))?.join()).not.toContain('hooves')
    }
  })

  it('are words still where a dash holds them together and each of them says something of a sound', async () => {
    for (const asked of ['dark-pad', 'deep-kick', 'hand_drum', 'Electric-Bass']) {
      const { id } = await taken({}, asked.replace(/[-_]/, ' '))
      expect(await found({}, asked)).toMatchObject({
        sound: { id },
        said: expect.stringContaining(
          `"${asked}" is the name of no sound, and the nearest to it was taken: ${id}`,
        ) as string,
      })
    }
    // One that says nothing is enough: somebody has called something so.
    for (const asked of ['my-warm-pad', 'deep-kick-2', 'main_drum']) {
      expect(await found({}, asked)).toHaveProperty('wrong')
    }
  })

  it('that are one name lead to what ships where they have a slip in it, and else nowhere', async () => {
    const named = (asked: string): Promise<FoundSound> =>
      soundFinder(hostOf({ library })).find(asked)
    for (const [asked, meant] of [
      ['string-bas', 'string-bass'],
      ['tape-orchestr', 'tape-orchestra'],
      // All of these words are words, and the first of the two is looked for by what it ends in.
      ['fluttering-times', 'fluttering-tines'],
      ['trainn-horn', 'train-horn'],
      // A preset of an instrument is called "Wood knock" as well.
      ['woodd-knock', 'wood-knock'],
    ]) {
      expect(await named(asked)).toMatchObject({
        sound: { id: meant },
        said: `"${asked}" is the name of no sound, and the nearest to it was taken: ${meant}`,
      })
    }
    // Made in another folder, say. As words it is nearest to a kit.
    expect(await named('own-kick-c2')).toMatchObject({
      wrong: expect.stringMatching(/^there is no sound "own-kick-c2" here\. /) as string,
    })
    expect(await named('own kick c2')).toHaveProperty('sound')
  })

  it('are no sound where they are the id of an effect, which is said', async () => {
    const hiss = filed('Tape/Tape hiss 01.wav', steady(4))
    const own = libraryOf({ '/music': [hiss] })
    for (const asked of ['tape', 'Shimmer', 'gate', 'tape-loop', 'held-strings']) {
      for (const host of [{}, { library: own }]) {
        expect(await found(host, asked), asked).toMatchObject({
          wrong: `${asked.toLowerCase()} is an effect and no sound: it goes into "effects"`,
        })
      }
    }
    // What the words would find is named beside it, and is had by its own name: a sound of the
    // person's before any other, and a recipe as well as an instrument.
    for (const [host, asked, first] of [
      [{}, 'bowls', 'temple-bowl-hall'],
      [{}, 'gate', 'door-creak'],
      [{}, 'howl', 'wolf-howl'],
      [{ library: own }, 'tape', `${hiss.found.id} ("Tape hiss 01")`],
    ] as const) {
      const refused = await found(host, asked)
      expect('near' in refused && refused.near?.at(0), asked).toBe(first)
    }
    // Several words with no dash are a wish.
    expect(await taken({}, 'held strings')).toMatchObject({ id: 'string-held-in-air' })
  })

  it('are a sound though an effect is called so, where one has that very name', async () => {
    for (const [asked, id] of [
      ['swell', 'swell'],
      ['far-shore', 'far-shore-noise'],
      ['evening-flock', 'flock'],
    ]) {
      expect(await taken({}, asked), asked).toMatchObject({ id })
    }
    const tape = filed('Noises/Tape.wav', steady(4))
    const own = libraryOf({ '/music': [tape] })
    expect(await taken({ library: own }, 'tape')).toMatchObject({ id: tape.found.id })
  })

  it('are one name in any writing, with the signs that stand over and under its letters', async () => {
    // The accent stands by itself, as some systems write the names of files.
    const asked = 'cl\u00e9-kick'.normalize('NFD')
    const { id } = await taken({}, asked.replace('-', ' '))
    expect(await found({}, asked)).toMatchObject({
      wrong: expect.stringContaining(
        `there is no sound "${asked}" here. One that was made in another folder is named by the place of its file. As words, "${asked.replace('-', ' ')}" would find ${id}`,
      ) as string,
    })
  })

  it('are what a person has where that has all of them, though a name that ships is a letter away', async () => {
    const held = filed('Keys/Cream piano C4.wav', audioOf(tone(2, 261.6)))
    const own = libraryOf({ '/music': [held] })
    expect(await taken({ library: own }, 'cream piano')).toMatchObject({ id: held.found.id })
    // Whoever has none of it is led to the name.
    expect(await found({ library }, 'cream piano')).toMatchObject({ preset: 'Creak piano' })
  })

  it('take a loop only where they ask for one', async () => {
    expect(await found({ library }, 'dusty snare loop at 90 bpm')).toMatchObject({
      sound: { name: 'Dusty snare loop 90bpm' },
    })
    // A groove goes round, whether or not they say so.
    expect(await found({ library }, 'a smoky groove')).toMatchObject({
      sound: { name: 'Smoky groove loop 80bpm' },
    })
  })

  it('take what they name at whatever note it is, since a part plays it at its own', async () => {
    const played = (path: string, hz: number) =>
      filed(path, audioOf(shaped(tone(1, hz, harmonics(1, 4)), dying(1))))
    const horn = played('Brass/French Horn C3.wav', 130.81)
    const trombone = played('Brass/Trombone G3.wav', 196)
    const horns = libraryOf({ '/music': [horn, trombone] })
    expect(await found({ library: horns }, 'a trombone in C')).toMatchObject({
      sound: { id: trombone.found.id },
    })
    // One that is at the note is nearer all the same.
    const other = played('Brass/Trombone C3.wav', 130.7)
    const both = libraryOf({ '/music': [horn, trombone, other] })
    expect(await found({ library: both }, 'a trombone in C')).toMatchObject({
      sound: { id: other.found.id },
    })
    // Nor is one left for its key that no more than a folder tells.
    const choir = played('Choirs/Lines/Alder Gmaj.wav', 196)
    const choirs = libraryOf({ '/music': [choir] })
    expect(await found({ library: choirs }, 'a choir in E flat minor')).toMatchObject({
      sound: { id: choir.found.id },
    })
  })

  it('take a loop in the key that they name, since it plays by itself', async () => {
    const goesOn = (path: string, hz: number) => filed(path, audioOf(tone(4, hz, harmonics(1, 4))))
    const other = goesOn('Pad Loops/Warm Pad Loop 120 F#min.wav', 185)
    const its = goesOn('Pad Loops/Pad Loop 120 Cmin.wav', 130.81)
    const loops = libraryOf({ '/music': [other, its] })
    expect(await found({ library: loops }, 'a warm pad loop in C minor')).toMatchObject({
      sound: { id: its.found.id },
    })
  })

  it('that name no kind of sound are met by what a person has that is called so', async () => {
    const field = libraryOf({
      '/music': [
        filed('Field/Dumpster.wav', hit(0.6, 21)),
        filed('Field/Turnstile Click 02.wav', hit(0.2, 22)),
        filed('Keys/Warm Keys.wav', voice),
      ],
    })
    expect(await found({ library: field }, 'a dumpster')).toMatchObject({
      sound: { name: 'Dumpster' },
    })
    expect(await found({ library: field }, 'the turnstile')).toMatchObject({
      sound: { name: 'Turnstile Click 02' },
    })
    // How it is to be is not what it is called.
    expect(await found({ library: field }, 'something warm')).not.toMatchObject({
      sound: { name: 'Warm Keys' },
    })
  })

  it('are met by what ships where the library has only something of the same kind', async () => {
    expect(await found({ library }, 'french horn')).toMatchObject({ sound: { id: 'horns' } })
  })

  it('are met by a sound effect where that is nearer than any instrument', async () => {
    expect(await found({ library }, 'footsteps on gravel')).toMatchObject({
      sound: { id: 'footstep-gravel' },
      said: '"footsteps on gravel" is the name of no sound, and the nearest to it was taken: footstep-gravel',
    })
  })

  it.each<[text: string, inPiece: string, alone: string]>([
    ['crash', 'Crash cymbal', 'Car crash'],
    ['a splash', 'Splash cymbal', 'Small splash'],
    // The car is the longer of the two, and is tagged as metal, which is not what was asked first.
    ['a long crash', 'Crash cymbal', 'Car crash'],
    ['metal crash', 'Crash cymbal', 'Car crash'],
    // A slip in it changes nothing.
    ['crahs', 'Crash cymbal', 'Car crash'],
    // What is named beside it says which it is, and so does a whole name.
    ['crash cymbal', 'Crash cymbal', 'Crash cymbal'],
    ['crash of a car', 'Car crash', 'Car crash'],
    ['water splash', 'Small splash', 'Small splash'],
    ['splash in a pool', 'Big splash', 'Big splash'],
    ['big splash', 'Big splash', 'Big splash'],
  ])(
    'that are "%s" lead a part of a piece to %s, and by themselves to %s',
    async (text, ...its) => {
      // Which one it is is known before it is made, so none of them is made for this.
      const workers: Workers = {
        width: 1,
        run: (_, input) => {
          throw new Error((input as { recipe: { title: string } }).recipe.title)
        },
      }
      const led = async (part?: AskingPart): Promise<string> => {
        try {
          const answer = await soundFinder(hostOf({ workers })).find(text, part)
          // It is known already where another test had it made.
          return 'sound' in answer ? answer.sound.name : answer.wrong
        } catch (error) {
          return messageOf(error)
        }
      }
      const [inPiece, alone] = its
      expect(await led({})).toBe(inPiece)
      expect(await led({ role: 'hats' })).toBe(inPiece)
      expect(await led()).toBe(alone)
      // Far behind a piece lies what is heard in a place.
      expect(await led({ role: 'texture' })).toBe(alone)
    },
  )

  it('are met by an instrument where that is nearer than any sound effect', async () => {
    expect(await found({}, 'static')).toMatchObject({ sound: { id: 'shortwave' } })
  })

  it('that nothing meets are refused, with the nearest of all there is', async () => {
    expect(await found({ library }, 'blorptangle')).toMatchObject({
      wrong: 'there is no sound "blorptangle" here',
    })
    // A cork that pops is not near enough to be taken for it unasked.
    expect(await found({}, 'pops')).toHaveProperty('wrong')
    const its = await found({ library }, 'acapella')
    const { id } = filed('', voice).found
    expect(its).toMatchObject({ wrong: 'there is no sound "acapella" here' })
    const near = 'near' in its ? (its.near ?? []) : []
    expect(near[0]).toBe(`${id} ("Vox 12")`)
    expect(near.filter((each) => each.startsWith('lib:'))).toHaveLength(1)
  })

  it('that are nearly the name of something that was made are told it first, and of nothing else that was', async () => {
    const works = memoryWorks()
    for (const title of ['Blorptango', 'Rain on tin']) {
      await works.keep(workOf(title), [hit(0.3)])
    }
    const its = await found({ library, works }, 'blorptangle')
    const near = 'near' in its ? (its.near ?? []) : []
    expect(near[0]).toBe('blorptango@1')
    expect((await taken({ library, works }, near[0])).id).toBe(near[0])
    expect(near.join()).not.toContain('rain-on-tin')
  })
})
