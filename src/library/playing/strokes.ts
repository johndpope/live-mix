// A recording of drums as its strokes: when, which drums, and how hard.

import {
  BRIGHT_FROM,
  brightness,
  type Drum,
  heightOf,
  HIGH_FROM,
  kitOf,
  type Looks,
  namesOf,
  PLACE,
  powerOf,
  shareUnder,
  type Sums,
  sumsOf,
} from './kit'
import { type Ground } from './ground'
import { byRattle } from './rattles'
import { LOOK_SEC, type Looks as Spectra, PARTS, type Strike } from './strikes'
import { likely } from './sure'
import { tomOdds } from './toms'
import { type DrumHeard, type StrokeHeard } from './types'

/** What steps up in less than this share of the spectrum is a rustle, or two tones that beat as they die away. */
const LEAST_STEP = 0.11
/** What steps up in less than this, and is this far under the usual stroke, is the echo of another, or a soft hat. */
const FAINT_STEP = 0.2
const FAINT_DB = 19

/** Strokes without those that are only a rustle or an echo. */
function clearOf(strikes: readonly Strike[]): Strike[] {
  const sums = strikes.map(sumsOf)
  const usual = shareUnder(
    sums.map(({ all }) => all),
    0.5,
  )
  return strikes.filter(({ step }, i) => {
    if (step > FAINT_STEP) return true
    const own = sums[i].all > usual - FAINT_DB || brightness(sums[i]) > BRIGHT_FROM
    return step > LEAST_STEP && own
  })
}

/**
 * A note that begins steps up as well, but it has neither the lows of a kick nor
 * the highs of all else that is struck: its own are this far under the most of
 * them at least. Of 1,560 strokes over notes that had neither, 1,389 were notes
 * and no drums.
 */
const NO_HIGHS_DB = 35
const NO_LOWS_DB = 15

/** Strokes over notes without those that are only a note that begins. */
function withoutNotes(strikes: readonly Strike[]): Strike[] {
  const sums = strikes.map(sumsOf)
  const brightest = sums.reduce((most, { high }) => Math.max(most, high), -Infinity)
  const heaviest = sums.reduce((most, { low }) => Math.max(most, low), -Infinity)
  return strikes.filter(
    (_, i) => sums[i].high > brightest - NO_HIGHS_DB || sums[i].low > heaviest - NO_LOWS_DB,
  )
}

/** A hat on a kick is at most this far under the hats by themselves. */
const HAT_ON_KICK_DB = 9

interface Stroke {
  readonly strike: Strike
  readonly sums: Sums
  readonly drums: Drum[]
  /** How far these drums are from what is measured, in dB, with what each of them costs. */
  readonly cost: number
  /** What speaks for its being a tom and no kick or snare, as a log of odds. */
  readonly tom: number
}

/**
 * A stroke is named by the others beside it. Where there are fewer than this, it
 * is right three times in five: held against 236 drums in files of their own.
 */
const FEW = 3
const FEW_SURE = 0.6

/** What drums over notes are told by: by their hats, by the snares where no hat is struck, or by the kicks alone. */
export type ToldBy = 'hats' | 'snares' | 'kicks'

/**
 * The strokes of some drums. Those over notes are harder to tell, and less sure,
 * and where they were told by other drums than hats there are no hats among them.
 */
