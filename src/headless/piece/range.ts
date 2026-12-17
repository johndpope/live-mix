// How much louder a part is where it is played hard than where it is played
// softly. As it comes that is for each instrument to say, and hardly two of
// them say the same. `"range": 24` says it for the part, whatever plays it: ff
// is 24 dB over pp then, and the marks between them lie between them. A stroke
// plays the same recording and has the same tone as without it.

import { type FieldReader, type Fields, inside } from '../fields'
import { DYNAMICS, readPitch } from '../music'
import { plainName } from '../names'
import { amount, quoted } from '../say'
import { type PartSound, type PiecePart } from './format'
import { dbOf } from './series'

/** The two marks it goes between, as shares of the hardest stroke there is. */
export const PP = DYNAMICS.pp / 127
export const FF = DYNAMICS.ff / 127

/** With less than this a sampler, which has 127 strokes, cannot tell a soft one from a hard one. In dB. */
export const LEAST_RANGE = 3
export const MOST_RANGE = 40
const RULE = {
  what: 'the dB from pp to ff',
  ...{ least: LEAST_RANGE, most: MOST_RANGE, bring: true },
} as const
const PERCENT = {
  what: 'how far louder goes with harder, in percent,',
  ...{ least: 0, most: 100, bring: true },
} as const

/** The same word stands on a line that follows the chords, where it is the lowest and the highest note. */
const NO_NOTES =
  `is two notes, where ${RULE.what} is meant, from ${LEAST_RANGE} to ${MOST_RANGE}: how low and how high` +
  ' a part goes is said where it follows the chords, {"follow": "chords", "range": ["C3", "C5"]}'

function isTwoNotes(value: unknown): boolean {
  const ends = typeof value === 'string' ? value.split(/-|–|,|\.\.|\bto\b/i) : value
  return (
    Array.isArray(ends) &&
    ends.length === 2 &&
    ends.every(
      (end) => typeof end === 'string' && /^\s*[a-g]/i.test(end) && readPitch(end) !== undefined,
    )
  )
}

/** What it is called in other programs, as names are compared: so many dB, or so many percent of all there is. */
const IN_DB = new Set([
  ...['dynamicrange', 'dynamicsrange', 'loudnessrange', 'rangedb', 'touchrange'],
  ...['velocityrange', 'velrange'],
])
const IN_PERCENT = new Set([
  ...['ampveltrack', 'veltrack', 'velocitytrack', 'velocitytracking', 'velocitysensitivity'],
  ...['velsensitivity', 'velsens', 'touchsensitivity', 'velocitytovolume', 'veltovolume'],
  ...['veltovol', 'velocitytolevel', 'velocitytoamp', 'veltoamp', 'volumevelscale'],
])

/** The fields of a part that say its range by another name. */
export const rangeWords = (fields: Fields): string[] =>
  Object.keys(fields).filter((field) => {
    const plain = plainName(field)
    return IN_DB.has(plain) || IN_PERCENT.has(plain)
  })

/** A range that a part is asked to have, and where that is written. */
interface AskedRange {
  readonly db: number
  readonly path: string
}

/** The range of a part, by its own name or by another. */
export function readRange(
  fields: Fields,
  path: string,
  reader: FieldReader,
): AskedRange | undefined {
  const [first, ...others] = [...('range' in fields ? ['range'] : []), ...rangeWords(fields)]
  for (const other of others) {
    reader.wrong(inside(path, other), `says the same as ${quoted(first)}, which stands beside it`)
  }
  if (first === undefined) return undefined
  const at = inside(path, first)
  if (isTwoNotes(fields[first])) {
    reader.wrong(at, NO_NOTES)
    return undefined
  }
  const isPercent = IN_PERCENT.has(plainName(first))
  const read = reader.number(fields[first], at, isPercent ? PERCENT : RULE)
  if (read === undefined) return undefined
  if (first === 'range') return { db: read, path: at }
  // Up to 1 it is a share of all there is, as some files have it.
  const percent = read > 1 ? read : 100 * read
  const db = isPercent ? Math.max(LEAST_RANGE, Number(percentDb(percent).toFixed(1))) : read
  const how = isPercent ? ` that ${amount(percent)} percent of it comes to` : ''
  reader.mended(at, `was read as "range": ${amount(db)}, ${RULE.what}${how}`)
  return { db, path: at }
}

/** What so many percent come to: all of it is as loud as the square of how hard a key is struck, and of none nothing is left. */
function percentDb(percent: number): number {
  const gainAt = (stroke: number): number => 1 - (percent / 100) * (1 - stroke ** 2)
  return dbOf(gainAt(FF) / gainAt(PP))
}

/** What is said of what else a part has that goes for how much louder harder is. */
const SAYS_IT = 'since "range" says how much louder harder is'

/** The range for what plays the part, which is not for every sound to have. */
export function rangeOn(
  asked: AskedRange | undefined,
  { name, drums, plays }: PartSound,
  { params, performing }: Fields,
  path: string,
  reader: FieldReader,
): Pick<PiecePart, 'rangeDb'> {
  if (!asked) return {}
  if (drums) {
    const how = 'how hard each of its drums is struck is said in its steps'
    reader.wrong(asked.path, `is for what is played by notes, and ${quoted(name)} is a kit: ${how}`)
    return {}
  }
  const isSampler =
    plays.kind === 'instrument' && plays.patch.instrument.deviceId === 'zone-sampler'
  for (const control of isSampler ? Object.keys(params ?? {}) : []) {
    if (plainName(control) !== 'velocity') continue
    reader.mended(inside(inside(path, 'params'), control), `is left out, ${SAYS_IT}`)
  }
  if (performing && typeof performing === 'object' && 'depth' in performing) {
    reader.mended(inside(inside(path, 'performing'), 'depth'), `is not used, ${SAYS_IT}`)
  }
  return { rangeDb: asked.db }
}

/** The power by which louder goes with harder over such a range. Undefined where none is asked for. */
export const powerOf = (rangeDb: number | undefined): number | undefined =>
  rangeDb === undefined ? undefined : rangeDb / dbOf(FF / PP)
