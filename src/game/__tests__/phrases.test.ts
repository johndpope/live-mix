import { describe, expect, it, type MockInstance, vi } from 'vitest'

import { createEngine } from '../../core/Engine'
import { asAudioContext, type HeadlessContext } from '../../headless/context'
import { contextOf, RATE, rendered } from '../../headless/__tests__/context-support'
import { MUSIC } from '../director'
import { createPhrasePlayer, type FileHad } from '../phrases'
import { type BankFile, type BankMusic, type BankPhrase } from '../types'
import { at, peakDb, rmsDb, tone } from './support'

/** A phrase's length, in frames: 0.75 s. */
const PHRASE = 36000

const fileOf = (url: string, frames: number): BankFile => ({
  url,
  start: 0,
  frames,
  sampleRate: RATE,
})

interface Playing {
  context: HeadlessContext
  player: ReturnType<typeof createPhrasePlayer>
  files: Map<string, AudioBuffer | null | undefined>
  /** The files it asked for, and whether that was at once. */
  asked: [string, 'now' | 'ahead'][]
}

/** The player of a piece whose files hold `sounds`, with what its bank says of its `layers`. */
function playerOf(
  seconds: number,
  phrases: BankPhrase[],
  sounds: Record<string, Float32Array>,
  layers?: BankMusic['layers'],
): Playing {
  const context = contextOf(Math.round(seconds * RATE))
  const engine = createEngine({ context: asAudioContext(context) })
  const files: Playing['files'] = new Map()
  for (const [url, samples] of Object.entries(sounds)) {
    const buffer = context.createBuffer(1, samples.length, RATE)
    buffer.copyToChannel(samples, 0)
    files.set(url, buffer as never)
  }
  const asked: Playing['asked'] = []
  const had: FileHad = ({ url }, when) => {
    asked.push([url, when])
    return files.get(url)
  }
  const out = context.destination as never
  const stage = { engine, out, room: out, name: 'piece', music: { phrases, layers }, seed: 1 }
  return { context, files, asked, player: createPhrasePlayer(stage, had) }
}

const layers = (...names: string[]) => ({ dials: {}, layers: new Set(names) })

/** Watches one method of every source that is made from here on. */
function watched(context: HeadlessContext, method: 'disconnect' | 'stop'): MockInstance[] {
  const make = context.createBufferSource.bind(context)
  const each: MockInstance[] = []
  vi.spyOn(context, 'createBufferSource').mockImplementation(() => {
    const source = make()
    each.push(vi.spyOn(source, method))
    return source
  })
  return each
}

/** How far what is heard is from what was meant, in dB under a full scale. */
function apartDb(heard: Float32Array, meant: Float32Array): number {
  return peakDb(
    heard.map((sample, i) => sample - meant[i]),
    0,
    heard.length / RATE,
  )
}

