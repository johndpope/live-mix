// How people talk when nobody can tell what they say. Syllables come four to
// six a second, a handful to a breath, the voice sinks towards the end of
// each breath, and then they listen for a while. One who calls holds on to
// one vowel for as long as the air lasts.

import { type Over, type Span } from './curves'
import { eased } from './cycles'
import { between, type Chance } from './noise'

/** Steps a second a plan is worked out at. */
const STEPS = 100

/** What one throat of many does, at a share of the way. */
export interface Chatter {
  /** How loud the voice is, 0 between two words. */
  readonly voice: Over
  /** What the pitch is multiplied by. */
  readonly tune: Over
  /** How loud the hiss of a consonant is. */
  readonly hiss: Over
  /** Where the mouth is in a list of vowels, 0 to 1, going to another with every syllable. */
  readonly mouth: Over
}

/** The talk of one throat, or where `held` is set, its calls. In a loop the last word is followed by the first. */
export function chatter(chance: Chance, span: Span, held: boolean): Chatter {
  const count = Math.max(2, Math.ceil((span.frames / span.rate) * STEPS))
  const voice = new Float32Array(count)
  const hiss = new Float32Array(count)
  const tune = new Float32Array(count).fill(1)
  const mouth = new Float32Array(count)
  // Everybody was talking already when it began.
  let at = -Math.round(between(chance, 0, 2) * STEPS)
  let stood = chance()
  const end = span.round ? at + count : count
  while (at < end) {
    const syllables = held ? 1 : 2 + Math.floor(between(chance, 0, 9))
    for (let n = 0; n < syllables && at < end; n += 1) {
      const long = held ? between(chance, 0.8, 2.6) : between(chance, 0.12, 0.28)
      const strong = between(chance, 0.4, 1)
      const high = (held ? 1.15 : 1.18 - (0.35 * n) / syllables) * between(chance, 0.92, 1.12)
      const stands = chance()
      const consonant = held || chance() < 0.35 ? 0 : between(chance, 0.2, 1)
      const steps = Math.max(3, Math.round(long * STEPS))
      for (let i = 0; i < steps; i += 1) {
        const along = i / steps
        const place = placed(at + i)
        if (place < 0) continue
        const bend = held
          ? 0.3 * Math.sin(Math.PI * along ** 0.6) - 0.15
          : 0.07 * Math.sin(5 * along)
        voice[place] = strong * Math.sin(Math.PI * along ** 0.7) ** (held ? 0.5 : 0.7)
        tune[place] = high * (1 + bend)
        // A mouth is on its way from one vowel to the next for half of the time, and that is most of what is heard as talk.
        mouth[place] = stood + (stands - stood) * eased(Math.min(1, along / 0.5))
      }
      stood = stands
      const burst = Math.round(between(chance, 0.04, 0.1) * STEPS)
      for (let i = 0; i < burst; i += 1) {
        const place = placed(at + i - burst + 2)
        if (place >= 0)
          hiss[place] = Math.max(
            hiss[place],
            consonant * Math.sin((Math.PI * (i + 1)) / (burst + 1)),
          )
      }
      at += steps
    }
    at += Math.round((held ? between(chance, 0.2, 1.2) : between(chance, 0.2, 1.8)) * STEPS)
  }
  return { voice: read(voice), hiss: read(hiss), tune: read(tune), mouth: read(mouth) }

  /** Where a step lies in the plan, or -1 for one outside it. */
  function placed(step: number): number {
    if (span.round) return ((step % count) + count) % count
    return step < count ? Math.max(-1, step) : -1
  }

  function read(list: Float32Array): Over {
    return (share) => {
      const place = (share - Math.floor(share)) * count
      const before = Math.min(count - 1, Math.floor(place))
      const after = span.round ? (before + 1) % count : Math.min(count - 1, before + 1)
      return list[before] + (list[after] - list[before]) * (place - before)
    }
  }
}
