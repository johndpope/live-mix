// What a document says of something that moves with a shape, to and fro, or
// over the whole of a piece, and what it is told where it says that in other
// words or wrongly.

import { describe, expect, it } from 'vitest'
import { type JsonObject, type JsonValue } from '../../core/json'
import { applyChange } from '../change'
import { issueLine } from '../issues'
import { listed } from '../names'
import { checkPiece } from '../piece/check'
import { type Move, type Piece } from '../piece/format'

/** A piece with nothing wrong in it: 8 beats at 120, played twice. */
const PIECE: JsonObject = {
  title: 'Moving',
  tempo: 120,
  parts: {
    keys: { sound: 'dusk', effects: ['auto-filter'], send: { hall: -12 }, group: 'band' },
    bass: { sound: 'string-bass', group: 'band' },
  },
  groups: { band: { effects: ['auto-filter'] } },
  spaces: { hall: { device: 'hall-reverb' } },
  sections: { A: { bars: 2, play: { keys: '[C4 E4]:4 | [D4 F4]:4', bass: 'C2:4 | D2:4' } } },
  form: 'A A',
}

const changed = (change: JsonObject): JsonValue => applyChange(PIECE, change)
/** The piece with one move in its section. */
const moving = (name: string, value: JsonValue): JsonValue =>
  changed({ sections: { A: { moves: { [name]: value } } } })
/** The piece with one move over the whole of it, on its keys. */
const whole = (name: string, value: JsonValue): JsonValue =>
  changed({ parts: { keys: { moves: { [name]: value } } } })

const told = async (document: JsonValue): Promise<string[]> =>
  (await checkPiece(document)).issues.map((issue) => `${issue.kind}: ${issueLine(issue)}`)

async function read(document: JsonValue): Promise<Piece> {
  const { piece, issues } = await checkPiece(document)
  if (!piece) throw new Error(issues.map(issueLine).join('\n'))
  return piece
}
/** How the one move of a section goes, whatever it moves. */
async function moved(name: string, value: JsonValue): Promise<Partial<Move>> {
  const [move] = (await read(moving(name, value))).form[0].moves
  return { ...move, target: undefined }
}

const CUTOFF = 'keys.auto-filter.cutoffHz'
const AT = 'sections.A.moves'

