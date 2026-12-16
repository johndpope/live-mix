// What things are made of, as it is heard: the tones a thing rings in and how
// soon each has died. Those two are all that tells wood from glass. The
// numbers are from what is measured of such things, rounded: how much a
// material loses in a cycle, how much it loses to whatever holds it, and how
// high a small and a large thing of it sounds.
//
// The shape of a thing goes with its size. A small one is a bar, a ring or a
// lump with few tones far apart. A large one is a sheet, whose tones lie
// closer the larger it is and equally close all the way up, which is why a
// gate crashes where a pin pings.

import { between, type Chance, type Mode } from './shape'

/** What a thing can be made of that is struck or rubbed. */
export const MATERIALS = [
  'wood',
  'metal',
  'glass',
  'stone',
  'skin',
  'plastic',
  'ceramic',
  'ice',
] as const
export type Material = (typeof MATERIALS)[number]

interface Matter {
  /** The lowest tone of the smallest thing of it and of the largest, in hertz. */
  readonly pin: number
  readonly gate: number
  /** The tones of a small thing of it, as multiples of its lowest: solid, and where it differs, hollow. */
  readonly solid: readonly number[]
  readonly shell?: readonly number[]
  /** How much of a swing is lost in each cycle: high tones die the sooner for it. */
  readonly loss: number
  /** How much is lost in each second whatever the pitch, to the air and to what holds it. */
  readonly held: number
  /** How far apart the two halves of a tone lie, as a share of it: a round thing rings in pairs that beat. */
  readonly pairs: number
}

// A free bar, a glass or a bell, a lump with no even side, and a stretched skin.
const BAR = [1, 2.756, 5.404, 8.933, 13.34, 18.64, 24.82, 31.87]
const CUP = [1, 2.32, 4.25, 6.63, 9.38, 12.22, 15.6, 19.4, 23.7]
const LUMP = [1, 1.58, 2.14, 2.74, 3.43, 4.21, 5.08, 6.1, 7.2, 8.5, 9.9, 11.6, 13.4, 15.4]
const SKIN = [
  1, 1.594, 2.136, 2.296, 2.653, 2.918, 3.156, 3.501, 3.6, 3.652, 4.06, 4.154, 4.6, 4.832, 4.903,
  5.132, 5.412, 5.54,
]

const MATTER: Readonly<Record<Material, Matter>> = {
  wood: { pin: 4500, gate: 42, solid: BAR, loss: 0.018, held: 28, pairs: 0 },
  metal: { pin: 8500, gate: 45, solid: BAR, shell: CUP, loss: 0.0004, held: 1.7, pairs: 0.0016 },
  glass: { pin: 7000, gate: 70, solid: CUP, loss: 0.0011, held: 5, pairs: 0.0022 },
  stone: { pin: 6000, gate: 55, solid: LUMP, loss: 0.011, held: 55, pairs: 0 },
  skin: { pin: 1200, gate: 32, solid: SKIN, loss: 0.022, held: 9, pairs: 0 },
  plastic: { pin: 5000, gate: 80, solid: LUMP, loss: 0.042, held: 34, pairs: 0 },
  ceramic: { pin: 8000, gate: 110, solid: CUP, loss: 0.003, held: 11, pairs: 0.003 },
  ice: { pin: 6000, gate: 60, solid: LUMP, loss: 0.0045, held: 15, pairs: 0.001 },
}

/** The most tones a thing is given. More are not heard apart. */
const MOST_MODES = 64
/** What the highest of them may be, in hertz. */
const HIGHEST = 19_000
/** So many tones of a sheet are where arithmetic puts them. Over those each stands for a handful. */
const SHEET_TONES = 18

export interface BodyOptions {
  readonly material: Material
  /** From a pin, 0, to a gate, 1. */
  readonly size: number
  /** Solid, 0, or a box or a barrel, 1. */
  readonly hollow?: number
  /** Held still, 0, or free, 1 (0.5). */
  readonly ring?: number
  /** Its lowest tone in hertz, in place of the one its size gives. */
  readonly pitch?: number | undefined
  /** What all of it is multiplied by (1). */
  readonly shift?: number
}

/** The lowest tone of a thing, in hertz. */
export function lowestTone({ material, size, hollow = 0, pitch, shift = 1 }: BodyOptions): number {
  if (pitch !== undefined) return pitch
  const { pin, gate } = MATTER[material]
  // Thin walls swing lower than a block of the same size.
  return pin * (gate / pin) ** size * (1 - 0.3 * hollow) * shift
}

