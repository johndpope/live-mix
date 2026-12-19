// Another height for a recording: the one at which its tones fit what the
// others play, or at which they lie where the others do. A document says a
// height for each section and, where a section lays several cuts after each
// other, for each of those. So only what is wrong there is moved.

import { type JsonObject, type JsonValue } from '../../core/json'
import { areMud, NEAR_HALF } from '../music/rubs'
import { listed } from '../names'
import { MOST_MOVED } from '../piece/cut-plan'
import { type PiecePart } from '../piece/format'
import { type PlayedPart } from '../piece/perform'
import { amount } from '../say'
import { type ChordHeard } from './harmony-chords'
import { type Trouble } from './harmony-groups'
import {
  isIn,
  type Mend,
  type Mending,
  moved,
  partOf,
  playing,
  type Said,
  saidOf,
} from './harmony-recut'
import { LASTS } from './harmony-outside'
import { TENSE } from './harmony-rubs'
import { beatsIn, type PlacedTone } from './harmony-scene'
import { homeOf, offFrom } from './harmony-tuning'
import { listedShort, rounded } from './say'
import { TONE_FRAME } from './tones'
import { around } from './tones-figures'

/** `5 semitones down`. */
export const stepsSaid = (by: number): string =>
  `${amount(Math.abs(rounded(by, 2)))} semitone${Math.abs(by) === 1 ? '' : 's'} ${by < 0 ? 'down' : 'up'}`

// --- What has a height of its own -----------------------------------------------------

/** What a document says of a recording in one place: all that a section says of it, or one of the cuts that are laid after each other there. */
interface Laid {
  readonly said: Said
  readonly value: JsonValue
  readonly tones: readonly PlacedTone[]
  /** The beat of the section that such a cut begins on. */
  readonly beat?: number
}

/** Where one cut goes over into the next, both may sound for so much of a second. */
const OVER = 0.1

/** What a section says of a recording, each cut by itself where no two of them sound at once: whose a tone is could not be told there. */
function laidIn({ scene }: Mending, { part, notes }: PlayedPart, said: Said): Laid[] {
  const { value, places } = said
  const tones = scene.tones.filter((tone) => tone.part === part.name && isIn(said, tone))
  const whole = [{ said, value, tones }]
  const lines = places[0].section.lines.get(part.name) ?? []
  if (!Array.isArray(value) || value.length < 2 || lines.length !== value.length) return whole
  const pieces = lines.flatMap((line, row) =>
    line.kind === 'cut' ? line.pieces.map(({ beat }) => ({ row, beat })) : [],
  )
  const begins = value.map((_, row) =>
    Math.min(...pieces.flatMap((piece) => (piece.row === row ? [piece.beat] : []))),
  )
  if (!begins.every(Number.isFinite)) return whole
  let until = 0
  for (const { atSec, durSec } of notes) {
    if (!places.some(({ startSec, endSec }) => atSec >= startSec && atSec < endSec)) continue
    if (atSec < until - OVER) return whole
    until = atSec + durSec
  }
  /** The cut that a tone is of is the one that a piece of began last before the middle of it. */
  const rowOf = ({ from, to }: PlacedTone): number => {
    const sec = (from + 1) * TONE_FRAME
    const place = places.find(({ endSec }) => sec < endSec) ?? places[0]
    const beat = scene.beatAt((from + to) / 2) - place.beat
    return pieces.reduce(
      (last, piece) => (piece.beat <= beat && piece.beat >= last.beat ? piece : last),
      { row: begins.indexOf(Math.min(...begins)), beat: -Infinity },
    ).row
  }
  return value.map((each, row) => ({
    ...{ said, value: each, beat: begins[row] },
    tones: tones.filter((tone) => rowOf(tone) === row),
  }))
}

/** What a section is to say of a recording instead. */
export interface Move {
  readonly said: Said
  readonly value: JsonValue
  readonly by: readonly number[]
  /** The tones that are moved, and the beats on which their cuts begin where those are not all that the section says. */
  readonly tones: readonly PlacedTone[]
  readonly beats: readonly number[]
}

/** A section with each of its cuts moved as far as `far` gives, and those left for which it gives nothing. Nothing where none of them is moved. */
function movedIn(
  part: PiecePart,
  laid: readonly Laid[],
  far: (each: Laid, index: number) => number | undefined,
): Move | undefined {
  const all = laid.map((each, i) => {
    const by = far(each, i)
    const value =
      by === undefined ? undefined : moved(part, { ...each.said, value: each.value }, by)
    return by === undefined || value === undefined ? undefined : { ...each, value, by }
  })
  const some = all.flatMap((each) => each ?? [])
  if (some.length === 0) return undefined
  const [{ said, value, beat }] = some
  return {
    said,
    value: beat === undefined ? value : laid.map((each, i) => all[i]?.value ?? each.value),
    by: some.map((each) => each.by),
    tones: some.flatMap((each) => each.tones),
    beats: some.length < laid.length ? some.flatMap((each) => each.beat ?? []) : [],
  }
}

