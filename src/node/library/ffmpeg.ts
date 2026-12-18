// The kinds of sound file that ffmpeg reads for the library, and those it writes
// for a game. The package neither holds the program nor needs it: where there is
// none, those files are passed over.
//
// It opens whatever the file it is given asks for: lists of other files,
// addresses, scripts of its own. So it is told what kind of file it gets, by the
// first bytes and not by the name, and reads it as that and as nothing else. A
// list of files that is dressed as an MP3 is then a broken MP3. And it is started
// by its whole path with a list of words, so that no shell sees a file's name.

import { accessSync, constants, statSync } from 'node:fs'
import { open, rm } from 'node:fs/promises'
import { delimiter, join, resolve } from 'node:path'

import { flacStart } from '../../library/decode/flac'
import { MOST_OF_A_SOUND, readSoundHeader } from '../../library/decode/index'
import { codeOf } from './lock'
import { type Ended, itsWords, run } from './program'

/** What ffmpeg calls its reader for each kind of file that it is given. */
const READERS = { mp3: 'mp3', aac: 'aac', ogg: 'ogg', m4a: 'mov', caf: 'caf' } as const

/** What it is told of each kind of file that it writes. */
const WRITERS = {
  mp3: ['-c:a', 'libmp3lame', '-f', 'mp3'],
  ogg: ['-c:a', 'libvorbis', '-f', 'ogg'],
  m4a: ['-c:a', 'aac', '-f', 'ipod'],
  flac: ['-c:a', 'flac', '-f', 'flac'],
  // It has one of its own for Opus as well, which it calls an experiment.
  webm: ['-c:a', 'libopus', '-f', 'webm'],
} as const

/** A kind of sound file that ffmpeg reads for the library. */
export type FfmpegFormat = keyof typeof READERS
/** A kind of sound file that it writes for a game. */
export type WrittenFormat = keyof typeof WRITERS

/** A limit to what is read, and how to call it off. */
export interface DecodeOptions {
  /** A sound that is longer is refused, and not cut short. */
  readonly maxSeconds: number
  readonly signal?: AbortSignal
}

/** A program that unpacks sound files of kinds that are not read here. */
export interface Decoder {
  readonly name: 'ffmpeg' | 'afconvert'
  /** The kinds that it is given. */
  readonly reads: ReadonlySet<FfmpegFormat>
  /**
   * The sound in a file, as a WAV file of 32 bit floats. Every error is a
   * sentence about the file that names no path.
   */
  decode(file: string, options: DecodeOptions): Promise<Uint8Array>
}

/**
 * The most that comes of a second: two channels of 192,000 floats. A small file
 * can hold silence on a hundred.
 */
const MOST_BYTES_A_SEC = 2 * 192_000 * 4
/** All that a library takes of one sound, with room for a header. */
const MOST_BYTES = 4 * MOST_OF_A_SOUND + 2 ** 16

/** The most that a decoder may write for a sound. A second more than is taken shows that one goes on. */
export const mostBytesFor = (maxSeconds: number): number =>
  Math.min((maxSeconds + 1) * MOST_BYTES_A_SEC, MOST_BYTES)

// --- Finding it ---------------------------------------------------------------------------------

/**
 * Where two of the programs that install others put it on a Mac, and where one
 * puts what it builds itself. A program that is started from the desktop there
 * has a `PATH` with none of them.
 */
const ELSEWHERE = ['/opt/homebrew/bin', '/usr/local/bin', '/opt/local/bin']

/**
 * The whole path of ffmpeg, or null when this computer has none. A folder that
 * is not named in full is passed over: it is another one with every folder that
 * is gone to, and anybody's program could lie in it. On Windows those of a Mac
 * go by the same rule, since they name no drive.
 */
