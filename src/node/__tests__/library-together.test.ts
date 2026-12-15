// All of it at once: a folder as people have them, with a kit whose drums lie in
// one file, a rack, and loops, looked through by a library on disk and played by
// the parts of one piece. What is measured in the piece is what was written:
// each note at its pitch, and where it should be.

import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { RATE as RENDERED } from '../../headless/__tests__/context-support'
import { STRICT } from '../../headless/__tests__/piece-support'
import { lateness, toneAt } from '../../headless/__tests__/shelf-support'
import { readAssetsFromSource } from '../../headless/__tests__/support'
import { issueLine } from '../../headless/issues'
import { inline } from '../../headless/jobs'
import { checkPiece, renderPiece, shelfSound } from '../../headless/piece/index'
import { big, interleaved, toWhole } from '../../library/__tests__/fixtures/byte-writer'
import { cafFile, loopHits, loopTags } from '../../library/__tests__/fixtures/caf-writer'
import { exsFile } from '../../library/__tests__/fixtures/exs-writer'
import {
  dying,
  harmonics,
  hertz,
  laid,
  RATE,
  shaped,
  tone,
} from '../../library/__tests__/fixtures/made-audio'
import { liveFile, rack, sampler } from '../../library/__tests__/fixtures/rack-writer'
import { DiskLibrary } from '../library/disk-library'
import { wavOf } from './library-kit'

// A whole piece takes its time on a machine that has more to do.
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 })

let base: string
let samples: string
let library: DiskLibrary

