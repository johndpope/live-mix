// How each part is heard in the finished piece, in tenths of a second. The
// parts were heard once, where they were rendered, and once in each space that
// they are sent to. What was done to them since is a gain that changes over
// time, so how loud each is in the file, and where it lies from low to high,
// follows without rendering it again. Effects do more than that. What those of
// a group make of each band is known from where the group was tried in them, and
// what those over the whole give back of it, and when, from where they were
// tried by themselves.

import { ParamLane } from '../../core/automation/ParamLane'
import { BANDS } from '../piece/bands'
import { MIX } from '../piece/format'
import { duckingOf, strokesFor, valueAt, valueOver } from '../piece/lanes'
import { levelInGroup } from '../piece/levels'
import { type SoundingPart } from '../piece/mix'
import { type RenderedPiece } from '../piece/render'
import { gainOf, HOP_SEC, loudnessOf, pannedPower } from '../piece/series'
import { type Rings, sharesAt } from '../piece/whole'
import { BAND_WEIGHTS, weighed } from './ear'
import { isHeard, roundedOr } from './say'

/** How often in a tenth of a second the gain of a part is looked at: it can step back and be back in three of them. */
export const LOOKS = 4
/** What is softer than one step of a file of 16 bits is as good as nothing, as power. */
const NEXT_TO_NOTHING = 2 ** -30
/**
 * How much louder than the whole its parts can be together, in dB. Where two of
 * them meet out of step, less is heard than the two have.
 */
const OVER_WHOLE = 1

/** One part in the finished file. */
export interface PartRows {
  readonly part: SoundingPart
  /** Its power in each tenth of a second, as the ear weighs it. */
  readonly power: Float64Array
  /** The same as it was made, before anything set how loud it is. */
  readonly made: Float64Array
  /** The same in each band, not weighed, in rows of `BANDS`. */
  readonly bands: Float32Array
  /**
   * What its spaces add to that, and what the effects over the whole give back
   * of it later, in the same rows: with what they come to where they meet it.
   */
  readonly wet: Float32Array
  /**
   * All that the effects over the whole give back of what it has in each band,
   * at once and later, where it plays that. Absent where there are none, since
   * that is `bands` then.
   */
  readonly inAll?: Float32Array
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
  /** The same of the mix, which every part goes through, for as long as this one sounds in that. 1 where nothing moves it, and 0 where no row is. */
  readonly mixAt: (row: number) => number
  /**
   * What all that is behind it makes of most of what it plays in a tenth of a
   * second, as a factor on power: its level, its group and the mix. What an
   * equaliser lifts in one narrow place is in its loudness and not in this.
   */
  readonly gainAt: (row: number) => number
}

/** What there is of a part behind some effects: what was given back at once, and what came later. */
type Laid = Required<Pick<PartRows, 'power' | 'bands' | 'wet' | 'inAll'>>

/**
 * Every part of a finished piece as it is in the file, which is `file` in rows
 * of `BANDS`. That is over where all of it stays far under its loudest. A part
 * that nobody hears before that is followed for as long as it plays: what takes
 * it away is told from there.
 */
export function rowsOf(rendered: RenderedPiece, file: Float32Array): PartRows[] {
  const rows = rowsIn(rendered, file, () => false)
  const whole = roundedOr(rendered.loudness)
  const isLost = rows.map(({ power }) => !isHeard(roundedOr(loudnessOf(power)), whole))
  return isLost.includes(true) && rendered.prepared.lap === undefined
    ? rowsIn(rendered, file, (n) => isLost[n])
    : rows
}

