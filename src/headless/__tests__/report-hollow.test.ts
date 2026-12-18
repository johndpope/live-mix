// How deep the hole is between the strokes of a groove. The chords here are one
// tone that falls by 3 dB with each sixteenth, and nothing else lies between
// 250 and 2500 Hz but what a test adds to them. So how deep the hole is, and
// where, is counted off the figure: the longest rest is from the seventh
// sixteenth of the first bar to the third of the second, and the last two before
// that stroke lie ten steps and more behind the one before.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { setAssetReader } from '../../dsp/assets'
import { BANDS } from '../piece/bands'
import { type PartSound } from '../piece/format'
import { type Role } from '../piece/roles'
import { inline, type Workers } from '../jobs'
import { type Remark, type Report, reportPiece, reportText, type SectionReport } from '../report'
import { addStrength, MIDDLE, sharesIn, strengthIn, strengthOf } from '../report/strength'
import { recording, STRICT, take, tone } from './piece-support'
import { Reporter } from './report-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 60_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

/** A sixteenth at 120 BPM, in seconds, and how far a chord falls in each, in dB. */
const STEP = 0.125
const FALL = 3
/** Two bars that go round, with six strokes. */
const FIGURE = 'x..x..x......... ..x...x...x.....'

/** A short sound with no edge to it. */
const knock = (hz: number, seconds: number): PlanarAudio => {
  const at = tone(hz, 0.4)
  return take(seconds, (sec) => at(sec) * Math.sin((Math.PI * sec) / seconds) ** 2)
}
const struck = (id: string, audio: PlanarAudio, role: Role): PartSound =>
  recording(
    id,
    { seconds: audio.channels[0].length / audio.sampleRate, takes: () => Promise.resolve([audio]) },
    { role },
  )
/** A tone that lasts for as long as it is held, in the place of a pad. */
const held = (id: string, hz: number): PartSound =>
  recording(
    id,
    { seconds: 32, note: 60, takes: () => Promise.resolve([take(32, tone(hz, 0.2))]) },
    { role: 'pad' },
  )

const reporter = new Reporter(
  struck(
    'stab',
    take(2, (sec) => tone(700, 0.3)(sec) * 10 ** ((-FALL * sec) / STEP / 20)),
    'chords',
  ),
  struck('knock', knock(700, 0.1), 'chords'),
  struck('thud', knock(60, 0.06), 'kick'),
  struck('tick', knock(9000, 0.02), 'percussion'),
  ...[held('held', 1000), held('high', 6300)],
  recording(
    'ride',
    {
      ...{ seconds: 2, isCymbal: true, ringsOn: true },
      takes: () => Promise.resolve([take(2, (sec) => tone(1300, 0.3)(sec) * 10 ** (-sec / 2))]),
    },
    { role: 'hats' },
  ),
)

/** The chords of a row, each of which rings on for two seconds, or a tune in the same rhythm. */
const ringing = (row: string, tones: readonly string[] = ['C4', 'E4', 'G4']): JsonObject => ({
  notes: [...row.replace(/ /g, '')].flatMap((sign, step) =>
    sign === 'x' ? tones.map((note) => [step / 4, 4, note, 90]) : [],
  ),
})

/** A left hand in that figure for sixteen bars, which lets no stroke of it go before the next one. */
const heldTo = (tones: readonly string[]): JsonObject => {
  const row = [...FIGURE.repeat(8).replace(/ /g, '')]
  const strokes = row.flatMap((sign, step) => (sign === 'x' ? [step] : []))
  return {
    notes: strokes.flatMap((step, n) =>
      tones.map((note) => [step / 4, ((strokes[n + 1] ?? row.length) - step) / 4, note, 90]),
    ),
  }
}

/** What plays in so many bars of a groove: chords, a beat, somebody who moves over them and somebody who holds. */
const plays = (bars: number, more: JsonObject = {}): JsonObject => ({
  keys: ringing(FIGURE.repeat(bars / 2)),
  ...{ kick: { steps: 'x...x...x...x...' }, shaker: { steps: 'xxxxxxxxxxxxxxxx' } },
  ...{ pad: `C4:${bars * 4}`, ...more },
})

