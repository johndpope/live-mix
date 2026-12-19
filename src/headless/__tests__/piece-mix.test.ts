// Where things lie in the mix of a piece: in time, in its spaces, under the
// strokes of another part, at its two ends and over its join. What plays here
// is plain enough to be counted in frames.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { setAssetReader } from '../../dsp/assets'
import { peakOf } from '../../dsp/patch-render'
import { mixOf, type SoundingPart } from '../piece/mix'
import { renderPiece } from '../piece/render'
import { dbOf, hear } from '../piece/series'
import { click, CLICK_AT, hiss, pieceOf, recording, STRICT, take } from './piece-support'
import { readAssetsFromSource } from './support'

// Whole pieces take their time on a machine that has more to do.
vi.setConfig({ testTimeout: 30_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const RATE = 48_000

const CLACK = recording(
  'clack',
  { seconds: 0.01, takes: () => Promise.resolve([take(0.01, click(0.5))]) },
  { role: 'percussion' },
)
const HISS = recording(
  'hiss',
  { seconds: 6, loop: 'bed', takes: () => Promise.resolve([take(6, hiss(0.2))]) },
  { role: 'texture' },
)
const fading = hiss(0.5)
const BURST = recording(
  'burst',
  {
    seconds: 0.4,
    takes: () => Promise.resolve([take(0.4, (sec) => fading() * Math.exp(-10 * sec))]),
  },
  { role: 'percussion' },
)

/** Two drums that are both that click. */
const KIT = recording(
  'kit',
  { seconds: 0.01, takes: () => Promise.resolve([take(0.01, click(0.5))]) },
  { role: 'drums', drums: { kick: 36, rim: 37 } },
)

type Mix = (change?: (part: SoundingPart) => SoundingPart) => Promise<PlanarAudio>

/** The mix of a piece before it is finished, with what is made of its parts. */
async function mixing(document: JsonObject): Promise<Mix> {
  const piece = await pieceOf({ feel: STRICT, ...document }, CLACK, KIT, HISS, BURST)
  const { prepared, parts } = await renderPiece(piece, { sliceMs: 0 })
  return (change = (part) => part) => mixOf(prepared, parts.map(change), { sliceMs: 0 })
}

/** Every part but one plays nothing. */
const only =
  (name: string) =>
  (part: SoundingPart): SoundingPart =>
    part.part.name === name ? part : { ...part, sounds: [] }

const dry = (part: SoundingPart): SoundingPart => ({
  ...part,
  part: { ...part.part, sends: new Map() },
})

/** Steps of a bar of which one is struck, from 0. None where it is left out. */
const bar = (struck = -1): string =>
  '.'.repeat(16).replace(/./g, (_, i) => (i === struck ? 'x' : '.'))

/** The frame a click is struck on, where a sound is loudest. */
function struckAt({ channels: [left] }: PlanarAudio): number {
  let best = 0
  for (let i = 0; i < left.length; i += 1) if (Math.abs(left[i]) > Math.abs(left[best])) best = i
  return best - CLICK_AT
}

/** The mean level from one second to another, in dB. */
function levelOf({ channels }: PlanarAudio, fromSec: number, toSec: number): number {
  const [from, to] = [Math.round(fromSec * RATE), Math.round(toSec * RATE)]
  const square = channels.map((each) => each.subarray(from, to).reduce((sum, x) => sum + x * x, 0))
  return dbOf(Math.sqrt((square[0] + square[1]) / 2 / (to - from)))
}

/** How much of a sound there is in all, as the ear weighs it, in dB. */
const amountOf = (audio: PlanarAudio): number =>
  10 * Math.log10(hear(audio).power.reduce((sum, power) => sum + power, 0))

const minus = (a: PlanarAudio, b: PlanarAudio): PlanarAudio => ({
  sampleRate: RATE,
  channels: a.channels.map((channel, side) =>
    channel.map((x, i) => x - (b.channels[side][i] ?? 0)),
  ),
})

describe('the mix of a piece', () => {
  it('is in time where the tempo has changed, and so is what moves', async () => {
    const mix = await mixing({
      parts: { clack: 'clack', air: 'hiss' },
      sections: {
        A: { bars: 8, play: { air: { hold: true } } },
        B: {
          ...{ bars: 4, tempo: 90, moves: { 'air.level': [-40, 0] } },
          play: { air: { hold: true }, clack: [bar(), bar(0), bar(), bar()].join('|') },
        },
      },
    })
    // Eight bars at 120 are 16 seconds, and one at 90 is two and two thirds.
    const tenth = (16 + 8 / 3) * RATE
    expect(Math.abs(struckAt(await mix(only('clack'))) - tenth)).toBeLessThanOrEqual(1)

    const air = await mix(only('air'))
    const [before, middle, end] = [8, 16 + 16 / 3, 16 + 32 / 3].map((sec) =>
      levelOf(air, sec - 0.1, sec),
    )
    expect(Math.abs(end - before)).toBeLessThan(0.8)
    expect(Math.abs(middle - end + 20)).toBeLessThan(0.8)
  })

  it('has a part step back for the strokes of another', async () => {
    const mix = await mixing({
      parts: { kick: 'clack', air: { sound: 'hiss', duck: { by: 'kick', down: 12, back: 1 } } },
      sections: { A: { bars: 2, play: { kick: bar(0), air: { hold: true } } } },
    })
    const air = await mix(only('air'))
    const still = levelOf(air, 1.5, 1.9)
    const down = levelOf(air, 2.02, 2.05) - still
    expect(down).toBeGreaterThan(-12.5)
    expect(down).toBeLessThan(-9)
    expect(Math.abs(levelOf(air, 2.7, 3.5) - still)).toBeLessThan(0.5)
  })

  it('has a part step back for the strokes of two others', async () => {
    const mix = await mixing({
      parts: {
        ...{ kick: 'clack', hand: 'clack' },
        air: { sound: 'hiss', duck: { by: ['hand', 'kick'], down: 12, back: 1 } },
      },
      sections: { A: { bars: 2, play: { kick: bar(0), hand: bar(8), air: { hold: true } } } },
    })
    const air = await mix(only('air'))
    const still = levelOf(air, 1.7, 1.95)
    // A bar is two seconds: the kick on one, the hand on three.
    for (const at of [1, 2, 3]) {
      const down = levelOf(air, at + 0.02, at + 0.05) - still
      expect(down).toBeGreaterThan(-12.5)
      expect(down).toBeLessThan(-9)
    }
    expect(Math.abs(levelOf(air, 2.7, 2.95) - still)).toBeLessThan(0.5)
  })

  it.each([
    ['hall-reverb', 'strokes', 'burst', 'x...x...x...x...'],
    ['hall-reverb', 'what is held', 'hiss', { hold: true }],
    ['bloom-reverb', 'strokes', 'burst', 'x...x...x...x...'],
    ['bloom-reverb', 'what is held', 'hiss', { hold: true }],
  ])('has the %s as far under %s as a part asks for', async (space, _, sound, play) => {
    const mix = await mixing({
      parts: { one: { sound, send: { room: -12 } } },
      spaces: { room: space },
      sections: { A: { bars: 4, play: { one: play } } },
    })
    const without = await mix(dry)
    const wet = minus(await mix(), without)
    expect(Math.abs(amountOf(wet) - amountOf(without) + 12)).toBeLessThan(1)
  })

  it('keeps a part in time that is sent to a space which is late', async () => {
    const mix = await mixing({
      parts: { clack: { sound: 'clack', send: { sky: -30 } } },
      spaces: { sky: 'shimmer' },
      sections: { A: { bars: 1, play: { clack: bar(4) } } },
    })
    expect(Math.abs(struckAt(await mix()) - 0.5 * RATE)).toBeLessThanOrEqual(1)
  })
})

describe('a part that is all peak', () => {
  /** How far its peaks stand over a hiss beside it, in dB. */
  const over = async (sound: JsonObject, play: JsonValue): Promise<number> => {
    const mix = await mixing({
      parts: { one: sound, air: 'hiss' },
      sections: { A: { bars: 2, play: { one: play, air: { hold: true } } } },
    })
    const peak = dbOf(peakOf((await mix(only('one'))).channels))
    return peak - levelOf(await mix(only('air')), 1, 3)
  }

  it('comes no higher at a side than in the middle', async () => {
    const middle = await over({ sound: 'clack' }, bar(4))
    for (const pan of [0.5, -1]) {
      expect(await over({ sound: 'clack', pan }, bar(4))).toBeCloseTo(middle, 1)
    }
  })

  it('is held back where it is one drum of a kit, and not where it is two', async () => {
    const one = await over({ sound: 'kit' }, { rim: bar(4) })
    const two = await over({ sound: 'kit' }, { rim: bar(4), kick: bar(12) })
    expect(two - one).toBeGreaterThan(5)
  })
})

describe('the ends of a piece', () => {
  // Its pickup is half a second, and its two bars are four.
  const song = (mix: JsonObject): JsonObject => ({
    parts: { air: 'hiss', clack: { sound: 'clack', send: { hall: 0 } } },
    spaces: { hall: 'hall-reverb' },
    sections: {
      A: {
        ...{ bars: 2, pickup: 1 },
        play: { air: { hold: true }, clack: ['....', bar(0), bar(0)].join('|') },
      },
    },
    mix,
  })

  it('are where it begins and where all of it has rung out', async () => {
    const mix = await mixing(song({}))
    const { channels } = await mix()
    const frames = channels[0].length
    expect(frames / RATE).toBeGreaterThan(5)
    const peakFrom = (from: number): number => peakOf(channels.map((each) => each.subarray(from)))
    expect(dbOf(peakFrom(frames - 0.05 * RATE) / peakFrom(0))).toBeLessThan(-60)
    const first = await mix(only('clack'))
    expect(
      Math.abs(
        struckAt({ ...first, channels: first.channels.map((each) => each.subarray(0, RATE)) }) -
          0.5 * RATE,
      ),
    ).toBeLessThanOrEqual(1)
  })

  it('are the same through a compressor that has nothing to do', async () => {
    const mixed = async (effects: readonly JsonObject[]): Promise<PlanarAudio> => {
      const parts = { burst: 'burst' }
      const sections = { A: { bars: 1, play: { burst: 'x...x...x...x...' } } }
      return (await mixing({ parts, sections, mix: { effects: [...effects] } }))()
    }
    const plain = await mixed([])
    const through = await mixed([{ device: 'compressor', params: { threshold: 0 } }])
    // One is shut when it is made, and takes a while to open.
    for (const beat of [0, 1, 2, 3]) {
      const [a, b] = [plain, through].map((audio) => levelOf(audio, beat / 2, beat / 2 + 0.05))
      expect(Math.abs(b - a)).toBeLessThan(0.1)
    }
  })

  it('are faded where it asks for that, and it is over with its last bar', async () => {
    const mix = await mixing(song({ fadeIn: 4, fadeOut: 4 }))
    const air = await mix(only('air'))
    expect(air.channels[0].length).toBe(4.5 * RATE)
    const still = levelOf(air, 2, 2.5)
    // It comes in over four beats from its pickup on, and goes out over its last four.
    expect(Math.abs(levelOf(air, 0.95, 1.05) - still + 6)).toBeLessThan(1)
    expect(Math.abs(levelOf(air, 3.45, 3.55) - still + 6)).toBeLessThan(1)
    expect(Math.abs(air.channels[0][0])).toBeLessThan(1e-5)
    expect(Math.abs(air.channels[0].at(-1) ?? 1)).toBeLessThan(1e-5)
  })
})

describe('a piece that loops', () => {
  it('is as long as its bars, with what rang at its end at its start', async () => {
    const mix = await mixing({
      ...{ tempo: 97, loop: true },
      parts: { clack: { sound: 'clack', send: { hall: 0 } } },
      spaces: { hall: 'hall-reverb' },
      sections: { A: { bars: 2, play: { clack: [bar(), bar(12)].join('|') } } },
    })
    const round = await mix()
    const [left] = round.channels
    expect(left.length).toBe(Math.round((8 * 60 * RATE) / 97))
    // The hall of the last beat has that beat to die away in, and then the start of the round.
    expect(levelOf(round, 0.01, 0.3)).toBeGreaterThan(levelOf(round, 2, 3) + 10)
    // From its last frame to its first is a step like those before it.
    const steps = left.subarray(-200, -1).map((x, i) => Math.abs(left[left.length - 199 + i] - x))
    expect(Math.abs(left[0] - left[left.length - 1])).toBeLessThan(2 * Math.max(...steps))
  })

  it('has no step at its join where an effect of the mix is at another place by then', async () => {
    const sweep = { lfoAmount: 80, lfoRateHz: 0.37, cutoffHz: 300, resonance: 2 }
    const mix = await mixing({
      ...{ loop: true, mix: { effects: [{ device: 'auto-filter', params: sweep }] } },
      parts: { organ: { sound: 'organ', role: 'bass' } },
      sections: { A: { bars: 2, play: { organ: { hold: 'A2' } } } },
    })
    for (const channel of (await mix()).channels) {
      const steps = channel.subarray(1).map((x, i) => Math.abs(x - channel[i]))
      const most = steps.reduce((sum, step) => Math.max(sum, step), 0)
      expect(Math.abs(channel[0] - channel[channel.length - 1])).toBeLessThan(most)
    }
  })

  it('has a note that is held come back from a stroke over its join as it does before and after', async () => {
    const piece = await pieceOf(
      {
        ...{ loop: true, feel: STRICT, mix: { loudness: -10 } },
        parts: {
          organ: {
            ...{ sound: 'organ', role: 'lead' },
            params: { bellows: 0, breath: 0, tremulant: 0, celeste: 0 },
          },
          clack: { sound: 'clack', level: 12 },
        },
        sections: {
          A: {
            bars: 4,
            play: { organ: { hold: 'A3' }, clack: [bar(), bar(), bar(), bar(15)].join('|') },
          },
        },
      },
      CLACK,
    )
    const { audio, heldDb } = await renderPiece(piece, { sliceMs: 0 })
    expect(heldDb).toBeGreaterThan(3)
    const [left] = audio.channels
    const frames = Math.round((11 * RATE) / 220)
    /** How strong the note is over eleven of its waves from a frame on, which may be in the round before. */
    const strength = (from: number): number => {
      let [re, im] = [0, 0]
      for (let i = 0; i < frames; i += 1) {
        const x = left[(from + i + left.length) % left.length]
        re += x * Math.cos((2 * Math.PI * 220 * i) / RATE)
        im += x * Math.sin((2 * Math.PI * 220 * i) / RATE)
      }
      return dbOf(Math.hypot(re, im) / frames)
    }
    const [earlier, before, after, later] = [-2, -1, 0, 1].map((turn) => strength(turn * frames))
    // The limiter lets go of it by less and less. A join that broke it would be a step up or down.
    expect(later).toBeGreaterThan(after)
    expect(after - before).toBeGreaterThan(later - after)
    expect(before - earlier).toBeGreaterThan(after - before)
  })
})
