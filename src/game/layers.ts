// Which layers of a piece of music are in. Music that plays for an hour is
// kept alive by parts that come and go over it, and it follows a game best
// when they come by what happens in it. They are asked once a phrase, where
// music can change without a seam, and a few rules from use keep them from
// crowding in and from flapping.
//
// A layer is one of two kinds, by its `chance`. One that is certain belongs to
// the game: it is in for as long as its dials ask for it. One that is left to
// chance is a visitor: while its dials ask for it, it comes now and then, leaves
// by itself after a few phrases and is not back at once.

import { seededUnit } from '../core/clips/chance'
import { type Readings, wanted } from './dials'
import { type BankLayer } from './types'

/** What is always there of a phrase is under this name, beside the names of the layers. */
export const MAIN = 'main'

/** The layer that a part is in, if it is in one. A part that is named in two is in the first of them. */
export const layerWith = (
  layers: Readonly<Record<string, { readonly parts?: readonly string[] }>>,
  part: string,
): string | undefined => Object.keys(layers).find((name) => layers[name].parts?.includes(part))

/** What keeps layers from crowding in and from flapping. */
export const LINEUP = {
  /** How many come in at one phrase at most. */
  together: 2,
  /** In phrases: the shortest and the longest visit, and the least time between two of them. */
  stay: [2, 4],
  away: 2,
  /**
   * How long it takes a layer to come in or to go, in seconds, unless its bank
   * has another time for its coming. It is let finish before it turns round.
   */
  swell: 1.5,
} as const

/** How long a layer takes to come in, in seconds. */
export const swellOf = ({ swell = LINEUP.swell }: BankLayer = {}): number => swell

/** Two phrases that begin this close together are one phrase, asked about twice. */
const SAME_PHRASE = 0.1

/** Who is in from a phrase on. */
export interface LineupPhrase {
  readonly layers: ReadonlySet<string>
  /** Those that come in with this phrase, and those that leave with it. */
  readonly came: readonly string[]
  readonly left: readonly string[]
}

/** The layers of one piece of music. */
export interface Lineup {
  /**
   * Decides who is in the phrase that begins at `at`, by where the dials stand
   * now. Asked again about the same phrase it answers the same, with nobody
   * coming or leaving.
   */
  phrase(at: number, dials: Readings): LineupPhrase
  /** Who is in. */
  readonly layers: ReadonlySet<string>
  /**
   * The music has ended, and nobody is in. Visitors go on counting from here when
   * it begins again.
   */
  clear(): void
}

interface Seat {
  readonly name: string
  readonly layer: BankLayer
  in: boolean
  /** When it last came in or left. */
  turned: number
  /**
   * The phrase it leaves at whatever the dials say, and the one it last left at.
   * Both are counted.
   */
  until: number
  left: number
}

/**
 * Makes the lineup of the music called `music`. Its chances are drawn from
 * `seed`, that name and the count of its phrases.
 */
export function createLineup(
  music: string,
  layers: Readonly<Record<string, BankLayer>> | undefined,
  seed: number,
): Lineup {
  const seats = Object.entries(layers ?? {}).map(([name, layer]): Seat => ({
    name,
    layer,
    in: false,
    turned: -Infinity,
    until: Infinity,
    left: -Infinity,
  }))
  let asked = -Infinity
  let count = 0
  let here: ReadonlySet<string> = new Set()

  const visits = ({ layer: { chance = 1 } }: Seat): number => (chance < 1 ? 1 : 0)

  const comes = ({ name, layer: { chance = 1 }, left }: Seat): boolean =>
    chance >= 1 ||
    (count - left >= LINEUP.away && seededUnit(seed, 'layer', music, name, count) < chance)

  const stay = ({ name, layer: { chance = 1 } }: Seat): number => {
    if (chance >= 1) return Infinity
    const [least, most] = LINEUP.stay
    return least + Math.floor(seededUnit(seed, 'stay', music, name, count) * (most - least + 1))
  }

  return {
    get layers() {
      return here
    },
    phrase(at, dials) {
      if (at - asked < SAME_PHRASE) return { layers: here, came: [], left: [] }
      asked = at
      count += 1
      const free = seats.filter(
        (seat) => at - seat.turned >= Math.max(LINEUP.swell, seat.in ? swellOf(seat.layer) : 0),
      )
      const leaving = free.filter(
        (seat) => seat.in && (count >= seat.until || !wanted(seat.layer.when, dials, true)),
      )
      const coming = free
        .filter((seat) => !seat.in && wanted(seat.layer.when, dials) && comes(seat))
        // What the game asks for comes before a visitor, and then whoever has been away longest.
        // Among those who never came the bank's order counts.
        .sort((a, b) => visits(a) - visits(b) || (a.left === b.left ? 0 : a.left - b.left))
        .slice(0, LINEUP.together)
      for (const seat of leaving) Object.assign(seat, { in: false, turned: at, left: count })
      for (const seat of coming) {
        Object.assign(seat, { in: true, turned: at, until: count + stay(seat) })
      }
      here = new Set(seats.filter((seat) => seat.in).map((seat) => seat.name))
      return {
        layers: here,
        came: coming.map((seat) => seat.name),
        left: leaving.map((seat) => seat.name),
      }
    },
    clear() {
      for (const seat of seats) {
        if (seat.in) seat.left = count
        seat.in = false
        seat.turned = -Infinity
      }
      asked = -Infinity
      here = new Set()
    },
  }
}
