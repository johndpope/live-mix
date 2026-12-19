// The notes of a line that somebody holds, each as long as it is. A bow, a breath
// or a voice can begin so softly that its note is read half a second after it
// began, or in several pieces. It can turn over into its octave on the way, and
// where a bow turns, a second stroke begins in the same note. So each note that
// was read is followed here by its own tones: to where they come up, and on
// through every place at which they are gone or the whole of it is softer.

import { noteFrequency } from '../../dsp/note-frequency'
import { type NoteHeard } from '../playing'
import { type Moment, type Recorded } from './begins'

/** A stroke of a note that is held, from where it begins. */
export interface HeldStroke extends Moment {
  /** Where it goes over into something that nobody read as a note, in seconds. */
  readonly endSec?: number
  /** Whether its note sounded before that: a bow turned there, or the note came back. */
  readonly fromMiddle?: boolean
}

/** It is asked every so many seconds how loud the tones of a note are, and how loud all of it is. */
const STEP_SEC = 0.01
/** They are heard in a copy with about so many samples in a second, up to so many Hz. */
const [COPIED_HZ, HIGH_HZ] = [11_000, 4500]
/** A note is followed by so many of its tones. Its octave has none with an uneven number, and all of those with an even one. */
const [UNEVEN, EVEN, TONES] = [[1, 3, 5, 7, 9], [2, 4], 2]
/** Beside another note only those tell it that lie from so many Hz on, where neighbours are apart, and no nearer to a tone of the other than this share. */
const [LOW_HZ, ALIKE] = [300, 0.03]
/** A tone is heard over so many of its waves, over no fewer and no more seconds than this. */
const [WAVES, SHORTEST_SEC, LONGEST_SEC] = [33, 0.015, 0.1]
/** A note was read in two pieces where these are no further apart than this, in half steps and in seconds. */
const [SAME, NEAR_SEC] = [0.6, 0.3]
/** It goes over from the one before it where they are no further apart than this, in seconds. */
const BESIDE_SEC = 0.5
/** It can begin so long before it was read, and what is found less than this before that was read where it is. In seconds. */
const [EARLY_SEC, READ_SEC] = [2.5, 0.06]
/** It is there where its tones are no more than so many dB softer than usual, and so many louder than what is heard of them in the quietest tenth of the time before. */
const [THERE_DB, UP_DB, QUIETEST] = [40, 6, 0.1]
/** The one before it is over where that is so many dB softer than usual. That can be so many seconds after the next one was read. */
const [OVER_DB, LATER_SEC] = [20, 0.06]
/** In a room that one rings on for long, so it puts a beginning off by no more than so many seconds. */
const PUT_OFF_SEC = 0.1
/** A dip in it is the softest place of so many seconds to either side. How deep it is counts from the loudest places in so many seconds. */
const [DIP_SEC, AROUND_SEC] = [0.12, 0.3]
/** So deep is the dip of a bow that turns, in dB, and so many times as deep as what a vibrato does: in the first case where a stroke was heard there, in the second where none was. */
const TURNS = { heard: [3, 1.5], unheard: [10, 2.5] } as const
/** The next stroke begins where it is no more than so many dB louder than at the bottom of the dip. Over so many seconds from there it is louder by more than that, or nothing began. */
const [BOTTOM_DB, COMES_SEC] = [3, 0.5]
/** Where it comes up by so many dB within so many seconds, somebody struck it anew: no vibrato is so fast, however deep it is. */
const [STRUCK_DB, STRUCK_SEC] = [12, 0.04]
/** It has gone over into something else where its tones are so many dB softer than usual while all of it is not, for so many seconds. */
const [LOST_DB, LOUD_DB, LOST_SEC] = [20, 15, 0.08]
/** It has turned over into its octave where its uneven tones are so many dB softer than usual and lie so many dB under the even ones, for so many seconds. A vibrato moves them as far for a moment, so how far under those they are is taken over so many seconds to either side. */
const [SINKS_DB, UNDER_DB, OVER_SEC, ABOUT_SEC] = [5, 11, 0.2, 0.08]
/** What is left of a note after a dip is a stroke from so many seconds on. */
const STROKE_SEC = 0.2
/** A stroke that is over sooner than this, in seconds, and so many dB softer than the next one, is only the beginning of that. */
const [BEGINS_SEC, SOFTER_DB] = [0.6, 6]

