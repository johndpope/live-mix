// Instruments that the tool made, as they are heard: a piece plays each of them
// through the engine, and what comes out of that is measured. The faults of the
// recordings are known from their making, so it is known what has to be gone.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { Biquad, kWeightingCoefficients } from '../../core/analysis/loudness'
import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { apart, RATE } from '../../headless/__tests__/context-support'
import { pitchAt } from '../../headless/__tests__/kit-support'
import { readAssetsFromSource } from '../../headless/__tests__/support'
import { describeSoundsTool } from '../../headless/tools/describe-sounds'
import { callTool } from '../../headless/tools/tool'
import {
  dying,
  hertz,
  laid,
  RATE as MADE_AT,
  shaped,
  tone,
} from '../../library/__tests__/fixtures/made-audio'
import { centsHeard, type Pluck, pluck } from '../../library/instruments/__tests__/made-plucks'
import { type LibraryInstrument } from '../../library/types'
import { checked, heard, madeBy } from './instrument-heard'
import { type Attic, atticOf, filesOf } from './instrument-kit'

// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

function entryOf({ library }: Attic, name: string): LibraryInstrument {
  const found = library.instruments.named(name)
  if (!found || !('entry' in found)) throw new Error(JSON.stringify(found))
  return found.entry
}

// --- A kit --------------------------------------------------------------------------------

/** A drum that is a tone of its own, by which it is known again. */
const drum =
  (hz: number, seconds: number, db = 0) =>
  (): Float32Array =>
    shaped(tone(seconds, hz), (at) => 10 ** (db / 20) * dying(3 * seconds)(at))

/** What each take of the closed hat is known by, and the open one. */
const [HATS, OPEN] = [[6000, 7000, 8000], 3000]
/** How long the open hat rings as it was recorded. */
const RINGS_SEC = 1.4

const KIT: Readonly<Record<string, () => Float32Array>> = {
  ...{ 'Kicks/BD 1.wav': drum(60, 0.4), 'Kicks/BD 2.wav': drum(66, 0.4, -5) },
  ...{ 'Snares/SD 1.wav': drum(200, 0.25), 'Snares/SD 2.wav': drum(220, 0.25, 4) },
  ...{ 'Snares/SD 3.wav': drum(240, 0.25, -3), 'Snares/CP 1.wav': drum(1200, 0.2) },
  ...{ 'Snares/RS 1.wav': drum(900, 0.1), 'Hats/OH 1.wav': drum(OPEN, RINGS_SEC) },
  ...{ 'Hats/CH 1.wav': drum(HATS[0], 0.1), 'Hats/CH 2.wav': drum(HATS[1], 0.1, -4) },
  ...{ 'Hats/CH 3.wav': drum(HATS[2], 0.1, 3), 'Hats/Pedal 1.wav': drum(5000, 0.1) },
  ...{ 'Toms/LT 1.wav': drum(90, 0.4), 'Toms/MT 1.wav': drum(120, 0.4) },
  ...{ 'Toms/HT 1.wav': drum(160, 0.4), 'Others/CB 1.wav': drum(800, 0.3) },
  ...{ 'Others/Crash 1.wav': drum(3500, 1), 'Others/Ride 1.wav': drum(4200, 1) },
  ...{ 'Others/Shaker 1.wav': drum(9000, 0.1), 'Others/Conga 1.wav': drum(300, 0.3) },
}
const DRUMS = {
  ...{ kick: ['BD 1', 'BD 2'], snare: ['SD 1', 'SD 2', 'SD 3'], clap: 'CP 1', rim: 'RS 1' },
  ...{ 'closed hat': ['CH 1', 'CH 2', 'CH 3'], 'open hat': 'OH 1', 'pedal hat': 'Pedal 1' },
  ...{ 'low tom': 'LT 1', 'mid tom': 'MT 1', 'high tom': 'HT 1', cowbell: 'CB 1' },
  ...{ crash: 'Crash 1', ride: 'Ride 1', shaker: 'Shaker 1', conga: 'Conga 1' },
}

