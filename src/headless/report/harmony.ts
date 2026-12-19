/**
 * The tones of a finished piece held against each other: which of them rub
 * with nothing in the music that asks for it, which are out of tune, which are
 * outside chord and scale, and how often each of the twelve notes is heard.
 */

import { type JsonObject } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { type JobRun, type Workers } from '../jobs'
import { type RenderedPiece } from '../piece/render'
import { partsHeard, sidesOf } from './harmony-parts'
import { partsGivenBack, ringsInRooms } from './harmony-rooms'
import { faultsIn } from './harmony-rules'
import { Scene } from './harmony-scene'
import { harmonyTold, type HarmonyTold } from './harmony-told'
import { twelveOf } from './harmony-twelve'
import { TONES_RATE } from './tones-looks'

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
  const rings = ringsInRooms(scene, audio, {
    back: partsGivenBack(prepared),
    soundOf: soundsOf(rendered),
  })
  const all = [...faults, ...rings]
  return {
    ...harmonyTold({ scene, parts, piece, played, document, faults: all, ...tuning }),
    twelve: twelveOf(scene),
    read: new Set(scene.tones.map(({ part }) => part)),
  }
}

/** A part by its name as it is in the file, with nothing of the rooms it is sent to. It is made once, where it is asked for. */
function soundsOf(rendered: RenderedPiece): (name: string) => PlanarAudio {
  const made = new Map<string, PlanarAudio>()
  return (name) => {
    const had = made.get(name)
    if (had) return had
    const channels = rendered.parts
      .filter(({ part }) => part.name === name)
      .map((part) => sidesOf(rendered, part))
      .flatMap(({ sides, gain }) => sides.map((side) => side.map((x) => x * gain)))
    const sound = { channels, sampleRate: TONES_RATE }
    made.set(name, sound)
    return sound
  }
}
