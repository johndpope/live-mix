// The kinds of sound file that ffmpeg reads for the library, and those it writes
// for a game. The package neither holds the program nor needs it: where there is
// none, those files are passed over.
//
// It opens whatever the file it is given asks for: lists of other files,
// addresses, scripts of its own. So it is told what kind of file it gets, by the
// first bytes and not by the name, and reads it as that and as nothing else. A
// list of files that is dressed as an MP3 is then a broken MP3. And it is started
// by its whole path with a list of words, so that no shell sees a file's name.

import { spawn } from 'node:child_process'
import { accessSync, constants, statSync } from 'node:fs'
import { open, rm } from 'node:fs/promises'
import { delimiter, isAbsolute, join, resolve } from 'node:path'

import { flacStart } from '../../library/decode/flac'
import { readSoundHeader } from '../../library/decode/index'
import { cleaned } from '../../library/words'

/** What ffmpeg calls its reader for each kind of file that it is given. */
const READERS = { mp3: 'mp3', aac: 'aac', ogg: 'ogg', m4a: 'mov', caf: 'caf' } as const

/** What it is told of each kind of file that it writes. */
const WRITERS = {
  mp3: ['-c:a', 'libmp3lame', '-f', 'mp3'],
  ogg: ['-c:a', 'libvorbis', '-f', 'ogg'],
  m4a: ['-c:a', 'aac', '-f', 'ipod'],
  flac: ['-c:a', 'flac', '-f', 'flac'],
} as const

/** A kind of sound file that ffmpeg reads for the library. */
export type FfmpegFormat = keyof typeof READERS
/** A kind of sound file that it writes for a game. */
export type WrittenFormat = keyof typeof WRITERS

/** After so long something is wrong: ten minutes of sound take it a few seconds. */
const LIMIT_SEC = 120
/**
 * The most that comes of a second: two channels of 192,000 floats. A small file
 * can hold silence on a hundred.
 */
const MOST_BYTES_A_SEC = 2 * 192_000 * 4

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

// --- Running it --------------------------------------------------------------------------------

/** What the system calls it that went wrong. */
const codeOf = (error: unknown) =>
  error instanceof Error && 'code' in error ? String(error.code) : String(error)

interface Ended {
  readonly well: boolean
  /** What it said went wrong. */
  readonly said: string
  readonly out: Uint8Array
}

async function run(
  ffmpeg: string,
  words: readonly string[],
  signal: AbortSignal | undefined,
  mostBytes = Infinity,
): Promise<Ended> {
  signal?.throwIfAborted()
  if (!isAbsolute(ffmpeg)) {
    throw new Error(
      `"${ffmpeg}" is not the whole path of a program, and by a part of one anybody's could be meant. Give the whole path of ffmpeg.`,
    )
  }
  const always = ['-nostdin', '-v', 'error', '-protocol_whitelist', 'file,pipe']
  const child = spawn(ffmpeg, [...always, ...words], {
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  })
  let why = ''
  const end = (because: string) => {
    why = because
    child.kill('SIGKILL')
    // It may have started another, which holds on to these and is not waited for.
    child.stdout.destroy()
    child.stderr.destroy()
  }
  const timer = setTimeout(() => {
    end(`ffmpeg was ended, since it was not done after ${LIMIT_SEC} seconds.`)
  }, LIMIT_SEC * 1000)
  const calledOff = () => {
    end('The work was called off.')
  }
  signal?.addEventListener('abort', calledOff)

  const parts: Uint8Array[] = []
  let length = 0
  child.stdout.on('data', (part: Uint8Array) => {
    length += part.length
    if (length <= mostBytes) parts.push(part)
    else end('This file holds more sound than is read at once.')
  })
  let said = ''
  child.stderr.setEncoding('utf8').on('data', (text: string) => {
    if (said.length < 10_000) said += text
  })
  try {
    const code = await new Promise<number | null>((ended, failed) => {
      child.on('error', failed)
      child.on('close', ended)
    })
    signal?.throwIfAborted()
    if (why !== '') throw new Error(why)
    const out = new Uint8Array(length)
    let at = 0
    for (const part of parts) {
      out.set(part, at)
      at += part.length
    }
    return { well: code === 0, said, out }
  } catch (error) {
    if (!(error instanceof Error && 'syscall' in error && 'code' in error)) throw error
    throw new Error(
      `ffmpeg could not be started at "${ffmpeg}": the system says ${String(error.code)}.`,
    )
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', calledOff)
  }
}

/** What ffmpeg says went wrong, in one line that names no file by its path. */
function itsWords(said: string, ...files: string[]): string {
  let line = said
    .trim()
    .split('\n')[0]
    .replace(/^(\[[^\]]*\]\s*)+/, '')
  for (const file of files) {
    line = line.replaceAll(`file:${file}`, 'the file').replaceAll(file, 'the file')
  }
  // Any other path may have spaces in it, so the rest of the line goes with it.
  line = cleaned(line.replace(/(^|[\s'"(])(file:)?([a-z]:)?[\\/].*$/i, ''), 200)
  return line === '' ? 'ffmpeg says nothing of why.' : `ffmpeg says: ${line.replace(/\.?$/, '.')}`
}

/** The first sound in a file, and nothing else of it: no picture, and none of what it says of itself. */
const ONLY_SOUND = [
  ...['-map', '0:a:0', '-map_metadata', '-1', '-map_chapters', '-1'],
  // And nothing of ffmpeg's own, which would be another with each version of it.
  ...['-fflags', '+bitexact', '-flags:a', '+bitexact'],
]

/** The header of a WAV file that ffmpeg wrote. It is refused by the reader only when no sound is behind it. */
function headerOf(wav: Uint8Array, called: string) {
  try {
    return readSoundHeader(wav)
  } catch {
    throw new Error(`${called} has no sound in it.`)
  }
}

/** A limit to what is read, and how to call it off. */
export interface DecodeOptions {
  /** A sound that is longer is refused, and not cut short. */
  readonly maxSeconds: number
  readonly signal?: AbortSignal
}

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
  const start = await startOf(whole).catch((error: unknown) => {
    throw new Error(`This file could not be opened: the system says ${codeOf(error)}.`)
  })
  const kind = sniffForFfmpeg(start)
  if (!kind) {
    throw new Error(
      'This file is none of the kinds that ffmpeg reads here: MP3, AAC, OGG, M4A and CAF.',
    )
  }
  const { well, said, out } = await run(
    ffmpeg,
    [
      ...['-f', READERS[kind], '-i', `file:${whole}`, ...ONLY_SOUND],
      // A second more than is taken shows that a sound goes on.
      ...['-t', String(maxSeconds + 1), '-c:a', 'pcm_f32le', '-f', 'wav', 'pipe:1'],
    ],
    signal,
    (maxSeconds + 1) * MOST_BYTES_A_SEC,
  )
  const called = `This ${kind.toUpperCase()} file`
  if (!well) throw new Error(`${called} could not be read. ${itsWords(said, whole)}`)
  const { frames, sampleRate } = headerOf(out, called)
  if (frames > maxSeconds * sampleRate) {
    throw new Error(
      `This sound is longer than ${maxSeconds} seconds, which is the most that is read.`,
    )
  }
  return out
}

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
    const { well, said } = await run(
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
        rate.length === 0
          ? ''
          : ` It may not be able to do ${kbps} kbit/s for this sound: name another rate, or none.`
      throw new Error(
        `The ${format.toUpperCase()} file could not be written. ${itsWords(said, from, whole)}${advice}`,
      )
    }
    done = true
  } finally {
    if (!done) await rm(whole, { force: true })
  }
}
