// A sound that lies on one side as a whole, and one of which nothing is left
// where both sides come out of one speaker. Each is told with what to change,
// and the change that is named is made here, because a report that is right
// about a fault and wrong about its cure sends whoever reads it round in
// circles. What stands on a side because somebody put it there is not told.

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { setAssetReader } from '../../dsp/assets'
import { changePiece } from '../piece/change'
import { type PartSound } from '../piece/format'
import {
  canSay,
  compareReports,
  type Problem,
  type Report,
  type ReportOn,
  reportSound,
  reportText,
} from '../report'
import { heardPiece } from '../report/heard'
import { measureSound } from '../report/measure'
import { pieceSides } from '../report/sides'
import { asMade, withoutItsSides } from '../report/sides-made-here'
import { renderSound } from '../sound'
import { type SoundRecipe } from '../sound/types'
import { hiss, recording, take, tone } from './piece-support'
import { type Made, Reporter } from './report-support'
import { readAssetsFromSource } from './support'

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const RATE = 48_000
const HUM = tone(330, 0.2)

/** One wave on each side. */
const onEachSide = (
  left: (sec: number) => number,
  right: (sec: number) => number,
): PlanarAudio => ({
  channels: [take(4, left), take(4, right)].map(({ channels: [its] }) => its),
  sampleRate: RATE,
})
const none = (): number => 0
/** The same wave, so many dB softer. */
const under =
  (db: number, wave = HUM) =>
  (sec: number): number =>
    wave(sec) * 10 ** (-db / 20)

const measured = async (audio: PlanarAudio): Promise<Report> =>
  (await reportSound('A sound', { audio })).report

const SIDES = ['one_sided', 'gone_in_mono']
const NOT_THE_PARTS =
  'Most of it comes from the effects of the mix, of a group or of a space, and not from its parts: change those'
/** What is said of the sides of something. */
const toldOf = ({ problems }: Report): Problem[] =>
  problems.filter(({ code }) => SIDES.includes(code))

// --- The figure -------------------------------------------------------------------------------

describe('how far a sound leans', () => {
  const leanOf = async (audio: PlanarAudio) => (await measured(audio)).whole.lean

  it('is how much louder its right side is, and under nothing where its left is', async () => {
    expect(await leanOf(onEachSide(under(4), HUM))).toBeCloseTo(4, 1)
    expect(await leanOf(onEachSide(HUM, under(4)))).toBeCloseTo(-4, 1)
    expect(await leanOf(onEachSide(HUM, HUM))).toBe(0)
  })

  it('is held at a number where one side is empty, and is none where there is one channel or silence', async () => {
    expect(await leanOf(onEachSide(HUM, none))).toBe(-200)
    expect(await leanOf(onEachSide(none, HUM))).toBe(200)
    expect(await leanOf(take(4, HUM))).toBeNull()
    expect(await leanOf(onEachSide(none, none))).toBeNull()
  })

  it('goes by what is heard: a side that only stands off the middle line is empty', async () => {
    expect(await leanOf(onEachSide(HUM, () => 0.1))).toBeLessThan(-60)
  })
})

// --- A file -----------------------------------------------------------------------------------

describe('a file that lies on one side', () => {
  const AS_THE_EFFECT =
    'as the effect {"device":"utility","params":{"width":0}} does in a piece that plays it'

  it('is told from 6 dB on, with its figure and what whoever has it can do', async () => {
    expect(toldOf(await measured(onEachSide(HUM, under(5.9))))).toEqual([])
    const [told] = toldOf(await measured(onEachSide(HUM, under(6.1))))
    expect(told).toMatchObject({ code: 'one_sided', measured: 6.1, wanted: 6 })
    expect(told.said).toBe('its right side lies 6.1 dB under its left')
    expect(told.how).toBe(
      `Turn its right side up by 6.1 dB, or put both sides in the middle, ${AS_THE_EFFECT}`,
    )
    expect(told).not.toHaveProperty('at')
  })

  it('says of an empty side that nothing is on it, and which one that is', async () => {
    const [left] = toldOf(await measured(onEachSide(HUM, none)))
    expect(left.said).toBe('nothing is on its right side')
    expect(left.how).toBe(`Put its left side on both, ${AS_THE_EFFECT}`)
    const [right] = toldOf(await measured(onEachSide(under(80), HUM)))
    expect(right.said).toBe('its left side is as good as empty, 80 dB under its right')
    expect(right.how).toBe(`Put its right side on both, ${AS_THE_EFFECT}`)
    // It is as good as empty from 40 dB on. What lies over that can still be turned up.
    const [soft] = toldOf(await measured(onEachSide(HUM, under(39))))
    expect(soft.said).toBe('its right side lies 39 dB under its left')
    expect(soft.how).toMatch(/^Turn its right side up by 39 dB, or put /)
    const [gone] = toldOf(await measured(onEachSide(HUM, under(41))))
    expect(gone.said).toBe('its right side is as good as empty, 41 dB under its left')
    expect(gone.how).toMatch(/^Put its left side on both, /)
  })

  it('is told no more once that is done', async () => {
    expect(toldOf(await measured(onEachSide(HUM, HUM)))).toEqual([])
    expect(toldOf(await measured(take(4, HUM)))).toEqual([])
  })
})

