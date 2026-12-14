// What a throat and a mouth do, whoever they belong to. Cords that let air
// through in puffs make a buzz, and the mouth lets four bands of it out
// louder than the rest. Which four is the vowel, how high all of them lie is
// the size of the animal, and neither has to do with the pitch.

/** The ways a mouth can stand. */
export const VOWELS = ['a', 'e', 'i', 'o', 'u', 'm'] as const
export type Vowel = (typeof VOWELS)[number]

/** The four bands a mouth lets through. */
export const BANDS = 4

/** Where the four lie in a grown person, in hertz, and how strong each is, in decibels. */
const MOUTHS: Readonly<Record<Vowel, readonly (readonly [number, number])[]>> = {
  a: [
    [700, 0],
    [1150, -4],
    [2550, -14],
    [3400, -18],
  ],
  e: [
    [480, 0],
    [1850, -10],
    [2500, -13],
    [3400, -18],
  ],
  i: [
    [290, 0],
    [2250, -17],
    [2950, -16],
    [3600, -20],
  ],
  o: [
    [480, 0],
    [850, -6],
    [2500, -24],
    [3350, -27],
  ],
  u: [
    [310, 0],
    [750, -12],
    [2300, -30],
    [3300, -34],
  ],
  m: [
    [250, 0],
    [1100, -24],
    [2100, -30],
    [3000, -34],
  ],
}

/** One band of a vowel, or of what lies between two of them. */
export interface Band {
  readonly hz: number
  readonly level: number
}

/** The band `n` of a mouth on its way from one vowel to another, for a grown person. */
export function bandOf(from: Vowel, to: Vowel, along: number, n: number): Band {
  const [hz, level] = MOUTHS[from][n]
  const [hzTo, levelTo] = MOUTHS[to][n]
  return {
    hz: hz * (hzTo / hz) ** along,
    level: 10 ** ((level + (levelTo - level) * along) / 20),
  }
}

/**
 * How many times as high the bands of a throat lie as a grown person's, from
 * a mouse, 0, over a person, 0.5, to a giant, 1.
 */
export function smallness(size: number): number {
  return size < 0.5 ? 8 ** (1 - 2 * size) : 0.33 ** (2 * size - 1)
}

/**
 * One swing of the cords at a share of its cycle: how fast the air through
 * them changes, which is what is heard. It opens slowly, shuts at once, and
 * the rest of the cycle is the cords at rest. `open` is the share they stand
 * open, `shut` how fast the last of it dies away.
 */
export function puff(share: number, open: number, shut: number): number {
  if (share >= open) return -Math.exp(-(share - open) * shut)
  const along = share / open
  return along * (2 - 3 * along)
}
