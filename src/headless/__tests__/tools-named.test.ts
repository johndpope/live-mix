// How a tool finds the sound of a library that a call means: by its id, or by
// its name, which several can have.

import { describe, expect, it } from 'vitest'

import { madeId } from '../../library/__tests__/made-sounds'
import { comparedName, versionIn } from '../../library/instruments/own-file'
import { type LibraryInstrument } from '../../library/types'
import { type ToolLibrary } from '../tools/library'
import { AS_SAID, JUST_SO } from '../tools/likeness'
import {
  entriesNamed,
  entryNamed,
  folderOf,
  isFileName,
  isPlace,
  recordingNamed,
} from '../tools/named'
import { withoutItsName } from '../tools/sound-names'
import { type Disk, libraryOf, listed } from './tools-support'

const DISK: Disk = {
  '/music/Packs': [
    listed('Tape Drums/Kicks/Kick 01.wav', { number: 1 }),
    listed('Clean Drums/Kicks/Kick 01.wav', { number: 2 }),
    listed('Clean Drums/Kicks/Kick 02.wav', { number: 3 }),
    listed('Tape_Drums/tp_break_dusty_90_Am.wav', { number: 4 }),
    listed('Keys/E.Piano.wav', { number: 6 }),
  ],
  '/music/Mine': [
    listed('Kick 01.aif', { number: 5 }),
    listed('Low tide.bwf', { number: 7 }),
    listed('Gulls.oga', { number: 8 }),
    ...['C3', 'E3', 'G3', 'C4', 'E4'].map((note, i) =>
      listed(`Cello/Cello ${note}.wav`, { number: 10 + i }),
    ),
  ],
}
const library = libraryOf(DISK)

const idFound = async (asked: string): Promise<string | undefined> => {
  const found = await entryNamed(library, asked)
  return found && 'entry' in found ? found.entry.id : undefined
}

