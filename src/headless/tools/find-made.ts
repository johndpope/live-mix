// Looking through what was made here. Whoever made something asks for it by
// what it was called, so all the words have to be there: in its title, in its
// tags or in what it says it is about.

import { type JsonObject, type JsonValue } from '../../core/json'
import { wordsOf } from '../../library/names'
import { stem } from '../../library/words'
import { inline, type Workers } from '../jobs'
import { quoted } from '../say'
import { madeLine, type Notes } from './describe-made'
import { type ToolHost } from './host'
import { type LeftOut, leftOutOf } from './left-out'
import { type SoundKind } from './look'
import { asCalledHere, asHere, madeFrom } from './made-here'
import { notesOfMade } from './made-played'
import { versionsSaid } from './memory-works'
import { answeredLast, saidIn } from './names-meant'
import { type Rejected, rejectedBy } from './rejected'
import { allOut } from './rejected-parts'
import { takesMark } from './say-inside'
import { leftOutSaid } from './say-rejected'
import { type Offered } from './sound-names'
import { type ToolAnswer } from './tool'
import { type ListedWork, versionName, type Works } from './works'

/** How many sounds are told of beside what else was found. */
const BESIDE = 3

const textsIn = (value: JsonValue | undefined): string[] =>
  Array.isArray(value) ? value.flatMap(textsIn) : typeof value === 'string' ? [value] : []

/** Whether all of these words are in what a work says of itself. */
function hasAll({ title, document }: ListedWork, words: readonly string[]): boolean {
  const texts = [title, ...textsIn(document.tags), ...textsIn(document.about)]
  const its = new Set(texts.flatMap(wordsOf).map(stem))
  return words.every((word) => its.has(word))
}

/** The name of the newest version of something, or of its draft. */
export const newestOf = ({ name, versions }: ListedWork): string =>
  versionName(name, versions.at(-1) ?? 'draft')

/** The same as something that can have been rejected. */
const offeredOf = (work: ListedWork, rejected: Rejected): Offered =>
  madeFrom({ id: newestOf(work) }, work.document, rejected)

/** Something that was made as a program reads of it. */
export const dataOfMade = (work: ListedWork): JsonObject => ({
  ...{ id: newestOf(work), kind: work.kind, title: work.title },
})

/** Something that was made in a line, which begins with its newest version. */
export function listedLine(work: ListedWork, notes?: Notes): string {
  const { kind, title, versions, seconds } = work
  const line = madeLine({ name: newestOf(work), kind, title }, seconds, notes)
  return versions.length > 1 ? `${line}, the newest of ${versionsSaid(versions)}` : line
}

/** Several in such lines, each with the notes that a part can ask it for and with how much of it was rejected. */
export const listedLines = (
  works: readonly ListedWork[],
  host: Pick<ToolHost, 'works' | 'workers'>,
  rejected: Rejected,
): Promise<string[]> =>
  Promise.all(
    works.map(async (work) => {
      const isSound = work.kind === 'sound' && work.versions.length > 0
      const found = isSound ? await host.works.open(newestOf(work)) : undefined
      const notes = found && 'work' in found ? await notesOfMade(found.work, host) : undefined
      const mark = await takesMark(offeredOf(work, rejected), rejected, host.works)
      return `${listedLine(work, notes)}${mark}`
    }),
  )

/** What was made here, without what was rejected of it and with what that was. */
interface MadeLeft {
  readonly left: readonly ListedWork[]
  /** Those whose newest version was rejected. One before it can be left of each. */
  readonly out: readonly ListedWork[]
}

/** All that was made here. A rejection is of one version, and a work goes by the newest of those that are left. */
export async function leftOfMade(works: Works, rejected: Rejected): Promise<MadeLeft> {
  const all = await works.all()
  const isOut = async (its: Offered): Promise<boolean> =>
    (await allOut(its, rejected, works)).length > 0
  const areOut = await Promise.all(all.map((work) => isOut(offeredOf(work, rejected))))
  const out = all.filter((_, index) => areOut[index])
  const left = await Promise.all(
    all.map(async (work) => {
      if (!out.includes(work)) return [work]
      const before = work.versions.slice(0, -1)
      const known = await Promise.all(
        before.map(async (version) =>
          isOut(await asHere({ id: versionName(work.name, version) }, rejected, works)),
        ),
      )
      const versions = before.filter((_, index) => !known[index])
      const newest = newestOf({ ...work, versions })
      const found = versions.length === 0 ? undefined : await works.open(newest)
      if (!found || !('work' in found)) return []
      const { title, document, report } = found.work
      return [{ ...work, title, versions, document, seconds: report.whole.seconds }]
    }),
  )
  return { left: left.flat(), out }
}

