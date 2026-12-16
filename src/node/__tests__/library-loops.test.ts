// Loops whose samples are packed, as those that come with Logic and GarageBand
// are, in a library on disk: found by the words that they are filed under, heard
// at the tempo and in the key that they say they have, and cut to what is theirs
// by their own word, whichever program unpacked them. And what is said of them
// where no program does. Two small scripts stand in for the programs.

import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { inline } from '../../headless/jobs'
import { cafFile, loopHits, loopTags } from '../../library/__tests__/fixtures/caf-writer'
import { dying, hertz, laid, RATE, shaped, tone } from '../../library/__tests__/fixtures/made-audio'
import { soundId } from '../../library/entry'
import { type LibraryInstrument, type LibrarySound } from '../../library/types'
import { DiskLibrary } from '../library/disk-library'
import { idsOf, kitFile, NOTES, notesOf, oneAfterAnother, wavOf } from './library-kit'

// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 30_000 })

/** Every file that was opened. */
const disk = vi.hoisted((): { readonly opened: string[] } => ({ opened: [] }))

vi.mock('node:fs/promises', async (original) => {
  const real = await original<Record<string, (...given: unknown[]) => unknown>>()
  const open = (path: unknown, ...more: unknown[]) => {
    disk.opened.push(String(path))
    return real.open(path, ...more)
  }
  return { ...real, open }
})

/** Where the two programs are for whoever looks for them. */
const computer = vi.hoisted((): { ffmpeg: string | null; afconvert: string | null } => ({
  ffmpeg: null,
  afconvert: null,
}))

vi.mock('../library/ffmpeg', async (original) => ({
  ...(await original<object>()),
  findFfmpeg: () => computer.ffmpeg,
}))
vi.mock('../library/afconvert', async (original) => ({
  ...(await original<object>()),
  findAfconvert: () => computer.afconvert,
}))

let base: string
let samples: string
const libraries: DiskLibrary[] = []
const at = (path: string) => join(samples, path)

beforeEach(async () => {
  base = await realpath(await mkdtemp(join(tmpdir(), 'live-mix-loops-')))
  samples = join(base, 'Samples')
  await mkdir(samples)
})

afterEach(async () => {
  Object.assign(computer, { ffmpeg: null, afconvert: null })
  await Promise.all(libraries.splice(0).map((library) => library.close()))
  await rm(base, { recursive: true })
})

async function opening(home = 'home'): Promise<DiskLibrary> {
  const library = await DiskLibrary.open({ home: join(base, home), workers: inline })
  libraries.push(library)
  return library
}

async function put(path: string, content: Uint8Array | string): Promise<void> {
  await mkdir(dirname(at(path)), { recursive: true })
  await writeFile(at(path), content)
}

/** Puts a program on the computer that gives these samples for every file. */
async function install(program: 'ffmpeg' | 'afconvert', given: Float32Array): Promise<void> {
  const made = join(base, `${program}.wav`)
  await writeFile(made, wavOf(given))
  // ffmpeg writes to where it is read from, and the Mac's own into the file that it is told last.
  const script = `#!/bin/sh\ncat '${made}'${program === 'ffmpeg' ? '' : ' > "$6"'}\n`
  await writeFile(join(base, program), script, { mode: 0o755 })
  computer[program] = join(base, program)
}

/** The files of the folder that something opens. */
async function openedBy(work: () => Promise<unknown>): Promise<string[]> {
  disk.opened.length = 0
  await work()
  const inside = disk.opened.filter((path) => path.startsWith(samples))
  return inside.map((path) => path.slice(samples.length + 1)).sort()
}

/**
 * Sixteen beats in 588,000 frames, which at 44,100 a second are 72 to the
 * minute: 36,750 frames each. A low A is struck on every one of them.
 */
