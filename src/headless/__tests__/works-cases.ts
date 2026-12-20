// What both kinds of `Works` are held to, the one in memory and the one in a
// folder on a disk: what a work is called, what its name leads back to, and
// what is said of a name that leads nowhere. A model should not be able to
// tell which of them it works with.

import { beforeEach, describe, expect, it } from 'vitest'

import { seededRandom } from '../../core/clips/chance'
import { type JsonObject } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { type Report, REPORT_FORMAT } from '../report/types'
import { type FoundWork, type KeptWork, type Work, type WorkKind, type Works } from '../tools/works'

// --- Works that can be told apart -------------------------------------------------------

/** The numbers from 1 to `last`. */
export const upTo = (last: number): number[] => Array.from({ length: last }, (_, i) => i + 1)

const documentOf = (title: string, number: number): JsonObject => ({
  ...{ format: 1, title, number },
  sections: { A: { bars: 4, play: { keys: 'C4 E4 G4' } } },
})

const reportOf = (title: string): Report => ({
  ...{ format: REPORT_FORMAT, title, problems: [] },
  remarks: [{ code: 'narrow', said: 'It is as good as in one channel.' }],
  whole: {
    ...{ seconds: 0.01, sampleRate: 44100, channels: 2, loudness: null, loudest: -9.5 },
    ...{ peak: -6, range: null, width: 1.5, balance: [0.5, null], silence: [0, 0] },
  },
})

/** The live-mix that the works here are made by. */
export const LIVE_MIX = '0.1.0'

/** A work of this title. Its number stands in its document and tells it from the others. */
export const workOf = (title: string, number = 1, kind: WorkKind = 'piece'): Work => ({
  ...{ kind, title, liveMix: LIVE_MIX },
  document: documentOf(title, number),
  report: reportOf(title),
})

/** A sound that is another one for each number: noise, at most half as loud as can be. */
export function soundOf(number: number, channels = 2, sampleRate = 44100): PlanarAudio {
  const random = seededRandom(number, 'the sound of a work')
  return {
    channels: Array.from({ length: channels }, () =>
      Float32Array.from({ length: 64 }, () => random() - 0.5),
    ),
    sampleRate,
  }
}

/** Holds sounds to those they were, each sample to the step and a half that 24 bits with dither move it. */
export function expectSounds(heard: readonly PlanarAudio[], ...made: readonly PlanarAudio[]): void {
  const shape = ({ channels, sampleRate }: PlanarAudio) => [
    sampleRate,
    ...channels.map(({ length }) => length),
  ]
  expect(heard.map(shape)).toEqual(made.map(shape))
  const apart = made.map(({ channels }, which) =>
    channels.map((channel, c) =>
      channel.reduce(
        (most, sample, i) => Math.max(most, Math.abs(sample - heard[which].channels[c][i])),
        0,
      ),
    ),
  )
  for (const most of apart.flat()) expect(most).toBeLessThanOrEqual(1.5 / 2 ** 23)
}

/** The number of the work or the draft that was found. */
export function numberOf(found: FoundWork): unknown {
  if ('wrong' in found) return found
  return ('work' in found ? found.work : found.draft).document.number
}

// --- What they are held to --------------------------------------------------------------------

