// Browsing a person's library: which folders have what, and what one of them
// has for a piece, with its loops by the tempo and the key they share.

import { describe, expect, it } from 'vitest'
import { type JsonObject } from '../../core/json'
import { madeId } from '../../library/__tests__/made-sounds'
import { packsIn } from '../tools/folder-tree'
import { type ToolHost } from '../tools/host'
import { type LibraryFolder, type ToolLibrary } from '../tools/library'
import { contentsSaid } from '../tools/say-folders'
import { soundFoldersTool } from '../tools/sound-folders'
import { callTool, type ToolAnswer } from '../tools/tool'
import { type Disk, type Filed, hostOf, kitOf, libraryOf, listed } from './tools-support'

const HITS = { onsetsSec: [0, 0.5, 1, 1.5] }

/** A loop of sixteen beats. */
const loop = (path: string, number: number, bpm: number): Filed =>
  listed(path, { number, seconds: (16 * 60) / bpm, heard: HITS })
const hit = (path: string, number: number): Filed => listed(path, { number, seconds: 1 })
/** `count` files, each with its own number. `#` in the path is that. */
const many = (count: number, from: number, file: (number: number) => Filed): Filed[] =>
  Array.from({ length: count }, (_, i) => file(from + i))

const PACKS = '/home/me/Packs'
const DISK: Disk = {
  [PACKS]: [
    ...many(13, 1, (i) =>
      loop(`packs/Night Strings/loops/Cello Slow ${i} 100bpm Emin.wav`, i, 100),
    ),
    loop('packs/Night Strings/loops/Violin Thin 120bpm Gmin.wav', 14, 120),
    ...many(3, 20, (i) => hit(`packs/Night Strings/hits/Cello Pluck ${i}.wav`, i)),
    ...many(4, 30, (i) => hit(`packs/Old Wood/Kick ${i}.wav`, i)),
    listed('packs/Old Wood/Rain.wav', { number: 40, seconds: 40 }),
    kitOf('packs/Old Wood/Wooden Kit.sfz', [
      [36, 30],
      [38, 31],
    ]),
  ],
  '/home/me/Music/My Samples': [
    loop('Breaks/Dusty Break 92bpm.wav', 50, 92),
    listed('Loose.wav', { number: 51, seconds: 2 }),
  ],
}
const LIBRARY = libraryOf(DISK)

const look = (args: JsonObject = {}, over: Partial<ToolHost> = {}): Promise<ToolAnswer> =>
  callTool(soundFoldersTool, args, hostOf({ library: LIBRARY, ...over }))
const textOf = async (args?: JsonObject, over?: Partial<ToolHost>): Promise<string> => {
  const { text, failed } = await look(args, over)
  if (failed) throw new Error(text)
  return text
}
/** A library whose folders are all in this state. */
const inState = (over: Partial<LibraryFolder>, library: ToolLibrary = LIBRARY): ToolLibrary => ({
  ...library,
  folders: () => library.folders().map((folder) => ({ ...folder, ...over })),
})

