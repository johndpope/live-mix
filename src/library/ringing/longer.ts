// How the notes of a recording that stops go on, read from a longer recording of
// the same string: a sampled piano has its loud notes short and its soft ones
// long. Nothing of the longer one is heard. It is much softer, and turned up as
// far as its notes have to be, its hiss and all else that was in the room would
// come in with them. What is taken from it is how each of its notes gets softer
// and beats, moment for moment, for as long as it stands over that hiss.

import { Fft } from '../../core/devices/native/cleanup/fft'
import { type Channels, framesOf } from './measures'
import { type Clock, type Course, diesBy } from './notes'
import { type Moments, type Note, SOON, type Stretch, sumOf } from './notes'
import { type Partial, partialsIn, spectrumReader, windowOf } from './partials'

/** The longer one goes on for so many seconds at least. */
const LEAST_MORE_SEC = 0.5
/**
 * Notes of the two that are no further apart than this, in cents, can be the
 * same one. How far most of them are is how far the two are out of tune, and
 * those that are as far apart as that, but for so much, are the same.
 */
const NEAR_CENTS = 60
const AGREE_CENTS = 1.5
const SAME_CENTS = 12
/** The notes that both have are this share of the one that stops at least, all of them added up as large as they are. */
const SAME_SHARE = 0.5
/** It is read in stretches of this length, so many of which begin within one. Two strings that beat eight times a second still do so then. */
const READ_SEC = 0.17
const WITHIN = 8
/** A note stands over the hiss while its power is so many times the least there is about it, on the whole of so many seconds. */
const OVER_HISS = 50
const ON_THE_WHOLE_SEC = 1
/** How fast it was dying when it went under is read from so many seconds before. */
const DYING_SEC = 2
/** The most that the power of one side is turned up over that of all of them. */
const MOST_SIDE = 4

/** A longer recording, in as many channels as the one that stops. */
export interface Longer {
  readonly channels: Channels
  readonly rate: number
  /** The frame that it speaks at, and the one at which it is over, or stops as well. */
  readonly speaks: number
  readonly end: number
  /** How many of its frames go by for one of the other, as their keys and rates have it. */
  readonly pace: number
}

/** What there is to know of the recording that stops. */
export interface Stopping extends Moments, Stretch {
  readonly rate: number
  /** The frame that it speaks at. */
  readonly speaks: number
  /** How many frames about each moment its notes were read from. */
  readonly size: number
  /** What none of its notes is under, in turns a frame. */
  readonly lowest: number
  /** What they die by, and the least that one of them does so. */
  readonly clock: Clock
  readonly slowest: number
}

/** A note of the longer one at every moment that it is read at: the two parts of how large each side is and where in its turn, and the power of all. */
interface Heard {
  readonly re: readonly Float32Array[]
  readonly im: readonly Float32Array[]
  readonly powers: Float64Array
}

/**
 * How each side of each note of a recording goes on, as the same note of a
 * longer one does. Undefined for a note that the longer one lacks, or that has
 * gone under in it by then, and for all of them where it is not of the same
 * string, or is over.
 */
export function coursesOf(
  notes: readonly Note[],
  longer: Longer,
  { rate, speaks, last, apart, from, end, size, lowest, clock, slowest }: Stopping,
): readonly (readonly Course[] | undefined)[] {
  const { channels, pace } = longer
  const middle = longer.speaks + (last - speaks) * pace
  if (longer.end - middle < LEAST_MORE_SEC * longer.rate) return []
  const own = framesOf(size / rate, longer.rate)
  const others = partialsIn(spectrumReader(own).powers(channels, middle), lowest / pace)
  const fellows = fellowsOf(notes, others, pace)

  // Its moments, in its own frames and in those of the one that stops: from before that one is left up to the end of either.
  const read = Math.min(own, framesOf(READ_SEC, longer.rate))
  const hop = read / WITHIN
  const every = hop / pace
  const before = Math.ceil(Math.max(last - from, SOON * apart) / every)
  const ahead = Math.ceil((ON_THE_WHOLE_SEC * longer.rate) / hop)
  const asked = before + Math.ceil((end - last) / every) + 1
  const there = before + Math.floor((longer.end - read / 2 - middle) / hop)
  const moments = Math.min(asked + ahead, there)
  const heard = heardAt(channels, fellows, read, { first: middle - before * hop, hop, moments })
  const frameAt = (j: number): number => last + (j - before) * every
  const soon = Array.from({ length: SOON }, (_, n) => before - Math.round((n * apart) / every))

  return heard.map((one, i) => {
    const fellow = fellows[i]
    if (!one || !fellow) return undefined
    const { re, im, powers } = one
    const under = OVER_HISS * fellow.hiss * (read / own)
    let gone = before
    while (gone < moments - 1 && meanOf(powers.subarray(gone, gone + ahead)) > under) gone += 1
    if (gone === before) return undefined
    const since = Math.max(0, gone - Math.round((DYING_SEC * longer.rate) / hop))
    const ticks = Array.from({ length: gone - since }, (_, j) => clock(frameAt(since + j)))
    const dies = Math.max(slowest, diesBy([...powers.subarray(since, gone)], ticks))

    // As loud as it was at the same moments, on each side.
    const ours = re.map((_, side) => sumOf(soon.map((_, n) => notes[i].powers[n][side])))
    const theirs = re.map((_, side) => sumOf(soon.map((j) => re[side][j] ** 2 + im[side][j] ** 2)))
    const most = (MOST_SIDE * sumOf(ours)) / sumOf(theirs)
    return re.map((x, side) => {
      const y = im[side]
      const louder = theirs[side] > 0 ? Math.sqrt(Math.min(most, ours[side] / theirs[side])) : 0
      // It is where the other is in its turn when that is read for the last time.
      const turn = notes[i].turns[side] - Math.atan2(y[before], x[before])
      const [cos, sin] = [louder * Math.cos(turn), louder * Math.sin(turn)]
      const course = { re: new Float32Array(asked + 1), im: new Float32Array(asked + 1) }
      for (let j = 0; j <= asked; j += 1) {
        const at = Math.min(j, gone)
        const softer = Math.exp(-dies * (clock(frameAt(j)) - clock(frameAt(at))))
        course.re[j] = softer * (x[at] * cos - y[at] * sin)
        course.im[j] = softer * (x[at] * sin + y[at] * cos)
      }
      return { first: frameAt(0), every, ...course }
    })
  })
}

