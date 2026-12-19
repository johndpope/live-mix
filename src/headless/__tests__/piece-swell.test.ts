// How a part grows and falls while its notes are held: the gains it goes
// through, and what they do to a sound.

import { describe, expect, it } from 'vitest'
import { ParamLane } from '../../core/automation/ParamLane'
import { type JsonObject } from '../../core/json'
import { type PlayedPart } from '../piece/perform'
import { dbOf, gainOf } from '../piece/series'
import { secondsIn, type Stroke, swell, swellOf } from '../piece/swell'
import { anyPiece, bowed, played, STRICT, take, tone } from './piece-support'

const even = (): number => 1
/** To a tenth, and never less than nothing by nothing. */
const tenth = (db: number): number => Math.round(10 * db) / 10 + 0
const stroke = (atSec: number, endSec: number, more: Partial<Stroke> = {}): Stroke => ({
  ...{ atSec, endSec, fullAt: even },
  ...more,
})
/** It takes a turn at each of these seconds. */
const turning = (...all: readonly number[]): Pick<Stroke, 'turnsIn'> => ({
  turnsIn: (from, to) => secondsIn(all, from, to),
})
/** How many dB it is up at each of these seconds. */
const upAt = (points: ReturnType<typeof swellOf>, ...seconds: readonly number[]): number[] => {
  const lane = new ParamLane({ breakpoints: points, defaultValue: 1 })
  return seconds.map((sec) => tenth(dbOf(lane.valueAt(sec))))
}

