// A part is rendered in stretches: what it plays until it has rested long
// enough for all of it to have rung out. A part that comes in twice in ten
// minutes is rendered and held for as long as it sounds, and a change in one
// place leaves the other as it is. The takes of a recording are played in turn
// all through a part, so there one stroke more or less gives others to all that
// comes after it.
//
// Everything in a stretch is counted in frames from its own start, so one that
// is moved in the piece is still the same stretch.

import { LEADS_SEC } from './cuts'
import { type PartSound } from './format'
import { type HeldNote, HELD_GAIN, type PlayedPart } from './perform'
import { type PlayedCut } from './play-cut'

/** How long what is played last is given to ring out, and how long a part rests before it is another stretch. */
export const TAIL_SEC = 12
/** The end of something that goes round is crossed with its start over this. */
export const JOIN_SEC = 0.2
/** Two sounds that are no further apart than this have no rest between them. */
const NO_REST_SEC = 0.002

/** Something that sounds: from frame `at` of its stretch on, let go after `frames`. */
export interface Sounding {
  readonly at: number
  readonly frames: number
  readonly note: number
  /** How hard it is struck, 0 to 1. */
  readonly gain: number
  /**
   * Which take it is, counted on past the last of them: how many strokes of its
   * part came before it, unless the takes were struck unlike each other. What is
   * held is no stroke, and has none, as a piece of a recording has.
   */
  readonly turn?: number
  /** It goes on from the note before it, on the same bow or breath. */
  readonly slurred?: boolean
  /** Another goes on from it. */
  readonly goesOn?: boolean
  /** How many seconds it takes to go once it ends, where that is not as long as its instrument takes. */
  readonly fadeSec?: number
  /** It is held beside other notes, and still rings where those are let go sooner. */
  readonly beside?: boolean
  /** What a thing that is held has to be told beside. */
  readonly hold?: Pick<HeldNote, 'round' | 'bpm' | 'key'>
  /** The piece of a recording that it is. */
  readonly cut?: PlayedCut
}

/** A render that goes round: what is played before it, so that everything is under way, and after it, for the join. */
export interface Ring {
  readonly before: number
  readonly frames: number
  readonly after: number
}

export interface Stretch {
  /** The frame of the piece it begins on. In one that loops it can be before its start, or past its end. */
  readonly at: number
  /** How many frames it is until the last of it is let go, or how long a round of it is. */
  readonly frames: number
  /** How many frames before it its render begins, where something in it is struck before the piece is. They are not heard. */
  readonly before?: number
  /** It goes round with the piece. */
  readonly ring?: Ring
  /** What sounds in it, counted from where its render begins. */
  readonly sounds: readonly Sounding[]
}

/** Whether it is cut out of a recording, as a loop that is held is as well: that is one long piece of itself. */
export const isPiece = ({ cut, hold }: Sounding, { plays }: PartSound): boolean => {
  const loop = plays.kind === 'recording' ? plays.loop : undefined
  return cut !== undefined || (hold !== undefined && loop !== undefined && loop !== 'bed')
}

/** What a part plays, cut where it rests. `lap` is the frames of a piece that loops. */
export function stretchesOf(
  { part, notes, held }: PlayedPart,
  sampleRate: number,
  lap?: number,
): Stretch[] {
  const frames = (seconds: number): number => Math.round(seconds * sampleRate)
  // Under a pedal a note sounds for longer than its key is held.
  const placed = ({
    atSec,
    durSec,
    ringsSec = durSec,
  }: Pick<HeldNote, 'atSec' | 'durSec' | 'ringsSec'>) => ({
    at: frames(atSec),
    frames: Math.max(1, frames(ringsSec)),
  })
  const turnOf = inTurn(part.sound)
  const sounds: Sounding[] = [
    ...notes
      .filter(({ cut }) => !cut)
      .map(({ note, gain, slurred, goesOn, fadeSec, ...each }) => ({
        ...placed(each),
        ...{ note, gain, turn: turnOf(gain) },
        ...(slurred && { slurred }),
        ...(goesOn && { goesOn }),
        ...(fadeSec !== undefined && { fadeSec }),
      })),
    ...notes.flatMap(({ atSec, durSec, note, gain, cut }) => {
      // Two that follow on each other are told to the frame, with none between them and none twice.
      const at = frames(atSec)
      return cut ? [{ at, frames: Math.max(1, frames(atSec + durSec) - at), note, gain, cut }] : []
    }),
    ...held.map(({ note, round, bpm, key, gain = HELD_GAIN, fadeSec, ...each }) => ({
      ...placed(each),
      ...{ note, gain, hold: { round, bpm, key } },
      ...(fadeSec !== undefined && { fadeSec }),
    })),
  ].sort((a, b) => a.at - b.at)
  if (sounds.length === 0) return []
  const rest = frames(TAIL_SEC)
  if (lap === undefined) return split(sounds, rest)
  const { row, quiet } = opened(sounds, lap)
  // Nothing of it ever begins, so there is nowhere to cut it. Nor is there where each piece of a recording takes over from another.
  const isCut = quiet <= frames(NO_REST_SEC) && sounds.some((sound) => isPiece(sound, part.sound))
  if (isCut || sounds.some(({ hold }) => hold?.round))
    return [goingRound(sounds, lap, rest, frames(JOIN_SEC), frames(LEADS_SEC))]
  return split(row, rest)
}

