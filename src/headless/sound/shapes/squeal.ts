// A squeal: two things that hold on to each other and let go so often, and so
// evenly, that it is heard as a tone. In a thing that rings it is the thing
// that says when they let go, since its own swing tears them apart once in
// every turn, or once in every second or third while they are moved slowly.
// So a hinge or a brake sings on one of the tones of what it holds. More speed
// pulls that tone up a little and more pressure pulls it down, and past what
// it can be pulled it leaps to the next.

import { type Over, type Span } from './curves'

/** Frames, or a little less, over which the pull is taken as still. */
const STEP = 64
/** So many times a second is never. */
const STILL = 1e-3
/** Under its lowest tone a thing lets go once in so many turns of it, at most. Slower than that nothing is caught. */
const TURNS = 8
/** How far it follows the pull away from a tone, as a share of the way in octaves. */
const FOLLOWS = 0.25
/** How much nearer another tone has to lie before it leaps, in octaves: what sings goes on singing. */
const HOLDS_ON = 0.12
/** Seconds in which it nears where it is pulled, so a leap is a short slide. */
const SLIDE = 0.012

/**
 * How many times a second they let go, where they would do so `wanted` times
 * if the thing did not ring. `tones` are those of the thing in hertz, from the
 * lowest up. In a loop it ends on the tone it began on.
 */
export function squealing(wanted: Over, tones: readonly number[], span: Span): Over {
  const { rate, frames, round } = span
  const slow = Array.from({ length: TURNS - 1 }, (_, n) => tones[0] / (TURNS - n))
  const all = [...slow, ...tones].map(Math.log2)
  const pull = (share: number): number => Math.log2(Math.max(STILL, wanted(share)))
  const steps = Math.max(1, Math.ceil(frames / STEP))
  const nears = 1 - Math.exp(-frames / steps / (SLIDE * rate))
  const sung = new Float64Array(steps + 1)
  let tone = nearest(all, pull(0))
  let at = tone + FOLLOWS * (pull(0) - tone)
  // A loop is gone round twice, and only the second time is kept: it begins where the first one ended.
  for (let turn = round ? 0 : 1; turn < 2; turn += 1) {
    for (let n = 0; n <= steps; n += 1) {
      const pulled = pull(n / steps)
      const other = nearest(all, pulled)
      if (Math.abs(pulled - other) + HOLDS_ON < Math.abs(pulled - tone)) tone = other
      at += (tone + FOLLOWS * (pulled - tone) - at) * nears
      sung[n] = at
    }
  }
  return (share) => {
    const place = Math.min(1, Math.max(0, share)) * steps
    const before = Math.min(steps - 1, Math.floor(place))
    return 2 ** (sung[before] + (sung[before + 1] - sung[before]) * (place - before))
  }
}

/** The tone that lies nearest, all in octaves. Under the lowest of them nothing holds it. */
function nearest(tones: readonly number[], pulled: number): number {
  if (pulled < tones[0]) return pulled
  let best = tones[0]
  for (const tone of tones) if (Math.abs(tone - pulled) < Math.abs(best - pulled)) best = tone
  return best
}