describe('every folder that was named', () => {
  it('is told with what it has, and the folders inside that have the most', async () => {
    const text = await textOf()
    expect(text).toContain(
      [
        `"${PACKS}" has 22 sounds, 14 loops among them (13 at 100 BPM in E minor), 1 instrument: strings 17, kick 4 and ambience 1. The folders in it with the most:`,
        '- packs/Night Strings/loops: 14 loops (13 at 100 BPM in E minor): strings 14',
        '- packs/Old Wood: 5 sounds, 1 instrument: kick 4 and ambience 1',
        '- packs/Night Strings/hits: 3 sounds: strings 3',
      ].join('\n'),
    )
    expect(text).toContain(
      '"/home/me/Music/My Samples" has 2 sounds, 1 loop among them: beat 1 and unknown 1. The folders in it with the most:\n- Breaks: 1 loop: beat 1\n- in none of them: 1 sound: unknown 1\n',
    )
  })

  it.each(['', '  '])('is told as well where the name of one is empty: %j', async (name) => {
    expect(await look({ in: name })).toEqual(await look())
  })

  it('has its numbers beside the words', async () => {
    const { data } = await look()
    expect(data).toEqual({
      folders: [
        {
          ...{ path: PACKS, sounds: 22, loops: 14, instruments: 1 },
          ...{ waiting: 0, there: true },
        },
        {
          ...{ path: '/home/me/Music/My Samples', sounds: 2, loops: 1, instruments: 0 },
          ...{ waiting: 0, there: true },
        },
      ],
    })
  })

  it('is told with fewer folders inside where there are many of them', async () => {
    const packs = (count: number): Filed[] =>
      many(count, 1, (i) => hit(`Pack ${String.fromCharCode(64 + i)}/Kick ${i}.wav`, i))
    const one = await textOf({}, { library: libraryOf({ '/a': packs(25) }) })
    expect(one.match(/^- Pack /gm)).toHaveLength(20)
    expect(one).toContain('- 5 smaller folders with 5 sounds in all')
    const named = Array.from({ length: 12 }, (_, i) => [`/folder ${i}`, packs(25)] as const)
    const twelve = await textOf({}, { library: libraryOf(Object.fromEntries(named)) })
    expect(twelve.match(/^- Pack /gm)).toHaveLength(12 * 4)
    expect(twelve.match(/21 smaller folders with 21 sounds in all/g)).toHaveLength(12)
  })

  it('is in one line with the others that have nothing in them, and takes no room from the rest', async () => {
    const empty = (count: number): Disk =>
      Object.fromEntries(Array.from({ length: count }, (_, i) => [`/none ${i + 1}`, []]))
    const paragraphs = async (library: ToolLibrary): Promise<string[]> =>
      (await textOf({}, { library })).split('\n\n').slice(0, -1)
    const kick = [hit('Kick.wav', 1)]
    expect(await paragraphs(libraryOf({ ...empty(5), '/a': kick }))).toEqual([
      '"/a" has 1 sound: kick 1.',
      '5 folders have no sounds: "/none 1", "/none 2", "/none 3" and 2 more.',
    ])
    expect(await paragraphs(libraryOf(empty(1)))).toEqual(['"/none 1" has no sounds.'])
    // One that there is something to do about is told of by itself.
    const two = libraryOf({ ...empty(2), '/a': kick })
    const folders = () =>
      two.folders().map((each) => (each.path === '/none 2' ? { ...each, waiting: 3 } : each))
    expect(await paragraphs({ ...two, folders })).toEqual([
      '"/none 2" has no sounds. 3 files in it wait to be read. add_sounds with it goes on with that.',
      '"/a" has 1 sound: kick 1.',
      '"/none 1" has no sounds.',
    ])
    const packs = many(25, 1, (i) => hit(`Pack ${i}/Kick ${i}.wav`, i))
    const large = await textOf(
      {},
      { library: libraryOf({ ...empty(34), '/a': packs, '/b': packs }) },
    )
    expect(large.match(/^- Pack /gm)).toHaveLength(2 * 18)
    const { data } = await look({}, { library: two })
    expect(data).toMatchObject({ folders: [{ sounds: 0 }, { sounds: 0 }, { sounds: 1 }] })
  })

  it('counts a sound once that lies in it twice', async () => {
    const library = libraryOf({ '/a': [hit('One/Kick.wav', 1), hit('Copies/Kick.wav', 1)] })
    expect(await textOf({}, { library })).toContain(
      '"/a" has 1 sound: kick 1. The folders in it with the most:\n- One: 1 sound: kick 1\n- Copies: 1 sound: kick 1\n',
    )
    const large = many(60, 1, (i) => hit(`Pack ${i % 20}/Kick ${i}.wav`, i))
    const small = [100, 101].flatMap((from) =>
      many(2, from, (i) => hit(`Small ${from}/Kick ${i}.wav`, i)),
    )
    expect(await textOf({}, { library: libraryOf({ '/a': [...large, ...small] }) })).toContain(
      '- 2 smaller folders with 3 sounds in all',
    )
  })

  it('is told beside those that this computer has and nobody added', async () => {
    const knownFolders = () => [
      { name: 'Packs', path: PACKS },
      { name: 'Loops of them', path: `${PACKS}/packs` },
      { name: 'Packs of another', path: `${PACKS} 2` },
    ]
    expect(await textOf({}, { knownFolders })).toContain(
      `This computer has more that nobody added yet: Packs of another (${PACKS} 2). add_sounds takes such a folder.`,
    )
    expect(await textOf()).not.toContain('This computer')
    expect(await textOf({}, { library: libraryOf(DISK, []), knownFolders })).toBe(
      `None of the person's own sounds are in the library yet. add_sounds takes a folder of them. This computer has Packs (${PACKS}), Loops of them (${PACKS}/packs) and Packs of another (${PACKS} 2).`,
    )
  })
})