export function strokesOf(
  ground: Ground,
  spectra: Spectra,
  struck: readonly Strike[],
  overNotesBy?: ToldBy,
): StrokeHeard[] {
  const { seconds } = ground
  const overNotes = overNotesBy !== undefined
  const withHats = !overNotes || overNotesBy === 'hats'
  const strikes = overNotes ? withoutNotes(clearOf(struck)) : clearOf(struck)
  const less = (overNotes ? OVER_NOTES : 0) + (isThin(strikes) ? THIN : 0)
  // The tone of a tom cannot be told from a note that begins with a stroke.
  const toms = tomOdds(ground, spectra, strikes).map((odds) =>
    overNotes ? Math.min(0, odds) : odds,
  )
  const looks = kitOf(
    strikes.filter((_, i) => toms[i] <= 0),
    withHats,
  )
  const named = namesOf(strikes, looks, overNotes).map(({ drums, cost }, i) => ({
    strike: strikes[i],
    sums: sumsOf(strikes[i]),
    drums: [...drums],
    cost,
    tom: toms[i],
  }))
  const clear = withoutDoubtful(named, less)
  const strokes = overNotes ? byHighs(clear, spectra) : clear
  kicksUnder(strokes)
  if (withHats) hatsOnKicks(strokes, spectra)
  hatsGoingOn(strokes, spectra.round ? seconds : undefined)
  const most = strikes.length < FEW ? FEW_SURE : 1
  return said(strokes, spectra, looks, seconds, less, overNotes).map((stroke) => {
    return { ...stroke, sure: Math.min(most, stroke.sure) }
  })
}

const has = ({ drums }: Stroke, drum: Drum): boolean => drums.includes(drum)

/** A snare that is less sure than this is not said: two times in three there is none. */
const LEAST_SURE = 0.35

/** The strokes without such snares. What is nothing else is a hat where it has the highs of one, or is not said. */
function withoutDoubtful(strokes: readonly Stroke[], less: number): Stroke[] {
  const leastHigh = leastHighOf(strokes)
  return strokes.flatMap((stroke) => {
    if (!has(stroke, 'snare') || sureOf(stroke, less) >= LEAST_SURE) return [stroke]
    const drums = stroke.drums.filter((drum) => drum !== 'snare')
    if (drums.length > 0) return [{ ...stroke, drums }]
    return stroke.sums.high > leastHigh ? [{ ...stroke, drums: ['hat' as const] }] : []
  })
}

/** Whether a stroke is a hat that is struck by itself. */
const isHat = ({ drums }: Stroke): boolean => drums.length === 1 && drums[0] === 'hat'

/** How loud the hats are that are struck by themselves. */
function usualHat(strokes: readonly Stroke[]): number | undefined {
  const highs = strokes.filter(isHat).map(({ sums }) => sums.high)
  return highs.length > 0 ? shareUnder(highs, 0.5) : undefined
}

/** How loud the highs of a stroke have to be for a hat to be in it. */
const leastHighOf = (strokes: readonly Stroke[]): number =>
  (usualHat(strokes) ?? Infinity) - HAT_ON_KICK_DB

/** Strokes over notes, some of them told anew by their highs. */
function byHighs(strokes: readonly Stroke[], spectra: Spectra): Stroke[] {
  const drums = byRattle(strokes, spectra)
  return strokes.map((stroke, i) => ({ ...stroke, drums: [...drums[i]] }))
}

/**
 * A kick under another drum has the lows of the other kicks: they are softer than theirs by no
 * more than this, and no further from their shape than this. Of 777 told by it 694 were there.
 */
const AS_LOUD_DB = 4
const AS_SHAPED_DB = 6

/**
 * Where most snares or all hats are struck on a kick, they are learnt with the lows of a kick in
 * them, and then give such a stroke by themselves. And a crash is louder than the kick under it
 * nearly everywhere. So what has the lows of the kicks has a kick in it, whatever else it is.
 */
function kicksUnder(strokes: readonly Stroke[]): void {
  const kicks = strokes.filter((stroke) => has(stroke, 'kick'))
  if (kicks.length === 0) return
  const usual = Array.from({ length: PLACE.kick[1] }, (_, part) =>
    shareUnder(
      kicks.map(({ strike }) => strike.adds[part]),
      0.5,
    ),
  )
  for (const { strike, drums } of strokes) {
    if (drums.includes('kick')) continue
    const off = usual.map((value, part) => strike.adds[part] - value)
    const least = Math.min(...off)
    if (least > -AS_LOUD_DB && Math.max(...off) < least + AS_SHAPED_DB) drums.unshift('kick')
  }
}

/** The highs of a stick are down by 10 dB in no more than this, and those of a hat are not. */
const STICK_SEC = 0.015

