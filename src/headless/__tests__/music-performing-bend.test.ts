// The clock a piece is played against, by what everybody in it plays.

import { describe, expect, it } from 'vitest'

import {
  type Bend,
  bendTempo,
  factorAt,
  type HandName,
  handOf,
  type Performing,
  type Playing,
  type SectionAt,
  type StruckAt,
} from '../music/performing'

/** A beat of 120 bpm, in seconds. */
const BEAT_SEC = 0.5
const BAR = 4
/** As far as was measured of a player, whoever that is. */
const FULLY: Performing = { ...handOf('piano'), hand: undefined }

const section = (bars: number, more: Partial<SectionAt> = {}): SectionAt => ({
  ...{ name: 'a', round: 0, beat: 0, beats: bars * BAR, beatsPerBar: BAR },
  ...{ bpm: [120, 120] as const, steady: false },
  ...more,
})

const note = (beat: number, pitch = 67, beats = 1, more: Partial<StruckAt> = {}): StruckAt => ({
  ...{ atSec: beat * BEAT_SEC, durSec: beats * BEAT_SEC, note: pitch, gain: 0.72, beat, beats },
  ...more,
})

/** One note on each of these beats. */
const on = (beats: readonly number[], pitch = 67, long = 1): StruckAt[] =>
  beats.map((beat) => note(beat, pitch, long))
const everyBeat = (from: number, to: number, step = 1): number[] =>
  Array.from({ length: Math.round((to - from) / step) }, (_, n) => from + n * step)
/** A tune of phrases of so many bars, each with a rest on its last beat. */
const tune = (bars: number, phrases = 1, from = 0): StruckAt[] =>
  everyBeat(0, phrases).flatMap((n) => {
    const start = from + n * bars * BAR
    return on(everyBeat(start, start + bars * BAR - 1))
  })

/** Somebody who plays: a piano that carries the tune, where nothing else is said. */
const player = (notes: readonly StruckAt[], more: Partial<Playing> = {}): Playing => ({
  ...{ part: 'tune', role: 'lead', instrument: 'felt-piano', drums: false },
  ...{ performing: FULLY, notes },
  ...more,
})
/** The same, with nothing at the end of the piece. */
const plain = (notes: readonly StruckAt[], more: Partial<Playing> = {}): Playing =>
  player(notes, { performing: { ...FULLY, close: 0 }, ...more })
const kit = (beats: readonly number[], more: Partial<Playing> = {}): Playing =>
  plain(on(beats, 36), { role: 'kick', instrument: 'kit', drums: true, ...more })

const clockOf = (
  players: readonly Playing[],
  sections: readonly SectionAt[],
  loop = false,
): Bend[] => bendTempo(players, { sections, loop, beatAt: (sec) => sec / BEAT_SEC })

/** Just before a beat, where what comes at once on it has not come yet. */
const before = (curve: readonly Bend[], beat: number): number => factorAt(curve, beat - 1e-3)
/** How many beats of time it takes from one beat to another. */
function timeOf(curve: readonly Bend[], from: number, to: number): number {
  const parts = 4000
  const step = (to - from) / parts
  const middles = Array.from({ length: parts }, (_, n) => from + (n + 0.5) * step)
  return middles.reduce((sum, beat) => sum + step / factorAt(curve, beat), 0)
}
/** The last beat of a phrase that is held as long as was measured. */
const HELD = 1 / 1.326

describe('a clock that nobody bends', () => {
  it('has nothing in it', () => {
    const still = { ...FULLY, bend: 0, close: 0 }
    expect(clockOf([player(tune(4), { performing: still })], [section(4)])).toEqual([])
    expect(clockOf([player(tune(4), { performing: undefined })], [section(4)])).toEqual([])
    expect(
      clockOf([player(tune(4), { performing: { ...FULLY, amount: 0 } })], [section(4)]),
    ).toEqual([])
    expect(clockOf([], [section(4)])).toEqual([])
    expect(clockOf([player(tune(4))], [])).toEqual([])
    expect(factorAt([], 2)).toBe(1)
  })

  it('is read straight between its points, and as the later of two that stand on one beat', () => {
    const curve: Bend[] = [
      [2, 0.8],
      [4, 0.9],
      [4, 1],
      [6, 1.2],
    ]
    expect([1, 2, 3, 4, 5, 6, 9].map((beat) => factorAt(curve, beat))).toEqual([
      ...[0.8, 0.8, 0.8500000000000001, 1, 1.1, 1.2, 1.2],
    ])
    expect(factorAt(curve, 4 - 1e-9)).toBeCloseTo(0.9, 6)
  })
})

