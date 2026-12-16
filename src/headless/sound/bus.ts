// A left and a right that sounds are added to. One for a sound that ends
// grows with what is laid into it, since nobody knows how long a bell rings
// before it is struck. One for a loop has its length, and what passes the end
// comes round.

import { type Sides } from './shape'

export class Bus {
  private left: Float32Array
  private right: Float32Array
  private used = 0

  constructor(
    /** Frames at most, or exactly where it goes round. */
    private readonly most: number,
    private readonly round: boolean,
  ) {
    this.left = new Float32Array(round ? most : 0)
    this.right = new Float32Array(round ? most : 0)
    if (round) this.used = most
  }

  /** Adds a sound from a frame on, each side with its own gain. */
  add([left, right]: Sides, at: number, gainLeft = 1, gainRight = gainLeft): void {
    const frames = this.round ? left.length : Math.min(left.length, this.most - at)
    if (frames <= 0) return
    if (!this.round) this.reach(at + frames)
    const [toLeft, toRight] = [this.left, this.right]
    let place = this.round ? ((at % this.most) + this.most) % this.most : at
    for (let i = 0; i < frames; i += 1) {
      toLeft[place] += gainLeft * left[i]
      toRight[place] += gainRight * right[i]
      place += 1
      if (place === this.most) place = 0
    }
  }

  /** What was laid so far. */
  get sides(): Sides {
    return [this.left.subarray(0, this.used), this.right.subarray(0, this.used)]
  }

  private reach(frames: number): void {
    if (frames > this.left.length) {
      const length = Math.min(this.most, Math.max(frames, 2 * this.left.length))
      const [left, right] = [new Float32Array(length), new Float32Array(length)]
      left.set(this.left)
      right.set(this.right)
      this.left = left
      this.right = right
    }
    this.used = Math.max(this.used, frames)
  }
}
