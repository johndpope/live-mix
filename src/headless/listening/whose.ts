// Whose a word is. What a person says is kept by them, in one home, and what is
// made by a folder. So the piece that they heard can be in another folder than
// this one, where something else has its name. It can also be the one here in an
// earlier state: a version that was thrown away since, whose number went to the
// next one. That is told here, once for all that is worked out of what they
// said: by the mark of the folder that a verdict was kept with, and by the
// document of what they heard. Nothing else asks a folder whose a word is.

import {
  inSeries,
  type KeptWork,
  type ListedWork,
  readWorkName,
  versionName,
  wholeOf,
  type Works,
} from '../tools/works'
import { reelIn } from './reel-answers'
import {
  type HeardKind,
  type HeardVersion,
  isElsewhere,
  kindSaid,
  type SpokenOf,
  spokenOf,
} from './spoken-of'
import { together } from './together'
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
  /**
   * What a version says that it was changed from, which is nothing where it was
   * written whole. Undefined for one that is not here, or that cannot be read.
   */
  readonly changedFrom: (version: string) => Promise<Pick<KeptWork, 'from'> | undefined>
  /**
   * The newest version here of what something of this kind is a version of, by the
   * name to speak of it by: `Slow tide 2` is a later `Slow tide`, and of two titles
   * it is of the one that was kept last. Of one variation of a sound it is the same
   * one of that version, where that has it. Undefined where nothing of it is here.
   */
  readonly newest: (of: string, kind?: HeardKind) => Promise<string | undefined>
}

/** What tells a version from any other one, as it is kept with what they said of it. An answer to a reel says which reel it was. */
const heardAs = (work: KeptWork): string => reelIn(work)?.digest ?? digestIn(work)

/** The names of all versions of some works. */
const versionsOf = (made: readonly ListedWork[]): Set<string> =>
  new Set(made.flatMap(({ name, versions }) => versions.map((each) => versionName(name, each))))

export function hereIn(works: Pick<Works, 'all' | 'open' | 'mark'>): Here {
  let mark: Promise<string | undefined> | undefined
  let made: Promise<readonly ListedWork[] | undefined> | undefined
  const known = new Map<string, string>()
  const origins = new Map<string, Pick<KeptWork, 'from'>>()
  const asked = new Set<string>()
  const listed = () => (made ??= works.all().catch(() => undefined))
  const open = async (version: string): Promise<void> => {
    const found = await works.open(version).catch(() => undefined)
    if (!found || !('work' in found)) return
    known.set(version, heardAs(found.work))
    origins.set(version, { from: found.work.from })
  }
  const here: Here = {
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
    changedFrom: async (version) => {
      await here.digests([version])
      return origins.get(version)
    },
    newest: async (of, kind = 'piece') => {
      const { series } = inSeries(of)
      const its = (await listed())?.find(
        ({ name, kind: what, versions }) =>
          what === kind && versions.length > 0 && inSeries(name).series === series,
      )
      if (its === undefined) return undefined
      const { variation } = readWorkName(of)
      const whole = versionName(its.name, its.versions[its.versions.length - 1])
      if (variation === undefined) return whole
      const one = `${whole}-${variation}`
      const found = await works.open(one).catch(() => undefined)
      return found && 'work' in found ? one : whole
    },
  }
  return here
}

/** What lies in a folder of what was heard, and which one of its name that is, where anybody knows it. A file is in none of ours, and the reel that was cut from it is. */
const lyingIn = (its: Verdict): Pick<HeardVersion, 'of' | 'digest'> =>
  kindSaid(its) === 'file'
    ? { of: its.of, digest: its.reel?.digest }
    : { of: its.work, digest: its.digest }

/** The same as one sign. None where nobody knows which one of its name it is. */
const whichOf = (its: Verdict): string[] => {
  const { of, digest } = lyingIn(its)
  return digest === undefined ? [] : [`${of} ${digest}`]
}

/** All that is known to tell its folder from any other, now or before. */
const marksOf = ({ folder, was = [] }: Verdict): string[] =>
  folder === undefined ? [...was] : [folder, ...was]

/**
 * Some of all verdicts, with all else that they said in the folders of those,
 * whatever marks these had. Whose a word is can be told by another one alone.
 */
