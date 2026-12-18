// How each part is heard in the finished piece, in tenths of a second. The
// parts were heard once, where they were rendered, and once in each space that
// they are sent to. What was done to them since is a gain that changes over
// time, so how loud each is in the file, and where it lies from low to high,
// follows without rendering it again. The effects of a group do more than
// that, and what they make of each band is known from where the group was tried
// in them. What effects over the whole make of the parts is read off the file.

import { ParamLane } from '../../core/automation/ParamLane'
import { BANDS } from '../piece/bands'
import { MIX } from '../piece/format'
import { duckingOf, strokesFor, valueAt, valueOver } from '../piece/lanes'
import { levelInGroup } from '../piece/levels'
import { type SoundingPart } from '../piece/mix'
import { type RenderedPiece } from '../piece/render'
import { gainOf, HOP_SEC, pannedPower } from '../piece/series'
import { weighed } from './ear'

/** How often in a tenth of a second the gain of a part is looked at: it can step back and be back in three of them. */
export const LOOKS = 4
/** What is softer than one step of a file of 16 bits is as good as nothing, as power. */
const NEXT_TO_NOTHING = 2 ** -30

/** One part in the finished file. */
export interface PartRows {
  readonly part: SoundingPart
  /** Its power in each tenth of a second, as the ear weighs it. */
  readonly power: Float64Array
  /** The same as it was made, before anything set how loud it is. */
  readonly made: Float64Array
  /** The same in each band, not weighed, in rows of `BANDS`. */
  readonly bands: Float32Array
  /** What its spaces add to that, in the same rows: what they give back of it, and what the two come to where they meet. */
  readonly wet: Float32Array
  /** Whether what was made for it is more than next to nothing. However soft it is, the mix brings it to its place. */
  readonly sounds: boolean
  /** What its moves and those of its group make of its loudness over the whole piece, in dB, and what is left when it steps back for another. */
  readonly moved: number
  readonly ducked: number
  /** How much of it both of them take from one tenth of a second to another, in dB. */
  readonly takenIn: (from: number, to: number) => number
  /** What the effects of its group make of that, in dB. 0 for a part that goes through none. */
  readonly behindGroup: number
  /** What its own level is in a tenth of a second, as a factor: what the part says, or what a move does there. */
  readonly levelAt: (row: number) => number
  /** The same of its group. 1 for a part that is in none. */
  readonly groupAt: (row: number) => number
  /** The same of the mix, which every part goes through. 1 where nothing moves it. */
  readonly mixAt: (row: number) => number
}

/** Every part of a finished piece as it is in the file, which is `file` in rows of `BANDS`. */
export function rowsOf(
  { prepared, parts, audio, gainDb }: RenderedPiece,
  file: Float32Array,
): PartRows[] {
  const { sampleRate, lap, courses, timeline, spaces } = prepared
  const hops = Math.ceil(audio.channels[0].length / sampleRate / HOP_SEC)
  const lapSec = lap === undefined ? undefined : lap / sampleRate
  const seconds = hops * HOP_SEC
  const ofMix = valueOver(courses, { kind: 'level', of: MIX }, 1, lapSec)
  /** A level that moves, as a factor on power in each tenth of a second. */
  const inRows = (at: (sec: number) => number): Float64Array =>
    Float64Array.from({ length: hops }, (_, row) => at((row + 0.5) * HOP_SEC) ** 2)
  const whole = inRows(ofMix)
  const ofSpaces = spaces.map(({ name, level }) => ({
    name,
    up: inRows(valueOver(courses, { kind: 'level', of: name }, gainOf(level), lapSec)),
  }))
  /** What its spaces give back of a part that has this in its bands. */
  const givenBack = ({ back }: SoundingPart, bands: Float32Array): Float32Array => {
    const wet = new Float32Array(bands.length)
    for (const { name, up } of ofSpaces) {
      back.get(name)?.forEach((share, late) => {
        for (let row = 0; share > 0 && row < hops; row += 1) {
          const to = lap === undefined ? row + late : (row + late) % hops
          if (to >= hops) break
          // It is as loud as the space and the whole are when it comes back.
          const gain = (share * up[to] * whole[to]) / whole[row]
          for (let band = 0; band < BANDS; band += 1) {
            wet[to * BANDS + band] += bands[row * BANDS + band] * gain
          }
        }
      })
    }
    return wet
  }
  const turnedUp = gainOf(gainDb)
  const rows = parts.map((part): PartRows => {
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
    const sounds = Math.max(...power) > NEXT_TO_NOTHING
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
    const makes = part.within?.bands
    const heard = makes
      ? behind({ power, bands }, (row, band) => valueAt(makes[band], (row + 0.5) * HOP_SEC))
      : { power, bands }
    return {
      ...{ part, ...heard, made, sounds },
      // What it sends to its spaces goes there past the effects of its group.
      wet: givenBack(part, bands),
      ...{ moved: movedIn(0, hops), ducked: duckedIn(0, hops) },
      takenIn: (from, to) => -movedIn(from, to) - duckedIn(from, to),
      behindGroup: leftOf(power, heard.power, 0, hops),
      levelAt: (row) => own((row + 0.5) * HOP_SEC),
      groupAt: (row) => ofGroup((row + 0.5) * HOP_SEC),
      mixAt: (row) => ofMix((row + 0.5) * HOP_SEC),
    }
  })
  return meeting(prepared.piece.mix.effects.length > 0 ? behindEffects(rows, file) : rows, file)
}

