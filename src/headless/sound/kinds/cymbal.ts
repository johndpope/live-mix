// A cymbal is struck. It rings in hundreds of tones at once, and none of them
// is a note: where a bell has a dozen, far apart, a round plate of bronze has
// one every ten or fifteen hertz, as far up as anybody hears. What makes it a
// cymbal and not a noise is how unevenly those are set going. A few stand over
// their neighbours, whole stretches lie under theirs, and so it has hills and
// valleys that stay where they are while all of it dies away.
//
// The figures below are measured of such plates, and rounded. The click of a
// stick is over within a hundredth of a second. It reaches from the wood of the
// stick, at 150 Hz, as far up as anybody hears, and what is left when it is over
// is about 10 dB under it. From there on the highs are gone soonest: at 10 kHz it
// takes a second and a half to fall by 60 dB, and at 1 kHz five or more. A crash
// does not have its highs at the stroke. A plate that was struck hard hands them
// on from tone to tone, so they are loudest a tenth of a second later, and there
// are more of them the harder it was.
//
// No two strokes land on one spot. Each tone has places on the plate where it is
// strong and others where it lies still, so every stroke has another share of
// each of them.

import {
  between,
  type Chance,
  type Channels,
  lay,
  type Mode,
  ringing,
  type Sides,
  type Span,
  touch,
} from '../shape'
import { linesOf, plate, type PlateStroke, type PlateTone, type Pushed } from '../shapes/plate'
import { amount, defineKind, word } from './kind'

/** Where the lines below say how much: even by octaves from one of these to the next, and level beyond them. */
const HERTZ = [100, 200, 400, 700, 1000, 2000, 3000, 5000, 8000, 12_000, 17_000, 22_000]

/** Something that is another at each of those. A level is in dB, for a third of an octave. */
type Line = readonly number[]

/** What a cymbal does where it is struck. */
interface Place {
  /** What the stroke sets going at once. */
  readonly now: Line
  /** What that hands on to, most of it in so many seconds. */
  readonly later?: Line
  readonly rise: number
  /** The stick on it. */
  readonly click: Line
  /** Seconds to fall by 60 dB. */
  readonly ring: Line
  /** How much more there is of it for a touch than for a full stroke, beside being weaker. */
  readonly soft: Line
  /** How much more there is of the click for a touch than for a full stroke, beside being weaker, in dB. */
  readonly clicks: number
  /** How much of it is haze, 0 to 1: what lies so close together that nobody hears a tone in it. */
  readonly haze: Line
  /** How unlike each other its tones are, from 0 for all alike. */
  readonly uneven: Line
  /** How high its hills are, in dB. */
  readonly hills: number
  /** How far from each other two strokes land, from 0 for the same spot to 1 for anywhere. */
  readonly strays: number
  /** How close its tones lie: the closer the thinner it is. */
  readonly thin: number
}