/**
 * Over 5.6 kHz a kick has next to nothing: where it is as loud as the hats are, one is
 * on it. Where no hat is struck by itself to ask, one is on a kick that has more there
 * than from 880 Hz to 4.4 kHz, as none of 394 kicks struck alone had, and has it for
 * longer than a stick sounds.
 */
function hatsOnKicks(strokes: readonly Stroke[], spectra: Spectra): void {
  const usual = usualHat(strokes)
  const rings = ringsOf(
    strokes.map(({ strike }) => strike),
    spectra,
  )
  strokes.forEach((stroke, i) => {
    if (!has(stroke, 'kick') || has(stroke, 'snare') || has(stroke, 'hat')) return
    const { edge, high } = stroke.sums
    const isOn =
      usual === undefined ? high > edge && rings[i].ten > STICK_SEC : high > usual - HAT_ON_KICK_DB
    if (isOn) stroke.drums.push('hat')
  })
}

/** Two strokes this near the same place are at it. */
const AT_IT_SEC = 0.03
/** Hats further apart than this are not taken to go on under what is between them. */
const HATS_APART_SEC = 0.8
/** A hat hidden under another drum leaves at least this much of it: what is softer has none. */
const HIDDEN_DB = 4

/**
 * Under a loud snare a hat cannot be heard. But hats come at even distances,
 * and where they do before it and after it, one is under it as well.
 */
function hatsGoingOn(strokes: readonly Stroke[], round: number | undefined): void {
  const usual = usualHat(strokes)
  if (usual === undefined) return
  const times = strokes.filter((stroke) => has(stroke, 'hat')).map(({ strike }) => strike.atSec)
  const at = (sec: number): boolean =>
    times.some((time) => {
      const off = sec - time
      return Math.abs(round === undefined ? off : off - Math.round(off / round) * round) < AT_IT_SEC
    })
  const apart = new Set<number>()
  for (let i = 0; i < times.length; i += 1) {
    const next = times[i + 1] ?? (round === undefined ? undefined : times[0] + round)
    if (next !== undefined && next - times[i] < HATS_APART_SEC) apart.add(next - times[i])
  }
  for (const stroke of strokes) {
    if (has(stroke, 'hat') || stroke.sums.high < usual - HIDDEN_DB) continue
    const { atSec } = stroke.strike
    for (const gap of apart) {
      const around = [-2, -1, 1, 2].filter((k) => at(atSec + k * gap)).length
      if (around < 3) continue
      stroke.drums.push('hat')
      break
    }
  }
}

/** How the highs of one stroke die away, in seconds. */
interface Ring {
  /** Until they have fallen by 10 dB, or the next stroke comes. */
  readonly ten: number
  /** The same by what the stroke itself brings: what rang on from before is taken off. */
  readonly own: number
  /** The same until they have fallen by 20 dB. */
  readonly twenty: number
  /** Until they have fallen by 15 dB whatever is struck meanwhile, asked for no longer than `ON_SEC`. */
  readonly on: number
}

/** Highs that have not died away by then, through all that is struck meanwhile, are a cymbal's. */
const ON_SEC = 0.5
/** A cymbal takes so long at least to fall by 10 dB, where a loud room goes on after a hat as well. */
const CYMBAL_SEC = 0.12
/** A hat that takes this long to fall by 20 dB is open, whatever the others do. */
const OPEN_ALONE_SEC = 0.25
/** Else it is open where it rings this many times as long as the shut ones, and for that long at least. */
const OPEN_TIMES = 1.8
const OPEN_SEC = 0.06
/** One hat that is shorter than the rest is no shut one among open ones: this share of all are, and two at least. */
const SHUT = 0.15
/** Where they all ring alike, they are all open if they ring this many times as long as a snare rattles. */
const OPEN_BESIDE = 2

