// Steps: a heel, a toe and what is under them. A foot comes down and rolls
// over, and all that is heard follows from that: the weight the ground has to
// bear, the sole that is stopped short, the floor that rings, and whatever is
// loose or wet and gives way for as long as it is pressed.

import { bodyModes, type BodyOptions } from '../materials'
import {
  between,
  type Chance,
  dying,
  highPass,
  lay,
  lowPass,
  type Mode,
  noise,
  ringing,
  type Sides,
  soften,
  type Span,
  touch,
} from '../shape'
import {
  drags,
  FILM,
  first,
  type Foot,
  givesWay,
  knocks,
  loudestOf,
  mixed,
  PUDDLE,
  splashes,
  squelches,
} from '../shapes/footfall'
import { type Floor, GROUND_NAMES, GROUNDS } from '../shapes/grounds'
import { amount, type Ask, begun, defineKind, word } from './kind'

const SHOE_NAMES = ['bare', 'soft', 'hard', 'boot', 'heel'] as const

interface Shoe {
  /** Seconds in which it is stopped on something hard. */
  readonly contact: number
  /** How large the part of it is that lands, as a block of wood, and how loud that is, in dB. */
  readonly block: number
  readonly level: number
  /** How much more of the weight comes through it, in dB. */
  readonly weight: number
}

const SHOES: Readonly<Record<(typeof SHOE_NAMES)[number], Shoe>> = {
  bare: { contact: 0.009, block: 0.3, level: -6, weight: -2 },
  soft: { contact: 0.005, block: 0.35, level: -6, weight: 0 },
  hard: { contact: 0.0014, block: 0.25, level: 0, weight: 0 },
  boot: { contact: 0.0026, block: 0.36, level: 0, weight: 4 },
  heel: { contact: 0.0005, block: 0.13, level: 2, weight: -4 },
}

const handles = {
  ground: word('what is walked on', 'a ground', GROUND_NAMES, 'stone'),
  weight: amount('from a child on its toes to a giant', 0.5, { varies: 0.15 }),
  shoe: word('what is on the foot', 'a shoe', SHOE_NAMES, 'hard'),
  pace: amount('how many steps there are in a minute, and how fast a foot rolls', 110, {
    least: 20,
    most: 300,
    unit: 'steps a minute',
  }),
  wet: amount('from dry to soaked', 0),
  scuff: amount('from a clean step to one that drags', 0.2),
}
type Asked = Ask<typeof handles>

/** Seconds after which nothing of one step is heard any more. */
const STEP_SEC = 1.1
/** How early or late a step comes at most, as a share of the wait between two. */
const LATE = 0.03
/** How many places there are where a foot comes down on a floor, each with tones of its own. */
const PLACES = 5
/** A sole is never down all at once: its edge touches first, and the rest of it in so many touches. */
const TOUCHES = 5
/** What the weight does is another in every step: by so many octaves, times and dB at most. */
const THUDS = { octaves: 0.45, times: 2, db: 3 }
/** Seconds that a sheet and what it lies on touch: metal on metal, whatever is on the foot. */
const RATTLES = 0.0003

export const walking = defineKind({
  about: 'Steps on a ground: one, or as many as its seconds hold.',
  handles,
  lasts: 'as asked',
  width: () => 0.2,
  attack: 0.001,
  air: 0.25,
  detune: 2,
  async make(ask) {
    const { take, span, seconds, chance, breathe } = ask
    if (seconds === undefined) return step(ask, 0)
    const { rate, frames, round } = span
    const length = frames / rate
    const usual = 60 / take.pace
    // A loop holds a whole number of them, or the last would stumble over the first.
    const count = round
      ? Math.max(1, Math.round(length / usual))
      : Math.max(1, Math.ceil(length / usual - 0.05))
    const every = round ? length / count : usual
    const draw = chance('late')
    const out: Sides = [new Float32Array(frames), new Float32Array(frames)]
    for (let n = 0; n < count; n += 1) {
      const late = n === 0 ? 0 : between(draw, -LATE, LATE)
      const at = Math.round((n + late) * every * rate)
      const [left, right] = step(ask, n)
      lay(out[0], left, at, 1, round)
      lay(out[1], right, at, 1, round)
      await breathe()
    }
    return out
  },
})