describe('a move with a shape', () => {
  it.each(['ease-in', 'ease-out', 'ease', 'steps'])(
    'goes every way by its curve: %s',
    async (curve) => {
      const move = { values: [300, 2000, 5000], curve }
      expect(await told(moving(CUTOFF, move))).toEqual([])
      expect(await moved(CUTOFF, move)).toEqual({
        values: [300, 2000, 5000],
        curves: [curve, curve, curve],
      })
    },
  )

  it('is what a list alone is where it is straight', async () => {
    const both: JsonValue[] = [{ values: [300, 5000] }, { values: [300, 5000], curve: 'straight' }]
    for (const move of both) {
      expect(await told(moving(CUTOFF, move))).toEqual([])
      expect(await moved(CUTOFF, move)).toEqual({ values: [300, 5000] })
    }
  })

  it('has the curve of one way behind the value it starts from', async () => {
    const list: JsonValue = [
      [0, 300, 'ease-in'],
      [6, 2000],
      [8, 2000],
    ]
    expect(await told(moving(CUTOFF, list))).toEqual([])
    expect(await moved(CUTOFF, list)).toEqual({
      values: [300, 2000, 2000],
      beats: [0, 6, 8],
      curves: ['ease-in', 'straight', 'straight'],
    })
    // Beside one for all the others.
    expect(await moved(CUTOFF, { values: list, curve: 'steps' })).toMatchObject({
      curves: ['ease-in', 'steps', 'steps'],
    })
  })

  it('takes what a list alone takes: marks, shares and one value', async () => {
    const hard = await moved('keys.dynamics', { values: ['p', 'f'], curve: 'ease' })
    expect(hard).toEqual({ values: [49, 96], curves: ['ease', 'ease'] })
    expect(await told(moving('keys.dynamics', { values: [0.5, 1], curve: 'ease' }))).toEqual([
      `mended: ${AT}.keys.dynamics: numbers up to 1 were read as shares of full: it goes from 1 to 127`,
    ])
    expect(await told(moving('keys.level', { values: -6 }))).toEqual([])
    expect(await moved('keys.level', { values: -6 })).toEqual({ values: [-6] })
  })

  it('is told once where it holds more values than there can be, and where it holds none', async () => {
    const values = Array.from({ length: 78 }, (_, n) => -n / 8)
    const beats = values.map((value, n) => [n / 10, value])
    const many = 'holds 78 values, and 64 is the most there can be'
    for (const [move, at] of [
      [values, ''],
      [beats, ''],
      [{ values, curve: 'ease' }, '.values'],
      [{ from: values, to: -6, every: 1 }, '.from'],
    ] as const) {
      const said = await told(moving('keys.level', move))
      expect(said).toEqual([`wrong: ${AT}.keys.level${at}: ${many}`])
    }
    expect(await told(whole('level', values))).toEqual([`wrong: parts.keys.moves.level: ${many}`])
    expect(await told(moving('keys.level', []))).toEqual([
      `wrong: ${AT}.keys.level: is a list of 0, where a value is meant or a list of them`,
    ])
  })

  it('is told where its curve bends nothing', async () => {
    expect(await told(moving('keys.level', { values: -6, curve: 'ease' }))).toEqual([
      `mended: ${AT}.keys.level.curve: there is one value, and no way from it to another that could bend`,
    ])
  })

  it('is told of a word that is no curve, with those there are', async () => {
    const said = (curve: JsonValue) => told(moving(CUTOFF, { values: [300, 5000], curve }))
    expect(await said('wobbly')).toEqual([
      `wrong: ${AT}.${CUTOFF}.curve: "wobbly" is not a curve, which is one of straight, ease-in, ease-out, ease or steps`,
    ])
    expect(await said('sine')).toEqual([
      `wrong: ${AT}.${CUTOFF}.curve: "sine" is a wave, which goes to and fro, as in {"lfo": "sine", "every": 8, "from": 300, "to": 5000}`,
    ])
    expect(await said(['ease-in', 'ease'])).toEqual([
      `wrong: ${AT}.${CUTOFF}.curve: is a list of 2, where one curve for every way is meant. One way alone has its own behind the value it starts from, as in [[0, 300, "ease-in"], [8, 5000]]`,
    ])
    expect(
      await told(
        moving(CUTOFF, [
          [0, 300, 'wobbly'],
          [8, 5000],
        ]),
      ),
    ).toEqual([
      `wrong: ${AT}.${CUTOFF}[0][2]: "wobbly" is not a curve, which is one of straight, ease-in, ease-out, ease or steps`,
    ])
  })

  it.each<[JsonValue, JsonObject]>([
    [
      { values: [300, 5000], curve: 'linear' },
      { values: [300, 5000], curve: 'straight' },
    ],
    [
      { values: [300, 5000], curve: 'ease-in-out' },
      { values: [300, 5000], curve: 'ease' },
    ],
    [
      { values: [300, 5000], curve: 'easeInOut' },
      { values: [300, 5000], curve: 'ease' },
    ],
    [
      { values: [300, 5000], curve: 's-curve' },
      { values: [300, 5000], curve: 'ease' },
    ],
    [
      { values: [300, 5000], curve: 'smooth' },
      { values: [300, 5000], curve: 'ease' },
    ],
    [
      { values: [300, 5000], curve: 'hold' },
      { values: [300, 5000], curve: 'steps' },
    ],
    [
      { values: [300, 5000], curve: 'step' },
      { values: [300, 5000], curve: 'steps' },
    ],
    [
      { values: [300, 5000], easing: 'ease-in' },
      { values: [300, 5000], curve: 'ease-in' },
    ],
    [
      { points: [300, 5000], shape: 'ease-out' },
      { values: [300, 5000], curve: 'ease-out' },
    ],
    [{ from: 300, to: 5000 }, { values: [300, 5000] }],
    [
      { from: 300, to: 5000, curve: 'ease-in' },
      { values: [300, 5000], curve: 'ease-in' },
    ],
    [
      { start: 300, end: 5000, type: 'linear' },
      { values: [300, 5000], curve: 'straight' },
    ],
  ])('is read from the words of other programs, and told in these: %j', async (theirs, ours) => {
    const inOurs = JSON.stringify(ours, null, 1)
      .replace(/\n\s*/g, ' ')
      .replace(/([[{]) | ([\]}])/g, '$1$2')
    expect(await told(moving(CUTOFF, theirs))).toEqual([
      `mended: ${AT}.${CUTOFF}: was read as ${inOurs}`,
    ])
    expect(await told(moving(CUTOFF, ours))).toEqual([])
    expect(await moved(CUTOFF, theirs)).toEqual(await moved(CUTOFF, ours))
  })

  it('goes evenly to the ear where it is asked to go exponentially', async () => {
    const even =
      'a straight way is even to the ear: in octaves for a frequency, and in dB for a level'
    for (const curve of ['exponential', 'logarithmic', 'exp', 'log']) {
      expect(await told(moving(CUTOFF, { values: [300, 5000], curve }))).toEqual([
        `mended: ${AT}.${CUTOFF}: was read as {"values": [300, 5000], "curve": "straight"}, since ${even}`,
      ])
      expect(await moved(CUTOFF, { values: [300, 5000], curve })).toEqual({ values: [300, 5000] })
    }
    // Where it is not heard in steps of its size it could be slow at first or slow at last.
    expect(await told(moving('keys.pan', { values: [-1, 1], curve: 'exponential' }))).toEqual([
      `wrong: ${AT}.keys.pan.curve: "exponential" could be slow at first, which is "ease-in" here, or slow at last, which is "ease-out"`,
    ])
  })

  it('is read from points that name their beat, their value and their curve', async () => {
    const points: JsonValue = [
      { beat: 0, value: 300, curve: 'ease-in' },
      { beat: 6, value: 2000 },
      { at: 8, value: 900 },
    ]
    const said = `was read as [[0, 300, "ease-in"], [6, 2000], [8, 900]]`
    expect(await told(moving(CUTOFF, points))).toEqual([`mended: ${AT}.${CUTOFF}: ${said}`])
    expect(await moved(CUTOFF, points)).toEqual({
      values: [300, 2000, 900],
      beats: [0, 6, 8],
      curves: ['ease-in', 'straight', 'straight'],
    })
  })

  it('is told of a curve behind a value in other words, and of one with no way after it', async () => {
    const said = (first: string, last?: string) =>
      told(moving(CUTOFF, [[0, 300, first], last === undefined ? [8, 5000] : [8, 5000, last]]))
    expect(await said('linear')).toEqual([`mended: ${AT}.${CUTOFF}[0][2]: was read as "straight"`])
    expect(await said('easeInCubic')).toEqual([
      `mended: ${AT}.${CUTOFF}[0][2]: was read as "ease-in"`,
    ])
    expect(await said('exponential')).toEqual([
      `mended: ${AT}.${CUTOFF}[0][2]: was read as "straight", since a straight way is even to the ear: in octaves for a frequency, and in dB for a level`,
    ])
    // Some programs have it on the value that a way leads to.
    expect(await said('ease', 'ease-in')).toEqual([
      `mended: ${AT}.${CUTOFF}[1][2]: is of the way from its value to the next, and none comes after it, so it bends nothing`,
    ])
  })

  it('takes so many beats for its way where it says how long that is', async () => {
    for (const [long, beats] of [
      [{ beats: 6 }, 6],
      [{ bars: 1 }, 4],
      [{ duration: '1 bar' }, 4],
      [{ length: '1/2' }, 2],
    ] as const) {
      const move = { from: 300, to: 5000, ...long }
      expect(await told(moving(CUTOFF, move))).toEqual([
        `mended: ${AT}.${CUTOFF}: was read as {"values": [[0, 300], [${beats}, 5000]]}`,
      ])
      expect(await moved(CUTOFF, move)).toEqual({ values: [300, 5000], beats: [0, beats] })
    }
  })

  it('goes through its values in so many beats, as evenly as over all there are', async () => {
    const three = [300, 2000, 5000]
    for (const [move, as, beats] of [
      [{ values: [300, 5000], beats: 6 }, '"values": [[0, 300], [6, 5000]]', [0, 6]],
      [{ beats: 6, values: three }, '"values": [[0, 300], [3, 2000], [6, 5000]]', [0, 3, 6]],
      [{ values: three, bars: 1 }, '"values": [[0, 300], [2, 2000], [4, 5000]]', [0, 2, 4]],
    ] as [JsonObject, string, number[]][]) {
      expect(await told(moving(CUTOFF, move))).toEqual([
        `mended: ${AT}.${CUTOFF}: was read as {${as}}`,
      ])
      expect(await moved(CUTOFF, move)).toEqual({ values: move.values, beats })
    }
    // Of steps each stands as long as any other, and the last of them does too.
    const steps = { values: three, beats: 6, curve: 'steps' }
    expect(await moved(CUTOFF, steps)).toMatchObject({ values: three, beats: [0, 2, 4] })
  })

  it('is told where a beat stands, which is in no list of its own', async () => {
    for (const [name, move] of [
      ['beats', { values: [300, 5000], beats: [0, 8] }],
      ['beats', { values: [300, 2000, 5000], beats: [0, 8], curve: 'ease-in' }],
      ['beats', { from: 300, to: 5000, beats: [2, 6] }],
      ['bars', { values: [300, 5000], bars: [1, 2] }],
    ] as [string, JsonObject][]) {
      expect(await told(moving(CUTOFF, move))).toEqual([
        `wrong: ${AT}.${CUTOFF}.${name}: is a list of 2, and each beat stands before its value, as in "values": [[0, -12], [8, 0]]`,
      ])
    }
  })

  it('has no ends beside its values, and is told so where an LFO left them there', async () => {
    const values: JsonObject = { values: [300, 5000, 300], curve: 'ease' }
    const left: JsonObject[] = [{ from: 400, to: 1600 }, { min: 400, max: 1600 }, { to: 1600 }]
    for (const ends of left) {
      expect(await told(moving(CUTOFF, { ...ends, ...values }))).toEqual([
        `mended: ${AT}.${CUTOFF}: was read as {"values": [300, 5000, 300], "curve": "ease"}`,
      ])
      expect(await moved(CUTOFF, { ...ends, ...values })).toEqual(await moved(CUTOFF, values))
    }
  })

  it('is told of a field that nothing here knows', async () => {
    expect(await told(moving(CUTOFF, { values: [300, 5000], tension: 0.5 }))).toEqual([
      `wrong: ${AT}.${CUTOFF}.tension: there is no "tension" here, where values, curve, lfo, every, hz, from, to, phase and fade can stand`,
    ])
    expect(await told(moving(CUTOFF, { curve: 'ease' }))).toEqual([
      `wrong: ${AT}.${CUTOFF}: says no values to go through, as in {"values": [500, 2000], "curve": "ease"}, or {"lfo": "sine", "every": 8, "from": 500, "to": 2000}`,
    ])
  })
})

