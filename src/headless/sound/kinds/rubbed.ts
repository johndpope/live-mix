// Two things in contact that move past each other: a scrape, a creak, a saw.
// It is heard in two ways, and most rubbing is something of both. They slide,
// and the bumps of one run over those of the other. Or they hold on to each
// other until the pull is too much, slip, and hold on again. Either way the
// thing itself is set going and rings as long as it can. Where what is held
// rings on from one slip to the next, as metal does, slow slips are a creak
// and quick ones a squeal. A board that creaks is fastened to a floor, a chair
// or a door, and is heard as large as that.

import { bodyModes, lowestTone, MATERIALS, ringOf } from '../materials'
import {
  along,
  atStrength,
  bandPass,
  between,
  highPass,
  lay,
  leveled,
  lowPass,
  type Mode,
  moments,
  noise,
  type Over,
  ringing,
  rmsOf,
  seldomLarge,
  type Sides,
  soften,
  wander,
} from '../shape'
import { meanOf } from '../shapes/most'
import { jerk, slips } from '../shapes/slips'
import { squealing } from '../shapes/squeal'
import { amount, type Ask, defineKind, moving, word } from './kind'

const handles = {
  material: word('what it is made of', 'a material', MATERIALS, 'wood'),
  size: amount('from a pin to a gate', 0.5, { varies: 0.05 }),
  speed: moving('from a creep to a swipe, and at 0 it stands still', 0.4),
  pressure: moving('from a touch to a lean', 0.5),
  roughness: amount('from smooth to coarse', 0.5),
  stick: moving('from sliding to sticking and slipping, as a hinge does', 0.2),
  ring: amount('from held still to free to ring', 0.4),
}
type Asked = Ask<typeof handles>

export const rubbed = defineKind({
  about: 'Two things in contact that move: a scrape, a brush, a creak, a squeak, a saw.',
  handles,
  lasts: 'goes on',
  width: () => 0.3,
  attack: 0.004,
  air: 0.2,
  detune: 2,
  async make(ask) {
    const { take, span, shift, chance, fixed, breathe } = ask
    const { material, size, ring, stick } = take
    // No hand moves evenly, and none leans evenly.
    const hand = wander(chance('hand'), span, 3)
    const lean = wander(chance('lean'), span, 2)
    const speed: Over = (share) => Math.max(0, take.speed(share)) * (1 + 0.22 * hand(share))
    const pressure: Over = (share) => Math.max(0.01, take.pressure(share)) * (1 + 0.2 * lean(share))
    // How hard it is pulled, against a middling speed and a middling pressure.
    const pull: Over = (share) => (speed(share) / 0.4) ** 1.3 * (pressure(share) / 0.5) ** -0.6
    const modes = bodyModes({ material, size, ring, shift }, fixed('thing'), chance('touch'))
    const lifted = modes.map((mode) => ({ ...mode, level: mode.level * driven(mode.hz) }))

    const out: Sides = [new Float32Array(span.frames), new Float32Array(span.frames)]
    const slid = sliding(ask, speed, pressure)
    await breathe()
    await heard(out, slid, 0.5, lifted, (share) => Math.sqrt(1 - stick(share)), ask)
    await breathe()
    // Asked for by itself: a small thing that is moved up far enough has no tone left that is heard.
    const lowest = lowestTone({ material, size, shift })
    const squeal = squealOf(ask, pull, modes)
    const stuck = sticking(ask, pull, lowest, squeal)
    await breathe()
    const rings = squeal ? held(lifted, ring, squeal.sings(0.5)) : (fastened(ask) ?? lifted)
    await heard(out, stuck, 1, rings, (share) => 1.2 * Math.sqrt(stick(share)), ask)
    await breathe()
    for (const x of out) highPass(x, span, Math.min(400, 0.5 * lowest))
    return out
  },
})

/** More bumps or slips in a second are a hiss, and no more of one for being more. */
const MOST = 3000

