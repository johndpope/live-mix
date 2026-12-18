// Makes the things of a bank, as many at once as there are threads for, and
// says of each what whoever wrote it does not hear. What becomes of them then is
// for whoever asked: a bake writes each to files as soon as it is there, and a
// rehearsal keeps them to play.

import { type Report, reportSound } from '../report'
import { counted } from '../say'
import { type ToolHost } from '../tools/host'
import { sideBySide } from '../tools/make-sound'
import { type ToolRun } from '../tools/tool'
import { type MadeSound, type MadeThing, type Thing, type ThingKind } from './thing'

/** How much of the work each kind of thing is, beside the others. It is for whoever waits, and need not be exact. */
const WORK: Readonly<Record<ThingKind, number>> = { sound: 1, line: 1, bed: 3, sting: 5, music: 50 }

/** A thing that was made, and measured. */
export interface HeardThing extends MadeThing {
  /** How loud its loudest moment is, in LUFS. Null for silence, and for music, which was measured as a piece. */
  readonly loudest: number | null
}

export interface MakeThingsOptions extends ToolRun {
  readonly workers: ToolHost['workers']
}

/** Makes each of `things` and hands it to `take`. The first that fails ends it, and is named. */
export async function makeThings(
  things: readonly Thing[],
  { workers, signal = new AbortController().signal, onProgress }: MakeThingsOptions,
  take: (thing: Thing, made: HeardThing, signal: AbortSignal) => Promise<void> | void,
): Promise<void> {
  const whole = things.reduce((sum, { kind }) => sum + WORK[kind], 0)
  // A piece has work for every thread by itself, and takes up more memory than all the rest.
  const music = things.filter(({ kind }) => kind === 'music')
  const others = things.filter(({ kind }) => kind !== 'music')
  let [done, count] = [0, 0]
  const tell = (): void => {
    // It takes the longest as well, so whoever waits is told which one it is at.
    const now = count < others.length ? undefined : music.at(count - others.length)
    const said = `${count} of ${counted(things.length, 'thing')} made`
    onProgress?.(done / whole, now ? `${said}, now ${now.path}` : said)
  }

  const makeAll = (its: readonly Thing[], width: number): Promise<unknown> =>
    sideBySide(its.length, width, signal, async (index, ended) => {
      const thing = its[index]
      try {
        const made = await thing.make({ signal: ended })
        const report = await reportOf(thing, made.sounds, { workers, signal: ended })
        const said = [...made.said, ...(report ? heardSaid(report) : [])]
        await take(thing, { ...made, said, loudest: report?.whole.loudest ?? null }, ended)
      } catch (error) {
        // Where the whole was ended, nothing is wrong with what was being made just then.
        signal.throwIfAborted()
        const why = error instanceof Error ? error.message : String(error)
        throw new Error(`${thing.path} could not be made: ${why}`, { cause: error })
      }
      done += WORK[thing.kind]
      count += 1
      tell()
    })
  if (things.length > 0) tell()
  await makeAll(others, workers.width)
  await makeAll(music, 1)
  signal.throwIfAborted()
}

/**
 * What is measured of a thing: of the first of its variations, since all of
 * them are made to be as loud. Nothing is of music, which was measured as the
 * piece that it was made from.
 */
async function reportOf(
  { kind, path, goesOn }: Thing,
  [first]: readonly MadeSound[],
  { workers, signal }: Pick<ToolHost, 'workers'> & { readonly signal: AbortSignal },
): Promise<Report | undefined> {
  if (kind === 'music' || !first) return undefined
  const { audio, round } = first
  // One that goes on in a game and has an end is told of as that, and not for how it ends.
  const job = { audio, round: round || goesOn }
  return (await reportSound(path, job, { workers, signal })).report
}

/** What is to be said of what was measured: each problem that its report has, as a sentence. */
const heardSaid = ({ problems }: Report): string[] =>
  problems.map(({ said, how }) => {
    const sentence = `${said.charAt(0).toUpperCase()}${said.slice(1)}.`
    return how === undefined ? sentence : `${sentence} ${how}.`
  })
