// A noise that stands still under all of a piece: rain that never stops, or
// the hiss that came with a recording. Here it is planted, and so is what is
// as strong up there and is no such noise: hats, a bright chord, rain that
// opens a piece and goes.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { setAssetReader } from '../../dsp/assets'
import { bandsOf } from '../piece/bands'
import { type Role } from '../piece/roles'
import { type Remark, reportSound } from '../report'
import { stillNoiseIn } from '../report/still-noise'
import { hiss, recording, STRICT, take, tone } from './piece-support'
import { type Made, Reporter } from './report-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 60_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

type Wave = (sec: number) => number

const together =
  (...waves: readonly Wave[]): Wave =>
  (sec) =>
    waves.reduce((sum, wave) => sum + wave(sec), 0)

/** Tones that are held, one in the middle of each third of an octave from 2.5 to 10 kHz. */
const bright = (gain: number): Wave =>
  together(...[2500, 3150, 4000, 5000, 6300, 8000, 10_000].map((hz) => tone(hz, gain)))

/** What is there for so many seconds and is gone then. */
const first =
  (sec: number, wave: Wave): Wave =>
  (at) =>
    at < sec ? wave(at) : 0

/** Noise that is struck so often in a second and falls by so many dB until it is struck again: by so many as here it is gone in half of that time. */
const struck = (gain: number, often: number, falls = 104): Wave => {
  const noise = hiss(gain)
  return (sec) => noise() * 10 ** ((-falls * ((sec * often) % 1)) / 20)
}

// --- In a sound --------------------------------------------------------------------

const looked = (audio: PlanarAudio) => stillNoiseIn(audio, bandsOf(two(audio)))
/** The same in two channels, as a finished sound is. */
const two = ({ sampleRate, channels: [one, other = one] }: PlanarAudio): PlanarAudio => ({
  sampleRate,
  channels: [one, other],
})
const inTwo = (seconds: number, ...waves: readonly Wave[]): PlanarAudio =>
  two(take(seconds, together(...waves)))

/** A tone whose power is known, and noise that lies so far under it from 2.2 to 11.2 kHz, where three eighths of white noise lie. */
const UNDER = tone(220, 0.2)
const noiseAt = (db: number): Wave => hiss(0.2 * Math.sqrt((3 / 2) * (24 / 9) * 10 ** (db / 10)))

describe('a noise that stands still', () => {
  it('is found in every two seconds it is in, with how far it lies under the whole', () => {
    const { of, noises } = looked(inTwo(10, UNDER, noiseAt(-15)))
    expect(of).toBe(9)
    expect(noises.map(({ atSec }) => atSec)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8])
    // What is there nine tenths of the time is a little less than the mean of it.
    for (const { over } of noises) {
      expect(over).toBeLessThan(-15)
      expect(over).toBeGreaterThan(-16.5)
    }
  })

  it('is there while it lasts and is not when it lies 27 dB under the rest', () => {
    const some = (...more: readonly Wave[]) =>
      looked(inTwo(10, UNDER, first(5, noiseAt(-15)), ...more)).noises.map(({ atSec }) => atSec)
    expect(some()).toEqual([0, 1, 2, 3])
    // In the two seconds in which it gets softer it does not stand still.
    expect(some(noiseAt(-25))).toEqual([0, 1, 2, 3, 5, 6, 7, 8])
    expect(some(noiseAt(-28))).toEqual([0, 1, 2, 3])
  })

  it('is looked at only where there is enough of it to be told', () => {
    // There all through and never noticed, and noticed for a third of it and gone.
    expect(looked(inTwo(10, UNDER, noiseAt(-22)))).toEqual({ of: 9, noises: [] })
    expect(looked(inTwo(10, UNDER, first(4, noiseAt(-15))))).toEqual({ of: 9, noises: [] })
    // There all through, and noticed for two of nineteen times or for four.
    const louder = (sec: number) => looked(inTwo(20, UNDER, noiseAt(-22), first(sec, noiseAt(-15))))
    expect(louder(3)).toEqual({ of: 19, noises: [] })
    expect(louder(5).noises.length).toBeGreaterThan(15)
  })

  it('is no chord that is held, however bright, and is told beside one', () => {
    expect(looked(inTwo(6, UNDER, bright(0.05))).noises).toEqual([])
    // A tone in the middle of it takes its own third of an octave away and no other.
    const [beside] = looked(inTwo(4, UNDER, noiseAt(-15), tone(5000, 0.1))).noises
    expect(beside.bands).toHaveLength(6)
    expect(looked(inTwo(4, UNDER, noiseAt(-15))).noises[0].bands).toHaveLength(7)
  })

  it('is nothing that is struck, however fast', () => {
    for (const often of [2, 4, 8]) {
      expect(looked(inTwo(6, UNDER, struck(0.4, often))).noises).toEqual([])
    }
    // One look is made in every 8192 frames. Strokes that ring into each other come twice in that time: each look would see the same of one.
    expect(looked(inTwo(6, UNDER, struck(0.4, 48_000 / 4096, 24))).noises).toEqual([])
  })

  it('is looked for in no silence, and in nothing that is shorter than two seconds', () => {
    expect(looked(inTwo(6, () => 0))).toEqual({ of: 0, noises: [] })
    expect(looked(inTwo(1.5, UNDER, noiseAt(-15)))).toEqual({ of: 0, noises: [] })
    expect(looked(inTwo(0, UNDER))).toEqual({ of: 0, noises: [] })
    // What is as good as silent for some seconds is no part of the piece that could have it.
    const [noise, faint] = [noiseAt(-15), hiss(0.0005)]
    const last = (at: number) => (at > 6 ? noise(at) + UNDER(at) : faint())
    expect(looked(inTwo(10, last)).of).toBeLessThan(6)
  })
})

