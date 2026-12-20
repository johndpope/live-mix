// The figures of a whole sound, as a report keeps them.

import { type Measurement } from '../../analysis'
import { HOP_SEC, loudnessOf } from '../piece/series'
import { weightAt } from './ear'
import { type SoundMeasures } from './measure'
import { rounded, roundedOr } from './say'
import { type Report, type WholeReport } from './types'

/** Into how many stretches a sound is cut that has no sections, and how short one can be. */
const STRETCHES = 12
const SHORTEST_STRETCH = 1
/** The decibels an even mix falls with each octave, up from its low end. */
const FALLS = 4.5
/** How far the sides are said to lie over a middle with nothing in it, and a side over an empty one, in dB: no number is far enough. */
export const NO_MIDDLE = 200

export function wholeOf(measures: SoundMeasures): WholeReport {
  const { whole, lean, loudest, silence } = measures
  return {
    seconds: rounded(whole.seconds, 3),
    sampleRate: whole.sampleRate,
    channels: whole.channels,
    loudness: roundedOr(whole.integratedLufs),
    loudest: roundedOr(loudest),
    momentary: roundedOr(whole.maxMomentaryLufs),
    peak: roundedOr(whole.truePeakDbtp),
    range: roundedOr(whole.loudnessRangeLu),
    width: widthOf(whole),
    lean: lean === null ? null : rounded(Math.max(-NO_MIDDLE, Math.min(NO_MIDDLE, lean))),
    balance: balanceOf(measures),
    silence: [rounded(silence[0], 2), rounded(silence[1], 2)],
  }
}

/** How strong the sides are beside the middle. Where one side is the other upside down there is no middle. */
const widthOf = ({ widthDb, correlation }: Measurement): number | null =>
  widthDb === null && (correlation ?? 0) < 0 ? NO_MIDDLE : roundedOr(widthDb)

/** What an even mix is at a frequency, and so many steps of one octave through all that is heard. */
const SLOPE = FALLS / (10 * Math.log10(2))
const evenAt = (hz: number): number => hz ** -SLOPE
const STEPS = 24

/** The power of an even mix from one frequency to another, as it is or as the ear weighs it. */
function evenFrom(from: number, to: number, weight: (hz: number) => number): number {
  const steps = Math.ceil(Math.log2(to / from) * STEPS)
  const ratio = (to / from) ** (1 / steps)
  let sum = 0
  for (let n = 0; n < steps; n += 1) {
    const hz = from * ratio ** (n + 0.5)
    sum += evenAt(hz) * weight(hz) * hz * Math.log(ratio)
  }
  return sum
}

/** How far each band lies from where an even mix has it that is as loud. */
function balanceOf({ whole, power }: SoundMeasures): (number | null)[] {
  const { bands, channels }: Measurement = whole
  const heard = power.reduce((sum, each) => sum + each, 0) / power.length
  const asLoud = heard / evenFrom(bands[0].fromHz, bands[bands.length - 1].toHz, weightAt)
  return bands.map(({ fromHz, toHz, levelDbfs }) => {
    if (levelDbfs === null || heard === 0) return null
    const even = asLoud * evenFrom(fromHz, toHz, () => 1)
    return roundedOr(levelDbfs + 10 * Math.log10(channels / even))
  })
}

/** How loud each stretch of a sound with no sections is. None for a short one. */
export function stretchesOf({ power, whole }: SoundMeasures): NonNullable<Report['stretches']> {
  const count = Math.min(STRETCHES, Math.floor(whole.seconds / SHORTEST_STRETCH))
  if (count < 2) return []
  return Array.from({ length: count }, (_, n) => {
    const startSec = (n * whole.seconds) / count
    const [from, to] = [startSec, startSec + whole.seconds / count].map((sec) =>
      Math.round(sec / HOP_SEC),
    )
    return {
      startSec: rounded(startSec, 2),
      loudness: roundedOr(loudnessOf(power, from, Math.min(power.length, to))),
    }
  })
}
