// How each part is heard in the finished piece, in tenths of a second. The
// parts were heard once, where they were rendered. What was done to them
// since is a gain that changes over time, so how loud each is in the file,
// and where it lies from low to high, follows without rendering it again.

import { ParamLane } from '../../core/automation/ParamLane'
import { BANDS } from '../piece/bands'
import { MIX } from '../piece/format'
import { duckingOf, strokesFor, valueOver } from '../piece/lanes'
import { levelInGroup } from '../piece/levels'
import { type SoundingPart } from '../piece/mix'
import { type RenderedPiece } from '../piece/render'
import { gainOf, HOP_SEC, loudnessOf, pannedPower } from '../piece/series'

/** How often in a tenth of a second the gain of a part is looked at: it can step back and be back in three of them. */
const LOOKS = 4

/** One part in the finished file. */
export interface PartRows {
  readonly part: SoundingPart
  /** Its power in each tenth of a second, as the ear weighs it. */
  readonly power: Float64Array
  /** The same as it was made, before anything set how loud it is. */
  readonly made: Float64Array
  /** The same in each band, not weighed, in rows of `BANDS`. */
  readonly bands: Float32Array
  /** Whether what was made for it can be heard at all. If not, the mix could not bring it to its place either. */
  readonly sounds: boolean
  /** What its moves and those of its group make of its loudness over the whole piece, in dB, and what is left when it steps back for another. */
  readonly moved: number
  readonly ducked: number
  /** How much of it both of them take from one tenth of a second to another, in dB. */
  readonly takenIn: (from: number, to: number) => number
  /** What its own level is in a tenth of a second, as a factor: what the part says, or what a move does there. */
  readonly levelAt: (row: number) => number
  /** The same of its group. 1 for a part that is in none. */
  readonly groupAt: (row: number) => number
  /** The same of the mix, which every part goes through. 1 where nothing moves it. */
  readonly mixAt: (row: number) => number
}

/** Every part of a finished piece as it is in the file. */
export function rowsOf({ prepared, parts, audio, gainDb }: RenderedPiece): PartRows[] {
  const { sampleRate, lap, courses, timeline } = prepared
  const hops = Math.ceil(audio.channels[0].length / sampleRate / HOP_SEC)
  const lapSec = lap === undefined ? undefined : lap / sampleRate
  const seconds = hops * HOP_SEC
  const ofMix = valueOver(courses, { kind: 'level', of: MIX }, 1, lapSec)
  const turnedUp = gainOf(gainDb)
  return parts.map((part) => {
    const { name, level, pan, duck } = part.part
    const group = part.within?.group
    const own = valueOver(courses, { kind: 'level', of: name }, gainOf(level), lapSec)
    const ofGroup = group
      ? valueOver(courses, { kind: 'level', of: group.name }, gainOf(group.level), lapSec)
      : () => 1
    const panned = valueOver(courses, { kind: 'pan', of: name }, pan, lapSec)
    const by = parts.find((other) => other.part.name === duck?.by)?.notes ?? []
    const steps = duck
      ? duckingOf(duck.down, strokesFor(duck, by, timeline), 0, seconds, lapSec)
      : []
    const ducked = new ParamLane({ breakpoints: steps })
    const power = new Float64Array(hops)
    const bands = new Float32Array(hops * BANDS)
    for (const { at, made } of part.sounds) {
      const start = Math.round(at / sampleRate / HOP_SEC)
      for (let n = 0; n < made.power.length; n += 1) {
        const row = lap === undefined ? start + n : (start + n) % hops
        if (row >= hops) break
        const there = pannedPower(made.power[n], made.common[n], panned((row + 0.5) * HOP_SEC))
        const share = made.power[n] > 0 ? there / made.power[n] : 0
        power[row] += there
        for (let band = 0; band < BANDS; band += 1) {
          bands[row * BANDS + band] += made.bands[n * BANDS + band] * share
        }
      }
    }
    const sounds = Number.isFinite(loudnessOf(power))
    const made = power.slice()
    // What its moves and its stepping back each leave of what it has by itself.
    const [afterMoves, afterDucking] = [new Float64Array(hops), new Float64Array(hops)]
    for (let row = 0; row < hops; row += 1) {
      let gain = 0
      for (let look = 0; look < LOOKS; look += 1) {
        const sec = (row + (look + 0.5) / LOOKS) * HOP_SEC
        // With nothing in it a lane is at 0, and a part that never steps back is at 1.
        const back = steps.length > 0 ? ducked.valueAt(sec) : 1
        const set = own(sec) * ofGroup(sec)
        gain += (set * ofMix(sec) * turnedUp * back * part.gain) ** 2 / LOOKS
        afterMoves[row] += (made[row] * set ** 2) / LOOKS
        afterDucking[row] += (made[row] * back ** 2) / LOOKS
      }
      power[row] *= gain
      for (let band = 0; band < BANDS; band += 1) bands[row * BANDS + band] *= gain
    }
    const still = levelInGroup(part.part, prepared.groups)
    const movedIn = (from: number, to: number): number =>
      leftOf(made, afterMoves, from, to) - (sumOf(made, from, to) > 0 ? still : 0)
    const duckedIn = (from: number, to: number): number => leftOf(made, afterDucking, from, to)
    return {
      ...{ part, power, made, bands, sounds },
      ...{ moved: movedIn(0, hops), ducked: duckedIn(0, hops) },
      takenIn: (from, to) => -movedIn(from, to) - duckedIn(from, to),
      levelAt: (row) => own((row + 0.5) * HOP_SEC),
      groupAt: (row) => ofGroup((row + 0.5) * HOP_SEC),
      mixAt: (row) => ofMix((row + 0.5) * HOP_SEC),
    }
  })
}

const sumOf = (row: Float64Array, from: number, to: number): number => {
  let sum = 0
  for (let at = from; at < to; at += 1) sum += row[at]
  return sum
}

/** What is left of a power over some tenths of a second, in dB. 0 where there was nothing. */
function leftOf(all: Float64Array, after: Float64Array, from: number, to: number): number {
  const before = sumOf(all, from, to)
  return before > 0 ? 10 * Math.log10(sumOf(after, from, to) / before) : 0
}
