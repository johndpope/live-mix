// All that a piece asks for, made into sound once each. What is held from
// before is taken as it is, and the workers make the rest side by side.

import { type JobRun, type Workers } from '../jobs'
import { inDepth } from './depth'
import { type Piece } from './format'
import { type OpenRenders } from './held'
import { prepare, type PreparedPiece } from './prepare'
import { type RenderedStretch } from './stretch-job'
import { type Asked } from './work'

/** What has to be made of what is asked, once each and the longest first, so that none is left alone at the end. */
export function missingOf(asked: readonly Asked[], open: OpenRenders): Asked[] {
  const missing = new Map(asked.map((one) => [one.key, one]))
  for (const key of [...missing.keys()]) if (open.take(key)) missing.delete(key)
  return [...missing.values()].sort((a, b) => b.frames - a.frames)
}

/** What was made of what is asked, which is there once `makeAll` is over. */
export function madeOf({ key }: Asked, open: OpenRenders): RenderedStretch {
  const render = open.take(key)
  if (!render) throw new Error('live-mix: a sound was lost while its piece was made')
  return render
}

/**
 * What a piece comes to, once the instruments of those who perform in it have
 * been heard: how hard each of them has to be struck follows from that.
 */
export const prepareToPlay = (
  piece: Piece,
  sampleRate: number,
  { open, workers, run }: { open: OpenRenders; workers: Workers; run: JobRun },
): Promise<PreparedPiece> =>
  inDepth(prepare(piece, sampleRate), async (asked) => {
    await makeAll(missingOf(asked, open), open, workers, run, () => undefined)
    return asked.map((one) => madeOf(one, open))
  })

/**
 * Makes it, and hands each to `open` as soon as it is there, so that one that
 * is ended before the last of them has lost none. `told` is told which it was.
 */
export async function makeAll(
  missing: readonly Asked[],
  open: OpenRenders,
  workers: Workers,
  { signal, sliceMs }: JobRun,
  told: (made: Asked) => void,
): Promise<void> {
  const waiting = [...missing]
  const failed = new AbortController()
  const ended = signal ? AbortSignal.any([signal, failed.signal]) : failed.signal
  const work = async (): Promise<void> => {
    for (let one = waiting.shift(); one; one = waiting.shift()) {
      ended.throwIfAborted()
      open.keep(one.key, await workers.run('stretch', await one.job(), { sliceMs, signal: ended }))
      told(one)
    }
  }
  try {
    await Promise.all(Array.from({ length: workers.width }, work))
  } catch (error) {
    // What the others do is for nothing now.
    failed.abort(error)
    throw error
  }
}
