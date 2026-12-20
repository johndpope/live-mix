// What was made, held in memory: for an app in a browser, which has no folder
// to put it in, and for tests. A version is as fixed here as it is on a disk,
// so what comes in is copied, and so is what goes out.
//
// How a name is read against what there is, and what is said of one that leads
// nowhere, stands here once for both kinds of `Works`: the folder on a disk
// (`node/output.ts`) asks here as well.

import { type PlanarAudio } from '../../core/render/encode'
import { listed, nearestNames } from '../names'
import { quoted } from '../say'
import {
  type Draft,
  type FoundWork,
  type KeptWork,
  type ListedWork,
  nameOfTitle,
  readWorkName,
  versionName,
  type Work,
  type WorkKind,
  type Works,
} from './works'

// --- The name of a title where others have it already ------------------------------------

/** What a name is made of. */
export type Titled = Pick<Work, 'kind' | 'title'>

/** Whether two things are made under one title. Titles that come to the same name are one. */
export const isSameTitle = (one: Titled, other: Titled): boolean =>
  one.kind === other.kind && nameInTurn(one, 1) === nameInTurn(other, 1)

/**
 * Whether a draft takes the place of the one before it. That one is gone then,
 * so here two titles that only come to the same name are two.
 */
export const isNextDraft = (draft: Titled, before: Titled): boolean =>
  draft.kind === before.kind && draft.title === before.title

/**
 * The names a title can have, one after another: `rain`, `rain-2`, `rain-3`.
 * A long one is cut to make room for its number. Without that the number would
 * be lost when the name is read, and the name would be that of another work.
 */
export function nameInTurn({ kind, title }: Titled, turn: number): string {
  let start = nameOfTitle(title, kind)
  if (turn === 1) return start
  for (;;) {
    const name = `${start}-${turn}`
    if (nameOfTitle(name, kind) === name) return name
    start = start.slice(0, -1)
  }
}

// --- What a name leads to ------------------------------------------------------------------

/** What there is under one name. */
export interface Shelf {
  /** The numbers of its versions, the newest last. */
  readonly versions: readonly number[]
  readonly hasDraft: boolean
  /** Why what stands there is not opened, in a sentence. */
  readonly closed?: string
}

/** All there is, by its names. */
export interface Shelves<Its extends Shelf> {
  /** The folder it lies in, where it lies in one. */
  readonly folder?: string
  at(name: string): Promise<Its>
  names(): Promise<readonly string[]>
}

/** What a name was found to mean. */
export interface Meant<Its extends Shelf> {
  readonly name: string
  readonly shelf: Its
  readonly version: number | 'draft'
  readonly variation?: number
}

/** Why a name leads nowhere, and the names that are most like it. */
export type Nowhere = Extract<FoundWork, { readonly wrong: string }>

/** All kinds there are. A new one is missed here by the types. */
export const KINDS = Object.keys({
  piece: true,
  sound: true,
  rehearsal: true,
  reel: true,
  trial: true,
} satisfies Record<WorkKind, true>) as readonly WorkKind[]

/** How many names an answer offers. */
const OFFERED = 3

/** A text that names a version at most, and nothing it would be a version of. */
const NO_NAME = /^(?:@(?:draft|\d{1,6}(?:-\d{1,3})?))?$/

/** Reads a name against what there is: which version of what it means, or why it leads nowhere. */
export async function findNamed<Its extends Shelf>(
  text: string,
  shelves: Shelves<Its>,
): Promise<Meant<Its> | Nowhere> {
  const asked = text.trim()
  if (NO_NAME.test(asked)) {
    return {
      wrong:
        'No name was given. What was made is asked for by its name, such as "harbour-at-six", which is its newest version, or "harbour-at-six@2".',
      ...(await namesLike('', shelves)),
    }
  }
  // A title without a letter has its kind for a name, and here nobody says which that was.
  const read = new Map(KINDS.map((kind) => readWorkName(asked, kind)).map((its) => [its.name, its]))
  for (const { name, version, variation } of read.values()) {
    const shelf = await shelves.at(name)
    if (shelf.closed !== undefined && version !== 'draft') {
      return { wrong: shelf.closed, ...(await namesLike(name, shelves)) }
    }
    if (isEmpty(shelf)) continue
    const meant = version ?? shelf.versions.at(-1) ?? 'draft'
    if (meant === 'draft' ? shelf.hasDraft : shelf.versions.includes(meant)) {
      return { name, shelf, version: meant, variation }
    }
    const lacks = meant === 'draft' ? 'draft' : `version ${meant}`
    return {
      wrong: `"${name}" has no ${lacks}. ${contentOf(shelf)}`,
      near: versionsLike(name, shelf, meant),
    }
  }
  const like = await namesLike(readWorkName(asked).name, shelves)
  const start = `There is nothing named ${quoted(asked)}`
  if (like.near.length > 0 || like.others) return { wrong: `${start}.`, ...like }
  // A folder can also be another one than the one a person means, or its disk is not connected.
  const none =
    shelves.folder === undefined
      ? 'nothing has been made yet'
      : `nothing that was made is in "${shelves.folder}"`
  return { wrong: `${start}: ${none}.`, near: [] }
}

