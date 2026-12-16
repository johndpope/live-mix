// Instruments whose notes lie one after another in one file, in a library on
// disk: what each note is, when its file is read and how much of it, and what
// becomes of the notes when that file goes, comes back, or is written over.

import {
  mkdir,
  mkdtemp,
  open,
  readFile,
  realpath,
  rename,
  rm,
  utimes,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { inline, type Workers } from '../../headless/jobs'
import { exsFile, type ExsZone } from '../../library/__tests__/fixtures/exs-writer'
import { RATE } from '../../library/__tests__/fixtures/made-audio'
import { soundId } from '../../library/entry'
import { HEARING_VERSION } from '../../library/hear/index'
import { type LibraryInstrument, type LibrarySound } from '../../library/types'
import { DiskLibrary } from '../library/disk-library'
import {
  EVERY,
  idsOf,
  kitFile,
  kitSound,
  LONG,
  NOTES,
  notesOf,
  oneAfterAnother,
  stretchAt,
  wavHead,
  wavOf,
  workersThat,
} from './library-kit'

// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 30_000 })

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
        if (name === 'open') disk.opened.push(String(path))
        return call(path, ...more)
      },
    ] as const
  })
  return Object.fromEntries(watched)
})

let base: string
let home: string
let samples: string
const libraries: DiskLibrary[] = []

