// The sustain pedal on the real devices, one that has it as a control of its
// own and one that is given longer notes: how loud two short notes still are
// before the pedal is changed, and how far down they are after it. And how long
// low notes are heard under one, which a report goes by.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { FADES_SEC } from '../piece/fading'
import { prepare } from '../piece/prepare'
import { RATE } from './context-support'
import { pieceOf, STRICT } from './piece-support'
import { levelAt, soundingOf, toneAt } from './shelf-support'
import { readAssetsFromSource } from './support'

// Whole pieces take their time on a machine that has more to do.
vi.setConfig({ testTimeout: 30_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const [C4, G4] = [60, 67]
// What the pedal is changed on is far from them, and hardly there.
const SHORT = '[C4 G4]:0.2 r:3.8 | C7:0.2@1 r:3.8'
const HELD = '[C4 G4]:4 | C7:0.2@1 r:3.8'

describe.each<[string, JsonObject]>([
  // A room of its own would ring on after the strings do.
  ['felt-piano', { reverbMix: 0 }],
  ['tine-piano', {}],
])('a pedal on %s', (sound, params) => {
  /** How loud a note of it is at a second, in dB. The second bar begins at two. */
  const heard = async (
    pedal: JsonValue,
    play: string,
  ): Promise<(note: number, sec: number) => number> => {
    const piece = await pieceOf({
      ...{ feel: STRICT, parts: { keys: { sound, params, pedal } } },
      sections: { A: { bars: 2, play: { keys: play } } },
    })
    const [{ played, work }] = prepare(piece, RATE).parts
    const { left } = await soundingOf({ notes: played.notes, work })
    return (note, sec) => toneAt(left, note, sec, 0.15)
  }
  /** How loud those two notes are at each of these seconds. */
  const levels = async (
    pedal: JsonValue,
    play: string,
    ...seconds: readonly number[]
  ): Promise<number[]> => {
    const levelOf = await heard(pedal, play)
    return seconds.map((sec) => Math.max(...[C4, G4].map((note) => levelOf(note, sec))))
  }

  it('has short notes ring to the change as if they were held, and damps them there', async () => {
    const [before, after] = await levels('bars', SHORT, 1.8, 2.4)
    const [held] = await levels('off', HELD, 1.8)
    const [short] = await levels('off', SHORT, 1.8)
    const [unchanged] = await levels('down', SHORT, 2.4)
    expect(Math.abs(before - held)).toBeLessThan(2)
    expect(before - short).toBeGreaterThan(40)
    expect(before - after).toBeGreaterThan(25)
    expect(before - unchanged).toBeLessThan(10)
  })

  it('has them die sooner where it is half down, and not as soon as with none', async () => {
    const soonAndLate = (pedal: JsonValue): Promise<number[]> => levels(pedal, SHORT, 0.8, 1.4)
    const [none] = await soonAndLate('off')
    const [half, less] = await soonAndLate({ change: 'bars', depth: 0.5 })
    const [, full] = await soonAndLate('bars')
    expect(half - none).toBeGreaterThan(10)
    expect(full - less).toBeGreaterThan(10)
  })

  it('clears a chord from over its bass where it goes half way up for a moment', async () => {
    // None of the chord is a partial of the bass, which would go on in its place.
    const [C2, D4, A4] = [36, 62, 69]
    const play = '[C2 D4 A4]:0.2 r:3.8 | C7:0.2@1 r:3.8'
    const halfWayUp: JsonValue = [
      [0, 1],
      [4, 0.4],
      [4.5, 1],
    ]
    const [lifted, never] = [await heard(halfWayUp, play), await heard('down', play)]
    const lost = (note: number): number => never(note, 3) - lifted(note, 3)
    expect(lost(C2)).toBeLessThan(1)
    expect(Math.min(lost(D4), lost(A4))).toBeGreaterThan(12)
  })
})

describe('a short low note', () => {
  /** How loud it is at each of these seconds, in dB. */
  const levels = async (
    sound: string,
    pedal: JsonValue,
    ...seconds: readonly number[]
  ): Promise<number[]> => {
    const params: JsonObject = sound === 'felt-piano' ? { reverbMix: 0 } : {}
    // The last note of a piece is let go after a while, so it goes on for longer than that is measured.
    const bars = Math.ceil((Math.max(...seconds) + 0.5) / 4)
    const piece = await pieceOf({
      ...{ tempo: 60, feel: STRICT, parts: { keys: { sound, params, pedal } } },
      sections: { A: { bars, play: { keys: { notes: [[0, 0.4, 'F2']] } } } },
    })
    const [{ played, work }] = prepare(piece, RATE).parts
    const { left } = await soundingOf({ notes: played.notes, work })
    return seconds.map((sec) => levelAt(left, sec, 0.2))
  }
  const [dying, ringing] = [true, false].map((dies) =>
    Object.entries(FADES_SEC).filter(([, seconds]) => dies === Boolean(seconds)),
  )

  it.each(dying)(
    'of %s lies 25 dB under one that was struck a moment ago after %d seconds under a pedal',
    async (sound, seconds = 0) => {
      const [soon, late] = await levels(sound, 'down', 0.6, seconds)
      expect(Math.abs(soon - late - 25)).toBeLessThan(5)
    },
  )

  // Those that no table names: three of them stand for all.
  it.each(['organ', 'string-machine', 'sub-bass'])('of %s goes on as it is', async (sound) => {
    const [soon, late] = await levels(sound, 'down', 1, 3.5)
    expect(soon - late).toBeLessThan(3)
  })

  it.each(ringing)('of %s rings as long without one', async (sound) => {
    const [[down], [off]] = [await levels(sound, 'down', 1), await levels(sound, 'off', 1)]
    expect(down - off).toBeLessThan(3)
  })
})
