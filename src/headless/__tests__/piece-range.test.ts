// How far a part goes from pp to ff where its document says it: how that is
// read, and how loud what plays the part is at either mark then, whatever that
// is.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { ParamLane } from '../../core/automation/ParamLane'
import { type JsonObject, type JsonValue } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { noteFrequency } from '../../dsp/note-frequency'
import { madeSound } from '../../library/__tests__/made-sounds'
import { issueLine } from '../issues'
import { DYNAMICS } from '../music'
import { checkPiece } from '../piece/check'
import { type PartSound, type PiecePart } from '../piece/format'
import { prepare } from '../piece/prepare'
import { dbOf, hear, HOP_SEC } from '../piece/series'
import { shelfSound } from '../piece/shelf'
import { renderStretch, type StretchJob } from '../piece/stretch-job'
import { type Work } from '../piece/work'
import { RATE } from './context-support'
import { bowed, finderOf, played, recording, STRICT, take, tone } from './piece-support'
import { type Recorded, soundOf } from './shelf-support'
import { readAssetsFromSource } from './support'

// Whole notes of many instruments are made here.
vi.setConfig({ testTimeout: 60_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

/** The part of a piece of one, and what is said of it. */
async function read(
  part: JsonObject,
  ...sounds: readonly PartSound[]
): Promise<{ part: PiecePart | undefined; said: string[] }> {
  const { piece, issues } = await checkPiece(
    {
      ...{ title: 'A test', tempo: 120, parts: { a: part } },
      sections: { A: { bars: 1, play: { a: part.sound === 'drum-kit' ? 'C1:4' : 'C4:4' } } },
    },
    { finder: finderOf(...sounds) },
  )
  const said = issues.filter(({ path }) => path.startsWith('parts.a')).map(issueLine)
  return { part: piece?.parts[0], said }
}
const piano = (more: JsonObject): JsonObject => ({ sound: 'felt-piano', ...more })

describe('the range of a part', () => {
  it('is what it is written as, in dB, and nothing where nothing is said of it', async () => {
    const { part, said } = await read(piano({ range: 24 }))
    expect([part?.rangeDb, said]).toEqual([24, []])
    expect((await read(piano({ range: '18' }))).part?.rangeDb).toBe(18)
    const plain = await read(piano({}))
    expect(plain.part).toBeDefined()
    expect(plain.part).not.toHaveProperty('rangeDb')
    expect(plain.said).toEqual([])
  })

  it('goes from 3 dB to 40, and is brought there where it is more or less', async () => {
    for (const [asked, is] of [
      [60, 40],
      [0, 3],
      [-6, 3],
    ]) {
      const { part, said } = await read(piano({ range: asked }))
      expect(part?.rangeDb).toBe(is)
      expect(said).toEqual([
        `parts.a.range: the dB from pp to ff goes from 3 to 40: ${asked} was brought to ${is}`,
      ])
    }
  })

  it.each([
    [['pp', 'ff'], 'a list of 2'],
    ['wide', '"wide"'],
    [{ from: 20, to: 100 }, 'an object'],
  ] as const)('is refused where it is %j', async (range, shown) => {
    const { part, said } = await read(piano({ range: range as JsonValue }))
    expect(part).toBeUndefined()
    expect(said).toEqual([
      `parts.a.range: is ${shown}, where the dB from pp to ff is meant, from 3 to 40`,
    ])
  })

  it('is no two notes, and says where the lowest and the highest note are said', async () => {
    for (const range of [['C3', 'A4'], 'C3-A4', 'C3 to A4']) {
      const { part, said } = await read(piano({ range }))
      expect(part).toBeUndefined()
      expect(said).toEqual([
        'parts.a.range: is two notes, where the dB from pp to ff is meant, from 3 to 40: how low and how high a part goes is said where it follows the chords, {"follow": "chords", "range": ["C3", "C5"]}',
      ])
    }
    // Two numbers can be the least and the most in dB as well as they can be notes.
    const { said } = await read(piano({ range: '12-24' }))
    expect(said).toEqual([
      'parts.a.range: is "12-24", where the dB from pp to ff is meant, from 3 to 40',
    ])
  })

  it('is understood by the names that other programs have for it, with a word about it', async () => {
    for (const name of ['dynamicRange', 'dynamic range', 'velocity_range']) {
      const { part, said } = await read(piano({ [name]: 20 }))
      expect(part?.rangeDb, name).toBe(20)
      expect(said).toEqual([`parts.a.${name}: was read as "range": 20, the dB from pp to ff`])
    }
    // All of it is the square of how hard a note is struck, and half of it is half of the way there.
    const all = 40 * Math.log10(112 / 33)
    const less = (velocity: number): number => 1 - 0.5 * (1 - (velocity / 127) ** 2)
    const half = 20 * Math.log10(less(112) / less(33))
    for (const [name, percent, is] of [
      ['amp_veltrack', 100, all],
      ['ampVelTrack', 1, all],
      ['velocity sensitivity', 50, half],
      ['velTrack', 0.5, half],
    ] as const) {
      const { part, said } = await read(piano({ [name]: percent }))
      expect(part?.rangeDb, name).toBeCloseTo(is, 1)
      expect(said, name).toEqual([
        `parts.a.${name}: was read as "range": ${part?.rangeDb}, the dB from pp to ff that ${percent > 1 ? percent : 100 * percent} percent of it comes to`,
      ])
    }
    // Nothing of it is less than there can be.
    const none = await read(piano({ amp_veltrack: 0 }))
    expect(none.part?.rangeDb).toBe(3)
  })

  it('is refused where it is said twice, by its own name and by another', async () => {
    const { part, said } = await read(piano({ range: 20, dynamicRange: 30 }))
    expect(part).toBeUndefined()
    expect(said).toEqual(['parts.a.dynamicRange: says the same as "range", which stands beside it'])
  })

  it('is refused for a kit, whose drums have no marks between them', async () => {
    const { said } = await read({ sound: 'drum-kit', range: 20 })
    expect(said).toEqual([
      'parts.a.range: is for what is played by notes, and "Drum Kit" is a kit: how hard each of its drums is struck is said in its steps',
    ])
  })

  it('goes before how far a sampler is set to go, and says so', async () => {
    const sound = await soundOf(TWO_LAYERS)
    const { part, said } = await read(
      { sound: sound.id, range: 20, params: { velocity: 0.2 } },
      sound,
    )
    expect(part?.rangeDb).toBe(20)
    expect(said).toEqual([
      'parts.a.params.velocity: is left out, since "range" says how much louder harder is',
    ])
  })

  it('goes before how deep a hand is told to go on the part, and says so', async () => {
    const told = async (part: JsonObject): Promise<string[]> => (await read(piano(part))).said
    expect(await told({ range: 24, performing: { depth: 1.5 } })).toEqual([
      'parts.a.performing.depth: is not used, since "range" says how much louder harder is',
    ])
    // A hand that is told nothing of it is one like any other, and so is one on a part that has none.
    expect(await told({ range: 24, performing: 'piano' })).toEqual([])
    expect(await told({ performing: { depth: 1.5 } })).toEqual([])
    // A range that cannot be read says nothing.
    expect(await told({ range: 'far', performing: { depth: 1.5 } })).toEqual([
      expect.stringContaining('parts.a.range: is "far"'),
    ])
  })
})

// --- What it comes to ---------------------------------------------------------------

/** A recording of a string that is struck so hard, which rings for three seconds. */
const string = (note: number, gain: number): Recorded['audio'] =>
  take(3, (sec) => tone(noteFrequency(note), gain)(sec) * Math.exp(-sec))
/** Three keys with a soft layer and one that was recorded 17 dB louder. */
const TWO_LAYERS: Recorded[] = [48, 60, 72].flatMap((note) => [
  {
    note,
    audio: string(note, 0.05),
    zone: { lowNote: note - 6, highNote: note + 5, highVelocity: 70 },
  },
  {
    note,
    audio: string(note, 0.35),
    zone: { lowNote: note - 6, highNote: note + 5, lowVelocity: 71 },
  },
])

/** One recording of a note that its file says can be held, as a library has it. */
async function heldNote(): Promise<PartSound> {
  // So many waves a second that it goes round without a seam.
  const audio = take(3, tone(262, 0.3))
  const loop = { startFrame: RATE, endFrame: 2 * RATE }
  const entry = madeSound('A held note C4.wav', { seconds: 3, facts: { loop } })
  const found = await shelfSound(
    {
      ...{ get: () => entry, credit: () => undefined },
      ...{ missing: () => Promise.resolve(null), audio: () => Promise.resolve(audio) },
    },
    entry.id,
  )
  if (!found || 'wrong' in found) throw new Error(found?.wrong ?? 'there is no such sound')
  return found.sound
}

interface Sounding {
  readonly job: StretchJob
  /** How strong it is in each tenth of a second, as the ear weighs it. */
  readonly power: Float32Array
  readonly left: Float32Array
  readonly work: Work
}

/** A piece of one part that plays this to the letter, a beat a second, made into sound as one stretch. */
const sounding = (
  part: JsonObject,
  play: string | string[],
  ...sounds: readonly PartSound[]
): Promise<Sounding> => soundingIn(part, { play: { a: play } }, sounds)

/** The same for all that is in its section. */
async function soundingIn(
  part: JsonObject,
  section: { readonly play: { readonly a: string | string[] }; readonly moves?: JsonObject },
  sounds: readonly PartSound[],
): Promise<Sounding> {
  const bars = [section.play.a].flat()[0].split('|').length
  const { piece, issues } = await checkPiece(
    {
      ...{ title: 'A test', tempo: 60, feel: STRICT, parts: { a: part } },
      sections: { A: { bars, ...section } },
    },
    { finder: finderOf(...sounds) },
  )
  if (!piece) throw new Error(issues.map(issueLine).join('\n'))
  const [{ work }] = prepare(piece, RATE).parts
  const job = await work[0].job()
  const { audio } = await renderStretch(job, { sliceMs: 0 })
  return { job, power: hear(audio).power, left: audio.channels[0], work: work[0] }
}

/** How loud it is for a while from a second on, in dB, with where the stretch begins before the piece counted. */
const loud = ({ power }: Sounding, atSec: number, seconds = 0.8): number => {
  const [from, to] = [atSec, atSec + seconds].map((sec) => Math.round(sec / HOP_SEC))
  return 10 * Math.log10(power.slice(from, to).reduce((sum, each) => sum + each, 0) / (to - from))
}
/** A key at pp and at ff, each with three seconds to ring out. */
const BOTH = (key: string): string => `${key}:1@pp r:3 | ${key}:1@ff r:3`
const wide = (made: Sounding): number => loud(made, 4) - loud(made, 0)

describe('a part with a range', () => {
  it.each([
    // What each has as it comes is far from both, one way or the other.
    ['tine-piano', 'C4', 24, 5],
    ['organ', 'C4', 24, 8],
    ['mallets', 'C5', 30, 6],
    ['sub-bass', 'C2', 24, 3],
    ['wavetable', 'C4', 24, 4],
    // Of itself this one goes 6 dB on the first of these keys, 27 on the next and 14 on the last.
    ['felt-piano', 'F#2', 24, 10],
    ['felt-piano', 'B4', 24, 10],
    ['felt-piano', 'E4', 24, 10],
  ])('has %s go so far from pp to ff on %s', async (sound, key, ...ranges) => {
    for (const range of ranges) {
      const made = await sounding({ sound, range }, BOTH(key))
      expect(Math.abs(wide(made) - range), `${range}: ${wide(made)}`).toBeLessThan(1.1)
    }
  })

  it('has an instrument of a library go so far, whatever its recordings differ by', async () => {
    const [grand, bow] = [await soundOf(TWO_LAYERS, 'piano'), await soundOf(TWO_LAYERS, 'strings')]
    for (const sound of [grand, bow]) {
      for (const range of [10, 24, 36]) {
        const made = await sounding({ sound: sound.id, range }, BOTH('C4'), sound)
        expect(wide(made), sound.name).toBeCloseTo(range, 0)
      }
      // As it comes it is 16 dB: hard notes are louder by the power of 1.5.
      const plain = await sounding({ sound: sound.id }, BOTH('C4'), sound)
      expect(wide(plain)).toBeCloseTo(30 * Math.log10(112 / 33), 0)
    }
  })

  it('has a sampler go so far, however little it is set to answer', async () => {
    const params = { velocity: 0.2 }
    for (const sound of [await soundOf(TWO_LAYERS, 'piano'), await heldNote()]) {
      const plain = await sounding({ sound: sound.id, params }, BOTH('C4'), sound)
      expect(wide(plain), sound.name).toBeLessThan(2)
      const made = await sounding({ sound: sound.id, params, range: 24 }, BOTH('C4'), sound)
      expect(wide(made), sound.name).toBeCloseTo(24, 0)
    }
  })

  it('has a recording that is played by notes go so far', async () => {
    const pluck = recording('a pluck', {
      ...{ seconds: 1, note: 60 },
      takes: () => Promise.resolve([take(1, tone(noteFrequency(60), 0.5))]),
    })
    for (const range of [6, 24]) {
      const made = await sounding({ sound: 'a pluck', range }, BOTH('C4'), pluck)
      expect(wide(made)).toBeCloseTo(range, 0)
    }
    expect(wide(await sounding({ sound: 'a pluck' }, BOTH('C4'), pluck))).toBeCloseTo(
      dbOf(112 / 33),
      0,
    )
  })

  it('is louder with every mark', async () => {
    // Between those two its own law is a straight line but for a dB. Under pp this one has it bend up by
    // three, and with a range as small as that ppp is no softer.
    for (const [range, softest] of [
      [5, 'pp'],
      [40, 'ppp'],
    ] as const) {
      const all = Object.keys(DYNAMICS)
      const marks = all.slice(all.indexOf(softest))
      const bars = marks.map((mark, i) => `${i > 0 && i % 2 === 0 ? '| ' : ''}C4:1@${mark} r:1`)
      if (marks.length % 2 > 0) bars.push('r:2')
      const made = await sounding({ sound: 'tine-piano', range }, bars.join(' '))
      const levels = marks.map((_, i) => loud(made, 2 * i))
      for (let i = 1; i < levels.length; i += 1) {
        expect(levels[i] - levels[i - 1], `${range} ${marks[i]}`).toBeGreaterThan(range / 24)
      }
    }
  })

  it('leaves a note that rings as it is while a softer one is struck', async () => {
    const part = { sound: 'tine-piano', range: 30 }
    const alone = await sounding(part, 'C3:4@ff')
    const both = await sounding(part, ['C3:4@ff', 'r:2 C5:2@pp'])
    expect(both.job.hands?.length).toBe(1)
    const low = (made: Sounding, sec: number): number => toneOf(made.left, 48, sec)
    for (const sec of [1.8, 2.05, 2.4, 3]) {
      expect(low(both, sec) - low(alone, sec), `${sec}`).toBeCloseTo(0, 1)
    }
  })

  it.each<[string, JsonObject]>([
    ['as it is set', {}],
    ['where that moves', { 'a.pedalNoise': [0.8, 0.8] }],
  ])(
    'has a pedal that is as loud as it is %s, however many strengths are played',
    async (_, more) => {
      const strengths = [20, 35, 50, 65, 80, 95, 110, 125]
      const notes = strengths.map((each) => `E4:.5@${each}`).join(' ')
      // It goes down and comes up where nothing is heard any more.
      const pedal = [
        [0, 0],
        [7, 0],
        [7.05, 1],
        [9, 1],
        [9.05, 0],
      ]
      const section = {
        play: { a: `${notes} | r:4 | r:4` },
        moves: { 'a.sustain': pedal, ...more },
      }
      const plain = await soundingIn({ sound: 'felt-piano' }, section, [])
      const made = await soundingIn({ sound: 'felt-piano', range: 9 }, section, [])
      expect(loud(plain, 6.4, 0.4)).toBeLessThan(-100)
      for (const sec of [7, 9]) {
        expect(loud(plain, sec, 0.4)).toBeGreaterThan(-60)
        expect(loud(made, sec, 0.4) - loud(plain, sec, 0.4), `${sec}`).toBeCloseTo(0, 0)
      }
    },
  )

  it('turns one voice from note to note, and none before the next is struck', async () => {
    const line = 'C2:1@ff C2:1@pp C2:1@ff C2:1@pp'
    const plain = await sounding({ sound: 'sub-bass' }, line)
    const turned = await sounding({ sound: 'sub-bass', range: 24 }, line)
    // How far each note is turned, at three places in it.
    const at = (sec: number): number => levelOf(turned.left, sec) - levelOf(plain.left, sec)
    const turns = [0, 1, 2, 3].map((note) => [0.1, 0.5, 0.93].map((share) => at(note + share)))
    for (const [first, ...rest] of turns)
      for (const each of rest) expect(each).toBeCloseTo(first, 1)
    expect(turns[2][0]).toBeCloseTo(turns[0][0], 1)
    expect(turns[0][0] - turns[1][0]).toBeGreaterThan(15)
    // It is one instrument all along, so nothing of a note sounds on under the next.
    expect(turned.job.hands).toHaveLength(1)
  })

  it('goes so far with the marks of a move, where it swells and where each note is struck', async () => {
    const swelled = async (sound: PartSound, range?: number): Promise<number> => {
      const { a } = await played(
        {
          parts: { a: { sound: sound.id, ...(range === undefined ? {} : { range }) } },
          sections: { A: { bars: 4, play: { a: 'C4:16' }, moves: { 'a.dynamics': ['pp', 'ff'] } } },
        },
        sound,
      )
      const lane = new ParamLane({ breakpoints: a.swell ?? [], defaultValue: 1 })
      // The very end of a move is held to where the next one begins.
      return dbOf(lane.valueAt(7.99) / lane.valueAt(0))
    }
    for (const range of [8, 30]) {
      expect(await swelled(bowed('whole'), range)).toBeCloseTo(range, 0)
      expect(await swelled(bowed('struck'), range)).toBeCloseTo(range, 0)
    }
    expect(await swelled(bowed('whole'))).toBeCloseTo(30 * Math.log10(112 / 33), 0)
  })

  it('is part of what its work is known by, and nothing is where it says none', async () => {
    const sound = await soundOf(TWO_LAYERS, 'piano')
    for (const [id, ...sounds] of [['felt-piano'], [sound.id, sound]] as const) {
      const keys = await Promise.all(
        [undefined, 20, 21].map(async (range) => {
          const part = { sound: id, ...(range !== undefined && { range }) }
          return (await sounding(part, 'C4:4', ...sounds)).work.key
        }),
      )
      expect(new Set(keys).size).toBe(3)
      expect(keys.map((key) => (JSON.parse(key) as JsonObject).rangeDb)).toEqual([
        undefined,
        20,
        21,
      ])
      expect(keys[0]).not.toContain('range')
    }
  })
})

/** How loud 40 ms are around a second, in dB. */
function levelOf(x: Float32Array, sec: number): number {
  const [from, to] = [sec - 0.02, sec + 0.02].map((at) => Math.round(at * RATE))
  let sum = 0
  for (let i = from; i < to; i += 1) sum += x[i] ** 2
  return 10 * Math.log10(sum / (to - from))
}

/** How much there is of a note in 200 ms around a second, in dB. */
function toneOf(x: Float32Array, note: number, sec: number): number {
  const count = Math.round(0.2 * RATE)
  const from = Math.round(sec * RATE) - (count >> 1)
  const step = (2 * Math.PI * noteFrequency(note)) / RATE
  let [re, im] = [0, 0]
  for (let i = 0; i < count; i += 1) {
    const value = x[from + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / count))
    re += value * Math.cos(step * i)
    im -= value * Math.sin(step * i)
  }
  return 10 * Math.log10(re * re + im * im)
}
