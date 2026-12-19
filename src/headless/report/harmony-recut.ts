// What a document says of a recording that sounds wrong tones, and the pieces
// of it that are to be left out where no other height puts it right. Nobody
// wrote its notes, so none of them can be written in another way.

import { type JsonObject, type JsonValue } from '../../core/json'
import { type LoopFacts } from '../../library/fit'
import { isMap } from '../fields'
import { plainName } from '../names'
import { cutInstead, MOST_MOVED, planCut } from '../piece/cut-plan'
import { type Piece, type PiecePart, type Section } from '../piece/format'
import { type HeldNote, type PlayedNote, type PlayedPart } from '../piece/perform'
import { waysIn } from '../piece/plays'
import { holdsSpan } from '../piece/spans'
import { planLoop } from '../piece/takes'
import { type PlacedSection } from '../piece/timeline'
import { amount } from '../say'
import { mapIn } from './heard'
import { type Evidence, type Place, type Trouble } from './harmony-groups'
import { type PlacedTone } from './harmony-scene'
import { listedShort, rounded } from './say'
import { TONE_FRAME } from './tones'
import { around } from './tones-figures'
import { type Problem } from './types'

/** A piece whose tones are told of. */
export interface Telling extends Omit<Evidence, 'isWritten' | 'laysOut' | 'tunes'> {
  readonly piece: Piece
  readonly played: readonly PlayedPart[]
  /** The document the piece was read from: a change is one to this. */
  readonly document: JsonObject
}

/** What the smallest change to it is found from. */
export interface Mending extends Telling, Evidence {}

/** What answers a problem: a change that does, and what else would, in words. */
export type Mend = Pick<Problem, 'try' | 'how'>

export const partOf = ({ played }: Mending, name: string): PlayedPart | undefined =>
  played.find(({ part }) => part.name === name)

// --- What a document says a part plays ------------------------------------------------

/** What a part plays as one section of the document says it, and every place where it is played so. */
export interface Said {
  readonly section: string
  readonly value: JsonValue
  readonly places: readonly PlacedSection[]
}

/** Each section that says what a part plays, but for those it is to rest in. One that is like another plays what is said there. */
export function saidOf({ document, scene }: Mending, part: string): Said[] {
  const sections = mapIn(document, 'sections')
  const sayer = (section: string): string | undefined => {
    for (let name: JsonValue | undefined = section; typeof name === 'string';) {
      if (Object.hasOwn(mapIn(mapIn(sections, name), 'play'), part)) return name
      name = mapIn(sections, name).like
    }
    return undefined
  }
  return Object.keys(sections).flatMap((section): Said[] => {
    const play = mapIn(mapIn(sections, section), 'play')
    if (!Object.hasOwn(play, part)) return []
    const places = scene.timeline.places.filter((place) => sayer(place.section.name) === section)
    const isPlayed = places.length > 0 && places[0].section.lines.has(part)
    return isPlayed ? [{ section, value: play[part], places }] : []
  })
}

export const isIn = ({ places }: Said, { from }: { readonly from: number }): boolean =>
  places.some(({ startSec, endSec }) => {
    const sec = (from + 1) * TONE_FRAME
    return sec >= startSec && sec < endSec
  })

/** The loop that a part plays, where it is one with a beat. */
const loopIn = ({ sound: { plays } }: PiecePart): LoopFacts | undefined =>
  plays.kind === 'recording' && plays.loop !== 'bed' ? plays.loop : undefined

/** What is said of a recording, with all of it so many semitones higher. Nothing where it cannot be moved so far, or at all. */
export function moved(part: PiecePart, { value, places }: Said, by: number): JsonValue | undefined {
  const { section } = places[0]
  if (Array.isArray(value)) {
    const all = value.map((each) => moved(part, { section: '', value: each, places }, by))
    const isEach = section.lines.get(part.name)?.length === value.length && !all.includes(undefined)
    return isEach ? (all as JsonValue[]) : undefined
  }
  const loop = loopIn(part)
  const into = { bpm: section.tempo[0], key: section.key }
  const whole = isHeld(value) && loop ? cutInstead(loop, into, section) : undefined
  const map = whole === undefined ? cutIn(value, part, section) : (JSON.parse(whole) as JsonObject)
  if (!map) return undefined
  const [speed, own] = [Number(map.speed ?? 1), Number(map.semitones ?? 0)]
  const semitones = rounded(own + by, 2)
  if (Math.abs(semitones) > MOST_MOVED) return undefined
  if (loop && 'refused' in planCut(loop, into, { speed, semitones })) return undefined
  return { ...map, semitones }
}

/** Whether a recording is let run from the start of a section to its end. */
const isHeld = (value: JsonValue): boolean =>
  isMap(value)
    ? waysIn(value).at(0) === 'hold'
    : typeof value === 'string' && plainName(value) === 'hold'

