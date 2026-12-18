// A groove two bars at a time, and how strong the middle of the finished sound is
// in each sixteenth of them. Two bars are a round: a figure of chords that comes
// back does so within them. A piece has rounds where its drums go round and its
// chords have a figure over them. In any other the middle is not even measured.
//
// A ride that rings on from one stroke to the next lies there too. That is a
// crowd of tones and no note, so it holds no chord, however strong it is. As long
// as a cymbal rings, the middle is what all the others come to there. A kit is
// rendered as one sound, so of one that has a ride only the blows of its other
// drums count then.

import { BANDS } from '../piece/bands'
import { type PlayedNote, type PlayedPart } from '../piece/perform'
import { type RenderedPiece } from '../piece/render'
import { HOP_SEC } from '../piece/series'
import { type Timeline } from '../piece/timeline'
import { cymbalsIn, playsCymbal } from '../sheet/cymbals'
import { generalKey } from '../sheet/drum-map'
import { figureOf, goesRound, strokesIn, struckIn } from './figure'
import { chordsIn } from './groove'
import { type HeardPiece, meanOf } from './heard'
import { machineIn } from './machine'
import { type Bar, barsOf, type Spot } from './moments'
import { addStrength, MIDDLE, powerIn, sharesIn, STEP_SEC } from './strength'

/** So many bars are a round. */
export const ROUND = 2
/** The steps a beat is looked at in, in any metre. */
export const IN_BEAT = 4
const IN_MIDDLE = sharesIn(MIDDLE)
/** The hats of a kit by their keys in the General MIDI map. They are cymbals as well, and hardly reach down into the middle. */
const HATS: readonly number[] = [42, 44, 46]
/** A ride or a crash of a kit is heard for so many seconds at the most: the crash of `club-kit` is 54 dB down after two. */
const RINGS_SEC = 4
/** What any other drum of it does there is over so many seconds after it is struck: a sixteenth at 125 BPM. */
const BLOW_SEC = 0.12

/** Something that sounds from one moment on, for so long. */
type Ringing = Pick<PlayedNote, 'atSec' | 'durSec'>

/** Two bars in a row over drums that go round. */
export interface Round extends Spot, Pick<Bar, 'place'> {
  /** The numbers of those bars. */
  readonly bars: readonly number[]
  /** How strong the middle is in each of their sixteenths, in dB. */
  readonly levels: readonly number[]
  /** When each of those begins, and when the last one ends, in seconds. */
  readonly at: readonly number[]
  /** How often the chords are struck in them. */
  readonly strokes: number
}

const KEPT = new WeakMap<HeardPiece, Round[][]>()

/** The rounds of each stretch of a piece in which its drums go round, one after the other. They are asked for twice, and found once. */
export function roundsIn(heard: HeardPiece): Round[][] {
  const rounds = KEPT.get(heard) ?? foundIn(heard)
  KEPT.set(heard, rounds)
  return rounds
}

/** Whether a piece has any: a figure of its chords, or of one part that plays them, goes round with its drums. */
export function hasRounds({ parts, prepared: { timeline } }: RenderedPiece): boolean {
  const chords = chordsIn(parts, timeline)
  const machine = machineIn(parts, timeline)
  return [chords, ...chords.map((part) => [part])].some((some: readonly PlayedPart[]) => {
    const figure = figureOf(some, timeline, machine)
    return figure !== undefined && goesRound(figure)
  })
}

function foundIn(heard: HeardPiece): Round[][] {
  const middle = middleOf(heard)
  if (!middle) return []
  const { parts, prepared } = heard.rendered
  const { timeline } = prepared
  const machine = machineIn(parts, timeline)
  const struck = new Map(
    struckIn(chordsIn(parts, timeline), timeline).map(
      ({ bar, steps }) => [bar, strokesIn(steps)] as const,
    ),
  )
  // All bars of a run are in one metre, so that its rounds can be laid over each other.
  const runs: Bar[][] = []
  for (const bar of barsOf(timeline).filter(({ number }) => machine.has(number))) {
    const run = runs.at(-1)
    const last = run?.at(-1)
    const isNext = last?.number === bar.number - 1 && metreOf(last) === metreOf(bar)
    if (run && isNext) run.push(bar)
    else runs.push([bar])
  }
  return runs.map((run) =>
    Array.from({ length: Math.floor(run.length / ROUND) }, (_, n) => {
      const bars = run.slice(n * ROUND, (n + 1) * ROUND)
      const numbers = bars.map(({ number }) => number)
      const strokes = numbers.reduce((sum, number) => sum + (struck.get(number) ?? 0), 0)
      return { ...heardIn(bars, middle, timeline), bars: numbers, strokes }
    }),
  )
}

