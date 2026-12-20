// A sound or a library on its way from a link into a person's library: what is
// said of it once it is there, how far it is until then, and what stood in the
// way. A link can be a key to the file, so every text that a call gives here is
// looked through for what is one in it.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { madeId } from '../../library/__tests__/made-sounds'
import { describeSoundsTool } from '../tools/describe-sounds'
import { fetchSounds } from '../tools/fetch-sounds'
import { type ToolHost } from '../tools/host'
import { type FetchedSounds, type FetchSounds, type ToolLibrary } from '../tools/library'
import { Making } from '../tools/making'
import { memoryRecords } from '../tools/records'
import { entryLine } from '../tools/say-entry'
import { callTool, type ToolAnswer, type ToolRun } from '../tools/tool'
import { answerOf, type Said, say } from './rejections-support'
import { type Disk, hostOf, libraryOf, listed } from './tools-support'

const LINK =
  'https://files.example/9f3c7a/umbrella-rain.wav?format=wav&signature=b71d04%2Be2#t=55120'
/** What can be a key in that, and in a place that it was sent on to. */
const KEYS = /9f3c7a|b71d04|55120|zz81kk|q9w8e7/

const SOUNDS = '/home/me/Live Mix/Fetched sounds'
const RAIN = `${SOUNDS}/Umbrella Rain.wav`
const CHOIR = '/home/me/Live Mix/Fetched libraries/Kettle Choir'

const DISK: Disk = {
  [SOUNDS]: [
    listed('Torn Snare.wav', { number: 2 }),
    listed('Umbrella Rain.wav', { number: 1, seconds: 40 }),
    listed('Puddle Keys/Puddle Keys.wav', { number: 3, seconds: 2 }),
  ],
  [CHOIR]: [1, 2, 3].map((i) => listed(`Kettle Choir ${i}.wav`, { number: 10 + i, seconds: 3 })),
}

const rain = (over: Partial<FetchedSounds> = {}): FetchedSounds => ({
  ...{ folder: SOUNDS, file: RAIN, bytes: 1.2 * 2 ** 20, left: [], ...over },
})
const choir = (over: Partial<FetchedSounds> = {}): FetchedSounds => ({
  ...{ folder: CHOIR, bytes: 312 * 2 ** 20, left: [], ...over },
})

/** A host to which a link brings this, or on which it fails with this. */
const bringing = (what: FetchedSounds | string, over: Partial<ToolHost> = {}): ToolHost =>
  hostOf({
    library: libraryOf(DISK, []),
    fetchSounds: () =>
      typeof what === 'string' ? Promise.reject(new Error(what)) : Promise.resolve(what),
    ...over,
  })

interface Told extends ToolAnswer {
  /** What was heard while it went on. */
  readonly heard: readonly (readonly [done: number, said: string])[]
}

const ONE = { link: LINK, name: 'Umbrella Rain' }
const WHOLE = { link: LINK, name: 'Kettle Choir', library: true }

async function call(args: JsonObject, host: ToolHost, run: ToolRun = {}): Promise<Told> {
  const heard: [number, string][] = []
  const onProgress = (done: number, said: string): void => void heard.push([done, said])
  const answer = { ...(await callTool(fetchSounds, args, host, { ...run, onProgress })), heard }
  expect(JSON.stringify(answer)).not.toMatch(KEYS)
  return answer
}

/** The text of an answer to what was done, or of one to what was refused. */
async function textOf(answer: Promise<Told>, isRefused = false): Promise<string> {
  const { text, failed = false } = await answer
  expect(failed, text).toBe(isRefused)
  return text
}

// -----------------------------------------------------------------------------------------------