describe('a folder of another program', () => {
  it.each([
    ['the one all its packs are in', '/home/me/Loops of them/sounds/packs', true],
    ['the one over that', '/home/me/Loops of them/Sounds', true],
    ['one pack of it', '/home/me/Loops of them/sounds/packs/Night Strings', false],
    ['one that only begins like it', '/home/me/Loops of them 2/sounds', false],
  ])('is added where what matters in it is: %s', async (_, path, isAdded) => {
    const knownFolders = () => [{ name: 'Loops of them', path: '/home/me/Loops of them' }]
    const library = libraryOf({ [path]: [hit('Kick.wav', 1)] })
    const text = await textOf({}, { library, knownFolders })
    expect(text.includes('nobody added yet: Loops of them')).toBe(!isAdded)
  })

  it('is told by its paths as another system writes them', async () => {
    const knownFolders = () => [{ name: 'Loops', path: 'C:\\Users\\me\\Loops' }]
    const library = libraryOf({ 'C:\\Users\\me\\Loops\\sounds\\packs': [hit('Kick.wav', 1)] })
    expect(await textOf({}, { library, knownFolders })).not.toContain('nobody added')
  })
})

describe('one folder', () => {
  it('is told by what it has for a piece', async () => {
    expect(await textOf({ in: PACKS })).toBe(
      [
        `"${PACKS}" has 22 sounds, 14 loops among them (13 at 100 BPM in E minor), 1 instrument: strings 17, kick 4 and ambience 1.`,
        '',
        'Loops, by their tempo and key:',
        `- 100 BPM in E minor (13): ${many(12, 1, hit.bind(null, ''))
          .map((_, i) => `"Cello Slow ${i + 1} 100bpm Emin"`)
          .join(', ')} and 1 more`,
        '- 120 BPM in G minor (1): "Violin Thin 120bpm Gmin"',
        '',
        'What goes on, with no beat that is known:',
        '- ambience (1): "Rain"',
        '',
        'Single sounds:',
        '- kick (4): "Kick 30", "Kick 31", "Kick 32" and "Kick 33"',
        '- strings (3): "Cello Pluck 20", "Cello Pluck 21" and "Cello Pluck 22"',
        '',
        'Instruments:',
        `- ${kitOf('packs/Old Wood/Wooden Kit.sfz', [[36, 30]]).instrument.id} "Wooden Kit": a kit of 2 drums: kick and kick 2, in "packs/Old Wood"`,
        '',
        'Its folders: packs/Night Strings/loops 14, packs/Old Wood 6, packs/Night Strings/hits 3.',
        '',
        `A part plays one with {"sound":"Cello Slow 1 100bpm Emin"}. find_sounds with {"in":"${PACKS}"} looks for a sound among these, and says what has to be changed of a loop for a piece. describe_sounds has all that is known of any.`,
      ].join('\n'),
    )
  })

  it('is told one by one where there are few', async () => {
    const { text, data } = await look({ in: 'old wood' })
    expect(text).toContain(`"${PACKS}/packs/Old Wood" has 5 sounds, 1 instrument: `)
    expect(text).toContain(`\n- ${madeId(40)} "Rain": ambience, goes on with no beat, 40 s, in `)
    expect(text.match(/^- lib:/gm)).toHaveLength(6)
    expect(text).toContain('find_sounds with {"in":"old wood"} looks for a sound among these')
    expect(data).toEqual({
      ...{ places: [`${PACKS}/packs/Old Wood`], sounds: 5, loops: 0, instruments: 1 },
    })
  })

  it('is told together with the others of its name', async () => {
    const library = libraryOf({
      '/a': [
        hit('Two/Drums/Clap.wav', 20),
        ...many(9, 1, (i) => hit(`One/Drums/Kick ${i}.wav`, i)),
      ],
      '/b': [
        ...many(5, 30, (i) => hit(`DRUMS/Snare ${i}.wav`, i)),
        hit('Drums Of All/Tom.wav', 40),
      ],
    })
    expect(await textOf({ in: 'drums' }, { library })).toMatch(
      /^3 folders are called "drums": "\/a\/One\/Drums", "\/b\/DRUMS" and "\/a\/Two\/Drums"\. Together they have 15 sounds: kick 9, snare 5 and clap 1\.\n/,
    )
    const { text, data } = await look({ in: 'rum' }, { library })
    expect(text).toMatch(/^4 folders have names with "rum": .* Together they have 16 sounds: /)
    expect(data).toMatchObject({ sounds: 16 })
  })

  it('that was named twice under one name is told together with the other', async () => {
    const twice = libraryOf({
      '/disk/Samples': [hit('Drums/Kick.wav', 1)],
      '/home/me/Samples': [hit('Pads/Pad.wav', 2)],
      '/other/Samples': [],
    })
    const text = await textOf({ in: 'Samples' }, { library: twice })
    expect(text).toContain(
      '2 folders are called "Samples": "/disk/Samples" and "/home/me/Samples". Together they have 2 sounds',
    )
    for (const name of ['Kick', 'Pad']) expect(text).toContain(`"${name}"`)
    const waiting = inState({ waiting: 3 }, twice)
    expect(
      (await textOf({ in: 'Samples' }, { library: waiting })).match(/3 files in it/g),
    ).toHaveLength(3)
  })

  it('that was named twice and has nothing is told by both of its paths', async () => {
    const twice = libraryOf({ '/disk/Samples': [], '/home/me/Samples': [] })
    expect(await textOf({ in: 'Samples' }, { library: twice })).toBe(
      '"/disk/Samples" and "/home/me/Samples" have no sounds.',
    )
  })

  it('has its loops by their tempo, the slowest first, however many there are at each', async () => {
    const at = (bpm: number, count: number, from: number): Filed[] =>
      many(count, from, (i) => loop(`Set/Cello ${i} ${bpm}bpm Emin.wav`, i, bpm))
    const library = libraryOf({ '/a': [...at(120, 8, 1), ...at(90, 2, 20), ...at(100, 4, 30)] })
    expect((await textOf({ in: 'Set' }, { library })).match(/^- \d+ BPM/gm)).toEqual([
      ...['- 90 BPM', '- 100 BPM', '- 120 BPM'],
    ])
  })

  it('has its own folders with how much is in each, where there are several', async () => {
    const beside = many(13, 1, (i) => hit(`Set/Kick ${i}.wav`, i))
    const inside = (count: number): Filed[] =>
      many(count * 2, 20, (i) => hit(`Set/Part ${(i % count) + 1}/Snare ${i}.wav`, i))
    const foldersSaid = async (files: readonly Filed[]): Promise<string | undefined> => {
      const text = await textOf({ in: 'Set' }, { library: libraryOf({ '/a': files }) })
      return text.split('\n').find((line) => line.startsWith('Its folders'))
    }
    expect(await foldersSaid([...beside, ...inside(2)])).toBe('Its folders: Part 1 2, Part 2 2.')
    expect(await foldersSaid([...beside, ...inside(1)])).toBeUndefined()
    expect(await foldersSaid(inside(23))).toMatch(/^Its folders: Part \d+ 2, .* 2, 3 more\.$/)
  })

  it('has its first twelve instruments, and how many more there are', async () => {
    const drums = many(2, 1, (i) => hit(`Set/Kick ${i}.wav`, i))
    const kit = (count: number) =>
      Array.from({ length: count }, (_, i) => kitOf(`Set/Kit ${i + 1}.sfz`, [[36 + i, 1]]))
    const linesOf = async (count: number): Promise<string[]> => {
      const library = libraryOf({ '/a': [...drums, ...kit(count)] })
      const text = await textOf({ in: 'Set' }, { library })
      return (text.split('Instruments:\n')[1] ?? '').split('\n\n')[0].split('\n')
    }
    const lines = await linesOf(14)
    expect(lines).toHaveLength(13)
    expect(lines[12]).toBe('- 2 more')
    expect(await linesOf(12)).toHaveLength(12)
  })

  it('that is not there is told with the nearest', async () => {
    expect(await look({ in: 'Night Springs' })).toEqual({
      text: 'The library has no folder "Night Springs". Was "Night Strings" meant?',
      failed: true,
    })
    expect(await look({ in: 'Trumpets' })).toEqual({
      text: 'The library has no folder "Trumpets". sound_folders without "in" tells which there are.',
      failed: true,
    })
  })

  it('has names that a piece takes as they stand', async () => {
    const name = `A "very" long name of a sound that nobody would cut off ${'on '.repeat(20)}end`
    const library = libraryOf({
      '/a': [
        listed(`Pack/${name}.wav`, { number: 99 }),
        ...many(13, 1, (i) => hit(`Pack/Kick ${i}.wav`, i)),
      ],
    })
    expect(await textOf({ in: 'pack' }, { library })).toContain(JSON.stringify(name))
  })

  it('has an example that leads to one of its own, whatever else is called so', async () => {
    const packs = (other: string) =>
      libraryOf({
        '/a': many(13, 1, (i) => hit(`Pack/Kick ${i}.wav`, i)),
        '/b': [hit(`Other/${other}.wav`, 99)],
      })
    const exampleOf = async (other: string): Promise<string | undefined> =>
      /A part plays one with (.*?)\. find/.exec(
        await textOf({ in: 'Pack' }, { library: packs(other) }),
      )?.[1]
    expect(await exampleOf('Kick 14')).toBe('{"sound":"Kick 1"}')
    expect(await exampleOf('Kick 1')).toBe(`{"sound":"${madeId(1)}"}`)
  })

  it('tells each by where it lies in that folder, whichever other has it as well', async () => {
    const [first, second] = [hit('A Pack/Clack.wav', 1), hit('B Pack/Clack.wav', 1)]
    const library = libraryOf({ '/a': [first, second] })
    expect(await textOf({ in: 'A Pack' }, { library })).toMatch(/^- .* "Clack": .*, in "A Pack"$/m)
    expect(await textOf({ in: 'B Pack' }, { library })).toMatch(/^- .* "Clack": .*, in "B Pack"$/m)
  })

  it('of many sounds is told with fewer of their names, and stays short', async () => {
    const families = [
      'Kick',
      'Snare',
      'Clap',
      'Hat',
      'Tom',
      'Shaker',
      'Choir',
      'Pad',
      'Bass',
      'Bell',
    ]
    const names = (seconds: string): string => `${seconds} of a long name that takes some room`
    const library = libraryOf({
      '/a': [
        ...many(300, 1, (i) => hit(`Big/${names(`${families[i % 10]} ${i}`)}.wav`, i)),
        ...many(90, 400, (i) =>
          loop(`Big/${names(`Cello ${i} ${60 + (i % 45)}bpm Emin`)}.wav`, i, 60 + (i % 45)),
        ),
      ],
    })
    const text = await textOf({ in: 'Big' }, { library })
    expect(text.length).toBeLessThan(6600)
    expect(text).toMatch(/^- kick \(30\): "Kick 10 of a long name that takes some room"/m)
    expect(text.match(/ BPM in E minor \(2\)/g)).toHaveLength(30)
    expect(text).toContain('\n- 30 more, at other tempos or in other keys')
  })

  it('is told with no names at all where one of each would be too much', async () => {
    const long = ` ${'on '.repeat(40)}`
    const kinds = ['Kick', 'Snare', 'Clap', 'Hat', 'Tom', 'Shaker', 'Choir', 'Pad', 'Bass', 'Bell']
    const library = libraryOf({
      '/a': [
        ...many(60, 1, (i) =>
          loop(`Big/Cello ${i} ${60 + (i % 30)}bpm Emin${long}.wav`, i, 60 + (i % 30)),
        ),
        ...many(20, 100, (i) => hit(`Big/${kinds[i % 10]} ${i}${long}.wav`, i)),
      ],
    })
    const text = await textOf({ in: 'Big' }, { library })
    expect(text).toContain('\n- 60 BPM in E minor (2)\n- 61 BPM in E minor (2)\n')
    expect(text).toContain('\n- kick (2)\n')
  })

  it('is told in a moment where it has 30,000 of one kind, by the numbers in their names', async () => {
    const library = libraryOf({ '/a': [hit('Big/Kick.wav', 1)] })
    const { hits, ...others } = await library.search({ within: { path: 'Big' } })
    const numbered = Array.from({ length: 30_000 }, (_, i) => ({
      ...hits[0],
      entry: { ...hits[0].entry, name: `Kick ${(i * 7919) % 30_000}` },
    }))
    const search = () => Promise.resolve({ ...others, hits: numbered })
    const spent = async (work: () => unknown): Promise<number> => {
      const began = process.cpuUsage()
      await work()
      const { user, system } = process.cpuUsage(began)
      return (user + system) / 1e6
    }
    const tell = () => textOf({ in: 'Big' }, { library: { ...library, search } })
    expect(await tell()).toContain(
      '- kick (30000): "Kick 0", "Kick 1", "Kick 2", "Kick 3", "Kick 4"',
    )
    const told = Math.min(await spent(tell), await spent(tell))
    // It once put the names in order by a rule that was read anew for each two of them. That
    // alone took a second and more, about eight times as long as the whole answer takes now,
    // and both are slow together on a slow machine.
    const byEachTwo = await spent(() =>
      numbered
        .map(({ entry }) => entry.name)
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true })),
    )
    expect(told).toBeLessThan(byEachTwo / 2)
  }, 30_000)
})