const STEP = 0.125
const steps = (rows: Readonly<Record<string, string>>): JsonObject => ({ steps: rows })
/** A bar that parts of one kit play, each its own. */
const barOf = (plays: Readonly<Record<string, JsonObject>>, sound = 'attic kit'): JsonObject => ({
  parts: Object.fromEntries(Object.keys(plays).map((part) => [part, { sound }])),
  sections: { A: { bars: 1, play: plays } },
})

describe('a kit of 20 recordings out of five folders, as it is heard', () => {
  let attic: Attic
  let before: unknown[]
  let keys: Readonly<Record<string, number>>

  beforeAll(async () => {
    attic = await atticOf(KIT)
    before = await filesOf(attic)
    const said = await madeBy(attic, { name: 'attic kit', drums: DRUMS })
    expect(said).toContain('a kit of 15 drums out of 20 recordings, which stay where they are')
    keys = entryOf(attic, 'attic kit').own?.drums ?? {}
  })
  afterAll(() => attic.close())

  it('leaves every file as it was, its bytes and its time', async () => {
    expect(before).toHaveLength(20)
    expect(await filesOf(attic)).toEqual(before)
  })

  /** The two hats: struck in the ways that a kit is played, each part with the part of it that is asked for. */
  const waysToPlay = (
    open: string,
    closed: string,
  ): readonly (readonly [string, () => JsonObject, string])[] => {
    const notesOf = (row: string, drum: string) =>
      [...row].flatMap((step, i) => (step === 'x' ? [[i / 4, 0.25, keys[drum], 100]] : []))
    return [
      ['in steps', () => barOf({ kit: steps({ 'open hat': open, 'closed hat': closed }) }), 'kit'],
      [
        'in notes',
        () =>
          barOf({
            kit: { notes: [...notesOf(open, 'open hat'), ...notesOf(closed, 'closed hat')] },
          }),
        'kit',
      ],
      [
        'in a kit that is split over two parts',
        () => barOf({ one: steps({ 'open hat': open }), two: steps({ 'closed hat': closed }) }),
        'one',
      ],
    ]
  }

  it.each(waysToPlay('x...............', '....x...........'))(
    'has its open hat 40 dB down within 30 ms of the closed one, %s',
    async (_, document, part) => {
      const x = (await heard(attic, document()))[part]
      const [struckSec, was] = [4 * STEP, pitchAt(x, OPEN, 4 * STEP - 0.005)]
      expect(was).toBeGreaterThan(-30)
      expect(pitchAt(x, OPEN, struckSec + 0.03) - was).toBeLessThan(-40)
      // It is not cut off in one moment, which would be a click.
      expect(pitchAt(x, OPEN, struckSec + 0.003) - was).toBeGreaterThan(-25)
    },
  )

  it.each(waysToPlay('....x...........', 'x...............'))(
    'has its open hat whole where no other one follows, %s',
    async (_, document, part) => {
      const x = (await heard(attic, document()))[part]
      const at = (sec: number): number => pitchAt(x, OPEN, 4 * STEP + sec, 0.02)
      // As it was recorded: 60 dB down after three times as long as it is.
      for (const sec of [0.3, 0.6, 0.9, 1.2]) {
        expect(at(sec) - at(0.05)).toBeCloseTo((-60 * (sec - 0.05)) / (3 * RINGS_SEC), 0)
      }
    },
  )

  it('has its open hat as much softer where the closed one ends it as it was told', async () => {
    const told = await madeBy(attic, { from: 'attic kit' })
    const [, whole, ended] =
      /open hat (-?[\d.]+) dB \((-?[\d.]+) dB where it is ended/.exec(told) ?? []
    // Over 0.4 s it falls by 14.3 dB a second, and over 0.15 s with silence after that.
    const fall = 60 / (3 * RINGS_SEC) / 10
    const over = (sec: number): number => (1 - 10 ** (-fall * sec)) / (fall * Math.LN10)
    const softer = 10 * Math.log10(over(0.15) / over(0.4))
    expect(Number(ended) - Number(whole)).toBeCloseTo(softer, 0)

    const open: JsonObject = { notes: [[0, 0.25, keys['open hat'], 100]] }
    const closed: JsonObject = { notes: [[0.3, 0.25, keys['closed hat'], 100]] }
    const { one: alone } = await heard(attic, barOf({ one: open }))
    const { one: stopped } = await heard(attic, barOf({ one: open, two: closed }))
    const heardSofter = loudnessFrom(stopped, 0) - loudnessFrom(alone, 0)
    expect(Math.abs(heardSofter - (Number(ended) - Number(whole)))).toBeLessThan(0.5)
  })

  it('plays three takes of one drum in turn, never one twice in a row and each as loud as the others', async () => {
    const taken = async (document: JsonObject, part: string): Promise<number[]> => {
      const x = (await heard(attic, document))[part]
      return Array.from({ length: 16 }, (_, i) => {
        const levels = HATS.map((hz) => pitchAt(x, hz, i * STEP + 0.02, 0.02))
        const most = Math.max(...levels)
        loudest.push(most)
        // The others are not heard with it.
        expect(levels.filter((level) => level > most - 40)).toHaveLength(1)
        return levels.indexOf(most)
      })
    }
    const loudest: number[] = []
    const all = 'xxxxxxxxxxxxxxxx'
    const notes = Array.from({ length: 16 }, (_, i) => [i / 4, 0.25, keys['closed hat'], 100])
    for (const [document, part] of [
      [barOf({ kit: steps({ 'closed hat': all }) }), 'kit'],
      [barOf({ kit: { notes } }), 'kit'],
      [
        barOf({ one: steps({ kick: 'x...x...x...x...' }), two: steps({ 'closed hat': all }) }),
        'two',
      ],
    ] as const) {
      const takes = await taken(document, part)
      expect(new Set(takes).size).toBe(3)
      expect(takes.filter((take, i) => take === takes[i - 1])).toEqual([])
    }
    // They were recorded up to 7 dB apart. The ear has the higher ones a little louder, so they are not the same here.
    expect(Math.max(...loudest) - Math.min(...loudest)).toBeLessThan(1.5)
  })

  it('stays as it is for a piece that was made with it, whatever becomes of the name', async () => {
    const document = barOf({ kit: steps({ 'open hat': 'x.......', 'closed hat': '....x...' }) })
    const { kept } = await checked(attic, document)
    const first = (await heard(attic, kept)).kit
    await madeBy(attic, { from: 'attic kit', change: { drums: { 'open hat': { level: -6 } } } })
    expect(apart((await heard(attic, kept)).kit, first)).toBe(0)
    // A piece that says the name plays the newest one.
    const now = (await heard(attic, document)).kit
    expect(pitchAt(now, OPEN, 0.1, 0.02) - pitchAt(first, OPEN, 0.1, 0.02)).toBeCloseTo(-6, 1)
  })
})

// --- One recording of many notes ------------------------------------------------------------

/** How many cents a sound is off a pitch from one second to another, by how its lowest partial goes round, each moment as much as it is loud. */
function centsOff(
  x: Float32Array,
  hz: number,
  [fromSec, seconds]: readonly [number, number],
  rate = RATE,
): number {
  const [from, count] = [Math.round(fromSec * rate), Math.round(seconds * rate)]
  // Over whole periods of the note all of its other partials come to nothing.
  const window = Math.round((8 * rate) / hz)
  const re = new Float64Array(count + window + 1)
  const im = new Float64Array(count + window + 1)
  for (let i = 0; i < count + window; i += 1) {
    const phase = (2 * Math.PI * hz * i) / rate
    const value = x[from + i] ?? 0
    re[i + 1] = re[i] + value * Math.cos(phase)
    im[i + 1] = im[i] - value * Math.sin(phase)
  }
  let [turns, all] = [0, 0]
  for (let i = 0; i + window < count; i += window) {
    const [a, b] = [i, i + window].map((at) => [re[at + window] - re[at], im[at + window] - im[at]])
    const angle = Math.atan2(b[1] * a[0] - b[0] * a[1], b[0] * a[0] + b[1] * a[1])
    const loud = Math.hypot(a[0], a[1])
    turns += loud * (angle / (2 * Math.PI * window)) * rate
    all += loud
  }
  return 1200 * Math.log2(1 + turns / all / hz)
}

/** How loud the ear has it from a second on, over its loudest 0.4 s, in dB. */
function loudnessFrom(x: Float32Array, fromSec: number): number {
  const from = Math.round(fromSec * RATE)
  // A part that is over sooner is silent for the rest of that second.
  const weighted = new Float32Array(RATE)
  weighted.set(x.subarray(from, from + RATE))
  for (const coefficients of Object.values(kWeightingCoefficients(RATE))) {
    const filter = new Biquad(coefficients)
    for (let i = 0; i < weighted.length; i += 1) weighted[i] = filter.process(weighted[i])
  }
  const [length, hop] = [0.4 * RATE, 0.01 * RATE]
  let most = 0
  for (let at = 0; at + length <= weighted.length; at += hop) {
    let sum = 0
    for (let i = at; i < at + length; i += 1) sum += weighted[i] ** 2
    most = Math.max(most, sum / length)
  }
  return 10 * Math.log10(most)
}

/** How far each value is from the one straight line that is nearest to all of them. */
function fromLine(points: readonly (readonly [at: number, value: number])[]): number[] {
  const mean = (values: readonly number[]): number =>
    values.reduce((sum, value) => sum + value, 0) / values.length
  const [at, value] = [mean(points.map(([x]) => x)), mean(points.map(([, y]) => y))]
  const slope =
    mean(points.map(([x, y]) => (x - at) * (y - value))) / mean(points.map(([x]) => (x - at) ** 2))
  return points.map(([x, y]) => y - value - slope * (x - at))
}

describe('an instrument out of one take of 16 different notes, as it is heard', () => {
  /** What was played: the key, how far it is out of tune and how loud. Two of them come twice. */
  const PLAYED: readonly Pluck[] = [
    ...[
      { key: 52, cents: 12, db: 2 },
      { key: 45, cents: -9, db: -3 },
      { key: 59, cents: 7, db: 1 },
      { key: 64, cents: -14, db: 3 },
      { key: 40, cents: 10, db: -2 },
      { key: 55, cents: 5, db: 0, glide: 8 },
    ],
    ...[
      { key: 50, cents: -12, db: 3 },
      { key: 45, cents: 4, db: 2 },
      { key: 62, cents: 9, db: -3 },
      { key: 47, cents: -6, db: 2 },
      { key: 57, cents: 14, db: -1 },
      { key: 43, cents: -8, db: 1 },
    ],
    ...[
      { key: 59, cents: -10, db: -2 },
      { key: 66, cents: 6, db: 2 },
      { key: 60, cents: -4, db: -3 },
      { key: 69, cents: 13, db: 0 },
      { key: 48, cents: -11, db: 3 },
    ],
  ].flat()
  /** The one that the next stroke comes over before it is heard. */
  const DROWNED = { key: 54, cents: 3, db: -2 }
  const EVERY = 1.2
  /** It is struck a tenth of a second before the last one. */
  const LAST = 0.3 + EVERY * (PLAYED.length - 1)

  /** A string until a finger is laid on it. */
  const until = (seconds: number, its: Pluck): Float32Array =>
    shaped(pluck(its, seconds), (at) => Math.min(1, (seconds - at) / 0.01))
  const take = (): Float32Array =>
    laid(LAST + 1.6, [
      ...PLAYED.map(
        (its, i) => [0.3 + EVERY * i, until(EVERY - 0.02, { ...its, seed: i + 1 })] as const,
      ),
      [LAST - 0.1, until(0.1, { ...DROWNED, seed: 99 })],
    ])

  let attic: Attic
  let said: string
  const KEYS = [...new Set(PLAYED.map(({ key }) => key))].sort((a, b) => a - b)

  beforeAll(async () => {
    attic = await atticOf({ 'Takes/guitar take.wav': take })
    said = await madeBy(attic, { name: 'evening guitar', of: 'guitar take' })
  })
  afterAll(() => attic.close())

  /** Each of these keys for a second, one after the other with as much between them. */
  async function struck(keys: readonly number[], over: JsonObject = {}): Promise<Float32Array> {
    const notes = keys.map((key, i) => [2 * i, 1, key, 100])
    const { guitar } = await heard(attic, {
      tempo: 60,
      parts: { guitar: { sound: 'evening guitar', ...over } },
      sections: { A: { bars: Math.ceil(keys.length / 2), play: { guitar: { notes } } } },
    })
    return guitar
  }

  it('has the fifteen that are heard, says which come in turn, and which one was left out and why', () => {
    expect(KEYS).toHaveLength(15)
    expect(said).toContain(
      '- keys: E2, G2, A2 (2 in turn), B2, C3, D3, E3, G3, A3, B3 (2 in turn), C4, D4, E4, F#4, A4.',
    )
    expect(said).toMatch(
      /- weak: 1 of the 18 strokes of "guitar take" is left out: .* \(at 19\.4 s\)\./,
    )
  })

  it('has every key within 5 cents over its first second, and as loud as the line of the others within 1.5 dB', async () => {
    const x = await struck(KEYS)
    const cents = KEYS.map((key, i) => centsOff(x, hertz(key), [2 * i + 0.02, 0.98]))
    expect(cents.filter((off) => !(Math.abs(off) < 5))).toEqual([])
    const levels = KEYS.map((key, i) => [key, loudnessFrom(x, 2 * i)] as const)
    expect(fromLine(levels).filter((off) => !(Math.abs(off) < 1.5))).toEqual([])
  })

  it('is measured by what tells how far out each of them was played', () => {
    const recorded = take()
    PLAYED.forEach((its, i) => {
      const off = centsOff(recorded, hertz(its.key), [0.32 + EVERY * i, 0.98], MADE_AT)
      expect(Math.abs(off - centsHeard(its))).toBeLessThan(0.5)
    })
  })

  /** The strokes of one key, each a second long. */
  const strokesOf = async (key: number, sound?: string): Promise<Float32Array[]> => {
    const x = await struck([key, key, key, key], sound === undefined ? {} : { sound })
    return [0, 1, 2, 3].map((i) => x.slice(2 * i * RATE, (2 * i + 1) * RATE))
  }
  /** What is left of a stroke that was struck two seconds before one is not heard, and is there. */
  const SAME = 0.002

  it('plays the two takes of a key in turn', async () => {
    const strokes = await strokesOf(45)
    expect(apart(strokes[0], strokes[2])).toBeLessThan(SAME)
    expect(apart(strokes[1], strokes[3])).toBeLessThan(SAME)
    expect(apart(strokes[0], strokes[1])).toBeGreaterThan(0.05)
  })

  it('has a level that is asked for on one key at every stroke of it', async () => {
    const [first, second] = await strokesOf(52)
    // One take alone would be the same again and again, so a short note has those of the notes beside it.
    expect(apart(first, second)).toBeGreaterThan(0.05)
    await madeBy(attic, { from: 'evening guitar', change: { notes: { E3: { level: -4 } } } })
    const softer = await strokesOf(52)
    expect(softer.every((stroke) => apart(stroke, softer[0]) < SAME)).toBe(true)
    expect(loudnessFrom(softer[0], 0) - loudnessFrom(first, 0)).toBeCloseTo(-4, 1)
  })
})

describe('strings that were cut while they rang, as they are heard where a note is longer', () => {
  const DEAD = expect.stringMatching(
    /^- weak: E3 \(0\.3 s\) is cut while it sounds, and a longer note stops dead there\. /,
  )
  /** What is told as weak of each instrument, and what each part plays: a bar for the low string and one for the high one. */
  const told: Record<string, readonly string[]> = {}
  let sounds: Record<string, Float32Array>
  const levelOf = (name: string, sec: number): number => {
    const part = sounds[name].slice(Math.round(sec * RATE), Math.round((sec + 0.05) * RATE))
    return 10 * Math.log10(part.reduce((sum, value) => sum + value ** 2, 1e-12) / part.length)
  }

  beforeAll(async () => {
    // They fall by 6 dB a second and a little more, so one has fallen by 2 dB and one by 9.
    const attic = await atticOf({
      'Evening/low e.wav': () => pluck({ key: 40, rings: 10 }, 1.4),
      'Evening/high e.wav': () => pluck({ key: 52, rings: 10 }, 0.3),
    })
    try {
      for (const name of ['cut guitar', 'cut evening']) {
        const said = await madeBy(attic, { name, notes: ['low e', 'high e'] })
        told[name] = said.split('\n').filter((line) => line.startsWith('- weak'))
      }
      const long = { notes: 'E2:3 r:1 E3:3 r:1' }
      const short = { notes: 'r:4 E3:0.25 r:3.75' }
      sounds = await heard(attic, {
        tempo: 60,
        parts: {
          guitar: { sound: 'cut guitar' },
          evening: { sound: 'cut evening' },
          pedalled: { sound: 'cut guitar', pedal: 'bars' },
        },
        sections: { A: { bars: 2, play: { guitar: long, evening: long, pedalled: short } } },
      })
    } finally {
      await attic.close()
    }
  })

  it('ring on from wherever that was, where the name says that they were plucked', () => {
    expect(told['cut guitar']).not.toContainEqual(DEAD)
    // From before the place where each is cut to a tenth of a second after it.
    expect(levelOf('guitar', 1.3) - levelOf('guitar', 1.5)).toBeLessThan(6)
    expect(levelOf('guitar', 4.2) - levelOf('guitar', 4.4)).toBeLessThan(6)
  })

  it('ring on for as long as a pedal holds them, far beyond what was recorded', () => {
    expect(levelOf('pedalled', 4.1) - levelOf('pedalled', 7.9)).toBeLessThan(12)
  })

  it('ring on where they had become 6 dB softer and stop dead before that, as the tool says, where nothing tells what they are', () => {
    expect(told['cut evening']).toContainEqual(DEAD)
    expect(levelOf('evening', 1.3) - levelOf('evening', 1.5)).toBeLessThan(6)
    expect(levelOf('evening', 4.2) - levelOf('evening', 4.4)).toBeGreaterThan(30)
  })
})

describe('a soft and a hard take of one key, as they are heard', () => {
  const RANGE = '- from pp to ff: 12 dB by its recordings. A part plays it so with "range":12'
  let attic: Attic
  beforeAll(async () => {
    attic = await atticOf({
      'Guitar/a soft.wav': () => pluck({ key: 45, db: -14, seed: 1 }, 1.6),
      'Guitar/a hard.wav': () => pluck({ key: 45, db: -2, seed: 2 }, 1.6),
    })
    const said = await madeBy(attic, {
      name: 'evening guitar',
      notes: { A2: ['a hard', 'a soft'] },
    })
    expect(said).toContain('12 dB apart as they were played')
    expect(said).toContain(RANGE)
  })
  afterAll(() => attic.close())

  it('are as far apart as they were played, where a part asks for what is told of them', async () => {
    const { text } = await callTool(describeSoundsTool, { sounds: ['evening guitar'] }, attic.host)
    expect(text).toContain(RANGE)
    // What a piece has for pp and for ff, of 127.
    const notes = [
      [0, 1, 45, 33],
      [2, 1, 45, 112],
    ]
    const { guitar } = await heard(attic, {
      tempo: 60,
      parts: { guitar: { sound: 'evening guitar', range: 12 } },
      sections: { A: { bars: 1, play: { guitar: { notes } } } },
    })
    expect(loudnessFrom(guitar, 2) - loudnessFrom(guitar, 0)).toBeCloseTo(12, 0)
  })

  it('are played in turn and as loud as each other once they are said to be for all strokes', async () => {
    const all = { strength: [1, 127] }
    const said = await madeBy(attic, { from: 'evening guitar', change: { notes: { A2: all } } })
    expect(said).toContain('- A2: "a soft" and "a hard" in turn\n')
    const notes = [0, 1, 2, 3].map((i) => [2 * i, 1, 45, 100])
    const { guitar } = await heard(attic, {
      tempo: 60,
      parts: { guitar: { sound: 'evening guitar' } },
      sections: { A: { bars: 2, play: { guitar: { notes } } } },
    })
    const [first, second, third] = [0, 1, 2].map((i) =>
      guitar.slice(2 * i * RATE, (2 * i + 1) * RATE),
    )
    expect(apart(first, second)).toBeGreaterThan(0.05)
    expect(apart(first, third)).toBeLessThan(0.002)
    // They were played 12 dB apart.
    expect(Math.abs(loudnessFrom(first, 0) - loudnessFrom(second, 0))).toBeLessThan(0.5)
  })
})
