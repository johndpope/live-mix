// Looking for a sound through the tool. What a person owns comes first, each
// with what a piece has to do to it, and then what comes with the package. What
// is not really what was asked for is said to be so.

import { describe, expect, it, vi } from 'vitest'
import { type JsonObject } from '../../core/json'
import { madeId } from '../../library/__tests__/made-sounds'
import { type HeardSound } from '../../library/types'
import { findSoundsTool } from '../tools/find-sounds'
import { type ToolHost } from '../tools/host'
import { type LibraryScan } from '../tools/library'
import { callTool, type ToolAnswer } from '../tools/tool'
import { type Disk, type Filed, hostOf, libraryOf, listed } from './tools-support'

// The first words that are asked load all that can be found by words.
vi.setConfig({ testTimeout: 30_000 })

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
const LIBRARY = libraryOf(DISK)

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
    expect(single.own).toEqual(['Cello C2', 'Cello C3', 'Cello C4', 'Cello C5', 'Cello Pluck'])
  })

  it('last as long as is asked', async () => {
    const short = await told({ text: 'cello', kind: 'one-shot', seconds: [1, 3] })
    expect(short.own).toEqual(['Cello Pluck'])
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
    expect((await told({ like: madeId(1) }, { library })).own).toEqual(byName.own)
    expect((await told({ like: 'Hat Thin' }, { library })).own[0]).toBe('Snare Crisp')
  })

  it('has to be what the words say as well', async () => {
    const { own } = await told({ like: 'Kick Round', text: 'snare' }, { library })
    expect(own).toEqual(['Snare Crisp'])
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
    expect(text).toContain('Nothing is really that. There is something without "kind".')
    expect(text).toContain('\n\nThe nearest of what comes with Live Mix:\n- ')
    expect(text).toContain('Breath engine')
  })

  it('is called near to nothing that it has nothing to do with', async () => {
    const { text } = await told({ text: 'helicopter', kind: 'instrument' })
    expect(text).toBe('Nothing is really that. There is something without "kind".')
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

describe('what is not there', () => {
  it('is said, with the nearest', async () => {
    const { text, own } = await told({ text: 'trumpet', from: 'library' })
    expect(own).toEqual([])
    expect(text).toMatch(
      /^Nothing is really that\.\n\nThe nearest in the library:(\n- lib:.*){3}\n\n/,
    )
    expect(text).toContain('Nothing has to do with "trumpet".')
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

  it('is said with the condition that stands in the way', async () => {
    const asked = { text: 'cello', kind: 'loop', from: 'library' }
    expect((await told({ ...asked, seconds: [20, 30] })).text).toBe(
      'Nothing is really that. There is something without "seconds".',
    )
    const elsewhere = await told({ text: 'cello', in: 'Field' })
    expect(elsewhere.text).toContain('Nothing is really that. There is something without "in".')
    const here = await told({ ...asked, in: 'Old Wood', seconds: [1, 3] })
    expect(here.text).toContain('There is something without "kind" or without "seconds".')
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
    [
      '"seconds" is the least and then the most, as [0.5, 4].',
      { text: 'cello', seconds: [4, 0.5] },
    ],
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

it('is short enough to be read', async () => {
  const usual = await told({ text: 'cello', tempo: 100, key: 'E minor' })
  expect(usual.text.length).toBeLessThan(2600)
  expect((await told({ kind: 'effect' })).text.length).toBeLessThan(2000)
})
