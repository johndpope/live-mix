// Where the music of a game all but stops while the game goes on. Its sections go
// round whatever the dials say. So a layer without notes in one of them is gone
// there, and where a dial has taken the others out, nothing is left. Whoever wrote
// one section for the calm and one for the danger has a hole in every second one,
// and no figure of the whole shows it: loudness does not count silence.
//
// One function works out which sections are holes with some layers in. A bake asks
// it for each dial wherever its layers change, and a rehearsal for what its script
// brought about. A second kind of hole needs no section: where the ranges of two layers
// do not meet, a dial that stands between them has none of them in. What somebody can
// have meant is told apart from both, and is only worth a look.

import { type JsonObject } from '../../core/json'
import { createDials, MARGIN, type Readings, wanted } from '../../game/dials'
import { type BankLayer, type BankPhrase, type GameBank } from '../../game/types'
import { type Piece } from '../piece'
import { hear, HOP_SEC } from '../piece/series'
import { type GapReport, type GapSection, type LayerReport } from '../report/game'
import { gapInDoubtSaid } from '../report/game-gaps'
import { rounded } from '../report/say'
import { layerOf, type Layers, MAIN } from './layers'
import { type MusicSound } from './music'
import { playsIn } from './passages'
import { type ToldEvent } from './play-script'
import { type Call } from './script'

/**
 * A section is a hole where it lies this much further under the loudest one than it does
 * by itself, in dB. In the music of six games that was right it was less than 6, and 7.7
 * in the smallest hole. How far it lies down alone is no measure: the last bars of a round
 * that dies away lay 14 dB down as well, with each of its layers.
 */
const HOLE = 7
/**
 * Where each layer that is in still has a part that plays, somebody can have written a break,
 * and it is a hole for certain only from here on, in dB. With the package's instruments a danger
 * lay 8 dB down where its strings alone went on, and 12 with one stroke of a drum in each bar.
 */
const BREAK = 15
/** A mean square that is no more than this is silence: 70 dB under full scale. */
const SILENT = 1e-7
/** What was heard of a section for less than this is not told, in seconds. */
const ENOUGH = 1
/** What is out would be heard where it makes a section louder by this factor: 1 dB. */
const HEARD = 10 ** 0.1

/** What a phrase of music has in it. */
export interface PhraseStrength extends Pick<BankPhrase, 'seconds'> {
  readonly section: string
  /** How strong each of its layers is, as the ear weighs it: a mean square. */
  readonly layers: Readonly<Record<string, number>>
  /** The parts that have notes in it. */
  readonly parts: readonly string[]
}

/** What holes are read from, once music is made. It is text and small, and is kept for as long as the music is. */
export interface MusicStrength {
  readonly phrases: readonly PhraseStrength[]
  readonly parts: readonly {
    readonly name: string
    readonly layer: string
    /** Whether it has the tune, which may rest while the others play on. */
    readonly isTune: boolean
  }[]
}

const partsOf = ({ parts }: Piece, layers: Layers): MusicStrength['parts'] =>
  parts.map(({ name, role }) => ({
    ...{ name, layer: layerOf(layers, name) },
    isTune: role === 'lead' || role === 'voice',
  }))

/** How strong the layers of made music are in each phrase, without what rings on after it. */
export function strengthOf(piece: Piece, layers: Layers, { phrases }: MusicSound): MusicStrength {
  const known = new Map<unknown, number>()
  return {
    parts: partsOf(piece, layers),
    phrases: phrases.map(({ section, seconds, parts, layers: its }) => {
      const strong = [...its].map(([name, sound]) => {
        const { channels, sampleRate } = sound
        const count = Math.max(1, Math.round(seconds / HOP_SEC))
        const own = channels.map((each) => each.subarray(0, Math.round(seconds * sampleRate)))
        const power =
          known.get(sound) ??
          hear({ channels: own, sampleRate }).power.reduce((sum, each) => sum + each, 0) / count
        known.set(sound, power)
        return [name, power] as const
      })
      return { section, seconds, parts, layers: Object.fromEntries(strong) }
    }),
  }
}

/** The same of music that is played live. None of it was made into sound, so a layer is there in full or is silent. */
export function strengthLive(
  piece: Piece,
  layers: Layers,
  phrases: readonly BankPhrase[],
): MusicStrength {
  return {
    parts: partsOf(piece, layers),
    phrases: phrases.map(({ section = '', seconds, notes = {} }) => {
      const parts = Object.keys(notes)
      const its = parts.map((part) => [layerOf(layers, part), 1] as const)
      return { section, seconds, parts, layers: Object.fromEntries(its) }
    }),
  }
}

/** A phrase that is a hole. */
interface Hole extends Omit<GapSection, 'name' | 'seconds'> {
  readonly index: number
  /**
   * Whether somebody can have meant it: a break in which a part of each layer plays on, or a
   * section that is as soft with everything in, where a whole band may hold its breath.
   */
  readonly isInDoubt: boolean
}

