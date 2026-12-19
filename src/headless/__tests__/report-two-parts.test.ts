// Two parts that run against each other. Each of them is in time by itself, or
// as late each time as somebody plays. Here such pairs are planted, a loop in
// triplets over sixteenths among them, and so is what looks like one and is
// meant: a part that has nobody beside it, triplets that are written, and a
// part that strikes on both.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { type PartSound } from '../piece/format'
import { type Role } from '../piece/roles'
import { type Remark } from '../report'
import { recording, STRICT, take, tone } from './piece-support'
import { type Made, Reporter } from './report-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 120_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

/** The seconds of a beat in all of these, at 120 BPM. */
const BEAT = 0.5
/** So many places, so far apart. */
const every = (apart: number, count: number): number[] =>
  Array.from({ length: count }, (_, n) => n * apart)
/** The same places, each so many ms later. */
const later = (beats: readonly number[], ms: number): number[] =>
  beats.map((beat) => beat + ms / 1000 / BEAT)

/** A recording in which something short is struck at these beats. A loop has beats, and a take has none. */
function struckAt(
  id: string,
  beats: readonly number[],
  { role = 'percussion', lasts = 8, isLoop = true, hz = 900 }: Struck = {},
): PartSound {
  const [seconds, onsetsSec] = [lasts * BEAT, beats.map((beat) => beat * BEAT)]
  const wave = tone(hz, 0.6)
  const at = (sec: number): number => {
    const last = onsetsSec.filter((onset) => onset <= sec).at(-1)
    return last === undefined ? 0 : wave(sec) * Math.exp(-(sec - last) / 0.03)
  }
  return recording(
    id,
    {
      ...{ seconds, onsetsSec, takes: () => Promise.resolve([take(seconds, at)]) },
      ...(isLoop && { loop: { seconds, beats: lasts, tempo: 120, key: null, hits: true } }),
    },
    { role },
  )
}
interface Struck {
  role?: Role
  lasts?: number
  isLoop?: boolean
  hz?: number
}

/** A sound of one stroke, which is struck where it is written. */
const hit = (id: string, role: Role, hz: number, seconds = 0.15): PartSound => {
  const wave = tone(hz, 0.6)
  const at = (sec: number): number => wave(sec) * Math.exp(-sec / 0.03)
  return recording(id, { seconds, takes: () => Promise.resolve([take(seconds, at)]) }, { role })
}

const THIRDS = every(1 / 3, 24)
const SIXTEENTHS = every(1 / 4, 32)
/** The second and the fourth beat of two bars. */
const BACK = [1, 3, 5, 7]
const EIGHTHS = every(1 / 2, 16)
/** Behind a beat by 29 ms, in beats. */
const LATE = 0.029 / BEAT
/** A hand that is early as often as it is late. */
const ASTRAY = [30, -25, 35, -30, 25, -35, 30, -30, 25, -25, 35, -35, 30, -30, 35, -25]

const reporter = new Reporter(
  struckAt('threes', THIRDS),
  struckAt('fours', SIXTEENTHS, { hz: 1500 }),
  // The first of its two bars goes in sixteenths and the second in triplets.
  struckAt('both', [...every(1 / 4, 16), ...every(1 / 3, 12).map((beat) => 4 + beat)]),
  struckAt('one bar of threes', [...every(1, 28), ...every(1 / 3, 12).map((beat) => 28 + beat)], {
    lasts: 32,
  }),
  ...[29, 12, 60, -29].map((ms) => struckAt(`back ${ms}`, later(BACK, ms))),
  // Behind each of them, and by another time each time.
  struckAt(
    'back and forth',
    BACK.map((beat, n) => beat + [22, 24, 40, 42][n] / 1000 / BEAT),
  ),
  // Its second and fourth beat are late, and the others are not.
  struckAt(
    'half',
    [0, 4].flatMap((bar) => [bar, bar + 1 + LATE, bar + 2, bar + 3 + LATE]),
  ),
  ...[46, 12, 21, 24].map((ms) =>
    struckAt(`strummed ${ms}`, later(EIGHTHS, ms), { role: 'chords', isLoop: false, hz: 330 }),
  ),
  struckAt(
    'strumming',
    EIGHTHS.map((beat, n) => Math.max(0, beat + ASTRAY[n] / 1000 / BEAT)),
    { role: 'chords', isLoop: false, hz: 330 },
  ),
  // One stroke of a foot, and what it knocks over afterwards.
  struckAt('stomp', [0, 0.72], { role: 'kick', lasts: 1, isLoop: false, hz: 80 }),
  struckAt(
    'after the stomp',
    later(every(1, 8), 29).map((beat) => beat + 0.72),
  ),
  hit('tick', 'hats', 4000),
  hit('clap', 'snare', 700),
  hit('knock', 'kick', 90),
  hit('key', 'chords', 440, 0.4),
)

const HOLD = { hold: true }
const ON_BACK = { steps: '....x.......x...' }
const IN_SIXTEENTHS = { steps: 'xxxxxxxxxxxxxxxx' }

