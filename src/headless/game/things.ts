// All that is to be made of a bank. Every thing in it is found before any is
// made, so that whoever wrote it is told of all its mistakes at once, and of
// each where it stands.

import { type JsonObject } from '../../core/json'
import { type BankSting, type GameBank, type SoundSource } from '../../game/types'
import { inside } from '../fields'
import { type Issue, stops } from '../issues'
import { type JobRun } from '../jobs'
import { type RenderedPiece, renderPiece } from '../piece'
import { timelineOf } from '../piece/clock'
import { type ToolHost } from '../tools/host'
import { sideBySide } from '../tools/make-sound'
import { lineThing } from './line'
import { musicThing, within } from './music-thing'
import { contentOf, pieceOf, usedIn } from './piece-source'
import { type Ending, sourceOf } from './source'
import {
  asFiles,
  type AtPlace,
  type FoundThing,
  type MadeThing,
  type Thing,
  type ThingKind,
} from './thing'

export interface FindThingsOptions extends JobRun {
  /** The folder that the files of the lines are in. Left out, each says its own. */
  readonly folder?: string
}

export interface FoundThings {
  /** In the order of the bank. Those with something wrong are not among them. */
  readonly things: readonly Thing[]
  /** What is wrong, and what was mended, each at its place in the bank. */
  readonly issues: readonly Issue[]
  /** The pieces that changes to one come to, also those with something wrong: the next change goes on from that. */
  readonly changed: readonly AtPlace[]
  /** The lines that nobody has recorded yet, by their places in the bank, with what is said of each. */
  readonly missing: ReadonlyMap<string, string>
}

/** Finds everything that is to be made of a bank, as `readBank` gave it. */
export async function thingsOf(
  bank: GameBank,
  host: ToolHost,
  { folder, signal = new AbortController().signal }: FindThingsOptions = {},
): Promise<FoundThings> {
  const missing = new Map<string, string>()
  const { sounds = {}, music = {}, stings = {}, ambience = {}, lines = {} } = bank
  const asked: (() => Promise<FoundThing>)[] = [
    ...Object.entries(sounds).map(([name, its]) => {
      const about = { path: inside('sounds', name), names: [name], goesOn: its.held === true }
      return () => soundThing(its, { ...about, kind: 'sound' }, host)
    }),
    ...Object.entries(music).map(([name, its]) => async (): Promise<FoundThing> => {
      const { piece, player } = its
      // A player that the game brings makes the sound of it by itself.
      if (player !== undefined) return { issues: [] }
      if (piece !== undefined) return musicThing(name, { ...its, piece }, host)
      const isBaked = its.phrases?.some(({ files }) => files !== undefined) === true
      return { issues: isBaked ? [bakedAlready(inside('music', name), 'piece')] : [] }
    }),
    ...Object.entries(stings).map(
      ([name, its]) =>
        () =>
          stingThing(name, its, host),
    ),
    ...Object.entries(ambience).flatMap(([name, { beds = {} }]) =>
      Object.entries(beds).map(([bed, its]) => {
        const path = inside(inside(inside('ambience', name), 'beds'), bed)
        return () => soundThing(its, { path, names: [name, bed], goesOn: true, kind: 'bed' }, host)
      }),
    ),
    ...Object.entries(lines).map(([name, { file, ...its }]) => async (): Promise<FoundThing> => {
      const path = inside('lines', name)
      if (file === undefined) return { issues: [bakedAlready(path, 'file')] }
      const found = await lineThing(name, { ...its, file }, host, folder)
      if ('thing' in found) return { ...found, issues: [] }
      missing.set(path, found.missing)
      return { issues: [] }
    }),
  ]
  const found = await sideBySide(asked.length, host.workers.width, signal, (n) => asked[n]())
  return {
    things: found.flatMap(({ thing }) => thing ?? []),
    issues: found.flatMap(({ issues }) => issues),
    changed: found.flatMap(({ changed }) => changed ?? []),
    missing,
  }
}

const bakedAlready = (path: string, field: string): Issue => ({
  ...{ kind: 'wrong', path },
  message: `is baked already: it has files, and no "${field}" that they are made from. What is meant here is the bank that was baked, and not the one that came of it`,
})

type About = Pick<Thing, 'path' | 'names' | 'kind' | 'goesOn'>

