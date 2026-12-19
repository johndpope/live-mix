// A folder of a person's on its way into their library: what is said of it once
// it was read, what a call hears that does not wait for the end, the next call
// for the same one, and the way out again.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { addSounds } from '../tools/add-sounds'
import { type ToolHost } from '../tools/host'
import { keepVerdict } from '../tools/keep-verdict'
import { type LibraryFound, type LibraryScan, type ToolLibrary } from '../tools/library'
import { Making } from '../tools/making'
import { memoryRecords, type Records } from '../tools/records'
import { callTool, type ToolAnswer, type ToolRun } from '../tools/tool'
import { say } from './rejections-support'
import { type Disk, type Filed, hostOf, kitOf, libraryOf, listed } from './tools-support'

vi.setConfig({ testTimeout: 60_000 })

const PACK = '/home/me/Sunday Pack'
const OTHER = '/home/me/Umbrella Rain'

const loop = (path: string, number: number): Filed =>
  listed(path, { number, seconds: (8 * 60) / 100, heard: { onsetsSec: [0, 0.6, 1.2] } })

const DISK: Disk = {
  [PACK]: [
    ...[1, 2, 3].map((i) => loop(`Loops/Crumb Break ${i} 100bpm.wav`, i)),
    ...[4, 5].map((i) => listed(`Hits/Crumb Kick ${i}.wav`, { number: i })),
    listed('Hits/Torn Snare.wav', { number: 6 }),
    kitOf('Cardboard Kit.sfz', [
      [36, 4],
      [38, 6],
    ]),
  ],
  [OTHER]: [listed('Umbrella Rain.wav', { number: 9, seconds: 40 })],
}

const call = (args: JsonObject, host: ToolHost, run?: ToolRun): Promise<ToolAnswer> =>
  callTool(addSounds, args, host, run)

/** The text of an answer to what was done, or of one to what was refused. */
async function textOf(
  answer: Promise<ToolAnswer> | ToolAnswer,
  isRefused = false,
): Promise<string> {
  const { text, failed = false } = await answer
  expect(failed, text).toBe(isRefused)
  return text
}

/** A library that answers each folder with more than it found. */
const finding = (over: Partial<LibraryFound>, library = libraryOf(DISK, [])): ToolLibrary => ({
  ...library,
  add: async (folder) => ({ ...(await library.add(folder)), ...over }),
})

/** The same library while one of its folders is read, with so many files still to come. */
const reading = (path: string, library: ToolLibrary, waiting = 3800): ToolLibrary => ({
  ...library,
  folders: () =>
    library
      .folders()
      .map((folder) => (folder.path === path ? { ...folder, scanning: true, waiting } : folder)),
})

// --- Readings that a test lets go on -----------------------------------------------------------

/** A folder while it is read, for as long as a test likes. */
interface Held {
  /** As the library was asked for it. */
  readonly asked: string
  readonly signal?: AbortSignal
  tell(scan: Partial<LibraryScan>): void
  end(over?: Partial<LibraryFound>): void
  fail(why: string): void
}

/** The same library in which every reading waits for its test. */
function slow(library = libraryOf(DISK, [])): { library: ToolLibrary; readings: Held[] } {
  const readings: Held[] = []
  const whole = (folder: string): string => folder.replace(/^~/, '/home/me')
  const add: ToolLibrary['add'] = (asked, { onProgress, signal } = {}) =>
    new Promise((resolve, reject) => {
      const folder = whole(asked)
      signal?.addEventListener('abort', () => reject(signal.reason as Error))
      readings.push({
        ...{ asked, signal },
        tell: (scan) => onProgress?.({ folder, doing: 'reading', done: 0, total: 0, ...scan }),
        end: (over) =>
          void library.add(folder).then((found) => resolve({ ...found, ...over }), reject),
        fail: (why) => reject(new Error(why)),
      })
    })
  return { readings, library: { ...library, add, forget: (asked) => library.forget(whole(asked)) } }
}

const WAIT_MS = 1000

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

const settled = (): Promise<unknown> => vi.advanceTimersByTimeAsync(0)
/** Lets a call wait for as long as it does. */
async function waited(answer: Promise<ToolAnswer>): Promise<ToolAnswer> {
  await vi.advanceTimersByTimeAsync(WAIT_MS)
  return answer
}