const PLACES: Readonly<Record<'bow' | 'bell' | 'edge', Place>> = {
  // The tip of a stick on the bow: a ping of no pitch over a wash.
  bow: {
    now: [-46, -43, -18, -19, -20, -16, -14, -14, -11, -9, -13, -27],
    rise: 0.03,
    click: [-18, -10, -6, -6, -5, -2, 2, 3, 6, 8, 6, -1],
    ring: [5, 5, 5, 5, 5, 5, 3.7, 1.9, 1.6, 1.3, 1, 0.6],
    soft: [6, 7, 6, 2, 1, 0, -0.5, -2, -4, -8, -10, -12],
    clicks: -4,
    haze: [0, 0, 0, 0, 0.05, 0.12, 0.15, 0.2, 0.25, 0.35, 0.5, 1],
    uneven: [0.35, 0.35, 0.35, 0.45, 0.5, 0.75, 0.85, 0.45, 0.3, 0.3, 0.3, 0.3],
    hills: 8,
    strays: 0.95,
    thin: 0.9,
  },
  // The shoulder of a stick on the bell: fewer of them, and stronger.
  bell: {
    now: [-50, -38, -31, -38, -36, -10.5, -9, -10.5, -12, -11.5, -18, -32],
    rise: 0.03,
    click: [-18, -14, -12, -12, -10, -3, -1, 0, 3, 3, 0, -8],
    ring: [5, 5, 5, 5, 5.5, 5.5, 4.3, 2.6, 1.7, 1.3, 1, 0.6],
    soft: [6, 8, 8, 6, 3, 0, -1, -2, -4, -6, -8, -10],
    clicks: 1,
    haze: [0, 0, 0, 0, 0.05, 0.12, 0.15, 0.2, 0.25, 0.35, 0.5, 1],
    uneven: [0.5, 0.5, 0.5, 0.6, 0.7, 1.1, 1.2, 0.5, 0.3, 0.3, 0.3, 0.3],
    hills: 8,
    strays: 0.8,
    thin: 0.9,
  },
  // The shoulder of a stick on the edge, which sets all of it going.
  edge: {
    now: [-36, -26, -7, -14, -18, -21, -20.5, -22.5, -24.5, -25.5, -28, -44],
    later: [-26, -26, -24, -20, -17, -10, -3.5, -2.5, -11.5, -18, -25, -45],
    rise: 0.075,
    click: [-17, -16, -16, -19, -18.5, -16, -13, -11, -9, -9, -11, -17],
    ring: [3.5, 4, 4.5, 5, 6.5, 7.5, 6, 4.4, 2.9, 2.1, 1.5, 1],
    soft: [3, 4, 4, 1, 0, -1, -2, -3, -3, -3, -4, -6],
    clicks: 7,
    haze: [0, 0, 0, 0, 0.05, 0.12, 0.12, 0.15, 0.2, 0.3, 0.5, 1],
    uneven: [1, 1, 1, 1.1, 1.1, 1.1, 1.1, 0.75, 0.5, 0.5, 0.5, 0.5],
    hills: 5.5,
    strays: 0.95,
    thin: 1.8,
  },
}

/** How much of that height its hills have, by where they lie. */
const HILLY: Line = [1, 1, 1, 1, 1, 1, 0.9, 0.7, 0.45, 0.4, 0.4, 0.4]
/** How wide a hill is, in steps of pitch as an ear takes them. */
const WIDE = 115
/** How far the time a tone rings may be from what is usual there, in octaves. High up it is less, or the last one left would whistle. */
const APART: Line = [0.2, 0.2, 0.2, 0.2, 0.2, 0.25, 0.3, 0.2, 0.12, 0.1, 0.1, 0.1]

/** The tones go up to here, in hertz. Over that all of it is haze. */
const TONES_TO = 17_500
/** Nothing is heard of it over this. */
const HIGHEST = 23_000
/** How much less a touch hands on than a full stroke, beside being weaker, in dB. */
const HANDED = -13
/** Mallets on it in a second, as two hands roll. */
const ROLLED = 12.5
/** What the first of them is of the last. */
const FIRST = 0.03
/** Seconds that a hand takes to close on it, and in which it then falls to a third. */
const CLOSES_SEC = 0.012
const HELD_SEC = 0.028

