// The renders of stretches that are held in memory, so that a change to a
// piece makes into sound only what it changed. They are held by what their
// sound depends on and not by where they are played, so two pieces can share
// one.

import { type RenderedStretch } from './stretch-job'

/** How much is held when nothing is said: about twenty minutes of one part. */
const USUAL_BYTES = 1e9

interface HeldRender {
  readonly made: RenderedStretch
  readonly bytes: number
  /** How many of the pieces at hand play it. */
  users: number
}

/** What one piece at hand takes and gives. Nothing it took or gave is dropped until it is closed. */
export interface OpenRenders {
  take(key: string): RenderedStretch | undefined
  keep(key: string, made: RenderedStretch): void
  close(): void
}

export class HeldRenders {
  /** In the order they were last used. */
  private readonly renders = new Map<string, HeldRender>()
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
        return render?.made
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