describe('how a part grows and falls', () => {
  it('is nothing where its notes are short and as hard as they say', () => {
    const notes = [stroke(0, 0.5), stroke(0.5, 1), stroke(1, 1.7)]
    expect(swellOf(notes, { depth: 1 })).toEqual([])
    expect(swellOf([stroke(0, 4)], { depth: 0 })).toEqual([])
    expect(swellOf([], { depth: 1 })).toEqual([])
  })

  it('is up to 4 dB inside a long note, which ends softer than it began', () => {
    const points = swellOf([stroke(1, 5)], { depth: 1 })
    const [start, middle, end] = upAt(points, 1, 1 + 0.55 * 4, 5)
    expect(start).toBe(0)
    expect(middle).toBeCloseTo(4, 0)
    expect(end).toBeCloseTo(-2, 0)
    const half = swellOf([stroke(1, 5)], { depth: 0.5 })
    expect(upAt(half, 1 + 0.55 * 4)[0]).toBeCloseTo(2, 0)
    // One that is held as it is stays where it is.
    expect(swellOf([stroke(1, 5, { still: true })], { depth: 1 })).toEqual([])
  })

  it('grows by more the longer a note is, up to one of 2.8 seconds, and is fullest a little after its middle', () => {
    const most = (lasts: number): number =>
      upAt(swellOf([stroke(0, lasts)], { depth: 1 }), 0.55 * lasts)[0]
    expect([0.8, 1.3, 1.8, 2.8, 8].map(most)).toEqual([0, 1, 2, 4, 4])
    // All of it is over where the next one begins, also where it is held into that.
    expect(upAt(swellOf([stroke(0, 3), stroke(2, 4)], { depth: 1 }), 2)).toEqual([-1.2])
    // It goes up and down as a wave does, and is told so often that it is never far from that.
    const wave = (share: number): number => (1 - Math.cos(Math.PI * share)) / 2
    for (const lasts of [2.8, 10]) {
      const lane = new ParamLane({ breakpoints: swellOf([stroke(0, lasts)], { depth: 1 }) })
      for (let share = 0.01; share < 1; share += 0.013) {
        const said = share < 0.55 ? 4 * wave(share / 0.55) : 4 - 6 * wave((share - 0.55) / 0.45)
        const off = Math.abs(dbOf(lane.valueAt(share * lasts)) - said)
        expect(off, `${lasts} s at ${share}`).toBeLessThan(0.05)
      }
    }
  })

  it('goes with how hard the part plays, all the way or from how hard the note was struck', () => {
    const louder = (sec: number): number => 1 + sec / 4
    const notes = [stroke(0, 2, { fullAt: louder }), stroke(2, 4, { fullAt: louder })]
    // Twice as hard is 9 dB louder.
    expect(upAt(swellOf(notes, { depth: 0 }), 0, 2, 4)).toEqual([0, 5.3, 9])
    const struck = notes.map((each) => ({
      ...each,
      fullAt: (sec: number) => louder(sec) / louder(each.atSec),
    }))
    // The second goes on from where it was struck, which is 1.5.
    const on = [2.03, 4].map((sec) => tenth(30 * Math.log10(louder(sec) / 1.5)))
    expect(upAt(swellOf(struck, { depth: 0 }), 0, 2, 2.03, 4)).toEqual([0, 5.3, ...on])
  })

  it('is where it is told to be as soon as it has turned to a note, however fast it goes', () => {
    const fullAt = (sec: number): number => 4 ** sec
    const points = swellOf([stroke(0, 1, { fullAt }), stroke(1, 2, { fullAt })], { depth: 0 })
    const said = [0.03, 0.5, 1, 1.03, 1.5].map((sec) => tenth(30 * Math.log10(fullAt(sec))))
    expect(upAt(points, 0.03, 0.5, 1, 1.03, 1.5)).toEqual(said)
  })

  it('changes at once where it is told to, and not before', () => {
    const loud = (sec: number): number => (sec < 1 ? 0.5 : 1)
    const held = stroke(0, 2, { fullAt: loud, ...turning(0.995, 1), still: true })
    expect(upAt(swellOf([held], { depth: 1 }), 0, 0.99, 1)).toEqual([-9, -9, 0])
  })

  it('goes evenly in dB from turn to turn, however long one note is', () => {
    // Up to four times as hard from the 100th second to the 110th, in a note of ten minutes.
    const fullAt = (sec: number): number => 4 ** Math.min(1, Math.max(0, (sec - 100) / 10))
    const long = stroke(0, 600, { fullAt, ...turning(100, 110), still: true })
    const points = swellOf([long], { depth: 1 })
    expect(upAt(points, 100, 102.5, 105, 107.5, 110)).toEqual([0, 4.5, 9, 13.5, 18.1])
    expect(points.length).toBeLessThan(100)
  })

  it('goes on under a note that is over while another sounds', () => {
    const fullAt = (sec: number): number => 1 + sec / 8
    const points = swellOf([stroke(0, 8, { fullAt }), stroke(2, 2.5, { fullAt })], { depth: 0 })
    const said = [2, 4, 6, 8].map((sec) => tenth(30 * Math.log10(fullAt(sec))))
    expect(upAt(points, 2, 4, 6, 8)).toEqual(said)
    // What it grew of itself ends with it, and the other stays as it was then.
    const both = swellOf([stroke(0, 10), stroke(2, 5)], { depth: 1 })
    expect(upAt(both, 5, 6, 8, 10)).toEqual([-2, -2, -2, -2])
  })

  it('stays where it has come to, and is where the next note begins when that does', () => {
    const softer = stroke(0, 1, { fullAt: (sec) => 1 - sec / 2 })
    const then = (atSec: number): number[] =>
      upAt(swellOf([softer, stroke(atSec, atSec + 1)], { depth: 0 }), 1, atSec - 0.03, atSec)
    expect(then(2)).toEqual([-9, -9, 0])
    expect(then(1.03)).toEqual([-9, -9, 0])
    // Where nothing is between the two it goes there under the attack of the second.
    const after = swellOf([softer, stroke(1, 2)], { depth: 0 })
    expect(upAt(after, 1, 1.015, 1.03)).toEqual([-9, -4.5, 0])
    const soon = swellOf([softer, stroke(1.02, 2)], { depth: 0 })
    expect(upAt(soon, 1, 1.015, 1.03)).toEqual([-9, -4.5, 0])
    // A grace note has half of its time for it.
    const grace = swellOf([softer, stroke(1, 1.04), stroke(1.04, 2)], { depth: 0 })
    expect(upAt(grace, 1, 1.02)).toEqual([-9, 0])
  })

  it('is down in time for a recording that is under way before its note is heard', () => {
    const until = (atSec: number): ReturnType<typeof swellOf> =>
      swellOf([stroke(0, 1), stroke(atSec, atSec + 1, { fullAt: () => 0.5 })], { depth: 0 })
    // That is a quarter of a second at most, as far as the rest before it is as long.
    expect(upAt(until(2), 1, 1.72, 1.735, 1.75, 2)).toEqual([0, 0, -4.5, -9, -9])
    expect(upAt(until(1.1), 1, 1.015, 1.03, 1.1)).toEqual([0, -4.5, -9, -9])
    // The end of a piece that loops is before its start.
    const round = [stroke(0.1, 1, { fullAt: () => 0.5 }), stroke(2, 3)]
    const points = swellOf(round, { depth: 0, lapSec: 5 })
    expect(upAt(points, 0, 1.97, 2, 4.82, 4.85)).toEqual([-9, -9, 0, 0, -9])
  })

  it('goes over the end of a piece that loops into its start, and is told of one round', () => {
    const fullAt = (sec: number): number => 1 + (sec % 10) / 10
    const held = stroke(8, 12, { fullAt, ...turning(9.995, 10), still: true })
    const points = swellOf([stroke(4, 5), held], { depth: 0, lapSec: 10 })
    const seconds = points.map(({ timeSec }) => timeSec)
    expect(seconds).toEqual([...new Set(seconds)].sort((a, b) => a - b))
    expect(seconds[0]).toBe(0)
    expect(seconds.at(-1)).toBeLessThan(10)
    const full = (value: number): number => tenth(30 * Math.log10(value))
    expect(upAt(points, 0, 1, 2, 3.72, 3.75, 4, 5, 7.97, 8, 9)).toEqual([
      ...[0, full(1.1), full(1.2), full(1.2)],
      ...[0, 0, 0, 0, full(1.8), full(1.9)],
    ])
  })
})

