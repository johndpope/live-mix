// Which notes somebody surely plays at the strokes that no instrument is made of,
// so that they can be named as missing. A name that is not so is worse than none.
//
// Of a low string or a reed the second and the third partial are read as two notes.
// So a note counts where it is no partial of a lower one that is struck with it.
// That one can be missing among those that were read. The ear hears it in the
// stroke by itself, as it does with the notes of the keys. One that only rings on
// does not get louder, so what comes up where it has a partial is another note.
//
// The rumble of a room is read as a low note as well, wherever something begins. A
// note comes up as its stroke does. A rumble swells by itself and can do so once or
// twice, but it is as loud before anybody plays.

import { levelsOf } from '../hear/level'
import { pitchOf } from '../hear/pitch'
import { placesIn } from '../hear/places'
import { comesUp, loudAfter, loudBefore, type Moment, type Recorded, risesBy } from './begins'
import { SURE } from './even'
import { type FoundStroke } from './strokes'

/** What is struck is louder than it was right before by this at least, as a power, and than it was before the first note: 10 dB. */
const STRUCK = 10
/** Before the first note it is looked at so often, every so many seconds. */
const [LOOKS, LOOK_SEC] = [10, 0.1]
/** So many partials of a note can be read as notes, each no further from its place than this, in half steps. */
const [PARTIALS, OFF] = [12, 0.35]
/** The ear listens to a stroke between these seconds of it, at so many places. */
const [FROM_SEC, TO_SEC, PLACES] = [0.02, 1.1, 4]

/** The keys of the notes that are surely struck at a moment of a recording, up to when the next one is. */
export function surelyPlayed(
  { mix, sampleRate }: Recorded,
  { atSec, notes }: Moment,
  untilSec: number,
): readonly number[] {
  const [from, to] = [atSec, Math.min(untilSec, atSec + TO_SEC)].map((sec) =>
    Math.round(sec * sampleRate),
  )
  const own = mix.subarray(from, to)
  const levels = levelsOf([own], own.length, sampleRate)
  const ear = pitchOf(placesIn(own, sampleRate, levels, FROM_SEC, TO_SEC, PLACES), sampleRate)
  const all = [...notes, ...(ear ? [{ note: ear.value, sure: ear.sure }] : [])]
  /** Whether a note is a partial of a lower one that is struck then. */
  const isIts = (note: number, low: number): boolean =>
    isPartialOf(note, low) && comesUp(mix, sampleRate, low, atSec, note)
  const played = all.filter(
    ({ note, sure }) =>
      sure >= SURE &&
      !all.some((low) => isIts(note, low.note)) &&
      risesBy(mix, sampleRate, note, atSec) > STRUCK,
  )
  return [...new Set(played.map(({ note }) => Math.round(note)))]
}

/** The strokes without the keys of what sounds before the first note as it does at a stroke of its own: nobody plays that. */
export function withoutRumble(
  strokes: readonly FoundStroke[],
  { mix, sampleRate }: Recorded,
): readonly FoundStroke[] {
  const first = strokes.find(({ kept, read }) => kept ?? read)?.atSec ?? 0
  const looks = Math.min(LOOKS, Math.floor(first / LOOK_SEC))
  const keys = new Set(strokes.flatMap(({ read = [] }) => read))
  const rumble = [...keys].filter((key) => {
    const own = strokes.filter(({ read }) => read?.includes(key))
    const softest = Math.min(...own.map(({ atSec }) => loudAfter(mix, sampleRate, key, atSec)))
    return Array.from({ length: looks }, (_, i) => first - i * LOOK_SEC).some(
      (atSec) => STRUCK * loudBefore(mix, sampleRate, key, atSec) > softest,
    )
  })
  if (rumble.length === 0) return strokes
  return strokes.map(({ read, ...stroke }) => {
    const played = read?.filter((key) => !rumble.includes(key)) ?? []
    return played.length > 0 ? { ...stroke, read: played } : stroke
  })
}

/** Whether a note lies where a lower one has a partial. */
function isPartialOf(note: number, low: number): boolean {
  const times = 2 ** ((note - low) / 12)
  const partial = Math.round(times)
  return partial > 1 && partial <= PARTIALS && Math.abs(12 * Math.log2(times / partial)) < OFF
}