describe('a sound that was fetched', () => {
  it('is in the library, and is told with what it is called by and what was heard of it', async () => {
    const orders: unknown[] = []
    const library = libraryOf(DISK, [])
    const host = hostOf({
      library,
      fetchSounds: (order) => {
        orders.push(order)
        return Promise.resolve(rain())
      },
    })
    const answer = await call({ link: ` ${LINK}\n`, name: ' Umbrella Rain ' }, host)
    const text = await textOf(Promise.resolve(answer))
    expect(orders).toEqual([{ link: LINK, name: 'Umbrella Rain', library: false }])
    const entry = library.get(madeId(1))
    expect(text).toContain(entry && entryLine(library, entry))
    expect(text).toContain(`It is kept at "${RAIN}", takes 1.2 MB and stays on this computer.`)
    expect(text).toContain(`{"sound":"${madeId(1)}"}`)
    expect(text).toContain('label_sound')
    // Of what was fetched before nobody asked.
    expect(text).not.toContain('Torn Snare')
    expect(answer.data).toEqual({ id: madeId(1), folder: SOUNDS, file: RAIN, bytes: 1.2 * 2 ** 20 })
  })

  it('is told to be there under the name it had, where the library had the same sound before', async () => {
    const again = listed('Puddle Rain.wav', { number: 1, seconds: 40 })
    const disk = { [SOUNDS]: [listed('Umbrella Rain.wav', { number: 1, seconds: 40 }), again] }
    const library = libraryOf(disk, [])
    const order = { link: LINK, name: 'Puddle Rain' }
    const file = `${SOUNDS}/Puddle Rain.wav`
    const text = await textOf(call(order, bringing(rain({ file }), { library })))
    expect(text).toContain(
      `It was fetched, but the library had the same sound already, under this name:\n${madeId(1)} "Umbrella Rain"`,
    )
    expect(text).toContain(`It is kept at "${file}"`)
    expect(await textOf(call(ONE, bringing(rain())))).not.toContain('already')
  })

  it('is told with what its makers want said, and that the reports repeat it', async () => {
    const said = 'Puddle Keys by its makers, CC BY 4.0'
    const own = libraryOf(DISK, [])
    const library = { ...own, credit: (id: string) => (id === madeId(3) ? said : undefined) }
    const file = `${SOUNDS}/Puddle Keys/Puddle Keys.wav`
    // A report has the words of the library, which keeps them in one line.
    const order = { link: LINK, name: 'Puddle Keys', credit: said.replace(', ', ',\n') }
    const text = await textOf(call(order, bringing(rain({ file }), { library })))
    expect(text).toContain(`Its makers want this said wherever it is heard: "${said}".`)
    expect(text).toContain('The report of whatever is made with it repeats that.')
    expect(await textOf(call(ONE, bringing(rain())))).not.toContain('Its makers')
  })

  it('is found where it lies, whatever a system has between folders and however it writes an accent', async () => {
    const forms = ['NFC', 'NFD'] as const
    const named = (form: string, between: string): string =>
      ['Café Rain', 'Café Rain.wav'].join(between).normalize(form)
    for (const [its, onDisk] of forms.flatMap((one) => forms.map((other) => [one, other]))) {
      const there = [listed(named(onDisk, '/'), { number: 4, seconds: 2 })]
      const file = `${SOUNDS}\\${named(its, '\\')}`
      const host = bringing(rain({ file }), { library: libraryOf({ [SOUNDS]: there }, []) })
      expect(await textOf(call(ONE, host))).toContain(`library:\n${madeId(4)} `)
    }
  })

  it.each<readonly [how: string, said: Said]>([
    ['with its folder', { reject: [SOUNDS], whole: 'folder' }],
    ['with a folder over that', { reject: ['/home/me/Live Mix'], whole: 'folder' }],
    ['by itself, when it came before', { reject: [madeId(1)] }],
  ])('that was rejected %s is told to be, right after what it is', async (_, said) => {
    const library = libraryOf({ ...DISK, '/home/me/Live Mix': [] }, ['/home/me/Live Mix', SOUNDS])
    const host = bringing(rain(), { library })
    const before = await textOf(call(ONE, host))
    expect(before).not.toContain('reject')
    await say(host, { ...said, said: 'all of it hisses' })
    // In the words of whoever asks for all that is known of it.
    const all = await answerOf(describeSoundsTool, { sounds: [madeId(1)] }, host)
    const [no] = all.split('\n').filter((line) => line.includes('all of it hisses'))
    expect(no).toMatch(/^- they asked never to hear it again: it was rejected /)
    const [came, , ...more] = before.split('\n')
    const entry = library.get(madeId(1))
    expect((await textOf(call(ONE, host))).split('\n')).toEqual([
      ...[came, entry && entryLine(library, entry), no, ...more],
    ])
  })

  it('is told with what cannot be read of what was rejected, which it can be among', async () => {
    const all = () => Promise.reject(new Error('"rejections" cannot be read.'))
    const text = await textOf(call(ONE, bringing(rain(), { records: { ...memoryRecords(), all } })))
    expect(text).toBe(
      `The rejections that were kept do not count here, so what was turned down may come up again: "rejections" cannot be read.\n\n${await textOf(call(ONE, bringing(rain())))}`,
    )
  })

  it('is told with what was rejected in a folder and could not be kept as that lies now', async () => {
    const mix = [listed('Fetched sounds/Torn Snare.wav', { number: 2 })]
    const records = memoryRecords()
    const library = libraryOf({ ...DISK, '/home/me/Live Mix': mix }, ['/home/me/Live Mix'])
    const host = bringing(rain(), { library, records })
    await say(host, { reject: [SOUNDS], whole: 'folder', said: 'all of it hisses' })
    // Now that folder is named by itself, for one that the library passes over and for one that it takes.
    const isFull = new Error('the disk is full.')
    vi.spyOn(records, 'keep').mockRejectedValueOnce(isFull).mockRejectedValueOnce(isFull)
    const its = JSON.stringify({ folder: SOUNDS })
    const told = `so it may come up again: the disk is full. Once that is mended, add_sounds with ${its} keeps it.`
    const passedOver = bringing(rain({ file: `${SOUNDS}/Silence.wav` }), { library, records })
    expect(await textOf(call(ONE, passedOver), true)).toContain(told)
    expect(await textOf(call(ONE, host))).toContain(told)
    expect(await textOf(call(ONE, host))).not.toContain('could not be kept')
  })

  it('that the library passed over is told with its place and the reason', async () => {
    const passed = [
      {
        count: 1,
        said: 'These could not be read. Each has its own reason beside it.',
        examples: [{ path: 'Umbrella Rain.wav', said: 'It is silent.' }],
      },
    ]
    const own = libraryOf({ [SOUNDS]: [] }, [])
    const add: ToolLibrary['add'] = async (folder) => ({ ...(await own.add(folder)), passed })
    const text = await textOf(call(ONE, bringing(rain(), { library: { ...own, add } })), true)
    expect(text).toContain(`It was fetched and lies at "${RAIN}"`)
    expect(text).toContain('- 1 file, "Umbrella Rain.wav" (It is silent).')
  })
})

