// What a reel and a trial are kept with. The document lies beside the sound,
// and whoever reads the answers reads it for what each number was. What a
// blind reel was made of is no part of its document, because a model that
// knows it would lead the person who listens. It is kept with the records, and
// is told once each place has an answer.

import { isJsonObject, type JsonObject } from '../../core/json'
import { type Role } from '../piece'
import { soundAsItComes } from '../piece/sounds'
import { type Moment, type ProblemCode, type RemarkCode } from '../report'
import { messageOf } from '../say'
import { recordOf, type Records } from '../tools/records'
import { type KeptWork } from '../tools/works'
import { type Instead } from './passages'
import { type HeardKind, kindNamed } from './spoken-of'

// --- A reel ------------------------------------------------------------------------------------

/** A place of a reel. One of a blind reel has its number and the question that all of them have. */
export interface ReelPlace {
  /** From 1. As many ticks come before it. */
  readonly number: number
  /** What the person is asked. "Yes" agrees with the report. */
  readonly question: string
  /** When what is asked about is heard in the piece, and what the report calls it. */
  readonly at?: Moment
  readonly code?: ProblemCode | RemarkCode
  /** The seconds of the piece that are cut out for it. They begin a little before that. */
  readonly cut?: Pick<Moment, 'seconds' | 'lasts'>
  /** It only came near to that, and the report does not say it. A yes means that the report missed it. */
  readonly near?: true
}

/** What a reel was cut from, as that was when the reel was made. Another one can have its name later on. */
export interface CutFrom {
  readonly kind: HeardKind
  /**
   * What tells it from another one of its name: the digest of its document, and
   * for what was not made here what it is known by wherever it lies.
   */
  readonly digest?: string
}

export interface ReelDocument {
  readonly title: string
  /** What it was cut from: `harbour-at-six@2`. */
  readonly of: string
  /** Which one of that name it was. Absent for a reel from before it said that. */
  readonly cutFrom?: CutFrom
  readonly blind?: true
  /** Of the piece, of what was asked for and of what was drawn, which tells a blind one from another that has its name. */
  readonly digest?: string
  readonly places: readonly ReelPlace[]
}

/** What a place of a blind reel was. */
export interface ReelTruth {
  readonly number: number
  /** When what was found is heard in the piece, and for the others when the place is. */
  readonly at: Moment
  /** The seconds of the piece that are cut out for what was found. They begin a little before that. */
  readonly cut?: Pick<Moment, 'seconds' | 'lasts'>
  /** Spoilt on purpose, one in which nothing was found, or one that the report speaks of. */
  readonly what: 'spoilt' | 'clean' | 'found'
  /** What was done to it, or what the report says there. */
  readonly said?: string
  /** What the report calls it, where it was found. */
  readonly code?: ProblemCode | RemarkCode
  /** The fault by its name, how strong it was, and what that counts. */
  readonly fault?: string
  readonly strength?: number
  readonly unit?: string
  /**
   * What the report says of the very seconds that were spoilt, by its codes, so
   * that a yes can be about that. Absent where that is nothing, and for a reel
   * from before this was kept.
   */
  readonly saidThere?: readonly (ProblemCode | RemarkCode)[]
}

/** What is kept of every reel, by which the blind ones are counted, and the truth of a blind one. */
export interface ReelRecord {
  /** `reel-of-harbour-at-six@1`. */
  readonly name: string
  readonly of: string
  readonly blind: boolean
  /** When it was made, as an ISO date. */
  readonly when: string
  readonly truth?: readonly ReelTruth[]
  /** What the report says of all of the piece, or of all that a part plays, and of no place. */
  readonly everywhere?: readonly string[]
}

// --- A trial -----------------------------------------------------------------------------------

export interface TrialSound {
  /** From 1. As many ticks come before it. */
  readonly number: number
  /** What finds it again, and the preset it was heard with where it has one. */
  readonly id: string
  readonly preset?: string
  /** For a file, whose id is its place, what it is known by wherever it lies: the id that a library gives it. */
  readonly content?: string
  /** For something that was made here, what it was made from. Another one can have its name by now. */
  readonly digest?: string
  readonly name: string
}

/**
 * A sound with the preset that it was heard with. As it comes an instrument is
 * one of its presets, and all else that tells of it calls it by that. A trial
 * that was kept before may not say which one it is.
 */
export function withItsPreset(sound: TrialSound): TrialSound {
  const { id, name } = sound
  const preset = sound.preset === undefined ? soundAsItComes(id) : undefined
  return preset === undefined ? sound : { ...sound, preset, name: `${name}: ${preset}` }
}

/**
 * The sound of a trial that some digits mean: the one with this number. Files
 * are often called "01" and "02", and what begins with a zero is each sound that
 * is called just that, where there is one.
 */
export function numberedIn(sounds: readonly TrialSound[], digits: string): readonly TrialSound[] {
  const called = digits.startsWith('0') ? sounds.filter(({ name }) => name === digits) : []
  return called.length > 0 ? called : sounds.filter(({ number }) => number === Number(digits))
}