beforeEach(async () => {
  base = await realpath(await mkdtemp(join(tmpdir(), 'live-mix-notes-')))
  home = join(base, 'home')
  samples = join(base, 'Samples')
  await mkdir(samples)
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

const at = (path: string) => join(samples, path)

async function put(path: string, content: Uint8Array | string): Promise<void> {
  await mkdir(dirname(at(path)), { recursive: true })
  await writeFile(at(path), content)
}

/** The files of the folder that something opens, each as often as it does. */
async function openedBy(work: () => Promise<unknown>): Promise<string[]> {
  disk.opened.length = 0
  await work()
  const inside = disk.opened.filter((path) => path.startsWith(samples))
  return inside.map((path) => path.slice(samples.length + 1)).sort()
}

/** The one instrument that is found. */
async function found(library: DiskLibrary): Promise<LibraryInstrument> {
  const { hits } = await library.search({ type: 'instrument' })
  expect(hits).toHaveLength(1)
  return hits[0].entry as LibraryInstrument
}

const soundsOf = ({ zones }: LibraryInstrument) => zones.map(({ sound }) => sound)

/** Workers that are given all the notes of an instrument, and then hear the last of them first. */
function backwards(): Workers {
  const held: (() => void)[] = []
  return workersThat(async (input, job) => {
    if ('samples' in input) {
      await new Promise<void>((go) => {
        held.unshift(go)
        if (held.length === NOTES.length) for (const each of held) each()
      })
    }
    return job()
  }, NOTES.length)
}

describe('the notes of one file', () => {
  it('are sounds of their own, each with its pitch and exactly its frames', async () => {
    await put('Piano/all.caf', kitSound())
    await put('Piano/Piano.exs', kitFile(at('Piano/all.caf')))
    const library = await opening()
    // The file itself is as long as a sound can be, so it is one as well.
    expect(await library.add(samples)).toMatchObject({ sounds: 1, instruments: 1, passed: [] })
    const piano = await found(library)
    expect(soundsOf(piano)).toEqual(idsOf())
    for (const [i, note] of notesOf().entries()) {
      const sound = library.get(idsOf()[i]) as LibrarySound
      expect(sound).toMatchObject({
        name: `Note ${NOTES[i]}`,
        places: [{ path: 'Piano/all.caf', stretch: stretchAt(i) }],
      })
      expect(sound.heard.pitch?.value).toBeCloseTo(NOTES[i], 1)
      expect(await library.audio(sound.id)).toEqual({ channels: [note], sampleRate: RATE })
    }
    // Who looks for sounds is not given the notes of an instrument one by one.
    const { hits } = await library.search({ type: 'sound' })
    expect(hits.map(({ entry }) => entry.name)).toEqual(['all'])
  })

  it('are not read again while their file is as it was', async () => {
    await put('all.caf', kitSound())
    await put('Piano.exs', kitFile(at('all.caf')))
    const library = await opening()
    // The sound itself, the instrument, and a stretch of the sound for each note.
    expect(await openedBy(() => library.add(samples))).toEqual([
      'Piano.exs',
      ...Array.from({ length: 1 + NOTES.length }, () => 'all.caf'),
    ])
    expect(await openedBy(() => library.add(samples))).toEqual([])
    const again = await opening()
    expect(await openedBy(() => again.add(samples))).toEqual([])
    expect(soundsOf(await found(again))).toEqual(idsOf())
    expect(await again.missing((await found(again)).id)).toBeNull()
  })

  it('are read again when their instrument was changed, and only those that are new', async () => {
    await put('all.caf', kitSound())
    await put('Piano.exs', kitFile(at('all.caf')))
    const library = await opening()
    await library.add(samples)
    // The last one is held for half as long now, and the instrument is the same for the rest.
    const cut = { from: 5 * EVERY, to: 5 * EVERY + LONG / 2 }
    await put(
      'Piano.exs',
      kitFile(at('all.caf'), (i) => (i === 5 ? { frames: [cut.from, cut.to] } : {})),
    )
    expect(await openedBy(() => library.add(samples))).toEqual(['Piano.exs', 'all.caf'])
    const half = notesOf()[5].slice(0, LONG / 2)
    expect(soundsOf(await found(library))).toEqual([...idsOf().slice(0, 5), soundId([half], RATE)])
    expect(await library.audio(soundId([half], RATE))).toMatchObject({ channels: [half] })
  })

  it('have their file looked for once, however many of them there are', async () => {
    await put('all.caf', kitSound())
    await put('Piano.exs', kitFile(at('all.caf')))
    const library = await opening()
    await library.add(samples)
    /** How often the disk is asked for it when the instrument is another one, of notes that are known. */
    const askedWith = async (zones: (i: number) => Partial<ExsZone>): Promise<number> => {
      await put('Piano.exs', kitFile(at('all.caf'), zones))
      disk.asked.length = 0
      await library.add(samples)
      return disk.asked.filter((path) => path === at('all.caf')).length
    }
    const forOne = await askedWith(() => ({ frames: [0, LONG] }))
    expect(forOne).toBeGreaterThan(0)
    expect(await askedWith((i) => ({ volume: -i }))).toBe(forOne)
  })

  it('are heard anew by a later ear, once', async () => {
    await put('all.caf', kitSound())
    await put('Piano.exs', kitFile(at('all.caf')))
    await (await opening()).add(samples)
    const index = join(home, 'library/index.json')
    const kept = JSON.parse(await readFile(index, 'utf8')) as {
      sounds: { heard: { version: number; tonal: number } }[]
    }
    expect(kept.sounds).toHaveLength(1 + NOTES.length)
    for (const { heard } of kept.sounds) {
      Object.assign(heard, { version: HEARING_VERSION - 1, tonal: 0.123 })
    }
    await writeFile(index, JSON.stringify(kept))

    const library = await opening()
    const tonal = () =>
      idsOf().map((id) => (library.get(id) as LibrarySound | undefined)?.heard.tonal)
    expect(tonal()).toEqual(NOTES.map(() => 0.123))
    await library.add(samples)
    expect(tonal()).not.toContain(0.123)
    for (const id of idsOf()) {
      expect((library.get(id) as LibrarySound).heard.version).toBe(HEARING_VERSION)
    }
    expect(await openedBy(() => library.add(samples))).toEqual([])
  })

  it('are played where the file is too much to be a sound itself', async () => {
    // 700 MB of sixteen bits in one channel, which are two hours. It takes up no room on the disk.
    const size = 700 * 2 ** 20
    const file = await open(at('Grand.wav'), 'w')
    await file.write(wavHead(size, RATE, 1, 2), 0, 44, 0)
    const far = 300_000_000
    const bytes = new Uint8Array(
      Int16Array.from(oneAfterAnother(), (sample) => sample * 2 ** 15).buffer,
    )
    await file.write(bytes, 0, bytes.length, 44 + 2 * far)
    await file.truncate(44 + size)
    await file.close()
    await put(
      'Grand.exs',
      kitFile(
        at('Grand.wav'),
        (i) => ({ frames: [far + stretchAt(i).from, far + stretchAt(i).to] }),
        size / 2,
      ),
    )

    const library = await opening()
    const report = await library.add(samples)
    expect(report).toMatchObject({ sounds: 0, instruments: 1 })
    expect(report.passed.map(({ why, count }) => [why, count])).toEqual([['large', 1]])
    expect(soundsOf(await found(library))).toEqual(idsOf())
    expect(await library.audio(idsOf()[2])).toMatchObject({ channels: [notesOf()[2]] })
    // It is still said of the file, and nothing is read for it.
    expect(
      await openedBy(async () => {
        const again = await library.add(samples)
        expect(again.passed).toEqual(report.passed)
        expect(again).toMatchObject({ sounds: 0, instruments: 1, known: 1, read: 0 })
      }),
    ).toEqual([])
    // Once it was tidied up it is found by its name and its length, and its start says that once.
    await mkdir(at('Pianos'))
    await rename(at('Grand.wav'), at('Pianos/Grand.wav'))
    await library.add(samples)
    expect(soundsOf(await found(library))).toEqual(idsOf())
    expect(await openedBy(() => library.add(samples))).toEqual([])
  })

  it('are lacked where they lie behind the end of their file, and nothing else is said', async () => {
    await put('all.caf', kitSound())
    const end = NOTES.length * EVERY
    const behind: Partial<ExsZone> = { frames: [end + 100, end + 900] }
    await put(
      'Piano.exs',
      kitFile(at('all.caf'), (i) => (i === 5 ? behind : {}), 2 * end),
    )
    const library = await opening()
    expect(await library.add(samples)).toMatchObject({ instruments: 1, passed: [] })
    const piano = await found(library)
    expect(soundsOf(piano)).toEqual(idsOf().slice(0, 5))
    expect(piano.notes).toEqual(['1 of its 6 sounds was not found: "all.caf".'])
    expect(await openedBy(() => library.add(samples))).toEqual([])
    // The file can be read. That it has no such part is the instrument's to say.
    const kept = JSON.parse(await readFile(join(home, 'library/index.json'), 'utf8')) as object
    expect(kept).toMatchObject({ unreadable: [] })
  })

  it('are lacked as one file is, so that all else that is lacked is kept in mind', async () => {
    const far = { folder: `/Elsewhere/${'A long name/'.repeat(16)}`, rate: RATE }
    const zones = Array.from({ length: 600 }, (_, i): ExsZone => ({ frames: [10 * i, 10 * i + 9] }))
    await put(
      'Piano.exs',
      exsFile({
        samples: [
          { ...far, file: 'all.caf', frames: 6000 },
          { ...far, file: 'Middle C.wav', frames: LONG },
        ],
        zones: [...zones, { frames: [0, LONG], sample: 1 }],
      }),
    )
    const library = await opening()
    expect(await library.add(samples)).toMatchObject({ instruments: 0 })
    await put('Middle C.wav', wavOf(notesOf()[3]))
    expect(await library.add(samples)).toMatchObject({ instruments: 1 })
    expect(soundsOf(await found(library))).toEqual([idsOf()[3]])
  })

  it('are there when their file is, which is looked at once for all of them', async () => {
    await put('all.caf', kitSound())
    await put('Piano.exs', kitFile(at('all.caf')))
    const library = await opening()
    await library.add(samples)
    const { id } = await found(library)
    const askedFor = async (id: string): Promise<string[]> => {
      disk.asked.length = 0
      expect(await library.missing(id)).toBeNull()
      return [...disk.asked]
    }
    const forOne = await askedFor(idsOf()[0])
    expect(forOne).toContain(at('all.caf'))
    expect(await askedFor(id)).toEqual(forOne)
  })

  it('have the same names in every scan, whichever of them is read first', async () => {
    // The first and the third are one sound, and have a name each.
    const twice = [48, 52, 48, 60, 64, 67]
    await put('all.caf', kitSound(twice))
    await put('Piano.exs', kitFile(at('all.caf')))
    const names: (string | undefined)[] = []
    for (const workers of [inline, backwards()]) {
      await rm(home, { recursive: true, force: true })
      const library = await opening(workers)
      await library.add(samples)
      names.push(library.get(idsOf(twice)[0])?.name)
    }
    expect(['Note 48', 'Note 55']).toContain(names[0])
    expect(names[1]).toBe(names[0])
  })

  it('leave room for whoever wants another sound while very many of them are heard', async () => {
    await put('Middle C.wav', wavOf(notesOf()[3]))
    await (await opening()).add(samples)
    await put('all.caf', kitSound())
    const zones = Array.from({ length: 100 }, (_, i): ExsZone => {
      return { root: i, keys: [i, i], frames: [600 * i, 600 * i + 500] }
    })
    const its = { folder: samples, file: 'all.caf', frames: NOTES.length * EVERY, rate: RATE }
    await put('Piano.exs', exsFile({ samples: [its], zones }))

    let held = 0
    let letGo = () => {}
    const isPlayed = new Promise<void>((go) => {
      letGo = go
    })
    const library = await opening(
      workersThat(async (input, job) => {
        if ('samples' in input) {
          held += 1
          await isPlayed
        }
        return job()
      }),
    )
    const scan = library.add(samples)
    await vi.waitFor(() => expect(held).toBeGreaterThan(0), { timeout: 20_000, interval: 5 })
    expect(await library.audio(idsOf()[3])).toMatchObject({ channels: [notesOf()[3]] })
    letGo()
    expect(await scan).toMatchObject({ instruments: 1 })
  })

  it('count for the folder that has one of them as a file of its own, and for no other', async () => {
    await put('Kit/all.caf', kitSound())
    await put('Kit/Piano.exs', kitFile(at('Kit/all.caf')))
    const other = join(base, 'Other')
    await mkdir(other)
    await writeFile(join(other, 'Middle C.wav'), wavOf(notesOf()[3]))
    const library = await opening()
    await library.add(samples)
    await library.add(other)
    expect(library.folders()).toMatchObject([
      { path: samples, sounds: 1, instruments: 1 },
      { path: other, sounds: 1, instruments: 0 },
    ])
    expect(await library.search({ text: 'middle c', type: 'sound', limit: 1 })).toMatchObject({
      hits: [{ entry: { id: idsOf()[3] } }],
    })
  })

  it('ask for the same words as their file does', async () => {
    await put('Pianos/credit.txt', 'Wherever it is heard, say: Recorded by somebody.\n')
    await put('Pianos/all.caf', kitSound())
    await put('Pianos/Piano.exs', kitFile(at('Pianos/all.caf')))
    const library = await opening()
    await library.add(samples)
    expect(library.credit(idsOf()[4])).toBe('Recorded by somebody.')
    expect(library.credit((await found(library)).id)).toBe('Recorded by somebody.')
  })
})

describe('when the file of the notes', () => {
  beforeEach(async () => {
    await put('all.caf', kitSound())
    await put('Piano.exs', kitFile(at('all.caf')))
  })

  it('has gone, it is said of each, and all of it is there again when the file is', async () => {
    const library = await opening()
    await library.add(samples)
    const { id } = await found(library)
    await rename(at('all.caf'), join(base, 'away.caf'))
    const said = `its file was at "${at('all.caf')}" and is not there any more.`
    expect((await library.missing(idsOf()[1]))?.said).toContain(`"Note ${NOTES[1]}" cannot be`)
    expect((await library.missing(idsOf()[1]))?.said).toContain(said)
    expect((await library.missing(id))?.said).toContain(said)
    await expect(library.audio(idsOf()[1])).rejects.toThrow(said)

    const report = await library.add(samples)
    expect(report).toMatchObject({ sounds: 0, instruments: 0, away: 1 })
    expect(report.passed).toMatchObject([
      {
        why: 'unreadable',
        examples: [
          {
            path: 'Piano.exs',
            said: 'None of the 6 sounds it names was found. They lie in one file: "all.caf".',
          },
        ],
      },
    ])
    expect((await library.missing(idsOf()[1]))?.said).toContain(said)

    await rename(join(base, 'away.caf'), at('all.caf'))
    // What was heard of the notes still holds. Only the instrument has to be read.
    expect(await openedBy(() => library.add(samples))).toEqual(['Piano.exs'])
    expect((await found(library)).id).toBe(id)
    expect(await library.missing(id)).toBeNull()
    expect(await library.audio(idsOf()[1])).toMatchObject({ channels: [notesOf()[1]] })
  })

  it('was written over, the instrument is of what it holds now', async () => {
    const library = await opening()
    await library.add(samples)
    const { id } = await found(library)
    // Each is a tone higher, at the same places.
    const now = NOTES.map((note) => note + 2)
    await put('all.caf', kitSound(now))
    await utimes(at('all.caf'), 1_700_000_000, 1_700_000_000)
    const first = idsOf()[0]
    const says = `its file "${at('all.caf')}" was written over, and the part of it that this was is another sound now, with the id ${idsOf(now)[0]}.`
    expect((await library.missing(first))?.said).toContain(says)
    await expect(library.audio(first)).rejects.toThrow(says)
    expect((await library.missing(id))?.said).toContain(
      `${says} Look through the folder "${samples}" again.`,
    )

    await library.add(samples)
    const anew = await found(library)
    expect(soundsOf(anew)).toEqual(idsOf(now))
    expect(anew.id).not.toBe(id)
    expect(await library.missing(anew.id)).toBeNull()
    expect(await library.audio(idsOf(now)[5])).toMatchObject({ channels: [notesOf(now)[5]] })
    // Whoever kept the id of an old note is told what is so of it.
    expect((await library.missing(first))?.said).toContain(says)
    expect(await openedBy(() => library.add(samples))).toEqual([])
  })

  it('was cut short, that is said of it, and the instrument has none of them', async () => {
    const library = await opening()
    await library.add(samples)
    // Its header says as much as before: it was not copied to its end.
    const whole = await readFile(at('all.caf'))
    await writeFile(at('all.caf'), whole.subarray(0, whole.length - 2 * EVERY))
    const { passed, instruments } = await library.add(samples)
    expect(instruments).toBe(0)
    expect(passed).toMatchObject([
      {
        why: 'unreadable',
        examples: [
          {
            path: 'all.caf',
            said: 'This CAF file says it holds 66,150 frames and has 55,125 of them. It was cut off: copy it or export it again.',
          },
          { path: 'Piano.exs', said: expect.stringContaining('None of the 6 sounds') as string },
        ],
      },
    ])
    expect(await openedBy(() => library.add(samples))).toEqual([])
    await writeFile(at('all.caf'), whole)
    await library.add(samples)
    expect(soundsOf(await found(library))).toEqual(idsOf())
  })
})

describe('when the folder of the notes', () => {
  beforeEach(async () => {
    await put('Piano/all.caf', kitSound())
    await put('Piano/Piano.exs', kitFile(at('Piano/all.caf')))
  })

  it('is on a disk that is not there, nothing is taken away', async () => {
    const library = await opening()
    await library.add(samples)
    const { id } = await found(library)
    await rename(samples, join(base, 'Unplugged'))
    for (const each of [library, await opening()]) {
      expect((await each.missing(idsOf()[0]))?.said).toContain('is not there')
      expect((await each.missing(id))?.said).toContain('Connect the disk that it is on')
    }
    await rename(join(base, 'Unplugged'), samples)
    for (const each of [library, await opening()]) {
      expect(await each.missing(id)).toBeNull()
      expect(await openedBy(() => each.add(samples))).toEqual([])
      expect(await each.audio(idsOf()[0])).toMatchObject({ channels: [notesOf()[0]] })
    }
  })

  it('is at another path now, they are still those that they were', async () => {
    const library = await opening()
    await library.add(samples)
    const { id } = await found(library)
    // For a while another file lay there, cut in other places. What is still known
    // of the parts of that does not count for what the folder is.
    await put('Piano/all.caf', kitSound([...NOTES].reverse()))
    const shorter = (i: number) => ({ frames: [i * EVERY, i * EVERY + LONG / 2] as const })
    await put('Piano/Piano.exs', kitFile(at('Piano/all.caf'), shorter))
    await library.add(samples)
    await put('Piano/all.caf', kitSound())
    await put('Piano/Piano.exs', kitFile(at('Piano/all.caf')))
    await utimes(at('Piano/all.caf'), 1_700_000_000, 1_700_000_000)
    await library.add(samples)
    expect((await found(library)).id).toBe(id)
    const moved = join(base, 'Moved')
    await rename(samples, moved)
    samples = moved
    // The whole path that its instrument names leads nowhere any more. It lies beside that.
    expect(await openedBy(() => library.add(moved))).toEqual([])
    expect(library.folders()).toMatchObject([{ path: moved, sounds: 1, instruments: 1 }])
    expect(await library.missing(id)).toBeNull()
    expect(await library.audio(idsOf()[3])).toMatchObject({ channels: [notesOf()[3]] })
  })

  it('is forgotten, they are gone with it', async () => {
    const library = await opening()
    await library.add(samples)
    const { id } = await found(library)
    await library.forget(samples)
    for (const each of [library, await opening()]) {
      for (const its of [id, ...idsOf()]) expect(each.get(its)).toBeUndefined()
    }
  })
})