/** The strokes of the notes of a line, and all else that was struck in the recording beside them. */
export function heldIn(
  notes: readonly NoteHeard[],
  moments: readonly Moment[],
  { mix, sampleRate }: Pick<Recorded, 'mix' | 'sampleRate'>,
): readonly HeldStroke[] {
  const copy = copyOf(mix, sampleRate, COPIED_HZ)
  const runs = runsOf(notes)
  const begins = runs.map((run, i) => beginOf(copy, run, runs[i - 1]))
  const heard = moments.filter(({ isStruck }) => isStruck).map(({ atSec }) => atSec)
  const held = runs.flatMap(({ note, sure, toSec }, i) => {
    const untilSec = Math.min(begins[i + 1] ?? Infinity, toSec + NEAR_SEC)
    const strokes = strokesOf(copy, { note, toSec }, [begins[i], untilSec], heard)
    return strokes.map((one): HeldStroke => ({ ...one, notes: [{ note, sure }], isStruck: true }))
  })
  const isInOne = ({ atSec }: Moment): boolean =>
    runs.some(({ fromSec, toSec }, i) => {
      return atSec > Math.min(begins[i], fromSec) - NEAR_SEC && atSec < Math.max(begins[i], toSec)
    })
  const others = moments.filter((one) => !isInOne(one))
  return [...held, ...others].sort((a, b) => a.atSec - b.atSec)
}

/** A note as it was read, its pieces together. */
interface Run {
  readonly note: number
  readonly sure: number
  readonly fromSec: number
  readonly toSec: number
}

function runsOf(notes: readonly NoteHeard[]): readonly Run[] {
  const runs: Run[] = []
  for (const { atSec, endSec, note, sure } of [...notes].sort((a, b) => a.atSec - b.atSec)) {
    const last = runs.at(-1)
    if (last && Math.abs(last.note - note) < SAME && atSec - last.toSec < NEAR_SEC) {
      runs[runs.length - 1] = { ...last, toSec: endSec, sure: Math.max(last.sure, sure) }
    } else runs.push({ note, sure, fromSec: atSec, toSec: endSec })
  }
  return runs
}

/** Where a note begins, in seconds: where its tones come up, and where the one before it is over. */
function beginOf(copy: Copy, run: Run, last: Run | undefined): number {
  const before = last && run.fromSec - last.toSec < BESIDE_SEC ? last : undefined
  const firstSec = Math.max(0, last?.fromSec ?? 0, run.fromSec - EARLY_SEC)
  const own = loudIn(copy, tonesOf(run.note, before?.note), firstSec, run.toSec)
  const readAt = Math.min(own.length - 1, stepsOf(run.fromSec - firstSec))
  const usual = middle(own.subarray(readAt))
  // What is heard of its tones before it is there is the room, or what sounds beside them.
  const quiet = quantile(own.subarray(0, readAt), QUIETEST)
  const there = Math.max(usual - THERE_DB, quiet + UP_DB)
  let at = readAt
  // Where nothing is heard of it yet it was read too soon.
  while (at < own.length - 1 && own[at] < usual - THERE_DB) at += 1
  while (at > 0 && own[at - 1] >= there) at -= 1
  const upSec = firstSec + at * STEP_SEC
  const beginSec = Math.abs(upSec - run.fromSec) > READ_SEC ? upSec : run.fromSec
  if (!before) return beginSec
  const its = loudIn(copy, tonesOf(before.note, run.note), firstSec, run.fromSec + LATER_SEC)
  const loud = middle(its.subarray(0, 1 + stepsOf(before.toSec - firstSec)))
  let over = its.length - 1
  while (over > 0 && its[over] < loud - OVER_DB) over -= 1
  const overSec = firstSec + over * STEP_SEC
  return Math.max(beginSec, Math.min(beginSec + PUT_OFF_SEC, overSec))
}

/** A stroke among those of one note, in steps. */
interface Stretch {
  readonly from: number
  readonly to: number
  /** Whether something else comes after it that nobody read. */
  readonly isLost: boolean
  readonly level: number
}

