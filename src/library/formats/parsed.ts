// What a reader of an instrument's file gives: the zones that every reader of
// the package gives, and what the file says of where each sound lay when it was
// saved.

import { type ParsedInstrument } from '../../dsp/zones/report'
import { type Zone, type ZoneMap } from '../../dsp/zones/zone-map'
import { type NamedSound } from '../instrument-host'

/** A zone, and what its file calls it. */
export interface NamedZone extends Zone {
  name?: string
}

export interface NamedZoneMap extends ZoneMap {
  zones: NamedZone[]
}

/** The file of an instrument, read. What was not understood is said in `warnings`, in whole sentences. */
export interface ParsedFile extends ParsedInstrument {
  map: NamedZoneMap
  /** The sounds by the names that the zones have for them. Without this those names are paths beside the file. */
  sounds?: ReadonlyMap<string, NamedSound>
  /** What the file is, in a few words, where it is in order and plays no recordings. */
  without?: string
}