/** Step number `n`. */
function step(ask: Asked, n: number): Sides {
  const { take, shift, fixed } = ask
  const { weight, wet, scuff, pace } = take
  const { rate } = ask.span
  // One alone may take no more than it is given. One of many rings on into the next.
  const longest = ask.seconds === undefined ? ask.span.frames : Infinity
  const span: Span = { rate, frames: Math.min(longest, STEP_SEC * rate) | 0, round: false }
  const chance = (...purpose: (string | number)[]): Chance => ask.chance(...purpose, n)
  const draw = chance('step')
  // Whoever runs comes down on all of the foot nearly at once. Two strokes apart, that would be hoofs.
  const flat = Math.min(1, 180 / pace) ** 4
  const foot: Foot = {
    span,
    weight,
    shift,
    roll: Math.min(0.12, 12 / pace) * flat * between(draw, 0.75, 1.3),
    toe: between(draw, 0.4, 0.75) * (pace > 150 ? 0.6 : 1),
    chance,
  }
  const ground = GROUNDS[take.ground]
  const shoe = SHOES[take.shoe]
  const out: Sides = [new Float32Array(span.frames), new Float32Array(span.frames)]
  const low = ground.thudHz * 2 ** (0.8 - 1.6 * weight) * shift
  const heavy = ground.thud + shoe.weight + 12 * (weight - 0.5)
  mixed(out, thud(foot, low), heavy + between(draw, -THUDS.db, THUDS.db), rate)

  // Water lies between the sole and the ground, so a wet step is a duller and a softer one.
  const dry = shoe.contact * (0.6 + 0.8 * weight)
  const contact = dry * (1 + 4 * wet * begun(wet))
  const lands = landing(foot, contact, 0.006 + 1.4 * dry)
  // What is soft gives way to what is rough: a touch is no rougher than it is short.
  lowPass(lands, span, 5 / contact)
  if (ground.sole !== undefined) {
    const block = {
      material: 'wood',
      size: shoe.block + 0.12 * (weight - 0.5),
      ring: 0.25,
    } as const
    const modes = bodyModes({ ...block, shift }, fixed('shoe', n % 2), chance('sole'))
    mixed(
      out,
      soled(foot, lands, modes.slice(0, 12), contact),
      ground.sole + shoe.level - 6 * wet,
      rate,
    )
  }
  if (ground.floor) {
    const place = (n + Math.floor(PLACES * ask.chance('where')())) % PLACES
    const thing = fixed('floor', place)
    mixed(out, floored(foot, lands, ground.floor, thing), ground.floor.level, rate)
  }
  if (ground.loose) mixed(out, givesWay(foot, ground.loose, wet), ground.loose.level, rate)
  if (ground.knocks) mixed(out, knocks(foot, ground.knocks), ground.knocks.level, rate)
  if (ground.runs === 'mud') mixed(out, squelches(foot), 0, rate)
  if (ground.runs === 'water') mixed(out, splashes(foot, PUDDLE), 0, rate)
  else if (wet > 0) mixed(out, splashes(foot, FILM, wet), 16 * wet - 22, rate, begun(wet))
  if (scuff > 0) {
    const drag = drags(foot, ground.loose ? 2600 : 1900, scuff)
    mixed(out, drag, 20 * scuff - 24, rate, begun(scuff))
  }
  // Each touch pushes one way only. What that leaves below the weight is no sound, and takes up room.
  for (const x of out) highPass(x, span, 0.5 * low)
  return out
}

/**
 * The sole as it is stopped: the heel, and the toe under it, each in a few
 * touches that take `settles` seconds. They come at no even pace, for that
 * would be one tone, and the same on every floor.
 */
function landing(
  { span, roll, toe, chance }: Foot,
  contact: number,
  settles: number,
): Float32Array {
  const lands = new Float32Array(span.frames)
  const grit = { amount: 0.4, chance: chance('grit') }
  const draw = chance('lands')
  const strokes = [
    { from: 0, hard: 1, wide: 1 },
    { from: roll, hard: 0.6 * toe, wide: 1.5 },
  ]
  for (const { from, hard, wide } of strokes) {
    for (let n = 0; n < TOUCHES; n += 1) {
      const late = n === 0 ? 0 : (n / (TOUCHES - 1) + between(draw, -0.2, 0.2)) * settles * wide
      const strength = hard * 0.8 ** n * between(draw, 0.6, 1)
      touch(lands, span, (from + late) * span.rate, wide * contact, strength, grit)
    }
  }
  return lands
}

