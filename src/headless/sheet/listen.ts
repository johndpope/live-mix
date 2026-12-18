// What has to be listened to before a sheet can be written: what the
// recordings of a piece play, and what the keys of its instruments sound. The
// workers do it side by side. A piece is made again and again with little
// changed, so what was found out is held for the next time, beside the renders
// that are held for the same reason.

import { type JobRun, type Workers } from '../jobs'
import { type HeldRenders } from '../piece'
import { type TakeRead } from './recorded'
import { type KeyStruck } from './types'

/** Something to be found out. Two with the same key have the same answer. */
export interface Ask<T> {
  readonly key: string
  readonly find: () => Promise<T>
}

/** What was found out so far, by the keys of what asked for it. */
export interface Found {
  readonly takes: Map<string, readonly TakeRead[]>
  readonly keys: Map<string, KeyStruck>
}

export interface ListenOptions extends Pick<JobRun, 'signal'> {
  readonly workers: Workers
}

/** The most answers of a kind that are held for the next time: those of some twenty pieces. */
const MOST = 2000

const beside = new WeakMap<HeldRenders, Found>()

/** What was found out for the pieces whose renders are held there. */
export function foundBeside(held: HeldRenders): Found {
  const found = beside.get(held) ?? { takes: new Map(), keys: new Map() }
  beside.set(held, found)
  return found
}

/** Finds out what is not in `held` yet, each once, and answers with what looks an answer up. */
export async function listen<T>(
  asks: readonly Ask<T>[],
  held: Map<string, T>,
  { workers, signal }: ListenOptions,
): Promise<(ask: Ask<T>) => T> {
  const answers = new Map<string, T>()
  const missing = new Map<string, Ask<T>>()
  for (const ask of asks) {
    const answer = held.get(ask.key)
    if (answer === undefined) missing.set(ask.key, ask)
    else answers.set(ask.key, answer)
  }
  const waiting = [...missing.values()]
  const work = async (): Promise<void> => {
    for (let ask = waiting.shift(); ask; ask = waiting.shift()) {
      signal?.throwIfAborted()
      answers.set(ask.key, await ask.find())
    }
  }
  try {
    await Promise.all(Array.from({ length: workers.width }, work))
  } finally {
    // Where one of them went wrong the others begin nothing more.
    waiting.length = 0
    keep(answers, held)
  }
  return ({ key }) => {
    const answer = answers.get(key)
    if (answer === undefined) throw new Error(`live-mix: nobody asked for ${key}`)
    return answer
  }
}

/** Holds what was asked for last, and lets go of what nobody has asked for in the longest time. */
function keep<T>(answers: ReadonlyMap<string, T>, held: Map<string, T>): void {
  for (const [key, answer] of answers) {
    held.delete(key)
    held.set(key, answer)
  }
  for (const key of held.keys()) {
    if (held.size <= MOST) return
    held.delete(key)
  }
}
