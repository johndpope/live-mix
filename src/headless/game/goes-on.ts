// What goes on over the borders of the phrases that a piece is cut into: the
// foot on a pedal, a note that is written past the end of its section, and what
// moves over the whole of the piece. A game plays the phrases in the order of
// the form, round after round. So where a phrase stands says what moves in it,
// and what comes after it how long it rings. Each round is the same files
// again, so what moves over the piece begins again with it.

import { BY_ITSELF } from '../piece/brought'
import { type FootPoint } from '../piece/foot'
import {
  type Duck,
  MIX,
  type Move,
  type MoveTarget,
  type Piece,
  type PiecePart,
} from '../piece/format'
import {
  type Course,
  duckingOf,
  type DuckingStroke,
  dynamicsOf,
  JUMP_SEC,
  type Path,
  strokesFor,
  targetName,
  valueAt,
} from '../piece/lanes'
import { controlsOf, pedalControl } from '../piece/pedal'
import { lengthOf, perform, type PlayedPart } from '../piece/perform'
import { type Key, pedalled } from '../piece/ringing'
import { type Timeline } from '../piece/timeline'
import { type PhrasePart, type PlannedMusic, type PlannedPhrase } from './phrases'

/** Two times this near each other are the same one, in seconds. */
const NEAR = 1e-6
/** What a hand plays on a beat is no more than this before it, in seconds. */
const SOONER_SEC = 0.12
/** A string that ends this much sooner or later is heard to end at the same time, in seconds. */
const ENDS_SEC = 0.1
/** What is played on for no longer than this after its phrase is over with it, in seconds. */
const SOON_SEC = 0.1
/** What moves is looked at this often, in seconds: no round of an LFO as anybody writes one is a few of these. */
const LOOKS_SEC = 0.047
/** What moves over the piece is looked at for as long as a phrase is heard, and for so long after it at least. In seconds. */
const RINGS_SEC = 2
/** Two places are heard as one that lie this near each other, as a share of how far it goes: a curve is drawn no nearer. */
const HARDLY = 0.01
/** The same for how far a part steps back for another one, in dB. */
const HARDLY_DB = 1
/** What is further than this from where it was, as the same share, is heard to have jumped. */
const JUMPS = 0.05

/** What moves something is called, as a section of a piece has it: `pad.level`. */
export const nameOf = (target: MoveTarget): string =>
  `${target.of}.${target.kind === 'control' ? target.control : target.kind}`

/** Whether a move is one value from start to end: how something is set, as a knob of a ready chain is, and no way to go. */
export const isSetting = ({ values, lfo }: Move): boolean => values.length === 1 && !lfo

// --- The foot -------------------------------------------------------------------------

/** The notes of a part that are struck and those that are held, without how long they ring. */
const keysOf = <T extends { readonly ringsSec?: number }>(all: readonly T[]): T[] =>
  all.map((each) => ({ ...each, ringsSec: undefined }))

/**
 * What the parts of a piece play, with their feet as somebody has them who goes
 * on into its start. One that ends leaves its pedal down for the last of it to
 * die away, and that would lie over the first bars of the round that follows.
 * An instrument that is out of voices lets go of the softest string. That is the
 * one that its player means softest, as it is in the piece, and not the one that
 * was struck softest for it.
 */
export function footedRound(
  played: readonly PlayedPart[],
  timeline: Timeline,
  piece: Piece,
): PlayedPart[] {
  if (timeline.loop || played.every(({ pedal }) => !pedal)) return [...played]
  const round = timeline.goingRound()
  const from = timeline.places[0].startSec
  const meant = new Map(perform(piece, timeline).map((each) => [each.part.name, each]))
  return played.map((each) => {
    const { part, notes, held, pedal } = each
    if (!pedal) return each
    const own = meant.get(part.name) ?? each
    const struck = keysOf(own.notes).map((note) => ({
      ...note,
      atSec: round.heardAt(note.beat, note.atSec - from),
    }))
    const holds = keysOf(own.held).map((note) => ({ ...note, atSec: note.atSec - from }))
    const its = pedalled({ part, notes: struck, held: holds }, round, piece.seed, (note) =>
      lengthOf(part.sound, note),
    )
    return {
      ...each,
      notes: notes.map((note, i) => ({ ...note, ringsSec: its.notes[i].ringsSec })),
      held: held.map((note, i) => ({ ...note, ringsSec: its.held[i].ringsSec })),
      pedal: its.pedal?.map((point) => ({ ...point, atSec: point.atSec + from })),
    }
  })
}

