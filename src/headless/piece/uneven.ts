// Instruments that are louder on one key than on the next. Struck alike, one
// key of these stands out of a tune and the next sinks into it. A hand that
// performs a part hears its instrument first, and strikes each key for how loud
// it is meant to be. Where no hand does, or where the part has a range of its
// own, that is left to whoever writes it, who has to know of it.

/** A key of an instrument that is softer than another where both are struck alike, and by how much, in dB. */
export interface Softer {
  readonly key: string
  readonly than: string
  readonly by: number
}

/**
 * Two keys beside each other that lie furthest apart, and the softest of all
 * from C3 to C6 beside the loudest, each struck as hard as 80 of 127, as an ear
 * weighs them over their first half second. They are of the instrument as it
 * comes: what is set of it, or a preset, has others. Of 21 more that are struck,
 * plucked or have keys, none has two keys further apart than 9 dB, and most lie
 * within 5.
 */
export const UNEVEN: Readonly<Record<string, readonly [next: Softer, far: Softer] | undefined>> = {
  'felt-piano': [
    { key: 'D4', than: 'E4', by: 13 },
    { key: 'C6', than: 'A#3', by: 24 },
  ],
}
