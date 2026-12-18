// Gets the sounds of a game and keeps them decoded, as many as a budget of
// memory allows. Decoded sound is large: a minute of it in two channels is
// more than 20 MB, so a game cannot hold all it has. What was used longest ago
// goes first. What sounds now, and the music that plays or is wished for, is
// kept by whoever plays it and never goes.
//
// A file that cannot be had is said once, in a sentence, and not asked for
// again at once (`lost.ts`).

import { type PlanarAudio } from '../core/render/encode'
import { type Lost } from './lost'
import { reasonOf } from './report'
import { type BankFile, type SoundSource } from './types'

/** How much decoded sound is held unless the game says otherwise, in bytes. */
export const BUDGET = 96 * 2 ** 20

/** How many are loaded ahead at once. The rest waits, and leaves the line to what is wanted now. */
const AHEAD = 4

/** The most of the budget that spoken lines take: a game has thousands, and each is said once. */
const FOR_LINES = 1 / 4

/**
 * What is left of the budget to all that nobody keeps, where what is kept takes
 * the whole of it. Without it every sound would be dropped as soon as it came.
 */
export const FOR_THE_REST = 1 / 4

/** One sound somebody wants: a stretch of a file, or one variation of what is to be rendered. */
export interface Wanted {
  /** Two with the same key are the same sound. */
  readonly key: string
  /** What a message calls it: `the sound "door"`. */
  readonly name: string
  /** With nothing but its address it is taken whole. */
  readonly file?: Pick<BankFile, 'url'> & Partial<BankFile>
  readonly source?: SoundSource
  readonly variation?: number
  /** Somebody speaks in it. */
  readonly line?: boolean
}

/** The sounds of a source, one for each variation. */
export function soundsOf(kind: string, name: string, source: SoundSource): Wanted[] {
  const called = `the ${kind} "${name}"`
  if (source.files && source.files.length > 0) {
    return source.files.map((file) => fileOf(called, file))
  }
  return Array.from({ length: source.variations ?? 1 }, (_, variation) => ({
    key: `${kind} ${name} ${variation}`,
    name: called,
    source,
    variation,
  }))
}

/** The sound in one file of a bank. */
export function fileOf(called: string, file: BankFile): Wanted {
  return { key: `${file.url} ${file.start} ${file.frames}`, name: called, file }
}

/** What a decoded sound takes of the memory. */
export function bytesIn({ length, numberOfChannels }: AudioBuffer): number {
  return length * numberOfChannels * Float32Array.BYTES_PER_ELEMENT
}

export interface LoaderOptions {
  /** The folder of the bank, with a slash at its end, or nothing. */
  base: string
  load: (url: string) => Promise<ArrayBuffer>
  render?: (source: SoundSource, variation: number) => Promise<PlanarAudio>
  budgetBytes: number
  /** Where what could not be had is written down. */
  lost: Lost
  /** Told why a sound could not be had, and null when it came after all. */
  tell: (key: string, sentence: string | null) => void
}

/** The sounds of a game as they are had, kept and dropped. */
export interface Loader {
  /**
   * Decodes with `context` from here on. Whoever played on the one before is gone
   * with it, and keeps nothing any more. What could not be had may be asked for
   * again.
   */
  use(context: BaseAudioContext): void
  /** The sound, if it is here. Asking for it counts as a use of it. */
  get(wanted: Wanted): AudioBuffer | undefined
  /**
   * Has the sound, or null when it cannot be had. What is loaded `ahead` waits its turn, and what
   * somebody keeps comes before what nobody does.
   */
  load(wanted: Wanted, when?: 'now' | 'ahead'): Promise<AudioBuffer | null>
  /** Whether it could not be had a moment ago. */
  isLost(wanted: Wanted): boolean
  /** Keeps these from being dropped, whether they are here yet or not, until the function it gives is called. */
  keep(wanted: readonly Wanted[]): () => void
  /** The decoded sound that is held. */
  readonly bytes: number
  /**
   * Gives all of it back, at the end. What is still on its way is not held when it comes, and
   * nothing more is asked for.
   */
  dispose(): void
}

interface Held {
  readonly buffer: AudioBuffer
  readonly bytes: number
  readonly line: boolean
}

interface Job {
  readonly key: string
  readonly begin: () => void
  readonly done: Promise<AudioBuffer | null>
}

