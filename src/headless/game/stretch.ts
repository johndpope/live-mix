// A stretch of a script. Whoever puts one moment right in a script of three
// minutes would wait for all of it each time. So the script is played from its
// start, which puts the music, the beds and what is held where they are by
// then, and nothing is worked out before the stretch. What is over by then is
// not even made. A line is never taken to be over: it may have waited for
// others to be said, and to have it is only to read a file.

import { resolveSpace } from '../../core/tracks/space'
import { goneAfter } from '../../game/beds'
import { type SpaceName, SPACES } from '../../game/spaces'
import { type BankPhrase, type GameBank } from '../../game/types'
import { type Checked, FieldReader, inside, type NumberRule } from '../fields'
import { amount } from '../say'
import { type Asked, askedIn } from './asked'
import { MAIN } from './layers'
import { type Call, MOST_SECONDS, type Script } from './script'
import { type Baked, type Thing } from './thing'

/** From when to when a script is heard, in seconds from its start. */
export interface Stretch {
  readonly from: number
  readonly to: number
}

/**
 * It is worked out from so long before it, in seconds, or from as long as a room of the script
 * rings: what rings on from there is heard in it, and so is what turns something down and comes back.
 */
const RINGS_ON = 6
/**
 * What was asked for so long before that is over, in seconds, unless it is held, or goes on for
 * longer by itself. So is music that another took the place of: a change waits for less than that.
 */
const IS_OVER = 30

/** The list of a bank in which that stands. */
const LIST_OF: Partial<Record<Call['what'], 'sounds' | 'stings' | 'lines'>> = {
  ...{ play: 'sounds', hold: 'sounds', letGo: 'sounds', sting: 'stings', say: 'lines' },
}

const TIME: NumberRule = { what: 'a time in seconds', least: 0, most: MOST_SECONDS }

/** What is played of a script, from its start on. */
export interface ScriptPart extends Script {
  /** What is asked for in it, and is heard. */
  readonly asked: Asked
  /** From when on it is worked out, in seconds. */
  readonly workedFrom: number
  /** Music that was over before that. How long its phrases are still decides when the next began. */
  readonly over: ReadonlySet<string>
  /** The ambiences of the bank as they are played for it. */
  readonly ambience: NonNullable<GameBank['ambience']>
}

/** Reads which stretch of so many seconds is asked for. One that is all of them is none. */
export function readStretch(value: unknown, seconds = MOST_SECONDS): Checked<Stretch | undefined> {
  const reader = new FieldReader()
  const its = reader.list(value, 'stretch', 'numbers', 2) ?? []
  const [from = 0, end = seconds] = its.map((each, index) =>
    reader.number(each, inside('stretch', index), TIME),
  )
  const to = Math.min(end, seconds)
  const [first, last] = [from, end].map(amount)
  if (from >= seconds) {
    const said = `begins at ${first}, and the rehearsal is over at ${amount(seconds)}: [0] has all of it heard`
    reader.wrong('stretch', said)
  } else if (from >= to) {
    reader.wrong('stretch', `goes from ${first} to ${last}: the first is where it begins`)
  } else if (end > seconds) {
    const said = `ends at ${last}, and the rehearsal is over at ${amount(seconds)}, so it ends there`
    reader.mended('stretch', said)
  }
  const isWhole = from === 0 && to === seconds
  return { value: reader.stopped || isWhole ? undefined : { from, to }, issues: reader.issues }
}

/**
 * What of a script is played for a stretch, or for all of it: everything up to
 * its end that can still be heard in it, and all that changes how it is heard.
 * Each sound keeps every call of it, since which of its variations comes goes
 * by how often it was played.
 */
