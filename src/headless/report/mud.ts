// Where a pedal lets low notes ring on into another harmony. That is the
// commonest fault there is with one, and the notes alone do not show it to
// whoever cannot hear it. A place is told of only where it is heard: a false
// alarm sends somebody to mend what is well.

import { mod } from '../../core/makers/key'
import { pitchName, usesFlats } from '../music'
import { fadesIn } from '../piece/fading'
import { NEAREST_SEC } from '../piece/foot'
import { HARMONY, type Turn, turnsIn } from '../piece/harmony'
import { HELD_GAIN, type HeldNote, type PlayedNote, type PlayedPart } from '../piece/perform'
import { ringsIn } from '../piece/ringing'
import { type PlacedSection, type Timeline } from '../piece/timeline'
import { quoted } from '../say'
import { type Found, type Spot, type Stretch } from './moments'
import { listedShort, rounded } from './say'
import { type Told, UNTOLD } from './told'
import { type Remark } from './types'

/** What rings on from under C3 into another harmony is heard as mud. */
const LOW = 48
/** It is mud where it does so for more than a beat, and a hand is never quite on the beat. */
const FOREIGN_BEATS = 1.1
/** A half step or two beside the new bass it is heard sooner, and also where it is a tone of the chord. */
const BESIDE = 2
const BESIDE_BEATS = 0.9
/** No foot is changed twice in less time, so none is asked to. The loosest hand is 30 ms off its beat. */
const SOONEST_SEC = NEAREST_SEC + 0.03
/** A fifth over its bass sounds as one with that in any harmony. */
const FIFTH = 7
/** With too few tones to be sure of, it can have a third there as well, or its root over that. */
const CAN_BE: readonly number[] = [3, 4, 8]
/** A pedal that is up for some of so many beats before a harmony comes up for it. */
const EARLY = 0.5
/** How many places are named. */
const NAMED = 3
const NEAR = 1e-3

/** Why low notes ring on: their pedal does not come up, or their keys are still down as it goes down again. */
const WHYS = {
  over: (name: string, places: string) =>
    `${name} keeps its pedal down while the harmony changes, so low notes ring on for a beat or more: ${places}. A change on that beat damps them: "pedal": "chords", or a mark there`,
  held: (name: string, places: string) =>
    `${name} still holds low notes as its pedal goes down again after a change, so they ring on into the next harmony: ${places}. Let go with the change they are damped: a "hold" of 1 or less, or shorter notes`,
} as const
type Why = keyof typeof WHYS

/**
 * Each part whose low notes ring on into another harmony for its pedal, with
 * the places, and what to do. Where one of its notes, low or not, was heard to
 * rub there for that pedal, it is told by itself, and one change answers both.
 * So does a change of the pedal that is told for another place of the section.
 */
export const mudSaid = (
  parts: readonly PlayedPart[],
  timeline: Timeline,
  told: Told = UNTOLD,
): Found<Remark>[] =>
  parts.flatMap((played) => {
    const mud = mudIn(played, timeline, told)
    const { name } = played.part
    return (['over', 'held'] as const).flatMap((why): Found<Remark>[] => {
      const { places, sections, where } = mud[why]
      if (where.length === 0) return []
      const said = WHYS[why](quoted(name), listedShort([...places.values()], NAMED))
      const its = { code: 'muddy_pedal', said, parts: [name], sections: [...sections] } as const
      return [{ its, where }]
    })
  })

/** A key of a part on its beat of the piece, struck or held, and how hard it went down, 0 to 1. */
type Key = (PlayedNote | HeldNote) & { readonly beat: number; readonly gain: number }

/** What a part plays. What it holds all the way round a loop is never let go. */
const keysOf = ({ notes, held }: PlayedPart, timeline: Timeline): Key[] => [
  ...notes,
  ...held
    .filter(({ round }) => !round)
    .map((key) => ({ ...key, beat: timeline.beatAt(key.atSec), gain: HELD_GAIN })),
]

/** A note of a part that has a pedal, and until when it is heard. */
interface RungNote {
  readonly beat: number
  readonly atSec: number
  /** Its key, and the tone that is nearest to that. */
  readonly note: number
  readonly pitch: number
  readonly gain: number
  /** When its key is let go. */
  readonly letGoSec: number
  readonly untilSec: number
}

/** A harmony at its place in a piece. */
interface Placed extends Turn {
  readonly atSec: number
  /** Whether it comes once more, in the next round of a loop. It is heard at the start of that. */
  readonly isAgain?: boolean
  readonly place: PlacedSection
  /** What the part strikes in its first beat, from the lowest up. */
  readonly struck: readonly number[]
}

