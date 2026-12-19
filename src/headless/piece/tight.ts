// A cut that lays the strokes of its recording on the beat, as "tight" asks
// for. Each stroke goes to the place it is nearest to, or a share of the way,
// and all that rings after it goes with it up to the next. Where the next one
// then comes later than it was played, the last of what rings before it is
// heard once more, so that every piece reaches to the one after it. In a part
// that swings the places are the ones that swing. What comes of it are pieces
// of the recording as anyone could write them by hand.

import { type FieldReader, type Fields, inside } from '../fields'
import { type LaidWord, swung, unswung } from '../music'
import { type BeatStroke, type OnBeats, onBeats, ownBeat } from '../music/own-beat'
import { amount, counted } from '../say'
import { type Run } from './cut-plan'
import { type CutPiece, type PartSound } from './format'
import { type PlayContext } from './play-fields'
import { type Cutting } from './spans'

/** Up to this number it is the share of the way that a stroke goes, and from there on how many ms it may stay away. */
const SHARE = 1
/** The furthest a stroke may be let stay, in ms: with more, nothing would be moved. */
const MOST_AWAY = 100
/** A stroke this near to where a piece is cut is the one that it begins with, in seconds. */
const NEAR_SEC = 0.025
/** What is heard once more before a stroke begins no nearer than this to the stroke before that one, in seconds. */
const STRUCK_SEC = 0.08
/** A stroke that goes less far than this was on its place, in ms. */
const MOVED_MS = 1
/** Two times this near each other are one, in beats. */
const SAME = 1e-6
/** What the parts of a beat are called, by how many there are. */
const PLACES: Readonly<Record<number, string>> = { 3: 'triplet', 4: 'sixteenth' }

/** A recording with the beat that its strokes are laid on. Its own measure is seconds, or beats for a loop. */
interface OnItsBeat extends OnBeats {
  readonly said: string
  /** How many beats of that go by in one of its own measure. */
  readonly perUnit: number
  /** How long one of them lasts, in ms. */
  readonly beatMs: number
  /** How long the recording is in its own measure. A loop has no end, and goes round after so much. */
  readonly end: number
  readonly round?: number
}

/** What lays the pieces of a row on the beat. */
export interface Tight {
  /** The recording as it is cut then: one with no tempo is counted in its own beats. */
  readonly cutting: Cutting
  /** The pieces of a row that begins on a beat, `words` being where each stands in it, and what there is to say of them. */
  readonly lay: (
    pieces: readonly CutPiece[],
    words: readonly LaidWord[],
    begins: number,
  ) => { readonly pieces: readonly CutPiece[]; readonly said: string }
}

/** When what is written in a row is heard, and what is written for that. Both are in beats: those of a row from where it begins, and those that are heard from where its section does. */
interface Heard {
  readonly at: (beat: number) => number
  readonly written: (at: number) => number
  /** How many beats of the piece one of the recording's own measure takes by then. */
  readonly takes: (at: number) => number
}

/**
 * Reads how near its strokes go to the beat. Nothing where the document does
 * not ask for it, and null where it cannot be, which is said.
 */
