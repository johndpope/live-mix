// Many small things that happen by themselves: pebbles, coins, shards, drops,
// crackles, leaves. First it is worked out when each comes down and how hard,
// and then what is heard of it. A hard thing rings, so a few dozen of them are
// made once and struck again and again. What is soft or brittle has no tone to
// keep: each time another bit of it lets go.

import { bodyModes, lowestTone, type Material, MATERIALS } from '../materials'
import {
  between,
  highPass,
  lay,
  moments,
  ping,
  ringing,
  rmsOf,
  seldomLarge,
  type Sides,
  touch,
  wander,
} from '../shape'
import { edge, type Fall, slides, snap } from '../shapes/grains'
import { amount, type Ask, defineKind, moving, word } from './kind'

/** What many small things can be made of. */
export const SMALL_MATERIALS = [
  ...MATERIALS,
  'paper',
  'cloth',
  'leaves',
  'water',
  'embers',
] as const
type Small = (typeof SMALL_MATERIALS)[number]
/** What lets go and does not ring. */
type Loose = Exclude<Small, Material | 'water'>

const handles = {
  material: word('what they are made of', 'a material', SMALL_MATERIALS, 'stone'),
  size: amount('from dust to a fist', 0.3, { varies: 0.08 }),
  density: moving(
    'from one now and then to too many to count: some 10 a second at 0.3, 45 at 0.5',
    0.5,
  ),
  on: word('what they land on', 'something to land on', ['nothing', ...SMALL_MATERIALS], 'nothing'),
  hardness: amount('from a soft landing to a hard one', 0.6, { varies: 0.2 }),
  ring: amount('from held still to free to ring', 0.4),
  clumps: amount('from evenly spread to all in bunches', 0.3),
}
type Asked = Ask<typeof handles>

export const scattered = defineKind({
  about: 'Many small things: pebbles, coins, shards, drops, crackles, leaves.',
  handles,
  lasts: 'goes on',
  width: () => 0.6,
  attack: 0.001,
  air: 0.2,
  detune: 2,
  async make(ask) {
    const { take, span, breathe } = ask
    const falls = fallsOf(ask)
    await breathe()
    const out: Sides = [new Float32Array(span.frames), new Float32Array(span.frames)]
    await heardOf(out, take.material, falls, ask)
    await breathe()
    if (take.on !== 'nothing') await landed(out, falls, take.on, ask)
    return out
  },
})

const isSolid = (material: string): material is Material =>
  (MATERIALS as readonly string[]).includes(material)

/** How one of these lets go, and how they come. */
interface Way {
  /** How weak the weakest of them is against the strongest, and how seldom a strong one is. */
  readonly least: number
  readonly lean: number
  /** How often in a second it grows busy and quiet again. */
  readonly swings: number
}

const HARD: Way = { least: 0.04, lean: 1.5, swings: 2.4 }

/** How each of the loose ones is heard. */
interface Letting extends Way {
  /** Between what and what its snaps lie, in hertz, and how many times each swings. */
  readonly low: number
  readonly high: number
  readonly rings: number
  /** How many at most let go at once. */
  readonly many: number
  /** How much slides between the snaps, against them, how fast it follows them, and how much less there is of it further up. */
  readonly slide: number
  readonly follows: number
  readonly tilt: number
  /**
   * The first two where they come too fast to be told apart: what is torn is
   * shaken by every thread that goes, and is heard itself.
   */
  readonly torn?: { readonly slide: number; readonly follows: number }
}

const LETTING: Readonly<Record<Loose, Letting>> = {
  paper: {
    least: 0.04,
    lean: 1.5,
    swings: 1.6,
    low: 2300,
    high: 10_000,
    rings: 9,
    many: 2,
    slide: 0.9,
    follows: 16,
    tilt: 0.3,
    torn: { slide: 6, follows: 160 },
  },
  cloth: {
    least: 0.35,
    lean: 1,
    swings: 3,
    low: 1600,
    high: 9000,
    rings: 3,
    many: 1,
    slide: 2,
    follows: 4,
    tilt: 0.8,
  },
  leaves: {
    least: 0.1,
    lean: 2.5,
    swings: 5,
    low: 1800,
    high: 9000,
    rings: 4,
    many: 12,
    slide: 1.8,
    follows: 3,
    tilt: 0.5,
  },
  embers: {
    least: 0.0007,
    lean: 1.5,
    swings: 1.5,
    low: 900,
    high: 7000,
    rings: 4,
    many: 1,
    slide: 0.02,
    follows: 8,
    tilt: 1,
  },
}

/** How many unlike things there are. One is heard again only after many others. */
const THINGS = 22

/** How often in a second they come. */
const oftenOf = (density: number): number => 0.7 * 4000 ** density

