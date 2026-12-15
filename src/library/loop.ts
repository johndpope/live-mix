// How a sound of a library goes round: to a beat, as a loop does, or for as
// long as it is wanted, as rain does. Most do not.

import { type LoopFacts } from './fit'
import { type LibrarySound, SOUND_FAMILIES } from './types'

/** A recording of a place that is shorter than this is one sound that was heard there, in seconds. */
const PLACE_SEC = 4

export const isDrum = ({ family }: LibrarySound): boolean =>
  SOUND_FAMILIES[family.value] === 'drums'

const hasHits = ({ heard }: LibrarySound): boolean => heard.onsetsSec.length > 1
const hasBeat = ({ tempo, beats }: LibrarySound): boolean => tempo !== null || beats !== null

/** What goes on, whether or not it was made to go round: what a piece wants of rain is that it rains. */
function isPlace({ family, loop, tempo, beats, heard }: LibrarySound): boolean {
  if (!['ambience', 'texture', 'noise'].includes(family.value)) return false
  if (heard.seconds < PLACE_SEC) return false
  if (!loop.value) return loop.from !== 'person' && loop.from !== 'model'
  // One that was made to a beat keeps it. A beat that was only measured in rain is none.
  return ![tempo, beats].some((fact) => fact !== null && fact.from !== 'sound')
}

/** A note that can be held: its file says between which points. Programs write the two ends of a loop there as well. */
export const isHeld = (sound: LibrarySound): boolean =>
  sound.sustain !== undefined &&
  !isDrum(sound) &&
  !isPlace(sound) &&
  !(sound.loop.value && (hasBeat(sound) || hasHits(sound)))

/** What there is to know of a loop before it is fitted to a piece, `bed` for one that has no beat, and undefined for what is played once. */
export function loopOf(sound: LibrarySound): LoopFacts | 'bed' | undefined {
  if (isPlace(sound)) return 'bed'
  if (!sound.loop.value) return undefined
  const hits = hasHits(sound)
  const effect = SOUND_FAMILIES[sound.family.value] === 'effects'
  if (!hasBeat(sound) && (effect || !hits)) return 'bed'
  return {
    ...{ seconds: sound.heard.seconds, hits },
    ...{ tempo: sound.tempo?.value, beats: sound.beats?.value },
    key: isDrum(sound) ? null : sound.key?.value,
  }
}
