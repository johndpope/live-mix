// A stroke that is one short tone up high, over and over at one pitch, is
// heard as a tick that nobody wrote. Here it is planted, and so is what looks
// like it: a rim, a triangle, a tick that lies far under the rest.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { setAssetReader } from '../../dsp/assets'
import { bandsOf } from '../piece/bands'
import { type Remark, reportSound } from '../report'
import { measureSound } from '../report/measure'
import { type Ring, ringsIn } from '../report/rings'
import { hiss, recording, STRICT, take, tone } from './piece-support'
import { type Made, Reporter } from './report-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 60_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

type Wave = (sec: number) => number

/** How long one look at a sound lasts, in seconds. */
const LOOK = 512 / 48_000
/** A pitch in the middle of what such a look tells apart. */
const HIGH = 8437.5

const together =
  (...waves: readonly Wave[]): Wave =>
  (sec) =>
    waves.reduce((sum, wave) => sum + wave(sec), 0)

/** A tone that comes up and goes within so many seconds, from a second on. */
const short = (atSec: number, hz: number, gain: number, lasts = LOOK): Wave => {
  const wave = tone(hz, gain)
  return (sec) => {
    const at = (sec - atSec) / lasts
    return at >= 0 && at < 1 ? wave(sec - atSec) * Math.sin(Math.PI * at) ** 2 : 0
  }
}

/** Noise that is struck at a second and dies away in some hundredths of one. */
const knock = (atSec: number, gain: number): Wave => {
  const noise = hiss(gain)
  return (sec) =>
    sec >= atSec && sec < atSec + 0.1 ? noise() * Math.exp((atSec - sec) / 0.012) : 0
}

// --- In a sound --------------------------------------------------------------------

/** What is found in a sound. One in a single channel has nothing in the other. */
const ringsOf = ({ sampleRate, channels }: PlanarAudio): Ring[] => {
  const [left, right = new Float32Array(left.length)] = channels
  const both = { sampleRate, channels: [left, right] }
  return ringsIn(both, bandsOf(both))
}

/** What lies under everything here: a low tone whose mean power is known. */
const UNDER = 0.1
const under = tone(220, UNDER)
/** Twelve seconds of it, with something in the middle, where a look begins. */
const MIDDLE = 6.08
const around = (...waves: readonly Wave[]): PlanarAudio => take(12, together(under, ...waves))

/**
 * How strong a short tone has to be to stand so far over what is around it. A
 * look fades in and out as the tone does, so that 35 of 48 parts of what the
 * tone has at its top are in it.
 */
const strongBy = (over: number): number => UNDER * Math.sqrt((48 / 35) * 10 ** (over / 10))