describe('a library that was fetched', () => {
  it('is told as a folder that was added is, with what was left out and why', async () => {
    const left = Array.from(
      { length: 7 },
      (_, i) => `"Notes ${i + 1}.lnk" was left out: it is a symbolic link.`,
    )
    const answer = await call(WHOLE, bringing(choir({ left })))
    const text = await textOf(Promise.resolve(answer))
    expect(text).toContain(`"${CHOIR}" is in the library, with 3 sounds`)
    expect(text).toContain(
      '3 files were read now, and none of them was known in this folder before.',
    )
    expect(text).toContain(
      'Left out of the archive, 7 in all:\n- "Notes 1.lnk" was left out: it is a symbolic link.\n- "Notes 2.lnk"',
    )
    expect(text).toContain('- and 2 more')
    expect(text).not.toContain('Notes 6')
    expect(text).toContain('The archive was 312.0 MB, and what was in it stays on this computer.')
    expect(text).toContain(`sound_folders with {"in":"${CHOIR}"}`)
    expect(answer.data).toMatchObject({ folder: CHOIR, sounds: 3, read: 3, bytes: 312 * 2 ** 20 })
  })

  it('is told with what its makers want said, whatever else is in it', async () => {
    const credit = 'Kettle Choir by its makers, CC BY 4.0'
    const page = 'https://makers.example/kettle-choir'
    const text = await textOf(call({ ...WHOLE, page, credit }, bringing(choir())))
    expect(text).toContain(`Its makers want this said wherever it is heard: "${credit}".`)
    expect(text).not.toContain('Left out')
  })

  it.each<readonly [how: string, said: Said, why: string]>([
    ['by itself', { reject: [CHOIR], whole: 'folder' }, 'rejected ("all of it hisses").'],
    [
      'with a folder over it',
      { reject: ['/home/me/Live Mix'], whole: 'folder' },
      'rejected with the folder "Live Mix" ("all of it hisses").',
    ],
  ])('that was rejected %s is told to be, right after what it is', async (_, said, why) => {
    const library = libraryOf({ ...DISK, '/home/me/Live Mix': [] }, ['/home/me/Live Mix', CHOIR])
    const host = bringing(choir(), { library })
    const before = await textOf(call(WHOLE, host))
    expect(before).not.toContain('reject')
    await say(host, { ...said, said: 'all of it hisses' })
    const [first, ...more] = before.split('\n')
    expect((await textOf(call(WHOLE, host))).split('\n')).toEqual([
      `${first} It was ${why}`,
      ...more,
    ])
  })

  it('that has nothing to play in it is told so, and nobody is sent to look for its sounds', async () => {
    const own = libraryOf({ [CHOIR]: [] }, [])
    const passed = [{ count: 4, said: 'These are presets.', examples: [{ path: 'Soft Lead.own' }] }]
    const add: ToolLibrary['add'] = async (folder) => ({ ...(await own.add(folder)), passed })
    const text = await textOf(call(WHOLE, bringing(choir(), { library: { ...own, add } })))
    expect(text).toContain(`There is nothing in "${CHOIR}" that can be played here.`)
    expect(text).toContain('- 4 files, such as "Soft Lead.own". These are presets.')
    expect(text).not.toContain('sound_folders')
  })
})