async function soundThing(
  { sound, variations: wanted }: SoundSource,
  about: About,
  host: ToolHost,
): Promise<FoundThing> {
  const { path, kind, names, goesOn } = about
  if (sound === undefined) return { issues: [bakedAlready(path, 'sound')] }
  const found = await sourceOf(sound as string | JsonObject, names[names.length - 1], host)
  const issues: Issue[] = found.issues.map((issue) => ({
    ...issue,
    path: within(path, 'sound', issue.path),
  }))
  const { source, kept } = found
  if (!source || stops(issues)) return { issues }

  const { variations, uses, lasts } = source
  if (wanted !== undefined && wanted > 1 && (kind === 'bed' || variations === undefined)) {
    const why =
      kind === 'bed' ? 'a game plays one of a bed and no other' : 'it is always the same sound'
    const message = `is ${wanted}, and ${why}, so there is one of it`
    issues.push({ kind: 'mended', path: inside(path, 'variations'), message })
  }
  const count = kind === 'bed' || variations === undefined ? 1 : (wanted ?? variations)
  const endSaid = ({ round, toLoop }: Ending): string[] =>
    goesOn && !round ? [endsSaid(kind, toLoop)] : []
  return {
    issues,
    thing: {
      ...{ ...about, uses, kept, lasts, content: { sound: source.content, count, goesOn } },
      foretold: source.end ? endSaid(source.end) : [],
      make: async ({ signal = new AbortController().signal, ...run } = {}) => {
        const { variation, ...end } = await source.open()
        const all = await sideBySide(count, host.workers.width, signal, (n, ended) =>
          variation(n, { ...run, signal: ended }),
        )
        return {
          sounds: all.map((audio, n) => ({
            ...{ audio, round: goesOn && end.round, end: n === 0 ? '' : `_${n + 1}` },
          })),
          baked: asFiles,
          said: endSaid(end),
        }
      },
    },
  }
}

/** How long one that goes round is told to be, in seconds. A bed plays for minutes, and a short one is heard to come back. */
const ROUND = { bed: 20, held: 4 }

function endsSaid(kind: ThingKind, toLoop: Ending['toLoop']): string {
  const isBed = kind === 'bed'
  const next = toLoop(isBed ? ROUND.bed : ROUND.held)
  const once = isBed ? '' : ' Where it is to sound once, take "held" away and "play" it.'
  return `It is ${isBed ? 'a bed' : 'held'} and does not go round: each time it is over a game begins it again, and that is heard. ${next}${once}`
}

/** A sting under a pedal that rings on for longer than this after its last bar is told of, in seconds. */
const RINGS_LONG_SEC = 3

/** What a pedal does to a sting: the music stays back for as long as anything of it rings. */
function ringsSaid({ audio, prepared: { timeline, parts } }: RenderedPiece): string[] {
  const rings = audio.channels[0].length / audio.sampleRate - timeline.seconds
  if (rings < RINGS_LONG_SEC || !parts.some(({ played }) => played.pedal)) return []
  return [
    `It rings on for ${rings.toFixed(1)} s after its last bar, and the music stays back for all of that. It is over sooner with a "pedal" that comes up in that bar, or with none.`,
  ]
}

async function stingThing(name: string, sting: BankSting, host: ToolHost): Promise<FoundThing> {
  const path = inside('stings', name)
  const { piece: written, sound } = sting
  if (written === undefined) {
    return soundThing(sting, { path, names: [name], goesOn: false, kind: 'sting' }, host)
  }
  if (sound !== undefined) {
    const message = 'has a "sound" and a "piece", and is made of one of them'
    return { issues: [{ kind: 'wrong', path, message }] }
  }
  const found = await pieceOf(written as string | JsonObject, name, host)
  const issues = found.issues.map((issue) => ({
    ...issue,
    path: within(path, 'piece', issue.path),
  }))
  const { kept } = found
  const changed = found.changed && { kind: 'sting' as const, names: [name], kept: found.changed }
  if (!found.piece || stops(issues)) return { issues, changed }
  // It is played once, and the end of one that goes round would be laid over its beginning.
  const piece = { ...found.piece, loop: false }
  const make = async (run?: JobRun): Promise<MadeThing> => {
    const { workers, held } = host
    const rendered = await renderPiece(piece, { workers, held, onlySound: true, ...run })
    return {
      sounds: [{ audio: rendered.audio, round: false, end: '' }],
      baked: asFiles,
      said: ringsSaid(rendered),
    }
  }
  const thing: Thing = {
    ...{ path, kind: 'sting', names: [name], goesOn: false, uses: usedIn(piece), make },
    ...{ kept, content: { piece: contentOf(piece) } },
    ...{ lasts: timelineOf(piece).seconds, written: found.written && { ...found.written, piece } },
  }
  return { issues, changed, thing }
}
