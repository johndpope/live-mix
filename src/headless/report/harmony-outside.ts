// A tone by itself that lies outside the chord and the scale of its moment.

import { type ChordHeard } from './harmony-chords'
import { creeps, isBent, leadsOn, mayRing, passesOutside, walks } from './harmony-reasons'
import { type Fault, isDrumOnKey } from './harmony-rubs'
import { beatsIn, type PlacedTone, type Scene, stretchesIn } from './harmony-scene'
import { isInHand } from './harmony-sevenths'
import { around, middle } from './tones-figures'

/** A tone is outside for so many beats, no softer than this under its loudest and under the whole, in dB. */
export const LASTS = 1
const HEARD = 20
/** A look sees a tone so many frames before it is struck, and where a chord comes with it that is the one it stands in. */
const EARLY = 4
/** One that lies further from a key than this is between two, in half steps. That of a bell is known less well. */
const ON_KEY = { bell: 0.25, any: 0.42 } as const

/** Every tone on a key outside chord and scale for a beat and longer. A drum has one where it rings on low. */
export function outsideOf(scene: Scene): Fault[] {
  return scene.tones.flatMap((one) => {
    const { note, pitchClass, from, to, isAlone, heard } = one
    const off = Math.abs(note - Math.round(note))
    const isBetween = off > (heard.isBell ? ON_KEY.bell : ON_KEY.any)
    if (one.isStruck ? !isDrumOnKey(one) : isBetween) return []
    const first = Math.min(from + EARLY, to - 1)
    const start = scene.chordAt(first)
    // A line may bend a note of its chord, or be on its way to the next one. A drum does neither.
    const isInLine = isAlone && !one.isStruck
    const isOnWay = leadsOn(scene, one) || walks(scene, one) || passesOutside(scene, one)
    if (isInLine && (start.blue.has(pitchClass) || isOnWay)) return []
    if (!one.isStruck && creeps(scene, one)) return []
    const lowest = lowestAt(scene, first)
    const isRoot = lowest && (!start.isWritten || lowest.pitchClass === start.root)
    if (isRoot && isInHand(scene, one, lowest, first)) return []
    const only = mayRing(scene, one)
    const isOutside = Uint8Array.from({ length: to - from }, (_, i) => {
      const { has, scale } = scene.chordAt(from + i)
      const level = one.levelAt(from + i)
      const isHeard = level > one.loudest - HEARD && level > scene.whole[from + i] - HEARD
      const isPlayed = isHeard && !only(from + i)
      return isPlayed && !has.has(pitchClass) && !scale.has(pitchClass) ? 1 : 0
    })
    withoutRinging(scene, one, isOutside)
    const beat = scene.beatFrom(from)
    return stretchesIn(isOutside, 0.25 * beat).flatMap(([x, y, count]): Fault[] => {
      const beats = beatsIn(count, beat, LASTS)
      if (beats < LASTS) return []
      if (isInLine && isBlueOver(scene.chordAt(from + Math.trunc((x + y) / 2)), note)) return []
      const under = middle(
        Array.from(
          { length: y - x },
          (_, i) => scene.whole[from + x + i] - one.levelAt(from + x + i),
        ),
      )
      const place = { from: from + x, to: from + y, beats }
      return [{ kind: 'outside', one, ...place, under }]
    })
  })
}

/** Whether a line bends a note of a seventh chord, or makes one of a major chord with a seventh of its own. */
function isBlueOver({ root, has, isSeventh }: ChordHeard, note: number): boolean {
  const over = around(note - root)
  if (isSeventh) return isBent(over)
  const isMajor = has.has(around(root + 4)) && !has.has(around(root + 11))
  return isMajor && Math.abs(over - 10) < 0.5
}

/** The lowest tone that sounds in a frame. */
function lowestAt(scene: Scene, frame: number): PlacedTone | undefined {
  const sounds = scene.during(frame, frame + 1).filter((tone) => !tone.isStruck)
  return sounds
    .filter((tone) => tone.isThere(frame))
    .reduce<PlacedTone | undefined>(
      (low, tone) => (low && low.note <= tone.note ? low : tone),
      undefined,
    )
}

/** A tone of the chord before may ring on for a beat. */
function withoutRinging(scene: Scene, { from, pitchClass }: PlacedTone, row: Uint8Array): void {
  scene.chords.forEach(({ from: change }, i) => {
    const beat = scene.beatFrom(change)
    if (i === 0 || from >= change - 0.2 * beat) return
    if (!scene.chords[i - 1].has.has(pitchClass)) return
    row.fill(0, Math.max(0, change - from), Math.max(0, change + Math.trunc(beat) - from))
  })
}
