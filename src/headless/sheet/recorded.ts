// What the recordings of a part play in a piece. What was read in the file is
// carried to every place where the file is struck, held or cut, at the speed
// and the height it has there. The render does the same with the sound itself
// (`piece/recordings.ts`, `piece/cuts.ts`), and here its rules are followed.

import { type LoopFacts } from '../../library/fit'
import { type Playing } from '../../library/playing'
import { className, usesFlats as soundUsesFlats } from '../../library/keys'
import { tuningOf } from '../../library/playing/spelling'
import { usesFlats } from '../music'
import { HELD_GAIN, type HeldNote, type PlayedPart, semitonesFor } from '../piece/perform'
import { type PlayedCut } from '../piece/play-cut'
import { type FittedLoop, planLoop } from '../piece/takes'
import { type Timeline } from '../piece/timeline'
import { type Carry, carried } from './carry'
import { chordNamed, type PlayingRead, tuningIn } from './chord-tones'
import { generalKey } from './drum-map'
import { placeIn, sectionAt } from './place'
import {
  type KeyStruck,
  type SheetChord,
  type SheetNote,
  type SheetPart,
  type SheetReading,
  type SheetStroke,
} from './types'

/** A take of a recording, as it was read. */
export interface TakeRead {
  readonly playing: PlayingRead
  readonly seconds: number
  /** What the key it is struck by sounds. Absent for one that is not played by keys. */
  readonly struck?: KeyStruck
  /** All notes of it stood in it as those of a cymbal do, and were left out. */
  readonly isCymbal?: boolean
}

/** A bed goes round with this much of its end over its start, in seconds, and with no more than a quarter of it. */
const BED_OVER_SEC = 2
/** Where a loop is no further than this from as long as it has to be, only its speed is changed, and its pitch with it. */
const SAME_LENGTH = 0.005

/** A stretch of a take, and how its places are counted. */
interface Run {
  readonly take: TakeRead
  readonly carry: Carry
  /** How many beats of the loop go by in a second of the file, or 1 where its places are seconds. */
  readonly perSecond: number
  /** It is struck by a key, and not held or cut. */
  readonly isStruck?: boolean
}

/** Whether a recording plays more than the one note that it is struck for. */
export const hasSeveral = ({ kind, notes }: Playing): boolean =>
  kind === 'chords' || new Set(notes.map(({ note }) => Math.round(note))).size > 1

/**
 * What a part plays from its recording, take by take. Where all that a stroke
 * plays is one note, whoever asks knows it by its key, and leaves out what
 * was `struck`.
 */
export function recordedIn(
  played: PlayedPart,
  takes: readonly TakeRead[],
  timeline: Timeline,
  struck = true,
): Plays {
  const runs = runsOf(played, takes)
  return heardIn(
    runs.filter(({ isStruck }) => struck || !isStruck),
    { runs, takes, timeline },
  )
}

/** What a take plays by itself: all of it, once and as it is. */
export function wholeTake(take: TakeRead, timeline: Timeline): Plays {
  const { seconds } = timeline
  const { carry } = onceRun(take, 0, { atSec: 0, durSec: seconds, gain: 1 })
  const run: Run = {
    take,
    carry: { ...carry, ...(timeline.loop && { roundSec: seconds }) },
    perSecond: timeline.beats / seconds,
  }
  return heardIn([run], { runs: [run], takes: [take], timeline })
}

/** What a part plays from its recording, before it has a name. */
type Plays = Pick<SheetPart, 'sure' | 'notes' | 'chords' | 'strokes' | 'reading'>

