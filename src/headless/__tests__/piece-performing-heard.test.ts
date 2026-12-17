// What is heard of the notes that a hand plays: each of a chord, on every
// instrument that has a hand of its own, and each of a line, on those that take
// a key that is still held together with the next one. A hand moves a key by
// hundredths of a second, and on some instruments that decides whether a note is
// struck at all, or another with it.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { prepare } from '../piece/prepare'
import { INSTRUMENT_ROLES } from '../piece/roles'
import { voicesOf } from '../piece/voices'
import { PLAYED_BY } from '../piece/whose-hand'
import { RATE } from './context-support'
import { pieceOf, STRICT } from './piece-support'
import { levelAt, soundingOf, toneAt } from './shelf-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 60_000 })
beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

/** A note by the second it is written on, how many it lasts and which it is. */
type Row = [atSec: number, seconds: number, note: number]

/** One side of what a part plays. */
async function heard(part: JsonObject, notes: Row[], performing: JsonValue): Promise<Float32Array> {
  const piece = await pieceOf({
    ...{ tempo: 60, feel: STRICT, performing, parts: { it: part } },
    sections: { A: { bars: 2, play: { it: { notes } } } },
  })
  const [{ played, work }] = prepare(piece, RATE).parts
  return (await soundingOf({ notes: played.notes, work })).left
}

describe('a chord as the hand of its instrument plays it', () => {
  // No two of them, and no overtone of one, lie where another is.
  const CHORD = [48, 50, 53, 55, 57, 59]
  const LISTENS_AT = [0.3, 0.7, 1.1, 1.5, 1.9, 2.3, 2.7]
  /** How much less there may be of a note than where all of them are struck at one instant, in dB. */
  const LESS = 12

  it.each(Object.values(PLAYED_BY).flat())('has each of its notes on %s', async (sound) => {
    const down = sound === 'string-bass' ? 12 : 0
    const chord = CHORD.slice(0, voicesOf(sound)).map((note) => note - down)
    const levels = async (performing: JsonValue): Promise<number[]> => {
      const left = await heard(
        { sound },
        chord.map((note) => [0, 3, note]),
        performing,
      )
      // Two of them can beat with each other, so each counts for the most there is of it.
      return chord.map((note) => Math.max(...LISTENS_AT.map((sec) => toneAt(left, note, sec, 0.4))))
    }
    const atOnce = await levels(false)
    for (const performing of [true, { spread: 2 }]) {
      const less = (await levels(performing)).map((level, n) => atOnce[n] - level)
      expect(less, JSON.stringify(performing)).toSatisfy((all: number[]) => Math.max(...all) < LESS)
    }
  })
})

describe('a line on an instrument that joins a key that is held to the next', () => {
  const STEPS = [0, 2, 3, 5, 7, 5, 3, 2]
  /** A hand that does nothing but hold a note and let it go. */
  const HOLDS = { lead: 0, spread: 0, voice: 0, contour: 0, bend: 0, close: 0, depth: 0 }

  it.each<[string, JsonObject]>([
    ['acid-bass', {}],
    ['fm-bass', {}],
    ['ladder-bass', {}],
    ['sub-bass', {}],
    ['pedal-steel', {}],
    ['hand-horn', { play: 'Solo' }],
    // One that dies away under its key, so that a strike is heard.
    ['ember', { voiceMode: 'Legato', ampDecay: 0.2, ampSustain: 0.2 }],
    ['chord-harp', {}],
  ])('has each of its notes struck by itself on %s', async (sound, params) => {
    const low = INSTRUMENT_ROLES[sound] === 'bass' ? 36 : 60
    const line = (seconds: number): Row[] => STEPS.map((step, n) => [n, seconds, low + step])
    const play = (seconds: number, performing: JsonValue): Promise<Float32Array> =>
      heard({ sound, params }, line(seconds), performing)
    // Nobody performs this one, and each key comes up just before the next goes down.
    const struck = await play(0.999, false)
    /** How far each note but the first is from that one as it begins, in dB under it. */
    const apart = (left: Float32Array): number[] => {
      const between = left.map((x, i) => x - (struck[i] ?? 0))
      return STEPS.slice(1).map(
        (_, n) => levelAt(struck, n + 1, 0.1) - levelAt(between, n + 1, 0.1),
      )
    }
    expect(apart(await play(1, HOLDS))).toSatisfy((all: number[]) => Math.min(...all) > 40)
    // Where each is held over the next no note is what it was.
    expect(apart(await play(1.6, false))).toSatisfy((all: number[]) => Math.max(...all) < 20)
  })
})
