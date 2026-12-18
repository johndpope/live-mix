// The note of a stroke by its own lines alone. Where one of several tongues,
// bars or strings on one body is struck, the others ring along, and some of them
// lie so near to a multiple of its note that they are taken for a partial of it.
// A longer look than ../hear/places.ts takes parts them from each other. What was
// struck is there at once and only gets softer. What rings along comes up after
// it, and what the body says for itself is over long before it.
//
// A string tells its note by a row of partials, and the lowest of them can well
// lie beside that row, so what was read between the two stays. A bar, a tongue or
// a glass has its overtones in no row, and there the lowest line is the note.
// Where none of this is clear, as with many bows on one note, what was read stays
// as well, and the loudest line is told beside it: another recording of the same
// key can say which of the two it is.

import { Fft } from '../../core/devices/native/cleanup/fft'
import { type Peak, type Place } from '../hear/places'
import { ANOTHER_NOTE } from './even'

/** The part of a stroke that its note was read from, and the places where. */
export interface ReadFrom {
  readonly mix: Float32Array
  readonly rate: number
  readonly fromSec: number
  readonly toSec: number
  readonly places: readonly Place[]
}

/** A note as the lines of its stroke have it. */
export interface ByItsLines {
  readonly note: number
  /** Where they leave it open: the note of the loudest of them, where that is elsewhere. */
  readonly line?: number
}

/** A longer look at that: its samples, and their spectrum as loud as the ear has it. */
interface Look {
  readonly samples: Float32Array
  readonly rate: number
  readonly power: Float64Array
  readonly loudest: number
  readonly hzPerBin: number
  /** Half the width of a line, in Hz. */
  readonly lobe: number
}

/** How many cents a line is from a note, or a partial from its place over it, and how much it says of that. */
interface Weighed {
  readonly cents: number
  readonly weight: number
}

/** A shorter stroke than this does not part two lines that lie half a step from each other, in seconds. */
const SHORTEST_SEC = 0.4
/** Under this the ear hears a tone as softer and softer, in Hz. */
const EAR_HZ = 200
/** The one that was struck is no further than this from what was read, and those beside it than that, in cents. */
const [NEAR_CENTS, BESIDE_CENTS] = [85, 130]
/** A line counts that is no further under the loudest near it than this, as a power. */
const COUNTS = 10 ** -1.2
/** Lines nearer to each other than this are one tone that beats, in cents. */
const ONE_TONE = 40
/** So much of all that is near a note lies in its lines where they are clear, and there are no more of them than this. */
const [CLEAR, FEW] = [0.75, 3]
/** What was read stays where it lies as near as this to its own line, in cents: by itself, and with another beside it. */
const [TELLING, TELLING_BESIDE] = [5, 3]
/** The lowest line is the note only where it is no further under the loudest than this, as a power. */
const LEADS = 10 ** -1.5
/** The loudest of all is no further under what is the loudest at one place than this, as a power. */
const LOUDEST = 0.8

/** The partials that a row is told by, how near to their places they are looked for, in cents, and how loud they are beside the loudest line, as a power. */
const ROW = [2, 3, 4, 5, 6] as const
const ROW_CENTS = 50
const FAINT = 1e-3
/** So many of them that lie no further from each other than this, in cents, are a row, where they have this share of what all of them say. */
const [AGREEING, AGREE, MOST] = [3, 12, 2 / 3]
/** Where so many are there it is a string, also where they do not agree: what only rings along is at few of their places. */
const ALL_THERE = 4
/** What is further from its place than this is no partial, in cents. */
const STRAY_CENTS = 25
/** So much of the way from the lowest line to what was read is told by what is none of its partials. */
const PULLED = 0.5

/** Two lines can be told apart in a piece of a stroke where one has so many waves more in it. A piece is no shorter and no longer than this, in seconds. */
const WAVES_APART = 1.6
const [SHORTEST_PIECE, LONGEST_PIECE] = [0.06, 0.25]
/** What was struck is louder than another in the first piece by this, or by that where the other comes up beside it by so much, in dB. */
const [LOUDER_DB, LOUDER_AND_DB, COMES_UP_DB] = [6, 2.5, 1.5]
/** What gets louder by this from the first piece to the second was not struck, and what falls by that is no note that rings, in dB. */
const [RISES_DB, FALLS_DB] = [1.5, 12]
/** What the body says for itself is as loud as the note at first, within so many dB, and two pieces later so much softer. */
const [KNOCK_DB, OVER_DB] = [6, 10]
/** What was struck is heard over the whole of it as well: no further under the loudest line there than this, as a power. */
const STAYS = 10 ** -0.6

