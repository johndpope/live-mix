// What is wrong with the notes of the music of a bank, and of its stings that are pieces. A piece
// that is made by itself has its notes held against each other before it is rendered, and one that
// is written into a bank never comes by there. So it is done here, by the same rules and in the
// same words, with the place in the bank where the change goes.
//
// A bank adds one thing to that: which parts are heard at one time. A calm and a storm can be
// layers of one piece, each in a harmony of its own, and no place of a dial has both of them in.
// So each set of layers that some place has in at once is judged by itself, as a game plays it.

import { type JsonObject } from '../../core/json'
import { MARGIN, wanted } from '../../game/dials'
import { type BankLayer, type GameBank, type When } from '../../game/types'
import { applyChange } from '../change'
import { type Piece } from '../piece'
import { type ToMend } from '../report/game'
import { wrongTogether } from '../report/harmony-before'
import { isOfTones } from '../report/harmony-words'
import { outlinePiece, unmeasured } from '../report/outline'
import { rounded } from '../report/say'
import { isFine, type SaidBefore, saidWhen } from '../report/score'
import { type Problem, type ProblemCode } from '../report/types'
import { readPiece } from '../sheet'
import { toldOfNext } from '../tools/heard-next'
import { type ToolHost } from '../tools/host'
import { layerOf, MAIN } from './layers'
import { hashOf } from './record'
import { type Thing, type WrittenPiece, type WrongFound } from './thing'
import { inPiece, placeSaid } from './to-mend'

/** How many wrong things are told of one piece. More would leave no place for what else is wrong in the bank. */
const TOLD = 3

type Layers = Readonly<Record<string, BankLayer>>

/** Who strikes the instruments, and what a person said of the pieces that a bank has by their names. */
export type ClashHost = Pick<ToolHost, 'workers' | 'held' | 'works' | 'records' | 'liveMix'>

interface ClashOptions {
  readonly signal?: AbortSignal
  /** What was found before in the thing at a place of the bank. To strike all its instruments takes a second or so for each piece. */
  readonly before?: (path: string) => WrongFound | undefined
}

export interface Clashes {
  /** Piece by piece, with the worst of each first, and behind them what only its own report knows. */
  readonly clashes: readonly ToMend[]
  /** What was found in each thing, by its place, for whoever keeps it until the next time. */
  readonly found: ReadonlyMap<string, WrongFound>
}

/** What there is to put right in the notes of a bank. None of it is rendered for that. */
export async function clashesToMend(
  { music = {} }: GameBank,
  things: readonly Thing[],
  host: ClashHost,
  { signal, before }: ClashOptions = {},
): Promise<Clashes> {
  const clashes: ToMend[] = []
  const found = new Map<string, WrongFound>()
  for (const thing of things) {
    const { path, kind, names, written } = thing
    if (!written) continue
    const { layers = {}, live = false } = (kind === 'music' && music[names[0]]) || {}
    const known: WrongFound = before?.(path) ?? {}
    const its: Record<string, readonly Problem[]> = {}
    const ofReport = new Set<Problem>()
    const wrongWith = async (ranges: JsonObject): Promise<readonly Problem[]> => {
      const together = partsTogether(
        written.piece,
        applyChange(layers as JsonObject, ranges) as Layers,
      )
      const of = hashOf([host.liveMix ?? null, thing.content, written.document, together])
      const struck = known[of] ?? (await wrongIn(written, together, host, signal))
      its[of] = struck
      const made = await onceMade(thing, together, host)
      // A game leaves the rooms of a piece out where it plays that live, and nothing rings on in them.
      const more = made.filter(
        (each) => !isAmong(struck, each) && !(live && each.code === 'chord_rings_on'),
      )
      const [first, then] = [await butFine(struck, thing, host), await butFine(more, thing, host)]
      for (const each of then) ofReport.add(each)
      return [...first, ...then]
    }
    const problems = await wrongWith({})
    // The change to the ranges is tried before anybody is told of it.
    const ranges = problems.length > 0 ? parted(layers) : {}
    const left = Object.keys(ranges).length > 0 ? await wrongWith(ranges) : problems
    clashes.push(...linesOf(thing, problems, { ranges, left, ofReport }))
    found.set(path, its)
  }
  return { clashes, found }
}

