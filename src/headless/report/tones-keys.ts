// What an instrument adds to its keys. A part whose notes are known is held
// against them stroke by stroke. A strong line that is no whole multiple of a
// note that is given then is a tone of its own, and one that comes back at the
// same distance from the keys is what the instrument sounds with every key.

import { type AddedTone, addsIn, movedIn } from './tones-adds'
import { type Bins } from './tones-bins'
import { hzOf, maxOf, middle, powerOf } from './tones-figures'
import { dampedAt, type GivenNote } from './tones-given'
import { BINS, PAD, SIZE, TONE_FRAME, TONES_RATE } from './tones-looks'
import { Means, type Stretch } from './tones-means'
import {
  ALL,
  centsOver,
  type Lines,
  linesIn,
  STRONG,
  type Stroke,
  strokeOf,
  type Struck,
} from './tones-strokes'

export { type AddedTone } from './tones-adds'

/** A place where a tone is heard that nobody wrote. */
export interface AddedNote {
  readonly atSec: number
  readonly durSec: number
  readonly note: number
  /** The key that was given there. */
  readonly key: number
  readonly what: AddedTone['what']
}

/** What notes say of the instrument that plays them. */
export interface KeysHeard {
  readonly adds: readonly AddedTone[]
  /** How far the part lies from its keys as a whole, in half steps. */
  readonly lean: number
  readonly added: readonly AddedNote[]
}

const BIN = TONES_RATE / PAD
/** Notes that begin this near to each other are struck as one, as those of a chord that is rolled, in seconds. */
const AT_ONCE = 0.05
/** How long a room is still full of the notes before, in seconds. */
const ROOM = 1.5
/** A line stands where it is so much louder than what is around it, and no softer than that beside the loudest of its part, in dB. Where none does there is no swing to be measured. */
const STANDS = { over: 9, under: 36 } as const

// --- A part held against its notes ---------------------------------------------------

/**
 * Holds the notes of a part against its frames while they go by, and says at
 * the end what the instrument adds to them, how far the part lies from its
 * keys, and every place where a tone is heard that nobody wrote.
 */
export class Keys {
  private readonly means: Means
  private readonly struck: Struck[] = []
  /** How far the first partials of every note are from where its key has them, in cents, each with its number. */
  private readonly beside: { readonly cents: number; readonly times: number }[] = []
  /** The first partial of every note with what is beside it, from bin `low` on. */
  private readonly firsts: {
    readonly note: number
    readonly low: number
    readonly power: Float64Array
  }[] = []

  constructor(notes: readonly GivenNote[], frames: number) {
    this.means = new Means([
      ...this.placed(notes, frames),
      ...this.swinging(notes, frames),
      ...this.strokes(notes, frames),
    ])
  }

  /** How many means are taken at one time, at the most. */
  get sums(): number {
    return this.means.sums
  }

  take(frame: number, bins: Bins): void {
    this.means.take(frame, bins)
  }

  done(): KeysHeard {
    const lean = this.lean()
    const strokesAt = (place: number) => {
      const swings = this.swings(place)
      return { strokes: this.struck.map((each) => strokeOf(each, place, swings)), swings }
    }
    const written = strokesAt(lean)
    const moved = movedIn(written)
    // What else it sounds is asked of the keys that it sounds in their place.
    const by = moved?.by ?? 0
    const played = moved ? strokesAt(lean + by) : written
    const more = addsIn(played)
    return {
      ...{
        lean,
        adds: [...(moved ? [moved] : []), ...more.map((one) => ({ ...one, by: one.by + by }))],
      },
      added: [
        ...(moved ? placesOf(written.strokes, moved, lean) : []),
        ...more.flatMap((one) => placesOf(played.strokes, one, lean + by)),
      ],
    }
  }

  /** Where the part lies beside its keys, in half steps: as most of its lowest partials say, for the higher ones lie beside the keys in many a sound. */
  private lean(): number {
    if (this.beside.length < 4) return 0
    const order = [...this.beside].sort((a, b) => a.cents - b.cents)
    const all = order.reduce((sum, { times }) => sum + 1 / times, 0)
    let sum = 0
    const middle = order.find(({ times }) => (sum += 1 / times) >= all / 2)
    const off = (middle?.cents ?? 0) / 100
    return Math.abs(off) > 0.08 ? off : 0
  }

