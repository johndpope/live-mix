// A take that was not played to the beat beside it. Here it is planted with
// strokes that are written down, and so is what looks like it and is fine: a
// hand that is always late, one that swings, a chord that is rolled, and a
// take with nothing beside it that keeps a beat.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { type PartSound } from '../piece/format'
import { type Role } from '../piece/roles'
import { type Remark } from '../report'
import { strayingPlayed } from '../report/echoes'
import { driftOf, isAstray, strayingOf } from '../report/straying'
import { click, recording, STRICT, take, tone } from './piece-support'
import { type Made, Reporter } from './report-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 60_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

// --- By itself -------------------------------------------------------------------

/** A beat of 100 BPM, in ms. */
const BEAT = 600

/** Strokes that lie so many ms behind the beats they belong to. */
const behind = (beats: readonly number[], ms: (n: number) => number, beatMs = BEAT) =>
  beats.map((beat, n) => ({ beat: beat + ms(n) / beatMs, beatMs }))
/** So many of them, so far apart. */
const every = (apart: number, count: number): number[] =>
  Array.from({ length: count }, (_, n) => n * apart)

describe('how strokes lie against the beat', () => {
  it('is how far they stray, from the earliest tenth to the latest', () => {
    // Twenty-one of them from 40 before to 40 behind, in a row of no order.
    const row = Array.from({ length: 21 }, (_, n) => ((n * 8) % 21) * 4 - 40)
    const { parts, middle, spread, strokes } = strayingOf(behind(every(0.5, 21), (n) => row[n]))
    expect(parts).toBe(4)
    expect(middle).toBeCloseTo(0, 0)
    expect(spread).toBeGreaterThan(60)
    expect(spread).toBeLessThan(68)
    expect(strokes.map(({ place }) => place)).toEqual(every(0.5, 21))
  })

  it('is nothing for a hand that is always late, and none for one that swings', () => {
    const late = strayingOf(behind(every(0.5, 24), () => 30))
    expect(late.middle).toBeCloseTo(30, 6)
    expect(late.spread).toBeCloseTo(0, 6)
    const swung = strayingOf(behind(every(0.5, 24), (n) => (n % 2) * 50))
    expect(swung.spread).toBeCloseTo(0, 6)
    // A take that begins half a sixteenth into the bar lies on no side of it.
    const between = strayingOf(behind(every(0.5, 24), (n) => 75 + (n % 3) * 4))
    expect(between.spread).toBeLessThan(9)
  })

  it('is told in the parts of a beat that they fall on', () => {
    for (const parts of [3, 4, 5, 6]) {
      const all = every(1 / parts, 30)
      const { strokes, ...its } = strayingOf(behind(all, (n) => (n % 2) * 6))
      expect(its.parts).toBe(parts)
      expect(its.spread).toBeLessThan(7)
      strokes.forEach(({ place }, n) => expect(place).toBeCloseTo(all[n], 6))
    }
  })

  it('is told on eighths where all of them are near to those: half a sixteenth is soon passed', () => {
    // At 140 BPM a sixteenth is over after 107 ms, and some of these are more than half of that off.
    const beatMs = 60_000 / 140
    const eighths = every(0.5, 21)
    const astray = eighths.map((beat, n) => {
      const ms = ((n * 8) % 21) * 6 - 60
      return { beat: beat + ms / beatMs, beatMs, from: beat }
    })
    const straying = strayingOf(astray)
    expect(straying.strokes.map(({ place }) => place)).toEqual(eighths)
    expect(straying.middle).toBeCloseTo(0, 0)
    expect(straying.spread).toBeCloseTo(96, 0)
    // They go to and fro, and none of them has gone on to the next place.
    expect(driftOf(straying, beatMs)).toBeUndefined()
    // All of them can be on the sixteenths between, and are late by none of those.
    const between = strayingOf(astray.map((each) => ({ ...each, beat: each.beat + 0.25 })))
    expect(between.strokes.map(({ place }) => place)).toEqual(eighths.map((beat) => beat + 0.25))
    expect(between.middle).toBeCloseTo(0, 0)
    // Where one is on a sixteenth, or as far from an eighth as a triplet, all of them are on sixteenths.
    for (const ms of [100, 150]) {
      const { strokes } = strayingOf(behind(eighths, (n) => (n === 5 ? ms : 12 - (n % 2) * 24)))
      expect(strokes[5].place).toBe(2.75)
    }
  })

  it('is nothing for five in the time of four: they divide the time between two beats evenly', () => {
    /** So many strokes from a beat on, which divide the time until so many beats later. */
    const row = (from: number, count: number, beats = 4): number[] =>
      every(beats / count, count).map((beat) => from + beat)
    // Five and seven in the time of four beats, and triplets between sixteenths.
    const rows = [row(0, 5), row(4, 7), row(8, 4, 1), row(9, 3, 1), row(10, 4, 1), row(11, 3, 1)]
    const played = [...rows.flat(), 12]
    const { strokes, spread } = strayingOf(behind(played, (n) => 4 * (n % 3)))
    expect(spread).toBeLessThan(9)
    strokes.forEach(({ place }, n) => expect(place).toBeCloseTo(played[n], 6))
    // A hand that swings beside them has no such habit there.
    const swung = behind(every(0.5, 16), (n) => (n % 2) * 30)
    const beside = strayingOf([...swung, ...behind([...row(8, 5), 12], () => 0)])
    for (const { off } of beside.strokes) expect(off).toBeCloseTo(0, 6)
    /** Where one of some strokes belongs when it comes so many ms late. Sixteenths come after them. */
    const placeOf = (which: number, ms: number, beats: readonly number[]): number => {
      const all = behind([...beats, ...row(8, 16)], (n) => (n === which ? ms : 0))
      return strayingOf(all).strokes[which].place
    }
    expect(placeOf(1, 12, [...row(0, 5), 4])).toBeCloseTo(0.8, 6)
    // One that is further from there strays, and so does what divides the time of more beats than four.
    expect(placeOf(1, 18, [...row(0, 5), 4])).toBe(0.75)
    expect(placeOf(1, 0, row(0, 5, 8))).toBe(1.5)
    // From a sixteenth or to one it is no such row: these two lie in the middle between their neighbours, and are late.
    expect(placeOf(1, 70, [0, 0.25, 0.75, 1, 2])).toBe(0.25)
    expect(placeOf(2, 70, [0, 0.25, 0.5, 1, 2])).toBe(0.5)
  })

  it('leaves out what is struck so fast that it is one thing: a roll, a grace note', () => {
    const played = behind(every(1, 16), () => 0)
    const graced = played.flatMap((stroke, n) =>
      n % 4 === 3 ? [{ ...stroke, beat: stroke.beat - 0.12 }, stroke] : [stroke],
    )
    expect(strayingOf(graced).strokes).toHaveLength(12)
    expect(strayingOf(graced).spread).toBeCloseTo(0, 6)
    // Two drums that are struck together are one stroke.
    const both = played.flatMap((stroke) => [stroke, { ...stroke, beat: stroke.beat + 0.01 }])
    expect(strayingOf(both).strokes).toHaveLength(16)
  })

  it('is nothing for a tremolo, however far it goes from the beat: it is one long sound', () => {
    /** So many strokes, so many ms apart and up to 8 ms beside that. Some of them may not have been heard. */
    const repeated = (ms: number, count: number, isHeard = (_: number): boolean => true) =>
      behind(every(ms / BEAT, count), (n) => 4 * ((n * 2) % 5) - 8)
        .map((stroke) => ({ ...stroke, from: stroke.beat }))
        .filter((_, n) => isHeard(n))
    // Seven in a second and nine, and twelve of which four in seven are heard. No part of the beat is as long.
    for (const all of [
      repeated(135, 130),
      repeated(111, 160),
      repeated(83, 210, (n) => [0, 1, 3, 6].includes(n % 7)),
    ]) {
      expect(strayingOf(all).spread).toBeGreaterThan(40)
      expect(isAstray(strayingOf(all))).toBe(false)
    }
    /** The sixteenths of eight bars, each so many ms behind its own. */
    const sixteenths = (ms: (n: number) => number) =>
      behind(every(0.25, 128), ms).map((stroke) => ({ ...stroke, from: stroke.beat }))
    // Those that come late in every second bar were cut together badly, and those of a hand that
    // strays come after no one time. What is two in a hundred slower is a take of another tempo.
    const cut = sixteenths((n) => (Math.floor(n / 16) % 2) * 55)
    const strays = sixteenths((n) => 4 * ((n * n) % 21) - 40)
    for (const all of [cut, strays, repeated(153, 128)]) {
      expect(isAstray(strayingOf(all))).toBe(true)
    }
    // What is repeated no faster than five times a second is told as well: each stroke of it is heard by itself.
    expect(isAstray(strayingOf(repeated(190, 100)))).toBe(true)
  })

  it('is told without an echo that was recorded with them: that comes back in its own time', () => {
    /** On some beats, and each of them so many times more, so many ms apart and softer by a share each time. */
    const struck = [0, 2, 5.5, 8, 11, 13.5, 16, 18.5, 21, 24]
    const echoed = (ms: number, { times = 3, falls = 0.5, off = (_: number): number => 0 } = {}) =>
      struck.flatMap((beat, n) =>
        every(ms / BEAT, times + 1).map((later, k) => ({
          ...{ beatMs: BEAT, power: falls ** k },
          // An echo is heard a few milliseconds beside where it is.
          beat: beat + later + (off(n) + (k > 0 ? 6 * ((n + k) % 3) - 6 : 0)) / BEAT,
        })),
      )
    // 370 ms are no part of a beat of 600.
    const heard = strayingPlayed(echoed(370))
    expect(heard.strokes.map(({ stroke }) => stroke.beat)).toEqual(struck)
    expect(heard.spread).toBeCloseTo(0, 6)
    // One that was not heard among them is missed by none that come after it.
    const some = echoed(370).filter((_, n) => n % 4 !== 1 || n % 8 === 1)
    expect(strayingPlayed(some).strokes).toHaveLength(10)
    // Two strings of a strum are struck as often one after the other, and sooner than anything comes back.
    const strummed = echoed(370, { times: 1 }).flatMap((stroke) => [
      ...[stroke, { ...stroke, beat: stroke.beat + 25 / BEAT, power: 0.7 * stroke.power }],
    ])
    expect(strayingPlayed(strummed).strokes).toHaveLength(10)
    // What comes back as loud was played, and so was what is no more often as far behind another than by chance.
    const again = echoed(370, { falls: 0.9 })
    const few = echoed(370, { times: 1 }).filter(({ power }, n) => power === 1 || n < 5)
    // A hand that strays by itself does so with its echo too.
    const astray = echoed(370, { off: (n) => (n % 3) * 70 })
    for (const all of [again, few, astray]) expect(strayingPlayed(all)).toEqual(strayingOf(all))
  })

  it('goes on in one way for a take of another tempo, however far that leads', () => {
    // Eight bars that are run through in 1.5% less time: at the end they are half a beat ahead.
    const played = every(0.5, 64)
    const all = played.map((beat) => ({ beat: beat * 0.985, beatMs: BEAT, from: beat * 0.985 }))
    const drift = driftOf(strayingOf(all), BEAT)
    expect(drift?.slower).toBeCloseTo(-0.015, 3)
    expect(drift?.from).toBeCloseTo(0, 0)
    expect(drift?.to).toBeCloseTo(-0.015 * 31.5 * BEAT, 0)
    // Each of them belongs on its own eighth, and on none that it comes near to on its way.
    expect(drift?.strokes.map(({ place }) => place)).toEqual(played)
    expect(drift?.at(16)).toBeCloseTo(16 * 0.985, 2)
    // One that comes in later, 50 ms behind the beat, is measured in seconds where it has no beat of its own.
    const later = played.map((beat) => {
      const sec = (beat * 0.985 * BEAT + 50) / 1000
      return { beat: 8 + (1000 * sec) / BEAT, beatMs: BEAT, from: sec }
    })
    expect(driftOf(strayingOf(later), 1000)?.at(8)).toBeCloseTo(0.05, 2)
    expect(driftOf(strayingOf(later), 1000)?.at(24)).toBeCloseTo((16 * 0.985 * BEAT + 50) / 1000, 2)
    // One that is late by more than half a sixteenth has not gone on to the next where all are on eighths.
    const slips = played.map((beat, n) => {
      const from = beat * 0.994
      return { beat: from + (n === 32 ? 85 / BEAT : 0), beatMs: BEAT, from }
    })
    expect(driftOf(strayingOf(slips), BEAT)?.strokes.map(({ place }) => place)).toEqual(played)
    // A hand that goes to and fro has no tempo of its own.
    const astray = every(0.5, 21).map((beat, n) => ({
      ...{ beat: beat + (((n * 8) % 21) * 4 - 40) / BEAT, beatMs: BEAT, from: beat },
    }))
    expect(driftOf(strayingOf(astray), BEAT)).toBeUndefined()
  })

  it('goes on so for triplets as well, which are known by the time between them', () => {
    const triplets = every(1 / 3, 96)
    // A shuffle leaves out each one in the middle.
    const shuffled = triplets.filter((_, n) => n % 3 !== 1)
    // At 80 BPM, and at 133, where they follow each other as fast as the strokes of a tremolo.
    for (const beatMs of [750, 450]) {
      for (const played of [triplets, shuffled]) {
        const all = played.map((beat) => ({ beat: beat * 1.02, beatMs, from: beat * 1.02 }))
        const drift = driftOf(strayingOf(all), beatMs)
        expect(isAstray(strayingOf(all))).toBe(true)
        expect(drift?.slower).toBeCloseTo(0.02 / 1.02, 3)
        drift?.strokes.forEach(({ place }, n) => expect(place).toBeCloseTo(played[n], 6))
      }
    }
  })

  it('begins on the place that it is nearest to where its recording is in time', () => {
    /** Eighths that go evenly to so many ms behind the beat in eight bars, from a beat of the recording on. */
    const going = (to: number, since = 0) =>
      every(0.5, 64)
        .map((beat) => beat * (1 + to / 32 / BEAT))
        .filter((beat) => beat >= since)
        .map((beat) => ({ beat, beatMs: BEAT, from: beat }))
    // A sixteenth further on it could as well come from one behind the beat and end in time.
    const whole = driftOf(strayingOf(going(-160)), BEAT)
    expect(whole?.from).toBeCloseTo(0, 0)
    expect(whole?.to).toBeCloseTo(-157.5, 0)
    expect(whole?.strokes[0]).toMatchObject({ place: 0, off: 0 })
    // Played from its middle on it is as far off there as it has gone by then.
    const half = strayingOf(going(-300, 16))
    expect(driftOf(half, BEAT)?.from).toBeCloseTo(-155, 0)
    expect(driftOf(half, BEAT)?.strokes[0].place).toBe(16.5)
    // What has no beat of its own is in time where it was cut in, however far into it that is.
    expect(driftOf(half, BEAT, 16)?.from).toBeCloseTo(-5, 0)
    expect(driftOf(half, BEAT, 16)?.strokes[0].place).toBe(16.25)
  })

  it('is counted at the tempo of each beat, and is nothing for no strokes', () => {
    const slow = strayingOf(behind(every(0.5, 24), (n) => (n % 5) * 20, 2 * BEAT))
    const fast = strayingOf(behind(every(0.5, 24), (n) => (n % 5) * 20))
    expect(slow.spread).toBeCloseTo(fast.spread, 0)
    expect(strayingOf([])).toEqual({
      ...{ parts: 4, apart: 0.25, middle: 0, spread: 0, strokes: [], trembles: false },
    })
  })
})