describe('an LFO', () => {
  it('goes from one value to another and back in so many beats, or so often in a second', async () => {
    const move = { lfo: 'sine', every: 8, from: 400, to: 1600 }
    expect(await told(moving(CUTOFF, move))).toEqual([])
    expect(await moved(CUTOFF, move)).toEqual({
      values: [400],
      lfo: { wave: 'sine', every: { beats: 8 }, to: { values: [1600] }, phase: 0, fade: 0 },
    })
    const inSeconds = { lfo: 'random', hz: 5, from: -6, to: 0, phase: 0.25, fade: 2 }
    expect(await told(moving('keys.level', inSeconds))).toEqual([])
    expect(await moved('keys.level', inSeconds)).toEqual({
      values: [-6],
      lfo: { wave: 'random', every: { seconds: 0.2 }, to: { values: [0] }, phase: 0.25, fade: 2 },
    })
  })

  it.each(['sine', 'triangle', 'up', 'down', 'square', 'random', 'drift'])(
    'has the wave it names: %s',
    async (lfo) => {
      const move = { lfo, every: 1, from: -0.5, to: 0.5 }
      expect(await told(moving('keys.pan', move))).toEqual([])
      expect((await moved('keys.pan', move)).lfo?.wave).toBe(lfo)
    },
  )

  it('has two ends that may each go somewhere, on beats and by a curve', async () => {
    const move = {
      lfo: 'triangle',
      every: 0.5,
      from: [200, 900],
      to: [700, 7000],
      curve: 'ease-in',
    }
    expect(await told(moving(CUTOFF, move))).toEqual([])
    expect(await moved(CUTOFF, move)).toMatchObject({
      values: [200, 900],
      curves: ['ease-in', 'ease-in'],
      lfo: { to: { values: [700, 7000], curves: ['ease-in', 'ease-in'] } },
    })
    const onBeats = {
      ...{ lfo: 'sine', every: 1, from: -6 },
      to: [
        [0, -6],
        [4, 0, 'steps'],
        [8, -3],
      ],
    }
    expect(await told(moving('keys.level', onBeats))).toEqual([])
    expect(await moved('keys.level', onBeats)).toMatchObject({
      values: [-6],
      lfo: {
        to: { values: [-6, 0, -3], beats: [0, 4, 8], curves: ['straight', 'steps', 'straight'] },
      },
    })
  })

  it('takes marks and shares for how hard a part plays, the ends read as one', async () => {
    const marks = { lfo: 'sine', every: 8, from: 'p', to: 'f' }
    expect(await told(moving('keys.dynamics', marks))).toEqual([])
    expect(await moved('keys.dynamics', marks)).toMatchObject({
      values: [49],
      lfo: { to: { values: [96] } },
    })
    // The 1 is no share of full where the other end is over it.
    const low = { lfo: 'sine', every: 8, from: 1, to: 100 }
    expect(await told(moving('keys.dynamics', low))).toEqual([])
    expect(await moved('keys.dynamics', low)).toMatchObject({ values: [1] })
    const shares = { lfo: 'sine', every: 8, from: 0.5, to: 1 }
    expect(await told(moving('keys.dynamics', shares))).toEqual([
      `mended: ${AT}.keys.dynamics: numbers up to 1 were read as shares of full: it goes from 1 to 127`,
    ])
    expect(await moved('keys.dynamics', shares)).toMatchObject({
      values: [63.5],
      lfo: { to: { values: [127] } },
    })
  })

  it.each<[JsonObject, string]>([
    // Its wave.
    [{ shape: 'sawtooth', every: 1 }, '"lfo": "up", "every": 1'],
    [{ type: 'saw', every: 1 }, '"lfo": "up", "every": 1'],
    [{ wave: 'ramp down', every: 1 }, '"lfo": "down", "every": 1'],
    [{ waveform: 'reverse saw', every: 1 }, '"lfo": "down", "every": 1'],
    [{ lfo: 'tri', every: 1 }, '"lfo": "triangle", "every": 1'],
    [{ lfo: 'sin', every: 1 }, '"lfo": "sine", "every": 1'],
    [{ lfo: 'pulse', every: 1 }, '"lfo": "square", "every": 1'],
    [{ lfo: 'S&H', every: 1 }, '"lfo": "random", "every": 1'],
    [{ lfo: 'sample and hold', every: 1 }, '"lfo": "random", "every": 1'],
    [{ lfo: 'smooth random', every: 1 }, '"lfo": "drift", "every": 1'],
    [{ lfo: true, every: 1 }, '"lfo": "sine", "every": 1'],
    [{ type: 'lfo', shape: 'square', every: 1 }, '"lfo": "square", "every": 1'],
    [{ curve: 'triangle', every: 1 }, '"lfo": "triangle", "every": 1'],
    [{ lfo: { shape: 'triangle', rate: 2 } }, '"lfo": "triangle", "hz": 2'],
    // Its speed.
    [{ lfo: 'sine', rate: '1/8' }, '"lfo": "sine", "every": 0.5'],
    [{ lfo: 'sine', rate: '1/8T' }, '"lfo": "sine", "every": 0.333333'],
    [{ lfo: 'sine', rate: '1/4 triplet' }, '"lfo": "sine", "every": 0.666667'],
    [{ lfo: 'sine', rate: '1/8.' }, '"lfo": "sine", "every": 0.75'],
    [{ lfo: 'sine', rate: '1/4 dotted' }, '"lfo": "sine", "every": 1.5'],
    [{ lfo: 'sine', rate: '8n' }, '"lfo": "sine", "every": 0.5'],
    [{ lfo: 'sine', rate: '8t' }, '"lfo": "sine", "every": 0.333333'],
    [{ lfo: 'sine', rate: '4n.' }, '"lfo": "sine", "every": 1.5'],
    [{ lfo: 'sine', rate: '1m' }, '"lfo": "sine", "every": 4'],
    [{ lfo: 'sine', every: '2 bars' }, '"lfo": "sine", "every": 8'],
    [{ lfo: 'sine', every: 'bar' }, '"lfo": "sine", "every": 4'],
    [{ lfo: 'sine', every: '3 beats' }, '"lfo": "sine", "every": 3'],
    [{ lfo: 'sine', bars: 2 }, '"lfo": "sine", "every": 8'],
    [{ lfo: 'sine', period: 2 }, '"lfo": "sine", "every": 2'],
    [{ lfo: 'sine', rate: 4 }, '"lfo": "sine", "hz": 4'],
    [{ lfo: 'sine', speed: 0.25 }, '"lfo": "sine", "hz": 0.25'],
    [{ lfo: 'sine', frequency: '6' }, '"lfo": "sine", "hz": 6'],
    [{ lfo: 'sine', rate: '5 Hz' }, '"lfo": "sine", "hz": 5'],
    [{ lfo: 'sine', rate: '200 ms' }, '"lfo": "sine", "hz": 5'],
    [{ lfo: 'sine', every: '2 s' }, '"lfo": "sine", "hz": 0.5'],
    [{ lfo: 'sine', rate: '1/16', sync: true }, '"lfo": "sine", "every": 0.25'],
    [{ lfo: 'sine', sync: '1/2' }, '"lfo": "sine", "every": 2'],
    [{ lfo: 'sine', rate: 3, sync: false }, '"lfo": "sine", "hz": 3'],
    [{ rate: 3 }, '"lfo": "sine", "hz": 3'],
  ])('is read from the words of other programs, and told in these: %j', async (theirs, ours) => {
    const document = moving('keys.pan', { ...theirs, from: -0.5, to: 0.5 })
    expect(await told(document)).toEqual([
      `mended: ${AT}.keys.pan: was read as {${ours}, "from": -0.5, "to": 0.5}`,
    ])
    const { lfo } = await moved('keys.pan', { ...theirs, from: -0.5, to: 0.5 })
    const same = JSON.parse(`{${ours}, "from": -0.5, "to": 0.5}`) as JsonObject
    const { lfo: meant } = await moved('keys.pan', same)
    expect(lfo?.wave).toBe(meant?.wave)
    const lengthOf = (of: typeof lfo) => Object.entries(of?.every ?? {})
    expect(lengthOf(lfo)).toEqual([
      [lengthOf(meant)[0][0], expect.closeTo(lengthOf(meant)[0][1], 6)],
    ])
  })

  it.each<[JsonObject]>([
    [{ min: -0.5, max: 0.5 }],
    [{ low: -0.5, high: 0.5 }],
    [{ start: -0.5, end: 0.5 }],
    [{ range: [-0.5, 0.5] }],
    [{ between: [-0.5, 0.5] }],
    [{ values: [-0.5, 0.5] }],
  ])('has the two ends that other programs name otherwise: %j', async (ends) => {
    expect(await told(moving('keys.pan', { lfo: 'sine', every: 1, ...ends }))).toEqual([
      `mended: ${AT}.keys.pan: was read as {"lfo": "sine", "every": 1, "from": -0.5, "to": 0.5}`,
    ])
    expect(await moved('keys.pan', { lfo: 'sine', every: 1, ...ends })).toMatchObject({
      values: [-0.5],
      lfo: { to: { values: [0.5] } },
    })
  })

  it('begins at a phase that may be in degrees, and grows over beats that may be bars', async () => {
    const wide = { lfo: 'sine', every: 1, from: -0.5, to: 0.5 }
    const as = '"lfo": "sine", "every": 1, "from": -0.5, "to": 0.5'
    expect(await told(moving('keys.pan', { ...wide, phase: 90 }))).toEqual([
      `mended: ${AT}.keys.pan: was read as {${as}, "phase": 0.25}`,
    ])
    expect((await moved('keys.pan', { ...wide, phase: 90 })).lfo?.phase).toBe(0.25)
    expect(await told(moving('keys.pan', { ...wide, fadeIn: '1 bar' }))).toEqual([
      `mended: ${AT}.keys.pan: was read as {${as}, "fade": 4}`,
    ])
    expect(await told(moving('keys.pan', { ...wide, phase: -0.25 }))).toEqual([
      `wrong: ${AT}.keys.pan.phase: is -0.25, and the place in a round where it begins goes from 0 to 1`,
    ])
  })

  it('is told what to write where it says no speed, or two', async () => {
    const said = (more: JsonObject) =>
      told(moving('keys.pan', { lfo: 'sine', from: -1, to: 1, ...more }))
    expect(await said({})).toEqual([
      `wrong: ${AT}.keys.pan: says no speed: "every" is the beats of one round, as in "every": 8, and "hz" how many rounds go into a second, as in "hz": 5`,
    ])
    expect(await said({ every: 8, hz: 5 })).toEqual([
      `wrong: ${AT}.keys.pan: says "every" and "hz", and one round has one length: take one of them away, which null does in a change`,
    ])
    expect(await said({ rate: 4, sync: true })).toEqual([
      `wrong: ${AT}.keys.pan.rate: is 4 beside "sync", which could be 4 rounds in a beat or one in 4 beats: "every" is the beats of one round, as in "every": 0.25 or "every": 4`,
    ])
    expect(await said({ rate: 'fast' })).toEqual([
      `wrong: ${AT}.keys.pan.rate: is "fast", where a speed is meant: "every": 0.5 is a round in half a beat, as long as an eighth note, and "hz": 5 five rounds in a second`,
    ])
  })

  it('is told what to write where it says a width, and not its two ends', async () => {
    const said = (name: string, more: JsonObject) =>
      told(moving(name, { lfo: 'sine', every: 8, ...more }))
    const wide = (ends: string): string =>
      `how wide it goes is said by its two ends here, as in ${ends}`
    // Where the control stands, an octave to each side for a half, and no further than it goes.
    expect(await said(CUTOFF, { depth: 0.5 })).toEqual([
      `wrong: ${AT}.${CUTOFF}.depth: ${wide('"from": 500, "to": 2000')}`,
    ])
    expect(await said(CUTOFF, { amount: 1, center: 400 })).toEqual([
      `wrong: ${AT}.${CUTOFF}.amount: ${wide('"from": 100, "to": 1600')}`,
    ])
    expect(await said('keys.resonance', { depth: 0.5 })).toEqual([
      `wrong: ${AT}.keys.resonance.depth: ${wide('"from": 0, "to": 0.4')}`,
    ])
    expect(await said('keys.pan', { depth: 0.8 })).toEqual([
      `wrong: ${AT}.keys.pan.depth: ${wide('"from": -0.8, "to": 0.8')}`,
    ])
    expect(await said('keys.level', { depth: 0.5 })).toEqual([
      `wrong: ${AT}.keys.level.depth: ${wide('"from": -6, "to": 0')}`,
    ])
    expect(await said('keys.level', { depth: 9 })).toEqual([
      `wrong: ${AT}.keys.level.depth: ${wide('"from": -9, "to": 0')}`,
    ])
    expect(await said('keys.dynamics', { depth: 0.5 })).toEqual([
      `wrong: ${AT}.keys.dynamics.depth: ${wide('"from": "p", "to": "f"')}`,
    ])
  })

  it('is told what to write where an end is missing', async () => {
    expect(await told(moving(CUTOFF, { lfo: 'sine', every: 8 }))).toEqual([
      `wrong: ${AT}.${CUTOFF}: says neither "from" nor "to", and an LFO goes from one value to another and back, as in "from": 500, "to": 2000`,
    ])
    expect(await told(moving(CUTOFF, { lfo: 'sine', every: 8, from: 300 }))).toEqual([
      `wrong: ${AT}.${CUTOFF}: says no "to", and an LFO goes from one value to another and back, as in "from": 500, "to": 2000`,
    ])
  })

  it.each<[string, JsonObject]>([
    ['"lfo", "every", "from" and "to"', { lfo: 'sine', every: 8, from: 400, to: 1600 }],
    // Of an LFO whose "lfo" was taken away already.
    ['"every", "from", "to" and "phase"', { every: 8, from: 400, to: 1600, phase: 0.25 }],
    ['"fade"', { fade: 4 }],
    ['"shape", "beats", "min" and "max"', { shape: 'sine', beats: 8, min: 400, max: 1600 }],
    ['"from" and "to"', { from: [300, 400], to: [1600, 5000] }],
    ['"lfo"', { lfo: { shape: 'sine', rate: '1/4', range: [400, 1600] } }],
    ['"lfo"', { lfo: {} }],
  ])('is told all of it that stands in the way of values: %s of %j', async (names, lfo) => {
    const both = moving(CUTOFF, { ...lfo, values: [300, 5000, 300], curve: 'ease' })
    expect(await told(both)).toEqual([
      `wrong: ${AT}.${CUTOFF}: says "values" and an LFO, and it is one or the other: take "values" away, or ${names}, which null does in a change`,
    ])
    // With just that taken away nothing is wrong, and nothing is left over.
    const gone = Object.fromEntries(Object.keys(lfo).map((name) => [name, null]))
    const change = { sections: { A: { moves: { [CUTOFF]: gone } } } }
    expect(await told(applyChange(both, change))).toEqual([])
  })

  it('is told where one thing is said twice, as a change that leaves the old one leaves it', async () => {
    expect(
      await told(moving(CUTOFF, { lfo: 'sine', every: 8, from: 400, min: 300, to: 1600 })),
    ).toEqual([`wrong: ${AT}.${CUTOFF}.min: says what "from" says, which stands here as well`])
  })

  it('is told what is wrong by the name it has there, and then not how the rest was read', async () => {
    const theirs = { shape: 'sawtooth', rate: '1/8', min: -0.5, max: 'right' }
    expect(await told(moving('keys.pan', theirs))).toEqual([
      `wrong: ${AT}.keys.pan.max: is "right", where a place from left to right is meant, from -1 to 1`,
    ])
  })

  it('is told of a word that is no wave, with those there are', async () => {
    expect(await told(moving('keys.pan', { lfo: 'wobble', every: 1, from: -1, to: 1 }))).toEqual([
      `wrong: ${AT}.keys.pan.lfo: "wobble" is not a wave, which is one of sine, triangle, up, down, square, random or drift`,
    ])
    expect(await told(moving('keys.pan', { lfo: 'trianlge', every: 1, from: -1, to: 1 }))).toEqual([
      `wrong: ${AT}.keys.pan.lfo: "trianlge" is not a wave. Nearest: triangle.`,
    ])
  })

  it('has a curve only for ends that go somewhere', async () => {
    const still = { lfo: 'sine', every: 1, from: -1, to: 1, curve: 'ease' }
    expect(await told(moving('keys.pan', still))).toEqual([
      `mended: ${AT}.keys.pan.curve: bends the way of the two ends, and neither of them goes anywhere here`,
    ])
  })

  it('goes round 30 times a second at most, by the fastest of its section', async () => {
    const fast = { lfo: 'sine', from: -1, to: 1 }
    expect(await told(moving('keys.pan', { ...fast, hz: 50 }))).toEqual([
      `mended: ${AT}.keys.pan.hz: how many rounds go into a second goes from 0.001 to 30: 50 was brought to 30`,
    ])
    expect((await moved('keys.pan', { ...fast, hz: 50 })).lfo?.every).toEqual({ seconds: 1 / 30 })
    // Two beats a second are 30 rounds of a fifteenth of a beat.
    expect(await told(moving('keys.pan', { ...fast, every: 0.01 }))).toEqual([
      `mended: ${AT}.keys.pan.every: a round in beats, of which 30 go into a second at most, goes from 0.066667 to 4096: 0.01 was brought to 0.066667`,
    ])
    const speeding = applyChange(moving('keys.pan', { ...fast, every: 0.07 }), {
      sections: { A: { tempo: [120, 180] } },
    })
    expect(await told(speeding)).toEqual([
      `mended: ${AT}.keys.pan.every: a round in beats, of which 30 go into a second at most, goes from 0.1 to 4096: 0.07 was brought to 0.1`,
    ])
  })

  it('has no speed that is nothing or less, which is not brought to the fastest there is', async () => {
    const said = (speed: JsonObject) =>
      told(moving('keys.pan', { lfo: 'sine', from: -1, to: 1, ...speed }))
    for (const speed of [0, -2]) {
      expect(await said({ every: speed })).toEqual([
        `wrong: ${AT}.keys.pan.every: is ${speed}, and a round in beats, of which 30 go into a second at most, goes from 0.066667 to 4096`,
      ])
      expect(await said({ hz: speed })).toEqual([
        `wrong: ${AT}.keys.pan.hz: is ${speed}, and how many rounds go into a second goes from 0.001 to 30`,
      ])
    }
  })
})

