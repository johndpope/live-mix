// The sheet of a piece: what every part of it sounds, before any of it is
// rendered. What is written is taken as it is performed, and what is recorded
// as it was read and is cut, stretched and moved. Only what no document can
// say is listened to, and that once: the recordings and the struck keys.

import { playsMaker } from '../../dsp/patch-render'
import { inline, type JobRun, type Workers } from '../jobs'
import { HeldRenders, type Piece } from '../piece'
import { timelineOf } from '../piece/clock'
import { perform, type PlayedPart } from '../piece/perform'
import { footToEnd } from '../piece/ringing'
import { isSteady } from '../piece/strikes'
import { type PlacedSection, type Timeline } from '../piece/timeline'
import { whereUp } from '../report/pedals'
import { asCymbal, isCalledCymbal, playsCymbal, surelyPlays } from './cymbals'
import { drumPlayed } from './drum-map'
import { foundBeside, listen, type ListenOptions } from './listen'
import { drumStrokes } from './one-drum'
import { oneByOne, takesOf } from './readings'
import { centsOf, hasSeveral, recordedIn, type TakeRead } from './recorded'
import { isAtOnce, strikesOf } from './strikes'
import {
  type KeyStruck,
  type Sheet,
  type SheetNote,
  type SheetPart,
  type SheetSection,
} from './types'
import { voicesOf } from './voices'
import { writtenIn } from './written'

export interface SheetOptions extends Pick<JobRun, 'signal'> {
  /** Who listens. Default: the calling thread. */
  readonly workers?: Workers
  /** The renders that are held of pieces like it: what was found out by listening is held beside them. */
  readonly held?: HeldRenders
}

/** What is less sure than this in the reading of a drum is not told of it. */
const CLEAR = 0.5

/** What a part plays, and what was read of its recording, take by take. No takes where it plays none. */
export interface PartRead {
  readonly played: PlayedPart
  readonly takes: readonly TakeRead[]
}

/** The sheet of a piece, with what it was made of. */
export interface PieceRead {
  readonly sheet: Sheet
  readonly timeline: Timeline
  readonly parts: readonly PartRead[]
}

/** Every note, chord and stroke of a piece, part by part, each as it is heard. */
export const sheetOf = async (piece: Piece, options?: SheetOptions): Promise<Sheet> =>
  (await readPiece(piece, options)).sheet

/** The same, for whoever has to know what was read of the recordings as well. */
export async function readPiece(
  piece: Piece,
  { workers = inline, held = new HeldRenders(), signal }: SheetOptions = {},
): Promise<PieceRead> {
  const timeline = timelineOf(piece)
  const found = foundBeside(held)
  const run: ListenOptions = { workers, signal }
  const all = perform(piece, timeline)
  // One who performs bends the clock of all of them.
  const isBent = piece.parts.some(({ performing }) => performing !== undefined)
  const opening = oneByOne()
  const parts = all.map((played) => ({
    played,
    takes: takesOf(played, timeline, { ...run, all, opening }),
    voices: voicesOf(played, timeline, piece.seed).map((voice) => ({
      ...{ voice, strikes: strikesOf(voice, { ...run, seed: piece.seed }) },
    })),
  }))
  const takeOf = await listen(
    parts.flatMap(({ takes }) => takes),
    found.takes,
    run,
  )
  const struckOf = await listen(
    parts.flatMap(({ voices }) => voices.flatMap(({ strikes }) => strikes.map(({ ask }) => ask))),
    found.keys,
    run,
  )
  const read = parts.map(({ played, takes }) => ({ played, takes: takes.flatMap(takeOf) }))
  const sheet = {
    ...{ title: piece.title, seconds: timeline.seconds, beats: timeline.beats },
    ...{ pickup: timeline.pickup, loop: timeline.loop },
    sections: timeline.places.map((place) => ({
      ...sectionOf(place),
      ...(isBent && !isSteady(piece, place.section) && { pulse: pulseOf(place, timeline) }),
    })),
    parts: parts.map(({ played, voices }, i) => {
      const struck = voices.map(({ voice, strikes }) => ({
        ...{ voice, keys: strikes.map(({ ask }) => struckOf(ask)) },
      }))
      return partOf(played, read[i].takes, struck, timeline)
    }),
  }
  return { sheet, timeline, parts: read }
}

function sectionOf({ section, bar, beat, beats, startSec, endSec }: PlacedSection): SheetSection {
  const { name, bars, beatsPerBar, countedIn, tempo, key, chords } = section
  return {
    ...{ name, bar, bars, beat, beats, beatsPerBar, tempo },
    ...(countedIn && { countedIn }),
    ...{ atSec: startSec, durSec: endSec - startSec },
    ...(key && { key }),
    chords: chords.map(({ beat: inside, beats: lasts, chord }) => ({
      ...{ beat: beat + inside, beats: lasts, symbol: chord?.symbol ?? null },
    })),
  }
}

/** How often the pulse of a section is told, in beats. */
const PULSE = 0.25