/** A host with such a library, whose calls wait for a second. */
function slowHost(library?: ToolLibrary): { host: ToolHost; readings: Held[] } {
  const { readings, library: its } = slow(library)
  return { readings, host: hostOf({ library: its, making: new Making(WAIT_MS) }) }
}

// -----------------------------------------------------------------------------------------------

describe('a folder that is added', () => {
  it('is in the library, and what is in it is told with what to do next', async () => {
    const host = hostOf({ library: libraryOf(DISK, []) })
    const answer = await call({ folder: PACK }, host)
    const text = await textOf(answer)
    expect(text).toContain(
      `"${PACK}" is in the library, with 1 instrument and 6 sounds, 3 loops among them. The sounds by kind: beat 3, kick 2 and snare 1.`,
    )
    expect(text).toContain(
      '7 files were read now, and none of them was known in this folder before. It took 1 s.',
    )
    expect(text).toContain('The folder was only read. Nothing in it was written, moved or copied.')
    expect(text).toContain(`sound_folders with {"in":"${PACK}"}`)
    expect(text).toContain('find_sounds')
    expect(text).not.toContain('Passed over')
    expect(answer.data).toMatchObject({ folder: PACK, sounds: 6, loops: 3, read: 7, known: 0 })
    expect(host.library?.folders().map(({ path }) => path)).toEqual([PACK])
  })

  it('is told to be one that they turned down, right after what it is', async () => {
    const host = hostOf({ library: libraryOf(DISK) })
    const before = await textOf(call({ folder: PACK }, host))
    expect(before).not.toContain('reject')
    await say(host, { reject: [PACK], whole: 'folder', said: 'all of it is dull' })
    const [first, ...more] = before.split('\n')
    expect((await textOf(call({ folder: PACK }, host))).split('\n')).toEqual([
      ...[`${first} It was rejected ("all of it is dull").`, ...more],
    ])
    expect(await textOf(call({ folder: OTHER }, host))).not.toContain('reject')
  })

  it('is told with its largest kinds of sound, and with how many others there are', async () => {
    const families = { hat: 6, beat: 9, pad: 4, kick: 8, lead: 3, snare: 7, bass: 5 }
    const some = { sounds: 42, loops: 0, instruments: 0, families }
    const text = await textOf(call({ folder: PACK }, hostOf({ library: finding(some) })))
    expect(text).toContain(
      'with 42 sounds. The sounds by kind: beat 9, kick 8, snare 7, hat 6, bass 5 and 2 more kinds.',
    )
  })

  it('is told with how much of it is new, was known and is gone', async () => {
    const told = async (over: Partial<LibraryFound>): Promise<string> =>
      textOf(call({ folder: PACK }, hostOf({ library: finding(over) })))
    expect(await told({ read: 2, known: 1198, away: 9, seconds: 64.4 })).toContain(
      '2 files are new, and were read now. 1198 were known already. It took 64 s.\n9 sounds that were in it before are not there any more. They are kept, for when they come back.',
    )
    expect(await told({ read: 0, known: 1200, seconds: 0.2 })).toContain(
      'Nothing in it is new: all 1200 files were known already. It took less than a second.',
    )
    expect(await told({ read: 1, known: 0, away: 1, seconds: 250 })).toContain(
      '1 file was read now, and it was not known in this folder before. It took 4 minutes.\n1 sound that was in it before is not there any more. It is kept, for when it comes back.',
    )
    // The first look after an update reads all of it once more, and nothing in it is new.
    expect(await told({ read: 40, again: 40, known: 0 })).toContain(
      '40 files have not changed and were read again, since an older live-mix had read them in another way. It took 1 s.',
    )
    expect(await told({ read: 3, again: 1, known: 8 })).toContain(
      '2 files are new, and were read now. 1 file has not changed and was read again, since an older live-mix had read it in another way. 8 were known already.',
    )
  })

  it('has files that were changed told as that, beside those that are new', async () => {
    const told = async (over: Partial<LibraryFound>): Promise<string> =>
      textOf(call({ folder: PACK }, hostOf({ library: finding(over) })))
    const text = await told({ read: 53, changed: 51, known: 1198 })
    expect(text).toContain(
      '2 files are new, and were read now. 51 files were changed since they were read last, and were read now as they are. 1198 were known already.',
    )
    expect(text).not.toContain('not there any more')
    // Nothing else is in the folder, and it was known before all the same.
    expect(await told({ read: 1, changed: 1, known: 0 })).toContain(
      '1 file was changed since it was read last, and was read now as it is. It took 1 s.',
    )
    // An instrument that nobody touched is read again as well, where a recording of it is gone.
    expect(await told({ read: 1, anew: 1, known: 2 })).toContain(
      '1 instrument was read again, since a file that it is made of is another one now, is gone or was not there before. 2 were known already.',
    )
    expect(await told({ read: 4, changed: 1, anew: 2, known: 0 })).toContain(
      '1 file is new, and was read now. 1 file was changed since it was read last, and was read now as it is. 2 instruments were read again, since a file that each is made of is another one now, is gone or was not there before. It took 1 s.',
    )
  })

  it('has what was passed over told with the reason, and an example or two', async () => {
    const passed = [
      {
        count: 12,
        said: 'Only their own program opens these. Export them as WAV files.',
        examples: [{ path: 'Leads/Soft Lead.own' }, { path: 'a.own' }, { path: 'b.own' }],
      },
      {
        count: 1,
        said: 'These could not be read. Each has its own reason beside it.',
        examples: [{ path: 'Hits/Puddle.wav', said: 'It ends before its samples do.' }],
      },
      {
        count: 1,
        said: 'These lead out of the folder.',
        examples: [{ path: 'Kettle Choir.sfz', names: '../Choir/A.wav' }],
      },
      {
        ...{ isIn: true, count: 1 },
        said: 'None of that is opened.',
        examples: [{ path: 'Harp.sfz', names: '../Harp/A.wav' }],
      },
    ]
    const text = await textOf(call({ folder: PACK }, hostOf({ library: finding({ passed }) })))
    expect(text).toContain(
      [
        'Passed over, so they are not in the library:',
        '- 12 files, such as "Leads/Soft Lead.own" and "a.own". Only their own program opens these. Export them as WAV files.',
        '- 1 file, "Hits/Puddle.wav" (It ends before its samples do). These could not be read. Each has its own reason beside it.',
        '- 1 file, "Kettle Choir.sfz" (it names "../Choir/A.wav"). These lead out of the folder.',
        'In the library, but without what lies outside of the folder:',
        '- 1 file, "Harp.sfz" (it names "../Harp/A.wav"). None of that is opened.',
      ].join('\n'),
    )
  })

  it('that has nothing to play in it is told so, with what is there and the way out', async () => {
    const nothing = { sounds: 0, loops: 0, instruments: 0, families: {}, read: 0 }
    const passed = [{ count: 4, said: 'These are presets.', examples: [{ path: 'Soft Lead.own' }] }]
    const host = hostOf({
      library: finding({ ...nothing, passed }),
      knownFolders: () => [{ name: 'The loops of a program', path: '/opt/loops' }],
    })
    const text = await textOf(call({ folder: PACK }, host))
    expect(text).toContain(`There is nothing in "${PACK}" that can be played here.`)
    expect(text).toContain('- 4 files, such as "Soft Lead.own". These are presets.')
    expect(text).toContain(`{"folder":"${PACK}","forget":true} takes it out again.`)
    expect(text).toContain('The loops of a program (/opt/loops)')
    expect(text).not.toContain('sound_folders with')
  })

  it('is named as people write it: in quotes, with a slash behind it, from the home folder', async () => {
    const asked: string[] = []
    const library = libraryOf(DISK, [])
    const add: ToolLibrary['add'] = (folder) => {
      asked.push(folder)
      return library.add(PACK)
    }
    const host = hostOf({ library: { ...library, add } })
    const written = [
      ` ${PACK}/ `,
      `"${PACK}"`,
      `'${PACK}//'`,
      '“~/Sunday Pack/”',
      '~/Sunday Pack',
      '~/',
      '/',
      'C:\\Sounds\\',
      'C:\\',
      "/home/me/Ann's",
    ]
    for (const folder of written) await call({ folder }, host)
    expect(asked).toEqual([
      ...[PACK, PACK, PACK, '~/Sunday Pack', '~/Sunday Pack', '~', '/'],
      ...['C:\\Sounds', 'C:\\', "/home/me/Ann's"],
    ])
  })
})

