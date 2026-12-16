// A loop of a music program, from the bytes of its file to what a search finds:
// its file says its beats, its key and what it is filed under, and the rest
// follows.

import { describe, expect, it } from 'vitest'

import { encodeWav } from '../../core/render/encode'
import { packedSound } from '../decode'
import { hearFile, type SoundFile } from '../hear-file'
import { SoundLibrary } from '../library'
import { type LibrarySound } from '../types'
import { big, interleaved, toWhole } from './fixtures/byte-writer'
import { type CafParts, cafFile, loopHits, loopTags } from './fixtures/caf-writer'
import { dying, harmonics, hertz, laid, RATE, shaped, tone } from './fixtures/made-audio'
import { madeFile, madePlace } from './made-sounds'

/** Sixteen beats at 72 to the minute. The scale is that of A minor, and each beat has a note of it. */
const FRAMES = 588_000
const BEAT = FRAMES / 16
const NOTES = [57, 60, 64, 69, 62, 65, 69, 74, 64, 67, 71, 76, 57, 60, 64, 57]
const HITS = NOTES.map((_, i) => i * BEAT)

const phrase = laid(
  FRAMES / RATE,
  NOTES.map((note, i) => [
    HITS[i] / RATE,
    shaped(tone(0.7, hertz(note), harmonics(1, 4)), dying(0.8)),
    0.4,
  ]),
)

const ABOUT: Pick<CafParts, 'after'> = {
  after: [
    loopTags(
      ['category', 'Keyboards'],
      ['subcategory', 'Piano'],
      ['genre', 'Slow Ones'],
      ['beat count', '16'],
      ['time signature', '4/4'],
      ['key signature', 'A'],
      ['key type', 'minor'],
      ['descriptors', 'Single,Melodic,Relaxed'],
    ),
    loopHits(...HITS),
  ],
}

const wav = (channel: Float32Array): Uint8Array =>
  new Uint8Array(encodeWav({ channels: [channel], sampleRate: RATE }, { bitDepth: 32 }))

/** A library with the loop in it, under a name that says nothing, and with others beside it. */
function libraryWith(file: SoundFile): SoundLibrary {
  const found = hearFile(file)
  if ('unread' in found) throw new Error(found.said)
  const library = new SoundLibrary()
  library.put({ ...found, place: madePlace('Loops/Evening 04.caf') })
  library.put(madeFile('Loops/Morning 02.wav', { number: 1 }))
  library.put(madeFile('Loops/Dusty Break 72bpm.wav', { number: 2, seconds: 13.333 }))
  return library
}

describe('a loop whose file says its beats', () => {
  const lyingOpen = cafFile({
    ...{ channels: 1, ...ABOUT },
    data: interleaved(big(), [phrase], (to, sample) => to.whole(toWhole(sample, 16), 2)),
  })
  const packed = packedSound(
    cafFile({
      ...{ kind: 'aac ', packetBytes: 0, packetFrames: 1024, bits: 0, data: new Uint8Array(9) },
      ...{ table: [FRAMES, 2112, 736], ...ABOUT },
    }),
  )
  const around = new Float32Array([...new Float32Array(2112), ...phrase, ...new Float32Array(736)])

  it.each<[string, SoundFile]>([
    ['with its samples open', { bytes: lyingOpen, maxSeconds: 600 }],
    ['unpacked to its own length', { bytes: wav(phrase), maxSeconds: 600, packed }],
    ['unpacked with more around it', { bytes: wav(around), maxSeconds: 600, packed }],
  ])('%s is a loop with that tempo and key, and is found by its words', (_how, file) => {
    const library = libraryWith(file)
    for (const text of ['relaxed melodic loop', 'slow ones', 'piano loop in A minor']) {
      const [hit] = library.search({ text }).hits
      expect(hit.entry.name, text).toBe('Evening 04')
    }
    const [{ entry }] = library.search({ text: 'loop 72 bpm keyboards' }).hits
    expect(entry).toMatchObject({
      name: 'Evening 04',
      format: 'caf',
      loop: { value: true, from: 'file' },
      tempo: { value: 72, from: 'file' },
      beats: { value: 16 },
      key: { value: { root: 9, mode: 'minor' }, from: 'file' },
      family: { value: 'piano' },
    })
    expect((entry as LibrarySound).doubts).toEqual([])
  })
})