describe('a file of which nothing is left on one speaker', () => {
  /** A side that is so much of the other, upside down: (1 - r)^2 / 2 of (1 + r^2) is left. */
  const turned = (share: number): PlanarAudio => onEachSide(HUM, (sec) => -share * HUM(sec))

  it('is told from 6 dB on, and turning one side over answers it', async () => {
    // With a quarter 5.8 dB of it are lost, and with 0.28 it is 6.2.
    expect(toldOf(await measured(turned(0.5)))).toMatchObject([
      { code: 'one_sided' },
      { code: 'gone_in_mono' },
    ])
    const noisy = (share: number): PlanarAudio => {
      const [one, other] = [take(4, hiss(0.2)), take(4, HUM)].map(({ channels: [its] }) => its)
      return {
        channels: [
          one.map((x, i) => x + share * other[i]),
          one.map((x, i) => -x + share * other[i]),
        ],
        sampleRate: RATE,
      }
    }
    // The hiss is all in the sides and the tone in the middle: 0.2^2 / 3 against (share * 0.2)^2 / 2.
    const lost = (share: number): number => 10 * Math.log10(1 + 2 / 3 / share ** 2)
    expect(lost(0.48)).toBeCloseTo(5.9, 1)
    expect(lost(0.46)).toBeCloseTo(6.2, 1)
    expect(toldOf(await measured(noisy(0.48)))).toEqual([])
    const [told] = toldOf(await measured(noisy(0.46)))
    expect(told).toMatchObject({ code: 'gone_in_mono', wanted: 6 })
    expect(told.measured).toBeCloseTo(6.2, 1)
    expect(told.said).toBe('it is 6 dB softer where left and right come out of one speaker')
    expect(told.how).toBe('Turn one of its two sides upside down, so that both move the same way')
  })

  it('says that nothing is left where one side is the other upside down', async () => {
    const audio = turned(1)
    const [told, ...more] = toldOf(await measured(audio))
    expect(more).toEqual([])
    expect(told.said).toBe('nothing of it is left where left and right come out of one speaker')
    const [left, right] = audio.channels
    const mended = { ...audio, channels: [left, right.map((x) => -x)] }
    expect(toldOf(await measured(mended))).toEqual([])
  })
})

// --- A piece ----------------------------------------------------------------------------------

/** Recordings in two channels, each a pitch with something of its own on each side. */
const inStereo = (id: string, left: number, right: number): PartSound =>
  recording(
    id,
    {
      seconds: 4,
      note: 60,
      takes: () => Promise.resolve([onEachSide(under(0, tone(262, left)), tone(262, right))]),
    },
    { role: 'chords' },
  )

const reporter = new Reporter(
  recording(
    'plain',
    { seconds: 4, note: 60, takes: () => Promise.resolve([take(4, tone(262, 0.2))]) },
    { role: 'chords' },
  ),
  recording(
    'deep',
    { seconds: 4, note: 60, takes: () => Promise.resolve([take(4, tone(131, 0.2))]) },
    { role: 'chords' },
  ),
  inStereo('left alone', 0.2, 0),
  inStereo('left over right', 0.2, 0.05),
  inStereo('turned over', 0.2, -0.2),
)

/** A piece of some parts that each hold one note for two bars. */
const pieceOf = (parts: JsonObject, more: JsonObject = {}): JsonObject => ({
  ...{ tempo: 120, key: 'C major', feel: { loose: 0, touch: 0, shape: 0 } },
  ...{ mix: { effects: [] }, parts },
  sections: {
    A: { bars: 2, play: Object.fromEntries(Object.keys(parts).map((name) => [name, 'C4:8'])) },
  },
  ...more,
})