describe('a stroke that is one short tone', () => {
  it('is found with its time, its pitch and how far it stands over what is around it', () => {
    const [ring, ...more] = ringsOf(around(short(MIDDLE, HIGH, strongBy(2))))
    expect(more).toEqual([])
    expect(ring.atSec).toBeCloseTo(MIDDLE + LOOK / 2, 2)
    expect(ring.hz).toBeCloseTo(HIGH, -1)
    expect(ring.over).toBeCloseTo(2, 1)
  })

  it('is heard from three decibels under what is around it on', () => {
    expect(ringsOf(around(short(MIDDLE, HIGH, strongBy(-2.7))))).toHaveLength(1)
    expect(ringsOf(around(short(MIDDLE, HIGH, strongBy(-3.3))))).toEqual([])
  })

  it('is held against what sounds in the five seconds to each side, and in no silence', () => {
    const tick = short(MIDDLE, HIGH, strongBy(2))
    /** A tone twenty decibels louder that is over so long before the tick. */
    const after = (sec: number): PlanarAudio =>
      around(tick, (at) => (at < MIDDLE - sec ? 10 * under(at) : 0))
    expect(ringsOf(after(2))).toEqual([])
    expect(ringsOf(after(5.3))).toHaveLength(1)
    // What is left on a recording when all is over: soft, and far over the nothing around it.
    const left = short(18, HIGH, 0.001)
    expect(ringsOf(take(24, (at) => (at < 10 ? under(at) : left(at))))).toEqual([])
  })

  it('is over at once: what rings on is a note, a bell or a triangle', () => {
    expect(ringsOf(around(short(MIDDLE, HIGH, 0.3, 0.05)))).toHaveLength(1)
    expect(ringsOf(around(short(MIDDLE, HIGH, 0.3, 0.12)))).toEqual([])
    // Four of them in a row are a sound that trembles.
    const row = [0, 1, 2, 3].map((n) => short(MIDDLE + n * 0.05, HIGH, 0.3, 0.03))
    expect(ringsOf(around(...row))).toEqual([])
  })

  it('has most of what the stroke has up high', () => {
    const rim = [2, 4, 6, 8, 10].map((at) => knock(at, 0.8))
    expect(ringsOf(around(...rim))).toEqual([])
    // Beside noise that is struck with it. That is over a little sooner, so it is plainest behind it.
    const ticked = (gain: number) => around(knock(MIDDLE, 0.4), short(MIDDLE, HIGH, gain))
    expect(ringsOf(ticked(0.5))).toHaveLength(1)
    expect(ringsOf(ticked(0.3))).toHaveLength(1)
    expect(ringsOf(ticked(0.25))).toEqual([])
  })

  it('stands out from what is always there up high', () => {
    const over = (noise: number) => ringsOf(around(hiss(noise), short(MIDDLE, HIGH, strongBy(0))))
    expect(over(0.01)).toHaveLength(1)
    expect(over(0.2)).toEqual([])
  })

  it('lies between 4 and 14 kHz, where an ear is keen', () => {
    for (const hz of [4500, 13_500]) expect(ringsOf(around(short(MIDDLE, hz, 0.3)))).toHaveLength(1)
    for (const hz of [3000, 16_000]) expect(ringsOf(around(short(MIDDLE, hz, 0.3)))).toEqual([])
    // The shoulder of one that lies a little lower is no line of its own, however strong.
    for (const hz of [3700, 3800, 14_300]) {
      expect(ringsOf(around(short(MIDDLE, hz, 0.8)))).toEqual([])
    }
  })

  it('is found in one channel or two, at any rate', () => {
    const at = (sampleRate: number, channels: number): PlanarAudio => {
      const wave = together(under, knock(2, 0.8), short(MIDDLE, HIGH, 0.2))
      const channel = Float32Array.from({ length: 12 * sampleRate }, (_, i) => wave(i / sampleRate))
      return { sampleRate, channels: Array.from({ length: channels }, () => channel) }
    }
    for (const [rate, channels] of [
      [22_050, 1],
      [44_100, 2],
      [96_000, 1],
    ]) {
      const [ring, ...more] = ringsOf(at(rate, channels))
      expect(more).toEqual([])
      expect(ring.hz / HIGH).toBeCloseTo(1, 2)
      expect(ring.atSec).toBeCloseTo(MIDDLE + LOOK / 2, 1)
    }
  })

  it('is in no sound that is empty, or shorter than a look', () => {
    expect(ringsOf({ sampleRate: 48_000, channels: [new Float32Array(48_000)] })).toEqual([])
    expect(ringsOf({ sampleRate: 48_000, channels: [new Float32Array(100)] })).toEqual([])
    expect(ringsOf({ sampleRate: 48_000, channels: [new Float32Array(0)] })).toEqual([])
  })
})

// --- In a piece --------------------------------------------------------------------

const hit = (id: string, seconds: number, wave: () => Wave) =>
  recording(
    id,
    { seconds, takes: () => Promise.resolve([take(seconds, wave())]) },
    { role: 'percussion' },
  )

/** A drum: something low that dies away in a fifth of a second, with a knock on its front. */
const drum = (...more: readonly Wave[]): Wave => {
  const low = tone(110, 0.8)
  return together((sec) => low(sec) * Math.exp(-sec / 0.06), knock(0, 0.3), ...more)
}

/** Where in a stroke its tick is: a quarter of a beat at 120 BPM. */
const LATER = 0.125
/** Four strokes, and with the first of them a tick that is so strong. The drum itself has 0.8. */
const oneSharp = (gain: number) => (): Wave => {
  const [stroke, sharp] = [drum(), short(LATER, HIGH, gain)]
  return (sec) => stroke(sec % 0.5) + sharp(sec)
}
/** What is struck twice in a bar, a second apart, once, and not at all. */
const TWICE = 'x.......x.......'
const ONCE = 'x...............'
const REST = '................'