const centsFrom = (hz: number, other: number): number => 1200 * Math.log2(other / hz)
const moved = (hz: number, cents: number): number => hz * 2 ** (cents / 1200)
const hertz = (note: number): number => 440 * 2 ** ((note - 69) / 12)
const inDb = (power: number): number => 10 * Math.log10(power)

/** Where some lines have their note together. */
const centsOf = (those: readonly Weighed[]): number =>
  those.reduce((sum, { cents, weight }) => sum + weight * cents, 0) / weightOf(those)
const weightOf = (those: readonly Weighed[]): number =>
  those.reduce((sum, { weight }) => sum + weight, 0)

/**
 * A note that was read in some places of a stroke, as the lines of that stroke
 * have it. It is what was read where they agree with that, or do not tell.
 */
export function byItsLines(note: number, from: ReadFrom): ByItsLines {
  if (areAgreed(note, from.places)) return { note }
  const look = lookedAt(from)
  if (!look) return { note }
  const tone = hertz(note)
  const partials = partialsIn(look, tone)
  const row = rowOf(partials)
  const cents = centsBeside(look, tone, { partials, row })
  if (cents !== undefined) return { note: note + cents / 100 }
  const [line] = linesNear(look, tone, NEAR_CENTS)
  const beside = line && line.power >= LEADS * look.loudest ? centsFrom(tone, line.hz) : 0
  // A row that has its note where it was read, or on the other side of that, speaks against the line.
  const isOpen = row.length === 0 || Math.sign(beside) * centsOf(row) > TELLING
  return { note, ...(isOpen && Math.abs(beside) > TELLING && { line: note + beside / 100 }) }
}

/**
 * The note that a stroke is said to be, where a lower one was read, or none.
 * Those that ring along can lie as the partials of a note do that nobody played,
 * and that has no line of its own. Undefined where the note that was said has not
 * the loudest line of all, or that one lies nearer to another key.
 */
export function bySaid(said: number, from: ReadFrom, read?: number): number | undefined {
  if (read !== undefined && read > said) return undefined
  const look = lookedAt(from)
  if (!look) return undefined
  const [own] = linesNear(look, hertz(said), NEAR_CENTS)
  if (!own || own.power < LOUDEST * look.loudest) return undefined
  const [lower] = read === undefined ? [] : linesNear(look, hertz(read), NEAR_CENTS)
  if (lower && lower.power > FAINT * look.loudest) return undefined
  const cents = centsFrom(hertz(said), own.hz)
  return Math.abs(cents) <= ANOTHER_NOTE ? said + cents / 100 : undefined
}

/** Whether every place has one line near a note, and has it where the note is. */
function areAgreed(note: number, places: readonly Place[]): boolean {
  const tone = hertz(note)
  return places.every(({ peaks }) => {
    const near = peaks.filter(({ hz }) => Math.abs(centsFrom(tone, hz)) < BESIDE_CENTS)
    const [line, ...others] = counting(near)
    return line && others.length === 0 && Math.abs(centsFrom(tone, line.hz)) <= TELLING
  })
}

/** Those of some lines that count beside the loudest of them. */
function counting(lines: readonly Peak[]): readonly Peak[] {
  const loudest = lines.reduce((most, { power }) => Math.max(most, power), 0)
  return lines.filter(({ power }) => power >= COUNTS * loudest)
}

/** Looks at a stroke once more, over all of what its note was read from. Undefined where that is too short. */
function lookedAt({ mix, rate, fromSec, toSec }: ReadFrom): Look | undefined {
  const samples = mix.subarray(Math.round(fromSec * rate), Math.round(toSec * rate))
  const count = samples.length
  if (count < SHORTEST_SEC * rate) return undefined
  const size = 2 ** Math.ceil(Math.log2(2 * count))
  const [re, im] = [new Float64Array(size), new Float64Array(size)]
  const mean = samples.reduce((sum, value) => sum + value, 0) / count
  for (let i = 0; i < count; i += 1) {
    re[i] = (samples[i] - mean) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / count))
  }
  new Fft(size).forward(re, im)
  const hzPerBin = rate / size
  const power = new Float64Array(size / 2)
  let loudest = 0
  for (let k = 0; k < power.length; k += 1) {
    const squared = (k * hzPerBin) ** 2
    power[k] = ((re[k] * re[k] + im[k] * im[k]) * squared) / (squared + EAR_HZ * EAR_HZ)
    loudest = Math.max(loudest, power[k])
  }
  return { samples, rate, power, loudest, hzPerBin, lobe: (2 * rate) / count }
}