describe('phrases', () => {
  it('join on the sample, with the tail of one under the next', async () => {
    const steady = tone(437, 3, 0.5)
    const tail = tone(1210, 0.4, 0.2).map((sample, i) => sample * (1 - i / (0.4 * RATE)))
    const first = new Float32Array(PHRASE + tail.length)
    first.set(steady.subarray(0, PHRASE))
    first.set(tail, PHRASE)
    const { context, player } = playerOf(
      2,
      [
        { section: 'A', seconds: 0.75, files: { main: fileOf('a', first.length) } },
        { section: 'B', seconds: 0.75, files: { main: fileOf('b', PHRASE) } },
      ],
      { a: first, b: steady.slice(PHRASE, 2 * PHRASE) },
    )
    player.begin(0.25)
    player.schedule(1.2, layers())
    player.schedule(2, layers())
    const [left] = await rendered(context)

    const meant = new Float32Array(left.length)
    const begin = RATE / 4
    meant.set(steady.subarray(0, 2 * PHRASE), begin)
    for (const [i, sample] of tail.entries()) meant[begin + PHRASE + i] += sample
    expect(apartDb(left.subarray(0, begin + 2 * PHRASE), meant)).toBeLessThan(-60)
    // After the last one the first comes again.
    expect(rmsDb(left, 1.8, 2)).toBeCloseTo(rmsDb(steady, 0, 0.2), 1)
  })

  it('begin on a whole sample each, and what is rounded off does not add up', async () => {
    const { context, player } = playerOf(
      1.2,
      [{ section: 'A', seconds: 4800.4 / RATE, files: { main: fileOf('a', 10) } }],
      { a: Float32Array.of(1, 0, 0, 0, 0, 0, 0, 0, 0, 0) },
    )
    player.begin(0)
    player.schedule(1.1, layers())
    const [left] = await rendered(context)
    const heard = [...left.entries()].filter(([, sample]) => sample !== 0)
    expect(heard).toEqual(Array.from({ length: 11 }, (_, i) => [Math.round(i * 4800.4), 1]))
  })

  it('that are asked for too late come in where they would be by then', async () => {
    const steady = tone(437, 3, 0.5)
    const files = ['a', 'b', 'c', 'd'].map((url, i) => [
      url,
      steady.slice(i * PHRASE, (i + 1) * PHRASE),
    ])
    const { context, player } = playerOf(
      3,
      files.map(([url]) => ({
        section: String(url),
        seconds: 0.75,
        files: { main: fileOf(String(url), PHRASE) },
      })),
      Object.fromEntries(files),
    )
    player.begin(0)
    player.schedule(0.7, layers())
    // The page stands still from before the second begins until the third has.
    at(context, 1.7, () => player.schedule(3, layers()))
    const [left] = await rendered(context)
    // Nothing can begin at the very time it is asked for, and be in step: that is over once it is heard.
    expect(peakDb(left, 0.75, 1.74)).toBe(-Infinity)
    const [from, to] = [1.8 * RATE, 3 * RATE]
    expect(apartDb(left.subarray(from, to), steady.subarray(from, to))).toBeLessThan(-60)
    // It comes in on a ramp. One sample of the tone is never further from the next than this.
    const step = (0.5 * 2 * Math.PI * 437) / RATE
    const steps = left.map((sample, i) => Math.abs(sample - (left[i - 1] ?? 0)))
    expect(Math.max(...steps.subarray(1.69 * RATE, 1.8 * RATE))).toBeLessThan(1.5 * step)
  })

  it('do not come in late where the piece is over by then', async () => {
    const long = tone(437, 1.5, 0.5)
    const main = fileOf('a', long.length)
    const { context, player } = playerOf(1.5, [{ section: 'A', seconds: 1.5, files: { main } }], {
      a: long,
    })
    player.begin(0)
    // The page stood still as it began, and the first that is said after that is where it ends.
    at(context, 0.5, () => {
      const end = context.currentTime + MUSIC.lead
      player.end(end)
      player.schedule(end, layers())
    })
    const [left] = await rendered(context)
    expect(peakDb(left, 0, 1.5)).toBe(-Infinity)
  })

  it('tell where they end, and which is heard', () => {
    const { player } = playerOf(
      1,
      [
        { section: 'A', seconds: 0.75, files: { main: fileOf('a', 100) } },
        { section: 'B', seconds: 0.5, files: { main: fileOf('a', 100) } },
      ],
      { a: new Float32Array(100) },
    )
    expect(player.phraseEnd(0)).toBeNull()
    player.begin(1)
    expect(player.phraseEnd(1)).toBeCloseTo(1.75, 6)
    expect(player.phraseEnd(1.75)).toBeCloseTo(2.25, 6)
    expect(player.phraseEnd(2.25)).toBeCloseTo(3, 6)
    expect([1, 1.8, 2.3].map((time) => player.section(time))).toEqual(['A', 'B', 'A'])
    expect(player.section(0.5)).toBeNull()
  })

  it('are taken down when they are over', async () => {
    const { context, player } = playerOf(
      6,
      [{ section: 'A', seconds: 0.75, files: { main: fileOf('a', PHRASE) } }],
      { a: tone(437, 0.75, 0.5) },
    )
    const gone = watched(context, 'disconnect')
    player.begin(0)
    for (let time = 0; time < 6; time += 0.5) {
      at(context, time, () => player.schedule(time + 0.5, layers()))
    }
    await rendered(context)
    expect(gone).toHaveLength(8)
    const left = gone.filter((each) => each.mock.calls.length === 0)
    expect(left.length).toBeLessThanOrEqual(2)
  })

  /** What begins every 0.75 s and rings for 1.25. */
  const ringing = (): Playing => {
    const long = tone(437, 1.25, 0.5)
    const main = fileOf('a', long.length)
    return playerOf(3, [{ section: 'A', seconds: 0.75, files: { main } }], { a: long })
  }

  it('are stopped where they are taken down before their end: until then a browser would keep their sound', async () => {
    const { context, player } = ringing()
    const stops = watched(context, 'stop')
    player.begin(0)
    player.schedule(2.5, layers())
    // Those that were to begin at 1.5 and at 2.25 are taken back. The one from 0.75 still rings at 1.6.
    at(context, 1.3, () => player.end(1.5))
    at(context, 1.6, () => player.dispose())
    await rendered(context)
    expect(stops).toHaveLength(4)
    for (const stop of stops.slice(1)) expect(stop).toHaveBeenCalled()
  })

  it('ring out where they are ended, and nothing begins after that', async () => {
    const { context, player } = ringing()
    player.begin(0)
    player.schedule(2.5, layers())
    player.end(1.5)
    const [left] = await rendered(context)
    expect(rmsDb(left, 1, 1.5)).toBeGreaterThan(-12)
    // The tail of the second, which began at 0.75, is over at 2.
    expect(rmsDb(left, 1.6, 1.95)).toBeCloseTo(-9, 0)
    expect(peakDb(left, 2.01, 3)).toBe(-Infinity)
  })
})

