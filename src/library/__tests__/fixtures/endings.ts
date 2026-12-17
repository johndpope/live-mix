// Who ends whom among the zones that the file of an instrument comes to. Which
// number a group is given in the map is nobody's business, so the tests of the
// readers ask for this alone.

import { normalizeZoneMap } from '../../../dsp/zones/zone-map'
import { type NamedZoneMap } from '../../formats/parsed'

/** Whose strokes end whose, by what the file calls its zones: `Closed ends Open`. */
export function endingsIn(map: NamedZoneMap): string[] {
  const named = map.zones.map(({ name }) => name)
  const { zones } = normalizeZoneMap(map).map
  return zones.flatMap(({ choke: its }, struck) =>
    zones.flatMap(({ choke }, sounding) =>
      its?.group !== undefined && choke?.by?.includes(its.group)
        ? [`${named[struck]} ends ${named[sounding]}`]
        : [],
    ),
  )
}