// --- In a piece ------------------------------------------------------------------

/** How far each of sixteen strokes on the eighths of two bars lies behind its place, in ms. In the middle that is nothing, on the beats and between them. */
const ASTRAY = [0, 40, -40, -40, 40, 0, -18, 18, 18, -18, 40, 40, -40, -40, 0, 0]
/** Half as far, and one hand that is late and swings. */
const NEARLY = ASTRAY.map((ms) => ms / 2)
const LAZY = ASTRAY.map((_, n) => 20 + (n % 2) * 40)
const MILD = ASTRAY.map((ms) => ms * 0.75)
/** As far before their places as behind them. */
const EARLY = ASTRAY.map((ms) => Math.sign(ms) * 22)
/** Every other beat is struck twice, 39 ms before it and 39 behind. */
const DOUBLE = Array.from(
  { length: 12 },
  (_, n) => (2 * Math.floor(n / 3) + [0, 0.9225, 1.0775][n % 3]) * 500 - n * 250,
)
/** The last of them is the furthest off. */
const LAST = ASTRAY.map((ms, n) => (n === 15 ? 60 : ms))
/** On every beat, with something between them that is far off. */
const BETWEEN = ASTRAY.map((_, n) => (n % 2) * (n % 4 === 1 ? 30 : -30))
/** From nothing to 80 ms late over the two bars, a hair off here and there. */
const SLOWER = ASTRAY.map((ms, n) => n * 5.33 + ms / 20)
/** From nothing to 30 ms, and two of every six are further off: earlier in the first bar and later in the second. */
const SLIGHTLY = ASTRAY.map((_, n) => 2 * n + ([2, 3].includes(n % 6) ? (n < 8 ? -14 : 14) : 0))
/** Four bars that begin 30 ms late and go on to 154, and eight that go no further. */
const LATER = Array.from({ length: 32 }, (_, n) => 30 + 4 * n)
const LONG = Array.from({ length: 64 }, (_, n) => 30 + 2 * n)
/** As far before the beat, but for the first of them: before that there is no recording. */
const SOONER = LATER.map((ms, n) => (n === 0 ? 0 : -ms))
/** From 25 ms before the beat to 99 behind it, and it begins with its first stroke. */
const SETTING_OFF = LATER.map((ms, n) => (n === 0 ? 0 : ms - 55))
/** From nothing to more than a sixteenth ahead: the last of them come nearer to the ones before their own. */
const FASTER = ASTRAY.map((ms, n) => n * -12 + ms / 20)
/** Six bars of them. Every two begin a stroke later in the row, so that none lies just four seconds behind another. */
const SIX_BARS = Array.from({ length: 48 }, (_, n) => ASTRAY[(n + Math.floor(n / 16)) % 16])
/** Nine strokes in every second, whatever the beat is. */
const TREMBLING = Array.from({ length: 36 }, (_, n) => 1000 * (n / 9 - n / 4))
/** Four strokes, each with an echo that comes back every 300 ms: on no part of a beat. */
const ECHOED = [0, 1, 2.25, 3.25]
  .flatMap((sec, n) => every(0.3, n === 3 ? 3 : 4).map((later) => sec + later))
  .map((sec, n) => 1000 * (sec - n / 4))