describe('a phrase', () => {
  const curve = clockOf([plain(tune(4, 2))], [section(8)])

  it('holds its last beat, and the next one is in tempo at once', () => {
    expect(factorAt(curve, 15)).toBeGreaterThan(0.93)
    // What was measured of the last beat, under the end of the pull.
    expect(before(curve, 16)).toBeGreaterThan(0.92 * HELD)
    expect(before(curve, 16)).toBeLessThan(0.97 * HELD)
    expect(factorAt(curve, 16)).toBeGreaterThan(0.95)
    expect(before(curve, 32)).toBeCloseTo(before(curve, 16), 6)
    expect(factorAt(curve, 32)).toBe(1)
  })

  it('pulls forward to where it is fullest and gives that back, so that only its end adds time', () => {
    const line = [60, 62, 64, 62, 64, 65, 67, 65, 67, 76, 72, 71, 69, 67, 65]
    const pulled = clockOf([plain(line.map((pitch, n) => note(n, pitch)))], [section(4)])
    const factors = everyBeat(0, 15, 0.25).map((beat) => factorAt(pulled, beat))
    const most = Math.max(...factors)
    expect(most).toBeGreaterThan(1.04)
    expect(most).toBeLessThan(1.08)
    expect(Math.abs(everyBeat(0, 15, 0.25)[factors.indexOf(most)] - 9)).toBeLessThanOrEqual(0.5)
    // As long as was measured at its very end, so about half of that over the beat.
    const added = timeOf(pulled, 0, 16) - 16
    expect(added).toBeGreaterThan(0.1)
    expect(added).toBeLessThan(0.22)
  })

  it('bends more the longer it is, up to four bars, and not at all in one', () => {
    const heldIn = (bars: number): number => {
      const its = clockOf([plain(tune(bars, 2))], [section(2 * bars)])
      return before(its, bars * BAR)
    }
    expect(clockOf([plain(tune(1, 4))], [section(4)])).toEqual([])
    const [two, three, four] = [heldIn(2), heldIn(3), heldIn(4)]
    expect(two).toBeLessThan(0.86)
    expect(two).toBeGreaterThan(three)
    expect(three).toBeGreaterThan(four)
    // Two bars hold their last beat for two thirds of what four do.
    expect(two).toBeCloseTo(0.98 / (1 + (2 / 3) * 0.326), 2)
  })

  it('takes a fifth longer over its last beat after four bars, less after fewer, and no longer after one', () => {
    const last = (bars: number, bend = 1): number => {
      const line = player(tune(bars, 2), { performing: { ...FULLY, bend, close: 0 } })
      return timeOf(clockOf([line], [section(2 * bars)]), bars * BAR - 1, bars * BAR)
    }
    // As it is on the page, to a fiftieth of a beat: where a phrase is fullest moves it a little.
    const isNear = (beats: number, asIs: number) => Math.abs(beats - asIs) < 0.02
    expect([1, 1.12, 1.2, 1.22].map((asIs, n) => isNear(last(n + 1), asIs))).not.toContain(false)
    expect([isNear(last(4, 0.5), 1.11), isNear(last(4, 2), 1.43)]).toEqual([true, true])
  })

  it('goes one way in its last beat, however short it is', () => {
    const short = clockOf([plain(tune(2, 2))], [section(4)])
    const inLast = everyBeat(7, 8, 0.05).map((beat) => factorAt(short, beat))
    expect(inLast.every((factor, n) => n === 0 || factor < inLast[n - 1])).toBe(true)
  })

  it('does not run over the end of its section', () => {
    const two = [section(4), section(4, { name: 'b', beat: 16 })]
    const long = [...on(everyBeat(0, 15)), note(15, 67, 9), ...on(everyBeat(24, 31))]
    const its = clockOf([plain(long)], two)
    expect(before(its, 16)).toBeLessThan(0.97 * HELD)
    expect(factorAt(its, 16)).toBeGreaterThan(0.95)
  })

  it('leaves what comes after it as it is written', () => {
    const its = clockOf([plain(tune(4))], [section(4), section(4, { name: 'b', beat: 16 })])
    expect(everyBeat(16, 33).map((beat) => factorAt(its, beat))).toEqual(Array(17).fill(1))
  })

  it('goes on under a pickup to the next one, which begins on its bar line', () => {
    // The second phrase begins with half a beat before the fifth bar.
    const lines = [...on(everyBeat(0, 14)), note(15.5, 60, 0.5), ...on(everyBeat(16, 31))]
    const its = clockOf([plain(lines)], [section(8)])
    expect(before(its, 15.5)).toBeGreaterThan(before(its, 16))
    expect(before(its, 16)).toBeLessThan(0.97 * HELD)
    expect(factorAt(its, 16)).toBeGreaterThan(0.95)
    // One that begins two beats before it is where the phrase before ends.
    const early = [...on(everyBeat(0, 12)), note(14, 60), note(15, 62), ...on(everyBeat(16, 31))]
    const other = clockOf([plain(early)], [section(8)])
    expect(before(other, 14)).toBeLessThan(0.97 * HELD)
    expect(factorAt(other, 14)).toBeGreaterThan(0.95)
    expect(before(other, 16)).toBeGreaterThan(0.95)
  })

  it('has nothing of a pickup that leads to the next section', () => {
    const sections = [section(4), section(4, { name: 'b', beat: 16 })]
    const pickup = [note(14, 60, 1, { pickup: true }), note(15, 62, 1, { pickup: true })]
    const [a, b] = [on(everyBeat(0, 13)), on(everyBeat(16, 31))]
    const its = clockOf([plain([...a, ...pickup, ...b])], sections)
    expect(its).toEqual(clockOf([plain([...a, ...b])], sections))
  })

  it('is never further from what is written than a player goes, whatever is asked for', () => {
    const wild = { ...FULLY, amount: 2, bend: 2, close: 2 }
    const its = clockOf([player(tune(4, 4), { performing: wild })], [section(16)])
    for (const [, factor] of its) {
      expect(factor).toBeGreaterThanOrEqual(0.4)
      expect(factor).toBeLessThanOrEqual(1.45)
    }
    expect(Math.min(...its.map(([, factor]) => factor))).toBe(0.4)
  })
})