/** How the highs of each stroke die away. */
export function ringsOf(strikes: readonly Strike[], { hops, power, round }: Spectra): Ring[] {
  const highs = new Float64Array(hops)
  for (let look = 0; look < hops; look += 1) {
    for (let part = HIGH_FROM; part < PARTS; part += 1) highs[look] += power[look * PARTS + part]
  }
  const at = (look: number): number => highs[round ? (look + hops) % hops : look] ?? 0
  return strikes.map(({ look: from }, i) => {
    const to = (strikes[i + 1]?.look ?? hops) - 2
    let before = 0
    for (let back = 2; back <= 6; back += 1) before = Math.max(before, at(from - back))
    let top = from
    for (let look = from + 1; look <= from + 6 && look < to; look += 1) {
      if (at(look) > at(top)) top = look
    }
    const until = (end: number, by: number, less: number): number => {
      const least = (at(top) - less) * powerOf(-by)
      let look = top
      while (look < end && at(look) - less > least) look += 1
      return (look - top) * LOOK_SEC
    }
    return {
      ten: until(to, 10, 0),
      own: until(to, 10, before),
      twenty: until(to, 20, before),
      on: until(top + ON_SEC / LOOK_SEC, 15, 0),
    }
  })
}

/** How long a shut hat rings at most: up to the widest gap between the hats of a recording, where there is one. */
function shutTo(hats: readonly number[], snares: readonly number[]): number {
  const sorted = [...hats].sort((a, b) => a - b)
  let shut = Infinity
  let widest = OPEN_TIMES
  for (let i = Math.max(2, Math.ceil(SHUT * sorted.length)); i < sorted.length; i += 1) {
    const before = sorted[i - 1]
    if (sorted[i] < OPEN_SEC || sorted[i] < widest * before) continue
    widest = sorted[i] / before
    shut = Math.sqrt(sorted[i] * before)
  }
  if (shut < Infinity) return shut
  const usual = shareUnder(sorted, 0.5)
  return usual >= OPEN_SEC && usual > OPEN_BESIDE * shareUnder(snares, 0.5) ? 0 : Infinity
}

/**
 * Over notes it may be their highs that ring on after a hat, so what rings for
 * less than this is taken to be shut: of 245 that were not, 20 were right.
 */
const OPEN_OVER_NOTES_SEC = 0.12

/** What each hat is by how it rings: shut, open, or a cymbal. */
function hatsBy(
  strokes: readonly Stroke[],
  rings: readonly Ring[],
  overNotes: boolean,
): DrumHeard[] {
  // Under a snare no hat is heard to ring.
  const heard = strokes.map((stroke) => has(stroke, 'hat') && !has(stroke, 'snare'))
  const tens = (which: (i: number) => boolean): number[] =>
    rings.filter((_, i) => which(i)).map(({ ten }) => ten)
  const shut = shutTo(
    tens((i) => heard[i]),
    tens((i) => has(strokes[i], 'snare')),
  )
  return rings.map(({ ten, own, twenty, on }, i) => {
    if (!heard[i] || (overNotes && own < OPEN_OVER_NOTES_SEC)) return 'hat'
    if (on >= ON_SEC && ten >= CYMBAL_SEC && own >= OPEN_SEC) return 'cymbal'
    return own > shut || twenty > OPEN_ALONE_SEC ? 'open hat' : 'hat'
  })
}

/** How loud one drum of a stroke is, by where it is heard best. Over the highs of a snare no hat is measured. */
function levelOf({ sums, drums }: Stroke, drum: Drum): number | undefined {
  if (drum === 'hat' && drums.includes('snare')) return undefined
  return { kick: sums.low, snare: sums.edge, hat: sums.high }[drum]
}

/** What is this far under the loudest of a stroke is a room, or the noise of the recording. */
const GONE_DB = 30

/** The look at which a stroke has died away, or `to` where it still sounds by then. */
function goneAt({ power }: Spectra, from: number, to: number): number {
  const at = (look: number): number => {
    let sum = 0
    for (let part = 0; part < PARTS; part += 1) sum += power[look * PARTS + part]
    return sum
  }
  let most = 0
  for (let look = from; look < to; look += 1) most = Math.max(most, at(look))
  let until = to
  while (until > from + 1 && at(until - 1) < most * powerOf(-GONE_DB)) until -= 1
  return until
}