/** Where low notes of a part ring on into another harmony. */
interface Mud {
  /** Each place once, however often its section comes: `F2 under G (A, bar 3, beat 1)`, by where that is. */
  readonly places: Map<string, string>
  readonly sections: Set<string>
  /** Every time that it is heard. */
  readonly where: Spot[]
}

function mudIn(
  played: PlayedPart,
  timeline: Timeline,
  { isTold, isLetUp, tunedBy }: Told,
): Record<Why, Mud> {
  const none = (): Mud => ({ places: new Map(), sections: new Set(), where: [] })
  const found = { over: none(), held: none() }
  const keys = keysOf(played, timeline)
  const rung = rungNotesOf(played, keys, timeline)
  const higher = Math.round(tunedBy(played.part.name))
  const low = rung.filter(({ pitch }) => pitch + higher < LOW)
  if (low.length === 0) return found
  const harmonies = harmoniesOf(keys, timeline, higher)
  const foot = [0, ...(timeline.loop ? [timeline.seconds] : [])].flatMap((lapSec) =>
    (played.pedal ?? []).map(({ atSec, depth }) => ({ atSec: lapSec + atSec, depth })),
  )
  /** From when to when its pedal is up. */
  const ups = foot.flatMap(({ atSec, depth }, i) =>
    depth === 0 ? [{ from: atSec, to: foot[i + 1]?.atSec ?? Infinity }] : [],
  )

  /** Why a note is mud in a harmony, or nothing where it is none. */
  const whyOf = (note: RungNote, i: number): Why | undefined => {
    const { beat, atSec } = harmonies[i]
    const mayLast = beatsFor(note.pitch, harmonies[i])
    if (mayLast === Infinity) return undefined
    const lateSec = Math.max(timeline.secondsAt(beat + mayLast), atSec + SOONEST_SEC)
    // A finger that is still down by then was meant to be.
    if (note.untilSec <= lateSec || note.letGoSec >= lateSec) return undefined
    // One that is at home again by then was foreign for a moment.
    for (let next = i + 1; next < harmonies.length; next += 1) {
      if (harmonies[next].atSec > lateSec - NEAR) break
      if (beatsFor(note.pitch, harmonies[next]) === Infinity) return undefined
    }
    const earlySec = timeline.secondsAt(beat - EARLY)
    // With the note itself it comes up for what was there before.
    const isUp = ups.some(({ from, to }) => from > note.atSec && to > earlySec && from < lateSec)
    return isUp ? 'held' : 'over'
  }

  harmonies.forEach((harmony, i) => {
    const during = lastsIn(harmony, harmonies[i + 1]?.atSec, timeline)
    const isLeft = ({ beat, untilSec }: RungNote): boolean =>
      beat < harmony.beat - NEAR && untilSec > harmony.atSec
    const isAnswered = (note: RungNote): boolean =>
      isLeft(note) && note.untilSec > note.letGoSec + NEAR && isTold(played.part.name, note, during)
    if (rung.some(isAnswered)) return
    const left = low.filter(isLeft).map((note) => ({ note, why: whyOf(note, i) }))
    for (const why of ['over', 'held'] as const) {
      const notes = left.filter((each) => each.why === why).map(({ note }) => note)
      const { section } = harmony.place
      if (notes.length === 0 || (why === 'over' && isLetUp(played.part.name, section.name)))
        continue
      const { places, sections, where } = found[why]
      const at = whereIs(harmony, timeline)
      if (!places.has(at)) places.set(at, `${namesOf(notes, harmony)} ${at}`)
      sections.add(section.name)
      where.push(heardIn(harmony, during, notes, timeline))
    }
  })
  return found
}

/** When a harmony is heard, until the next one comes. It is over with its round, as everything is that is told of. */
function lastsIn(
  { atSec, isAgain = false }: Placed,
  nextSec: number | undefined,
  { seconds }: Timeline,
): Stretch {
  const before = isAgain ? seconds : 0
  return {
    startSec: atSec - before,
    endSec: Math.min(nextSec ?? Infinity, before + seconds) - before,
  }
}