describe('how far it is with a folder', () => {
  it.each<[string, Partial<LibraryFolder>]>([
    [
      'It is not there now, so nothing in it can be played. Perhaps its disk is not connected.',
      { there: false, scanning: true },
    ],
    ['It is still being read, so there can be more later.', { scanning: true, waiting: 4 }],
    [
      '12 files in it wait to be read. add_sounds with it goes on with that.',
      { waiting: 12, lookedMs: null },
    ],
    ['It was never looked through to its end. add_sounds with it does that.', { lookedMs: null }],
  ])('is said as "%s"', async (expected, state) => {
    const library = inState(state)
    const calls: JsonObject[] = [{}, { in: PACKS }]
    for (const args of calls) {
      expect(await textOf(args, { library })).toContain(`ambience 1. ${expected}`)
    }
    const empty = inState(state, libraryOf({ '/nothing': [] }))
    expect(await textOf({}, { library: empty })).toContain(`"/nothing" has no sounds. ${expected}`)
    expect(await textOf({ in: '/nothing' }, { library: empty })).toBe(
      `"/nothing" has no sounds. ${expected}`,
    )
  })

  it('is told of a folder in it as well, by whichever name that was asked for', async () => {
    const gone = inState({ there: false })
    for (const asked of ['Old Wood', `${PACKS}/packs/Old Wood`]) {
      expect(await textOf({ in: asked }, { library: gone })).toContain(
        ' It is not there now, so nothing in it can be played. Perhaps its disk is not connected.',
      )
    }
    const two = libraryOf({ '/a': [hit('Keys/Reed.wav', 1)], '/b': [hit('Keys/Bell.wav', 2)] })
    const one: ToolLibrary = {
      ...two,
      folders: () => two.folders().map((each) => ({ ...each, there: each.path === '/a' })),
    }
    expect(await textOf({ in: 'Keys' }, { library: one })).toContain(
      ' "/b": It is not there now, so nothing in it can be played.',
    )
  })

  it('is said of the folder that was asked for, and not of the one that it lies in', async () => {
    const { found } = hit('Drums/Kick.wav', 1)
    const gone = { found: { ...found, place: { ...found.place, away: true } } }
    const library = libraryOf({ '/a': [gone, hit('Keys/Reed.wav', 2)] })
    for (const asked of ['/a/Drums', 'Drums']) {
      expect(await textOf({ in: asked }, { library })).toBe(`"${asked}" has no sounds.`)
    }
  })

  it('is asked of what other programs have written since', async () => {
    let isFresh = false
    const fresh: ToolLibrary = {
      ...LIBRARY,
      refresh: () => {
        isFresh = true
        return Promise.resolve()
      },
      folders: () => (isFresh ? LIBRARY.folders() : []),
    }
    expect(await textOf({}, { library: fresh })).toContain('has 22 sounds')
  })

  it('is nothing to ask where there is no library', async () => {
    expect(await look({}, { library: undefined })).toEqual({
      text: "There is no library of a person's own sounds here.",
      failed: true,
    })
  })
})

