// Looking for a sound through the tool. What a person owns comes first, each
// with what a piece has to do to it, and then what comes with the package. What
// is not really what was asked for is said to be so.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { type JsonObject, type JsonValue } from '../../core/json'
import { madeId } from '../../library/__tests__/made-sounds'
import { type HeardSound } from '../../library/types'
import { type CatalogueEntry, catalogueEntries } from '../catalogue'
import { recipeNamed } from '../sound'
import { findSoundsTool } from '../tools/find-sounds'
import { type ToolHost } from '../tools/host'
import { type LibraryScan } from '../tools/library'
import { memoryWorks } from '../tools/memory-works'
import { memoryRecords } from '../tools/records'
import { readRejections, type SaidOfSounds } from '../tools/rejections'
import { callTool, type ToolAnswer } from '../tools/tool'
import { type Disk, type Filed, hostOf, libraryOf, listed } from './tools-support'
import { workOf } from './works-cases'

// The first words that are asked load all that can be found by words, and the first miss the packs.
vi.setConfig({ testTimeout: 60_000 })

/** A loop of sixteen beats. */
const loop = (path: string, number: number, bpm: number): Filed =>
  listed(path, { number, seconds: (16 * 60) / bpm, heard: { onsetsSec: [0, 0.5, 1, 1.5] } })

const PACKS = '/home/me/Packs'
const OWN = '/home/me/Music/My Samples'
const DISK: Disk = {
  [PACKS]: [
    loop('packs/Night Strings/Cello Slow 1 100bpm Emin loop.wav', 1, 100),
    loop('packs/Night Strings/Cello Slow 2 100bpm Emin loop.wav', 2, 100),
    loop('packs/Night Strings/Cello Slow 3 100bpm Emin loop.wav', 3, 100),
    loop('packs/Night Strings/Violin Thin 100bpm Emin loop.wav', 4, 100),
    loop('packs/Old Wood/Cello Low 120bpm Gmin loop.wav', 5, 120),
    listed('packs/Old Wood/Cello Pluck.wav', { number: 6, seconds: 2 }),
  ],
  [OWN]: [
    loop('Breaks/Dusty Break 92bpm.wav', 7, 92),
    listed('Field/Footsteps On Gravel.wav', { number: 8, seconds: 9 }),
    listed('Field/Dumpster.wav', { number: 9, seconds: 3 }),
    ...['C2', 'C3', 'C4', 'C5'].map((note, i) =>
      listed(`Grandfather/Cello ${note}.wav`, {
        ...{ number: 10 + i, seconds: 4, heard: { pitch: { value: 36 + 12 * i, sure: 0.9 } } },
      }),
    ),
  ],
}
/** What is said of a sound stands in the library, so each test has one of its own. */
let LIBRARY = libraryOf(DISK)
beforeEach(() => {
  LIBRARY = libraryOf(DISK)
})

const find = (args: JsonObject, over: Partial<ToolHost> = {}): Promise<ToolAnswer> =>
  callTool(findSoundsTool, args, hostOf({ library: LIBRARY, ...over }))

interface Named {
  readonly name: string
  readonly kind?: string
  readonly id: string
}

/** What is told of in its order, by its names: a person's own, and what comes with the package. */
async function told(
  args: JsonObject,
  over?: Partial<ToolHost>,
): Promise<{ text: string; own: string[]; builtIn: string[]; kinds: (string | undefined)[] }> {
  const { text, data, failed } = await find(args, over)
  if (failed) throw new Error(text)
  const { library, builtIn } = data as unknown as { library: Named[]; builtIn: Named[] }
  return {
    ...{ text, own: library.map(({ name }) => name), builtIn: builtIn.map(({ id }) => id) },
    kinds: builtIn.map(({ kind }) => kind),
  }
}

/** The line of an answer about this sound. */
const lineOf = (text: string, name: string): string =>
  text.split('\n').find((line) => line.includes(`"${name}"`)) ?? ''

describe('sounds for a piece', () => {
  it('are the loops that have to be changed least first, each with what is changed', async () => {
    const asked = { text: 'cello', kind: 'loop', tempo: 100, key: 'E minor' }
    const slow = await told(asked)
    expect(slow.own[0]).toBe('Cello Slow 1 100bpm Emin loop')
    expect(slow.text).toContain(
      `- ${madeId(1)} "Cello Slow 1 100bpm Emin loop": strings, loop of 16 beats at 100 BPM in E minor, 9.6 s, fits the piece as it is, in "packs/Night Strings"`,
    )
    expect(lineOf(slow.text, 'Cello Low 120bpm Gmin loop')).toContain(
      'fits the piece 17% slower and 3 semitones down',
    )

    const fast = await told({ ...asked, tempo: 120, key: 'G minor' })
    expect(fast.own[0]).toBe('Cello Low 120bpm Gmin loop')
    expect(lineOf(fast.text, 'Cello Low 120bpm Gmin loop')).toContain('fits the piece as it is')
  })

  it('are looked for by the tempo and the key that the words say', async () => {
    const { text, own } = await told({ text: 'cello loop 120bpm G minor' })
    expect(own[0]).toBe('Cello Low 120bpm Gmin loop')
    expect(lineOf(text, 'Cello Low 120bpm Gmin loop')).toContain('fits the piece as it is')
    expect(lineOf(text, 'Cello Slow 1 100bpm Emin loop')).toContain(
      'fits the piece 20% faster and 3 semitones up',
    )
    // What is sent beside the words is meant.
    const slow = await told({ text: 'cello loop 120bpm G minor', tempo: 100, key: 'E minor' })
    expect(lineOf(slow.text, 'Cello Slow 1 100bpm Emin loop')).toContain('fits the piece as it is')
  })

  it('are what goes on, of the drum that is asked for, before single ones of it', async () => {
    const hats = libraryOf({
      '/sounds': [
        ...['Alder', 'Birch', 'Cedar'].map((name, i) =>
          listed(`Hats/Closed Hat ${name}.wav`, { number: 1 + i, seconds: 0.2 }),
        ),
        loop('Hat Loops/Hat Dogwood 124bpm loop.wav', 5, 124),
        loop('Shaker Loops/Shaker Elm 123bpm loop.wav', 6, 123),
      ],
    })
    const asked = { text: 'closed hi-hat loop', tempo: 123, from: 'library' }
    const { own } = await told(asked, { library: hats })
    expect(own[0]).toBe('Hat Dogwood 124bpm loop')
    expect(own.slice(1).sort()).toEqual([
      'Closed Hat Alder',
      'Closed Hat Birch',
      'Closed Hat Cedar',
    ])
  })

  it('are the instrument that is asked for before what others play the same way', async () => {
    const stabs = libraryOf({
      '/sounds': [
        listed('Stabs/Chord Stab Alder.wav', { number: 1, seconds: 0.5 }),
        listed('Stabs/Chord Stab Birch.wav', { number: 2, seconds: 0.5 }),
        loop('Organ Loops/Organ Cedar 120bpm loop.wav', 3, 120),
        listed('Keys/Tonewheel Dogwood.wav', { number: 4, seconds: 2 }),
      ],
    })
    const asked = { text: 'organ chord stab', from: 'library' }
    const { own } = await told(asked, { library: stabs })
    expect(own.slice(0, 2)).toEqual(['Tonewheel Dogwood', 'Organ Cedar 120bpm loop'])
    expect(own.slice(2).sort()).toEqual(['Chord Stab Alder', 'Chord Stab Birch'])
  })

  it('are the thing itself before what is only of its kind', async () => {
    const asked = { text: 'violin', kind: 'loop', key: 'G minor', from: 'library' }
    const { own } = await told({ ...asked, tempo: 120 })
    expect(own[0]).toBe('Violin Thin 100bpm Emin loop')
    expect(own).toContain('Cello Low 120bpm Gmin loop')
    // Also where it does not go into the piece at all, and the others do.
    const { text, own: far } = await told({ ...asked, tempo: 140 })
    expect(lineOf(text, 'Violin Thin 100bpm Emin loop')).toContain('does not go round at 140 BPM')
    expect(far[0]).toBe('Violin Thin 100bpm Emin loop')
    expect(far).toContain('Cello Low 120bpm Gmin loop')
  })
})