/** How far one strength lies under another, in dB. */
const underBy = (power: number, most: number): number =>
  power <= SILENT ? Infinity : 10 * Math.log10(most / power)

/**
 * The phrases that are holes with some layers in, out of all that come in for certain. A
 * phrase in which each of those is as far down is a rest that somebody wrote. So is one
 * in which the tune alone rests and something is heard. One in which all the parts that
 * are in have notes is as soft as they were written, whatever is always there does.
 */
export function holesWith(
  isIn: readonly string[],
  certain: readonly string[],
  { phrases, parts }: MusicStrength,
): { readonly loudest: string; readonly holes: readonly Hole[] } {
  const those = [MAIN, ...isIn]
  // What is always there may rest where every layer plays on. With none of them in, it is all there is.
  const asked = isIn.length > 0 ? isIn : [MAIN]
  const strengthIn = ({ layers }: PhraseStrength, names: readonly string[]): number =>
    names.reduce((sum, name) => sum + (layers[name] ?? 0), 0)
  const mostWith = (names: readonly string[]): PhraseStrength =>
    phrases.reduce((a, b) => (strengthIn(b, names) > strengthIn(a, names) ? b : a))
  const loudest = mostWith(those)
  const most = strengthIn(loudest, those)
  // Where nothing is heard in any of them, no section is less than the others.
  if (most <= SILENT) return { loudest: loudest.section, holes: [] }
  const alone = certain.map((name) => [name, strengthIn(mostWith([name]), [name])] as const)
  const holes = phrases.flatMap((phrase, index): Hole[] => {
    const under = underBy(strengthIn(phrase, those), most)
    const byItself = alone.map(([name, its]) => underBy(strengthIn(phrase, [name]), its))
    const own = Math.min(...byItself)
    if (own === Infinity || under - own < HOLE) return []
    const rest = parts.filter(
      ({ name, layer }) =>
        asked.includes(layer) &&
        !phrase.parts.includes(name) &&
        phrases.some((each) => each.parts.includes(name)),
    )
    const isMeant = under < Infinity && rest.every(({ isTune }) => isTune)
    if (isMeant || rest.length === 0) return []
    const playsOn = (layer: string): boolean =>
      parts.some((its) => its.layer === layer && phrase.parts.includes(its.name))
    const isBreak = under - own < BREAK && rest.every(({ layer }) => playsOn(layer))
    // Whether a layer that is out would be heard there.
    const isTaken =
      strengthIn(phrase, [MAIN, ...certain]) > Math.max(SILENT, strengthIn(phrase, those) * HEARD)
    const heard = those.filter((name) => strengthIn(phrase, [name]) > SILENT)
    return [
      {
        ...{ index, underDb: under === Infinity ? null : rounded(under) },
        isInDoubt: isBreak || !isTaken,
        heard: heard.map((name) => (name === MAIN ? '' : name)),
        rest: rest.map(({ name }) => name),
      },
    ]
  })
  return { loudest: loudest.section, holes }
}

/** The layers that are in for as long as their dials ask for it. One that is left to chance is a visitor. */
const certainOf = (layers: Readonly<Record<string, BankLayer>>): string[] =>
  Object.keys(layers).filter((name) => (layers[name].chance ?? 1) >= 1)

/** The dials that some layers go by. */
const dialsOf = (
  layers: Readonly<Record<string, BankLayer>>,
  names: readonly string[],
): readonly string[] => [...new Set(names.flatMap((name) => Object.keys(layers[name].when ?? {})))]

/** Where a dial has layers come in or go: the ends of all their ranges, from the lowest on. */
function marksOf(
  layers: Readonly<Record<string, BankLayer>>,
  names: readonly string[],
  dial: string,
): readonly number[] {
  const marks = names.flatMap((name) => {
    const its = layers[name].when?.[dial]
    return its === undefined ? [] : typeof its === 'number' ? [its, 1] : its
  })
  return [...new Set(marks)].sort((a, b) => a - b)
}

/** The dial that stands between the ranges of its layers, where that is why none of them is in. */
function unmetWith(
  layers: Readonly<Record<string, BankLayer>>,
  certain: readonly string[],
  dials: Readings,
): GapReport['unmet'] {
  const isAny = (standing: Readings): boolean =>
    certain.some((name) => wanted(layers[name].when, standing))
  if (isAny(dials)) return undefined
  for (const dial of dialsOf(layers, certain)) {
    const its = marksOf(layers, certain, dial).filter((mark) => isAny({ ...dials, [dial]: mark }))
    const from = its.filter((mark) => mark < dials[dial]).at(-1)
    const to = its.find((mark) => mark > dials[dial])
    if (from === undefined || to === undefined) continue
    // A layer that is in stays until its dial is past its mark by so much, which bridges less.
    if (rounded(to - from, 3) > MARGIN) return { dial, from, to }
  }
  return undefined
}