describe('a folder that cannot be added', () => {
  const refusing = (said: string, library = libraryOf(DISK, [])): ToolHost => ({
    ...hostOf({
      library: { ...library, add: () => Promise.reject(new Error(said)) },
      knownFolders: () => [{ name: 'The loops of a program', path: '/opt/loops' }],
    }),
  })
  /** The same library while the disk that its folders are on is away. */
  const unplugged = (library: ToolLibrary): ToolLibrary => ({
    ...library,
    folders: () => library.folders().map((folder) => ({ ...folder, there: false })),
  })
  const KNOWN =
    'This computer has more that nobody added yet: The loops of a program (/opt/loops). add_sounds takes such a folder.'

  it('is answered in the words of the library, with the folders that this computer is known to have', async () => {
    const said = 'There is no folder at "/home/me/Sunday Pakc". Look at how it is written.'
    const text = await textOf(call({ folder: '/home/me/Sunday Pakc' }, refusing(said)), true)
    expect(text).toBe(`${said} ${KNOWN}`)
    const atHome = await textOf(call({ folder: '~/Sunday Pakc/' }, refusing(said)), true)
    expect(atHome).toBe(`${said} ${KNOWN}`)
    const home = '"/home/me" is a whole home folder. Name the folder your samples are in.'
    for (const folder of ['~/', '.', '..', '""']) {
      const text = await textOf(call({ folder }, refusing(home)), true)
      expect(text.startsWith(home) && text.endsWith(KNOWN), text).toBe(true)
    }
  })

  it('is told where a path led that was not whole', async () => {
    const said = 'There is no folder at "/srv/Sunday Pack". Look at how it is written.'
    const text = await textOf(call({ folder: 'Sunday Pack' }, refusing(said)), true)
    expect(text).toBe(
      `${said} "Sunday Pack" is no whole path, so it was looked for from the folder that this program was started in. Name it from the top of the disk or from the home folder, as in "~/Music/Samples". ${KNOWN}`,
    )
  })

  it('is no link, and the one that was sent is not said again whole', async () => {
    const library = libraryOf(DISK)
    const add = vi.spyOn(library, 'add')
    for (const start of ['https', 's3']) {
      const folder = ` ${start}://files.example/pack.zip?signature=b71d04`
      for (const forget of [undefined, true]) {
        expect(
          await textOf(call({ folder, ...(forget && { forget }) }, hostOf({ library })), true),
        ).toBe(
          `"${start}://files.example/pack.zip?..." is a link, and a folder is on this computer. fetch_sounds gets what a link leads to, and adds that.`,
        )
      }
    }
    expect(add).not.toHaveBeenCalled()
  })

  it('is told to be in the library all the same where it was there before', async () => {
    const missing = (path: string): string =>
      `There is no folder at "${path}". Look at how it is written, and whether the disk it is on is connected.`
    const said = missing(PACK)
    const host = refusing(said, unplugged(libraryOf(DISK)))
    for (const folder of [PACK, '~/Sunday Pack']) {
      expect(await textOf(call({ folder }, host), true)).toBe(
        `${said} The library has it from before and keeps what it knows of it, so its sounds can be played as soon as it is there again. {"folder":"${PACK}","forget":true} takes it out of the library.`,
      )
    }
    // One that is called so and lies somewhere else is another folder, which nobody is told to take out.
    for (const [folder, path] of [
      ['/home/me/Sunday', '/home/me/Sunday'],
      ['~/Sunday Pack', '/home/you/Sunday Pack'],
    ]) {
      const other = refusing(missing(path), unplugged(libraryOf(DISK)))
      const text = await textOf(call({ folder }, other), true)
      expect(text).toBe(`${missing(path)} ${KNOWN}`)
    }
  })

  it('is told no more than the reason when the folder was right', async () => {
    const said = 'Another program is looking through folders for this library. Ask again later.'
    for (const library of [libraryOf(DISK, []), libraryOf(DISK)]) {
      expect(await textOf(call({ folder: PACK }, refusing(said, library)), true)).toBe(said)
    }
    const { host, readings } = slowHost(unplugged(libraryOf(DISK)))
    const going = call({ folder: PACK }, { ...host, knownFolders: refusing('').knownFolders })
    await settled()
    readings[0].tell({ done: 1, total: 7 })
    const away = `"${PACK}" went away while it was looked through. Connect the disk it is on.`
    readings[0].fail(away)
    expect(await textOf(going, true)).toBe(away)
  })

  it('is refused where there is no library', async () => {
    const text = await textOf(call({ folder: PACK }, hostOf()), true)
    expect(text).toContain('There is no library')
  })
})