describe('what there is to choose between', () => {
  const series = (pack: string, name: string, from: number): Filed[] =>
    Array.from({ length: 9 }, (_, i) =>
      listed(`${pack}/${name} ${i + 1}.wav`, { number: from + i, seconds: 0.4 }),
    )

  it('is not one series where others are as good', async () => {
    const library = libraryOf({
      '/sounds': [...series('Big Pack', 'Kick Round', 1), ...series('Other Pack', 'Kick Hard', 20)],
    })
    const { own } = await told({ text: 'kick', from: 'library' }, { library })
    expect(own).toHaveLength(8)
    expect(own.slice(0, 2).map((name) => name.replace(/ \d$/, ''))).toEqual(
      expect.arrayContaining(['Kick Round', 'Kick Hard']),
    )
    expect(own.filter((name) => name.startsWith('Kick Round'))).toHaveLength(4)
  })

  it('is not one series of a folder, and not one folder, where there are others', async () => {
    const families = ({ own }: { own: string[] }): string[] =>
      own.slice(0, 2).map((name) => name.replace(/ \d$/, ''))
    const twoSeries = libraryOf({
      '/sounds': [...series('One Pack', 'Kick Round', 1), ...series('One Pack', 'Kick Hard', 20)],
    })
    expect(families(await told({ text: 'kick', from: 'library' }, { library: twoSeries }))).toEqual(
      expect.arrayContaining(['Kick Round', 'Kick Hard']),
    )

    const names = ['Round', 'Hard', 'Soft', 'Low', 'Thin', 'Wide', 'Old', 'New']
    const twoFolders = libraryOf({
      '/sounds': [
        ...names.map((name, i) => listed(`Big Pack/Kick ${name}.wav`, { number: i + 1 })),
        listed('Other Pack/Kick Last.wav', { number: 20 }),
      ],
    })
    const { own } = await told({ text: 'kick', limit: 2, from: 'library' }, { library: twoFolders })
    expect(own).toContain('Kick Last')
  })

  it('is told with how much there is, as many as are asked for', async () => {
    const library = libraryOf({ '/sounds': series('Big Pack', 'Kick Round', 1) })
    const { text, own } = await told({ text: 'kick', limit: 3, from: 'library' }, { library })
    expect(own).toHaveLength(3)
    expect(text).toContain('In the library, 3 of 9:')
    expect((await told({ text: 'kick', limit: 9 }, { library })).text).toContain('In the library:')
    // What is only of its kind is not counted.
    const { text: one } = await told({ text: 'violin', limit: 1, from: 'library' })
    expect(one).toContain('In the library:\n')
    const { own: kind } = await told({ text: 'violin', limit: 5, from: 'library' })
    expect(kind).toHaveLength(5)
  })

  it('has what is away after all that is here', async () => {
    const gone = listed('Dusty Kick.wav', { number: 1, seconds: 0.4 })
    const library = libraryOf({
      '/sounds': [
        { found: { ...gone.found, place: { ...gone.found.place, away: true } } },
        listed('Deep/Kick.wav', { number: 2, seconds: 0.4 }),
      ],
    })
    // Also where it is the very thing, and the other is only of its kind.
    const { text, own } = await told({ text: 'dusty kick', from: 'library' }, { library })
    expect(own).toEqual(['Kick', 'Dusty Kick'])
    expect(lineOf(text, 'Dusty Kick')).toContain('away: it was not there when last looked for')
  })
})

describe('instruments, loops and one-shots', () => {
  it('are told apart, and an instrument stands for its recordings', async () => {
    const all = await told({ text: 'cello', from: 'library', limit: 20 })
    expect(all.own).toContain('Cello')
    expect(all.own).not.toContain('Cello C3')

    expect((await told({ text: 'cello', kind: 'instrument' })).own).toEqual(['Cello'])
    const loops = await told({ text: 'cello', kind: 'loop' })
    expect(loops.own).toContain('Cello Low 120bpm Gmin loop')
    expect(loops.own.filter((name) => !name.includes('loop'))).toEqual([])
    const single = await told({ text: 'cello', kind: 'one-shot' })
    expect(single.own).toEqual(['Cello C2', 'Cello Pluck', 'Cello C3', 'Cello C4', 'Cello C5'])
  })

  it('last as long as is asked', async () => {
    const short = await told({ text: 'cello', kind: 'one-shot', seconds: [1, 3] })
    expect(short.own).toEqual(['Cello Pluck'])
  })

  it('last about as long as one number says, from three quarters of it to four thirds', async () => {
    // The pluck lasts two seconds, and the notes four.
    const about = async (seconds: JsonValue): Promise<string[]> =>
      (await told({ text: 'cello', kind: 'one-shot', from: 'library', seconds })).own
    expect(await about(1.45)).toEqual([])
    expect(await about(1.55)).toEqual(['Cello Pluck'])
    expect(await about(2.6)).toEqual(['Cello Pluck'])
    expect(await about(2.7)).toEqual([])
    expect(await about(4)).toEqual(['Cello C2', 'Cello C3', 'Cello C4', 'Cello C5'])
    // From two to two is no more and no less than that.
    expect(await about([2, 2])).toEqual(['Cello Pluck'])
  })

  it.each([
    ...['2', ' 2 ', '~2', '~ 2', '2s', '2 sec', '2 secs', 'about 2 seconds', 'About 2 S'],
    ...['[0.5, 3]', '0.5, 3', '.5 - 3', '.5 – 3', '1 to 3 s', '1 TO 3 S', '1s-3s'],
  ])('last as long as "%s" says, which some clients send as a text', async (seconds) => {
    const asked = { text: 'cello', kind: 'one-shot', from: 'library', seconds }
    expect((await told(asked)).own).toEqual(['Cello Pluck'])
  })

  it('are all that lies in a folder where nothing else is asked', async () => {
    const { own } = await told({ in: 'Field' })
    expect(own.sort()).toEqual(['Dumpster', 'Footsteps On Gravel'])
  })
})

describe('a folder', () => {
  it.each(['Old Wood', 'packs/Old Wood', `${PACKS}/packs/Old Wood`, '~/Packs/packs/old wood/'])(
    'is named as %s',
    async (folder) => {
      const { own } = await told({ in: folder, text: 'cello' })
      expect(own).toEqual(['Cello Low 120bpm Gmin loop', 'Cello Pluck'])
    },
  )

  it('that is not there is told with the nearest', async () => {
    const answer = await find({ in: 'Old Woods', text: 'cello' })
    expect(answer).toEqual({
      text: 'The library has no folder "Old Woods". Was "Old Wood" meant?',
      failed: true,
    })
    expect(await find({ in: 'Trumpets', text: 'cello' })).toEqual({
      text: 'The library has no folder "Trumpets". sound_folders without "in" tells which there are.',
      failed: true,
    })
  })
})

describe('what is like another', () => {
  const DULL: Partial<HeardSound> = { brightnessHz: 300, shares: [0.8, 0.15, 0.04, 0.01] }
  const BRIGHT: Partial<HeardSound> = { brightnessHz: 9000, shares: [0, 0.05, 0.35, 0.6] }
  const library = libraryOf({
    '/sounds': [
      listed('Top/Kick Round.wav', { number: 1, heard: DULL }),
      listed('Top/Hat Thin.wav', { number: 2, heard: BRIGHT }),
      listed('Low/Tom Deep.wav', { number: 3, heard: DULL }),
      listed('Low/Snare Crisp.wav', { number: 4, heard: BRIGHT }),
    ],
  })

  it('is found by its id and by its name, the most like it first, and itself left out', async () => {
    const byName = await told({ like: 'Kick Round' }, { library })
    expect(byName.text).toContain('In the library, the most like "Kick Round" first:')
    expect(byName.own).toHaveLength(3)
    expect(byName.own[0]).toBe('Tom Deep')
    expect(byName.builtIn).toEqual([])
    // Also as an answer writes both.
    for (const like of [madeId(1), `${madeId(1)} ("Kick Round")`]) {
      expect((await told({ like }, { library })).own).toEqual(byName.own)
    }
    expect((await told({ like: 'Hat Thin' }, { library })).own[0]).toBe('Snare Crisp')
  })

  it('has to be what the words say as well', async () => {
    const { own } = await told({ like: 'Kick Round', text: 'snare' }, { library })
    expect(own).toEqual(['Snare Crisp'])
  })

  it('is no list of all there is, and where nothing is like it that is said', async () => {
    const { text } = await told({ like: 'Kick Round', seconds: [500, 600] }, { library })
    expect(text).toBe(
      `Nothing is really that. There is something without "seconds": ${madeId(3)} ("Tom Deep"), ${madeId(2)} ("Hat Thin") and ${madeId(4)} ("Snare Crisp").`,
    )
  })

  it('is said to be unknown where there is no such sound', async () => {
    const { text, failed } = await find({ like: 'Cello Plucked' })
    expect(failed).toBe(true)
    expect(text).toContain('The library has no sound "Cello Plucked". Was ')
    expect(text).toContain(`${madeId(6)} ("Cello Pluck")`)
    // A kick is not what was meant, and is not asked about.
    expect((await find({ like: 'Cello Plucked' }, { library })).text).toBe(
      'The library has no sound "Cello Plucked". With "text" in the place of "like" it is looked for by what it is.',
    )
  })
})