describe('a sound of the library that a call names', () => {
  it('is known by its id', async () => {
    expect(await idFound(madeId(3))).toBe(madeId(3))
    expect(await entryNamed(library, madeId(99))).toEqual({
      wrong: `the library has nothing with the id ${madeId(99)}. find_sounds finds one by words, and add_sounds with the folder it lay in takes it in again`,
      near: [],
    })
  })

  it('is known by its id with what it is called behind it, as the answers write it', async () => {
    for (const written of [
      `${madeId(3)} "Kick 02"`,
      ` ${madeId(3)} ("Kick 02") `,
      `${madeId(3)} ("Other")`,
    ]) {
      const asked = await withoutItsName(written)
      expect(await idFound(asked), written).toBe(madeId(3))
      expect(await recordingNamed(library, asked), written).toMatchObject({
        entry: { id: madeId(3) },
      })
    }
    // Behind anything else it is a part of a name.
    expect(await idFound(await withoutItsName('Kick ("02")'))).toBe(await idFound('Kick 02'))
    expect(await idFound(await withoutItsName('Kick ("Hard")'))).toBeUndefined()
    // What stands before the quotes is looked for in the bank first, and that is loaded once.
  }, 30_000)

  it('is known by its name, however that is written, and with the ending of its file', async () => {
    for (const asked of ['Kick 02', 'kick-02', ' KICK_02 ', 'Kick 02.wav']) {
      expect(await idFound(asked), asked).toBe(madeId(3))
    }
    expect(await idFound('tp_break_dusty_90_Am.wav')).toBe(madeId(4))
    expect(await idFound('E.Piano')).toBe(madeId(6))
    expect(await idFound('low tide.bwf')).toBe(madeId(7))
    for (const asked of ['gulls', 'Gulls.oga']) expect(await idFound(asked)).toBe(madeId(8))
  })

  it('is known by what each of its files is called, though the library calls it one thing', async () => {
    const copies = libraryOf({
      '/music/Old': [
        listed('Disk 1/BD 12.wav', { number: 1 }),
        listed('Disk 2/Round kick.wav', { number: 1 }),
        listed('Disk 2/Dull kick.wav', { number: 2 }),
        listed('Disk 1/BD 14.wav', { number: 3 }),
        listed('Disk 2/Hard kick.wav', { number: 3 }),
        listed('Disk 1/BD 15.wav', { number: 4 }),
        listed('Disk 3/Hard kick.wav', { number: 4 }),
      ],
    })
    await copies.correct(madeId(2), { by: 'person', name: 'my felt kick' })
    for (const [asked, number, name] of [
      ['round-kick', 1, 'BD 12'],
      ['Disk 2/Round kick.wav', 1, 'BD 12'],
      ['Dull kick', 2, 'my felt kick'],
    ] as const) {
      expect(await recordingNamed(copies, asked), asked).toMatchObject({
        entry: { id: madeId(number) },
        said: expect.stringMatching(
          new RegExp(`^".+[ -]kick" is a file of what the library calls "${name}"$`),
        ),
      })
    }
    expect(await recordingNamed(copies, 'Hard kick')).toMatchObject({
      entry: { id: madeId(3) },
      said: `2 sounds have a file called "Hard kick", and the one in "Disk 1" as "BD 14.wav" was taken. The others: ${madeId(4)} in "Disk 1" as "BD 15.wav"`,
    })
    // One that a person said no to is taken where there is no other.
    expect(await recordingNamed(copies, 'Hard kick', ({ id }) => id === madeId(3))).toMatchObject({
      entry: { id: madeId(4) },
      said: '2 sounds have a file called "Hard kick", and the one in "Disk 1" was taken. 1 more was rejected',
    })
    expect(await recordingNamed(copies, 'BD 12')).toEqual({ entry: copies.get(madeId(1)) })
    expect(await recordingNamed(copies, 'Disk 3/Round kick')).toBeUndefined()
    expect(await recordingNamed(copies, 'Round')).toBeUndefined()
    // So it is where something is asked for that may be no recording.
    for (const asked of ['Round kick', 'round-kick.wav', 'Disk 2/Round kick', 'Hard kick']) {
      expect(await entryNamed(copies, asked), asked).toEqual(await recordingNamed(copies, asked))
    }
    expect(await entriesNamed(copies, 'Round kick', AS_SAID, 'instrument')).toEqual([])
    // A name that is read just so is what the library calls it.
    expect(await entriesNamed(copies, 'Round kick', JUST_SO)).toEqual([])
  })

  it('is not meant by the name of its file where something else is called so, or where that file is gone', async () => {
    const { found } = listed('Disk 4/Far kick.wav', { number: 1 })
    const copies = libraryOf({
      '/music/Old': [
        listed('Disk 1/BD 12.wav', { number: 1 }),
        listed('Disk 2/Round kick.wav', { number: 1 }),
        listed('Disk 3/Round kick.wav', { number: 2 }),
        { found: { ...found, place: { ...found.place, away: true } } },
        ...[
          listed('Disk 1/Deep kick +.wav', { number: 3 }),
          listed('Disk 1/BD 16.wav', { number: 4 }),
          listed('Disk 2/Deep kick.wav', { number: 4 }),
        ],
      ],
    })
    for (const asked of ['Round kick', 'round_kick']) {
      expect(await entryNamed(copies, asked), asked).toEqual({ entry: copies.get(madeId(2)) })
    }
    const inDisk = await entryNamed(copies, 'Disk 2/Round kick')
    expect(inDisk).toMatchObject({ entry: { id: madeId(1) } })
    expect(await entryNamed(copies, 'Far kick')).toBeUndefined()
    // What is called so but for a sign comes after it.
    expect(await entryNamed(copies, 'Deep kick')).toEqual({
      entry: copies.get(madeId(4)),
      said: '"Deep kick" is a file of what the library calls "BD 16"',
    })
  })

  it('is looked for in the folder that stands before its name', async () => {
    expect(await idFound('Clean Drums/Kick 01')).toBe(madeId(2))
    expect(await idFound('Clean Drums/Kicks/Kick 01.wav')).toBe(madeId(2))
    expect(await idFound('tape drums\\Kick 01')).toBe(madeId(1))
    expect(await idFound('Tape Drums/Kick 02')).toBeUndefined()
  })

  it('is found by its whole path as well, or from the folder that was named', async () => {
    expect(await idFound('/music/Packs/Clean Drums/Kicks/Kick 01.wav')).toBe(madeId(2))
    expect(await idFound('~/Packs/Tape Drums/Kicks/Kick 01.wav')).toBe(madeId(1))
    expect(await idFound('Packs\\Tape Drums\\Kick 01')).toBe(madeId(1))
    expect(await idFound('/music/Mine/Kick 01.aif')).toBe(madeId(5))
    expect(await idFound('/music/Mine/Kicks/Kick 01.aif')).toBeUndefined()
    expect(await idFound('/elsewhere/Kick 01.aif')).toBeUndefined()
  })

  it('is told of when others have its name, and where they lie', async () => {
    const found = await entryNamed(library, 'Kick 01')
    expect(found).toMatchObject({ entry: { name: 'Kick 01' } })
    if (!found || 'wrong' in found) throw new Error('nothing was found')
    const others = [1, 2, 5].map(madeId).filter((id) => id !== found.entry.id)
    expect(found.said).toMatch(/^3 sounds are called "Kick 01", and the one in ".+" was taken\./)
    for (const id of others) expect(found.said).toContain(id)
    expect(found.said).not.toContain(found.entry.id)
    expect(found.said).toContain('Clean Drums/Kicks')
  })

  it('can be an instrument, which comes before its recordings', async () => {
    expect(await entryNamed(library, 'cello')).toMatchObject({
      entry: { type: 'instrument', name: 'Cello' },
    })
  })

  it('is a recording alone, or an instrument alone, where that is what is asked for', async () => {
    const kick = { entry: { id: madeId(3) } }
    expect(await recordingNamed(library, 'Kick 02')).toMatchObject(kick)
    expect(await recordingNamed(library, madeId(3))).toMatchObject(kick)
    const [cello, ...others] = await entriesNamed(library, 'cello', AS_SAID, 'instrument')
    expect([cello.type, others]).toEqual(['instrument', []])
    expect(await recordingNamed(library, 'cello')).toBeUndefined()
    expect(await recordingNamed(library, cello.id)).toBeUndefined()
    expect(await entriesNamed(library, 'Kick 02', AS_SAID, 'instrument')).toEqual([])
  })

  it('is not guessed from a name that is only like one', async () => {
    for (const asked of ['Kick', 'a dusty break', 'Kick 1', '', '/', 'drums/']) {
      expect(await entryNamed(library, asked), asked).toBeUndefined()
    }
  })
})