/**
 * Where the dampers are for some keys that are struck from a second of the
 * piece on, in seconds from there, over so many of them at least. The first
 * time the pedal comes up after that and after the last key all of it has ended,
 * and what the foot does from then on is for the phrase that comes next.
 * `roundSec` is how long all of the phrases are.
 */
export function footFrom(
  pedal: readonly FootPoint[],
  keys: readonly Pick<Key, 'atSec' | 'durSec'>[],
  [fromSec, overSec]: readonly [number, number],
  roundSec: number,
): FootPoint[] {
  const upAt = keys.reduce((most, { atSec, durSec }) => Math.max(most, atSec + durSec), overSec)
  const [first, last] = [fromSec, fromSec + upAt].map((sec) => Math.floor(sec / roundSec))
  const all: FootPoint[] = []
  for (let lap = first - 1; lap <= last + 1; lap += 1) {
    all.push(...pedal.map((each) => ({ ...each, atSec: each.atSec + lap * roundSec - fromSec })))
  }
  const next = all.findIndex(({ atSec }) => atSec > NEAR)
  const up = all.findIndex(({ atSec, depth }) => depth === 0 && atSec > upAt - SOONER_SEC)
  return all.slice(Math.max(0, next - 1), up < 0 ? undefined : up + 1)
}

/** From this many seconds after the first key of a phrase on a pedal is heard that goes down or comes up. */
const HEARD_AFTER_SEC = 0.01

/** A part with some controls of its instrument set to something else. */
export function withSettings(
  part: PiecePart,
  settings: Readonly<Record<string, number>>,
): PiecePart {
  const { sound } = part
  if (sound.plays.kind !== 'instrument') return part
  const { patch } = sound.plays
  const { instrument } = patch
  const set = { ...instrument, params: { ...instrument.params, ...settings } }
  return {
    ...part,
    sound: { ...sound, plays: { ...sound.plays, patch: { ...patch, instrument: set } } },
  }
}

/**
 * What a part plays from the start of a phrase on, with its courses, where its
 * instrument has a pedal of its own that a foot is on, or that `moves` over the
 * whole piece. It is rendered from the first of its keys on. A pedal that is
 * down there was put down before that, so nothing is heard of it: the noise of
 * the pedal is off for a moment, unless the piece moves that itself.
 */
export function downAlready(
  played: PlayedPart,
  courses: readonly Course[],
  moves: readonly Pick<Move, 'target'>[],
): readonly [PlayedPart, readonly Course[]] {
  const { part, notes, held, pedal } = played
  const { plays } = part.sound
  const own = pedalControl(part.sound)
  if (plays.kind !== 'instrument' || own === undefined) return [played, courses]
  const of = (control: string) => {
    return { kind: 'control', of: part.name, device: 0, control } as const
  }
  const isAmong = (all: readonly Pick<Move, 'target'>[], control: string): boolean =>
    all.some(({ target }) => targetName(target) === targetName(of(control)))
  if (!pedal && !isAmong(moves, own)) return [played, courses]
  const controls = controlsOf(plays)
  const noises = Object.keys(BY_ITSELF[plays.patch.instrument.deviceId] ?? {}).filter(
    (control) => !isAmong(courses, control),
  )
  const first = [...notes, ...held].reduce((least, { atSec }) => Math.min(least, atSec), Infinity)
  const later = noises.map((control): Course => {
    const points = [
      { timeSec: first, value: 0 },
      { timeSec: first + HEARD_AFTER_SEC, value: controls[control] },
    ]
    return { target: of(control), base: 0, points }
  })
  // One that it is set to have down goes down as the instrument is made, before anything moves.
  const quiet = withSettings(part, Object.fromEntries(noises.map((control) => [control, 0])))
  return [{ ...played, part: quiet }, [...later, ...courses]]
}

// --- What moves over the piece --------------------------------------------------------

/** Where something goes that moves over the whole of a piece. */
interface Long extends Path {
  readonly target: MoveTarget
}

/** The names of all that some parts are heard through, and their own. */
const throughOf = (parts: readonly Pick<PhrasePart, 'part'>[]): ReadonlySet<string> =>
  new Set([
    MIX,
    ...parts.flatMap(({ part: { name, group = name, sends } }) => [name, group, ...sends.keys()]),
  ])

