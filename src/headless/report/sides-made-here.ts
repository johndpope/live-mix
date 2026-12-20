// The two sides of a sound that was made here, read beside what it was made
// from. Where a `pan` puts it on a side it is where it was put, and nothing is
// said. Of a stretch of a piece the parts are not known, so where all of the
// piece leans the same way, what is said of that is said of the stretch. A reel
// is changed by nobody, and what it was cut from is. In a game things stand
// where they stand.

import { type JsonObject, type JsonValue } from '../../core/json'
import { FieldReader, isMap } from '../fields'
import { readMoveOf } from '../piece/moves'
import { STOCK_DEVICES } from '../piece/sounds'
import { quoted } from '../say'
import { mapIn } from './heard'
import { listedShort } from './say'
import { evenedSound, inTheMiddle, MIDDLE_OF_A_SOUND, noRoom } from './sides-in-the-middle'
import { type Problem, type Report } from './types'

const isOfSides = ({ code }: Problem): boolean => code === 'one_sided' || code === 'gone_in_mono'

/**
 * What is reported of a sound that was made here, or of a stretch of one, read
 * beside what it was made from. `whole` is the report of all of it, or for a reel
 * of what that was cut from.
 */
export function asMade(report: Report, from: JsonValue, whole?: Report): Report {
  const made = mapIn({ from }, 'from')
  const problems = report.problems.flatMap((each): Problem[] => {
    if (!isOfSides(each)) return [each]
    const all = whole && toldOfAll(each, report, whole)
    if (typeof made.of === 'string') return all ? [cutFrom(each, made.of)] : []
    if (Object.hasOwn(made, 'layers'))
      return isPutThere(each, report, made) ? [] : [inRecipe(each, made)]
    if (all) return [asInAll(each, all)]
    return isPutThere(each, report, made) ? [] : [each]
  })
  return { ...report, problems }
}

/** What is told of all of it where that is the same: a lean to the same side, or as good as nothing left on one speaker. */
function toldOfAll({ code }: Problem, report: Report, whole: Report): Problem | undefined {
  const [its, all] = [report, whole].map(({ whole: { lean } }) => Math.sign(lean ?? 0))
  if (code === 'one_sided' && its * all < 0) return undefined
  return whole.problems.find((each) => each.code === code)
}

/** A stretch of it with the parts, the change and the words that all of it has. Another part can play in it, so what those do is said of all of it. */
function asInAll({ said, ...each }: Problem, { parts, try: change, how }: Problem): Problem {
  const theirs = parts && `, where that is the doing of ${listedShort(parts.map(quoted))}`
  return {
    ...{ ...each, said: `${said}, as in all of it${theirs ?? ''}` },
    ...{ ...(parts && { parts }), ...(change && { try: change }), how },
  }
}

const cutFrom = (each: Problem, of: string): Problem => ({
  ...each,
  how: `What answers it is in the report of ${of}, which it was cut from`,
})

/** The same with a change to its recipe. */
function inRecipe(each: Problem, recipe: JsonObject): Problem {
  const recorded = Object.entries(mapIn(recipe, 'layers')).flatMap(([name, layer]) => {
    const { kind, width } = mapIn({ layer }, 'layer')
    return kind === 'recorded' ? [{ name, width }] : []
  })
  if (each.code === 'gone_in_mono') {
    const out = 'ake out of its layers and its effects what widens it'
    const isPlayed = recorded.length > 0
    return { ...each, how: isPlayed ? `Play another recording in it, or t${out}` : `T${out}` }
  }
  // A recording is what has nothing on one side, and the width of its layer needs no room among the effects.
  const wide = recorded.filter(({ width }) => width !== 0)
  if (wide.length > 0) {
    const layers = Object.fromEntries(wide.map(({ name }) => [name, { width: 0 }]))
    const how = 'A layer with a "width" of 0 has the same on both of its sides'
    return { ...each, try: { layers }, how }
  }
  const effects = evenedSound(recipe)
  return effects
    ? { ...each, try: { effects }, how: inTheMiddle(MIDDLE_OF_A_SOUND) }
    : { ...each, how: noRoom('Its effects', MIDDLE_OF_A_SOUND) }
}

// --- Where it was put -------------------------------------------------------------------------

/** Whether a `pan` that is written there makes half of its lean at least, as it does of a sound in one channel. */
function isPutThere({ code }: Problem, { whole: { lean } }: Report, from: JsonObject): boolean {
  if (code !== 'one_sided' || !lean) return false
  const furthest = Math.max(0, ...placesIn(from).map((place) => Math.sign(lean) * place))
  const turned = (Math.min(1, furthest) * Math.PI) / 2
  return 20 * Math.log10((1 + Math.sin(turned)) / Math.cos(turned)) >= Math.abs(lean) / 2
}

/** What stands in these stands there by a name that somebody gave it, which can be "pan" and is no place. */
const BY_NAME = ['parts', 'layers', 'groups', 'spaces', 'sections', 'play', 'send', 'pedal']

/**
 * Where a document puts what it plays, from left to right: what each `pan` in it
 * is set to and goes through, and how far to both sides what is repeated is
 * strewn.
 */
function placesIn(value: JsonValue | undefined, isNamed = false): number[] {
  if (typeof value !== 'object' || value === null) return []
  return Object.entries(value).flatMap(([key, its]) => {
    const within = placesIn(its, !isNamed && BY_NAME.includes(key))
    if (isNamed) return within
    const places = key === 'pan' ? setTo(its) : key === 'repeat' ? strewn(its) : []
    return [...places, ...(key === 'moves' ? movedIn(its) : []), ...within]
  })
}

const isNumber = (value: unknown): value is number => typeof value === 'number'

/** A place, or in a layer those it goes through. */
const setTo = (value: JsonValue): number[] =>
  (Array.isArray(value) ? value : [value]).filter(isNumber)

const strewn = (repeat: JsonValue): number[] =>
  [mapIn({ repeat }, 'repeat').spread].filter(isNumber).flatMap((spread) => [-spread, spread])

/** What the moves of a place go through, by what reads them for the piece: a move has beats and speeds as well, and words of its own for each. */
const movedIn = (moves: JsonValue): number[] =>
  Object.entries(isMap(moves) ? moves : {}).flatMap(([name, move]) => {
    if (name !== 'pan' && !name.endsWith('.pan')) return []
    const over = { what: 'the piece', beats: Infinity, beatsPerBar: 4, tempo: 60, isSteady: true }
    const pan = { kind: 'pan', of: name } as const
    const read = readMoveOf(pan, move, '', [], STOCK_DEVICES, over, new FieldReader())
    return [...(read?.values ?? []), ...(read?.lfo?.to.values ?? [])]
  })

/** A report with nothing in it on the sides of a sound: in a game things stand where they stand. */
export const withoutItsSides = (report: Report): Report => ({
  ...report,
  problems: report.problems.filter((each) => !isOfSides(each)),
})