/** What was left out of a list of what was made, by its newest versions. */
export async function madeLeftOut(
  out: readonly ListedWork[],
  rejected: Rejected,
  works: Works,
): Promise<LeftOut> {
  const its = out.map((work) => offeredOf(work, rejected))
  const by = await Promise.all(
    its.map(async (each) => {
      const all = await allOut(each, rejected, works)
      return [each.id, all.map((rejection) => asCalledHere(rejection, each))] as const
    }),
  )
  const named = new Map(by)
  return leftOutOf(its, { all: ({ id }) => named.get(id) ?? [] })
}

/**
 * The sounds that were made here and have all the words, to be told of beside
 * what else there is. A piece is no sound to look for, and a draft has none.
 */
export async function madeSounds(
  works: Pick<Works, 'all'>,
  asked: {
    readonly text?: string
    readonly kind?: SoundKind
    readonly seconds?: readonly [least: number, most: number]
  },
  most = BESIDE,
): Promise<ListedWork[]> {
  const { text = '', kind, seconds: lasts } = asked
  const words = saidIn(text)
  if (words.length === 0 || kind === 'instrument' || kind === 'effect') return []
  const isMeant = (work: ListedWork): boolean => {
    const { document, seconds } = work
    if (work.kind !== 'sound' || seconds === undefined) return false
    if (lasts && (seconds < lasts[0] || seconds > lasts[1])) return false
    const isOfKind =
      kind === undefined || kind === 'recipe' || (document.loop === true) === (kind === 'loop')
    return isOfKind && hasAll(work, words)
  }
  return (await works.all()).filter(isMeant).slice(0, most)
}

/** What was made here that is no sound by itself and has all the words in its title. */
export function madeTitled(all: readonly ListedWork[], text = ''): readonly ListedWork[] {
  const words = saidIn(text)
  if (words.length === 0) return []
  const isTitled = (title: string): boolean => {
    const its = saidIn(title)
    return words.every((word) => its.includes(word))
  }
  return all.filter(({ kind, title }) => kind !== 'sound' && isTitled(title)).sort(answeredLast)
}

/** All that was made here and was not rejected, or what of it has the words, the last made first. */
export async function findMade(
  works: Works,
  text = '',
  limit = Infinity,
  rejected: Rejected = rejectedBy([]),
  workers: Workers = inline,
): Promise<ToolAnswer> {
  const all = await leftOfMade(works, rejected)
  const words = saidIn(text)
  const having = (its: readonly ListedWork[]) => its.filter((work) => hasAll(work, words))
  const found = having(all.left)
  const out = await madeLeftOut(having(all.out), rejected, works)
  const told = found.slice(0, limit)
  const data = { made: told.map(dataOfMade) }
  if (all.left.length + all.out.length === 0) {
    const said = 'Nothing was made here yet. make_music makes a piece, and make_sound a sound.'
    return { text: said, data }
  }
  if (told.length === 0) {
    const said =
      words.length === 0
        ? 'Nothing else was made here.'
        : `Nothing${out.size > 0 ? ' else' : ''} that was made here has ${quoted(text)} in its title or its tags. Without "text" all of it is listed.`
    return { text: [said, ...leftOutSaid(out)].join('\n\n'), data }
  }
  const many = found.length > told.length ? `${told.length} of ${found.length}, ` : ''
  const lines = (await listedLines(told, { works, workers }, rejected)).map((line) => `- ${line}`)
  return {
    text: [
      [`Made here, ${many}the last one first:`, ...lines].join('\n'),
      ...leftOutSaid(out),
      'describe_sounds tells all of any, with the document it was made from.',
    ].join('\n\n'),
    data,
  }
}