export function readTight(
  map: Fields,
  path: string,
  context: PlayContext,
  cutting: Cutting,
  run: Run,
  reader: FieldReader,
): Tight | null | undefined {
  const tight = reader.number(map.tight ?? 0, inside(path, 'tight'), {
    what: 'how far each stroke goes to its place, 1 being all the way, or from there on how many ms it may stay away',
    ...{ least: 0, most: MOST_AWAY },
  })
  if (tight === undefined) return null
  if (tight === 0) return undefined
  const its = beatIn(context, cutting)
  if ('refused' in its) {
    reader.wrong(
      inside(path, 'tight'),
      `cannot lay ${cutting.name} on the beat, since ${its.refused}: without it, a length after each piece says how many beats that takes`,
    )
    return null
  }
  const faster = run.speed * 2 ** (run.semitones / 12)
  const { tempo, shape, feel } = context
  const all = shape.beatsPerBar * shape.bars
  /** How many beats of the piece one of the recording's own measure takes at a beat of the section. */
  const takes = (beat: number): number => {
    if (cutting.loop) return 1
    const share = Math.min(1, Math.max(0, beat / all))
    return (tempo[0] + (tempo[1] - tempo[0]) * share) / 60 / faster
  }
  return {
    cutting: cutting.loop ? cutting : { ...cutting, perSecond: its.perUnit },
    lay: (pieces, words, begins) => {
      const [swing, grid] = [feel?.swing ?? 0.5, feel?.grid ?? 0.5]
      const heard: Heard = {
        at: (beat) => swung(begins + beat, swing, grid),
        written: (at) => unswung(at, swing, grid) - begins,
        takes,
      }
      const { laid, ...moves } = laidOn(pieces, its, tight, heard)
      return {
        pieces: laid.flatMap((row, n) => reaching(row, words, laid, n, its, heard)),
        said: tightSaid(cutting.name, moves, its, tight),
      }
    },
  }
}

/** Whether the strokes of a recording can be laid on the beat. */
export function keepsBeat({ plays }: PartSound): boolean {
  if (plays.kind !== 'recording' || plays.loop === 'bed') return false
  const onsetsSec = plays.onsetsSec ?? []
  return plays.loop ? onsetsSec.length > 0 : ownBeat(onsetsSec)?.keeps === true
}

/** The beat of a recording as it is cut, or why its strokes cannot be laid on one. */
function beatIn(
  { sound: { plays }, tempo }: PlayContext,
  { loop, seconds, perSecond }: Cutting,
): OnItsBeat | { readonly refused: string } {
  const onsetsSec = plays.kind === 'recording' ? (plays.onsetsSec ?? []) : []
  if (loop) {
    const beats = onsetsSec.filter((onset) => onset < seconds).map((onset) => onset * perSecond)
    if (beats.length === 0) return { refused: 'no stroke was heard in it' }
    const [beatMs, round] = [60_000 / tempo[0], seconds * perSecond]
    const said = 'the beat it has as a loop'
    return { ...onBeats(beats, beatMs / 1000), said, perUnit: 1, beatMs, end: Infinity, round }
  }
  const own = ownBeat(onsetsSec)
  if (!own) {
    return {
      refused: `${counted(onsetsSec.length, 'stroke')} in it are too few to know its beat by`,
    }
  }
  const bpm = amount(Math.round(own.bpm * 10) / 10)
  if (!own.keeps) {
    return {
      refused: `its strokes keep no beat of their own: at the best, at ${bpm} BPM, one in ten of them lies more than ${Math.round(own.within)} ms off`,
    }
  }
  const { parts, strokes } = own
  const said = `its own beat of ${bpm} BPM`
  return { parts, strokes, said, perUnit: own.bpm / 60, beatMs: 60_000 / own.bpm, end: seconds }
}

// --- Where each stroke goes ----------------------------------------------------------

/** A stroke with all that goes with it: where it is in the recording, and on which beat of the section it is heard. */
interface Laid {
  readonly from: number
  readonly beat: number
}

/** A piece with the strokes it holds, and when it begins. */
interface Row {
  readonly piece: CutPiece
  readonly begins: number
  readonly laid: readonly Laid[]
}

/** How many different strokes there are, whether all are on their places as it is, how many of them moved, and the one that went the furthest. */
interface Moves {
  readonly strokes: number
  readonly areThere: boolean
  readonly moved: number
  readonly furthest?: { readonly ms: number; readonly at: number }
}