/**
 * The pieces that a recording is cut into, as a map says them. A text that was
 * read as steps, as a motif or as a style starts it as a note does, and has no
 * pieces to move.
 */
function cutIn(value: JsonValue, part: PiecePart, { lines }: Section): JsonObject | undefined {
  if (isMap(value)) return waysIn(value).at(0) === 'cut' ? value : undefined
  const isCut = lines.get(part.name)?.every(({ kind }) => kind === 'cut' || kind === 'hold')
  if (!isCut || typeof value !== 'string') return undefined
  return holdsSpan(value, loopIn(part) !== undefined) ? { cut: value } : undefined
}

/** A change to what a part plays in some sections. */
export const playing = (
  part: string,
  plays: readonly (readonly [string, JsonValue])[],
): JsonObject => ({
  sections: Object.fromEntries(
    plays.map(([section, value]) => [section, { play: { [part]: value } }]),
  ),
})

// --- What is to be left out -----------------------------------------------------------

/** Where in a recording something is heard, in beats of a loop and in seconds of any other. */
interface Spot {
  readonly from: number
  readonly to: number
  readonly isLoop: boolean
}

/** A note lies this near to the key of a tone that it plays, in half steps. */
const ON_KEY = 0.5
/** What sounds over the end of a piece that goes round begins in the first of so many frames of it. */
const AT_FIRST = 2

/** Whether a note is one that is struck, and not one that is held through a section or several. */
export const isPlayed = (note: PlayedNote | HeldNote): note is PlayedNote => 'beat' in note

/** What plays a tone of a part: the piece of a recording or the note that sounds there. */
export function playerOf(
  { played, scene }: Mending,
  tone: PlacedTone,
): PlayedNote | HeldNote | undefined {
  const part = played.find((each) => each.part.name === tone.part)
  if (!part) return undefined
  const [from, to] = [tone.from * TONE_FRAME, tone.to * TONE_FRAME]
  const key = tone.heard.key ?? tone.note
  const isRecorded = part.part.sound.plays.kind === 'recording'
  /** How far a note is from being the one: it has to sound there, and at that height. */
  const apart = (each: PlayedNote | HeldNote): number => {
    const both = Math.min(to, each.atSec + each.durSec) - Math.max(from, each.atSec)
    if (both < 0.5 * Math.min(to - from, each.durSec)) return Infinity
    if (isRecorded && !(isPlayed(each) && !each.cut)) return Math.abs(each.atSec - from) / 1e3
    const half = Math.abs(each.note - key)
    return tone.heard.isAdded
      ? Math.min(half, 0.1 + Math.abs(half - 12 * Math.round(half / 12)))
      : half
  }
  const all = [...part.notes, ...part.held].map((each) => ({ each, off: apart(each) }))
  const best = all.reduce((least, one) => (one.off < least.off ? one : least), all[0])
  if (best && best.off < ON_KEY) return best.each
  // Its key was struck in the round before, as the last of that key.
  const isOver = scene.timeline.loop && tone.from < AT_FIRST && tone.heard.key !== undefined
  const last = all
    .filter(({ each }) => isOver && Math.abs(each.note - key) < ON_KEY)
    .reduce<PlayedNote | HeldNote | undefined>(
      (latest, { each }) => (latest && latest.atSec > each.atSec ? latest : each),
      undefined,
    )
  return last ?? (best && best.off < Infinity ? best.each : undefined)
}

/** To a quarter of a beat, or a twentieth of a second. */
const STEP = { loop: 0.25, any: 0.05 } as const

/** Where in its recording a tone is heard from one frame to another. */
function spotOf(mending: Mending, { mine, from, to }: Place): Spot | undefined {
  const by = playerOf(mending, mine)
  const part = partOf(mending, mine.part)?.part
  if (!by || !part) return undefined
  const loop = loopIn(part)
  const cut = 'cut' in by ? by.cut : undefined
  const held = 'bpm' in by && loop ? planLoop(loop, by.bpm, by.key) : undefined
  const round = cut?.loop?.plan.beats ?? (held && !('refused' in held) ? held.beats : undefined)
  const perSec = cut?.loop
    ? cut.loop.plan.beats / cut.loop.seconds
    : 'bpm' in by && loop
      ? by.bpm / 60
      : 2 ** ((cut?.semitones ?? 0) / 12)
  const way = cut && cut.to < cut.from ? -1 : 1
  const at = (frame: number): number =>
    (cut?.from ?? 0) + way * (frame * TONE_FRAME - by.atSec) * perSec
  const [one, other] = [at(from), at(to)]
  const step = round === undefined ? STEP.any : STEP.loop
  const first = Math.round(Math.min(one, other) / step) * step
  const long = Math.max(step, Math.round(Math.abs(other - one) / step) * step)
  const start = round === undefined ? Math.max(0, first) : around(first, round)
  return { from: rounded(start, 2), to: rounded(start + long, 2), isLoop: round !== undefined }
}

