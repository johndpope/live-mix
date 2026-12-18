// What goes on from look to look: the tops of one part followed into lines,
// and the lines laid out so that what sounds at a height can be asked for. A
// line is a partial of something that sounds. Which tone it belongs to is
// asked later.

import { dbOf, maxOf, noteAt, powerOf } from './tones-figures'
import { cellOf, CELLS, FINE, Laid, LOWEST, STRIDES } from './tones-laid'
import { earNear, type Tops } from './tones-looks'

export { FINE }

/** A line: its note and its level in every frame from `from` on, as the ear weighs it. */
export interface Line {
  readonly from: number
  readonly note: Float32Array
  readonly level: Float32Array
}

/** A top is on a line where it is this near to it, in half steps, and in the lows in Hz as well. */
const NEAR = { steps: 0.45, hz: 1.3 } as const
/** How many frames of a line may be missing, and how many it has at least. */
const HOLE = 2
const SHORTEST = 3
/** Tops softer than the loudest of the part by this, than the loudest of their look, or than this at all are left out, in dB. */
export const SOFTEST = { part: 48, look: 42, level: -82 } as const
/** A step of level counts for as much as one of pitch when it is so many dB. */
const LOUDER = 30
/** A line that is this far from where it was, in half steps, has gone to another pitch. */
const LEAVES = 0.7
/** What it was before is taken from so many frames. */
const BEFORE = 8

/** Before the first top of a line there is none, and a line that found no top has none. */
const NONE = -1

/** Tops that follow each other from look to look, as lines. The pairs that go together best are joined first. */
export function follow({ frames, start, hz, power }: Tops): Line[] {
  const heard = heardOf(hz, power)
  const least = Math.max(maxOf(heard) * 10 ** (-SOFTEST.part / 10), 10 ** (SOFTEST.level / 10))
  const lines = new Followed(hz, heard, mostIn(start, frames))
  for (let frame = 0; frame < frames; frame += 1) {
    lines.goOn(frame, start[frame], start[frame + 1], least)
  }
  return lines.done()
}

/** How loud each top is to the ear, as a power. */
function heardOf(hz: Float64Array, power: Float64Array): Float64Array {
  const heard = new Float64Array(hz.length)
  for (let i = 0; i < heard.length; i += 1) heard[i] = power[i] * earNear(hz[i])
  return heard
}

/** How many tops there are in one look, at the most. */
function mostIn(start: Uint32Array, frames: number): number {
  let most = 0
  for (let frame = 0; frame < frames; frame += 1) {
    most = Math.max(most, start[frame + 1] - start[frame])
  }
  return most
}

/**
 * The lines of a part while its looks go by. A long part has a million tops,
 * so what is known of each stands in rows, and a line goes by the number of
 * its first top.
 */
class Followed {
  private readonly note: Float64Array
  private readonly level: Float64Array
  private readonly frame: Int32Array
  /** The top before each on its line, and the last one of the line that each begins. */
  private readonly before: Int32Array
  private readonly last: Int32Array
  /** The tops of this look: the first of them, and the one after the last. */
  private first = 0
  private count = 0
  /** How far each of them reaches, in half steps. */
  private readonly reach: Float64Array
  /** The lines that go on, from the lowest to the highest: which they are, where they lie, and the top that each goes on with. */
  private readonly open: Int32Array
  private readonly at: Float64Array
  private readonly next: Int32Array
  private opened = 0
  private readonly over: number[] = []
  /** Every line and every top that are near enough to each other, and how well they go together: the less the better. */
  private line = new Int32Array(1024)
  private top = new Int32Array(1024)
  private cost = new Float64Array(1024)
  /** The best pair of each line, and that of each top. */
  private readonly ofLine: Int32Array
  private readonly ofTop: Int32Array