export function withTheirFolders(some: readonly Verdict[], all: readonly Verdict[]): Verdict[] {
  const asked = new Set(some)
  const near = together(all, marksOf).filter((group) => group.some((its) => asked.has(its)))
  const those = new Set(near.flat())
  return all.filter((its) => those.has(its))
}

/**
 * Of what kind the thing is that each of some verdicts is on. An answer to a reel
 * did not always say what that was cut from. What else they said of it does, or
 * of what has its name in that folder, and else what is here by its name.
 */
function kindsOf(
  verdicts: readonly Verdict[],
  kindHere: (its: Verdict) => HeardKind | undefined,
): (its: Verdict) => HeardKind {
  const namesOf = (its: Verdict): string[] => [
    ...whichOf(its),
    ...(its.folder === undefined
      ? []
      : [JSON.stringify([its.folder, readWorkName(lyingIn(its).of).name])]),
  ]
  const said = new Map(
    verdicts.flatMap((its) => {
      const kind = kindSaid(its)
      return kind ? namesOf(its).map((each) => [each, kind] as const) : []
    }),
  )
  return (its) =>
    kindSaid(its) ??
    namesOf(its).flatMap((each) => said.get(each) ?? [])[0] ??
    kindHere(its) ??
    'piece'
}

/** What they said of one title that goes together, and what is known of it. */
interface Spoken {
  readonly all: readonly Verdict[]
  readonly kind: HeardKind
  readonly title: string
  /** The mark of the folder it is in. Absent where nobody knows that. */
  readonly folder?: string
}

/** All that they said, by what goes together: they said it of one title, in one folder or of the very same document. */
const spokenIn = (verdicts: readonly Verdict[], kindOf: (its: Verdict) => HeardKind): Spoken[] => {
  const titleOf = (its: Verdict): string =>
    JSON.stringify([kindOf(its), inSeries(lyingIn(its).of).series])
  return together(verdicts, (its) =>
    [...marksOf(its), ...whichOf(its)].map((sign) => `${titleOf(its)} ${sign}`),
  ).map((all) => {
    const [folder] = all.flatMap((its) => its.folder ?? [])
    return { all, kind: kindOf(all[0]), title: titleOf(all[0]), ...(folder && { folder }) }
  })
}

/**
 * The verdicts on something of this folder where it matters which of its
 * versions were thrown away. The numbers tell which of two was made later, for as
 * long as each is still the one that has its number. Where they spoke of each as
 * it was made the later word is on the later one, whatever became of it since. So
 * these are on what they spoke of in another order, and on all that has the title
 * of what is `inHand`. To open every version that they ever spoke of takes a
 * second and more once those are some hundreds.
 */
function outOfTurn(verdicts: readonly Verdict[], inHand?: string): readonly Verdict[] {
  const own = verdicts.filter((its) => !isElsewhere(its) && spokenOf(its).kind !== 'file')
  const newest = new Map<string, Verdict>()
  const names = new Set<string>()
  for (const its of own) {
    const { name } = readWorkName(its.work)
    const last = newest.get(name)
    if (!last || inSeries(its.work).version > inSeries(last.work).version) newest.set(name, its)
    else if ((whichOf(its)[0] ?? its.work) !== (whichOf(last)[0] ?? last.work)) names.add(name)
  }
  const title = inHand === undefined ? undefined : inSeries(inHand).series
  return own.filter(
    ({ work }) => names.has(readWorkName(work).name) || inSeries(work).series === title,
  )
}

/**
 * All verdicts, each with what it is on beside this folder. What they said of one
 * title goes together where they said it in one folder or of one document, and
 * where one of these says that the folder had another mark before. It is of here
 *
 * - where some of it has the mark of this folder, whatever became of the version
 *   since;
 * - where some of what they heard is what is here by its name, in a folder that
 *   was moved or copied;
 * - where all of it was thrown away here. That is taken for so where what has its
 *   name and is of its kind has come as far, and either nobody knows the folder or
 *   something else that they heard in that is here.
 *
 * All the rest is of another folder: of the one whose mark it has. Where it has
 * none, it is taken for a part of what they said of that title in another folder,
 * if they did so in one alone and heard nothing else under its number there. Where
 * this folder cannot be read, only what has a mark is of another one.
 *
 * Where that can change which of several words is the last one, it is said of each
 * version of this folder that was thrown away that it was. `inHand` is the name of
 * what is made or told of just now.
 */
