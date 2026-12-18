// A tick at one pitch that comes back all through a piece. It is said once,
// with the part it is in, how often it is heard and what takes it out. A few
// of them pass, and one that a part is there to make is meant: such a part
// has the role of an effect, or of a texture, as crickets have.

import { gainOf } from '../piece/series'
import { quoted } from '../say'
import { isColour } from './crowd'
import { type HeardPiece } from './heard'
import { effectSaid, lessLevel } from './mends'
import { type Found, strikesOn, tenthFrom } from './moments'
import { type Ring, RING_HEARD } from './rings'
import { listedShort, rounded } from './say'
import { A_TRACE, powersIn, type Trace, tracesOf } from './tick-traces'
import { type Remark } from './types'

/** With more than so many of them a listener waits for the next one. */
const MANY = 5
/** For no more than so many of them, from the loudest to the softest, it is found out whose they are. Those between two of them are taken to be of the same parts as the louder one. */
const LOOKED_AT = 16
/** Where the loudest is taken to, in dB beside what is around it: some way under where it is heard. */
const TAKEN_TO = -5
/** How wide a cut is, as its `Q`: a tone this short is a tenth of its pitch wide, and an octave has other things in it. */
const CUT_Q = 8
/** A band of an equalizer goes no deeper than this, in dB. */
const DEEPEST = 18
/**
 * A part is brought back to its loudness behind its effects. One that would
 * lose more than this with its tick, in dB, is little else, and a cut would
 * give it all of the tick back.
 */
const LITTLE_ELSE = 1.5
/** How much louder an ear takes what lies up there than its power says. */
const WEIGHT = 2.5

/** The tick that comes back in a piece, where there is one. */
export function ringingStrokes(heard: HeardPiece): Found<Remark>[] {
  const { rendered, measures } = heard
  const { timeline } = rendered.prepared
  const ticks = ofOnePitch(measures.rings ?? [])
  if (ticks.length <= MANY) return []
  const every = Math.ceil(ticks.length / LOOKED_AT)
  const sorted = [...ticks].sort((a, b) => b.over - a.over)
  const some = sorted.filter((_, n) => n % every === 0)
  const inFile = powersIn(some, heard)
  const traces = tracesOf(some, inFile, heard)
  const all = some.map((_, n) => traces.reduce((sum, { powers }) => sum + powers[n], 0))
  /** How far a tick would stand over what is around it with nothing but one part to it, in dB. */
  const overBy = ({ powers }: Trace, n: number): number =>
    some[n].over + 10 * Math.log10(powers[n] / all[n])
  const isMeant = ({ rows }: Trace): boolean => isColour(rows.part.part.role)
  const strongest = [...traces].sort((a, b) => sumOf(b.powers) - sumOf(a.powers))
  let left = some.flatMap((_, n) => {
    const first = strongest.reduce((one, each) => (each.powers[n] > one.powers[n] ? each : one))
    return all[n] > inFile[n] * A_TRACE && !isMeant(first) ? [n] : []
  })
  const kept = new Set(left.flatMap((n) => sorted.slice(n * every, (n + 1) * every)))
  const named: Trace[] = []
  const others = strongest.filter((trace) => !isMeant(trace))
  while (every * left.length > MANY && others.length > 0) {
    named.push(...others.splice(0, 1))
    left = left.filter((n) => others.some((trace) => overBy(trace, n) > RING_HEARD))
  }
  if (named.length === 0) return []
  const where = ticks.filter((tick) => kept.has(tick))
  const most = some.reduce((one, tick, n) => {
    // What a limiter takes from it comes back once it is softer, so a part can have more of it than the piece.
    const own = Math.max(...named.map(({ powers }) => powers[n] / inFile[n]))
    return kept.has(tick) ? Math.max(one, tick.over + Math.max(0, 10 * Math.log10(own))) : one
  }, RING_HEARD)
  const names = named.map(({ rows }) => rows.part.part.name)
  const over = Math.max(...where.map((tick) => tick.over))
  const hz = Math.round(middleOf(where) / 100) * 100
  const said = [
    `${listedShort(names.map(quoted))} ${names.length === 1 ? 'strikes' : 'strike'} one short tone of ${hz} Hz ${where.length} times`,
    `up to ${rounded(Math.abs(over))} dB ${over < 0 ? 'under' : 'over'} the whole mix around it`,
    `which is heard as a tick: ${mendOf(named, hz, most - TAKEN_TO, ticks.length / some.length)}`,
  ]
  return [
    {
      its: { code: 'ringing_stroke', said: said.join(', '), parts: names },
      where: where.map((tick) => {
        const { startSec, beat } = strikesOn(tick.atSec, timeline)
        return { ...tenthFrom(startSec, measures.whole.seconds, tick.over), beat }
      }),
    },
  ]
}

/** Those of some ticks that lie within a semitone of each other, where most of them do. */
function ofOnePitch(ticks: readonly Ring[]): readonly Ring[] {
  const pitch = ({ hz }: Ring): number => Math.round(12 * Math.log2(hz / 1000))
  const near = (at: number): Ring[] => ticks.filter((tick) => Math.abs(pitch(tick) - at) <= 1)
  return [...new Set(ticks.map(pitch))]
    .map(near)
    .reduce<readonly Ring[]>((most, each) => (each.length > most.length ? each : most), [])
}

/** The pitch in the middle of theirs, in Hz. */
const middleOf = (ticks: readonly Ring[]): number =>
  ticks.map(({ hz }) => hz).sort((a, b) => a - b)[ticks.length >> 1]

const sumOf = (row: readonly number[]): number => row.reduce((sum, each) => sum + each, 0)

/** What takes a tick down by so many dB in the parts that have it. `share` is how many ticks there are for each that was looked at. */
function mendOf(named: readonly Trace[], hz: number, down: number, share: number): string {
  /** What a part loses of its loudness when so much is cut out of its ticks. */
  const loses = ({ rows, made }: Trace): number => {
    const all = rows.made.reduce((sum, power) => sum + power, 0) / 10
    const tick = Math.min(1, (WEIGHT * made * share) / all)
    return -10 * Math.log10(1 - tick * (1 - gainOf(-down) ** 2))
  }
  const lost = Math.max(...named.map(loses))
  const one = named.length === 1
  if (lost <= LITTLE_ELSE) {
    const deep = Math.ceil(down + lost)
    // Two bands at one pitch go twice as deep as one.
    const bands = deep > DEEPEST ? [3, 4] : [4]
    const params = Object.fromEntries(
      bands.flatMap((band) => [
        [`band${band}Freq`, hz],
        [`band${band}Gain`, -deep / bands.length],
        [`band${band}Q`, CUT_Q],
      ]),
    )
    return `${effectSaid('parametric-eq', params)} at the end of ${one ? 'its "effects"' : 'the "effects" of each'} takes it out`
  }
  const softer = Math.ceil(down)
  return one
    ? `it is little else than that, so turn it down to ${lessLevel(named[0].rows, softer)}, or play another sound`
    : `turn the "level" of each down by ${softer} dB, or play other sounds`
}
