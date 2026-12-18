// Two things in contact that move past each other: a scrape, a creak, a saw.
// It is heard in two ways, and most rubbing is something of both. They slide,
// and the bumps of one run over those of the other. Or they hold on to each
// other until the pull is too much, slip, and hold on again. Either way the
// thing itself is set going and rings as long as it can.

import { bodyModes, lowestTone, MATERIALS } from '../materials'
import {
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
import { jerk, slips } from '../shapes/slips'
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
    const modes = bodyModes({ material, size, ring, shift }, fixed('thing'), chance('touch'))
    const lifted = modes.map((mode) => ({ ...mode, level: mode.level * driven(mode.hz) }))

    const out: Sides = [new Float32Array(span.frames), new Float32Array(span.frames)]
    const slid = sliding(ask, speed, pressure)
    await breathe()
    await heard(out, slid, 0.5, lifted, (share) => Math.sqrt(1 - stick(share)), ask)
    await breathe()
    // Asked for by itself: a small thing that is moved up far enough has no tone left that is heard.
    const lowest = lowestTone({ material, size, shift })
    const stuck = sticking(ask, speed, pressure, lowest)
    await breathe()
    await heard(out, stuck, 1, lifted, (share) => 1.2 * Math.sqrt(stick(share)), ask)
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
  speed: Over,
  pressure: Over,
  lowest: number,
): Rub {
  const { roughness, size } = take
  const { rate, round } = span
  const often: Over = (share) => {
    const pull = (speed(share) / 0.4) ** 1.3 * (pressure(share) / 0.5) ** -0.6
    return caught(Math.min(MOST, 1200 * 0.02 ** size * pull * shift), lowest)
  }
  const draw = chance('jerks')
  const drive = new Float32Array(span.frames)
  const long = 0.0001 * 4 ** size * rate
  for (const slip of slips(often, 0.08 + 0.8 * roughness, span, chance('slips'))) {
    const strength = slip.jerk * between(draw, 0.7, 1.3)
    jerk(drive, slip.at, long * between(draw, 0.8, 1.25), strength, round)
    // They often do not hold at once, and slip a little further.
    if (draw() > 0.35) continue
    const further = slip.at + long * between(draw, 1.5, 4)
    jerk(drive, further, long, strength * between(draw, 0.2, 0.6), round)
  }
  return { drive, direct: highPass(drive.slice(), span, (0.25 * rate) / long) }
}

/** Slips that come fast are caught by a tone of the thing, so a squeak holds on to a pitch and leaps to the next. */
function caught(often: number, tone: number): number {
  if (often < 150) return often
  const near = tone > often ? tone / Math.round(tone / often) : tone * Math.round(often / tone)
  return often * (near / often) ** 0.85
}
