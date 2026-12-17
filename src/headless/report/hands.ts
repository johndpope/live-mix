// What gives a machine away in the notes of a part: chords whose notes all
// begin in one instant, and notes that are all struck about as hard. It is
// known before any of it is heard. Neither is wrong, since a stab can be
// meant to be as even as that. What grows into its notes is passed over,
// because nobody hears when one of those begins, and so is what lies behind
// the rest. A kit is struck one drum at a time, and keeps time for the others.
// Where a hand performs a part, how far apart it strikes a chord is said there.
// How hard it strikes is heard step by step, so less of that is enough, and a
// bass is steady under it on purpose. Both are habits, and true of all that a
// part plays, so neither has a time.

import { depthOf } from '../piece/depth'
import { type PlayedPart } from '../piece/perform'
import { groupOf, type Role } from '../piece/roles'
import { quoted } from '../say'
import { type Found } from './moments'
import { isPiece } from './notes'
import { listedShort, rounded } from './say'
import { type Remark } from './types'

/** What nobody follows note by note, whatever plays it. */
const BEHIND: readonly Role[] = ['pad', 'drone', 'effect', 'texture']
/** The notes of a chord that all begin within this begin in one instant, in seconds. Of eight chords in a row the middle one was as close as that in 3 stretches of a thousand, in 88 performances of 22 pianists. */
const AN_INSTANT_SEC = 0.01
/** So many chords have to be struck like that, and so many times has a part to strike, before a habit can be heard in it. */
const CHORDS = 8
const STRIKES = 12
/**
 * Of what a part strikes, the softest and the hardest tenth are left aside. What
 * is left is even where its hardest is less than so many times its softest. Over
 * a whole excerpt of two slow pieces none of those pianists came as near to that
 * as 1.6.
 */
const ASIDE = 0.1
const UNEVEN = 1.5
/**
 * What a hand performs is even where in addition fewer than so many of 127 lie
 * between the two. No performance of those pianists had fewer than 15. On most
 * instruments a hand makes a quarter to a third of a decibel of each, so all of
 * them together are about as much as those times make of a note by the usual law.
 * An organ hardly gets louder however hard it is struck, and a few others get
 * little. Nothing that is known here tells which: that only shows once they are
 * heard.
 */
const APART = 13
/** How hard a note can be struck, as a document counts it. */
const HARDEST = 127

/** What a part strikes on one beat of the piece: one note, or the several of a chord. */
interface Strike {
  readonly pitches: ReadonlySet<number>
  /** From when the first of them begins to when the last does, in seconds. */
  readonly spreadSec: number
  /** How hard the hardest of them is struck, of 127. */
  readonly strength: number
}

/** A part, and what it strikes. */
interface Struck {
  readonly name: string
  readonly strikes: readonly Strike[]
  /** Whether a hand performs it, a little of the way or all of it. */
  readonly isByHand: boolean
  /** Whether each step of its strikes is heard as a hand means it, and not as its instrument answers by itself. */
  readonly isDeep: boolean
  /** Whether it is a bass that a hand performs, which goes less far than the rest so that they can stand on it. */
  readonly isSteady: boolean
}

/** What shows in the notes of a piece that no hand played them. */
export function handsIn(parts: readonly PlayedPart[]): Found<Remark>[] {
  const struck = parts.filter(isStruck).map((played): Struck => {
    const { name, role, performing } = played.part
    const isByHand = (performing?.amount ?? 0) > 0
    return {
      ...{ name, strikes: strikesOf(played), isByHand },
      ...{ isDeep: depthOf(played) > 0, isSteady: isByHand && role === 'bass' },
    }
  })
  const chordsOf = ({ strikes, ...part }: Struck): Struck => ({
    ...{ ...part, strikes: strikes.filter(({ pitches }) => pitches.size > 1) },
  })
  const atOnce = struck.map(chordsOf).filter(({ strikes, isByHand }) => {
    const spreads = inTurn(strikes.map(({ spreadSec }) => spreadSec))
    if (isByHand || spreads.length < CHORDS) return false
    return spreads[spreads.length >> 1] < AN_INSTANT_SEC
  })
  const even = struck.filter((part) => {
    if (part.isSteady || part.strikes.length < STRIKES) return false
    const [least, most] = strengthsOf(part)
    return most < least * UNEVEN && (!part.isDeep || most - least < APART)
  })
  const says = (
    code: Remark['code'],
    those: readonly Struck[],
    said: (named: (figureOf: (part: Struck) => string) => string) => string,
  ): Found<Remark>[] => {
    if (those.length === 0) return []
    const named = (figureOf: (part: Struck) => string): string =>
      listedShort(those.map((part) => `${quoted(part.name)} (${figureOf(part)})`))
    const parts = those.map(({ name }) => name)
    return [{ its: { code, said: said(named), parts }, where: [] }]
  }
  return [
    ...says(
      'struck_at_once',
      atOnce,
      (named) =>
        `the notes of each chord of ${named(({ strikes }) => `${strikes.length}`)} begin in one instant, as no hand strikes them: "performing": true has a hand play it, and "roll" in the "feel" of a part spreads its chords over so many milliseconds`,
    ),
    ...says('one_touch', even, (named) => {
      const range = (part: Struck): string =>
        [...new Set(strengthsOf(part).map((strength) => rounded(strength, 0)))].join(' to ')
      const isOne = even.length === 1
      const its = isOne ? 'strikes all of its notes' : 'each strike all of their notes'
      const byHand = even.every(({ isByHand }) => isByHand)
        ? ''
        : `"performing": true has a hand play ${isOne ? 'it' : 'them'}, `
      const move = JSON.stringify(`${even[0].name}.dynamics`)
      return `${named((part) => `${range(part)} of ${HARDEST}`)} ${its} about as hard: ${byHand}"@" behind a note says how hard it is struck, and a move of ${move} lets a stretch grow or fall`
    }),
  ]
}

/** Whether somebody could be heard to strike it. */
function isStruck({ part: { role, sound } }: PlayedPart): boolean {
  if (sound.drums !== undefined || groupOf(role) === 'drums' || BEHIND.includes(role)) return false
  return sound.plays.kind !== 'instrument' || sound.plays.swells === undefined
}

/** What a part strikes, a beat at a time. A piece of a recording was never struck here. */
function strikesOf({ notes }: PlayedPart): Strike[] {
  const beats = new Map<number, { pitches: Set<number>; at: number[]; strengths: number[] }>()
  for (const note of notes) {
    if (isPiece(note)) continue
    const its = beats.get(note.beat) ?? { pitches: new Set(), at: [], strengths: [] }
    its.pitches.add(note.note)
    its.at.push(note.atSec)
    its.strengths.push(note.gain * HARDEST)
    beats.set(note.beat, its)
  }
  return [...beats.values()].map(({ pitches, at, strengths }) => ({
    ...{ pitches, spreadSec: Math.max(...at) - Math.min(...at) },
    strength: Math.max(...strengths),
  }))
}

/** How hard it strikes at the least and at the most, but for what is left aside. */
function strengthsOf({ strikes }: Struck): readonly [least: number, most: number] {
  const strengths = inTurn(strikes.map(({ strength }) => strength))
  const aside = Math.round((strengths.length - 1) * ASIDE)
  return [strengths[aside], strengths[strengths.length - 1 - aside]]
}

const inTurn = (values: readonly number[]): number[] => [...values].sort((a, b) => a - b)
