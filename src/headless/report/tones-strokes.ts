// One stroke of a part whose notes are known: the lines that stand in it, which
// of them are no partial of its notes, and how strongly a key sounds in it.

import { isBetween } from './tones-blend'
import { hzOf, noteAt, powerOf } from './tones-figures'
import { earAt, eachTop, HIGHEST_HZ } from './tones-looks'

export const centsOver = (hz: number, other: number): number => 1200 * Math.log2(hz / other)

// --- The lines of a moment ------------------------------------------------------------

/** Lines at one moment: their frequencies and their levels. */
export interface Lines {
  readonly hz: number[]
  readonly level: number[]
}

/** The lines of a row that are over a floor and within so many dB of the strongest. */
export function linesIn(
  power: Float64Array,
  { floor, within }: { readonly floor: number; readonly within: number },
): Lines {
  const lines: Lines = { hz: [], level: [] }
  const asked = { from: 35, to: HIGHEST_HZ, floor: powerOf(floor), under: powerOf(-within) }
  eachTop(power, asked, (hz, strong) => {
    lines.hz.push(hz)
    lines.level.push(10 * Math.log10(strong))
  })
  return lines
}
export const ALL = { floor: -76, within: 30 } as const
export const STRONG = { floor: -60, within: 22 } as const

// --- A stroke -----------------------------------------------------------------------

/** What is struck at one time, with what was heard then. */
export interface Struck {
  readonly atSec: number
  readonly endSec: number
  /** The notes that sound, those that ended just before, and those that are struck. */
  readonly now: readonly number[]
  readonly before: readonly number[]
  readonly mine: readonly number[]
  lines: Lines
  /** How fast each line dies away from the first half of the stroke to the second, in dB a second. */
  falls: readonly number[]
  /** The frequencies of the strong ones. */
  strong: readonly number[]
}

/** A tone of a stroke that is none of its notes: how loud beside them with all its partials, and how much faster it dies away. */
export interface OwnTone {
  readonly note: number
  readonly beside: number
  readonly falls: number
}

/** A stroke once it is known where its part lies. */
export interface Stroke extends Pick<Struck, 'atSec' | 'endSec' | 'lines'> {
  readonly now: readonly number[]
  readonly mine: readonly number[]
  readonly tones: readonly OwnTone[]
  /** The notes of all strong lines that are no partial of what sounds. */
  readonly foreign: readonly number[]
}

/** Whether a line is no whole multiple of any of these notes. The further up, and the more the part `swings`, the less it is held to. */
export function isForeign(hz: number, notes: readonly number[], swings: number): boolean {
  const wide = 30 + swings + centsOver(1 + 1.3 / Math.max(hz, 20), 1)
  for (const note of notes) {
    const times = hz / hzOf(note)
    const near = Math.max(1, Math.round(times))
    if (near > 24) continue
    if (!(Math.abs(centsOver(times, near)) >= wide + (near < 10 ? 0 : 10))) return false
  }
  return true
}

/** What a stroke says: every tone in it that is no partial of its notes, within 24 dB of its strongest line. */
export function strokeOf(struck: Struck, lean: number, swings: number): Stroke {
  const { lines, falls, strong, atSec, endSec } = struck
  const [now, before, mine] = [struck.now, struck.before, struck.mine].map((notes) =>
    notes.map((note) => note + lean),
  )
  const sounding = [...now, ...before]
  const power: number[] = []
  const left: boolean[] = []
  let written = 0
  let fall = 0
  for (let i = 0; i < lines.hz.length; i += 1) {
    const hz = lines.hz[i]
    power.push(powerOf(lines.level[i]) * earAt(hz))
    left.push(isForeign(hz, sounding, swings) && !isBetween(hz, now))
    if (isForeign(hz, now, swings)) continue
    written += power[i]
    fall += power[i] * falls[i]
  }
  // Beside a note that is still coming up, a tone that stands still does not die away.
  fall = written > 0 ? Math.max(0, fall / written) : 0
  const loudest = Math.max(...lines.level)
  const used = new Set<number>()
  const tones: OwnTone[] = []
  lines.hz.forEach((hz, i) => {
    if (!left[i] || used.has(i) || lines.level[i] < loudest - 24 || lines.level[i] < -46) return
    let sum = 0
    lines.hz.forEach((other, k) => {
      const times = Math.round(other / hz)
      const isPartial = times >= 1 && times <= 9 && Math.abs(centsOver(other / hz, times)) < 30
      if (k !== i && !(left[k] && isPartial)) return
      sum += power[k]
      used.add(k)
    })
    const beside = 10 * Math.log10(sum / Math.max(written, 1e-15))
    tones.push({ note: noteAt(hz), beside, falls: falls[i] - fall })
  })
  const foreign = strong
    .filter((hz) => isForeign(hz, now, swings) && !isBetween(hz, now))
    .map(noteAt)
  return { atSec, endSec, lines, now, mine, tones, foreign }
}

/** How near to the first two partials of a key a line lies that speaks for it, in cents. */
const ITS_OWN = 40

/** How loud a key is in a stroke by its first two partials, in dB: they are what a chord a half step beside it has no line at. -Infinity where neither is there. */
export function strengthOf({ lines }: Stroke, note: number): number {
  const first = hzOf(note)
  let sum = 0
  lines.hz.forEach((hz, i) => {
    const isIts = [1, 2].some((times) => Math.abs(centsOver(hz, times * first)) < ITS_OWN)
    if (isIts) sum += powerOf(lines.level[i]) * earAt(hz)
  })
  return 10 * Math.log10(sum)
}
