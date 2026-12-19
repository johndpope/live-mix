// What the kinds of layer share, so that each of them is only what makes it
// itself: noise, filters, things that ring, events by the thousand, levels.
// Everything takes a rate, works on plain arrays, and is told whether the
// sound goes round. In a loop each of them joins its end to its start by
// itself.
//
// Chance comes in as a stream of draws (`ask.chance('drops')` of a kind), and
// nothing here draws from anywhere else.

export {
  along,
  curve,
  type CurveOptions,
  type Moving,
  type Over,
  type Span,
  valueAt,
  wander,
  wholeCycles,
} from './shapes/curves'
export { lay, moments, seldomLarge } from './shapes/events'
export { bandPass, dull, highPass, lowPass, thin } from './shapes/filters'
export { dying, edges, faded, foldRound, goneAt, leveled, soften, widened } from './shapes/levels'
export { type Channels, gains, type Mode, ping, ringing, type Sides, touch } from './shapes/modes'
export {
  around,
  atStrength,
  between,
  type Chance,
  noise,
  type NoiseColour,
  rmsOf,
} from './shapes/noise'
export { atSpeed, type SpeedOptions } from './shapes/speed'