describe('more LFOs than a piece can have', () => {
  // 300 bars of 4 at 120 are 600 seconds: 18000 rounds of 30 a second, 180000 points of a sine.
  const long = { sections: { A: { bars: 150 } } }
  const fast = { lfo: 'sine', hz: 30, from: -6, to: 0 }
  const wrong = async (document: JsonValue): Promise<string[]> =>
    (await told(document)).filter((line) => line.startsWith('wrong'))

  it('is told by the one that takes the most of it', async () => {
    const level = { moves: { level: fast } }
    const two = changed({ ...long, parts: { keys: level, bass: level } })
    expect(await wrong(two)).toEqual([])

    // 180000 for each of two, and 174000 for one that goes round 29 times a second.
    const three = applyChange(two, { groups: { band: { moves: { level: { ...fast, hz: 29 } } } } })
    expect(await wrong(three)).toEqual([
      'wrong: parts.keys.moves: the LFOs of the piece take about 534000 points, and 500000 is the most there can be. "keys.level" has 180000 of them: fewer rounds take less, and so does "triangle", with 2 points a round where "sine" has 10',
    ])
    const lighter = { parts: { keys: { moves: { level: { lfo: 'triangle' } } } } }
    expect(await wrong(applyChange(three, lighter))).toEqual([])
  })

  it('counts a section in each of its places, and there no longer what goes over the whole', async () => {
    const own = {
      'keys.level': fast,
      'bass.level': fast,
      'band.level': fast,
      'keys.pan': { ...fast, from: -1, to: 1 },
    }
    const both = changed({
      sections: { A: { bars: 100, moves: own }, B: { bars: 100, play: { keys: 'C4:4' } } },
      form: 'A B A',
      parts: { keys: { moves: { level: fast } } },
    })
    // Four of them for 400 seconds, 120000 points each, and one for the 200 between.
    expect(await wrong(both)).toEqual([
      'wrong: sections.A.moves: the LFOs of the piece take about 540000 points, and 500000 is the most there can be. "keys.level" has 120000 of them: fewer rounds take less, and so does "triangle", with 2 points a round where "sine" has 10',
    ])
  })

  it('has nothing lighter to name where a wave takes few points already', async () => {
    // Seven of 18000 rounds, of 4 points each.
    const square = { lfo: 'square', hz: 30, from: -1, to: 1 }
    const three = { level: square, pan: square, dynamics: { ...square, from: 60, to: 90 } }
    const cutoff = { ...square, from: 400, to: 900 }
    const seven = { keys: { moves: { ...three, cutoff } }, bass: { moves: three } }
    expect(await wrong(changed({ ...long, parts: seven }))).toEqual([
      'wrong: parts.keys.moves: the LFOs of the piece take about 504000 points, and 500000 is the most there can be. "keys.level" has 72000 of them: fewer rounds take less',
    ])
  })
})

