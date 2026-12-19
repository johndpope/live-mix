// The drums that are heard in a recording: which there are and how often each
// is struck, and of each the best stroke that is by itself, so that a kit can
// be made of them. A recording can play notes as well, and then a drum that is
// struck while one sounds has that note in it too.

import { type NoteHeard, type Playing, type StrokeHeard } from '../playing'

/** A drum that is struck by itself: from right before that until it is over, in hundredths of a second, as a call has them. */
export interface FoundDrum {
  readonly drum: string
  readonly fromSec: number
  readonly toSec: number
  /** Set where a note is heard while it sounds. */
  readonly overNote?: true
}

/** A drum that is heard in a recording, and how often. */
export interface DrumCount {
  readonly drum: string
  readonly times: number
}

/** A stroke begins so long before it is heard, in seconds. */
const BEFORE_SEC = 0.004
/** A drum is heard for as long as this, in seconds, and is no better where it rings on past this. */
const [LEAST_DRUM_SEC, LONG_DRUM_SEC] = [0.05, 0.3]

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
 * Of each drum that is struck by itself, the stroke that is told the surest, and
 * of several the one that rings the longest. One with a note under it is only
 * taken where there is no other.
 */
export function drumsAlone({ strokes, notes, chords }: Playing): readonly FoundDrum[] {
  const best = new Map<string, { readonly worth: number; readonly found: FoundDrum }>()
  const hundredths = (sec: number): number => Math.max(0, Math.floor(100 * sec) / 100)
  for (const { atSec, endSec, drums, sure } of strokes) {
    const [drum, ...others] = drums
    const rings = Math.min(LONG_DRUM_SEC, endSec - atSec)
    if (others.length > 0 || rings < LEAST_DRUM_SEC) continue
    const isOver = [...notes, ...chords].some((its) => its.atSec < endSec && its.endSec > atSec)
    // How sure it is comes before how long it rings, which is less than one of a hundred.
    const worth = (isOver ? 0 : 100) + Math.round(100 * sure) + rings
    if (worth <= (best.get(drum)?.worth ?? 0)) continue
    const [fromSec, toSec] = [hundredths(atSec - BEFORE_SEC), hundredths(endSec)]
    best.set(drum, { worth, found: { drum, fromSec, toSec, ...(isOver && { overNote: true }) } })
  }
  return [...best.values()].map(({ found }) => found)
}