/** Such a groove, with somebody who holds so far from where a pad lies. */
const groove = (level: number, bars = 16, more: JsonObject = {}): JsonObject => ({
  ...{ tempo: 120, feel: STRICT, mix: { loudness: -24 } },
  parts: { keys: 'stab', kick: 'thud', shaker: 'tick', pad: { sound: 'held', level } },
  sections: { A: { bars, chords: 'C', play: plays(bars, more) } },
})

/** The same with a ride on every beat, which rings on under its next stroke, or in other steps. */
const withRide = (
  { parts, sections, ...document }: JsonObject,
  level: number,
  steps = 'x...x...x...x...',
): JsonObject => {
  const { A } = sections as { A: JsonObject }
  const play = { ...(A.play as JsonObject), ride: { steps } }
  return {
    ...document,
    parts: { ...(parts as JsonObject), ride: { sound: 'ride', level } },
    sections: { A: { ...A, play } },
  }
}

const of = async (document: JsonObject): Promise<Report> => (await reporter.of(document)).report

const saidIn = ({ remarks }: Report, code: Remark['code']): Remark | undefined =>
  remarks.find((its) => its.code === code)

const holesIn = ({ piece }: Report): SectionReport['hole'][] =>
  (piece?.sections ?? []).map(({ hole }) => hole)

const deepIn = (report: Report): number => holesIn(report)[0]?.deep ?? NaN

/** Eight bars in which nobody holds, and eight in which somebody does. */
const inForm = (form: string, more: JsonObject = {}): JsonObject => {
  const { sections, ...document } = groove(0, 8)
  const { A } = sections as { A: JsonObject }
  const filled = { like: 'A', play: { pad: plays(8).pad } }
  const open = { ...A, play: plays(8, { pad: 'off', ...more }) }
  return { ...document, sections: { A: open, B: filled }, form }
}

describe('how strong a band of a sound is', () => {
  it('is the power of a tone in it at each moment, and next to nothing of one outside', () => {
    const at = (hz: number): number[] => {
      const { channels, sampleRate } = take(1, (sec) => (sec < 0.5 ? tone(hz, 0.5)(sec) : 0))
      const strength = strengthIn({ channels: [channels[0], channels[0]], sampleRate }, [250, 2500])
      return [strength.length, strength[60], strength[110]]
    }
    const [steps, inside, after] = at(800)
    expect(steps).toBe(200)
    // Half of its height squared in each of two channels, to half a dB.
    expect(10 * Math.log10(inside / 0.25)).toBeCloseTo(0, 0)
    expect(after).toBeLessThan(1e-9)
    // Two octaves under the band and two over it are down by 40 dB and more.
    for (const hz of [62.5, 10_000]) expect(at(hz)[1]).toBeLessThan(0.25 * 10 ** -4)
  })

  it('is added where a part plays, and at the start of what goes round for what rings past its end', () => {
    const made = { audio: take(0.1, tone(800, 0.5)) }
    const rows = { part: { sounds: [{ at: 0.95 * 48_000, key: 'one', made }] } }
    const sumOf = (goesRound: { readonly lap?: number }): Float32Array => {
      const sum = new Float32Array(200)
      // Half of its height in the last tenth of a second, and all of it in the others.
      const gains = Array.from({ length: 10 }, (_, row) => (row === 9 ? 0.25 : 1))
      const part = rows as unknown as Parameters<typeof addStrength>[1]
      addStrength(sum, part, MIDDLE, gains, { sampleRate: 48_000, ...goesRound })
      return sum
    }
    const [once, round] = [sumOf({}), sumOf({ lap: 48_000 })]
    expect([once[180], once[5]]).toEqual([0, 0])
    expect(round[180]).toBe(0)
    expect(round[5] / once[198]).toBeCloseTo(4, 0)
  })

  it('counts what the spaces of a part give back of it', () => {
    const rows = (power: number): Float32Array => new Float32Array(4 * BANDS).fill(power)
    const strength = (wet: number): number =>
      strengthOf({ bands: rows(1), wet: rows(wet) }, sharesIn([250, 2500]), 0, 0.4)
    expect(strength(2) / strength(0)).toBeCloseTo(3, 5)
  })
})