describe('a folder that takes longer to read than a call waits', () => {
  it('is told with how far it is, that it goes on, and what to call for the rest', async () => {
    const { host, readings } = slowHost(reading(PACK, libraryOf(DISK)))
    const going = call({ folder: PACK }, host)
    await settled()
    readings[0].tell({ done: 1200, total: 5000 })
    const answer = await waited(going)
    const text = await textOf(answer)
    expect(text).toContain(
      `"${PACK}" is not read to its end yet: 1200 of 5000 files are read.\nIt goes on by itself.`,
    )
    expect(text).toContain('What was read already can be found')
    expect(text).toContain(`call add_sounds again with {"folder":"${PACK}"}`)
    expect(text).toContain(
      `{"folder":"${PACK}","forget":true} stops it and takes the folder out of the library.`,
    )
    expect(answer.data).toEqual({ reading: PACK, done: 1200 / 5000 })
    expect(readings[0].signal?.aborted).toBe(false)
  })

  it('is told with how many files were found while nobody knows how many there are', async () => {
    const { host, readings } = slowHost()
    const going = call({ folder: PACK }, host)
    await settled()
    readings[0].tell({ doing: 'listing', done: 3400 })
    expect(await textOf(waited(going))).toContain(
      `"${PACK}" is not read to its end yet: 3400 files were found so far.`,
    )
    const one = call({ folder: PACK }, host)
    await settled()
    readings[0].tell({ doing: 'listing', done: 1 })
    expect(await textOf(waited(one))).toContain('1 file was found so far.')
    const last = call({ folder: PACK }, host)
    await settled()
    readings[0].tell({ done: 0, total: 1 })
    expect(await textOf(waited(last))).toContain('0 of 1 file is read.')
  })

  it('is told to wait for its turn while another one is read', async () => {
    const { host } = slowHost(reading(OTHER, libraryOf(DISK, [OTHER])))
    const text = await textOf(waited(call({ folder: PACK }, host)))
    expect(text).toContain(
      `"${PACK}" is not looked through yet: it waits for its turn. "${OTHER}" is read before it, with 3800 files left.`,
    )
    expect(text).toContain('It goes on by itself')
    expect(text).not.toContain('can be found')
    // Nobody knows how many are left while the files of that one are looked for.
    const early = slowHost(reading(OTHER, libraryOf(DISK, [OTHER]), 0)).host
    expect(await textOf(waited(call({ folder: PACK }, early)))).toContain(
      `it waits for its turn. "${OTHER}" is read before it.\n`,
    )
  })

  it('is told to be in the library already where it was, and only to wait for another look', async () => {
    for (const folder of [PACK, '~/Sunday Pack']) {
      const { host } = slowHost(reading(OTHER, libraryOf(DISK)))
      const text = await textOf(waited(call({ folder }, host)))
      expect(text).toContain(
        `"${folder}" is in the library, and is not looked through again yet: it waits for its turn. "${OTHER}" is read before it`,
      )
      expect(text).toContain('What was found in it before can be found')
    }
    // Nobody has ever looked through this one to its end.
    const library = reading(OTHER, libraryOf(DISK))
    const folders = () => library.folders().map((folder) => ({ ...folder, lookedMs: null }))
    const { host } = slowHost({ ...library, folders })
    const text = await textOf(waited(call({ folder: PACK }, host)))
    expect(text).toContain(`"${PACK}" is not looked through yet`)
  })

  it('is not told to be there to play from where its disk is not connected', async () => {
    const library = reading(OTHER, libraryOf(DISK))
    const folders = () =>
      library.folders().map((folder) => ({ ...folder, there: folder.path !== PACK }))
    const { host } = slowHost({ ...library, folders })
    const text = await textOf(waited(call({ folder: PACK }, host)))
    expect(text).toContain(`"${PACK}" is not looked through yet: it waits for its turn.`)
    expect(text).not.toContain('can be played')
  })

  it('is waited for by the next call for it, in whatever way that names it', async () => {
    const { host, readings } = slowHost()
    const first = call({ folder: '~/Sunday Pack' }, host)
    await settled()
    readings[0].tell({ done: 1, total: 7 })
    expect(await textOf(waited(first))).toContain(`"${PACK}" is not read to its end yet`)
    const heard: string[] = []
    const onProgress = (_: number, said: string): void => void heard.push(said)
    const others = ['~/Sunday Pack', '"~/Sunday Pack/"', PACK].map((folder) =>
      call({ folder }, host, { onProgress }),
    )
    await settled()
    readings[0].tell({ done: 2, total: 7 })
    readings[0].end()
    for (const other of others) expect(await textOf(other)).toContain('7 files were read now')
    expect(readings).toHaveLength(1)
    expect(heard).toEqual(Array(3).fill('2 of 7 files are read'))
  })

  it('is another than one of another name', async () => {
    const { host, readings } = slowHost()
    const calls = [PACK, OTHER].map((folder) => call({ folder }, host))
    await settled()
    expect(readings.map(({ asked }) => asked)).toEqual([PACK, OTHER])
    for (const each of readings) each.end()
    expect(await textOf(calls[1])).toContain(`"${OTHER}" is in the library, with 1 sound`)
  })

  it('is looked through again when it ended unheard, and both looks are told as one', async () => {
    const { host, readings } = slowHost()
    await waited(call({ folder: PACK }, host))
    readings[0].end({ read: 9, again: 2, known: 1, seconds: 100 })
    await settled()
    // A person has put two more files into it since.
    const next = call({ folder: PACK }, host)
    await settled()
    expect(readings).toHaveLength(2)
    readings[1].end({ read: 2, known: 10, seconds: 4 })
    expect(await textOf(next)).toContain(
      '9 files are new, and were read now. 2 files have not changed and were read again, since an older live-mix had read them in another way. 1 was known already. It took 104 s.',
    )
    // And now somebody has heard it.
    const third = call({ folder: PACK }, host)
    await settled()
    readings[2].end({ read: 0, known: 12 })
    expect(await textOf(third)).toContain('all 12 files were known already')
  })

  it('is told at once when it ended unheard and another one is read now', async () => {
    const { host, readings } = slowHost()
    await waited(call({ folder: PACK }, host))
    readings[0].end()
    await waited(call({ folder: OTHER }, host))
    const text = await textOf(waited(call({ folder: PACK }, host)))
    expect(text).toContain(
      '7 files were read now, and none of them was known in this folder before.',
    )
    expect(text).toContain(
      'A file that was put into it since then is not in the library yet: another folder is being read now, and once that is done add_sounds takes it in.',
    )
    expect(readings).toHaveLength(2)
    // Now it was heard, so the next look is a new one.
    const next = call({ folder: PACK }, host)
    await settled()
    readings[2].end({ read: 1, known: 7 })
    expect(await textOf(next)).toContain('1 file is new, and was read now.')
  })

  it('has a rejection that could not be kept anew told by whichever call hears what came of it', async () => {
    const { host: its, readings } = slowHost()
    const kept = memoryRecords()
    let isBroken = true
    const all: Records['all'] = (...asked) =>
      isBroken ? Promise.reject(new Error('it cannot be opened')) : kept.all(...asked)
    const host = { ...its, records: { ...kept, all } }
    const told =
      'could not be kept with the place it has now, so it may come up again: it cannot be'
    // One that waits for the same reading.
    await waited(call({ folder: PACK }, host))
    const next = call({ folder: PACK }, host)
    await settled()
    readings[0].end()
    expect(await textOf(next)).toContain(told)
    // One that comes once it is over, while another folder is read.
    await waited(call({ folder: PACK }, host))
    readings[1].end()
    await waited(call({ folder: OTHER }, host))
    expect(await textOf(waited(call({ folder: PACK }, host)))).toContain(told)
    readings[2].end()
    // One that looks through it once more, and by then it can be kept.
    await waited(call({ folder: PACK }, host))
    readings[3].end()
    await settled()
    isBroken = false
    const last = call({ folder: PACK }, host)
    await settled()
    readings[4].end()
    expect(await textOf(last)).not.toContain(told)
  })

  it('is read anew when it broke off while nobody waited', async () => {
    const { host, readings } = slowHost()
    await waited(call({ folder: PACK }, host))
    readings[0].fail('The disk went away.')
    await settled()
    const next = call({ folder: PACK }, host)
    await settled()
    readings[1].end()
    expect(await textOf(next)).toContain(`"${PACK}" is in the library`)
  })

  it('keeps no other one waiting when its call was ended before it began', async () => {
    const { host } = slowHost()
    const signal = AbortSignal.abort(new Error('never mind'))
    await expect(call({ folder: PACK }, host, { signal })).rejects.toThrow('never mind')
    const heard: string[] = []
    void call({ folder: OTHER }, host, { onProgress: (_, said) => heard.push(said) })
    await settled()
    expect(heard).toEqual(['its files are looked for'])
  })

  it('is called off when the only call that waits for it is ended', async () => {
    const { host, readings } = slowHost()
    const ending = new AbortController()
    const going = call({ folder: PACK }, host, { signal: ending.signal })
    const ended = expect(going).rejects.toThrow('never mind')
    await settled()
    ending.abort(new Error('never mind'))
    await ended
    expect(readings[0].signal?.aborted).toBe(true)
    const next = call({ folder: PACK }, host)
    await settled()
    readings[1].end()
    expect(await textOf(next)).toContain(`"${PACK}" is in the library`)
  })
})

