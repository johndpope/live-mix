// How clear each part is in each section, beside all that sounds with it. A
// part that goes along with another is asked about together with it: a
// section of violins and the one that leads it are one tune. And of many
// voices at once none is as clear as one of two, and nobody misses it. Only
// what is followed has to stand out of any crowd.

import { type Section } from '../piece/format'
import { type Role } from '../piece/roles'
import { type PlacedSection } from '../piece/timeline'
import { GROWS, type Masking, type Rows } from './masking'
import { playsIn } from './notes'
import { voicesIn } from './voices'

/** A part with less than this left of its loudness is hidden. */
const HIDDEN = 0.07
/** In a crowd it is hidden with less than this much of what each would keep of equals in one place. */
const OF_EQUALS = 0.6
/** What a listener follows is hidden as soon in a crowd as beside one other. */
const FOLLOWED: ReadonlySet<Role> = new Set(['lead', 'voice'])
/** What only colours the air, or goes by, is there with less than half of that. */
const COLOURS: ReadonlySet<Role> = new Set(['texture', 'effect'])
const COLOUR = 0.4
export const isColour = (role: Role): boolean => COLOURS.has(role)

/** How a part stands in a section. */
export interface Standing {
  /** The part with those that go along with it, by their numbers. */
  readonly voice: readonly number[]
  /** What is left of the loudness of all of them, 0 to 1, and what has to be at least. */
  readonly share: number
  readonly least: number
  /** How loud the part is by itself, in no unit: what weighs one section against another. */
  readonly alone: number
}

/** A section with every place it is played at. */
export interface Crowd {
  readonly section: Section
  readonly stretches: readonly Rows[]
  /** How each part that plays in it stands, by its number. */
  readonly standing: ReadonlyMap<number, Standing>
}

/** Every section of a piece once, with who is heard in it. */
export function crowdsIn(
  masking: Masking,
  places: readonly (Rows & { readonly place: PlacedSection })[],
): Crowd[] {
  const names = new Set(places.map(({ place }) => place.section.name))
  return [...names].map((name) => {
    const stretches = places.filter(({ place }) => place.section.name === name)
    const [{ place }] = stretches
    const voices = voicesIn(
      masking.parts.map(({ part }) => part),
      place,
    )
    const standing = masking.parts.flatMap(({ part: { part } }, index) => {
      if (!playsIn(part, place.section)) return []
      const voice = voices.of(index)
      return [
        [
          index,
          {
            ...{ voice, share: masking.heard(voice, stretches).share },
            least: leastOf(part.role, voices.count),
            alone: masking.heard([index], stretches).alone,
          },
        ] as const,
      ]
    })
    return { section: place.section, stretches, standing: new Map(standing) }
  })
}

/** What has to be left of a part that sounds beside so many voices, its own among them: one at least. */
function leastOf(role: Role, voices: number): number {
  const equal = Math.max(1, voices) ** GROWS - Math.max(0, voices - 1) ** GROWS
  const least = FOLLOWED.has(role) ? HIDDEN : Math.min(HIDDEN, OF_EQUALS * equal)
  return isColour(role) ? least * COLOUR : least
}

/**
 * How clear a part is over the whole piece: how often it has what it has to
 * have at least. 1 is as little as is heard, and from about 4 on it is clear.
 */
export function clearnessOf(crowds: readonly Crowd[], index: number): number {
  let clear = 0
  let all = 0
  for (const { standing } of crowds) {
    const found = standing.get(index)
    if (!found) continue
    clear += (found.alone * found.share) / found.least
    all += found.alone
  }
  return all > 0 ? clear / all : 0
}
