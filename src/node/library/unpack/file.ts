// An archive on disk, and the pace it is unpacked at. A server answers other
// calls while it unpacks, so the thread is given back every few milliseconds,
// and that is also where the work notices that it was called off.

import { open, type FileHandle } from 'node:fs/promises'
import { setImmediate } from 'node:timers/promises'

import { type Pieces } from './bytes'
import { cutOff, damaged } from './error'

/** How much is read at a time. */
const PIECE = 2 ** 16
/** For how long the thread is held, in milliseconds. The piece it is at then is finished first. */
const HELD_MS = 8

/** What goes on beside the work. */
export interface Run {
  /** Ends the work, which then rejects with the signal's reason. */
  readonly signal?: AbortSignal
  /** Told how much of the archive was read, from 0 to 1. */
  readonly onProgress?: (done: number) => void
}

/** An archive that is open to be read. */
export class ArchiveFile {
  private passed = 0
  /** When the thread was given back last. */
  private since = performance.now()

  private constructor(
    private readonly file: FileHandle,
    readonly size: number,
    private readonly run: Run,
  ) {}

  static async open(path: string, run: Run): Promise<ArchiveFile> {
    const file = await open(path)
    return new ArchiveFile(file, (await file.stat()).size, run)
  }

  close(): Promise<void> {
    return this.file.close()
  }

  /** The `count` bytes from `at` on. An archive that ends before them is refused. */
  async read(at: number, count: number): Promise<Uint8Array> {
    // Both can be any number that eight bytes hold.
    if (!(at + count <= this.size)) throw cutOff()
    const bytes = new Uint8Array(count)
    for (let filled = 0; filled < count;) {
      const { bytesRead } = await this.file.read(bytes, filled, count - filled, at + filled)
      if (bytesRead === 0) throw cutOff()
      filled += bytesRead
    }
    return bytes
  }

  /**
   * What lies between two places. No part of an archive is in it twice, so one
   * that asks for more than all of it is refused: its parts lie over each
   * other, and unpacking them could go on and on.
   */
  async *pieces(from = 0, to = this.size): AsyncGenerator<Uint8Array> {
    for (let at = from; at < to;) {
      const piece = await this.read(at, Math.min(PIECE, to - at))
      at += piece.length
      this.passed += piece.length
      if (this.passed > this.size) throw damaged('its parts lie over each other')
      this.run.onProgress?.(this.passed / this.size)
      this.run.signal?.throwIfAborted()
      yield piece
    }
  }

  /** Lets whatever else waits for the thread go first, if it was held for long. */
  async pause(): Promise<void> {
    if (performance.now() - this.since > HELD_MS) {
      await setImmediate()
      this.since = performance.now()
    }
    this.run.signal?.throwIfAborted()
  }

  /** Hands on `pieces`, with a pause before each where one is due. */
  async *paced(pieces: Pieces): AsyncGenerator<Uint8Array> {
    for await (const piece of pieces) {
      await this.pause()
      yield piece
    }
  }
}