describe('the name of an instrument that was made here', () => {
  /** The library with one of that name, whose versions are named as they are on a disk. */
  async function withOwn(name: string, of = library): Promise<[ToolLibrary, LibraryInstrument]> {
    const [entry] = await entriesNamed(library, 'cello', AS_SAID, 'instrument')
    if (entry.type !== 'instrument') throw new Error('there is none')
    const missing = `there is no version 9 of "${name}": the newest is ${name}@2`
    const own: ToolLibrary = {
      ...of,
      instruments: {
        folder: '/home/instruments',
        named: (asked) => {
          if (asked === `${name}@9`) return { wrong: missing }
          return comparedName(versionIn(asked).name) === comparedName(name)
            ? { name, version: 2, entry }
            : undefined
        },
        byId: () => undefined,
        text: () => Promise.reject(new Error('nobody reads it')),
        keep: () => Promise.reject(new Error('nobody writes it')),
      },
    }
    return [own, entry]
  }

  it('leads to it before all else of that name, or says why that version is not there', async () => {
    const [own, entry] = await withOwn('Kick 01')
    expect(await entryNamed(own, ' Kick 01 ')).toEqual({ entry })
    expect(await entryNamed(own, 'kick_01@2')).toEqual({ entry })
    expect(await recordingNamed(own, 'Kick 01')).toMatchObject({ entry: { type: 'sound' } })
    expect(await entryNamed(own, 'Kick 01@9')).toEqual({
      wrong: 'there is no version 9 of "Kick 01": the newest is Kick 01@2',
      near: [],
    })
  })

  it('leads past one that a person said no to, where something else is called so', async () => {
    const [own, entry] = await withOwn('Kick 01')
    const isOut = (each: { readonly id: string }): boolean => each.id === entry.id
    expect(await entryNamed(own, 'Kick 01', isOut)).toMatchObject({ entry: { name: 'Kick 01' } })
    const [alone, its] = await withOwn('attic machine')
    expect(await entryNamed(alone, 'attic machine', isOut)).toEqual({ entry: its })
  })

  it('does not take the place of a recording that is written just so, where a sign tells the two apart', async () => {
    const signs = libraryOf({ '/music/Signs': [listed('Thump #1.wav', { number: 30 })] })
    const [own, entry] = await withOwn('Thump 1', signs)
    expect(await entryNamed(own, 'Thump 1')).toEqual({ entry })
    expect(await entryNamed(own, 'Thump #1')).toEqual({ entry: signs.get(madeId(30)) })
    // Written as neither of the two, it is that of the one that was made here.
    expect(await entryNamed(own, 'Thump (1)')).toEqual({ entry })
    expect(await entryNamed(own, 'Thump (1)', undefined, JUST_SO)).toBeUndefined()
    expect(await entryNamed(own, 'THUMP 1', undefined, JUST_SO)).toEqual({ entry })
  })
})

