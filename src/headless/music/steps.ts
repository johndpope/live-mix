// Drum patterns, one row of signs for each voice and one sign for each step,
// and a rhythm for something else to follow, which is one such row. A row is
// counted and never stretched: the likeliest slip in one is a step too few,
// and a pattern that was fitted to its bar in silence would be played wrong
// with nothing to show for it.

import { listed } from '../names'
import { amount, counted, quoted, shown } from '../say'
import { barsOf, filled, Findings, MOST_NOTES, NEAR } from './bars'
import { writtenOut } from './step-groups'
import { type BarShape, type Reading, type StepHit, VELOCITY } from './types'

/** A hit of a rhythm that something else is played to. */
export interface RhythmHit {
  readonly beat: number
  readonly beats: number
  readonly velocity: number
}

/** How hard each sign plays, 0 for a rest. The digits are mended, and said. */
const SIGNS: Readonly<Record<string, number>> = {
  ...{ x: VELOCITY.plain, X: VELOCITY.accent, o: VELOCITY.soft, '.': 0, '-': 0 },
  ...{ '1': VELOCITY.plain, '0': 0 },
}
const SAID = 'x for a hit, X for an accent, o for a soft one and . or - for a rest'
/** The signs with which other texts say that something comes again. */
const AGAIN = /[[\]{}*^×2-9]/

/** The steps most patterns are written in, in beats: thirds and sixths are those of triplets. */
const USUAL = [1, 1 / 2, 1 / 3, 1 / 4, 1 / 6, 1 / 8]

/** A row as it was read, with its time counted in steps, so that no sum of thirds moves a hit. */
interface Row {
  readonly name: string
  /** The hits of the first time, those of its pickup among them, and the ones of every later time. */
  readonly first: readonly StepHit[]
  readonly again: readonly StepHit[]
  /** After how many steps it comes again. */
  readonly steps: number
  /** The bars it fills before it does: 1 for a row that goes into a bar more than once. */
  readonly bars: number
}

/** A section in steps. */
interface Grid {
  readonly shape: BarShape
  /** Steps in a bar: 0 when the step does not go into it, so that none can be counted. */
  readonly perBar: number
  readonly found: Findings
}

/**
 * How many steps go into a bar, or 0 when they do not go in evenly. A document
 * can write a third of a beat only as 0.3333, so the bar is what the step is
 * cut from.
 */
function stepsIn(beatsPerBar: number, step: number): number {
  const count = Math.round(beatsPerBar / step)
  return count > 0 && Math.abs(count * step - beatsPerBar) < 0.01 ? count : 0
}

/** The usual steps that go into a bar, from half to twice as long as `step`, the nearest first. */
function nearestSteps(beatsPerBar: number, step: number): string[] {
  const apart = (usual: number): number => Math.abs(Math.log2(usual / step))
  return USUAL.filter((usual) => stepsIn(beatsPerBar, usual) > 0 && apart(usual) <= 1)
    .sort((a, b) => apart(a) - apart(b))
    .slice(0, 3)
    .map(amount)
}

