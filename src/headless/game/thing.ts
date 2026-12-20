// One thing of a bank that a game plays: a sound, a bed, a sting, a line or a
// piece of music. It is found first, which tells what is wrong with it and
// what decides how it sounds. It is made after that, into memory. What becomes
// of its sounds is for whoever asked: a bake writes them to files, and a
// rehearsal plays them as they are.

import { type JsonObject, type JsonValue } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { type BankFile, type BankPart, type BankPhrase } from '../../game/types'
import { isId } from '../../library/entry'
import { type Issue } from '../issues'
import { type JobRun } from '../jobs'
import { type Piece } from '../piece'
import { type Problem } from '../report/types'
import { isFileName, isPlace } from '../tools/named'
import { type MusicStrength } from './gaps'

/** The rate that everything a game plays is made at. */
export const GAME_RATE = 48_000

export type ThingKind = 'sound' | 'bed' | 'sting' | 'line' | 'music'

export interface Thing {
  /** Where it stands in the bank: `sounds.door`, `ambience.night.beds.wind`. */
  readonly path: string
  readonly kind: ThingKind
  /** The names on the way to it: `door`, or `night` and `wind`. */
  readonly names: readonly string[]
  /** Whether a game plays it round and round. */
  readonly goesOn: boolean
  /** All that decides how it sounds, and nothing else of what the bank says of it. */
  readonly content: JsonValue
  /**
   * What it is made from, written so that it means the same for good: `gull@2`
   * where the bank says `gull`. Absent for a line, which is a file.
   */
  readonly kept?: string | JsonObject
  /** The recordings that are heard in it and came from elsewhere. */
  readonly uses: readonly UsedSound[]
  /** What there is to say of how it comes out that is known before, in sentences. The making says it as well. */
  readonly foretold?: readonly string[]
  /** How long it goes on by what is said of it, in seconds. Absent for a recording: that has to be read for it. */
  readonly lasts?: number
  /** Of music: its phrases and how long each is, which is known before it is made. */
  readonly phrases?: () => readonly Pick<BankPhrase, 'section' | 'seconds'>[]
  /** Of music: its layers in the order of the bank, also one that no part is in. What is said of it can name each. */
  readonly layers?: readonly string[]
  /** Of music and of a sting: the piece that it is made from. A change to it is tried on that before anybody is told of it. */
  readonly written?: WrittenPiece
  readonly make: (run?: JobRun) => Promise<MadeThing>
}

/** A piece as it is written and as it was read. */
export interface WrittenPiece {
  readonly document: JsonObject
  readonly piece: Piece
  /** Reads what a change makes of the document. Nothing comes back where something is wrong with that. */
  readonly read: (document: JsonObject) => Promise<Piece | undefined>
}

/** What is wrong with the notes of a piece, by a hash of all that it was found from. */
export type WrongFound = Readonly<Record<string, readonly Problem[]>>

/** A recording of a library or of a file. Whoever ships it has to be allowed to. */
export interface UsedSound {
  readonly id: string
  readonly name: string
  /** What its licence asks to be said wherever it is heard. */
  readonly credit?: string
}

/** A thing made into sound. */
export interface MadeThing {
  readonly sounds: readonly MadeSound[]
  /** What the baked bank has of it, once each of its sounds is a file. They stand in the order of the sounds. */
  readonly baked: (files: readonly BankFile[]) => Baked
  /** What there is to say of how it came out, in sentences. Much of it only the making shows. */
  readonly said: readonly string[]
  /** Of music: how strong it is in each phrase, layer by layer. What a dial leaves of it is read from that. */
  readonly strength?: MusicStrength
}

export interface MadeSound {
  readonly audio: PlanarAudio
  /** Whether a game plays it round and round, and its end runs into its beginning. */
  readonly round: boolean
  /** What tells its file from the others of its thing. It goes after the name of that: `_2`, `/1-verse_drums`. */
  readonly end: string
}

/** What a baked bank has of a thing, in the place of what it was made from. */
export interface Baked {
  readonly files?: BankFile[]
  readonly phrases?: BankPhrase[]
  readonly parts?: Record<string, BankPart>
  /** What a game has to turn it up by beside what the bank says, in dB. */
  readonly levelDb?: number
}

/** What a bank has of a thing that is no more than its files. It stands by itself, since one that is made on the way holds on to all that was at hand there. */
export const asFiles = (files: readonly BankFile[]): Baked => ({ files: [...files] })

/** What was found for one thing. It is absent where something is wrong, and where nothing of it is to be made. */
export interface FoundThing {
  readonly thing?: Thing
  /** Each at its place in the bank. */
  readonly issues: readonly Issue[]
  /** The piece that a change to one comes to, also where something is wrong with that. */
  readonly changed?: AtPlace
}

/** Something that is kept in a bank, with what says where. */
export type AtPlace = Pick<Thing, 'kind' | 'names' | 'kept'>

/** Of the sounds that are heard in something, those that came from elsewhere, each once. */
export function fromElsewhere(
  sounds: Iterable<{ readonly id: string; readonly name?: string; readonly credit?: string }>,
): UsedSound[] {
  const used = new Map<string, UsedSound>()
  for (const { id, name = id, credit } of sounds) {
    const isOwn = credit === undefined && !isId(id) && !isPlace(id) && !isFileName(id)
    if (!isOwn) used.set(id, { id, name, ...(credit !== undefined && { credit }) })
  }
  return [...used.values()]
}

/** Rounded as a bank says a level. */
export const inDb = (level: number): number => Number(level.toFixed(2))
