// What the instruments and the kits of a piece play: the notes of the
// document, and those that a part made of the chords it follows, each when it
// is heard and as what is heard for its key. Most keys sound the note they are
// named for. One that sounds another, or a second one over it, is written with
// that, and says which key it was.

import { HELD_GAIN, ownSec, type PlayedPart } from '../piece/perform'
import { type Timeline } from '../piece/timeline'
import { drumsByKey, type MappedDrum } from './drum-map'
import { placeIn } from './place'
import {
  type KeyStruck,
  type KeyTone,
  type SheetNote,
  type SheetPart,
  type SheetSource,
  type SheetStroke,
} from './types'

/** A key as it is written, where nothing else is known of it. */
const ITSELF: KeyTone = { semitones: 0, strength: 1, sure: 1, late: 0, lost: 0 }
/** How sure it is that a key sounds its own note where no tone of it could be told. */
const UNTOLD = 0.5
/** Two tones this near to octaves of each other are heard as one, in semitones. */
const OCTAVES_APART = 0.5
/** What comes no later than this after another is not told from what comes with it, in seconds. */
export const TOGETHER_SEC = 0.05

/** Something of a part before it is said what it sounds. */
interface Stroke {
  readonly atSec: number
  readonly durSec: number
  readonly key: number
  readonly gain: number
  readonly from: SheetSource
}

/**
 * What a part plays that is no piece of a recording. `struck` is what its keys
 * were found to sound, where that was looked for: each key sounds as the
 * nearest of those does.
 */
export function writtenIn(
  { part: { sound }, notes, held }: PlayedPart,
  struck: readonly KeyStruck[],
  timeline: Timeline,
): Pick<SheetPart, 'notes' | 'strokes'> {
  const all = strokesOf(notes, held, timeline)
  if (!sound.drums)
    return { notes: all.flatMap((one) => soundingOf(one, struck, timeline)), strokes: [] }

  const drums = drumsByKey(sound.drums)
  const strokes = all.flatMap((one) => {
    const drum = drums.get(one.key)
    return drum ? [drumStroke(one, drum, timeline)] : []
  })
  return { notes: [], strokes }
}

/** What a part strikes or holds of a recording of one drum. */
export const strokesIn = (
  { notes, held }: Pick<PlayedPart, 'notes' | 'held'>,
  drum: MappedDrum,
  timeline: Timeline,
): SheetStroke[] => strokesOf(notes, held, timeline).map((one) => drumStroke(one, drum, timeline))

/** All that a part strikes or holds and does not cut, in order. */
const strokesOf = (
  notes: PlayedPart['notes'],
  held: PlayedPart['held'],
  timeline: Timeline,
): Stroke[] =>
  [
    ...notes
      .filter(({ cut }) => !cut)
      .map((one) => {
        const { atSec, note, gain, beat, written } = one
        return {
          ...{ atSec, durSec: ownSec(one), key: note, gain },
          from: { is: written ? 'written' : 'made', key: note, beat } as const,
        }
      }),
    ...held.map(({ atSec, durSec, note, gain = HELD_GAIN }) => ({
      ...{ atSec, durSec, key: note, gain },
      from: { is: 'written', key: note, beat: timeline.beatAt(atSec) } as const,
    })),
  ].sort((a, b) => a.atSec - b.atSec || a.key - b.key)

export const drumStroke = (
  { atSec, durSec, gain, from }: Stroke,
  drum: MappedDrum,
  timeline: Timeline,
): SheetStroke => ({
  ...{ ...placeIn(timeline, atSec, durSec), ...drum, strength: gain, sure: 1, from },
})

/**
 * The tones that are heard for a key. The one it is heard as stands where the
 * key is written, though it may come in a little after it. Any other stands as
 * much later as it comes after that one, and nowhere if the key is let go before.
 */
function soundingOf(
  { atSec, durSec, key, gain, from }: Stroke,
  struck: readonly KeyStruck[],
  timeline: Timeline,
): SheetNote[] {
  const tones = heardAs(tonesOf(key, struck))
  return tones.flatMap(({ semitones, strength, sure, late }) => {
    const after = late - tones[0].late
    const wait = after > TOGETHER_SEC ? after : 0
    if (wait >= durSec) return []
    return {
      ...{ ...placeIn(timeline, atSec + wait, durSec - wait), note: key + semitones },
      ...{ strength: gain * strength, sure, from },
    }
  })
}

/** What the key nearest to one was found to sound. */
function tonesOf(key: number, struck: readonly KeyStruck[]): readonly KeyTone[] {
  if (struck.length === 0) return [ITSELF]
  const { tones } = struck.reduce((best, one) =>
    Math.abs(one.key - key) < Math.abs(best.key - key) ? one : best,
  )
  return tones.length > 0 ? tones : [{ ...ITSELF, sure: UNTOLD }]
}

/** The tones of a key that are notes of their own: one that is doubled in its octaves is one note. */
export const heardAs = (tones: readonly KeyTone[]): KeyTone[] =>
  tones.reduce<KeyTone[]>((notes, tone) => {
    const isDoubled = notes.some(({ semitones }) => {
      const apart = Math.abs(tone.semitones - semitones)
      return Math.abs(apart - 12 * Math.round(apart / 12)) < OCTAVES_APART
    })
    return isDoubled ? notes : [...notes, tone]
  }, [])