/** When some notes are heard in a harmony. The more of them ring on, the longer and the harder they were struck, the worse it is. */
function heardIn(
  { beat, atSec, isAgain = false }: Placed,
  { startSec, endSec }: Stretch,
  notes: readonly RungNote[],
  { beats }: Timeline,
): Spot {
  const lasts = notes.map(({ untilSec }) => Math.min(untilSec - atSec, endSec - startSec))
  return {
    ...{ startSec, endSec: startSec + Math.max(...lasts) },
    weight: notes.reduce((sum, { gain }, i) => sum + gain * lasts[i], 0),
    beat: isAgain ? beat - beats : beat,
  }
}

/** For how many beats a low note may ring on in a harmony before it is mud: for good where it is at home. */
function beatsFor(pitch: number, { tones, bass, struck }: Placed): number {
  if (bass === undefined) return Infinity
  const isBeside = (other: number): boolean => other !== pitch && Math.abs(other - pitch) <= BESIDE
  const lowest = struck.find((each) => tones.has(each % 12))
  if (lowest !== undefined && isBeside(lowest)) return BESIDE_BEATS
  if (tones.has(pitch % 12)) return Infinity
  const over = mod(pitch - bass, 12)
  const canBe = over === FIFTH || (tones.size < HARMONY && CAN_BE.includes(over))
  return canBe && !struck.some(isBeside) ? Infinity : FOREIGN_BEATS
}

function rungNotesOf(played: PlayedPart, keys: readonly Key[], timeline: Timeline): RungNote[] {
  if (!played.pedal) return []
  // None for a sound that rings as long without a pedal, which is not to blame for it.
  const heardSec = fadesIn(played.part.sound)
  const rings = ringsIn(played, keys, timeline)
  return keys.map(({ beat, atSec, durSec, note, gain }, i) => ({
    ...{ beat, atSec, note, pitch: Math.round(note), gain },
    ...{ letGoSec: atSec + durSec, untilSec: atSec + Math.min(rings[i], heardSec) },
  }))
}

/**
 * The harmonies of a piece, one after the other, by the keys that sound them on
 * an instrument that is heard so many half steps higher. Those of a loop come
 * round once more, for what rings on over its end.
 */
function harmoniesOf(keys: readonly Key[], timeline: Timeline, higher: number): Placed[] {
  const inOrder = [...keys].sort((a, b) => a.beat - b.beat)
  let from = 0
  const once = timeline.places.flatMap((place) =>
    turnsIn(place, keys).map((turn, n, turns): Placed => {
      const until = Math.min(turn.beat + 1, turns[n + 1]?.beat ?? Infinity) - NEAR
      while (from < inOrder.length && inOrder[from].beat < turn.beat - NEAR) from += 1
      const struck: number[] = []
      for (let i = from; i < inOrder.length && inOrder[i].beat < until; i += 1) {
        struck.push(Math.round(inOrder[i].note))
      }
      struck.sort((a, b) => a - b)
      return {
        ...byItsKeys(turn, place, higher),
        atSec: timeline.secondsAt(turn.beat),
        place,
        struck,
      }
    }),
  )
  const again = once.map((each) => ({
    ...{ ...each, isAgain: true },
    beat: each.beat + timeline.beats,
    atSec: each.atSec + timeline.seconds,
  }))
  // The same chord once more is no other harmony.
  return [...once, ...(timeline.loop ? again : [])].filter(
    ({ symbol }, i, all) => symbol === undefined || symbol !== all[i - 1]?.symbol,
  )
}

/** A harmony by the keys that sound it. One that is told by what a part strikes is so already. */
function byItsKeys(turn: Turn, { section }: PlacedSection, higher: number): Turn {
  if (section.chords.length === 0) return turn
  const keyOf = (tone: number): number => mod(tone - higher, 12)
  const { tones, bass } = turn
  const keyed = { ...turn, tones: new Set([...tones].map(keyOf)) }
  return bass === undefined ? keyed : { ...keyed, bass: keyOf(bass) }
}

/** Where a harmony begins, as somebody finds it in the document. */
function whereIs({ beat, place }: Placed, timeline: Timeline): string {
  const inBar = timeline.barAt(beat)
  const bar = inBar.bar - place.bar + 1
  return `(${place.section.name}, bar ${bar}, beat ${rounded(inBar.beat, 2)})`
}

function namesOf(notes: readonly RungNote[], { symbol, place }: Placed): string {
  const { key } = place.section
  const flats = key !== undefined && usesFlats(key)
  const names = [...new Set(notes.map(({ pitch }) => pitchName(pitch, flats)))]
  return `${listedShort(names)}${symbol === undefined ? '' : ` under ${symbol}`}`
}