export function findFfmpeg(
  env: NodeJS.ProcessEnv = process.env,
  elsewhere: readonly string[] = ELSEWHERE,
): string | null {
  const name = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg'
  for (const folder of [...(env.PATH ?? '').split(delimiter), ...elsewhere]) {
    const path = join(folder, name)
    if (resolve(path) !== path) continue
    try {
      accessSync(path, constants.X_OK)
      if (statSync(path).isFile()) return path
    } catch {
      // It is not there, or may not be started.
    }
  }
  return null
}

// --- Telling it what it gets --------------------------------------------------------------------

/**
 * The kind of a sound file that ffmpeg is needed for, by its first bytes, or
 * undefined when it is none that is handed to it.
 */
export function sniffForFfmpeg(bytes: Uint8Array): FfmpegFormat | undefined {
  const tagAt = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4))
  if (tagAt(0) === 'OggS') return 'ogg'
  if (tagAt(0) === 'caff') return 'caf'
  if (tagAt(4) === 'ftyp') return 'm4a'
  const start = flacStart(bytes)
  // The tag at the front can hold a picture, and go on past what was read.
  if (start === undefined) return 'mp3'
  const [sync, kind, rates] = bytes.subarray(start, start + 3)
  if (sync === 0xff && (kind & 0xf6) === 0xf0) return 'aac'
  if (start > 0) return 'mp3'
  // A frame of an MP3 says which version and layer it is of, how fast it runs
  // and how often it was sampled. Each has a value that no frame may have, and
  // the first layer is left out: a text in UTF-16 begins as that does.
  const isFrame =
    bytes.length >= 4 &&
    sync === 0xff &&
    (kind & 0xe0) === 0xe0 &&
    ((kind >> 3) & 3) !== 1 &&
    [1, 2].includes((kind >> 1) & 3) &&
    rates >> 4 !== 15 &&
    ((rates >> 2) & 3) !== 3
  return isFrame ? 'mp3' : undefined
}

/** As much of a file as it takes to tell its kind, which is behind the tag where it has one. */
async function startOf(file: string): Promise<Uint8Array> {
  const from = await open(file)
  try {
    for (let most = 2 ** 16; ; most *= 2) {
      const { buffer, bytesRead } = await from.read(new Uint8Array(most), { position: 0 })
      const start = buffer.subarray(0, bytesRead)
      if (bytesRead < most || flacStart(start) !== undefined) return start
    }
  } finally {
    await from.close()
  }
}

/** The kind of a file that a program is to read, or an error when that is none it is given. */
export async function formatOf(
  file: string,
  program: string,
  reads: readonly FfmpegFormat[],
): Promise<FfmpegFormat> {
  const start = await startOf(file).catch((error: unknown) => {
    throw new Error(`This file could not be opened: the system says ${codeOf(error)}.`)
  })
  const kind = sniffForFfmpeg(start)
  if (kind && reads.includes(kind)) return kind
  const names = reads.map((each) => each.toUpperCase())
  throw new Error(
    `This file is none of the kinds that ${program} reads here: ${names.slice(0, -1).join(', ')} and ${names.slice(-1).join()}.`,
  )
}

// --- Reading what it makes ------------------------------------------------------------------------

/** What a decoder made of a file, unless there is nothing in it or it goes on for too long. */
export function soundIn(wav: Uint8Array, called: string, maxSeconds: number): Uint8Array {
  let header
  try {
    header = readSoundHeader(wav)
  } catch {
    // The reader refuses what a decoder wrote only when no sound is in it.
    throw new Error(`${called} has no sound in it.`)
  }
  if (header.frames > maxSeconds * header.sampleRate) {
    throw new Error(
      `This sound is longer than ${maxSeconds} seconds, which is the most that is read.`,
    )
  }
  return wav
}

// --- Running it --------------------------------------------------------------------------------

/** Has ffmpeg do something. It asks nobody, and opens files and no addresses. */
function ffmpegDo(
  path: string,
  words: readonly string[],
  signal?: AbortSignal,
  mostBytes?: number,
): Promise<Ended> {
  const always = ['-nostdin', '-v', 'error', '-protocol_whitelist', 'file,pipe']
  return run({ name: 'ffmpeg', path }, [...always, ...words], { signal, mostBytes })
}

