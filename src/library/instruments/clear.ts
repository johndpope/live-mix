// How far all else in a stroke lies under its own note. In a take that somebody
// plays, the note before a stroke is stopped as the next one is struck, or a
// little later, and what is left of it lies in the first tenth of a second of
// that. A whole chord can ring on under it as well. Played by itself on a key,
// such a stroke has a note in it that nobody has written.
//
// What sounds right before a stroke is known from its lines there, so it is
// followed by those into the stroke. What was struck together with it is told by
// what stands out of its spectrum and goes on as the note itself does: the noise
// of a finger and the high tones of a bar of metal are soon far under that.

import { noteFrequency } from '../../dsp/note-frequency'
import { type Levels, levelsOf } from '../hear/level'
import { peaksIn, type Place, placesIn } from '../hear/places'
import { goesOnBeside, heardAt, shareOf } from './alone'

/** So much of it is looked at, in seconds. Nearly every note that is played on the key has that much of it. */
const FIRST_SEC = 0.55
/** The spectrum is looked at so many times in it. What was struck with it goes on after the noise of the stroke, which is over by then. In seconds. */
const PLACES = 5
const STRUCK_SEC = 0.05
/** What gets softer beside the note by more than so many dB in that time is of its own. */
const FALLS_DB = 12
/** What sounds before it is taken from so many seconds that end so long before it. */
const [BEFORE_SEC, APART_SEC] = [0.19, 0.004]
/** Lines are followed in windows of so many waves of the note, no shorter and no longer than this, in seconds. Half of each lies over the next. */
const WAVES = 10
const [SHORT_SEC, LONG_SEC] = [0.08, 0.16]
/** Only the loudest lines of what was there before are followed, down to 30 dB under the loudest of them. */
const [LINES, SOFT] = [12, 1e-3]
/** A line that lies as near to a partial of the note as so many waves in a window cannot be told from that there. */
const NEAR = 1.6
/** And as near as this, in cents, it is a partial of the note, which was struck before. */
const OWN_CENTS = 35
/** So many partials of the note count. */
const PARTIALS = 8
/** What is not there at all, in dB. */
const NONE = -90

/** The part of a recording that a stroke is, with its note, and where that was struck first, if it is struck there once more. */
export interface Its {
  readonly from: number
  readonly to: number
  readonly note: number
  readonly began?: number
}

/**
 * What is so far under a note, in dB, is no more than what a room leaves of the
 * notes before. A stroke is as good as alone with that.
 */
export const ROOM_DB = -15

/** How loud all else in a stroke is, beside its own note, in dB. */
export interface Rest {
  /** What sounded before it. */
  readonly before: number
  /** What was struck with it, or sounds from somewhere else. */
  readonly beside: number
  /** The two together. */
  readonly all: number
}

/** What sounds in the first half second of a stroke beside its note. `before` are the notes that were struck before it. */
export function restIn(
  mix: Float32Array,
  sampleRate: number,
  { levels, ...its }: Its & { readonly levels: Levels },
  before: readonly number[],
): Rest {
  const own = mix.subarray(its.from, its.to)
  const first = placesIn(own, sampleRate, levels, 0, FIRST_SEC, PLACES)
  // In one that is hardly longer than a place, that is all there is to look at.
  const since = Math.max(0, Math.min(STRUCK_SEC, own.length / sampleRate - BEFORE_SEC))
  const later = placesIn(own, sampleRate, levels, since, FIRST_SEC, PLACES)
  // What rang before its note was struck first has to sound right before the stroke as well.
  const starts = Array.from(new Set([its.from, its.began ?? its.from]))
  const tail = Math.min(...starts.map((began) => tailIn(mix, sampleRate, { ...its, began })))
  const rung = Math.max(tail, shareOf(first, its.note, before).before)
  const beside = besideIn(later, its.note, before)
  return { before: rung, beside, all: 10 * Math.log10(10 ** (rung / 10) + 10 ** (beside / 10)) }
}

