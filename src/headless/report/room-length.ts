// How long a room rings, in seconds, by the controls that say so. Most reverbs
// have one that is named for it and counts in seconds: after so long the room is
// 60 dB down. A plate counts from 0 to 1, and how long that is was measured. What
// says something else, such as how large a hall is, is left alone.

import { type PatchDevice } from '../../core/devices/patch'
import { STOCK_DEVICES } from '../piece/sounds'

/** A control that says how long a reverb rings. */
export interface Length {
  readonly control: string
  /** How long it rings as it is set, at the least and at the most. */
  readonly sec: number
  readonly least: number
  readonly most: number
  /** What the control says for so many seconds, or for hardly less. */
  readonly setTo: (sec: number) => number
}

/** The names of what sets how long a reverb rings in seconds. */
const LENGTHS = ['decay', 'ring', 'lowDecay', 'midDecay']

/** The controls that say how long a reverb rings, where that is known in seconds. */
export function lengthsOf({ deviceId, preset = '', params }: PatchDevice): Length[] {
  const device = STOCK_DEVICES.describe(deviceId)
  if (device?.category !== 'reverb') return []
  const set = { ...device.presets?.[preset], ...params }
  if (device.id === 'plate-reverb') {
    const sec = plateSec(set.decay ?? device.params.decay.default)
    const setTo = (its: number): number => floored(plateSet(its), 100)
    return [{ control: 'decay', sec, least: 0, most: plateSec(1), setTo }]
  }
  return LENGTHS.flatMap((control) => {
    const spec = device.params[control]
    if (spec?.unit !== 's') return []
    const setTo = (its: number): number => floored(its, its < 1 ? 100 : 10)
    const sec = set[control] ?? spec.default
    return [{ control, sec, least: spec.min, most: spec.max, setTo }]
  })
}

/**
 * How long a plate rings by its `decay` from 0 to 1, in seconds, and what that
 * says for so many. It was measured on a tenth of a second of noise: 1.1 s at
 * 0.3, 1.7 s at 0.5 and 3 s at 0.7.
 */
const plateSec = (decay: number): number => 1 / (0.08 - 1.6 * Math.log10(decay))
const plateSet = (sec: number): number => 10 ** ((0.08 - 1 / sec) / 1.6)

/** No longer than was reckoned, in so many steps to one. */
const floored = (value: number, steps: number): number => Math.floor(value * steps) / steps