/** When each of them comes down and how hard. */
function fallsOf({ take, span, chance }: Asked): Fall[] {
  const { material, density, clumps, hardness, on, size } = take
  const { rate, frames, round } = span
  const { least, lean, swings } =
    isSolid(material) || material === 'water' ? HARD : LETTING[material]
  const draw = chance('falls')
  // What is hard and lands on something hard bounces.
  const bounces = isSolid(material) && isSolid(on) ? 0.15 + 0.5 * hardness : 0
  const busier = wander(chance('busier'), span, swings)
  // Busy stretches add more than quiet ones take away, which the last of these makes up for.
  const often = (share: number): number =>
    oftenOf(density(share)) *
    (1 - bounces) *
    2 ** (3.4 * clumps * busier(share) - 0.7 * clumps ** 2)
  const at = moments(chance('when'), span, often, 0.8 * clumps)
  // However few there are, there is one: silence is not what was asked for.
  if (at.length === 0) at.push(Math.floor(draw() * frames * 0.5))
  // What ends begins with the first of them, and not with a wait for it.
  const first = round ? 0 : at[0]
  const falls: Fall[] = []
  for (const frame of at) {
    const which = Math.floor(draw() * THINGS)
    const side = between(draw, -0.9, 0.9)
    let when = frame - first
    let level = seldomLarge(draw, least, 1, lean)
    let wait = between(draw, 0.05, 0.2) * (0.5 + 1.5 * size) * Math.sqrt(level + 0.1)
    while (round || when < frames) {
      falls.push({ at: when % frames, level, which, side })
      if (draw() >= bounces) break
      when += Math.round(wait * rate)
      wait *= between(draw, 0.4, 0.5 + 0.3 * hardness)
      level *= between(draw, 0.4, 0.75)
    }
  }
  return falls
}

/** What is heard of the things themselves. */
async function heardOf(
  out: Sides,
  material: Small,
  falls: readonly Fall[],
  ask: Asked,
): Promise<void> {
  if (isSolid(material)) await struckOnes(out, falls, material, ask)
  else if (material === 'water') await drops(out, falls, ask)
  else await letGo(out, falls, LETTING[material], ask)
}

/** Seconds that a small thing and what it falls on touch. */
const contactOf = (size: number, hardness: number): number =>
  0.009 * 0.014 ** hardness * (0.35 + 0.9 * size)

/** What a heap of small things of a material is like. */
interface Heap {
  /** How unlike in size they are: what broke is of all sizes, and what was made is alike. */
  readonly unlike: number
  /** How much is left of a ring where others lie against it. */
  readonly left: number
  /** How much longer or shorter two of them touch than two of wood: what is stiff is let go of at once. */
  readonly give: number
}
const HEAP: Readonly<Record<Material, Heap>> = {
  wood: { unlike: 0.25, left: 0.5, give: 1 },
  metal: { unlike: 0.1, left: 0.3, give: 0.5 },
  glass: { unlike: 0.2, left: 0.3, give: 0.5 },
  stone: { unlike: 0.2, left: 0.3, give: 0.8 },
  skin: { unlike: 0.1, left: 0.8, give: 2.5 },
  plastic: { unlike: 0.12, left: 0.5, give: 1 },
  ceramic: { unlike: 0.2, left: 0.35, give: 0.5 },
  ice: { unlike: 0.15, left: 0.35, give: 0.7 },
}

/**
 * A push too faint to be heard that never stops. What dies away to nothing
 * between two hits would be reckoned with numbers too small for the machine
 * to be quick with, and take several times as long.
 */
const FAINT = 1e-9

async function struckOnes(
  out: Sides,
  falls: readonly Fall[],
  material: Material,
  { take, span, shift, chance, fixed, breathe }: Asked,
): Promise<void> {
  const { size, hardness, ring } = take
  const { unlike, left: kept, give } = HEAP[material]
  const contact = give * contactOf(size, hardness)

  for (let n = 0; n < THINGS; n += 1) {
    const draw = chance('touch', n)
    const thing = fixed('thing', n)
    const own = Math.max(0, 0.02 + 0.42 * size + between(thing, -unlike, unlike))
    const side = between(thing, -0.9, 0.9)
    // What is stopped short pushes the air once. A small body pushes no slow wave, and hardly a
    // slower one where it lands softly.
    const slowest = (1.5 + 3 * (1 - hardness) ** 2) / lowestTone({ material, size: own, shift })
    const drive = new Float32Array(span.frames)
    drive.fill(FAINT)
    let hit = false
    for (const { at, level, which } of falls) {
      if (which !== n) continue
      hit = true
      // A light touch is a longer one.
      const long = contact * between(draw, 0.6, 1.5) * level ** -0.12
      touch(drive, span, at, long, level)
      edge(out, span, at, Math.min(2 * long, slowest) * span.rate, level, side)
    }
    if (!hit) continue
    const modes = bodyModes({ material, size: own, ring, shift }, thing, draw)
      .slice(0, 14)
      .map((mode) => ({ ...mode, side, ring: kept * mode.ring }))
    const [left, right = left] = ringing(drive, modes, span)
    lay(out[0], left, 0)
    lay(out[1], right, 0)
    await breathe()
  }
  const lowest = lowestTone({ material, size: 0.02 + 0.42 * size, shift })
  for (const x of out) highPass(x, span, 0.5 * lowest)
}

