// An instrument whose notes lie one after another in one file, as Logic and
// GarageBand keep them, and what each of them is: written down here, so that
// what should be found of it is known before anything reads it.

import { encodeWav } from '../../core/render/encode'
import { inline, type Jobs, type Workers } from '../../headless/jobs'
import { big, interleaved, little, toWhole } from '../../library/__tests__/fixtures/byte-writer'
import { cafFile } from '../../library/__tests__/fixtures/caf-writer'
import { type ExsZone, exsFile } from '../../library/__tests__/fixtures/exs-writer'
import { harmonics, hertz, RATE, tone } from '../../library/__tests__/fixtures/made-audio'
import { soundId } from '../../library/entry'
import { type SoundStretch } from '../../library/types'

/** The notes, by their MIDI numbers. */
export const NOTES = [48, 52, 55, 60, 64, 67]
/** One begins every quarter of a second, and is a fifth of one long. Both are in frames. */
export const EVERY = 11_025
export const LONG = 8_820

/** The frames of a note in the file that they all lie in. */
export const stretchAt = (i: number): SoundStretch => ({ from: i * EVERY, to: i * EVERY + LONG })

/** A sample as sixteen bits have it. */
const asWritten = (sample: number): number => toWhole(sample, 16) / 2 ** 15

/** Each note by itself, exactly as it is in the file. */
export const notesOf = (notes: readonly number[] = NOTES): Float32Array[] =>
  notes.map((note) => tone(LONG / RATE, hertz(note), harmonics(1, 3)).map((x) => asWritten(x / 2)))

/** Each note's id. */
export const idsOf = (notes?: readonly number[]): string[] =>
  notesOf(notes).map((note) => soundId([note], RATE))

/** All notes one after another, with silence between them. */
export function oneAfterAnother(notes: readonly number[] = NOTES): Float32Array {
  const all = new Float32Array(notes.length * EVERY)
  notesOf(notes).forEach((note, i) => all.set(note, i * EVERY))
  return all
}

/** The file that the notes lie in. */
export const kitSound = (notes?: readonly number[]): Uint8Array =>
  cafFile({
    channels: 1,
    data: interleaved(big(), [oneAfterAnother(notes)], (to, sample) =>
      to.whole(toWhole(sample, 16), 2),
    ),
  })

/** The instrument's own file. It names its sound by the whole path that it had when it was saved. */
export function kitFile(
  whole: string,
  zones: (i: number) => Partial<ExsZone> = () => ({}),
  frames = NOTES.length * EVERY,
): Uint8Array {
  const cut = whole.lastIndexOf('/')
  return exsFile({
    samples: [{ folder: whole.slice(0, cut), file: whole.slice(cut + 1), frames, rate: RATE }],
    zones: NOTES.map((note, i) => {
      const { from, to } = stretchAt(i)
      const its: ExsZone = { name: `Note ${note}`, root: note, keys: [note - 1, note + 1] }
      return { ...its, frames: [from, to], ...zones(i) }
    }),
  })
}

/** A sound as a WAV file of floats, which has its samples as they are. */
export const wavOf = (samples: Float32Array, sampleRate = RATE): Uint8Array =>
  new Uint8Array(encodeWav({ channels: [samples], sampleRate }, { bitDepth: 32 }))

/** What stands before the samples of a WAV file, 44 bytes: so many bytes of samples, each of `width`. */
export const wavHead = (bytes: number, rate: number, channels: number, width: number) =>
  little()
    .text('RIFF')
    .u32(36 + bytes)
    .text('WAVEfmt ')
    .u32(16)
    .u16(1)
    .u16(channels)
    .u32(rate)
    .u32(rate * channels * width)
    .u16(channels * width)
    .u16(8 * width)
    .text('data')
    .u32(bytes)
    .done()

/** What a job is given to work on. */
type JobInput = Parameters<Jobs[keyof Jobs]>[0]

/** Workers whose jobs a test holds up: it is given what a job is about, and does the job when it likes. */
export const workersThat = (
  work: (input: JobInput, job: () => Promise<unknown>) => Promise<unknown>,
  width = 1,
): Workers => ({
  width,
  // What comes of a job is settled by its name, which the test hands on as it is.
  run: (name, input, run) =>
    work(input, () => inline.run(name, input, run)) as ReturnType<Jobs[typeof name]>,
})