  /** For the frequencies of all tops and how loud each is to the ear, with no more than `most` of them in one look. */
  constructor(
    private readonly hz: Float64Array,
    private readonly heard: Float64Array,
    most: number,
  ) {
    const [tops, lines] = [hz.length, (HOLE + 2) * most]
    this.note = new Float64Array(tops)
    this.level = new Float64Array(tops)
    this.frame = new Int32Array(tops)
    this.before = new Int32Array(tops)
    this.last = new Int32Array(tops)
    this.reach = new Float64Array(most)
    this.open = new Int32Array(lines)
    this.at = new Float64Array(lines)
    this.next = new Int32Array(lines)
    this.ofLine = new Int32Array(lines)
    this.ofTop = new Int32Array(most)
  }

  /**
   * Lets the lines go on with the tops of a look that are loud enough. Of the
   * pairs that are near enough the best are joined, and then the best of what
   * is left. A top that is joined to none begins a line of its own.
   */
  goOn(frame: number, from: number, to: number, least: number): void {
    this.take(frame, from, to, least)
    this.next.fill(NONE, 0, this.opened)
    for (let pairs = this.near(); pairs > 0;) pairs = this.join(pairs)
    this.close(frame)
    this.begin()
  }

  /** Takes the tops of a look, which are in order from the lowest to the highest. */
  private take(frame: number, from: number, to: number, least: number): void {
    const { hz, heard, note, level, reach } = this
    const over = Math.max(least, maxOf(heard, from, to) * 10 ** (-SOFTEST.look / 10))
    this.first = this.count
    for (let i = from; i < to; i += 1) {
      if (!(heard[i] > over)) continue
      const top = this.count
      note[top] = noteAt(hz[i])
      level[top] = dbOf(heard[i])
      reach[top - this.first] = NEAR.steps + 12 * Math.log2(1 + NEAR.hz / Math.max(hz[i], 20))
      this.frame[top] = frame
      this.before[top] = NONE
      this.last[top] = top
      this.count += 1
    }
  }

  /** Finds the pairs, and says how many there are. */
  private near(): number {
    const { note, level, last, reach, open, at, opened, first, count } = this
    this.ofLine.fill(NONE, 0, opened)
    this.ofTop.fill(NONE, 0, count - first)
    let pairs = 0
    let low = 0
    for (let top = first; top < count; top += 1) {
      const here = note[top]
      const loud = level[top]
      const far = reach[top - first]
      // The higher a top, the less far it reaches: what lies under one is under all that come after it.
      while (low < opened && at[low] < here - far) low += 1
      if (pairs + opened > this.cost.length) this.makeRoom(2 * (pairs + opened))
      for (let x = low; x < opened; x += 1) {
        const apart = Math.abs(at[x] - here)
        if (apart <= far) {
          this.cost[pairs] = apart / far + Math.abs(level[last[open[x]]] - loud) / LOUDER
          this.hold(pairs, x, top)
          pairs += 1
        } else if (at[x] > here) break
      }
    }
    return pairs
  }

  private makeRoom(pairs: number): void {
    const { line, top, cost } = this
    this.line = new Int32Array(pairs)
    this.top = new Int32Array(pairs)
    this.cost = new Float64Array(pairs)
    this.line.set(line)
    this.top.set(top)
    this.cost.set(cost)
  }

  /** Writes down whose a pair is, and whether it is the best so far of either. Of two that are as good the line that began first is the better, and then the lower top. */
  private hold(pair: number, x: number, top: number): void {
    const { line, cost, ofLine, ofTop, open } = this
    line[pair] = x
    this.top[pair] = top
    const one = ofLine[x]
    if (one === NONE || cost[pair] < cost[one]) ofLine[x] = pair
    const other = ofTop[top - this.first]
    const isBetter = other === NONE || cost[pair] < cost[other]
    if (isBetter || (cost[pair] === cost[other] && open[x] < open[line[other]])) {
      ofTop[top - this.first] = pair
    }
  }

  /**
   * Joins what goes together best: a pair that is the best of its line and of
   * its top comes before every other of the two, whatever the others do. It
   * says how many pairs are left in which both are free.
   */
  private join(pairs: number): number {
    const { line, top, cost, open, next, before, last, first, ofLine, ofTop } = this
    for (let t = first; t < this.count; t += 1) {
      const pair = ofTop[t - first]
      if (pair === NONE || ofLine[line[pair]] !== pair) continue
      next[line[pair]] = t
      before[t] = last[open[line[pair]]]
    }
    ofLine.fill(NONE, 0, this.opened)
    ofTop.fill(NONE, 0, this.count - first)
    let left = 0
    for (let pair = 0; pair < pairs; pair += 1) {
      if (next[line[pair]] !== NONE || before[top[pair]] !== NONE) continue
      cost[left] = cost[pair]
      this.hold(left, line[pair], top[pair])
      left += 1
    }
    return left
  }

