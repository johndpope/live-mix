// How hard a hand strikes each note, in units of which a full strike has 127.

import { describe, expect, it } from 'vitest'

import {
  type Carrier,
  carrying,
  type HandName,
  handOf,
  lasting,
  meanNear,
  performNotes,
  type Performing,
  type PlayerAt,
  strokesOf,
  type StruckAt,
} from '../music/performing'

const FULL = 127
/** What a note has that nobody wrote a strength for. */
const PLAIN = 0.72 * FULL
/** A beat of 120 bpm, in seconds. */
const BEAT_SEC = 0.5
const BAR = 4

interface Written {
  readonly beats?: number
  /** How hard the document says. */
  readonly said?: number
  /** How far its hand has strayed from that. */
  readonly strays?: number
}

const note = (
  beat: number,
  pitch: number,
  { beats = 1, said = PLAIN, strays = 0 }: Written = {},
): StruckAt => ({
  ...{ atSec: beat * BEAT_SEC, durSec: beats * BEAT_SEC, note: pitch, beat },
  ...{ gain: (said + strays) / FULL, said: said / FULL },
})

/** Notes one after another, each as long as the way to the next. */
const inARow = (pitches: readonly number[], every: number, written: Written = {}): StruckAt[] =>
  pitches.map((pitch, n) => note(n * every, pitch, { beats: every, ...written }))

const piano = handOf('piano')

/** How hard each of them is struck, in the order that they are given in. */
function touchOf(
  notes: readonly StruckAt[],
  { shape = 0, performing = piano, role = 'lead', bars, from = 0, loop = false }: Touch = {},
): number[] {
  const most = Math.ceil(Math.max(...notes.map(({ beat }) => beat + 1 - from)) / BAR)
  let beat = from
  const sections = (bars ?? [most]).map((its, round) => {
    const section = { name: 'a', round, beat, beats: its * BAR, beatsPerBar: BAR, steady: false }
    beat += section.beats
    return { ...section, bpm: [120, 120] as const }
  })
  return performNotes(notes, {
    ...{ part: 'keys', role, instrument: 'felt-piano', drums: false, shape, performing },
    ...{ seed: 1, loop, sections },
    ...{ secondsAt: (beat: number) => beat * BEAT_SEC, beatAt: (sec: number) => sec / BEAT_SEC },
  }).map(({ gain }) => gain * FULL)
}

interface Touch {
  /** How far its phrases go. */
  readonly shape?: PlayerAt['shape']
  readonly performing?: Performing
  readonly role?: string
  /** How many bars each of its sections has. Left out, all of it is one. */
  readonly bars?: readonly number[]
  /** The beat that the first of them begins on. */
  readonly from?: number
  readonly loop?: boolean
}

/** That each of these is what it should be, as near as a hand is told apart. */
function expectNear(values: readonly number[], wanted: readonly number[], within = 0.3): void {
  expect(values).toHaveLength(wanted.length)
  values.forEach((value, n) => {
    expect(Math.abs(value - wanted[n]), `${value} is not ${wanted[n]}, ${n}`).toBeLessThan(within)
  })
}

const spanOf = (values: readonly number[]): number => Math.max(...values) - Math.min(...values)

