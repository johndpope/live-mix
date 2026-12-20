// What was made, under names a model can hold on to. Everything that is made
// is kept as a version of its title: `harbour-at-six@2` is the second one of
// "Harbour at six". A version is never written over, so a change is always
// made against something that is still there. Where they are kept is the
// host's: a folder on a disk, or memory.

import { type JsonObject } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { type Report } from '../report'

/**
 * What can be made. A reel is the seconds of a piece that a person is asked
 * about, and a trial some sounds in one passage that they choose from.
 */
export type WorkKind = 'piece' | 'sound' | 'rehearsal' | 'reel' | 'trial'

/** Who makes each kind of thing, and what it is called. */
export const MAKERS: Readonly<Record<WorkKind, readonly [tool: string, what: string]>> = {
  piece: ['make_music', 'a piece'],
  sound: ['make_sound', 'a sound'],
  rehearsal: ['rehearse_game_audio', 'a rehearsal'],
  reel: ['make_reel', 'a reel'],
  trial: ['try_sounds', 'a trial'],
}

/** Whether something is made to be answered by a person. Nothing is changed in it: another is made. */
export const isAnswered = (kind: WorkKind): boolean => kind === 'reel' || kind === 'trial'

/** Something that was made. */
export interface Work {
  readonly kind: WorkKind
  readonly title: string
  /** What it was made from, whole: what a change is merged into. */
  readonly document: JsonObject
  readonly report: Report
  /** The version it was changed from: `harbour-at-six@1`. */
  readonly from?: string
  /** The version of live-mix that made it. Absent where that was not written down. */
  readonly liveMix?: string
  /**
   * What tells the recordings in it from any others: the id of each, which
   * comes of its samples, and for a piece what each was taken for as well.
   * Absent where that was not written down.
   */
  readonly recordings?: readonly string[]
}

/** A work under its name. */
export interface KeptWork extends Work {
  /** `harbour-at-six@2`. */
  readonly name: string
  /** How many sounds it has. `files.audio` names those that are still there. */
  readonly variations: number
  /** Where its files are, for a person to open. Absent where nothing is written to a disk. */
  readonly files?: WorkFiles
}

export interface WorkFiles {
  /** A sound file for each of its variations: one, unless more were asked for. */
  readonly audio: readonly string[]
  /** What it plays, as a MIDI file. Only a piece has one. */
  readonly midi?: string
  readonly picture?: string
  readonly document: string
}

/**
 * A document that has something wrong, was only checked or is about to be made,
 * kept so that the next call sends only a change to it.
 */
export interface Draft {
  readonly kind: WorkKind
  readonly title: string
  readonly document: JsonObject
  /**
   * What it begins from, whatever it is called itself: the version that it is a
   * change to, `harbour-at-six@1`, or what comes with the package under a name,
   * `owl`. Absent for one that is all new, and where its document says that.
   */
  readonly from?: string
  /** The version that it is only set against, where one was named beside what is all new. */
  readonly against?: string
  /** `harbour-at-six@draft`. */
  readonly name: string
}

/** What a name leads to, or why it leads nowhere, with the names that are most like it. */
export type FoundWork =
  | { readonly work: KeptWork }
  | { readonly draft: Draft }
  | {
      readonly wrong: string
      readonly near: readonly string[]
      /** Where nothing is near: the names of some of what there is. */
      readonly others?: readonly string[]
    }

/** What stands under one name, as a list tells of it. */
export interface ListedWork {
  /** `harbour-at-six`, which leads to its newest version, or to its draft where it has none. */
  readonly name: string
  readonly kind: WorkKind
  readonly title: string
  /** The numbers of its versions, the newest last. None where there is only a draft. */
  readonly versions: readonly number[]
  /** What its newest version was made from, or its draft. */
  readonly document: JsonObject
  /** How long its newest version lasts. Absent where there is only a draft. */
  readonly seconds?: number
}

/** Where what was made is kept. */
export interface Works {
  /**
   * Keeps a work as the next version of its title. `audio` holds its
   * variations. A title that something of another kind already has, or
   * something that is not ours, gets a number after it: `rain-2@1`. `midi` is
   * what a piece plays, as a file.
   */
  keep(
    work: Work,
    audio: readonly PlanarAudio[],
    picture?: Uint8Array,
    midi?: Uint8Array,
  ): Promise<KeptWork>
  /**
   * Keeps what was read of a sound as a MIDI file under the name of that sound,
   * and answers where it is. Absent where nothing is written to a disk.
   */
  keepNotes?(of: string, midi: Uint8Array): Promise<string>
  /**
   * Keeps a document that was not made, in the place of the last one of its
   * title. One of a title that only comes to the same name stays, and this one
   * gets a number: `rain-2@draft`.
   */
  draft(draft: Omit<Draft, 'name'>): Promise<Draft>
  /**
   * Finds one by its name. A name without a version is the newest version,
   * or the draft where there is no version yet. A title is read as its name.
   */
  open(name: string): Promise<FoundWork>
  /**
   * The newest version of a title, under the name it has here: `rain-2@3` where
   * `rain` is something else. Undefined where there is none that can be read.
   */
  newest(its: Pick<Work, 'kind' | 'title'>): Promise<KeptWork | undefined>
  /**
   * The newest version of a title that is as it is asked for, whatever came after
   * it. What there is of the title is listed once for all of its versions, and what
   * cannot be read is passed over. Undefined where none of them is so.
   */
  newestThat(
    its: Pick<Work, 'kind' | 'title'>,
    isIt: (work: KeptWork) => boolean,
  ): Promise<KeptWork | undefined>
  /** All there is by its names, the one that was kept last first. What cannot be read is left out. */
  all(): Promise<readonly ListedWork[]>
  /** The sound of one that is kept, in its variations. */
  audio(name: string): Promise<readonly PlanarAudio[]>
  /** Its picture, as a PNG file. Undefined where it has none, or none any more. */
  picture(name: string): Promise<Uint8Array | undefined>
  /**
   * What tells the folder it is all kept in from any other, in a few signs that
   * do not say where that is. What a person says is kept apart from what is
   * made, and two folders can each have a piece of one title. Absent where there
   * is no folder.
   */
  mark?(): Promise<string>
}