export const cymbal = defineKind({
  about: 'A cymbal is struck: a ping over a wash, a crash that opens up, a roll that swells.',
  handles: {
    where: word('where it is struck', 'a place', ['bow', 'bell', 'edge'], 'bow'),
    size: amount('from a splash to a large ride', 0.7),
    strength: amount('how hard it is struck. A soft stroke is darker', 0.7),
    hardness: amount('of what strikes it, from a felt mallet to a stick', 1),
    ring: amount('from held still to free to ring', 0.5),
    wash: amount('how much goes on under the click, from little to much', 0.5),
    roll: amount('how long two mallets roll on it, from nothing to full. 0 is one stroke', 0, {
      most: 30,
      unit: 'seconds',
    }),
    choke: amount('how long until a hand stops it. 0 is never', 0, { most: 30, unit: 'seconds' }),
  },
  lasts: 'rings out',
  width: () => 0.6,
  attack: 0.0005,
  air: 0.2,
  // It is one plate, whoever strikes it and however often.
  detune: 0,
  ringsOn: true,
  async make({ take, span, shift, chance, fixed, breathe }) {
    const { where, hardness, roll, choke } = take
    const body = bodyOf(PLACES[where], take, span.rate, shift, fixed)
    const { strength: full } = take
    const strokes = roll > 0 ? rolled(roll, full, chance('roll')) : [{ at: 0, strength: full }]
    const [draws, lands] = [chance('strokes'), chance('spots')]
    // Two hands roll, and each of them stays about where it is.
    const spots = roll > 0 ? [landing(body, lands), landing(body, lands)] : []
    const pushed = strokes.map(({ at, strength }, n): PlateStroke => {
      const spot = spots[n % 2] ?? landing(body, lands)
      return { at, ...pushedBy(body, spot, strength, hardness, draws) }
    })
    const longest = body.tones.reduce((most, { ring }) => Math.max(most, ring), 0)
    const rings = roll + 1.1 * longest
    const seconds = choke > 0 ? Math.min(rings, choke + 8 * HELD_SEC) : rings
    const own: Span = {
      rate: span.rate,
      frames: Math.max(1, Math.min(span.frames, Math.ceil(seconds * span.rate))),
      round: false,
    }
    const out = await plate(body, pushed, own, chance('haze'), breathe)
    for (const [n, { at, strength }] of strokes.entries()) {
      const more = 20 * (0.5 - take.wash) + body.place.clicks * (1 - strength)
      const loud = strength * decibels(more)
      click(out, own, at, loud * decibels(-60 * (1 - hardness)), strength, body, chance('click', n))
    }
    if (choke > 0) for (const x of out) stopped(x, own, choke)
    return out satisfies Channels
  },
})

const decibels = (db: number): number => 10 ** (db / 20)

/** A plate as it is, before anybody strikes it. */
interface Body {
  readonly place: Place
  readonly tones: readonly PlateTone[]
  readonly haze: readonly PlateTone[]
  /** How strongly each of its tones, and then of its haze, answers to a stroke. */
  readonly heights: Float64Array
  /** What a line of its place says of a tone at some hertz. */
  readonly at: (line: Line, hz: number) => number
  readonly shift: number
}

function bodyOf(
  place: Place,
  { size, ring }: { readonly size: number; readonly ring: number },
  rate: number,
  shift: number,
  fixed: (...purpose: (string | number)[]) => Chance,
): Body {
  // The figures are of a large one. What is smaller sounds higher, and is gone sooner.
  const smaller = 0.7 - size
  const at = (line: Line, hz: number): number => along(line, hz / (shift * 2 ** (1.1 * smaller)))
  const lasts = 4 ** (2 * ring - 1) * 2 ** (-1.2 * smaller)
  // One that is small beside a wave of air hardly sends it off.
  const lows = 2400 * Math.max(0, 0.5 - size)
  const rises = hillsOf(place.hills, fixed('hills'))
  const hills = (hz: number): number => rises(hz) / (1 + (lows / hz) ** 2)
  const chance = fixed('plate')
  const tones: PlateTone[] = []
  const heights: number[] = []
  const dense = (0.03 + 0.06 * size) * place.thin
  for (let hz = 60; hz < TONES_TO;) {
    // Up there they lie closer still, but nobody hears that any more, and each costs time.
    const each = dense / (1 + (hz / 7000) ** 1.5)
    hz += between(chance, 0.2, 1.8) / each
    const apart = along(APART, hz) * between(chance, -1, 1)
    tones.push({
      hz: hz * shift,
      ring: Math.max(0.05, at(place.ring, hz * shift) * 2 ** apart * lasts),
      rise: place.rise * between(chance, 0.7, 1.3),
      side: between(chance, -1, 1),
    })
    // As strong as its share of the third of an octave it is in.
    const share = (2 * (1 - at(place.haze, hz * shift))) / (each * hz * THIRD)
    heights.push(seldomFar(chance) ** along(place.uneven, hz) * Math.sqrt(share) * hills(hz))
  }
  evenOut(heights)
  const { count, step } = linesOf(rate)
  const haze = Array.from({ length: count }, (_, n): PlateTone => {
    const hz = Math.max(1, n * step)
    const share = hz > HIGHEST * shift ? 0 : (at(place.haze, hz) * step) / (hz * THIRD)
    heights.push(Math.sqrt(share) * hills(hz / shift))
    return { hz, ring: at(place.ring, hz) * lasts, rise: place.rise, side: 0 }
  })
  return { place, tones, haze, heights: Float64Array.from(heights), at, shift }
}