describe('what comes with the package', () => {
  it('follows what a person has, with half as many', async () => {
    const both = await told({ text: 'cello', limit: 4 })
    expect(both.own).toHaveLength(4)
    expect(both.builtIn).toHaveLength(2)
    expect(both.text.indexOf('In the library')).toBeLessThan(
      both.text.indexOf('What comes with Live Mix:'),
    )
    const alone = await told({ text: 'cello', limit: 4, from: 'built-in' })
    expect(alone.own).toEqual([])
    expect(alone.builtIn).toHaveLength(4)
    expect((await told({ text: 'cello', from: 'library' })).builtIn).toEqual([])
  })

  it('is all there is for an effect and a sound effect', async () => {
    const echo = await told({ text: 'tape echo', kind: 'effect', limit: 3 })
    expect(echo.own).toEqual([])
    expect(echo.builtIn[0]).toBe('tape-echo')
    expect(echo.kinds).toEqual(['effect', 'effect', 'effect'])
    expect(echo.text).toContain('An effect goes into "effects" as {"device":"tape-echo"}.')

    const steps = await told({ text: 'footsteps on gravel', kind: 'recipe' })
    expect(steps.own).toEqual([])
    expect(steps.builtIn[0]).toBe('footstep-gravel')
    expect(steps.text).toContain('{"from":"footstep-gravel"}')
    expect(steps.text).toContain('A part plays one with {"sound":"footstep-gravel"}.')
  })

  it('is of the kind that is asked for, and lasts as long', async () => {
    const asked = { text: 'tape', from: 'built-in', limit: 4 }
    expect((await told(asked)).kinds).toContain('effect')
    const { text } = await told({ ...asked, kind: 'instrument' })
    expect(text).toContain(': instrument (')
    expect(text).not.toContain(': effect (')

    const water = { text: 'water', kind: 'recipe', limit: 12 }
    expect((await told(water)).builtIn).toContain('stream')
    const short = await told({ ...water, seconds: [0, 2] })
    expect(short.builtIn).toContain('splash-small')
    expect(short.builtIn).not.toContain('stream')
  })

  it('is looked through to its end for the loops among the sound effects', async () => {
    // Those that go round come after others of the family that are told of as well.
    const asked = { text: 'machine', from: 'built-in', limit: 3 }
    const all = await told({ ...asked, kind: 'recipe' })
    const once = await told({ ...asked, kind: 'one-shot' })
    expect(once.builtIn).toHaveLength(3)
    expect(all.builtIn).not.toEqual(expect.arrayContaining(once.builtIn))
  })

  it('is not told as what was asked for where it only comes near', async () => {
    const { text, builtIn } = await told({ text: 'engine', kind: 'instrument' })
    expect(builtIn).toEqual([])
    expect(text).toContain(
      'Nothing is really that. There is something without "kind": engine-idle, engine-start and steam-hiss.',
    )
    expect(text).toContain('\n\nThe nearest of what comes with Live Mix:\n- ')
    expect(text).toContain('Breath engine')
  })

  it('is called near to nothing that it has nothing to do with', async () => {
    const { text } = await told({ text: 'helicopter', kind: 'instrument' })
    expect(text).toBe('Nothing is really that. There is something without "kind": helicopter.')
  })

  it('is told with its presets as they are written', async () => {
    const { text } = await told({ text: 'cello bed', kind: 'instrument', from: 'built-in' })
    expect(text).toContain('- tape-orchestra with the preset "Cello bed": instrument (strings), ')
    expect(text).toContain('A part plays one with {"sound":"tape-orchestra","preset":"Cello bed"}.')
  })

  it('is listed by its family where only a kind is said', async () => {
    const effects = await told({ kind: 'effect' })
    expect(effects.text).toMatch(
      /^What comes with Live Mix, by its family\. Most have presets too:/,
    )
    expect(effects.text).toMatch(/^- space: .*\bhall-reverb\b/m)
    expect(effects.text).not.toContain('tape-echo-wash')

    const instruments = await told({ kind: 'instrument' })
    expect(instruments.own).toEqual(['Cello'])
    expect(instruments.text).toMatch(/^- keys: .*\bfelt-piano\b/m)

    // What a person has of it is there to choose from, so it is told, and nothing else is listed.
    const own = await told({ kind: 'loop' })
    expect(own.own).toContain('Dusty Break 92bpm')
    expect(own.text).not.toContain('What comes with Live Mix')

    const round = await told({ kind: 'loop', from: 'built-in' })
    expect(round.text).toMatch(/^What comes with Live Mix, by its family:/)
    expect(round.text).toContain('rain-light')
    expect(round.text).not.toContain('footstep-gravel')
    const once = await told({ kind: 'one-shot', from: 'built-in' })
    expect(once.text).toContain('footstep-gravel')
    expect(once.text).not.toContain('rain-light')

    expect((await told({ kind: 'recipe', seconds: [0, 0.1] })).text).not.toContain('rain-light')
    expect((await told({ kind: 'recipe', seconds: [500, 600] })).text).toBe(
      'Nothing that comes with Live Mix is of that kind and lasts that long.',
    )
  })
})

