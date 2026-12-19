// Two notes of one hand that rub. Most of what lies a half step apart inside
// one part is a chord, and its player's affair. The rest is told whatever the
// chords of the piece say, for they do not say which note lies over which: a
// half step, or one and an octave, that is low, held or ringing, and as loud on
// both sides. Only what is written is looked at. In a recording somebody played
// it.

import { areClose, DEEP, VOICED } from '../music/rubs'
import { MUD } from './harmony-reasons'
import { type Fault, HEARD, type Meant, UNDER, weighed } from './harmony-rubs'
import { type PlacedTone, type Scene, stretchesIn, TOGETHER } from './harmony-scene'
import { isFlatNinth, isVoiced } from './harmony-sevenths'
import { TONE_FRAME } from './tones'

/** Two notes of one part that sound together, a half step apart, a major seventh, or a half step and an octave. */
interface Pair extends Fault {
  /** It is struck with `one` or after it. */
  readonly other: PlacedTone
  readonly half: number
}

/**
 * For so long, in seconds, a note that goes on to one a step beside it only
 * passes, and one that was struck before the other is only held over into it.
 * One that rings on after its key does so for a beat: a line on an instrument
 * that rings has that in every step.
 */
const PASSES = 0.5
/** One that goes over into the next chord dies away under it for so long at the most, in seconds, however short the beat is. */
const GOES_OVER = 1

/** Every two notes of one part that rub, and those that are only close. */
export function rubsInHands(scene: Scene): Fault[] {
  const hands = new Map<string, PlacedTone[]>()
  for (const tone of scene.tones) {
    const { heard, part, isStruck } = tone
    if (heard.key === undefined || heard.isAdded || isStruck) continue
    hands.set(part, [...(hands.get(part) ?? []), tone])
  }
  return [...hands.values()].flatMap((hand) =>
    pairsIn(scene, hand)
      // What only rings on is held to what the chord before is.
      .filter((pair) => !rungIn(pair) || (pair.under ?? 0) <= HEARD['chord before'])
      .flatMap((pair) => judged(scene, pair, hand)),
  )
}

/** Where two notes sound, as loud as each other, with one of them under D4. */
function pairsIn(scene: Scene, hand: readonly PlacedTone[]): Pair[] {
  const sorted = [...hand].sort((a, b) => a.from - b.from)
  return sorted.flatMap((one, i) => {
    const pairs: Pair[] = []
    for (let next = i + 1; next < sorted.length; next += 1) {
      const other = sorted[next]
      if (other.from >= one.to) break
      const half = Math.abs(one.note - other.note)
      if (!areClose(half)) continue
      if (Math.min(one.note, other.note) >= MUD.under) continue
      const on = Uint8Array.from({ length: Math.min(one.to, other.to) - other.from }, (_, x) =>
        areBoth(scene, one, other, other.from + x) ? 1 : 0,
      )
      for (const [from, to, count] of stretchesIn(on, GAP)) {
        if (count * TONE_FRAME <= MUD.sec) continue
        const [since, until] = [other.from + from, other.from + to]
        const pair = {
          ...{ kind: 'clash' as const, one, other, half, from: since, to: until },
          beats: count / scene.beatFrom(since),
        }
        pairs.push(weighed(scene, pair, (frame) => on[frame - other.from] === 1))
      }
    }
    return pairs
  })
}
/** Frames in which one of two notes may be covered while both sound. */
const GAP = 4

function areBoth(scene: Scene, one: PlacedTone, other: PlacedTone, frame: number): boolean {
  const [a, b] = [one.levelAt(frame), other.levelAt(frame)]
  const isHeard = Math.min(a, b) > scene.whole[frame] - UNDER && Math.abs(a - b) <= MUD.apart
  return isHeard && one.isThere(frame) && other.isThere(frame)
}

/** A quarter, a half and three quarters of the way through: what sounds there is the chord that two notes are in. */
const looksAt = ({ from, to }: Pair): readonly number[] =>
  [1, 2, 3].map((quarter) => from + Math.trunc((quarter * (to - from)) / 4))

/** A pair with why it is meant. A major seventh inside a chord is nothing to be told of. */
function judged(scene: Scene, pair: Pair, hand: readonly PlacedTone[]): Fault[] {
  const { one, other, half } = pair
  const looks = looksAt(pair)
  const { has, colours, scale, isWritten } = scene.chordAt(looks[1])
  const both = [one.pitchClass, other.pitchClass]
  const isInChord = both.every((note) => has.has(note))
  const isSeventh = half > 2 && half < 12
  if (!isSeventh || Math.max(one.note, other.note) < DEEP) {
    // A chord that is only read has four tones at the most, and a hand may have more.
    const besides = isWritten ? colours : scale
    // A note of the chord before that rings on is no colour of this one.
    const struckIn = Math.trunc((one.from + one.letGo) / 2)
    const isLeft =
      rungIn(pair) !== undefined &&
      !has.has(one.pitchClass) &&
      scene.isInChord(struckIn, one.pitchClass)
    const fitsChord = !isLeft && both.every((note) => has.has(note) || besides.has(note))
    const meant = isSeventh ? undefined : reasonOf(scene, pair, fitsChord, hand)
    return [{ ...pair, ...(meant ? { meant } : isInChord && { because: 'low' }) }]
  }
  const isChord = looks.some((frame) => isVoiced(scene, one, other, frame))
  return isChord ? [] : [{ ...pair, meant: 'major seventh' }]
}

function reasonOf(
  scene: Scene,
  pair: Pair,
  fitsChord: boolean,
  hand: readonly PlacedTone[],
): Meant | undefined {
  const { one, other, half, from, to } = pair
  const looks = looksAt(pair)
  if (half > 12 && looks.some((frame) => isFlatNinth(scene, one, other, frame))) return 'chord'
  if (half < 2 && fitsChord && Math.min(one.note, other.note) >= VOICED.from) {
    const chord = hand.filter((tone) => looks.some((frame) => tone.isThere(frame)))
    if (new Set(chord.map(({ pitchClass }) => pitchClass)).size >= VOICED.notes) return 'chord'
  }
  const beat = scene.beatFrom(from) * TONE_FRAME
  const rung = rungIn(pair)
  const most = rung === undefined ? PASSES : Math.max(rung.isCarried ? GOES_OVER : PASSES, beat)
  if ((to - from) * TONE_FRAME > most) return undefined
  if ([one, other].some((tone) => passes(tone, hand))) return 'passing'
  const isOver = other.from > one.from + TOGETHER && one.to <= other.to
  return isOver ? 'rings on' : undefined
}

/** The one of two notes that only rings on, its key let go, for the greater part of the time they rub. */
export const rungIn = ({ one, from, to }: Fault): PlacedTone | undefined =>
  one.letGo <= (from + to) / 2 ? one : undefined

/** Whether a note goes on to one a step beside it. */
const passes = (tone: PlacedTone, hand: readonly PlacedTone[]): boolean =>
  hand.some((next) => {
    const later = (next.from - tone.from) * TONE_FRAME
    const step = Math.abs(next.note - tone.note)
    return later > 0.1 && later <= PASSES && step > 0.6 && step < 2.6
  })