it('says how far it is on one line, from the first byte to the last sound', async () => {
  const library = libraryOf(DISK, [])
  const add: ToolLibrary['add'] = (folder, { onProgress } = {}) => {
    onProgress?.({ folder, doing: 'listing', done: 3, total: 0 })
    for (const done of [0, 3, 4]) onProgress?.({ folder, doing: 'reading', done, total: 4 })
    return library.add(folder)
  }
  const fetching: FetchSounds = (_, { onProgress } = {}) => {
    onProgress?.(0, '0.5 MB have come')
    onProgress?.(0.5, '5.0 of 10.0 MB have come')
    onProgress?.(1, 'unpacking it')
    return Promise.resolve(choir())
  }
  const host = hostOf({ library: { ...library, add }, fetchSounds: fetching })
  const { heard } = await call(WHOLE, host)
  expect(heard.map(([, said]) => said)).toEqual([
    'it is asked for',
    '0.5 MB have come',
    '5.0 of 10.0 MB have come',
    'unpacking it',
    'all of it has come, and it waits for its turn',
    'all of it has come, and 3 files were found so far',
    'all of it has come, and 0 of 4 files are read',
    'all of it has come, and 3 of 4 files are read',
    'all of it has come, and 4 of 4 files are read',
  ])
  const line = heard.map(([done]) => done)
  expect(line).toEqual([...line].sort((a, b) => a - b))
  expect([line[0], line[8]]).toEqual([0, 1])
  // Half of the archive is less than all of it, and that less than all that was read.
  expect(line[2]).toBeGreaterThan(0)
  expect(line[3]).toBeGreaterThan(line[2])
  expect(line[7]).toBeGreaterThan(line[3])
})