describe('a request without words', () => {
  const single = libraryOf({
    '/sounds': [
      listed('Field/Dumpster.wav', { number: 1, seconds: 3 }),
      listed('Kicks/Kick.wav', { number: 2, seconds: 0.4 }),
    ],
  })

  it('lists what comes with the package where a person has none of the kind, and says so', async () => {
    const loops: readonly JsonObject[] = [{ kind: 'loop' }, { kind: 'loop', text: ' ' }]
    for (const asked of loops) {
      const { text, own } = await told(asked, { library: single })
      expect(own).toEqual([])
      expect(text).toMatch(
        /^The person's own folders hold no loop\.\n\nWhat comes with Live Mix, by its family:\n- /,
      )
      expect(text).toContain('rain-light')
      expect(text).not.toContain('footstep-gravel')
    }
    const { text } = await told({ kind: 'instrument' }, { library: single })
    expect(text).toMatch(/^The person's own folders hold no instrument\.\n\nWhat comes with /)
    // It is not said of folders that nobody has named.
    const none = await told({ kind: 'loop' }, { library: libraryOf({}, []) })
    expect(none.text).toMatch(/^What comes with Live Mix, by its family:\n- /)
    expect(none.text).not.toContain('hold no loop')
  })

  it.each<[string, JsonObject]>([
    [
      "The person's own folders hold no loop. sound_folders tells what there is in the library.",
      { kind: 'loop', from: 'library' },
    ],
    [
      '"Field" holds no instrument. sound_folders tells what there is in the library.',
      { kind: 'instrument', in: 'Field' },
    ],
    [
      `The person's own folders hold no one-shot that lasts that long. There is something without "seconds": ${madeId(1)} ("Dumpster") and ${madeId(2)} ("Kick").`,
      { kind: 'one-shot', from: 'library', seconds: [20, 30] },
    ],
    [
      `"Kicks" holds nothing that lasts that long. There is something without "in": ${madeId(1)} ("Dumpster"), or without "seconds": ${madeId(2)} ("Kick").`,
      { in: 'Kicks', seconds: [2, 4] },
    ],
  ])('is answered with "%s" where only that is looked through', async (text, asked) => {
    expect((await told(asked, { library: single })).text).toBe(text)
  })
})

describe('an empty name', () => {
  it.each(['', '  '])('is no sound that something could be like: %j', async (like) => {
    expect(await find({ like })).toMatchObject({
      text: '"like" is empty. It is the id or the name of a sound in the library, as this tool gives it.',
      failed: true,
    })
  })

  it('is no folder, and as good as none', async () => {
    const asked = { text: 'dumpster' }
    expect((await told({ ...asked, in: '' })).text).toBe((await told(asked)).text)
    expect((await told({ kind: 'recipe', text: 'rain', in: ' ' })).text).toBe(
      (await told({ kind: 'recipe', text: 'rain' })).text,
    )
  })
})

describe('what is not there', () => {
  it('is said, with the nearest', async () => {
    const { text, own } = await told({ text: 'trumpet', from: 'library' })
    expect(own).toEqual([])
    expect(text).toMatch(
      /^There is no "trumpet" in the library\.\n\nThe nearest in the library:(\n- lib:.*){3}\n\n/,
    )
    // Said once.
    expect(text.split('"trumpet"')).toHaveLength(2)
  })

  it('is said with what to ask instead, where nothing comes near', async () => {
    const asked = { text: 'qwertzuiop' }
    const unmet = 'Nothing has to do with "qwertzuiop".'
    const library = 'sound_folders tells what there is in the library.'
    const builtIn = 'A "kind" alone lists what comes with Live Mix.'
    expect((await told(asked)).text).toBe(
      `Nothing is really that. ${library} ${builtIn}\n\n${unmet}`,
    )
    expect((await told({ ...asked, from: 'library' })).text).toBe(
      `Nothing is really that. ${library}\n\n${unmet}`,
    )
    expect((await told({ ...asked, from: 'built-in' })).text).toBe(
      `Nothing is really that. ${builtIn}\n\n${unmet}`,
    )
  })

  it('is said of what a person owns where something that comes with the package is it', async () => {
    const { text, own, builtIn } = await told({ text: 'thunder' })
    expect(own).toEqual([])
    expect(builtIn.length).toBeGreaterThan(0)
    expect(text).toMatch(/^Nothing in the library is that\.\n\nWhat comes with Live Mix:\n- /)
  })

  it('is said where a person has only others of its kind, and the example is what is called so', async () => {
    const keys = libraryOf({ [OWN]: [loop('Keys/Night Keys 100bpm Emin loop.wav', 1, 100)] })
    const { text, own } = await told({ text: 'celesta' }, { library: keys })
    expect(own).toEqual(['Night Keys 100bpm Emin loop'])
    expect(text).toMatch(/^There is no "celesta" in the library\. The nearest in it:\n- lib:/)
    expect(text).toContain('A part plays one with {"sound":"mallets","preset":"Celesta"}.')
    // Where that is all there is, it is the example.
    const alone = await told({ text: 'celesta', from: 'library' }, { library: keys })
    expect(alone.text).toContain(`A part plays one with {"sound":"${madeId(1)}"}.`)
    const called = await told({ text: 'keys' }, { library: keys })
    expect(called.text).toMatch(/^In the library:\n/)
    expect(called.text).toContain(`A part plays one with {"sound":"${madeId(1)}"}.`)
  })

  it('is said with the condition that stands in the way', async () => {
    const asked = { text: 'cello', kind: 'loop', from: 'library' }
    // As many are named as somebody can choose from, by what each is asked for with.
    expect((await told({ ...asked, seconds: [20, 30] })).text).toMatch(
      /^Nothing is really that\. There is something without "seconds": (lib:\w+ \("Cello [^"]+"\)(, | and |\.$)){3}/,
    )
    const elsewhere = await told({ text: 'cello', in: 'Field' })
    expect(elsewhere.text).toContain('Nothing is really that. There is something without "in": ')
    const here = await told({ ...asked, in: 'Old Wood', seconds: [1, 3] })
    expect(here.text).toMatch(
      /There is something without "kind": lib:.*, or without "seconds": lib:/,
    )
  })

  it('names the words that nothing meets', async () => {
    const { text, own } = await told({ text: 'zorbing cello' })
    expect(own).toContain('Cello')
    expect(text).toContain('Nothing has to do with "zorbing".')
    // One that has to do with something in either of the two is none of them.
    const { text: both } = await told({ text: 'zorbing thunder cello' })
    expect(both).toContain('Nothing has to do with "zorbing".')
    expect((await told({ text: 'cello' })).text).not.toContain('Nothing has to do with')
  })

  it('says of what was not wanted only that no name is without it', async () => {
    const { text, own } = await told({ text: 'cello, no pluck', from: 'library' })
    expect(own).toContain('Cello Low 120bpm Gmin loop')
    expect(own).not.toContain('Cello Pluck')
    expect(text).toContain('Nothing says that it has "no pluck".')
    expect(text).not.toContain('Nothing has to do with')
    const both = await told({ text: 'zorbing cello, no pluck', from: 'library' })
    expect(both.text).toContain('Nothing has to do with "zorbing".')
    expect(both.text).toContain('Nothing says that it has "no pluck".')
  })

  it('does not say so of a word where there was nothing to look at', async () => {
    const nowhere = { text: 'cello', seconds: [500, 600] }
    const own = { ...nowhere, from: 'library', kind: 'instrument', in: 'Field' }
    expect((await told(own)).text).toBe(
      'Nothing is really that. sound_folders tells what there is in the library.',
    )
    const builtIn = { ...nowhere, from: 'built-in', kind: 'recipe' }
    expect((await told(builtIn)).text).toBe(
      'Nothing is really that. A "kind" alone lists what comes with Live Mix.',
    )
  })
})

describe('how a sound is used', () => {
  it('is shown with the first that was found', async () => {
    const loops = await told({ text: 'break', from: 'library', kind: 'loop' })
    expect(loops.text).toContain(`A part plays one with {"sound":"${madeId(7)}"}.`)
    expect(loops.text).toContain('A loop runs with {"hold":true}')
    const single = await told({ text: 'dumpster', from: 'library' })
    expect(single.text).toContain(`A part plays one with {"sound":"${madeId(9)}"}.`)
    expect(single.text).not.toContain('A loop runs')
  })
})

describe('a call that cannot be followed', () => {
  it.each<[string, JsonObject, Partial<ToolHost>?]>([
    [
      '"in" and "like" look among the person\'s own sounds, and "kind": "effect" only in what comes with Live Mix. Leave one of them out.',
      { in: 'Field', like: 'Dumpster', kind: 'effect' },
    ],
    [
      '"in" looks among the person\'s own sounds, and "from": "built-in" only in what comes with Live Mix. Leave one of them out.',
      { in: 'Field', from: 'built-in' },
    ],
    [
      'There is no library of a person\'s own sounds here. Without "in" it looks through what comes with Live Mix.',
      { in: 'Field', text: 'rain' },
      { library: undefined },
    ],
    [
      'Say what to look for: "text" in ordinary words, a "kind", or both. sound_folders tells what there is in the library.',
      { limit: 3 },
    ],
    [
      '"H minor" is no key. One is written as "D minor", "Bb" or "F# dorian".',
      { text: 'cello', key: 'H minor' },
    ],
    ...[
      ...[[4, 0.5], [1, 2, 3], [], [1, '3'], -1, 'a while', null, { least: 1 }],
      // What has a number in it and says something else of it.
      ...['under 3', '<3', '3+', '-3', '1:30', '1,5', '2 bars'],
    ].map((seconds): [string, JsonObject] => [
      '"seconds" is the least and then the most, as [0.5, 4], or one number for about that long.',
      { text: 'cello', seconds },
    ]),
  ])('is answered with "%s"', async (text, args, over) => {
    expect(await find(args, over)).toEqual({ text, failed: true })
  })
})

describe('a library that is not read yet', () => {
  const library = libraryOf(DISK, [])
  const knownFolders = () => [{ name: 'Packs', path: PACKS }]

  it('is told of with the folders this computer has, after what comes with the package', async () => {
    const { text, builtIn } = await told({ text: 'cello' }, { library, knownFolders })
    expect(builtIn.length).toBeGreaterThan(0)
    expect(text).toContain(
      `None of the person's own sounds are in the library yet. add_sounds takes a folder of them. This computer has Packs (${PACKS}).`,
    )
    expect((await told({ kind: 'effect' }, { library })).text).not.toContain('add_sounds')
  })

  it('has nothing to look through, where only that is asked for', async () => {
    expect(await find({ text: 'cello', from: 'library' }, { library })).toEqual({
      text: "None of the person's own sounds are in the library yet. add_sounds takes a folder of them.",
      failed: true,
    })
  })

  it.each<[string, LibraryScan['doing'], number, number]>([
    [
      `"${PACKS}" is still being read, 12 of 400 files so far, so there can be more later.`,
      ...(['reading', 12, 400] as const),
    ],
    [
      `"${PACKS}" is still being read, 12 files so far, so there can be more later.`,
      ...(['listing', 12, 0] as const),
    ],
    [
      `388 files of "${PACKS}" wait to be read. add_sounds with that folder goes on with it.`,
      ...(['waiting', 12, 400] as const),
    ],
  ])('says "%s"', async (expected, doing, done, total) => {
    const scan = { folder: PACKS, doing, done, total }
    const scanned = {
      ...LIBRARY,
      search: async (query: Parameters<typeof LIBRARY.search>[0]) => ({
        ...(await LIBRARY.search(query)),
        scan,
      }),
    }
    expect((await told({ text: 'cello' }, { library: scanned })).text).toContain(expected)
  })

  it('is asked for what other programs have written since, before anything in it is looked for', async () => {
    let isFresh = false
    const others = libraryOf(DISK)
    const fresh = {
      ...others,
      refresh: () => {
        isFresh = true
        return Promise.resolve()
      },
      folders: () => (isFresh ? others.folders() : []),
    }
    expect((await told({ in: 'Field' }, { library: fresh })).own).toHaveLength(2)
  })

  it('that cannot be opened is in the way of nobody who looks in what ships', async () => {
    const refresh = () => Promise.reject(new Error('The library is of a later version.'))
    const library = { ...libraryOf(DISK, []), refresh }
    const asked = { text: 'felt piano', kind: 'instrument' }
    expect((await told({ ...asked, from: 'built-in' }, { library })).builtIn).toContain(
      'felt-piano',
    )
    expect((await find(asked, { library })).text).toContain('The library is of a later version.')
  })
})

describe('what was rejected', () => {
  const PIANOS = '/home/me/Pianos'
  const DRUMS = '/home/me/Drums'
  const NOTES = ['C2', 'E2', 'G#2', 'C3', 'E3', 'G#3', 'C4', 'E4', 'G#4', 'C5', 'E5', 'G#5']
  const kick = (path: string, number: number): Filed =>
    listed(`${path}.wav`, { number, seconds: 0.4 })
  const DISKS: Disk = {
    [PIANOS]: [
      ...NOTES.map((note, index) =>
        listed(`Old Piano/Piano ${note}.wav`, {
          ...{ number: 100 + index, seconds: 3 },
          heard: { pitch: { value: 36 + 4 * index, sure: 0.9 } },
        }),
      ),
      listed('Room/Upright Piano.wav', { number: 120, seconds: 3 }),
    ],
    [DRUMS]: [
      ...[1, 2, 3].map((number) => kick(`One Pack/Kicks/Kick ${number}`, number)),
      ...[1, 2, 3].map((number) => kick(`Other Pack/Kicks/Kick ${number}`, 10 + number)),
    ],
  }
  let library = libraryOf(DISKS)
  beforeEach(() => {
    library = libraryOf(DISKS)
  })

  /** What a host has after a person said this of sounds. */
  async function after(
    said: readonly Partial<SaidOfSounds>[],
    over: Partial<ToolHost> = {},
  ): Promise<Partial<ToolHost>> {
    const host = { library, records: memoryRecords(), ...over }
    for (const each of said) {
      const read = await readRejections({ when: '2031-04-05T06:07:08Z', ...each }, hostOf(host))
      if ('wrong' in read) throw new Error(read.wrong.join('\n'))
      await read.keep()
    }
    return host
  }
  /** The line of an answer that says what was left out. */
  const leftOut = (text: string): string =>
    text.split('\n').find((line) => line.includes('left out')) ?? ''
  /** The instruments of the package that play what is told. */
  const playedBy = (ids: readonly string[]): string[] =>
    ids.map((id) => catalogueEntries().find((entry) => entry.id === id)?.instrument ?? id)

  it('is a whole folder, and what lies elsewhere is told, with how many were left out and why', async () => {
    const asked = { text: 'piano', from: 'library' }
    expect((await told(asked, { library })).own).toEqual(['Piano', 'Upright Piano'])
    const over = await after([
      { reject: ['Old Piano'], whole: 'folder', said: 'tinny, like a toy' },
    ])
    const { text, own } = await told(asked, over)
    expect(own).toEqual(['Upright Piano'])
    expect(text).toContain('In the library:\n')
    expect(text).toContain(
      `\n\n12 were left out, because they were rejected: the folder "Old Piano" ("tinny, like a toy"). keep_verdict {"allow":["${PIANOS}/Old Piano"]} offers them again.\n\n`,
    )
  })

  it('is not what something is to be like, where another sound is called so', async () => {
    const dull: Partial<HeardSound> = { brightnessHz: 300, shares: [0.8, 0.15, 0.04, 0.01] }
    const bright: Partial<HeardSound> = { brightnessHz: 9000, shares: [0, 0.05, 0.35, 0.6] }
    const two = libraryOf({
      '/a': [
        listed('Tap.wav', { number: 1, heard: dull }),
        listed('Dull.wav', { number: 3, heard: dull }),
      ],
      '/b': [
        listed('Tap.wav', { number: 2, heard: bright }),
        listed('Bright.wav', { number: 4, heard: bright }),
      ],
    })
    const isLike = async (over: Partial<ToolHost>): Promise<string | undefined> =>
      (await told({ like: 'Tap', from: 'library' }, over)).own.find((name) => name !== 'Tap')
    const first = await isLike({ library: two })
    const taken = first === 'Dull' ? 1 : 2
    const over = await after([{ reject: [madeId(taken)] }], { library: two })
    expect([first, await isLike(over)].sort()).toEqual(['Bright', 'Dull'])
  })

  it('leaves a list with nothing else of its kind where all of it was rejected', async () => {
    const over = await after([
      { reject: ['One Pack', 'Other Pack'], whole: 'folder', said: 'all click' },
    ])
    const first = async (asked: JsonObject): Promise<string | undefined> =>
      (await told(asked, over)).text.split('\n')[0]
    // What was rejected is not named as what there is.
    expect(await first({ kind: 'one-shot', in: 'Drums' })).toMatch(
      /^"Drums" holds no other one-shot\. There is something without "in": lib:\w+ \("Piano C2"\), /,
    )
    expect(await first({ in: 'Drums' })).toMatch(
      /^"Drums" holds nothing else\. There is something without "in": lib:\w+ \("/,
    )
    // Of these there were none to reject.
    expect(await first({ kind: 'loop', in: 'Drums' })).toBe(
      `"Drums" holds no loop. sound_folders tells what there is in the library.`,
    )
  })

  it('is what comes into a folder later as well', async () => {
    const disk = { [DRUMS]: [kick('Pack/Kick Round', 1)] }
    const over = await after([{ reject: ['Kick Round'], whole: 'folder' }], {
      library: libraryOf(disk),
    })
    const later = libraryOf({
      [DRUMS]: [...disk[DRUMS], kick('Pack/Kick New', 2), kick('Pack/Deeper/Kick Low', 3)],
    })
    const { own, text } = await told({ text: 'kick', from: 'library' }, { ...over, library: later })
    expect(own).toEqual([])
    expect(leftOut(text)).toContain('3 were left out')
  })

  it('is an instrument of the package, by its name and by what it is like, until it is lifted', async () => {
    const asked: readonly JsonObject[] = [
      { text: 'felt piano' },
      { text: 'soft dark piano', kind: 'instrument', limit: 20 },
      { kind: 'instrument' },
    ]
    const before = await Promise.all(asked.map((args) => told(args, { library: undefined })))
    expect(playedBy(before[0].builtIn)).toContain('felt-piano')
    expect(playedBy(before[1].builtIn)).toContain('felt-piano')
    expect(before[2].text).toMatch(/\bfelt-piano\b/)

    const over = await after([{ reject: ['felt-piano'], said: 'too dark' }], { library: undefined })
    for (const args of asked) {
      const { text, builtIn } = await told(args, over)
      expect(playedBy(builtIn)).not.toContain('felt-piano')
      expect(leftOut(text)).toBe(
        '1 was left out, because it was rejected: felt-piano ("too dark"). keep_verdict {"allow":["felt-piano"]} offers it again.',
      )
      expect(text.replace(leftOut(text), '')).not.toMatch(/\bfelt-piano\b/)
    }
    const lifted = await readRejections({ allow: ['felt-piano'], when: 'now' }, hostOf(over))
    if ('keep' in lifted) await lifted.keep()
    expect(await Promise.all(asked.map((args) => told(args, over)))).toEqual(before)
  })

  it('is one preset of an instrument, and the others are still told', async () => {
    const over = await after([{ reject: ['felt-piano: Bare'], said: 'it clacks' }])
    const { text } = await told({ text: 'felt piano', from: 'built-in', limit: 20 }, over)
    expect(text).toContain('- felt-piano: ')
    expect(text).toContain('- felt-piano with the preset "Felt": ')
    expect(text).not.toContain('- felt-piano with the preset "Bare"')
    expect(leftOut(text)).toContain(
      '1 was left out, because it was rejected: felt-piano with the preset "Bare" ("it clacks"). keep_verdict {"allow":["felt-piano: Bare"]} offers it again.',
    )
    // As it comes it has the preset "Felt", so a no to that is one to both.
    const felt = await told(
      { text: 'felt piano', from: 'built-in', limit: 20 },
      await after([{ reject: ['felt-piano: Felt'] }]),
    )
    expect(felt.text).not.toContain('- felt-piano: ')
    expect(felt.text).not.toContain('- felt-piano with the preset "Felt": ')
    expect(felt.text).toContain('- felt-piano with the preset "Bare": ')
  })

  it('is the folder of one pack, and not that of another with a folder and files of the same names', async () => {
    const asked = { text: 'kick', from: 'library' }
    const over = await after([
      { reject: ['One Pack/Kicks/Kick 2'], whole: 'folder', said: 'all click' },
    ])
    const { text, data } = await find(asked, { ...over })
    const { library: own } = data as unknown as { library: Named[] }
    expect(own.map(({ id }) => id)).toEqual([11, 12, 13].map(madeId))
    expect(leftOut(text)).toContain('3 were left out')
    expect(leftOut(text)).toContain(`{"allow":["${DRUMS}/One Pack/Kicks"]}`)
    // Nor that of a folder of the same way in another one that was named.
    const both = libraryOf({
      '/a': [kick('Kicks/Kick 1', 1)],
      '/b': [kick('Kicks/Kick 1', 2)],
    })
    const one = await after([{ reject: [madeId(1)], whole: 'folder' }], { library: both })
    const { text: other } = await told(asked, one)
    expect(other).toContain(`- ${madeId(2)} "Kick 1"`)
    expect(other).not.toContain(`- ${madeId(1)} "Kick 1"`)
  })

  it('is an instrument of the library with every recording it plays, also where one-shots are looked for', async () => {
    const over = await after([{ reject: ['Piano'], said: 'tinny' }])
    const all = await told({ text: 'piano', from: 'library', limit: 20 }, over)
    expect(all.own).toEqual(['Upright Piano'])
    expect(leftOut(all.text)).toMatch(/^1 was left out, .*: lib:\w+ "Piano" \("tinny"\)\./)
    const single = await told({ text: 'piano', kind: 'one-shot', from: 'library', limit: 20 }, over)
    expect(single.own).toEqual(['Upright Piano'])
    expect(leftOut(single.text)).toMatch(/^12 were left out, .*: lib:\w+ "Piano" \("tinny"\)\./)
    const byKind = await told({ kind: 'instrument', from: 'library' }, over)
    expect(byKind.own).toEqual([])
  })

  it('is one that lies in a rejected folder alone, and one that lies elsewhere too is told by that place', async () => {
    const twice = kick('Kicks/Kick Twice', 1)
    const both = libraryOf({
      '/a': [twice, kick('Kicks/Kick Once', 2)],
      '/b': [
        {
          ...twice,
          found: { ...twice.found, place: { ...twice.found.place, path: 'Best/Kick Twice.wav' } },
        },
      ],
    })
    const asked = { text: 'kick', from: 'library' }
    expect(lineOf((await told(asked, { library: both })).text, 'Kick Twice')).toContain(
      'in "Kicks"',
    )
    const over = await after([{ reject: ['Kick Once'], whole: 'folder' }], { library: both })
    const { own, text } = await told(asked, over)
    expect(own).toEqual(['Kick Twice'])
    expect(lineOf(text, 'Kick Twice')).toContain('in "Best"')
    expect(leftOut(text)).toContain('1 was left out')
    // Once both of them are rejected it is out.
    const none = await after([{ reject: ['/b/Best'], whole: 'folder' }], over)
    expect((await told(asked, none)).own).toEqual([])
  })

  it('is an instrument, and one of its recordings that lies elsewhere too is told by that place', async () => {
    const notes = NOTES.map((note, index) =>
      listed(`Old/Piano ${note}.wav`, { number: index + 1, seconds: 3 }),
    )
    const both = libraryOf({
      '/a': notes,
      '/b': [listed('New/Piano C4.wav', { number: 7, seconds: 3 })],
    })
    const over = await after([{ reject: ['/a/Old'], whole: 'folder' }], { library: both })
    const { text, own } = await told({ text: 'piano', from: 'library' }, over)
    expect(own).toEqual(['Piano C4'])
    expect(text).toContain(`In the library:\n- ${madeId(7)} "Piano C4"`)
  })

  it('is no longer the nearest, where nothing is what was asked for', async () => {
    const asked = { text: 'trumpet', from: 'library' }
    const nearest = (text: string): string[] => text.match(/lib:\w+(?= ")/g) ?? []
    const first = nearest((await told(asked)).text)
    expect(first).toHaveLength(3)
    const over = await after([{ reject: [first[0]], said: 'no' }], { library: LIBRARY })
    const { text } = await told(asked, over)
    const left = nearest(text.replace(leftOut(text), ''))
    expect(left).toHaveLength(3)
    expect(left).not.toContain(first[0])
    expect(leftOut(text)).toContain(`1 was left out, because it was rejected: ${first[0]} `)

    // And in what comes with the package.
    const breath = { text: 'engine', kind: 'instrument', from: 'built-in' }
    const { text: engine } = await told(breath)
    const [, id] = /- (\S+)(?: "[^"]*"| with the preset "[^"]*")?: instrument/.exec(engine) ?? []
    const without = await told(breath, await after([{ reject: [id] }]))
    expect(without.text.replace(leftOut(without.text), '')).not.toContain(`- ${id}`)
    expect(leftOut(without.text)).toContain('1 was left out')
  })

  it('is not offered as like another, nor in place of a name that nothing has', async () => {
    const asked = { like: 'Kick 1', from: 'library', limit: 3 }
    const first = (await find(asked, { library })).data as unknown as { library: Named[] }
    const { id } = first.library[0]
    const over = await after([{ reject: [id], said: 'no' }])
    const { text, data } = await find(asked, over)
    const { library: own } = data as unknown as { library: Named[] }
    expect(own).toHaveLength(3)
    expect(own.map((each) => each.id)).not.toContain(id)
    expect(leftOut(text)).toContain(`1 was left out, because it was rejected: ${id} `)
    // What is less like it than all that is told was not going to be told either.
    library = libraryOf(DISKS)
    const { data: more } = await find({ ...asked, limit: 40 }, { library })
    const all = (more as unknown as typeof first).library
    expect(all.length).toBeGreaterThan(4)
    const last = all.at(-1)?.id ?? ''
    expect(leftOut((await find(asked, await after([{ reject: [last] }]))).text)).toBe('')

    const wrong = { like: 'Upright Pianoo' }
    expect((await find(wrong, { library })).text).toContain(`Was ${madeId(120)}`)
    const none = await find(wrong, await after([{ reject: ['Upright Piano'] }]))
    expect(none.text).toContain('The library has no sound "Upright Pianoo".')
    expect(none.text).not.toContain(madeId(120))
    // However many of the nearest are out, the next ones are told.
    const near = async (host: Partial<ToolHost>): Promise<readonly string[]> =>
      (await find({ like: 'some kick' }, host)).text.match(/lib:\w+/g) ?? []
    const three = await near({ library })
    expect(three).toHaveLength(3)
    const next = await near(await after([{ reject: three }]))
    expect(next).not.toEqual([])
    expect(next.filter((each) => three.includes(each))).toEqual([])
  })

  it('is not said to be there without a condition', async () => {
    const asked = { text: 'kick', kind: 'instrument', from: 'library' }
    expect((await told(asked, { library })).text).toMatch(
      /There is something without "kind": lib:\w+ \("Kick 1"\), /,
    )
    const over = await after([
      { reject: ['One Pack/Kicks/Kick 1', 'Other Pack/Kicks/Kick 1'], whole: 'folder' },
    ])
    expect((await told(asked, over)).text).not.toContain('There is something without')
  })

  it('is said not to be all where nothing else is what was asked for', async () => {
    const over = await after([
      { reject: ['Old Piano'], whole: 'folder', said: 'tinny' },
      { reject: ['Upright Piano'], said: 'out of tune' },
    ])
    const alone = await told({ text: 'piano', from: 'library' }, over)
    expect(alone.own).toEqual([])
    expect(alone.text).toMatch(/^Nothing else is really that\./)
    expect(leftOut(alone.text)).toBe(
      `13 were left out, because they were rejected: 12 of the folder "Old Piano" ("tinny") and ${madeId(120)} "Upright Piano" ("out of tune"). keep_verdict {"allow":["${PIANOS}/Old Piano","${madeId(120)}"]} offers them again.`,
    )
    const both = await told({ text: 'piano' }, over)
    expect(both.text).toMatch(/^Nothing else in the library is that\./)
    expect(both.builtIn.length).toBeGreaterThan(0)
  })

  describe('where it was all there is of its kind and its length', () => {
    const loops = catalogueEntries().filter(({ kind, id, facts }) => {
      const goesRound = recipeNamed(id)?.recipe.loop === true
      return kind === 'recipe' && goesRound && facts !== undefined
    })
    const lasts = ({ facts }: CatalogueEntry): number => facts?.seconds ?? 0
    /** A sound effect that goes round, as long as no other one that does. */
    const alone = loops.find((one) =>
      loops.every((each) => each === one || Math.abs(lasts(each) - lasts(one)) > 0.02),
    )
    if (!alone) throw new Error('each of them is as long as another')
    const seconds = [lasts(alone) - 0.01, lasts(alone) + 0.01]

    it('is said not to be all of it', async () => {
      const asked = { kind: 'loop', seconds, from: 'built-in' }
      expect((await told(asked)).text).toContain(alone.id)
      const { text } = await told(asked, await after([{ reject: [alone.id] }]))
      expect(text).toContain(
        'Nothing else that comes with Live Mix is of that kind and lasts that long.',
      )
    })

    it('still has to do with the words that only it is found by', async () => {
      const word = alone.name.toLowerCase().split(' ').at(-1) ?? ''
      const own = libraryOf({
        '/a': [listed('Loops/Kick loop 120bpm.wav', { number: 1, seconds: lasts(alone) })],
      })
      const asked = { text: `kick ${word}`, kind: 'loop', seconds }
      const unmet = (text: string): boolean => text.includes('Nothing has to do with')
      expect(unmet((await told(asked, { library: own })).text)).toBe(false)
      const over = await after([{ reject: [alone.id] }], { library: own })
      expect(unmet((await told(asked, over)).text)).toBe(false)
      // A word that nothing has is still named.
      const wrong = { ...asked, text: `kick ${word} qwertzuiop` }
      expect((await told(wrong, over)).text).toContain('Nothing has to do with "qwertzuiop".')
    })
  })

  it('is told of by three rejections at most, those that left out the most first', async () => {
    const over = await after([
      { reject: ['One Pack/Kicks/Kick 1'], said: 'a' },
      { reject: ['One Pack/Kicks/Kick 2'], said: 'b' },
      { reject: ['One Pack/Kicks/Kick 3'], said: 'c' },
      { reject: ['Other Pack/Kicks/Kick 1'], whole: 'folder', said: 'd' },
    ])
    const { text } = await told({ text: 'kick', from: 'library' }, over)
    expect(leftOut(text)).toBe(
      `6 were left out, because they were rejected: 3 of the folder "Kicks" ("d"), ${madeId(1)} "Kick 1" ("a"), ${madeId(2)} "Kick 2" ("b") and 1 more. keep_verdict {"allow":["${DRUMS}/Other Pack/Kicks","${madeId(1)}","${madeId(2)}"]} offers those named here again.`,
    )
  })

  it('is something that was made here, in every list of that', async () => {
    const works = memoryWorks()
    for (const title of ['Slow drip', 'Fast drip']) await works.keep(workOf(title, 1, 'sound'), [])
    const over = await after([{ reject: ['slow-drip@1'], said: 'too wet' }], { works })
    const out = '1 was left out, because it was rejected: slow-drip@1 "Slow drip" ("too wet").'
    const beside = await told({ text: 'drip' }, over)
    expect(beside.text).toContain('- fast-drip@1')
    expect(beside.text).not.toContain('- slow-drip@1')
    expect(leftOut(beside.text)).toContain(out)
    const lists: readonly JsonObject[] = [{ from: 'made' }, { from: 'made', text: 'drip' }]
    for (const args of lists) {
      const { text } = await find(args, over)
      expect(text).toContain('- fast-drip@1')
      expect(text).not.toContain('- slow-drip@1')
      expect(leftOut(text)).toContain(out)
    }
    // Nobody is told that nothing was made.
    const { text } = await find({ from: 'made', text: 'slow' }, over)
    expect(text).toMatch(/^Nothing else/)
    expect(leftOut(text)).toContain(out)
    // Where all of it was rejected there is nothing else, and that is no word that nothing has.
    const none = await after([{ reject: ['fast-drip@1'] }], over)
    const { text: nothing } = await find({ from: 'made' }, none)
    expect(nothing).toMatch(/^Nothing else was made here\.\n/)
    expect(leftOut(nothing)).toContain('2 were left out')
    // A later version is another sound.
    await works.keep(workOf('Slow drip', 2, 'sound'), [])
    expect((await find({ from: 'made' }, over)).text).toContain('- slow-drip@2')
  })

  it('is one version of what was made here, and the one before it is offered again', async () => {
    const works = memoryWorks()
    for (const version of [1, 2]) await works.keep(workOf('Garden gate', version, 'sound'), [])
    const over = await after([{ reject: ['garden-gate@2'], said: 'too creaky' }], { works })
    const asked: readonly JsonObject[] = [
      { text: 'garden gate' },
      { from: 'made' },
      { from: 'made', text: 'gate' },
    ]
    for (const args of asked) {
      const { text } = await find(args, over)
      expect(text).toContain('- garden-gate@1 "Garden gate": a sound that was made here')
      expect(text).not.toContain('- garden-gate@2')
      expect(leftOut(text)).toContain(
        '1 was left out, because it was rejected: garden-gate@2 "Garden gate" ("too creaky").',
      )
    }
    // It is one thing that was made, however many of its versions are out.
    const none = await after([{ reject: ['garden-gate@1'] }], over)
    const { text } = await find({ from: 'made' }, none)
    expect(text).toMatch(/^Nothing else was made here\.\n/)
    expect(leftOut(text)).toContain('1 was left out')
  })

  it('goes by what that version says of itself, and by how long that is', async () => {
    const works = memoryWorks()
    for (const [seconds, tag] of [
      [3, 'wood'],
      [7, 'haunted'],
    ] as const) {
      const { document, report, ...its } = workOf('Garden gate', seconds, 'sound')
      const whole = { ...report.whole, seconds }
      const tagged = { ...document, tags: [tag] }
      await works.keep({ ...its, document: tagged, report: { ...report, whole } }, [])
    }
    const over = await after([{ reject: ['garden-gate@2'] }], { works })
    const { text, data } = await find({ from: 'made', text: 'wood' }, over)
    expect(data).toEqual({ made: [{ id: 'garden-gate@1', kind: 'sound', title: 'Garden gate' }] })
    expect(text).toContain('- garden-gate@1 "Garden gate": a sound that was made here, 3 s')
    // What only the other one says of itself leads to none.
    const none = await find({ from: 'made', text: 'haunted' }, over)
    expect(none.data).toEqual({ made: [] })
    expect(leftOut(none.text)).toContain('1 was left out')
  })

  it('is counted whole, also where no more than three would be told of', async () => {
    const works = memoryWorks()
    const names = [1, 2, 3, 4, 5].map((number) => `Quorble ${number}`)
    for (const title of names) await works.keep(workOf(title, 1, 'sound'), [])
    const over = await after([{ reject: names }], { works })
    const asked: readonly JsonObject[] = [{ text: 'quorble' }, { text: 'quorble', from: 'made' }]
    for (const args of asked) {
      expect(leftOut((await find(args, over)).text)).toContain('5 were left out')
    }
    // Two of five that are left are told, and the three are counted.
    const some = await after([{ reject: names.slice(0, 3) }], { works })
    const { text, data } = await find({ text: 'quorble' }, some)
    expect((data as { made: unknown[] }).made).toHaveLength(2)
    expect(leftOut(text)).toContain('3 were left out')
  })

  it('is an effect as well', async () => {
    const asked = { text: 'hall reverb', kind: 'effect' }
    const over = await after([{ reject: ['hall-reverb: Room'] }, { reject: ['singing-hall'] }])
    const { text } = await told(asked, over)
    expect(text).toContain('- hall-reverb: ')
    expect(text).not.toContain('- hall-reverb with the preset "Room"')
    expect(text).not.toContain('- singing-hall')
    expect(leftOut(text)).toContain('2 were left out')
  })

  it('makes no answer too long to be read', async () => {
    const said = 'far too long to be told whole in an answer that is to be read, and so on and on'
    const over = await after(
      [
        { reject: ['Cello'], said },
        { reject: ['Cello Slow 1 100bpm Emin loop'], whole: 'series', said },
        { reject: ['Cello Pluck'], whole: 'folder', said },
        { reject: ['tape-orchestra', 'string-machine', 'bowed-string'], said },
      ],
      { library: LIBRARY },
    )
    const { text } = await told({ text: 'cello', tempo: 100, key: 'E minor' }, over)
    expect(leftOut(text)).toContain('left out')
    expect(text.length).toBeLessThan(2600)
  })
})

describe('what lies beside something that was rejected', () => {
  const kicks = (folder: string, names: readonly string[], from: number): Filed[] =>
    names.map((name, index) =>
      listed(`${folder}/Kick ${name}.wav`, { number: from + index, seconds: 0.4 }),
    )
  /** The kicks of a library in the order they are told, once some of them were rejected. */
  async function order(files: readonly Filed[], reject: readonly string[]): Promise<string[]> {
    const host = { library: libraryOf({ '/sounds': files }), records: memoryRecords() }
    if (reject.length > 0) {
      const read = await readRejections({ reject, when: 'now' }, hostOf(host))
      if ('wrong' in read) throw new Error(read.wrong.join('\n'))
      await read.keep()
    }
    return (await told({ text: 'kick', from: 'library', limit: 20 }, host)).own
  }

  it('comes after an equal sound that lies elsewhere', async () => {
    const files = [...kicks('A', ['Able', 'Baker'], 1), ...kicks('B', ['Charlie'], 5)]
    expect(await order(files.slice(1), [])).toEqual(['Kick Baker', 'Kick Charlie'])
    expect(await order(files, ['Kick Able'])).toEqual(['Kick Charlie', 'Kick Baker'])
  })

  it('comes after an equal one of its folder where it is of the same series', async () => {
    const files = kicks('A', ['Hard 1', 'Hard 2', 'Soft 2'], 1)
    expect(await order(files.slice(1), [])).toEqual(['Kick Hard 2', 'Kick Soft 2'])
    expect(await order(files, ['Kick Hard 1'])).toEqual(['Kick Soft 2', 'Kick Hard 2'])
  })

  it('is set back once for each of them', async () => {
    const files = [
      ...kicks('A', ['Able', 'Baker', 'Dog'], 1),
      ...kicks('B', ['Charlie', 'Easy'], 5),
    ]
    const rejected = ['Kick Able', 'Kick Baker', 'Kick Charlie']
    expect(await order(files, rejected)).toEqual(['Kick Easy', 'Kick Dog'])
    // Where as much was rejected on either side they come by their names, as with nothing rejected.
    expect(await order(files.slice(1), rejected.slice(1))).toEqual(['Kick Dog', 'Kick Easy'])
  })

  it('is set back in each folder that a rejected one lies in, and once where that lies there twice', async () => {
    const able = (path: string): Filed => listed(`${path}.wav`, { number: 1, seconds: 0.4 })
    const inBoth = [able('A/Kick Able'), able('B/Kick Able')]
    const others = [
      ...kicks('A', ['Dog'], 2),
      ...kicks('B', ['Baker'], 3),
      ...kicks('C', ['Easy'], 4),
    ]
    expect(await order(others, [])).toEqual(['Kick Baker', 'Kick Dog', 'Kick Easy'])
    const without = await order([...inBoth, ...others], [madeId(1)])
    expect(without).toEqual(['Kick Easy', 'Kick Baker', 'Kick Dog'])
    // One was rejected on either side here, so they come by their names.
    const twice = [able('A/Kick Able'), able('A/Kick Able again'), ...kicks('A', ['Dog'], 2)]
    const beside = [...twice, ...kicks('C', ['Charlie', 'Easy'], 3)]
    expect(await order(beside, [madeId(1), madeId(3)])).toEqual(['Kick Dog', 'Kick Easy'])
  })

  it('is set back for what was rejected in the folder that it is still offered from', async () => {
    const twice = (path: string): Filed => listed(`${path}.wav`, { number: 1, seconds: 0.4 })
    const files = [
      ...[twice('A/Kick Able'), twice('B/Kick Able')],
      ...kicks('B', ['Baker'], 2),
      ...kicks('C', ['Charlie'], 3),
    ]
    const host = { library: libraryOf({ '/sounds': files }), records: memoryRecords() }
    const asked = { text: 'kick', from: 'library' }
    expect((await told(asked, host)).own).toEqual(['Kick Able', 'Kick Baker', 'Kick Charlie'])
    for (const said of [
      { reject: ['/sounds/A'], whole: 'folder' as const },
      { reject: [madeId(2)] },
    ]) {
      const read = await readRejections({ ...said, when: 'now' }, hostOf(host))
      if ('keep' in read) await read.keep()
    }
    expect((await told(asked, host)).own).toEqual(['Kick Charlie', 'Kick Able'])
  })

  it('is not set back for a series of the same name elsewhere, nor for one that lies elsewhere too', async () => {
    const files = [
      ...kicks('A', ['1', '2'], 1),
      ...kicks('B', ['Other'], 5),
      ...kicks('C', ['3'], 7),
    ]
    // One of A is set back. That of C has the name of its series, and lies beside nothing that was rejected.
    expect(await order(files.slice(1), [])).toEqual(['Kick 2', 'Kick Other', 'Kick 3'])
    expect(await order(files, [madeId(1)])).toEqual(['Kick 3', 'Kick Other', 'Kick 2'])
    const [, twice] = kicks('A', ['1', '2'], 1)
    const elsewhere = {
      ...twice,
      found: { ...twice.found, place: { ...twice.found.place, path: 'D/Kick 2.wav' } },
    }
    expect(await order([...files, elsewhere], [madeId(1)])).toEqual([
      'Kick 2',
      'Kick Other',
      'Kick 3',
    ])
  })

  it('stays before what is only of its kind, however much was rejected beside it', async () => {
    const many = Array.from({ length: 600 }, (_, index) => `No ${index}`)
    const files = [
      ...kicks('A', many, 1000),
      listed('A/Cello.wav', { number: 1, seconds: 4 }),
      listed('B/Violin.wav', { number: 2, seconds: 4 }),
    ]
    const host = { library: libraryOf({ '/sounds': files }), records: memoryRecords() }
    const reject = many.map((_, index) => madeId(1000 + index))
    const read = await readRejections({ reject, when: 'now' }, hostOf(host))
    if ('keep' in read) await read.keep()
    const { own } = await told({ text: 'cello', from: 'library' }, host)
    expect(own).toEqual(['Cello', 'Violin'])
  })

  /** What of the package is told, once some of it was rejected. */
  async function inBank(args: JsonObject, reject: readonly string[]): Promise<string[]> {
    const records = memoryRecords()
    if (reject.length > 0) {
      const read = await readRejections({ reject, when: 'now' }, hostOf({ records }))
      if ('wrong' in read) throw new Error(read.wrong.join('\n'))
      await read.keep()
    }
    const { data } = await find({ from: 'built-in', ...args }, { library: undefined, records })
    const { builtIn } = data as unknown as { builtIn: { id: string; preset?: string }[] }
    return builtIn.map(({ id, preset }) => (preset === undefined ? id : `${id}: ${preset}`))
  }

  it('is a preset of the same instrument, which is set back and is still told', async () => {
    const before = await inBank({ text: 'kalimba' }, [])
    expect(before[0]).toBe('modal-bells: Kalimba')
    const after = await inBank({ text: 'kalimba' }, [
      'modal-bells: Church bell',
      'modal-bells: Glass harp',
      'modal-bells: Music box',
    ])
    expect(after[0]).not.toBe('modal-bells: Kalimba')
    expect(after).toContain('modal-bells: Kalimba')
  })

  it('is told also where all others of its instrument were rejected', async () => {
    const others = catalogueEntries().flatMap(({ kind, id, preset, instrument }) => {
      if (kind !== 'sound' || preset === 'Kalimba') return []
      if (instrument === 'modal-bells') return [id]
      return id === 'modal-bells' && preset !== undefined ? [`${id}: ${preset}`] : []
    })
    expect(others.length).toBeGreaterThan(20)
    expect(await inBank({ text: 'kalimba' }, others)).toContain('modal-bells: Kalimba')
  })

  it('is one of two that are called the same', async () => {
    const both = await inBank({ text: 'glass morning' }, [])
    expect(both.slice(0, 2)).toEqual(['clock-room: Glass morning', 'wavetable: Glass morning'])
    const [other] = catalogueEntries().flatMap(({ id, instrument }) =>
      instrument === 'clock-room' ? [id] : [],
    )
    expect((await inBank({ text: 'glass morning' }, [other])).slice(0, 2)).toEqual([
      'wavetable: Glass morning',
      'clock-room: Glass morning',
    ])
  })
})

describe('where nothing was rejected', () => {
  // What the other tests of this file ask, and what they ask in other words.
  const ASKED: readonly JsonObject[] = [
    { text: 'cello', kind: 'loop', tempo: 100, key: 'E minor' },
    { text: 'cello loop 120bpm G minor' },
    { text: 'violin', kind: 'loop', key: 'G minor', from: 'library', tempo: 140 },
    { text: 'cello', from: 'library', limit: 20 },
    { text: 'cello', kind: 'instrument' },
    { text: 'cello', kind: 'one-shot', seconds: [1, 3] },
    { in: 'Field' },
    { in: 'Old Wood', text: 'cello' },
    { in: 'Old Woods', text: 'cello' },
    { like: 'Cello Pluck' },
    { like: 'Cello Plucked' },
    { like: 'Dumpster', text: 'steps' },
    { text: 'tape echo', kind: 'effect', limit: 3 },
    { text: 'footsteps on gravel', kind: 'recipe' },
    { text: 'tape', from: 'built-in', limit: 4 },
    { text: 'machine', from: 'built-in', kind: 'one-shot', limit: 3 },
    { text: 'engine', kind: 'instrument' },
    { text: 'helicopter', kind: 'instrument' },
    { text: 'cello bed', kind: 'instrument', from: 'built-in' },
    { text: 'concourse tines' },
    { text: 'glass morning' },
    { kind: 'effect' },
    { kind: 'instrument' },
    { kind: 'loop' },
    { kind: 'loop', from: 'built-in' },
    { kind: 'recipe', seconds: [500, 600] },
    { text: 'trumpet', from: 'library' },
    { text: 'qwertzuiop' },
    { text: 'thunder' },
    { text: 'cello', kind: 'loop', from: 'library', in: 'Old Wood', seconds: [1, 3] },
    { text: 'zorbing thunder cello' },
    { text: 'drip' },
    { from: 'made' },
    { from: 'made', text: 'slow' },
    { from: 'made', text: 'fast' },
    { limit: 3 },
  ]

  it('every search answers the same with records and without, and with a rejection of something else', async () => {
    const works = memoryWorks()
    await works.keep(workOf('Slow drip', 1, 'sound'), [])
    const elsewhere = memoryRecords()
    const other = libraryOf({ '/elsewhere': [listed('Far/Gong.wav', { number: 900 })] })
    const said = { reject: ['Gong', 'whale-song'], when: 'now' }
    const read = await readRejections(said, hostOf({ records: elsewhere, library: other }))
    if ('keep' in read) await read.keep()
    expect(await elsewhere.all('rejections')).toHaveLength(2)
    for (const args of ASKED) {
      const none = await find(args, { works, records: undefined })
      expect(await find(args, { works }), JSON.stringify(args)).toEqual(none)
      expect(await find(args, { works, records: elsewhere }), JSON.stringify(args)).toEqual(none)
    }
  })
})

it('is short enough to be read', async () => {
  const usual = await told({ text: 'cello', tempo: 100, key: 'E minor' })
  expect(usual.text.length).toBeLessThan(2600)
  expect((await told({ kind: 'effect' })).text.length).toBeLessThan(2000)
})