describe('a folder that is forgotten', () => {
  it('is out of the library, with its files where they were', async () => {
    const host = hostOf({ library: libraryOf(DISK) })
    const text = await textOf(call({ folder: `${PACK}/`, forget: true }, host))
    expect(text).toContain(`"${PACK}" is out of the library.`)
    expect(text).toContain('Its files are where they were, and nothing in them was changed.')
    expect(text).toContain(`Still in the library: "${OTHER}".`)
    expect(host.library?.folders().map(({ path }) => path)).toEqual([OTHER])
    expect(await textOf(call({ folder: OTHER, forget: true }, host))).toContain(
      'No folder is left in the library.',
    )
  })

  it('has its reading stopped first, and the call that waits for it is told why it ended', async () => {
    const { host, readings } = slowHost()
    const reading = call({ folder: '~/Sunday Pack' }, host)
    await settled()
    readings[0].tell({ done: 1, total: 7 })
    const out = await textOf(call({ folder: PACK, forget: true }, host))
    expect(out).toContain(`"${PACK}" is out of the library, and its reading was stopped.`)
    expect(readings[0].signal?.aborted).toBe(true)
    expect(await textOf(reading, true)).toBe(
      `"${PACK}" is not read any more: another call asked to take it out of the library. Its files are where they were.`,
    )
    // It can be added again at once.
    const again = call({ folder: '~/Sunday Pack' }, host)
    await settled()
    expect(readings).toHaveLength(2)
    readings[1].end()
    expect(await textOf(again)).toContain(`"${PACK}" is in the library`)
  })

  it('is told to have been stopped where it was read for another tool as well', async () => {
    const host = hostOf({ library: reading(PACK, libraryOf(DISK)) })
    expect(await textOf(call({ folder: PACK, forget: true }, host))).toContain(
      `"${PACK}" is out of the library, and its reading was stopped.`,
    )
  })

  it('is named by its own answer, also where several are taken out at once', async () => {
    const library = libraryOf(DISK)
    let open = (): void => undefined
    const gate = new Promise<void>((resolve) => (open = resolve))
    const forget: ToolLibrary['forget'] = async (folder) => {
      await gate
      return library.forget(folder.replace(/^~/, '/home/me'))
    }
    const host = hostOf({ library: { ...library, forget } })
    const calls = ['~/Umbrella Rain', PACK].map((folder) => call({ folder, forget: true }, host))
    await settled()
    open()
    const answers = await Promise.all(calls)
    expect(answers.map(({ data }) => data?.forgotten)).toEqual([OTHER, PACK])
    expect(await textOf(answers[0])).toContain(`"${OTHER}" is out of the library.`)
  })

  it('that is not in the library is refused, with those that are', async () => {
    const host = hostOf({ library: libraryOf(DISK) })
    const text = await textOf(call({ folder: '/home/me/Parsnip', forget: true }, host), true)
    expect(text).toContain('/home/me/Parsnip')
    expect(text).toContain(`In the library: "${PACK}" and "${OTHER}".`)
    // One whose library says so itself is not told it twice.
    const said = `No folder of the library is at "/x". It has "${PACK}" and "${OTHER}".`
    const own = { ...libraryOf(DISK), forget: () => Promise.reject(new Error(said)) }
    const told = await textOf(call({ folder: '/x', forget: true }, hostOf({ library: own })), true)
    expect(told).toBe(said)
  })

  it.each<readonly [folder: string, also: Disk, named: JsonObject]>([
    [`${PACK}/Loops`, {}, { reject: ['Loops'], whole: 'folder' }],
    ['~/Sunday Pack/Loops/', {}, { reject: ['Loops'], whole: 'folder' }],
    ['Loops', {}, { reject: ['Loops'], whole: 'folder' }],
    // By its name alone it would be that of two, or another one that was named itself.
    [
      `${PACK}/Loops`,
      { [OTHER]: [loop('Loops/Rain 100bpm.wav', 10)] },
      { reject: [`${PACK}/Loops`], whole: 'folder' },
    ],
    [
      `${PACK}/Loops`,
      { '/home/me/Loops': [loop('Rain 100bpm.wav', 10)] },
      { reject: [`${PACK}/Loops`], whole: 'folder' },
    ],
  ])(
    'is none that lies in one, and how nothing of that is offered is said first: %s',
    async (folder, also, named) => {
      const library = libraryOf({ ...DISK, ...also })
      const before = library.folders().map(({ path }) => path)
      const host = hostOf({ library })
      const text = await textOf(call({ folder, forget: true }, host), true)
      const no = { said: '…', ...named }
      expect(text).toBe(
        `"${folder.replace(/\/$/, '')}" lies inside a folder of the library, and cannot be taken out by itself. So that nothing in it is offered any more: keep_verdict ${JSON.stringify(no)}. Only "${PACK}" as a whole can be taken out.`,
      )
      expect(library.folders().map(({ path }) => path)).toEqual(before)
      expect(await textOf(callTool(keepVerdict, no, host))).toContain(
        `Nothing in the folder "${PACK}/Loops" is offered again`,
      )
    },
  )

  it.each(['Empty', 'Gone'])(
    'is said not to be there where the library has nothing in it: %s',
    async (name) => {
      // What a file was in the library as is kept for when it is there again.
      const { found } = loop('Gone/Rain 100bpm.wav', 10)
      const gone = { found: { ...found, place: { ...found.place, away: true } } }
      const host = hostOf({ library: libraryOf({ ...DISK, [PACK]: [...DISK[PACK], gone] }) })
      const text = await textOf(call({ folder: `${PACK}/${name}`, forget: true }, host), true)
      expect(text).not.toContain('keep_verdict')
      expect(text).toContain(`In the library: "${PACK}" and "${OTHER}".`)
    },
  )

  it('can be one that another program has added a moment ago', async () => {
    const library = libraryOf(DISK, [])
    const refresh = async (): Promise<void> => void (await library.add(PACK))
    const host = hostOf({ library: { ...library, refresh } })
    expect(await textOf(call({ folder: PACK, forget: true }, host))).toContain(
      `"${PACK}" is out of the library.`,
    )
  })

  it('that stays in the library is said to be there, and that its reading was stopped', async () => {
    const full = 'The index cannot be written: the disk is full.'
    const before = libraryOf(DISK)
    const { host, readings } = slowHost({
      ...before,
      forget: () => Promise.reject(new Error(full)),
    })
    const reading = call({ folder: PACK }, host)
    await settled()
    readings[0].tell({ done: 1, total: 7 })
    const text = await textOf(call({ folder: PACK, forget: true }, host), true)
    expect(text).toContain(full)
    expect(text).toContain('Its reading was stopped')
    await textOf(reading, true)
  })
})

it('is described as it is for a command line too, which waits for as long as it takes', () => {
  expect(addSounds.description).toContain('That can be longer than a call waits.')
  expect(addSounds.description).not.toMatch(/waits for less/)
})

it('says how far it is on a line that never goes back', async () => {
  const { host, readings } = slowHost()
  const heard: [number, string][] = []
  const going = call({ folder: PACK }, host, {
    onProgress: (done, said) => heard.push([done, said]),
  })
  // One is read after the other, and nothing is before the first.
  const next: string[] = []
  void call({ folder: OTHER }, host, { onProgress: (_, said) => next.push(said) })
  await settled()
  expect(next).toEqual(['it waits for its turn'])
  readings[0].tell({ doing: 'listing', done: 2 })
  readings[0].tell({ done: 0, total: 4 })
  readings[0].tell({ done: 3, total: 4 })
  readings[0].end()
  await going
  expect(heard).toEqual([
    [0, 'its files are looked for'],
    [0, '2 files were found so far'],
    [0, '0 of 4 files are read'],
    [0.75, '3 of 4 files are read'],
  ])
})
