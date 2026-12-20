// The notes that could be heard in the place of a wrong one: they are of the
// chord or of the scale, near to it, and rub with nothing that sounds there.
// Whether two tones would rub is asked of the rules that tell of those that do,
// so that a change is not told of itself.

import { areMud } from '../music/rubs'
import { type Place } from './harmony-groups'
import { judged } from './harmony-reasons'
import { areBeside, meetingsOf, TENSE } from './harmony-rubs'
import { type PlacedTone, type Scene } from './harmony-scene'
import { around } from './tones-figures'

/** How many of them are named. */
const NAMED = 2
/** The furthest a note is moved, in half steps, and how many more one of the scale counts for that the chord has not. */
const REACH = { furthest: 4, scale: 1.5 } as const
/** A drum is moved to where this share of its strokes fit. */
const MOST = 0.75

/** The notes that could be heard in the place of one, the nearest first. */
export function fitting(scene: Scene, place: Place): number[] {
  const { mine, beside, fault } = place
  const key = Math.round(mine.note)
  const isFree = freeWith(scene, place)
  // Both are of the chord, and one of them has room higher up. A line stays where it is.
  const isInLine = mine.isAlone && (mine.before ?? mine.after) !== undefined
  if (fault.because === 'low' && beside && (fault.half ?? 1) < 12 && !isInLine) {
    const higher = [12, 24, 36].map((up) => key + up).find(isFree)
    if (higher !== undefined) return [higher]
  }
  const ways = waysOf(scene, mine, isFree)
  // Where there is a key with both of its notes in the music, none is named that has one of them outside.
  const along = scene.soundedWith(mine)
  const whole = ways.flatMap(({ by, off }): Way[] => {
    const others = along.map((tone) => goesWith(scene, tone, Math.round(tone.note) + by))
    if (others.includes(undefined)) return []
    return [{ by, off: others.reduce<number>((sum, each = 0) => sum + each, off) }]
  })
  return (whole.length > 0 ? whole : ways)
    .sort((a, b) => a.off - b.off)
    .slice(0, NAMED)
    .map(({ by }) => key + by)
}

/**
 * By how many half steps the strokes of a drum are moved, which has one pitch
 * for all of them: to where the most of them fit, and of such heights the
 * nearest. Undefined where many of them would fit nowhere.
 */
export function fittingAll(scene: Scene, strokes: readonly PlacedTone[]): number | undefined {
  const heights = new Map<number, { count: number; off: number }>()
  for (const mine of strokes) {
    for (const { by, off } of waysOf(scene, mine, freeOf(scene, mine))) {
      const before = heights.get(by) ?? { count: 0, off: 0 }
      heights.set(by, { count: before.count + 1, off: before.off + off })
    }
  }
  const [best] = [...heights].sort(([, a], [, b]) => b.count - a.count || a.off - b.off)
  return best && best[1].count >= MOST * strokes.length ? best[0] : undefined
}

/** Whether a wrong tone would rub with nothing on another key, the one that it is wrong beside among what sounds there. */
export const isFreeAt = (scene: Scene, place: Place, key: number): boolean =>
  freeWith(scene, place)(key)

/**
 * Whether nothing that sounds beside a wrong tone would be told of if that lay on
 * another key. An instrument that sounds two notes with a key sounds both of them
 * there, and the other one is asked the same.
 */
function freeWith(scene: Scene, { mine, beside }: Place): (at: number) => boolean {
  const its = [mine, ...scene.soundedWith(mine)]
  const all = its.map((tone) => ({
    off: Math.round(tone.note) - Math.round(mine.note),
    isFree: freeOf(scene, tone, beside, its),
  }))
  return (at) => all.every(({ off, isFree }) => isFree(at + off))
}

/** The same for one tone. `along` are those that would go with it. */
function freeOf(
  scene: Scene,
  mine: PlacedTone,
  beside?: PlacedTone,
  along: readonly PlacedTone[] = [mine],
): (at: number) => boolean {
  // Another part that lies off its key as a whole is moved itself.
  const there = scene
    .during(mine.from, Math.max(mine.from + 1, mine.letGo))
    .filter((tone) => !along.includes(tone) && !tone.isStruck)
    .filter((tone) => tone.part === mine.part || !tone.isOffKey)
  return (at) =>
    there.every((tone) =>
      tone.part !== mine.part && tone !== beside
        ? !rubs(scene, mine.movedTo(at), tone)
        : !isTaken(scene, mine.movedTo(at), tone, tone === beside),
    )
}

/** Another key for a tone, and how far off that is. */
interface Way {
  readonly by: number
  readonly off: number
}

/** Every key near to a tone that is free, and of the chord or of the scale. */
function waysOf(scene: Scene, mine: PlacedTone, isFree: (at: number) => boolean): Way[] {
  const key = Math.round(mine.note)
  const all: Way[] = []
  for (let by = -REACH.furthest; by <= REACH.furthest; by += 1) {
    if (by === 0 || !isFree(key + by)) continue
    const off = goesWith(scene, mine, key + by)
    if (off !== undefined) all.push({ by, off: Math.abs(by) + off })
  }
  return all
}

/**
 * How well another key for a tone goes with the music for as long as that is held:
 * 0 for one of its chord, more for one of the scale alone, undefined for any other.
 */
function goesWith(scene: Scene, mine: PlacedTone, at: number): number | undefined {
  const [from, to] = [mine.from, Math.max(mine.from + 1, mine.letGo)]
  const share = (rule: (frame: number) => boolean): number => {
    let count = 0
    for (let frame = from; frame < to; frame += 1) if (rule(frame)) count += 1
    return count / (to - from)
  }
  const pitchClass = around(at)
  if (share((frame) => scene.isInChord(frame, pitchClass)) >= 0.6) return 0
  const inScale = share((frame) => scene.chordAt(frame).scale.has(pitchClass))
  // What lies a half step over a tone of the chord goes with no chord, whatever scale it is of.
  const isOver = share((frame) => scene.isInChord(frame, around(at - 1))) >= 0.6
  return inScale < 0.9 || isOver ? undefined : REACH.scale
}

/** Whether two tones of two parts would be told of. */
const rubs = (scene: Scene, one: PlacedTone, other: PlacedTone): boolean =>
  meetingsOf(scene, one, other, TENSE).some(
    (meeting) => meeting.kind === 'clash' && !judged(scene, meeting, TENSE).meant,
  )

/**
 * Whether a tone would be one that its own part has down for a part of a beat,
 * or lie a half step beside it where the chord has not both or they are too low
 * for that. With the tone that it is moved away from it may not do so for any
 * time. What only rings on once its key is up is in nobody's way.
 */
function isTaken(scene: Scene, moved: PlacedTone, tone: PlacedTone, isBeside: boolean): boolean {
  const since = Math.max(moved.from, tone.from)
  const until = Math.min(Math.max(moved.from + 1, moved.letGo), tone.letGo)
  if (until - since < TENSE * scene.beatFrom(moved.from) && !isBeside) return false
  if (Math.round(tone.note) === moved.note) return tone.part === moved.part
  if (!areBeside(around(moved.note - tone.note))) return false
  if (areMud(moved.note, tone.note)) return true
  const halfway = Math.trunc((since + until) / 2)
  return !(scene.isInChord(halfway, moved.pitchClass) && scene.isInChord(halfway, tone.pitchClass))
}