describe('a control that is a choice', () => {
  const choice =
    'Wave is a choice between Saw, Square, Saw + square, Moving pulse and Saw + moving pulse, and nothing lies between them to go through. ' +
    'Each stands until the beat of the next with {"values": [[0, "Saw"], [4, "Square"]], "curve": "steps"}'

  it('takes no curve but steps, and no LFO', async () => {
    const refused: JsonValue[] = [
      { values: ['Saw', 'Square'], curve: 'ease' },
      { 0: 'Saw', 4: 'Square' },
      { lfo: 'square', every: 1, from: 0, to: 4 },
    ]
    for (const move of refused) {
      expect(await told(moving('keys.wave', move))).toEqual([`wrong: ${AT}.keys.wave: ${choice}`])
      expect(await told(whole('wave', move))).toEqual([`wrong: parts.keys.moves.wave: ${choice}`])
    }
    // What the message says to write, and the same in the word of another program.
    for (const curve of ['steps', 'hold']) {
      const values = [
        [0, 'Saw'],
        [4, 'Square'],
      ]
      const read = await moved('keys.wave', { values, curve })
      expect(read).toEqual({ values: [0, 1], beats: [0, 4], curves: ['steps', 'steps'] })
    }
  })

  it('is read in a list as it always was, with "values" before it or not', async () => {
    const list = ['Saw', 'Square']
    expect(await moved('keys.wave', list)).toEqual({ values: [0, 1] })
    expect(await moved('keys.wave', { values: list })).toEqual({ values: [0, 1] })
  })
})