const isEmpty = ({ versions, hasDraft }: Shelf): boolean => versions.length === 0 && !hasDraft

/**
 * The names that are like one and lead somewhere, the nearest first. Where
 * none is, those of some of what there is, and one more than an answer offers
 * where there are as many.
 */
async function namesLike<Its extends Shelf>(
  name: string,
  shelves: Shelves<Its>,
): Promise<Pick<Nowhere, 'near' | 'others'>> {
  // A name can also be that of something else which lies there.
  const leading = async (names: readonly string[], count: number): Promise<string[]> => {
    const found: string[] = []
    for (const each of names) {
      if (found.length < count && !isEmpty(await shelves.at(each))) found.push(each)
    }
    return found
  }
  const all = (await shelves.names()).filter((each) => each !== name)
  const like = nearestNames(name, all, all.length)
  const near = await leading(like, OFFERED)
  if (near.length > 0) return { near }
  const rest = all.filter((each) => !like.includes(each))
  const others = await leading(nearestNames(name, rest, rest.length, true), OFFERED + 1)
  return { near, ...(others.length > 0 && { others }) }
}

/** The versions nearest to one that is not there or cannot be read, the newest first for a draft. */
export function versionsLike(name: string, shelf: Shelf, version: number | 'draft'): string[] {
  const number = version === 'draft' ? Infinity : version
  const near = shelf.versions
    .filter((each) => each !== version)
    .sort((a, b) => Math.abs(a - number) - Math.abs(b - number) || b - a)
    .slice(0, OFFERED)
  if (near.length > 0) return near.map((each) => versionName(name, each))
  return shelf.hasDraft && version !== 'draft' ? [versionName(name, 'draft')] : []
}

const contentOf = ({ versions }: Shelf): string =>
  versions.length === 0 ? 'It has a draft and no version yet.' : `It has ${versionsSaid(versions)}.`

/** Versions by their numbers, the newest last: `version 1`, `versions 1 to 3 and 5`. */
export function versionsSaid(versions: readonly number[]): string {
  const rows: [first: number, last: number][] = []
  for (const version of versions) {
    const row = rows.at(-1)
    if (row?.[1] === version - 1) row[1] = version
    else rows.push([version, version])
  }
  const said = rows.flatMap(([first, last]) =>
    last - first > 1 ? [`${first} to ${last}`] : [...new Set([first, last])].map(String),
  )
  return `version${versions.length === 1 ? '' : 's'} ${listed(said)}`
}

/**
 * What is said of a variation that a version does not have. Undefined when it
 * has it, or none is asked for.
 */
export function lacking(
  version: string,
  variation: number | undefined,
  count: number,
): Nowhere | undefined {
  if (variation === undefined || (variation >= 1 && variation <= count)) return undefined
  const near = variation < 1 ? [1, 2, 3] : [count, count - 1, count - 2]
  return {
    wrong: `"${version}" has no variation ${variation}. It has ${count}.`,
    near: near.filter((each) => each >= 1 && each <= count).map((each) => `${version}-${each}`),
  }
}

/**
 * Why there is no sound to a name that leads nowhere, as one text, with the
 * names that are near it. Where none is, what there is serves better than
 * nothing, and is not called near.
 */
export function saidWhole({ wrong, near, others = [] }: Nowhere): string {
  if (near.length > 0) return `${wrong} Nearest: ${near.join(', ')}.`
  if (others.length === 0) return wrong
  const more = others.length > OFFERED ? ' and more' : ''
  return `${wrong} There is: ${others.slice(0, OFFERED).join(', ')}${more}.`
}

/** Why a draft has no sound. */
export const noSound = (name: string): string =>
  `"${versionName(name, 'draft')}" has no sound: a draft is a document alone. Make it, and ask for the version it becomes.`

// --- In memory ------------------------------------------------------------------------------------

/** A version: its fields as a text, which nobody can change, its sound and its picture. */
interface Held {
  readonly text: string
  readonly audio: readonly PlanarAudio[]
  readonly picture?: Uint8Array
}

interface HeldShelf {
  readonly its: Titled
  readonly works: Held[]
  draft?: string
  /** How many things were kept before the last one that its name leads to. */
  turn: number
}

const copied = ({ channels, sampleRate }: PlanarAudio): PlanarAudio => ({
  channels: channels.map((channel) => channel.slice()),
  sampleRate,
})

