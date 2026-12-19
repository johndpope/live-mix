// What gives a machine away in the notes of a part: chords whose notes all
// begin in one instant, and notes that are all struck about as hard. It is
// known before any of it is heard. Neither is wrong, since a stab can be
// meant to be as even as that. What grows into its notes is passed over,
// because nobody hears when one of those begins, and so is what lies behind
// the rest. A kit is struck one drum at a time, and keeps time for the others.
// Where a hand performs a part, how far apart it strikes a chord is said there.
// How hard it strikes is heard step by step, so less of that is enough, and a
// bass is steady under it on purpose. So is a bass that plays with drums, whoever
// plays it: it is meant to be as even as they are. What goes round with the drums
// is to come the same each time, so no hand is offered to that, and what is asked
// of it is only whether the strokes of its figure are all alike. Both are habits,
// and true of all that a part plays, so neither has a time.

import { depthOf } from '../piece/depth'
import { type PlayedPart } from '../piece/perform'
import { groupOf, type Role } from '../piece/roles'
import { quoted } from '../say'
import { type Found } from './moments'
import { isPiece } from './notes'
import { listedShort, rounded } from './say'
import { isDrum } from './struck'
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
  /** Whether it is a bass that is even on purpose: the rest stands on it where a hand performs it, and it is one with the drums where they play. */
  readonly isSteady: boolean
  /** Whether it goes round with the drums, */
  readonly isLocked: boolean
  /** and how many strokes its figure has then, where they are all struck alike. */
  readonly alike: number | undefined
}

/** What shows in the notes of a piece that no hand played them. Those that are locked, by their names, go round with the drums, and some of those with all the strokes of their figure alike. */
export function handsIn(
  parts: readonly PlayedPart[],
  locked: ReadonlyMap<string, number | undefined>,
): Found<Remark>[] {
  const withDrums = parts.some((part) => isDrum({ part }))
  const struck = parts.filter(isStruck).map((played): Struck => {
    const { name, role, performing } = played.part
    const isByHand = (performing?.amount ?? 0) > 0
    return {
      ...{ name, strikes: strikesOf(played), isByHand },
      ...{ isDeep: depthOf(played) > 0, isSteady: role === 'bass' && (isByHand || withDrums) },
      ...{ isLocked: locked.has(name), alike: locked.get(name) },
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
    if (part.isLocked && part.alike === undefined) return false
    // A hand strikes a figure another way each time, so it is counted like all else that a hand plays as well.
    if (part.isLocked && !part.isByHand) return true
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
        `the notes of each chord of ${named(({ strikes }) => `${strikes.length}`)} begin in one instant, as no hand strikes them: ${handFor(atOnce, ', and ')}"roll" in ${atOnce.length === 1 ? 'its' : 'their'} "feel" spreads them over so many milliseconds`,
    ),
    ...says('one_touch', even, (named) => {
      const range = (part: Struck): string =>
        [...new Set(strengthsOf(part).map((strength) => rounded(strength, 0)))].join(' to ')
      const how = `${handFor(even, ', ')}"@" behind a note, or X, x and o in a "rhythm", say how hard`
      const [{ name, alike }] = even
      if (even.length === 1 && alike !== undefined) {
        return `${quoted(name)} strikes all ${alike} strokes of its figure about as hard: ${how}`
      }
      const its = even.length === 1 ? 'strikes all of its notes' : 'each strike all of their notes'
      const which = (part: Struck): string =>
        part.alike === undefined ? `${range(part)} of ${HARDEST}` : 'in its figure'
      // A stretch that grows leaves the strokes inside of a figure as they are to each other.
      const grows = even.find((part) => part.alike === undefined)
      const move = grows && JSON.stringify(`${grows.name}.dynamics`)
      return `${named(which)} ${its} about as hard: ${how}${move ? `, and a move of ${move} lets it grow or fall` : ''}`
    }),
  ]
}

/** What has a hand play them, up to what comes behind it. Only those that have none yet, and none that go round with the drums: a hand rolls the chords, and slows the end down where no drum plays there. */
function handFor(those: readonly Struck[], behind: string): string {
  const free = those.filter(({ isByHand, isLocked }) => !isByHand && !isLocked)
  if (free.length === 0) return ''
  const all = those.length === 1 ? 'it' : 'them'
  const whom =
    free.length === those.length ? all : listedShort(free.map(({ name }) => quoted(name)))
  return `"performing": true has a hand play ${whom}${behind}`
}

/** Whether it is one that is followed note by note: no drum, and nothing that lies behind the others. */
export const isInFront = ({ part: { role, sound } }: PlayedPart): boolean =>
  sound.drums === undefined && groupOf(role) !== 'drums' && !BEHIND.includes(role)

/** Whether somebody could be heard to strike it. */
export function isStruck(played: PlayedPart): boolean {
  const { plays } = played.part.sound
  return isInFront(played) && (plays.kind !== 'instrument' || plays.swells === undefined)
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