/** When a cymbal rings in a part: with each note of one that is a cymbal, and with the rides and crashes of a kit. `blows` are all of its other notes. */
export function cymbalsOf({ part, notes, held }: PlayedPart): {
  readonly ringing: readonly Ringing[]
  readonly blows: readonly PlayedNote[]
} {
  if (playsCymbal(part)) return { ringing: [...notes, ...held], blows: [] }
  const drums = Object.entries(part.sound.drums ?? {})
  const those = cymbalsIn(
    Object.fromEntries(drums.filter(([name]) => !HATS.includes(generalKey(name) ?? 0))),
  )
  const ringing = notes.flatMap(({ note, atSec, durSec }) =>
    those.has(note) ? [{ atSec, durSec: Math.min(durSec, RINGS_SEC) }] : [],
  )
  return { ringing, blows: notes.filter(({ note }) => !those.has(note)) }
}

/** How strong the middle of a piece is in each step of it, and as long as a cymbal rings what all the others come to there. */
function middleOf({ rendered, masking, measures }: HeardPiece): Float32Array | undefined {
  const { middle } = measures
  const parts = masking.parts.map((rows) => ({ rows, ...cymbalsOf(rows.part) }))
  if (!middle || parts.every(({ ringing }) => ringing.length === 0)) return middle
  const goesRound = rendered.prepared.lap !== undefined
  const others = new Float32Array(middle.length)
  const rings = new Uint8Array(middle.length)
  for (const { rows, ringing, blows } of parts) {
    const { made, power, wet } = rows
    const gains = made.map((its, row) => (its > 0 ? power[row] / its : 0))
    if (ringing.length > 0) {
      mark(rings, ringing, goesRound)
      if (blows.length === 0) continue
      // What the room of a kit gives back has the cymbal in it as well, and is left out.
      const [own, struck] = [new Float32Array(others.length), new Uint8Array(others.length)]
      addStrength(own, rows, MIDDLE, gains, rendered.prepared)
      mark(
        struck,
        blows.map(({ atSec }) => ({ atSec, durSec: BLOW_SEC })),
        goesRound,
      )
      own.forEach((its, step) => (others[step] += struck[step] ? its : 0))
      continue
    }
    addStrength(others, rows, MIDDLE, gains, rendered.prepared)
    // What a room gives back swells and falls too slowly to be looked at in shorter steps.
    const back = gains.map((_, row) =>
      Math.max(0, powerIn(wet.subarray(row * BANDS, (row + 1) * BANDS), IN_MIDDLE)),
    )
    for (let step = 0; step < others.length; step += 1) {
      others[step] += back[Math.min(back.length - 1, Math.floor((step * STEP_SEC) / HOP_SEC))]
    }
  }
  return middle.map((its, step) => (rings[step] ? others[step] : its))
}

/** Marks the steps of a piece in which something sounds. Of one that goes round, what lies past the end is at the start. */
function mark(steps: Uint8Array, those: readonly Ringing[], goesRound: boolean): void {
  for (const { atSec, durSec } of those) {
    const end = Math.max(0, Math.round((atSec + durSec) / STEP_SEC))
    steps.fill(1, Math.max(0, Math.round(atSec / STEP_SEC)), end)
    if (goesRound) steps.fill(1, 0, Math.max(0, end - steps.length))
  }
}

const metreOf = ({ place }: Bar): number => place.section.beatsPerBar

function heardIn(
  bars: readonly Bar[],
  middle: Float32Array,
  timeline: Timeline,
): Omit<Round, 'bars' | 'strokes'> {
  const { startSec, place } = bars[0]
  const { endSec } = bars[bars.length - 1]
  const begins = bars.flatMap(({ number, place: { section, beat, bar } }) =>
    Array.from({ length: section.beatsPerBar * IN_BEAT }, (_, step) =>
      timeline.secondsAt(beat + (number - bar) * section.beatsPerBar + step / IN_BEAT),
    ),
  )
  const at = [...begins, endSec]
  const rows = at.map((sec) => Math.min(middle.length, Math.max(0, Math.round(sec / STEP_SEC))))
  const levels = begins.map((_, step) => inDb(meanOf(middle, rows[step], rows[step + 1])))
  return { startSec, endSec, weight: 0, place, levels, at }
}

export const inDb = (power: number): number => 10 * Math.log10(power + 1e-13)