/** All that moves over the whole of a piece and is heard in some of its parts. */
function longIn(
  parts: readonly Pick<PhrasePart, 'part'>[],
  { piece, timeline, courses, played }: PlannedMusic,
): Long[] {
  const of = throughOf(parts)
  return piece.moves.flatMap(({ target }): Long[] => {
    if (!of.has(target.of)) return []
    if (target.kind !== 'dynamics') {
      return courses.filter((each) => targetName(each.target) === targetName(target))
    }
    // How hard its notes are struck is in them, and how hard it plays what it holds is in its swell.
    const swell = played.find(({ part }) => part.name === target.of)?.swell
    return [{ target, base: 1, points: swell ?? dynamicsOf(target.of, timeline, piece) }]
  })
}

/** What `sharesOf` has for the points of a path already. Each two plays of a section ask for it again. */
const sharesAlready = new WeakMap<Path['points'], (sec: number) => number>()

/** How far something is at a second, from 0 where it is the lowest in the piece to 1 where it is the highest. */
function sharesOf(path: Path): (sec: number) => number {
  const known = sharesAlready.get(path.points)
  if (known) return known
  const isInOctaves = path.points.some(({ curve }) => curve === 'exponential')
  const heard = (value: number): number => (isInOctaves ? Math.log(value) : value)
  const values = path.points.map(({ value }) => heard(value))
  const low = values.reduce((a, b) => Math.min(a, b), Infinity)
  const high = values.reduce((a, b) => Math.max(a, b), -Infinity)
  const shareAt = (sec: number): number =>
    high > low ? (heard(valueAt(path, sec)) - low) / (high - low) : 0
  sharesAlready.set(path.points, shareAt)
  return shareAt
}

/** What moves over the whole piece and is somewhere else where a round begins than where the one before it ended. */
export function jumpsOf(plan: PlannedMusic): MoveTarget[] {
  const { places, seconds } = plan.timeline
  return longIn(
    plan.phrases.flatMap(({ parts }) => parts),
    plan,
  ).flatMap(({ target, ...path }) => {
    const shareAt = sharesOf(path)
    const off = shareAt(seconds - JUMP_SEC) - shareAt(places[0].startSec)
    return Math.abs(off) > JUMPS ? [target] : []
  })
}

/** The strokes that a part steps back for in one round of a piece. */
const strokesOf = (duck: Duck, { timeline, played }: PlannedMusic): DuckingStroke[] =>
  strokesFor(duck, played.find(({ part }) => part.name === duck.by)?.notes ?? [], timeline)

/** The same until a second of it. They come again with each round of one that loops, from the round before it on. */
export function strokesUntil(duck: Duck, untilSec: number, plan: PlannedMusic): DuckingStroke[] {
  const { piece, seconds } = plan
  const strokes = strokesOf(duck, plan)
  if (!piece.loop) return strokes
  const laps = Array.from({ length: Math.ceil(untilSec / seconds) + 1 }, (_, lap) => lap - 1)
  return laps.flatMap((lap) =>
    strokes.map((each) => ({ ...each, atSec: each.atSec + lap * seconds })),
  )
}

/** What `stepsBack` has for the parts of a piece already. */
const stepsAlready = new WeakMap<PlannedMusic, Map<string, Path>>()

/** How far a part steps back at every moment of a piece, as a gain. */
function stepsBack(name: string, duck: Duck, plan: PlannedMusic): Path {
  const known = stepsAlready.get(plan) ?? new Map<string, Path>()
  stepsAlready.set(plan, known)
  const { timeline, piece } = plan
  const lapSec = piece.loop ? plan.seconds : undefined
  const steps = known.get(name) ?? {
    base: 1,
    points: duckingOf(duck.down, strokesOf(duck, plan), 0, timeline.seconds, lapSec),
  }
  known.set(name, steps)
  return steps
}

// --- Two plays of a section -----------------------------------------------------------

/** Some parts in one of the phrases of a piece. */
export interface Play {
  readonly phrase: PlannedPhrase
  readonly parts: readonly PhrasePart[]
}

/** For how long it is heard what was made of a play, in seconds from where its phrase begins. */
export interface Heard {
  readonly untilSec: number
  /** The same of each of its parts by its name, as that is played: before its level, its group and any room. */
  readonly parts: ReadonlyMap<string, number>
}

/**
 * Whether two plays of a section by the same parts are heard as one, by where
 * they stand in the piece. `heard` is how long the first of them is. Whatever
 * moves over the piece has to be at the same place by then, and strokes of the
 * sections around it may have a part step back. What a foot or a long note has
 * ring on lies in the sections that come after. So it has to end at the same
 * time, and all that is done to it there counts, whoever does it. What a room
 * has left of a phrase is not worth another file.
 */