/** The same, each part for as long as the file lasts, or past its end where it is followed. */
function rowsIn(
  rendered: RenderedPiece,
  file: Float32Array,
  isFollowed: (part: number) => boolean,
): PartRows[] {
  const { prepared, parts, rings, audio, up: intoEffects, gainDb } = rendered
  const { sampleRate, lap, courses, timeline, spaces } = prepared
  const hops = Math.ceil(audio.channels[0].length / sampleRate / HOP_SEC)
  const lapSec = lap === undefined ? undefined : lap / sampleRate
  const ofMix = valueOver(courses, { kind: 'level', of: MIX }, 1, lapSec)
  /** A level that moves, as a factor on power in each tenth of a second. */
  const inRows = (at: (sec: number) => number): Float64Array =>
    Float64Array.from({ length: hops }, (_, row) => at((row + 0.5) * HOP_SEC) ** 2)
  const whole = inRows(ofMix)
  const ofSpaces = spaces.map(({ name, level }) => ({
    name,
    up: inRows(valueOver(courses, { kind: 'level', of: name }, gainOf(level), lapSec)),
  }))
  /** What its spaces give back of a part that has this in its bands, which the level of the mix is in already. */
  const givenBack = (
    { back }: SoundingPart,
    bands: Float32Array,
    byMix: Float64Array,
  ): Float32Array => {
    const wet = new Float32Array(bands.length)
    for (const { name, up } of ofSpaces) {
      back.get(name)?.forEach((share, late) => {
        for (let row = 0; share > 0 && row < hops; row += 1) {
          const to = lap === undefined ? row + late : (row + late) % hops
          if (to >= hops) break
          // It is as loud as the space and the whole are when it comes back.
          const gain = (share * up[to] * whole[to]) / byMix[row]
          for (let band = 0; band < BANDS; band += 1) {
            wet[to * BANDS + band] += bands[row * BANDS + band] * gain
          }
        }
      })
    }
    return wet
  }
  const turnedUp = intoEffects * gainOf(gainDb)
  const rows = parts.map((part, index): PartRows => {
    const { name, level, pan, duck } = part.part
    const group = part.within?.group
    const own = valueOver(courses, { kind: 'level', of: name }, gainOf(level), lapSec)
    const ofGroup = group
      ? valueOver(courses, { kind: 'level', of: group.name }, gainOf(group.level), lapSec)
      : () => 1
    const panned = valueOver(courses, { kind: 'pan', of: name }, pan, lapSec)
    const length = isFollowed(index) ? Math.max(hops, endOf(part, sampleRate)) : hops
    const steps = duck
      ? duckingOf(duck.down, strokesFor(duck, parts, timeline), 0, length * HOP_SEC, lapSec)
      : []
    const ducked = new ParamLane({ breakpoints: steps })
    const power = new Float64Array(length)
    const bands = new Float32Array(length * BANDS)
    // How far into a tenth of a second it comes in: what moves before that in it moves nothing of the part.
    const into = new Float64Array(length)
    for (const { at, made } of part.sounds) {
      const start = Math.round(at / sampleRate / HOP_SEC)
      for (let n = 0; n < made.power.length; n += 1) {
        const row = lap === undefined ? start + n : (start + n) % hops
        if (row >= length) break
        if (n === 0) into[row] = at / sampleRate / HOP_SEC - start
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
    const gains = new Float64Array(length)
    // What its moves and its stepping back each leave of what it has by itself.
    const [afterMoves, afterDucking] = [new Float64Array(length), new Float64Array(length)]
    const byMix = new Float64Array(length)
    for (let row = 0; row < length; row += 1) {
      for (let look = 0; look < LOOKS; look += 1) {
        const sec = (row + Math.max(into[row], (look + 0.5) / LOOKS)) * HOP_SEC
        // With nothing in it a lane is at 0, and a part that never steps back is at 1.
        const back = steps.length > 0 ? ducked.valueAt(sec) : 1
        const set = own(sec) * ofGroup(sec)
        const inMix = ofMix(sec)
        gains[row] += (set * inMix * turnedUp * back * part.gain) ** 2 / LOOKS
        byMix[row] += inMix ** 2 / LOOKS
        afterMoves[row] += (made[row] * set ** 2) / LOOKS
        afterDucking[row] += (made[row] * back ** 2) / LOOKS
      }
      power[row] *= gains[row]
      for (let band = 0; band < BANDS; band += 1) bands[row * BANDS + band] *= gains[row]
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
      wet: givenBack(part, bands, byMix),
      ...{ moved: movedIn(0, length), ducked: duckedIn(0, length) },
      takenIn: (from, to) => -movedIn(from, to) - duckedIn(from, to),
      behindGroup: leftOf(power, heard.power, 0, length),
      levelAt: (row) => own((row + 0.5) * HOP_SEC),
      groupAt: (row) => ofGroup((row + 0.5) * HOP_SEC),
      mixAt: (row) => Math.sqrt(byMix[row] ?? 0),
      gainAt: (row) => gains[row] * ofMost(bands, heard.bands, row),
    }
  })
  const most = heldBack(rendered) + OVER_WHOLE
  return meeting(rings ? behindWhole(rows, rings, file, most, lap !== undefined) : rows, file)
}

/** How much louder the whole was before its limiter, in dB. */
const heldBack = ({ prepared, loudness, heldDb, overLoudness }: RenderedPiece): number =>
  heldDb > 0 ? prepared.piece.mix.peak + heldDb - (overLoudness ?? 0) - loudness : 0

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

/** What effects make of most of a sound in a row: of half of it they make no more, and of the other half no less. */
function ofMost(before: Float32Array, after: Float32Array, row: number): number {
  const half = weighed(before, row) / 2
  const its = BAND_WEIGHTS.flatMap((weight, band) => {
    const was = before[row * BANDS + band]
    return was > 0 ? [{ power: weight * was, by: after[row * BANDS + band] / was }] : []
  }).sort((one, other) => one.by - other.by)
  let under = 0
  for (const { power, by } of its) {
    under += power
    if (under >= half) return by
  }
  // Nothing is there that they could make anything of.
  return 1
}

/**
 * The parts behind the effects over the whole. Some of those let less of a loud
 * sound through than of a soft one, and some more of the sides than of the
 * middle. What they make of a part in the midst of the others lies between the
 * least and the most that they make of a sound by itself, and where between
 * shows in the file: they are taken to do the same to all that sounds in a band
 * at a moment. What the file has over the most of it is of none of the parts.
 * Some effects hold what goes into them at a level of their own, and make far
 * more of a short noise than of a mix. So the parts together are said to be no
 * more than `over` dB louder than the file.
 */
function behindWhole(
  rows: readonly PartRows[],
  rings: readonly Rings[],
  file: Float32Array,
  over: number,
  round: boolean,
): PartRows[] {
  const [least, most] = (['least', 'most'] as const).map((which) =>
    laidBehind(rows, (row) => sharesAt(rings, which, (row + 0.5) * HOP_SEC), round),
  )
  const together = (parts: readonly Laid[]): Float32Array =>
    file.map((_, at) => parts.reduce((sum, { bands, wet }) => sum + bands[at] + wet[at], 0))
  // A stroke on the edge between two rows can lie in the one here and in the other there.
  const [low, high, has] = [together(least), together(most), file].map((of) =>
    of.map((power, at) => (of[at - BANDS] ?? 0) + power + (of[at + BANDS] ?? 0)),
  )
  const up = has.map((power, at) =>
    high[at] > low[at] ? Math.max(0, Math.min(1, (power - low[at]) / (high[at] - low[at]))) : 1,
  )
  const laid = rows.map((_, n) => between(least[n], most[n], up))
  // How loud a sound is said to be leaves out where next to nothing is, and behind a hiss that is
  // nowhere. So all that they have is laid beside all that the file has.
  const [all, atMost] = [strengthOf(together(laid)), strengthOf(file) * gainOf(over) ** 2]
  const down = all > atMost ? atMost / all : 1
  return rows.map((each, n) => ({
    ...each,
    ...laid[n],
    power: laid[n].power.map((power) => power * down),
    gainAt: (row) => each.gainAt(row) * ofMost(each.bands, laid[n].bands, row) * down,
  }))
}

/** How strong it is over all of its rows, as the ear weighs it. */
function strengthOf(bands: Float32Array): number {
  let sum = 0
  for (let row = 0; row * BANDS < bands.length; row += 1) sum += weighed(bands, row)
  return sum
}

/**
 * What comes of each part behind effects that give back such a share of what
 * goes into them in a row. What they give back at once is where it was, and
 * what they give back later is where that is. In a piece that goes `round` it
 * comes round with it.
 */
function laidBehind(
  rows: readonly PartRows[],
  sharesIn: (row: number) => Float32Array,
  round: boolean,
): Laid[] {
  const laid = rows.map(({ power, bands, wet }) => ({
    power: new Float64Array(power.length),
    bands: new Float32Array(bands.length),
    wet: new Float32Array(wet.length),
    inAll: new Float32Array(bands.length),
  }))
  const longest = Math.max(0, ...rows.map(({ power }) => power.length))
  for (let row = 0; row < longest; row += 1) {
    const shares = sharesIn(row)
    for (const [n, { power, bands, wet }] of rows.entries()) {
      const before = weighed(bands, row)
      if (!(before > 0) && !(weighed(wet, row) > 0)) continue
      for (let late = 0; late * BANDS < shares.length; late += 1) {
        const to = round ? (row + late) % power.length : row + late
        if (to >= power.length) break
        const lies = late === 0 ? laid[n].bands : laid[n].wet
        let left = 0
        for (let band = 0; band < BANDS; band += 1) {
          const share = shares[late * BANDS + band]
          const own = bands[row * BANDS + band] * share
          left += own * BAND_WEIGHTS[band]
          lies[to * BANDS + band] += own
          laid[n].inAll[row * BANDS + band] += own
          laid[n].wet[to * BANDS + band] += wet[row * BANDS + band] * share
        }
        if (before > 0) laid[n].power[to] += (power[row] * left) / before
      }
    }
  }
  return laid
}

/** What lies so far up from the least to the most that comes of a part, in each band and row. */
function between(least: Laid, most: Laid, up: Float32Array): Laid {
  // A part that is followed past the end of the file is taken for the most there.
  const at = (from: Float32Array, to: Float32Array): Float32Array =>
    to.map((top, n) => from[n] + (top - from[n]) * (up[n] ?? 1))
  const [bands, wet, inAll] = (['bands', 'wet', 'inAll'] as const).map((of) =>
    at(least[of], most[of]),
  )
  const all = most.bands.map((dry, n) => dry + most.wet[n])
  const { power } = behind({ power: most.power, bands: all }, (row, band) => {
    const n = row * BANDS + band
    return all[n] > 0 ? (bands[n] + wet[n]) / all[n] : 0
  })
  return { power, bands, wet, inAll }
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
    // A part that is followed past the end of the file meets nothing there.
    wet: each.wet.map((back, at) => back + most[n][at] * (inStep[at] ?? 0)),
  }))
}

/** When the last that was made for a part is over, in tenths of a second. */
const endOf = ({ sounds }: SoundingPart, sampleRate: number): number =>
  Math.max(
    0,
    ...sounds.map(({ at, made }) => Math.round(at / sampleRate / HOP_SEC) + made.power.length),
  )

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
