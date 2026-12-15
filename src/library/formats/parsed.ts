// What a reader of an instrument's file gives: the zones that every reader of
// the package gives, and what the file says of where each sound lay when it was
// saved.

import { type ParsedInstrument } from '../../dsp/zones/report'
import { type Zone, type ZoneMap } from '../../dsp/zones/zone-map'
import { type NamedSound } from '../instrument-host'

/** A zone, and what its file calls it. */
export interface NamedZone extends Zone {
  name?: string
  /**
   * What its group is called, where that lies apart: it is chosen another way than
   * what the instrument is played by, and has keys that this leaves out. It can have
   * the notes of those, or chords and noises that lie there to be at hand.
   */
  apart?: string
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
