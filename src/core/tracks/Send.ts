// Sends from a source node to a return (or bus). Phase 0 sends are pre-fader
// and, without a level, a direct connection — exactly Breathwork Live's
// `node.connect(hall.convolver)`, where the return's own wet gain sets the
// level. A `level` inserts a gain node so the send can be mixed. A send that
// would come back before the sound it belongs to has a delay of its own, when
// the engine lines up what is sent (`Engine.alignLatency`).

import { type Bus } from '../buses/Bus'
import { AlignmentDelay } from '../devices/pdc'
import { type ReturnTrack } from './ReturnTrack'

export type SendTarget = ReturnTrack | Bus

export interface SendOptions {
  /** Send level. Omit for a direct connection (the return sets the level). */
  level?: number
}

export interface Send {
  readonly target: SendTarget
  readonly level: number | null
  /** The gain node carrying the level, when one exists. */
  readonly gainNode: GainNode | null
}

/** A send with the delay in it, once the engine has held it back. */
interface HeldSend extends Send {
  stage?: AlignmentDelay
}

/** A source's sends, re-wired whenever the source node changes. */
export class SendList {
  private readonly ctx: BaseAudioContext
  private readonly getSource: () => AudioNode | null
  private readonly items: HeldSend[] = []

  constructor(ctx: BaseAudioContext, getSource: () => AudioNode | null) {
    this.ctx = ctx
    this.getSource = getSource
  }

  all(): readonly Send[] {
    return this.items
  }

  add(target: SendTarget, options: SendOptions = {}): Send {
    const existing = this.items.find((send) => send.target === target)
    if (existing) return existing
    const gainNode = options.level === undefined ? null : this.ctx.createGain()
    if (gainNode) {
      gainNode.gain.value = options.level ?? 1
      gainNode.connect(target.input)
    }
    const send: Send = { target, level: options.level ?? null, gainNode }
    this.items.push(send)
    const source = this.getSource()
    if (source) this.connectOne(source, send)
    return send
  }

  remove(target: SendTarget): void {
    const index = this.items.findIndex((send) => send.target === target)
    if (index === -1) return
    const [send] = this.items.splice(index, 1)
    const source = this.getSource()
    if (source) {
      try {
        source.disconnect(entryOf(send))
      } catch {
        // Already disconnected (e.g. the source was swapped); ignore.
      }
    }
    send.gainNode?.disconnect()
    send.stage?.dispose()
  }

  /**
   * Holds what goes to `target` back by `samples`, behind the send's level.
   * The engine says how long, so that what is sent comes back in time with the
   * rest (`Engine.alignLatency` with `sends`); not for callers.
   */
  holdBack(target: SendTarget, samples: number): void {
    const send = this.items.find((item) => item.target === target)
    if (!send || (!send.stage && samples === 0)) return
    if (!send.stage) {
      const last = send.gainNode ?? this.getSource()
      try {
        last?.disconnect(target.input)
      } catch {
        // A strip that also feeds the target has let go of it for a stage of its own.
      }
      send.stage = new AlignmentDelay(this.ctx)
      last?.connect(send.stage.input)
      send.stage.output.connect(target.input)
    }
    send.stage.setDelaySamples(samples)
  }

  /** What the send to `target` is held back by; 0 for one that is not, or that is not there. */
  heldBackSamples(target: SendTarget): number {
    return this.items.find((item) => item.target === target)?.stage?.delaySamples ?? 0
  }

  /** Connect every send from `source` (called after a new source is attached). */
  connectAll(source: AudioNode): void {
    for (const send of this.items) this.connectOne(source, send)
  }

  private connectOne(source: AudioNode, send: HeldSend): void {
    source.connect(entryOf(send))
  }

  dispose(): void {
    for (const send of this.items) {
      send.gainNode?.disconnect()
      send.stage?.dispose()
    }
    this.items.length = 0
  }
}

/** Where a source goes into a send: its level, else its delay, else straight into the target. */
function entryOf(send: HeldSend): AudioNode {
  return send.gainNode ?? send.stage?.input ?? send.target.input
}