  /** Puts the lines where their new tops are, in order, and leaves out those that have not been seen for too long. */
  private close(frame: number): void {
    const { note, open, at, next, last, over } = this
    const gone: number[] = []
    let kept = 0
    for (let x = 0; x < this.opened; x += 1) {
      const line = open[x]
      if (next[x] !== NONE) last[line] = next[x]
      else if (frame - this.frame[last[line]] > HOLE) {
        gone.push(line)
        continue
      }
      const here = note[last[line]]
      let to = kept
      for (; to > 0 && at[to - 1] > here; to -= 1) {
        at[to] = at[to - 1]
        open[to] = open[to - 1]
      }
      at[to] = here
      open[to] = line
      kept += 1
    }
    this.opened = kept
    for (const line of gone.sort((a, b) => a - b)) over.push(line)
  }

  /** Begins a line with every top that no line goes on with. */
  private begin(): void {
    const { note, before, open, at, first, count } = this
    let begun = 0
    for (let top = first; top < count; top += 1) if (before[top] === NONE) begun += 1
    let x = this.opened - 1
    this.opened += begun
    for (let top = count - 1, to = this.opened - 1; begun > 0; top -= 1) {
      if (before[top] !== NONE) continue
      for (; x >= 0 && at[x] > note[top]; x -= 1, to -= 1) {
        at[to] = at[x]
        open[to] = open[x]
      }
      at[to] = note[top]
      open[to] = top
      to -= 1
      begun -= 1
    }
  }

  /** All lines that have enough tops, in the order they ended and then in that they began. */
  done(): Line[] {
    const lines = [...this.over, ...this.open.slice(0, this.opened).sort()]
    return lines.flatMap((line) => this.lineOf(line) ?? [])
  }

  /** A line with nothing missing: where it was not seen it went straight on. */
  private lineOf(line: number): Line | undefined {
    const { note, level, frame, before } = this
    let tops = 0
    for (let top = this.last[line]; top !== NONE; top = before[top]) tops += 1
    if (tops < SHORTEST) return undefined
    const from = frame[line]
    const count = frame[this.last[line]] - from + 1
    const notes = new Float32Array(count)
    const levels = new Float32Array(count)
    for (let top = this.last[line], next = top; top !== NONE; next = top, top = before[top]) {
      const here = frame[top] - from
      const long = frame[next] - frame[top]
      notes[here] = note[top]
      levels[here] = level[top]
      for (let x = 1; x < long; x += 1) {
        const share = x / long
        notes[here + x] = note[top] + share * (note[next] - note[top])
        levels[here + x] = level[top] + share * (level[next] - level[top])
      }
    }
    return { from, note: notes, level: levels }
  }
}

/** Lines cut where they leave their pitch, to one side and for three frames: from there on it is another. */
export function parted(lines: readonly Line[]): Line[] {
  const out: Line[] = []
  for (const line of lines) cutUp(line, out)
  return out
}

/** Less than this no line leaves its pitch by, whatever the last digits of a mean. */
const STAYS = LEAVES - 1e-6

/** Puts the pieces of a line that are long enough on to others. */
function cutUp(line: Line, out: Line[]): void {
  const { note } = line
  let begins = 0
  // What a line was is no lower than the lowest and no higher than the highest since it began: at most places that is enough to know.
  let low = note[0]
  let high = low
  for (let i = 1; i + SHORTEST <= note.length; i += 1) {
    const here = note[i]
    if ((here - low > STAYS || high - here > STAYS) && leavesAt(line, i, begins)) {
      putPiece(line, begins, i, out)
      begins = i
      low = here
      high = here
    } else if (here < low) low = here
    else if (here > high) high = here
  }
  if (begins > 0) putPiece(line, begins, note.length, out)
  else if (note.length >= SHORTEST) out.push(line)
}