// --- In a piece --------------------------------------------------------------------

const held = (id: string, role: Role, wave: () => Wave) =>
  recording(id, { seconds: 16, takes: () => Promise.resolve([take(16, wave())]) }, { role })

/** A chord that is struck on each beat of 120 BPM and dies away. */
const keys = (gain: number): Wave => {
  const chord = together(...[220, 262, 330].map((hz) => tone(hz, gain)))
  return (sec) => chord(sec) * Math.exp(-(sec % 0.5) / 0.2)
}

/** Noise that swells by so many dB and dies down again in every second, as brushes that go round do. */
const stirred = (gain: number, swells = 7.5): Wave => {
  const noise = hiss(gain)
  return (sec) => noise() * 10 ** ((swells * (Math.sin(Math.PI * sec) ** 2 - 1)) / 20)
}

/** What is struck and dies away for seconds, and whether it rings on when it is struck again. */
const cymbal = (id: string, ringsOn: boolean) => {
  const noise = hiss(0.3)
  const takes = [take(4, (sec) => noise() * Math.exp(-sec / 1.5))]
  return recording(
    id,
    { seconds: 4, ringsOn, takes: () => Promise.resolve(takes) },
    { role: 'hats' },
  )
}

const reporter = new Reporter(
  cymbal('ride', true),
  cymbal('noisy hats', false),
  held('hum', 'lead', () => tone(220, 0.2)),
  held('rain', 'texture', () => hiss(0.2)),
  held('more rain', 'texture', () => together(hiss(0.2), tone(60, 0.05))),
  held('bright', 'pad', () => bright(0.05)),
  held('hats', 'hats', () => struck(0.4, 4)),
  held('fast hats', 'hats', () => struck(0.4, 10)),
  held('keys', 'chords', () => keys(0.2)),
  held('noisy keys', 'chords', () => together(keys(0.2), hiss(0.12))),
  held('hardly noisy keys', 'chords', () => together(keys(0.2), hiss(0.0008))),
  held('noisy drums', 'drums', () => together(keys(0.2), hiss(0.12))),
  held('brushes', 'drums', () => stirred(0.2)),
  {
    ...held('engine', 'drums', () => together(keys(0.2), hiss(0.12))),
    made: { as: 'sound effect', ofRecordings: false },
  },
  // A hiss is never quite even. This one goes up and down by a little more than most.
  held('uneven drums', 'drums', () => together(keys(0.2), stirred(0.12, 4))),
  // They are stirred for the first of its sixteen seconds, and what is left is what came with them.
  held('put down', 'drums', () => {
    const [round, still] = [stirred(0.2), hiss(0.12)]
    return (sec) => (sec < 3 ? round(sec) : still())
  }),
)

/** A tone all through and what else is held in it, in sections of two bars, which are four seconds. */
const over = (parts: JsonObject, form = 'A A', more: JsonObject = {}): JsonObject => {
  const play = Object.fromEntries(['hum', ...Object.keys(parts)].map((name) => [name, HOLD]))
  return {
    ...{ tempo: 120, feel: STRICT, parts: { hum: 'hum', ...parts } },
    sections: { A: { bars: 2, play }, B: { bars: 2, play: { hum: HOLD } } },
    ...{ form, ...more },
  }
}
const HOLD = { hold: true }

