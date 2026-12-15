// The note that is written is the note that is heard. An instrument's file, or
// the names of its recordings, can have them at other notes than they sound at,
// and a hand that plays by ear never minds. Others are no more than a few waves
// that go round for as long as a key is down, too short for anybody to hear a
// note in. Here a library on disk reads such instruments out of a folder and
// hears them itself, and a piece plays them.

import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { setAssetReader } from '../../dsp/assets'
import { RATE as RENDERED } from '../../headless/__tests__/context-support'
import { STRICT } from '../../headless/__tests__/piece-support'
import { levelAt, toneAt } from '../../headless/__tests__/shelf-support'
import { readAssetsFromSource } from '../../headless/__tests__/support'
import { issueLine } from '../../headless/issues'
import { inline } from '../../headless/jobs'
import { checkPiece, renderPiece, shelfSound } from '../../headless/piece/index'
import { joinBytes, little } from '../../library/__tests__/fixtures/byte-writer'
import { exsFile } from '../../library/__tests__/fixtures/exs-writer'
import {
  dying,
  harmonics,
  hertz,
  type Partial,
  RATE,
  shaped,
  tone,
} from '../../library/__tests__/fixtures/made-audio'
import { liveFile, sampler } from '../../library/__tests__/fixtures/rack-writer'
import { noteName } from '../../library/entry'
import { hearSound } from '../../library/hear'
import { type LibraryInstrument, type LibrarySound } from '../../library/types'
import { DiskLibrary } from '../library/disk-library'
import { wavOf } from './library-kit'

// A whole piece takes its time on a machine that has more to do.
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 })

let base: string
let samples: string
let library: DiskLibrary

beforeAll(async () => {
  readAssetsFromSource()
  base = await realpath(await mkdtemp(join(tmpdir(), 'live-mix-heard-')))
  samples = join(base, 'Samples')
  library = await DiskLibrary.open({ home: join(base, 'home'), workers: inline, ffmpeg: null })
})

afterAll(async () => {
  setAssetReader(undefined)
  await library.close()
  await rm(base, { recursive: true })
})

async function put(path: string, content: Uint8Array): Promise<void> {
  await mkdir(dirname(join(samples, path)), { recursive: true })
  await writeFile(join(samples, path), content)
}

const SECONDS = 1.2
/** A note that is struck and dies away. */
const struck = (note: number, partials: readonly Partial[] = harmonics(1, 3)): Uint8Array =>
  wavOf(shaped(tone(SECONDS, hertz(note), partials), dying(2)).map((x) => x / 2))

/** A bass whose recordings sound an octave under the roots that its file gives them. */
const BASS = [36, 40, 43, 48]
/** One recording at the root that a device has when nobody gives another. It sounds 6.98 semitones over that. */
const [ROOT, TINE] = [60, 66.98]
/** Files whose names count octaves another way: each sounds an octave over what we read in it. */
const NAMED = [48, 53, 57, 60]
/** The lowest of them, which has hardly anything of its own note, and is heard an octave over that. */
const LOWEST = 36
const HOLLOW: readonly Partial[] = [
  ...[[1, 0.02] as const, [2, 1] as const, [3, 0.02] as const],
  ...[[4, 0.5] as const, [6, 0.3] as const],
]

/** An .exs file with a recording for each of these notes, each at a root so far over it. */
async function bank(
  path: string,
  recordings: string,
  notes: readonly number[],
  over = 0,
  partialsOf: (note: number) => readonly Partial[] | undefined = () => undefined,
): Promise<void> {
  for (const note of notes) {
    await put(`${recordings}/${note} hz.wav`, struck(note, partialsOf(note)))
  }
  const all = { folder: join(samples, recordings), frames: SECONDS * RATE }
  await put(
    path,
    exsFile({
      samples: notes.map((note) => ({ ...all, file: `${note} hz.wav` })),
      zones: notes.map((note, i) => ({
        ...{ sample: i, root: note + over, frames: [0, SECONDS * RATE] as const },
        keys: [
          i === 0 ? 0 : note + over - 1,
          i === notes.length - 1 ? 127 : notes[i + 1] + over - 2,
        ] as const,
      })),
    }),
  )
}

async function fill(): Promise<void> {
  await bank('Basses/Number 12.exs', 'Recordings/Number 12', BASS, 12)
  await put('Presets/Samples/Glass.wav', struck(TINE))
  await put(
    'Presets/Glass.adv',
    gzipSync(
      liveFile(
        sampler({
          isSimple: true,
          parts: [
            {
              file: { name: 'Glass.wav', type: 1, path: 'Samples/Glass.wav' },
              ...{ root: ROOT, duration: SECONDS * RATE, rate: RATE },
            },
          ],
        }),
      ),
    ),
  )
  for (const note of [LOWEST, ...NAMED]) {
    const partials = note === LOWEST ? HOLLOW : undefined
    await put(`Blue/Blue Keys ${noteName(note - 12)}.wav`, struck(note, partials))
  }
}