describe('the note of a stroke that carries the line', () => {
  const lineOf = (notes: readonly StruckAt[], carrier: Carrier = 'top'): (number | undefined)[] =>
    strokesOf(notes, carrier).map((stroke) => carrying(stroke)?.note)

  it('is its highest, its lowest in a bass, and none in a kit', () => {
    const chords = [note(0, 60), note(0, 67), note(1, 57), note(1, 65)]
    expect(lineOf(chords)).toEqual([67, 65])
    expect(lineOf(chords, 'bottom')).toEqual([60, 57])
    expect(lineOf(chords, 'none')).toEqual([undefined, undefined])
  })

  it('is none of what is struck under a note of the line that is still held', () => {
    const tune = [note(0, 72, { beats: 2 }), note(2, 71, { beats: 2 })]
    const chords = [0, 1, 2, 3].flatMap((beat) => [note(beat, 60), note(beat, 64)])
    expect(lineOf([...tune, ...chords])).toEqual([72, undefined, 71, undefined])
  })

  it('is none of what is struck over one that a bass still holds', () => {
    const bass = [note(0, 36, { beats: 3 }), note(1, 48), note(2, 34), note(3, 48)]
    expect(lineOf(bass, 'bottom')).toEqual([36, undefined, 34, 48])
  })

  it('is a lower one as soon as the one before it is let go, wherever a hand has strayed', () => {
    const [first, then] = [note(0, 72), note(1, 67)]
    const strayed = [
      { ...first, atSec: first.atSec + 0.03 },
      { ...then, atSec: then.atSec - 0.03 },
    ]
    expect(lineOf(strayed)).toEqual([72, 67])
  })

  it('is one under a note that is held on over it for longer than that is written', () => {
    const [over, then] = [note(0, 72, { beats: 1.5 }), note(1, 67)]
    expect(lineOf([over, then])).toEqual([72, undefined])
    expect(lineOf([{ ...over, writtenSec: BEAT_SEC }, then])).toEqual([72, 67])
    const [low, higher] = [note(0, 36, { beats: 1.5 }), note(1, 38)]
    expect(lineOf([low, higher], 'bottom')).toEqual([36, undefined])
    expect(lineOf([{ ...low, writtenSec: BEAT_SEC }, higher], 'bottom')).toEqual([36, 38])
    // One that is written to be held through both of them is the line of both.
    const kept = note(0, 72, { beats: 2.5 })
    expect(lineOf([{ ...kept, writtenSec: 2 * BEAT_SEC }, then, note(2, 65)])).toEqual([
      ...[72, undefined, 65],
    ])
    // And what is let go sooner than it is written is held no longer than that.
    const early = { ...note(0, 72, { beats: 0.9 }), writtenSec: 2 * BEAT_SEC }
    expect(lineOf([early, then])).toEqual([72, 67])
  })

  it('is a higher one while the one before it is held, and the same key struck again', () => {
    const held = { beats: 4 }
    expect(lineOf([note(0, 72, held), note(1, 72, held), note(2, 74, held)])).toEqual([72, 72, 74])
  })
})

