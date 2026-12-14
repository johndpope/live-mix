// What a thing does when it is touched: it rings in its modes, each a tone
// that dies away at its own pace. How fast each dies against how high it is
// is what tells wood from glass, so the modes are worked out by whoever knows
// the material, and only rung here.
//
// The touch is a push with a length. A mode that swings several times while
// the push lasts is pushed back and forth and hardly set going, which is why
// a soft hand makes a dull sound: that follows from the arithmetic here, and
// nobody has to filter anything.

import { type Span } from './curves'
import { remembered } from './filters'
import { type Chance } from './noise'

/** One tone a thing rings in. */
export interface Mode {
  readonly hz: number
  /** How strongly it is set going: what a push of 1 with no length gives it. */
  readonly level: number
  /** Seconds until it has fallen 60 dB. */
  readonly ring: number
  /** Where it is heard from, -1 to 1 (0). */
  readonly side?: number
}

/** A left and a right. */
export type Sides = readonly [Float32Array, Float32Array]
/** One channel, or a left and a right. */
export type Channels = readonly [Float32Array] | Sides

/** The natural logarithm of 1000: what 60 dB is to something that dies away. */
const SIXTY_DB = Math.log(1000)
/** A mode is dropped where it is this far under what the strongest begins with. */
const GONE_DB = 75
/** One over this share of the rate is not rung. */
const HIGHEST = 0.46
/** Frames between two looks at whether a mode still rings. */
const LOOK = 4096

/**
 * A push into `drive` at a frame, `seconds` long, worth `strength` in all. It
 * swells and ebbs, as a touch does. `grit` is how rough the two surfaces are:
 * at 1 the push is as much noise as push.
 */
export function touch(
  drive: Float32Array,
  span: Span,
  at: number,
  seconds: number,
  strength: number,
  grit?: { readonly amount: number; readonly chance: Chance },
): void {
  const count = Math.max(1, Math.ceil(seconds * span.rate))
  const first = Math.round(at)
  // A squared sine over `count` frames sums to half of them, and to 1 for a single one.
  const each = count === 1 ? strength : (2 * strength) / count
  for (let i = 0; i < count; i += 1) {
    let place = first + i
    if (span.round) place %= drive.length
    else if (place >= drive.length) return
    const swell = count === 1 ? 1 : Math.sin((Math.PI * (i + 0.5)) / count) ** 2
    const rough = grit ? 1 + grit.amount * (4 * grit.chance() - 2) : 1
    drive[place] += each * swell * rough
  }
}

/**
 * Every mode of `modes` set going by what is in `drive`, for as long as
 * `span`. One channel when no mode has a side. In a loop each rings on over
 * the join, however long it rings, as if it had always gone round. `bend`
 * gives what all pitches are multiplied by so many seconds in. It is for a
 * sound that ends: what is bent does not go round.
 */
export function ringing(
  drive: Float32Array,
  modes: readonly Mode[],
  span: Span,
  bend?: (seconds: number) => number,
): Channels {
  const left = new Float32Array(span.frames)
  const wide = modes.some((mode) => (mode.side ?? 0) !== 0)
  const right = wide ? new Float32Array(span.frames) : undefined
  let driven = Math.min(drive.length, span.frames)
  while (driven > 0 && drive[driven - 1] === 0) driven -= 1
  const strongest = modes.reduce((most, { level }) => Math.max(most, Math.abs(level)), 0)
  for (const mode of modes) {
    const { level, hz, ring, side = 0 } = mode
    if (level === 0 || hz <= 0 || hz > HIGHEST * span.rate) continue
    const [l, r] = gains(side)
    const fallen = GONE_DB + 20 * Math.log10(Math.abs(level) / strongest)
    const heard = Math.ceil((ring * span.rate * Math.max(0, fallen)) / 60) + 2
    if (bend) ringBent(drive, driven, mode, span, bend, heard, left, l, right, r)
    else ringStill(drive, driven, mode, span, heard, left, l, right, r)
  }
  return right ? [left, right] : [left]
}

/** The two gains of a side: together as strong wherever it is. */
export function gains(side: number): readonly [number, number] {
  const angle = ((Math.min(1, Math.max(-1, side)) + 1) * Math.PI) / 4
  return [Math.SQRT2 * Math.cos(angle), Math.SQRT2 * Math.sin(angle)]
}

/**
 * A resonance of two poles: each frame is worked out from the two before it.
 * What `drive` does to it is heard one frame later, so a ring begins at zero.
 */
function ringStill(
  drive: Float32Array,
  driven: number,
  { hz, level, ring }: Mode,
  { rate, frames, round }: Span,
  heard: number,
  left: Float32Array,
  l: number,
  right: Float32Array | undefined,
  r: number,
): void {
  const turn = (2 * Math.PI * hz) / rate
  const fall = Math.exp(-SIXTY_DB / Math.max(1, ring * rate))
  const a = 2 * fall * Math.cos(turn)
  const b = -fall * fall
  const push = level * Math.sin(turn)
  let one = 0
  let two = 0
  if (round) {
    // What it holds at the end is what was done to it within the time it rings.
    for (let i = Math.max(0, frames - heard); i < frames; i += 1) {
      const y = a * one + b * two + (i < driven ? push * drive[i] : 0)
      two = one
      one = y
    }
    ;[one, two] = roundState(one, two, turn, fall, frames)
  }
  for (let start = 0; start < driven; start += LOOK) {
    for (let i = start, stop = Math.min(driven, start + LOOK); i < stop; i += 1) {
      const y = a * one + b * two + push * drive[i]
      two = one
      one = y
      left[i] += l * y
      if (right) right[i] += r * y
    }
    one = remembered(one)
    two = remembered(two)
  }
  // After the last touch nothing is pushed any more: the same without asking.
  const end = round ? frames : Math.min(frames, driven + heard)
  for (let i = driven; i < end; i += 1) {
    const y = a * one + b * two
    two = one
    one = y
    left[i] += l * y
    if (right) right[i] += r * y
  }
}

