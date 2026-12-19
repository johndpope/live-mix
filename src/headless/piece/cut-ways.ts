// What to write where a cut is refused, or does what nobody asked for. A loop
// is brought to the tempo and the key of its piece, and whether it is one, and
// how fast it was played, is said of the sound and not of what is cut of it.

import { type FieldReader } from '../fields'
import { amount, quoted } from '../say'
import { MOST_MOVED } from './cut-plan'
import { loopIn, type PartSound } from './format'
import { saysSeconds } from './spans'

const AS_IT_WAS = 'label_sound with "loop": false plays it as it was recorded'
const HOW_FAST = 'label_sound with "tempo" says how fast it was played'
/** What lays strokes on the beat is called by any of these. */
const ON_THE_BEAT = ['quantize', 'quantise', 'quantized', 'quantised', 'snap', 'grid']

/** What a cut is asked for that it does not have, with where that is said. */
const ELSEWHERE: Readonly<Record<string, string>> = {
  ...{ stretch: AS_IT_WAS, warp: AS_IT_WAS, fit: AS_IT_WAS, loop: AS_IT_WAS },
  ...{ tempo: HOW_FAST, bpm: HOW_FAST },
}

/** Where a field belongs that somebody wrote beside a cut of a sound. Nothing for one that has no place anywhere. */
export function saidElsewhere(key: string, sound: PartSound): string | undefined {
  const none = `there is no ${quoted(key)} here`
  const laid = '"tight": 1 beside the cut lays each of its strokes on the beat'
  if (ON_THE_BEAT.includes(key)) return `${none}: ${laid}`
  if (!Object.hasOwn(ELSEWHERE, key)) return undefined
  return loopIn(sound)
    ? `${none}, since a loop is brought to the tempo and the key of the piece: ${ELSEWHERE[key]}`
    : `${none}, since ${quoted(sound.name)} is no loop and is played as it was recorded: ${laid}, and "speed" says how fast it runs`
}

/** Where "tight" stands, for whoever wrote it where nothing is cut. */
export const meansTight = (key: string): string | undefined =>
  key === 'tight'
    ? 'lays the strokes of a cut on the beat, and stands beside one, as in {"cut": "0-8", "tight": 1}'
    : undefined

/** How far a recording is moved in pitch by the notes that strike it, in semitones, where it is known which note it plays itself. */
const BY_NOTES = 24

/** Reads how far a cut is moved in pitch, and says of more than it takes what goes that far. */
export function readMoved(
  value: unknown,
  path: string,
  sound: PartSound,
  reader: FieldReader,
): number | undefined {
  const rule = { what: 'the semitones to move it by', least: -MOST_MOVED, most: MOST_MOVED }
  const asked = typeof value === 'string' && value.trim() !== '' ? Number(value) : value
  if (typeof asked !== 'number' || !(Math.abs(asked) > MOST_MOVED)) {
    return reader.number(value, path, rule)
  }
  // The speed of a loop is the one that brings it to the tempo.
  const octave =
    asked > 0
      ? '"speed": 2 plays it an octave higher and twice as fast'
      : '"speed": 0.5 plays it an octave lower and half as fast'
  const { plays } = sound
  const isKnown = plays.kind === 'recording' && plays.note != null
  const first = isKnown ? '' : 'once label_sound with "note" says which note it plays, '
  const notes = `${first}notes in place of the cut go up to ${BY_NOTES} each way, and each of them starts all of it`
  reader.wrong(
    path,
    `is ${amount(asked)}, and ${rule.what} goes from ${rule.least} to ${rule.most}: ${loopIn(sound) ? notes : `${octave}, and ${notes}`}`,
  )
  return undefined
}

/**
 * What is said beside how a loop is fitted: whoever cuts it in seconds of its file has it in mind as it is there.
 * And of one whose tempo is a guess, how to say it.
 */
export function leftAsItWas(cut: unknown, isGuess: boolean): string {
  const ways = [...(saysSeconds(cut) ? [AS_IT_WAS] : []), ...(isGuess ? [HOW_FAST] : [])]
  return ways.length === 0 ? '' : `. ${ways.join(', and ')}`
}
