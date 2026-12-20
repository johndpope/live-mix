// Which drum a part of a recording is, asked of the part by itself. The strokes
// of a loop are told beside one another, so some of them have the name of another
// drum: a kick is told as a snare where the snares have lows as well, and the end
// of a kick as a hat. In a kit each part has a key of its own, and a wrong name is
// worse there than none. So a part has to hold what its drum is known by: how much
// of it lies where a kick is, where a snare rattles and where a hat is, and how
// much of that was not there before it was struck. What it was told as only says
// how much of a doubt there is.
//
// A tom is none of them. A hand drum and a snare with its wires off have the same
// figures as one, so which of them it is cannot be told surely.
//
// The limits were found on loops that were computed out of single strokes, where
// it is known how loud each drum is in every part.

import { Fft } from '../../core/devices/native/cleanup/fft'
import { hearSound } from '../hear'
import { type StrokeHeard } from '../playing'
import { type HeardSound } from '../types'

/** The drums that a part can be, in the order in which they are looked for. */
export const KIT_DRUMS = ['kick', 'snare', 'hat', 'open hat', 'cymbal'] as const
export type KitDrum = (typeof KIT_DRUMS)[number]

/** A part begins so long before its stroke is heard, in seconds. */
export const BEFORE_SEC = 0.004
/** How a drum begins is told from so much of it, and what went on before it from so much, in seconds. */
const [BEGINS_SEC, GOES_ON_SEC] = [0.06, 0.028]
/** Whether it is over soon is told from its first moment and from a later one: how long each is and where that is, in seconds. */
const [STRUCK_SEC, LATER_SEC, LATER_AT_SEC] = [0.025, 0.03, 0.09]
/** A shorter stretch than this tells nothing, in seconds. */
const LEAST_SEC = 0.01
/** A stretch comes up over so many seconds, so that it has no edge, and nothing of the stroke is lost. */
const EDGE_SEC = 0.003

/** The bands that a drum is told by: where each begins, in Hz, and how much louder or softer than the middle one it is heard, in dB. */
const BANDS = [
  { fromHz: 20, heardDb: -30 },
  { fromHz: 90, heardDb: -17 },
  { fromHz: 150, heardDb: -11 },
  { fromHz: 250, heardDb: -6 },
  { fromHz: 500, heardDb: 0 },
  { fromHz: 2000, heardDb: 1 },
  { fromHz: 6000, heardDb: -2 },
] as const
const UNTIL_HZ = 20_000
/** So little is there in silence, as a power, so that it has a level too. */
const SILENT = 1e-14

/** Some bands that lie side by side: the first of them, and the one after the last. */
type Stretch = readonly [first: number, end: number]
const UNDER_90: Stretch = [0, 1]
const UNDER_150: Stretch = [0, 2]
const UNDER_250: Stretch = [0, 3]
/** The skin of a snare, and its lower half. */
const FROM_150_TO_500: Stretch = [2, 4]
const FROM_150_TO_250: Stretch = [2, 3]
const FROM_500_TO_2000: Stretch = [4, 5]
const FROM_250_TO_2000: Stretch = [3, 5]
const OVER_250: Stretch = [3, 7]
/** Where a snare rattles and a stick clicks. */
const FROM_2000_TO_6000: Stretch = [5, 6]
/** Where a hat is. */
const OVER_6000: Stretch = [6, 7]
const UNDER_2000: Stretch = [0, 5]
const OVER_2000: Stretch = [5, 7]
const ALL: Stretch = [0, 7]

/** How loud a moment of a sound is in each of the bands, as powers. */
type Levels = readonly number[]

/** A recording as one channel. */
export interface OneSound {
  readonly mix: Float32Array
  readonly sampleRate: number
}

/** A part of a recording from where something is struck in it. */
export interface DrumPart {
  /** All that is told to be struck there. */
  readonly told: ReadonlySet<string>
  readonly sec: number
  /** How it begins, what went on right before it, and what is left a tenth of a second later. */
  readonly begins: Levels
  readonly before: Levels
  readonly later: Levels
  /** By how much it has become softer over 2 kHz a tenth of a second later, in dB. */
  readonly falls: number
  /** What the ear for single sounds says of it. It takes its time, so it is asked last. */
  readonly ear: () => HeardSound
}