describe('whoever leads', () => {
  const chords = (beats: readonly number[], more: Partial<Playing> = {}): Playing =>
    plain(on(beats, 60), { part: 'chords', role: 'chords', ...more })
  const eighths = everyBeat(0, 32, 0.5)

  it('is the tune, and what goes on under it has no part in where a phrase ends', () => {
    // Three bars and four, so that the ends of the tune are not where phrases of four bars end.
    const [first, second] = [tune(3), tune(4, 1, 12)]
    const alone = clockOf([plain([...first, ...second])], [section(7)])
    expect(before(alone, 12)).toBeLessThan(0.9)
    const under = chords(everyBeat(0, 28, 0.5))
    expect(clockOf([under, plain([...first, ...second])], [section(7)])).toEqual(alone)
    expect(before(clockOf([under], [section(7)]), 12)).toBeGreaterThan(0.9)
  })

  it('is two parts of one kind together', () => {
    const [low, high] = [on(everyBeat(0, 8), 60), on(everyBeat(8, 15), 72)]
    const two = [plain(low, { part: 'a' }), plain(high, { part: 'b', role: 'voice' })]
    expect(clockOf(two, [section(4)])).toEqual(clockOf([plain([...low, ...high])], [section(4)]))
  })

  it('is whoever plays on where the tune rests for more than a bar', () => {
    const half: Performing = { ...FULLY, close: 0, bend: 0.5 }
    const its = clockOf([plain(tune(4)), chords(eighths, { performing: half })], [section(8)])
    expect(before(its, 16)).toBeLessThan(0.97 * HELD)
    expect(before(its, 32)).toBeCloseTo(1 / (1 + 0.326 / 2), 1)
    // A rest of a bar is no such place.
    const nearly = [...on(everyBeat(0, 12)), ...tune(4, 1, 16)]
    const other = clockOf([plain(nearly), chords(eighths)], [section(8)])
    expect(before(other, 12)).toBeGreaterThan(0.93)
    expect(before(other, 16)).toBeLessThan(0.97 * HELD)
  })

  it('is asked in the order in which they are listened to', () => {
    const phrases = (bars: number, role: string): Playing => plain(tune(bars, 2), { role })
    const endOf = (...players: Playing[]): number => {
      const its = clockOf(players, [section(16)])
      return [8, 12, 16, 20].find((beat) => before(its, beat) < 0.85) ?? NaN
    }
    expect(endOf(phrases(5, 'bass'))).toBe(16)
    const [bass, pad] = [phrases(4, 'bass'), phrases(3, 'pad')]
    const [bell, voice] = [phrases(2, 'bell'), phrases(5, 'voice')]
    expect(endOf(bass, pad)).toBe(12)
    expect(endOf(bass, pad, bell)).toBe(8)
    expect(endOf(bass, pad, bell, voice)).toBe(16)
  })

  it('is nobody that lies behind everything else', () => {
    for (const role of ['drone', 'effect', 'texture']) {
      expect(clockOf([player(tune(4, 2), { role })], [section(8)])).toEqual([])
    }
  })

  it('bends as far as its hand does, and as its document says', () => {
    const heldBy = (more: Partial<Playing>): number =>
      before(clockOf([plain(tune(4, 2), more)], [section(8)]), 16)
    const share = (factor: number): number => (1 / factor - 1) / 0.326
    const piano = share(heldBy({}))
    expect(share(heldBy({ instrument: 'organ' }))).toBeCloseTo(piano / 2, 1)
    expect(heldBy({ instrument: 'flute' })).toBeLessThan(heldBy({}))
    const asked = { ...FULLY, close: 0, bend: 0.4 }
    expect(share(heldBy({ performing: asked }))).toBeCloseTo(0.4 * piano, 1)
    // A phrase that two share goes as far as both do in the middle.
    const [one, other] = [on(everyBeat(0, 8)), on(everyBeat(8, 16))]
    const shared = clockOf(
      [plain(one), plain(other, { part: 'b', performing: asked })],
      [section(4)],
    )
    expect(share(before(shared, 16))).toBeCloseTo(0.7 * piano, 1)
  })

  it('is nobody who gives nothing, who goes with the others as if it were not there', () => {
    const still = { ...FULLY, bend: 0, close: 0 }
    const its = clockOf([player(tune(4, 2))], [section(8)])
    for (const role of ['voice', 'lead', 'pluck', 'pad', 'bass']) {
      // Higher than the tune, on every half beat and through all of its rests.
      const busy = on(everyBeat(0, 30.5, 0.5), 91, 0.5)
      const beside = player(busy, { part: 'busy', role, performing: still })
      expect(clockOf([player(tune(4, 2)), beside], [section(8)])).toEqual(its)
      // Alone it has nobody to go with.
      expect(clockOf([beside], [section(8)])).toEqual([])
    }
  })

  it('is found by how long notes are held where nothing says how many beats they have', () => {
    const lines = tune(4, 2).map(({ beats: _beats, ...rest }) => rest)
    expect(clockOf([plain(lines)], [section(8)])).toEqual(
      clockOf([plain(tune(4, 2))], [section(8)]),
    )
  })
})