/** The lines within so many cents of a frequency, the loudest first. */
function linesNear({ power, hzPerBin, lobe }: Look, hz: number, cents: number): readonly Peak[] {
  const from = Math.max(2, Math.floor(moved(hz, -cents) / hzPerBin))
  const to = Math.min(power.length - 2, Math.ceil(moved(hz, cents) / hzPerBin))
  const found: Peak[] = []
  for (let k = from; k <= to; k += 1) {
    if (power[k] < power[k - 1] || power[k] <= power[k + 1]) continue
    const [a, b, c] = [k - 1, k, k + 1].map((bin) => Math.log(power[bin] + Number.MIN_VALUE))
    const shift = (0.5 * (a - c)) / (a - 2 * b + c)
    found.push({ hz: (k + shift) * hzPerBin, power: power[k] })
  }
  found.sort((a, b) => b.power - a.power)
  // What lies on the foot of a line is of that line.
  return found.filter((one, i) =>
    found.slice(0, i).every((other) => Math.abs(other.hz - one.hz) > lobe),
  )
}

/** All that there is between two frequencies. */
function powerIn({ power, hzPerBin }: Look, from: number, to: number): number {
  const [first, last] = [from, to].map((hz) => Math.max(0, Math.round(hz / hzPerBin)))
  return power.subarray(first, last + 1).reduce((sum, value) => sum + value, 0)
}

/** The lines at the places of the lower partials of a tone. */
const partialsIn = (look: Look, tone: number): readonly Weighed[] =>
  ROW.flatMap((partial): readonly Weighed[] => {
    const [line] = linesNear(look, partial * tone, ROW_CENTS)
    if (!line || line.power < FAINT * look.loudest) return []
    const cents = centsFrom(partial * tone, line.hz)
    return [{ cents, weight: Math.sqrt(line.power) / partial }]
  })

/** How many cents its own lines have a note beside what was read. Undefined where that stays. */
function centsBeside(
  look: Look,
  tone: number,
  { partials, row }: { readonly partials: readonly Weighed[]; readonly row: readonly Weighed[] },
): number | undefined {
  const { lobe, loudest } = look
  const lines = counting(linesNear(look, tone, BESIDE_CENTS))
  const own = lines.reduce((sum, { hz }) => sum + powerIn(look, hz - lobe, hz + lobe), 0)
  const all = powerIn(look, moved(tone, -BESIDE_CENTS), moved(tone, BESIDE_CENTS))
  if (lines.length === 0 || lines.length > FEW || own < CLEAR * all) return undefined
  if (row.length === 0 && partials.length >= ALL_THERE) return undefined
  const lowest = row.length > 0 ? aloneOf(lines) : struckOf(look, lines)
  if (!lowest || lowest.power < LEADS * loudest) return undefined
  const cents = centsFrom(tone, lowest.hz)
  if (row.length > 0) return nearerOf(cents, centsOf(row))
  if (Math.abs(cents) > NEAR_CENTS) return undefined
  if (lines.length > 1) return Math.abs(cents) > TELLING_BESIDE ? cents : undefined
  // Only what was taken for a partial and is none has a note read beside its one line.
  const strays = partials
    .map((one) => ({ ...one, cents: one.cents - cents }))
    .filter((one) => Math.abs(one.cents) > STRAY_CENTS)
  const pulled = centsOf([{ cents: 0, weight: Math.sqrt(lowest.power) }, ...strays])
  return Math.abs(cents) > TELLING && -pulled / cents > PULLED ? cents : undefined
}

/** The most of some partials that agree on where the note is. None where they are few, or say less than the others. */
function rowOf(partials: readonly Weighed[]): readonly Weighed[] {
  const rows = partials.map(({ cents: least }) =>
    partials.filter(({ cents }) => cents >= least && cents <= least + AGREE),
  )
  const best = rows.reduce((most, one) => (weightOf(one) > weightOf(most) ? one : most), [])
  return best.length >= AGREEING && weightOf(best) >= MOST * weightOf(partials) ? best : []
}