/** What is left of a sound behind effects that make so much of each band in each row, as a factor on its power. */
function behind(
  { power, bands }: Pick<PartRows, 'power' | 'bands'>,
  made: (row: number, band: number) => number,
): Pick<PartRows, 'power' | 'bands'> {
  const left = bands.map((each, at) => each * made(Math.floor(at / BANDS), at % BANDS))
  return {
    bands: left,
    power: power.map((was, row) => {
      const before = weighed(bands, row)
      return before > 0 ? (was * weighed(left, row)) / before : 0
    }),
  }
}

/**
 * The parts behind effects over the whole. What those make of a sound is not
 * known here, but what they were given is, and what came of it is in the file.
 * Whatever they do to a band at a moment, they do to every part in it.
 */
function behindEffects(rows: readonly PartRows[], file: Float32Array): PartRows[] {
  const made = madeOf(file, rows)
  return rows.map((each) => ({
    ...each,
    ...behind(each, (row, band) => made[row * BANDS + band]),
    wet: each.wet.map((power, at) => power * made[at]),
  }))
}

/**
 * What the file has in each band and row for what the parts come to there, as
 * a factor on their power. The rows before and after count with each: a stroke
 * on the edge between two can lie in the one here and in the other there.
 */
function madeOf(file: Float32Array, parts: readonly PartRows[]): Float32Array {
  const around = (bands: Float32Array, at: number): number =>
    (bands[at - BANDS] ?? 0) + bands[at] + (bands[at + BANDS] ?? 0)
  return file.map((_, at) => {
    const all = parts.reduce((sum, { bands, wet }) => sum + around(bands, at) + around(wet, at), 0)
    return all > 0 ? around(file, at) / all : 0
  })
}

/**
 * The parts where each meets what its spaces give back of it. In step the two
 * come to more than they are by themselves, and out of step to less. Which it
 * is shows in the file alone, as what that has over all of them, or lacks. A
 * plain tone can come to twice the root of the product of the two, and a sound
 * of many tones to far less. So no more than half of it is put down to that.
 */
function meeting(rows: readonly PartRows[], file: Float32Array): PartRows[] {
  const most = rows.map(({ bands, wet }) => wet.map((back, at) => Math.sqrt(back * bands[at])))
  const inStep = file.map((power, at) => {
    const all = rows.reduce((sum, { bands, wet }) => sum + bands[at] + wet[at], 0)
    const could = most.reduce((sum, each) => sum + each[at], 0)
    return could > 0 ? Math.max(-1, Math.min(1, (power - all) / could)) : 0
  })
  return rows.map((each, n) => ({
    ...each,
    wet: each.wet.map((back, at) => back + most[n][at] * inStep[at]),
  }))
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