/** Two bars of 120 BPM, or as many `seconds` as it takes, in which a chord is struck on every eighth, so many ms behind it. It is there after `rise` seconds, and each has so large a share of the first. */
function played(
  id: string,
  late: readonly number[],
  {
    role = 'chords',
    rise = 0.002,
    loud = () => 1,
    isLoop = true,
    isBed = false,
    seconds = 4,
  }: {
    role?: Role
    rise?: number
    loud?: (n: number) => number
    isLoop?: boolean
    isBed?: boolean
    seconds?: number
  } = {},
): PartSound {
  const onsetsSec = late.map((ms, n) => n / 4 + ms / 1000)
  const chord = [220, 277, 330].map((hz) => tone(hz, 0.1))
  const at = (sec: number): number => {
    let last = -1
    while (onsetsSec[last + 1] <= sec) last += 1
    if (last < 0) return 0
    const since = sec - onsetsSec[last]
    const heard = Math.min(1, since / rise) * Math.exp(-since / 0.15) * loud(last)
    return chord.reduce((sum, wave) => sum + wave(sec), 0) * heard
  }
  return recording(
    id,
    {
      ...{ seconds, onsetsSec, takes: () => Promise.resolve([take(seconds, at)]) },
      ...(isLoop && {
        loop: isBed ? 'bed' : { seconds, beats: 2 * seconds, tempo: 120, key: null, hits: true },
      }),
    },
    { role },
  )
}

