// Another program that does a piece of work for the library, such as unpacking a
// sound that is not read here. It is started by its whole path with a list of
// words, so that no shell sees the name of a file. It is ended when it takes too
// long, when it writes more than it may, and when the work is called off.

import { spawn } from 'node:child_process'
import { mkdtemp, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { isAbsolute, join } from 'node:path'

import { cleaned } from '../../library/words'
import { codeOf } from './lock'

/** A program that is on this computer. */
export interface Program {
  /** What it is called where something is said of it. */
  readonly name: string
  /** Its whole path. */
  readonly path: string
}

/** How far it may go, and how to call it off. */
export interface RunOptions {
  readonly signal?: AbortSignal
  /** The most bytes that it may answer with, or write into `into`. */
  readonly mostBytes?: number
  /** The file that it writes, for one that does not answer with what it made. */
  readonly into?: string
}

/** How it ended. */
export interface Ended {
  readonly well: boolean
  /** What it said went wrong. */
  readonly said: string
  readonly out: Uint8Array
}

/** After so long something is wrong: ten minutes of sound take it a few seconds. */
const LIMIT_SEC = 120
/** How often a file that is being written is looked at. A disk takes some hundred MB meanwhile. */
const LOOK_MS = 100

const TOO_MUCH = 'This file holds more sound than is read at once.'

/** Runs a program to its end. It is an error when it cannot be started, or had to be ended. */
export async function run(
  { name, path }: Program,
  words: readonly string[],
  { signal, mostBytes = Infinity, into }: RunOptions = {},
): Promise<Ended> {
  signal?.throwIfAborted()
  if (!isAbsolute(path)) {
    throw new Error(
      `"${path}" is not the whole path of a program, and by a part of one anybody's could be meant. Give the whole path of ${name}.`,
    )
  }
  const child = spawn(path, words, {
    // Some write a log where they are started, and this program may have been started among somebody's sounds.
    cwd: tmpdir(),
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
    end(`${name} was ended, since it was not done after ${LIMIT_SEC} seconds.`)
  }, LIMIT_SEC * 1000)
  const calledOff = () => {
    end('The work was called off.')
  }
  signal?.addEventListener('abort', calledOff)

  const lookAt = async (file: string) => {
    // It is not there before the first of it is written.
    const size = await stat(file).then(
      (found) => found.size,
      () => 0,
    )
    if (size > mostBytes) end(TOO_MUCH)
  }
  const looking = into === undefined ? undefined : setInterval(() => void lookAt(into), LOOK_MS)

  const parts: Uint8Array[] = []
  let length = 0
  child.stdout.on('data', (part: Uint8Array) => {
    length += part.length
    if (length <= mostBytes) parts.push(part)
    else end(TOO_MUCH)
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
    if (into !== undefined) await lookAt(into)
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
      `${name} could not be started at "${path}": the system says ${String(error.code)}.`,
    )
  } finally {
    clearTimeout(timer)
    clearInterval(looking)
    signal?.removeEventListener('abort', calledOff)
  }
}

/** What a program says went wrong, in one line that names no file by its path. */
export function itsWords(name: string, said: string, ...files: string[]): string {
  let line = said
    .trim()
    .split('\n')[0]
    .replace(/^(\[[^\]]*\]\s*)+/, '')
  for (const file of files) {
    line = line.replaceAll(`file:${file}`, 'the file').replaceAll(file, 'the file')
  }
  // Any other path may have spaces in it, so the rest of the line goes with it.
  line = cleaned(line.replace(/(^|[\s'"(])(file:)?([a-z]:)?[\\/].*$/i, ''), 200)
  return line === '' ? `${name} says nothing of why.` : `${name} says: ${line.replace(/\.?$/, '.')}`
}

/**
 * Does something in a folder of our own for what is temporary, which is gone
 * after it. A program gets a copy of a file there and never the file of a person,
 * and what it writes is written there.
 */
export async function inOwnFolder<T>(
  name: string,
  use: (folder: string) => Promise<T>,
): Promise<T> {
  let folder: string | undefined
  try {
    folder = await mkdtemp(join(tmpdir(), 'live-mix-'))
    return await use(folder)
  } catch (error) {
    if (!(error instanceof Error && 'syscall' in error)) throw error
    throw new Error(
      `${name} gets a copy of it, and none could be made in "${tmpdir()}": the system says ${codeOf(error)}. Look at whether that folder is there, and has room.`,
    )
  } finally {
    if (folder !== undefined) await rm(folder, { recursive: true, force: true })
  }
}