describe('moves that stand as an object under what they are of', () => {
  const inOneName = (...names: string[]): string =>
    `each move is written in one name, as in ${listed(names.map((name) => `"${name}": …`))}`

  it('are told how they are written, in a section', async () => {
    const line = [300, 5000]
    for (const [name, value, ...names] of [
      ['keys', { 'auto-filter': { cutoffHz: line } }, 'keys.auto-filter.cutoffHz'],
      ['keys', { 'auto-filter.cutoffHz': line }, 'keys.auto-filter.cutoffHz'],
      ['keys.auto-filter', { cutoffHz: line }, 'keys.auto-filter.cutoffHz'],
      ['hall', { level: [-12, 0] }, 'hall.level'],
      ['mix', { level: { lfo: 'sine', every: 4, from: -6, to: 0 } }, 'mix.level'],
      [
        'band',
        { level: [-12, 0], 'auto-filter': { cutoffHz: line } },
        ...['band.level', 'band.auto-filter.cutoffHz'],
      ],
      // Of many the first three are enough to see it by.
      [
        'keys',
        { dynamics: [1, 9], pan: [0, 1], level: [-12, 0], 'auto-filter': { mix: [0, 1] } },
        ...['keys.dynamics', 'keys.pan', 'keys.level'],
      ],
    ] as const) {
      expect(await told(moving(name, value as unknown as JsonValue))).toEqual([
        `wrong: ${AT}.${name}: ${inOneName(...names)}`,
      ])
    }
  })

  it('and over the whole piece', async () => {
    expect(await told(whole('auto-filter', { cutoffHz: [300, 5000] }))).toEqual([
      `wrong: parts.keys.moves.auto-filter: ${inOneName('auto-filter.cutoffHz')}`,
    ])
  })

  it('are told what there is where nothing of theirs moves', async () => {
    const others: JsonObject[] = [{ colour: [0, 1] }, { lfo: 'sine', every: 4, from: 0, to: 1 }]
    for (const value of others) {
      const [issue, ...more] = await told(moving('keys', value))
      expect(more).toEqual([])
      expect(issue).toContain(`wrong: ${AT}.keys: keys has nothing that moves called "". It has `)
    }
  })
})

