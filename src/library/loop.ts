// How a sound of a library goes round: to a beat, as a loop does, or for as
// long as it is wanted, as rain does. Most do not.

import { type LoopFacts } from './fit'
import { CLEARLY, isHardly, isTold } from './judge-claims'
import { type LibrarySound, SOUND_FAMILIES, type SoundFamily } from './types'

/** A recording of a place that is shorter than this is one sound that was heard there, in seconds. */
const PLACE_SEC = 4
/**
 * A loop that is struck again and again is cut at its hits, which keeps each of
 * them as it is, and one that rings or sings on is stretched whole: moving the
 * few hits it has leaves what lies between them less smooth. From so many a
 * second it is the first, and from more of them where one note runs into the
 * next. Found by holding both against recordings: bowed and blown ones come
 * 7 to 14 dB nearer to themselves stretched, struck ones are the same or nearer cut.
 */
const STRUCK_A_SEC = 1.2
const RUNS_ON_A_SEC = 2.5
const RUNS_ON: ReadonlySet<SoundFamily> = new Set([
  ...(['strings', 'brass', 'winds', 'organ', 'pad', 'voice', 'choir'] as const),
])

export const isDrum = ({ family }: LibrarySound): boolean =>
  SOUND_FAMILIES[family.value] === 'drums'

const hasHits = ({ heard }: LibrarySound): boolean => heard.onsetsSec.length > 1
const isStruck = (sound: LibrarySound): boolean => {
  if (isDrum(sound)) return hasHits(sound)
  const enough = RUNS_ON.has(sound.family.value) ? RUNS_ON_A_SEC : STRUCK_A_SEC
  return sound.heard.onsetsSec.length >= Math.max(2, enough * sound.heard.seconds)
}
const hasBeat = ({ tempo, beats }: LibrarySound): boolean => tempo !== null || beats !== null

/**
 * What goes on, whether or not it was made to go round: what a piece wants of rain is that it
 * rains. A finished piece of music that keeps no clear time is heard as a texture too, and its
 * title can name the rain, which has no key. So where it was heard to end, a word has to say what
 * it is, and what was heard may not speak against that.
 */
function isPlace({ family, loop, tempo, beats, heard }: LibrarySound): boolean {
  if (!['ambience', 'texture', 'noise'].includes(family.value)) return false
  if (heard.seconds < PLACE_SEC) return false
  if (!loop.value) {
    if (isTold(loop.from)) return false
    if (isTold(family.from)) return true
    const isTitle = family.value === 'ambience' && (heard.key ?? heard.pitch) !== null
    return family.from !== 'sound' && !isTitle
  }
  // One that was made to a beat keeps it. A beat that was only measured in rain is none.
  return ![tempo, beats].some((fact) => fact !== null && fact.from !== 'sound')
}

/** A note that can be held: its file says between which points. Programs write the two ends of a loop there as well. */
export const isHeld = (sound: LibrarySound): boolean =>
  sound.sustain !== undefined &&
  !isDrum(sound) &&
  !isPlace(sound) &&
  !(sound.loop.value && (hasBeat(sound) || hasHits(sound)))

/**
 * The key to move a loop by, or the root of it where no more is known. One that was only heard
 * is it where it is told without a doubt: seven in ten of those have the right notes, and under
 * that it is one in two, which is moved wrong as often as right.
 */
function keyOf(sound: LibrarySound): Pick<LoopFacts, 'key' | 'keyRoot'> {
  const { family, key, keyRoot } = sound
  if (isDrum(sound) && !isHardly(family)) return { key: null }
  if (keyRoot) return { keyRoot: keyRoot.value }
  return { key: key && (key.from !== 'sound' || key.sure >= CLEARLY) ? key.value : undefined }
}

/** What there is to know of a loop before it is fitted to a piece, `bed` for one that has no beat, and undefined for what is played once. */
export function loopOf(sound: LibrarySound): LoopFacts | 'bed' | undefined {
  if (isPlace(sound)) return 'bed'
  if (!sound.loop.value) return undefined
  const effect = SOUND_FAMILIES[sound.family.value] === 'effects'
  if (!hasBeat(sound) && (effect || !hasHits(sound))) return 'bed'
  return {
    ...{ seconds: sound.heard.seconds, hits: isStruck(sound) },
    ...{ tempo: sound.tempo?.value, beats: sound.beats?.value },
    ...keyOf(sound),
  }
}
