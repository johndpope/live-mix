// Makes the things of a bank, as many at once as there are threads for, and
// says of each what whoever wrote it does not hear. What becomes of them then is
// for whoever asked: a bake writes each to files as soon as it is there, and a
// rehearsal keeps them to play. What was made is held in memory for as long as
// there is room for it, so that the next round makes only what is another.

import { canonicalJson } from '../../core/json'
import { HeldRenders } from '../piece/held'
import { asMade, type Report, reportSound } from '../report'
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

export interface MakeThingsOptions extends ToolRun, Pick<ToolHost, 'workers'> {
  /** Where what was made is held. Nothing is there from before unless given. */
  readonly held?: HeldRenders
}

/** How many things were made, and how many were there from before. */
export interface HowMade {
  readonly made: number
  readonly there: number
}

/** The same in a sentence. Whoever waited wants to know what the next round will take. */
export function howMadeSaid({ made, there }: HowMade): string {
  const all = made + there
  const was = (count: number): string => `${count} ${count === 1 ? 'was' : 'were'}`
  if (there === 0) return `${counted(all, 'thing')} ${all === 1 ? 'was' : 'were'} made for it.`
  if (made === 0) return `Nothing had to be made for it: ${was(all)} there from before.`
  return `Of its ${counted(all, 'thing')} ${was(made)} made, and ${was(there)} there from before.`
}

/**
 * What a thing is held under: all that decides how it sounds and what is said of
 * it. Beside its content that is what a sentence can name of it. The program is
 * one and the same for as long as it holds anything.
 */
const keyOf = ({ kind, content, kept, layers }: Thing): string => {
  const named = typeof kept === 'string' ? kept : null
  return JSON.stringify(canonicalJson([kind, named, [...(layers ?? [])], content]))
}

/** Whether what is made of a thing is there from before. */
export const isHeld = (thing: Thing, held: HeldRenders): boolean => held.has(keyOf(thing))

/** Makes each of `things` and hands it to `take`. The first that fails ends it, and is named. */
export async function makeThings(
  things: readonly Thing[],
  {
    workers,
    held = new HeldRenders(),
    signal = new AbortController().signal,
    onProgress,
  }: MakeThingsOptions,
  take: (thing: Thing, made: HeardThing, signal: AbortSignal) => Promise<void> | void,
): Promise<HowMade> {
  const whole = things.reduce((sum, { kind }) => sum + WORK[kind], 0)
  // What is there comes first, or what is made would push it out where there is little room.
  const [there, missing] = [true, false].map((is) =>
    things.filter((thing) => isHeld(thing, held) === is),
  )
  // A piece has work for every thread by itself, and takes up more memory than all the rest.
  const music = missing.filter(({ kind }) => kind === 'music')
  const others = missing.filter(({ kind }) => kind !== 'music')
  const keys = things.map(keyOf)
  const isNew = new Set<string>()
  let [done, count] = [0, 0]
  const tell = (): void => {
    // It takes the longest as well, so whoever waits is told which one it is at.
    const before = things.length - music.length
    const now = count < before ? undefined : music.at(count - before)
    const said = `${count} of ${counted(things.length, 'thing')} made`
    onProgress?.(done / whole, now ? `${said}, now ${now.path}` : said)
  }

  const makeAll = (its: readonly Thing[], width: number): Promise<unknown> =>
    sideBySide(its.length, width, signal, async (index, ended) => {
      const thing = its[index]
      const make = async (): Promise<HeardThing> => {
        const { said, ...made } = await thing.make({ signal: ended })
        const report = await reportOf(thing, made.sounds, { workers, signal: ended })
        // The stretches of a piece are wanted again only where that piece is another, and all else of
        // this round in the next one. So they are the first to go.
        if (thing.kind === 'music' || thing.kind === 'sting') held.use(keys)
        const all = [...said, ...(report ? heardSaid(report) : [])]
        return { ...made, said: all, loudest: report?.whole.loudest ?? null }
      }
      try {
        const key = keyOf(thing)
        const its = await held.once(key, make, bytesOf, ended)
        if (its.isNew) isNew.add(key)
        await take(thing, its.made, ended)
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
  await makeAll(there, workers.width)
  await makeAll(others, workers.width)
  await makeAll(music, 1)
  signal.throwIfAborted()
  // What is in the bank twice, such as the wind of two places, was made once for both of them.
  const made = things.filter((thing) => isNew.has(keyOf(thing))).length
  return { made, there: things.length - made }
}

/** What a made thing takes up: its sound, and what is written of it, which is all there is of music that is played live. */
function bytesOf({ sounds, baked, said }: HeardThing): number {
  // A line is a stretch of the recording that it was cut from, and all of that stays with it.
  const buffers = new Set(sounds.flatMap(({ audio }) => audio.channels.map(({ buffer }) => buffer)))
  const written = JSON.stringify([baked([]), said])
  return [...buffers].reduce((sum, { byteLength }) => sum + byteLength, 2 * written.length)
}

/**
 * What is measured of a thing: of the first of its variations, since all of
 * them are made to be as loud. Nothing is of music, which was measured as the
 * piece that it was made from.
 */
async function reportOf(
  { kind, path, goesOn, content }: Thing,
  [first]: readonly MadeSound[],
  { workers, signal }: Pick<ToolHost, 'workers'> & { readonly signal: AbortSignal },
): Promise<Report | undefined> {
  if (kind === 'music' || !first) return undefined
  const { audio, round } = first
  // One that goes on in a game and has an end is told of as that, and not for how it ends.
  const job = { audio, round: round || goesOn }
  return asMade((await reportSound(path, job, { workers, signal })).report, content)
}

/** What is to be said of what was measured: each problem that its report has, as a sentence. */
const heardSaid = ({ problems }: Report): string[] =>
  problems.map(({ said, how }) => {
    const sentence = `${said.charAt(0).toUpperCase()}${said.slice(1)}.`
    return how === undefined ? sentence : `${sentence} ${how}.`
  })
