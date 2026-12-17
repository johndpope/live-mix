// What the tests of a groove share: bars that are struck somewhere else each
// time, and drums that never are.

import { type JsonObject } from '../../core/json'

/** Sixteen bars of three strokes, no two of them alike. */
export const FREE = [
  ...['x.....x...x.....', '...x....x....x..', '..x..x.......x..', 'x......x.....x..'],
  ...['....x..x...x....', 'x..x.......x....', '..x......x..x...', '.x....x...x.....'],
  ...['x...x....x......', '...x..x......x..', '..x....x....x...', 'x........x..x...'],
  ...['.....x..x..x....', 'x.x.......x.....', '...x.x....x.....', '..x...x.......x.'],
]

/** The same bars in another order. */
export const inOrder = (by: number, from: number): string =>
  FREE.map((_, bar) => FREE[(bar * by + from) % 16]).join(' ')

/** A bar in which nothing is struck. */
export const RESTS = '................'

/** A machine: every bar as the one before it. */
export const MACHINE = {
  ...{ kick: 'x...x...x...x...', clap: '....x.......x...' },
  'closed hat': '..x...x...x...x.',
}

/** What strikes in a row as somebody writes it note by note: where each stroke begins, in beats, is for `at` to say. */
export const noted = (
  row: string,
  notes: readonly string[],
  at: (beat: number, tone: number, stroke: number) => number = (beat) => beat,
): JsonObject => {
  const steps = [...row.replace(/ /g, '')].flatMap((sign, step) => (sign === 'x' ? [step / 4] : []))
  return {
    notes: steps.flatMap((beat, stroke) =>
      notes.map((note, tone) => [at(beat, tone, stroke), 0.4, note, 90]),
    ),
  }
}