/** The weight that comes down, which every ground has to bear: no two steps set the same going in it. */
function thud({ span, weight, roll, toe, chance }: Foot, hz: number): readonly [Float32Array] {
  const draw = chance('thud')
  const times = (): number => between(draw, 1 / THUDS.times, THUDS.times)
  const heavy = new Float32Array(span.frames)
  touch(heavy, span, 0, (0.004 + 0.008 * weight) * times(), 1)
  touch(heavy, span, roll * span.rate, 0.01 * times(), 0.6 * toe)
  const low = hz * 2 ** between(draw, -THUDS.octaves, THUDS.octaves)
  // Under a giant it goes on for a moment, under anyone else it is over at once.
  const ring = ((1.4 + 2.4 * weight) / low) * times()
  const second = { hz: between(draw, 1.35, 1.8) * low, level: between(draw, -1.5, 1.5) }
  const third = { hz: between(draw, 1.85, 2.2) * low, level: between(draw, -1.4, 0.4) }
  const [x] = ringing(
    heavy,
    [
      { hz: low, level: 1, ring },
      { ...second, ring: 1.2 * ring },
      { ...third, ring: 0.9 * ring },
      { hz: 3.1 * low, level: 0.25, ring: 0.8 * ring },
    ],
    span,
  )
  return [x]
}

/**
 * The sole itself: a block that is stopped short, and the click of it. It
 * gives way where it is stopped hardest, or all that rings in it would begin
 * at once and be one needle, with little after it.
 */
function soled(
  { span, chance }: Foot,
  lands: Float32Array,
  modes: readonly Mode[],
  contact: number,
): Sides {
  const { rate } = span
  const [left, right = left] = ringing(lands, modes, span)
  const block: Sides = [left, right === left ? left.slice() : right]
  // It falls by 60 dB in `long`, so nothing is left of it after four times that.
  const long = 0.006 + 2 * contact
  const brief = first(span, 4 * long)
  const click = noise(brief, chance('click'), 'white')
  dying(click, rate, long)
  lowPass(click, brief, Math.min(0.45 * rate, 0.8 / contact))
  highPass(click, brief, 300)
  const up = 0.001 * rate
  for (let i = 0; i < up; i += 1) click[i] *= i / up
  mixed(block, [click], -4, rate, loudestOf(block, rate))
  const most = loudestOf(block, rate)
  if (most > 0) for (const x of block) soften(x, 0.7 / most)
  return block
}

/** What rings under the foot. */
function floored(
  { span, weight, shift, chance }: Foot,
  lands: Float32Array,
  { size, longest, thin = 0, rattle = 0, level: _, ...rest }: Floor,
  thing: Chance,
): Sides {
  const { rate } = span
  // Each board, slab and sheet has a lowest tone of its own.
  const own = shift * 2 ** between(thing, -0.3, 0.3)
  const body: BodyOptions = { ...rest, size: size + 0.12 * (weight - 0.5), shift: own }
  const modes = bodyModes(body, thing, chance('place')).map((mode) => ({
    ...mode,
    level: mode.level * Math.min(1, mode.hz / 2400) ** thin,
    ring: Math.min(longest, mode.ring),
  }))
  // It lies loose on what holds it, and comes down on that again.
  const draw = chance('rattle')
  const drive = lands.slice()
  let wait = between(draw, 0.018, 0.04)
  let after = wait
  let hard = rattle * between(draw, 0.5, 1)
  while (hard > 0.02) {
    touch(drive, span, after * rate, RATTLES * between(draw, 0.5, 1.5), hard)
    wait *= between(draw, 0.6, 1.1)
    after += wait
    hard *= between(draw, 0.4, 0.8)
  }
  const [left, right = left] = ringing(drive, modes, span)
  return [left, right]
}