  /** How far the part swings, in cents, where it lies `place` beside its keys. */
  private swings(place: number): number {
    const loudest = maxOf(this.struck.map(({ lines }) => maxOf(lines.level)))
    const floor = powerOf(loudest - STANDS.under)
    const all = this.firsts.flatMap(
      ({ note, low, power }) => swingIn(power, low, note + place, floor) ?? [],
    )
    const swings = all.length > 0 ? Math.min(90, middle(all)) : 0
    return swings > 12 ? swings : 0
  }

  /** For where the part lies: a second of each note from a tenth of a second on, and its first four partials over 110 Hz. */
  private placed(notes: readonly GivenNote[], frames: number): Stretch[] {
    const together = new Map<string, { from: number; to: number; keys: number[] }>()
    for (const given of notes) {
      const { atSec, note } = given
      const from = Math.trunc((atSec + 0.1) / TONE_FRAME)
      const to = Math.min(Math.trunc((dampedAt(given) - 0.05) / TONE_FRAME), from + 40, frames)
      if (to - from < 4) continue
      const place = `${from} ${to}`
      const one = together.get(place) ?? { from, to, keys: [] }
      one.keys.push(note)
      together.set(place, one)
    }
    return [...together.values()].map(({ from, to, keys }) => ({
      ...{ from, to, low: 0, high: BINS },
      then: (power) => this.place(linesIn(power, ALL), keys),
    }))
  }

  private place({ hz, level }: Lines, keys: readonly number[]): void {
    for (const key of keys) {
      for (let times = 1; times < 5; times += 1) {
        const at = hzOf(key) * times
        if (at <= 110) continue
        let best = -1
        hz.forEach((each, i) => {
          if (Math.abs(centsOver(each, at)) >= 60) return
          if (best < 0 || level[i] > level[best]) best = i
        })
        if (best >= 0) this.beside.push({ cents: centsOver(hz[best], at), times })
      }
    }
  }

  /** For how far the notes swing: the bins two half steps to each side of their first partials. */
  private swinging(notes: readonly GivenNote[], frames: number): Stretch[] {
    return notes.flatMap(({ atSec, durSec, note }): Stretch[] => {
      const from = Math.trunc((atSec + 0.1) / TONE_FRAME)
      const to = Math.trunc((atSec + durSec - 0.05) / TONE_FRAME)
      const low = Math.max(1, Math.trunc(hzOf(note - 2) / BIN))
      const high = Math.min(BINS, Math.trunc(hzOf(note + 2) / BIN) + 2)
      if (to - from < 8 || to >= frames || high <= low) return []
      return [{ from, to, low, high, then: (power) => this.firsts.push({ note, low, power }) }]
    })
  }

  /** The strokes: each from 75 ms after its start to the next, to where the first of its notes is damped, or for a second. */
  private strokes(notes: readonly GivenNote[], frames: number): Stretch[] {
    const order = [...notes].sort((a, b) => a.atSec - b.atSec)
    const groups: GivenNote[][] = []
    for (const note of order) {
      const last = groups.at(-1)
      if (last && note.atSec - last[0].atSec < AT_ONCE) last.push(note)
      else groups.push([note])
    }
    return groups.flatMap((mine, i): Stretch[] => {
      const atSec = mine[mine.length - 1].atSec
      const next = groups.slice(i + 1, i + 2).map(([first]) => first.atSec)
      const endSec = Math.min(...mine.map(dampedAt), ...next)
      const from = Math.min(Math.ceil((atSec + 0.075) / TONE_FRAME), frames - 1)
      const to = Math.min(Math.trunc((endSec - 0.05) / TONE_FRAME) + 1, from + 40, frames)
      if (to - from < 2) return []
      const notesOf = (some: readonly GivenNote[]): number[] => some.map(({ note }) => note)
      const sounds = (each: GivenNote): boolean => dampedAt(each) > atSec + 0.025
      const begun = order.filter((each) => each.atSec <= atSec + 5e-4)
      const one: Struck = {
        ...{ atSec, endSec, mine: notesOf(mine), now: notesOf(begun.filter(sounds)) },
        before: notesOf(begun.filter((each) => !sounds(each) && atSec - dampedAt(each) < ROOM)),
        ...{ lines: { hz: [], level: [] }, falls: [], strong: [] },
      }
      this.struck.push(one)
      return heardInHalves(one, from, to)
    })
  }
}

