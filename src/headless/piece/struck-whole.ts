// Notes and steps start a recording from its beginning, each of them all of
// it. Of one stroke that is what anybody means. A loop, or a row of knocks,
// then begins again and again, one over the other, and whoever wrote the notes
// had single ones in mind.

import { type LoopFacts } from '../../library/fit'
import { type FieldReader, inside } from '../fields'
import { listed } from '../names'
import { amount, counted, quoted } from '../say'
import { type PiecePart, type RecordedSound } from './format'
import { type PlayedNote, type PlayedPart, semitonesFor } from './perform'
import { isOneNote } from './shelf'

/** What was heard so soon after a stroke is the same one: a clap of many hands, a flam. In seconds. */
const AS_ONE_SEC = 0.13
/** Something is often heard where a file ends, and it is no stroke, in seconds. */
const END_SEC = 0.1
/** Of fewer strokes than this the second can be what the first one shook. */
const FEWEST = 3
/** What is over after so many seconds is struck like a drum, and all its strokes are then heard each time. What is longer is a phrase, and is played again when it is over. */
const SHORT_SEC = 2
/** A loop goes round as often as it is struck where it has come so far before the next note, as a share of it. */
const ROUND = 0.9
/** Two notes this near to each other are one stroke of a hand, in seconds. */
const TOGETHER_SEC = 0.03
/** A piece of a loop that is shown is no longer than this, in beats. */
const SHOWN = 4
/** So many of its strokes are named. */
const NAMED = 4

/** Says of every part once that each of its notes starts a recording of several strokes again, and what plays it otherwise. */
export function tellStruckWhole(played: readonly PlayedPart[], reader: FieldReader): void {
  for (const { part, notes } of played) {
    const { plays } = part.sound
    if (plays.kind !== 'recording' || plays.loop === 'bed' || isOneNote(plays)) continue
    const struck = notes.filter(({ cut }) => !cut)
    const said = plays.loop
      ? loopSaid(plays.loop, part, plays, struck)
      : strokesSaid(part, plays, struck)
    if (said) reader.mended(inside('parts', part.name), said)
  }
}

const WAYS =
  'make_instrument makes an instrument of its strokes, and label_sound with "loop": false says that it is one note'

function loopSaid(
  { beats, tempo, seconds }: LoopFacts,
  part: PiecePart,
  plays: RecordedSound,
  struck: readonly PlayedNote[],
): string | undefined {
  if (!isAgain(part, plays.seconds * ROUND, struck)) return undefined
  const all = beats ?? (tempo === undefined ? undefined : (tempo * seconds) / 60)
  const its = all === undefined ? '' : ` of ${counted(rounded(all), 'beat')}`
  const shown = Math.max(1, Math.min(SHOWN, Math.floor((all ?? 2 * SHOWN) / 2)))
  return `${quoted(part.sound.name)} is a loop${its}, and each of the ${struck.length} notes here starts all of it again: "hold": true lets it run, {"cut": "0-${shown}"} plays a piece of it, ${WAYS}`
}

function strokesSaid(
  part: PiecePart,
  plays: RecordedSound,
  struck: readonly PlayedNote[],
): string | undefined {
  const strokes = strokesOf(plays)
  if (strokes.length < FEWEST) return undefined
  const last = strokes[strokes.length - 1]
  if (!isAgain(part, last > SHORT_SEC ? last : Infinity, struck)) return undefined
  const named = strokes.slice(0, NAMED).map((sec) => amount(rounded(sec)))
  const at = `at ${strokes.length > NAMED ? `${named.join(', ')} s and so on` : `${listed(named)} s`}`
  return `${quoted(part.sound.name)} holds ${counted(strokes.length, 'stroke')}, ${at}, and each of the ${struck.length} notes here starts all of them again: {"cut": "${amount(rounded(strokes[0]))}s-${amount(rounded(strokes[1]))}s"} plays the first alone, "hold": true lets it run, ${WAYS}`
}

/** Its strokes one by one, without what is heard where it ends. */
function strokesOf({ onsetsSec = [], seconds }: RecordedSound): number[] {
  const strokes: number[] = []
  for (const sec of onsetsSec) {
    const last = strokes.at(-1)
    if (seconds - sec > END_SEC && (last === undefined || sec - last > AS_ONE_SEC)) {
      strokes.push(sec)
    }
  }
  return strokes
}

/** Whether a note begins before the one before it has played so many seconds of the recording. */
function isAgain(part: PiecePart, seconds: number, struck: readonly PlayedNote[]): boolean {
  return struck.slice(1).some(({ atSec }, n) => {
    const before = struck[n]
    const lasts = seconds * 2 ** (-semitonesFor(part.sound, before.note) / 12)
    return atSec - before.atSec > TOGETHER_SEC && atSec - before.atSec < lasts
  })
}

const rounded = (value: number): number => Number(value.toFixed(2))