const reporter = new Reporter(
  recording(
    'hum',
    { seconds: 8, note: 60, takes: () => Promise.resolve([take(8, tone(220, 0.2))]) },
    { role: 'lead' },
  ),
  hit('drum', 0.3, () => drum()),
  hit('ticked', 0.3, () => drum(short(LATER, HIGH, 0.4))),
  hit('ticked higher', 0.3, () => drum(short(LATER, 10_500, 0.4))),
  hit('ringing', 0.8, () => drum(short(LATER, HIGH, 0.4, 0.5))),
  hit('tick', 0.05, () => short(0, HIGH, 0.4)),
  hit('sharp', 2, oneSharp(1)),
  hit('sharper', 2, oneSharp(1.5)),
)

/** A tone all through, and in each bar two strokes of what else plays. */
const bars = (count: number, parts: JsonObject, play: JsonObject = {}): JsonObject => ({
  ...{ tempo: 120, feel: STRICT, parts: { hum: 'hum', ...parts } },
  sections: {
    A: {
      bars: count,
      play: {
        hum: `C4:${count * 4}`,
        ...Object.fromEntries(Object.keys(parts).map((name) => [name, TWICE])),
        ...play,
      },
    },
  },
})

const tickIn = ({ report }: Made): Remark | undefined => {
  const found = report.remarks.filter(({ code }) => code === 'ringing_stroke')
  expect(found.length).toBeLessThan(2)
  return found[0]
}

/** What is said of a piece about its ticks, and nothing where nothing is. */
const saidOf = async (document: JsonObject): Promise<string | undefined> =>
  tickIn(await reporter.of(document))?.said

/** The effect that is written in a sentence. */
const effectIn = (said = ''): JsonValue =>
  JSON.parse(/\{.*\}/.exec(said)?.[0] ?? 'null') as JsonValue
/** How often it is heard and how far over the rest, as a sentence has them. */
const figuresIn = (said = ''): number[] =>
  [/ (\d+) times/, /up to (-?[\d.]+) dB (?:over|under)/].map((of) => Number(of.exec(said)?.[1]))

/** The louder the drum, the louder its tick. */
const LOUD = 0