export async function whose(
  verdicts: readonly Verdict[],
  here: Here,
  inHand?: string,
): Promise<readonly Verdict[]> {
  const mark = await here.mark()
  const isMarked = ({ folder }: Verdict): boolean => folder !== undefined && folder === mark
  // Where all of it is of this folder, nothing in that is read for this.
  const asked = verdicts.filter((its) => !isMarked(its)).map(lyingIn)
  const made = asked.length > 0 ? await here.made() : []
  const named = new Map((made ?? []).map((its) => [its.name, its]))
  const digests = await here.digests(
    asked.flatMap(({ of, digest }) => (digest === undefined ? [] : [of])),
  )
  const isThat = (its: Verdict): boolean => {
    const { of, digest } = lyingIn(its)
    return digest !== undefined && digests.get(of) === digest
  }

  const kindHere = (its: Verdict): HeardKind | undefined => {
    const { folder, digest, work } = its
    // What has its name here says nothing of one that is known to be in another folder.
    const isNamed = digest === undefined && (folder === undefined || isMarked(its))
    return isNamed || isThat(its) ? named.get(readWorkName(work).name)?.kind : undefined
  }
  const groups = spokenIn(verdicts, kindsOf(verdicts, kindHere))
  const isFound = ({ all }: Spoken): boolean => all.some((its) => isMarked(its) || isThat(its))
  const cameFrom = new Set(groups.filter(isFound).flatMap(({ all }) => all.flatMap(marksOf)))
  /** Whether it can have been thrown away here: what has its name now is of its kind and has come as far, and nothing else has its number. */
  const isGone = (its: Verdict, kind: HeardKind): boolean => {
    if (made === undefined) return true
    const { of, digest } = lyingIn(its)
    const { name, version } = readWorkName(of)
    const now = named.get(name)
    const isOfKind = now?.kind === (kind === 'file' ? 'reel' : kind)
    const isOther = digest !== undefined && digests.has(of)
    return (
      isOfKind && !isOther && typeof version === 'number' && version <= (now.versions.at(-1) ?? 0)
    )
  }
  const isOfHere = (its: Spoken): boolean => {
    const { all, kind } = its
    const marks = all.flatMap(marksOf)
    const canBeGone = marks.length === 0 || marks.some((each) => cameFrom.has(each))
    return isFound(its) || (canBeGone && all.every((each) => isGone(each, kind)))
  }

  const others = groups.filter((its) => its.folder !== undefined && !isOfHere(its))
  /** The folder of what they said elsewhere of the same title, where that is one alone and has nothing else under this number. */
  const onlyOther = ({ all, title }: Spoken): string | undefined => {
    const [only, ...more] = others.filter((each) => each.title === title)
    const known = all.map(lyingIn).filter(({ digest }) => digest !== undefined)
    const isOther = only?.all
      .map(lyingIn)
      .some(({ of, digest }) => digest !== undefined && known.some((its) => its.of === of))
    return more.length > 0 || isOther ? undefined : only?.folder
  }
  const on = new Map(
    groups.flatMap((its) => {
      const { all, kind, folder } = its
      const elsewhere = isOfHere(its) ? undefined : (folder ?? onlyOther(its) ?? '')
      const what: SpokenOf = { kind, ...(elsewhere !== undefined && { elsewhere }) }
      return all.map((each) => [each, what] as const)
    }),
  )
  const all = verdicts.map((its) => ({ ...its, on: on.get(its) }))
  const those = new Set(outOfTurn(all, inHand))
  if (those.size === 0) return all
  const isThere = await areHere(
    [...those].map(({ work, digest }) => ({ of: work, digest })),
    here,
  )
  return all.map((its) =>
    those.has(its) && its.on && !isThere(its.work, its)
      ? { ...its, on: { ...its.on, isThrownAway: true as const } }
      : its,
  )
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
    const digest = digests.get(name)
    // What is there and cannot be read can be the very one that they heard.
    return its?.digest === undefined || digest === undefined
      ? names.has(name)
      : digest === its.digest
  }
}