describe('a name that a search takes for that of several', () => {
  const names = [
    ...['Thump 1', 'Thump (1)', 'Thump #1', 'Bass C1', 'Bass C-1'],
    ...['Stab 5', 'Stab -5', 'Loop 120', 'Loop 120%'],
  ]
  const files = names.map((name, index) => listed(`${name}.wav`, { number: 20 + index }))
  const alike = libraryOf({ '/music/Signs': files })

  it.each(names)('is that of the one which is written just so: %s', async (name) => {
    const only = { entry: expect.objectContaining({ name }) as unknown }
    expect(await entryNamed(alike, name)).toEqual(only)
    // The other is no second one of that name, which could be taken in its place.
    expect(await entryNamed(alike, name, (entry) => entry.name === name)).toEqual(only)
  })

  it.each([
    ['THUMP (1)', 'Thump (1)'],
    ['thump_#1', 'Thump #1'],
    ['loop-120%.wav', 'Loop 120%'],
  ])('is next that of the one which is written so in another case: %s', async (asked, name) => {
    expect(await entryNamed(alike, asked)).toEqual({
      entry: expect.objectContaining({ name }) as unknown,
    })
  })

  it.each([
    ['NFC', 'NFC'],
    ['NFD', 'NFC'],
    ['NFC', 'NFD'],
  ] as const)(
    'is told from one with another sign or in another case, however an accent is written: %s on the disk, and asked for as %s',
    async (onDisk, asked) => {
      const own = ['Bär C', 'Bär C#', 'BÄR C'].map((name, index) =>
        listed(`${name}.wav`.normalize(onDisk), { number: 40 + index }),
      )
      const bears = libraryOf({ '/music/Bears': own })
      const means = async (name: string): Promise<unknown> => {
        const found = await entryNamed(bears, name.normalize(asked))
        return found && 'entry' in found ? [found.entry.id, found.said] : found
      }
      expect(await means('Bär C')).toEqual([madeId(40), undefined])
      expect(await means('BÄR C')).toEqual([madeId(42), undefined])
      expect(await means('bär_c#')).toEqual([madeId(41), undefined])
    },
  )

  it('is that of all of them where none is written so, and the others are told', async () => {
    const found = await entryNamed(alike, 'Thump1')
    if (!found || 'wrong' in found) throw new Error('nothing was found')
    expect(found.said).toMatch(
      /^3 sounds are called "Thump1", and the one in "Signs" as "Thump.+\.wav" was taken\./,
    )
    const others = [20, 21, 22].map(madeId).filter((id) => id !== found.entry.id)
    for (const id of others) expect(found.said).toContain(id)
  })
})