/** A sound of a trial as it was heard: where it is in the file, and what was measured of it. */
export interface HeardSound {
  readonly number: number
  /** In seconds from the start of the file. */
  readonly from: number
  readonly to: number
  /** How far its highest peak lies over its loudness, in dB. Null for one that makes no sound. */
  readonly overLoudness: number | null
  /** What was done so that it could be played, and what was found of it, a sentence each. */
  readonly said: readonly string[]
}

/** What came of a trial. With it a trial is told again, and nothing is rendered for that. */
export interface TrialHeard {
  /** How loud each of its sounds is, in LUFS. Null where none of them makes a sound. */
  readonly loudness: number | null
  /** As many as were tried, in their order. */
  readonly sounds: readonly HeardSound[]
}

export interface TrialDocument {
  readonly title: string
  /** What all of them were heard as. */
  readonly as: Role
  readonly tempo?: number
  readonly key?: string
  readonly sounds: readonly TrialSound[]
  /** Who played along in place of what was rejected. Absent where that was nothing. */
  readonly instead?: Instead
  readonly heard?: TrialHeard
}

// --- Written and read ----------------------------------------------------------------------------

/** The document of a reel or a trial, as a work is kept with it. */
export const asDocument = (its: ReelDocument | TrialDocument): JsonObject =>
  its as unknown as JsonObject

type Its = Pick<KeptWork, 'kind' | 'document'>

/** Whether each of a list has a number, and a text under each of these names. */
const areAll = (list: unknown, ...texts: readonly string[]): boolean =>
  Array.isArray(list) &&
  list.every(
    (each) =>
      isJsonObject(each) &&
      typeof each.number === 'number' &&
      texts.every((name) => typeof each[name] === 'string'),
  )

/** What a reel asks. Undefined for what is none, or was changed so that it asks nothing any more. */
export const readReel = ({ kind, document }: Its): ReelDocument | undefined =>
  kind === 'reel' && typeof document.of === 'string' && areAll(document.places, 'question')
    ? (document as unknown as ReelDocument)
    : undefined

/**
 * What is known of what a reel was cut from. One from before it said that says
 * no more of it than the name does, and neither does one in which it was changed.
 */
export function cutFromIn({ of, cutFrom }: ReelDocument): Partial<CutFrom> {
  const its: unknown = cutFrom
  const isSaid =
    isJsonObject(its) &&
    typeof its.kind === 'string' &&
    ['string', 'undefined'].includes(typeof its.digest)
  return cutFrom && isSaid ? cutFrom : { kind: kindNamed(of) }
}

/** What was tried in a trial. Undefined for what is none, or does not say it any more. */
export const readTrial = ({ kind, document }: Its): TrialDocument | undefined =>
  kind === 'trial' && areAll(document.sounds, 'id', 'name')
    ? (document as unknown as TrialDocument)
    : undefined

const isNumber = (value: unknown): value is number => typeof value === 'number'

/** What came of a trial. Undefined where its document does not say it any more of each of its sounds. */
export function heardIn(trial: TrialDocument): TrialHeard | undefined {
  const heard: unknown = trial.heard
  if (!isJsonObject(heard) || !areAll(heard.sounds)) return undefined
  const { loudness, sounds } = heard as unknown as TrialHeard
  const isWhole = sounds.every(
    ({ from, to, overLoudness, said }) =>
      isNumber(from) &&
      isNumber(to) &&
      (overLoudness === null || isNumber(overLoudness)) &&
      Array.isArray(said) &&
      said.every((each) => typeof each === 'string'),
  )
  return isWhole &&
    sounds.length === trial.sounds.length &&
    (loudness === null || isNumber(loudness))
    ? { loudness, sounds }
    : undefined
}

/** A reel as its record is found by. */
type Named = Pick<KeptWork, 'name' | 'document'>

export const keepReel = (records: Records, reel: Named, its: ReelRecord): Promise<void> =>
  records.keep('reels', recordOf(reel), its as unknown as JsonObject)

const asReel = (record: JsonObject | undefined): ReelRecord | undefined =>
  record &&
  typeof record.name === 'string' &&
  typeof record.blind === 'boolean' &&
  (record.truth === undefined || areAll(record.truth))
    ? (record as unknown as ReelRecord)
    : undefined

/** What was kept of a reel, or undefined where nothing is known of it any more. */
export const reelRecord = async (records: Records, reel: Named): Promise<ReelRecord | undefined> =>
  asReel(await records.get('reels', recordOf(reel)))

/** What is known of a reel, for whoever takes an answer to it in any case. */
export interface ReelKnown {
  /** What was kept of it when it was made. Absent where nothing is known of that any more. */
  readonly record?: ReelRecord
  /** Why that cannot be read, where it is still there. */
  readonly unread?: string
}

export async function reelKnown(records: Records, reel: Named): Promise<ReelKnown> {
  try {
    return { record: await reelRecord(records, reel) }
  } catch (error) {
    return { unread: messageOf(error) }
  }
}

/** What was kept of every reel that was made here. */
export const reelsMade = async (records: Records): Promise<ReelRecord[]> =>
  (await records.all('reels')).flatMap(({ record }) => asReel(record) ?? [])