/** A voice as a message names it: as it is, or quoted and cut off where it is no plain name. */
const named = (name: string): string =>
  /^[\p{L}\p{M}\p{N} _.'&+-]{1,48}$/u.test(name) ? name : quoted(name)

function hitsOf(voice: string, signs: readonly string[], from: number): StepHit[] {
  return signs.flatMap((sign, i) => {
    const velocity = SIGNS[sign] ?? 0
    return velocity > 0 ? [{ voice, beat: from + i, beats: 1, velocity }] : []
  })
}

/** Says which signs of a row are none, with the bar of the first. */
function checkSigns(
  name: string,
  bars: readonly (readonly string[])[],
  { perBar, found }: Grid,
): void {
  const signs = bars.flat()
  const others = [...new Set(signs)].filter((sign) => !Object.hasOwn(SIGNS, sign))
  if (others.length === 0) return
  const at =
    bars.length > 1
      ? bars.findIndex((bar) => bar.includes(others[0]))
      : Math.floor(signs.indexOf(others[0]) / perBar)
  const what = listed(others.slice(0, 5).map((sign) => JSON.stringify(sign)))
  found.wrong(
    `${named(name)} has ${what}, and a row is written with ${SAID}${others.some((sign) => AGAIN.test(sign)) ? '. Steps that come again are a group, as in (x...)*4' : ''}`,
    Number.isFinite(at) ? at + 1 : undefined,
  )
}

/** A row with bar lines: each bar is held to its steps, and the first may be a pickup. */
function readBars(name: string, bars: string[][], { shape, perBar, found }: Grid): Row {
  const pickup = ((shape.pickup ?? 0) / shape.beatsPerBar) * perBar
  const early = pickup > 0 && bars[0].length <= pickup + NEAR ? bars.shift() : undefined
  bars.forEach((bar, i) => {
    const left = perBar - bar.length
    if (bar.length === 0 || left === 0) return
    const number = i + (early ? 2 : 1)
    const holds = `${named(name)} holds ${counted(bar.length, 'step')} where ${perBar} fit`
    const text = quoted(bar.join(''))
    if (left < 0) found.wrong(`${holds}: ${text}`, number)
    else found.mended(`${holds}, so ${rests(left)} added at its end: ${text}`, number)
  })
  if (bars.length > shape.bars) {
    const count = counted(bars.length, 'bar')
    const isRest = bars.some((bar) => bar.length === 0) ? ', and an empty one is a rest' : ''
    found.wrong(`${named(name)} holds ${count} where the section has ${shape.bars}${isRest}`)
  } else if (bars.length === 0) {
    found.mended(`${named(name)} holds its pickup and no bar after it, so the section is a rest`)
  }
  // What is too much in a bar is left out, so that no two hits come at one time.
  const again = bars.flatMap((bar, i) => hitsOf(name, bar.slice(0, perBar), i * perBar))
  const first = [...(early ? hitsOf(name, early, -early.length) : []), ...again]
  return { name, first, again, steps: Math.max(1, bars.length) * perBar, bars: bars.length }
}

const rests = (count: number): string => (count === 1 ? 'a rest was' : `${count} rests were`)

/** A row with no bar line: one that goes into a bar repeats in it, and any other fills whole bars. */
function readRun(name: string, signs: readonly string[], { shape, perBar, found }: Grid): Row {
  const count = signs.length
  const hits = hitsOf(name, signs, 0)
  if (perBar % count === 0) return { name, first: hits, again: hits, steps: count, bars: 1 }
  const bars = Math.ceil(count / perBar)
  if (bars > shape.bars) {
    const most = shape.bars * perBar
    found.wrong(`${named(name)} has ${count} steps where the section has ${most}`)
  } else if (count % perBar !== 0) {
    const whole = bars === 1 ? `a bar has ${perBar}` : `${bars} bars have ${bars * perBar}`
    const left = bars * perBar - count
    found.mended(`${named(name)} has ${counted(count, 'step')}, ${whole}: ${rests(left)} added`)
  }
  return { name, first: hits, again: hits, steps: bars * perBar, bars }
}

/** The rows of a pattern, or the one row of a rhythm, as hits in beats. */
function readRows(
  rows: readonly (readonly [name: string, signs: unknown])[],
  shape: BarShape,
  step = 0.25,
): Reading<StepHit[]> {
  const found = new Findings()
  const { beatsPerBar } = shape
  const perBar = stepsIn(beatsPerBar, step)
  if (perBar === 0) {
    found.wrong(
      `a step of ${shown(step)} beats does not go into a bar of ${amount(beatsPerBar)} evenly, as a sixteenth does, which is 0.25`,
      undefined,
      () => nearestSteps(beatsPerBar, step),
    )
  }
  if (rows.length === 0) found.mended('holds no rows, so nothing is played')
  const grid = { shape, perBar, found }
  const digits: string[] = []
  const read: Row[] = []
  for (const [name, row] of rows) {
    if (typeof row !== 'string') {
      found.wrong(`${named(name)} is ${shown(row)}, where a row should be, as in "x..x..x."`)
      continue
    }
    const signs = writtenOut(row, (why, bar) => found.wrong(`${named(name)} ${why}`, bar))
    if (signs === undefined) continue
    const bars = barsOf(signs).map((bar) => [...bar.replace(/\s+/g, '')])
    if (bars.length === 1 && bars[0].length === 0) {
      found.mended(`${named(name)} has no steps, so it is silent`)
      continue
    }
    checkSigns(name, bars, grid)
    if (perBar === 0) continue
    if (/[01]/.test(signs)) digits.push(name)
    read.push(signs.includes('|') ? readBars(name, bars, grid) : readRun(name, bars[0], grid))
  }
  if (digits.length > 0) {
    found.mended(`1 was read as x and 0 as a rest in ${listed(digits.map(named))}`)
  }
  for (const bars of new Set(read.map((row) => row.bars))) {
    if (bars === 0 || bars >= shape.bars) continue
    const alike = read.filter((row) => row.bars === bars).map((row) => named(row.name))
    found.repeats(bars, shape.bars, ` of ${listed(alike)}`)
  }

  const end = shape.bars * perBar
  const hits = read.reduce(
    (sum, { again, steps }) => sum + again.length * Math.ceil(end / steps),
    0,
  )
  if (hits > MOST_NOTES) {
    found.wrong('comes to more than 20,000 hits, which is the most there can be')
    return { value: [], issues: found.list() }
  }
  const value = read
    .flatMap(({ first, steps, again }) => filled(first, steps, end, again))
    .sort((a, b) => a.beat - b.beat)
    .map((hit) => ({
      ...hit,
      beat: (hit.beat * beatsPerBar) / perBar,
      beats: beatsPerBar / perBar,
    }))
  return { value, issues: found.list() }
}

/**
 * The hits of a pattern with a row of signs for each voice: `x` a hit, `X` an
 * accent, `o` a soft hit, `.` and `-` a rest. A step is a sixteenth unless
 * `step` says otherwise, in beats.
 */
export function readSteps(
  rows: Readonly<Record<string, string>>,
  shape: BarShape,
  options: { step?: number } = {},
): Reading<StepHit[]> {
  if (typeof rows === 'object' && rows !== null && !Array.isArray(rows)) {
    return readRows(Object.entries(rows), shape, options.step)
  }
  const found = new Findings()
  found.wrong(
    `${shown(rows)} stands where steps should: they are a row for each voice, as in { "kick": "x...x..." }`,
  )
  return { value: [], issues: found.list() }
}

/** A rhythm written as one row of steps, for a part that follows the chords to be played in. */
export function readRhythm(
  text: string,
  shape: BarShape,
  options: { step?: number } = {},
): Reading<RhythmHit[]> {
  const { value, issues } = readRows([['the rhythm', text]], shape, options.step)
  return { value: value.map(({ beat, beats, velocity }) => ({ beat, beats, velocity })), issues }
}
