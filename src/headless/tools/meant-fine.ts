// What somebody means who calls something fine in other words than those it was
// called wrong in. Where they are the words of one complaint, but for what stands
// in front of them, it is that one. Else nobody guesses: what still stands is
// named, each with the call that takes it off, and whoever heard the person can
// tell which of it they mean.

import { type Subject } from '../listening/claims'
import { heardIn, type Lesson } from '../listening/lessons'
import { behindCode, isNames, itemsIn, namesIn } from '../listening/reading'
import { type NowFine } from '../listening/say-lesson'
import { type HeardVersion } from '../listening/spoken-of'
import { compared, once } from '../listening/standing'
import { type Label } from '../listening/verdicts'
import { type Here } from '../listening/whose'
import { type ToolHost } from './host'
import { nowFine } from './now-fine'

/** How many are named at once. */
const MOST = 3

/** Words that tell nothing of what something is about. */
const EMPTY = new Set(
  [
    'a an and any are as at be been but by d did do does for from had has have he here i in is it',
    'its ll m me my no not of on or our re s she so some t than that the their them then there these',
    'they this those to up ve was we were what when where which with you',
    'again all better bit fine good great just less little more much nice now ok okay quite really',
    'right sound sounds still too very',
  ].flatMap((line) => line.split(' ')),
)

const wordsOf = (text: string): string[] =>
  text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word !== '' && !EMPTY.has(word))

/** Whether two words are one, be it of one thing or of several: "hat" and "hats". */
const isOneWord = (one: string, other: string): boolean =>
  [one, `${one}s`, `${one}es`].includes(other) || [`${other}s`, `${other}es`].includes(one)

/** Some words as they are compared, and the same without a "the" in front of them. */
const waysOf = (words: string): string[] =>
  [words, words.trim().replace(/^the\s+/i, '')].map(compared)

/**
 * The words of the one complaint that an entry of "fine" is about, as it was kept:
 * the entry is what stands behind its code there, or lacks a "the". Undefined where
 * it is none or of several. Names by themselves do not say what was wrong with whom
 * they are of, be it somebody in the piece or whoever such a complaint is on.
 */
export function meantBy(
  entry: string,
  open: readonly Lesson[],
  { parts, sections }: Pick<Subject, 'parts' | 'sections'>,
): string | undefined {
  const whom = open.flatMap(heardIn).flatMap((its) => its.whom ?? [])
  if (isNames(itemsIn(entry, [...whom, ...sections, ...parts]))) return undefined
  const said = waysOf(entry)
  const those = open.flatMap(({ words }) => {
    if (words === undefined) return []
    const all = [words, words.slice(words.indexOf(':') + 1)].flatMap(waysOf)
    return all.some((its) => said.includes(its)) ? [words] : []
  })
  const [one, ...others] = once(those)
  return others.length === 0 ? one : undefined
}

/** The call that takes something off that still stands. */
export interface Meant extends NowFine {
  /** What it was said of, where that was made after the version they speak of now. */
  readonly later?: HeardVersion
}

/** What still stands that some entries of "fine" can be meant for. */
export interface CanMean {
  /** Each as the call that takes it off, the newest first. */
  readonly calls: readonly Meant[]
  /** How many others stand that can be meant as well. */
  readonly more: number
}

/** Whether something they called wrong was said under a code. */
const isUnder = ({ code, words = '' }: Lesson, its: string): boolean =>
  code === its || behindCode(words, its) !== undefined

/** The version that they speak of. */
interface Spoken {
  readonly of: string
  /** What stands of it and of all others of its title, the newest first. */
  readonly open: readonly Lesson[]
  /** Whether another one was made after it. */
  readonly isLater: (other: HeardVersion) => boolean
  /** Whom they leave out of what they call fine: the bass, in "all fine but the bass". */
  readonly out: readonly string[]
}

/**
 * What entries of "fine" can be meant for that took nothing back. An entry with a
 * code is meant for what stands under that one, and of the version `of` that it is
 * said of this is told by itself. One without is meant for what has a word in common
 * with it, and can be meant for anything where nothing has. None is meant for what is
 * of somebody whom they leave out.
 */
export async function canMean(
  idle: readonly Label[],
  { of, open, isLater, out }: Spoken,
  host: Pick<ToolHost, 'works' | 'records'>,
  here: Here,
): Promise<CanMean> {
  const codes = idle.flatMap(({ code }) => code ?? [])
  const plain = idle.filter(({ code }) => code === undefined)
  const names = out.flatMap(wordsOf)
  const said = plain.flatMap(({ words }) => wordsOf(words)).filter((its) => !names.includes(its))
  const near = open.filter(({ code = '', words = '', parts }) =>
    [code, words, ...parts].flatMap(wordsOf).some((one) => said.some((its) => isOneWord(one, its))),
  )
  const those = near.length > 0 || plain.length === 0 ? near : open
  const isCoded = (lesson: Lesson): boolean =>
    heardIn(lesson).at(-1)?.of !== of && codes.some((code) => isUnder(lesson, code))
  const isOut = ({ words = '', parts }: Lesson): boolean =>
    parts.some((name) => out.includes(name)) || namesIn(words, out).length > 0
  const named = open.filter(
    (lesson) => !isOut(lesson) && (those.includes(lesson) || isCoded(lesson)),
  )
  const calls = new Map<string, Meant>()
  let told = 0
  for (; told < named.length && calls.size < MOST; told += 1) {
    const lesson = named[told]
    const heard = heardIn(lesson)
    const now = await nowFine({ ...lesson, heard }, host, here)
    const later = heard.find(isLater)
    if (now) calls.set(JSON.stringify(now), { ...now, ...(later && { later }) })
  }
  const all = plain.length > 0 ? open : named
  return { calls: [...calls.values()], more: all.length - told }
}
