// A cymbal has no note. A ride can have one low line as strong as a tone, and
// whoever reads its recording finds that and a handful of others over it, but
// it is struck in every key. So where a sound is known to be a cymbal, by what
// it is called or by how it was made, or is heard to ring as one does, none of
// the notes that were read in it are told, and none are held against a chord.

import { type AskedFamily, readWords } from '../../library/names'
import { type DrumHeard, type Playing, type StrokeHeard } from '../../library/playing'
import { strokesSure } from '../../library/playing/sure'
import { type PartSound, type PiecePart } from '../piece'
import { generalKey, isStruckIn } from './drum-map'
import { type SheetPart, type SheetReading } from './types'

/** The cymbals of the General MIDI map by their keys, and the hats, which are two of them. */
const CYMBALS: ReadonlySet<number> = new Set([42, 44, 46, 49, 51, 52, 53, 55, 57, 59])

/** What else the name of a cymbal can say of it, which is how it is struck and rings. A boom beside it has a note. */
const HOW: readonly string[] = ['hit', 'swell', 'wash']

/**
 * Whether a part is known to strike a cymbal: a sound that was made as one, or
 * a recording that is called one and nothing beside it. A loop of a kick and a
 * hat has the note of its kick. The role alone does not say so, since any
 * recording can stand in for a hat. Nor does the name of what was computed: a
 * small splash is one of water.
 */
export function playsCymbal({ role, sound }: Pick<PiecePart, 'role' | 'sound'>): boolean {
  const { plays, name, made } = sound
  if (plays.kind !== 'recording') return false
  if (plays.isCymbal) return true
  if (made && !made.ofRecordings) return false
  const { families } = readWords(name)
  const isOne = ({ family }: AskedFamily): boolean => family === 'cymbal' || family === 'hat'
  const isHow = ({ family, kind = family }: AskedFamily): boolean => HOW.includes(kind)
  const isCalled = families.some(isOne) && families.every((its) => isOne(its) || isHow(its))
  return isCalled && isStruckIn({ role, plays })
}

/** Whether nothing but its name says that a part strikes a cymbal. What is read in such a recording can say otherwise. */
export const isCalledCymbal = (part: Pick<PiecePart, 'role' | 'sound'>): boolean =>
  part.sound.plays.kind === 'recording' && !part.sound.plays.isCymbal && playsCymbal(part)

/** Chords, or a line of so many different notes, that are read as surely as this are played. A cymbal rings on the same lines each time it is struck. */
const PLAYED = { sure: 0.85, notes: 3 } as const

/**
 * Whether the notes that were read in a recording are surely there, whatever it
 * is called and whatever rings over them. A loop can be called a joy ride, and
 * a chord of a pad with no lows rings on as many high lines as a cymbal.
 */
export function surelyPlays({ kind, sure, notes }: Playing): boolean {
  if (sure < PLAYED.sure) return false
  const different = new Set(notes.map(({ note }) => Math.round(note)))
  return kind === 'chords' || (kind === 'line' && different.size >= PLAYED.notes)
}

/** The notes of a kit that strike a cymbal of it. */
export const cymbalsIn = (drums: NonNullable<PartSound['drums']>): ReadonlySet<number> =>
  new Set(
    Object.entries(drums).flatMap(([name, note]) =>
      CYMBALS.has(generalKey(name) ?? 0) ? [note] : [],
    ),
  )

/** What a stroke of a hat is heard as. */
const HATS: readonly DrumHeard[] = ['hat', 'open hat']

/**
 * What was read in a recording that is known to be of a cymbal, with each of
 * its strokes one of that. A crash is as full as a snare is, so it is taken for
 * one by whoever knows no more of it than how it sounds. That it has no notes is
 * known as well, so it is as sure as its strokes are.
 */
export function strokesOfCymbal<P extends Playing>(playing: P, name: string): P {
  const isHat = readWords(name).families.some(({ family }) => family === 'hat')
  const strokes = playing.strokes.map((stroke): StrokeHeard => {
    const { drums, levelDb } = stroke
    if (isHat && drums.every((drum) => HATS.includes(drum))) return stroke
    return { ...stroke, drums: [isHat ? 'hat' : 'cymbal'], drumsDb: [levelDb] }
  })
  return { ...playing, strokes, ...(strokes.length > 0 && { sure: strokesSure(strokes) }) }
}

/** What a recording plays, without the notes that were read in it, or with no more than some of them. Its strokes are left. */
export function withoutNotes<P extends Playing>(playing: P, notes: P['notes'] = []): P {
  const kind = playing.strokes.length > 0 ? 'strokes' : notes.length > 0 ? 'line' : 'nothing'
  return { ...playing, notes, chords: [], key: null, kind }
}

/** What was read in a recording of a cymbal, less all that is said of its notes. */
const lessNotes = (
  { aStroke: _, ...its }: SheetReading,
  kind: SheetReading['kind'],
): SheetReading => ({ ...its, kind, key: null, cents: 0 })

/** A part that strikes a cymbal, with its strokes alone. */
export function asCymbal(
  { strokes, reading, struck: _, ...its }: SheetPart,
  cymbal: NonNullable<SheetPart['cymbal']>,
): SheetPart {
  const sure = strokes.reduce((sum, stroke) => sum + stroke.sure, 0) / Math.max(1, strokes.length)
  const isStruck = strokes.length > 0
  return {
    ...{ ...its, strokes, cymbal, notes: [], chords: [], sure: isStruck ? sure : 1 },
    ...(reading && { reading: lessNotes(reading, isStruck ? 'strokes' : 'nothing') }),
  }
}

/** That a part has no note, and how that is known. */
export function cymbalSaid({ cymbal }: Pick<SheetPart, 'cymbal'>): string {
  if (cymbal === undefined) return ''
  return cymbal === 'known'
    ? 'It is a cymbal and has no note.'
    : 'It rings on many lines at once, as a cymbal does, and has no note.'
}
