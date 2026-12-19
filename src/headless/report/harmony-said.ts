// How the tones of a piece are told of in words: by their names, with how far
// they are off where an ear can tell, by the place where they are heard, and
// by how far two of them are apart.

import { usesFlats as chordUsesFlats } from '../../library/keys'
import { type Chord, type MusicKey, pitchName, usesFlats } from '../music'
import { type PlacedSection, type Timeline } from '../piece/timeline'
import { counted } from '../say'
import { type PlacedTone, type Scene } from './harmony-scene'
import { type Spot } from './moments'
import { clock, rounded } from './say'
import { TONE_FRAME } from './tones'

/** From so many cents on a tone is told with how far it is off its key. */
const OFF = 10
/** A place is told to the nearest of these, in beats: what is heard comes a little before or after what is written. */
const STEP = 0.25

/** Some frames of a piece: the first, and the one after the last. */
export interface Stretch {
  readonly from: number
  readonly to: number
}

/** The beat of the piece that something begins on, to a quarter. */
export function beatOf(scene: Scene, frame: number): number {
  const beat = Math.round(scene.beatAt(scene.struckAt(frame)) / STEP) * STEP
  return Math.min(beat, scene.timeline.beats - STEP)
}

/** The section of a beat. A pickup is of the first. */
export const sectionAt = ({ places }: Timeline, beat: number): PlacedSection =>
  places.filter((place) => beat >= place.beat - 1e-6).at(-1) ?? places[0]

/** Whether the tones of a beat are written with flats: as its key is, and where there is none as most of its chords are. */
function hasFlats(timeline: Timeline, beat: number): boolean {
  const { key, chords } = sectionAt(timeline, beat).section
  if (key) return usesFlats(key)
  return chords.reduce((sum, { chord }) => sum + (chord ? signOf(chord) : 0), 0) > 0
}

/** 1 for a chord that is written with flats, by its name or by the key that begins on it, -1 for one with sharps, and 0 for C and A minor. */
function signOf({ symbol, root, tones }: Chord): number {
  const sign = symbol.charAt(1)
  if (sign === 'b' || sign === '#') return sign === 'b' ? 1 : -1
  const mode = tones.includes(3) ? 'minor' : 'major'
  if (root === (mode === 'minor' ? 9 : 0)) return 0
  return chordUsesFlats({ root, mode }) ? 1 : -1
}

/** A key by its name: `D#4`. */
export const keySaid = (scene: Scene, key: number, frame: number): string =>
  pitchName(Math.round(key), hasFlats(scene.timeline, beatOf(scene, frame)))

/** A tone by its name, with how far it is off that where an ear can tell: `D#4 (18 cents flat)`. */
export function toneSaid(scene: Scene, note: number, frame: number): string {
  const name = keySaid(scene, note, frame)
  const cents = Math.round(100 * (note - Math.round(note)))
  return Math.abs(cents) < OFF ? name : `${name} (${centsSaid(cents)})`
}

/** `18 cents flat`. */
export const centsSaid = (cents: number): string =>
  `${Math.round(Math.abs(cents))} cents ${cents < 0 ? 'flat' : 'sharp'}`

/** A beat of the piece as a document names it: `A, bar 3, beat 1`. */
export function beatSaid(timeline: Timeline, beat: number): string {
  const place = sectionAt(timeline, beat)
  const at = timeline.barAt(beat)
  return `${place.section.name}, bar ${at.bar - place.bar + 1}, beat ${rounded(at.beat, 2)}`
}

/** A beat with the time a player shows on it: `A, bar 3, beat 1 (0:12)`. */
export function beatTimed(timeline: Timeline, beat: number): string {
  const sec = Math.floor(timeline.secondsAt(beat) + 1e-6)
  return `${beatSaid(timeline, beat)} (${clock(sec)})`
}

/** The same for a place where something is heard. */
export const placeSaid = (scene: Scene, frame: number): string =>
  beatTimed(scene.timeline, beatOf(scene, frame))

/** `for 2 beats`. */
export const lastsSaid = (beats: number): string =>
  `for ${counted(rounded(beats, beats < 1 ? 2 : 1), 'beat')}`

/** The same place for a report, by how bad it is there. */
export const spotOf = (scene: Scene, { from, to }: Stretch, weight = 0): Spot => ({
  ...{ startSec: from * TONE_FRAME, endSec: to * TONE_FRAME },
  ...{ weight, beat: beatOf(scene, from) },
})

/** The chord that is written at a frame, where one is. */
export function chordSaid({ timeline }: Scene, frame: number): string | undefined {
  const beat = timeline.beatAt((frame + 1) * TONE_FRAME)
  const place = sectionAt(timeline, beat)
  const inside = beat - place.beat
  return place.section.chords.find(
    ({ beat: from, beats }) => inside >= from && inside < from + beats,
  )?.chord?.symbol
}

/** Which notes are wrong at a place: two that rub, or one by itself with the chord that it is heard over. */
export function notesAt(
  scene: Scene,
  place: { readonly mine: PlacedTone; readonly beside?: PlacedTone; readonly from: number },
): Pick<Spot, 'notes' | 'over'> {
  const { mine, beside, from } = place
  const nameOf = ({ note }: PlacedTone): string => keySaid(scene, note, from)
  if (beside) return { notes: [nameOf(mine), nameOf(beside)] }
  const over = chordSaid(scene, from)
  return { notes: [nameOf(mine)], ...(over !== undefined && { over }) }
}

/** The key of a frame, where one is written. */
export const keyAt = ({ timeline }: Scene, frame: number): MusicKey | undefined =>
  sectionAt(timeline, timeline.beatAt(frame * TONE_FRAME)).section.key

const OCTAVES = ['', 'an octave', 'two octaves', 'three octaves', 'four octaves', 'five octaves']

/** How far two tones are apart that rub: `a half step`, `a major seventh`, `a half step and an octave`. */
export function apartSaid(half: number): string {
  const octaves = Math.round(half / 12)
  const over = Math.round(half - 12 * octaves)
  const more = OCTAVES[over < 0 ? octaves - 1 : octaves]
  const step = over < 0 ? 'a major seventh' : over > 1 ? 'a whole step' : 'a half step'
  return [step, ...(more ? [more] : [])].join(' and ')
}