describe('a path where a sign alone tells two folders apart', () => {
  const ROOT = '/music/By Key'
  const file = (path: string, number: number) => listed(path, { number })
  const keyed = libraryOf({
    [ROOT]: [
      ...['Cm', 'C#m', 'Fm', '_', '-'].map((key, index) =>
        file(`${key}/Slow Bass.wav`, 50 + index),
      ),
      ...['Cm', 'C#m', 'Fm'].map((key, index) => file(`${key}/Old/Low Pad.wav`, 60 + index)),
      file('Fm/Low Pad.wav', 63),
      ...['Loops Cm', 'Loops C#m'].map((key, index) => file(`${key}/Break.wav`, 70 + index)),
    ],
    // A folder in this one is called as the one above, and has one of the two keys.
    '/music/More': [file('By Key/C#m/Slow Bass.wav', 80), file('By Key/C#m/Slow Lead.wav', 81)],
  })
  const [CM, SHARP] = [50, 51].map(madeId)

  /** What a path leads to, with what is said of others that it could lead to as well. */
  const means = async (asked: string, of = keyed): Promise<unknown> => {
    const found = await entryNamed(of, asked)
    return found && 'entry' in found ? [found.entry.id, found.said] : found
  }

  it.each([
    [`${ROOT}/Cm/Slow Bass.wav`, CM],
    [`${ROOT}/C#m/Slow Bass.wav`, SHARP],
    [`${ROOT}/C#m/Slow Bass`, SHARP],
    ['/MUSIC/by_key/c#M/slow-bass.WAV', SHARP],
    // The end of a path, as an answer writes it.
    ['By Key/Cm/Slow Bass', CM],
    ['By Key\\Cm\\Slow Bass', CM],
    ['by-key/cm/slow bass', CM],
    ['Cm/Slow Bass', CM],
    // With a folder between left out.
    ['C#m/Low Pad', madeId(61)],
    ['By Key/Cm/Low Pad', madeId(60)],
    ['by key/c#m/low pad', madeId(61)],
    // Also where it lies further down on its disk than it says.
    ['/Cm/Slow Bass', CM],
    ['/Cm/Slow Bass.wav', CM],
    // It is no other's where it is the end of a path.
    ['Fm/Low Pad', madeId(63)],
    // By a part of what the folder is called.
    ['c#m/Break', madeId(71)],
    [`${ROOT}/Cm/Break`, madeId(70)],
    // Two that are nothing but signs.
    [`${ROOT}/_/Slow Bass.wav`, madeId(53)],
    [`${ROOT}/-/Slow Bass.wav`, madeId(54)],
  ])('is that of the one that is written so, and of no other: %s', async (asked, id) => {
    expect(await means(asked)).toEqual([id, undefined])
  })

  it('is that of both where it is the end of both, and the other one is told', async () => {
    for (const asked of ['By Key/C#m/Slow Bass', 'C#m/Slow Bass']) {
      expect(await means(asked)).toEqual([
        expect.any(String),
        expect.stringMatching(/^2 sounds are called "Slow Bass", and the one in ".+" was taken\. /),
      ])
    }
  })

  it('is that of the one at the top of its disk where it begins there, and else of both', async () => {
    const disk = libraryOf({
      '/Kits': [file('Kicks/Boom.wav', 1)],
      '/home/me/Kits': [file('Kicks/Boom.wav', 2)],
    })
    const both = [expect.any(String), expect.stringMatching(/^2 sounds are called /)]
    for (const end of ['', '.wav']) {
      expect(await means(`/Kits/Kicks/Boom${end}`, disk)).toEqual([madeId(1), undefined])
      expect(await means(`/home/me/Kits/Kicks/Boom${end}`, disk)).toEqual([madeId(2), undefined])
      expect(await means(`Kits/Kicks/Boom${end}`, disk)).toEqual(both)
      expect(await means(`~/Kits/Kicks/Boom${end}`, disk)).toEqual(both)
    }
  })

  it('leads to the other one where that is all there is, as a name does', async () => {
    expect(await means(`${ROOT}/F#m/Slow Bass.wav`)).toEqual([madeId(52), undefined])
    expect(await means('By Key/Cm/Slow Lead')).toEqual([madeId(81), undefined])
  })

  it('is that of a file as it lies, whatever its sound is called', async () => {
    const { found } = file('A/Take.wav', 5)
    const twice = libraryOf({
      '/music/Hits': [
        file('A/Kick.wav', 1),
        file('A/Kick.aif', 2),
        // A take, and a part of it that is a file of its own as well.
        file('A/Take.wav', 4),
        file('B/Take.wav', 5),
        { found: { ...found, place: { ...found.place, stretch: { from: 0, to: 100 } } } },
        // The same sound once more, and beside it one that a sign alone tells from that.
        file('B/Boom.wav', 1),
        file('B/Boom!.wav', 3),
      ],
    })
    expect(await means('/music/Hits/A/Kick.wav', twice)).toEqual([madeId(1), undefined])
    expect(await means('/music/Hits/A/Kick.aif', twice)).toEqual([madeId(2), undefined])
    expect(await means('/music/Hits/A/Take.wav', twice)).toEqual([madeId(4), undefined])
    expect(await means('/music/Hits/B/Take.wav', twice)).toEqual([madeId(5), undefined])
    expect(await means('Hits/B/Boom.wav', twice)).toEqual([madeId(1), undefined])
    expect(await means('Hits/B/Boom!.wav', twice)).toEqual([madeId(3), undefined])
    // Each of the two is one of that name where nothing says which.
    expect(await means('Hits/A/Kick', twice)).toEqual([
      expect.any(String),
      expect.stringMatching(/^2 sounds are called "Kick"/),
    ])
  })
})

