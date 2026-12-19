// The renders of stretches that are held in memory, so that a change to a
// piece makes into sound only what it changed. They are held by what their
// sound depends on and not by where they are played, so two pieces can share
// one. What else is made of sound is held beside them, such as the sounds of a
// game, and all of it together has one limit.

import { unlessEnded } from '../ended'
import { type RenderedStretch } from './stretch-job'

/** How much is held when nothing is said: about 45 minutes of one part. */
const USUAL_BYTES = 1e9

interface HeldRender {
  readonly made: unknown
  readonly bytes: number
  /** How many of the pieces at hand play it. */
  users: number
}

/** What goes before the key of what is no stretch. The key of a stretch is an object, and begins with a brace. */
const OTHER = 'other '

/** What one piece at hand takes and gives. Nothing it took or gave is dropped until it is closed. */
export interface OpenRenders {
  take(key: string): RenderedStretch | undefined
  keep(key: string, made: RenderedStretch): void
  close(): void
}

export class HeldRenders {
  /** In the order they were last used. */
  private readonly renders = new Map<string, HeldRender>()
  /** What is being made just now of what is no stretch. */
  private readonly coming = new Map<string, Promise<unknown>>()
  private held = 0

  /** @param most The bytes it holds at most, but for what the pieces at hand play. */
  constructor(readonly most: number = USUAL_BYTES) {}

  /** The bytes it holds now. */
  get bytes(): number {
    return this.held
  }

  open(): OpenRenders {
    const used = new Set<HeldRender>()
    const use = (key: string, render: HeldRender): void => {
      this.renders.delete(key)
      this.renders.set(key, render)
      if (used.has(render)) return
      used.add(render)
      render.users += 1
    }
    return {
      take: (key) => {
        const render = this.renders.get(key)
        if (render) use(key, render)
        return render?.made as RenderedStretch | undefined
      },
      keep: (key, made) => {
        // Another piece may have made the same one meanwhile.
        const render = this.renders.get(key) ?? { made, bytes: bytesOf(key, made), users: 0 }
        if (!this.renders.has(key)) this.held += render.bytes
        use(key, render)
        this.drop()
      },
      close: () => {
        for (const render of used) render.users -= 1
        used.clear()
        this.drop()
      },
    }
  }

  /** Whether something other than a stretch is held under this key. */
  has(key: string): boolean {
    return this.renders.has(OTHER + key)
  }

  /**
   * What is held under this key, or what `make` makes of it now, which is held
   * from then on. Where several ask for it at once it is made for all of them.
   * Nothing is held of a making that failed or was ended, and whoever waited for
   * that one makes it then.
   */
  async once<T>(
    key: string,
    make: () => Promise<T>,
    bytesOf: (made: T) => number,
    signal?: AbortSignal,
  ): Promise<{ readonly made: T; readonly isNew: boolean }> {
    const its = OTHER + key
    for (;;) {
      const there = this.touch(its)
      if (there) return { made: there.made as T, isNew: false }
      const coming = this.coming.get(its) as Promise<T> | undefined
      if (!coming) break
      const came = await unlessEnded(
        coming.then(
          (made) => ({ made }),
          () => undefined,
        ),
        signal,
      )
      if (came) return { ...came, isNew: false }
    }
    const making = make()
    this.coming.set(its, making)
    try {
      const made = await making
      this.put(its, { made, bytes: bytesOf(made) + 2 * its.length, users: 0 })
      return { made, isNew: true }
    } finally {
      this.coming.delete(its)
    }
  }

  /** Has what is held under these keys count as used just now, so that all that was used before goes first. */
  use(keys: Iterable<string>): void {
    for (const key of keys) this.touch(OTHER + key)
  }

  private touch(key: string): HeldRender | undefined {
    const there = this.renders.get(key)
    if (!there) return undefined
    this.renders.delete(key)
    this.renders.set(key, there)
    return there
  }

  /** Holds something that nobody plays, unless it is larger than all that may be held. */
  private put(key: string, render: HeldRender): void {
    if (render.bytes > this.most) return
    this.renders.set(key, render)
    this.held += render.bytes
    this.drop()
  }

  /** Lets go of what was used longest ago, until no more is held than may be. */
  private drop(): void {
    for (const [key, { bytes, users }] of this.renders) {
      if (this.held <= this.most) return
      if (users > 0) continue
      this.renders.delete(key)
      this.held -= bytes
    }
  }
}

const bytesOf = (key: string, { audio, power, common, bands }: RenderedStretch): number =>
  [...audio.channels, power, common, bands].reduce(
    (sum, { byteLength }) => sum + byteLength,
    2 * key.length,
  )