describe('what takes longer to come than a call waits', () => {
  const WAIT_MS = 1000
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  /** A host whose fetching waits for its test. */
  function slowHost(library = libraryOf(DISK, [])) {
    const going: {
      tell: (done: number, said: string) => void
      come: (what: FetchedSounds) => void
      fail: (why: Error) => void
      signal?: AbortSignal
    }[] = []
    const host = hostOf({
      library,
      making: new Making(WAIT_MS),
      fetchSounds: (_, { onProgress, signal } = {}) =>
        new Promise((resolve, reject) => {
          signal?.addEventListener('abort', () => reject(signal.reason as Error))
          const tell = (done: number, said: string): void => onProgress?.(done, said)
          going.push({ signal, tell, come: resolve, fail: reject })
        }),
    })
    return { host, going }
  }

  it('is told with how far it is, and the same call again waits for the same', async () => {
    const { host, going } = slowHost()
    const first = call(WHOLE, host)
    await vi.advanceTimersByTimeAsync(0)
    going[0].tell(0.4, '120.5 of 312.0 MB have come')
    await vi.advanceTimersByTimeAsync(WAIT_MS)
    const { data } = await first
    const text = await textOf(first)
    expect(text).toContain('"Kettle Choir" is not in the library yet: 120.5 of 312.0 MB have come.')
    expect(text).toContain('It goes on by itself')
    expect(text).toContain('call fetch_sounds again with exactly what you sent')
    expect(text).toContain('also when the link does not work any more')
    expect(data?.fetching).toBe('Kettle Choir')
    expect(data?.done).toBeGreaterThan(0)
    expect(going[0].signal?.aborted).toBe(false)

    const second = call(WHOLE, host)
    await vi.advanceTimersByTimeAsync(0)
    going[0].come(choir())
    expect(await textOf(second)).toContain(`"${CHOIR}" is in the library, with 3 sounds`)
    expect(going).toHaveLength(1)
  })

  it('is ended by the same call with "stop", and only what is on its way can be', async () => {
    const { host, going } = slowHost()
    const first = call(WHOLE, host)
    await vi.advanceTimersByTimeAsync(WAIT_MS)
    expect(await textOf(first)).toContain('The same with "stop": true ends it.')
    const stop = { ...WHOLE, stop: true }
    expect(await textOf(call(stop, host))).toBe(
      'The fetching of "Kettle Choir" was ended, and nothing of it is kept unless all of it had come.',
    )
    expect(going[0].signal?.aborted).toBe(true)
    expect(await textOf(call(stop, host), true)).toBe(
      'Nothing is being fetched under the name "Kettle Choir".',
    )
    expect(going).toHaveLength(1)
  })

  it('is told by "stop" to have failed where it had, and not why, since that can have its link in it', async () => {
    const { host, going } = slowHost()
    const first = call(WHOLE, host)
    await vi.advanceTimersByTimeAsync(WAIT_MS)
    await first
    going[0].fail(new Error(`${WHOLE.link} was not found`))
    await vi.advanceTimersByTimeAsync(0)
    const stop = { name: WHOLE.name, link: 'https://files.example/another.zip', stop: true }
    expect(await textOf(call(stop, host))).toBe(
      'The fetching of "Kettle Choir" had failed already, and nothing of it is kept.',
    )
    expect(await textOf(call(stop, host), true)).toContain('Nothing is being fetched')
  })

  it('is not told to be ended where it is over, and what came of it is still there to be told', async () => {
    const { host, going } = slowHost()
    const first = call(WHOLE, host)
    await vi.advanceTimersByTimeAsync(WAIT_MS)
    await first
    going[0].come(choir())
    await vi.advanceTimersByTimeAsync(0)
    expect(await textOf(call({ ...WHOLE, stop: true }, host))).toBe(
      'The fetching of "Kettle Choir" is over already, so there is nothing to stop. The same without "stop" answers with what came of it.',
    )
    expect(await textOf(call(WHOLE, host))).toContain(`"${CHOIR}" is in the library, with 3 sounds`)
    expect(going).toHaveLength(1)
  })

  it('is told with the folder that is read before it, once it has come', async () => {
    const library = libraryOf(DISK, [SOUNDS])
    const folders = () =>
      library.folders().map((folder) => ({ ...folder, scanning: true, waiting: 3800 }))
    const add: ToolLibrary['add'] = () => new Promise(() => undefined)
    const { host, going } = slowHost({ ...library, folders, add })
    const asked = call(WHOLE, host)
    await vi.advanceTimersByTimeAsync(0)
    going[0].come(choir())
    await vi.advanceTimersByTimeAsync(WAIT_MS)
    expect(await textOf(asked)).toContain(
      `"Kettle Choir" is not in the library yet: all of it has come, and it waits for its turn. "${SOUNDS}" is read before it, with 3800 files left.`,
    )
  })

  it('is another than what another link leads to, whatever it is called', async () => {
    const { host, going } = slowHost()
    const calls = [ONE, { ...ONE, link: 'https://files.example/another.wav' }].map((order) =>
      call(order, host),
    )
    await vi.advanceTimersByTimeAsync(0)
    expect(going).toHaveLength(2)
    for (const each of going) each.come(rain())
    for (const each of calls) expect(await textOf(each)).toContain('It was fetched')
  })

  it('is told to lie there when all ends while the library is still at it', async () => {
    const add: ToolLibrary['add'] = (_, { signal } = {}) =>
      new Promise((_resolve, reject) => {
        signal?.addEventListener('abort', () => reject(signal.reason as Error))
      })
    const { host, going } = slowHost({ ...libraryOf(DISK, []), add })
    const asked = call(ONE, host)
    await vi.advanceTimersByTimeAsync(0)
    going[0].come(rain())
    await vi.advanceTimersByTimeAsync(0)
    host.making.close(new Error('The server was ended.'))
    expect(await textOf(asked, true)).toContain(
      `It was fetched and lies at "${RAIN}", but it is not in the library. The server was ended. Do not fetch it again`,
    )
  })

  it('is called off when the only call that waits for it is ended', async () => {
    const { host, going } = slowHost()
    const ending = new AbortController()
    const ended = expect(call(ONE, host, { signal: ending.signal })).rejects.toThrow('never mind')
    await vi.advanceTimersByTimeAsync(0)
    ending.abort(new Error('never mind'))
    await ended
    expect(going[0].signal?.aborted).toBe(true)
  })
})