const reporter = new Reporter(
  ...[played('astray', ASTRAY), played('nearly', NEARLY), played('lazy', LAZY)],
  ...[played('slower', SLOWER), played('free', ASTRAY, { isLoop: false })],
  ...[played('slightly', SLIGHTLY), played('trembling', TREMBLING)],
  ...[played('later', LATER, { seconds: 8 }), played('sooner', SOONER, { seconds: 8 })],
  ...[played('strolling', SLOWER, { isLoop: false })],
  played('setting off', SETTING_OFF, { seconds: 8 }),
  // By its middle it has fallen back by more than half a sixteenth.
  played(
    'roaming',
    LATER.map((ms) => 1.5 * ms),
    { seconds: 8, isLoop: false },
  ),
  // Nothing in it is struck before the third beat of its second bar.
  played('resting', LONG, { seconds: 16, loud: (n) => (n < 12 ? 0 : 1) }),
  ...[played('faster', FASTER), played('echoed', ECHOED, { loud: (n) => 0.8 ** (n % 4) })],
  ...[played('swelling', ASTRAY, { rise: 0.15 }), played('mild', MILD), played('early', EARLY)],
  played('between', BETWEEN),
  played('touched', BETWEEN, { loud: (n) => (n % 2 ? 0.2 : 1) }),
  ...[
    played('free double', DOUBLE, { isLoop: false }),
    played('free last', LAST, { isLoop: false }),
  ],
  played('bed', ASTRAY, { isBed: true }),
  // Its first four strokes are fourteen decibels louder than all that come after them.
  played('fading', SIX_BARS, { seconds: 12, loud: (n) => (n < 4 ? 1 : 0.2) }),
  recording(
    'tune',
    { seconds: 8, takes: () => Promise.resolve([take(8, tone(880, 0.2))]) },
    { role: 'lead' },
  ),
  recording(
    'knock',
    { seconds: 0.1, takes: () => Promise.resolve([take(0.1, click(0.8))]) },
    { role: 'kick' },
  ),
)