/** What is wrong with the notes of a piece in each of the sets of its parts that are heard at one time. */
async function wrongIn(
  { piece, document }: WrittenPiece,
  together: readonly (readonly string[])[],
  { workers, held }: ClashHost,
  signal?: AbortSignal,
): Promise<readonly Problem[]> {
  const how = { workers, held, signal }
  const { sheet } = await readPiece(piece, how)
  return wrongTogether(piece, document, sheet, together, how)
}

/**
 * What the report of a finished piece has against its notes, where the bank has that piece by its
 * name. Its ear hears all of a part, and so what a few struck keys do not give away: a second note
 * that a sound has over some of its keys, or what rings on into the next chord. A report that
 * another version of live-mix made goes by other rules, and nothing is told of it.
 */
async function onceMade(
  { kept }: Thing,
  together: readonly (readonly string[])[],
  { works, liveMix }: ClashHost,
): Promise<readonly Problem[]> {
  const found = typeof kept === 'string' ? await works.open(kept) : undefined
  if (!found || !('work' in found) || found.work.liveMix !== liveMix) return []
  const { problems = [] } = found.work.report
  return problems.filter(
    (each) =>
      isOfTones(each) &&
      together.some((names) => each.parts?.every((name) => names.includes(name))),
  )
}

/** Whether some of them say the same of the same part, or have the same note in another word. */
const isAmong = (some: readonly Problem[], problem: Problem): boolean =>
  some.some(
    (each) =>
      (each.code === problem.code && each.parts?.[0] === problem.parts?.[0]) ||
      isOfOneNote(each, problem),
  )

/** What can be wrong with a note: it lies outside the music by itself, or beside another of its own part or of a second one. */
const OF_A_NOTE = new Set<ProblemCode>(['clash', 'clash_in_part', 'tone_outside'])

/**
 * Whether two are of one note in one bar. A note that lies outside the chord by what a few keys give
 * away can rub with a part of which all is heard. And of two parts that rub it can be the other one
 * that has to give way.
 */
const isOfOneNote = (one: Problem, other: Problem): boolean =>
  [one, other].every(({ code }) => OF_A_NOTE.has(code)) &&
  isWithin(one.parts, other.parts) &&
  (one.at ?? []).some((at) =>
    other.at?.some((its) => at.bar === its.bar && isWithin(at.notes, its.notes)),
  )

/** Whether the longer of two rows has all of the shorter one, in any order. */
function isWithin(one: readonly string[] = [], other: readonly string[] = []): boolean {
  const [less, more] = one.length <= other.length ? [one, other] : [other, one]
  return less.length > 0 && less.every((each) => more.includes(each))
}

/** The same without what somebody called fine who has heard the piece of that name, and with what else they said of it. */
async function butFine(
  problems: readonly Problem[],
  { written, kept }: Thing,
  host: ClashHost,
): Promise<readonly Problem[]> {
  if (!written || problems.length === 0 || typeof kept !== 'string') return problems
  const said = await toldOfNext(unmeasured(outlinePiece(written.piece), problems), host, kept)
  return problems
    .filter((each) => !isFine(each, said) && !isFineAsHeard(each, said))
    .map((each) => ({ ...each, said: `${each.said}${saidWhen(each, said)}` }))
}

/**
 * Whether it is fine by them at each of its times and in each of its sections. Where two parts have
 * the note that another one rubs with, only one of them is named at that time, and a report leaves
 * it at that. Here it would be a line that somebody obeys.
 */
const isFineAsHeard = (its: Problem, { saidNo }: SaidBefore): boolean => {
  const { at = [], sections = [] } = its
  return (
    at.length > 0 &&
    at.every((time) => saidNo?.(its, time) !== undefined) &&
    sections.every((name) => at.some(({ section }) => section === name))
  )
}

// --- What is heard at one time -------------------------------------------------------------------