describe('how hard a hand strikes what nobody wrote a strength for', () => {
  it('goes up with the line, by 1.7 for each semitone', () => {
    // A note to the bar, so that each of them is where the line is.
    const played = touchOf(inARow([60, 62, 65, 67, 72], BAR))
    expectNear(
      played.slice(1).map((units, n) => units - played[n]),
      [2 * 1.7, 3 * 1.7, 2 * 1.7, 5 * 1.7],
      0.6,
    )
    // What nobody wrote anything for lies around what such a note has.
    expect(Math.min(...played)).toBeLessThan(PLAIN)
    expect(Math.max(...played)).toBeGreaterThan(PLAIN)
  })

  it('goes up by no more where a line goes up by more than two octaves', () => {
    const [by24, by36] = [60, 48].map((low) => touchOf(inARow([low, low, low, 84, 84, 84], BAR)))
    expect(spanOf(by24)).toBeGreaterThan(30)
    expectNear(by36, by24, 1e-6)
  })

  it('goes up by less for a leap that comes back at once', () => {
    const [before, , , leap] = touchOf(inARow([60, 60, 60, 72, 60, 60, 60, 60], 0.5))
    expect(leap - before).toBeGreaterThan(4)
    expect(leap - before).toBeLessThan((12 * 1.7) / 2)
  })

  it('goes up by six tenths for a quick step, which counts for four semitones at the most', () => {
    // Sixteenths by turns, so that the line is halfway between the two.
    const steps = (semitones: number): number => {
      const pitches = Array.from({ length: 64 }, (_, n) => 60 + (n % 2) * semitones)
      const played = touchOf(inARow(pitches, 0.25))
      return played[33] - played[32]
    }
    expectNear(
      [4, 8, 20].map(steps),
      [4, 8, 8].map((counted) => 0.6 * 1.7 * counted),
    )
  })

  it('hardly goes up with a bass, which is no tune', () => {
    const played = touchOf(inARow([36, 48], BAR), { role: 'bass' })
    expectNear([played[1] - played[0]], [12 * 0.28])
  })

  it('grows to where a phrase is fullest and comes home, as far as the shape of the part says', () => {
    // One key over and over, so that nothing but its phrase says how hard.
    const line = inARow([64, 64, 64, 64, 64, 64, 64, 64], 1)
    expectNear(touchOf(line), Array(8).fill(PLAIN), 1e-6)
    const played = touchOf(line, { shape: 0.5 })
    expect(played.indexOf(Math.max(...played))).toBe(5)
    expect(spanOf(played)).toBeGreaterThan(10)
    expect(spanOf(played)).toBeLessThan(16)
    expect(played[0]).toBeLessThan(played[2])
    expect(played[7]).toBeLessThan(played[6])
    const twice = touchOf(line, { shape: 1 })
    expect(spanOf(twice) / spanOf(played)).toBeCloseTo(2, 0)
  })

  it('comes home on a long last note, though that is longer than a phrase goes on', () => {
    const line = [...inARow(Array<number>(16).fill(64), 1), note(16, 64, { beats: 8 })]
    const played = touchOf(line, { shape: 0.5 })
    expect(played[16]).toBe(Math.min(...played))
    // After a rest it is a note by itself, which leads nowhere and ends nothing.
    const apart = touchOf([...line.slice(0, 15), line[16]], { shape: 0.5 })
    expect(apart[15]).toBeGreaterThan(Math.min(...apart) + 4)
  })

  it('comes home on its last note as far where that rings for long', () => {
    const played = (beats: number): number[] =>
      touchOf([...inARow([60, 62, 64, 65, 67, 65, 64, 62], 1), note(8, 62, { beats })], {
        ...{ shape: 1, performing: { ...piano, contour: 0 } },
      })
    const bar = played(4)
    expect(bar[8]).toBeLessThan(bar[7] - 3)
    expect(played(24)).toEqual(bar)
  })

  it('is softer for what lies under the line, struck with it or while it is held', () => {
    const tune = note(0, 76, { beats: 4 })
    const chords = [0, 1, 2].flatMap((beat) => [note(beat, 64), note(beat, 60)])
    const [line, ...under] = touchOf([tune, ...chords])
    expect(line).toBeCloseTo(PLAIN, 6)
    const [near, far] = [14 + 12 * 0.28, 14 + 16 * 0.28]
    expectNear(
      under.map((units) => line - units),
      [near, far, near, far, near, far],
    )
  })

  it('goes with the line for what lies under it', () => {
    const tune = inARow([72, 74, 76, 79], BAR)
    const chords = Array.from({ length: 16 }, (_, beat) => note(beat, 55))
    const played = touchOf([...tune, ...chords])
    const [line, under] = [played.slice(0, 4), played.slice(4)]
    // It lies further under where the line is higher, and is struck harder all the same.
    expect(line[3] - line[0]).toBeGreaterThan(10)
    expect(under[14] - under[0]).toBeGreaterThan((line[3] - line[0]) / 2)
    // And it does so over some beats, though the line goes there from one note to the next.
    const stepsOf = (units: readonly number[]): number[] =>
      units.slice(1).map((each, n) => each - units[n])
    expect(Math.max(...stepsOf(under))).toBeLessThan(0.7 * Math.max(...stepsOf(line)))
    // Where the line is fullest it has come up with it.
    expect(under[12] - under[0]).toBeGreaterThan(0.7 * (line[3] - line[0]))
  })

  it('is half of all that at half of its amount', () => {
    const notes = [...inARow([72, 76], BAR), note(0, 60), note(4, 60)]
    const [whole, half] = [1, 0.5].map((amount) =>
      touchOf(notes, { performing: { ...piano, amount } }),
    )
    expectNear([half[1] - half[0]], [(whole[1] - whole[0]) / 2])
    expectNear([half[0] - half[2]], [(whole[0] - whole[2]) / 2])
  })

  it('goes as far as the hand that plays it does', () => {
    const chord = [note(0, 72), note(0, 62)]
    const under = (hand: HandName): number => {
      const [line, below] = touchOf(chord, { performing: { ...piano, hand } })
      return line - below
    }
    expectNear([under('piano'), under('keys'), under('winds')], [16.8, 0.7 * 16.8, 0])
  })

  it('strays from there as the feel of the part has it, and the line by less', () => {
    const at = (strays: number): number[] => touchOf([note(0, 72, { strays }), note(0, 60)])
    const under = (strays: number): number[] => touchOf([note(0, 72), note(0, 60, { strays })])
    expectNear([at(5)[0] - at(0)[0], under(5)[1] - under(0)[1]], [3, 5])
  })
})