const TEMPO = 60

/** The instruments of these names that are in the library, as it has them. */
async function found(names: readonly string[]): Promise<LibraryInstrument[]> {
  const { hits } = await library.search({ type: 'instrument', limit: 50 })
  return names.map((name) => {
    const hit = hits.find(({ entry }) => entry.name === name)
    if (!hit) throw new Error(`there is no ${name}`)
    return hit.entry as LibraryInstrument
  })
}

/** One side of a piece in which each of these plays by itself, one after another, a second for each beat. */
async function sounding(
  parts: readonly { readonly id: string; readonly play: string; readonly bars: number }[],
): Promise<Float32Array> {
  const { piece, issues } = await checkPiece(
    {
      ...{ title: 'A test', tempo: TEMPO, key: 'C major', feel: STRICT },
      parts: Object.fromEntries(parts.map(({ id }, i) => [`part ${i}`, id])),
      sections: Object.fromEntries(
        parts.map(({ play, bars }, i) => [`S${i}`, { bars, play: { [`part ${i}`]: play } }]),
      ),
    },
    { finder: { find: async (id) => (await shelfSound(library, id)) ?? { wrong: 'nowhere' } } },
  )
  if (!piece) throw new Error(issues.map(issueLine).join('\n'))
  const { audio } = await renderPiece(piece, { workers: inline, sliceMs: 0 })
  expect(audio.sampleRate).toBe(RENDERED)
  return audio.channels[0]
}

/** What each plays, a note on every beat of a bar, and what is heard of it. */
const PLAYED = [
  { name: 'Number 12', play: 'C2:1 E2:1 G2:1 C3:1', heard: BASS },
  { name: 'Glass', play: 'G4:1 C4:1 C5:1 A4:1', heard: [67, 60, 72, 69] },
  // Of the lowest its second partial is the loudest.
  { name: 'Blue Keys', play: 'C2:1 C3:1 F3:1 A3:1', heard: [LOWEST + 12, 48, 53, 57] },
]

/**
 * How much louder a note is than those beside it and the one an octave under it,
 * which has the note among its partials, for a while from where it is written, in dB.
 */
function clearness(x: Float32Array, note: number, atSec: number): number {
  const [at, seconds] = [atSec + 0.4, 0.5]
  const others = [-12, -3, -2, -1, 1, 2, 3].map((by) => toneAt(x, note + by, at, seconds))
  return toneAt(x, note, at, seconds) - Math.max(...others)
}

describe('a folder of instruments whose notes are not where they are said to be', () => {
  it('is played in one piece, each note as it is written', async () => {
    await fill()
    expect(await library.add(samples)).toMatchObject({ instruments: 3, passed: [] })
    const made = await found(PLAYED.map(({ name }) => name))
    expect(made.map(({ zones }) => zones.map(({ rootNote }) => rootNote))).toEqual([
      BASS,
      [ROOT + 7],
      [LOWEST, ...NAMED],
    ])
    expect(made.map(({ notes }) => notes)).toEqual([
      [expect.stringMatching(/^Its recordings sound an octave under .* moved down an octave/)],
      [expect.stringMatching(/^Its recording sounds 7 semitones over .* moved up 7 semitones/)],
      [expect.stringMatching(/^The names count octaves another way.* moved up an octave/)],
    ])
    // Its folder says of the first what its name does not.
    expect(made[0].family).toMatchObject({ value: 'bass', from: 'name' })

    const left = await sounding(made.map(({ id }, i) => ({ id, play: PLAYED[i].play, bars: 1 })))
    const notes = PLAYED.flatMap(({ heard }) => heard)
    const clear = notes.map((note, beat) => clearness(left, note, (beat * 60) / TEMPO))
    for (const [beat, by] of clear.entries()) expect(by, `the pitch at ${beat}`).toBeGreaterThan(10)
  })
})

/** Kettledrums at their notes, whose skins ring as a note an octave under each of them would. */
const KETTLES = [41, 45, 48, 52]
const SKIN: readonly Partial[] = [
  ...[[1, 1] as const, [1.5, 0.7] as const, [1.98, 0.5] as const],
  ...[[2.44, 0.35] as const, [2.89, 0.2] as const],
]
/** Strings at their notes, of which the lower five are heard an octave over them. */
const STRINGS = [28, 31, 34, 37, 40, 43, 46, 49, 52]
const isHollow = (note: number): boolean => note <= 40