const ON_EACH_BEAT = { steps: 'x...x...x...x...' }
const HOLD = { hold: true }

/** Four bars of a take over a kick, or over whatever else plays. */
const over = (take: JsonValue, play: JsonValue = HOLD, more: JsonObject = {}): JsonObject => ({
  ...{ tempo: 120, feel: STRICT, parts: { take, kick: 'knock' } },
  sections: { A: { bars: 4, play: { take: play, kick: ON_EACH_BEAT } } },
  ...more,
})

/** Some takes together over a kick. */
const together = (takes: JsonObject): JsonObject => {
  const play = Object.fromEntries(Object.keys(takes).map((name) => [name, HOLD]))
  return {
    ...over('astray'),
    parts: { ...takes, kick: 'knock' },
    sections: { A: { bars: 4, play: { ...play, kick: ON_EACH_BEAT } } },
  }
}

const beatIn = ({ report }: Pick<Made, 'report'>): Remark | undefined => {
  const found = report.remarks.filter(({ code }) => code === 'off_the_beat')
  expect(found.length).toBeLessThan(2)
  return found[0]
}
const saidOf = async (document: JsonObject): Promise<string | undefined> =>
  beatIn(await reporter.of(document))?.said

/** The same take cut from each of its strokes to the next, every piece as long as an eighth, in beats of half a second. */
const FROM_STROKE_TO_STROKE = ASTRAY.map((ms, n) => {
  const [from, to] = [n / 2 + ms / 500, (n + 1) / 2 + (ASTRAY[n + 1] ?? 0) / 500]
  return `${Number(from.toFixed(2))}-${Number(to.toFixed(2))}:0.5`
})

