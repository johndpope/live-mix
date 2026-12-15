// Looking through what was made here. Whoever made something asks for it by
// what it was called, so all the words have to be there: in its title, in its
// tags or in what it says it is about.

import { type JsonObject, type JsonValue } from '../../core/json'
import { wordsOf } from '../../library/names'
import { meaningOf, stem } from '../../library/words'
import { quoted } from '../say'
import { madeLine } from './describe-made'
import { type SoundKind } from './look'
import { versionsSaid } from './memory-works'
import { leftOutOf, type Rejected, rejectedBy } from './rejected'
import { leftOutSaid } from './say-rejected'
import { type ToolAnswer } from './tool'
import { type ListedWork, versionName, type Works } from './works'

/** How many sounds are told of beside what else was found. */
const BESIDE = 3

/** The words of a text that say something. "The" and "some" do not. */
const saidIn = (text: string): string[] =>
  wordsOf(text).flatMap((word) => (meaningOf(word)?.nothing ? [] : [stem(word)]))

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

/** Something that was made as a program reads of it. */
export const dataOfMade = (work: ListedWork): JsonObject => ({
  ...{ id: newestOf(work), kind: work.kind, title: work.title },
})

/** Something that was made in a line, which begins with its newest version. */
export function listedLine(work: ListedWork): string {
  const { kind, title, versions, seconds } = work
  const line = madeLine({ name: newestOf(work), kind, title }, seconds)
  return versions.length > 1 ? `${line}, the newest of ${versionsSaid(versions)}` : line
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
  return (await works.all()).filter(isMeant).slice(0, BESIDE)
}

/** All that was made here and was not rejected, or what of it has the words, the last made first. */
export async function findMade(
  works: Works,
  text = '',
  limit = Infinity,
  rejected: Rejected = rejectedBy([]),
): Promise<ToolAnswer> {
  const all = await works.all()
  const words = saidIn(text)
  const having = all.filter((work) => hasAll(work, words))
  const out = leftOutOf(
    having.map((work) => ({ id: newestOf(work) })),
    rejected,
  )
  const found = having.filter((work) => !rejected.by({ id: newestOf(work) }))
  const told = found.slice(0, limit)
  const data = { made: told.map(dataOfMade) }
  if (all.length === 0) {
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
  const lines = told.map((work) => `- ${listedLine(work)}`)
  return {
    text: [
      [`Made here, ${many}the last one first:`, ...lines].join('\n'),
      ...leftOutSaid(out),
      'describe_sounds tells all of any, with the document it was made from.',
    ].join('\n\n'),
    data,
  }
}
