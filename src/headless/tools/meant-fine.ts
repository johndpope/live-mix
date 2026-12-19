// What somebody means who calls something fine in other words than those it was
// called wrong in. Where they are the words of one complaint, but for what stands
// in front of them, it is that one. Else nobody guesses: what still stands is
// named, each with the call that takes it off, and whoever heard the person can
// tell which of it they mean.

import { heardIn, type Lesson } from '../listening/lessons'
import { behindCode } from '../listening/reading'
import { type NowFine } from '../listening/say-lesson'
import { compared, once } from '../listening/standing'
import { type Label } from '../listening/verdicts'
import { type Here } from '../listening/whose'
import { listed } from '../names'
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
 * it is none or of several. A name by itself does not say what was wrong with it.
 */
export function meantBy(entry: string, open: readonly Lesson[]): string | undefined {
  const said = waysOf(entry)
  const those = open.flatMap(({ words, parts }) => {
    if (words === undefined) return []
    const names = parts.map(compared)
    const all = [words, words.slice(words.indexOf(':') + 1)].flatMap(waysOf)
    return all.some((its) => said.includes(its) && !names.includes(its)) ? [words] : []
  })
  const [one, ...others] = once(those)
  return others.length === 0 ? one : undefined
}

/** What still stands that some entries of "fine" can be meant for. */
export interface CanMean {
  /** Each as the call that takes it off, the newest first. */
  readonly calls: readonly NowFine[]
  /** How many others stand that can be meant as well. */
  readonly more: number
}

/** Whether something they called wrong was said under a code. */
const isUnder = ({ code, words = '' }: Lesson, its: string): boolean =>
  code === its || behindCode(words, its) !== undefined

/**
 * The entry that is on this one alone: their words, or the code with whom it is of
 * where they say no more. A yes to a reel has none of theirs, and a code by itself is
 * on all that was said under it.
 */
const ownEntry = ({ code = '', words = code, parts }: Lesson): string =>
  behindCode(words, code) === '' && parts.length > 0 ? `${code}: ${listed(parts)}` : words

/**
 * What entries of "fine" can be meant for that took nothing back. An entry with a
 * code is meant for what stands under that one, and of the version `of` that it is
 * said of this is told by itself. One without is meant for what has a word in common
 * with it, and can be meant for anything where nothing has. `open` is what stands,
 * the newest first.
 */
export async function canMean(
  idle: readonly Label[],
  { of, open }: { readonly of: string; readonly open: readonly Lesson[] },
  host: Pick<ToolHost, 'works' | 'records'>,
  here: Here,
): Promise<CanMean> {
  const codes = idle.flatMap(({ code }) => code ?? [])
  const plain = idle.filter(({ code }) => code === undefined)
  const said = plain.flatMap(({ words }) => wordsOf(words))
  const near = open.filter(({ code = '', words = '', parts }) =>
    [code, words, ...parts].flatMap(wordsOf).some((one) => said.some((its) => isOneWord(one, its))),
  )
  const those = near.length > 0 || plain.length === 0 ? near : open
  const isCoded = (lesson: Lesson): boolean =>
    heardIn(lesson).at(-1)?.of !== of && codes.some((code) => isUnder(lesson, code))
  const named = open.filter((lesson) => those.includes(lesson) || isCoded(lesson))
  const calls = new Map<string, NowFine>()
  let told = 0
  for (; told < named.length && calls.size < MOST; told += 1) {
    const lesson = named[told]
    const its = { ...lesson, heard: heardIn(lesson), words: ownEntry(lesson) }
    const now = await nowFine(its, host, here)
    if (now) calls.set(JSON.stringify(now), now)
  }
  const all = plain.length > 0 ? open : named
  return { calls: [...calls.values()], more: all.length - told }
}