describe('a take that strays from the beat', () => {
  it('is told once, with the drum, how far its strokes lie apart, and where', async () => {
    const made = await reporter.of(over('astray'))
    const said = beatIn(made)
    expect(said?.parts).toEqual(['take'])
    expect(said?.said).toMatch(
      /^"take" strays from the beat that "kick" keeps, with 80 ms between its early strokes and its late ones and 16 of 32 more than 20 ms off: /,
    )
    expect(said?.at).toEqual([
      { seconds: 0.2, lasts: 0.1, section: 'A', bar: 1, beat: 1.5 },
      { seconds: 2.5, lasts: 0.1, section: 'A', bar: 2, beat: 2 },
      { seconds: 4.2, lasts: 0.1, section: 'A', bar: 3, beat: 1.5 },
    ])
    expect((await reporter.of(made.document)).report).toEqual(made.report)
  })

  it('does so no more once each stroke is laid on the beat, as it says', async () => {
    const made = await reporter.of(over('astray'))
    expect(beatIn(made)?.said).toMatch(
      /: \{"cut": "0-8", "tight": 1\} in place of "hold" lays each of its strokes on the beat, or play a take that was played to a beat$/,
    )
    // By hand it comes to the same.
    const takes: JsonObject[] = [{ cut: '0-8', tight: 1 }, { cut: FROM_STROKE_TO_STROKE.join(' ') }]
    for (const take of takes) {
      const mended = await reporter.changed(made.document, { sections: { A: { play: { take } } } })
      expect(beatIn(mended)).toBeUndefined()
    }
  })

  it('is told of a take that is cut, and of one with no beat of its own, by their own measures', async () => {
    // Its second bar twice and then the first: it is the take that strays, wherever it is cut.
    const cut = beatIn(await reporter.of(over('astray', { cut: '4-8 4-8 0-4 4-8' })))
    expect(cut?.said).toMatch(
      / with 80 ms .* and 16 of 32 .*: "tight": 1 beside its "cut" lays each of its strokes on the beat, /,
    )
    // One that keeps no beat is cut by hand, with a piece that is as long as its place.
    const free = beatIn(await reporter.of(over('free', { cut: '0s-4s 0s-4s' })))
    expect(free?.said).toMatch(
      / with 80 ms .* and 16 of 32 .*: "cut" it from each stroke to the next and give each piece the beats it should last, as "0\.46s-0\.71s:0\.5" does for one that is far off, or play a take that was played to a beat$/,
    )
    // The piece that is shown goes from a stroke to the next one of the recording, and not to that of another cut.
    const parts = '0s-.5s 1.5s-2s 3s-3.5s .5s-1s 2s-2.5s 3.5s-4s 1s-1.5s 2.5s-3s'
    const mixed = beatIn(await reporter.of(over('free', { cut: `${parts} ${parts}` })))
    expect(mixed?.said).toMatch(/ as "2\.54s-2\.79s:0\.5" does /)
    // Nor is it one that lasts nothing, from one side of a beat to the other: here all others leave a hole.
    const double = beatIn(await reporter.of(over('free double', { cut: '0s-4s 0s-4s' })))
    expect(double?.said).toMatch(/ give each piece the beats it should last, or play /)
    // Or one that goes back from the last stroke of a recording to its first.
    const last = beatIn(await reporter.of(over('free last', { cut: '0s-4s 0s-4s' })))
    expect(last?.said).toMatch(/ as "0\.71s-1\.04s:0\.5" does /)
    // Ten milliseconds behind a stroke it begins with that one, and thirty behind another it is over.
    const near = '0.02-7.06 r:0.96'
    const close = beatIn(await reporter.of(over('astray', { cut: `${near} ${near}` })))
    expect(close?.said).toMatch(/ and \d+ of 28 more /)
  })

  it('is told of the one that strays furthest first', async () => {
    const said = beatIn(await reporter.of(together({ mild: 'mild', wild: 'astray' })))
    expect(said?.parts).toEqual(['wild', 'mild'])
    expect(said?.said).toMatch(
      /^"wild" and "mild" stray from the beat that "kick" keeps, with 80 and 60 ms between their early strokes and their late ones and 16 of 32 and 16 of 32 more than 20 ms off: a cut with "tight": 1, as \{"cut": "0-8", "tight": 1\} in place of "hold" for "wild", lays each of their strokes on the beat, or play takes that were played to a beat$/,
    )
  })

  it('has another word for one that drifts: its tempo is not the one it is taken for', async () => {
    const said = await saidOf(over('slower'))
    expect(said).toMatch(
      /^"take" drifts from the beat that "kick" keeps, from \d ms behind it at its start to [78]\d ms behind it at its end, so it is (1\.9|2|2\.\d)% slower than it is taken for: "cut" it anew every 2 beats, beginning with "0\.01-2\.05:2 2\.05-4\.09:2", or play a take that was played to a beat$/,
    )
    // With another that strays it is told of as that one is: they have no tempo in common.
    expect(await saidOf(together({ mild: 'mild', slower: 'slower' }))).toMatch(
      /^"slower" and "mild" stray from the beat that "kick" keeps, with 7\d and 60 ms /,
    )
  })

  it('drifts no more once it is cut into such pieces', async () => {
    const cut = '0.01-2.05:2 2.05-4.09:2 4.09-6.13:2 6.13-8:2'
    expect(await saidOf(over('slower', { cut }))).toBeUndefined()
  })

  it.each([
    ['its start on, where nothing is before it', over('setting off'), '0-4.02:4 4.02-8.08:4'],
    [
      'where one with no beats comes in, in the middle of a bar',
      over('strolling', { cut: 'r:2 0s-4s 0s-3s' }),
      '0s-1.02s:2 1.02s-2.04s:2',
    ],
    [
      'where one with no beats was cut in, which is in time there',
      over('roaming', { cut: '4.14s-8s' }),
      '4.14s-5.17s:2 5.17s-6.19s:2',
    ],
    [
      'the middle of a loop on, for half a bar where little of it is left',
      over('later', { cut: '8-16' }),
      '8.19-10.22:2 10.22-12.25:2',
    ],
    [
      'the middle of a loop on, which is late there, in bars of three beats',
      {
        ...over('later'),
        sections: {
          A: { bars: 1, play: { kick: ON_EACH_BEAT } },
          B: {
            bars: 4,
            meter: '3/4',
            play: { take: { cut: '8-16' }, kick: { steps: 'x...x...x...' } },
          },
        },
        form: 'A B',
      },
      '8.19-11.24:3 11.24-14.29:3',
    ],
    [
      'the bar on in which it comes in, and for two bars where it goes slowly',
      {
        ...over('resting'),
        sections: { A: { bars: 6, play: { take: HOLD, kick: ON_EACH_BEAT } } },
      },
      '4.09-12.16:8 12.16-20.22:8',
    ],
  ])('is cut from %s', async (_, document, pieces) => {
    expect(await saidOf(document)).toContain(`, beginning with "${pieces}", or play `)
  })

  it('drifts as well when it goes past half a sixteenth, and is cut as long as it was played', async () => {
    const said = beatIn(await reporter.of(over('faster')))
    expect(said?.said).toMatch(
      /^"take" drifts from the beat that "kick" keeps, from \d ms (before|behind) it at its start to 1[78]\d ms before it at its end, so it is (4\.[6-9]|5|5\.0)% faster than it is taken for: \{"cut": "0-8", "tight": 1\} in place of "hold" lays each of its strokes on the beat, /,
    )
    // It is furthest off at its end.
    expect(said?.at?.map(({ bar, beat }) => [bar, beat])).toEqual([
      [2, 4.5],
      [4, 4.5],
      [1, 4.5],
    ])
  })

  it('is laid on the beat stroke by stroke where long pieces would leave a hole', async () => {
    // Each piece of one that is faster is over before its place is.
    for (const take of ['faster', 'sooner']) {
      const document = over(take)
      const its = { cut: take === 'faster' ? '0-8' : '0-16', tight: 1 }
      const said = await saidOf(document)
      expect(said).toContain(`{"cut": "${its.cut}", "tight": 1} in place of "hold" lays each of `)
      // The places it goes past are counted by the beat it keeps, and not by the nearest.
      expect(await saidOf(over(take, its))).toBeUndefined()
    }
  })

  it('is told of a soft passage by what is played around it, and of a piece that goes round by one round', async () => {
    const drums = { kick: ON_EACH_BEAT }
    const long = { A: { bars: 6, play: { take: HOLD, ...drums } } }
    // Fifteen of its 48 strokes are soft less than four seconds behind a loud one. The rest of them lead.
    expect(await saidOf({ ...over('fading'), sections: long })).toMatch(/ and \d+ of 33 more /)
    // What is held at the end of it goes on at its start.
    const [on, off] = [{ take: HOLD, ...drums }, drums].map((play) => ({ bars: 2, play }))
    const round = { sections: { A: on, B: off, C: on }, form: 'A B C', loop: true }
    expect(await saidOf({ ...over('astray'), ...round })).toMatch(/ and 16 of 32 more /)
  })

  it('is told of twelve different strokes and more: of fewer one that is meant to come early decides', async () => {
    // One bar of it over and over is the same eight, however often they are struck.
    expect(await saidOf(over('astray', { cut: '0-4 0-4 0-4 0-4' }))).toBeUndefined()
    expect(await saidOf(over('astray', { cut: '0-6 r:2 0-6 r:2' }))).toMatch(/ of 24 more /)
  })

  it('is told nothing of a drift that goes no further from its start to its end than a hand may stray', async () => {
    const beatMs = 500
    const froms = SLIGHTLY.map((ms, n) => n / 2 + ms / beatMs)
    const twice = [0, 8].flatMap((since) => froms.map((from) => ({ beat: since + from, from })))
    const straying = strayingOf(twice.map((stroke) => ({ ...stroke, beatMs })))
    const { from = 0, to = 0 } = driftOf(straying, beatMs) ?? {}
    // They lie further apart than that, and most of it is that they drift.
    expect(straying.spread).toBeCloseTo(50, 0)
    expect(to - from).toBeCloseTo(33, 0)
    expect(await saidOf(over('slightly'))).toBeUndefined()
  })

  it('is told nothing of what only looks like it', async () => {
    expect(await saidOf(over('nearly'))).toBeUndefined()
    // An echo that was recorded with it comes back where it will.
    expect(await saidOf(over('echoed'))).toBeUndefined()
    expect(await saidOf(over('trembling'))).toBeUndefined()
    expect(await saidOf(over('lazy'))).toBeUndefined()
    // What swells has no moment at which it is struck, and a voice begins before its vowel.
    expect(await saidOf(over('swelling'))).toBeUndefined()
    // Nor has what is played backwards, where it ends with its stroke, or a bed, which has no beat.
    expect(await saidOf(over('astray', { cut: '8-0 8-0' }))).toBeUndefined()
    expect(await saidOf(over('bed'))).toBeUndefined()
    expect(await saidOf(over({ sound: 'astray', role: 'voice' }))).toBeUndefined()
    expect(await saidOf(over({ sound: 'astray', role: 'texture' }))).toBeUndefined()
    // What comes early is heard from where its piece begins, and that is on the beat. None of them goes on from the one before it.
    const eighths = Array.from({ length: 32 }, (_, n) => (5 * n) % 16)
    const cut = eighths.map((n) => `${n / 2}-${(n + 1) / 2}`).join(' ')
    expect(await saidOf(over('early'))).toBeDefined()
    expect(await saidOf(over('early', { cut }))).toBeUndefined()
    // Strokes far off that are 14 dB softer than those on the beat are touched and not played.
    expect(await saidOf(over('between'))).toBeDefined()
    expect(await saidOf(over('touched'))).toBeUndefined()
    // What lies 22 dB under all of it is not heard to stumble.
    const under = (level: number): JsonObject => ({
      ...over('astray'),
      parts: { take: { sound: 'astray', level }, kick: 'knock', tune: 'tune' },
      sections: { A: { bars: 4, play: { take: HOLD, kick: ON_EACH_BEAT, tune: HOLD } } },
    })
    expect(await saidOf(under(0))).toBeDefined()
    expect(await saidOf(under(-22))).toBeUndefined()
  })

  it('is told nothing where no drum keeps the beat, and nothing where it is meant', async () => {
    const [bar, rest] = ['x...x...x...x...', '................']
    const kick = (steps: string): JsonObject => ({
      sections: { A: { bars: 4, play: { take: HOLD, kick: { steps } } } },
    })
    expect(
      await saidOf({ ...over('astray'), ...kick([rest, rest, rest, bar].join(' | ')) }),
    ).toBeUndefined()
    expect(
      await saidOf({ ...over('astray'), ...kick([bar, bar, rest, rest].join(' | ')) }),
    ).toMatch(/ and \d+ of 2\d more /)
    expect(await saidOf(over({ sound: 'astray', feel: { loose: 0.5 } }))).toBeUndefined()
    // Of two drums that keep it the one that strikes more often is named.
    const drums = { take: 'astray', kick: 'knock', hats: { sound: 'knock', role: 'hats' } }
    const play = { take: HOLD, kick: ON_EACH_BEAT, hats: { steps: 'x.x.x.x.x.x.x.x.' } }
    expect(
      await saidOf({ ...over('astray'), parts: drums, sections: { A: { bars: 4, play } } }),
    ).toMatch(/^"take" strays from the beat that "hats" keeps, /)
    // A drum that strays itself is nothing to be held against.
    const parts = { take: 'astray', kick: { sound: 'free', role: 'drums' } }
    const sections = { A: { bars: 4, play: { take: HOLD, kick: { cut: '0s-4s 0s-4s' } } } }
    expect(await saidOf({ ...over('astray'), parts, sections })).toBeUndefined()
  })
})
