// A strong overtone of a low tone beside a tone that another part holds. No
// list of notes shows it, and it is milder than two notes: a bass as rich as a
// driven one sounds the fifth and the third over its notes as well. Where the
// low tone and the held one are both of the chord, that is how such a bass
// sounds under a chord, and is told as meant. So is the overtone of a tone that
// a bass only passes on its way.

import { mayRing, walks } from './harmony-reasons'
import { type Fault } from './harmony-rubs'
import { beatsIn, type PlacedTone, type Scene, stretchesIn } from './harmony-scene'
import { around, PARTIAL } from './tones-figures'

/** The tones that are looked at lie under this note, and these are their partials that are no octaves. */
const LOW = 50
const PARTIALS = [3, 5]
/** The other tone lies so many half steps from the overtone, and so many over the low tone at the least. */
const APART = { from: 0.6, to: 1.4, over: 3 } as const
/** For so many beats the overtone is as loud as the other tone, and neither lies further under the whole than this, in dB. What is softer than that is covered, and an overtone rubs less than a note. */
const BEATS = 1
const UNDER = 20

/** An overtone beside a held tone. `one` is the low tone that it is of. */
export interface OvertoneRub extends Fault {
  readonly other: PlacedTone
  /** Which partial it is, and its note. */
  readonly partial: number
  readonly note: number
}

export function overtoneRubs(scene: Scene): OvertoneRub[] {
  const lows = scene.tones.filter((tone) => tone.note < LOW && !tone.isStruck)
  const places = new Map(scene.tones.map((tone, i) => [tone, i]))
  const placeOf = (tone: PlacedTone): number => places.get(tone) ?? 0
  return lows.flatMap((one) => {
    const others = scene
      .during(one.from, one.to)
      .filter(({ part, note }) => part !== one.part && note >= one.note + APART.over)
      .sort((a, b) => placeOf(a) - placeOf(b))
    return PARTIALS.flatMap((partial) => {
      const beside = one.heard.partialsBeside[partial - 1]
      if (Number.isNaN(beside)) return []
      const note = one.note + PARTIAL[partial - 1]
      return others.flatMap((other) => {
        const half = Math.abs(other.note - note)
        if (half < APART.from || half > APART.to) return []
        return rubsOf(scene, { one, other, partial, note, half }, beside)
      })
    })
  })
}

/** The places where the overtone, `beside` the level of its tone, is as loud as the other tone and both are heard. */
function rubsOf(
  scene: Scene,
  rub: Pick<OvertoneRub, 'one' | 'other' | 'partial' | 'note' | 'half'>,
  beside: number,
): OvertoneRub[] {
  const { one, other, note } = rub
  const since = Math.max(one.from, other.from)
  const until = Math.min(one.to, other.to)
  if (until <= since) return []
  const pitchClass = around(Math.round(note))
  const overOther = (frame: number): number => one.levelAt(frame) + beside - other.levelAt(frame)
  const ringing = [one, other].map((tone) => mayRing(scene, tone))
  const on = Uint8Array.from({ length: until - since }, (_, i) => {
    const frame = since + i
    const heard = scene.whole[frame] - UNDER
    const isLoud = one.levelAt(frame) + beside > heard && other.levelAt(frame) > heard
    const isChord = scene.isInChord(frame, pitchClass) && scene.isInChord(frame, other.pitchClass)
    const isThere = one.isThere(frame) && other.isThere(frame)
    const isPlayed = isThere && !ringing.some((only) => only(frame))
    return isLoud && !isChord && isPlayed && overOther(frame) > 0 ? 1 : 0
  })
  const beat = scene.beatFrom(since)
  return stretchesIn(on, 0.25 * beat).flatMap(([x, y, count]): OvertoneRub[] => {
    const beats = beatsIn(count, beat, BEATS)
    if (beats < BEATS) return []
    let over = 0
    let inChord = 0
    for (let i = x; i < y; i += 1) {
      if (!on[i]) continue
      over += overOther(since + i) / count
      const { has } = scene.chordAt(since + i)
      if (has.has(one.pitchClass) && has.has(other.pitchClass)) inChord += 1
    }
    const place = { from: since + x, to: since + y, beats }
    const told = { ...rub, ...place, kind: 'clash', over } as const
    if (inChord > 0.5 * count || walks(scene, one)) return [{ ...told, meant: 'overtone' }]
    return [{ ...told, because: 'overtone of a low tone' }]
  })
}
