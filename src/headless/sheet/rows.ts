// What a part sounds in one section, as rows in the notation a piece is
// written in, so that one of them can be laid beside another, or be copied
// into a piece as it is. What is written stands on the beat it is written on,
// or on the step that this is a hair beside. What was read off a recording was
// played by a hand, or was moved by a stretch, and stands on the step that it
// was meant for. A row that is shorter than its section comes again, as it does
// in a piece.

import { type PlayingGrid } from '../../library/playing'
import { countOf } from '../../library/playing/beats'
import { chordRow, type Placed } from '../../library/playing/rows'
import { type SoundKey } from '../../library'
import { usesFlats as soundUsesFlats } from '../../library/keys'
import { tuningOf } from '../../library/playing/spelling'
import { type Strength, strengthsOf } from '../../library/playing/strengths'
import { pitchName, usesFlats, VELOCITY } from '../music'
import { amount } from '../say'
import { type SheetNote, type SheetPart, type SheetSection, type SheetStroke } from './types'

/** One row, and what it is of. */
export interface SheetRow {
  /** `chords`, or a drum. Nothing for notes. */
  readonly what: string
  readonly row: string
  /** Its section has more bars than are written: they are the same again. */
  readonly comesAgain: boolean
  /** Its first note was struck in the section before, and still sounds. */
  readonly goesOn?: boolean
}

/** Steps in a beat: enough of them for thirds and for thirty-seconds. */
const BEAT = 24
/** What is heard this many beats before a section was played for its first beat. */
const EARLY = 0.12
/** Beats that are written are sums of parts of beats, and no nearer to each other than this. */
const HAIR = 0.01
/** A beat that is written this near to a sixteenth or a third, and on no finer step, is that one played loosely. */
const LOOSE = 0.09
/** A note from before the section that sounds in it for no longer than this only rings out there, in beats. */
const RINGS = 0.5
/** What ends this near to where the next begins, as a share of the way there and a beat at the most, ends with it. */
const LET_GO = 0.2
/** A note that is written ends on a step where it ends this near to it, as a share of the step: from there on is a rest. */
const ON_STEP = 1 / 8
/** A rest that is written is a sixteenth or longer, in steps. */
const LEAST_REST = 6
/** Of two read notes on one step, one that sounds beside the other for less than this share of its length was before it. */
const BESIDE = 0.5
/** What is less sure than this is marked, and what is said of the mark. */
export const CLEAR = 0.6
export const UNSURE_SAID = `A ? is behind what is less than ${Math.round(100 * CLEAR)} percent sure.`
/** A note that is this far from where the others are has it said beside its name, in cents. */
const OFF_CENTS = 30
/** Between these a stroke is a plain one: halfway to what an accent and a soft one are written as. */
const HARD = (VELOCITY.accent + VELOCITY.plain) / 2
const SOFT = (VELOCITY.plain + VELOCITY.soft) / 2
/** How a sign of a drum counts, in steps: sixteenths before thirds and before finer ones, and last what those have in common. */
const SIGNS = [6, 8, 3, 4, 2, 1]

/** What a part sounds in a section. The first section of a piece can have a pickup of so many beats before it. */
export const rowsOf = (part: SheetPart, section: SheetSection, pickup = 0): SheetRow[] => [
  ...chordRows(part, section),
  ...noteRows(part, section, pickup),
  ...drumRows(part, section, pickup),
]

/** The chords that are written for a section, as a row. Undefined where there are none. */
export function writtenChords({
  chords,
  ...section
}: SheetSection): Omit<SheetRow, 'what'> | undefined {
  const all = chords.flatMap(({ symbol, beat, beats }) =>
    symbol === null ? [] : [{ from: beat, to: beat + beats, name: symbol }],
  )
  return all.length === 0 ? undefined : chordsIn(all, section)
}

/** How far the notes of a part are from the usual tuning, in semitones. They are named without that. */
export const tunedBy = ({ reading, notes }: SheetPart): number =>
  reading
    ? reading.cents / 100
    : tuningOf(notes.map(({ note, durSec }) => ({ note, seconds: durSec })))