/** How loud a note that was struck with another one is beside that, in dB. */
function besideIn(places: readonly Place[], note: number, before: readonly number[]): number {
  const each = places
    .map((place) => shareOf([place], note, before).beside)
    // Where the note itself is gone, nothing is beside it.
    .filter((one) => one < -NONE)
  const falls = (each.at(0) ?? 0) - (each.at(-1) ?? 0)
  if (falls > FALLS_DB) return NONE
  return goesOnBeside(places, note, before)
}

/** How loud what sounded right before a stroke is in its first half second, beside its own note, in dB. */
function tailIn(
  mix: Float32Array,
  sampleRate: number,
  { from, to, note, began = from }: Its,
): number {
  const tone = noteFrequency(note)
  const windowSec = Math.min(LONG_SEC, Math.max(SHORT_SEC, WAVES / tone))
  const window = Math.round(windowSec * sampleRate)
  const end = began - Math.round(APART_SEC * sampleRate)
  const start = Math.max(0, end - Math.round(BEFORE_SEC * sampleRate))
  if (end - start < window) return NONE
  const before = mix.subarray(start, end)
  const levels = levelsOf([before], before.length, sampleRate)
  const place = peaksIn(before, sampleRate, levels, 0, BEFORE_SEC, 1).at(0)
  if (!place) return NONE
  const loudest = place.peaks.reduce((most, { power }) => Math.max(most, power), 0)
  const partialAt = (hz: number): number => Math.max(1, Math.round(hz / tone)) * tone
  const lines = [...place.peaks]
    .sort((a, b) => b.power - a.power)
    .slice(0, LINES)
    .filter(({ hz, power }) => {
      const off = 1200 * Math.log2(hz / partialAt(hz))
      return power > SOFT * loudest && Math.abs(off) > OWN_CENTS
    })
    .map(({ hz }) => ({
      hz,
      power: powerAt(before.subarray(-window), sampleRate, hz) * heardAt(hz),
    }))
  const apart = lines.filter(({ hz }) => Math.abs(hz - partialAt(hz)) > NEAR / windowSec)
  const sumOf = (those: readonly { power: number }[]): number =>
    those.reduce((sum, { power }) => sum + power, 0)
  // Those that lie too near to a partial of the note go the same way as the others.
  const share = sumOf(apart) / sumOf(lines)
  if (!(share > 0)) return NONE
  const until = Math.min(to, from + FIRST_SEC * sampleRate)
  let [tail, own] = [0, 0]
  for (let at = from; at + window <= until; at += window >> 1) {
    const part = mix.subarray(at, at + window)
    for (const { hz, power } of apart) {
      // What rang before gets no louder: a line that does was struck anew.
      const its = Math.min(power, powerAt(part, sampleRate, hz) * heardAt(hz))
      // The first window hardly sees the first moments, in which most of what is stopped there goes.
      tail += at === from ? its + Math.sqrt(its * power) / 2 : its
    }
    for (let n = 1; n <= PARTIALS && n * tone < sampleRate / 2; n += 1)
      own += powerAt(part, sampleRate, n * tone) * heardAt(n * tone)
  }
  if (own === 0) return -NONE
  return Math.max(NONE, 10 * Math.log10(tail / share / own + 1e-12))
}

/** The power of a tone in a stretch, seen through a window that parts it from its neighbours. */
function powerAt(part: Float32Array, sampleRate: number, hz: number): number {
  const [turn, slow] = [(2 * Math.PI * hz) / sampleRate, (2 * Math.PI) / part.length]
  const [cos, sin, slowCos, slowSin] = [
    ...[Math.cos(turn), Math.sin(turn)],
    ...[Math.cos(slow), Math.sin(slow)],
  ]
  let [c, s, wide, high, re, im] = [1, 0, 1, 0, 0, 0]
  for (const value of part) {
    const seen = value * (1 - wide)
    re += seen * c
    im += seen * s
    const next = c * cos - s * sin
    s = s * cos + c * sin
    c = next
    const on = wide * slowCos - high * slowSin
    high = high * slowCos + wide * slowSin
    wide = on
  }
  return (2 * (re * re + im * im)) / (part.length * part.length)
}
