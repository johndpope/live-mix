// The layers of a game's music: parts of a piece that come and go together
// while it plays. What no layer names is always there.

/** What is always there of a phrase is under this name. */
export const MAIN = 'main'

/** The layers by their names, each with the parts of the piece that are in it. */
export type Layers = Readonly<Record<string, { readonly parts?: readonly string[] }>>

/** The layer that a part is in. One that is named in two is in the first of them. */
export const layerOf = (layers: Layers, part: string): string =>
  Object.keys(layers).find((name) => layers[name].parts?.includes(part)) ?? MAIN