/** What each of these plays, and what is heard of it. Of a hollow string its second partial is the loudest. */
const AS_WRITTEN = [
  { name: 'Grey Timpani', play: 'F2:1 A2:1 C3:1 E3:1', heard: KETTLES },
  { name: 'Grey Bass', play: 'E1:1 G1:1 E2:1 E3:1', heard: [28 + 12, 31 + 12, 40 + 12, 52] },
]

describe('a folder of instruments that are heard an octave off their notes, and are at them', () => {
  it('is played as it is written', async () => {
    await bank('Grey Timpani.exs', 'Grey/Kettles', KETTLES, 0, () => SKIN)
    await bank('Grey Bass.exs', 'Grey/Strings', STRINGS, 0, (note) =>
      isHollow(note) ? HOLLOW : undefined,
    )
    expect((await library.add(samples)).passed).toEqual([])
    const made = await found(AS_WRITTEN.map(({ name }) => name))
    const heard = made.map(({ zones }) =>
      zones.map(({ sound, rootNote }) => {
        const { pitch } = (library.get(sound) as LibrarySound).heard
        return pitch && pitch.sure >= 0.6 ? Math.round(pitch.value) - rootNote : null
      }),
    )
    expect(heard).toEqual([
      KETTLES.map(() => -12),
      STRINGS.map((note) => (isHollow(note) ? 12 : 0)),
    ])
    expect(made.map(({ zones }) => zones.map(({ rootNote }) => rootNote))).toEqual([
      KETTLES,
      STRINGS,
    ])
    expect(made.flatMap(({ notes }) => notes)).toEqual([])

    const left = await sounding(
      made.map(({ id }, i) => ({ id, play: AS_WRITTEN[i].play, bars: 1 })),
    )
    const notes = AS_WRITTEN.flatMap((each) => each.heard)
    const clear = notes.map((note, beat) => clearness(left, note, (beat * 60) / TEMPO))
    for (const [beat, by] of clear.entries()) expect(by, `the pitch at ${beat}`).toBeGreaterThan(10)
  })
})

/** So many saws of a note, in the whole number of frames that comes nearest, which go round from the first to the last. */
function goingRound(note: number, waves: number): Uint8Array {
  const frames = Math.round((waves * RATE) / hertz(note))
  const saw = Float32Array.from({ length: frames }, (_, i) => {
    const phase = (2 * Math.PI * waves * i) / frames
    return harmonics(1, 12).reduce((sum, [times, loud]) => sum + loud * Math.sin(times * phase), 0)
  })
  const loop = little()
    .u32(0)
    .u32(0)
    .u32(0)
    .u32(note)
    .u32(0)
    .u32(0)
    .u32(0)
    .u32(1)
    .u32(0)
    .u32(0)
    .u32(0)
    .u32(0)
    .u32(frames - 1)
    .u32(0)
    .u32(0)
  const file = joinBytes(wavOf(saw.map((x) => x / 4)), little().chunk('smpl', loop.done()).done())
  new DataView(file.buffer).setUint32(4, file.length - 8, true)
  return file
}

/** Recordings of one wave each, from 15 thousandths of a second down to one, and of four waves, from an eighth down. */
const WAVES = [
  { name: 'Plain Wave', waves: 1, roots: [36, 43, 50, 57, 64, 71, 78, 85] },
  { name: 'Round Bass', waves: 4, roots: [24, 28, 31, 34, 37, 43] },
]
/** What is held of each, for four seconds a note: most are between the notes that are there. */
const HELD = [
  [36, 48, 61, 72, 78, 84],
  [24, 27, 31, 36, 41, 43],
]

describe('a folder of instruments that are a few waves going round', () => {
  it('is held in a piece for as long as it is written, steady and at its pitch', async () => {
    for (const { name, waves, roots } of WAVES) {
      for (const root of roots) {
        await put(`${name}/${name} ${noteName(root)}.wav`, goingRound(root, waves))
      }
    }
    await library.add(samples)
    const made = await found(WAVES.map(({ name }) => name))
    expect(made.map(({ zones }) => zones.filter(({ loop }) => loop).length)).toEqual([8, 6])
    const left = await sounding(
      made.map(({ id }, i) => {
        const play = HELD[i].map((note) => `${noteName(note)}:4`).join(' ')
        return { id, play, bars: HELD[i].length }
      }),
    )
    for (const [i, note] of HELD.flat().entries()) {
      const [from, to] = [4 * i + 0.5, 4 * i + 3.5]
      const what = `${noteName(note)} from ${4 * i} s on`
      const { pitch } = hearSound([left.slice(from * RENDERED, to * RENDERED)], RENDERED)
      // Five cents.
      expect(Math.abs((pitch?.value ?? 0) - note), what).toBeLessThan(0.05)
      const levels = Array.from({ length: 12 }, (_, at) => levelAt(left, from + at / 4, 0.25))
      expect(Math.max(...levels) - Math.min(...levels), what).toBeLessThan(0.5)
    }
  })
})