/** The first sound in a file, and nothing else of it: no picture, and none of what it says of itself. */
const ONLY_SOUND = [
  ...['-map', '0:a:0', '-map_metadata', '-1', '-map_chapters', '-1'],
  // And nothing of ffmpeg's own, which would be another with each version of it.
  ...['-fflags', '+bitexact', '-flags:a', '+bitexact'],
]

/**
 * The sound in a file that only ffmpeg reads, as a WAV file of 32 bit floats.
 * Every error is a sentence about the file that names no path.
 */
export async function decodeWith(
  ffmpeg: string,
  file: string,
  { maxSeconds, signal }: DecodeOptions,
): Promise<Uint8Array> {
  const whole = resolve(file)
  const kind = await formatOf(whole, 'ffmpeg', Object.keys(READERS) as FfmpegFormat[])
  const { well, said, out } = await ffmpegDo(
    ffmpeg,
    [
      ...['-f', READERS[kind], '-i', `file:${whole}`, ...ONLY_SOUND],
      ...['-t', String(maxSeconds + 1), '-c:a', 'pcm_f32le', '-f', 'wav', 'pipe:1'],
    ],
    signal,
    mostBytesFor(maxSeconds),
  )
  const called = `This ${kind.toUpperCase()} file`
  if (!well) throw new Error(`${called} could not be read. ${itsWords('ffmpeg', said, whole)}`)
  return soundIn(out, called, maxSeconds)
}

/** ffmpeg as a decoder, by its whole path. */
export const ffmpegAt = (path: string): Decoder => ({
  name: 'ffmpeg',
  reads: new Set(Object.keys(READERS) as FfmpegFormat[]),
  decode: (file, options) => decodeWith(path, file, options),
})

/** What to write, and how to call it off. */
export interface EncodeOptions {
  readonly format: WrittenFormat
  /** How many kilobits a second of it may take. The format's usual rate when nothing is said, and no matter to FLAC. */
  readonly kbps?: number
  readonly signal?: AbortSignal
}

/**
 * Writes a WAV file as another kind, to a path where no file is yet. When that
 * fails, no part of a file is left there.
 */
export async function encodeWith(
  ffmpeg: string,
  wavFile: string,
  to: string,
  { format, kbps, signal }: EncodeOptions,
): Promise<void> {
  const from = resolve(wavFile)
  const whole = resolve(to)
  try {
    await (await open(whole, 'wx')).close()
  } catch (error) {
    const code = codeOf(error)
    throw new Error(
      code === 'EEXIST'
        ? `There is a file at "${whole}" already, and none is written over. Give another name.`
        : `No file can be made at "${whole}": the system says ${code}. Look at whether its folder is there, and whether this program may write in it.`,
    )
  }
  let done = false
  try {
    const rate = kbps === undefined || format === 'flac' ? [] : ['-b:a', `${kbps}k`]
    const { well, said } = await ffmpegDo(
      ffmpeg,
      [
        ...['-f', 'wav', '-i', `file:${from}`, ...ONLY_SOUND],
        // Over the empty file that was made to hold the name.
        ...[...rate, ...WRITERS[format], '-y', `file:${whole}`],
      ],
      signal,
    )
    if (!well) {
      // The range of the one for OGG depends on the sound, and it says nothing of that.
      const advice =
        rate.length === 0 || format !== 'ogg'
          ? ''
          : ` It may not be able to do ${kbps} kbit/s for this sound: name another rate, or none.`
      throw new Error(
        `The ${format.toUpperCase()} file could not be written. ${itsWords('ffmpeg', said, from, whole)}${advice}`,
      )
    }
    done = true
  } finally {
    if (!done) await rm(whole, { force: true })
  }
}
