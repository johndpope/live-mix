// Instruments whose sounds lie in another folder than they do themselves, as a
// rack that plays the samples of a pack: they lack them until that folder is
// named too, and then they play. What becomes of them when the other folder
// changes, goes away, or is forgotten. And that nothing outside of the folders
// that were named is so much as asked about, whatever a file says.

import {
  mkdir,
  mkdtemp,
  readFile,
  realpath,
  rename,
  rm,
  symlink,
  truncate,
  utimes,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { inline, type Workers } from '../../headless/jobs'
import { joinBytes } from '../../library/__tests__/fixtures/byte-writer'
import { exsFile, type ExsSample } from '../../library/__tests__/fixtures/exs-writer'
import { hertz, RATE, tone } from '../../library/__tests__/fixtures/made-audio'
import { soundId } from '../../library/entry'
import { HEARING_VERSION } from '../../library/hear/index'
import { type LibraryInstrument, type LibrarySound } from '../../library/types'
import { DiskLibrary } from '../library/disk-library'
import { type PassedFiles } from '../library/scan-report'
import {
  EVERY,
  idsOf,
  kitFile,
  kitSound,
  NOTES,
  notesOf,
  oneAfterAnother,
  wavHead,
  wavOf,
  workersThat,
} from './library-kit'

// Much else can be going on at the machine. A wait ends as soon as what it is for has come.
vi.setConfig({ testTimeout: 30_000 })
const until = (holds: () => unknown) => vi.waitFor(holds, { timeout: 20_000, interval: 5 })

/** Every path that the disk was asked about, and those that were opened. */
const disk = vi.hoisted((): { readonly asked: string[]; readonly opened: string[] } => ({
  asked: [],
  opened: [],
}))

vi.mock('node:fs/promises', async (original) => {
  const real = await original<Record<string, unknown>>()
  const watched = Object.entries(real).map(([name, value]) => {
    if (typeof value !== 'function') return [name, value] as const
    const call = value as (...given: unknown[]) => unknown
    return [
      name,
      (path: unknown, ...more: unknown[]) => {
        disk.asked.push(String(path))
        if (['open', 'readFile', 'copyFile'].includes(name)) disk.opened.push(String(path))
        return call(path, ...more)
      },
    ] as const
  })
  return Object.fromEntries(watched)
})

let base: string
let home: string
/** The folder of the instruments, and the one of their sounds. */
let mine: string
let pack: string
const libraries: DiskLibrary[] = []

beforeEach(async () => {
  base = await realpath(await mkdtemp(join(tmpdir(), 'live-mix-packs-')))
  home = join(base, 'home')
  mine = join(base, 'Mine')
  pack = join(base, 'Small Pianos')
  await mkdir(mine)
  await mkdir(pack)
})

afterEach(async () => {
  await Promise.all(libraries.splice(0).map((library) => library.close()))
  await rm(base, { recursive: true })
})

async function opening(workers: Workers = inline): Promise<DiskLibrary> {
  const library = await DiskLibrary.open({ home, workers, ffmpeg: null })
  libraries.push(library)
  return library
}

async function put(path: string, content: Uint8Array | string): Promise<void> {
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, content)
}

/** What is opened of a person's files, each of them once, from the folder that holds them all. */
async function openedBy(work: () => Promise<unknown>): Promise<string[]> {
  disk.opened.length = 0
  await work()
  const theirs = disk.opened.filter((path) => path.startsWith(base) && !path.startsWith(home))
  return [...new Set(theirs.map((path) => path.slice(base.length + 1)))].sort()
}

const instrumentsOf = async (library: DiskLibrary): Promise<LibraryInstrument[]> =>
  (await library.search({ type: 'instrument' })).hits.map(({ entry }) => entry as LibraryInstrument)

const soundsOf = (instrument: LibraryInstrument | undefined) =>
  instrument?.zones.map(({ sound }) => sound)