describe('a send', () => {
  it('does not move, and is told what does in its place', async () => {
    const instead = 'a send does not move. The level of its space does, as'
    expect(await told(moving('keys.send.hall', [-40, -6]))).toEqual([
      `wrong: ${AT}.keys.send.hall: ${instead} "hall.level" in a section or as "level" in the moves of hall`,
    ])
    // The name of the space alone is one too, where nothing of the part has that name.
    expect(await told(moving('keys.hall', [-40, -6]))).toEqual([
      `wrong: ${AT}.keys.hall: ${instead} "hall.level" in a section or as "level" in the moves of hall`,
    ])
    expect(await told(whole('Hall', [-40, -6]))).toEqual([
      `wrong: parts.keys.moves.Hall: ${instead} "hall.level" in a section or as "level" in the moves of hall`,
    ])
    // A group sends nothing anywhere, so its name says nothing of a send.
    expect(await told(moving('band.hall', [-40, -6]))).toEqual([
      expect.stringMatching(
        /^wrong: sections\.A\.moves\.band\.hall: band has nothing that moves called "hall"\. /,
      ),
    ])
    expect(await told(moving('band.send.hall', [-40, -6]))).toEqual([
      `wrong: ${AT}.band.send.hall: ${instead} "hall.level" in a section or as "level" in the moves of hall`,
    ])
    // Where no space is named, none is made up, and one that is not there has no level to move.
    for (const send of ['send', 'send.echo', 'sends.echo']) {
      expect(await told(whole(send, [-40, -6]))).toEqual([
        `wrong: parts.keys.moves.${send}: ${instead} "level" in the moves of that space`,
      ])
    }
  })
})

describe('one control under two names in a section', () => {
  const short = 'keys.cutoffHz'
  const sections = (all: JsonObject): JsonValue =>
    changed({ sections: all, form: Object.keys(all).join(' ') })
  const valuesIn = async (document: JsonValue): Promise<(readonly number[])[][]> =>
    (await read(document)).form.map(({ moves }) => moves.map(({ values }) => values))

  it('goes as the first of them says, and is told that the other was left out', async () => {
    const twice = sections({ A: { moves: { [CUTOFF]: [300, 5000], [short]: 800 } } })
    expect(await told(twice)).toEqual([
      `mended: ${AT}.${short}: was left out, since "${CUTOFF}" stands before it and moves the same: one of the two is enough`,
    ])
    expect(await valuesIn(twice)).toEqual([[[300, 5000]]])
  })

  it('is told how to say it where the other is taken over from another section', async () => {
    const A = { moves: { [CUTOFF]: [300, 5000] } }
    const other = sections({ A, B: { like: 'A', moves: { [short]: 800 } } })
    expect(await told(other)).toEqual([
      `mended: sections.B.moves.${short}: was left out, since "${CUTOFF}" moves the same and is taken over from A: under that name it stands in its place`,
    ])
    expect(await valuesIn(other)).toEqual([[[300, 5000]], [[300, 5000]]])
    // Which it does.
    const same = sections({ A, B: { like: 'A', moves: { [CUTOFF]: 800 } } })
    expect(await told(same)).toEqual([])
    expect(await valuesIn(same)).toEqual([[[300, 5000]], [[800]]])
  })

  it('is told once, and not again for each section that is like it', async () => {
    const A = { moves: { [CUTOFF]: [300, 5000], [short]: 800 } }
    expect(await told(sections({ A, B: { like: 'A' }, C: { like: 'B' } }))).toHaveLength(1)
  })
})

