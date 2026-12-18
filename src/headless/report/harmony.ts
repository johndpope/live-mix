/**
 * The tones of a finished piece held against each other: which of them rub
 * with nothing in the music that asks for it, which are out of tune, which are
 * outside chord and scale, and how often each of the twelve notes is heard.
 */

import { type JsonObject } from '../../core/json'
import { type JobRun, type Workers } from '../jobs'
import { type RenderedPiece } from '../piece/render'
import { partsHeard } from './harmony-parts'
import { partsGivenBack, ringsInRooms } from './harmony-rooms'
import { faultsIn } from './harmony-rules'
import { Scene } from './harmony-scene'
import { harmonyTold, type HarmonyTold } from './harmony-told'
import { twelveOf } from './harmony-twelve'

export interface Harmony extends HarmonyTold {
  /** In how many hundredths of the time each of the twelve notes is heard, from C to B. */
  readonly twelve: readonly number[]
  /** The parts in which tones were heard, which are held against each other. */
  readonly read: ReadonlySet<string>
}

/** What is told of the tones of a piece. `document` is what it was made from: a change is one to that. */
export async function harmonyOf(
  rendered: RenderedPiece,
  document: JsonObject,
  workers: Workers,
  run: JobRun,
): Promise<Harmony> {
  const { audio, parts: played, prepared } = rendered
  const { piece, timeline } = prepared
  const parts = await partsHeard(rendered, workers, run)
  const scene = new Scene(parts, timeline)
  const { faults, ...tuning } = faultsIn(scene)
  const all = [...faults, ...ringsInRooms(scene, audio, partsGivenBack(prepared))]
  return {
    ...harmonyTold({ scene, parts, piece, played, document, faults: all, ...tuning }),
    twelve: twelveOf(scene),
    read: new Set(scene.tones.map(({ part }) => part)),
  }
}
