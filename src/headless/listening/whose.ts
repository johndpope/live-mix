// Whose a word is. What a person says is kept by them, in one home, and what is
// made by a folder. So the piece that they heard can be in another folder than
// this one, where something else has its name. It can also be the one here in an
// earlier state: a version that was thrown away since, whose number went to the
// next one. That is told here, once for all that is worked out of what they
// said: by the mark of the folder that a verdict was kept with, and by the
// document of what they heard. Nothing else asks a folder whose a word is.

import {
  type ListedWork,
  readWorkName,
  versionName,
  type WorkKind,
  type Works,
} from '../tools/works'
import { type HeardKind, type HeardVersion, kindSaid, type SpokenOf } from './spoken-of'
import { digestIn, type Verdict } from './verdicts'

/** How many are opened at a time. A system lets a program open some hundreds of files, and they can have spoken of more. */
const AT_ONCE = 32

/** What is in one folder. Each thing is asked for once, and only when it is needed. */
export interface Here {
  /** What tells the folder from any other. Undefined where nothing does. */
  readonly mark: () => Promise<string | undefined>
  /** All that was made in it. Undefined where it cannot be read. */
  readonly made: () => Promise<readonly ListedWork[] | undefined>
  /**
   * What tells the documents of some versions from those of any others that had
   * their names. One that is not here, or that cannot be read, is not among them.
   */
  readonly digests: (versions: Iterable<string>) => Promise<ReadonlyMap<string, string>>
}

/** The names of all versions of some works. */
const versionsOf = (made: readonly ListedWork[]): Set<string> =>
  new Set(made.flatMap(({ name, versions }) => versions.map((each) => versionName(name, each))))

export function hereIn(works: Pick<Works, 'all' | 'open' | 'mark'>): Here {
  let mark: Promise<string | undefined> | undefined
  let made: Promise<readonly ListedWork[] | undefined> | undefined
  const known = new Map<string, string>()
  const asked = new Set<string>()
  const listed = () => (made ??= works.all().catch(() => undefined))
  const open = async (version: string): Promise<void> => {
    const found = await works.open(version).catch(() => undefined)
    if (found && 'work' in found) known.set(version, digestIn(found.work))
  }
  return {
    mark: () => (mark ??= Promise.resolve(works.mark?.()).catch(() => undefined)),
    made: listed,
    digests: async (versions) => {
      const unknown = [...new Set(versions)].filter((each) => !asked.has(each))
      if (unknown.length === 0) return known
      for (const each of unknown) asked.add(each)
      const there = versionsOf((await listed()) ?? [])
      const left = unknown.filter((each) => there.has(each))
      for (let from = 0; from < left.length; from += AT_ONCE) {
        await Promise.all(left.slice(from, from + AT_ONCE).map(open))
      }
      return known
    },
  }
}

/** Which work of its name a verdict is on. Undefined where nobody knows, and for a file: that is in no folder, and the reel of it is. */
const whichOf = (its: Verdict): string | undefined => {
  const { work, digest } = its
  return digest === undefined || kindSaid(its) === 'file' ? undefined : `${work} ${digest}`
}

/**
 * All verdicts, each with what it is on beside this folder. One is of here
 *
 * - where it has the mark of this folder, whatever became of the version since;
 * - where what they heard is what is here by its name, in a folder that was
 *   moved or copied. Then all that was said there of that name is as well;
 * - where nobody knows its folder and the version was thrown away here, which is
 *   taken for so where what has its name and is of its kind has come as far;
 * - and where another one on the same document is of here.
 *
 * All the rest are of another folder: of the one whose mark they have, or that
 * another one on the same document has. Where this one cannot be read, that is
 * said of none but those of which a mark says so.
 */