/** The parts of a piece in each set of layers that is in at once. What no layer names is in all of them. */
const partsTogether = ({ parts }: Piece, layers: Layers): string[][] =>
  layersTogether(layers).map((those) =>
    parts.flatMap(({ name }) => {
      const layer = layerOf(layers, name)
      return layer === MAIN || those.includes(layer) ? [name] : []
    }),
  )

/**
 * The largest sets of layers that are in at once. Where any two of a set meet, all of them do at
 * one place of the dials. What comes in only by chance is in one, since it can come in, and what
 * has no chance at all is in none.
 */
function layersTogether(layers: Layers): readonly (readonly string[])[] {
  const sets: (readonly string[])[] = []
  const grow = (own: readonly string[], [first, ...others]: readonly string[]): void => {
    if (first === undefined) {
      if (!sets.some((set) => own.every((name) => set.includes(name)))) sets.push(own)
      return
    }
    const meeting = others.filter((each) => meet(layers[first].when, layers[each].when))
    grow([...own, first], meeting)
    if (meeting.length < others.length) grow(own, others)
  }
  grow(
    [],
    Object.keys(layers).filter((name) => layers[name].chance !== 0),
  )
  return sets
}

/** From where to where a dial has to stand for a layer. */
const rangeOf = (when: When, dial: string): readonly [number, number] => {
  const marks = when[dial] ?? 0
  return typeof marks === 'number' ? [marks, 1] : marks
}

/**
 * Whether a game can have both in at one time. Where the later of the two comes in on the way up,
 * or the lower one on the way down, the other may be in already, and stays until its dial is a
 * little past its mark. So ranges that touch in one value meet, and those that all but touch do.
 */
function meet(one: When = {}, other: When = {}): boolean {
  const dials = Object.keys({ ...one, ...other })
  const placeWith = (markOf: (dial: string) => number): Record<string, number> =>
    Object.fromEntries(dials.map((dial) => [dial, markOf(dial)]))
  return [
    placeWith((dial) => Math.max(rangeOf(one, dial)[0], rangeOf(other, dial)[0])),
    placeWith((dial) => Math.min(rangeOf(one, dial)[1], rangeOf(other, dial)[1])),
  ].some((place) => wanted(one, place, true) && wanted(other, place, true))
}

/** How far a range ends before the next one begins, so that nothing of it is left there: a hair more than what is in already stays. */
const APART = MARGIN + 0.0001

/**
 * A change to the layers that all but touch, after which a game never has them in together: each
 * range that ends where another begins ends that much sooner. What is between the two then is a
 * ten-thousandth of the dial, which is too little for a hole. Near an end of a dial what is in
 * stays for less, and a hole would come of it, so nothing is changed there. All of that is so
 * while the music plays. Where it begins nobody is in yet who could stay, and a dial that stands
 * between the two has neither. No ranges that keep two layers apart are without such a place.
 */
function parted(layers: Layers): JsonObject {
  const all = Object.values(layers).flatMap(({ when }) => (when ? [when] : []))
  const apart = Object.entries(layers).flatMap(([name, { when = {} }]): [string, JsonObject][] => {
    const ranges = Object.entries(when).flatMap(([dial, marks]): [string, number[]][] => {
      if (typeof marks === 'number') return []
      const [from, to] = marks
      const next = all
        .flatMap((its) => (dial in its ? [rangeOf(its, dial)[0]] : []))
        .filter((mark) => mark >= to && mark <= to + MARGIN)
        .filter((mark) => mark >= 2 * MARGIN && mark <= 1 - MARGIN)
      const end = rounded(Math.min(...next) - APART, 4)
      return next.length > 0 && end > from ? [[dial, [from, end]] as const] : []
    })
    return ranges.length === 0 ? [] : [[name, { when: Object.fromEntries(ranges) }]]
  })
  return Object.fromEntries(apart)
}

// --- What is told of it --------------------------------------------------------------------------

/** What would be `left` of what is wrong with the `ranges` of the layers apart, and what is only `ofReport`. */
interface Apart {
  readonly ranges: JsonObject
  readonly left: readonly Problem[]
  readonly ofReport: ReadonlySet<Problem>
}