/** Holds that the one instrument there is plays these notes, each with its own samples. */
async function expectToPlay(library: DiskLibrary, notes: readonly number[] = NOTES): Promise<void> {
  const [piano, ...others] = await instrumentsOf(library)
  expect(others).toEqual([])
  expect(soundsOf(piano)).toEqual(idsOf(notes))
  expect(await library.missing(piano.id)).toBeNull()
  const last = notes.length - 1
  expect(await library.audio(idsOf(notes)[last])).toMatchObject({
    channels: [notesOf(notes)[last]],
  })
}

const LACKS = 'None of the 6 sounds it names was found. They lie in one file: "all.caf".'

/** Has what is kept say that all sounds were heard by an older ear. */
async function ageEars(): Promise<void> {
  const index = join(home, 'library/index.json')
  const kept = JSON.parse(await readFile(index, 'utf8')) as { sounds: { heard: object }[] }
  for (const { heard } of kept.sounds) Object.assign(heard, { version: HEARING_VERSION - 1 })
  await writeFile(index, JSON.stringify(kept))
}

describe('an instrument whose sounds lie in another folder', () => {
  beforeEach(async () => {
    await put(join(pack, 'Samples/all.caf'), kitSound())
    await put(join(mine, 'Piano.exs'), kitFile(join(pack, 'Samples/all.caf')))
  })

  it('lacks them, and plays once that folder is named, with nothing else done', async () => {
    const library = await opening()
    const lacking = await library.add(mine)
    expect(lacking).toMatchObject({ instruments: 0, sounds: 0 })
    expect(lacking.passed).toMatchObject([
      { why: 'unreadable', examples: [{ path: 'Piano.exs', said: LACKS }] },
    ])
    expect(await library.add(pack)).toMatchObject({ instruments: 0, sounds: 1, passed: [] })
    for (const each of [library, await opening()]) {
      await expectToPlay(each)
      expect(each.folders()).toMatchObject([
        { path: mine, instruments: 1, sounds: 0 },
        { path: pack, instruments: 0, sounds: 1 },
      ])
    }
  })

  it('plays then too where its file there is too long to be a sound itself', async () => {
    const all = Int16Array.from(oneAfterAnother(), (sample) => sample * 2 ** 15)
    const [frames, file] = [RATE * 601, join(pack, 'Grand.wav')]
    await put(file, joinBytes(wavHead(2 * frames, RATE, 1, 2), new Uint8Array(all.buffer)))
    await truncate(file, 44 + 2 * frames)
    await put(join(mine, 'Piano.exs'), kitFile(file, undefined, frames))
    const library = await opening()
    expect(await library.add(mine)).toMatchObject({ instruments: 0 })
    expect((await library.add(pack)).passed).toMatchObject([{ why: 'long', count: 1 }])
    await expectToPlay(library)
  })

  it('plays from there too where what lies at that path in its own folder is no sound', async () => {
    await put(join(mine, 'Samples/all.caf'), 'cut off')
    const library = await opening()
    await library.add(pack)
    expect((await library.add(mine)).passed).toMatchObject([
      { why: 'unreadable', examples: [{ path: 'Samples/all.caf' }] },
    ])
    await expectToPlay(library)
  })

  it('is not read again while all of it is as it was, whichever folder is looked through', async () => {
    const library = await opening()
    await library.add(mine)
    await library.add(pack)
    for (const each of [library, await opening()]) {
      expect(await openedBy(() => each.add(mine))).toEqual([])
      expect(await openedBy(() => each.add(pack))).toEqual([])
      expect(await each.add(mine)).toMatchObject({ instruments: 1, known: 1, read: 0, passed: [] })
      await expectToPlay(each)
    }
  })

  it('is not read again for a folder that has nothing for it', async () => {
    const library = await opening()
    await library.add(mine)
    const other = join(base, 'Other')
    await put(join(other, 'Kick.wav'), wavOf(tone(0.1, 60)))
    // It has the name of the one that is lacked, and is another: half as long.
    await put(join(other, 'all.caf'), kitSound(NOTES.slice(0, 3)))
    expect(await openedBy(() => library.add(other))).toEqual(['Other/Kick.wav', 'Other/all.caf'])
    expect(await openedBy(() => library.add(mine))).toEqual([])
    expect(await instrumentsOf(library)).toEqual([])
  })

  it('does not have a file opened again that is too long for a sound, where it plays all of it', async () => {
    const [rate, frames] = [8000, 8000 * 601]
    await put(join(pack, 'Drone.wav'), wavHead(frames, rate, 1, 1))
    await truncate(join(pack, 'Drone.wav'), 44 + frames)
    const its = { folder: pack, file: 'Drone.wav', frames, rate }
    await put(
      join(mine, 'Drone.exs'),
      exsFile({ samples: [its], zones: [{ frames: [0, frames] }] }),
    )
    const library = await opening()
    await library.add(pack)
    const opened = await openedBy(() => library.add(mine))
    expect(opened).toContain('Mine/Drone.exs')
    expect(opened).not.toContain('Small Pianos/Drone.wav')
  })

  it('is read again when its file there has changed, was moved, or has gone', async () => {
    const library = await opening()
    await library.add(pack)
    await library.add(mine)
    await expectToPlay(library)
    const higher = NOTES.map((note) => note + 2)
    await put(join(pack, 'Samples/all.caf'), kitSound(higher))
    await library.add(pack)
    await expectToPlay(library, higher)
    expect(await openedBy(() => library.add(mine))).toEqual([])

    // Its path leads nowhere now, and its name and its length are those that were written down.
    await rename(join(pack, 'Samples'), join(pack, 'Tidied up'))
    await library.add(pack)
    await expectToPlay(library, higher)
    expect(await openedBy(() => library.add(mine))).toEqual([])

    await rename(join(pack, 'Tidied up/all.caf'), join(base, 'all.caf'))
    expect((await library.add(pack)).passed).toEqual([])
    expect(await instrumentsOf(library)).toEqual([])
    // It is said where the instrument is. There is nothing new to read.
    let passed: readonly PassedFiles[] = []
    const opened = await openedBy(async () => {
      passed = (await library.add(mine)).passed
    })
    expect(opened).toEqual([])
    expect(passed).toMatchObject([{ why: 'unreadable', examples: [{ said: LACKS }] }])

    await rename(join(base, 'all.caf'), join(pack, 'all.caf'))
    await library.add(pack)
    await expectToPlay(library, higher)
  })

  it('is as it was while that folder is not there', async () => {
    const library = await opening()
    await library.add(mine)
    await library.add(pack)
    const [{ id }] = await instrumentsOf(library)
    await rename(pack, join(base, 'Unplugged'))
    for (const each of [library, await opening()]) {
      expect(await openedBy(() => each.add(mine))).toEqual([])
      expect((await instrumentsOf(each)).map((its) => its.id)).toEqual([id])
      expect((await each.missing(id))?.said).toContain(
        `the folder "${pack}" is not there, and its file is "Samples/all.caf" in it.`,
      )
    }
    await rename(join(base, 'Unplugged'), pack)
    await expectToPlay(library)
  })

  it('is the same where that folder is at another path now', async () => {
    const library = await opening()
    await library.add(mine)
    await library.add(pack)
    const moved = join(base, 'Moved')
    await rename(pack, moved)
    expect(await openedBy(() => library.add(moved))).toEqual([])
    expect(await openedBy(() => library.add(mine))).toEqual([])
    await expectToPlay(library)
  })

  // Beside how exactly it keeps them is such a time, in ms past a second that all of them know.
  it.each([
    [2000, 2000],
    [1000, 1000],
    [10, 250],
    [1, 125],
  ])(
    'is the same where that folder is on a disk now that keeps times to %i ms',
    async (exactMs, pastMs) => {
      const nowMs = 1_700_000_000_000 + pastMs
      const set = (folder: string, ms: number) =>
        utimes(join(folder, 'Samples/all.caf'), ms / 1000, ms / 1000)
      await set(pack, nowMs + exactMs - 0.4)
      const library = await opening()
      await library.add(mine)
      await library.add(pack)
      const moved = join(base, 'Moved')
      await rename(pack, moved)
      await set(moved, nowMs)
      await library.add(moved)
      expect(library.folders()).toMatchObject([{ path: mine }, { path: moved }])
      await expectToPlay(library)
    },
  )

  it('plays from a copy of that folder, made anew, when the folder itself is gone', async () => {
    const library = await opening()
    await library.add(mine)
    await library.add(pack)
    const copy = join(base, 'Copy')
    await put(join(copy, 'Samples/all.caf'), kitSound())
    await utimes(join(copy, 'Samples/all.caf'), 1_700_000_000, 1_700_000_000)
    await rm(pack, { recursive: true })
    await library.add(copy)
    for (const each of [library, await opening()]) await expectToPlay(each)
    expect(await openedBy(() => library.add(mine))).toEqual([])
    expect(await openedBy(() => library.add(copy))).toEqual([])
  })

  it('lacks them again when that folder was forgotten, and says what to do', async () => {
    const library = await opening()
    await library.add(mine)
    await library.add(pack)
    const [{ id }] = await instrumentsOf(library)
    await library.forget(pack)
    expect((await library.missing(id))?.said).toBe(
      'The instrument "Piano" lacks a recording, which the library does not have any more. Look through its folder again.',
    )
    expect((await library.add(mine)).passed).toMatchObject([
      { why: 'unreadable', examples: [{ path: 'Piano.exs', said: LACKS }] },
    ])
    expect(await instrumentsOf(library)).toEqual([])
    await library.add(pack)
    await expectToPlay(library)
  })

  it('has them again when that folder is named anew, once its own was looked through', async () => {
    for (const [first, second] of [
      [mine, pack],
      [pack, mine],
    ]) {
      const library = await opening()
      await library.add(first)
      await library.add(second)
      await library.forget(pack)
      await library.add(pack)
      await library.add(mine)
      await expectToPlay(library)
      expect(await openedBy(() => library.add(mine))).toEqual([])
      await library.forget(mine)
      await library.forget(pack)
    }
  })

  it('has its sounds heard anew by a later ear when that folder is looked through', async () => {
    const before = await opening()
    await before.add(mine)
    await before.add(pack)
    const [{ id: its }] = await instrumentsOf(before)
    await ageEars()
    const library = await opening()
    // A folder that has none of them is not where that is done.
    const other = join(base, 'Other')
    await put(join(other, 'Kick.wav'), wavOf(tone(0.1, 60)))
    expect(await openedBy(() => library.add(other))).toEqual(['Other/Kick.wav'])
    // Read while they are not there it would have none of them.
    await rename(pack, join(base, 'Unplugged'))
    expect(await openedBy(() => library.add(mine))).toEqual([])
    expect((await instrumentsOf(library)).map(({ id }) => id)).toEqual([its])
    await rename(join(base, 'Unplugged'), pack)
    await library.add(pack)
    for (const id of idsOf()) {
      expect((library.get(id) as LibrarySound).heard.version).toBe(HEARING_VERSION)
    }
    expect(await openedBy(() => library.add(mine))).toEqual([])
    expect(await openedBy(() => library.add(pack))).toEqual([])
  })

  it('waits for a folder that was not looked through to its end', async () => {
    // There could be another of that name in the rest of it, and then nobody could tell which is meant.
    await put(join(pack, 'Samples/zither.wav'), wavOf(tone(0.1, hertz(80))))
    const stop = new AbortController()
    const library = await opening(
      workersThat(async (input, job) => {
        const isOurs = 'bytes' in input && input.bytes.length === kitSound().length
        if (!isOurs && !stop.signal.aborted) {
          await until(() => expect(stop.signal.aborted).toBe(true))
          // A thread ends what is called off.
          stop.signal.throwIfAborted()
        }
        const heard = await job()
        if (isOurs) stop.abort(new Error('That is enough.'))
        return heard
      }),
    )
    await library.add(mine)
    await expect(library.add(pack, { signal: stop.signal })).rejects.toThrow('That is enough.')
    expect((await library.search({ type: 'sound' })).hits.map(({ entry }) => entry.name)).toEqual([
      'all',
    ])
    expect(await instrumentsOf(library)).toEqual([])
    expect((await library.add(mine)).instruments).toBe(0)
    await library.add(pack)
    await expectToPlay(library)
  })
})

