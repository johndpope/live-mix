// Where nobody wrote the notes of a part, they are looked for. A pitch is as
// strong as what stands at its partials is together. The strongest of a look is
// taken, its partials are taken away, and the next is asked of what is left.

import { hzOf, noteAt, PARTIAL } from './tones-figures'
import { earAt, type Tops } from './tones-looks'

/** The pitches that are asked: from this note to that one, so many steps to a half step. */
const LOWEST = 22
const HIGHEST = 113
const STEPS = 5
const ROW = Math.trunc((HIGHEST - LOWEST) * STEPS) + 1
/** Those that can be a tone. What lies over them is a partial. */
const TONES = { from: (24 - LOWEST) * STEPS, to: (100 - LOWEST) * STEPS } as const
/** How many partials a pitch is asked for, and how many of them say how high it is exactly. */
const PARTIALS = 20
const EXACT = 6
const UP = Array.from({ length: PARTIALS }, (_, h) => Math.round(PARTIAL[h] * STEPS))
/** A partial counts for a pitch where it is no more than so many steps beside its place. */
const WIDE = 2
/** The most tones there are in one look, how strong each is at least beside the first, and what of its power is enough to be asked. */
const MOST = 6
const LEAST = 0.15
const THERE = 0.1

const TO_EAR = Float64Array.from({ length: ROW }, (_, k) => earAt(hzOf(LOWEST + k / STEPS)))
/** What each partial of each pitch counts for: the lower ones and those of low pitches for more. */
const WEIGHT = Array.from({ length: PARTIALS }, (_, h) =>
  Float64Array.from({ length: ROW }, (_, k) => {
    const hz = hzOf(LOWEST + k / STEPS)
    return (hz + 52) / ((h + 1) * hz + 320)
  }),
)

/** Two readings of a tone in two frames lie no further apart than this, in half steps, and it is not read in no more than two between. */
const SAME = 0.6
const HOLE = 3
/** In how many frames a tone is read at least. */
const SHORTEST = 4
/** What a tone is held to moves with it by this much of the way. */
const MOVES = 0.3

/** A tone that may sound: the frames it was read in, with its note, its power to the ear and its strength beside the strongest of each. */
export interface Candidate {
  readonly frames: Int32Array
  readonly note: Float32Array
  readonly power: Float32Array
  readonly beside: Float32Array
}

interface Open {
  readonly frames: number[]
  readonly note: number[]
  readonly power: number[]
  readonly beside: number[]
  last: number
}

interface Pitch {
  readonly note: number
  readonly power: number
  readonly beside: number
}

/** The rows that one look after another is summed up in. */
class Sums {
  private readonly power = new Float64Array(ROW)
  private readonly notes = new Float64Array(ROW)
  /** The fourth root of the power beside the strongest, so that one loud partial makes no tone by itself. */
  private readonly root = new Float64Array(ROW)
  private readonly broad = new Float64Array(ROW)

  /** The pitches of one look, the strongest first. */
  pitchesOf(tops: Tops, frame: number): Pitch[] {
    if (!this.laid(tops, frame)) return []
    const out: Pitch[] = []
    let first = 0
    for (let round = 0; round < MOST; round += 1) {
      const { at, sum } = this.strongest()
      if (round === 0) first = Math.max(sum, 1e-9)
      if (!(sum > LEAST * first)) break
      out.push({ ...this.taken(at), beside: sum / first })
    }
    return out
  }

  /** Lays out the tops of a look. False where there are none. */
  private laid({ start, hz, power: strong }: Tops, frame: number): boolean {
    const { power, notes, root } = this
    power.fill(0)
    let most = 0
    for (let i = start[frame]; i < start[frame + 1]; i += 1) {
      const note = noteAt(hz[i])
      const k = Math.round((note - LOWEST) * STEPS)
      if (k < 0 || k >= ROW) continue
      if (strong[i] >= power[k]) {
        power[k] = strong[i]
        notes[k] = note
      }
      if (strong[i] > most) most = strong[i]
    }
    if (most <= 0) return false
    for (let k = 0; k < ROW; k += 1) {
      root[k] = power[k] > 0 ? (power[k] / Math.max(most, 1e-12)) ** 0.25 : 0
    }
    return true
  }