const BEAT = 36_750
const LOOP = laid(
  (16 * BEAT) / RATE,
  Array.from({ length: 16 }, (_, i) => [
    (i * BEAT) / RATE,
    shaped(tone(0.6, hertz(45)), dying(0.5)),
  ]),
)
const ID = soundId([LOOP], RATE)
/** A decoder gives whole packets of 1,024 frames, and these stand before and behind the sound. */
const [BEFORE, BEHIND] = [2112, 736]
const PACKED = cafFile({
  ...{ data: new Uint8Array(4000), channels: 1, kind: 'aac ', bits: 0 },
  ...{ packetBytes: 0, packetFrames: 1024, table: [LOOP.length, BEFORE, BEHIND] },
  after: [
    loopTags(
      ['category', 'Bass'],
      ['genre', 'Folk'],
      ['beat count', '16'],
      ['time signature', '4/4'],
      ['key signature', 'A'],
      ['key type', 'minor'],
      ['descriptors', 'Single,Relaxed,Dry'],
    ),
    loopHits(...Array.from({ length: 16 }, (_, i) => i * BEAT)),
  ],
})

/** The loop with what a decoder gives around it. */
const around = new Float32Array(BEFORE + LOOP.length + BEHIND).fill(0.25)
around.set(LOOP, BEFORE)

describe('a packed loop', () => {
  it.each([
    ['ffmpeg', 'all that is in its packets', around],
    ['afconvert', 'the sound alone', LOOP],
  ] as const)('is the same sound where %s gives %s', async (program, _, given) => {
    await put('Loops/Slow Walk.caf', PACKED)
    await install(program, given)
    const library = await opening()
    expect(await library.add(samples)).toMatchObject({ sounds: 1, loops: 1, passed: [] })
    const loop = library.get(ID) as LibrarySound
    expect(loop).toMatchObject({
      ...{ name: 'Slow Walk', format: 'caf', beats: { value: 16 } },
      loop: { value: true, from: 'file' },
      tempo: { value: 72, from: 'file' },
      key: { value: { root: 9, mode: 'minor' }, from: 'file' },
      family: { value: 'bass' },
    })
    // By what it is filed under, and by no word of its name.
    for (const text of ['relaxed', 'folk', 'relaxed bass loop']) {
      const { hits } = await library.search({ text })
      expect(hits[0].entry.id, text).toBe(ID)
      expect(hits[0].score, text).toBeGreaterThan(0)
    }
    // It begins with the first beat, and no frame of it is off.
    const { channels } = await library.audio(ID)
    expect(channels.map(({ length }) => length)).toEqual([LOOP.length])
    expect(channels[0].findIndex((sample, i) => sample !== LOOP[i])).toBe(-1)
    expect(await openedBy(() => library.add(samples))).toEqual([])
  })

  it('is told of where no program unpacks it, and found once one does', async () => {
    await put('Slow Walk.caf', PACKED)
    const library = await opening()
    const { passed } = await library.add(samples)
    expect(passed).toMatchObject([
      { why: 'ffmpeg', count: 1, examples: [{ path: 'Slow Walk.caf' }] },
    ])
    // Only when it was opened it was known that it is packed. That is remembered.
    expect(await openedBy(() => library.add(samples))).toEqual([])
    await install('afconvert', around)
    expect(await library.add(samples)).toMatchObject({ sounds: 1, passed: [] })
    expect(await library.missing(ID)).toBeNull()

    // The computer it is played on later has none.
    computer.afconvert = null
    const later = await opening()
    const said = `"Slow Walk" cannot be played: only ffmpeg reads its file "${at('Slow Walk.caf')}", and none was found on this computer. Install it, then ask again.`
    expect(await later.missing(ID)).toEqual({ said, near: [] })
    await expect(later.audio(ID)).rejects.toThrow(said)
    expect(await later.add(samples)).toMatchObject({ sounds: 1, passed: [] })
  })
})