describe('a layer', () => {
  const held = tone(800, 2.5, 0.5)
  const phrases = [
    {
      section: 'A',
      seconds: 2,
      files: { main: fileOf('main', RATE), bells: fileOf('bells', held.length) },
    },
  ]
  const sounds = { main: new Float32Array(RATE), bells: held }

  it('swells in over the beginning of a phrase, and out over the beginning of another', async () => {
    const { context, player } = playerOf(8, phrases, sounds)
    player.begin(0)
    player.schedule(2, layers())
    player.schedule(4, layers('bells'))
    player.schedule(6, layers())
    player.schedule(8, layers())
    const [left] = await rendered(context)
    expect(peakDb(left, 0, 2)).toBe(-Infinity)
    expect(rmsDb(left, 2, 2.1)).toBeLessThan(-30)
    expect(rmsDb(left, 2.7, 2.8)).toBeCloseTo(-9 - 6, 0)
    expect(rmsDb(left, 3.6, 3.9)).toBeCloseTo(-9, 0)
    // Its last phrase rings on until 4.5 and its next one is begun at 4, and both go out.
    expect(rmsDb(left, 4.6, 4.7)).toBeCloseTo(-9 + 20 * Math.log10(1 - 0.65 / 1.5), 0)
    expect(rmsDb(left, 5.3, 5.5)).toBeLessThan(-20)
    expect(peakDb(left, 5.6, 8)).toBeLessThan(-100)
  })

  it('comes in as fast as its bank says, and goes out as any other', async () => {
    const levelsAt = async (swell: number): Promise<number[]> => {
      const { context, player } = playerOf(6, phrases, sounds, { bells: { swell } })
      player.begin(0)
      player.schedule(2, layers())
      player.schedule(4, layers('bells'))
      player.schedule(6, layers())
      const [left] = await rendered(context)
      return [2, 3.45, 4.7].map((from) => rmsDb(left, from, from + 0.1))
    }
    const [first, later, going] = await levelsAt(0)
    // The very first note of it is as loud as it was made.
    expect(first).toBeCloseTo(-9, 1)
    expect(later).toBeCloseTo(-9, 1)
    expect(going).toBeCloseTo(-9 - 6, 0)
    const [slow, half] = await levelsAt(3)
    expect(slow).toBeLessThan(-30)
    expect(half).toBeCloseTo(-9 - 6, 0)
  })

  it('that is in from the first phrase on is there at once', async () => {
    const { context, player } = playerOf(1, phrases, sounds)
    player.begin(0)
    player.schedule(1, layers('bells'))
    const [left] = await rendered(context)
    expect(rmsDb(left, 0, 0.2)).toBeCloseTo(-9, 0)
  })
})

describe('files that are not there', () => {
  const one = tone(437, 0.75, 0.5)
  const other = tone(437, 0.75, 0.05)
  const phrases = [
    { section: 'A', seconds: 0.75, files: { main: fileOf('a', PHRASE) } },
    { section: 'B', seconds: 0.75, files: { main: fileOf('b', PHRASE) } },
    { section: 'C', seconds: 0.75, files: { main: fileOf('c', PHRASE) } },
  ]

  it('leave out their phrase, and the next one comes in its place', async () => {
    const { context, player, files } = playerOf(1.5, phrases, { a: one, c: other })
    files.set('b', null)
    player.begin(0)
    player.schedule(1.5, layers())
    const [left] = await rendered(context)
    expect(rmsDb(left, 0.75, 1.5)).toBeCloseTo(-29, 0)
    expect(player.section(1)).toBe('C')
  })

  it('are not waited for: what is there goes on until they are', async () => {
    const { context, player, files } = playerOf(2.25, phrases, { a: one })
    player.begin(0)
    player.schedule(0.8, layers())
    at(context, 1, () => {
      const buffer = context.createBuffer(1, other.length, RATE)
      buffer.copyToChannel(other, 0)
      files.set('b', buffer as never)
      player.schedule(2.2, layers())
    })
    const [left] = await rendered(context)
    expect(rmsDb(left, 0.75, 1.5)).toBeCloseTo(-9, 0)
    expect(rmsDb(left, 1.5, 2.25)).toBeCloseTo(-29, 0)
  })

  it('are asked for at once where they come next, and the others when it is their turn', () => {
    const { player, asked } = playerOf(1.5, phrases, { a: one })
    player.begin(0)
    player.schedule(0.8, layers())
    expect(asked.filter(([url]) => url !== 'a')).toEqual([
      ['b', 'now'],
      ['c', 'ahead'],
    ])
  })

  it('leave the rest of their phrase to be heard', async () => {
    const both = [
      {
        section: 'A',
        seconds: 0.75,
        files: { main: fileOf('a', PHRASE), bells: fileOf('b', PHRASE) },
      },
    ]
    const { context, player, files } = playerOf(0.75, both, { a: one })
    files.set('b', null)
    player.begin(0)
    player.schedule(0.75, layers('bells'))
    const [left] = await rendered(context)
    expect(rmsDb(left, 0, 0.75)).toBeCloseTo(-9, 0)
  })
})