/** Seconds in which a tone of `hz` falls 60 dB in a material. `ring` is from held still, 0, to free, 1. */
export function ringOf(material: Material, hz: number, ring = 0.5): number {
  const { loss, held } = MATTER[material]
  const free = ring < 0.5 ? 0.02 ** (1 - 2 * ring) : 3.2 ** (2 * ring - 1)
  return (Math.log(1000) / (held + Math.PI * loss * hz)) * free
}

/**
 * The tones of one thing, as one touch at one place of it sets them going.
 * `thing` draws what it is and stays the same for every touch of it, `touch`
 * is this touch's own: a place that hardly moves in a tone hardly sounds it,
 * so each is another mixture of the same tones.
 */
export function bodyModes(options: BodyOptions, thing: Chance, touch: Chance): Mode[] {
  const { material, size, hollow = 0, ring = 0.5, pitch } = options
  const lowest = lowestTone(options)
  const { solid, shell = solid, pairs } = MATTER[material]
  // A thing of middling size is between a lump and a sheet, and a wall is a sheet sooner than a block.
  const thin = shell === solid ? 0.5 * hollow : 0
  const large = material === 'skin' ? 0 : Math.max(thin, smooth((size - 0.2) / 0.4))
  const sheet = sheetTones(thing)
  const small = (i: number): number => along(solid, i) ** (1 - hollow) * along(shell, i) ** hollow
  const modes: Mode[] = []
  const where = between(touch, 0.12, 0.42)
  let before = 0
  for (let i = 0; i < MOST_MODES; i += 1) {
    const off = i === 0 ? 1 : between(thing, 0.985, 1.015)
    const ratio = small(i) ** (1 - large) * along(sheet, i, 1.085) ** large * off
    const hz = lowest * ratio
    if (hz > HIGHEST) break
    // Where it is touched, and what nobody knows of it. The lowest tone is nearly always there.
    const place = Math.abs(Math.sin(Math.PI * where * (i + 1)))
    const many = i < SHEET_TONES ? 1 : Math.sqrt(Math.max(1, 1.7 * (ratio - before) * large))
    const level = ((i === 0 ? 0.6 : 0.18) + 0.9 * place * between(touch, 0.4, 1)) * many
    // Half of the thing goes one way while the other half goes the other.
    const turned = between(thing, -1, 1) < 0 ? -level : level
    const side = between(thing, -0.9, 0.9)
    const long = ringOf(material, hz, ring) * between(thing, 0.75, 1.2)
    modes.push({ hz, level: turned, ring: long, side })
    if (pairs > 0 && i < 9) {
      const apart = 1 + pairs * between(thing, 0.3, 1.6)
      // The two halves of it look away from each other, so they beat otherwise on the left than on the right.
      const half = turned * between(touch, 0.4, 0.9)
      modes.push({ hz: hz * apart, level: half, ring: long, side: -side })
    }
    before = ratio
  }
  if (hollow > 0) {
    // The air in it is under its walls, but nothing is under a pitch that was asked for.
    const first = pitch === undefined ? lowest * between(thing, 0.62, 0.78) : lowest
    modes.push(...airModes(first, hollow, thing, touch))
  }
  return modes
}

/** The air in a box or a barrel: a few broad tones. */
function airModes(first: number, hollow: number, thing: Chance, touch: Chance): Mode[] {
  return [1, 1.62, 2.27, 2.9, 3.85].map((ratio, i) => ({
    hz: first * ratio * (i === 0 ? 1 : between(thing, 0.97, 1.03)),
    level: ((i % 2 === 0 ? 1 : -1) * hollow * between(touch, 1.1, 1.7)) / (1 + 0.45 * i),
    // Some ten cycles, and not much longer than it takes to hear it: air is let go of at once.
    ring: Math.min(0.5, (16 / (first * ratio)) * (0.7 + 0.9 * hollow)),
    side: between(thing, -0.2, 0.2),
  }))
}

/** Tone `i` of a row, which goes on past its end in even steps. */
const along = (tones: readonly number[], i: number, step = 1.17): number => {
  const last = tones.length - 1
  return i <= last ? tones[i] : tones[last] * step ** (i - last)
}

/** The tones of a sheet, as multiples of its lowest: as many in every stretch of the scale. */
function sheetTones(chance: Chance): number[] {
  const long = between(chance, 0.55, 0.85)
  const tones: number[] = []
  for (let m = 1; m <= 8; m += 1) {
    for (let n = 1; n <= 8; n += 1) {
      tones.push((m * m * long * long + n * n) / (1 + long * long))
    }
  }
  return tones.sort((a, b) => a - b).slice(0, SHEET_TONES)
}

const smooth = (x: number): number => {
  const at = Math.min(1, Math.max(0, x))
  return at * at * (3 - 2 * at)
}
