// The layers of a game's music: parts of a piece that come and go together
// while it plays. What no layer names is always there.

import { layerWith, MAIN } from '../../game/layers'

export { MAIN }

/** The layers by their names, each with the parts of the piece that are in it. */
export type Layers = Readonly<Record<string, { readonly parts?: readonly string[] }>>

/** The layer that a part is in, or what is always there. */
export const layerOf = (layers: Layers, part: string): string => layerWith(layers, part) ?? MAIN
