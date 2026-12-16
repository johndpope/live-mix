// What the tests of a piece share: a document read into a piece, and sounds
// that are nobody's.

import { seededRandom } from '../../core/clips/chance'
import { type JsonObject } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { issueLine } from '../issues'
import { DYNAMICS } from '../music'
import { checkPiece } from '../piece/check'
import { type PartSound, type Piece, type RecordedSound } from '../piece/format'
import { perform, type PlayedPart } from '../piece/perform'
import { bankFinder, type SoundFinder } from '../piece/sounds'
import { Timeline } from '../piece/timeline'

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
export const STRICT: JsonObject = { loose: 0, touch: 0, shape: 0 }

/** What the parts of a document play, by their names: to the letter where it does not say how. */
export async function played(
  document: JsonObject,
  ...sounds: readonly PartSound[]
): Promise<Record<string, PlayedPart>> {
  const piece = await pieceOf({ feel: STRICT, ...document }, ...sounds)
  const parts = perform(piece, new Timeline(piece.form, piece.loop))
  return Object.fromEntries(parts.map((each) => [each.part.name, each]))
}

/**
 * An instrument of the engine's that nobody sells, `my-bow`: it grows from how
 * hard each note is struck, or by all of it, or not at all.
 */
export const bowed = (swells?: 'struck' | 'whole'): PartSound => ({
  ...{ id: 'my-bow', name: 'My bow', role: 'lead' },
  plays: {
    ...{ kind: 'instrument', swells },
    patch: {
      ...{ id: 'my-bow', name: 'My bow', category: 'string', description: '' },
      ...{ instrument: { deviceId: 'organ' }, effects: [] },
    },
  },
})

/**
 * A piece of one part, `a` on `my-bow`, that nobody would write: all that can
 * be said of a line, drawn by `seed`. What holds in any piece holds in these.
 */
export function anyPiece(seed: number): JsonObject {
  const random = seededRandom(seed, 'a piece that nobody wrote')
  const from = (least: number, most: number): number => least + random() * (most - least)
  const whole = (least: number, most: number): number => Math.round(from(least, most))
  const one = <T>(of: readonly T[]): T => of[Math.floor(random() * of.length)]
  const mark = (): string => one(Object.keys(DYNAMICS))
  const section = (): JsonObject => {
    const [meter, beatsPerBar] = one([['4/4', 4] as const, ['3/4', 3], ['7/8', 3.5], ['2/8', 1]])
    const bars = whole(1, 4)
    const beats = bars * beatsPerBar
    const pickup = one([0, 0.25, 0.75])
    // A tune with grace notes, or chords, lines that cross and notes that go on for longer than all of it.
    const line = (): JsonObject => {
      const isTune = random() < 0.5
      let next = -pickup
      const notes = Array.from({ length: whole(1, 20) }, () => {
        const lasts = one([1 / 8, 1 / 6, 0.5, 1, 1, 2, isTune ? 1 : 1.5 * beats])
        const at = isTune ? next : Math.floor(from(0, beats) * 24) / 24
        next += lasts
        return [at, lasts, whole(36, 84), whole(1, 127)]
      })
      return {
        notes: notes.filter(([at]) => at < beats - 0.01),
        hold: one([0.2, 1, 1.04, 1.04, 1.5]),
      }
    }
    const turn = Math.round(from(0, beats))
    return {
      ...{ bars, meter, pickup, chords: 'Dm9' },
      tempo: one([whole(40, 200), [whole(40, 200), whole(40, 200)]]),
      play: {
        a: one([line(), [line(), line()], [line(), { hold: 'C3' }], { hold: ['C3', 'G3'] }]),
      },
      moves: {
        'a.dynamics': one([
          mark(),
          [mark(), mark(), mark()],
          [
            [0, mark()],
            [turn, mark()],
            [turn, mark()],
            [beats, mark()],
          ],
        ]),
      },
    }
  }
  return {
    parts: { a: { sound: 'my-bow' } },
    feel: {
      ...{ loose: random(), touch: random(), shape: random() },
      ...{ late: whole(-60, 60), roll: one([0, whole(0, 200)]), swing: one([0.5, 0.6]) },
    },
    ...{ seed, loop: random() < 0.5 },
    sections: { A: section(), B: section() },
    form: one(['A B', 'A A B', 'B A B A']),
  }
}