describe('how hard a hand strikes what somebody wrote a strength for', () => {
  it('stays around the strength that all of them have', () => {
    const pitches = [60, 64, 67, 72, 67, 64, 62, 60]
    const plain = touchOf(inARow(pitches, 1), { shape: 0.5 })
    const soft = touchOf(inARow(pitches, 1, { said: 60 }), { shape: 0.5 })
    expectNear(
      soft.map((units) => units - 60),
      plain.map((units) => units - PLAIN),
      1.5,
    )
  })

  it('keeps a pattern that comes back in every bar, and has its phrase go on over it', () => {
    const pattern = [105, 72, 90, 72]
    const line = Array.from({ length: 16 }, (_, beat) =>
      note(beat, 64, { said: pattern[beat % 4] }),
    )
    const played = touchOf(line, { shape: 0.5 })
    const bars = [0, 1, 2, 3].map((bar) => played.slice(4 * bar, 4 * bar + 4))
    for (const [first, second, third, last] of bars) {
      expectNear([first - second, third - last], [33, 18], 5)
    }
    const means = bars.map((bar) => bar.reduce((sum, units) => sum + units, 0) / 4)
    expect(means.indexOf(Math.max(...means))).toBe(2)
    expect(means[2] - means[0]).toBeGreaterThan(4)
  })

  it('leaves a phrase as it is where somebody wrote out how it grows', () => {
    const grows = Array.from({ length: 16 }, (_, beat) => 45 + 4 * beat)
    const line = grows.map((said, beat) => note(beat, 60 + (beat % 5), { said }))
    expectNear(touchOf(line, { shape: 0.5 }), grows, 0.5)
  })

  it('goes 3 units further for a phrase that is written to grow, however far, until that is all of it', () => {
    // A note to the bar, up by nine semitones. What is written grows with it, evenly.
    const goes = (written: number): number =>
      spanOf(
        touchOf(
          [60, 63, 66, 69].map((pitch, bar) =>
            note(bar * BAR, pitch, { beats: BAR, said: 64 + written * (bar / 3 - 0.5) }),
          ),
        ),
      )
    const byItself = goes(0)
    expectNear([byItself], [9 * 1.7])
    expectNear([goes(2)], [byItself + 2])
    // From the first bar to the last. The mean over a bar is told, which goes five sixths of that.
    expectNear([5, 10, 15].map(goes), Array(3).fill(byItself + 3 / (5 / 6)))
    expectNear([25, 40].map(goes), [25, 40])
  })

  it('takes nothing for a phrase that is written out but for an accent in it', () => {
    const line = (said: number): StruckAt[] =>
      Array.from({ length: 16 }, (_, beat) => note(beat, 64, beat === 6 ? { said } : { said: 80 }))
    const [without, accented] = [80, 90].map((said) => touchOf(line(said), { shape: 0.5 }))
    expectNear(
      accented.map((units, beat) => units - without[beat]),
      without.map((_, beat) => (beat === 6 ? 10 : 0)),
      1,
    )
  })

  it('leaves what is written further under its line than a hand would put it', () => {
    const played = touchOf([note(0, 76, { said: 100 }), note(0, 64, { said: 50 })])
    expectNear(played, [100, 50])
  })

  it('puts what is written a little under its line where a hand would have it', () => {
    const [line, under] = touchOf([note(0, 76, { said: 100 }), note(0, 64, { said: 90 })])
    expectNear([line - under], [14 + 12 * 0.28])
  })

  it('leaves what is written far over its line', () => {
    const played = touchOf([note(0, 76, { said: 60 }), note(0, 64, { said: 100 })])
    expectNear(played, [60, 100])
  })

  it('takes a chord with no strength of its own for as loud as the line over it is written', () => {
    const [line, under] = touchOf([note(0, 76, { said: 50 }), note(0, 64)])
    expectNear([line, line - under], [50, 14 + 12 * 0.28], 1.5)
  })

  it('strikes nothing past full, and what is written louder still louder', () => {
    const line = [110, 118, 124, 127].map((said, bar) => note(bar * BAR, 60 + 4 * bar, { said }))
    const played = touchOf([...line, note(12, 48, { said: 127 })], { shape: 1 })
    expect(Math.max(...played)).toBeLessThanOrEqual(FULL)
    for (const n of [1, 2, 3]) expect(played[n]).toBeGreaterThan(played[n - 1])
    expect(played[3] - played[4]).toBeGreaterThan(14)
  })
})