/**
 * What a resonance holds at the start of a loop when it has gone round for
 * ever, from what one round alone leaves in it. What it held before that
 * round is still there at the end of it, `frames` later and so much smaller:
 * two equations for two numbers, where going round again and again would need
 * as many rounds as the ring is long.
 */
function roundState(
  one: number,
  two: number,
  turn: number,
  fall: number,
  frames: number,
): [number, number] {
  const answer = (n: number): number => (fall ** n * Math.sin((n + 1) * turn)) / Math.sin(turn)
  const a = 2 * fall * Math.cos(turn)
  const b = -fall * fall
  // What a state (one, two) has become `n + 1` frames on.
  const fromOne = (n: number): number => a * answer(n) + b * answer(n - 1)
  const fromTwo = (n: number): number => b * answer(n)
  const m11 = 1 - fromOne(frames - 1)
  const m12 = -fromTwo(frames - 1)
  const m21 = -fromOne(frames - 2)
  const m22 = 1 - fromTwo(frames - 2)
  const over = m11 * m22 - m12 * m21
  return [(one * m22 - two * m12) / over, (two * m11 - one * m21) / over]
}

/** Frames over which a bent pitch is taken as still. */
const BEND_STEP = 16

/** The same with a pitch that moves: a pointer that is turned, by a little more or less as it goes. */
function ringBent(
  drive: Float32Array,
  driven: number,
  { hz, level, ring }: Mode,
  { rate, frames }: Span,
  bend: (seconds: number) => number,
  heard: number,
  left: Float32Array,
  l: number,
  right: Float32Array | undefined,
  r: number,
): void {
  const fall = Math.exp(-SIXTY_DB / Math.max(1, ring * rate))
  const end = Math.min(frames, driven + heard)
  let x = 0
  let y = 0
  for (let start = 0; start < end; start += BEND_STEP) {
    const now = Math.min(HIGHEST * rate, hz * bend(start / rate))
    const turn = (2 * Math.PI * now) / rate
    const cos = fall * Math.cos(turn)
    const sin = fall * Math.sin(turn)
    const stop = Math.min(end, start + BEND_STEP)
    for (let i = start; i < stop; i += 1) {
      const turned = x * cos - y * sin
      y = x * sin + y * cos
      x = turned + (i < driven ? level * drive[i] : 0)
      left[i] += l * y
      if (right) right[i] += r * y
    }
  }
}

/**
 * One tone that dies away, laid into `into` from a frame on, round its end in
 * a loop: a drop, a bubble, a pebble. `rise` is what its pitch has become a
 * times over by the end, as of a bubble that nears the surface.
 *
 * Each costs as many frames as it rings. Where they come by the thousand and
 * are the same few dozen stones, `touch` each stone as often as it is hit and
 * let `ringing` ring it: that costs the same however often.
 */
export function ping(into: Channels, span: Span, at: number, mode: Mode, rise = 1): void {
  const { rate, round } = span
  const { hz, ring, side = 0 } = mode
  const [left, right] = into
  if (hz <= 0 || hz * Math.max(1, rise) > HIGHEST * rate) return
  const [l, r] = right ? gains(side) : [1, 0]
  const length = Math.ceil((ring * rate * GONE_DB) / 60)
  const fall = Math.exp(-SIXTY_DB / Math.max(1, ring * rate))
  const first = Math.round(at)
  const frames = round ? length : Math.min(length, left.length - first)
  let place = first % left.length
  let turn = (2 * Math.PI * hz) / rate
  if (rise === 1) {
    pingStill(left, right, place, frames, mode.level, turn, fall, l, r)
    return
  }
  const up = rise ** (BEND_STEP / length)
  let x = mode.level
  let y = 0
  for (let start = 0; start < frames; start += BEND_STEP, turn *= up) {
    const cos = fall * Math.cos(turn)
    const sin = fall * Math.sin(turn)
    const stop = Math.min(frames, start + BEND_STEP)
    for (let i = start; i < stop; i += 1) {
      left[place] += l * y
      if (right) right[place] += r * y
      const turned = x * cos - y * sin
      y = x * sin + y * cos
      x = turned
      place += 1
      if (place === left.length) place = 0
    }
  }
}

/** The same at a pitch that stands still, as nearly all of them do: each frame from the two before it, which is half the work. */
function pingStill(
  left: Float32Array,
  right: Float32Array | undefined,
  first: number,
  frames: number,
  level: number,
  turn: number,
  fall: number,
  l: number,
  r: number,
): void {
  const a = 2 * fall * Math.cos(turn)
  const b = -fall * fall
  let one = 0
  // What it would have been a frame before it began at nothing.
  let two = (-level * Math.sin(turn)) / fall
  let place = first
  for (let i = 0; i < frames; i += 1) {
    left[place] += l * one
    if (right) right[place] += r * one
    const y = a * one + b * two
    two = one
    one = y
    place += 1
    if (place === left.length) place = 0
  }
}