describe('an instrument that has some of its sounds', () => {
  const LOW = tone(0.2, hertz(48))
  const HIGH = tone(0.2, hertz(72))
  const ids = [LOW, HIGH].map((each) => soundId([each], RATE))
  const sample = (folder: string, file: string): ExsSample => {
    return { folder, file, frames: LOW.length, rate: RATE }
  }

  /** It names one in each of two folders. */
  async function putKeys(low: string, high: string): Promise<void> {
    await put(join(low, 'low.wav'), wavOf(LOW))
    await put(join(high, 'high.wav'), wavOf(HIGH))
    await put(
      join(mine, 'Keys.exs'),
      exsFile({
        samples: [sample(low, 'low.wav'), sample(high, 'high.wav')],
        zones: [
          { sample: 0, root: 48, keys: [0, 59], frames: [0, LOW.length] },
          { sample: 1, root: 72, keys: [60, 127], frames: [0, LOW.length] },
        ],
      }),
    )
  }

  it('is left out of a search while those that it lacks may be read, and then has them', async () => {
    await putKeys(mine, pack)
    let isHeld = false
    let letGo = (): void => undefined
    const held = new Promise<void>((go) => {
      letGo = go
    })
    const library = await opening(
      workersThat(async (_, job) => {
        isHeld = true
        if (library.folders().length > 1) await held
        return job()
      }),
    )
    await library.add(mine)
    const [half] = await instrumentsOf(library)
    expect(soundsOf(half)).toEqual([ids[0]])
    expect(half.notes).toEqual(['1 of its 2 sounds was not found: "high.wav".'])

    isHeld = false
    const scan = library.add(pack)
    await until(() => expect(isHeld).toBe(true))
    // What it is now is not what it will be, and whoever keeps its id would have kept the wrong one.
    expect(await library.search({ type: 'instrument' })).toMatchObject({
      hits: [],
      scan: { folder: pack, doing: 'reading' },
    })
    letGo()
    await scan
    const [whole] = await instrumentsOf(library)
    expect(soundsOf(whole)).toEqual(ids)
    expect(whole.notes).toEqual([])
  })

  it('keeps those on a disk that is not there when others turn up, and has all when it is back', async () => {
    const other = join(base, 'Other')
    await putKeys(pack, other)
    const library = await opening()
    await library.add(pack)
    await library.add(mine)
    const [{ id }] = await instrumentsOf(library)
    await rename(pack, join(base, 'Unplugged'))
    for (const folder of [other, mine]) {
      await library.add(folder)
      expect((await instrumentsOf(library)).map((its) => its.id)).toEqual([id])
      expect((await library.missing(id))?.said).toContain(`the folder "${pack}" is not there`)
    }
    await rename(join(base, 'Unplugged'), pack)
    expect(await library.missing(id)).toBeNull()
    await library.add(mine)
    const [whole] = await instrumentsOf(library)
    expect(soundsOf(whole)).toEqual(ids)
    expect(await library.missing(whole.id)).toBeNull()
  })

  it('keeps them also when a later ear hears the others', async () => {
    const other = join(base, 'Other')
    await putKeys(pack, other)
    const before = await opening()
    for (const folder of [pack, other, mine]) await before.add(folder)
    await ageEars()
    const library = await opening()
    await rename(pack, join(base, 'Unplugged'))
    await library.add(other)
    expect((await instrumentsOf(library)).map(soundsOf)).toEqual([ids])
    await rename(join(base, 'Unplugged'), pack)
    for (const folder of [pack, mine]) await library.add(folder)
    expect((await instrumentsOf(library)).map(soundsOf)).toEqual([ids])
  })

  it('follows the copy that it plays from once the folder it had that from is forgotten', async () => {
    const copy = join(base, 'Copy')
    await putKeys(mine, pack)
    await put(join(copy, 'high.wav'), wavOf(HIGH))
    const library = await opening()
    for (const folder of [pack, copy, mine]) await library.add(folder)
    await library.forget(pack)
    await library.add(mine)
    const later = tone(0.2, hertz(76))
    await put(join(copy, 'high.wav'), wavOf(later))
    await library.add(copy)
    const [keys] = await instrumentsOf(library)
    expect(soundsOf(keys)).toEqual([ids[0], soundId([later], RATE)])
    expect(await library.missing(keys.id)).toBeNull()
  })
})