describe('what a folder has', () => {
  const said = (files: readonly Filed[]): string => {
    const library = libraryOf({ '/a': files })
    return contentsSaid(
      files.flatMap((_, i) => {
        const entry = library.get(madeId(i + 1))
        return entry ? [entry] : []
      }),
    )
  }

  it('names the tempo and the key that the most loops share, from three on', () => {
    const cellos = (count: number): Filed[] =>
      many(count, 1, (i) => loop(`Cello ${i} 100bpm Emin.wav`, i, 100))
    expect(said(cellos(2))).toBe('2 loops: strings 2')
    expect(said(cellos(3))).toBe('3 loops (3 at 100 BPM in E minor): strings 3')
    const drums = many(4, 4, (i) => loop(`Drum loop ${i} 90bpm.wav`, i, 90))
    expect(said([...cellos(3), ...drums])).toContain('7 loops (4 at 90 BPM, drums): ')
    // Those that are on one letter, and nobody knows whether they are major or minor.
    const letters = many(3, 1, (i) => loop(`Cello ${i} 100bpm E.wav`, i, 100))
    expect(said(letters)).toBe('3 loops (3 at 100 BPM in E, major or minor not heard): strings 3')
  })

  it('names the five kinds that it has the most of', () => {
    const drums = ['Kick', 'Snare', 'Clap', 'Tom', 'Shaker', 'Choir', 'Bell']
    let number = 0
    const files = drums.flatMap((drum, i) =>
      many(8 - i, 1, (each) => hit(`${drum} ${each}.wav`, (number += 1))),
    )
    expect(said(files)).toBe('35 sounds: kick 8, snare 7, clap 6, tom 5, shaker 4 and 2 more')
  })

  it('says nothing of loops whose tempo nobody knows', () => {
    const heard = { ...HITS, loop: { value: true, sure: 0.9 } }
    const slow = many(5, 1, (i) => listed(`Drum loop ${i}.wav`, { number: i, seconds: 4.8, heard }))
    expect(said(slow)).toBe('5 loops: beat 5')
    const known = many(3, 6, (i) => loop(`Drum loop ${i} 90bpm.wav`, i, 90))
    expect(said([...slow, ...known])).toBe('8 loops (3 at 90 BPM, drums): beat 8')
  })
})