describe('what cannot be fetched', () => {
  it('is told where nothing can be fetched at all, with what the person can do', async () => {
    const offline = hostOf({ library: libraryOf(DISK, []) })
    const text = await textOf(call(ONE, offline), true)
    expect(text).toContain('Nothing can be fetched here.')
    expect(text).toContain('add_sounds')
    const nowhere = hostOf({ fetchSounds: () => Promise.resolve(rain()) })
    expect(await textOf(call(ONE, nowhere), true)).toContain('There is no library')
  })

  it('is not asked for where the library cannot be opened', async () => {
    const said = 'The library is of a later version.'
    const library = { ...libraryOf(DISK, []), refresh: () => Promise.reject(new Error(said)) }
    const fetching = vi.fn<FetchSounds>(() => Promise.resolve(rain()))
    const host = bringing(rain(), { library, fetchSounds: fetching })
    expect(await textOf(call(ONE, host), true)).toContain(said)
    expect(fetching).not.toHaveBeenCalled()
  })

  it('is told in the words of the host, with what would work', async () => {
    const said =
      'files.example answered 403: there is no file at this link, or it is not handed out. One that was made for you may work for a short time only: make a new one.'
    const text = await textOf(call(ONE, bringing(said)), true)
    expect(text).toMatch(/^files\.example answered 403: .* make a new one\. Nothing was added/)
    expect(text).toContain('add_sounds takes a folder that is on this computer')
  })

  it('is told to be there where it is, so that nobody fetches it once more under another name', async () => {
    const said = `"Kettle Choir" could not be fetched. There is a folder of that name already, ${CHOIR}. Use what is in it, or give this library another name.`
    const known = await textOf(call(WHOLE, bringing(said, { library: libraryOf(DISK) })), true)
    expect(known).toContain(said)
    expect(known).toContain(`It is in the library. sound_folders with {"in":"${CHOIR}"} tells`)
    expect(known).not.toContain('Nothing was added')
    const others = ['/home/me/Live Mix', `${CHOIR} 2`]
    const other = libraryOf(Object.fromEntries(others.map((path) => [path, []])))
    const unknown = await textOf(call(WHOLE, bringing(said, { library: other })), true)
    expect(unknown).toContain('add_sounds takes a folder that is on this computer')
  })

  it('is asked for again as what it is, where it is an archive or is none', async () => {
    const said =
      'What came from files.example is an archive. One with a library in it can be fetched as a library, and gets a folder of its own.'
    expect(await textOf(call(ONE, bringing(said)), true)).toContain(
      'Send the same again with "library": true',
    )
    const none =
      '"Kettle Choir" could not be fetched. This file is no archive of a kind that is read here.'
    expect(await textOf(call(WHOLE, bringing(none)), true)).toContain(
      'If it is one sound, send the same again without "library".',
    )
  })

  it('but came, and only the library did not take, is not fetched again', async () => {
    const full = 'The index cannot be written: the disk is full.'
    const library = { ...libraryOf(DISK, []), add: () => Promise.reject(new Error(full)) }
    const one = await textOf(call(ONE, bringing(rain(), { library })), true)
    expect(one).toContain(`It was fetched and lies at "${RAIN}", but it is not in the library.`)
    expect(one).toContain(full)
    expect(one).toContain(`Do not fetch it again: add_sounds with {"folder":"${SOUNDS}"}`)
    expect(await textOf(call(WHOLE, bringing(choir(), { library })), true)).toContain(
      `It was fetched and lies at "${CHOIR}"`,
    )
  })
})