export function isAlike(one: Play, other: Play, heard: Heard, plan: PlannedMusic): boolean {
  const those = placeMarks(other, heard, plan)
  for (const [is, within] of placeMarks(one, heard, plan)) {
    const next = those.next()
    if (next.done || Math.abs(is - next.value[0]) > within) return false
  }
  return those.next().done === true
}

/** Something of where a phrase stands: what it is there, and how far from that it can be and is heard as the same. */
type Mark = readonly [is: number, within: number]

/**
 * What the place of a play in the piece does to its sound, for as long as that
 * is heard. In a long form there are many plays to look at, and most of them
 * differ from the start: no more of it is worked out than is asked for.
 */
function* placeMarks({ phrase, parts }: Play, heard: Heard, plan: PlannedMusic): Generator<Mark> {
  const { piece, seconds, courses, played } = plan
  const {
    place: { startSec },
    seconds: lasts,
  } = phrase
  /** Where some of what moves is, from one second of the phrase until another. */
  function* looksAt(
    paths: readonly Path[],
    fromSec: number,
    untilSec: number,
    within = HARDLY,
  ): Generator<Mark> {
    const all = paths.map(sharesOf)
    for (let at = fromSec; at < untilSec; at += LOOKS_SEC) {
      const sec = startSec + at
      for (const shareAt of all) yield [shareAt(piece.loop ? sec % seconds : sec), within]
    }
  }

  yield* looksAt(longIn(parts, plan), 0, Math.max(heard.untilSec, lasts + RINGS_SEC))
  for (const each of parts) {
    const { name, duck } = each.part
    const { pedal, swell } = played.find(({ part }) => part.name === name) ?? {}
    const ringsSec = heard.parts.get(name) ?? 0
    if (pedal) yield* endMarks(each, phrase, pedal, ringsSec + 2 * ENDS_SEC, seconds)
    const ends = each.notes.map(({ atSec, durSec }) => atSec + durSec)
    const untilSec = pedal ? ringsSec : ends.reduce((a, b) => Math.max(a, Math.min(b, ringsSec)), 0)
    const goesOver = untilSec > lasts + SOON_SEC
    if (duck) {
      // Where a stroke has it step back as it begins, nothing is left of the one before by the first look.
      const steps = [stepsBack(name, duck, plan)]
      yield* looksAt(steps, LOOKS_SEC, goesOver ? untilSec : lasts, HARDLY_DB / duck.down)
    }
    if (!goesOver) continue
    // It is played on into what comes next, and all that is done to it there is heard.
    const of = throughOf([each])
    const moving: Path[] = courses.filter(({ target }) => of.has(target.of))
    yield* looksAt(swell ? [...moving, { base: 1, points: swell }] : moving, lasts, untilSec)
  }
}

/** When the strings of a part end that a foot is on. What ends after `untilSec` is not heard to. */
function endMarks(
  { part, notes, held, shares }: PhrasePart,
  { place: { startSec }, seconds: lasts }: PlannedPhrase,
  pedal: readonly FootPoint[],
  untilSec: number,
  roundSec: number,
): Mark[] {
  const own = { keys: [...notes, ...held], fromSec: startSec, overSec: lasts, before: 0 }
  const its = shares.map(({ span, fromSec }) => ({
    ...{ keys: [...span.notes, ...span.held], fromSec: span.startSec },
    ...{ overSec: span.seconds, before: fromSec },
  }))
  return [own, ...its].flatMap(({ keys, fromSec, overSec, before }): Mark[] => {
    const ends = keys.map(({ atSec, durSec, ringsSec = durSec }): Mark => {
      return [Math.min(atSec + ringsSec - before, untilSec), ENDS_SEC]
    })
    if (pedalControl(part.sound) === undefined) return ends
    const foot = footFrom(pedal, keys, [fromSec, overSec], roundSec).filter(
      ({ atSec, depth, idle }, i, all) =>
        i === 0 ||
        (atSec - before < untilSec && (depth !== all[i - 1].depth || idle !== all[i - 1].idle)),
    )
    return [
      ...ends,
      ...foot.flatMap(({ atSec, depth }): Mark[] => [
        [Math.max(0, atSec), ENDS_SEC],
        [depth, NEAR],
      ]),
    ]
  })
}
