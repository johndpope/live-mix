// What the tests of a piece share: a document read into a piece, and sounds
// that are nobody's.

import { seededRandom } from '../../core/clips/chance'
import { type JsonObject } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { issueLine } from '../issues'
import { checkPiece } from '../piece/check'
import { type PartSound, type Piece, type RecordedSound } from '../piece/format'
import { bankFinder, type SoundFinder } from '../piece/sounds'

/** A recording that a test plays, of `seconds` seconds. */
export const recording = (
  id: string,
  plays: Partial<Omit<RecordedSound, 'kind'>> & { seconds: number },
  sound: Partial<PartSound> = {},
): PartSound => ({
  id,
  name: id,
  role: 'effect',
  content: id,
  ...sound,
  plays: { kind: 'recording', note: null, takes: () => Promise.resolve([]), ...plays },
})

const RATE = 48_000

/** A sound in one channel: what `at` is at each second of it. */
export const take = (seconds: number, at: (sec: number) => number): PlanarAudio => ({
  channels: [Float32Array.from({ length: seconds * RATE }, (_, i) => at(i / RATE))],
  sampleRate: RATE,
})

/** A tone with no start and no end to it. */
export const tone = (hz: number, gain: number): ((sec: number) => number) => {
  return (sec) => gain * Math.sin(2 * Math.PI * hz * sec)
}

/** Even noise, the same each time. */
export const hiss = (gain: number): (() => number) => {
  const random = seededRandom(1, 'the hiss of a test')
  return () => gain * (2 * random() - 1)
}

/** A sound of half a millisecond, the loudest at `CLICK_AT` frames. */
export const click = (gain: number): ((sec: number) => number) => {
  return (sec) =>
    sec >= 0 && sec < 0.0005 ? gain * Math.sin((Math.PI * (sec * RATE + 0.5)) / 24) : 0
}
export const CLICK_AT = 11.5

/** Finds these sounds by their ids, and then those of the bank. */
export const finderOf = (...sounds: readonly PartSound[]): SoundFinder => ({
  find: (asked) => {
    const sound = sounds.find(({ id }) => id === asked)
    return sound ? Promise.resolve({ sound }) : bankFinder.find(asked)
  },
})

/** The piece of a document that has nothing wrong. */
export async function pieceOf(
  document: JsonObject,
  ...sounds: readonly PartSound[]
): Promise<Piece> {
  const { piece, issues } = await checkPiece(
    { title: 'A test', tempo: 120, ...document },
    { finder: finderOf(...sounds) },
  )
  if (!piece) throw new Error(issues.map(issueLine).join('\n'))
  return piece
}

/** Played to the letter: nothing strays from where it is written. */
export const STRICT: JsonObject = { loose: 0, touch: 0 }