describe('whoever keeps time', () => {
  const two = [section(8)]
  const free = clockOf([plain(tune(4, 2))], two)
  /** The two phrases, each as whether it is bent. */
  const bentWith = (...others: Playing[]): boolean[] => {
    const its = clockOf([plain(tune(4, 2)), ...others], two)
    return [before(its, 16), before(its, 32)].map((factor) => factor < 0.99)
  }

  it('is a drum that is struck in every bar, and nothing bends over it', () => {
    expect(clockOf([plain(tune(4, 2)), kit([0, 4, 8, 12, 16, 20, 24, 28, 32])], two)).toEqual([])
    // Its first bars are free where it comes in later.
    expect(bentWith(kit(everyBeat(16, 32)))).toEqual([true, false])
    // A fill at the end of a phrase is played in time, and the phrase with it.
    expect(bentWith(kit([14, 14.5, 15, 15.5]))).toEqual([false, true])
  })

  it('is no drum that is struck now and then', () => {
    expect(clockOf([plain(tune(4, 2)), kit([0])], two)).toEqual(free)
    expect(clockOf([plain(tune(4, 2)), kit([0, 8, 16, 24])], two)).toEqual(free)
  })

  it('is a part that nobody performs, wherever it goes on', () => {
    const machine = (beats: readonly number[], more: Partial<Playing> = {}): Playing =>
      player(on(beats, 72), { role: 'pluck', performing: undefined, ...more })
    expect(bentWith(machine(everyBeat(0, 32, 0.25)))).toEqual([false, false])
    expect(bentWith(machine(everyBeat(0, 16, 0.25)))).toEqual([false, true])
    expect(bentWith(machine(everyBeat(0, 32), { performing: { ...FULLY, amount: 0 } }))).toEqual([
      ...[false, false],
    ])
    // A chord once in two bars keeps nobody in time, and what lies behind everything does not either.
    expect(bentWith(machine([0, 8, 16, 24], { role: 'pad' }))).toEqual([true, true])
    expect(bentWith(machine(everyBeat(0, 32), { role: 'texture' }))).toEqual([true, true])
  })

  it('is a kit by its sound or by its hand, however it is performed', () => {
    const drums: HandName = 'drums'
    const byHand = player(on(everyBeat(0, 32), 40), {
      ...{ role: 'pluck', performing: { ...FULLY, hand: drums } },
    })
    expect(bentWith(byHand)).toEqual([false, false])
    expect(bentWith(kit(everyBeat(0, 32), { performing: FULLY }))).toEqual([false, false])
  })

  it('is a loop, in the whole of its section', () => {
    const steady = [section(4, { steady: true }), section(4, { name: 'b', beat: 16 })]
    const its = clockOf([plain(tune(4, 2))], steady)
    expect(everyBeat(0, 16).every((beat) => factorAt(its, beat) === 1)).toBe(true)
    expect(before(its, 32)).toBeLessThan(0.97 * HELD)
  })
})