const changeOf = (part: PiecePart, moves: readonly Move[]): JsonObject =>
  playing(
    part.name,
    moves.map(({ said, value }) => [said.section, value] as const),
  )

/** The sections in which a recording is moved, and the cuts of them where those are not all: ` in A and the cut at beat 8 of B`. */
const whereSaid = (moves: readonly Move[]): string =>
  ` in ${listedShort(
    moves.map(({ said: { section }, beats }) =>
      beats.length === 0
        ? section
        : `the cut${beats.length > 1 ? 's' : ''} at beat${beats.length > 1 ? 's' : ''} ${listed(beats.map(amount))} of ${section}`,
    ),
  )}`

// --- Where it fits what the others play -----------------------------------------------

/**
 * A height fits where no more than this share of what was wrong is left, and is
 * as good as the best one within so much more. One that the recording has by
 * itself or elsewhere may be so much worse than that.
 */
const FITS = { left: 0.25, alike: 0.05, own: 0.25 } as const
/** Where no more than this share of what a recording plays is wrong, that is left out and the rest stays where it is. */
const LITTLE = 0.3

/** A tone that is to be moved: for how many beats it sounds, in which chord, and what the others play meanwhile that it could rub with. */
interface Moving {
  readonly note: number
  readonly beats: number
  readonly chord: ChordHeard
  readonly near: readonly {
    readonly other: PlacedTone
    readonly both: number
    readonly chord: ChordHeard
  }[]
}

function movingIn({ scene }: Mending, { part, note, from, to, loudest }: PlacedTone): Moving {
  const beat = scene.beatFrom(from)
  const near = scene.during(from, to).flatMap((other) => {
    const [since, until] = [Math.max(from, other.from), Math.min(to, other.to)]
    const both = (until - since) / beat
    const isLike = Math.abs(other.loudest - loudest) <= 20
    if (other.part === part || other.isStruck || both < TENSE || !isLike) return []
    return [{ other, both, chord: scene.chordAt(Math.trunc((since + until) / 2)) }]
  })
  const chord = scene.chordAt(Math.trunc((from + to) / 2))
  return { note, beats: beatsIn(to - from, beat, LASTS), chord, near }
}

/** How bad some tones of a part would be so many half steps higher, beside all that the others play. */
function badAt(tones: readonly Moving[], by: number): number {
  let bad = 0
  for (const { note, beats, chord, near } of tones) {
    const at = note + by
    const pitchClass = around(Math.round(at))
    const isOutside = !chord.has.has(pitchClass) && !chord.scale.has(pitchClass)
    if (beats >= LASTS && isOutside) bad += beats / 2
    for (const { other, both, chord: beside } of near) {
      const half = Math.abs(at - other.note)
      if (Math.min(Math.abs((half % 12) - 1), Math.abs((half % 12) - 11)) > NEAR_HALF) continue
      const goesWith = (one: number, two: number): boolean =>
        beside.has.has(one) && (beside.has.has(two) || beside.colours.has(two))
      const isMeant =
        goesWith(pitchClass, other.pitchClass) || goesWith(other.pitchClass, pitchClass)
      if (!isMeant || areMud(at, other.note)) bad += half < 14 ? both : both / 2
    }
  }
  return bad
}

/** The whole semitones that a document moves a recording by, where all that it says of it is moved by the same. */
function semitonesOf(value: JsonValue): number | undefined {
  if (Array.isArray(value)) {
    const all = new Set(value.map(semitonesOf))
    return all.size === 1 ? [...all][0] : undefined
  }
  const isMap = typeof value === 'object' && value !== null
  return isMap ? Math.round(Number(value.semitones ?? 0)) : 0
}

/**
 * By how many half steps the tones of a part have to be moved to fit what the
 * others play: whole ones, and what the part lies beside them. Where they fit
 * at a height that is `own` steps away, which the part has elsewhere or by
 * itself, it is the nearest of those. Nothing where no height does it, or where
 * only a little of the part is wrong.
 */
function heightFor(
  mending: Mending,
  part: string,
  tones: readonly PlacedTone[],
  { own, isLittle }: { readonly own: readonly number[]; readonly isLittle: boolean },
): number | undefined {
  const moving = tones.map((tone) => movingIn(mending, tone))
  const now = badAt(moving, 0)
  const lean = mending.leans.find((each) => each.part === part && !each.meant)?.by ?? 0
  const all = Array.from({ length: 2 * MOST_MOVED + 1 }, (_, i) => i - MOST_MOVED)
    .filter((steps) => steps !== 0)
    .map((steps) => ({
      ...{ steps, by: rounded(steps - lean, 2), bad: badAt(moving, steps - lean) },
    }))
  const best = Math.min(...all.map(({ bad }) => bad))
  const byNear = (a: { by: number; bad: number }, b: { by: number; bad: number }): number =>
    Math.abs(a.by) - Math.abs(b.by) || a.bad - b.bad
  const back = all
    .filter(({ steps, bad }) => own.includes(steps) && bad < now && bad <= best + FITS.own * now)
    .sort(byNear)
  if (back.length > 0) return back[0].by
  if (isLittle || best > FITS.left * now) return undefined
  return all.filter(({ bad }) => bad <= best + FITS.alike * now).sort(byNear)[0].by
}