describe('a link', () => {
  // `call` looks for its keys in all that is said.
  const told = (said: string, order: JsonObject = ONE): Promise<string> =>
    textOf(call(order, bringing(said)), true)

  it('is called "the link" where what went wrong has it in it, with all else that was said', async () => {
    expect(await told(`connect ETIMEDOUT while asking "${LINK}"`)).toContain(
      'connect ETIMEDOUT while asking "the link"',
    )
    const on = 'It was sent on to https://cdn.example/zz81kk?token=q9w8e7, which answered 500.'
    expect(await told(on)).toContain('It was sent on to the link, which answered 500.')
  })

  it('is told of in no part either, and nobody is left to wonder what went wrong', async () => {
    const parts = [
      'GET /9f3c7a/umbrella-rain.wav?format=wav was refused',
      'The signature b71d04%2Be2 has expired.',
      'The signature b71d04+e2 has expired.',
      'Nothing at 55120.',
    ]
    for (const said of parts) {
      const text = await told(said)
      expect(text).toContain('a part of the link in it')
      expect(text).toContain('Nothing was added')
    }
    // What is asked with it can be a word, and so can a password. Both are told of in no part all the same.
    const words = [
      ['https://files.example/rain.wav?key=harbour', 'What was asked, key=harbour, is not so.'],
      ['https://me:harbour@files.example/rain.wav', 'Nobody is let in as me:harbour there.'],
    ]
    for (const [link, said] of words) {
      expect(await told(said, { ...ONE, link })).not.toContain('harbour')
    }
    // A word in it that anybody would use is no key.
    const plain = 'What came is no sound file. WAV and FLAC files can be read, in any format.'
    expect(await told(plain)).toContain(plain)
  })

  it('does not hide where its makers publish it', async () => {
    const said = (page: string): string =>
      `"Kettle Choir" could not be fetched. The server hung up. Its makers publish it at ${page}.`
    const page = 'https://makers.example/kettle-choir'
    expect(await told(said(page), { ...WHOLE, page })).toContain(said(page))
    // The way to the file can go on from there, through a name that looks like a key.
    const odd = 'https://makers.example/Kettle_Choir_v12x'
    const order = { ...WHOLE, link: `${odd}/all.zip`, page: odd }
    expect(await told(said(odd), order)).toContain(said(odd))
  })

  it('is in nothing that is said while it goes on, or of what was left out', async () => {
    const left = [`"a.txt" was left out: ${LINK}.`, '"b71d04%2Be2" was left out: it is a pipe.']
    const fetching: FetchSounds = (_, { onProgress } = {}) => {
      onProgress?.(0.1, `asking ${LINK}`)
      onProgress?.(0.2, 'asking for 9f3c7a')
      return Promise.resolve(choir({ left }))
    }
    const { heard, text } = await call(WHOLE, bringing(choir(), { fetchSounds: fetching }))
    expect(heard[1][1]).toBe('asking the link')
    expect(heard[2][1]).toBe('it is being fetched')
    expect(text).toContain('Left out of the archive, 2 in all:\n- "a.txt" was left out: the link.')
  })

  it('is refused where it would be told: in the name, on the page and in what is to be said', async () => {
    const host = bringing(rain())
    const wrong = [
      ['name', LINK],
      ['name', 'Rain b71d04%2Be2'],
      ['page', LINK],
      ['credit', `Umbrella Rain, from ${LINK}`],
    ]
    for (const [field, value] of wrong) {
      const text = await textOf(call({ ...ONE, [field]: value }, host), true)
      expect(text).toContain(`"${field}" has the link in it`)
    }
    // The way to a file can be that to its page, and then everybody knows it.
    const page = 'https://files.example/umbrella-rain.wav'
    await textOf(call({ ...ONE, page, name: 'umbrella-rain.wav' }, host))
  })
})

