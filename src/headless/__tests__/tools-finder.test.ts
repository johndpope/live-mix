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
import { type FoundSound, type PartSound } from '../piece'
import { type RecordedSound } from '../piece/format'
import { type PieceReport } from '../report/types'
import { recipeNamed, renderSound } from '../sound'
import { soundFinder } from '../tools/finder'
import { type ToolHost } from '../tools/host'
import { memoryWorks } from '../tools/memory-works'
import { filed, hostOf, libraryOf, listed } from './tools-support'
import { workOf } from './works-cases'

// The first words that are asked load all that can be found by words.
vi.setConfig({ testTimeout: 30_000 })

const audioOf = (...channels: Float32Array[]): PlanarAudio => ({ channels, sampleRate: RATE })
/** A hit, and another one for each number. */
const hit = (seconds: number, number = 1): PlanarAudio =>
  audioOf(shaped(noise(seconds, 0.5, number), dying(seconds)))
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
      wrong: `the library has nothing with the id ${madeId(99)}`,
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
    expect(near[0]).toBe('blorptango')
    expect(near).not.toContain('rain-on-tin')
  })
})