const spotSaid = ({ from, to, isLoop }: Spot): string =>
  isLoop ? `beats ${amount(from)} to ${amount(to)}` : `${amount(from)} s to ${amount(to)} s`

/** Spots of a recording in order, those that touch as one. */
function spotsOf(mending: Mending, places: readonly Place[]): Spot[] {
  const all = places.flatMap((place) => spotOf(mending, place) ?? [])
  const spots: Spot[] = []
  for (const spot of all.sort((a, b) => a.from - b.from)) {
    const last = spots.at(-1)
    if (last && spot.from <= last.to + 1e-6) {
      spots[spots.length - 1] = { ...last, to: Math.max(last.to, spot.to) }
    } else spots.push(spot)
  }
  return spots
}

/** One round of a loop of so many beats without some of it, as a document writes the pieces: `0-4 r:1 5-8`. */
function roundWithout(spots: readonly Spot[], beats: number): string {
  const words: string[] = []
  let at = 0
  for (const { from, to } of spots) {
    if (from > at) words.push(`${amount(at)}-${amount(from)}`)
    const until = Math.min(to, beats)
    words.push(`r:${amount(rounded(until - Math.max(at, from), 2))}`)
    at = until
  }
  if (at < beats) words.push(`${amount(at)}-${amount(beats)}`)
  return words.join(' ')
}

/** What a loop that is held plays in one round of it, where that is whole bars and no more than the section has. */
function roundOf(part: PiecePart, { value, places }: Said): number | undefined {
  const loop = loopIn(part)
  const [{ section, beats: all }] = places
  if (!loop || !isHeld(value)) return undefined
  const plan = planLoop(loop, section.tempo[0], section.key)
  if ('refused' in plan || plan.beats > all || plan.beats % section.beatsPerBar > 0)
    return undefined
  return plan.beats
}

/** So much of a recording is left out at the most. Where more of it is wrong, it is another one that is wanted. */
const MOST_OUT = 0.4

/** The pieces of its recording that a part is to leave out, and a loop that is held without them. */
export function without(mending: Mending, { part: name, places }: Trouble): Mend {
  const part = partOf(mending, name)?.part
  const spots = spotsOf(mending, places)
  if (!part || spots.length === 0) return { how: 'Another recording would fit there' }
  const [{ isLoop }] = spots
  const where = `Leave out ${listedShort(spots.map(spotSaid))} of its recording`
  const plays = saidOf(mending, name).flatMap((said) => {
    if (!places.some((place) => isIn(said, place))) return []
    const beats = roundOf(part, said)
    const out = spots.reduce((sum, { from, to }) => sum + to - from, 0)
    if (beats === undefined || out > MOST_OUT * beats) return [undefined]
    return [[said.section, { cut: roundWithout(spots, beats) }] as const]
  })
  const all = plays.flatMap((each) => (each === undefined ? [] : [each]))
  return {
    ...(isLoop && all.length === plays.length && { try: playing(name, all) }),
    how: `${where}, or take another one`,
  }
}

// --- One tone of it -------------------------------------------------------------------

/** A loop that is held as two at once: all of it but some tones, and those by themselves, each as much higher as it lies too low. */
export function retuned(
  mending: Mending,
  { part: name, places }: Trouble,
  tones: readonly { readonly places: readonly Place[]; readonly by: number }[],
): JsonObject | undefined {
  const part = partOf(mending, name)?.part
  if (!part) return undefined
  const plays = saidOf(mending, name).flatMap((said) => {
    if (!places.some((place) => isIn(said, place))) return []
    const beats = roundOf(part, said)
    if (beats === undefined) return [undefined]
    const off = tones.map((tone) => ({ ...tone, spots: spotsOf(mending, tone.places) }))
    const rest = spotsOf(
      mending,
      off.flatMap((tone) => tone.places),
    )
    const only = (spots: readonly Spot[]): string => {
      const others: Spot[] = []
      let at = 0
      for (const { from, to } of spots) {
        if (from > at) others.push({ from: at, to: from, isLoop: true })
        at = to
      }
      if (at < beats) others.push({ from: at, to: beats, isLoop: true })
      return roundWithout(others, beats)
    }
    const rows: JsonValue[] = [
      { cut: roundWithout(rest, beats) },
      ...off.map(({ spots, by }) => ({ cut: only(spots), semitones: rounded(by, 2) })),
    ]
    return [[said.section, rows] as const]
  })
  const all = plays.flatMap((each) => (each === undefined ? [] : [each]))
  return all.length > 0 && all.length === plays.length ? playing(name, all) : undefined
}

/** Where in its recording some places are, in words. */
export const spotsSaid = (mending: Mending, places: readonly Place[]): string =>
  listedShort(spotsOf(mending, places).map(spotSaid), 3)