/** How loud some of the bands are together, in dB. */
const dbOf = (levels: Levels, [first, end]: Stretch): number =>
  10 * Math.log10(levels.slice(first, end).reduce((sum, power) => sum + power, SILENT))

/** The bands as loud as they are heard. */
const asHeard = (levels: Levels): Levels =>
  levels.map((power, i) => power * 10 ** (BANDS[i].heardDb / 10))

/** How loud a moment of a sound is by its bands. Its first half counts in full, and what comes after that less and less. */
function levelsAt({ mix, sampleRate }: OneSound, from: number, count: number): Levels {
  const size = 2 ** Math.ceil(Math.log2(count))
  const [re, im] = [new Float64Array(size), new Float64Array(size)]
  const [edge, half] = [EDGE_SEC * sampleRate, count / 2]
  let weight = 0
  for (let i = 0; i < count; i += 1) {
    const fades = i < half ? 1 : 0.5 + 0.5 * Math.cos((Math.PI * (i - half)) / half)
    const share = Math.min(1, (i + 1) / edge) * fades
    weight += share * share
    re[i] = (mix[from + i] ?? 0) * share
  }
  new Fft(size).forward(re, im)
  const binAt = (hz: number): number => Math.min(size / 2, Math.ceil((hz * size) / sampleRate))
  return BANDS.map(({ fromHz }, i) => {
    const until = binAt(BANDS.at(i + 1)?.fromHz ?? UNTIL_HZ)
    let sum = 0
    for (let bin = Math.max(1, binAt(fromHz)); bin < until; bin += 1) {
      sum += re[bin] ** 2 + im[bin] ** 2
    }
    return (2 * sum) / (size * weight)
  })
}

/** The part of a recording that begins with a stroke, and what is measured of it. */
export function partOf(
  sound: OneSound,
  { atSec, endSec, drums }: Pick<StrokeHeard, 'atSec' | 'endSec' | 'drums'>,
): DrumPart {
  const { mix, sampleRate } = sound
  const from = Math.max(0, Math.round((atSec - BEFORE_SEC) * sampleRate))
  const to = Math.min(mix.length, Math.round(endSec * sampleRate))
  const sec = (to - from) / sampleRate
  const at = (fromSec: number, long: number): Levels => {
    const count = Math.round(Math.max(LEAST_SEC, Math.min(long, sec - fromSec)) * sampleRate)
    return levelsAt(sound, from + Math.round(fromSec * sampleRate), count)
  }
  const later = at(Math.max(0, Math.min(LATER_AT_SEC, sec - LATER_SEC)), LATER_SEC)
  const goesOn = Math.round(GOES_ON_SEC * sampleRate)
  let heard: HeardSound | undefined
  return {
    told: new Set(drums),
    sec,
    begins: at(0, BEGINS_SEC),
    // Where a recording begins with it there is nothing before it.
    before: from < goesOn ? BANDS.map(() => 0) : levelsAt(sound, from - goesOn, goesOn),
    later,
    falls: dbOf(at(0, STRUCK_SEC), OVER_2000) - dbOf(later, OVER_2000),
    ear: () => (heard ??= hearSound([mix.slice(from, to)], sampleRate)),
  }
}

/** How loud a part begins in each of the bands, and in all of them together, in dB. */
export const begunAt = ({ begins }: DrumPart): { bands: readonly number[]; all: number } => ({
  bands: begins.map((_, i) => dbOf(begins, [i, i + 1])),
  all: dbOf(begins, ALL),
})

// --- What a drum is known by --------------------------------------------------------------

/** By how much some bands of the beginning of a part are louder than others, in dB. */
const over = ({ begins }: Pick<DrumPart, 'begins'>, those: Stretch, others: Stretch): number =>
  dbOf(begins, those) - dbOf(begins, others)

/** By how much some bands are louder than they were right before the part, in dB. */
const newIn = ({ begins, before }: DrumPart, those: Stretch): number =>
  dbOf(begins, those) - dbOf(before, those)

