// What a report says to do about the two sides of a sound, done. A change that
// is refused, one that leaves things as they were and one that makes them worse
// each send whoever reads it round in circles, so each kind of advice is taken
// here as it stands, also where a list of effects is full and where the softer
// side of a file is the other one upside down. And it is held here what counts
// as a place that somebody put a sound at, and what is no more than a name.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { setAssetReader } from '../../dsp/assets'
import { compareReports, type Problem, type Report, reportSound } from '../report'
import { soundSides } from '../report/sides'
import { asMade } from '../report/sides-made-here'
import { readRecipe } from '../sound'
import { hiss, recording, take, tone } from './piece-support'
import { type Made, Reporter } from './report-support'
import { readAssetsFromSource } from './support'

// Most cases here make sounds and have the report measure both of their sides, which takes a second
// or two on a machine with nothing else to do and longer on a busy one.
vi.setConfig({ testTimeout: 30_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const HUM = tone(330, 0.2)
const none = (): number => 0

/** One wave on each side. */
const onEachSide = (
  left: (sec: number) => number,
  right: (sec: number) => number,
): PlanarAudio => ({
  channels: [take(4, left), take(4, right)].map(({ channels: [its] }) => its),
  sampleRate: 48_000,
})
/** The same wave, so many times as high. */
const times =
  (height: number, wave = HUM) =>
  (sec: number): number =>
    height * wave(sec)
const heightOf = (db: number): number => 10 ** (db / 20)

const measured = async (audio: PlanarAudio): Promise<Report> =>
  (await reportSound('A sound', { audio })).report

/** What is said of the sides of something. */
const toldOf = ({ problems }: Report): Problem[] =>
  problems.filter(({ code }) => code === 'one_sided' || code === 'gone_in_mono')
const codesOf = (report: Report): string[] => toldOf(report).map(({ code }) => code)

const MIDDLE = { device: 'utility', params: { width: 0 } }
const MIDDLE_OF_A_SOUND = { device: 'stereo-widener', params: { width: 0 } }
const many = (count: number, one: JsonValue = 'ambient-eq'): JsonValue[] =>
  Array.from({ length: count }, () => one)

// --- A file -----------------------------------------------------------------------------------

describe('what is said of a file whose softer side is the other one upside down', () => {
  /** The left as it is, and the right so many dB under it and turned over. */
  const turned = (db: number): PlanarAudio => onEachSide(HUM, times(-heightOf(-db)))
  /** The right side of a file as whoever has it can change it. */
  const withRight = ({ channels: [left, right], ...audio }: PlanarAudio, height: number) => ({
    ...audio,
    channels: [left, right.map((x) => height * x)],
  })

  it('is to turn that one over as well as up, and then nothing is told of it', async () => {
    const audio = turned(13)
    const [told, ...more] = toldOf(await measured(audio))
    expect(more).toEqual([])
    expect(told.said).toBe('its right side lies 13 dB under its left')
    expect(told.how).toMatch(/^Turn its right side up by 13 dB, and upside down as well, or put /)
    // Turned up alone, both sides are as strong and opposite, and nothing is left on one speaker.
    expect(codesOf(await measured(withRight(audio, heightOf(13))))).toEqual(['gone_in_mono'])
    expect(codesOf(await measured(withRight(audio, -heightOf(13))))).toEqual([])
    const middle = ([left, right]: readonly Float32Array[]): Float32Array =>
      left.map((x, i) => (x + right[i]) / 2)
    const both = middle(audio.channels)
    expect(codesOf(await measured({ ...audio, channels: [both, both] }))).toEqual([])
  })

  it('is one thing to do where both are told, and names the same side twice', async () => {
    const audio = turned(7)
    const [leans, gone] = toldOf(await measured(audio))
    expect([leans.code, gone.code]).toEqual(['one_sided', 'gone_in_mono'])
    expect(leans.how).toMatch(/^Turn its right side up by 7 dB, and upside down as well, or put /)
    expect(gone.how).toBe('Its right side upside down answers this too')
    expect(codesOf(await measured(withRight(audio, -heightOf(7))))).toEqual([])
  })

  it('is that too where a long file is added up to a little more than opposite', async () => {
    // What two such sides share is -1, and rounding can take the sum of it just under that.
    const { whole } = await measured(turned(9))
    const [{ its }] = soundSides(whole, { correlation: -1 - Number.EPSILON })
    expect('how' in its && its.how).toMatch(
      /^Turn its right side up by 9 dB, and upside down as well, or put /,
    )
  })

  it('goes by what would be lost once both are as strong, from the same 6 dB on', async () => {
    // Of two as strong that share so much, from -1 to 1, 10 lg(2 / (1 + share)) are lost: 6 dB at -0.498.
    const sharing = (share: number): PlanarAudio => {
      // The hiss is a third of its square and the hum half of it.
      const own = Math.sqrt(1.5 * (1 / share ** 2 - 1))
      const [noise, height] = [hiss(0.2), heightOf(-10) * Math.abs(share)]
      return onEachSide(HUM, (sec) => height * (own * noise() - HUM(sec)))
    }
    const howOf = async (share: number): Promise<string | undefined> =>
      toldOf(await measured(sharing(share)))[0].how
    expect(await howOf(-0.47)).toMatch(/^Turn its right side up by 10 dB, or put both sides /)
    expect(await howOf(-0.53)).toMatch(
      /^Turn its right side up by 10 dB, and upside down as well, /,
    )
  })
})

// --- A sound effect ---------------------------------------------------------------------------

describe('what is said of a sound effect that has its effects already', () => {
  const recipe = (effects: JsonValue): JsonObject => ({
    ...{ format: 1, title: 'A hum', seconds: 2 },
    ...{ layers: { hum: { kind: 'tone' } }, effects },
  })
  const toldAs = async (made: JsonObject): Promise<Problem> => {
    const [told, ...more] = toldOf(asMade(await measured(onEachSide(HUM, none)), made))
    expect(more).toEqual([])
    return told
  }
  const FULL = `Its effects leave no room for another: put ${JSON.stringify(MIDDLE_OF_A_SOUND)} in the place of one of them`

  it('names one more while there is room, which is what a recipe is held to', async () => {
    const [five, six] = [recipe(many(5)), recipe(many(6))]
    const { try: change } = await toldAs(five)
    expect(change).toEqual({ effects: [...many(5), MIDDLE_OF_A_SOUND] })
    expect(readRecipe({ ...five, ...change }).value).not.toBeNull()
    expect(readRecipe({ ...six, effects: [...many(6), MIDDLE_OF_A_SOUND] }).value).toBeNull()
    const told = await toldAs(six)
    expect(told).not.toHaveProperty('try')
    expect(told.how).toBe(FULL)
  })

  it('counts a chain as all the effects that it stands for', async () => {
    // Four effects by one name, and one more or two.
    const [five, six] = [recipe(['Swept echoes', ...many(1)]), recipe(['Swept echoes', ...many(2)])]
    for (const its of [five, six]) expect(readRecipe(its).value).not.toBeNull()
    expect((await toldAs(five)).try).toEqual({
      effects: ['Swept echoes', ...many(1), MIDDLE_OF_A_SOUND],
    })
    const told = await toldAs(six)
    expect(told).not.toHaveProperty('try')
    expect(told.how).toBe(FULL)
  })

  it('sets the one that can do it where it has that, and adds none', async () => {
    const wide = { device: 'stereo-widener', params: { width: 0.7 } }
    const its = recipe([...many(5), wide])
    const { try: change, how } = await toldAs(its)
    expect(change).toEqual({ effects: [...many(5), MIDDLE_OF_A_SOUND] })
    expect(how).toBe(
      'The effect stereo-widener with a "width" of 0 draws both of its sides together, those of what is low the least',
    )
    // By its name alone, and in the words of whoever wrote it.
    expect((await toldAs(recipe('Stereo widener'))).try).toEqual({
      effects: [{ device: 'Stereo widener', params: { width: 0 } }],
    })
    // Where that stands at 0 it is something behind it, and another one comes last.
    expect((await toldAs(recipe([MIDDLE_OF_A_SOUND, 'ambient-eq']))).try).toEqual({
      effects: [MIDDLE_OF_A_SOUND, 'ambient-eq', MIDDLE_OF_A_SOUND],
    })
  })

  it('puts each recording in it in the middle by the width of its layer, which takes no room', async () => {
    const [door, hum] = [{ kind: 'recorded', sound: './door.wav' }, { kind: 'tone' }]
    const its = { ...recipe(many(6)), layers: { door, hum, wind: { ...door, width: 0.4 } } }
    const { try: change, how } = await toldAs(its)
    expect(change).toEqual({ layers: { door: { width: 0 }, wind: { width: 0 } } })
    expect(how).toBe('A layer with a "width" of 0 has the same on both of its sides')
    // Where they stand so already it is something else.
    const even = { ...recipe([]), layers: { door: { ...door, width: 0 }, hum } }
    expect((await toldAs(even)).try).toEqual({ effects: [MIDDLE_OF_A_SOUND] })
  })

  it('says to play another recording where one that is turned over makes it so', async () => {
    const gone = await measured(onEachSide(HUM, times(-1)))
    const howIn = (layer: JsonObject): string | undefined =>
      toldOf(asMade(gone, { ...recipe([]), layers: { hum: layer } }))[0].how
    expect(howIn({ kind: 'recorded', sound: './door.wav' })).toBe(
      'Play another recording in it, or take out of its layers and its effects what widens it',
    )
    expect(howIn({ kind: 'tone' })).toBe('Take out of its layers and its effects what widens it')
  })
})

// --- A part -----------------------------------------------------------------------------------

/** Recordings in two channels, each a pitch with something of its own on each side. */
const inStereo = (id: string, left: number, right: number, hz = 262) =>
  recording(
    id,
    {
      seconds: 4,
      note: 60,
      takes: () => Promise.resolve([onEachSide(tone(hz, left), tone(hz, right))]),
    },
    { role: 'chords' },
  )
const reporter = new Reporter(
  inStereo('plain', 0.2, 0.2),
  inStereo('left alone', 0.2, 0),
  inStereo('left over right', 0.2, 0.05),
  inStereo('a little left', 0.2, 0.13),
  inStereo('low on the left', 0.2, 0, 55),
)

/** A piece of some parts that each hold one note for two bars. */
const pieceOf = (parts: JsonObject, moves: JsonObject = {}): JsonObject => ({
  ...{ tempo: 120, key: 'C major', feel: { loose: 0, touch: 0, shape: 0 } },
  ...{ mix: { effects: [] }, parts },
  sections: {
    A: {
      ...{ bars: 2, moves },
      play: Object.fromEntries(Object.keys(parts).map((name) => [name, 'C4:8'])),
    },
  },
})

describe('what is said of a part that has its effects already', () => {
  const toldIn = async (document: JsonObject): Promise<{ told: Problem; made: Made }> => {
    const made = await reporter.of(document)
    const [told, ...more] = toldOf(made.report)
    expect(more).toEqual([])
    return { told, made }
  }
  const voice = (effects: JsonValue, more: JsonObject = {}): JsonObject => ({
    voice: { sound: 'left alone', effects, ...more },
  })
  const FULL = `The effects of "voice" leave no room for another: put ${JSON.stringify(MIDDLE)} in the place of one of them`

  it('names one more while there is room, and none where the change would be refused', async () => {
    const { told, made } = await toldIn(pieceOf(voice(many(15))))
    expect(told.try).toEqual({ parts: { voice: { effects: [...many(15), MIDDLE] } } })
    expect(codesOf(await reporter.answered(made, told))).toEqual([])

    const full = await toldIn(pieceOf(voice(many(16))))
    expect(full.told).not.toHaveProperty('try')
    expect(full.told.how).toBe(FULL)
    await expect(
      reporter.changed(full.made.document, {
        parts: { voice: { effects: [...many(16), MIDDLE] } },
      }),
    ).rejects.toThrow('16 is the most there can be')
    const instead = { parts: { voice: { effects: [...many(15), MIDDLE] } } }
    expect(codesOf((await reporter.changed(full.made.document, instead)).report)).toEqual([])
  })

  it('says with it what else is to be changed there', async () => {
    const parts = { voice: { sound: 'left over right', effects: many(16), pan: -0.6 } }
    const { told, made } = await toldIn(pieceOf(parts))
    expect(told).not.toHaveProperty('try')
    expect(told.how).toBe(`${FULL}, and send {"parts":{"voice":{"pan":0}}} with it`)
    const both = { parts: { voice: { effects: [...many(15), MIDDLE], pan: 0 } } }
    expect(codesOf((await reporter.changed(made.document, both)).report)).toEqual([])
    // Where two have no room, each of them has to make some.
    const own = { sound: 'left alone', effects: many(16) }
    const two = await toldIn(pieceOf({ voice: own, low: own }))
    expect(two.told.how).toBe(
      `The effects of "voice" and "low" leave no room for another: put ${JSON.stringify(MIDDLE)} in the place of one of them in each`,
    )
  })

  it('takes the pan of a part for what does it as soon as that puts it on a side', async () => {
    // By itself it leans by 3.7 dB, and by a pan of -0.3 as much again.
    const parts = { voice: { sound: 'a little left', pan: -0.3 } }
    const { told, made } = await toldIn(pieceOf(parts))
    expect(told.said).toMatch(/: "voice" has a pan of -0\.3$/)
    expect(told.try).toEqual({ parts: { voice: { pan: 0 } } })
    const left = await reporter.answered(made, told)
    expect(codesOf(left)).toEqual([])
    expect(left.whole.lean).toBe(-3.7)
  })

  it('keeps one that stands there by its name alone', async () => {
    const { told } = await toldIn(pieceOf(voice('ambient-eq')))
    expect(told.try).toEqual({ parts: { voice: { effects: ['ambient-eq', MIDDLE] } } })
  })

  it.each<[string, string, JsonObject, JsonObject]>([
    ['its width', 'left alone', { device: 'utility', params: { gainDb: -3 } }, { gainDb: -3 }],
    ['its place', 'plain', { device: 'utility', params: { pan: -1 } }, { pan: 0 }],
    ['one that is written by its name', 'left alone', { device: 'Utility' }, {}],
  ])('sets %s where it has one that can do it', async (_, sound, own, params) => {
    const parts = { voice: { sound, effects: [...many(14), own, 'ambient-eq'] } }
    const { told, made } = await toldIn(pieceOf(parts))
    const even = { device: own.device, params: { ...params, width: 0 } }
    expect(told.try).toEqual({
      parts: { voice: { effects: [...many(14), even, 'ambient-eq'] } },
    })
    expect(codesOf(await reporter.answered(made, told))).toEqual([])
  })

  it('sets the last of two, since what stands before it cannot undo what that one does', async () => {
    const wide = { device: 'utility', params: { width: 0.8 } }
    const far = { device: 'utility', params: { pan: -1 } }
    const parts = { voice: { sound: 'plain', effects: [wide, 'ambient-eq', far] } }
    const { told, made } = await toldIn(pieceOf(parts))
    const even = { device: 'utility', params: { pan: 0, width: 0 } }
    expect(told.try).toEqual({ parts: { voice: { effects: [wide, 'ambient-eq', even] } } })
    expect(codesOf(await reporter.answered(made, told))).toEqual([])
  })

  it('has a utility in the place of a widener, which leaves the lows where they are', async () => {
    const own = { device: 'stereo-widener', params: { width: 0.4 } }
    const parts = { voice: { sound: 'low on the left', effects: [...many(15), own] } }
    const { told, made } = await toldIn(pieceOf(parts))
    expect(told.try).toEqual({ parts: { voice: { effects: [...many(15), MIDDLE] } } })
    expect((await reporter.answered(made, told)).whole.lean).toBe(0)
    // Set to 0 it takes no more than some of it.
    const narrow = [...many(15), { ...own, params: { width: 0 } }]
    const set = await reporter.changed(made.document, { parts: { voice: { effects: narrow } } })
    expect(codesOf(set.report)).toEqual(['one_sided'])
  })

  it.each([
    ['one whose width moves', 'utility', 'width'],
    ['one whose width moves, by its name', 'utility', 'utility.width'],
    ['one whose place moves', 'utility', 'utility.pan'],
    ['another effect whose width moves', 'stereo-detune', 'width'],
  ])('puts another behind %s', async (_, device, move) => {
    const effects = [{ device, params: {} }]
    const moves = { [`voice.${move}`]: [0.7, 0.8] }
    const { told, made } = await toldIn(pieceOf(voice(effects), moves))
    expect(told.try).toEqual({ parts: { voice: { effects: [...effects, MIDDLE] } } })
    expect(codesOf(await reporter.answered(made, told))).toEqual([])
  })
})

// --- Where something was put ------------------------------------------------------------------

describe('what puts a sound on a side', () => {
  const [leaning, other] = [
    onEachSide(HUM, times(heightOf(-8))),
    onEachSide(times(heightOf(-8)), HUM),
  ]
  /** Whether that is told of a sound that leans to the left by 8 dB, and of one to the right. */
  const toldOfBoth = async (made: JsonObject): Promise<boolean[]> => {
    const both = [await measured(leaning), await measured(other)]
    return both.map((report) => toldOf(asMade(report, made)).length > 0)
  }
  const recipe = (layers: JsonObject): JsonObject => ({ title: 'A hum', layers })
  const moving = (move: JsonValue): JsonObject => ({
    parts: { keys: { sound: 'plain' } },
    sections: { A: { bars: 8, moves: { 'keys.pan': move } } },
  })

  it('is no layer, no part, no section and no space that is only called so', async () => {
    const pan = { kind: 'struck', level: -6, at: 1 }
    expect(await toldOfBoth(recipe({ pan }))).toEqual([true, true])
    const part = { sound: 'plain', level: -6 }
    expect(await toldOfBoth({ parts: { pan: part }, sections: { pan: { bars: 8 } } })).toEqual([
      ...[true, true],
    ])
    // As much of a part goes to such a space, and its pedal goes down on such beats.
    const keys = { sound: 'plain', send: { pan: -12 } }
    expect(await toldOfBoth({ parts: { keys }, spaces: { pan: 'hall-reverb' } })).toEqual([
      ...[true, true],
    ])
    const pedalled = { A: { bars: 8, pedal: { pan: [0, 4] } } }
    expect(await toldOfBoth({ parts: { pan: part }, sections: pedalled })).toEqual([true, true])
    // What such a one is set to counts as it does of any other.
    expect(await toldOfBoth(recipe({ pan: { ...pan, pan: -1 } }))).toEqual([false, true])
    expect(await toldOfBoth({ parts: { pan: { ...part, pan: 1 } } })).toEqual([true, false])
    expect(await toldOfBoth({ parts: { pedal: { ...part, pan: 1 } } })).toEqual([true, false])
  })

  it('is what a move goes through, and none of its beats and speeds', async () => {
    const swings = { from: -0.2, to: 0.2, lfo: 'sine', every: 8, phase: 0.5 }
    for (const move of [
      swings,
      { ...swings, every: undefined, hz: 2 },
      { lfo: 'sine', min: -0.2, max: 0.2, rate: '1/2' },
      { values: [0, 0.2], curve: 'ease' },
      ...[
        [0, 0.1, 0.2],
        [
          [0, 0.1],
          [8, 0.2],
        ],
        [
          [0, 0.1, 'ease-in'],
          [8, 0],
        ],
      ],
    ] as JsonValue[]) {
      expect(await toldOfBoth(moving(move)), JSON.stringify(move)).toEqual([true, true])
    }
    for (const move of [
      { ...swings, from: 0.9, to: 1 },
      { lfo: 'sine', min: 0.8, max: 1, rate: '1/2' },
      { values: [0.8, 1], curve: 'ease' },
      ...[
        [0, 1],
        [
          [0, 0.1],
          [8, 0.9],
        ],
      ],
    ] as JsonValue[]) {
      expect(await toldOfBoth(moving(move)), JSON.stringify(move)).toEqual([true, false])
    }
  })

  it('is also the pan of an effect, and how far what is repeated is strewn', async () => {
    const effects = [{ device: 'utility', params: { pan: -0.9 } }]
    expect(await toldOfBoth({ parts: { keys: { sound: 'plain', effects } } })).toEqual([
      false,
      true,
    ])
    const drops = (spread: number): JsonObject =>
      recipe({ drops: { kind: 'struck', repeat: { every: 0.5, times: 8, spread } } })
    expect(await toldOfBoth(drops(1))).toEqual([false, false])
    expect(await toldOfBoth(drops(0.1))).toEqual([true, true])
    expect(await toldOfBoth(recipe({ hum: { kind: 'tone', pan: [0, -0.8] } }))).toEqual([
      ...[false, true],
    ])
  })
})

// --- A stretch of something, and what was cut from it -------------------------------------------

describe('a stretch of a piece', () => {
  const document = { parts: { keys: { pan: -1 }, low: { pan: -1 } } }
  const change = { parts: { keys: { pan: 0 }, low: { pan: 0 } } }
  /** The report of all of it, which has this of its sides. */
  const all = async (audio: PlanarAudio, its: Partial<Problem>): Promise<Report> => {
    const report = await measured(audio)
    return { ...report, problems: toldOf(report).map((each) => ({ ...each, ...its })) }
  }
  const more = { parts: ['keys', 'low'], try: change, how: 'Or put something there' }

  it('is told of what all of it is told of, with the parts and the change that has', async () => {
    const report = await measured(onEachSide(HUM, none))
    const whole = await all(onEachSide(HUM, times(heightOf(-12))), more)
    expect(toldOf(asMade(report, document, whole))).toEqual([
      {
        ...{ code: 'one_sided', measured: 200, wanted: 6, ...more },
        // In the stretch another part can play, so what they do is said of all of it.
        said: 'nothing is on its right side, as in all of it, where that is the doing of "keys" and "low"',
      },
    ])
    // What the effects of the mix do is of no part.
    const [told] = toldOf(asMade(report, document, await all(onEachSide(HUM, none), { how: 'x' })))
    expect(told).toMatchObject({ said: 'nothing is on its right side, as in all of it', how: 'x' })
  })

  it('is as it was put where all of it does not lean, or leans to the other side', async () => {
    const report = await measured(onEachSide(HUM, none))
    const even = await measured(onEachSide(HUM, HUM))
    expect(toldOf(asMade(report, document, even))).toEqual([])
    expect(toldOf(asMade(report, document, await all(onEachSide(none, HUM), more)))).toEqual([])
    expect(toldOf(asMade(even, document, await all(onEachSide(HUM, none), more)))).toEqual([])
  })

  it('has the part that is gone on one speaker from there as well', async () => {
    const gone = await measured(onEachSide(HUM, times(-1)))
    const its = { parts: ['keys'], how: 'Give it another sound' }
    const [told] = toldOf(asMade(gone, document, await all(onEachSide(HUM, times(-1)), its)))
    expect(told).toMatchObject({ code: 'gone_in_mono', ...its })
  })
})

describe('what was cut together out of something else', () => {
  const reel = { title: 'Reel of Left walk', of: 'left-walk@1', places: [] }

  it('says that what it was cut from has what answers it, and nothing where that has not', async () => {
    const [report, even] = [
      await measured(onEachSide(HUM, none)),
      await measured(onEachSide(HUM, HUM)),
    ]
    const [told, ...more] = toldOf(asMade(report, reel, report))
    expect(more).toEqual([])
    expect(told).toEqual({
      ...{ code: 'one_sided', measured: 200, wanted: 6, said: 'nothing is on its right side' },
      how: 'What answers it is in the report of left-walk@1, which it was cut from',
    })
    expect(toldOf(asMade(report, reel, even))).toEqual([])
  })
})

// --- Beside another ---------------------------------------------------------------------------

describe('a version that leans to the other side than the one before', () => {
  it('is told of with both sides, and one that leans to the same with none', async () => {
    const [left, right] = [
      await measured(onEachSide(HUM, times(heightOf(-12)))),
      await measured(onEachSide(times(heightOf(-8)), HUM)),
    ]
    expect(compareReports(left, right)).toContain(
      'still: one_sided by 8 dB to the right (before 12 to the left)',
    )
    const softer = await measured(onEachSide(HUM, times(heightOf(-8))))
    expect(compareReports(left, softer)).toContain('still: one_sided by 8 dB (before 12)')
    // As far, and still another thing.
    const [empty, full] = [
      await measured(onEachSide(HUM, none)),
      await measured(onEachSide(none, HUM)),
    ]
    expect(compareReports(empty, full)).toContain(
      'still: one_sided by 200 dB to the right (before 200 to the left)',
    )
    expect(compareReports(empty, empty)).toEqual([])
  })
})
