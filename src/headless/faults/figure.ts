// A figure that never comes back: chords that went round in a rhythm, and are
// struck somewhere else in so many of their bars.

import { seededRandom } from '../../core/clips/chance'
import { type JsonValue } from '../../core/json'
import { readRhythm, VELOCITY } from '../music'
import { OFF } from '../piece/plays'
import { counted, quoted } from '../say'
import { changeIn, numberIn, sectionsOf, type WrittenSection } from './document'
import { type Fault, firstFrom } from './types'
import { asMap } from './written'

/** The bars that a strength counts in, so that it is as much of a short piece as of a long one. */
const OF_BARS = 4

export const thrownRhythm: Fault = {
  name: 'thrown_rhythm',
  said: 'chords that are struck somewhere else each time',
  of: 'whole',
  unit: `bars of every ${OF_BARS}`,
  strengths: [1, 2, 3, 4],
  raises: ['no_figure'],
  plant: (piece, strength, pick) => {
    const sections = sectionsOf(piece)
    const heard = (piece.report.piece?.parts ?? []).filter(({ loudness }) => loudness !== null)
    return firstFrom(heard, pick, ({ name }) => {
      const thrown = new Map(
        sections.flatMap((section): [string, JsonValue][] => {
          const rhythm = thrownIn(section, name, strength)
          return rhythm ? [[section.name, { ...asMap(section.play[name]), rhythm }]] : []
        }),
      )
      if (thrown.size === 0) return undefined
      return {
        change: changeIn(sections, 'play', name, thrown, OFF),
        said: `${quoted(name)} strikes its chords somewhere else in ${counted(strength, 'bar')} of every ${OF_BARS}`,
      }
    })
  },
}

/**
 * The rhythm of a part that follows the chords, with the signs of so many bars
 * of every four in another order, a new one for each. Nothing where it does not
 * play or has no rhythm of its own, or where another order is the same: in a bar
 * of nothing but strokes.
 */
function thrownIn(
  { name, shape, play }: WrittenSection,
  part: string,
  strength: number,
): string | undefined {
  const written = asMap(play[part])
  if (written.follow !== 'chords' || typeof written.rhythm !== 'string') return undefined
  const { value } = readRhythm(written.rhythm, shape, { step: numberIn(written, 'step') })
  if (value.length === 0 || shape.pickup) return undefined
  const [{ beats: step }] = value
  const inBar = Math.round(shape.beatsPerBar / step)
  const signs = Array<string>(inBar * shape.bars).fill('.')
  for (const { beat, velocity } of value) signs[Math.round(beat / step)] = signOf(velocity)
  const rows = Array.from({ length: shape.bars }, (_, bar) =>
    signs.slice(bar * inBar, (bar + 1) * inBar),
  )
  const thrown = rows.map((row, bar) =>
    bar % OF_BARS < strength ? shuffled(row, seededRandom(bar, name, part)) : row,
  )
  const text = (all: readonly (readonly string[])[]): string =>
    all.map((row) => row.join('')).join(' | ')
  return text(thrown) === text(rows) ? undefined : text(thrown)
}

/** How a stroke that is so hard is written in a row. */
const signOf = (velocity: number): string =>
  velocity === VELOCITY.accent ? 'X' : velocity === VELOCITY.soft ? 'o' : 'x'

/** The same signs in another order. */
function shuffled(signs: readonly string[], random: () => number): string[] {
  const left = [...signs]
  return signs.map(() => left.splice(Math.floor(random() * left.length), 1)[0])
}