export function partOf(
  script: Script,
  stretch: Stretch | undefined,
  bank: GameBank,
  things: readonly Thing[],
): ScriptPart {
  if (!stretch) {
    const asked = askedIn(script.calls, bank)
    const ambience = ambiencesIn(script.calls, asked, bank)
    return { ...script, asked, ambience, workedFrom: 0, over: new Set() }
  }
  const { from, to } = stretch
  const before = script.calls.filter(({ at }) => at < to)
  const workedFrom = Math.max(0, from - Math.max(RINGS_ON, ...ringsIn(before, bank)))
  // An ambience that is left in a long time is heard for longer than that.
  const isLate = ({ at, what, over }: Call): boolean =>
    at >= workedFrom - Math.max(IS_OVER, what === 'ambience' ? goneAfter(over) : 0)
  /** Of what holds until it is asked for otherwise, all that was heard at some time from then on. */
  const holding = (what: Call['what']): ReadonlySet<string> => {
    const its = before.filter((call) => call.what === what)
    return namesOf(its.filter((_, index) => index === its.length - 1 || isLate(its[index + 1])))
  }
  const holds = { ambience: holding('ambience'), music: holding('music') }
  // How long a recording goes on shows once it is read, and then there is no more to be made of it.
  const lasts = new Map(things.map(({ path, lasts: sec = Infinity }) => [path, sec]))
  const canBeHeard = (call: Call): boolean => {
    const { what, name, at } = call
    const { [what]: list } = LIST_OF
    if (what === 'ambience' || what === 'music') return name != null && holds[what].has(name)
    if (!list || !name || isLate(call)) return true
    return what !== 'hold' && at + (lasts.get(inside(list, name)) ?? 0) >= workedFrom
  }
  const asked = askedIn([...before, ...momentsIn(before, to, bank)].filter(canBeHeard), bank)
  const calls = before.filter(({ what, name }) => {
    const { [what]: list } = LIST_OF
    return !list || !name || asked[list].has(name)
  })
  const over = [...namesOf(calls, 'music')].filter((name) => !asked.music.has(name))
  const ambience = ambiencesIn(calls, asked, bank)
  return { ...{ seconds: to, calls, asked, ambience }, workedFrom, over: new Set(over) }
}

/** How long each room rings that some calls lead into, in seconds. */
const ringsIn = (calls: readonly Call[], { rooms = {} }: GameBank): number[] =>
  [...namesOf(calls, 'room')].flatMap((name) => {
    const { space } = rooms[name]
    if (space === undefined) return []
    return resolveSpace(typeof space === 'string' ? SPACES[space as SpaceName] : space).decaySec
  })

/** What each ambience plays by itself, as calls at the end of it: up to there one of them can come. */
function momentsIn(calls: readonly Call[], to: number, { ambience = {} }: GameBank): Call[] {
  const its = calls.filter(({ what }) => what === 'ambience')
  return its.flatMap(({ name }, index) => {
    if (!name) return []
    const at = its[index + 1]?.at ?? to
    return Object.keys(ambience[name].now_and_then ?? {}).map((sound): Call => ({
      at,
      what: 'play',
      name: sound,
      run: () => undefined,
    }))
  })
}

/**
 * The ambiences that some calls ask for. Of one that is over and not heard any
 * more it is only the sounds that come later as well, and no bed: they are
 * counted.
 */
function ambiencesIn(
  calls: readonly Call[],
  asked: Asked,
  { ambience = {} }: GameBank,
): ScriptPart['ambience'] {
  const entries = [...namesOf(calls, 'ambience')].map((name) => {
    const { [name]: its } = ambience
    if (asked.ambience.has(name)) return [name, its]
    const moments = Object.entries(its.now_and_then ?? {})
    const counted = moments.filter(([sound]) => asked.sounds.has(sound))
    return [name, { now_and_then: Object.fromEntries(counted) }]
  })
  return Object.fromEntries(entries) as ScriptPart['ambience']
}

/** The names in some calls, or in those of them that are one of `words`. */
const namesOf = (calls: readonly Call[], ...words: readonly Call['what'][]): Set<string> =>
  new Set(
    calls.flatMap(({ what, name }) =>
      name && (words.length === 0 || words.includes(what)) ? [name] : [],
    ),
  )

/** What stands for music that nobody hears: each of its phrases is as long as it is, and silent. */
export const atRest = (
  { phrases = () => [] }: Thing,
  silence: NonNullable<BankPhrase['files']>[string],
): Baked => ({ phrases: phrases().map((its) => ({ ...its, files: { [MAIN]: silence } })) })