/** The tests of a kind of `Works`. `begin` gives one in which nothing is kept. */
export function worksCases(begin: () => Works): void {
  let works: Works

  beforeEach(() => {
    works = begin()
  })

  /** Keeps a work and answers its name. */
  const keep = async (title: string, number = 1, kind: WorkKind = 'piece'): Promise<string> =>
    (await works.keep(workOf(title, number, kind), [soundOf(number)])).name
  const draft = async (title: string, number = 1, kind: WorkKind = 'piece'): Promise<string> =>
    (await works.draft({ kind, title, document: documentOf(title, number) })).name
  /** Which work a name leads to. */
  const found = async (name: string): Promise<unknown> => numberOf(await works.open(name))

  describe('a work', () => {
    it('is the next version of its title, and its name leads back to all of it', async () => {
      const second = {
        ...{ ...workOf('Harbour at six', 2), from: 'harbour-at-six@1', liveMix: '0.0.9' },
        recordings: ['lib:aaaaaaaaaaaa', 'lib:bbbbbbbbbbbb'],
      }
      for (const [index, work] of [workOf('Harbour at six', 1), second].entries()) {
        const name = `harbour-at-six@${index + 1}`
        const kept = await works.keep(work, [soundOf(index + 1)])
        expect(kept).toMatchObject({ ...work, name })
        expect(await works.open(name)).toEqual({ work: kept })
      }
      expectSounds(await works.audio('harbour-at-six@1'), soundOf(1))
      expectSounds(await works.audio('harbour-at-six@2'), soundOf(2))
      expect(await found('harbour-at-six@1')).toBe(1)
    })

    it('has the picture it was kept with, or none', async () => {
      const png = Uint8Array.of(137, 80, 78, 71)
      const drawn = png.slice()
      await works.keep(workOf('Rain', 1), [soundOf(1)], drawn)
      drawn.fill(0)
      const shown = await works.picture('rain')
      expect([...(shown ?? [])]).toEqual([...png])
      shown?.fill(0)
      await keep('Rain', 2)
      expect([...((await works.picture('Rain@1')) ?? [])]).toEqual([...png])
      expect(await works.picture('rain')).toBeUndefined()
      expect(await works.picture(await draft('Snow'))).toBeUndefined()
      await expect(works.picture('hail')).rejects.toThrow('There is nothing named "hail".')
    })

    it('is the newest when no version is named, and is found by its title too', async () => {
      await keep('Harbour at six', 1)
      await keep('Harbour at Six!', 2)
      for (const name of [
        'harbour-at-six',
        'Harbour at six',
        ' HARBOUR  at six ',
        '../harbour at/six',
      ])
        expect(await found(name), name).toBe(2)
      expect(await found('Harbour at six@1')).toBe(1)
      expectSounds(await works.audio('Harbour at six'), soundOf(2))
    })

    it('holds its variations in their order, and gives one alone by its number', async () => {
      const all = upTo(11).map((number) => soundOf(number, 1, 48000))
      await works.keep(workOf('Footstep, gravel', 1, 'sound'), all)
      expectSounds(await works.audio('footstep-gravel@1'), ...all)
      expectSounds(await works.audio('footstep-gravel@1-2'), all[1])
      expectSounds(await works.audio('footstep-gravel@1-11'), all[10])
      expect(await works.open('footstep-gravel@1-2')).toMatchObject({
        work: { name: 'footstep-gravel@1' },
      })
      // A work of one variation has a first one as well.
      await keep('Rain', 3)
      expectSounds(await works.audio('rain@1-1'), soundOf(3))
    })

    it('stays as it was, whatever is done to what it was made from and to what is read of it', async () => {
      const work = workOf('Rain')
      const sound = soundOf(1)
      await works.keep(work, [sound])
      const spoil = (document: JsonObject, { channels }: PlanarAudio): void => {
        document.number = 99
        channels[0].fill(1)
      }
      spoil(work.document, sound)
      for (const time of ['first', 'second']) {
        const read = await works.open('rain@1')
        expect(read, time).toMatchObject({ work: { document: documentOf('Rain', 1) } })
        const heard = await works.audio('rain@1')
        expectSounds(heard, soundOf(1))
        if ('work' in read) spoil(read.work.document, heard[0])
      }
    })

    it('gets a number after its name where another kind has the title, and comes back there', async () => {
      expect(await keep('Rain', 1, 'sound')).toBe('rain@1')
      expect(await keep('Rain', 2, 'piece')).toBe('rain-2@1')
      expect(await keep('Rain', 3, 'rehearsal')).toBe('rain-3@1')
      expect(await keep('Rain', 4, 'piece')).toBe('rain-2@2')
      expect(await keep('Rain', 5, 'sound')).toBe('rain@2')
      expect(await found('rain')).toBe(5)
      expect(await found('rain-2')).toBe(4)
      expect(await found('rain-3')).toBe(3)
    })

    it('is no version of another title whose name has that number after it', async () => {
      await keep('Rain', 1, 'sound')
      expect(await keep('Rain', 2, 'piece')).toBe('rain-2@1')
      expect(await keep('Rain 2', 3, 'piece')).toBe('rain-2-2@1')
      expect(await keep('Rain', 4, 'piece')).toBe('rain-2@2')
      expect(await keep('Rain 2', 5, 'piece')).toBe('rain-2-2@2')

      expect(await keep('Snow 2', 6, 'piece')).toBe('snow-2@1')
      await keep('Snow', 7, 'sound')
      expect(await keep('Snow', 8, 'piece')).toBe('snow-3@1')
    })

    it('has a name that leads back to it and nowhere else, whatever its title is', async () => {
      const titles = [
        ...['../../x', '/etc/passwd', '..\\x', '.', '', '!!!', 'con', 'COM1', 'nul.txt', 'a\0b'],
        ...['x'.repeat(300), 'word '.repeat(60), 'Rain 2', 'draft', 'rain@draft', 'rain@3'],
        ...['夜の港', 'Ночь у моря', 'ليل', '서울의 밤', 'ΟΔΟΣ', '\u{1F3B9}', '½ cup', '__proto__'],
      ]
      const names = new Map<string, number>()
      let number = 0
      for (const title of titles) {
        for (const kind of ['piece', 'sound'] as const) {
          number += 1
          names.set(await keep(title, number, kind), number)
        }
      }
      expect(names.size).toBe(2 * titles.length)
      for (const [name, number] of names) {
        expect(name).toMatch(/^[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*@\d+$/u)
        expect(await found(name), name).toBe(number)
        expectSounds(await works.audio(name), soundOf(number))
      }
    })

    it('has one name for one title, with its accents written in one sign or in two', async () => {
      expect(await keep('Café 서울', 1)).toBe('cafe-서울@1')
      expect(await keep('Café 서울', 2)).toBe('cafe-서울@2')
      expect(await found('Café 서울')).toBe(2)
    })

    it('is found by a title without a letter in it, which has its kind for a name', async () => {
      expect(await keep('!!!', 1, 'sound')).toBe('sound@1')
      expect(await found('!!!')).toBe(1)
      expect(await keep('Con', 2, 'rehearsal')).toBe('con-rehearsal@1')
      expect(await found('Con')).toBe(2)
    })

    it('is the newest of its title and its kind, whatever name it has there', async () => {
      const newest = (title: string, kind: WorkKind) => works.newest({ kind, title })
      await draft('Rain', 1, 'sound')
      expect(await newest('Rain', 'sound')).toBeUndefined()
      expect(await newest('Rain', 'piece')).toBeUndefined()
      for (const number of [2, 3]) expect(await keep('Rain', number)).toBe(`rain-2@${number - 1}`)
      const kept = await works.keep(workOf('Rain', 4, 'sound'), [soundOf(4), soundOf(5)])
      expect(await newest('Rain!', 'sound')).toEqual(kept)
      expect(kept).toMatchObject({ name: 'rain@1', variations: 2 })
      expect(await newest('rain', 'piece')).toMatchObject({
        ...{ ...workOf('Rain', 3), name: 'rain-2@2', variations: 1 },
      })
      expect(await newest('Rain', 'rehearsal')).toBeUndefined()
      expect(await newest('Snow', 'piece')).toBeUndefined()
    })

    it('is the newest of its title that is as it is asked for, however many came after it', async () => {
      const asked = (title: string, number: number, kind: WorkKind = 'piece') =>
        works.newestThat({ kind, title }, ({ document }: KeptWork) => document.number === number)
      await keep('Rain', 1, 'sound')
      expect(await asked('Rain', 1)).toBeUndefined()
      // Two of one document can have been made at the same moment.
      for (const number of [1, 2, 2, ...upTo(40).map((more) => more + 2)])
        await keep('Rain', number)
      const second = await works.open('rain-2@3')
      expect(second).toMatchObject({ work: { ...workOf('Rain', 2), name: 'rain-2@3' } })
      expect({ work: await asked('Rain!', 2) }).toEqual(second)
      expect(await asked('Rain', 42)).toMatchObject({ name: 'rain-2@43' })
      expect(await asked('Rain', 1)).toMatchObject({ name: 'rain-2@1' })
      expect(await asked('Rain', 1, 'sound')).toMatchObject({ kind: 'sound', name: 'rain@1' })
      for (const [title, number] of [
        ['Rain', 43],
        ['Snow', 1],
      ] as const) {
        expect(await asked(title, number)).toBeUndefined()
      }
      // A draft is no version.
      await draft('Hail')
      expect(await asked('Hail', 1)).toBeUndefined()
    })

    it('has a version of its own when forty of one title are kept at once', async () => {
      const kept = await Promise.all(upTo(40).map((number) => keep('Rain', number)))
      expect([...kept].sort()).toEqual(
        upTo(40)
          .map((version) => `rain@${version}`)
          .sort(),
      )
      for (const [index, name] of kept.entries()) {
        expect(await found(name)).toBe(index + 1)
        expectSounds(await works.audio(name), soundOf(index + 1))
      }
      expect(await keep('Rain', 41)).toBe('rain@41')
      expect(await found('rain')).toBe(41)
    })
  })

  describe('a draft', () => {
    it('is found by its name until there is a version, and then under its own name alone', async () => {
      const made = await works.draft({
        ...{ kind: 'piece', title: 'Harbour at six' },
        document: documentOf('Harbour at six', 1),
      })
      expect(made).toEqual({
        ...{ kind: 'piece', title: 'Harbour at six', name: 'harbour-at-six@draft' },
        document: documentOf('Harbour at six', 1),
      })
      for (const name of ['harbour-at-six', 'Harbour at six', 'harbour-at-six@draft'])
        expect(await works.open(name), name).toEqual({ draft: made })
      await keep('Harbour at six', 2)
      expect(await found('harbour-at-six')).toBe(2)
      expect(await works.open('harbour-at-six@draft')).toEqual({ draft: made })
    })

    it('takes the place of the last one of its title', async () => {
      await draft('Rain', 1)
      expect(await draft('Rain', 2)).toBe('rain@draft')
      expect(await found('rain@draft')).toBe(2)
    })

    it('says what it was changed from, where it is a change to something', async () => {
      const its = { kind: 'piece', title: 'Hail', document: documentOf('Hail', 1) } as const
      const changed = await works.draft({ ...its, from: 'rain@1' })
      expect(changed).toEqual({ ...its, from: 'rain@1', name: 'hail@draft' })
      expect(await works.open('hail')).toEqual({ draft: changed })
      // The next one of its title may be a change to nothing.
      const written = await works.draft(its)
      expect(await works.open('hail')).toEqual({ draft: written })
      expect(written).not.toHaveProperty('from')
    })

    it('says what it is only set against, also beside what it was changed from', async () => {
      const its = { kind: 'piece', title: 'Hail', document: documentOf('Hail', 1) } as const
      for (const more of [{ against: 'rain@1' }, { from: 'owl', against: 'rain@1' }]) {
        const kept = await works.draft({ ...its, ...more })
        expect(kept).toEqual({ ...its, ...more, name: 'hail@draft' })
        expect(await works.open('hail')).toEqual({ draft: kept })
      }
    })

    it('leaves one of another title where it is, though both titles come to one name', async () => {
      const steps = 'Footsteps on wet gravel, heavy boots, slow walk'
      for (const [name, one, other] of [
        [
          'footsteps-on-wet-gravel-heavy-boots-slow-walk',
          `${steps}, left foot`,
          `${steps}, right foot`,
        ],
        ['etude-in-c', 'Etude in C', 'Etude in C#'],
        ['カラス', 'カラス', 'ガラス'],
      ]) {
        expect(await draft(one, 1)).toBe(`${name}@draft`)
        expect(await draft(other, 2)).toBe(`${name}-2@draft`)
        expect(await found(`${name}@draft`)).toBe(1)
        expect(await found(`${name}-2@draft`)).toBe(2)
        // Each is replaced by the next one of its own title.
        expect(await draft(other, 3)).toBe(`${name}-2@draft`)
        expect(await draft(one, 4)).toBe(`${name}@draft`)
        expect(await found(`${name}@draft`)).toBe(4)
        expect(await found(`${name}-2@draft`)).toBe(3)
        // A version takes no other one's place, so there they have the one name.
        expect(await keep(other, 5)).toBe(`${name}@1`)
        expect(await keep(one, 6)).toBe(`${name}@2`)
        expect(await found(`${name}-2`)).toBe(3)
      }
    })

    it('has the name that a version of it is going to have', async () => {
      await keep('Rain', 1, 'sound')
      expect(await draft('Rain', 2, 'piece')).toBe('rain-2@draft')
      expect(await keep('Rain', 3, 'piece')).toBe('rain-2@1')
      expect(await found('rain')).toBe(1)
    })

    it('holds its name against another kind that has the same title', async () => {
      await draft('Rain', 1, 'piece')
      expect(await draft('Rain', 2, 'sound')).toBe('rain-2@draft')
      expect(await keep('Rain', 3, 'rehearsal')).toBe('rain-3@1')
      expect(await found('rain')).toBe(1)
      expect(await found('rain-2')).toBe(2)
    })

    it('has no sound, and says so, whether it was made since or not', async () => {
      await draft('Rain')
      const said = new Error(
        '"rain@draft" has no sound: a draft is a document alone. Make it, and ask for the version it becomes.',
      )
      await expect(works.audio('rain')).rejects.toThrow(said)
      await keep('Rain')
      await expect(works.audio('rain@draft')).rejects.toThrow(said)
    })
  })

  describe('the list of all', () => {
    const listed = (name: string, title: string, number: number, versions: readonly number[]) => ({
      ...{ name, kind: 'piece', title, versions, document: documentOf(title, number) },
      ...(versions.length > 0 && { seconds: 0.01 }),
    })

    it('has every name once, as its newest version is, and what was kept last first', async () => {
      expect(await works.all()).toEqual([])
      for (const number of [1, 2]) await keep('Harbour at six', number)
      await keep('Rain', 3, 'sound')
      await draft('Fog', 4)
      expect(await works.all()).toEqual([
        listed('fog', 'Fog', 4, []),
        { ...listed('rain', 'Rain', 3, [1]), kind: 'sound' },
        listed('harbour-at-six', 'Harbour at six', 2, [1, 2]),
      ])
      // A draft of something that was made is not what its name leads to, and one that was made is no draft.
      await draft('Rain', 5, 'sound')
      await keep('Harbour at six', 6)
      await keep('Fog', 7)
      expect(await works.all()).toEqual([
        listed('fog', 'Fog', 7, [1]),
        listed('harbour-at-six', 'Harbour at six', 6, [1, 2, 3]),
        { ...listed('rain', 'Rain', 3, [1]), kind: 'sound' },
      ])
    })

    it('says of two of one title which is which', async () => {
      await keep('Rain', 1, 'sound')
      await keep('Rain', 2, 'piece')
      expect((await works.all()).map(({ name, kind }) => [name, kind])).toEqual([
        ['rain-2', 'piece'],
        ['rain', 'sound'],
      ])
    })

    it('stays as it was, whatever is done to it', async () => {
      await keep('Rain')
      const [{ document }] = await works.all()
      document.number = 99
      expect(await works.all()).toEqual([listed('rain', 'Rain', 1, [1])])
    })
  })

  describe('a name that leads nowhere', () => {
    const answers = async (name: string, wrong: string, near: readonly string[]): Promise<void> => {
      expect(await works.open(name), name).toEqual({ wrong, near })
      const said = near.length > 0 ? `${wrong} Nearest: ${near.join(', ')}.` : wrong
      await expect(works.audio(name), name).rejects.toThrow(new Error(said))
    }
    /** The same where nothing is near: `said` is what there is, as it is told. */
    const answersWithWhatThereIs = async (
      name: string,
      wrong: string,
      others: readonly string[],
      said = others.join(', '),
    ): Promise<void> => {
      expect(await works.open(name), name).toEqual({ wrong, near: [], others })
      const whole = new Error(`${wrong} There is: ${said}.`)
      await expect(works.audio(name), name).rejects.toThrow(whole)
    }

    it('is answered with the names that are most like it', async () => {
      for (const number of upTo(3)) await keep('Harbour at six', number)
      await keep('Footstep gravel', 4, 'sound')
      await draft('Rain', 5)
      const nothing = (name: string, ...near: string[]) =>
        answers(name, `There is nothing named "${name}".`, near)
      await nothing('harbor-at-six', 'harbour-at-six')
      await nothing('harbor-at-six@2', 'harbour-at-six')
      await nothing('harbour-at-six@-1', 'harbour-at-six')
      await nothing('gravel', 'footstep-gravel')
      await nothing('rains@draft', 'rain')
      // A long text is held against them by the name it comes to, and is not said back whole.
      const long = await works.open(`Harbour at six, ${'with fog, '.repeat(500)}footstep gravel`)
      expect(long).toMatchObject({ near: ['harbour-at-six'] })
      expect(JSON.stringify(long).length).toBeLessThan(200)
    })

    it('is answered with what there is, and not with the nearest, where nothing is like it', async () => {
      for (const title of ['Harbour at six', 'Footstep gravel']) await keep(title)
      await draft('Rain', 5)
      const wrong = 'There is nothing named "zzz".'
      await answersWithWhatThereIs('zzz', wrong, ['footstep-gravel', 'harbour-at-six', 'rain'])
      // Of more than three it is said that there are more.
      for (const title of ['Snow', 'Tide']) await keep(title)
      const others = ['footstep-gravel', 'harbour-at-six', 'rain', 'snow']
      const said = 'footstep-gravel, harbour-at-six, rain and more'
      await answersWithWhatThereIs('zzz', wrong, others, said)
    })

    it('is answered with the versions there are, where the name is there', async () => {
      for (const number of upTo(4)) await keep('Harbour at six', number)
      const has = 'It has versions 1 to 4.'
      const at = (...versions: number[]) => versions.map((version) => `harbour-at-six@${version}`)
      const version = (number: number, ...near: number[]) =>
        answers(
          `harbour-at-six@${number}`,
          `"harbour-at-six" has no version ${number}. ${has}`,
          at(...near),
        )
      await version(7, 4, 3, 2)
      await version(0, 1, 2, 3)
      await version(999999, 4, 3, 2)
      await answers('harbour-at-six@draft', `"harbour-at-six" has no draft. ${has}`, at(4, 3, 2))

      await keep('Snow')
      await answers('Snow@2', '"snow" has no version 2. It has version 1.', ['snow@1'])
      // A name is said whole, or nobody could tell which version of it is meant.
      for (const letter of ['x', '\u{10428}']) {
        const long = letter.repeat(48)
        expect(await keep(letter.repeat(300))).toBe(`${long}@1`)
        await answers(`${long}@2`, `"${long}" has no version 2. It has version 1.`, [`${long}@1`])
        await answers(`${long}@1-2`, `"${long}@1" has no variation 2. It has 1.`, [`${long}@1-1`])
      }
      await draft('Rain')
      await answers('rain@1', '"rain" has no version 1. It has a draft and no version yet.', [
        'rain@draft',
      ])
    })

    it('is answered with the variations there are, where the version is there', async () => {
      await works.keep(
        workOf('Footstep', 1, 'sound'),
        upTo(5).map((number) => soundOf(number)),
      )
      const at = (...variations: number[]) => variations.map((each) => `footstep@1-${each}`)
      const has = 'It has 5.'
      await answers('footstep@1-99', `"footstep@1" has no variation 99. ${has}`, at(5, 4, 3))
      await answers('footstep@1-0', `"footstep@1" has no variation 0. ${has}`, at(1, 2, 3))
    })

    it('is told when there is none in it', async () => {
      await keep('Piece')
      await keep('Rain', 2)
      for (const name of ['', '  ', '@1', '@draft', ' @1-2 '])
        await answersWithWhatThereIs(
          name,
          'No name was given. What was made is asked for by its name, such as "harbour-at-six", which is its newest version, or "harbour-at-six@2".',
          ['piece', 'rain'],
        )
    })

    it('is told when nothing was made at all', async () => {
      expect(await works.open('rain@2')).toEqual({
        wrong: expect.stringMatching(/^There is nothing named "rain@2": nothing .+\.$/) as string,
        near: [],
      })
    })
  })
}