/** Whether something of the music is there whatever its dials say. */
const hasMain = ({ phrases }: MusicStrength): boolean =>
  phrases.some(({ layers }) => (layers[MAIN] ?? 0) > SILENT)

/** Phrases of one section are told as that section. */
function gapOf(
  { phrases }: MusicStrength,
  loudest: string,
  holes: readonly Hole[],
): Pick<GapReport, 'loudest' | 'sections' | 'roundSec'> {
  const sections = new Map<string, GapSection>()
  for (const { index, underDb, heard, rest } of holes) {
    const { section: name, seconds } = phrases[index]
    const before = sections.get(name) ?? { name, underDb, heard, rest, seconds: 0 }
    sections.set(name, { ...before, seconds: rounded(before.seconds + seconds, 2) })
  }
  return { loudest, sections: [...sections.values()], roundSec: roundOf(phrases) }
}

/** How long one round of it lasts, in seconds. */
const roundOf = (phrases: MusicStrength['phrases']): number =>
  rounded(
    phrases.reduce((sum, { seconds }) => sum + seconds, 0),
    2,
  )

/** What there is to know of a piece of music in a bank for this. */
export interface OfMusic {
  readonly name: string
  readonly layers?: Readonly<Record<string, BankLayer>>
  /** Where each dial of the bank stands at first. */
  readonly dials?: Readings
  readonly strength: MusicStrength
}

/** A dial at its two ends, and then between each two of its marks. */
const placesOf = (marks: readonly number[]): readonly number[] => {
  const all = [...new Set([0, ...marks, 1])]
  return [1, 0, ...all.slice(1).map((mark, i) => rounded((all[i] + mark) / 2, 3))]
}

/**
 * The holes there are with each dial turned by itself and the others where they begin, each once:
 * all that are so for certain, or all that are in doubt.
 */
function gapsTurned(
  { name, layers = {}, dials = {}, strength }: OfMusic,
  isInDoubt: boolean,
): GapReport[] {
  const certain = certainOf(layers)
  const known = new Set<string>()
  return dialsOf(layers, certain).flatMap((dial) =>
    placesOf(marksOf(layers, certain, dial)).flatMap((at): GapReport[] => {
      const standing = { ...dials, [dial]: at }
      const isIn = certain.filter((each) => wanted(layers[each].when, standing))
      const its = { music: name, dials: { [dial]: at }, layers: isIn }
      const unmet = hasMain(strength) ? undefined : unmetWith(layers, certain, standing)
      const key = JSON.stringify(unmet ?? isIn)
      if (known.has(key)) return []
      known.add(key)
      if (unmet) return isInDoubt ? [] : [{ ...its, ...gapOf(strength, '', []), unmet }]
      const { loudest, holes } = holesWith(isIn, certain, strength)
      const asked = holes.filter((hole) => hole.isInDoubt === isInDoubt)
      return asked.length === 0 ? [] : [{ ...its, ...gapOf(strength, loudest, asked) }]
    }),
  )
}

/** The holes that a dial makes for certain. */
export const gapsOfDials = (its: OfMusic): GapReport[] => gapsTurned(its, false)

/** What a dial leaves that somebody can have meant, a hole or a break, in words. */
export const gapsInDoubtSaid = (its: OfMusic): string[] => gapsTurned(its, true).map(gapInDoubtSaid)

/** Whether two of them are of the same music with the same layers in, or with none for the same reason. */
const isSame = (one: GapReport, other: GapReport): boolean =>
  one.music === other.music &&
  JSON.stringify(one.unmet ?? one.layers) === JSON.stringify(other.unmet ?? other.layers)

/** The same without what was `told` of already. A script can be over before it comes to each of the sections. */
export const gapsLeft = (its: OfMusic, told: readonly GapReport[] = []): GapReport[] =>
  gapsOfDials(its).flatMap((gap) => {
    const same = told.filter((each) => isSame(each, gap))
    if (same.length === 0) return [gap]
    const known = new Set(same.flatMap(({ sections }) => sections.map(({ name }) => name)))
    const sections = gap.sections.filter(({ name }) => !known.has(name))
    return sections.length === 0 ? [] : [{ ...gap, sections }]
  })

/**
 * The layers that go before the next one comes, each with its range up to where that one
 * begins: a change to the layers of the bank after which something is in all along.
 */
