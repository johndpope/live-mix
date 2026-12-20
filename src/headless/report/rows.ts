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
import { type Rings, ringsAt } from '../piece/whole'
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
/**
 * How much of a file the trial of the effects over the whole can leave untold,
 * as a share of how strong it is. With three quarters of it told the parts are
 * told within some 1.3 dB of what they are.
 */
const UNTOLD = 0.25
/** How much more of one part than of all of them together can come back of what is untold. */
const OF_ANY = 1.5
/** What goes into the effects counts for this much beside what was told of it. */
const SENT = 2 ** -10

/** One part in the finished file. */
export interface PartRows {
  readonly part: SoundingPart
  /** Its power in each tenth of a second, as the ear weighs it. */
  readonly power: Float64Array
  /** The same as its spaces get it, which is past the effects of its group: what those take away is still sent there. */
  readonly sent: Float64Array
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
  /**
   * How much of it both of them take from one tenth of a second to another, in
   * dB. Where they do so in turns that is far more than what each of them takes.
   */
  readonly takenIn: (from: number, to: number) => number
  /** Its power and its bands as they go into the effects of its group. They are as above where there are none. */
  readonly bare: Pick<PartRows, 'power' | 'bands'>
  /** What its power would be in the file without the effects of its group, without those of the mix, or without both. */
  readonly powerWithout: (effects: 'group' | 'mix' | 'both') => Float64Array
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

/** What a part has in each tenth of a second, and what comes back of it there. */
type Sounding = Pick<PartRows, 'power' | 'bands' | 'wet'>
/** What there is of a part behind some effects: what was given back at once, and what came later. */
type Laid = Required<Sounding & Pick<PartRows, 'inAll'>>
/** A part before it is known what it would be without some effects. */
type Placed = Omit<PartRows, 'powerWithout'>

/**
 * Every part of a finished piece as it is in the file, which is `file` in rows
 * of `BANDS`. That is over where all of it stays far under its loudest. A part
 * that nobody hears before that is followed for as long as it plays: what takes
 * it away is told from there.
 */
export function rowsOf(rendered: RenderedPiece, file: Float32Array): PartRows[] {
  const rows = rowsIn(rendered, file, () => false)
  const whole = roundedOr(rendered.loudness)
  const isLost = rows.map((its) => !isHeard(roundedOr(loudnessOf(withItsSpaces(its).power)), whole))
  return isLost.includes(true) && rendered.prepared.lap === undefined
    ? rowsIn(rendered, file, (n) => isLost[n])
    : rows
}

/**
 * A part with all that is heard of it as its power: also what its spaces give
 * back. That is worked out from its bands, as `Masking` does it, for what the
 * effects over the whole give back later is in its power and in `wet` as well.
 * What lies in no band is in its power alone, so it is never less than that.
 */
export function withItsSpaces(rows: PartRows): PartRows {
  const { part, power, bands, wet } = rows
  if (part.back.size === 0) return rows
  const inAll = (row: number): number => weighed(bands, row) + weighed(wet, row)
  return { ...rows, power: power.map((its, row) => Math.max(its, inAll(row))) }
}

/** The same, each part for as long as the file lasts, or past its end where it is followed. */
function rowsIn(
  rendered: RenderedPiece,
  file: Float32Array,
  isFollowed: (part: number) => boolean,
): PartRows[] {
  const { prepared, parts, rings, audio, up: intoEffects, gainDb } = rendered
  const { piece, sampleRate, lap, courses, timeline, spaces } = prepared
  if (!rings && piece.mix.effects.length > 0) {
    throw new Error('how well its parts are heard is not known of a piece made only for its sound')
  }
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
  const rows = parts.map((part, index): Placed => {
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
    // What its moves and its stepping back each leave of what it has by itself, and what they do together.
    const [afterMoves, afterDucking] = [new Float64Array(length), new Float64Array(length)]
    const afterBoth = new Float64Array(length)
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
        afterBoth[row] += (made[row] * (set * back) ** 2) / LOOKS
      }
      power[row] *= gains[row]
      for (let band = 0; band < BANDS; band += 1) bands[row * BANDS + band] *= gains[row]
    }
    const still = levelInGroup(part.part, prepared.groups)
    /** What is left of it beside what its level alone leaves. */
    const besideLevel = (after: Float64Array, from: number, to: number): number =>
      leftOf(made, after, from, to) - (sumOf(made, from, to) > 0 ? still : 0)
    const makes = part.within?.bands
    const heard = makes
      ? behind({ power, bands }, (row, band) => valueAt(makes[band], (row + 0.5) * HOP_SEC))
      : { power, bands }
    return {
      ...{ part, ...heard, sent: power, made, sounds },
      // What it sends to its spaces goes there past the effects of its group.
      wet: givenBack(part, bands, byMix),
      ...{ moved: besideLevel(afterMoves, 0, length), ducked: leftOf(made, afterDucking) },
      takenIn: (from, to) => -besideLevel(afterBoth, from, to),
      bare: { power, bands },
      levelAt: (row) => own((row + 0.5) * HOP_SEC),
      groupAt: (row) => ofGroup((row + 0.5) * HOP_SEC),
      mixAt: (row) => Math.sqrt(byMix[row] ?? 0),
      gainAt: (row) => gains[row] * ofMost(bands, heard.bands, row),
    }
  })
  return meeting(
    rings ? behindWhole(rows, rings, rendered, file) : knowingWithout(rows, rows, file.length),
    file,
  )
}