/** Every piece with its strokes on the beat. One that is played backwards is left as it is: there a stroke is where a sound ends. */
function laidOn(
  pieces: readonly CutPiece[],
  its: OnItsBeat,
  tight: number,
  heard: Heard,
): Moves & { readonly laid: readonly Row[] } {
  const went = new Map<number, number>()
  let areThere = true
  /** How far a stroke stays from its place, in beats. */
  const stays = (away: number): number => {
    if (tight <= SHARE) return away * (1 - tight)
    const most = tight / its.beatMs
    return Math.min(most, Math.max(-most, away))
  }
  const laid = pieces.map((piece): Row => {
    const begins = heard.at(piece.beat)
    if (piece.to <= piece.from) return { piece, begins, laid: [] }
    const first = placeOf(piece.from, its)
    const groups = new Map<number, BeatStroke[]>()
    for (const stroke of strokesIn(piece, its)) {
      groups.set(stroke.place, [...(groups.get(stroke.place) ?? []), stroke])
    }
    const all = [...groups.values()].map((group): Laid => {
      // Of several on one place the nearest to it is meant, and the others are its ornaments.
      const { at, beat, place } = group.reduce((best, each) =>
        Math.abs(each.beat - each.place) < Math.abs(best.beat - best.place) ? each : best,
      )
      const stay = stays(beat - place)
      for (const each of group)
        went.set(ofOneRound(each.at, its), Math.abs(beat - place - stay) * its.beatMs)
      areThere &&= Math.abs(beat - place) * its.beatMs < MOVED_MS
      const early = (at - group[0].at) * its.perUnit
      return {
        from: group[0].at,
        beat: Math.max(begins, heard.at(piece.beat + place - first) + stay - early),
      }
    })
    const later = all.filter(({ beat }, n) => n === 0 || beat > all[n - 1].beat + SAME)
    return { piece, begins, laid: later }
  })
  const moved = [...went].filter(([, ms]) => ms >= MOVED_MS).sort(([, a], [, b]) => b - a)
  const [far] = moved
  return {
    ...{ laid, areThere, strokes: went.size, moved: moved.length },
    ...(far && { furthest: { at: far[0], ms: far[1] } }),
  }
}

/** Where a stroke is in the round of a loop that it is in, the same for every round. */
function ofOneRound(at: number, { round }: OnItsBeat): number {
  if (round === undefined) return at
  const within = Math.round((at % round) / SAME) * SAME
  return round - within < SAME ? 0 : within
}

/** The place of the beat that a piece begins on: that of the stroke it begins with, or the nearest one so long before its first. */
function placeOf(from: number, its: OnItsBeat): number {
  const reach = its.round ?? its.end
  const next = strokesIn({ from, to: from + reach }, its).at(0) ?? its.strokes[0]
  const before = Math.max(0, next.at - from) * its.perUnit
  return next.place - Math.round(before * its.parts) / its.parts
}

/** The strokes of a piece, those of a loop in every round that it goes. */
function strokesIn(
  { from, to }: Pick<CutPiece, 'from' | 'to'>,
  { strokes, round, perUnit, beatMs }: OnItsBeat,
): BeatStroke[] {
  const near = (NEAR_SEC * 1000) / beatMs / perUnit
  // One right at the end belongs to what comes after it.
  const isIn = ({ at }: BeatStroke): boolean => at >= from - near && at < Math.max(from, to - near)
  if (round === undefined) return strokes.filter(isIn)
  const turns = Array.from(
    { length: Math.floor(to / round) - Math.floor((from - near) / round) + 1 },
    (_, n) => (Math.floor((from - near) / round) + n) * round,
  )
  return turns
    .flatMap((by) =>
      strokes.map(({ at, beat, place }) => ({ at: at + by, beat: beat + by, place: place + by })),
    )
    .filter(isIn)
}

// --- From each stroke to the next ----------------------------------------------------

/** When the first of a piece is heard, and from where in the recording: what leads up to its first stroke comes as long before that as it was played. */
function startOf({ piece, begins, laid }: Row, { takes }: Heard): Laid {
  const [first] = laid
  if (!first) return { from: piece.from, beat: begins }
  const unit = takes(first.beat)
  const leads = Math.min(first.beat - begins, Math.max(0, first.from - piece.from) * unit)
  return { from: first.from - leads / unit, beat: first.beat - leads }
}

