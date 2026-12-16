// A whole piece of a person's own sounds beside an instrument of the bank: a
// kit, a bass that is hit, a loop and rain. Each of them is heard as a library
// hears it, and not told what it is.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { measure } from '../../analysis'
import { type JsonObject } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { setAssetReader } from '../../dsp/assets'
import { noteFrequency } from '../../dsp/note-frequency'
import { madeSound } from '../../library/__tests__/made-sounds'
import { soundId } from '../../library/entry'
import { hearSound } from '../../library/hear'
import { readInstrumentFile } from '../../library/instrument-file'
import { type LibrarySound } from '../../library/types'
import { issueLine } from '../issues'
import { inline, type Workers } from '../jobs'
import { checkPiece } from '../piece/check'
import { mixOf } from '../piece/mix'
import { renderPiece } from '../piece/render'
import { placeOf, type Role } from '../piece/roles'
import { type Shelf, shelfSound } from '../piece/shelf'
import { bankFinder, type SoundFinder } from '../piece/sounds'
import { RATE } from './context-support'
import { hiss, take, tone } from './piece-support'
import { readAssetsFromSource } from './support'

// Whole pieces take their time on a machine that has more to do.
vi.setConfig({ testTimeout: 30_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

interface Kept {
  readonly entry: LibrarySound
  readonly audio: PlanarAudio
}

/** A sound as a library has it: by where it lies, and by what is heard in it. */
function kept(path: string, audio: PlanarAudio): Kept {
  const { channels, sampleRate } = audio
  const heard = hearSound(channels, sampleRate)
  const entry = madeSound(path, { seconds: heard.seconds, heard })
  return { entry: { ...entry, id: soundId(channels, sampleRate) }, audio }
}

/** Something that is struck and dies away: `at` is what it sounds like. */
const struck = (seconds: number, fall: number, at: (sec: number) => number): PlanarAudio =>
  take(seconds, (sec) => at(sec) * Math.exp(-sec * fall))

const DRUMS = {
  kick: kept('Dusty/Kick.wav', struck(0.4, 14, tone(58, 0.8))),
  snare: kept('Dusty/Snare.wav', struck(0.3, 20, hiss(0.6))),
  hat: kept('Dusty/Hat Closed.wav', struck(0.08, 70, hiss(0.4))),
  open: kept('Dusty/Hat Open.wav', struck(0.4, 12, hiss(0.4))),
  tom: kept('Dusty/Tom Low.wav', struck(0.5, 10, tone(110, 0.7))),
}
const BASS = kept('Bass/Bass Hit E1.wav', struck(1.4, 1.5, tone(noteFrequency(28), 0.6)))
/** Two bars at 120, with a note of A minor on every beat. */
const RIFF = kept(
  'Loops/Keys Riff 120bpm Am.wav',
  take(4, (sec) => {
    const beat = Math.floor(sec * 2)
    const note = [57, 60, 64, 60, 57, 64, 69, 64][beat % 8]
    return tone(noteFrequency(note), 0.5)(sec) * Math.exp(-(sec - beat / 2) * 6)
  }),
)
const RAIN = kept('Field/Rain on a Roof.wav', take(6, hiss(0.2)))
const SOUNDS = [...Object.values(DRUMS), BASS, RIFF, RAIN]

/** All of them with the kit that the drums make, and which of them are read. */
async function library() {
  const drums = Object.values(DRUMS)
  const kit = await readInstrumentFile(
    drums.map((_, place) => `<region> sample=${place}.wav key=${60 + place}`).join('\n'),
    'sfz',
    {
      include: () => Promise.resolve(undefined),
      sound: ({ name }) => Promise.resolve(drums[parseInt(name, 10)].entry),
    },
    'Dusty Kit',
  )
  if (!('zones' in kit)) throw new Error(JSON.stringify(kit))
  const read = new Set<string>()
  const of = (id: string): Kept | undefined => SOUNDS.find(({ entry }) => entry.id === id)
  const shelf: Shelf = {
    get: (id) => (id === kit.id ? kit : of(id)?.entry),
    missing: () => Promise.resolve(null),
    audio: (id) => {
      read.add(of(id)?.entry.name ?? id)
      return Promise.resolve(of(id)?.audio ?? { channels: [], sampleRate: RATE })
    },
    credit: () => undefined,
  }
  const finder: SoundFinder = {
    find: async (asked) =>
      asked.startsWith('lib:')
        ? ((await shelfSound(shelf, asked)) ?? { wrong: `the library has no ${asked}` })
        : bankFinder.find(asked),
  }
  return { kit, finder, read }
}

/** The calling thread. It works on copies, as one that is sent its work does. */
const workers: Workers = {
  width: 1,
  run: (name, job, run) => inline.run(name, structuredClone(job), run),
}

/** The same bar four times. */
const bars = (row: string): string => Array.from({ length: 4 }, () => row).join('|')

describe('a piece of a person’s own sounds and one of the bank', () => {
  it('has each of them where its role belongs, and reads no more than it plays', async () => {
    const { kit, finder, read } = await library()
    const song: JsonObject = {
      ...{ title: 'A test', tempo: 110, key: 'C minor' },
      parts: {
        ...{ drums: kit.id, bass: BASS.entry.id, riff: RIFF.entry.id, rain: RAIN.entry.id },
        pad: { sound: 'chamber-strings', role: 'pad' },
      },
      sections: {
        A: {
          ...{ bars: 4, chords: 'Cm9 | Abmaj7 | Cm9 | Abmaj7' },
          play: {
            drums: {
              steps: {
                ...{ kick: bars('x.......x.x.....'), snare: bars('....x.......x...') },
                ...{ hat: bars('x.x.x.x.x.x.x...'), 'open hat': bars('..............x.') },
              },
            },
            bass: 'C2:2 C2:2 | Ab1:2 Ab1:1 G1:1 | C2:2 C2:2 | Ab1:4',
            ...{ riff: { hold: true }, rain: { hold: true }, pad: { follow: 'chords' } },
          },
        },
      },
    }
    const { piece, issues } = await checkPiece(song, { finder })
    const said = issues.map(issueLine)
    if (!piece) throw new Error(said.join('\n'))
    // Of the riff alone there is something to say.
    expect(said).toHaveLength(1)
    expect(said[0]).toMatch(/Riff.*cut at its hits to play at 110 and moved up 3 semitones/)

    const { audio, prepared, parts } = await renderPiece(piece, { workers, sliceMs: 0 })
    expect(audio.channels[0].length / RATE).toBeGreaterThan((16 * 60) / 110)
    const roles: Readonly<Record<string, Role>> = {
      ...{ drums: 'drums', bass: 'bass', riff: 'chords', rain: 'texture', pad: 'pad' },
    }
    const off = await Promise.all(
      parts.map(async (part) => {
        const { channels } = await mixOf(prepared, [part], { sliceMs: 0 })
        const { integratedLufs } = measure(channels, RATE)
        return (integratedLufs ?? -Infinity) - placeOf(roles[part.part.name])
      }),
    )
    expect(off).toHaveLength(5)
    expect(Math.max(...off) - Math.min(...off)).toBeLessThan(1)
    // Nobody plays the tom.
    expect([...read].sort()).toEqual([
      ...['Bass Hit E1', 'Hat Closed', 'Hat Open', 'Keys Riff 120bpm Am', 'Kick'],
      ...['Rain on a Roof', 'Snare'],
    ])
  })
})
