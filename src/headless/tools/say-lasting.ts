// How long the notes last of an instrument that was made here, key by key: which
// of them go round in their recordings, and after how many seconds each of the
// others is over, the shortest first. The recordings of one key can be over sooner
// and later than each other. What makes for longer ones is said with it.

import { noteName } from '../../library/entry'
import { type OwnInstrument } from '../../library/instruments/own'
import { inWords } from '../../library/instruments/sentences'
import { canBeHeld, isKnownHeld, lastsSec } from '../../library/lasts'
import { type HeardIn, playable } from '../../library/playable'
import { type LibraryInstrument } from '../../library/types'
import { secondsSaid } from './say-entry'

/** So many keys are told one by one, and how many more there are. */
const NAMED = 4
/**
 * Of the held notes that were measured nearly all go round that were held for so
 * many seconds or longer, and hardly any of those that are over before so few.
 */
const [LONG_SEC, FEW_SEC] = [4, 2]
const STEADY = `held steadily for ${LONG_SEC} s or longer`
/** Of notes that nobody can tell of whether they were held: what has them go round, and what came of asking for that. */
const ASKED_FOR = 'What was held and not struck goes round with "loop":true in a change'
const NO_STRETCH = 'None of them has a stretch that it can go round in'

/** An instrument that is told of, by its entry and by what its file says. */
export interface Lasting {
  readonly entry: LibraryInstrument
  readonly instrument: OwnInstrument
  /** Whether its held notes were looked at just now, so that nothing comes of looking again. */
  readonly isLookedAt?: boolean
  /** Whether the call has asked that they go round, whatever they are. */
  readonly isAskedFor?: boolean
}

/** A key with the seconds after which its shortest recording is over, and its longest. */
interface Ending {
  readonly name: string
  readonly sec: number
  readonly most: number
  /** Whether it is to end there, as somebody said. */
  readonly isAsked: boolean
}

/** The same in a sentence or two. */
export function lastingSaid(its: Lasting, heardIn: HeardIn): string[] {
  const { round, ending } = keysOf(its, heardIn)
  if (ending.length === 0) {
    return round.length === 0 ? [] : ['a note lasts for as long as it is held']
  }
  const asked = ending.filter(({ isAsked }) => isAsked)
  const others = ending.filter(({ isAsked }) => !isAsked)
  if (round.length > 0) {
    return [
      [
        roundSaid(round),
        ...(others.length === 0 ? [] : [`${overSaid(others)}: ${longerSaid(others, its)}`]),
        ...(asked.length === 0 ? [] : [`${overSaid(asked)}, as was asked`]),
      ].join('. '),
    ]
  }
  if (others.length === 0) return [`none of its notes goes round, as was asked. ${overSaid(asked)}`]
  return [endingSaid(ending, its, heardIn)]
}

/** That a note of these keys goes on for good. */
export function roundSaid(keys: readonly string[]): string {
  const [go, them] =
    keys.length === 1
      ? ['goes round in its recording', 'it']
      : ['go round in their recordings', 'them']
  return `${inWords(keys, NAMED)} ${go}, so a note of ${them} lasts for as long as it is held`
}

/** The keys that go round with all of their recordings, and the others, the shortest first. */
function keysOf(
  { entry: { zones }, instrument: { keys, loop } }: Lasting,
  heardIn: HeardIn,
): { readonly round: readonly string[]; readonly ending: readonly Ending[] } {
  const round: string[] = []
  const ending: Ending[] = []
  for (const key of new Set(zones.map(({ rootNote }) => rootNote))) {
    const those = zones.filter(({ rootNote, sound }) => rootNote === key && heardIn(sound))
    const seconds = those.flatMap((zone) => {
      const heard = heardIn(zone.sound)
      return (heard && lastsSec(zone, heard)) ?? []
    })
    const takes = keys.filter((own) => own.key === key).flatMap((own) => own.takes)
    const isAsked = loop === false || takes.every((take) => take.loop === false)
    if (seconds.length > 0) {
      const [sec, most] = [Math.min(...seconds), Math.max(...seconds)]
      ending.push({ name: noteName(key), sec, most, isAsked })
    }
    if (seconds.length === 0 && those.length > 0) round.push(noteName(key))
  }
  return { round, ending: ending.sort((a, b) => a.sec - b.sec) }
}

/** After how many seconds some keys are over: `E5 is over after 1.3 s and A4 after 3.4 s`. */
function overSaid(those: readonly Ending[]): string {
  const [first, ...others] = those.map((one) => [one.name, `after ${longSaid(one)}`])
  return inARow(
    [[first[0], 'is over', first[1]].join(' '), ...others.map((words) => words.join(' '))],
    `after ${mostOf(those)}`,
  )
}

/** Some of which a few are named, and how many more there are, with what is said of all these. */
const inARow = (words: readonly string[], ofOthers: string): string =>
  words.length > NAMED ? `${inWords(words, NAMED)} ${ofOthers}` : inWords(words)

const mostOf = (those: readonly Ending[]): string =>
  `up to ${secondsSaid(Math.max(...those.map(({ most }) => most)))}`

/** After how many seconds a key is over: `2 s`, or `0.8 s to 2 s` where its recordings are not as long as each other. */
function longSaid({ sec, most }: Ending): string {
  const [least, longest] = [sec, most].map(secondsSaid)
  return least === longest ? least : `${least} to ${longest}`
}

/** How long the notes last where none of them goes round, and what each is over by. */
function endingSaid(those: readonly Ending[], its: Lasting, heardIn: HeardIn): string {
  const seconds = [...new Set(those.map(longSaid))]
  const long =
    seconds.length === 1
      ? seconds[0]
      : inARow(
          those.map((one) => `${one.name} ${longSaid(one)}`),
          mostOf(those),
        )
  const { ends, dies } = playable(its.entry, heardIn)
  // Nobody can have held what is struck. Of anything else that has hardly got softer nobody can tell.
  const where = dies === undefined ? ', where it is 6 dB softer by then' : ''
  const isHeld = isKnownHeld(its.entry, heardIn)
  return [
    ends === 'held'
      ? `a note lasts no longer than its recording: ${long}`
      : `a note lasts as long as its recording: ${long}. One that stops while it sounds rings on from there${where}`,
    ...(isHeld ? [longerSaid(those, its).replace(/^a/, 'A')] : []),
    ...(isHeld || !canBeHeld(its.entry, heardIn) ? [] : [its.isAskedFor ? NO_STRETCH : ASKED_FOR]),
  ].join('. ')
}

/** What has such notes last for longer: another recording, or a look at what is there. One that is long enough was not steady enough. */
function longerSaid(those: readonly Ending[], { isLookedAt = false }: Lasting): string {
  const it = those.length === 1 ? 'it' : 'each'
  const steady = isLookedAt && those[0].sec >= LONG_SEC ? 'held more steadily' : STEADY
  return isLookedAt || those[those.length - 1].sec < FEW_SEC
    ? `a recording of ${it} that is ${steady} can go round`
    : `"loop":true in a change has ${it} go round that is ${STEADY}`
}