describe("the Mac's own program", () => {
  it('is not asked for what it does not read, and ffmpeg is once that is there', async () => {
    await put('Slow Walk.caf', PACKED)
    await put('Rain.ogg', 'OggS')
    await put('Wind.opus', 'OggS')
    await install('afconvert', around)
    const library = await opening()
    let ffmpeg: object[] = []
    const opened = await openedBy(async () => {
      const { passed, sounds } = await library.add(samples)
      expect(sounds).toBe(1)
      ffmpeg = passed.map(({ why, examples }) => ({ why, paths: examples.map(({ path }) => path) }))
    })
    expect(ffmpeg).toEqual([{ why: 'ffmpeg', paths: ['Rain.ogg', 'Wind.opus'] }])
    expect(opened).toEqual(['Slow Walk.caf'])
    await install('ffmpeg', LOOP.slice(0, 5 * BEAT))
    expect(await library.add(samples)).toMatchObject({ sounds: 2, passed: [] })
    const rain = soundId([LOOP.slice(0, 5 * BEAT)], RATE)
    expect(library.get(rain)?.places).toMatchObject([{ path: 'Rain.ogg' }, { path: 'Wind.opus' }])

    // Once ffmpeg is gone the other does not read them any better. They are not lost by that.
    computer.ffmpeg = null
    const later = await opening()
    const said = `only ffmpeg reads its file "${at('Rain.ogg')}", and none was found on this computer.`
    expect((await later.missing(rain))?.said).toContain(said)
    await expect(later.audio(rain)).rejects.toThrow(said)
    await install('ffmpeg', LOOP.slice(0, 5 * BEAT))
    expect(await later.missing(rain)).toBeNull()
    expect((await later.audio(rain)).channels[0]).toHaveLength(5 * BEAT)
  })

  it('is not the last word on a file that it cannot read', async () => {
    await put('Slow Walk.caf', PACKED)
    await install('afconvert', around)
    await writeFile(join(base, 'afconvert'), "#!/bin/sh\necho 'Error: -50' >&2\nexit 1\n")
    const library = await opening()
    const { passed } = await library.add(samples)
    expect(passed).toMatchObject([
      {
        why: 'unreadable',
        examples: [
          {
            path: 'Slow Walk.caf',
            said: expect.stringMatching(
              /^This CAF file could not be read\. afconvert says/,
            ) as string,
          },
        ],
      },
    ])
    // It is not asked again in vain. ffmpeg is, which reads more.
    expect(await openedBy(() => library.add(samples))).toEqual([])
    await install('ffmpeg', LOOP)
    expect(await library.add(samples)).toMatchObject({ sounds: 1, passed: [] })
  })
})

describe('an instrument whose notes lie in one packed file', () => {
  const all = oneAfterAnother()
  const behind = 1024 * Math.ceil((all.length + BEFORE) / 1024) - all.length - BEFORE

  beforeEach(async () => {
    await put(
      'all.caf',
      cafFile({
        ...{ data: new Uint8Array(400), channels: 1, kind: 'aac ', bits: 0 },
        ...{ packetBytes: 0, packetFrames: 1024, table: [all.length, BEFORE, behind] },
      }),
    )
    await put('Piano.exs', kitFile(at('all.caf')))
  })

  it('has each of them, and they are played', async () => {
    await install('ffmpeg', all)
    const library = await opening()
    expect(await library.add(samples)).toMatchObject({ instruments: 1, passed: [] })
    const [{ entry }] = (await library.search({ type: 'instrument' })).hits
    expect((entry as LibraryInstrument).zones.map(({ sound }) => sound)).toEqual(idsOf())
    for (const i of NOTES.keys()) {
      expect(await library.audio(idsOf()[i])).toEqual({
        channels: [notesOf()[i]],
        sampleRate: RATE,
      })
    }
    expect(await openedBy(() => library.add(samples))).toEqual([])
    computer.ffmpeg = null
    expect((await (await opening()).missing(entry.id))?.said).toContain(
      'only ffmpeg reads its file',
    )
  })

  it('lacks them until a program is there that unpacks it, and nothing is opened before', async () => {
    // One names it by where it lay, and the other by where it lies from there.
    await put('Drone.sfz', '<region> sample=all.caf key=60')
    const library = await opening()
    const { passed } = await library.add(samples)
    expect(passed).toMatchObject([
      { why: 'unreadable', count: 2, examples: [{ path: 'Drone.sfz' }, { path: 'Piano.exs' }] },
      { why: 'ffmpeg', count: 1, examples: [{ path: 'all.caf' }] },
    ])
    expect(await openedBy(() => library.add(samples))).toEqual([])
    // The Mac's own program gives up on it, and ffmpeg reads it.
    await install('afconvert', all)
    await writeFile(join(base, 'afconvert'), "#!/bin/sh\necho 'Error: -50' >&2\nexit 1\n")
    expect(await library.add(samples)).toMatchObject({ instruments: 0 })
    expect(await openedBy(() => library.add(samples))).toEqual([])
    await install('ffmpeg', all)
    expect(await library.add(samples)).toMatchObject({ instruments: 2, passed: [] })
    expect(await openedBy(() => library.add(samples))).toEqual([])
  })
})
