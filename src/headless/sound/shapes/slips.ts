// Two surfaces that hold on to each other and let go, again and again: a
// hinge, a bow, a shoe on a clean floor. While they hold, the pull on them
// grows, the faster the more they are moved. Past what the pressure can hold
// they slip, and it begins anew. So what is heard goes up in pitch with the
// speed and down with the pressure, and a longer hold ends in a harder jerk.

import { type Moving, type Over, type Span, valueAt } from './curves'
import { between, type Chance } from './noise'

/** One time that they let go. */
export interface Slip {
  /** The frame, which need not be a whole one: at a few thousand slips a second a whole one would be out of tune. */
  readonly at: number
  /** How hard, against the usual: the longer they held the harder. */
  readonly jerk: number
}

/** Frames over which the pull is taken to grow evenly. */
const STEP = 16

/** Under this no two holds are quite alike, however smooth the two are, unless it says so itself. */
const HAND = 0.08

/**
 * When they slip. `often` is how many times a second they would if each hold
 * were like the last, and `uneven` how unlike they are, from 0 to 1. Round a
 * loop the last hold ends where the first begins.
 */
export function slips(often: Over, uneven: Moving, span: Span, chance: Chance): Slip[] {
  const { rate, frames, round } = span
  const steps = Math.ceil(frames / STEP)
  const pulled = new Float64Array(steps + 1)
  for (let n = 0; n < steps; n += 1) {
    const share = ((n + 0.5) * STEP) / frames
    pulled[n + 1] = pulled[n] + (Math.max(0, often(Math.min(1, share))) * STEP) / rate
  }
  const all = pulled[steps]
  const holds: number[] = []
  let sum = 0
  let step = 0
  while (sum < all && holds.length < 400_000) {
    while (step < steps && pulled[step + 1] <= sum) step += 1
    const unlike = valueAt(uneven, step / steps)
    const missed = chance() < 0.12 * unlike ? between(chance, 0.3, 0.9) : 0
    const strays = 0.03 * Math.min(1, unlike / HAND) + 0.5 * unlike ** 1.5
    const hold = Math.max(0.15, 1 + strays * (2 * chance() - 1) + missed)
    holds.push(hold)
    sum += hold
  }
  const fits = round && sum > 0 ? all / sum : 1
  const found: Slip[] = []
  let goal = round ? 0 : holds[0] * between(chance, 0, 0.5)
  let n = 0
  for (const hold of holds) {
    while (n < steps && pulled[n + 1] <= goal) n += 1
    if (n >= steps) break
    const along = (goal - pulled[n]) / (pulled[n + 1] - pulled[n])
    const at = (n + along) * STEP
    if (at >= frames) break
    found.push({ at, jerk: hold })
    goal += hold * fits
  }
  return found
}

/** A push into `drive` that begins between two frames: it swells and ebbs over so many of them, and is worth `strength` in all. */
export function jerk(
  drive: Float32Array,
  at: number,
  long: number,
  strength: number,
  round: boolean,
): void {
  const frames = drive.length
  const each = (2 * strength) / long
  for (let i = Math.ceil(at), end = at + long; i < end; i += 1) {
    if (i >= frames && !round) return
    drive[i % frames] += each * Math.sin((Math.PI * (i - at)) / long) ** 2
  }
}