describe('a sound that was moved', () => {
  it('is found by its name and its length in the folder of its instrument', async () => {
    await put(join(mine, 'Old/all.caf'), kitSound(NOTES.slice(0, 3)))
    await put(join(mine, 'Piano.exs'), kitFile('/Users/somebody/Another computer/all.caf'))
    const library = await opening()
    expect(await library.add(mine)).toMatchObject({ sounds: 1, instruments: 0 })
    await put(join(mine, 'Sounds/all.caf'), kitSound())
    expect(await library.add(mine)).toMatchObject({ sounds: 2, instruments: 1, passed: [] })
    await expectToPlay(library)
  })

  it('is found by its whole path however its name ends', async () => {
    await put(join(pack, 'Samples/all.data'), kitSound())
    await put(join(mine, 'Piano.exs'), kitFile(join(pack, 'Samples/all.data')))
    const library = await opening()
    await library.add(mine)
    await library.add(pack)
    await expectToPlay(library)
    for (const folder of [mine, pack]) {
      expect(await openedBy(() => library.add(folder))).toEqual([])
      await expectToPlay(library)
    }
  })

  it('is not taken for another of its name and its length', async () => {
    const wrong = NOTES.map((note) => note + 2)
    await put(join(mine, 'One/all.caf'), kitSound())
    await put(join(mine, 'Two/all.caf'), kitSound(wrong))
    await put(join(mine, 'Piano.exs'), kitFile('/Users/somebody/Another computer/all.caf'))
    const library = await opening()
    expect(await library.add(mine)).toMatchObject({
      instruments: 0,
      passed: [{ why: 'unreadable', examples: [{ path: 'Piano.exs', said: LACKS }] }],
    })
    // Once there is one of them, there is nothing to be mistaken about.
    await rm(join(mine, 'Two'), { recursive: true })
    await library.add(mine)
    await expectToPlay(library)
  })

  it('is the one whose path is most like what was written, in whatever order they are named', async () => {
    const other = join(base, 'Other')
    await put(join(pack, 'Samples/all.caf'), kitSound())
    await put(join(other, 'Samples/all.caf'), kitSound(NOTES.map((note) => note + 2)))
    await put(join(mine, 'Piano.exs'), kitFile('/Users/somebody/Small Pianos/Samples/all.caf'))
    for (const order of [
      [mine, other, pack],
      [other, mine, pack],
      [mine, pack, other],
      [other, pack, mine],
    ]) {
      const library = await opening()
      for (const folder of order) await library.add(folder)
      await expectToPlay(library)
      for (const folder of order) {
        expect(await openedBy(() => library.add(folder))).toEqual([])
      }
      await expectToPlay(library)
      for (const folder of order) await library.forget(folder)
    }
  })

  it('is that one also where the folder of its instrument was away when that one was named', async () => {
    const other = join(base, 'Other')
    const wrong = NOTES.map((note) => note + 2)
    await put(join(pack, 'Samples/all.caf'), kitSound())
    await put(join(other, 'Samples/all.caf'), kitSound(wrong))
    await put(join(mine, 'Piano.exs'), kitFile('/Users/somebody/Small Pianos/Samples/all.caf'))
    for (const again of [mine, pack]) {
      const library = await opening()
      await library.add(other)
      await library.add(mine)
      await expectToPlay(library, wrong)
      await rename(mine, join(base, 'Unplugged'))
      await library.add(pack)
      await rename(join(base, 'Unplugged'), mine)
      await library.add(again)
      await expectToPlay(library)
      for (const folder of [mine, other, pack]) await library.forget(folder)
    }
  })

  it('is that one at once where it turns up in the folder of its instrument', async () => {
    const wrong = NOTES.map((note) => note + 2)
    await put(join(mine, 'Other/Samples/all.caf'), kitSound(wrong))
    await put(join(mine, 'Piano.exs'), kitFile('/Users/somebody/Small Pianos/Samples/all.caf'))
    const library = await opening()
    await library.add(mine)
    await expectToPlay(library, wrong)
    await put(join(mine, 'Small Pianos/Samples/all.caf'), kitSound())
    await library.add(mine)
    await expectToPlay(library)
  })

  it('is not found any more once there is another in a folder that is named later', async () => {
    const other = join(base, 'Other')
    await put(join(pack, 'all.caf'), kitSound())
    await put(join(other, 'all.caf'), kitSound(NOTES.map((note) => note + 2)))
    await put(join(mine, 'Piano.exs'), kitFile('/Users/somebody/Another computer/all.caf'))
    const library = await opening()
    await library.add(mine)
    await library.add(pack)
    await expectToPlay(library)
    await library.add(other)
    expect(await instrumentsOf(library)).toEqual([])
    expect((await library.add(mine)).passed).toMatchObject([
      { why: 'unreadable', examples: [{ path: 'Piano.exs', said: LACKS }] },
    ])
    await library.forget(other)
    await library.add(mine)
    await expectToPlay(library)
  })

  it('is not the one that was saved over it since', async () => {
    await put(join(pack, 'all.caf'), kitSound())
    const library = await opening()
    await library.add(pack)
    // It has the name still, and is half as long. Nobody has looked through its folder since.
    await put(join(pack, 'all.caf'), kitSound(NOTES.slice(0, 3)))
    await put(join(mine, 'Piano.exs'), kitFile('/Users/somebody/Another computer/all.caf'))
    for (const folder of [mine, pack, mine]) await library.add(folder)
    expect(await instrumentsOf(library)).toEqual([])
    expect((await library.add(mine)).passed).toMatchObject([
      { why: 'unreadable', examples: [{ path: 'Piano.exs', said: LACKS }] },
    ])
    await put(join(pack, 'all.caf'), kitSound())
    await library.add(pack)
    await expectToPlay(library)
  })

  it('is found by its whole path also where it is hidden, and stays', async () => {
    await put(join(pack, '.Data/all.caf'), kitSound())
    await put(join(mine, 'Piano.exs'), kitFile(join(pack, '.Data/all.caf')))
    const library = await opening()
    await library.add(mine)
    const named = await library.add(pack)
    expect(named.passed).toMatchObject([{ why: 'hidden', count: 1 }])
    await expectToPlay(library)
    for (const folder of [pack, mine, pack]) {
      expect(await openedBy(() => library.add(folder))).toEqual([])
      await expectToPlay(library)
    }
  })

  it('is not said to have gone where it is hidden and an instrument of another folder has it', async () => {
    const one = tone(0.2, hertz(48))
    await put(join(pack, '.Data/low.wav'), wavOf(one))
    await put(
      join(mine, 'Low.exs'),
      exsFile({
        samples: [{ folder: join(pack, '.Data'), file: 'low.wav', frames: one.length, rate: RATE }],
        zones: [{ root: 48, keys: [0, 127], frames: [0, one.length] }],
      }),
    )
    const library = await opening()
    await library.add(mine)
    const ofPack = async () => {
      const { sounds, away } = await library.add(pack)
      return { sounds, away }
    }
    expect(await ofPack()).toEqual({ sounds: 1, away: 0 })
    // It is there the next time as well, when nothing is read.
    expect(await ofPack()).toEqual({ sounds: 1, away: 0 })
    await rm(join(pack, '.Data'), { recursive: true })
    expect(await ofPack()).toEqual({ sounds: 0, away: 1 })
  })
})