/** How much more of a part is heard over 2 kHz than under that, in dB. */
function brightOf({ begins }: DrumPart): number {
  const heard = asHeard(begins)
  return dbOf(heard, OVER_2000) - dbOf(heard, UNDER_2000)
}

/** How much louder a part is than what went on before it, as both are heard, in dB. */
const standsOut = ({ begins, before }: DrumPart): number =>
  dbOf(asHeard(begins), ALL) - dbOf(asHeard(before), ALL)

/** How loud the skin of a snare is in a moment, in dB. Its tone can lie over 500 Hz as well. */
const toneIn = (levels: Levels): number =>
  Math.max(dbOf(levels, FROM_150_TO_500), dbOf(levels, FROM_500_TO_2000))

/** How loud the skin of a snare is over the lows, where a kick would be, in dB. */
const skinOf = ({ begins }: DrumPart): number => toneIn(begins) - dbOf(begins, UNDER_150)

/** Whether a part is told as these drums and as nothing else. */
const isTold = ({ told }: DrumPart, ...drums: readonly KitDrum[]): boolean =>
  told.size === drums.length && drums.every((drum) => told.has(drum))

/** A drum is as long as this at least, in seconds, and stands out from what went on before it by this, in dB. */
const [LEAST_DRUM_SEC, STANDS_OUT] = [0.05, 9]

/** Less of a kick is heard over 2 kHz than under that, its lows come with it, and no cymbal rings through it. */
const KICK = { bright: -2, lows: 8, falls: 3 } as const
/** It can be a little brighter where that is the click of its beater, which is softer over 6 kHz than under that by so much. A hat is not. */
const BEATER = { bright: 2, hiss: -4 } as const
/** Of a part that is no brighter than this no rattle is heard and no cymbal, whatever is told of it. */
const DARK_KICK = -12
/** How much of it lies under 150 Hz and under 90 Hz. Where it is told as another drum, or with one that can be louder, it has to be deeper for it. */
const [TOLD, UNTOLD] = [
  { under150: -9, under90: -11 },
  { under150: 2, under90: -6 },
]
/** Told as another drum, it lies under that one where its lows are softer than all the rest by more than this, as they are heard. */
const UNDER_ANOTHER = -9

/** What has become softer by less than this a tenth of a second later goes on, in dB. */
const GOES_ON = 2

/**
 * Whether a part is a low note, whose tones all go on as it began. A kick is softer
 * by then, or it rings on in one tone and what fell down to that is gone.
 */
const isLowNote = (part: DrumPart): boolean =>
  dbOf(part.begins, UNDER_150) - dbOf(part.later, UNDER_150) < GOES_ON &&
  over(part, FROM_150_TO_500, UNDER_150) -
    over({ begins: part.later }, FROM_150_TO_500, UNDER_150) <
    GOES_ON

/** Whether something else is heard far louder in a part than its lows. */
function isUnderAnother({ begins }: DrumPart): boolean {
  const heard = asHeard(begins)
  return dbOf(heard, UNDER_250) - dbOf(heard, OVER_250) < UNDER_ANOTHER
}

function isKick(part: DrumPart): boolean {
  const bright = brightOf(part)
  const isDark = bright <= DARK_KICK
  const isCalled = isTold(part, 'kick') || isTold(part, 'kick', 'hat')
  if (!isCalled && (part.told.has('tom') || (part.told.has('kick') && !isDark))) return false
  const least = isCalled ? TOLD : UNTOLD
  const isClick = over(part, OVER_6000, FROM_2000_TO_6000) <= BEATER.hiss
  return (
    bright <= (isClick ? BEATER.bright : KICK.bright) &&
    newIn(part, UNDER_250) >= KICK.lows &&
    (isCalled || !isUnderAnother(part)) &&
    !isLowNote(part) &&
    (isDark || part.falls >= KICK.falls) &&
    over(part, UNDER_150, FROM_150_TO_500) >= least.under150 &&
    over(part, UNDER_90, UNDER_150) >= least.under90
  )
}