/** What is heard of some of the runs of a part. */
function heardIn(
  some: readonly Run[],
  {
    runs,
    takes,
    timeline,
  }: {
    readonly runs: readonly Run[]
    readonly takes: readonly TakeRead[]
    readonly timeline: Timeline
  },
): Plays {
  const notes: SheetNote[] = []
  const chords: SheetChord[] = []
  const strokes: SheetStroke[] = []
  for (const { take, carry, perSecond } of some) {
    const heard = carried(take.playing, carry)
    const nameOf = namesIn(take.playing, carry, timeline)
    notes.push(
      ...heard.notes.map(({ atSec, durSec, fileSec, note, strength, sure, symbol }) => {
        const at = placeIn(timeline, atSec, durSec)
        const place = fileSec * perSecond
        return {
          ...{ ...at, note, strength, sure },
          from:
            symbol === undefined
              ? ({ is: 'read', place } as const)
              : ({ is: 'named', place, symbol: nameOf(symbol, at.beat).symbol } as const),
        }
      }),
    )
    chords.push(
      ...heard.chords.map(({ atSec, durSec, fileSec, symbol, strength, sure }) => {
        const at = placeIn(timeline, atSec, durSec)
        return { ...at, ...nameOf(symbol, at.beat), strength, sure, place: fileSec * perSecond }
      }),
    )
    strokes.push(
      ...heard.strokes.map(({ atSec, durSec, fileSec, drum: heardAs, strength, sure }) => {
        // A kit calls it so too.
        const drum = heardAs === 'hat' ? 'closed hat' : heardAs
        return {
          ...{ ...placeIn(timeline, atSec, durSec), drum, key: generalKey(drum) ?? 0 },
          ...{ strength, sure, from: { is: 'read', place: fileSec * perSecond } as const },
        }
      }),
    )
  }
  const reading = readingOf(takes, runs, notes)
  return {
    sure: reading?.sure ?? 0,
    notes: notes.sort((a, b) => a.beat - b.beat || a.note - b.note),
    chords: chords.sort((a, b) => a.beat - b.beat),
    strokes: strokes.sort((a, b) => a.beat - b.beat || a.key - b.key),
    ...(reading && { reading }),
  }
}

/** How far notes are from the usual tuning as a whole. Never -0: that is another number to whoever compares two of them. */
export const centsOf = (notes: readonly SheetNote[]): number =>
  Math.round(100 * tuningOf(notes.map(({ note, durSec }) => ({ note, seconds: durSec })))) + 0

/** What was read of it, and how it is moved in the piece. */
function readingOf(
  takes: readonly TakeRead[],
  runs: readonly Run[],
  notes: readonly SheetNote[],
): SheetReading | undefined {
  if (takes.length === 0) return undefined
  const [{ playing }] = takes
  const moved = new Map<number, number>()
  for (const { carry } of runs) {
    const by = Math.round(carry.semitones * 100) / 100
    moved.set(by, (moved.get(by) ?? 0) + carry.durSec)
  }
  const isPhrase = runs.some(({ isStruck }) => isStruck) && hasSeveral(playing)
  return {
    ...{ kind: playing.kind, sure: playing.sure, key: playing.key },
    cents: centsOf(notes),
    moved: [...moved].sort(([, a], [, b]) => b - a).map(([by]) => by),
    back: runs.some(({ carry }) => carry.back === true),
    ...(isPhrase && {
      aStroke: (playing.chords.length > 0 ? playing.chords : playing.notes).length,
    }),
  }
}

// --- Where its takes are played ---------------------------------------------------

function runsOf({ part: { sound }, notes, held }: PlayedPart, takes: readonly TakeRead[]): Run[] {
  const { plays } = sound
  if (plays.kind !== 'recording' || takes.length === 0) return []
  const [first] = takes
  let turn = 0
  return [
    ...notes.map(({ atSec, durSec, ringsSec = durSec, note, gain, cut }): Run => {
      if (cut) return cutRun(cut, first, { atSec, durSec, gain })
      // Several takes are struck in turn.
      const take = takes[turn % takes.length]
      turn += 1
      const run = onceRun(take, semitonesFor(sound, note), { atSec, durSec: ringsSec, gain })
      return { ...run, isStruck: true }
    }),
    ...held.map((one): Run => {
      const place = { atSec: one.atSec, durSec: one.durSec, gain: HELD_GAIN }
      const semitones = semitonesFor(sound, one.note)
      if (!plays.loop) return onceRun(first, semitones, place)
      if (plays.loop === 'bed') return bedRun(first, semitones, one.round, place)
      return loopRun(fittedTo(one, plays.loop), first, 0, false, place)
    }),
  ]
}

type Place = Pick<Carry, 'atSec' | 'durSec' | 'gain'>

/** A take from its start, as many semitones higher and shorter by as much. */
const onceRun = (take: TakeRead, semitones: number, place: Place): Run => ({
  take,
  carry: { ...place, fromSec: 0, slower: 2 ** (-semitones / 12), semitones },
  perSecond: 1,
})