/** So many bars in which these sounds play something, each as a part of its own. */
const piece = (
  parts: Record<string, readonly [JsonValue, JsonValue]>,
  more: JsonObject = {},
  bars = 4,
): JsonObject => ({
  ...{ tempo: 120, feel: STRICT },
  parts: Object.fromEntries(Object.entries(parts).map(([name, [sound]]) => [name, sound])),
  sections: {
    A: {
      bars,
      play: Object.fromEntries(Object.entries(parts).map(([name, [, play]]) => [name, play])),
    },
  },
  ...more,
})

const remarksOf = ({ report }: Pick<Made, 'report'>): Remark[] =>
  report.remarks.filter(({ code }) => code === 'off_the_beat')
const saidOf = async (document: JsonObject): Promise<string[]> =>
  remarksOf(await reporter.of(document)).map(({ said }) => said)

/** The same piece after a change to one of its parts and to what that plays. */
async function after(
  document: JsonObject,
  name: string,
  { sound, play }: { sound?: JsonObject; play?: JsonValue },
): Promise<string[]> {
  const { document: kept } = await reporter.of(document)
  const made = await reporter.changed(kept, {
    ...(sound && { parts: { [name]: sound } }),
    ...(play !== undefined && { sections: { A: { play: { [name]: play } } } }),
  })
  return remarksOf(made).map(({ said }) => said)
}

describe('a part in triplets over one in sixteenths', () => {
  const SHAKER: readonly [JsonValue, JsonValue] = ['threes', HOLD]
  const HAT: readonly [JsonValue, JsonValue] = ['tick', IN_SIXTEENTHS]

  it('is told once with both of them, for how long, and what brings them together', async () => {
    const document = piece({ shaker: SHAKER, hat: HAT })
    const [remark, ...others] = remarksOf(await reporter.of(document))
    expect(others).toEqual([])
    expect(remark.parts).toEqual(['shaker', 'hat'])
    expect(remark.said).toBe(
      '"shaker" goes in triplets while "hat" goes in sixteenths, for 4 bars: "feel": {"swing": 0.67} lays what "hat" plays on the triplets, or give "shaker" a loop that goes straight',
    )
    expect(remark.at?.map(({ bar }) => bar)).toEqual([1, 2, 3])
    expect(await after(document, 'hat', { sound: { feel: { swing: 0.67 } } })).toEqual([])
    expect(await after(document, 'shaker', { sound: { sound: 'fours' } })).toEqual([])
  })

  it('says of a part that goes in eighths that it does', async () => {
    const document = piece({ shaker: SHAKER, hat: ['tick', { steps: 'x.x.x.x.x.x.x.x.' }] })
    expect((await saidOf(document))[0]).toContain(
      '"shaker" goes in triplets while "hat" goes in eighths, for 4 bars: ',
    )
    // One sixteenth in a bar is enough for a part to go in those.
    const some = piece({ shaker: SHAKER, hat: ['tick', { steps: 'x.x.x.x.x.x.x.xx' }] })
    expect((await saidOf(some))[0]).toContain('while "hat" goes in sixteenths')
  })

  it('is told of two loops, of which neither can be laid on the other', async () => {
    expect(await saidOf(piece({ shaker: SHAKER, bongos: ['fours', HOLD] }))).toEqual([
      '"shaker" goes in triplets while "bongos" goes in sixteenths, for 4 bars: play two loops that go alike. describe_sounds says of each whether it goes straight or in triplets',
    ])
  })

  it('is let be where the triplets are written, and where all of it is in triplets', async () => {
    const threes = { steps: 'xxxxxxxxxxxx', step: 0.3333 }
    expect(await saidOf(piece({ bongos: ['fours', HOLD], hat: ['tick', threes] }))).toEqual([])
    expect(await saidOf(piece({ shaker: SHAKER, hat: ['tick', threes] }))).toEqual([])
    // A kick on the beats alone goes with either.
    expect(await saidOf(piece({ shaker: SHAKER, kick: ['knock', 'x...'] }))).toEqual([])
  })

  it('is let be in a part that strikes on both, and where they run together for one bar', async () => {
    expect(await saidOf(piece({ shaker: ['both', HOLD], hat: HAT }))).toEqual([])
    expect(await saidOf(piece({ shaker: ['one bar of threes', HOLD], hat: HAT }, {}, 8))).toEqual(
      [],
    )
  })
})