/** A piece as one for each of its strokes, every one of which lasts until the next begins. */
function reaching(
  row: Row,
  words: readonly LaidWord[],
  rows: readonly Row[],
  n: number,
  its: OnItsBeat,
  heard: Heard,
): CutPiece[] {
  const { piece, laid } = row
  if (laid.length === 0) return [piece]
  const placeEnds = piece.beat + words[n].beats
  const after = rows.at(n + 1)
  const goesOn = n + 1 < rows.length && Math.abs((after?.piece.beat ?? 0) - placeEnds) < SAME
  const ends = goesOn && after ? startOf(after, heard).beat : heard.at(placeEnds)
  const struck = (STRUCK_SEC * 1000) / its.beatMs / its.perUnit
  const out: CutPiece[] = []
  const put = (beat: number, until: number, from: number, to: number): void => {
    if (until <= beat + SAME) return
    const starts = heard.written(beat)
    const beats = heard.written(until) - starts
    out.push({ beat: starts, beats, velocity: piece.velocity, from, to })
  }
  let { beat, from } = startOf(row, heard)
  laid.forEach((here, at) => {
    const unit = heard.takes(here.beat)
    const next = laid.at(at + 1)
    const isLast = at + 1 === laid.length
    const until = isLast || !next ? ends : next.beat
    const to =
      isLast || !next ? lastOf(piece.to, goesOn ? (until - beat) / unit + from : 0, its) : next.from
    let over = until - beat - (to - from) * unit
    // The last of a row is over where it was cut to be.
    if (over <= SAME || (isLast && !goesOn)) {
      put(beat, Math.min(until, beat + (to - from) * unit), from, to)
      ;[beat, from] = [until, to]
      return
    }
    put(beat, until - over, from, to)
    // The end of what rings is heard once more, as often as it takes, and never the stroke that it comes of.
    const rings = Math.max((to - here.from) / 2, to - here.from - struck) * unit
    for (; over > rings + SAME; over -= rings) {
      put(until - over, until - over + rings, to - rings / unit, to)
    }
    if (isLast) put(until - over, until, to - over / unit, to)
    ;[beat, from] = [until - over, to - over / unit]
  })
  return out
}

/** Where the last piece of a row ends: it goes on in the recording for as long as it takes, but for the next stroke. */
function lastOf(to: number, most: number, its: OnItsBeat): number {
  if (most <= to) return to
  const next = strokesIn({ from: to, to: most + 1 }, its).at(0)
  return Math.max(to, Math.min(most, next?.at ?? its.end, its.end))
}

// --- What is said of it --------------------------------------------------------------

function tightSaid(
  name: string,
  { strokes, areThere, moved, furthest }: Moves,
  its: OnItsBeat,
  tight: number,
): string {
  const of = `${name} is laid on the beat by ${its.said}`
  if (strokes === 0) return `${of}, and no stroke of it is in what is cut here`
  const all = `its ${counted(strokes, 'stroke')} here`
  if (areThere) return `${of}: all ${all} are there already`
  if (!furthest) {
    const near =
      tight > SHARE
        ? `all ${all} are within ${amount(tight)} ms of it already, and`
        : `none of ${all} goes as far as ${MOVED_MS} ms:`
    return `${of}: ${near} "tight": 1 lays each right on it`
  }
  const at = amount(Math.round(furthest.at * 100) / 100)
  const where = its.round === undefined ? `the one at ${at}s` : `the one on beat ${at} of it`
  const goes = tight > SHARE ? `, as far as ${amount(tight)} ms from it` : ''
  const share = tight < SHARE ? ` ${amount(tight)} of the way` : ''
  return `${of}: ${moved} of its ${counted(strokes, 'stroke')} here ${moved === 1 ? 'goes' : 'go'}${share} to the nearest ${PLACES[its.parts]}${goes}, the furthest by ${Math.round(furthest.ms)} ms, ${where}`
}