/** How well a tone is set going from one small place: a large body hardly moves as a whole for it. */
const driven = (hz: number): number => Math.min(8, hz / 400) ** 0.9

/** One of the two ways it is heard. */
interface Rub {
  /** What sets the thing going. */
  readonly drive: Float32Array
  /** What is heard of the rubbing itself. */
  readonly direct: Float32Array
}

/** Lays one way into the whole: the rubbing itself, and the thing that rings, `body` times as strong. */
async function heard(
  out: Sides,
  { drive, direct }: Rub,
  body: number,
  modes: readonly Mode[],
  level: Over,
  { span, breathe }: Asked,
): Promise<void> {
  const strength = rmsOf(direct)
  if (strength === 0) return
  const [left, right = left.slice()] = ringing(drive, modes, span)
  await breathe()
  const tones = body / (rmsOf(left) + rmsOf(right) + 1e-12)
  for (const [side, x] of [left, right].entries()) {
    for (let i = 0; i < x.length; i += 1) x[i] = 2 * tones * x[i] + direct[i] / strength
    // A bump gives way before it is pushed much harder than the rest.
    lay(out[side], leveled(soften(x, 0.12), level), 0)
  }
}

/** The bumps of one surface run over those of the other: many small ones are a hiss, and a few large ones a rasp. */
function sliding({ take, span, shift, chance }: Asked, speed: Over, pressure: Over): Rub {
  const { roughness, size } = take
  const often: Over = (share) =>
    Math.min(MOST, 5000 * 0.1 ** roughness * (0.15 + 1.4 * speed(share)))
  const draw = chance('bumps')
  const bumps = new Float32Array(span.frames)
  for (const at of moments(chance('when'), span, often)) {
    bumps[at] += (draw() < 0.5 ? -1 : 1) * seldomLarge(draw, 0.05, 1, 1.5)
  }
  atStrength(bumps, roughness ** 0.7)
  const drive = noise(span, chance('hiss'), 'white')
  const smooth = (1 - roughness) ** 0.7
  for (let i = 0; i < drive.length; i += 1) drive[i] = drive[i] * smooth + bumps[i]
  leveled(drive, (share) => speed(share) ** 0.8 * Math.sqrt(pressure(share)))
  // The faster they go the sooner each bump is over, and the higher it is heard.
  const centre: Over = (share) => 1100 * 6 ** speed(share) * 3 ** (1 - 2 * size) * shift
  lowPass(drive, span, (share) => 3 * centre(share))
  highPass(drive, span, (share) => 0.25 * centre(share))
  return { drive, direct: bandPass(drive.slice(), span, centre) }
}

/** They hold, and let go with a jerk. */
function sticking(
  { take, span, shift, chance }: Asked,
  pull: Over,
  lowest: number,
  squeal?: Squeal,
): Rub {
  const { roughness, size } = take
  const { rate, frames, round } = span
  const slow = 1200 * 0.02 ** joined(take) * shift
  const alone: Over = (share) => caught(Math.min(MOST, slow * pull(share)), lowest)
  const often: Over = squeal
    ? (share) => alone(share) ** (1 - squeal.sings(share)) * squeal.hz(share) ** squeal.sings(share)
    : alone
  const coarse = 0.08 + 0.8 * roughness
  const uneven = squeal ? (share: number) => coarse * (1 - 0.7 * squeal.sung(share)) : coarse
  const draw = chance('jerks')
  const drive = new Float32Array(frames)
  const long = 0.0001 * 4 ** size * rate
  for (const slip of slips(often, uneven, span, chance('slips'))) {
    const strength = slip.jerk * between(draw, 0.7, 1.3) * (squeal?.strong(slip.at / frames) ?? 1)
    jerk(drive, slip.at, long * between(draw, 0.8, 1.25), strength, round)
    // They often do not hold at once, and slip a little further.
    if (draw() > 0.35) continue
    const further = slip.at + long * between(draw, 1.5, 4)
    jerk(drive, further, long, strength * between(draw, 0.2, 0.6), round)
  }
  return { drive, direct: highPass(drive.slice(), span, (0.25 * rate) / long) }
}