/** The skin of a snare is louder than any lows, with a rattle over it, and neither is over at once, as a knock and the click of a stick or of a hand are. */
const SNARE = { skin: 7, rattle: -24, falls: 26 } as const
/**
 * Where it is struck dry its skin is over sooner, and its wires go on. Such a skin
 * is louder under 250 Hz than over that by so much, where a stick or a block lies
 * higher. A hand on a small tom or on a table lies as low, and a shaker over it or
 * the noise of a room goes on as well. So the wires have to be as loud beside the
 * skin as this, what is left of them has to be louder by so much than what hissed
 * before the stroke, and some of it lies under 2 kHz, no softer than this beside its
 * highs. A tambourine over such a hand can still have all of that.
 */
const DRY = { low: 3, rattle: -20, comes: 6, middle: -20 } as const
/** The tone of a stick on the rim is louder than any skin under it by more than this, and is softer by more than this after a tenth of a second. */
const RIM = { tone: 5, falls: 12 } as const
/** Its rattle is louder than its skin by this at most, and hardly at all where it is told as another drum. */
const [MOST_RATTLE, MOST_UNTOLD] = [6, 2]
/** So is its hiss than the rest of its rattle, and hardly at all where a hat can be struck with it. */
const [MOST_HISS, MOST_UNDER_HAT] = [6, 2]
/** A hand drum under a shaker has a skin and a rattle as well, and its tone is clearer than this. */
const CLEAR = 0.92

const isRim = (part: DrumPart): boolean =>
  over(part, FROM_500_TO_2000, FROM_150_TO_500) > RIM.tone && part.falls > RIM.falls

/**
 * Whether a part whose skin is over at once is a snare all the same: one that is
 * struck dry, and whose wires go on. With a hat over it nobody knows whose they are.
 */
function isStruckDry(part: DrumPart): boolean {
  const left = { ...part, begins: part.later }
  return (
    isTold(part, 'snare') &&
    over(part, FROM_150_TO_250, FROM_250_TO_2000) >= DRY.low &&
    dbOf(part.begins, OVER_2000) - toneIn(part.begins) >= DRY.rattle &&
    newIn(left, OVER_2000) >= DRY.comes &&
    over(left, FROM_500_TO_2000, OVER_2000) >= DRY.middle
  )
}

function isSnare(part: DrumPart): boolean {
  const skin = skinOf(part)
  const rattle = over(part, OVER_2000, UNDER_150) - skin
  const hiss = over(part, OVER_6000, FROM_2000_TO_6000)
  return (
    !part.told.has('tom') &&
    !isRim(part) &&
    skin >= SNARE.skin &&
    rattle >= SNARE.rattle &&
    part.falls <= SNARE.falls &&
    (toneIn(part.begins) - toneIn(part.later) <= SNARE.falls || isStruckDry(part)) &&
    rattle <= (part.told.has('snare') ? MOST_RATTLE : MOST_UNTOLD) &&
    hiss <= (isTold(part, 'snare') ? MOST_HISS : MOST_UNDER_HAT) &&
    part.ear().tonal <= CLEAR
  )
}

/** Of a hat or a cymbal hardly anything is heard but its hiss, and that is no single tone. */
const HISS = { bright: 6.2, top: -6 } as const
/** It is louder by so much than what hissed before, such as a ride that rings through a loop, and by more where a snare is told in it. */
const [NEW_HISS, NEW_OVER_SNARE] = [16.5, 25]
/** A hat that is softer by more than this after a tenth of a second is shut, and where the hiss is louder by more than this then, nothing is struck: it comes up. */
const [RINGS, COMES_UP_BY] = [4.5, 5]

const isHiss = (part: DrumPart): boolean =>
  brightOf(part) >= HISS.bright &&
  over(part, OVER_6000, FROM_2000_TO_6000) >= HISS.top &&
  part.falls >= -COMES_UP_BY &&
  newIn(part, OVER_6000) >= (part.told.has('snare') ? NEW_OVER_SNARE : NEW_HISS)