/** The strokes that a note is made of. A soft one that is over soon is only the beginning of the next. */
function strokesOf(
  copy: Copy,
  { note, toSec }: Pick<Run, 'note' | 'toSec'>,
  [fromSec, untilSec]: readonly [fromSec: number, untilSec: number],
  heard: readonly number[],
): readonly Omit<HeldStroke, 'notes' | 'isStruck'>[] {
  const loud = levelsIn(copy, fromSec, untilSec)
  const own = loudIn(copy, tonesOf(note), fromSec, untilSec)
  const even = loudIn(
    copy,
    EVEN.map((n) => n * noteFrequency(note)),
    fromSec,
    untilSec,
  )
  const lost = lostIn(own, even, loud)
  // It gets softer as well where it ends, and what is lost there does not come back.
  const last = stepsOf(toSec - fromSec - STROKE_SEC)
  const cuts = [
    ...turnsIn(
      loud,
      heard.map((sec) => (sec - fromSec) / STEP_SEC),
    ),
    ...lost.map(({ to }) => to),
  ].filter((at) => at < last)
  // Where nothing at all is heard for a while, each step of that is a dip, and all of them lead to one place.
  const from = [...new Set([0, ...cuts])].sort((a, b) => a - b)
  const all = from.map((at, i): Stretch => {
    const next = from[i + 1] ?? loud.length
    const its = lost.find((each) => each.from > at && each.from < next)
    const to = its?.from ?? next
    return { from: at, to, isLost: its !== undefined, level: middle(loud.subarray(at, to)) }
  })
  const secOf = (step: number): number => fromSec + step * STEP_SEC
  const strokes: Omit<HeldStroke, 'notes' | 'isStruck'>[] = []
  let begins: Stretch | undefined
  all.forEach((one, i) => {
    const next = all[i + 1]
    const isShort = one.to - one.from <= stepsOf(BEGINS_SEC) && !one.isLost
    if (isShort && next && one.level < next.level - SOFTER_DB) {
      begins ??= one
      return
    }
    const { from: first } = begins ?? one
    strokes.push({
      atSec: secOf(first),
      ...(one.isLost && { endSec: secOf(one.to) }),
      ...(first > 0 && { fromMiddle: true }),
    })
    begins = undefined
  })
  return strokes
}

/** Where a bow turns in a note, in steps. `heard` is where strokes were heard. */
function turnsIn(loud: Float64Array, heard: readonly number[]): readonly number[] {
  const [near, wide] = [stepsOf(DIP_SEC), stepsOf(AROUND_SEC)]
  const dips: { readonly at: number; readonly deep: number }[] = []
  for (let at = near; at < loud.length - near; at += 1) {
    if (loud.subarray(at - near, at + near + 1).some((one) => one < loud[at])) continue
    const before = most(loud.subarray(Math.max(0, at - wide), at))
    const after = most(loud.subarray(at, at + wide))
    dips.push({ at, deep: Math.min(before, after) - loud[at] })
  }
  const usual = middle(Float64Array.from(dips, ({ deep }) => deep))
  return dips.flatMap(({ at, deep }) => {
    let next = at
    while (next + 1 < loud.length && loud[next + 1] < loud[at] + BOTTOM_DB) next += 1
    const soon = most(loud.subarray(next, next + stepsOf(STRUCK_SEC) + 1))
    if (soon > loud[at] + STRUCK_DB) return [next]
    const isHeard = heard.some((one) => Math.abs(one - at) < near)
    const [least, times] = TURNS[isHeard ? 'heard' : 'unheard']
    if (deep < least || deep < times * usual) return []
    const comes = middle(loud.subarray(next, next + stepsOf(COMES_SEC)))
    return comes < loud[next] + BOTTOM_DB ? [] : [next]
  })
}

/** Where the tones of a note are gone for a while though something sounds, or sink far under those of its octave, in steps. */
function lostIn(
  own: Float64Array,
  even: Float64Array,
  loud: Float64Array,
): readonly { readonly from: number; readonly to: number }[] {
  const [usual, level] = [middle(own), middle(loud)]
  const beside = meanAbout(
    own.map((its, at) => its - even[at]),
    stepsOf(ABOUT_SEC),
  )
  const isLoud = (at: number): boolean => loud[at] >= level - LOUD_DB
  const gone = longIn(own, LOST_SEC, (its, at) => its <= usual - LOST_DB && isLoud(at))
  const over = longIn(own, OVER_SEC, (its, at) => {
    return its <= usual - SINKS_DB && beside[at] <= -UNDER_DB && isLoud(at)
  })
  return longIn(own, 0, (_, at) =>
    [...gone, ...over].some(({ from, to }) => at >= from && at <= to),
  )
}

