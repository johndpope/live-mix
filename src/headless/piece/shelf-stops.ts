// Which drums of a kit of a library others stop, as a part of a piece has to
// know it: beside what its file says of that, how long each of them sounds where
// nothing ends it.

import { ZONE_SAMPLER_PARAMS } from '../../dsp/devices/zone-sampler.gen'
import { stopsIn } from '../../library/formats/stops'
import { speedOf } from '../../library/playable'
import { type InstrumentZone, type LibraryInstrument } from '../../library/types'
import { type PartSound, type Stop } from './format'
import { type Shelf } from './shelf'
import { picksOf } from './shelf-picks'
import { resolvedZones } from './shelf-zones'

/**
 * How long a drum takes to go that another one ends, in seconds, where its file
 * does not say it: the sampler takes this long for 60 dB. It is 40 dB down after
 * 12 ms, which is at once to an ear, and slow enough to be no click.
 */
const GOES_SEC = 0.018

const KEYS = Array.from({ length: 128 }, (_, key) => key)

/** What ends the drums of a kit that others stop, by the keys they are struck on. Undefined where none does. */
export function stopsOf(
  shelf: Pick<Shelf, 'get'>,
  instrument: LibraryInstrument,
): PartSound['stops'] {
  const stops = stopsIn(shelf, instrument)
  if (stops.size === 0) return undefined
  const { min, max } = ZONE_SAMPLER_PARAMS.release
  const drums = drumsOn(instrument.zones)
  return new Map(
    KEYS.flatMap((key): [number, Stop][] => {
      const stop = stops.get(drums[key])
      if (!stop) return []
      const { by, fadeSec = GOES_SEC } = stop
      const its = {
        by: new Set(KEYS.filter((other) => by.has(drums[other]))),
        fadeSec: Math.min(max, Math.max(min, fadeSec)),
        wholeSec: wholeSecOf(shelf, instrument, drums[key], key),
      }
      return [[key, its]]
    }),
  )
}

/** The key of the drum that is heard on each key: one that has none plays what is nearest to it. */
function drumsOn(zones: readonly InstrumentZone[]): number[] {
  const strokes = KEYS.map((note) => ({ note, gain: 1, seconds: 0 }))
  return picksOf(resolvedZones(zones), strokes).map(({ among: [zone] }, key) =>
    Math.min(zone.hiKey, Math.max(zone.loKey, key)),
  )
}

/** How long the longest of the recordings of a drum sounds where it is struck on a key. */
function wholeSecOf(
  shelf: Pick<Shelf, 'get'>,
  { zones }: LibraryInstrument,
  drum: number,
  key: number,
): number {
  return zones.reduce((most, zone) => {
    const { lowNote, highNote, startFrame = 0, endFrame, loop } = zone
    const sound = drum >= lowNote && drum <= highNote ? shelf.get(zone.sound) : undefined
    if (sound?.type !== 'sound') return most
    if (loop) return Infinity
    const { seconds, sampleRate } = sound.heard
    const until = endFrame ? Math.min(seconds, endFrame / sampleRate) : seconds
    return Math.max(most, (until - startFrame / sampleRate) / speedOf(zone, key))
  }, 0)
}