/** So many tones to each side of one are near it. */
const NEAR = 8
/** Two that lie side by side have at most so many times what two of those have. */
const MOST = 2.5

/** Takes down what stands too far over all that is near it: two strong tones side by side are heard as a note. */
function evenOut(heights: number[]): void {
  const powers = heights.map((each) => each ** 2)
  const down = heights.map(() => 1)
  for (let i = 0; i + 1 < heights.length; i += 1) {
    const near = powers.slice(Math.max(0, i - NEAR), i + NEAR + 2)
    const pair = powers[i] + powers[i + 1]
    const others = near.reduce((sum, each) => sum + each, -pair) / (near.length - 2)
    const factor = Math.sqrt((MOST * 2 * others) / pair)
    for (const n of [i, i + 1]) down[n] = Math.min(down[n], factor)
  }
  down.forEach((factor, i) => (heights[i] *= factor))
}

/** A third of an octave, as a share of the hertz in its middle. */
const THIRD = 2 ** (1 / 6) - 2 ** (-1 / 6)

/** How far a draw is from the middle when most are near it and few are far. */
const seldomFar = (chance: Chance): number =>
  Math.min(2, Math.abs(Math.sqrt(-2 * Math.log(1 - chance())) * Math.cos(2 * Math.PI * chance())))

/**
 * Where it is stronger and where weaker, as a factor. An ear takes two pitches
 * for as far apart as they are in hertz when both are low, and by octaves when
 * they are high, and the hills lie as far from each other.
 */
function hillsOf(high: number, chance: Chance): (hz: number) => number {
  const tops = Array.from({ length: 80 }, () => high * between(chance, -1, 1))
  return (hz) => {
    const place = (1127 * Math.log(1 + hz / 700)) / WIDE
    const n = Math.min(tops.length - 2, Math.floor(place))
    const share = 0.5 - 0.5 * Math.cos(Math.PI * (place - n))
    return decibels(along(HILLY, hz) * (tops[n] + (tops[n + 1] - tops[n]) * share))
  }
}

function along(line: Line, hz: number): number {
  let n = 1
  while (n < HERTZ.length - 1 && HERTZ[n] < hz) n += 1
  const share = Math.log(hz / HERTZ[n - 1]) / Math.log(HERTZ[n] / HERTZ[n - 1])
  return line[n - 1] + (line[n] - line[n - 1]) * Math.min(1, Math.max(0, share))
}

/**
 * Where a stroke lands, as a factor for each of the tones: some have a hill
 * there, and others lie still. No two land on one spot.
 */
function landing({ place, tones }: Body, chance: Chance): Float64Array {
  const far = (Math.PI / 2) * place.strays
  const usual = Math.sqrt(0.5 + Math.sin(2 * far) / (4 * far))
  return Float64Array.from(tones, () => Math.cos(far * between(chance, -1, 1)) / usual)
}