it('goes by its tempo and its key too, where the link has them in the name of its file', async () => {
  const host = bringing(rain())
  for (const name of ['Felt chords 84bpm Dm', 'Night Bus 140 BPM F#m', 'Night Bus 140BPM F#m']) {
    const file = encodeURIComponent(`attachment; filename="${name}.wav"`)
    const link = `https://files.example/rain.wav?response-content-disposition=${file}&signature=b71d04%2Be2`
    expect(await textOf(call({ link, name }, host))).toContain('It was fetched')
    expect(await textOf(call({ link, name: `${name} b71d04+e2` }, host), true)).toContain(
      '"name" has the link in it',
    )
  }
})

it('needs a name, and says what one looks like', async () => {
  const text = await textOf(call({ link: LINK, name: ' ' }, bringing(rain())), true)
  expect(text).toContain('"name" is empty')
})

it('tells a model when to ask the person first, who is asked for it, and that all of it stays on this computer', () => {
  expect(fetchSounds.description).toMatch(/Ask the person first/)
  for (const why of [/costs/, /large/, /may be used/]) expect(fetchSounds.description).toMatch(why)
  expect(fetchSounds.description).toContain(
    'This computer asks the host of the link and whichever it is sent on to, and the link is kept nowhere.',
  )
  expect(fetchSounds.description).toMatch(/stays on this computer/)
  expect(fetchSounds.reach).toBe('reach')
})