export async function whose(verdicts: readonly Verdict[], here: Here): Promise<readonly Verdict[]> {
  const mark = await here.mark()
  const isMarked = ({ folder }: Verdict): boolean => folder !== undefined && folder === mark
  // Where all of it is of this folder, nothing in that is read.
  const asked = verdicts.filter((its) => !isMarked(its))
  const made = asked.length > 0 ? await here.made() : []
  const byName = new Map((made ?? []).map((its) => [its.name, its]))
  const digests = await here.digests(
    asked.flatMap(({ work, digest }) => (digest === undefined ? [] : [work])),
  )
  const isThat = ({ work, digest }: Verdict): boolean =>
    digest !== undefined && digests.get(work) === digest
  const nameHere = ({ work }: Verdict) => byName.get(readWorkName(work).name)

  const inFolder = ({ folder, work }: Verdict): string | undefined =>
    folder === undefined ? undefined : JSON.stringify([folder, readWorkName(work).name])
  const came = new Set(asked.filter(isThat).flatMap((its) => inFolder(its) ?? []))
  const isFound = (its: Verdict): boolean =>
    isMarked(its) || isThat(its) || came.has(inFolder(its) ?? '')
  const found = new Set(verdicts.filter(isFound).flatMap((its) => whichOf(its) ?? []))
  // One from before there was a mark is of the folder in which they spoke of the same document since.
  const marks = new Map(
    verdicts.flatMap((its) => {
      const [which, { folder }] = [whichOf(its), its]
      return which !== undefined && folder !== undefined ? [[which, folder] as const] : []
    }),
  )
  const folderOf = (its: Verdict): string | undefined => its.folder ?? marks.get(whichOf(its) ?? '')

  // An answer to a reel did not always say what that was cut from. What is here does, or what else they said of it.
  const kinds = new Map(
    verdicts.flatMap((its) => {
      const [which, kind] = [whichOf(its), kindSaid(its)]
      return which !== undefined && kind ? [[which, kind] as const] : []
    }),
  )
  const kindOf = (its: Verdict): HeardKind => {
    const which = whichOf(its)
    // What has its name here says nothing of one that is known to be in another folder.
    const isNamed = which === undefined && (isFound(its) || its.folder === undefined)
    return (
      kindSaid(its) ??
      (isNamed || isThat(its) ? nameHere(its)?.kind : kinds.get(which ?? '')) ??
      'piece'
    )
  }

  /** Whether what has that name here is of that kind, and has come to that version or past it. */
  const hasComeTo = (version: string, kind: WorkKind): boolean => {
    const { name, version: number } = readWorkName(version)
    const its = byName.get(name)
    const last = its?.kind === kind ? (its.versions.at(-1) ?? 0) : 0
    return typeof number === 'number' && number <= last
  }
  const isGone = (its: Verdict, kind: HeardKind): boolean => {
    const { of, work, digest } = its
    if (folderOf(its) !== undefined) return false
    if (made === undefined) return true
    // A file is in no folder of ours, and the reel that they heard of it is.
    if (kind === 'file') return hasComeTo(of, 'reel')
    // Where something else has its number by now, nobody knows of which folder it was.
    const isOther = digest !== undefined && digests.has(work)
    return !isOther && hasComeTo(work, kind)
  }

  const onWhat = (its: Verdict): SpokenOf => {
    const kind = kindOf(its)
    const isOfHere = isFound(its) || found.has(whichOf(its) ?? '') || isGone(its, kind)
    return isOfHere ? { kind } : { kind, elsewhere: folderOf(its) ?? '' }
  }
  return verdicts.map((its) => ({ ...its, on: onWhat(its) }))
}

/** The version that one variation of a sound is in: all of them are in one document. */
export const wholeOf = (of: string): string => {
  const { name, version } = readWorkName(of)
  return version === undefined ? of : versionName(name, version)
}

/** Whether a version is in this folder. With its name alone it is asked whether anything has that here. */
export type IsHere = (of: string, its?: Omit<HeardVersion, 'of'>) => boolean

/**
 * Which of some versions are in this folder. Each goes by its document, since
 * another one can have its name by now, and by its name where nobody knows that.
 */
export async function areHere(versions: readonly HeardVersion[], here: Here): Promise<IsHere> {
  const made = await here.made()
  const names = versionsOf(made ?? [])
  const digests = await here.digests(versions.map(({ of }) => wholeOf(of)))
  return (of, its) => {
    // Where nobody can say what is there, nothing is taken for thrown away, and no name for given again.
    if (made === undefined) return its !== undefined && !its.isElsewhere
    if (its?.isElsewhere) return false
    const name = wholeOf(of)
    return its?.digest === undefined ? names.has(name) : digests.get(name) === its.digest
  }
}