/** Which take each stroke of a part is, one after the other as they are asked for by how hard they are. */
function inTurn({ plays }: PartSound): (gain: number) => number {
  let count = 0
  const struck = plays.kind === 'recording' ? plays.struck : undefined
  if (!struck) return () => count++
  const near = new Map<number, { readonly takes: readonly number[]; next: number }>()
  return (gain) => {
    const apart = (each: number): number => Math.abs(each - gain)
    const nearest = struck.reduce((best, each) => (apart(each) < apart(best) ? each : best))
    const those = near.get(nearest) ?? {
      takes: struck.flatMap((each, take) => (each === nearest ? [take] : [])),
      next: 0,
    }
    near.set(nearest, those)
    those.next += 1
    return those.takes[(those.next - 1) % those.takes.length]
  }
}

/** Cuts what is sounding where nothing has for longer than `rest`. */
function split(sounds: readonly Sounding[], rest: number): Stretch[] {
  const stretches: { at: number; end: number; sounds: Sounding[] }[] = []
  for (const sound of sounds) {
    const end = sound.at + sound.frames
    const last = stretches.at(-1)
    if (last && sound.at - last.end <= rest) {
      last.end = Math.max(last.end, end)
      last.sounds.push(sound)
    } else stretches.push({ at: sound.at, end, sounds: [sound] })
  }
  return stretches.map(({ at, end, sounds: within }) => ({
    at,
    frames: end - at,
    sounds: within.map((sound) => ({ ...sound, at: sound.at - at })),
  }))
}

/**
 * The sounds of a piece that goes round as a row with a start: they are cut
 * before the one that comes after the longest quiet, and what is before that
 * comes a round later.
 */
function opened(sounds: readonly Sounding[], lap: number): { row: Sounding[]; quiet: number } {
  const inside = sounds
    .map((sound) => ({ ...sound, at: sound.at % lap }))
    .sort((a, b) => a.at - b.at)
  let until = inside.reduce((most, { at, frames }) => Math.max(most, at + frames), -Infinity) - lap
  let quiet = -Infinity
  let first = 0
  inside.forEach(({ at, frames }, index) => {
    if (at - until > quiet) {
      quiet = at - until
      first = index
    }
    until = Math.max(until, at + frames)
  })
  const later = inside.slice(0, first).map((sound) => ({ ...sound, at: sound.at + lap }))
  return { row: [...inside.slice(first), ...later], quiet }
}

/**
 * One round of sounds some of which never end, with as many of the rounds
 * beside it as are heard in its render. A piece of a recording can be heard
 * `leads` frames before it begins.
 */
function goingRound(
  sounds: readonly Sounding[],
  lap: number,
  before: number,
  after: number,
  leads: number,
): Stretch {
  const total = before + lap + after
  const all = sounds.flatMap((sound): Sounding[] => {
    if (sound.hold?.round) return [{ ...sound, at: 0, frames: total }]
    const rounds: Sounding[] = []
    const ends = before + sound.at + sound.frames
    const until = total + (sound.cut ? leads : 0)
    for (let at = before + sound.at - Math.floor(ends / lap) * lap; at < until; at += lap) {
      // One that ends where the render begins is not heard in it, and takes no turn.
      if (at + sound.frames > 0) rounds.push({ ...sound, at })
    }
    return rounds
  })
  return {
    at: 0,
    frames: lap,
    ring: { before, frames: lap, after },
    sounds: all.sort((a, b) => a.at - b.at),
  }
}