  private strongest(): { at: number; sum: number } {
    const { root, broad } = this
    for (let k = 0; k < ROW; k += 1) {
      let most = 0
      for (let x = Math.max(0, k - WIDE); x <= k + WIDE && x < ROW; x += 1) {
        if (root[x] > most) most = root[x]
      }
      broad[k] = most
    }
    const best = { at: 0, sum: 0 }
    for (let k = TONES.from; k < TONES.to; k += 1) {
      if (!(broad[k] > THERE)) continue
      let sum = 0
      for (let h = 0; h < PARTIALS && k + UP[h] < ROW; h += 1)
        sum += WEIGHT[h][k] * broad[k + UP[h]]
      if (sum > best.sum) Object.assign(best, { at: k, sum })
    }
    return best
  }

  /** Takes a pitch out of the look, and says how high it is and how loud. */
  private taken(at: number): { note: number; power: number } {
    const { power, notes, root } = this
    let sum = 0
    let all = 0
    let loud = 0
    for (let h = 0; h < PARTIALS; h += 1) {
      const from = Math.max(0, at + UP[h] - WIDE)
      const to = Math.min(ROW - 1, at + UP[h] + WIDE)
      if (h < EXACT) {
        let place = -1
        for (let k = from; k <= to; k += 1) {
          if (root[k] > (place < 0 ? 0 : root[place])) place = k
        }
        if (place >= 0) {
          const weight = root[place] ** 2 / Math.sqrt(h + 1)
          sum += weight * (notes[place] - PARTIAL[h])
          all += weight
        }
      }
      for (let k = from; k <= to; k += 1) {
        if (root[k] > 0) loud += power[k] * TO_EAR[k]
        root[k] = 0
      }
    }
    return { note: all > 0 ? sum / all : LOWEST + at / STEPS, power: loud }
  }
}

/** The tones that may sound in a part: pitches that follow each other from look to look. */
export function candidatesOf(tops: Tops): Candidate[] {
  const sums = new Sums()
  let open: Open[] = []
  const done: Open[] = []
  for (let frame = 0; frame < tops.frames; frame += 1) {
    const now = sums.pitchesOf(tops, frame).sort((a, b) => a.note - b.note)
    if (now.length === 0) continue
    const over = (one: Open): boolean => frame - one.frames[one.frames.length - 1] > HOLE
    const near = open.flatMap((one, line) =>
      over(one)
        ? []
        : now.flatMap(({ note }, pitch) => {
            const far = Math.abs(note - one.last)
            return far < SAME ? [{ far, line, pitch }] : []
          }),
    )
    near.sort((a, b) => a.far - b.far || a.line - b.line || a.pitch - b.pitch)
    const taken = new Set<number>()
    const used = new Set<number>()
    for (const { line, pitch } of near) {
      if (taken.has(line) || used.has(pitch)) continue
      taken.add(line)
      used.add(pitch)
      const one = open[line]
      const { note, power, beside } = now[pitch]
      one.frames.push(frame)
      one.note.push(note)
      one.power.push(power)
      one.beside.push(beside)
      one.last = (1 - MOVES) * one.last + MOVES * note
    }
    now.forEach(({ note, power, beside }, pitch) => {
      if (used.has(pitch)) return
      open.push({ frames: [frame], note: [note], power: [power], beside: [beside], last: note })
    })
    const goes: Open[] = []
    for (const one of open) (over(one) ? done : goes).push(one)
    open = goes
  }
  return [...done, ...open]
    .filter(({ frames }) => frames.length >= SHORTEST)
    .map(({ frames, note, power, beside }) => ({
      frames: Int32Array.from(frames),
      note: Float32Array.from(note),
      power: Float32Array.from(power, (value) => value + 1e-15),
      beside: Float32Array.from(beside),
    }))
}