describe('a path with a folder that is written in another way than it lies', () => {
  const ROOT = '/music/Samples'
  const file = (path: string, number: number) => listed(path, { number })
  /** What a path leads to of the files that lie there, by where that is, with what is said of others. */
  async function means(asked: string, paths: readonly string[]): Promise<unknown> {
    const its = libraryOf({ [ROOT]: paths.map((path, index) => file(path, index + 1)) })
    const found = await entryNamed(its, asked)
    return found && 'entry' in found ? [found.entry.places[0].path, found.said] : found
  }

  it.each([
    // The folder, how it is asked for, and two names in it that hardly anything tells apart.
    ['Vol. 2', 'Vol 2', '808 C', '808 C#'],
    ["80's Drums", '80s Drums', 'Snare', 'Snare +'],
    ['Kit (Dry)', 'Kit Dry', 'Bass C1', 'Bass C-1'],
    ['Drums & Bass', 'Drums Bass', 'Loop 90', 'Loop 9.0'],
    ['Vol. 2', 'Vol 2', 'Dub Loop', 'Dub-Loop'],
    ['Packs', 'packs', 'kick 1', 'Kick_1'],
    ['One-Shots', 'one shots', 'Hat Open', 'Hat-Open'],
    ['Percussão', 'Percussao', 'Caixa', 'Caixá'],
  ])(
    'is that of the sound which has its last name just so: %s as %s',
    async (its, sent, ...names) => {
      const paths = names.map((name) => `${its}/${name}.wav`)
      for (const [index, name] of names.entries()) {
        const only = [paths[index], undefined]
        for (const asked of [`${sent}/${name}`, `${ROOT}/${sent}/${name}`]) {
          expect(await means(asked, paths), asked).toEqual(only)
          expect(await means(`${asked}.wav`, paths), `${asked}.wav`).toEqual(only)
          expect(await means(asked, [...paths].reverse()), asked).toEqual(only)
        }
      }
    },
  )

  it('is that of the sound with just that name also where another has fewer folders before it', async () => {
    const paths = ['Packs/kick 1.wav', 'Packs/Old/Kick_1.wav']
    expect(await means('packs/Kick_1', paths)).toEqual([paths[1], undefined])
    expect(await means('packs/kick 1', paths)).toEqual([paths[0], undefined])
  })

  it.each([
    ["80's Loops", '80s Loops', 'Cm', 'C#m'],
    ["80's Loops", '80s Loops', 'cm', 'c#m'],
    ['Packs', 'packs', 'Kicks 1', 'Kicks_1'],
  ])(
    'is that of the sound in the folder which is written so: %s as %s, %s and %s',
    async (its, sent, ...folders) => {
      const paths = folders.map((folder) => `${its}/${folder}/Boom.wav`)
      for (const [index, folder] of folders.entries()) {
        for (const lying of [paths, [...paths].reverse()]) {
          expect(await means(`${sent}/${folder}/Boom`, lying)).toEqual([paths[index], undefined])
        }
      }
    },
  )

  it('is that of the sound in it also where another is called what the folder is', async () => {
    const paths = ['Packs/Kick 1/Kick_1.wav', 'Packs/Kick_1/Kick_1.wav']
    for (const lying of [paths, [...paths].reverse()]) {
      expect(await means('packs/Kick_1/Kick_1', lying)).toEqual([paths[1], undefined])
    }
  })

  it('is that of the sound with each of those names just so, also where a folder between them is left out', async () => {
    const paths = ['One-Shots/Boom.wav', 'One Shots/Old/Boom.wav']
    for (const lying of [paths, [...paths].reverse()]) {
      expect(await means('One Shots/Boom', lying)).toEqual([paths[1], undefined])
    }
  })

  it('is that of all where none has its last name just so, and the others are told', async () => {
    const paths = ['Packs/kick 1.wav', 'Packs/Kick_1.wav']
    expect(await means('packs/KICK 1', paths)).toEqual([
      expect.any(String),
      expect.stringMatching(
        /^2 sounds are called "KICK 1", and the one in "Packs" as "(?:kick 1|Kick_1)\.wav" was taken\. /,
      ),
    ])
  })
})