/**
 * The height at which a recording fits what the others play where it does not,
 * for each section that is wrong: that of all it says of the recording, or of
 * each of its cuts that is wrong where all together have none, or a further one.
 */
export function movedToFit(mending: Mending, trouble: Trouble): Required<Mend> | undefined {
  const { part: name, places, outside = [] } = trouble
  const part = partOf(mending, name)
  if (!part) return undefined
  const all = saidOf(mending, name)
  const off = [...places, ...outside]
  const wrong = all.filter((each) => off.some((place) => isIn(each, place)))
  const elsewhere = all.flatMap((each) => (wrong.includes(each) ? [] : [each.value]))
  /** For how many frames each tone that has to give way is wrong: one may be so for two reasons. */
  const long = new Map<PlacedTone, number>()
  for (const { mine, from, to } of off) long.set(mine, Math.max(long.get(mine) ?? 0, to - from))
  const far = (
    { value, tones }: Pick<Laid, 'value' | 'tones'>,
    others: readonly JsonValue[],
  ): number | undefined => {
    const now = semitonesOf(value)
    const own = [...others.map(semitonesOf), 0].flatMap((semitones) =>
      now === undefined || semitones === undefined || semitones === now ? [] : [semitones - now],
    )
    const isWrong = tones.reduce((sum, tone) => sum + (long.get(tone) ?? 0), 0)
    const isLittle = isWrong <= LITTLE * tones.reduce((sum, { from, to }) => sum + to - from, 0)
    return heightFor(mending, name, tones, { own, isLittle })
  }
  const moves = wrong.flatMap((said): Move[] => {
    const laid = laidIn(mending, part, said)
    const isWrong = ({ tones }: Laid): boolean => tones.some((tone) => long.has(tone))
    const right = laid.filter((each) => each.tones.length > 0 && !isWrong(each))
    const others = [...right.map(({ value }) => value), ...elsewhere]
    const whole = far({ value: said.value, tones: laid.flatMap(({ tones }) => tones) }, elsewhere)
    const alone = laid.map((each) =>
      laid.length > 1 && isWrong(each) ? far(each, others) : undefined,
    )
    // Cuts that stand at one height are moved as one where they fit so, those at several where that is the shorter way.
    const furthest = Math.max(...alone.map((by) => Math.abs(by ?? 0)))
    const isShorter =
      right.length > 0 && semitonesOf(said.value) === undefined && furthest <= Math.abs(whole ?? 0)
    const isAlone = whole === undefined || (furthest > 0 && isShorter)
    const move = movedIn(part.part, laid, (_, i) => (isAlone ? alone[i] : whole))
    return move ? [move] : []
  })
  // Where only some of it is moved, it is what the worst place is in.
  const [worst] = off
  const has = ({ said, tones, beats }: Move): boolean =>
    isIn(said, worst) && (beats.length === 0 || tones.includes(worst.mine))
  if (!moves.some(has)) return undefined
  const steps = [...new Set(moves.flatMap(({ by }) => by.map(stepsSaid)))]
  const isAll = moves.length === wrong.length && moves.every(({ beats }) => beats.length === 0)
  return {
    try: changeOf(part.part, moves),
    how: `Its tones fit what the others play ${steps.join(' and ')}${isAll ? '' : whereSaid(moves)}`,
  }
}

// --- Where it lies as the others do ---------------------------------------------------

/**
 * A recording that is out of tune, moved by `by` half steps wherever that brings
 * it nearer to where the others lie beside the keys. What it plays in tune stays
 * where it is. Nothing where one of them cannot be moved.
 */
export function movedInTune(
  mending: Mending,
  name: string,
  by: number,
): (Required<Mend> & { readonly tones: readonly PlacedTone[] }) | undefined {
  const part = partOf(mending, name)
  if (part?.part.sound.plays.kind !== 'recording') return undefined
  const all = saidOf(mending, name).map((said) => laidIn(mending, part, said))
  const isOff = ({ tones }: Laid): boolean => {
    const lies = homeOf(tones, ({ from, to }) => to - from)
    return Math.abs(offFrom(lies + by, mending.home)) < Math.abs(offFrom(lies, mending.home))
  }
  const heard = all.flat().filter(({ tones }) => tones.length > 0)
  const off = new Set(heard.filter(isOff))
  // What nothing is heard of goes along where all the rest does.
  const isAll = off.size === heard.length
  const isMoved = (each: Laid): boolean => isAll || off.has(each)
  const wrong = all.filter((laid) => laid.some(isMoved))
  const moves = wrong.flatMap(
    (laid) => movedIn(part.part, laid, (each) => (isMoved(each) ? by : undefined)) ?? [],
  )
  const count = moves.reduce((sum, move) => sum + move.by.length, 0)
  if (count === 0 || count < all.flat().filter(isMoved).length) return undefined
  return {
    try: changeOf(part.part, moves),
    how: `Moved by ${by} semitones${isAll ? '' : whereSaid(moves)} it lies where the others do`,
    tones: moves.flatMap(({ tones }) => tones),
  }
}