describe('when a folder is forgotten while another one is looked through', () => {
  /** A library that has something done before it hears a note, when so many were heard. */
  async function having(heard: number, work: (library: DiskLibrary) => Promise<void>) {
    let count = 0
    const library = await opening(
      workersThat(async (input, job) => {
        if ('samples' in input && count++ === heard) await work(library)
        return job()
      }),
    )
    return library
  }

  beforeEach(async () => {
    await put(join(pack, 'all.caf'), kitSound())
    await put(join(mine, 'Piano.exs'), kitFile(join(pack, 'all.caf')))
  })

  it.each([0, 3])('nothing is left of it, also when %i notes were heard', async (heard) => {
    const library = await having(heard, (its) => its.forget(pack))
    await library.add(pack)
    expect((await library.add(mine)).passed).toMatchObject([
      { why: 'unreadable', examples: [{ path: 'Piano.exs', said: LACKS }] },
    ])
    expect(library.folders()).toMatchObject([{ path: mine, instruments: 0 }])
    for (const id of idsOf()) expect(library.get(id)).toBeUndefined()
  })

  it.each([0, 3])('its own instruments are gone too, when %i notes were heard', async (heard) => {
    const library = await having(heard, (its) => its.forget(mine))
    await library.add(mine)
    await library.add(pack)
    expect(library.folders()).toMatchObject([{ path: pack, instruments: 0, sounds: 1 }])
    expect(await instrumentsOf(library)).toEqual([])
  })
})

