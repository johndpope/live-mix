// A note outside the key is no slip where the chord that sounds there has it:
// that chord is borrowed from another key. Where chords are written they say so
// themselves. Where none is, what is played with the note says it: a whole
// chord around it, another part that has the same note, or one of these as the
// root of its chord.

import { type PlayedPart } from '../piece/perform'
import { type ChordHeard } from './harmony-chords'
import { type Scene } from './harmony-scene'
import { placeOf } from './moments'
import { belongs, isPiece } from './notes'
import { type NoteOfPart, type TunedBy } from './told'
import { TONE_FRAME } from './tones'
import { around } from './tones-figures'

/** So many tones of a chord are played while it lasts, its root among them, or it is none. */
const TONES = 3
/** Each of them for so many frames: in fewer it is of the chord before or of the next one. */
const LEAST = 4
/** Two parts that begin the same note so near to each other play it together, in seconds. */
const TOGETHER = 0.1

/** The written notes outside the key that go with what is heard, where nobody wrote a chord. */
export function borrowedIn(
  scene: Scene,
  played: readonly PlayedPart[],
  tunedBy: TunedBy,
): NoteOfPart[] {
  const { timeline } = scene
  const isWhole = new Map<ChordHeard, boolean>()
  const isPlayed = (chord: ChordHeard): boolean => {
    const is = isWhole.get(chord) ?? isInFull(scene, chord)
    isWhole.set(chord, is)
    return is
  }
  const strange = played.flatMap(({ part: { name, sound }, notes }) =>
    notes.flatMap((each) => {
      const key = placeOf(each.beat, timeline)?.section.key
      if (sound.drums || !each.written || isPiece(each) || !key) return []
      const { atSec, durSec, note } = each
      const pitch = Math.round(note + tunedBy(name))
      if (belongs(key, pitch)) return []
      const [from, to] = [atSec, atSec + durSec].map((sec) => sec / TONE_FRAME)
      const chords = scene.chords.filter((chord) => chord.from < to && chord.to > from)
      const pitchClass = around(pitch)
      return chords.some(({ isWritten }) => isWritten)
        ? []
        : [{ part: name, atSec, note, pitchClass, chords }]
    }),
  )
  const sure = strange.filter(
    ({ part, atSec, pitchClass, chords }) =>
      chords.some((chord) => chord.has.has(pitchClass) && isPlayed(chord)) ||
      strange.some(
        (other) =>
          other.part !== part &&
          other.pitchClass === pitchClass &&
          Math.abs(other.atSec - atSec) < TOGETHER,
      ),
  )
  const isOnOne = ({ pitchClass, chords }: (typeof strange)[number]): boolean =>
    chords.some(
      (chord) =>
        chord.has.has(pitchClass) &&
        sure.some((root) => root.pitchClass === chord.root && root.chords.includes(chord)),
    )
  return strange
    .filter((each) => sure.includes(each) || isOnOne(each))
    .map(({ part, atSec, note }) => ({ part, atSec, note }))
}

/** Whether the root of a chord and two more of its tones are played while it lasts. What only rings on is of the chord before. */
function isInFull(scene: Scene, { from, to, has, root }: ChordHeard): boolean {
  const tones = scene
    .during(from, to)
    .filter(
      (tone) => !tone.isStruck && Math.min(to, tone.letGo) - Math.max(from, tone.from) >= LEAST,
    )
  const plays = new Set(tones.map(({ pitchClass }) => pitchClass).filter((each) => has.has(each)))
  return plays.has(root) && plays.size >= TONES
}