/** When each quarter of a beat of a section falls, from its first to its end. */
function pulseOf(
  { beat, beats, startSec, endSec }: PlacedSection,
  timeline: Timeline,
): NonNullable<SheetSection['pulse']> {
  const inside = Array.from({ length: Math.ceil(beats / PULSE - 1e-6) - 1 }, (_, i) => {
    const at = beat + (i + 1) * PULSE
    return [at, timeline.secondsAt(at)] as const
  })
  return [[beat, startSec], ...inside, [beat + beats, endSec]]
}

/** An instrument that is heard in a part, with what its keys were found to sound. */
interface Voice {
  readonly voice: PlayedPart
  readonly keys: readonly KeyStruck[]
}

/** What the foot of a part does. Of one whose notes are told for as long as they ring nothing is left to tell. */
function pedalOf(played: PlayedPart, timeline: Timeline): Pick<SheetPart, 'pedal'> {
  const { pedal: up } = whereUp(played, timeline)
  if (!up) return {}
  const foot = footToEnd(played, timeline).map(({ atSec, depth }) => ({
    ...{ beat: timeline.beatAt(atSec), atSec, depth },
  }))
  return { pedal: { up, foot } }
}

/** What a part sounds, from what was found out about its takes or its keys. A cymbal has its strokes alone, and one by its name alone is none where it surely plays notes. */
function partOf(
  played: PlayedPart,
  takes: readonly TakeRead[],
  voices: readonly Voice[],
  timeline: Timeline,
): SheetPart {
  const part = soundingIn(played, takes, voices, timeline)
  const isTune = isCalledCymbal(played.part) && takes.some(({ playing }) => surelyPlays(playing))
  if (playsCymbal(played.part) && !isTune) return asCymbal(part, 'known')
  const isHeard = part.notes.length === 0 && takes.some(({ isCymbal }) => isCymbal)
  return isHeard ? asCymbal(part, 'heard') : part
}

function soundingIn(
  played: PlayedPart,
  takes: readonly TakeRead[],
  voices: readonly Voice[],
  timeline: Timeline,
): SheetPart {
  const { name, sound } = played.part
  const is = { name, sound: { id: sound.id, name: sound.name } }
  if (sound.plays.kind === 'instrument') {
    const own = voices.map(({ voice, keys }) => writtenIn(voice, keys, timeline))
    const notes = own.flatMap((one) => one.notes).sort(inOrder)
    const strokes = own.flatMap((one) => one.strokes)
    const struck = voices.flatMap(({ keys }) => keys)
    return {
      ...{ ...is, sure: meanSure([...notes, ...strokes]), notes, chords: [], strokes },
      ...(struck.length > 0 && { struck }),
      ...(playsMaker(sound.plays.patch) ? { makesNotes: true } : pedalOf(played, timeline)),
    }
  }
  const { note } = sound.plays
  const drum = drumPlayed(played.part)
  const strikes = { ...played, held: [], notes: played.notes.filter(({ cut }) => !cut) }
  const isStruck = !drum && note !== null && strikes.notes.length > 0
  const keys = isStruck ? [takes[0].struck ?? { key: note, tones: [], strokes: 0 }] : []
  // Several notes in one stroke are known by their key, as one is. Those of a phrase are read.
  const isPhrase = takes.some(
    ({ playing, struck }) => hasSeveral(playing) && !(struck && isAtOnce(struck)),
  )
  const isRead = !drum && (note === null || isPhrase)
  // What is held and what is cut was read, however it plays what is struck.
  const read = recordedIn(played, takes, timeline, isRead)
  const strokes = drum
    ? drumStrokes(played, takes, { drum, read: read.strokes, timeline })
    : read.strokes
  const its = { ...is, ...read, ...(keys.length > 0 && { struck: keys }) }
  if (isRead || (strikes.notes.length === 0 && strokes.every(({ from }) => from.is === 'read')))
    return its

  const notes = drum
    ? ringingIn(recordedIn(strikes, takes, timeline))
    : writtenIn(strikes, keys, timeline).notes
  const all = [...read.notes, ...notes].sort(inOrder)
  return {
    ...{ ...its, sure: meanSure([...all, ...strokes]), notes: all },
    ...(read.reading && { reading: { ...read.reading, cents: centsOf(all) } }),
    ...(!drum && pedalOf(played, timeline)),
    strokes: [...strokes].sort((a, b) => a.beat - b.beat || a.key - b.key),
  }
}

/** The tones that a drum rings on: of what was read in it, all that is no guess. */
const ringingIn = ({ notes, reading }: Pick<SheetPart, 'notes' | 'reading'>): SheetNote[] =>
  notes.filter(({ from, sure }) => sure * (from.is === 'named' ? (reading?.sure ?? 0) : 1) >= CLEAR)

const inOrder = (a: SheetNote, b: SheetNote): number => a.beat - b.beat || a.note - b.note

const meanSure = (all: readonly { readonly sure: number }[]): number =>
  all.length === 0 ? 1 : all.reduce((sum, { sure }) => sum + sure, 0) / all.length
