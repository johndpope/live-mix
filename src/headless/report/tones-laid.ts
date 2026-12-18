// The lines of a part laid out frame by frame, so that what sounds at a height
// can be asked for. From one frame to the next hardly any of them change
// places, so they are kept in order and never sorted anew.

import { type Line } from './tones-lines'

/** The lowest note that is laid out, how finely, and how many steps there are. */
export const LOWEST = 20
export const FINE = 10
export const CELLS = 1080
/** The first place of a frame is known at every sixteenth step, and so many of those there are. */
export const STRIDES = Math.ceil(CELLS / 16)

/** The step of a note. */
export const cellOf = (note: number): number => Math.trunc((note - LOWEST) * FINE)

/** Lines as they are laid out, frame after frame. */
export class Laid {
  readonly start: Uint32Array
  readonly under: Uint16Array
  readonly cell: Int16Array
  readonly note: Float32Array
  readonly level: Float32Array
  /** How many places there are so far. */
  count = 0
  /** The lines of a frame by their numbers, from the lowest to the highest, and the step of each. */
  private readonly sounding: number[] = []
  private readonly at: number[] = []

  constructor(
    private readonly lines: readonly Line[],
    frames: number,
  ) {
    const all = lines.reduce((sum, { note }) => sum + note.length, 0)
    this.start = new Uint32Array(frames + 2)
    this.under = new Uint16Array((frames + 1) * STRIDES)
    this.cell = new Int16Array(all)
    this.note = new Float32Array(all)
    this.level = new Float32Array(all)
    const order = [...lines.keys()].sort((a, b) => lines[a].from - lines[b].from)
    let next = 0
    for (let frame = 0; frame <= frames; frame += 1) {
      this.start[frame] = this.count
      for (; next < order.length && lines[order[next]].from <= frame; next += 1) {
        this.sounding.push(order[next])
      }
      this.sort(frame)
      this.lay(frame)
    }
    this.start[frames + 1] = this.count
  }

  /** Puts the lines of a frame in order, without those that are over. Hardly any change places from one frame to the next. */
  private sort(frame: number): void {
    const { lines, sounding, at } = this
    let kept = 0
    for (const line of sounding) {
      const { from, note } = lines[line]
      if (frame >= from + note.length) continue
      const cell = Math.max(0, Math.min(CELLS - 1, cellOf(note[frame - from])))
      let to = kept
      for (; to > 0 && at[to - 1] > cell; to -= 1) {
        at[to] = at[to - 1]
        sounding[to] = sounding[to - 1]
      }
      at[to] = cell
      sounding[to] = line
      kept += 1
    }
    sounding.length = kept
  }

  /** Lays them out: of those at one step the loudest, and of two that are as loud the later one. */
  private lay(frame: number): void {
    const { lines, sounding, at, cell, note, level, under } = this
    const begins = this.count
    let stride = frame * STRIDES
    let last = -1
    for (let i = 0; i < sounding.length; i += 1) {
      const line = sounding[i]
      const { from, note: notes, level: levels } = lines[line]
      const loud = levels[frame - from]
      const isNew = i === 0 || at[i] !== at[i - 1]
      if (isNew) {
        for (; stride <= frame * STRIDES + (at[i] >> 4); stride += 1) {
          under[stride] = this.count - begins
        }
        this.count += 1
      } else if (loud < level[this.count - 1] || (loud === level[this.count - 1] && line < last)) {
        continue
      }
      last = line
      cell[this.count - 1] = at[i]
      note[this.count - 1] = notes[frame - from]
      level[this.count - 1] = loud
    }
    under.fill(this.count - begins, stride, (frame + 1) * STRIDES)
  }
}