describe('the hole between the strokes of a groove', () => {
  it('is as deep as what is left there, and lies where the longest rest ends', async () => {
    const [alone, soft, loud] = [
      await of(groove(-40, 4)),
      await of(groove(-8, 4)),
      await of(groove(-2, 4)),
    ].map(deepIn)
    expect(holesIn(await of(groove(-40, 4)))).toMatchObject([{ bar: 2, beat: 1 }])
    // The tails of two strokes meet there, in step or not, so ten times 3 dB are not met to the tenth.
    expect(alone).toBeGreaterThan(10 * FALL - 2)
    expect(alone).toBeLessThan(10 * FALL + 3)
    // What is left and who holds, beside the strokes, and then four times as much of who holds.
    const [left, both] = [10 ** (-alone / 10), 10 ** (soft / 10)]
    const holds = (1 - both * left) / (both - 1)
    expect(loud).toBeCloseTo(10 * Math.log10((1 + 4 * holds) / (left + 4 * holds)), 0)
  })

  it('is no deeper than 60 dB, where nothing at all is left', async () => {
    const { parts, ...document } = groove(0, 4, { pad: 'off', shaker: 'off' })
    const knocks = { ...(parts as JsonObject), keys: 'knock' }
    expect(deepIn(await of({ ...document, parts: knocks }))).toBe(60)
  })

  it('is looked for in the bars of one metre at a time', async () => {
    const { sections, ...document } = groove(-40, 5)
    const { A } = sections as { A: JsonObject }
    const inThree = {
      ...{ keys: ringing('x..x..x.....'.repeat(4)), pad: 'C4:12' },
      ...{ kick: { steps: 'x...x...x...' }, shaker: { steps: 'xxxxxxxxxxxx' } },
    }
    const B = { ...A, bars: 4, meter: '3/4', play: inThree }
    const keys = ringing(
      FIGURE.repeat(3)
        .replace(/ /g, '')
        .slice(0, 5 * 16),
    )
    const { play } = A
    const five = { ...A, play: { ...(play as JsonObject), keys } }
    const holes = holesIn(await of({ ...document, sections: { A: five, B }, form: 'A B' }))
    // Six steps lie between the last stroke of a bar in three and the next one, of which the last two are the emptiest.
    expect(holes).toMatchObject([{ bar: 2, beat: 1 }, { beat: 3.5 }])
    for (const hole of holes) expect(hole?.deep).toBeGreaterThan(10)
  })

  it('is two sixteenths long, and after the last one of a round comes the first of the next', async () => {
    // Each chord is held up to the next one, and the last of the round for half as long: the last
    // sixteenth is empty, and the first one is not.
    const notes = Array.from({ length: 32 }, (_, stroke) => stroke / 2).flatMap((beat) =>
      ['C4', 'E4', 'G4'].map((note) => [beat, beat % 8 === 7.5 ? 0.25 : 0.5, note, 90]),
    )
    const { parts, ...document } = groove(-40, 4, { keys: { notes } })
    const keys = { sound: 'held', role: 'chords' }
    const deep = deepIn(await of({ ...document, parts: { ...(parts as JsonObject), keys } }))
    expect(deep).toBeLessThan(6)
  })

  it('is told where a figure of chords goes round with the drums, and nowhere else', async () => {
    const tune = { keys: ringing(FIGURE.repeat(2), ['C4']) }
    for (const more of [{ kick: 'off' }, tune]) {
      expect(holesIn(await of(groove(-40, 4, more)))).toEqual([undefined])
    }
    // The chords go on where the kick rests, and nothing goes round there. One chord in two bars is no figure.
    const { sections, parts, ...document } = groove(-40, 4)
    const slow = { keys: ringing('x............... ................'.repeat(2)) }
    const others = { B: { like: 'A', play: { kick: 'off' } }, C: { like: 'A', play: slow } }
    const rests = { sections: { ...(sections as JsonObject), ...others }, form: 'A B C' }
    expect(holesIn(await of({ ...document, parts, ...rests }))).toMatchObject([
      { bar: 2, beat: 1 },
      undefined,
      undefined,
    ])
    // Another one plays chords as they come. The two together have no figure, and the first still has.
    const strokes = [0, 3.25, 5.5, 9.75, 14.5].flatMap((beat) =>
      ['C4', 'E4', 'G4'].map((note) => [beat, 0.5, note, 90]),
    )
    const loose = { sound: 'held', role: 'chords', level: -40 }
    const { A } = sections as { A: JsonObject }
    const both = { sections: { A: { ...A, play: plays(4, { loose: { notes: strokes } }) } } }
    expect(
      holesIn(await of({ ...document, parts: { ...(parts as JsonObject), loose }, ...both })),
    ).toMatchObject([{ bar: 2, beat: 1 }])
  })

  it('is measured in a groove alone, since every other piece can be reported on without it', async () => {
    const measured = async (more: JsonObject): Promise<unknown[]> => {
      const { rendered, document } = await reporter.of(groove(-40, 4, more))
      const asked: unknown[] = []
      const workers: Workers = {
        width: 1,
        run: (name, input, run) => {
          if (name === 'measure') asked.push('middle' in input && input.middle)
          return inline.run(name, input, run)
        },
      }
      await reportPiece(rendered, document, { workers })
      return asked
    }
    expect(await measured({})).toEqual([true])
    expect(await measured({ kick: 'off' })).toEqual([false])
    expect(await measured({ keys: ringing(FIGURE.repeat(2), ['C4']) })).toEqual([false])
  })

  it('is said from 10 dB on, with a level for whoever holds there, which fills it', async () => {
    const made = await reporter.of(groove(-4))
    expect(deepIn(made.report)).toBeGreaterThan(10)
    expect(saidIn(made.report, 'hollow')).toMatchObject({
      parts: ['keys'],
      at: [{ seconds: 0, lasts: 32 }],
      sections: ['A'],
    })
    const said = saidIn(made.report, 'hollow')?.said ?? ''
    expect(said).toMatch(
      /^between the strokes of "keys" what lies from 250 to 2500 Hz falls by 10 dB for two sixteenths or longer, in every two bars from beat 1 of the second, and so in 16 bars: unless that is the point, turn up "pad", which holds there and is too soft, to a "level" of -?\d$/,
    )
    expect(reportText(made.report)).toContain(
      '\nbetween the strokes of the chords 250 to 2500 Hz falls, in dB: A 10\n',
    )
    const level = Number(/"level" of (-?\d+)/.exec(said)?.[1])
    const filled = (await reporter.changed(made.document, { parts: { pad: { level } } })).report
    expect(saidIn(filled, 'hollow')).toBeUndefined()
    // It falls by 8 dB then, and by less for a level that is a whole number.
    expect(deepIn(filled)).toBeLessThan(8.1)
    expect(deepIn(filled)).toBeGreaterThan(7)

    const less = (await reporter.changed(made.document, { parts: { pad: { level: -3 } } })).report
    expect(deepIn(less)).toBeLessThan(10)
    expect(saidIn(less, 'hollow')).toBeUndefined()
  })

  it('is as deep where a ride rings on between the strokes, which is said to be left out of it', async () => {
    const [under, without] = [await of(withRide(groove(-4), 3)), await of(groove(-4))]
    expect(deepIn(under)).toBeCloseTo(deepIn(without), 0)
    const [said, before] = [under, without].map((its) => saidIn(its, 'hollow')?.said)
    expect(said).toBe(before?.replace('2500 Hz falls', '2500 Hz beside the cymbals falls'))
  })

  it.each<[string, JsonObject]>([
    ['nothing holds', {}],
    ['a room gives back the chords', { send: { hall: 0 } }],
  ])('is as deep under a ride that is louder than all of the rest where %s', async (_, sent) => {
    const { parts, ...document } = groove(-40, 4)
    const keys = { sound: 'stab', ...sent }
    const spaces = { hall: { device: 'plate-reverb', params: { decay: 0.6 } } }
    const open = { ...document, spaces, parts: { ...(parts as JsonObject), keys } }
    const [under, without] = [await of(withRide(open, 9)), await of(open)].map(deepIn)
    expect(Math.abs(under - without)).toBeLessThan(2)
  })

  it('is about as deep under a ride where the last limiter holds the strokes down', async () => {
    // It takes nothing off what lies between them, so in the finished sound that is some dB less far under them.
    const open = { ...groove(-40, 4), mix: { loudness: -14 } }
    const [under, without] = [await of(withRide(open, 3)), await of(open)].map(deepIn)
    expect(Math.abs(under - without)).toBeLessThan(4)
  })

  it('is measured in the finished sound as soon as no cymbal rings any more', async () => {
    const open = { ...groove(-40), mix: { loudness: -14 } }
    const crash = await of(withRide(open, 3, 'x'.padEnd(256, '.')))
    expect(deepIn(crash)).toBeCloseTo(deepIn(await of(open)), 0)
  })

  it('is as deep under the ride of a kit, whose other drums fill what they strike', async () => {
    const { parts, sections, ...document } = groove(-40, 4)
    const { A } = sections as { A: JsonObject }
    const under = async (steps: JsonObject): Promise<number> => {
      const play = { ...(A.play as JsonObject), drums: { steps } }
      const all = { ...(parts as JsonObject), drums: 'club-kit' }
      return deepIn(await of({ ...document, parts: all, sections: { A: { ...A, play } } }))
    }
    const [kick, ride] = ['x...x...x...x...', 'xxxxxxxxxxxxxxxx']
    const without = await under({ kick })
    expect(without).toBeGreaterThan(20)
    expect(Math.abs((await under({ kick, ride })) - without)).toBeLessThan(2)
    expect(await under({ kick, ride, clap: ride })).toBeLessThan(10)
  })

  it('is said of sixteen bars wherever they lie, and not of eight', async () => {
    expect(saidIn(await of(inForm('A B A B')), 'hollow')?.at).toMatchObject([
      { seconds: 0, lasts: 16 },
      { seconds: 32, lasts: 16 },
    ])
    expect(saidIn(await of(inForm('A B')), 'hollow')).toBeUndefined()
  })

  it.each<[string, string, JsonObject]>([
    ['of a dance in three', '....x...x...', { meter: '3/4' }],
    ['of a pulse, as in a march', '....x.......x...', {}],
    ['that come three times in two bars', 'x..x..............x.............', {}],
  ])('is a figure and no more between chords %s', async (_, row, piece) => {
    // Whoever plays these leaves the rest of the bar open, and nobody has to fill it.
    const steps = piece.meter ? 12 : 16
    const { sections, ...document } = groove(-40, 16, {
      keys: ringing(row.repeat((16 * steps) / row.length)),
      ...{ kick: { steps: 'x...'.repeat(steps / 4) }, shaker: 'off', pad: 'off' },
    })
    const report = await of({ ...document, ...piece, sections })
    expect(deepIn(report)).toBeGreaterThan(12)
    expect(report.remarks.filter(({ code }) => code === 'hollow' || code === 'bare')).toEqual([])
  })

  it('finds a hole wherever it begins, also where that is in the middle of eight bars', async () => {
    // Four rounds are looked at together, and two that are filled lift the middle of the four.
    const { sections, ...document } = groove(-8, 8)
    const { A } = sections as { A: JsonObject }
    const filled = { ...A, bars: 4, play: plays(4), moves: { 'pad.level': 12 } }
    const found = saidIn(
      await of({ ...document, sections: { A, B: filled }, form: 'B A A B' }),
      'hollow',
    )
    expect(found?.at).toMatchObject([
      { seconds: 8, lasts: 16 },
      { seconds: 24, lasts: 16 },
    ])
  })

  it('names somebody who holds a chord where nobody does in the middle, and who fills it', async () => {
    const made = await reporter.of(groove(0))
    const high = { parts: { pad: { sound: 'high' } } }
    const hollow = await reporter.changed(made.document, high)
    const said = saidIn(hollow.report, 'hollow')?.said ?? ''
    const [part, play] = [...said.matchAll(/\{.*?\}/g)].map(
      ([json]) => JSON.parse(json) as JsonObject,
    )
    expect(part.sound).toBe('choir')
    const change = { parts: { bed: part }, sections: { A: { play: { bed: play } } } }
    const filled = (await reporter.changed(hollow.document, change)).report
    expect(saidIn(filled, 'hollow')).toBeUndefined()
    expect(deepIn(filled)).toBeLessThan(9)
  })

  it('names the one who has to come up least where several hold', async () => {
    const { parts, ...document } = groove(-13, 16, { soft: 'C4:64', air: 'C4:64' })
    const soft = { sound: 'held', level: -17 }
    // A colour is mixed 7 dB under a pad. This one is the loudest of the three, and it is not there to fill a hole.
    const air = { sound: 'held', role: 'texture', level: -3 }
    const made = await of({ ...document, parts: { ...(parts as JsonObject), soft, air } })
    expect(saidIn(made, 'hollow')?.said).toContain('turn up "pad", which holds there')
  })

  it('names no level over 12 dB, for whoever a move holds too far down for that', async () => {
    const { sections, ...document } = groove(-2)
    const { A } = sections as { A: JsonObject }
    const down = { ...A, moves: { 'pad.level': -30 } }
    const said = saidIn(await of({ ...document, sections: { A: down } }), 'hollow')?.said ?? ''
    expect(said).toContain(': unless that is the point, fill that with a left hand ')
  })

  it('names the tones to be held where the chords of a section are not written', async () => {
    const { parts, sections, ...document } = groove(0, 8)
    const { A } = sections as { A: JsonObject }
    const made = await of({
      ...{ ...document, parts: { ...(parts as JsonObject), pad: 'high' } },
      ...{ sections: { A, B: { bars: 8, play: plays(8) } }, form: 'A B' },
    })
    expect(saidIn(made, 'hollow')?.said).toContain(
      ' that plays 2 tones of each chord between G3 and Eb4',
    )
  })

  it('names a left hand that holds until the next stroke, which fills it as well', async () => {
    const made = await reporter.of({
      ...groove(0),
      parts: { ...(groove(0).parts as JsonObject), pad: 'high' },
    })
    const said = saidIn(made.report, 'hollow')?.said ?? ''
    const under = Number(
      /: unless that is the point, fill that with a left hand on a sound that does not die away, which holds the two lowest notes of each chord until the next stroke, (\d) dB under the chords and with a "duck" under the kick, or with a part like /.exec(
        said,
      )?.[1],
    )
    const change = {
      parts: { left: { sound: 'held', role: 'chords', level: -under, duck: 'kick' } },
      sections: { A: { play: { left: heldTo(['C4', 'E4']) } } },
    }
    const filled = (await reporter.changed(made.document, change)).report
    expect(saidIn(filled, 'hollow')).toBeUndefined()
    expect(deepIn(made.report)).toBeGreaterThan(20)
    expect(deepIn(filled)).toBeLessThan(10)
  })

  it('is told once where a groove is bare as well, and not where it is no hole', async () => {
    const bare = await of(groove(0, 16, { pad: 'off', shaker: 'off' }))
    expect(saidIn(bare, 'hollow')).toBeUndefined()
    expect(saidIn(bare, 'bare')?.said).toMatch(
      /, and between their strokes what lies from 250 to 2500 Hz falls by 3\d dB .*: unless it is meant to be bare, fill that with a left hand .*, or with a part like \{.*\} that plays \{.*\}, and add a shaker in sixteenths and a voice that answers where they rest, and "duck" keeps /,
    )
    // Somebody who holds and nobody who moves leave it as bare by its notes, and its hole is told of the others.
    const half = saidIn(await of(inForm('A B A B', { shaker: 'off' })), 'bare')?.said
    expect(half).toMatch(
      / in 32 of 32 bars, and between their strokes .*, and so in 16 of those bars: /,
    )
    // By its notes hardly anybody joins it. By its sound there is no hole, and nothing is said.
    const filled = await of(groove(0, 16, { shaker: 'off' }))
    expect(deepIn(filled)).toBeLessThan(10)
    expect(saidIn(filled, 'bare')).toBeUndefined()
    // Eight bars with a hole are how such a piece begins, however few join it by its notes.
    const open = await of(inForm('A B', { shaker: 'off' }))
    expect(open.piece?.sections.map(({ hole }) => (hole?.deep ?? 0) >= 10)).toEqual([true, false])
    expect(saidIn(open, 'bare')).toBeUndefined()
    // Whoever strikes with the chords joins nobody. Such a one can fill the hole as well.
    const left = heldTo(['C4', 'E4'])
    const { parts, ...others } = groove(0, 16, { pad: 'off', shaker: 'off', left })
    const hand = { left: { sound: 'held', role: 'chords' } }
    const struck = await of({ ...others, parts: { ...(parts as JsonObject), ...hand } })
    expect(deepIn(struck)).toBeLessThan(10)
    expect(saidIn(struck, 'bare')).toBeUndefined()
  })
})