/** How the notes of a part are called in a section. */
export function namesIn(
  part: SheetPart,
  { key }: Pick<SheetSection, 'key'>,
): (n: number) => string {
  const own: SoundKey | null = part.reading?.key ?? null
  const flats = key ? usesFlats(key) : own !== null && soundUsesFlats(own)
  const tuned = tunedBy(part)
  return (note) => pitchName(Math.round(note - tuned), flats)
}

// --- Where things stand -----------------------------------------------------------

/** Something on the steps of a section. */
interface Stands {
  readonly from: number
  readonly to: number
}

type Sounds = SheetNote | SheetStroke

/** The beat a thing is meant for: that it is written on, where a hand or a swing moved it from there. */
function beatOf({ beat, from }: Sounds): number {
  // In a piece that loops what is written before its start is heard at its end.
  const written = 'beat' in from ? from.beat : beat
  return Math.abs(written - beat) < 1 ? written : beat
}

/** Whether a thing is told as the document has it, and was not read. */
const isWritten = ({ from: { is } }: Sounds): boolean => is === 'written' || is === 'made'

/** The step a written beat is on, or a hair beside: a sixteenth rather than a third. */
function stepNear(beat: number): number {
  const at = beat * BEAT
  const near = (steps: readonly number[], most: number): number | undefined =>
    steps
      .map((step) => Math.round(at / step) * step)
      .find((one) => Math.abs(one - at) <= most * BEAT)
  return near([3, 4], HAIR) ?? near([6, 8], LOOSE) ?? Math.round(at)
}

/** Whether a thing is meant for a beat before this one, which a section begins on. */
const isBefore = (one: Sounds, start: number): boolean =>
  one.from.is === 'read' ? beatOf(one) < start - EARLY : stepNear(beatOf(one) - start) < 0

/** The step of each thing that begins in a section, from its first beat. */
function stepsOf<T extends Sounds>(
  all: readonly T[],
  { beat: start, beats, beatsPerBar, tempo: [bpm] }: SheetSection,
  pickup: number,
): { readonly its: T; readonly from: number }[] {
  const inside = all.filter((one) => !isBefore(one, start - pickup) && isBefore(one, start + beats))
  const read = inside.filter(({ from }) => from.is === 'read')
  const grid: PlayingGrid = { bpm, beats, beatsPerBar }
  const { places, step } = countOf(
    read.map((one) => ({ atSec: ((one.beat - start) * 60) / bpm, sure: one.sure })),
    grid,
  )
  const placed = new Map<Sounds, number>(read.map((one, i) => [one, places[i] * step * BEAT]))
  return inside.map((its) => ({
    its,
    from: Math.round(placed.get(its) ?? stepNear(beatOf(its) - start)),
  }))
}

/** The fewest bars that are all of it, played again and again. */
function barsBefore(
  all: readonly (Stands & { readonly name: string })[],
  bars: number,
  perBar: number,
): number {
  for (let some = 1; some < bars; some += 1) {
    if (bars % some !== 0) continue
    const long = some * perBar
    const rounds = Array.from({ length: bars / some }, (_, i) =>
      all
        .filter(({ from }) => Math.floor(from / long) === i)
        .map(({ from, to, name }) => `${from - i * long} ${to - i * long} ${name}`)
        .sort()
        .join(),
    )
    const isWhole = all.every(({ from, to }) => to <= (Math.floor(from / long) + 1) * long)
    if (isWhole && rounds.every((round) => round === rounds[0])) return some
  }
  return bars
}

// --- Notes ------------------------------------------------------------------------

/** A note, and the step of the section that it begins on. One that goes on from before the section was not struck there. */
interface OnStep {
  readonly its: SheetNote
  readonly from: number
  readonly goesOn?: boolean
}

/** Notes that begin and end together. */
interface Struck extends Stands {
  readonly name: string
  /** The middle of them, to tell which voice they are of. */
  readonly pitch: number
  readonly goesOn: boolean
}