// --- Names ------------------------------------------------------------------------

/** The longest name made of a title. */
const LONGEST = 48
/** What some systems keep for themselves, whatever comes after a dot. */
const TAKEN = /^(?:con|prn|aux|nul|com\d|lpt\d)$/

/**
 * A title as a name: `Harbour at six` is `harbour-at-six`. It holds letters
 * and digits of any alphabet and single dashes between them, so it is also
 * the name of a folder, and leads nowhere else.
 */
export function nameOfTitle(title: string, kind: WorkKind): string {
  const words = title
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .normalize('NFC')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word !== '')
  let name = ''
  for (const word of words) {
    const longer = name === '' ? [...word].slice(0, LONGEST).join('') : `${name}-${word}`
    if ([...longer].length > LONGEST) break
    name = longer
  }
  return name === '' || TAKEN.test(name)
    ? [name, kind].filter((each) => each !== '').join('-')
    : name
}

/** Which version of a name is meant. */
export interface WorkName {
  /** `harbour-at-six`. */
  readonly name: string
  /** Absent for the newest one. */
  readonly version?: number | 'draft'
  /** One variation alone, from 1: `footstep@2-3` is the third one of the second version. */
  readonly variation?: number
}

const WRITTEN = /^(.*?)(?:@(?:(draft)|(\d{1,6})(?:-(\d{1,3}))?))?$/su

/** Reads a name as a model writes it: `harbour-at-six@2`, `harbour-at-six`, `Harbour at six`. */
export function readWorkName(text: string, kind: WorkKind = 'piece'): WorkName {
  const [, title = '', draft, version, variation] = WRITTEN.exec(text.trim()) ?? []
  return {
    name: nameOfTitle(title, kind),
    ...(draft ? { version: 'draft' as const } : {}),
    ...(version ? { version: Number(version) } : {}),
    ...(variation ? { variation: Number(variation) } : {}),
  }
}

/**
 * The sound that a text names among what was made here. A name without a version
 * is that of the newest sound of this title, also where a piece had it first and
 * the sound has a number after its name. What is written as a name is before
 * that of whatever has it here: `gate-2` can be the second thing called "Gate",
 * where another sound is called "Gate 2".
 */
export async function soundMade(
  asked: string,
  works: Pick<Works, 'open' | 'newest'>,
): Promise<KeptWork | undefined> {
  const { name, version } = readWorkName(asked, 'sound')
  const byName = async (): Promise<KeptWork | undefined> => {
    const found = await works.open(asked)
    return 'work' in found && found.work.kind === 'sound' ? found.work : undefined
  }
  if (version !== undefined) return byName()
  const byTitle = (): Promise<KeptWork | undefined> => works.newest({ kind: 'sound', title: asked })
  return asked.trim() === name ? ((await byName()) ?? byTitle()) : ((await byTitle()) ?? byName())
}

/** Which one of a series a work is, for whoever numbers versions in the titles. */
export interface InSeries {
  /** What every one of them is called: `slow-tide` for `slow-tide-3`. */
  readonly series: string
  /** The number after that, and 0 where there is none. */
  readonly number: number
  readonly version: number
}

/**
 * Reads a name as one of a series: `Slow tide 3` is the third `Slow tide`. The
 * versions a title has here and the numbers people write into titles are both
 * ways to say that something was made again.
 */
export function inSeries(text: string): InSeries {
  const { name, version } = readWorkName(text)
  const [, series = name, number = '0'] = /^(.+)-(\d{1,6})$/.exec(name) ?? []
  return { series, number: Number(number), version: typeof version === 'number' ? version : 0 }
}

/** Whether one of a series was made after another, or else they have one number in two places. */
export const isAsLate = (one: InSeries, other: InSeries): boolean =>
  one.series === other.series &&
  (one.number > other.number || (one.number === other.number && one.version >= other.version))

/** A name as it is written: `harbour-at-six@2`. */
export const versionName = (name: string, version: number | 'draft'): string => `${name}@${version}`

/** The name that the next version of a title gets. */
export async function nextName(
  { kind, title }: Pick<Work, 'kind' | 'title'>,
  works: Pick<Works, 'newest'>,
): Promise<string> {
  const last = await works.newest({ kind, title })
  const { name, version } = readWorkName(last?.name ?? nameOfTitle(title, kind), kind)
  return versionName(name, typeof version === 'number' ? version + 1 : 1)
}

/** The version that one variation of a sound is in: all of them are in one document. */
export const wholeOf = (of: string): string => {
  const { name, version } = readWorkName(of)
  return version === undefined ? of : versionName(name, version)
}
