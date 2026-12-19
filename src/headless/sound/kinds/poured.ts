// Water. Where it can be counted it is made bubble by bubble and drop by
// drop, and where it cannot, the rest of it is a wash of noise under them, so
// that a stream is heard as many small things and a waterfall still has
// water in it. A hard floor answers a drop with a tick and deep water with a
// bubble, which is nearly all that tells rain from a pond.

import {
  along,
  bandPass,
  between,
  type Channels,
  highPass,
  lay,
  leveled,
  lowPass,
  moments,
  noise,
  type Over,
  ping,
  rmsOf,
  type Sides,
  thin,
  wander,
} from '../shape'
import { bubble, rising } from '../shapes/bubbles'
import { meanOf, mostOf } from '../shapes/most'
import { amount, defineKind, moving } from './kind'

/** More than this in a second are not told apart, and the wash stands for them. */
const COUNTED = 1600
/** Up to so much water a drop is heard by itself, and from so much on it is one of many. */
const ALONE = [0.08, 0.25] as const
/** Seconds after which one drop comes, so that no edge of the sound cuts into it and leaves a push to one side. */
const LANDS = 0.0015
/** Over so much water there is a wash under its drops, and over a little more it is felt as well. */
const WASHES = 0.3
const SURGES = 0.4

/** How many drops or bubbles come in a second. */
const often = (amount: number): number => 1.2 * 4500 ** amount
/** How loud so much water is. */
const loud = (amount: number): number => 10 ** (1.6 * (amount - 1))