/** What is said of the sides of a piece, with what is left of that once the change it names is made. */
async function answered(
  document: JsonObject,
): Promise<{ told: Problem; made: Made; left: Report }> {
  const made = await reporter.of(document)
  const [told, ...more] = toldOf(made.report)
  expect(more).toEqual([])
  const left = await reporter.answered(made, told)
  expect(toldOf(left)).toEqual([])
  return { told, made, left }
}

describe('a piece that lies on one side', () => {
  it('names the parts that a pan puts there, and puts them in the middle', async () => {
    const { told, left } = await answered(
      pieceOf({ keys: { sound: 'plain', pan: -1 }, low: { sound: 'deep', pan: -1 } }),
    )
    expect(told).toMatchObject({ code: 'one_sided', wanted: 6 })
    expect([...(told.parts ?? [])].sort()).toEqual(['keys', 'low'])
    expect(told.said).toMatch(/^(nothing is on its right side|its right side is as good as empty)/)
    expect(told.said).toMatch(/: "(keys" and "low|low" and "keys)" have a pan of -1$/)
    expect(told.try).toEqual({ parts: { keys: { pan: 0 }, low: { pan: 0 } } })
    expect(told.how).toBe('Or put something as loud as far to the right')
    expect(left.whole.lean).toBe(0)
  })

  it('names no more of them than it takes', async () => {
    const { told } = await answered(
      pieceOf({
        keys: { sound: 'plain', pan: 0.9 },
        low: { sound: 'deep', pan: 0.3, level: -9 },
        more: { sound: 'deep', level: -9 },
      }),
    )
    expect(told.parts).toEqual(['keys'])
    expect(told.said).toMatch(
      /^its left side lies \d+(\.\d)? dB under its right: "keys" has a pan of 0\.9$/,
    )
    expect(told.how).toBe('Or put something as loud as far to the left')
  })

  it('names every one of them where all of it stands there, the soft ones as well', async () => {
    const { told, left } = await answered(
      pieceOf({
        one: { sound: 'plain', pan: -1 },
        two: { sound: 'deep', pan: -1, level: -3 },
        three: { sound: 'plain', pan: -0.8, level: -12 },
        four: { sound: 'deep', pan: -1, level: -15 },
      }),
    )
    expect(told.parts).toEqual(['one', 'two', 'three', 'four'])
    expect(told.said).toMatch(
      /: "one", "two" and "four" have a pan of -1 and "three" has a pan of -0\.8$/,
    )
    expect(left.whole.lean).toBe(0)
  })

  it('is told where a pan that moves keeps it there, and takes the move out', async () => {
    const parts = { keys: { sound: 'plain', pan: -0.5 }, low: { sound: 'deep', level: -12 } }
    const moves = { 'keys.pan': { from: -1, to: -0.8 } }
    const document = pieceOf(parts)
    const { told } = await answered(changePiece(document, { sections: { A: { moves } } }).document)
    expect(told.parts).toEqual(['keys'])
    expect(told.said).toMatch(/: the pan of "keys" moves and keeps it on the left$/)
    expect(told.try).toEqual({
      sections: { A: { moves: { 'keys.pan': null } } },
      parts: { keys: { pan: 0 } },
    })
    expect(told.how).toBe('Or let it go as far to the right')
  })

  it('is told of a recording that has one side alone, which the utility puts in the middle', async () => {
    const own = [{ device: 'auto-filter', params: { cutoffHz: 900 } }]
    const { told, left } = await answered(
      pieceOf({ voice: { sound: 'left alone', effects: own }, low: { sound: 'deep', level: -12 } }),
    )
    expect(told.parts).toEqual(['voice'])
    expect(told.said).toMatch(/: the sound of "voice" has nothing on the right by itself$/)
    expect(told.try).toEqual({
      parts: { voice: { effects: [...own, { device: 'utility', params: { width: 0 } }] } },
    })
    expect(told.how).toBe(
      'The effect utility with a "width" of 0 puts both of its sides in the middle',
    )
    expect(left.whole.lean).toBe(0)
  })

  it('takes back both where a recording and its pan put it there', async () => {
    const { told } = await answered(pieceOf({ voice: { sound: 'left over right', pan: -0.6 } }))
    // A quarter as high on the right, which is 12 dB.
    expect(told.said).toMatch(
      /: the sound of "voice" is 12 dB softer on the right by itself, and its pan adds to that$/,
    )
    expect(told.try).toMatchObject({ parts: { voice: { pan: 0 } } })
  })

  it('puts both right where a pan takes a recording to the side that has nothing of it', async () => {
    const { told, left } = await answered(pieceOf({ voice: { sound: 'left alone', pan: 1 } }))
    expect(told.said).toMatch(/^nothing is on its left side: "voice" has a pan of 1$/)
    expect(left.whole.lean).toBe(0)
  })

  it('leaves a pan as it is that swings about the middle, or is near it', async () => {
    const near: readonly JsonObject[] = [{ moves: { pan: { from: -0.3, to: 0.3 } } }, { pan: -0.2 }]
    for (const pan of near) {
      const { told } = await answered(pieceOf({ voice: { sound: 'left alone', ...pan } }))
      expect(told.said).toMatch(/: the sound of "voice" has nothing on the right by itself$/)
      expect(told.try).toEqual({
        parts: { voice: { effects: [{ device: 'utility', params: { width: 0 } }] } },
      })
    }
  })

  it('is laid to what is done to all of it where no part makes it so', async () => {
    const effects = [{ device: 'utility', params: { pan: 0.9 } }]
    const { report } = await reporter.of(
      pieceOf({ keys: { sound: 'plain' }, low: { sound: 'deep' } }, { mix: { effects } }),
    )
    const [told] = toldOf(report)
    expect(told).toMatchObject({ code: 'one_sided' })
    expect(told).not.toHaveProperty('parts')
    expect(told).not.toHaveProperty('try')
    expect(told.how).toBe(NOT_THE_PARTS)
  })

  it('is laid to what is done to all of it where its parts make no more than some of it', async () => {
    const effects = [{ device: 'utility', params: { pan: -0.9 } }]
    const parts = { keys: { sound: 'plain', pan: -0.3 }, low: { sound: 'deep', pan: -0.3 } }
    const { document, report } = await reporter.of(pieceOf(parts, { mix: { effects } }))
    const [told] = toldOf(report)
    expect(told).not.toHaveProperty('parts')
    expect(told.how).toBe(NOT_THE_PARTS)
    // Without theirs it leans a little less, and without that of the mix it is told no more.
    const middle = { keys: { pan: 0 }, low: { pan: 0 } }
    const [still] = toldOf((await reporter.changed(document, { parts: middle })).report)
    expect(still.measured).toBeLessThan(told.measured ?? 0)
    const done = await reporter.changed(document, { mix: { effects: [] } })
    expect(toldOf(done.report)).toEqual([])
  })

  it.each([
    ['far apart, and as loud', { keys: -1, low: 1 }],
    ['half way out on each side', { keys: -0.5, low: 0.5 }],
    ['a little to one side', { keys: -0.3, low: 0 }],
  ])('is not told of parts that are %s', async (_, { keys, low }) => {
    const { report } = await reporter.of(
      pieceOf({ keys: { sound: 'plain', pan: keys }, low: { sound: 'plain', pan: low } }),
    )
    expect(toldOf(report)).toEqual([])
  })
})

