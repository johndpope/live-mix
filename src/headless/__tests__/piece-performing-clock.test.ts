// Where the beats of a whole piece lie in time once hands play it, and who keeps them even.

import { describe, expect, it } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { timelineOf } from '../piece/clock'
import { perform } from '../piece/perform'
import { type Timeline } from '../piece/timeline'
import { anyPiece, bowed, pieceOf, recording, STRICT } from './piece-support'

const PHRASE = 'C4:1 D4:1 E4:1 F4:1 | G4:1 A4:1 G4:1 F4:1 | E4:1 F4:1 E4:1 D4:1 | C4:3 r:1'
const TWICE = `${PHRASE} | ${PHRASE}`
const LAST = 'E4:1 F4:1 E4:1 D4:1 | C4:4'

interface Asked {
  readonly bars?: number
  readonly parts?: JsonObject
  readonly play?: JsonObject
  readonly performing?: JsonValue
  readonly more?: JsonObject
}

/** A tune of eight bars at 120 on a piano, and whatever plays beside it. */
const pieceWith = ({ bars = 8, parts, play, performing = true, more }: Asked = {}): JsonObject => ({
  ...{ feel: STRICT, tempo: 120, performing },
  parts: { keys: { sound: 'felt-piano', role: 'lead' }, ...parts },
  sections: { A: { bars, play: { keys: TWICE, ...play } } },
  ...more,
})
const clockOf = async (document: JsonObject): Promise<Timeline> =>
  timelineOf(await pieceOf(document, bowed('struck'), recording('thud', { seconds: 1 })))

/** How many seconds each beat lasts. */
const beatsOf = (time: Timeline, from = 0, to = time.beats): number[] =>
  Array.from(
    { length: to - from },
    (_, n) => time.secondsAt(from + n + 1) - time.secondsAt(from + n),
  )
const isEven = (beats: readonly number[]): boolean =>
  beats.every((sec) => Math.abs(sec - beats[0]) < 1e-9)