beforeAll(async () => {
  readAssetsFromSource()
  base = await realpath(await mkdtemp(join(tmpdir(), 'live-mix-together-')))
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

/** A note that is struck and dies away. */
const struck = (note: number, seconds: number): Float32Array =>
  shaped(tone(seconds, hertz(note), harmonics(1, 3)), dying(seconds)).map((x) => x / 2)

/** The samples of a CAF file, at sixteen bits. */
const written = (audio: Float32Array): Uint8Array =>
  interleaved(big(), [audio], (to, sample) => to.whole(toWhole(sample, 16), 2))

// --- What the folder holds ----------------------------------------------------------------------

/** The drums of the kit lie one after another, one every third of a second, and each has a note of its own. */
const DRUMS = [
  { name: 'Kick', key: 36, note: 52 },
  { name: 'Snare', key: 38, note: 64 },
  { name: 'Closed Hat', key: 42, note: 96 },
] as const
const DRUM = RATE / 3

/** The keys of the rack, and the notes that its three samples were recorded at. */
const ROOTS = [48, 60, 72]

/** A loop with a note on every beat. */
interface Loop {
  readonly name: string
  readonly tempo: number
  readonly key: readonly [root: string, mode: string]
  readonly notes: readonly number[]
}
const LOOPS: readonly Loop[] = [
  // At the tempo and in the key of the piece.
  { name: 'Steps', tempo: 100, key: ['C', 'major'], notes: [60, 64, 67, 64, 60, 67, 72, 67] },
  // Faster, and a tone too high.
  { name: 'Hills', tempo: 120, key: ['D', 'major'], notes: [62, 66, 69, 74, 69, 66, 62, 66] },
  // Slower, and in the minor key that has the same notes.
  { name: 'Shore', tempo: 75, key: ['A', 'minor'], notes: [57, 60, 64, 69, 64, 60, 57, 64] },
]

async function fill(): Promise<void> {
  const kit = new Float32Array(DRUMS.length * DRUM)
  DRUMS.forEach(({ note }, i) => kit.set(struck(note, 0.3), i * DRUM))
  await put('Kits/Dry Kit.caf', cafFile({ channels: 1, data: written(kit) }))
  await put(
    'Kits/Dry Kit.exs',
    exsFile({
      samples: [{ folder: join(samples, 'Kits'), file: 'Dry Kit.caf', frames: kit.length }],
      zones: DRUMS.map(({ name, key }, i) => ({
        ...{ name, root: key, keys: [key, key], frames: [i * DRUM, i * DRUM + 0.3 * RATE] },
      })),
    }),
  )
  for (const root of ROOTS) await put(`Racks/Samples/Soft ${root}.wav`, wavOf(struck(root, 0.9)))
  const parts = ROOTS.map((root) => ({
    file: { name: `Soft ${root}.wav`, type: 1, path: `Samples/Soft ${root}.wav` },
    ...{ root, keys: [root - 6, root + 5] as const, duration: 0.9 * RATE, rate: RATE },
  }))
  await put(
    'Racks/Soft Keys.adg',
    gzipSync(liveFile(rack({ chains: [{ devices: [sampler({ parts })] }] }))),
  )
  for (const { name, tempo, key, notes } of LOOPS) {
    const beat = 60 / tempo
    const audio = laid(
      notes.length * beat,
      notes.map((note, i) => [i * beat, struck(note, 0.45)]),
    )
    await put(
      `Loops/${name}.caf`,
      cafFile({
        ...{ channels: 1, data: written(audio) },
        after: [
          loopTags(
            ['category', 'Keyboards'],
            ['beat count', String(notes.length)],
            ['time signature', '4/4'],
            ['key signature', key[0]],
            ['key type', key[1]],
          ),
          loopHits(...notes.map((_, i) => Math.round(i * beat * RATE))),
        ],
      }),
    )
  }
}

// --- What is written, and what is heard ---------------------------------------------------------

const TEMPO = 100
const BEAT = 60 / TEMPO

/** A row of beats as the sixteenths that a pattern is written in. */
const steps = (row: string): string => row.replaceAll('.', '....').replaceAll('x', 'x...')

/** Two bars for each part, one after another, with a note on every beat. */
const PLAYED: readonly (readonly [part: string, play: JsonObject | string])[] = [
  [
    'kit',
    {
      steps: {
        ...{ kick: steps('x.x.|..x.'), snare: steps('.x..|x..x') },
        'closed hat': steps('...x|.x..'),
      },
    },
  ],
  ['keys', 'C3:1 E3:1 G3:1 C4:1 | E4:1 G4:1 C5:1 E5:1'],
  ...LOOPS.map(({ name }) => [name, { hold: true }] as const),
]

/** What is heard on each beat: every loop in C major, or in the minor key with the same notes. */
const NOTES = [
  ...[52, 64, 52, 96, 64, 96, 52, 64],
  ...[48, 52, 55, 60, 64, 67, 72, 76],
  ...[60, 64, 67, 64, 60, 67, 72, 67],
  ...[60, 64, 67, 72, 67, 64, 60, 64],
  ...[57, 60, 64, 69, 64, 60, 57, 64],
]

/** The entry of a name, as somebody who looks for it finds it. */
async function idOf(text: string, type: 'sound' | 'instrument'): Promise<string> {
  const { hits } = await library.search({ text, type })
  return hits[0].entry.id
}

/** How much louder a note is than those beside it, for a while from where it is written, in dB. */
function clearness(x: Float32Array, note: number, atSec: number): number {
  const [at, seconds] = [atSec + 0.12, 0.2]
  const beside = [-3, -2, -1, 1, 2, 3].map((by) => toneAt(x, note + by, at, seconds))
  return toneAt(x, note, at, seconds) - Math.max(...beside)
}

describe('a folder with a kit in one file, a rack and loops', () => {
  it('is played in one piece, each note at its pitch and where it is written', async () => {
    await fill()
    expect(await library.add(samples)).toMatchObject({ instruments: 2, passed: [] })
    const loops = await Promise.all(
      LOOPS.map(async ({ name }) => [name, await idOf(name, 'sound')] as const),
    )
    const { piece, issues } = await checkPiece(
      {
        ...{ title: 'A test', tempo: TEMPO, key: 'C major', feel: STRICT },
        parts: {
          kit: await idOf('dry kit', 'instrument'),
          keys: await idOf('soft keys', 'instrument'),
          ...Object.fromEntries(loops),
        },
        sections: Object.fromEntries(
          PLAYED.map(([part, play]) => [part, { bars: 2, play: { [part]: play } }]),
        ),
      },
      { finder: { find: async (id) => (await shelfSound(library, id)) ?? { wrong: 'nowhere' } } },
    )
    const said = issues.map(issueLine)
    if (!piece) throw new Error(said.join('\n'))
    expect(said.filter((line) => line.includes('is a loop'))).toEqual([
      expect.stringContaining('cut at its hits to play at 100 and moved down 2 semitones'),
      expect.stringContaining('cut at its hits to play at 100'),
    ])

    const { audio } = await renderPiece(piece, { workers: inline, sliceMs: 0 })
    expect(audio.sampleRate).toBe(RENDERED)
    // The measures go round: before its first beat they hear its end. So there is a second of nothing there.
    const left = new Float32Array(audio.channels[0].length + RENDERED)
    left.set(audio.channels[0])
    for (const [beat, note] of NOTES.entries()) {
      const atSec = beat * BEAT
      const heard = { atSec, durSec: BEAT, beat, note, gain: 0.7, written: true }
      expect(clearness(left, note, atSec), `the pitch at beat ${beat}`).toBeGreaterThan(10)
      expect(Math.abs(lateness(left, heard)), `the place of beat ${beat}`).toBeLessThan(0.005)
    }
  })
})
