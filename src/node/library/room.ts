// How much can go on at a time. Files are read side by side, and some are large:
// so whoever begins something waits until there is room for it, however many
// others have begun.

/** Room for so much at a time. It is given in the order it is asked for. */
export class Room {
  private taken = 0
  private readonly waiting: { readonly share: number; readonly go: () => void }[] = []

  constructor(private readonly most: number) {}

  /** Does something once there is room for it. What is larger than all of the room has it alone. */
  async for<T>(amount: number, work: () => Promise<T>): Promise<T> {
    const share = Math.min(amount, this.most)
    await new Promise<void>((go) => {
      this.waiting.push({ share, go })
      this.give()
    })
    try {
      return await work()
    } finally {
      this.taken -= share
      this.give()
    }
  }

  private give(): void {
    for (;;) {
      const next = this.waiting.at(0)
      if (!next || this.taken + next.share > this.most) return
      this.waiting.shift()
      this.taken += next.share
      next.go()
    }
  }
}
