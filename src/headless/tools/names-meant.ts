// What a person can mean by a name that nothing here has. Whoever heard
// "Foggy pier" speaks of "the foggy one", and by its letters that is hardly
// like it: what tells is a word that both have. No name of this kind is ever
// taken for the thing itself. An answer that finds nothing under it says what
// it can be, and whoever asked sends that.

import { wordsOf } from '../../library/names'
import { meaningOf, stem } from '../../library/words'
import { apartFrom, nearestNames } from '../names'
import { type Nowhere } from './memory-works'
import { type Rejected, rejectedBy } from './rejected'
import { namesLeft } from './rejections-kept'
import { isAnswered, type ListedWork, readWorkName, versionName, type Works } from './works'

/** How many names an answer offers for one that leads nowhere. */
const OFFERED = 3

/** The words of a text that say something. "The" and "some" do not. */
const sayingIn = (text: string): string[] =>
  wordsOf(text).filter((word) => !meaningOf(word)?.nothing)

/** The same as they are compared: "windows" is "window". */
export const saidIn = (text: string): string[] => sayingIn(text).map(stem)

/** What only points at something. */
const POINTING = new Set(['the', 'this', 'that', 'these', 'those', 'one'])

/** All other words of a text, compared in the same way. "Stereo" says nothing of a sound, and can stand in its name. */
export const wordsIn = (text: string): string[] =>
  wordsOf(text)
    .filter((word) => !POINTING.has(word))
    .map(stem)

/** Whether a text speaks of drums and not of which: "the kit", "those drums", "the drum machine". */
export function saysDrums(text: string): boolean {
  const isKit = (word: string): boolean => stem(word) === 'kit'
  const said = wordsOf(text)
    .filter((word) => isKit(word) || !meaningOf(word)?.nothing)
    .join(' ')
  const { family, group } = meaningOf(said) ?? {}
  return isKit(said) || family === 'kit' || group === 'drums'
}

/** A reel and a trial have the words of what they were made of, and come behind that. */
export const answeredLast = (one: ListedWork, other: ListedWork): number =>
  Number(isAnswered(one.kind)) - Number(isAnswered(other.kind))

/** The name of one as every tool takes it: with its newest version where it has several. */
const sentAs = ({ name, versions }: ListedWork): string =>
  versions.length === 1 ? name : versionName(name, Math.max(...versions))

/**
 * The names of what was made here that another one can be meant for, the
 * likeliest first: what has a word of it in its title, and behind that what is
 * only spelled like it, of which `near` has the names.
 */
export async function namesMeant(
  asked: string,
  near: readonly string[],
  works: Works,
  rejected: Rejected = rejectedBy([]),
): Promise<readonly string[]> {
  // A name with a version was taken from an answer, and has a letter wrong at most.
  const words = readWorkName(asked).version === undefined ? sayingIn(asked) : []
  const stems = new Set(words.map(stem))
  const having = (stems.size === 0 ? [] : await works.all()).flatMap((work) => {
    const its = saidIn(work.title)
    const count = [...stems].filter((word) => its.includes(word)).length
    // Nobody has heard a draft.
    if (count === 0 || work.versions.length === 0) return []
    return [{ work, count, apart: apartFrom(words.join(' '), work.name) }]
  })
  const names = having
    .sort((a, b) => b.count - a.count || answeredLast(a.work, b.work) || a.apart - b.apart)
    .map(({ work }) => sentAs(work))
  const left = await namesLeft(names, works, rejected)
  const isNamed = new Set(having.map(({ work }) => work.name))
  const others = nearestNames(asked, near).filter((name) => !isNamed.has(name))
  return [...left, ...others].slice(0, OFFERED)
}

/** Why a name leads nowhere, with those that it can be meant for. One that asks for a version is told of the versions there are. */
export async function withMeant(
  asked: string,
  found: Nowhere,
  works: Works,
  rejected?: Rejected,
): Promise<Nowhere> {
  if (readWorkName(asked).version !== undefined) return found
  const near = await namesMeant(asked, found.near, works, rejected)
  return near.length > 0 ? { ...found, near } : found
}