function putPiece({ from, note, level }: Line, begins: number, ends: number, out: Line[]): void {
  if (ends - begins < SHORTEST) return
  out.push({
    ...{ from: from + begins, note: note.subarray(begins, ends) },
    level: level.subarray(begins, ends),
  })
}

/** Whether a line that begins at one place goes to another pitch at a later one. */
function leavesAt({ note, level }: Line, at: number, begins: number): boolean {
  let sum = 0
  let all = 0
  for (let x = Math.max(begins, at - BEFORE); x < at; x += 1) {
    const weight = 10 ** (level[x] / 20)
    sum += weight * note[x]
    all += weight
  }
  const was = sum / all
  let over = 0
  let under = 0
  for (let x = at; x < at + SHORTEST; x += 1) {
    if (note[x] - was > LEAVES) over += 1
    else if (was - note[x] > LEAVES) under += 1
  }
  return over === SHORTEST || under === SHORTEST
}

/** The step that is nearest to a note. */
export const cellNear = (note: number, round: (value: number) => number): number =>
  round((note - LOWEST) * FINE)

/**
 * The lines laid out: in each frame, for every tenth of a half step in which
 * any line lies, the note and the level of the loudest of them. The places of a
 * frame stand in a row, from the lowest to the highest.
 */
export class Grid {
  private readonly start: Uint32Array
  /** How many places of a frame lie under every sixteenth step, frame by frame. */
  private readonly under: Uint16Array
  private readonly powers: Float64Array
  readonly cell: Int16Array
  readonly note: Float32Array
  readonly level: Float32Array
  /** Which tone has taken each place, or -1. */
  readonly owner: Int32Array

  constructor(
    lines: readonly Line[],
    readonly frames: number,
  ) {
    const laid = new Laid(lines, frames)
    this.start = laid.start
    this.cell = laid.cell.subarray(0, laid.count)
    this.note = laid.note.subarray(0, laid.count)
    this.level = laid.level.subarray(0, laid.count)
    this.owner = new Int32Array(laid.count).fill(-1)
    this.powers = new Float64Array(laid.count).fill(NaN)
    this.under = laid.under
  }

  /** The first place of a frame at a cell or over it. */
  from(frame: number, cell: number): number {
    const { start, under, cell: cells } = this
    if (cell >= CELLS) return start[frame + 1]
    let x = start[frame] + under[frame * STRIDES + (Math.max(0, cell) >> 4)]
    while (x < start[frame + 1] && cells[x] < cell) x += 1
    return x
  }

  /** The power of the line at a place, which is asked of many of them again and again. */
  powerAt(place: number): number {
    const known = this.powers[place]
    if (known === known) return known
    const power = powerOf(this.level[place])
    this.powers[place] = power
    return power
  }

  /** The power of all lines of a frame from one step up to another. */
  powerIn(frame: number, low: number, high: number): number {
    const { cell } = this
    const end = this.end(frame)
    let sum = 0
    for (let x = this.from(frame, low); x < end && cell[x] <= high; x += 1) sum += this.powerAt(x)
    return sum
  }

  /** One past the last place of a frame. */
  end(frame: number): number {
    return this.start[frame + 1]
  }

  /** The places in one frame that lie from one note up to another. */
  between(frame: number, under: number, over: number): number[] {
    const found: number[] = []
    const end = this.end(frame)
    for (let x = this.from(frame, cellOf(under)); x < end && this.note[x] <= over; x += 1) {
      if (this.note[x] >= under) found.push(x)
    }
    return found
  }

  /** The loudest line within `reach` half steps of a note in one frame, or -1. */
  nearest(frame: number, note: number, reach: number): number {
    const wide = Math.ceil(reach * FINE)
    const at = cellOf(note)
    const end = this.end(frame)
    let best = -1
    for (let x = this.from(frame, at - wide); x < end && this.cell[x] <= at + wide; x += 1) {
      if (Math.abs(this.note[x] - note) > reach) continue
      if (best < 0 || this.level[x] > this.level[best]) best = x
    }
    return best
  }
}