describe('how hard a hand strikes a line that goes on from one section into the next', () => {
  const BARS = [4, 4]
  /** Four bars, and four that lie a fifth higher. The first note of either is near to the last of the other. */
  const [LOW, HIGH] = [
    [57, 60, 64, 62, 65, 64, 62, 60, 57, 62, 65, 64, 62, 59, 60, 62],
    [64, 67, 71, 69, 72, 71, 69, 67, 64, 69, 72, 71, 69, 65, 62, 60],
  ]
  const meanOf = (values: readonly number[]): number =>
    values.reduce((sum, value) => sum + value, 0) / values.length
  /** A note to the beat for four bars, each a semitone higher than the one before it. */
  const CLIMBS = Array.from({ length: 16 }, (_, beat) => 60 + beat)
  /** How much harder the first note of the second four bars is struck than the last one before it. */
  const over = (units: readonly number[]): number => units[16] - units[15]

  it('steps no further back over the bar line than the line does', () => {
    const down = [...HIGH.slice(0, 14), 65, 64, ...LOW.map((pitch) => pitch + 2)]
    for (const shape of [0, 0.5]) {
      for (const pitches of [[...LOW, ...HIGH], down]) {
        const [one, two] = [undefined, BARS].map((bars) =>
          touchOf(inARow(pitches, 1), { shape, bars }),
        )
        // It goes the same way as in one section, or stays: each alone would step the other way.
        const [least, most] = [Math.min(0, over(one)), Math.max(0, over(one))]
        expect(over(two)).toBeGreaterThan(least - 1)
        expect(over(two)).toBeLessThan(most + 1)
        // And each of the two is about as loud as it is written all the same.
        for (const half of [two.slice(0, 16), two.slice(16)]) {
          expect(Math.abs(meanOf(half) - PLAIN)).toBeLessThan(2.5)
        }
      }
    }
  })

  it('never falls back in one that climbs from its first note to its last', () => {
    const climbs = Array.from({ length: 32 }, (_, beat) => 48 + 0.75 * beat)
    const units = touchOf(inARow(climbs, 1), { bars: BARS })
    const steps = units.slice(1).map((each, n) => each - units[n])
    expect(Math.min(...steps)).toBeGreaterThan(-1.3)
    expect(units[31] - units[0]).toBeGreaterThan(12)
  })

  it('steps to where the next one is by itself, where the line goes there at once', () => {
    const level = [...Array<number>(16).fill(60), ...Array<number>(16).fill(72)]
    expectNear(touchOf(inARow(level, 1), { bars: BARS }), Array(32).fill(PLAIN), 1e-6)
    // One that comes back to where it began, and then begins there again an octave higher.
    const arch = [...LOW.slice(0, 15), LOW[0]]
    const both = [...arch, ...arch.map((pitch) => pitch + 12)]
    const alone = touchOf(inARow(arch, 1), { shape: 0.5 })
    const played = touchOf(inARow(both, 1), { shape: 0.5, bars: BARS })
    expectNear(played, [...alone, ...alone], 1e-6)
  })

  it('goes on over the end of a piece that goes round, and over no section in which it does nothing', () => {
    const [ends, round] = [false, true].map((loop) => {
      const units = touchOf(inARow([...HIGH, ...LOW], 1), { bars: BARS, loop })
      return units[0] - units[31]
    })
    expect(ends).toBeLessThan(-4)
    expect(round).toBeGreaterThan(-1)
    const [before, after] = [inARow(LOW, 1), inARow(HIGH, 1)].map((notes, n) =>
      notes.map(({ beat, note: pitch }) => note(beat + 32 * n, pitch)),
    )
    const alone = [LOW, HIGH].flatMap((pitches) => touchOf(inARow(pitches, 1)))
    expectNear(touchOf([...before, ...after], { bars: [4, 4, 4] }), alone, 1e-6)
  })

  it('goes over from what one is counted from to what the next is, between the middles of the two', () => {
    const units = touchOf(inARow(CLIMBS, 1), { bars: [2, 2] })
    const steps = units.slice(1).map((each, n) => each - units[n])
    // As far as the middle of the first and from the middle of the second it climbs as in one
    // section. Between them what it is counted from climbs with it, and it hardly does.
    expectNear(steps, [1.4, 1.6, 1.7, 1.7, 1, 0.3, 0, -1.4, 0, 0.2, 0.3, 0.3, 1, 1.7, 1.4])
  })

  it('leaves what somebody wrote out where that grows as far as the line does there', () => {
    const grows = CLIMBS.map((_, beat) => 64 + 15 * ((beat % 8) / 7 - 0.5))
    const line = CLIMBS.map((pitch, beat) => note(beat, pitch, { said: grows[beat] }))
    expectNear(touchOf(line, { bars: [2, 2] }), grows, 1e-6)
    // A section that stands alone goes further by itself, so there a little is still added to it.
    expect(spanOf(touchOf(line.slice(0, 8)))).toBeGreaterThan(15 + 1)
  })

  it('has the pickup of the first one in it, which comes before the piece begins', () => {
    const line = [note(-2, 60), note(-1, 62), ...inARow([64, 67, 71, 69, 67, 65, 64, 60], 1)]
    const wanted = touchOf(line, { shape: 0.5, from: -BAR, bars: [3] })
    expectNear(touchOf(line, { shape: 0.5, bars: [2] }), wanted, 1e-6)
    expect(wanted[0]).toBeLessThan(PLAIN - 5)
  })
})

