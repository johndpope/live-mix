// A note that another part holds a half step beside one that the tune holds.
// The chord can have both, as one with a major seventh has its seventh and its
// root, and the two rub all the same: a tune is followed note by note, and the
// other one stands right in it. So this is told sooner than two close tones of
// the parts around the tune are, in a line by itself, with a note that the
// other part could play there instead.

import { type HeldNote, type PlayedNote } from '../piece/perform'
import { type Role } from '../piece/roles'
import { counted, quoted } from '../say'
import { fitting, isFreeAt } from './harmony-fits'
import { type Place, worstFirst } from './harmony-groups'
import { type Mending, partOf, playerOf } from './harmony-recut'
import { type Meant } from './harmony-rubs'
import { beatOf, beatSaid, beatTimed, keySaid, lastsSaid, notesAt, spotOf } from './harmony-said'
import { type PlacedTone } from './harmony-scene'
import { type Found } from './moments'
import { around } from './tones-figures'
import { type Remark } from './types'

/** What is followed as a tune. */
const TUNES: ReadonlySet<Role> = new Set(['lead', 'voice'])
/** Why the two are of one chord. One that passes, leads on or falls has a reason of its own, and one that is held through the chords is meant to be. */
const OF_CHORD: ReadonlySet<Meant | undefined> = new Set<Meant>(['chord', 'colour'])
/** No octave lies between them. */
const NEXT = 1.5
/** Both are heard for so many beats: a whole one, less what a note takes to come in and to go. */
const LASTS = 0.75
/**
 * It is told from so much on, in beats that count as those of a fault do: one
 * beat of a part that is 7 dB softer than the tune is that much. Where no key
 * is known of one of the two it has to be twice as much, as an ear can take an
 * overtone for a tone.
 */
const LEAST = { played: 0.5, heard: 1 } as const

/** Two close tones. */
interface Close extends Place {
  readonly beside: PlacedTone
}

/** Those that lie so beside the tune, each with the tone of the other part as the one that gives way. */
export function besideTune<Each extends Close>(mending: Mending, close: readonly Each[]): Each[] {
  const isTune = ({ part }: PlacedTone): boolean => {
    const its = partOf(mending, part)
    return its !== undefined && TUNES.has(its.part.role)
  }
  return close.flatMap((each) => {
    const { mine, beside, fault, weight } = each
    const { half = 0, beats, meant } = fault
    if (!OF_CHORD.has(meant) || half > NEXT || beats < LASTS) return []
    if (isTune(mine) === isTune(beside)) return []
    const both = [mine, beside]
    if (both.some(({ isStruck, heard }) => isStruck || heard.isAdded)) return []
    const isPlayed = both.every(({ heard }) => heard.key !== undefined)
    if (weight < (isPlayed ? LEAST.played : LEAST.heard)) return []
    return [isTune(mine) ? { ...each, mine: beside, beside: mine } : each]
  })
}

/** A line for each part that lies so beside the tune: the plainest place of it, and what it could play there. */
export function tuneTold(mending: Mending, all: readonly Close[]): Found<Remark>[] {
  const { scene } = mending
  const sorted = worstFirst(scene, all)
  return [...new Set(sorted.map(({ mine }) => mine.part))].map((part) => {
    const places = sorted.filter(({ mine }) => mine.part === part)
    const [worst] = places
    return {
      its: {
        ...{ code: 'close_tones', said: saidOf(mending, worst, places.length) },
        parts: [...new Set([part, ...places.map(({ beside }) => beside.part)])],
      },
      where: places.map((each) => ({
        ...spotOf(scene, each, each.weight),
        ...notesAt(scene, each),
      })),
    }
  })
}

/** What is heard for so many beats longer than it is written is struck more than once. */
const AGAIN = 0.25

type Player = PlayedNote | HeldNote
const isStruck = (note: Player): note is PlayedNote => 'beat' in note

function saidOf(mending: Mending, place: Close, count: number): string {
  const { scene } = mending
  const { mine, beside, from } = place
  const name = ({ note }: PlacedTone): string => keySaid(scene, note, from)
  const side = mine.note < beside.note ? 'under' : 'over'
  const { beat, beats } = togetherIn(mending, place)
  const more = count > 1 ? `, and in ${counted(count - 1, 'more place')}` : ''
  return [
    `${quoted(mine.part)} holds ${name(mine)} a half step ${side} the ${name(beside)} of ${quoted(beside.part)}, ${lastsSaid(beats)} in ${beatTimed(scene.timeline, beat)}${more}.`,
    `The chord has both, and right beside a note that the tune holds they rub all the same: ${insteadOf(mending, place, beat)}`,
  ].join(' ')
}

/** From which beat on both are held, and for how many beats: as they are written, or as they are heard where one of them is not. */
function togetherIn(
  mending: Mending,
  { mine, beside, fault, from }: Close,
): { beat: number; beats: number } {
  const { timeline } = mending.scene
  const heard = { beat: beatOf(mending.scene, from), beats: fault.beats }
  const [one, other] = [mine, beside].map((tone) => {
    const note = playerOf(mending, tone)
    return note && isStruck(note) && !note.cut ? note : undefined
  })
  if (!one || !other) return heard
  const beat = Math.max(one.beat, other.beat)
  const ends = [one, other].map((note) => {
    const until = note.atSec + (note.writtenSec ?? note.durSec)
    return note.beat + timeline.beatAt(until) - timeline.beatAt(note.atSec)
  })
  const beats = Math.min(...ends) - beat
  // One that is struck again and again is heard as one, for longer than any stroke of it is written.
  return beats < fault.beats - AGAIN ? heard : { beat, beats }
}

/** What the other part could play there, in words that can be copied. */
function insteadOf(mending: Mending, place: Close, since: number): string {
  const { scene } = mending
  const { mine, beside, from, to } = place
  const by = playerOf(mending, mine)
  const plays = partOf(mending, mine.part)?.part.sound.plays.kind
  if (!by || (isStruck(by) ? by.cut !== undefined : plays !== 'instrument')) {
    return `let ${quoted(mine.part)} rest there`
  }
  const name = (key: number): string => keySaid(scene, key, from)
  const key = Math.round(mine.note)
  const { root, scale } = scene.chordAt(Math.trunc((from + to) / 2))
  // A chord with a major seventh is the same chord with its sixth. What else is of the key can be nearer, and is of another chord.
  const isSixth =
    around(key - root) === 11 && scale.has(around(key - 2)) && isFreeAt(scene, place, key - 2)
  const near = isSixth
    ? key - 2
    : fitting(scene, place).find((at) => at !== Math.round(beside.note))
  const others = [
    ...(near === undefined ? [] : [name(near)]),
    ...(isFreeAt(scene, place, key - 12) ? [`${name(key - 12)}, an octave lower`] : []),
  ]
  if (others.length === 0) return `leave out that ${name(key)}`
  const begins = isStruck(by) ? by.beat : scene.timeline.beatAt(by.atSec)
  const where = begins < since - 0.01 ? `in ${beatSaid(scene.timeline, begins)}` : 'there'
  const degree = isSixth ? ', the sixth of the chord in the place of its seventh' : ''
  const [first, second] = others
  const write = isStruck(by) && !by.written ? `write out its notes ${where}, with` : 'write'
  const at = write === 'write' ? ` ${where}` : ''
  return `${write} ${first} for ${name(key)}${at}${degree}${second === undefined ? '' : `, or ${second}`}`
}