/** Makes a loader, which has nothing yet. */
export function createLoader(options: LoaderOptions): Loader {
  const { base, budgetBytes, lost, tell } = options
  let context: BaseAudioContext | undefined
  /** In the order they were last used. */
  const held = new Map<string, Held>()
  const keepers = new Map<string, number>()
  const jobs = new Map<string, Job>()
  let waiting: Job[] = []
  let ahead = 0
  let isOver = false

  // ---------------------------------------------------------------- what is held

  const bytesOf = (those: (key: string, each: Held) => boolean): number => {
    let bytes = 0
    for (const [key, each] of held) if (those(key, each)) bytes += each.bytes
    return bytes
  }

  const shed = (): void => {
    const isLoose = (key: string): boolean => !keepers.has(key)
    for (const [key, each] of held) {
      if (bytesOf((_, { line }) => line) <= budgetBytes * FOR_LINES) break
      if (each.line && isLoose(key)) held.delete(key)
    }
    for (const key of held.keys()) {
      if (bytesOf(() => true) <= budgetBytes) break
      if (bytesOf(isLoose) <= budgetBytes * FOR_THE_REST) break
      if (isLoose(key)) held.delete(key)
    }
  }

  const get = ({ key }: Wanted): AudioBuffer | undefined => {
    const found = held.get(key)
    if (!found) return undefined
    held.delete(key)
    held.set(key, found)
    return found.buffer
  }

  const isLost = ({ key }: Wanted): boolean => lost.has(key)

  // ---------------------------------------------------------------- how one is had

  const fetched = async ({ file, source, variation = 0 }: Wanted): Promise<AudioBuffer> => {
    if (!context) throw new Error('there is nothing here to play it with')
    if (file) {
      try {
        const data = await options.load(base + file.url)
        // Another context may be here by now, and that one is to play it.
        return cut(context, await context.decodeAudioData(data), file)
      } catch (error) {
        throw new Error(`its file ${file.url} could not be read (${reasonOf(error)})`)
      }
    }
    if (!source || !options.render) {
      throw new Error('it has no files, and nothing was handed in that renders it')
    }
    const { channels, sampleRate } = await options.render(source, variation)
    const buffer = context.createBuffer(channels.length, channels[0].length, sampleRate)
    channels.forEach((samples, c) => buffer.copyToChannel(samples as Samples, c))
    return buffer
  }

  const jobFor = (wanted: Wanted): Job => {
    const { key, name, line = false } = wanted
    let begin = (): void => {}
    const begun = new Promise<void>((resolve) => {
      begin = resolve
    })
    const done = begun
      .then(() => fetched(wanted))
      .then(
        (buffer) => {
          if (!isOver) held.set(key, { buffer, bytes: bytesIn(buffer), line })
          shed()
          lost.forget(key)
          tell(key, null)
          return buffer
        },
        (error: unknown) => {
          lost.add(key)
          tell(
            key,
            `${name[0].toUpperCase()}${name.slice(1)} could not be had: ${reasonOf(error)}.`,
          )
          return null
        },
      )
      .finally(() => jobs.delete(key))
    return { key, begin, done }
  }

  const goOn = (): void => {
    while (ahead < AHEAD) {
      // The music that is wished for is kept from then on. What was only made ready before it waits.
      const next = waiting.find(({ key }) => keepers.has(key)) ?? waiting.at(0)
      if (!next) return
      waiting = waiting.filter((each) => each !== next)
      ahead += 1
      next.begin()
      void next.done.then(() => {
        ahead -= 1
        goOn()
      })
    }
  }

  return {
    use(next) {
      context = next
      keepers.clear()
      lost.clear()
    },
    get,
    isLost,
    load(wanted, when = 'now') {
      if (isOver) return Promise.resolve(null)
      const here = get(wanted)
      if (here) return Promise.resolve(here)
      if (isLost(wanted)) return Promise.resolve(null)
      let job = jobs.get(wanted.key)
      if (!job) {
        job = jobFor(wanted)
        jobs.set(wanted.key, job)
        if (when === 'ahead') waiting.push(job)
      }
      // One that waits its turn and is wanted now after all begins here as well.
      if (when === 'now') job.begin()
      goOn()
      return job.done
    },
    keep(wanted) {
      const keys = new Set(wanted.map(({ key }) => key))
      for (const key of keys) keepers.set(key, (keepers.get(key) ?? 0) + 1)
      return () => {
        for (const key of keys) {
          const left = (keepers.get(key) ?? 0) - 1
          if (left > 0) keepers.set(key, left)
          else keepers.delete(key)
        }
        keys.clear()
        shed()
      }
    },
    get bytes() {
      return bytesOf(() => true)
    },
    dispose() {
      isOver = true
      waiting = []
      held.clear()
    },
  }
}

type Samples = Float32Array<ArrayBuffer>

/**
 * The stretch of `decoded` the sound lies in. The bank counts it at the rate of
 * the file, and a browser decodes to the rate it plays at. What the bank says
 * need not be so: a file that is shorter ends where it ends.
 */
function cut(
  context: BaseAudioContext,
  decoded: AudioBuffer,
  { start = 0, frames, sampleRate = decoded.sampleRate }: NonNullable<Wanted['file']>,
): AudioBuffer {
  if (frames === undefined) return decoded
  const scale = decoded.sampleRate / sampleRate
  const from = Math.round(start * scale)
  const length = Math.min(Math.round(frames * scale), decoded.length - from)
  if (length < 1) throw new Error(`there is no sound in it from frame ${start} on`)
  if (length === decoded.length) return decoded
  const made = context.createBuffer(decoded.numberOfChannels, length, decoded.sampleRate)
  for (let c = 0; c < decoded.numberOfChannels; c += 1) {
    made.copyToChannel(decoded.getChannelData(c).subarray(from, from + length), c)
  }
  return made
}