describe('the turns among many that a stroke is asked for', () => {
  it('are those that it is under way at, once it has turned to its note', () => {
    const asked: (readonly [from: number, to: number])[] = []
    const turnsIn: Stroke['turnsIn'] = (from, to) => {
      asked.push([from, to])
      return []
    }
    swellOf([stroke(0, 1, { turnsIn }), stroke(4, 6, { turnsIn })], { depth: 1 })
    expect(asked).toEqual([
      [0, 1],
      [4, 6],
    ])
  })

  it('are found from the first of them on that is not before a second, and up to another', () => {
    const all = [1, 2, 2, 3, 5]
    expect(secondsIn(all, 2, 5)).toEqual([2, 2, 3])
    expect(secondsIn(all, 1.5, 9)).toEqual([2, 2, 3, 5])
    expect(secondsIn(all, 0, 1)).toEqual([])
    expect(secondsIn(all, 6, 9)).toEqual([])
    expect(secondsIn([], 0, 9)).toEqual([])
  })
})

describe('a part that grows and falls in a piece', () => {
  const BOW = { sound: 'my-bow' }
  /** A piece of one part, which does in each section what is said there. Two seconds are a bar. */
  const song = (sections: JsonObject, more: JsonObject = {}): JsonObject => ({
    ...{ parts: { a: BOW }, sections, form: Object.keys(sections).join(' ') },
    ...more,
  })
  const bars = (count: number, play: unknown, dynamics?: unknown, more: JsonObject = {}) =>
    ({
      ...{ bars: count, play: { a: play }, ...more },
      ...(dynamics !== undefined && { moves: { 'a.dynamics': dynamics } }),
    }) as JsonObject
  const ups = ({ swell: points = [] }: PlayedPart, ...seconds: readonly number[]): number[] =>
    points.length === 0 ? seconds.map(() => 0) : upAt([...points], ...seconds)
  /** How loud the part is at each second in all, as struck and as swelled, where a full stroke is 0 dB. */
  const loud = (part: PlayedPart, ...seconds: readonly number[]): number[] =>
    seconds.map((sec) => {
      const struck = [...part.notes].reverse().find(({ atSec }) => atSec <= sec + 1e-9)
      const points = part.swell ?? [{ timeSec: 0, value: 1 }]
      return (
        mark(127 * (struck?.gain ?? NaN)) +
        dbOf(new ParamLane({ breakpoints: points }).valueAt(sec))
      )
    })
  /** How loud a stroke of so many of 127 is, in dB under the hardest there is. */
  const mark = (of: number): number => 30 * Math.log10(of / 127)
  const PLAIN = mark(0.72 * 127)
  const [PPP, P, F, FFF] = [16, 49, 96, 127]
  const KINDS = ['struck', 'whole', undefined] as const

  it('grows all the way from one mark to another in one note, however far they are apart', async () => {
    const ways = [
      ...[
        { dynamics: ['ppp', 'fff'], marks: [PPP, Math.sqrt(PPP * FFF), FFF] },
        { dynamics: ['fff', 'ppp'], marks: [FFF, Math.sqrt(PPP * FFF), PPP] },
      ],
      ...[
        { dynamics: [1, 127], marks: [1, Math.sqrt(127), 127] },
        { dynamics: [127, 1], marks: [127, Math.sqrt(127), 1] },
      ],
    ]
    for (const kind of ['struck', 'whole'] as const) {
      for (const { dynamics, marks } of ways) {
        const { a } = await played(song({ A: bars(4, '[C4 G4]:16', dynamics) }), bowed(kind))
        loud(a, 0, 3.9975, 7.995).forEach((db, i) =>
          expect(db, `${kind}, ${dynamics.join(' to ')}`).toBeCloseTo(mark(marks[i]), 1),
        )
      }
    }
  })

  it('is struck as the marks say where it begins, and a third as full as it becomes at least', async () => {
    for (const [notes, dynamics, level] of [
      ['C4:16', ['p', 'f'], P],
      ['C4:16', ['ppp', 'fff'], FFF / 3],
      ['C4:8 | r:4 | r:4', [1, 127], Math.sqrt(127) / 3],
      // Also where it is fullest on the way, and not where that comes after its end.
      ['C4:16', ['ppp', 'fff', 'ppp'], FFF / 3],
      ['C4:4 | r:4 | r:4 | D4:4', ['ppp', 'fff', 'fff'], PPP],
    ] as const) {
      const { a } = await played(song({ A: bars(4, notes, dynamics) }), bowed('struck'))
      expect(127 * a.notes[0].gain, `${notes}, ${dynamics.join(' to ')}`).toBeCloseTo(level, 1)
    }
  })

  it('is struck and goes as an instrument can, whatever it is told', async () => {
    for (let seed = 1; seed <= 100; seed += 1) {
      const document = anyPiece(seed)
      const kind = KINDS[seed % KINDS.length]
      const { a } = await played(document, bowed(kind))
      const how = `piece ${seed}, ${kind}`
      expect(a.notes.length + a.held.length, how).toBeGreaterThan(0)
      const unplayable = a.notes.filter(
        ({ atSec, durSec, gain }, i) =>
          !(atSec >= (a.notes[i - 1]?.atSec ?? 0) && durSec > 0 && durSec < Infinity) ||
          !(gain >= 1 / 127 && gain <= 1),
      )
      expect(unplayable, how).toEqual([])
      const points = a.swell ?? []
      const wrong = points.filter(
        ({ timeSec, value }, i) =>
          !(i === 0 ? timeSec >= 0 : timeSec > points[i - 1].timeSec) ||
          !(value > 0 && value < Infinity),
      )
      expect(wrong, how).toEqual([])
      expect(await played(document, bowed(kind)), how).toEqual({
        a: { ...a, part: expect.anything() },
      })
    }
  })

  it('goes with the marks alone where it holds a note and plays others beside it', async () => {
    const both = [{ hold: 'C2' }, { notes: 'r:4 | C4:1@64 E4:1@64 G4:2@64 | r:4' }]
    const feel = { ...STRICT, shape: 1 }
    for (const kind of KINDS) {
      const song3 = song({ A: bars(3, both, 'p') }, { feel })
      const { a } = await played(song3, bowed(kind))
      const all = [0, 1.9, 2, 2.1, 2.5, 3, 3.9, 4.1, 5.9]
      expect(new Set(ups(a, ...all)), kind).toEqual(new Set([tenth(mark(P) - PLAIN)]))
      // Its other notes have their phrase in how they are struck, and no mark twice.
      const [first, , last] = a.notes.map(({ gain }) => gain)
      expect(first).toBeCloseTo((64 / 127) * (1 - 0.6 * 0.42) * 1.16, 4)
      expect(last).toBeCloseTo((64 / 127) * 1.42 * 1.08, 4)
      // Where one cannot be struck as hard as its phrase would have it, what is held is not turned up for it.
      const harder = song(
        { A: bars(3, [both[0], { notes: 'r:4 | C4:1 E4:1 G4:2 | r:4' }], 'p') },
        { feel },
      )
      const { a: hard } = await played(harder, bowed(kind))
      expect(hard.notes[2].gain).toBe(1)
      expect(new Set(ups(hard, ...all)), kind).toEqual(new Set([tenth(mark(P) - PLAIN)]))
    }
  })

  it('has what goes on at a sudden mark on the beat, where a note that is struck finds it', async () => {
    const tune = { notes: 'C4:1 D4:1 E4:1 F4:1 | G4:1 F4:1 E4:1 D4:1' }
    const jumps = [
      [0, 'p'],
      [4, 'p'],
      [4, 'f'],
      [8, 'f'],
    ]
    // Under the tune is a note that is held, or one that was struck with its first.
    for (const under of [{ hold: 'C2' }, { notes: 'C2:8' }]) {
      for (const kind of KINDS) {
        for (const late of [0, 60]) {
          const feel = { ...STRICT, late }
          const both = song({ A: bars(2, [under, tune], jumps) }, { feel })
          const { a } = await played(both, bowed(kind))
          const begins = 2 + late / 1000
          const how = `${JSON.stringify(under)}, ${kind}, ${late}`
          const [before, on] = loud(a, begins - 0.006, begins)
          expect(before, how).toBeCloseTo(mark(P), 1)
          expect(on, how).toBeCloseTo(mark(F), 1)
        }
      }
    }
  })

  it('has each mark once where it holds a note in one section and plays in the next', async () => {
    const sections = { A: bars(1, { hold: 'C3' }, 'p'), B: bars(1, 'C4:2 D4:2', 'p') }
    for (const kind of KINDS) {
      const { a } = await played(song(sections), bowed(kind))
      loud(a, 2.03, 3).forEach((db) => expect(db, kind).toBeCloseTo(mark(P), 4))
      expect(ups(a, 0, 1.9), kind).toEqual([-8.1, -8.1])
    }
    // What was struck and cannot grow stays as it is, though the marks go on and it is a long one.
    const grows = { A: sections.A, B: bars(1, 'C4:4@64', ['p', 'f']) }
    const { a } = await played(song(grows, { feel: { ...STRICT, shape: 1 } }), bowed())
    expect(a.notes[0].gain).toBeCloseTo((((64 / 127) * P) / 127 / 0.72) * 1.16, 4)
    expect(ups(a, 2.03, 3, 3.9)).toEqual([0, 0, 0])
  })

  it('leaves what it holds as it is while a pickup to the next section is played', async () => {
    const marks = { ppp: PPP, p: P, mf: 80, f: F, ff: 112 }
    const ways = [
      ...[
        ['p', 'p'],
        ['p', 'mf'],
        ['f', 'p'],
      ],
      ['ppp', 'ff'],
    ] as [keyof typeof marks, keyof typeof marks][]
    for (const kind of KINDS) {
      for (const [from, to] of ways) {
        const holds = bars(1, { hold: 'C3' }, from)
        const goesTo = bars(1, 'G3:1@64 | C4:4@64', to, { pickup: 1 })
        // Into the section after it, and over the end of a piece that loops into its first.
        for (const [sections, begins] of [
          [{ A: holds, B: goesTo }, 1.5],
          [{ A: goesTo, B: holds }, 3.5],
        ] as const) {
          const { a } = await played(song(sections, { loop: true }), bowed(kind))
          const how = `${kind}, ${from} to ${to}, ${begins}`
          const said = mark((marks[to] * 64) / 127 / 0.72)
          expect(loud(a, begins + 0.1)[0], how).toBeCloseTo(said, 4)
          const [before, after] = ups(a, begins - 0.1, begins + 0.1)
          expect(before, how).toBe(tenth(mark(marks[from]) - PLAIN))
          // Where no stroke is hard enough over what is held, all of it has to grow.
          if (from === 'ppp') expect(after - before, how).toBeCloseTo(mark(112) - mark(PPP) - 9, 0)
          else expect(after, how).toBe(before)
        }
      }
    }
  })

  it('has no step in a chord that is held under a tune, also where the tune ends before it', async () => {
    const both = [{ notes: '[C3 G3]:16' }, { notes: 'C4:4 | E4:4 | G4:4 | r:4' }]
    const slow = { tempo: 60, feel: { ...STRICT, shape: 1 } }
    const { a } = await played(song({ A: bars(4, both) }, slow), bowed('struck'))
    const each = Array.from({ length: 160 }, (_, i) => i / 10)
    const all = ups(a, ...each)
    const steps = all.slice(1).map((db, i) => Math.abs(db - all[i]))
    expect(Math.max(...steps)).toBeLessThan(0.35)
    // It goes on to the end of its phrase after the last note of the tune.
    expect(all[120] - all[155]).toBeGreaterThan(3)
  })

  it('is struck as hard as the marks say where notes go on under others as well', async () => {
    const both = [{ notes: '[C3 G3]:4' }, { notes: 'C4:2 E4:2' }]
    const parts = await played(
      song({ A: bars(1, both, 'p'), B: bars(1, 'C4:2 E4:2', 'f') }),
      bowed('struck'),
    )
    const struck = parts.a.notes.map(({ gain }) => Math.round(gain * 127))
    expect(struck).toEqual([P, P, P, P, F, F])
    // So there is nothing to go back from where the next section has one note at a time.
    expect(parts.a.swell).toBeUndefined()
    // A slow line whose notes are held a little into each other is one note at a time.
    const slow = song(
      { A: bars(2, { notes: 'C4:4 | C4:4', hold: 1.08 }, ['p', 'ff']) },
      { tempo: 40 },
    )
    const { a: line } = await played(slow, bowed('struck'))
    expect(line.notes.map(({ gain }) => Math.round(gain * 127))).toEqual([P, 74])
    // So is one that is written to go on into the next, up to a fourth of a second: a beat is 1.5 here.
    for (const [over, gains] of [
      [0.24, [P, 74]],
      [0.26, [74, 74]],
    ] as const) {
      const notes = [
        [0, 4 + over / 1.5, 'C4'],
        [4, 4, 'E4'],
      ]
      const into = song({ A: bars(2, { notes }, ['p', 'ff']) }, { tempo: 40 })
      const { a } = await played(into, bowed('struck'))
      expect(a.notes.map(({ gain }) => Math.round(gain * 127))).toEqual(gains)
    }
    // What cannot be struck any harder is in how it swells.
    const hard = [{ notes: '[C3 G3]:4@110' }, { notes: 'C4:2@110 E4:2@110' }]
    const { a } = await played(song({ A: bars(1, hard, 'fff') }), bowed('struck'))
    loud(a, 0, 1.5).forEach((db) => expect(db).toBeCloseTo(mark(110 / 0.72), 4))
    // The first beat is the harder one there as well, so no stroke is as hard as can be but that.
    const shaped = song({ A: bars(1, hard, 'fff') }, { feel: { ...STRICT, shape: 1 } })
    const { a: weighed } = await played(shaped, bowed('struck'))
    weighed.notes.forEach(({ gain }, i) => expect(gain).toBeCloseTo(i < 3 ? 1 : 1.08 / 1.16, 9))
  })

  it('is at its new place for the first note of a chord that is rolled, and grows to the end of its last', async () => {
    // The note that is written first is the one that is struck last, after a tenth of a second.
    const notes = [
      [0, 4, 'C3'],
      [4, 4, 'G4'],
      [4, 4, 'D4'],
    ]
    const rolled = song(
      {
        A: bars(2, { notes }, [
          [0, 'fff'],
          [4, 'ppp'],
          [4, 'f'],
          [8, 'f'],
        ]),
      },
      { feel: { ...STRICT, roll: 100 } },
    )
    const { a: chord } = await played(rolled, bowed('struck'))
    expect(chord.notes.map(({ note, atSec }) => [note, tenth(atSec)])).toEqual([
      [48, 0],
      [62, 2],
      [67, 2.1],
    ])
    expect(ups(chord, 2)[0]).toBeLessThan(-10)
    expect(ups(chord, 2.03, 2.1)).toEqual([0, 0])
    // Of two that begin together the longer one goes on growing.
    const both = [{ notes: 'C4:1 r:3' }, { notes: 'E4:4' }]
    const { a } = await played(song({ A: bars(1, both, ['p', 'f']) }), bowed('struck'))
    expect(ups(a, 0, 1, 1.995)).toEqual([
      0,
      tenth((mark(F) - mark(P)) / 2),
      tenth(mark(F) - mark(P)),
    ])
  })

  it('changes inside a note as late as the part is', async () => {
    const jumps = [
      [0, 'p'],
      [4, 'p'],
      [4, 'f'],
      [8, 'f'],
    ]
    for (const late of [0, 60]) {
      const song2 = song({ A: bars(2, 'C4:8', jumps) }, { feel: { ...STRICT, late } })
      const { a } = await played(song2, bowed('struck'))
      const begins = 2 + late / 1000
      expect(ups(a, begins - 0.006, begins), `${late}`).toEqual([0, tenth(mark(F) - mark(P))])
    }
  })

  it('has notes on one beat as one stroke, whatever sums the beats of two lines came from', async () => {
    const sixths = 'C5:1/6 D5:1/6 C5:1/6 D5:1/6 C5:1/6 D5:1/6 E5:1 r:2'
    const lines = [{ notes: sixths }, { notes: 'r:1 C4:1 r:2' }]
    const { a } = await played(song({ A: bars(1, lines, ['p', 'ff']) }), bowed('struck'))
    const at = a.notes.find(({ note }) => note === 60)
    // A fourth of the way from one mark to the other.
    expect((at?.gain ?? 0) * 127).toBeCloseTo(49 * (112 / 49) ** 0.25, 0)
  })

  it('plays a pickup as the section says that it goes to, also over the end of one that loops', async () => {
    const sections = {
      A: bars(1, 'A3:1 | C4:4', 'p', { pickup: 1 }),
      B: bars(1, 'A3:1 | C4:4', 'ff', { pickup: 1 }),
    }
    for (const loop of [false, true]) {
      const { a } = await played(song(sections, { loop }), bowed('struck'))
      const soft = a.notes.filter(({ gain }) => Math.round(gain * 127) === P)
      expect(soft.map(({ note }) => note).sort()).toEqual([57, 60])
      expect(a.swell).toBeUndefined()
    }
    // What is held at the end of a piece that does not loop is never beside the pickup of its start.
    const once = { A: sections.A, B: bars(1, { hold: 'C3' }, 'ff') }
    const { a } = await played(song(once), bowed('struck'))
    expect(a.notes.map(({ gain }) => Math.round(gain * 127))).toEqual([P, P])
  })

  it('is still as loud at its end as it was when nothing is said of what comes after it', async () => {
    for (const play of [{ hold: 'C3' }, 'C3:4']) {
      const { a } = await played(song({ A: bars(1, play, 'p'), B: bars(1, 'off') }), bowed('whole'))
      expect(ups(a, 1, 1.999, 2.5)).toEqual([-8.1, -8.1, -8.1])
    }
  })

  it('goes on in what is held over the end of a piece that loops', async () => {
    const hold = { hold: 'C3' }
    const jumps = [
      [0, 'f'],
      [2, 'f'],
      [2, 'p'],
      [4, 'p'],
    ]
    const sections = {
      A: bars(1, hold, jumps),
      B: bars(1, 'off'),
      C: bars(1, hold, ['p', 'f']),
    }
    const { a } = await played(song(sections, { loop: true }), bowed('whole'))
    expect(a.held).toHaveLength(1)
    const [up, down] = [mark(F) - PLAIN, mark(P) - PLAIN]
    const said = [up, up, down, down, down, down, (up + down) / 2, up]
    ups(a, 0, 0.99, 1, 2, 3, 4, 5, 5.99).forEach((db, i) =>
      expect(db, `${i}`).toBeCloseTo(said[i], 0),
    )
  })
})