describe('the beat of a piece that hands play', () => {
  it('is held at the end of a phrase, and is as it is written where nobody performs', async () => {
    const free = beatsOf(await clockOf(pieceWith({ performing: { close: 0 } })))
    expect(free[15]).toBeGreaterThan(1.1 * 0.5)
    expect(free[16]).toBeLessThan(1.05 * 0.5)
    const written = await clockOf(pieceWith({ performing: false }))
    expect(isEven(beatsOf(written))).toBe(true)
    expect(written.seconds).toBe(16)
  })

  it('is even over a drum that goes on, to the end', async () => {
    const drums = { kit: { sound: 'drum-kit', role: 'drums' } }
    const steps = Array.from({ length: 8 }, () => 'x...x...x...x...').join('|')
    const time = await clockOf(
      pieceWith({ parts: drums, play: { kit: { steps: { kick: steps } } } }),
    )
    expect(time.seconds).toBeCloseTo(16, 9)
    expect(isEven(beatsOf(time).map((sec) => Math.round(sec * 1e9) / 1e9))).toBe(true)
  })

  it('goes with the one part that says it is performed, and with none that plays on beside a machine', async () => {
    const own = { keys: { sound: 'felt-piano', role: 'lead', performing: { close: 0 } } }
    const alone = beatsOf(await clockOf(pieceWith({ performing: false, parts: own })))
    expect(alone[15]).toBeGreaterThan(1.1 * 0.5)
    const line = Array.from({ length: 8 }, () => 'C5:1 E5:1 G5:1 E5:1').join(' | ')
    const beside = pieceWith({
      ...{ performing: false, play: { bell: line } },
      parts: { ...own, bell: 'felt-piano' },
    })
    expect(isEven(beatsOf(await clockOf(beside)))).toBe(true)
  })

  it('is bent by as much of that as a part says for itself', async () => {
    const heldBy = async (performing: JsonValue): Promise<number> => {
      const keys = { sound: 'felt-piano', role: 'lead', performing }
      const free = beatsOf(await clockOf(pieceWith({ parts: { keys } })))
      return free[15] / 0.5 - 1
    }
    const whole = await heldBy({ close: 0 })
    expect((await heldBy({ close: 0, bend: 0.4 })) / whole).toBeCloseTo(0.4, 1)
    expect(await heldBy({ close: 0, bend: 0 })).toBeCloseTo(0, 9)
  })

  it('begins a section that slows at the tempo that it says', async () => {
    const sections = {
      A: { bars: 8, play: { keys: TWICE } },
      B: { bars: 4, tempo: [96, 80], play: { keys: PHRASE } },
    }
    const time = await clockOf(pieceWith({ more: { sections, form: 'A B' } }))
    const at = (from: number, to: number): number =>
      (60 * (to - from)) / (time.secondsAt(to) - time.secondsAt(from))
    expect(at(31.9, 32)).toBeLessThan(0.8 * 120)
    expect(at(32, 32.1)).toBeGreaterThan(0.95 * 96)
    expect(at(32, 32.1)).toBeLessThan(96)
    // It slows down as it is written at its end, and no further.
    expect(at(46, 48)).toBeGreaterThan(0.75 * 80)
  })

  it('has what rings after the last note in the tempo that is written', async () => {
    const sections = { A: { bars: 12, play: { keys: `${TWICE} | ${LAST}~ | C4:4~ | C4:4` } } }
    const time = await clockOf(pieceWith({ more: { sections } }))
    const beats = beatsOf(time)
    // The last note is struck on the beat 36.
    expect(beats[35]).toBeGreaterThan(1.3 * 0.5)
    expect(isEven(beats.slice(37).map((sec) => Math.round(sec * 1e9) / 1e9))).toBe(true)
    expect(beats[40]).toBeCloseTo(0.5, 9)
  })

  it('stays even in a piece that goes round, but for its phrases', async () => {
    const round = await clockOf(pieceWith({ more: { loop: true } }))
    const open = await clockOf(pieceWith({ performing: { close: 0 } }))
    expect(beatsOf(round)).toEqual(beatsOf(open))
  })

  it('is bent alike over chords that go over into each other and over the same ones struck anew', async () => {
    const over = async (how: JsonObject): Promise<number[]> => {
      const keys = { follow: 'chords', voices: 4, ...how }
      const sections = { A: { bars: 4, chords: 'C | F | G | C', play: { keys } } }
      const parts = { keys: { sound: 'chamber-strings', role: 'chords' } }
      const time = await clockOf(pieceWith({ parts, more: { sections } }))
      return [4, 8, 12, 16].map((beat) => time.secondsAt(beat))
    }
    const [carried, anew] = [await over({}), await over({ hold: 1 })]
    // Their line falls in the first two bars, which are a phrase of it: they take longer than 4 s.
    expect(anew[1]).toBeGreaterThan(4.05)
    expect(carried).toEqual(anew.map((sec) => expect.closeTo(sec, 6) as number))
  })

  it('never runs backwards, whatever a piece has in it', async () => {
    for (let seed = 0; seed < 60; seed++) {
      const document = { ...anyPiece(seed), performing: { amount: 1 + (seed % 3) / 2 } }
      const piece = await pieceOf(document, bowed())
      const time = timelineOf(piece)
      const beats = Array.from({ length: 8 * time.beats + 1 }, (_, n) => time.secondsAt(n / 8))
      expect(
        beats.every((sec, n) => n === 0 || sec > beats[n - 1]),
        `piece ${seed}`,
      ).toBe(true)
      for (const { part, notes } of perform(piece, time)) {
        const isRight = notes.every(({ atSec, durSec }) => atSec >= 0 && durSec > 0)
        expect(isRight, `${part.name} of piece ${seed}`).toBe(true)
      }
    }
  })
})