/** Where a note was read beside its lowest line and beside its row alike: the nearer one of them. */
function nearerOf(lowest: number, row: number): number | undefined {
  if (lowest * row < 0 || Math.min(Math.abs(lowest), Math.abs(row)) <= TELLING) return undefined
  return Math.abs(lowest) < Math.abs(row) ? lowest : row
}

/** Whether two of some lines are one tone that beats. */
const beat = (lines: readonly Peak[]): boolean =>
  lines.some((one, i) =>
    lines.slice(i + 1).some(({ hz }) => Math.abs(centsFrom(one.hz, hz)) < ONE_TONE),
  )

/** The loudest of some lines where no other comes near it. */
function aloneOf(lines: readonly Peak[]): Peak | undefined {
  const [first, second] = lines
  const isAlone = !second || inDb(first.power / second.power) > LOUDER_AND_DB
  return isAlone && !beat(lines) ? first : undefined
}

/** Which of some lines was struck. Undefined where that is not clear. */
function struckOf(look: Look, lines: readonly Peak[]): Peak | undefined {
  if (lines.length === 1) return lines[0]
  if (beat(lines)) return undefined
  const sorted = lines.map(({ hz }) => hz).sort((a, b) => a - b)
  const apart = Math.min(...sorted.slice(1).map((hz, i) => hz - sorted[i]))
  const seconds = Math.min(LONGEST_PIECE, Math.max(SHORTEST_PIECE, WAVES_APART / apart))
  const [first, second, third] = [0, 1, 2].map((piece) => levelsIn(look, lines, piece, seconds))
  const ringing = [...lines.keys()].filter((i) =>
    first.every((level, k) => first[i] < level - KNOCK_DB || third[i] > third[k] - OVER_DB),
  )
  const [struck] = ringing
    .filter((i) => second[i] < first[i] + RISES_DB && second[i] > first[i] - FALLS_DB)
    .sort((a, b) => first[b] - first[a])
  if (struck === undefined) return undefined
  const isClear = ringing.every((i) => {
    const louder = first[struck] - first[i]
    const comesUp = second[i] - second[struck] + louder
    return i === struck || louder > LOUDER_DB || (louder > LOUDER_AND_DB && comesUp > COMES_UP_DB)
  })
  return isClear && lines[struck].power > STAYS * lines[0].power ? lines[struck] : undefined
}

/**
 * How loud each of some lines is over a piece of a stroke, in dB: the waves that,
 * added up, come nearest to it. So two are told apart that lie closer together
 * than a spectrum of so short a piece could show.
 */
function levelsIn(
  { samples, rate }: Look,
  lines: readonly Peak[],
  piece: number,
  seconds: number,
): readonly number[] {
  const size = Math.round(seconds * rate)
  const count = 2 * lines.length
  const sums = Array.from({ length: count }, () => new Float64Array(count + 1))
  const waves = new Float64Array(count + 1)
  samples.subarray(piece * size, (piece + 1) * size).forEach((value, i) => {
    lines.forEach(({ hz }, n) => {
      const phase = (2 * Math.PI * hz * i) / rate
      waves[2 * n] = Math.cos(phase)
      waves[2 * n + 1] = Math.sin(phase)
    })
    waves[count] = value
    const weight = 0.5 + 0.5 * Math.cos((Math.PI * i) / size)
    for (let row = 0; row < count; row += 1) {
      for (let at = 0; at <= count; at += 1) sums[row][at] += weight * waves[row] * waves[at]
    }
  })
  const loud = solved(sums)
  return lines.map((_, n) => inDb(loud[2 * n] ** 2 + loud[2 * n + 1] ** 2))
}

/** What solves as many equations as there are unknowns. The last number of each is what it comes to. */
function solved(rows: Float64Array[]): readonly number[] {
  const count = rows.length
  for (let at = 0; at < count; at += 1) {
    const best = rows
      .slice(at)
      .reduce((most, row) => (Math.abs(row[at]) > Math.abs(most[at]) ? row : most))
    rows[rows.indexOf(best)] = rows[at]
    rows[at] = best
    for (const row of rows) {
      if (row === best) continue
      const share = row[at] / best[at]
      for (let n = at; n <= count; n += 1) row[n] -= share * best[n]
    }
  }
  return rows.map((row, i) => row[count] / row[i])
}