/** A note that begins has a body as a kick and a snare do, so over notes these are less sure by so much. */
const OVER_NOTES = 0.9
/**
 * An old recording may have lost its lows: no stroke has lows within so many dB
 * of the loudest one. Then a kick is hard to tell from a tom or a snare, and all
 * of them are less sure by so much.
 */
const THIN_DB = 7
const THIN = 1.6

/** Whether no stroke has any lows to speak of. */
function isThin(strikes: readonly Strike[]): boolean {
  const sums = strikes.map(sumsOf)
  const loudest = (part: keyof Sums): number => {
    const levels = sums.map((each) => each[part])
    return shareUnder(levels, 1)
  }
  return loudest('low') < loudest('all') - THIN_DB
}

/**
 * How sure a stroke is, from how well its drums give what is measured and how
 * clear it is whether it is a tom. A snare is taken for something else, or heard
 * in something else, more often than the other drums, and most of all on a kick.
 * Found by holding the strokes of 152 loops on 26 kits against what they play.
 */
function sureOf({ drums, cost, tom }: Stroke, less: number): number {
  const kick = tom <= 0 && drums.includes('kick')
  const snare = tom <= 0 && drums.includes('snare')
  let odds = 3.9 - 0.41 * Math.min(8, cost) + 0.47 * Math.min(5, Math.abs(tom))
  if (snare) odds -= kick ? 2.8 : 1.6
  if (kick || snare || tom > 0) odds -= less
  return likely(odds)
}

/** What is softer than the other kicks is less often one, so it is less sure by so much for each dB. */
const SOFTER_KICK = 0.6
const softer = ({ drums, sums }: Stroke, { kick }: Looks): number =>
  kick && drums.includes('kick')
    ? SOFTER_KICK * Math.max(0, heightOf(kick, PLACE.kick) - sums.low)
    : 0

function said(
  strokes: readonly Stroke[],
  spectra: Spectra,
  looks: Looks,
  seconds: number,
  less: number,
  overNotes: boolean,
): StrokeHeard[] {
  const strikes = strokes.map(({ strike }) => strike)
  const rings = hatsBy(strokes, ringsOf(strikes, spectra), overNotes)
  const heard = strokes.map((stroke, i): { name: DrumHeard; level: number | undefined }[] => {
    const { drums, sums, tom } = stroke
    if (tom > 0) return [{ name: 'tom', level: sums.body }]
    return drums.map((drum) => {
      return { name: drum === 'hat' ? rings[i] : drum, level: levelOf(stroke, drum) }
    })
  })
  const told = new Map<DrumHeard, number[]>()
  for (const { name, level } of heard.flat()) {
    if (level === undefined) continue
    const levels = told.get(name)
    if (levels) levels.push(level)
    else told.set(name, [level])
  }
  // Known once for each drum: a beat of ten minutes has thousands of strokes.
  const known = new Map(
    [...told].map(([name, levels]) => {
      return [name, { usual: shareUnder(levels, 0.5), most: shareUnder(levels, 1) }] as const
    }),
  )
  const beside = ({ name, level }: (typeof heard)[number][number]): number => {
    const its = known.get(name)
    return its ? (level ?? its.usual) - its.most : 0
  }
  const loudest = shareUnder(
    strokes.map(({ sums }) => sums.all),
    1,
  )
  return strokes.map((stroke, i) => {
    const { strike, sums } = stroke
    const next = strokes[i + 1]?.strike
    const to = next?.look ?? spectra.hops
    const until = goneAt(spectra, strike.look, to)
    return {
      atSec: strike.atSec,
      endSec: until < to ? until * LOOK_SEC : (next?.atSec ?? seconds),
      drums: heard[i].map(({ name }) => name),
      levelDb: sums.all - loudest,
      drumsDb: heard[i].map(beside),
      sure: sureOf(stroke, less + softer(stroke, looks)),
    }
  })
}
