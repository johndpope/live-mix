// The drums that are heard in a recording: which there are and how often each
// is struck, and of each the best stroke that is by itself, so that a kit can
// be made of them. A recording can play notes as well, and then a drum that is
// struck while one sounds has that note in it too.

import { type NoteHeard, type Playing, type StrokeHeard } from '../playing'
import {
  BEFORE_SEC,
  isByItself,
  isDrum,
  KIT_DRUMS,
  type KitDrum,
  type OneSound,
  partOf,
  worthOf,
} from './drum-parts'
import { type Beat, surelySnare } from './sure-snare'

/** A drum that is struck by itself: from right before that until it is over, in hundredths of a second, as a call has them. */
export interface FoundDrum {
  readonly drum: KitDrum
  readonly fromSec: number
  readonly toSec: number
}

/** A drum that is heard in a recording, and how often. */
export interface DrumCount {
  readonly drum: string
  readonly times: number
}

/** Whoever plays the drums strikes one that no note begins with at least once in so many seconds. */
const LEAST_OFTEN_SEC = 2
/** A note begins with a stroke that is as near to it as this, in seconds. */
const TOGETHER_SEC = 0.1

type Struck = Pick<StrokeHeard, 'atSec' | 'drums'>
type Begun = Pick<NoteHeard, 'atSec'>

/** What is struck beside the notes, and not where one of them begins. */
const besideNotes = (strokes: readonly Struck[], notes: readonly Begun[]): readonly Struck[] =>
  strokes.filter(({ atSec }) => notes.every((note) => Math.abs(note.atSec - atSec) > TOGETHER_SEC))

/**
 * Whether somebody plays the drums that are heard in a recording. A bow bites
 * into its string, and a breath into a note that is held, and either can be told
 * as a drum. So where notes are played a drum has to be struck beside them.
 */
function arePlayed({ kind, strokes, notes }: Playing): boolean {
  if (kind !== 'line') return true
  const until = Math.max(...[...strokes, ...notes].map(({ endSec }) => endSec))
  return besideNotes(strokes, notes).length * LEAST_OFTEN_SEC >= until
}

/**
 * Whether what is struck beside the notes can be a clock, whose ticks are told as
 * hats. Where other drums are struck there more often, somebody plays them all.
 */
export function canBeClock(strokes: readonly Struck[], notes: readonly Begun[]): boolean {
  const beside = besideNotes(strokes, notes)
  const others = beside.filter(({ drums }) => drums.some((drum) => drum !== 'hat'))
  return 2 * others.length <= beside.length
}

/** The drums that are heard in what a recording plays, the commonest first. None where nobody plays any. */
export function drumsCounted(playing: Playing): readonly DrumCount[] {
  const { strokes } = playing
  if (!arePlayed(playing)) return []
  const times = new Map<string, number>()
  for (const drum of strokes.flatMap(({ drums }) => drums)) {
    times.set(drum, (times.get(drum) ?? 0) + 1)
  }
  return [...times]
    .map(([drum, count]) => ({ drum, times: count }))
    .sort((a, b) => b.times - a.times)
}

/**
 * What is played no surer than this by a recording that has drums are the tones
 * of its drums: the ring of a kick can be read as a note, and that of a few as chords.
 */
const [LEAST_LINE, LEAST_CHORDS] = [0.5, 0.25]

/** Whether the notes that are heard in a recording are played, and are not the tones of its drums. */
export const hasNotes = ({ kind, sure }: Pick<Playing, 'kind' | 'sure'>): boolean =>
  (kind === 'line' && sure >= LEAST_LINE) || (kind === 'chords' && sure >= LEAST_CHORDS)

/**
 * Of each drum the best stroke that is that drum by itself, asked of what is cut
 * out there and not of what the stroke is told as. A drum that has none is left
 * out, and so is every stroke while a note sounds or in which something else
 * begins. No stroke is two of them. In a loop, which has a `beat`, the snare has
 * to be surely one by the rest of it as well.
 */
export function drumsAlone(playing: Playing, sound: OneSound, beat?: Beat): readonly FoundDrum[] {
  const notes = hasNotes(playing) ? [...playing.notes, ...playing.chords] : []
  const isBare = ({ atSec, endSec }: StrokeHeard): boolean =>
    !notes.some((its) => its.atSec < endSec && its.endSec > atSec)
  const struck = (beat ? playing.strokes : playing.strokes.filter(isBare)).map((stroke) => ({
    ...stroke,
    part: partOf(sound, stroke),
  }))
  const isSnare = beat && surelySnare(struck, sound.mix.length / sound.sampleRate, beat)
  let left = struck.filter(isBare)
  const kit: FoundDrum[] = []
  for (const drum of KIT_DRUMS) {
    const best = left
      .map((stroke) => ({ stroke, worth: worthOf(drum, stroke.part) }))
      .sort((a, b) => b.worth - a.worth)
      .find(
        ({ stroke }) =>
          isDrum(drum, stroke.part) &&
          (drum !== 'snare' || !isSnare || isSnare(stroke)) &&
          isByItself(sound, stroke),
      )?.stroke
    if (best === undefined) continue
    left = left.filter((stroke) => stroke !== best)
    kit.push({
      drum,
      fromSec: hundredths(best.atSec - BEFORE_SEC),
      toSec: hundredths(best.endSec),
    })
  }
  return kit
}

const hundredths = (sec: number): number => Math.max(0, Math.floor(100 * sec) / 100)