describe('a move over the whole piece', () => {
  it('stands on a part, a group, a space or the mix, under the name of the control alone', async () => {
    const document = changed({
      parts: {
        keys: {
          moves: {
            level: [-12, 0],
            pan: { lfo: 'sine', every: 16, from: -0.4, to: 0.4 },
            dynamics: ['p', 'f'],
            cutoff: [300, 5000],
            'auto-filter.cutoffHz': [200, 9000],
          },
        },
      },
      groups: { band: { moves: { level: [0, -6], 'auto-filter.cutoffHz': [900, 9000] } } },
      spaces: { hall: { moves: { level: [-6, 0], midDecay: [1, 6] } } },
      mix: { moves: { level: [-3, 0] } },
    })
    expect(await told(document)).toEqual([])
    const { moves, form } = await read(document)
    expect(form[0].moves).toEqual([])
    expect(moves.map(({ target }) => target)).toEqual([
      { kind: 'level', of: 'keys' },
      { kind: 'pan', of: 'keys' },
      { kind: 'dynamics', of: 'keys' },
      { kind: 'control', of: 'keys', device: 0, control: 'cutoff' },
      { kind: 'control', of: 'keys', device: 1, control: 'cutoffHz' },
      { kind: 'level', of: 'band' },
      { kind: 'control', of: 'band', device: 0, control: 'cutoffHz' },
      { kind: 'level', of: 'hall' },
      { kind: 'control', of: 'hall', device: 0, control: 'midDecay' },
      { kind: 'level', of: 'mix' },
    ])
    expect(moves[1]).toMatchObject({ values: [-0.4], lfo: { every: { beats: 16 } } })
  })

  it('has beats from the first of the piece to its last', async () => {
    const onBeats = (beat: number): JsonValue => [
      [0, -12],
      [beat, 0],
    ]
    expect(await told(whole('level', onBeats(16)))).toEqual([])
    expect((await read(whole('level', onBeats(16)))).moves[0]).toMatchObject({ beats: [0, 16] })
    expect(await told(whole('level', onBeats(17)))).toEqual([
      'wrong: parts.keys.moves.level[1][0]: is 17, and a beat of the piece goes from 0 to 16',
    ])
  })

  it('may name what it stands on, and is told that it need not', async () => {
    expect(await told(whole('keys.level', [-12, 0]))).toEqual([
      'mended: parts.keys.moves.keys.level: "level" is enough here, where everything that moves is of keys',
    ])
    expect((await read(whole('keys.level', [-12, 0]))).moves[0]).toMatchObject({
      target: { kind: 'level', of: 'keys' },
    })
  })

  it('is told of something that is not there, or is of something else', async () => {
    expect(await told(whole('cutof', [300, 5000]))).toEqual([
      expect.stringMatching(
        /^wrong: parts\.keys\.moves\.cutof: keys has nothing that moves called "cutof"\. It has level, pan, dynamics.* Nearest: cutoff/,
      ),
    ])
    expect(await told(whole('bass.level', [-12, 0]))).toEqual([
      'wrong: parts.keys.moves.bass.level: is of bass, and stands there, as in "parts": {"bass": {"moves": {"level": …}}}, or in a section',
    ])
    expect(await told(whole('hall.level', [-12, 0]))).toEqual([
      'wrong: parts.keys.moves.hall.level: is of hall, and stands there, as in "spaces": {"hall": {"moves": {"level": …}}}, or in a section',
    ])
  })

  it('is told with the space that keeps its name from being one that is there', async () => {
    for (const [move, said] of [
      ['keys .level', '"keys " is no part, no space and no group, '],
      [' keys.level', '" keys" is no part, no space and no group, '],
      ['keys.level ', 'keys has nothing that moves called "level ". It has level, '],
    ] as const) {
      const [issue] = await told(moving(move, [-12, 0]))
      expect(issue, move).toContain(`wrong: ${AT}.${move}: ${said}`)
    }
  })

  it('is told where one control is named twice', async () => {
    const twice = { cutoff: [300, 5000], 'dusk.cutoff': [900, 90] }
    expect(await told(changed({ parts: { keys: { moves: twice } } }))).toEqual([
      'wrong: parts.keys.moves.dusk.cutoff: is what "cutoff" moves, which stands here as well',
    ])
  })

  it('is told which of two devices it could be of', async () => {
    const two = changed({
      parts: { bass: { effects: ['ambient-comp', 'tremolo'], moves: { mix: [0, 1] } } },
    })
    expect(await told(two)).toEqual([
      'wrong: parts.bass.moves.mix: "mix" is a control of ambient-comp and tremolo: say which, as in "ambient-comp.mix"',
    ])
  })

  it('is told where it is written in another place, or under another word', async () => {
    const level = { level: [-12, 0] }
    expect(await told(changed({ moves: { 'keys.level': [-12, 0] } }))).toEqual([
      'wrong: moves: stands on what it moves, for the whole piece, as in "parts": {"keys": {"moves": {"level": [-12, 0]}}}, or in a section',
    ])
    for (const word of ['automation', 'lfo', 'lfos', 'modulation', 'automate', 'move']) {
      expect(await told(changed({ parts: { keys: { [word]: level } } }))).toEqual([
        `wrong: parts.keys.${word}: what moves stands in "moves", as in "moves": {"level": {"lfo": "sine", "every": 8, "from": -6, "to": 0}}`,
      ])
      expect(
        await told(changed({ sections: { A: { [word]: { 'keys.level': [-12, 0] } } } })),
      ).toEqual([
        `wrong: sections.A.${word}: what moves stands in "moves", as in "moves": {"keys.level": {"lfo": "sine", "every": 8, "from": -6, "to": 0}}`,
      ])
    }
    expect(await told(changed({ parts: { keys: { moves: [-12, 0] } } }))).toEqual([
      'wrong: parts.keys.moves: is a list of 2, where what moves is meant, written as an object',
    ])
  })

  it('is told of those words on a group, on a space and on the mix as well', async () => {
    const other = { automation: { level: [-12, 0] } }
    const places: [string, JsonObject][] = [
      ['groups.band', { groups: { band: other } }],
      ['spaces.hall', { spaces: { hall: other } }],
      ['mix', { mix: other }],
    ]
    for (const [place, change] of places) {
      expect(await told(changed(change))).toEqual([
        `wrong: ${place}.automation: what moves stands in "moves", as in "moves": {"level": {"lfo": "sine", "every": 8, "from": -6, "to": 0}}`,
      ])
    }
    expect(await told(changed({ spaces: { hall: { pan: 0.5 } } }))).toEqual([
      'wrong: spaces.hall.pan: there is no "pan" here, where device, preset, params, effects, level and moves can stand',
    ])
  })

  it('is kept in the document, which reads to the same piece', async () => {
    const document = changed({
      parts: { keys: { moves: { level: { lfo: 'sine', rate: '1/8', min: -6, max: 0 } } } },
      spaces: { hall: { moves: { level: [-6, 0] } } },
    })
    const first = await checkPiece(document)
    const again = await checkPiece(first.document)
    expect(again.document).toEqual(first.document)
    expect(again.piece?.moves).toEqual(first.piece?.moves)
    expect(first.piece?.moves).toHaveLength(2)
  })
})
