// How air comes: never evenly. A gust is up in about a second and takes twice
// as long to go, the next one is there before the last has gone or leaves a
// lull, and inside each of them the air turns over itself a few times a
// second, the more the harder it blows.

import { type Over, type Span, wander } from './curves'
import { between, type Chance } from './noise'

/** Steps a second the sum of all gusts is worked out at. */
const STEPS = 50
/** Seconds from one gust to the next, more or less. */
const EVERY = 4.5

/** How hard it blows against the middle of it, in doublings: 1 is twice as fast, -1 half. */
export function gusts(chance: Chance, span: Span): Over {
  const seconds = span.frames / span.rate
  const count = Math.max(2, Math.ceil(seconds * STEPS))
  const air = new Float64Array(count + 1)
  // Gusts of a sound that ends were on their way before it began.
  let at = span.round ? between(chance, 0, EVERY) : -between(chance, 0, 2 * EVERY)
  const first = at
  for (;;) {
    const strong = between(chance, 0.35, 1)
    const rise = between(chance, 0.6, 1.56)
    const hold = between(chance, 0.1, 0.5) * EVERY
    const fall = between(chance, 1.2, 2.4) * rise
    if (span.round ? at - first >= seconds - 0.4 * EVERY : at >= seconds) break
    blow(
      air,
      at * (count / seconds),
      [rise, hold, fall].map((part) => part * (count / seconds)),
      strong,
      span.round,
    )
    at += between(chance, 0.55, 1.45) * EVERY
  }
  const eddies = wander(chance, span, 1.1)
  const small = wander(chance, span, 3.7)
  return (share) => {
    const place = Math.min(1, Math.max(0, share)) * count
    const before = Math.min(count - 1, Math.floor(place))
    const now = air[before] + (air[before + 1] - air[before]) * (place - before)
    return 1.9 * now - 1 + (0.15 + 0.35 * now) * eddies(share) + (0.06 + 0.16 * now) * small(share)
  }
}

/** One gust laid over the others: where two meet, the air is as fast as both together would push it. */
function blow(
  air: Float64Array,
  at: number,
  [rise, hold, fall]: readonly number[],
  strong: number,
  round: boolean,
): void {
  const count = air.length - 1
  for (let i = Math.ceil(at); i < at + rise + hold + fall; i += 1) {
    const since = i - at
    const up =
      since < rise
        ? ease(since / rise)
        : since < rise + hold
          ? 1
          : 1 - ease((since - rise - hold) / fall)
    const place = round ? ((i % count) + count) % count : i
    if (place < 0 || place > count) continue
    air[place] = 1 - (1 - air[place]) * (1 - strong * up)
  }
  if (round) air[count] = air[0]
}

const ease = (x: number): number => 0.5 - 0.5 * Math.cos(Math.PI * x)