/**
 * The parts as they are in the file, each of which knows what it would be
 * without some effects. All that is in its group is without those then, and
 * the piece comes to its loudness all the same: together they are as strong as
 * they are now. `behindMix` is what the effects of the mix make of parts that
 * go into them, as `into` does.
 */
function knowingWithout(
  told: readonly Placed[],
  into: readonly Placed[],
  length: number,
  {
    strength = strengthOf(together(told, length)),
    behindMix = (parts) => parts,
  }: {
    readonly strength?: number
    readonly behindMix?: (parts: readonly Sounding[]) => readonly Sounding[]
  } = {},
): PartRows[] {
  return told.map((each, n) => ({
    ...each,
    powerWithout: (effects) => {
      const isBare = ({ part }: Placed): boolean =>
        effects !== 'mix' && part.within?.group === each.part.within?.group
      const parts = into.map((its) => (isBare(its) ? { ...its, ...its.bare } : its))
      const without = effects === 'group' ? behindMix(parts) : parts
      const back = strength / strengthOf(together(without, length))
      return without[n].power.map((power) => power * back)
    },
  }))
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
 * at a moment. Some effects hold what goes into them at a level of their own,
 * and make far more of a short noise than of a mix. So the parts together are
 * said to be no more than so much louder than the file.
 */
function behindWhole(
  rows: readonly Placed[],
  rings: readonly Rings[],
  rendered: RenderedPiece,
  file: Float32Array,
): PartRows[] {
  const { lap } = rendered.prepared
  const layBehind = (parts: readonly Sounding[]): Laid[][] =>
    (['least', 'most'] as const).map((which) =>
      laidBehind(parts, (row) => ringsAt(rings, which, (row + 0.5) * HOP_SEC), lap !== undefined),
    )
  const [least, most] = layBehind(rows)
  const allOf = (parts: readonly Laid[]): Float32Array => together(parts, file.length)
  const [low, high, has] = [allOf(least), allOf(most), file].map(withBeside)
  const up = has.map((power, at) =>
    high[at] > low[at] ? Math.max(0, Math.min(1, (power - low[at]) / (high[at] - low[at]))) : 1,
  )
  const inMix = ([least, most]: readonly Laid[][]): Laid[] =>
    least.map((each, n) => between(each, most[n], up))
  const told = inMix([least, most])
  const laid = withUntold(rows, told, file, putOutBy(rings, rendered, file.length))
  // How loud a sound is said to be leaves out where next to nothing is, and behind a hiss that is
  // nowhere. So all that they have is laid beside all that the file has.
  const over = gainOf(heldBack(rendered) + OVER_WHOLE) ** 2
  const [all, atMost] = [strengthOf(allOf(laid)), strengthOf(file) * over]
  const down = all > atMost ? atMost / all : 1
  const inFile = rows.map((each, n) => ({
    ...each,
    ...laid[n],
    power: laid[n].power.map((power) => power * down),
    // What its spaces give back goes through the same effects.
    sent: each.sent.map((was, row) =>
      each.power[row] > 0 ? (was * laid[n].power[row] * down) / each.power[row] : 0,
    ),
    gainAt: (row: number) => each.gainAt(row) * ofMost(each.bands, laid[n].bands, row) * down,
  }))
  return knowingWithout(inFile, rows, file.length, {
    strength: all * down,
    behindMix: (parts) => inMix(layBehind(parts)),
  })
}

/**
 * The parts with what the trial of those effects did not tell of. Some give
 * next to nothing back of a short noise, and of music all that there is: what
 * swells in, what waits for a tone to last, what takes hold of a moment and
 * plays it on. Then the file has far more than all that was told can come to,
 * also where it meets in step, and than the effects put out `byThemselves`.
 *
 * What there is over that is of whatever was told of there, in each band by how
 * much of it was, and where next to nothing was told by how much goes in. An
 * effect can also put out a sound in bands that it did not go in with, where
 * only a soft part lies: so of none much more comes back than of all of them.
 */
function withUntold(
  rows: readonly Sounding[],
  laid: readonly Laid[],
  file: Float32Array,
  byThemselves: Float32Array,
): readonly Laid[] {
  const over = (told: Float32Array): Float32Array =>
    file.map((power, at) => Math.max(0, power - told[at] - byThemselves[at]))
  const inStep = file.map((_, at) => {
    const highest = laid.map(({ bands, wet }) => Math.sqrt(bands[at]) + Math.sqrt(wet[at]))
    return highest.reduce((sum, each) => sum + each, 0) ** 2
  })
  if (!(strengthOf(over(inStep)) > UNTOLD * strengthOf(file))) return laid
  const left = over(together(laid, file.length))
  const sent = rows.map((each) => together([each], file.length))
  const by = laid.map((each, n) =>
    withBeside(together([each], file.length).map((told, at) => told + SENT * sent[n][at])),
  )
  const byAll = file.map((_, at) => by.reduce((sum, each) => sum + each[at], 0))
  const [comesBack, goesIn] = [left, together(rows, file.length)].map(strengthOf)
  return laid.map((its, n) => {
    // No more where a part is followed past the end of the file, nor where nothing goes in.
    const more = its.bands.map((_, at) => (byAll[at] > 0 ? (left[at] * by[n][at]) / byAll[at] : 0))
    const [has, most] = [strengthOf(more) * goesIn, OF_ANY * comesBack * strengthOf(sent[n])]
    const down = has > most ? most / has : 1
    return {
      power: its.power.map((power, row) => power + weighed(more, row) * down),
      bands: its.bands.map((power, at) => power + more[at] * down),
      wet: its.wet,
      inAll: its.inAll.map((power, at) => power + more[at] * down),
    }
  })
}

/** What the effects over the whole put out by themselves, in the file and its rows. */
function putOutBy(
  rings: readonly Rings[],
  { gainDb }: RenderedPiece,
  length: number,
): Float32Array {
  const all = new Float32Array(length)
  for (let row = 0; row * BANDS < length; row += 1) {
    const its = ringsAt(rings, 'byThemselves', (row + 0.5) * HOP_SEC)
    all.set(
      its.map((power) => power * gainOf(gainDb) ** 2),
      row * BANDS,
    )
  }
  return all
}

/** What some parts come to in each band of so many rows, with what comes back of them. */
const together = (parts: readonly Sounding[], length: number): Float32Array =>
  new Float32Array(length).map((_, at) =>
    parts.reduce((sum, { bands, wet }) => sum + bands[at] + wet[at], 0),
  )

/** The same with the rows beside each: a stroke on the edge between two can lie in the one here and in the other there. */
const withBeside = (of: Float32Array): Float32Array =>
  of.map((power, at) => (of[at - BANDS] ?? 0) + power + (of[at + BANDS] ?? 0))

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
  rows: readonly Sounding[],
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

const sumOf = (row: ArrayLike<number>, from: number, to: number): number => {
  let sum = 0
  for (let at = from; at < to; at += 1) sum += row[at]
  return sum
}

/** What is left of a power over some tenths of a second, in dB. 0 where there was nothing. */
export function leftOf(
  all: ArrayLike<number>,
  after: ArrayLike<number>,
  from = 0,
  to = all.length,
): number {
  const before = sumOf(all, from, to)
  return before > 0 ? 10 * Math.log10(sumOf(after, from, to) / before) : 0
}