/** The stretches of some steps in which something is so for longer than some seconds, each from its first to its last. */
function longIn(
  steps: Float64Array,
  seconds: number,
  isSo: (value: number, at: number) => boolean,
): readonly { readonly from: number; readonly to: number }[] {
  const found: { from: number; to: number }[] = []
  steps.forEach((value, at) => {
    if (!isSo(value, at)) return
    const last = found.at(-1)
    if (last?.to === at - 1) last.to = at
    else found.push({ from: at, to: at })
  })
  return found.filter(({ from, to }) => to - from >= stepsOf(seconds))
}

const stepsOf = (seconds: number): number => Math.max(0, Math.round(seconds / STEP_SEC))

const most = (values: Float64Array): number =>
  values.reduce((top, value) => Math.max(top, value), -Infinity)

/** Each value as the mean of all as near to it as so many steps. */
const meanAbout = (values: Float64Array, near: number): Float64Array =>
  values.map((_, at) => {
    const those = values.subarray(Math.max(0, at - near), at + near + 1)
    return those.reduce((sum, value) => sum + value, 0) / those.length
  })

/** The value that a share of some others lies under. */
const quantile = (values: Float64Array, share: number): number =>
  values
    .slice()
    .sort()
    .at(Math.floor(share * values.length)) ?? -Infinity
const middle = (values: Float64Array): number => quantile(values, 1 / 2)

// --- How loud a note is by itself -----------------------------------------------------------

/** A recording with fewer samples in it, which is all that low tones take. */
interface Copy {
  readonly samples: Float32Array
  readonly rate: number
}

/** A recording with about `hz` samples in a second, each the mean of those that it stands for. */
export function copyOf(mix: Float32Array, sampleRate: number, hz: number): Copy {
  const every = Math.max(1, Math.floor(sampleRate / hz))
  const samples = Float32Array.from({ length: Math.floor(mix.length / every) }, (_, i) => {
    let sum = 0
    for (let n = 0; n < every; n += 1) sum += mix[i * every + n]
    return sum / every
  })
  return { samples, rate: sampleRate / every }
}

/** The tones that tell a note from its octave, and from another one that sounds right before it or after it. */
function tonesOf(note: number, other?: number): readonly number[] {
  const all = UNEVEN.map((n) => n * noteFrequency(note)).filter((hz) => hz < HIGH_HZ)
  const alone = all.filter((hz) => {
    if (other === undefined) return true
    const its = hz / noteFrequency(other)
    return hz >= LOW_HZ && Math.abs(its / Math.max(1, Math.round(its)) - 1) > ALIKE
  })
  return (alone.length > 0 ? alone : all).slice(0, TONES)
}

/** How loud some tones are together from step to step between two seconds, in dB. */
function loudIn(
  { samples, rate }: Copy,
  tones: readonly number[],
  fromSec: number,
  toSec: number,
): Float64Array {
  const powers = new Float64Array(Math.max(1, stepsOf(toSec - fromSec)))
  for (const hz of tones) {
    const size = Math.round(Math.min(LONGEST_SEC, Math.max(SHORTEST_SEC, WAVES / hz)) * rate)
    const turn = (2 * Math.PI * hz) / rate
    const seen = Float64Array.from({ length: size }, (_, i) => {
      return (1 - Math.cos((2 * Math.PI * (i + 0.5)) / size)) / size
    })
    const [cos, sin] = [Math.cos, Math.sin].map((wave) => seen.map((by, i) => by * wave(turn * i)))
    for (let n = 0; n < powers.length; n += 1) {
      const first = Math.round((fromSec + n * STEP_SEC) * rate) - (size >> 1)
      let [re, im] = [0, 0]
      for (let i = Math.max(0, -first); i < size && first + i < samples.length; i += 1) {
        re += samples[first + i] * cos[i]
        im += samples[first + i] * sin[i]
      }
      powers[n] += re * re + im * im
    }
  }
  return powers.map(inDb)
}

/** How loud all of it is from step to step, in dB. */
function levelsIn({ samples, rate }: Copy, fromSec: number, toSec: number): Float64Array {
  const count = Math.max(1, stepsOf(Math.min(toSec, samples.length / rate) - fromSec))
  const wide = Math.round(1.5 * STEP_SEC * rate)
  return Float64Array.from({ length: count }, (_, n) => {
    const at = Math.round((fromSec + (n + 0.5) * STEP_SEC) * rate)
    const those = samples.subarray(Math.max(0, at - wide), at + wide)
    return inDb(those.reduce((sum, x) => sum + x * x, 0) / (2 * wide))
  })
}

const inDb = (power: number): number => 10 * Math.log10(power + 1e-14)
