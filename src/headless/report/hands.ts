// What gives a machine away in the notes of a part: chords whose notes all
// begin in one instant, and notes that are all struck about as hard. It is
// known before any of it is heard. Neither is wrong, since a stab can be
// meant to be as even as that. What grows into its notes is passed over,
// because nobody hears when one of those begins, and so is what lies behind
// the rest. A kit is struck one drum at a time, and keeps time for the others.
// Where a hand performs a part, how far apart it strikes a chord is said there.

import { type PlayedPart } from '../piece/perform'
import { groupOf, type Role } from '../piece/roles'
import { type Timeline } from '../piece/timeline'
import { quoted } from '../say'
import { barsOf, eachWith, type Found, joined, type Spot } from './moments'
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
/** Of what a part strikes, the softest and the hardest tenth are left aside. What is left is even where its hardest is less than so many times its softest. Over a whole excerpt none of those pianists came as near to that as 1.6. */
const ASIDE = 0.1
const UNEVEN = 1.5
/** How hard a note can be struck, as a document counts it. */
const HARDEST = 127

/** What a part strikes on one beat of the piece: one note, or the several of a chord. */
interface Strike {
  readonly beat: number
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
}

/** What shows in the notes of a piece that no hand played them. */
export function handsIn(parts: readonly PlayedPart[], timeline: Timeline): Found<Remark>[] {
  const struck = parts.filter(isStruck).map((played): Struck => ({
    ...{ name: played.part.name, strikes: strikesOf(played) },
    isByHand: (played.part.performing?.amount ?? 0) > 0,
  }))
  const chordsOf = ({ strikes, ...part }: Struck): Struck => ({
    ...{ ...part, strikes: strikes.filter(({ pitches }) => pitches.size > 1) },
  })
  const atOnce = struck.map(chordsOf).filter(({ strikes, isByHand }) => {
    const spreads = inTurn(strikes.map(({ spreadSec }) => spreadSec))
    if (isByHand || spreads.length < CHORDS) return false
    return spreads[spreads.length >> 1] < AN_INSTANT_SEC
  })
  const even = struck.filter((part) => {
    const [least, most] = strengthsOf(part)
    return part.strikes.length >= STRIKES && most < least * UNEVEN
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
    return [{ its: { code, said: said(named), parts }, where: playedIn(those, timeline) }]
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
      const its = even.length === 1 ? 'strikes all of its notes' : 'each strike all of their notes'
      const move = JSON.stringify(`${even[0].name}.dynamics`)
      return `${named((part) => `${range(part)} of ${HARDEST}`)} ${its} about as hard: "@" behind a note says how hard it is struck, and a move of ${move} lets a stretch grow or fall`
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
  return [...beats].map(([beat, { pitches, at, strengths }]) => ({
    ...{ beat, pitches, spreadSec: Math.max(...at) - Math.min(...at) },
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

/** The bars in which some parts strike that, those with the most of it first. */
function playedIn(parts: readonly Struck[], timeline: Timeline): Spot[] {
  const bars = barsOf(timeline)
  return eachWith(
    parts.map(({ name, strikes }) => {
      const times = new Map<number, number>()
      for (const { beat } of strikes) {
        const { bar } = timeline.barAt(beat)
        times.set(bar, (times.get(bar) ?? 0) + 1)
      }
      const those = bars.flatMap((bar) => {
        const weight = times.get(bar.number)
        return weight === undefined ? [] : [{ ...bar, weight }]
      })
      return { name, where: joined(those) }
    }),
  )
}