function noteRows(part: SheetPart, section: SheetSection, pickup: number): SheetRow[] {
  const { beats, bars, beatsPerBar } = section
  const end = beats * BEAT
  const placed = [
    ...heldOnes(stepsOf(part.notes, section, pickup)),
    ...goingOn(part.notes, section),
  ]
  const onsets = [...new Set([...placed.map(({ from }) => from), end])].sort((a, b) => a - b)
  const nameOf = namesOf(part, section)
  // One note that falls on a step twice, as where a bow is turned, is one there.
  const notes = new Map<string, OnStep & { until: number }>()
  for (const { its, from, goesOn } of placed) {
    const until = Math.max(from, (its.beat - section.beat) * BEAT) + its.beats * BEAT
    const at = `${from} ${Math.round(its.note)}`
    const same = notes.get(at)
    if (same) same.until = Math.max(same.until, until)
    else notes.set(at, { its, from, until, goesOn })
  }
  const together = new Map<string, (OnStep & { readonly to: number })[]>()
  for (const { until, ...one } of notes.values()) {
    const to = endOf(one, until, onsets, end)
    const at = `${one.from} ${to} ${one.goesOn === true}`
    together.set(at, [...(together.get(at) ?? []), { ...one, to }])
  }
  const struck = [...together.values()].map((all): Struck => {
    const names = [...all].sort((a, b) => a.its.note - b.its.note).map(({ its }) => nameOf(its))
    const alone = [...new Set(names)]
    return {
      ...{ from: all[0].from, to: all[0].to },
      name: alone.length === 1 ? alone[0] : `[${alone.join(' ')}]`,
      pitch: all.reduce((sum, { its }) => sum + its.note, 0) / all.length,
      goesOn: all[0].goesOn === true,
    }
  })
  if (struck.length === 0) return []
  const perBar = beatsPerBar * BEAT
  const inBars = struck
    .filter(({ from }) => from >= 0)
    .map(({ name, goesOn, ...stands }) => ({ ...stands, name: `${name}${goesOn ? '~' : ''}` }))
  const some = barsBefore(inBars, bars, perBar)
  const long = some * perBar
  return voicesOf(struck.filter(({ from }) => from < long)).map((voice) => {
    const early = voice.filter(({ from }) => from < 0)
    const lead = early.length > 0 ? [barOf(early, -pickup * BEAT, 0)] : []
    const rest = voice.filter(({ to }) => to > 0)
    const row = [...lead, ...barsOf(rest, long, perBar)].join(' | ')
    return { what: '', row, comesAgain: some < bars, ...(voice[0].goesOn && { goesOn: true }) }
  })
}

/** Without the short notes that a longer one takes over from on the same step, as where a voice slides into its note. */
const heldOnes = (placed: readonly OnStep[]): OnStep[] =>
  placed.filter(
    ({ its, from }) =>
      its.from.is !== 'read' ||
      !placed.some((other) => {
        if (other.from !== from || other.its.beats <= its.beats) return false
        const both =
          Math.min(its.beat + its.beats, other.its.beat + other.its.beats) -
          Math.max(its.beat, other.its.beat)
        return both < BESIDE * its.beats
      }),
  )

/** The notes from before a section that still sound in it: they stand there from its first beat. */
const goingOn = (notes: readonly SheetNote[], { beat: start }: SheetSection): OnStep[] =>
  notes
    .filter((note) => isBefore(note, start))
    .filter(({ beat, beats }) => beat + beats > start + RINGS)
    .map((note) => ({
      ...{ its: { ...note, beats: note.beat + note.beats - start }, from: 0 },
      goesOn: true,
    }))

/** Where a note ends: with what begins about then, or else on a step as fine as those around it. */
function endOf({ its, from }: OnStep, to: number, onsets: readonly number[], end: number): number {
  const later = onsets.filter((onset) => onset > from)
  const next = later.at(0) ?? end
  const near = later.reduce(
    (best, onset) => (Math.abs(onset - to) < Math.abs(best - to) ? onset : best),
    next,
  )
  const fine = [6, 8, 3].find((step) => from % step === 0 && next % step === 0) ?? 1
  const on = Math.min(end, from + Math.max(1, Math.round((to - from) / fine)) * fine)
  // A loose hand moves a note with its end, and one that rolls a chord moves only where a note begins.
  const ends = [to, from + its.beats * BEAT]
  const isOn = ends.some((at) => Math.abs(on - at) <= ON_STEP * fine)
  if (isWritten(its) && isOn && next - on >= LEAST_REST) return on
  return Math.abs(near - to) <= Math.min(BEAT, LET_GO * (next - from)) ? near : on
}

