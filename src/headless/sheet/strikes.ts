// What the keys of an instrument sound. Each key that a part plays is struck
// once, alone, by the same path as the render takes: with the settings, the
// recordings and the effects it has in the piece. What is heard then is what
// is heard there, whatever the instrument was made of.

import { type PlanarAudio } from '../../core/render/encode'
import { type JobRun } from '../jobs'
import { type PlayedPart } from '../piece/perform'
import { renderStretch, type StretchJob } from '../piece/stretch-job'
import { workOf } from '../piece/work'
import { type Ask, type ListenOptions } from './listen'
import { strokesIn } from './strokes'
import { tonesOf } from './tones'
import { type KeyStruck } from './types'
import { heardAs, TOGETHER_SEC } from './written'

/** How long a key is held, in seconds: as long as it is listened to. */
const HELD_SEC = 1.05
/** How hard it is struck: as a note that says nothing of it. */
const STRUCK = 0.72
const RATE = 48_000
/** The most keys of a part that are struck. A key between two of them sounds as the nearest does. */
const MOST_KEYS = 12
/** Notes that begin within so many seconds of each other belong to one stroke of the key. */
const ONE_STROKE_SEC = 0.2

/** A key that is struck, and the job that makes its sound. */
export interface StrikeJob extends StretchJob {
  readonly key: number
}

/** Strikes a key and tells what it sounds. */
export async function strikeKey({ key, ...job }: StrikeJob, run: JobRun): Promise<KeyStruck> {
  const { audio } = await renderStretch({ ...job, onlySound: true }, run)
  return struckBy(audio, key)
}

/** What a sound is that one key makes. It begins with the stroke, and what comes after the first second of it is only counted. */
export const struckBy = (audio: PlanarAudio, key: number): KeyStruck => ({
  ...{ key, tones: tonesOf(audio, key), strokes: strokesIn(audio) },
})

/** Whether a key sounds several notes at once, and no phrase: there are no more strokes in it than those that the notes begin with. */
export function isAtOnce({ tones, strokes }: KeyStruck): boolean {
  const begins = 1 + tones.filter(({ late }) => late > TOGETHER_SEC).length
  const isOneStroke = tones.every(({ late }) => late < ONE_STROKE_SEC)
  return heardAs(tones).length > 1 && isOneStroke && strokes <= begins
}

/** The keys a part plays, each with what finds out what it sounds. None for a kit, and none for a recording. */
export function strikesOf(
  { part, notes, held }: PlayedPart,
  { workers, signal, seed }: ListenOptions & { readonly seed: number },
): { readonly key: number; readonly ask: Ask<KeyStruck> }[] {
  if (part.sound.plays.kind !== 'instrument' || part.sound.drums) return []
  const keys = new Set([...notes, ...held].map(({ note }) => note))
  return someOf([...keys].sort((a, b) => a - b)).map((key) => {
    const [work] = workOf({ part, notes: [struck(key)], held: [] }, [], { sampleRate: RATE, seed })
    const find = async (): Promise<KeyStruck> =>
      workers.run('strike', { ...(await work.job()), tail: 0, key }, { signal })
    return { key, ask: { key: work.key, find } }
  })
}

const struck = (note: number): PlayedPart['notes'][number] => ({
  ...{ atSec: 0, durSec: HELD_SEC, note, gain: STRUCK },
  ...{ beat: 0, written: true },
})

/** All of a few keys, and of many as many as are struck, evenly from the lowest to the highest. */
function someOf(keys: readonly number[]): number[] {
  if (keys.length <= MOST_KEYS) return [...keys]
  const each = (keys.length - 1) / (MOST_KEYS - 1)
  return Array.from({ length: MOST_KEYS }, (_, i) => keys[Math.round(i * each)])
}