/** Whether a part is a drum, and that drum by itself. */
export function isDrum(drum: KitDrum, part: DrumPart): boolean {
  if (part.sec < LEAST_DRUM_SEC || standsOut(part) < STANDS_OUT) return false
  const rings = part.falls <= RINGS
  switch (drum) {
    case 'kick':
      return isKick(part)
    case 'snare':
      return isSnare(part)
    case 'hat': {
      const isShut = isTold(part, 'open hat') && !rings
      return (isShut || isTold(part, 'hat') || isTold(part, 'hat', 'snare')) && isHiss(part)
    }
    case 'open hat':
    case 'cymbal':
      return isTold(part, drum) && rings && isHiss(part)
  }
}

/** What a drum begins with is its own for so long, and after that it is looked at so often and for so long at a time, in seconds. */
const [OWN_SEC, STEP_SEC, LOOK_SEC] = [0.05, 0.01, 0.024]
/** Something else begins where some of the bands come up again by so much and are no softer than so much under the loudest that the drum begins with, in dB. */
const [COMES_UP, SOFTER] = [12, 10]

/**
 * Whether nothing else begins in a stroke, such as a kick a tenth of a second after
 * a hat. Two that are so near to each other can be told as one stroke, and a kit
 * would play the second with the first each time.
 */
export function isByItself(
  sound: OneSound,
  { atSec, endSec }: Pick<StrokeHeard, 'atSec' | 'endSec'>,
): boolean {
  const frames = (sec: number): number => Math.round(sec * sound.sampleRate)
  const from = Math.max(0, frames(atSec - BEFORE_SEC))
  const count = Math.max(0, Math.floor((endSec - LOOK_SEC - from / sound.sampleRate) / STEP_SEC))
  const looks = Array.from({ length: count }, (_, i) =>
    asHeard(levelsAt(sound, from + frames(i * STEP_SEC), frames(LOOK_SEC))),
  )
  const own = Math.round(OWN_SEC / STEP_SEC)
  const least = Math.max(...looks.slice(0, own).map((look) => dbOf(look, ALL))) - SOFTER
  return [UNDER_250, FROM_250_TO_2000, OVER_2000].every((those) => {
    const levels = looks.map((look) => dbOf(look, those))
    return levels.every(
      (db, i) => i < own || db < least || db - Math.min(...levels.slice(0, i)) < COMES_UP,
    )
  })
}

/** What makes a part better than another that is the same drum: that it is told as nothing else, and each dB that it stands out by and is loud. */
const [ALONE, STANDS, LOUD] = [5, 0.3, 0.4]
/** So is each second that it is let ring, each dB of the skin and of the dark of a snare, and each that a hat has less of lows. */
const [RUNG, SKIN, DARK, NO_LOWS] = [10, 0.3, 0.5, 0.5]
/** Up to where more of it makes a part better: how far it stands out, in dB, and how long it is, in seconds. */
const [FAR, LONG_SEC] = [20, 0.3]

/** How good a part is for a drum, beside others that are that drum. */
export function worthOf(drum: KitDrum, part: DrumPart): number {
  const isAlone = isTold(part, drum) ? ALONE : 0
  const stands = STANDS * Math.min(FAR, standsOut(part))
  // What is left of a shut hat after its stroke is the ring of the others.
  const rung = drum === 'hat' ? 0 : RUNG * Math.min(LONG_SEC, part.sec)
  return clearOf(drum, part) + isAlone + stands + LOUD * dbOf(part.begins, ALL) + rung
}

/** How clear a part is of what is no part of its drum: a kick and a snare of a hat, a snare of the lows of a kick, and a hat of the lows that ring on under it. */
function clearOf(drum: KitDrum, part: DrumPart): number {
  switch (drum) {
    case 'kick':
      return Math.min(20, -brightOf(part))
    case 'snare':
      return SKIN * Math.min(15, skinOf(part)) + DARK * Math.min(12, -brightOf(part))
    case 'hat':
    case 'open hat':
    case 'cymbal':
      return Math.min(16, brightOf(part)) + NO_LOWS * Math.min(12, over(part, OVER_2000, UNDER_250))
  }
}