/** The size of what a board or a leg is fastened to, as it is heard where the two creak. */
const JOINER = 0.72

/**
 * As how large a thing is heard where it sticks and slips. A board by itself is
 * a bar with a few tones far apart, and slips that come evenly make a buzzer of
 * it. What it is fastened to lets go more slowly, and has tones that lie lower
 * and closer. A peg is too small for that, and squeaks by itself.
 */
function joined({ material, size, stick }: Asked['take']): number {
  if (material !== 'wood' || size > JOINER) return size
  return size + 0.85 * along(size, 0.3, 0.5) * along(meanOf(stick), 0.3, 0.7) * (JOINER - size)
}

/** The tones of what it is fastened to. Nothing where it is by itself. */
function fastened({ take, shift, chance, fixed }: Asked): Mode[] | undefined {
  const size = joined(take)
  if (size === take.size) return undefined
  const { material, ring } = take
  return bodyModes({ material, size, ring, shift }, fixed('thing'), chance('touch')).map(
    (mode) => ({ ...mode, level: mode.level * driven(mode.hz) ** 1.2 }),
  )
}

/** What the thing makes of the slips when it takes them over. */
interface Squeal {
  /** How far it says itself when they let go, 0 to 1. */
  readonly sings: Over
  /** How many times a second they let go where it does. */
  readonly hz: Over
  /** How far that is a tone, 0 to 1, and no row of slips. */
  readonly sung: Over
  /** How strong it is: a tone that is torn loose like this breaks off and catches again all the time. */
  readonly strong: Over
}

/** The lowest tone it squeals on, in hertz, and the highest: a gate squeals no lower than its hinge. */
const SQUEALS = [380, 5000]

/**
 * How a thing squeals. It has to ring on from one slip to the next, as metal
 * and glass do and wood does not, and the two have to be smooth and to hold on
 * to each other. Nothing where that is never so.
 */
function squealOf(
  { take, span, chance }: Asked,
  pull: Over,
  modes: readonly Mode[],
): Squeal | undefined {
  const { material, roughness, stick } = take
  const able = along(ringOf(material, 1000), 0.1, 0.3) * along(roughness, 0.4, 0.15)
  const tones = modes.map(({ hz }) => hz).filter((hz) => hz > SQUEALS[0] && hz < SQUEALS[1])
  if (able === 0 || tones.length === 0) return undefined
  const [first] = tones.sort((a, b) => a - b)
  const sings: Over = (share) => able * along(stick(share), 0.6, 0.85)
  // At a middling pull it sings on its lowest tone, and what sings already is not pulled up as fast.
  const hz = squealing((share) => first * Math.min(pull(share), pull(share) ** 0.6), tones, span)
  const sung: Over = (share) => sings(share) * along(hz(share) / first, 0.4, 0.9)
  const flutter = wander(chance('flutter'), span, 18)
  const strong: Over = (share) => Math.max(0.05, 1 + 1.6 * flutter(share) * sung(share))
  return { sings, hz, sung, strong }
}

/** What is held while it sings rings for so many turns and no longer: it is no bell that is struck again and again. */
const held = (modes: readonly Mode[], ring: number, sings: number): Mode[] =>
  modes.map((mode) => {
    const turns = 15 * 12 ** ring
    return { ...mode, ring: mode.ring * Math.min(1, turns / (mode.hz * mode.ring)) ** sings }
  })

/** Slips that come fast are caught by a tone of the thing, so a squeak holds on to a pitch and leaps to the next. */
function caught(often: number, tone: number): number {
  if (often < 150) return often
  const near = tone > often ? tone / Math.round(tone / often) : tone * Math.round(often / tone)
  return often * (near / often) ** 0.85
}
