// How loud the music of a rehearsal was with each set of its layers. Whoever
// wrote a danger as a layer reads from it whether that is louder than the calm,
// and from two pieces beside each other whether one falls behind. What is laid
// over the music and what turns it down is no part of that.

import { type GameBank, type SoundSource } from '../../game/types'
import { HOP_SEC, loudnessOf } from '../piece/series'
import { type LayerReport, type LineReport, type PassageReport } from '../report/game'
import { rounded, roundedOr } from '../report/say'
import { comesAgainAfter } from './comes-again'
import { type ToldEvent } from './play-script'

/**
 * So long after it began, after a layer came or went, after a line and after a
 * sting music is on its way to how loud it is, in seconds.
 */
const SETTLES = 2
/** Of less than this nothing is said of how loud it is, in seconds. */
const ENOUGH = 1

/** From when to when, in seconds. */
type Span = readonly [from: number, to: number]

/** What there is to know of a rehearsal beside its music. */
export interface Beside {
  /** What the engine told, up to the end. */
  readonly told: readonly ToldEvent[]
  readonly layers: readonly LayerReport[]
  readonly lines: readonly Pick<LineReport, 'fromSec' | 'toSec'>[]
  /** The bank with what was made of it, which has how long its sections and its stings are. */
  readonly made: GameBank
  readonly seconds: number
  /** From when on it is heard, in seconds, where that is not from its start. */
  readonly from?: number
}

/**
 * Each piece of music that played, once for each set of its layers that was in.
 * `power` is how strong the music was in each tenth of a second.
 */
export function passagesIn(
  power: Float32Array,
  { told, layers, lines, made, seconds, from = 0 }: Beside,
): PassageReport[] {
  const plays = playsIn(told, seconds)
  const unsettled = [
    ...plays.map(({ span: [start] }): Span => [start, start]),
    ...layers.flatMap(({ fromSec, toSec }): Span[] => [
      [fromSec, fromSec],
      [toSec, toSec],
    ]),
    ...lines.map(({ fromSec, toSec }): Span => [fromSec, toSec]),
    ...told
      .filter(({ what }) => what === 'sting')
      .map(({ name, at }): Span => [at, at + longestOf(made.stings?.[name])]),
  ].map(([start, end]): Span => [start, end + SETTLES])

  return [...new Set(plays.map(({ name }) => name))].flatMap((name) => {
    const { layers: known = {}, phrases = [] } = made.music?.[name] ?? {}
    const sections = phrases.map((phrase) => rounded(phrase.seconds, 2))
    const its = layers.filter(({ music }) => music === name)
    const sets = new Map<string, { readonly layers: string[]; tenths: number; power: number[] }>()
    for (const { span } of plays.filter((play) => play.name === name)) {
      for (const tenth of tenthsIn([Math.max(span[0], from), span[1]])) {
        const isIn = Object.keys(known).filter((layer) =>
          its.some((each) => each.layer === layer && holds([each.fromSec, each.toSec], tenth)),
        )
        const key = JSON.stringify(isIn)
        const set = sets.get(key) ?? { layers: isIn, tenths: 0, power: [] }
        sets.set(key, set)
        set.tenths += 1
        if (!unsettled.some((each) => touches(each, tenth))) set.power.push(power[tenth])
      }
    }
    return [...sets.values()].map((set) => ({
      ...{ music: name, layers: set.layers, seconds: rounded(set.tenths * HOP_SEC) },
      sectionSec: sections.length === 0 ? null : ends(sections),
      roundSec: sections.length === 0 ? null : comesAgainAfter(phrases),
      loudness: set.power.length * HOP_SEC < ENOUGH ? null : roundedOr(loudnessOf(set.power)),
    }))
  })
}

/** When music played, each time it did. */
export function playsIn(
  told: readonly ToldEvent[],
  seconds: number,
): { readonly name: string; readonly span: Span }[] {
  const begun = told.filter(({ what }) => what === 'music' || what === 'music over')
  return begun.flatMap(({ what, name, at }, index) =>
    what === 'music' ? [{ name, span: [at, begun.at(index + 1)?.at ?? seconds] as const }] : [],
  )
}

/** How long a sound or a sting is, in seconds: the longest of its variations. */
export const longestOf = ({ files = [] }: SoundSource = {}): number =>
  files.reduce((most, { frames, sampleRate }) => Math.max(most, frames / sampleRate), 0)

const ends = (all: readonly number[]): [number, number] => [Math.min(...all), Math.max(...all)]

// --- Tenths of a second, by their number --------------------------------------------------

const middleOf = (tenth: number): number => (tenth + 0.5) * HOP_SEC

/** Those of a time. Each belongs to the time its middle lies in, so that none is lost between two that meet. */
function* tenthsIn(span: Span): Generator<number> {
  const [first, last] = span.map((seconds) => Math.floor(seconds / HOP_SEC))
  for (let tenth = first; tenth <= last; tenth += 1) if (holds(span, tenth)) yield tenth
}

const holds = ([from, to]: Span, tenth: number): boolean =>
  from <= middleOf(tenth) && middleOf(tenth) < to

const touches = ([from, to]: Span, tenth: number): boolean =>
  from < (tenth + 1) * HOP_SEC && tenth * HOP_SEC < to
