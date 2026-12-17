// How long what an instrument plays is heard once nothing damps it. A string
// that is struck or plucked dies away, each in its own time. What sounds for
// as long as its key is held, as an organ does, goes on for as long as a pedal
// holds it.

import { type PartSound } from './format'

/**
 * How long an old low note is heard beside one that was struck a beat ago, in
 * seconds: until it lies 25 dB under that, as measured from C1 to B2 with the
 * pedal down. Those with none ring as long without a pedal, which does nothing
 * for them. Any other instrument of the engine's goes on.
 */
export const FADES_SEC: Readonly<Record<string, number | undefined>> = {
  ...{ 'pedal-steel': 8.5, 'wire-lantern': 7.5, 'fm-glass': 7, 'tine-piano': 6.5 },
  ...{ 'felt-piano': 5.5, guitar: 4.5, zither: 4, 'prepared-piano': 4, 'acoustic-guitar': 3.5 },
  ...{ 'twin-bars': 3, 'string-bass': 2.2, 'acid-bass': 2, 'fm-bass': 1.2 },
  ...{ harp: 0, handpan: 0, ice: 0, mallets: 0, 'modal-bells': 0, 'tierce-bells': 0 },
  ...{ rewind: 0, 'west-coast': 0, 'ladder-bass': 0 },
}
/** The same for what was recorded, which is a grand piano as a rule: that lies 19 to 27 dB under it by then. */
const RECORDED_SEC = 8

/** How long a low note of a sound is heard with its pedal down, in seconds: for ever where it does not die away. */
export function fadesIn({ plays }: PartSound): number {
  if (plays.kind === 'recording') return RECORDED_SEC
  const { deviceId } = plays.patch.instrument
  // What was recorded of a bow or a breath goes round for as long as it is held, so that it can swell.
  const isStruck = plays.zones !== undefined && plays.swells === undefined
  return FADES_SEC[deviceId] ?? (isStruck ? RECORDED_SEC : Infinity)
}