/** What one stroke does to each of its tones and to its haze, where it lands on a `spot`. */
function pushedBy(
  { place, tones, haze, heights, at }: Body,
  spot: Float64Array,
  strength: number,
  hardness: number,
  chance: Chance,
): { tones: Pushed; haze: Pushed } {
  // A mallet stays on it for so long that it sets nothing high going.
  const mellow = 1 - hardness
  const dull = (hz: number): number =>
    mellow > 0 ? -10 * Math.log10(1 + (hz / (9000 * 0.05 ** mellow)) ** (4 * mellow)) : 0
  const push = (all: readonly PlateTone[], from: number, share: (n: number) => number): Pushed => {
    const [now, later] = [new Float64Array(all.length), new Float64Array(all.length)]
    all.forEach(({ hz }, i) => {
      const height = heights[from + i] * share(i) * strength
      if (height === 0) return
      const softer = (1 - strength) * at(place.soft, hz)
      now[i] = height * decibels(at(place.now, hz) + softer + dull(hz))
      if (!place.later) return
      const less = (1 - strength) * HANDED
      later[i] = height * decibels(at(place.later, hz) + less + Math.min(0, softer))
    })
    return { now, later }
  }
  return {
    tones: push(tones, 0, (n) => (chance() < 0.5 ? -spot[n] : spot[n])),
    haze: push(haze, tones.length, () => 1),
  }
}

/**
 * The stick itself: tones so short that none is heard as one. A soft stroke
 * touches for longer, and sets less of the high ones going.
 */
function click(
  out: Sides,
  { rate, frames }: Span,
  at: number,
  loud: number,
  strength: number,
  { place, shift }: Body,
  chance: Chance,
): void {
  if (loud < 1e-4) return
  const count = 340
  const [low, high] = [150, HIGHEST]
  const share = (2 * 3 * Math.log2(high / low)) / count
  const modes = Array.from({ length: count }, (_, i): Mode => {
    const hz = low * (high / low) ** ((i + chance()) / count)
    const level = Math.sqrt(share) * decibels(along(place.click, hz)) * between(chance, 0.5, 1.5)
    return {
      hz: hz * shift,
      level: chance() < 0.5 ? -level : level,
      ring: 0.055 * between(chance, 0.6, 1.4),
      side: between(chance, -0.7, 0.7),
    }
  })
  const first = Math.round(at * rate)
  const span: Span = {
    rate,
    frames: Math.min(frames - first, Math.round(0.1 * rate)),
    round: false,
  }
  if (span.frames < 1) return
  const touches = 0.00006 * 1.6 ** (1 - strength)
  const drive = new Float32Array(Math.ceil(touches * rate))
  touch(drive, span, 0, touches, 1)
  const [left, right = left] = ringing(drive, modes, span)
  lay(out[0], left, first, loud)
  lay(out[1], right, first, loud)
}

/** The strokes of two mallets, each a little stronger than the one before it, and the last as strong as they get. */
function rolled(seconds: number, full: number, chance: Chance): { at: number; strength: number }[] {
  // What the last of them sets going is at its loudest a little later.
  const last = Math.max(0, seconds - 0.05)
  const count = Math.max(1, Math.round(last * ROLLED))
  return Array.from({ length: count + 1 }, (_, n) => {
    const uneven = n === 0 || n === count ? 0 : between(chance, -0.12, 0.12)
    const way = (n + uneven) / count
    return {
      at: way * last,
      strength: full * FIRST ** ((1 - way) ** 1.5) * between(chance, 0.9, 1),
    }
  })
}

/** A hand takes hold of it at a second. The fingers close on it, and do not cut it. */
function stopped(x: Float32Array, { rate }: Span, at: number): void {
  const fall = 1 - Math.exp(-1 / (HELD_SEC * rate))
  const from = Math.round(at * rate)
  let gain = 1
  for (let i = from; i < x.length; i += 1) {
    gain *= 1 - fall * Math.min(1, (i - from) / (CLOSES_SEC * rate))
    x[i] *= gain
  }
}