describe('a text', () => {
  it('is the name of a file by how it ends', () => {
    const read = ['a.wav', 'a.WAVE', 'a.bwf', 'a.aif', 'a.aiff', 'a.aifc', 'a.flac', 'a.caf']
    const packed = ['a.mp3', 'a.m4a', 'a.aac', 'a.ogg', 'a.oga', 'a.opus', 'a.wma']
    const instruments = ['a.sfz', 'a.dspreset', 'a.exs', 'a.adg', 'a.adv']
    const files = [...read, ...packed, ...instruments]
    expect(files.filter((name) => !isFileName(name))).toEqual([])
    expect(['kick', 'E.Piano', 'wav', 'a.wav 2', 'a.txt', 'harbour@1'].filter(isFileName)).toEqual(
      [],
    )
  })

  it('can only be a place by how it begins', () => {
    const places = ['~/Music/a.wav', '/a', './a', '../a', 'C:\\Packs\\a.wav', 'd:/a', ' ~/a', '\\a']
    expect(places.filter((text) => !isPlace(text))).toEqual([])
    const others = ['Packs/a.wav', 'kick', 'tape: Hot glue', '.5 of it', 'a/~', '']
    expect(others.filter(isPlace)).toEqual([])
  })
})

describe('where an entry lies', () => {
  it('is the folder of its file, or of its recordings where it has no file', async () => {
    const folder = async (asked: string) => {
      const found = await entryNamed(library, asked)
      return found && 'entry' in found ? folderOf(library, found.entry) : undefined
    }
    expect(await folder(madeId(1))).toBe('Tape Drums/Kicks')
    expect(await folder('cello')).toBe('Cello')
    // Nothing is over it but the folder that was named.
    expect(await folder(madeId(5))).toBe('Mine')
  })
})