/** Voices that have one thing at a time each, the highest first. */
function voicesOf(struck: readonly Struck[]): Struck[][] {
  const voices: Struck[][] = []
  for (const one of [...struck].sort((a, b) => a.from - b.from || b.to - a.to)) {
    const far = (voice: readonly Struck[]): number =>
      Math.abs((voice.at(-1)?.pitch ?? 0) - one.pitch)
    const free = voices.filter((voice) => (voice.at(-1)?.to ?? 0) <= one.from)
    const nearest = free.sort((a, b) => far(a) - far(b)).at(0)
    if (nearest) nearest.push(one)
    else voices.push([one])
  }
  const middle = (voice: readonly Struck[]): number =>
    voice.reduce((sum, { pitch }) => sum + pitch, 0) / voice.length
  return voices.sort((a, b) => middle(b) - middle(a))
}

/** A voice bar by bar. A note that fills whole bars, or a rest that does, is written once with all of its beats. */
function barsOf(voice: readonly Struck[], long: number, perBar: number): string[] {
  const bars: string[] = []
  for (let at = 0; at < long;) {
    const next = voice.find(({ to }) => to > at)
    const one = next && next.from <= at ? next : undefined
    const until = Math.min(long, one?.to ?? next?.from ?? long)
    const whole = Math.floor((until - at) / perBar)
    const isAlone = whole > 1 && (one === undefined || until === at + whole * perBar)
    const to = isAlone ? at + whole * perBar : at + perBar
    bars.push(isAlone ? lasting(one?.name ?? 'r', to - at) : barOf(voice, at, to))
    at = to
  }
  return bars
}

/** One bar: what sounds in it, with a rest for every gap. */
function barOf(voice: readonly Struck[], start: number, end: number): string {
  const words: string[] = []
  let at = start
  for (const { from, to, name } of voice) {
    if (to <= at || from >= end) continue
    if (from > at) words.push(lasting('r', from - at))
    const until = Math.min(to, end)
    words.push(`${lasting(name, until - Math.max(at, from))}${to > end ? '~' : ''}`)
    at = until
  }
  if (at < end) words.push(lasting('r', end - at))
  return words.join(' ')
}

/** Something with its length in beats: `E4:1.5`, and `E4:2/3` where that is no decimal. */
function lasting(name: string, steps: number): string {
  if (steps % 3 === 0) return `${name}:${amount(steps / BEAT)}`
  const parts = [2, 3, 4, 6, 8, 12].find((by) => steps % (BEAT / by) === 0) ?? BEAT
  return `${name}:${(steps * parts) / BEAT}/${parts}`
}

/** How each note of a part is told: by its name, with how far it is from where the others are and a mark where it is not sure. */
export function namesOf(
  part: SheetPart,
  section: Pick<SheetSection, 'key'>,
): (its: SheetNote) => string {
  const nameOf = namesIn(part, section)
  const tuned = tunedBy(part)
  return (its) => {
    const { note, sure } = its
    const cents = Math.round(100 * (note - tuned - Math.round(note - tuned)))
    const off = Math.abs(cents) < OFF_CENTS ? '' : `${cents > 0 ? '+' : ''}${cents}`
    return `${nameOf(note)}${off}${isWritten(its) || sure >= CLEAR ? '' : '?'}`
  }
}

// --- Drums ------------------------------------------------------------------------