describe('the end of a piece', () => {
  /** Eight bars, the last of them one chord. */
  const lines = [...tune(4), ...on(everyBeat(16, 28)), note(28, 67, 4)]
  const eight = [section(8)]
  const curve = clockOf([player(lines)], eight)
  const open = clockOf([plain(lines)], eight)

  it('comes to a stop after its last note is struck, and falls away faster the nearer that is', () => {
    const [first, last] = [28.5 - 6, 28.5]
    expect(factorAt(curve, first - 0.5)).toBeCloseTo(factorAt(open, first - 0.5), 2)
    const pulled = factorAt(open, first)
    expect(factorAt(curve, first)).toBeCloseTo(pulled, 2)
    // The measured fit leaves 0.43 of the tempo where it stops.
    expect(before(curve, last) / pulled).toBeCloseTo(0.43, 1)
    const falls = everyBeat(first, last - 0.5, 0.5).map(
      (beat) => factorAt(curve, beat) - before(curve, beat + 0.5),
    )
    expect(falls.every((fall, n) => n === 0 || fall > falls[n - 1])).toBe(true)
  })

  it('is braked at an even rate over its last six beats, as a runner comes to a stop', () => {
    const from = 28.5 - 6
    const left = everyBeat(0, 6, 0.5).map((beat) => factorAt(curve, from + beat))
    left.forEach((factor, n) => {
      // The cube of what is left of the tempo falls in a straight line, down to that of 0.43.
      expect((factor / left[0]) ** 3, `${n}`).toBeCloseTo(1 - (n / 12) * (1 - 0.43 ** 3), 3)
    })
  })

  it('has what rings after it in tempo', () => {
    expect([28.5, 29, 30, 32].map((beat) => factorAt(curve, beat))).toEqual([1, 1, 1, 1])
    // However long that is.
    const held = [...lines.slice(0, -1), note(28, 67, 20)]
    expect(clockOf([player(held)], [section(12)])).toEqual(curve)
  })

  it('reaches back over no more than three eighths of a short piece, and not in one of a bar', () => {
    const short = clockOf([player([...on(everyBeat(0, 8)), note(8, 67, 4)])], [section(3)])
    const slows = 8.5 * (1 - 3 / 8)
    const pulled = factorAt(short, slows)
    expect(factorAt(short, slows + 0.5)).toBeLessThan(pulled)
    expect(factorAt(short, slows - 0.5)).toBeGreaterThan(0.95)
    expect(clockOf([player(on([0, 1, 2]))], [section(1)])).toEqual([])
  })

  it('stops as far as the hands do that play there', () => {
    const leftBy = (...players: Playing[]): number => before(clockOf(players, eight), 28.5)
    const still = { ...FULLY, bend: 0 }
    const piano = player(lines, { performing: still })
    const organ = player(lines, { performing: still, instrument: 'organ', role: 'chords' })
    expect(leftBy(piano)).toBeCloseTo(0.43, 2)
    expect(leftBy(organ)).toBeCloseTo(1 - 0.57 * 0.7, 2)
    expect(leftBy(piano, organ)).toBeCloseTo(1 - 0.57 * 0.85, 2)
    // One that rests by then has no say, and neither has one that is asked for nothing.
    const early = player(on(everyBeat(0, 16)), { performing: still, instrument: 'organ' })
    expect(leftBy(piano, early)).toBeCloseTo(0.43, 2)
    expect(leftBy(piano, player(lines, { performing: { ...still, close: 0 } }))).toBeCloseTo(
      0.43,
      2,
    )
  })

  it('is as any other phrase ends where nothing slows it', () => {
    const goes = [...tune(4, 2)]
    const usual = clockOf([plain(goes)], eight)
    expect(before(usual, 32)).toBeLessThan(0.97 * HELD)
    // It goes round,
    expect(clockOf([player(goes)], eight, true)).toEqual(usual)
    // or a drum plays to the end.
    const both = [player(goes), kit(everyBeat(28, 32, 0.5))]
    expect(before(clockOf(both, eight), 28)).toBeGreaterThan(0.99)
    expect(clockOf(both, eight).every(([beat]) => beat <= 16)).toBe(true)
  })

  it('is as it is written where the document has it slow down there itself', () => {
    const slows = [section(8, { bpm: [120, 80] })]
    for (const close of [0, 1]) {
      const own = clockOf([player(lines, { performing: { ...FULLY, close } })], slows)
      // The phrase before it is held as ever, and the last one no further than its pull goes.
      expect(before(own, 16)).toBeLessThan(0.97 * HELD)
      expect(
        Math.min(...everyBeat(22, 32, 0.25).map((beat) => factorAt(own, beat))),
      ).toBeGreaterThan(0.94)
      expect([28.5, 30].map((beat) => factorAt(own, beat))).toEqual([1, 1])
    }
    // One that slows down earlier and goes on from there is another thing.
    const early = [section(4, { bpm: [120, 80] }), section(4, { name: 'b', beat: 16 })]
    expect(before(clockOf([player(lines)], early), 28.5)).toBeLessThan(0.5)
  })

  it('is where the last of all that carries anything is struck, and not where a noise goes on', () => {
    const rain = player(on(everyBeat(0, 32)), { role: 'texture' })
    expect(clockOf([player(lines), rain], eight)).toEqual(curve)
    // A last chord by somebody who is not performed is the end as well.
    const pad = player([note(0, 48, 8), note(28, 48, 4)], { role: 'pad', performing: undefined })
    expect(clockOf([player(lines), pad], eight)).toEqual(curve)
    // Nobody slows where only that one plays.
    const long = player([note(0, 48, 8), note(44, 48, 4)], { role: 'pad', performing: undefined })
    expect(clockOf([player(lines), long], [section(12)])).toEqual(
      clockOf([plain(lines)], [section(12)]),
    )
  })
})