/** What is asked of a stroke: its lines, and by how much each is softer in its second half. */
function heardInHalves(one: Struck, from: number, to: number): Stretch[] {
  const half = from + Math.ceil((to - from) / 2)
  const apart = ((to - from) / 2) * TONE_FRAME
  let first: Float64Array = new Float64Array(0)
  const then = (second: Float64Array): void => {
    const power = new Float64Array(second.length)
    for (let k = 0; k < power.length; k += 1) {
      power[k] = ((half - from) * first[k] + (to - half) * second[k]) / (to - from)
    }
    one.lines = linesIn(power, ALL)
    one.strong = linesIn(power, STRONG).hz
    one.falls = one.lines.hz.map((hz) => {
      const k = Math.round(hz / BIN)
      return (10 * Math.log10(Math.max(first[k], 1e-15) / Math.max(second[k], 1e-15))) / apart
    })
    first = new Float64Array(0)
  }
  const all = { low: 0, high: BINS }
  return [
    { ...{ ...all, from, to: half }, then: (power) => (first = power) },
    { ...{ ...all, from: half, to }, then },
  ]
}

/** How far the first partial of a note over 150 Hz spreads beyond what a still tone does, in cents. Nothing where no line stands there that is over the floor. */
function swingIn(
  power: Float64Array,
  low: number,
  note: number,
  floor: number,
): number | undefined {
  const hz = hzOf(note)
  if (hz < 150) return undefined
  const near: { cents: number; weight: number }[] = []
  let [all, sum, top] = [0, 0, 0]
  power.forEach((weight, i) => {
    const cents = centsOver((low + i) * BIN, hz)
    if (Math.abs(cents) >= 130) return
    near.push({ cents, weight })
    all += weight
    sum += weight * cents
    top = Math.max(top, weight)
  })
  if (top < floor || top <= powerOf(STANDS.over) * middle(power)) return undefined
  // Where it is the loudest at an edge of that, it is the flank of a line that stands beside it.
  if ([near[0], near[near.length - 1]].some(({ weight }) => weight === top)) return undefined
  const mid = sum / all
  const square = near.reduce((total, { cents, weight }) => total + weight * (cents - mid) ** 2, 0)
  return Math.max(
    0,
    2.4 * (Math.sqrt(square / all) - centsOver(hz + (0.62 * TONES_RATE) / SIZE, hz)),
  )
}

/** Where a tone is heard that nobody wrote, stroke by stroke, or its octave: `place` is where the keys lie that it goes with. */
const placesOf = (
  strokes: readonly Stroke[],
  { what, by }: AddedTone,
  place: number,
): AddedNote[] =>
  what === 'octave'
    ? []
    : strokes.flatMap(({ mine, foreign, atSec, endSec }) =>
        mine.flatMap((key): AddedNote[] => {
          const isAt = (over: number): boolean =>
            foreign.some((note) => Math.abs(note - key - by - over) < 0.35)
          if (!isAt(0) && !isAt(12)) return []
          return [{ ...{ atSec, durSec: endSec - atSec, what }, note: key + by, key: key - place }]
        }),
      )

/** The notes of a part as its instrument sounds them: moved where it is tuned to other keys, and with every tone that it adds to one. */
export function soundingOf(
  notes: readonly GivenNote[],
  adds: readonly AddedTone[],
): readonly GivenNote[] {
  const moved = adds.find(({ what }) => what === 'moved')?.by ?? 0
  return [
    ...notes.map((each) => ({ ...each, note: each.note + moved })),
    ...adds
      .filter(({ what }) => what !== 'moved')
      .flatMap(({ by }) => notes.map((each) => ({ ...each, note: each.note + by, isAdded: true }))),
  ]
}