describe('a piece of which little is left on one speaker', () => {
  it('names the part that does it, once', async () => {
    const { report } = await reporter.of(pieceOf({ wash: { sound: 'turned over' } }))
    const told = toldOf(report)
    expect(told).toMatchObject([{ code: 'gone_in_mono', parts: ['wash'], wanted: 6 }])
    expect(told[0].how).toMatch(
      /^Give it another sound, or take out of its effects what widens it$/,
    )
  })

  it('is laid to what is done to all of it where no part does it', async () => {
    const { rendered, document, report } = await reporter.of(pieceOf({ keys: { sound: 'plain' } }))
    const measures = measureSound({ audio: rendered.audio, closely: true })
    // The sides 10 dB over the middle, as an effect behind the parts could make them: 10 lg(1 + 10) is lost.
    const whole = { ...report.whole, width: 10 }
    const wrong = pieceSides(heardPiece(rendered, document, measures), whole, [])
    expect(wrong.map(({ its }) => its)).toEqual([
      {
        ...{ code: 'gone_in_mono', measured: 10.4, wanted: 6 },
        said: 'it is 10 dB softer where left and right come out of one speaker',
        how: NOT_THE_PARTS,
      },
    ])
  })

  it('is told of the whole where no tone of a part tells it', async () => {
    const noise = recording(
      'noise turned over',
      {
        seconds: 4,
        takes: () => {
          const [its] = take(4, hiss(0.2)).channels
          return Promise.resolve([{ channels: [its, its.map((x) => -x)], sampleRate: RATE }])
        },
      },
      { role: 'effect' },
    )
    const { report } = await new Reporter(noise).of(pieceOf({ wash: { sound: noise.id } }))
    const [told, ...more] = toldOf(report)
    expect(more).toEqual([])
    expect(told).toMatchObject({ code: 'gone_in_mono', parts: ['wash'] })
    expect(told.said).toMatch(
      / where left and right come out of one speaker, and that is the doing of "wash"$/,
    )
    // What is told of a whole stands before what is told of tones, and has no time.
    expect(reportText(report)).toMatch(/^\d\. gone_in_mono: /m)
    expect(told).not.toHaveProperty('at')
  })
})