describe('a sound that swells', () => {
  const rms = (channel: Float32Array, fromSec: number, toSec: number): number => {
    const part = channel.subarray(fromSec * 48_000, toSec * 48_000)
    return Math.sqrt(part.reduce((sum, x) => sum + x * x, 0) / part.length)
  }
  const ramp = [
    { timeSec: 0.5, value: 1 },
    { timeSec: 1, value: gainOf(6) },
  ]

  it('is as loud as its course says, with no step in it', () => {
    const audio = take(2, tone(100, 0.2))
    const before = audio.channels[0].slice()
    swell(audio, ramp)
    expect(dbOf(rms(audio.channels[0], 0, 0.5) / rms(before, 0, 0.5))).toBeCloseTo(0, 2)
    expect(dbOf(rms(audio.channels[0], 1.2, 1.8) / rms(before, 1.2, 1.8))).toBeCloseTo(6, 1)
    const steps = audio.channels[0].map((x, i, all) => (i > 0 ? Math.abs(x - all[i - 1]) : 0))
    // The steepest a tone of 100 Hz gets at that loudness.
    expect(Math.max(...steps)).toBeLessThan(((2 * Math.PI * 100) / 48_000) * 0.2 * gainOf(6) * 1.02)
    // What does not move at all shows how even the rise is: half a second of frames share it.
    const still = take(2, () => 0.2)
    swell(still, ramp)
    const rises = still.channels[0].map((x, i, all) => (i > 0 ? Math.abs(x - all[i - 1]) : 0))
    expect(Math.max(...rises)).toBeLessThan((3 * 0.2 * (gainOf(6) - 1)) / 24_000)
  })

  it('is brighter where it is louder', () => {
    const up = (hz: number): number => {
      const audio = take(2, tone(hz, 0.1))
      const before = audio.channels[0].slice()
      swell(audio, ramp)
      return dbOf(rms(audio.channels[0], 1.2, 1.8) / rms(before, 1.2, 1.8))
    }
    // Highs are up by half as much again, and around 1800 Hz it is about half of that.
    expect(up(100)).toBeCloseTo(6, 1)
    expect(up(1800)).toBeGreaterThan(7.3)
    expect(up(1800)).toBeLessThan(7.7)
    expect(up(12_000)).toBeCloseTo(9, 0)
  })

  it('is where its course is at once, up to its last frame', () => {
    const audio = take(1.0002, tone(100, 0.2))
    const before = audio.channels[0].slice()
    const last = before.length - 1
    const course = [1, 1, 0.1].map((value, i) => ({ timeSec: [0, 0.5, 0.505][i], value }))
    swell(audio, course)
    const [channel] = audio.channels
    expect(dbOf(rms(channel, 0.48, 0.5) / rms(before, 0.48, 0.5))).toBeCloseTo(0, 1)
    expect(dbOf(rms(channel, 0.506, 0.526) / rms(before, 0.506, 0.526))).toBeCloseTo(-20, 0)
    expect(channel[last] / before[last]).toBeCloseTo(0.1, 1)
  })

  it('stays as it is where nothing is asked of it', () => {
    const audio = take(1, tone(440, 0.2))
    const before = audio.channels[0].slice()
    swell(audio, [])
    expect(audio.channels[0]).toEqual(before)
  })
})
