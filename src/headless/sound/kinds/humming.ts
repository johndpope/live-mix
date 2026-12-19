// What turns or beats without end: an engine, wings, a fan, a current. Each
// stroke is made by itself. Run together they are a tone, and drawn apart
// they can be counted. What tells a machine from a tone generator is that
// its strokes are not alike, each of its cylinders in a way of its own, and
// that all of it sits in something that rings.

import {
  along,
  around,
  atStrength,
  between,
  type Channels,
  gains,
  lay,
  leveled,
  lowPass,
  type Mode,
  noise,
  type Over,
  ringing,
  type Sides,
  type Span,
  thin,
  wander,
} from '../shape'
import { cycles, eased } from '../shapes/cycles'
import { meanOf, mostOf } from '../shapes/most'
import { amount, defineKind, glide, moving } from './kind'

/** Strokes after which a machine begins again: its cylinders, or its blades. */
const ROUND = 4
/** What a housing rings at, against the lowest of it. */
const HOUSING = [1, 1.9, 2.8, 4.1, 5.7, 8.3, 12, 17, 25]

export const humming = defineKind({
  about: 'What turns or beats without end: an engine, wings, a fan, a current.',
  handles: {
    pitch: glide('its lowest note, or how often it strokes', 60, { least: 4, most: 4000 }),
    strokes: moving('from one steady tone to strokes that can be counted', 0.3),
    roughness: moving('from even to uneven', 0.3),
    brightness: moving('from dull to bright', 0.4),
    air: moving('how much of it is air that moves', 0.2),
    wobble: moving('from steady to wavering', 0.1),
    body: amount('from bare to in a housing that rings', 0.4),
  },
  lasts: 'goes on',
  seconds: () => 2,
  width: () => 0.4,
  attack: 0.004,
  air: 0.15,
  detune: 1,
  async make({ take, span, chance, fixed, breathe }) {
    const { pitch, strokes, roughness, brightness, air, wobble, body } = take
    const { rate, frames } = span
    const out: Sides = [new Float32Array(frames), new Float32Array(frames)]
    // Uneven strokes that run together are many things at once, and one after another comes or goes as that moves.
    const unlike: Over = (share) => (1 - strokes(share)) * roughness(share)
    const more: Over = (share) => 8 * Math.max(0, unlike(share) - 0.3)
    const many = 1 + Math.round(mostOf(more))
    // What is over before it has swayed there and back would only be higher or lower as a whole, and
    // each take of it another animal. So a brief one sways about its own pitch.
    const brief = span.round ? 0 : along(frames / rate, 3, 1)
    /** How much there is of one of them. */
    const there = (n: number, share: number): number =>
      Math.min(1, Math.max(0, 4 * (more(share) - n) + 3))
    for (let n = 0; n < many; n += 1) {
      const sways = wander(chance('sway', n), span, 1.3)
      const middle = brief * meanOf(sways)
      const sway: Over = (share) => sways(share) - middle
      const off = n === 0 ? 0 : between(fixed('off', n), -1.4, 1.4)
      const hz: Over = (share) =>
        2 ** ((off * unlike(share)) / 12) *
        pitch(share) *
        2 ** ((3.5 * wobble(share) * sway(share)) / 12)
      const at = cycles(span, hz, ROUND)
      const tone = new Float32Array(frames)
      const puffs = new Float32Array(frames)
      beaten(tone, puffs, at, n)
      leveled(tone, (share) => there(n, share) * (1 - 0.9 * air(share)))
      const [left, right] = gains(many === 1 ? 0 : between(fixed('side', n), -1, 1))
      lay(out[0], tone, 0, left)
      lay(out[1], tone, 0, right)
      await breathe()
      for (const side of n === 0 && mostOf(air) > 0 ? [0, 1] : []) {
        const wind = noise(span, chance('air', side), 'pink')
        lowPass(wind, span, (share) => 500 * 2 ** (4.5 * brightness(share)))
        for (let i = 0; i < frames; i += 1) wind[i] *= puffs[i]
        leveled(wind, (share) => 0.9 * air(share) ** 1.3)
        lay(out[side], wind, 0)
      }
      await breathe()
    }
    // As loud where it is one as where it is many.
    const alike: Over = (share) => {
      let all = 0
      for (let n = 0; n < many; n += 1) all += there(n, share)
      return Math.sqrt(many / all)
    }
    for (const side of out) leveled(side, alike)
    return housed(out, span, body, 110 * (pitch(0) / 60) ** 0.35, fixed('housing'))

    /** A stroke at every moment of `at`. */
    function beaten(tone: Float32Array, puffs: Float32Array, at: Float64Array, n: number): void {
      const each = chance('strokes', n)
      const own = fixed('cylinders', n)
      const cylinders = Array.from({ length: ROUND }, () => [2 * own() - 1, 2 * own() - 1])
      const last = at.length - 1
      const starts = at.slice()
      for (let i = 1; i < last; i += 1) {
        const rough = roughness(at[i] / frames)
        const late = cylinders[i % ROUND][1] * 0.1 + (2 * each() - 1) * 0.06
        starts[i] += rough * late * (at[i + 1] - at[i])
      }
      // A loop is joined in the middle of a stroke and not at the edge of one,
      // and the rest of a swarm is never in step with the first of it.
      const under = n > 0 ? fixed('step', n)() : span.round ? 0.5 : 0
      for (let i = last; i >= 0; i -= 1) starts[i] -= under * at[1]
      for (let i = 0; i < last && starts[i] < frames; i += 1) {
        const share = Math.min(1, Math.max(0, starts[i] / frames))
        const rough = roughness(share)
        const apart = strokes(share)
        const period = starts[i + 1] - starts[i]
        const level = Math.max(
          0,
          1 + rough * (0.5 * cylinders[i % ROUND][0] + 0.7 * (2 * each() - 1)),
        )
        // Drawn apart, a stroke is as short as it can be for what it is, and not for how seldom it comes.
        const short = Math.min(0.3 * period, 0.03 * rate)
        const width = Math.max(5, period + (short - period) * apart ** 0.7)
        const rise = Math.max(2.5, 0.5 * width * 0.04 ** brightness(share))
        const from = Math.max(span.round ? -frames : 0, Math.ceil(starts[i]))
        const to = Math.min(frames, Math.ceil(starts[i + 1]))
        for (let k = from; k < to; k += 1) {
          const into = k - starts[i]
          const y =
            into < rise
              ? eased(into / rise)
              : into < width
                ? 1 - eased((into - rise) / (width - rise))
                : 0
          const place = k < 0 ? k + frames : k
          tone[place] += level * y
          puffs[place] += level * (1 - apart + apart * y)
        }
      }
    }
  },
})

/** Both sides in what holds them: as they are, and as all of it rings along. */
function housed(
  sides: Sides,
  span: Span,
  body: number,
  lowest: number,
  chance: () => number,
): Channels {
  const all = sides[0].map((x, i) => x + sides[1][i])
  thin(all, span, 300)
  const modes: Mode[] = HOUSING.map((ratio) => ({
    hz: lowest * around(chance, ratio, 0.1),
    level: around(chance, 1, 0.5) / Math.sqrt(ratio),
    ring: (0.03 + 0.15 * body) / ratio ** 0.4,
    side: between(chance, -0.6, 0.6),
  }))
  const [left, right = left] = ringing(all, modes, span)
  for (const x of sides) thin(x, span, 200)
  atStrength(left, body)
  atStrength(right, body)
  for (const [n, rung] of [left, right].entries()) {
    atStrength(sides[n], 1 - 0.7 * body)
    lay(sides[n], rung, 0)
  }
  return sides
}
