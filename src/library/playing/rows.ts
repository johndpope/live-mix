// Rows in the notation a piece is written in, from what stands on which step.
//
// A row is copied as it is, so it has to add up: every bar holds its beats, a
// note that goes on over a bar line is tied over it, and what nothing plays is
// written as a rest. Nothing here knows of seconds: what was played late or
// swung has been put on its step before (./beats.ts).

import { type Strength } from './strengths'

/** Something that stands from one step to another, and what it is called. */
export interface Placed {
  readonly from: number
  readonly to: number
  readonly name: string
}

/** How a row is counted: steps of so many beats, so many to a bar, and how many bars are written. */
export interface Measure {
  readonly step: number
  readonly perBar: number
  readonly bars: number
}

/** A number of steps in beats: `2`, `0.75`, and `4/3` where three make a beat. */
export function beatsOf(steps: number, step: number): string {
  const each = Math.round(1 / step)
  return each === 3 && steps % 3 !== 0 ? `${steps}/3` : String(steps / each)
}

/** What a bar has of each thing in it, with the gaps between them as things with no name. */
function inBar(
  things: readonly Placed[],
  bar: number,
  perBar: number,
): { readonly thing?: Placed; readonly steps: number }[] {
  const start = bar * perBar
  const end = start + perBar
  const parts: { thing?: Placed; steps: number }[] = []
  let at = start
  for (const thing of things) {
    const from = Math.max(at, thing.from)
    const to = Math.min(end, thing.to)
    if (to <= from) continue
    if (from > at) parts.push({ steps: from - at })
    parts.push({ thing, steps: to - from })
    at = to
  }
  if (at < end) parts.push({ steps: end - at })
  return parts
}

const barsOf = (count: number, bar: (index: number) => string): string =>
  Array.from({ length: count }, (_, index) => bar(index)).join(' | ')

/** Notes one after another: `E3:2 G3:1 F#3:1 | A3:3 r:1`. */
export const noteRow = (notes: readonly Placed[], { step, perBar, bars }: Measure): string =>
  barsOf(bars, (bar) =>
    inBar(notes, bar, perBar)
      .map(({ thing, steps }) => {
        const goesOn = thing && thing.to > (bar + 1) * perBar && bar + 1 < bars
        return `${thing?.name ?? 'r'}:${beatsOf(steps, step)}${goesOn ? '~' : ''}`
      })
      .join(' '),
  )

/** Chords as a section's are written: `Em7 | C:2 G/B:2 | % | N.C.`. */
export function chordRow(chords: readonly Placed[], { step, perBar, bars }: Measure): string {
  let alone = true
  const row = barsOf(bars, (bar) => {
    const parts = inBar(chords, bar, perBar)
    const [{ thing }] = parts
    if (parts.length === 1)
      return thing && thing.from < bar * perBar ? '%' : (thing?.name ?? 'N.C.')
    alone = false
    return parts
      .map(({ thing: each, steps }) => `${each?.name ?? 'N.C.'}:${beatsOf(steps, step)}`)
      .join(' ')
  })
  // Without a bar line every chord would have a bar of its own.
  return bars === 1 && !alone ? `| ${row} |` : row
}

/** Strokes of one drum as signs, a gap after every beat: `X... ..x. | x... ....`. */
export function stepRow(
  signs: ReadonlyMap<number, Strength>,
  { step, perBar, bars }: Measure,
): string {
  const perBeat = Math.round(1 / step)
  return barsOf(bars, (bar) => {
    let row = ''
    for (let i = 0; i < perBar; i += 1) {
      if (i > 0 && perBeat > 1 && i % perBeat === 0) row += ' '
      row += signs.get(bar * perBar + i) ?? '.'
    }
    return row
  })
}