/**
 * What is said of the first that only the report of a finished piece has. Its change goes beside the
 * name of the piece, and from then on that has no report: the line would be gone, whether or not the
 * fault is.
 */
const madeFirst = ({ kept }: Thing): string =>
  `Only the report of the finished piece has this, and nothing of a report is told of a piece that stands in the bank with a change. So send {"from":${JSON.stringify(kept)},"change":{…}} to make_music first, and put the name of what it makes into the bank.`

/** The worst that is wrong with one piece, in a line for each. The last of them says how much more there is. */
function linesOf(
  thing: Thing,
  problems: readonly Problem[],
  { ranges, left, ofReport }: Apart,
): ToMend[] {
  const its = { name: thing.names[0], thing }
  const isLeft = (each: Problem): boolean => isAmong(left, each)
  const more = problems.length - TOLD
  const told = problems.slice(0, TOLD)
  const first = told.findIndex((each) => !isLeft(each))
  const firstOfReport = told.findIndex((each) => ofReport.has(each) && isLeft(each))
  return told.map((problem, index): ToMend => {
    const { said, try: change, how } = problem
    const others =
      more > 0 && index === TOLD - 1
        ? ` ${more} more ${more === 1 ? 'thing is' : 'things are'} wrong with its notes.`
        : ''
    const line = `${thing.path}: ${said}.${others}`
    if (!isLeft(problem)) {
      const apart = { music: { [its.name]: { layers: ranges } } }
      return { said: line, change: apart, how: apartSaid(problem, index === first) }
    }
    const words = [
      ...(how === undefined ? [] : [`${how}.`]),
      ...(change
        ? []
        : [`${whatGoes(problem)} into the bank as ${placeSaid(its, placeOf(problem))}.`]),
      ...(index === firstOfReport ? [madeFirst(thing)] : []),
    ]
    return {
      said: line,
      ...(change && { change: inPiece(its, change) }),
      ...(words.length > 0 && { how: words.join(' ') }),
    }
  })
}

/**
 * What is said to the change that keeps layers apart. The words for the notes are for whoever wants
 * to hear them together: done beside it, they would write one harmony into the other.
 */
function apartSaid({ how }: Problem, isFirst: boolean): string {
  const why = isFirst
    ? 'These are in together only while a dial stands about where one layer ends and another begins. After this change they never are, so each keeps a harmony of its own, and no hole comes of it while the music plays. Music that begins with the dial between the two has neither until that is turned to where one of them plays.'
    : 'The same change answers this.'
  if (how === undefined) return why
  return `${why} Where they are to be heard together there, ${how.charAt(0).toLowerCase()}${how.slice(1)}.`
}

/** What is wrong with the sound of a part, whatever it plays. */
const OF_ITS_SOUND = new Set<ProblemCode>(['unwritten_notes', 'out_of_tune', 'gone_in_mono'])

/** The sections in which a note is to be another one: those that the words for it name, or else where it is heard. */
function sectionsOf({ sections = [], how = '' }: Problem): readonly string[] {
  const named = sections.filter((name) => how.includes(` in ${name}, bar `))
  return named.length > 0 ? named : sections.slice(0, TOLD)
}

/** Where the change goes that a problem has in words alone: the sound of the part, or its line in each section. */
function placeOf(problem: Problem): JsonObject {
  const [part = ''] = problem.parts ?? []
  return OF_ITS_SOUND.has(problem.code)
    ? { parts: { [part]: { sound: '…' } } }
    : {
        sections: Object.fromEntries(
          sectionsOf(problem).map((name) => [name, { play: { [part]: '…' } }]),
        ),
      }
}

/** A line of a section is replaced as a whole, and one note alone would leave nothing else of it. */
const whatGoes = (problem: Problem): string =>
  OF_ITS_SOUND.has(problem.code)
    ? 'Another sound goes'
    : sectionsOf(problem).length === 1
      ? 'The whole line goes'
      : 'The whole lines go'