/** A version under its name. */
const workIn = ({ text, audio }: Held, name: string): KeptWork => ({
  ...(JSON.parse(text) as Work),
  ...{ name, variations: audio.length },
})

/** Keeps what is made in memory, for as long as this is held. */
export function memoryWorks(): Works {
  const shelves = new Map<string, HeldShelf>()
  let turns = 0

  /** The name of a title, and what is there: the first name that is free or its own, and has room. */
  const shelfOf = (
    { kind, title }: Titled,
    hasRoom: (shelf: HeldShelf) => boolean = () => true,
  ): readonly [name: string, shelf: HeldShelf] => {
    for (let turn = 1; ; turn += 1) {
      const name = nameInTurn({ kind, title }, turn)
      const shelf = shelves.get(name) ?? { its: { kind, title }, works: [], turn: 0 }
      if (!isSameTitle(shelf.its, { kind, title }) || !hasRoom(shelf)) continue
      shelves.set(name, shelf)
      return [name, shelf]
    }
  }

  /** The name that a title has, or would get, with what is there. */
  const ofTitle = (its: Titled): readonly [name: string, works: readonly Held[]] => {
    for (let turn = 1; ; turn += 1) {
      const name = nameInTurn(its, turn)
      const shelf = shelves.get(name)
      if (!shelf || isSameTitle(shelf.its, its)) return [name, shelf?.works ?? []]
    }
  }

  const find = (text: string) =>
    findNamed(text, {
      at: (name) => {
        const { works = [], draft } = shelves.get(name) ?? {}
        const versions = works.map((_, index) => index + 1)
        return Promise.resolve({ versions, hasDraft: draft !== undefined, works, draft })
      },
      names: () => Promise.resolve([...shelves.keys()].sort()),
    })

  const works: Works = {
    keep: (work, audio, picture) =>
      new Promise((resolve) => {
        const held = {
          ...{ text: JSON.stringify(work), audio: audio.map(copied) },
          picture: picture?.slice(),
        }
        const [name, shelf] = shelfOf(work)
        shelf.works.push(held)
        shelf.turn = turns += 1
        resolve({ ...work, name: versionName(name, shelf.works.length), variations: audio.length })
      }),

    draft: (draft) =>
      new Promise((resolve) => {
        const text = JSON.stringify(draft)
        const [name, shelf] = shelfOf(
          draft,
          ({ draft: before }) => !before || isNextDraft(draft, JSON.parse(before) as Titled),
        )
        shelf.draft = text
        if (shelf.works.length === 0) shelf.turn = turns += 1
        resolve({ ...draft, name: versionName(name, 'draft') })
      }),

    async open(text) {
      const found = await find(text)
      if ('wrong' in found) return found
      const { shelf, version, variation } = found
      const name = versionName(found.name, version)
      if (version === 'draft') {
        return { draft: { ...(JSON.parse(shelf.draft ?? '') as Omit<Draft, 'name'>), name } }
      }
      const held = shelf.works[version - 1]
      return lacking(name, variation, held.audio.length) ?? { work: workIn(held, name) }
    },

    newest: (its) => works.newestThat(its, () => true),

    newestThat(its, isIt) {
      const [name, held] = ofTitle(its)
      for (let version = held.length; version > 0; version -= 1) {
        const work = workIn(held[version - 1], versionName(name, version))
        if (isIt(work)) return Promise.resolve(work)
      }
      return Promise.resolve(undefined)
    },

    all: () =>
      Promise.resolve(
        [...shelves]
          .sort(([, a], [, b]) => b.turn - a.turn)
          .map(([name, { works, draft = '' }]): ListedWork => {
            const last = works.at(-1)
            const { kind, title, document, report } = JSON.parse(last?.text ?? draft) as Work
            const versions = works.map((_, index) => index + 1)
            return {
              ...{ name, kind, title, versions, document },
              ...(last && { seconds: report.whole.seconds }),
            }
          }),
      ),

    async audio(text) {
      const found = await find(text)
      if ('wrong' in found) throw new Error(saidWhole(found))
      const { name, shelf, version, variation } = found
      if (version === 'draft') throw new Error(noSound(name))
      const { audio } = shelf.works[version - 1]
      const lacks = lacking(versionName(name, version), variation, audio.length)
      if (lacks) throw new Error(saidWhole(lacks))
      return (variation === undefined ? audio : [audio[variation - 1]]).map(copied)
    },

    async picture(text) {
      const found = await find(text)
      if ('wrong' in found) throw new Error(saidWhole(found))
      const { shelf, version } = found
      return version === 'draft' ? undefined : shelf.works[version - 1].picture?.slice()
    },
  }
  return works
}