const noiseIn = ({ report }: Pick<Made, 'report'>): Remark | undefined => {
  const found = report.remarks.filter(({ code }) => code === 'held_noise')
  expect(found.length).toBeLessThan(2)
  return found[0]
}
const saidOf = async (document: JsonObject): Promise<string | undefined> =>
  noiseIn(await reporter.of(document))?.said

/** Rain that lies about 12 dB under a tone where an ear is keen. */
const RAIN = { sound: 'rain', level: 6 }

describe('a piece with a noise that never moves', () => {
  it('is told once which part it is, how much of the piece has it and how far under the rest', async () => {
    const made = await reporter.of(over({ rain: RAIN }))
    const said = noiseIn(made)
    expect(said?.parts).toEqual(['rain'])
    expect(said?.said).toMatch(
      /^"rain" holds a noise that stands still under 100% of the piece, 1\d(\.\d)? dB under the whole mix where it is plainest: play "rain" in no more than a third of the piece, or turn it down to a "level" of -?\d+$/,
    )
    expect(said?.at?.length).toBeGreaterThan(0)
    expect((await reporter.of(made.document)).report).toEqual(made.report)
  })

  it('has none of it any more in a third of the piece, or turned down as far as it says', async () => {
    const made = await reporter.of(over({ rain: RAIN }, 'A A A A'))
    const level = Number(/a "level" of (-?\d+)/.exec(noiseIn(made)?.said ?? '')?.[1])
    const softer = await reporter.changed(made.document, { parts: { rain: { level } } })
    expect(noiseIn(softer)).toBeUndefined()
    const third = await reporter.changed(made.document, { form: 'A B B' })
    expect(noiseIn(third)).toBeUndefined()
    const half = await reporter.changed(made.document, { form: 'A B' })
    expect(noiseIn(half)).toBeDefined()
  })

  it('is told to clean a take that has a noise in it, and is none any more once that is done', async () => {
    // What takes the noise out hears it for some seconds first.
    const made = await reporter.of(over({ keys: { sound: 'noisy keys', level: 6 } }, 'A A A A'))
    const said = noiseIn(made)
    expect(said?.parts).toEqual(['keys'])
    expect(said?.said).toMatch(/: \{.*\} at the start of the "effects" of "keys" takes it out, /)
    const effect = JSON.parse(/\{.*\}/.exec(said?.said ?? '')?.[0] ?? 'null') as JsonValue
    const clean = await reporter.changed(made.document, { parts: { keys: { effects: [effect] } } })
    expect(noiseIn(clean)).toBeUndefined()
  })

  it('is told which effect of a part makes it, and is none any more once that is off', async () => {
    const by = (level: number): JsonObject => ({
      keys: { sound: 'keys', effects: [{ device: 'radio', params: { static: level } }] },
    })
    const made = await reporter.of(over(by(1)))
    const said = noiseIn(made)
    expect(said?.parts).toEqual(['keys'])
    expect(said?.said).toMatch(/: "static" at 0 in the "radio" of "keys" takes it out$/)
    expect(noiseIn(await reporter.changed(made.document, { parts: by(0) }))).toBeUndefined()
  })

  it('is told to let go of rain, and not to clean the tape that it goes through', async () => {
    const said = await saidOf(over({ rain: { ...RAIN, effects: [{ device: 'tape' }] } }))
    expect(said).toMatch(/: play "rain" in no more than a third of the piece, /)
    expect(said).not.toMatch(/hiss/)
  })

  it('is told all parts that hold it, the stronger first', async () => {
    // As they were made the softer one has a little more of it.
    const parts = { soft: { sound: 'rain', level: 8 }, loud: { sound: 'more rain', level: 10 } }
    const said = noiseIn(await reporter.of(over(parts)))
    expect(said?.parts).toEqual(['loud', 'soft'])
    expect(said?.said).toMatch(
      /^"loud" and "soft" hold a noise that .*: play "loud" in .* of -?\d+, and play "soft" in .* of -?\d+$/,
    )
  })

  it('is told both where one holds it after the other, and not the hats that are as full up there', async () => {
    const rain = { first: RAIN, then: { sound: 'more rain', level: 6 } }
    const parts = { hum: 'hum', hats: { sound: 'fast hats', level: -5 }, ...rain }
    const play = { hum: HOLD, hats: HOLD }
    const sections = {
      A: { bars: 2, play: { ...play, first: HOLD } },
      B: { bars: 2, play: { ...play, then: HOLD } },
    }
    const said = noiseIn(await reporter.of({ ...over({}), parts, sections, form: 'A B' }))
    expect(new Set(said?.parts)).toEqual(new Set(['first', 'then']))
  })

  it('is told of a part where that has it, and not where another has more for a while', async () => {
    // Rain opens the piece and goes, which is let be. A take with a noise in it is heard after that.
    const noisy = { sound: 'noisy keys', level: 6 }
    const parts = { hum: 'hum', rain: { sound: 'rain', level: 14 }, keys: noisy }
    const sections = {
      A: { bars: 2, play: { hum: HOLD, rain: HOLD, keys: HOLD }, moves: { 'keys.level': -40 } },
      B: { bars: 2, play: { hum: HOLD, keys: HOLD } },
    }
    const form = 'A B B B B B B B'
    const both = noiseIn(await reporter.of({ ...over({}), parts, sections, form }))
    const alone = noiseIn(await reporter.of({ ...over({}), parts, sections, form: 'B B B B' }))
    const under = (its?: Remark): number => Number(/([\d.]+) dB under/.exec(its?.said ?? '')?.[1])
    expect(both?.parts).toEqual(['keys'])
    expect(under(both)).toBeCloseTo(under(alone), 0)
    expect(both?.said).toMatch(/ under 8\d% of the piece, /)
    // The rain is over after four seconds.
    for (const { seconds } of both?.at ?? []) expect(seconds).toBeGreaterThan(2.9)
  })

  it('is told of a noise that no part has, and which effect behind them makes it', async () => {
    const radio = (level: number): JsonValue => [{ device: 'radio', params: { static: level } }]
    const by = (level: number): JsonObject => ({ mix: { effects: radio(level) } })
    const made = await reporter.of(over({}, 'A A', by(1)))
    const said = noiseIn(made)
    expect(said?.parts).toBeUndefined()
    expect(said?.said).toMatch(
      /^a noise that is in no part stands still under \d+% of the piece, \d+(\.\d)? dB under .*: "static" at 0 in the "radio" of the mix takes it out$/,
    )
    expect(noiseIn(await reporter.changed(made.document, by(0)))).toBeUndefined()
    // As well where it is one of a group, or of a space that a part is sent to.
    const group = { keys: { sound: 'keys', group: 'all' } }
    const groups = { all: { effects: radio(1) } }
    expect(await saidOf(over(group, 'A A', { groups }))).toMatch(
      /^a noise that is in no part .* "radio" of the group "all" takes it out$/,
    )
    const sent = { keys: { sound: 'keys', send: { hall: 0 } } }
    const spaces = { hall: { device: 'hall-reverb', effects: radio(1) } }
    expect(await saidOf(over(sent, 'A A', { spaces }))).toMatch(
      /^a noise that is in no part .* "radio" of the space "hall" takes it out$/,
    )
  })

  it('is of no part that has next to nothing of it, where what is behind the parts makes a noise of that', async () => {
    const params = { type: 'High shelf', frequency: 1500, gain: 15 }
    const mix = { effects: [1, 2, 3].map(() => ({ device: 'filter', params })) }
    const keyed = over({ keys: { sound: 'hardly noisy keys', level: 6 } }, 'A A', { mix })
    expect(await saidOf(keyed)).toMatch(
      /^a noise that is in no part .*: an effect of a group, a space or the mix makes it$/,
    )
  })

  it('is told the part of a noise that what is behind the parts makes louder', async () => {
    const soft = over({ rain: { ...RAIN, level: -8 } })
    expect(await saidOf(soft)).toBeUndefined()
    const params = { type: 'High shelf', frequency: 1500, gain: 15 }
    const mix = { effects: [{ device: 'filter', params }] }
    expect(await saidOf({ ...soft, mix })).toMatch(/^"rain" holds a noise that /)
  })

  it('is told nothing of what only looks like it', async () => {
    expect(await saidOf(over({ pad: { sound: 'bright', level: 6 } }))).toBeUndefined()
    expect(await saidOf(over({ hats: { sound: 'hats', level: 6 } }))).toBeUndefined()
    expect(await saidOf(over({ rain: { ...RAIN, level: -10 } }))).toBeUndefined()
    // Rain that opens the piece, and is over after a quarter of it.
    expect(await saidOf(over({ rain: RAIN }, 'A B B B'))).toBeUndefined()
  })

  it('is told nothing of the breath of an instrument: that is what it sounds like', async () => {
    const pipe = (role: Role, level: number, more: JsonObject = {}): JsonObject => ({
      pipe: { sound: 'flute', preset: 'Bent from below', role, level, ...more },
    })
    const played = (parts: JsonObject, more: JsonObject = {}): JsonObject => ({
      ...over(parts),
      sections: { A: { bars: 2, play: { hum: HOLD, pipe: 'A4:4 | B4:4', ...more } } },
    })
    expect(await saidOf(played(pipe('texture', 20)))).toMatch(/^"pipe" holds a noise that /)
    expect(await saidOf(played(pipe('lead', 6)))).toBeUndefined()
    // What an effect adds to it is no breath.
    const effects = [{ device: 'radio', params: { static: 1 } }]
    expect(await saidOf(played(pipe('lead', 6, { effects })))).toMatch(
      /^"pipe" holds a noise .*: "static" at 0 in the "radio" of "pipe" takes it out$/,
    )
    // Rain beside it is told by itself, where it is noticed without the breath.
    const beside = (level: number): JsonObject => {
      const parts = { ...pipe('lead', 6), rain: { ...RAIN, level } }
      return played(parts, { rain: HOLD })
    }
    expect(noiseIn(await reporter.of(beside(14)))?.parts).toEqual(['rain'])
    expect(await saidOf(beside(6))).toBeUndefined()
  })

  it('is told nothing of brushes that go round, and is told of the hiss in a drum', async () => {
    expect(await saidOf(over({ drums: { sound: 'brushes', level: 6 } }))).toBeUndefined()
    // The same as rain is what stands still under all of it, and in a take of anything else it came with that.
    const rain = { sound: 'brushes', role: 'texture', level: 20 }
    expect(await saidOf(over({ rain }))).toMatch(/^"rain" holds a noise that /)
    const take = { sound: 'brushes', role: 'chords', level: 12 }
    expect(await saidOf(over({ take }))).toMatch(/^"take" holds a noise .*"de-noise"/)
    for (const sound of ['noisy drums', 'uneven drums', 'put down']) {
      expect(await saidOf(over({ drums: { sound, level: 6 } }, 'A A A A'))).toMatch(
        /^"drums" holds a noise .* at the start of the "effects" of "drums" takes it out, or another recording$/,
      )
    }
    const engine = await saidOf(over({ drums: { sound: 'engine', level: 6 } }, 'A A A A'))
    expect(engine).toMatch(/ takes it out, or another sound effect$/)
  })

  it('is told nothing of a cymbal that rings on under its strokes: that is its wash', async () => {
    const struckBy = (sound: string, more: JsonObject = {}): JsonObject => {
      const play = { hum: HOLD, ride: { steps: 'x.x.x.x.x.x.x.x.' } }
      return { ...over({ ride: { sound, level: 6, ...more } }), sections: { A: { bars: 2, play } } }
    }
    expect(await saidOf(struckBy('ride'))).toBeUndefined()
    // What its next stroke cuts off has no wash. A noise that is always there came with it.
    expect(await saidOf(struckBy('noisy hats'))).toMatch(/^"ride" holds a noise .*"de-noise"/)
    // What an effect adds to it is no wash.
    const by = (level: number): JsonObject => ({
      effects: [{ device: 'radio', params: { static: level } }],
    })
    expect(await saidOf(struckBy('ride', by(1)))).toMatch(
      /^"ride" holds a noise .*: "static" at 0 in the "radio" of "ride" takes it out$/,
    )
    expect(await saidOf(struckBy('ride', by(0)))).toBeUndefined()
  })

  it('is told nothing of one that is made of nothing else: there it is what one came to hear', async () => {
    const parts = { rain: RAIN, more: { sound: 'more rain' } }
    const alone = { A: { bars: 4, play: { rain: HOLD, more: HOLD } } }
    expect(await saidOf(over(parts))).toBeDefined()
    expect(
      await saidOf({ tempo: 120, feel: STRICT, parts, sections: alone, form: 'A' }),
    ).toBeUndefined()
  })

  it('is no piece: of a sound from anywhere nothing is said, for rain can be all it is', async () => {
    const { rendered } = await reporter.of(over({ rain: RAIN }))
    const { report } = await reportSound('A sound', { audio: rendered.audio })
    expect(noiseIn({ report })).toBeUndefined()
  })
})
