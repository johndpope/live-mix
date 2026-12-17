// How often compiled devices are told where their controls are while they stand
// in an audio context: those of a group, of a space and of the whole, and those
// a part has behind a node of the browser. Such a node follows a lane to the
// sample. A compiled device is told at every tick of the clock, and goes there
// smoothly. A twentieth of a second is often enough for a control that opens or
// turns, and far too seldom for one that an LFO has going to and fro.

import { type PatchDevice } from '../../core/devices/patch'
import { livesInContext } from './chain'
import { type Course } from './lanes'

/** How long a tick is where no LFO asks for shorter ones. */
export const TICK_SEC = 0.05
/**
 * How long one may be for an LFO of a round a second, so that what is told in
 * steps stays within a hundredth of its wave. One that is quicker goes further
 * in a tick, and the device that glides from step to step has come to rest
 * less by the next: with both, a tick goes with the root of a round.
 */
const ROUND_A_SECOND = 0.0135
/** A device is set once in a block at the most. */
const SHORTEST_SEC = 128 / 48_000
/** How long a device takes to be where it was told to go. */
const SETTLES_SEC = 0.015

/**
 * How long a tick has to be for devices in an audio context that these courses
 * move: the usual one where no LFO moves a compiled one of them. Those that
 * stand elsewhere are left out of the list.
 */
export function tickFor(
  devices: readonly (PatchDevice | undefined)[],
  courses: readonly Course[],
): number {
  const quickest = courses.reduce((least, { target, roundSec = Infinity }) => {
    const device = target.kind === 'control' ? devices[target.device] : undefined
    return device && !livesInContext(device) ? Math.min(least, roundSec) : least
  }, Infinity)
  return Math.min(TICK_SEC, Math.max(SHORTEST_SEC, ROUND_A_SECOND * Math.sqrt(quickest)))
}

/**
 * How long it takes at most until a compiled device has followed a control. So
 * it is moved as much sooner, to be there on the beat.
 */
export const followsSec = (tickSec: number): number => tickSec + SETTLES_SEC