describe('an instrument that names what is in no folder of the library', () => {
  it('has nothing asked about there, in whatever way it names it', async () => {
    const other = join(base, 'Other')
    await put(join(other, 'secret.caf'), kitSound())
    await put(join(mine, 'Kick.wav'), wavOf(tone(0.1, 60)))
    await symlink(other, join(mine, 'Link'))
    const ways: Record<string, ExsSample> = {
      whole: { folder: other, file: 'secret.caf' },
      'climbs from a whole path': { folder: `${mine}/../Other`, file: 'secret.caf' },
      'climbs in the name': { folder: mine, file: '../Other/secret.caf' },
      'climbs in the name of Windows': { folder: mine, file: '..\\Other\\secret.caf' },
      'a whole path in the name': { folder: '', file: join(other, 'secret.caf') },
      'a path that is not whole': { folder: '../Other', file: 'secret.caf' },
      'nothing but a name': { folder: '', file: '../Other/secret.caf' },
      link: { folder: join(mine, 'Link'), file: 'secret.caf' },
      network: { folder: '//server/share', file: 'secret.caf' },
      'network of Windows': { folder: '\\\\server\\share', file: 'secret.caf' },
      'in the name of one': { folder: '', file: '\\\\server\\share\\secret.caf' },
      drive: { folder: 'C:\\Other', file: 'secret.caf' },
      disk: { folder: '/Volumes/Other', file: 'secret.caf' },
      home: { folder: '~/Other', file: 'secret.caf' },
      address: { folder: 'https://server/share', file: 'secret.caf' },
      'called as it is': { folder: `${other}/called as it is`, file: '../secret.caf' },
      device: { folder: '/dev', file: 'zero' },
    }
    for (const [name, sample] of Object.entries(ways)) {
      const samples = [{ ...sample, frames: NOTES.length * EVERY, rate: RATE }]
      await put(join(mine, `${name}.exs`), exsFile({ samples, zones: [{ frames: [0, 8820] }] }))
    }
    const library = await opening()
    for (const folder of [mine, pack, mine]) {
      disk.asked.length = 0
      const { instruments } = await library.add(folder)
      expect(instruments).toBe(0)
      const beyond = disk.asked.filter(
        (path) => ![mine, pack, home].some((each) => path === each || path.startsWith(`${each}/`)),
      )
      expect(beyond).toEqual([])
    }
    expect(library.get(idsOf()[0])).toBeUndefined()
    // It is there, and each that says so plainly has it once its folder is named.
    await library.add(other)
    const called = (await instrumentsOf(library)).flatMap(({ places }) =>
      places.map((its) => its.path),
    )
    expect(called).toContain('whole.exs')
  })
})