/** Each comes down and takes a bubble of air under with it, which rings as it comes up. */
async function drops(
  out: Sides,
  falls: readonly Fall[],
  { take, span, shift, chance, breathe }: Asked,
): Promise<void> {
  const { size, hardness, ring } = take
  const draw = chance('drops')
  for (const [n, { at, level, side }] of falls.entries()) {
    if (n % 1000 === 0) await breathe()
    const large = Math.min(1, 0.75 * size + 0.35 * level)
    const hz = 6500 * 0.09 ** large * 2 ** between(draw, -1.2, 1.2) * shift
    const splat = { hz: Math.min(0.4 * span.rate, between(draw, 1.5, 4) * hz), swings: 2, side }
    snap(out, span, at, { ...splat, level: level * 1.5 * hardness }, draw)
    // On something hard it only bursts.
    if (draw() < hardness) continue
    const later = at + Math.round(between(draw, 0.001, 0.012) * span.rate)
    if (!span.round && later >= span.frames) continue
    ping(
      out,
      span,
      later,
      { hz, level: level * between(draw, 0.3, 1), ring: (8 + 30 * ring) / hz, side },
      between(draw, 1.05, 1.6),
    )
  }
}

/** From handled, which is 0, to torn, which is 1, by how many let go in the whole of the time. */
function tornOf(density: Asked['take']['density']): number {
  const mean = [0.1, 0.3, 0.5, 0.7, 0.9].reduce((sum, share) => sum + density(share) / 5, 0)
  return Math.min(1, Math.max(0, (mean - 0.75) / 0.12))
}

/** Bits of it let go, and the rest slides past itself. */
async function letGo(
  out: Sides,
  falls: readonly Fall[],
  { low, high, rings, many, slide, follows, tilt, torn = { slide, follows } }: Letting,
  { take, span, shift, chance, breathe }: Asked,
): Promise<void> {
  const { size, hardness, ring, density } = take
  const draw = chance('snaps')
  const down = 0.4 ** (size - 0.3) * shift
  for (const { at, level, side } of falls) {
    const count = 1 + Math.floor(many * draw() * level)
    let when = at
    for (let n = 0; n < count && when < span.frames; n += 1) {
      const own = n === 0 ? level : level * between(draw, 0.2, 1)
      // The more lets go at once the lower it is.
      const along = 0.45 * (1 - own ** 0.6) + 0.6 * draw() + 0.5 * (hardness - 0.6)
      const hz = Math.min(0.4 * span.rate, low * (high / low) ** along * down)
      snap(out, span, when, { hz, level: own, side, swings: rings * (0.5 + 1.25 * ring) }, draw)
      when += Math.round(between(draw, 0.001, 0.009) * span.rate)
    }
  }
  await breathe()
  for (const x of out) highPass(x, span, 0.6 * low * down)
  const part = tornOf(density)
  const hiss = {
    low: low * down,
    high: high * down,
    tilt,
    follows: follows * (torn.follows / follows) ** part,
    // What is stiff snaps, and what is limp slides.
    share: 4 ** (0.6 - hardness) * slide * (torn.slide / slide) ** part,
  }
  await breathe()
  slides(out, span, falls, hiss, chance)
}

/** In how many places something is hit. One alone would be heard as one thing that is hit again and again. */
const PLACES = 4

/** What they land on, heard the more the larger they are. */
async function landed(out: Sides, falls: readonly Fall[], on: Small, ask: Asked): Promise<void> {
  const { take, span, shift, chance, fixed, breathe } = ask
  const { size, hardness } = take
  const under: Sides = [new Float32Array(span.frames), new Float32Array(span.frames)]
  if (isSolid(on)) {
    const contact = 1.5 * contactOf(size, hardness)
    for (let place = 0; place < PLACES; place += 1) {
      const draw = chance('land', place)
      const drive = new Float32Array(span.frames)
      drive.fill(FAINT)
      for (const { at, level, which } of falls) {
        if (which % PLACES === place)
          touch(drive, span, at, contact * between(draw, 0.7, 1.4), level)
      }
      const ground = fixed('ground', place)
      const large = between(ground, 0.38, 0.62)
      const modes = bodyModes({ material: on, size: large, ring: 0.12, shift }, ground, draw)
        // It is fastened to something, which takes most of every ring away.
        .map((mode) => ({ ...mode, ring: Math.min(0.06, mode.ring) }))
      const [left, right = left] = ringing(drive, modes.slice(0, 40), span)
      lay(under[0], left, 0)
      lay(under[1], right, 0)
      await breathe()
    }
  } else await heardOf(under, on, falls, ask)
  const strength = rmsOf(under[0]) + rmsOf(under[1])
  if (strength === 0) return
  const share = isSolid(take.material) ? 0.1 * 6 ** size : 1.5
  const gain = (share * (rmsOf(out[0]) + rmsOf(out[1]))) / strength
  lay(out[0], under[0], 0, gain)
  lay(out[1], under[1], 0, gain)
}