describe('two parts that strike the same beat apart from each other', () => {
  const CLAP: readonly [JsonValue, JsonValue] = ['clap', ON_BACK]

  it('is told once with the beats, how far apart, and the shift that brings them together', async () => {
    const document = piece({ tamb: ['back 29', HOLD], clap: CLAP })
    const [remark, ...others] = remarksOf(await reporter.of(document))
    expect(others).toEqual([])
    expect(remark.parts).toEqual(['tamb', 'clap'])
    expect(remark.said).toBe(
      '"tamb" strikes 29 ms behind "clap" each time that both do, 8 times on beats 2 and 4: give it {"cut": "0.06-8.06"} in place of "hold", which begins so much further into it',
    )
    expect(remark.at?.map(({ bar, beat }) => [bar, beat])).toEqual([
      [1, 2],
      [2, 2],
      [3, 2],
    ])
    expect(await after(document, 'tamb', { play: { cut: '0.06-8.06' } })).toEqual([])
    // What is held does not move, whatever its feel is.
    expect(await after(document, 'tamb', { sound: { feel: { late: -29 } } })).toHaveLength(1)
  })

  it('is told of one that comes too soon, which waits as a cut', async () => {
    const document = piece({ tamb: ['back -29', HOLD], clap: CLAP })
    expect(await saidOf(document)).toEqual([
      '"tamb" strikes 29 ms before "clap" each time that both do, 8 times on beats 2 and 4: give it {"cut": "0-8"} in place of "hold", which does not move, with "feel": {"late": 29}',
    ])
    const shifted = { sound: { feel: { late: 29 } }, play: { cut: '0-8' } }
    expect(await after(document, 'tamb', shifted)).toEqual([])
  })

  it('is told of one that is cut by its feel alone, from where that is', async () => {
    const tamb = { sound: 'back 60', feel: { late: -30 } }
    // Its first round begins with the piece, and nothing is heard before that: the others come sooner.
    const [said] = await saidOf(piece({ tamb: [tamb, { cut: '0-8' }], clap: CLAP }, {}, 8))
    expect(said).toBe(
      '"tamb" strikes 30 ms behind "clap" each time that both do, 12 times on beats 2 and 4: give it "feel": {"late": -60}',
    )
    // A shift that was given to it is meant.
    const meant = { sound: 'back 12', feel: { late: 20 } }
    expect(await saidOf(piece({ tamb: [meant, { cut: '0-8' }], clap: CLAP }))).toEqual([])
  })

  it('is laid on the beat where only some of its strokes are off it', async () => {
    const document = piece({ bongos: ['half', HOLD], tick: ['tick', 'x...'] })
    const [said, ...others] = await saidOf(document)
    expect(others).toEqual([])
    expect(said).toBe(
      '"bongos" strikes 29 ms behind "tick" each time that both do, 8 times on beats 2 and 4, and with it on others: give it {"cut": "0-8", "tight": 1} in place of "hold", which lays each of its strokes on the beat',
    )
    expect(await after(document, 'bongos', { play: { cut: '0-8', tight: 1 } })).toEqual([])
  })

  it('is let be where it is behind it by another time each time', async () => {
    expect(await saidOf(piece({ tamb: ['back and forth', HOLD], clap: CLAP }, {}, 8))).toEqual([])
  })

  it('is let be where nobody is beside it, where it is nearer, and where it is no longer one beat', async () => {
    expect(
      await saidOf(piece({ tamb: ['back 29', HOLD], kick: ['knock', 'x.......x.......'] })),
    ).toEqual([])
    expect(await saidOf(piece({ tamb: ['back 12', HOLD], clap: CLAP }))).toEqual([])
    expect(await saidOf(piece({ tamb: ['back 60', HOLD], clap: CLAP }))).toEqual([])
    // Four times is too few to say that it comes back.
    expect(await saidOf(piece({ tamb: ['back 29', HOLD], clap: CLAP }, {}, 2))).toEqual([])
    // What one stroke sets off is no stroke of its own.
    const steps = { steps: '..x...x...x...x.' }
    const foot: readonly [JsonValue, JsonValue] = ['stomp', 'x...']
    expect(await saidOf(piece({ foot, tick: ['tick', steps] }))).toEqual([])
    expect(await saidOf(piece({ foot, shaker: ['after the stomp', HOLD] }))).toEqual([])
  })
})

describe('a take beside no drum', () => {
  const PIANO: readonly [JsonValue, JsonValue] = ['key', '(A3:.5)*8']
  const CUT = { cut: '0s-4s' }

  it('is told how far it comes behind the part that strikes most often', async () => {
    const document = piece({ guitar: ['strummed 46', CUT], piano: PIANO, bass: ['key', 'A2:2'] })
    const [remark, ...others] = remarksOf(await reporter.of(document))
    expect(others).toEqual([])
    expect(remark.parts).toEqual(['guitar', 'piano'])
    expect(remark.said).toBe(
      '"guitar" comes 46 ms behind "piano" on the whole, with no drum to keep the beat for both: give it "feel": {"late": -46}',
    )
    expect(await after(document, 'guitar', { sound: { feel: { late: -46 } } })).toEqual([])
  })

  it('is let be where it is nearer, where it goes to both sides, and where a drum keeps the beat', async () => {
    expect(await saidOf(piece({ guitar: ['strummed 12', CUT], piano: PIANO }))).toEqual([])
    expect(await saidOf(piece({ guitar: ['strummed 21', CUT], piano: PIANO }))).toEqual([])
    expect(await saidOf(piece({ guitar: ['strummed 24', CUT], piano: PIANO }))).toHaveLength(1)
    expect(await saidOf(piece({ guitar: ['strumming', CUT], piano: PIANO }))).toEqual([])
    // Behind a drum it is as late each time as somebody plays.
    const kick: readonly [JsonValue, JsonValue] = ['knock', 'x...']
    expect(await saidOf(piece({ guitar: ['strummed 46', CUT], piano: PIANO, kick }))).toEqual([])
  })
})
