// Who made a moment of a rehearsal as loud as it was. A meter knows how strong a
// group was then and not who took it there. What was heard in it is read from what
// the script asked for and what the engine told. The beds of an ambience all go on
// at once, and nothing tells which of them just cracked. But the file of each is at
// hand, and so is where in it the bed stood, so each of them is heard by itself.

import { type PlanarAudio } from '../../core/render/encode'
import { createAmbiences } from '../../game/ambience'
import { createDials } from '../../game/dials'
import { HELD } from '../../game/held'
import { dbOf, hear, HOP_SEC } from '../piece/series'
import { type LayerReport, type LineReport, type Loud, type RoundReport } from '../report/game'
import { bedName, standsAt } from '../report/game-words'
import { longestOf, playsIn } from './passages'
import { AT_ONCE, HEARD, type Heard, type Loaded } from './play-script'
import { type Going } from './rounds'

/** What lies this far under the strongest of what sounds with it adds less than half to it, in dB. */
const NEAR = 6

/** What there is to know of a rehearsal beside what its meters heard. */
export interface Sounding extends Going {
  readonly layers: readonly LayerReport[]
  readonly lines: readonly Pick<LineReport, 'name' | 'fromSec' | 'toSec'>[]
  readonly rounds: readonly RoundReport[]
  /** What is at each address in the bank that was made. */
  readonly files: ReadonlyMap<string, Loaded>
}

/** From when to when, in seconds. */
type Span = readonly [from: number, to: number]

/** Something that was heard, and when it began. */
interface Named {
  readonly name: string
  readonly span: Span
}

/** The groups that came near to the strongest of them in a time, by how strong each was then in dB. */
export const loudIn = (dbIn: (group: Heard) => number, span: Span, sounding: Sounding): Loud =>
  nearest(HEARD, dbIn).map((group) => ({ group, names: heardIn(group, span, sounding) }))

/** Those that come near to the strongest of them, that one first. */
function nearest<Each>(all: readonly Each[], dbIn: (each: Each) => number): Each[] {
  const its = all.map((each) => ({ each, db: dbIn(each) }))
  const most = Math.max(...its.map(({ db }) => db))
  return its
    .filter(({ db }) => db > most - NEAR)
    .sort((a, b) => b.db - a.db)
    .map(({ each }) => each)
}

/** What was heard of a group in a time, by its names in the bank, what began last first. */
function heardIn(group: Heard, span: Span, sounding: Sounding): string[] {
  const its = ALL[group](sounding)
    .filter((each) => meets(each.span, span))
    .sort((a, b) => b.span[0] - a.span[0])
  const names = its.map(({ name }) => name)
  return [...new Set([...names, ...(group === 'ambience' ? bedsHeard(span, sounding) : [])])]
}

const meets = (one: Span, other: Span): boolean => one[0] < other[1] && one[1] > other[0]

const ALL: Readonly<Record<Heard, (sounding: Sounding) => Named[]>> = {
  music: ({ told, layers, made, seconds }) => [
    ...playsIn(told, seconds).map(({ name, span }) => ({ name, span })),
    ...layers.map(({ music, layer, fromSec, toSec }) => ({
      ...{ name: `${layer} of ${music}`, span: [fromSec, toSec] as const },
    })),
    ...told.flatMap(({ what, name, at }) =>
      what === 'sting' ? [{ name, span: [at, at + longestOf(made.stings?.[name])] as const }] : [],
    ),
  ],
  // The beds of it are heard each by itself.
  ambience: (sounding) => [
    ...bareIn(sounding),
    ...playedIn(sounding).filter(({ isAsked }) => !isAsked),
  ],
  effects: (sounding) => [
    ...playedIn(sounding).filter(({ isAsked }) => isAsked),
    ...sounding.rounds.flatMap(({ name, ambience, fromSec, toSec }) =>
      ambience === undefined ? [{ name, span: [fromSec, toSec + HELD.out] as const }] : [],
    ),
  ],
  voice: ({ lines }) =>
    lines.map(({ name, fromSec, toSec }) => ({ name, span: [fromSec, toSec] as const })),
  // What they give back is of everything that stands in them.
  rooms: () => [],
}

/** Each ambience with no beds, for as long as it was the one that is on. */
function bareIn({ calls, made, seconds }: Sounding): Named[] {
  const turns = calls.filter(({ what }) => what === 'ambience')
  return turns.flatMap(({ name, at }, index) => {
    const isBare = name && Object.keys(made.ambience?.[name]?.beds ?? {}).length === 0
    return isBare ? [{ name, span: [at, turns.at(index + 1)?.at ?? seconds] as const }] : []
  })
}

/** The sounds that were played, and of each whether the script asked for it. The others come by themselves, in the ambience. */
function playedIn({ told, calls, made }: Sounding): (Named & { readonly isAsked: boolean })[] {
  const asks = calls.filter(({ what }) => what === 'play' || what === 'hold')
  return told.flatMap(({ what, name, at }) => {
    if (what !== 'played') return []
    const isAsked = asks.some((call) => call.name === name && Math.abs(call.at - at) < AT_ONCE)
    return [{ name, isAsked, span: [at, at + longestOf(made.sounds?.[name])] as const }]
  })
}

// --- The beds -----------------------------------------------------------------------------

/** The beds that were loudest in a time, the loudest first. One whose dial is all the way down is not heard. */
function bedsHeard(span: Span, { rounds, calls, made, files }: Sounding): string[] {
  const dials = createDials(made.dials ?? {})
  for (const { what, name, to, at } of calls) {
    if (what === 'dial' && name && to !== undefined && at <= span[0]) dials.set(name, to, at)
  }
  const turned = dials.read(span[0])
  const beds = rounds.flatMap((round) => {
    const { name, ambience, fromSec, toSec } = round
    if (ambience === undefined || !meets([fromSec, toSec], span)) return []
    const { [ambience]: its } = made.ambience ?? {}
    const file = files.get(its.beds?.[name].files?.[0].url ?? '')
    if (!file || 'missing' in file) return []
    const all = createAmbiences({ [ambience]: its }, 0)
    all.set(ambience, 0)
    const power = powerAt(file, standsAt(round, span[0]), span[1] - span[0])
    return [{ name: bedName(name, ambience), db: dbOf(all.beds(turned)[name]) + dbOf(power) / 2 }]
  })
  return nearest(
    beds.filter(({ db }) => db > -Infinity),
    ({ db }) => db,
  ).map(({ name }) => name)
}

/** What was heard of a file once is not heard again for each moment. */
const known = new WeakMap<PlanarAudio, Float32Array>()

/** How strong a file that goes round is from a second of it on, as the ear weighs it. */
function powerAt(audio: PlanarAudio, fromSec: number, seconds: number): number {
  const { sampleRate, channels } = audio
  const [left, right = left] = channels
  const row = known.get(audio) ?? hear({ sampleRate, channels: [left, right] }).power
  known.set(audio, row)
  const [first, count] = [fromSec, seconds].map((sec) => Math.round(sec / HOP_SEC))
  const its = Array.from({ length: count }, (_, n) => row[(first + n) % row.length])
  return its.reduce((sum, power) => sum + power, 0) / count
}