describe('a piece with a tick in it', () => {
  it('is told once which part it is in, how often, how high and how loud', async () => {
    const made = await reporter.of(
      bars(4, { drums: { sound: 'ticked', level: LOUD }, rim: { sound: 'drum', level: LOUD } }),
    )
    const said = tickIn(made)
    expect(said?.parts).toEqual(['drums'])
    expect(said?.said).toMatch(
      /^"drums" strikes one short tone of 8400 Hz 8 times, up to \d(\.\d)? dB over the whole mix around it, which is heard as a tick: \{"device":"parametric-eq",.*\} at the end of its "effects" takes it out$/,
    )
    // The plainest three, each in a bar of its own and where in the bar it is.
    expect(said?.at).toHaveLength(3)
    for (const { bar = 0, beat = 0, seconds, section } of said?.at ?? []) {
      expect(section).toBe('A')
      expect([1.25, 3.25]).toContain(beat)
      expect(seconds).toBeCloseTo((bar - 1) * 2 + (beat - 1) / 2, 0)
    }
    expect((await reporter.of(made.document)).report).toEqual(made.report)
  })

  it('is in the bar that it was struck for, also where the part plays a little ahead of it', async () => {
    const ahead = { sound: 'tick', level: -8, feel: { ...STRICT, late: -20 } }
    const said = tickIn(await reporter.of(bars(8, { ticks: ahead }, { ticks: ONCE })))
    expect(said?.at).toHaveLength(3)
    for (const { bar = 0, beat, seconds } of said?.at ?? []) {
      expect(beat).toBe(1)
      expect(seconds).toBeCloseTo((bar - 1) * 2, 5)
    }
  })

  it('is told how often it is heard and how far the loudest stands over the rest, as in the finished sound', async () => {
    const made = await reporter.of(bars(4, { ticks: { sound: 'tick', level: -8 } }))
    const rings = ringsOf(made.rendered.audio)
    const loudest = Math.max(...rings.map(({ over }) => over))
    expect(figuresIn(tickIn(made)?.said)).toEqual([8, Number(loudest.toFixed(1))])
  })

  it('has none of it any more once what it names is done, and is as loud as it was', async () => {
    const made = await reporter.of(bars(4, { drums: { sound: 'ticked', level: LOUD } }))
    const effects = [effectIn(tickIn(made)?.said)]
    const after = await reporter.changed(made.document, { parts: { drums: { effects } } })
    expect(tickIn(after)).toBeUndefined()
    const [was, is] = [made, after].map(({ report }) => report.piece?.parts[1].loudness ?? NaN)
    expect(is).toBeCloseTo(was, 0)
  })

  it('is told to cut with two bands at once where one goes not so deep', async () => {
    const made = await reporter.of(bars(8, { drums: { sound: 'sharp' } }, { drums: ONCE }))
    const effect = effectIn(tickIn(made)?.said)
    expect(effect).toMatchObject({ params: { band3Freq: 8400, band4Freq: 8400 } })
    const after = await reporter.changed(made.document, { parts: { drums: { effects: [effect] } } })
    expect(tickIn(after)).toBeUndefined()
  })

  it('is told to cut what a limiter gives back too, once the tick is softer', async () => {
    const document = bars(8, { drums: { sound: 'sharper' } }, { drums: ONCE })
    const made = await reporter.of({ ...document, mix: { loudness: -10 } })
    const effects = [effectIn(tickIn(made)?.said)]
    const after = await reporter.changed(made.document, { parts: { drums: { effects } } })
    expect(ringsOf(after.rendered.audio)).toEqual([])
  })

  it('is told to turn down what is nothing but a tick, for no cut makes that softer', async () => {
    const made = await reporter.of(bars(4, { ticks: { sound: 'tick', level: -4 } }))
    const said = tickIn(made)?.said ?? ''
    const level = Number(/a "level" of (-?\d+)/.exec(said)?.[1])
    expect(said).toMatch(
      /^"ticks" strikes .*: it is little else than that, so turn it down to a "level" of -\d+, or play another sound$/,
    )
    const after = await reporter.changed(made.document, { parts: { ticks: { level } } })
    expect(tickIn(after)).toBeUndefined()
  })

  it('is told of both parts where two of them have it, the louder one first', async () => {
    const parts = {
      soft: { sound: 'ticked', level: LOUD - 2 },
      loud: { sound: 'ticked', level: LOUD },
    }
    const made = await reporter.of(bars(4, parts, { soft: '....x.......x...' }))
    const said = tickIn(made)
    expect(said?.parts).toEqual(['loud', 'soft'])
    expect(said?.said).toMatch(/^"loud" and "soft" strike one short tone of 8400 Hz 16 times, /)
    expect(said?.said).toMatch(/ at the end of the "effects" of each takes it out$/)
    const effects = [effectIn(said?.said)]
    const change = { parts: { loud: { effects }, soft: { effects } } }
    expect(tickIn(await reporter.changed(made.document, change))).toBeUndefined()
    // What is as sharp and a good deal softer is let be: it adds nothing that is heard.
    const under = { ...parts, soft: { sound: 'ticked', level: LOUD - 14 } }
    expect(tickIn(await reporter.of(bars(4, under)))?.parts).toEqual(['loud'])
  })

  it('is told of both parts as well where the louder one has more of them than are looked at', async () => {
    const parts = {
      soft: { sound: 'ticked', level: LOUD - 2 },
      loud: { sound: 'ticked', level: LOUD },
    }
    const steps = { loud: 'x...x...x...x...', soft: '..x.......x.....' }
    const said = tickIn(await reporter.of(bars(16, parts, steps)))
    expect(said?.parts).toEqual(['loud', 'soft'])
    expect(figuresIn(said?.said)[0]).toBe(96)
  })

  it('is told of a tick of a group that makes it louder, and of the part it is in', async () => {
    const lift = { device: 'parametric-eq', params: { band4Freq: 8400, band4Gain: 12, band4Q: 4 } }
    const document = bars(4, { drums: { sound: 'ticked', level: LOUD - 9, group: 'all' } })
    const lifted = (effects: JsonValue) => ({ ...document, groups: { all: { effects } } })
    expect(await saidOf(lifted([]))).toBeUndefined()
    expect(await saidOf(lifted([lift]))).toMatch(/^"drums" strikes one short tone /)
  })

  it('is told of no part where none has the tick, as where the effects of the mix make it', async () => {
    const params = Object.fromEntries(
      [1, 2, 3, 4].flatMap((band) => [
        [`band${band}Freq`, 8400],
        [`band${band}Gain`, 12],
        [`band${band}Q`, 10],
      ]),
    )
    const mix = { effects: [{ device: 'parametric-eq', params }] }
    const document = bars(4, { drums: { sound: 'drum', level: LOUD } })
    const made = await reporter.of({ ...document, mix })
    expect(ringsOf(made.rendered.audio)).toHaveLength(8)
    expect(tickIn(made)).toBeUndefined()
  })

  it('is told of a tick that a piece which goes round has at its start from its last stroke', async () => {
    // Five of them, and a sixth whose tick comes when the piece begins again.
    const steps = [TWICE, TWICE, 'x..............x'].join(' | ')
    const document = bars(3, { drums: { sound: 'ticked', level: LOUD } }, { drums: steps })
    expect(figuresIn(await saidOf({ ...document, loop: true }))[0]).toBe(6)
  })

  it('is told nothing of what only looks like it', async () => {
    const drums = (sound: string, level = LOUD) => ({ drums: { sound, level } })
    // A rim that is as loud, a stroke that rings on, and a tick that is far under the rest.
    expect(await saidOf(bars(4, drums('drum')))).toBeUndefined()
    expect(await saidOf(bars(4, drums('ringing')))).toBeUndefined()
    expect(await saidOf(bars(4, drums('ticked', LOUD - 12)))).toBeUndefined()
    // Five of them are not many, and six of which three lie higher are not one tick.
    const five = { drums: [TWICE, TWICE, ONCE].join(' | ') }
    expect(await saidOf(bars(3, drums('ticked'), five))).toBeUndefined()
    expect(await saidOf(bars(3, drums('ticked')))).toBeDefined()
    const both = { ...drums('ticked'), other: { sound: 'ticked higher', level: LOUD } }
    const inTurn = {
      drums: [TWICE, ONCE, REST].join(' | '),
      other: [REST, ONCE.replace('x.', '.x'), TWICE].join(' | '),
    }
    expect(await saidOf(bars(3, both, inTurn))).toBeUndefined()
  })

  it('is told nothing of a part that the document calls an effect or a texture: there it is meant', async () => {
    const drums = { sound: 'ticked', level: LOUD }
    expect(await saidOf(bars(4, { drums }))).toBeDefined()
    expect(await saidOf(bars(4, { drums: { ...drums, role: 'effect' } }))).toBeUndefined()
    // Crickets do it all night. A texture lies far under the rest, and here it is as loud as the drums were.
    const night = { sound: 'ticked', role: 'texture', level: LOUD + 12 }
    expect(await saidOf(bars(4, { night }))).toBeUndefined()
    // Beside one that nobody meant the others are not counted, though not each of them is looked at.
    const clock = { ...drums, level: LOUD - 2, role: 'effect' }
    const steps = { clock: '..x...x...x...x.' }
    const said = tickIn(await reporter.of(bars(16, { drums, clock }, steps)))
    expect(said?.parts).toEqual(['drums'])
    expect(Math.abs(figuresIn(said?.said)[0] - 32)).toBeLessThan(6)
  })

  it('is no piece: of a sound from anywhere nothing is said, for a tick can be all it is', async () => {
    const { rendered } = await reporter.of(bars(4, { drums: { sound: 'ticked', level: LOUD } }))
    const { report } = await reportSound('A sound', { audio: rendered.audio })
    expect(report.remarks.map(({ code }) => code)).not.toContain('ringing_stroke')
    // It is not looked for either, for that takes its time.
    expect(measureSound({ audio: rendered.audio }).rings).toBeUndefined()
  })
})