export function rangesMet(
  { layers = {}, dials = {} }: Pick<OfMusic, 'layers' | 'dials'>,
  gaps: readonly GapReport[],
): JsonObject {
  const unmet = gaps.flatMap((gap) => gap.unmet ?? [])
  const met = certainOf(layers).flatMap((name) => {
    const { when = {} } = layers[name]
    const its = unmet.flatMap(({ dial, from, to }) => {
      const range = when[dial]
      const isLast = typeof range === 'object' && range[1] === from
      return isLast && wanted(when, { ...dials, [dial]: from }) ? [[dial, [range[0], to]]] : []
    })
    return its.length === 0 ? [] : [[name, { when: Object.fromEntries(its) as JsonObject }]]
  })
  return Object.fromEntries(met) as JsonObject
}

/** What there is to know of a rehearsal for this. */
export interface Rehearsed {
  /** What the engine told, up to the end. */
  readonly told: readonly ToldEvent[]
  readonly calls: readonly Call[]
  readonly layers: readonly LayerReport[]
  readonly bank: GameBank
  /** How strong the music that played is, by its name. */
  readonly strengths: ReadonlyMap<string, MusicStrength>
  readonly seconds: number
  /** From when on it is heard, in seconds, where that is not from its start. */
  readonly from?: number
}

/** The holes that were heard in a rehearsal: each once, with when it was first. */
export function gapsHeard(rehearsed: Rehearsed): GapReport[] {
  const { told, calls, layers, bank, strengths, seconds, from = 0 } = rehearsed
  const found = new Map<
    string,
    { gap: GapReport; readonly strength: MusicStrength; readonly at: Set<string> }
  >()
  for (const { name, span } of playsIn(told, seconds)) {
    const strength = strengths.get(name)
    if (!strength) continue
    const { layers: known = {} } = bank.music?.[name] ?? {}
    const certain = certainOf(known)
    let start = span[0]
    for (let n = 0; start < span[1]; n += 1) {
      const index = n % strength.phrases.length
      const phrase = strength.phrases[index]
      const [first, last] = [Math.max(start, from), Math.min(start + phrase.seconds, span[1])]
      const middle = (first + last) / 2
      const isIn = Object.keys(known).filter((layer) =>
        layers.some(
          (each) =>
            each.music === name &&
            each.layer === layer &&
            each.fromSec <= middle &&
            middle < each.toSec,
        ),
      )
      // A visitor can fill what is a hole the next time.
      const isFilled = isIn.some(
        (layer) => !certain.includes(layer) && (phrase.layers[layer] ?? 0) > SILENT,
      )
      const its = isIn.filter((layer) => certain.includes(layer))
      const { loudest, holes: all } = holesWith(its, certain, strength)
      const holes = all.filter(({ isInDoubt }) => !isInDoubt)
      const isHole = holes.some((hole) => hole.index === index)
      const dialsAt = (sec: number) => standing(dialsOf(known, certain), bank, calls, sec)
      const unmet =
        its.length > 0 || hasMain(strength) ? undefined : unmetWith(known, certain, dialsAt(middle))
      if ((isHole || unmet) && last - first >= ENOUGH && !isFilled) {
        const key = JSON.stringify([name, unmet ?? its])
        const at = found.get(key)?.at ?? new Set<string>()
        at.add(phrase.section)
        const heard = holes.filter((hole) => at.has(strength.phrases[hole.index].section))
        const since = unmet ? Math.max(first, leftBefore(layers, name, middle)) : first
        const gap: GapReport = found.get(key)?.gap ?? {
          ...{ music: name, dials: dialsAt(unmet ? middle : start), layers: its },
          ...{ atSec: rounded(since, 1), loudest, sections: [], roundSec: 0 },
          ...(unmet && { unmet }),
        }
        found.set(key, { gap: { ...gap, ...gapOf(strength, loudest, heard) }, strength, at })
      }
      start += phrase.seconds
    }
  }
  const worst = ({ sections, unmet }: GapReport): number =>
    unmet ? Infinity : Math.max(...sections.map(({ underDb }) => underDb ?? Infinity))
  return [...found.values()].map(({ gap }) => gap).sort((a, b) => (worst(a) < worst(b) ? 1 : -1))
}

/** When the last layer of music that was gone by a time had left, in seconds. */
const leftBefore = (layers: readonly LayerReport[], name: string, sec: number): number =>
  Math.max(0, ...layers.flatMap((its) => (its.music === name && its.toSec <= sec ? its.toSec : [])))

/** Where some dials stood at a time: on their way they are where they have got to. */
function standing(
  names: readonly string[],
  { dials: start = {} }: GameBank,
  calls: readonly Call[],
  sec: number,
): Record<string, number> {
  const dials = createDials(start)
  for (const { what, name, to, at } of calls) {
    if (what === 'dial' && name && to !== undefined && at <= sec) dials.set(name, to, at)
  }
  const now = dials.read(sec)
  return Object.fromEntries(
    names.flatMap((name) => (name in now ? [[name, rounded(now[name], 2)]] : [])),
  )
}