const meanOf = (values: Float64Array): number =>
  values.reduce((sum, value) => sum + value, 0) / values.length

/** The note of the longer one that each is the same as. None is where most of what sounds in the one has no fellow in the other. */
function fellowsOf(
  notes: readonly Note[],
  others: readonly Partial[],
  pace: number,
): (Partial | undefined)[] {
  const apart = ({ pitch }: Note, other: Partial): number =>
    1200 * Math.log2(pitch / (other.pitch * pace))
  const near = notes.flatMap((note) =>
    others.map((other) => apart(note, other)).filter((cents) => Math.abs(cents) < NEAR_CENTS),
  )
  let most: readonly number[] = []
  for (const cents of near) {
    const agree = near.filter((other) => Math.abs(other - cents) < AGREE_CENTS)
    if (agree.length > most.length) most = agree
  }
  const off = sumOf(most) / most.length
  const fellows = notes.map((note) =>
    others.find((other) => Math.abs(apart(note, other) - off) < SAME_CENTS),
  )
  const now = notes.map(({ powers }) => Math.sqrt(sumOf(powers[0])))
  const found = sumOf(now.filter((_, i) => fellows[i]))
  return found > SAME_SHARE * sumOf(now) ? fellows : notes.map(() => undefined)
}

/** These notes of a recording at so many moments, from frame `first` on, each read from `size` frames about it. */
function heardAt(
  channels: Channels,
  notes: readonly (Partial | undefined)[],
  size: number,
  {
    first,
    hop,
    moments,
  }: { readonly first: number; readonly hop: number; readonly moments: number },
): (Heard | undefined)[] {
  const heard = notes.map(
    (note) =>
      note && {
        re: channels.map(() => new Float32Array(moments)),
        im: channels.map(() => new Float32Array(moments)),
        powers: new Float64Array(moments),
      },
  )
  const [fft, window] = [new Fft(size), windowOf(size)]
  const [re, im] = [new Float64Array(size), new Float64Array(size)]
  for (let j = 0; j < moments; j += 1) {
    const middle = Math.round(first + j * hop)
    // Two sides go through one transform, each in a part of its own.
    for (let side = 0; side < channels.length; side += 2) {
      const [left, right] = [channels[side], channels.at(side + 1)]
      for (let i = 0; i < size; i += 1) {
        const at = middle - size / 2 + i
        re[i] = window[i] * (left[at] ?? 0)
        im[i] = window[i] * (right?.[at] ?? 0)
      }
      fft.forward(re, im)
      notes.forEach((note, n) => {
        const one = heard[n]
        if (!note || !one) return
        const [k, l] = [Math.round(note.pitch * size), size - Math.round(note.pitch * size)]
        const turned = 2 * Math.PI * ((note.pitch * middle) % 1)
        const [cos, sin] = [Math.cos(turned), Math.sin(turned)]
        const put = (at: number, a: number, b: number): void => {
          one.re[at][j] = a * cos + b * sin
          one.im[at][j] = b * cos - a * sin
          one.powers[j] += a * a + b * b
        }
        put(side, (re[k] + re[l]) / 2, (im[k] - im[l]) / 2)
        if (right) put(side + 1, (im[k] + im[l]) / 2, (re[l] - re[k]) / 2)
      })
    }
  }
  return heard
}
