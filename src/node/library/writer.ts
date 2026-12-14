// Who writes what is kept of a library. One program at a time may, and in that
// one several things can want to at once: a scan that goes on for an hour, a
// folder that is forgotten meanwhile, a file that turned out to hold another
// sound. They share one lock. The first of them takes it and the last lets go.

import { hostname } from 'node:os'

import { cleaned } from '../../library/words'
import { Lock, type Holder } from './lock'
import { type Store } from './store'

/** The one place in a program through which its library is written. */
export class Writer {
  /** Ends when all that was begun in turn has ended. */
  private turn: Promise<unknown> = Promise.resolve()
  private users = 0
  private taking: Promise<void> | null = null
  private lock: Lock | null = null
  /** Ends when the lock that was held last has been let go of. */
  private free: Promise<void> = Promise.resolve()

  constructor(
    private readonly store: Store,
    /** Takes in what other programs have written. It is done in turn. */
    private readonly catchUp: () => Promise<void>,
  ) {}

  /** Whether this is the program that writes. Then no other does, and there is nothing to catch up with. */
  get isWriting(): boolean {
    return this.lock !== null
  }

  /** Does something after all that was begun before it, so that no two change what is kept at once. */
  inTurn<T>(work: () => Promise<T>): Promise<T> {
    const done = this.turn.then(work)
    this.turn = done.catch(() => undefined)
    return done
  }

  /** Does something while this is the program that writes. It is refused while another one does. */
  async asWriter<T>(work: () => Promise<T>): Promise<T> {
    this.users += 1
    try {
      this.taking ??= this.take()
      await this.taking
      return await work()
    } finally {
      this.users -= 1
      if (this.users === 0) {
        const { lock } = this
        this.taking = null
        this.lock = null
        // Where that fails it counts as left after a minute.
        this.free = lock ? lock.release().catch(() => undefined) : Promise.resolve()
        await this.free
      }
    }
  }

  /** Writes a file in turn. Only what `asWriter` has let in may. */
  write(file: () => Promise<void>): Promise<void> {
    return this.inTurn(async () => {
      if (!(await this.lock?.isHeld())) {
        throw new Error(
          'Another program has taken over the library, because this one was still for more than a minute. What it has read since it last wrote is not kept: look through the folder again.',
        )
      }
      await file()
    })
  }

  private async take(): Promise<void> {
    await this.free
    const lock = await this.store.take()
    if (!(lock instanceof Lock)) throw new Error(heldBy(lock))
    try {
      await this.inTurn(async () => {
        await this.catchUp()
        this.lock = lock
      })
    } catch (error) {
      await lock.release()
      throw error
    }
  }
}

function heldBy({ pid, host, since }: Holder): string {
  const where = host === hostname() ? '' : ` on "${cleaned(host, 60)}"`
  return `Another program is looking through folders for this library: process ${pid}${where}, since ${cleaned(since, 30)}. Ask again once it is done. Until then the library can be searched here as well.`
}