// --- What stands where it was put -------------------------------------------------------------

describe('a sound that was made here', () => {
  const recipe = (layer: JsonObject, more: JsonObject = {}): JsonObject => ({
    ...{ format: 1, title: 'A hum', seconds: 2, ...more },
    layers: { hum: { kind: 'tone', ...layer } },
  })
  const rendered = async (its: JsonObject): Promise<Report> =>
    measured(await renderSound(its as unknown as SoundRecipe, { sliceMs: 0 }))
  const reported = async (its: JsonObject): Promise<Report> => asMade(await rendered(its), its)

  it('is on the side that its recipe puts it on, and nothing is said of that', async () => {
    const its = recipe({ pan: -0.9 })
    expect(toldOf(await rendered(its))).toHaveLength(1)
    expect(toldOf(await reported(its))).toEqual([])
    expect(toldOf(await reported(recipe({ pan: [-1, -0.6] })))).toEqual([])
  })

  it('is told of where something else puts it there, with a change to its recipe', async () => {
    const effects = [{ device: 'ambient-eq', params: {} }]
    const audio = onEachSide(HUM, none)
    const [told] = toldOf(asMade(await measured(audio), recipe({ pan: -0.4 }, { effects })))
    expect(told).toMatchObject({ code: 'one_sided' })
    expect(told.try).toEqual({
      effects: [...effects, { device: 'stereo-widener', params: { width: 0 } }],
    })
    expect(told.how).toBe(
      'The effect stereo-widener with a "width" of 0 draws both of its sides together, those of what is low the least',
    )
    // A pan to the other side does not make it lean to this one.
    expect(toldOf(asMade(await measured(audio), recipe({ pan: 1 })))).toHaveLength(1)
  })

  it('stands in a game where it stands', async () => {
    const report = await measured(
      onEachSide(
        HUM,
        under(20, (sec) => -HUM(sec)),
      ),
    )
    expect(toldOf(report)).toHaveLength(1)
    expect(toldOf(withoutItsSides(report))).toEqual([])
  })
})

// --- Beside another ---------------------------------------------------------------------------

describe('the sides in two reports', () => {
  it('are told as new, as answered, and with how much of a lean is left', async () => {
    const leaning = (db: number): Promise<Report> => measured(onEachSide(HUM, under(db)))
    const [even, soft, softer] = [await leaning(0), await leaning(8), await leaning(12)]
    expect(compareReports(even, soft)).toContain('new: one_sided')
    expect(compareReports(soft, even)).toContain('answered: one_sided')
    expect(compareReports(softer, soft)).toContain('still: one_sided by 8 dB (before 12)')
  })

  it('are not new beside a report from before anybody looked at them', async () => {
    const without = (report: Report): Report => ({
      ...report,
      problems: report.problems.filter(({ code }) => !SIDES.includes(code)),
    })
    const older = (report: Report): Report => ({
      ...without(report),
      whole: { ...report.whole, lean: undefined },
    })
    for (const right of [none, (sec: number) => -HUM(sec)]) {
      const report = await measured(onEachSide(HUM, right))
      expect(compareReports(older(report), report)).toEqual([])
      expect(compareReports(without(report), report)).toHaveLength(1)
    }
    // What is gone of a part was told before.
    const { report } = await reporter.of(pieceOf({ wash: { sound: 'turned over' } }))
    expect(compareReports(older(report), report)).toEqual(['new: gone_in_mono "wash"'])
  })

  it('can be told of a piece and of a sound, and of no game', () => {
    const all: readonly ReportOn[] = ['piece', 'sound', 'game']
    for (const code of SIDES) {
      expect(all.filter((on) => canSay(on, code))).toEqual(['piece', 'sound'])
    }
  })
})