describe('the folders that most of it lies in', () => {
  const entry = (number: number) => {
    const library = libraryOf({ '/a': [hit('Kick.wav', number)] })
    const found = library.get(madeId(number))
    if (!found) throw new Error('it was not put in')
    return found
  }
  /** So many in each folder. */
  const lying = (folders: Readonly<Record<string, number>>) => {
    let number = 0
    return Object.entries(folders).flatMap(([path, count]) =>
      Array.from({ length: count }, () => {
        number += 1
        return { entry: entry(number), folders: path === '' ? [] : path.split('/') }
      }),
    )
  }
  const packs = (folders: Readonly<Record<string, number>>, most = 20): string[] =>
    packsIn(lying(folders), most).packs.map(({ path, entries }) => `${path} ${entries.length}`)

  it('are the packs, and not the one folder that all of them lie in', () => {
    expect(packs({ 'sounds/packs/One/loops': 2, 'sounds/packs/Two/hits': 3 })).toEqual([
      'sounds/packs/Two 3',
      'sounds/packs/One 2',
    ])
  })

  it('are told whole where none has most of it', () => {
    const inEach = {
      'One/loops': 2,
      'One/hits': 1,
      'Two/loops': 2,
      'Two/hits': 1,
      Three: 3,
      Four: 3,
    }
    expect(packs(inEach)).toEqual(['One 3', 'Two 3', 'Three 3', 'Four 3'])
  })

  it('are taken apart where one has more than half, and where one has a third and there is room', () => {
    const large = { 'One/a': 5, 'One/b': 3, Two: 4, Three: 2 }
    expect(packs(large, 2)).toEqual(['One/a 5', 'Two 4'])
    const third = { 'One/a': 3, 'One/b': 2, Two: 4, Three: 4 }
    expect(packs(third)).toEqual(['Two 4', 'Three 4', 'One/a 3', 'One/b 2'])
    expect(packs(third, 4)).toEqual(['Two 4', 'Three 4', 'One/a 3', 'One/b 2'])
    expect(packs(third, 3)).toEqual(['One 5', 'Two 4', 'Three 4'])
  })

  it('has what lies beside them by itself, and none where nothing lies in a folder', () => {
    expect(packs({ One: 2, '': 3 })).toEqual([' 3', 'One 2'])
    expect(packs({ '': 5 })).toEqual([])
    expect(packs({})).toEqual([])
  })

  it('leaves the smaller ones over, and has all of them in one or the other', () => {
    const all = lying({ One: 5, Two: 4, Three: 3, Four: 2, Five: 1 })
    const found = packsIn(all, 2)
    expect(found.packs.map(({ path }) => path)).toEqual(['One', 'Two'])
    expect(found.left.map(({ path }) => path)).toEqual(['Three', 'Four', 'Five'])
  })

  it('counts what is in one of them twice as one', () => {
    const [first] = lying({ One: 1 })
    const twice = [first, { ...first, folders: ['One', 'Copies'] }, { ...first, folders: ['Two'] }]
    const found = packsIn(twice, 20).packs.map(({ path, entries }) => `${path} ${entries.length}`)
    expect(found.sort()).toEqual(['One 1', 'One/Copies 1', 'Two 1'].sort())
  })

  it('is as large as it has different sounds, not files', () => {
    const [first, second, third] = lying({ One: 1, Two: 2 })
    const { packs: found } = packsIn([first, { ...first }, { ...first }, second, third], 20)
    expect(found.map(({ path, entries }) => `${path} ${entries.length}`)).toEqual([
      'Two 2',
      'One 1',
    ])
  })
})