/** A bed, which comes back before it is over: its end is laid over its start. */
function bedRun(take: TakeRead, semitones: number, round: boolean, place: Place): Run {
  const { carry, perSecond } = onceRun(take, semitones, place)
  const length = take.seconds * carry.slower
  const longest = length - Math.min(BED_OVER_SEC, length / 4)
  // One that is held all the way round a piece that loops comes to its end with it.
  const span = round ? place.durSec / Math.ceil(place.durSec / longest) : longest
  return { take, carry: { ...carry, roundSec: span / carry.slower }, perSecond }
}

/** How a loop is brought to where it is held. */
function fittedTo({ bpm, key }: HeldNote, loop: LoopFacts): FittedLoop {
  const plan = planLoop(loop, bpm, key)
  // Told where the piece was read: one that cannot be fitted never comes here.
  if ('refused' in plan) throw new Error(`live-mix: a loop does not fit, since ${plan.refused}`)
  return { plan, seconds: (plan.beats * 60) / bpm, hits: loop.hits }
}

/** The beats that the loop of a part has where it is first played, and the seconds of its file they take. */
export function roundIn({
  part: { sound },
  notes,
  held,
}: PlayedPart): { readonly beats: number; readonly seconds: number } | undefined {
  const { plays } = sound
  if (plays.kind !== 'recording' || !plays.loop || plays.loop === 'bed') return undefined
  const [cut] = notes.flatMap(({ cut: one }) => one?.loop ?? [])
  const fitted = cut ?? (held.length > 0 ? fittedTo(held[0], plays.loop) : undefined)
  return (
    fitted && { beats: fitted.plan.beats, seconds: Math.min(fitted.of ?? Infinity, plays.seconds) }
  )
}

/** A piece of a recording: of a loop its places are beats, and seconds of any other. */
export function cutRun(
  { from, to, loop, semitones }: PlayedCut,
  take: TakeRead,
  place: Place,
): Run {
  const back = to < from
  if (loop) return loopRun(loop, take, from, back, place)
  const { carry, perSecond } = onceRun(take, semitones, place)
  return { take, carry: { ...carry, fromSec: from, back }, perSecond }
}

function loopRun(
  { plan, seconds, of = Infinity }: FittedLoop,
  take: TakeRead,
  from: number,
  back: boolean,
  place: Place,
): Run {
  const roundSec = Math.min(of, take.seconds)
  const perSecond = plan.beats / roundSec
  return {
    take,
    carry: {
      ...{ ...place, fromSec: from / perSecond, back, roundSec },
      ...{ slower: seconds / roundSec, semitones: movedBy(plan.semitones, seconds, roundSec) },
    },
    perSecond,
  }
}

/**
 * How far a loop is moved once it is fitted. Moved in pitch it is shorter or
 * longer. Where it is almost as long then as it has to be it is not stretched
 * but run a little slower or faster, which moves it that much further
 * (`library/fit.ts`).
 */
function movedBy(semitones: number, seconds: number, file: number): number {
  const moved = file / 2 ** (semitones / 12)
  const isNear = Math.abs(seconds / moved - 1) <= SAME_LENGTH
  return semitones + (isNear ? 12 * Math.log2(moved / seconds) : 0)
}

// --- Chords -----------------------------------------------------------------------

type ChordName = Pick<SheetChord, 'symbol' | 'root' | 'bass' | 'tones' | 'cents'>

/** What the chords of a take are at a beat of the piece: moved as it is, and spelled as the key there has them. */
function namesIn(
  playing: PlayingRead,
  { semitones }: Carry,
  timeline: Timeline,
): (symbol: string, beat: number) => ChordName {
  const moved = semitones + tuningIn(playing)
  const by = Math.round(moved)
  const cents = Math.round(100 * (moved - by)) + 0
  const classOf = (note: number): number => (((note + by) % 12) + 12) % 12
  const own = playing.key && { ...playing.key, root: classOf(playing.key.root) }
  return (symbol, beat) => {
    const key = sectionAt(timeline, beat)?.section.key
    const flats = key ? usesFlats(key) : own !== null && soundUsesFlats(own)
    const { tones, ...chord } = chordNamed(symbol)
    const [root, bass] = [classOf(chord.root), classOf(chord.bass)]
    const kind = symbol.replace(/^[A-G][#b]?/, '').replace(/\/[A-G][#b]?$/, '')
    const under = bass === root ? '' : `/${className(bass, flats)}`
    return { symbol: `${className(root, flats)}${kind}${under}`, root, bass, tones, cents }
  }
}