describe('where a line is', () => {
  const at = (...beats: readonly number[]): { beat: number }[] => beats.map((beat) => ({ beat }))

  it('is told by each of its notes until the next one, and for a bar at most', () => {
    const line = lasting(at(0, 1, 1.5, 9, 13), BAR)
    expect(line.map(({ lasts }) => lasts)).toEqual([1, 0.5, 4, 4, 2])
  })

  it('is what the notes around a beat come to, the nearer and the longer ones for more', () => {
    const near = meanNear(lasting(at(0, 1, 2, 3), BAR), [0, 0, 30, 0], 1)
    const [before, on, after] = [1, 2, 3].map(near)
    expect(on).toBeGreaterThan(10)
    expect(on).toBeLessThan(20)
    expect(before).toBeLessThan(on)
    expect(after).toBeLessThan(on)
    const long = meanNear(lasting(at(0, 3), BAR), [0, 30], 1.5)
    const short = meanNear(lasting(at(0, 0.5), BAR), [0, 30], 1.5)
    // In the middle between two of them it is nearer to the one that lasts.
    expect(long(1.5)).toBeCloseTo((30 * 2) / 5, 4)
    expect(short(0.25)).toBeCloseTo((30 * 2) / 2.5, 4)
  })

  it('counts a note that is three widths away, though for little', () => {
    const near = meanNear(lasting(at(0, 6), BAR), [100, 0], 2)
    expect(near(6)).toBeGreaterThan(1)
    expect(near(6)).toBeLessThan(4)
  })

  it('stays where its last note was, far from any other', () => {
    const near = meanNear(lasting(at(0, 1, 40), BAR), [10, 20, 90], 0.5)
    expect(near(20)).toBe(20)
    expect(near(60)).toBe(90)
    // And what comes before the first of them is with that one.
    expect(near(-20)).toBe(10)
  })
})