export const poured = defineKind({
  about: 'Water: a drip, a stream, a pour, bubbles, rain on a floor, surf.',
  handles: {
    amount: moving('from a drip to a waterfall', 0.4),
    size: moving('of its bubbles, from fizz to a glug', 0.4),
    depth: amount('from onto a hard floor to into deep water', 0.5),
    vessel: moving('from none to a bottle, and a move is one that fills', 0),
    splash: moving('from a smooth flow to one that breaks', 0.3),
    foam: moving('from clear water to foam', 0.2),
  },
  lasts: 'goes on',
  seconds: () => 2,
  // A tap drips in one place. From some three drops a second on they fall all around.
  width: ({ amount }) => Math.min(0.6, 6 * mostOf(amount)),
  attack: 0.001,
  air: 0.15,
  detune: 2,
  async make({ take, span, shift, chance, breathe }) {
    const { amount, size, depth, vessel, splash, foam } = take
    const { rate, frames, round } = span
    const out: Sides = [new Float32Array(frames), new Float32Array(frames)]

    const counted: Over = (share) => Math.min(COUNTED, often(amount(share)))
    const breaks = wander(chance('breaks'), span, 4)
    const sways = wander(chance('sways'), span, 11)
    const broken: Over = (share) =>
      Math.exp(splash(share) ** 1.5 * (1.8 * breaks(share) + 1.3 * sways(share)))

    await drops()
    for (const side of [0, 1]) {
      if (mostOf(amount) > WASHES) await wash(side)
      if (mostOf(foam) > 0) await froth(side)
      if (mostOf(amount) > SURGES) await deep(side)
    }
    return held(out)

    /** Every drop and every bubble that can be told apart. */
    async function drops(): Promise<void> {
      const when = moments(chance('when'), span, counted, (share) => 0.5 * splash(share))
      const each = chance('each')
      // As much time as passes from one drop to the next holds one of them.
      if (!round && (meanOf(counted) * frames) / rate < 1) when.length = 0
      // A drip that is asked for is heard at once, and one that goes round has a drop in it.
      if (!round) when.unshift(when.length === 0 ? Math.round(LANDS * rate) : 0)
      else if (when.length === 0) when.push(Math.floor(each() * frames))
      const rings: Sides = [new Float32Array(frames), new Float32Array(frames)]
      let done = 0
      for (const at of when) {
        const share = at / frames
        const strong = between(each, 0.3, 1)
        const side = between(each, -1, 1)
        const wet = each() < depth
        // Against something hard it is a tick, no two of one pitch, and gone in a few thousandths.
        const knock = wet ? 0.3 * (1 - depth) + 0.06 : 1
        // By itself it is heard for what it is, and has to be larger than a needle.
        const lone = 1 - along(amount(share), ...ALONE)
        const hz = shift * 1100 * 9 ** (each() ** 0.8 * (1 - 0.5 * lone)) * 0.6 ** size(share)
        ping(rings, span, at, {
          hz,
          level: knock * strong ** 2,
          ring: Math.max(between(each, 1.5, 5) / hz, 0.005 * lone),
          side,
        })
        if (wet) {
          const big = size(share)
          // The drops of one tap are nearly alike, and no two of a brook are.
          const unlike = Math.min(1, 0.35 + 1.2 * amount(share))
          const large = 0.45 * (1 - unlike) + unlike * each() ** 1.5
          const radius = (0.3 * 5 ** big * (3.6 * 5 ** big) ** large) / shift
          // The largest are few, and as weak as the pull that made them.
          const level = strong * radius ** 0.5 * (1.02 - large ** 3)
          const near = 0.08 + 0.6 * (1 - amount(share)) ** 2
          ping(
            rings,
            span,
            at + between(each, 0.002, 0.012) * rate,
            bubble(radius, level, side),
            rising(each, near),
          )
        }
        done += 1
        if (done % 2000 === 0) await breathe()
      }
      // As loud as so much water is, however many of its drops are counted.
      let sum = 0
      for (let i = 0; i < 64; i += 1) sum += counted((i + 0.5) / 64) / 64
      const one = Math.max(rmsOf(rings[0]), rmsOf(rings[1])) / Math.sqrt(sum)
      // All of them may lie higher than the sample rate reaches, and then there is nothing to bring to a level.
      if (one === 0) return
      const lowest = meanOf(amount) < ALONE[1] ? 90 * shift : 0
      for (const [n, x] of rings.entries()) {
        // A tick of a cycle or two pushes to one side, which is no sound.
        if (lowest > 0) highPass(x, span, lowest)
        leveled(
          x,
          (share) => (loud(amount(share)) * broken(share)) / (one * Math.sqrt(counted(share))),
        )
        lay(out[n], x, 0)
      }
      await breathe()
    }

    /** The water nobody can count. */
    async function wash(side: number): Promise<void> {
      const x = noise(span, chance('wash', side), 'pink')
      const middle: Over = (share) => (shift * 2600) / (0.5 * 9 ** size(share))
      bandPass(x, span, middle, 0.4)
      const tear = wander(chance('tear', side), span, 23)
      leveled(x, (share) => {
        const now = amount(share)
        const uncounted = 3.2 * Math.max(0, now - WASHES)
        return loud(now) * uncounted * broken(share) * Math.exp(0.5 * splash(share) * tear(share))
      })
      lay(out[side], x, 0)
      await breathe()
    }

    /** Foam: thousands of the smallest bubbles that burst, each a tick too high for a pitch. */
    async function froth(side: number): Promise<void> {
      const x = noise(span, chance('foam', side))
      for (let i = 0; i < frames; i += 1) x[i] *= x[i] * x[i] * 0.4
      highPass(x, span, 2500 * shift)
      lowPass(x, span, 11_000)
      const fizz = wander(chance('fizz', side), span, 9)
      leveled(
        x,
        (share) =>
          0.9 * foam(share) ** 1.3 * loud(0.35 + 0.65 * amount(share)) * (1 + 0.5 * fizz(share)),
      )
      lay(out[side], x, 0)
      await breathe()
    }

    /** What falls deep is felt: a surge under all of it. */
    async function deep(side: number): Promise<void> {
      const x = noise(span, chance('deep', side), 'brown')
      lowPass(highPass(x, span, 45), span, 260)
      const surge = wander(chance('surge', side), span, 2.3)
      leveled(x, (share) => {
        const now = amount(share)
        const heavy = Math.max(0, now - SURGES) * (0.2 + size(share)) * (0.2 + depth)
        return 2 * loud(now) * heavy * Math.exp(1.2 * splash(share) * surge(share))
      })
      lay(out[side], x, 0)
      await breathe()
    }

    /** In a vessel the air over the water rings, higher the less of it is left. */
    function held(sides: Sides): Channels {
      if (mostOf(vessel) <= 0) return sides
      for (const x of sides) {
        const air = x.slice()
        const second = x.slice()
        const hz: Over = (share) => shift * 220 * 8 ** vessel(share)
        bandPass(air, span, hz, (share) => 2 + 9 * vessel(share))
        bandPass(
          second,
          span,
          (share) => 2.9 * hz(share),
          (share) => 2 + 9 * vessel(share),
        )
        const closed: Over = (share) => Math.min(1, vessel(share) / 0.25)
        leveled(x, (share) => 1 - 0.75 * closed(share))
        lay(
          x,
          leveled(air, (share) => 2.6 * closed(share)),
          0,
        )
        lay(
          x,
          leveled(second, (share) => 1.5 * closed(share)),
          0,
        )
        // Glass and walls give nothing low, and the least of a vessel is one.
        thin(x, span, (share) => 120 * Math.min(1, vessel(share) / 0.04))
      }
      return sides
    }
  },
})