function drumRows({ strokes }: SheetPart, section: SheetSection, pickup: number): SheetRow[] {
  const { bars, beatsPerBar } = section
  const drums = new Map<string, { its: SheetStroke; from: number }[]>()
  for (const one of stepsOf(strokes, section, pickup)) {
    drums.set(one.its.drum, [...(drums.get(one.its.drum) ?? []), one])
  }
  return [...drums].map(([drum, all]) => {
    const each = SIGNS.find((step) => all.every(({ from }) => from % step === 0)) ?? 1
    const signs = signsOf(all.map(({ its }) => its))
    const placed = all.map(({ from }, i) => {
      const at = Math.round(from / each)
      return { from: at, to: at + 1, name: signs[i] }
    })
    const perBar = Math.round((beatsPerBar * BEAT) / each)
    const inside = placed.filter(({ from }) => from >= 0)
    const some = barsBefore(inside, bars, perBar)
    const at = new Map(placed.map(({ from, name }) => [from, name]))
    const perBeat = BEAT / each
    /** So many signs from a step on, in groups that begin on the beats beside a bar line. */
    const signed = (line: number, from: number, to: number): string =>
      Array.from({ length: to - from }, (_, i) => {
        const sign = at.get(line + from + i) ?? '.'
        return i > 0 && (from + i) % perBeat === 0 ? ` ${sign}` : sign
      }).join('')
    const inBars = Array.from({ length: some }, (_, bar) => {
      const row = signed(bar * perBar, 0, perBar)
      // Where none is struck there is nothing between two lines. The first bar and the last have one line, and would be none.
      return bar > 0 && bar < some - 1 && /^[. ]*$/.test(row) ? '' : row
    })
    const first = Math.min(...placed.map(({ from }) => from))
    const early = Math.max(-first, Math.floor((pickup * BEAT) / each + HAIR))
    const lead = first < 0 ? [signed(0, -early, 0)] : []
    const row = [...lead, ...inBars].join(' | ').replace(/ {2,}/g, ' ')
    const what = each === SIGNS[0] ? drum : `${drum}, step 1/${perBeat}`
    return { what, row, comesAgain: some < bars }
  })
}

/** A sign for each stroke of one drum. What was read is as loud as it is beside the others, and what is written as hard as it says. */
function signsOf(strokes: readonly SheetStroke[]): Strength[] {
  if (strokes.every(({ from }) => from.is === 'read')) {
    const [{ drum }] = strokes
    return strengthsOf(
      strokes.map(({ strength }) => 40 * Math.log10(strength)),
      drum === 'kick' || drum === 'snare' ? drum : 'hat',
    )
  }
  return strokes.map(({ strength }) => (strength >= HARD ? 'X' : strength < SOFT ? 'o' : 'x'))
}

// --- Chords -----------------------------------------------------------------------

function chordRows({ chords }: SheetPart, section: SheetSection): SheetRow[] {
  const row = chordsIn(
    chords.map(({ symbol, sure, beat, beats }) => ({
      ...{ from: beat, to: beat + beats, name: `${symbol}${sure < CLEAR ? '?' : ''}` },
    })),
    section,
  )
  return row ? [{ what: 'chords', ...row }] : []
}

/** Chords by the beats of the piece, as the row of a section. They change on a beat, or where they have to on a part of one. */
function chordsIn(
  chords: readonly Placed[],
  { beat: start, beats, beatsPerBar, bars }: Omit<SheetSection, 'chords'>,
): Omit<SheetRow, 'what'> | undefined {
  const inside = chords.filter(
    ({ from, to }) => from < start + beats - EARLY && Math.min(to, start + beats) - start > RINGS,
  )
  if (inside.length === 0) return undefined
  const isOn = (step: number): boolean =>
    Number.isInteger(beatsPerBar / step) &&
    inside.every(({ from }) => {
      const at = Math.max(0, from - start) / step
      return Math.abs(at - Math.round(at)) * step <= EARLY
    })
  const step = [1, 1 / 2].find(isOn) ?? 1 / 4
  const stepOf = (beat: number): number =>
    Math.round(Math.min(beats, Math.max(0, beat - start)) / step)
  const placed = inside.map(({ from, to, name }) => ({ from: stepOf(from), to: stepOf(to), name }))
  const perBar = Math.round(beatsPerBar / step)
  const some = barsBefore(placed, bars, perBar)
  return { row: chordRow(placed, { step, perBar, bars: some }), comesAgain: some < bars }
}
