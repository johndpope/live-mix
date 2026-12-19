// Notes that were let go while they rang, as whoever plays a take lets each of
// them go before the next: what the tool makes of them and says, and how they
// sound where a piece has a longer note than was ever held.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { RATE } from '../../headless/__tests__/context-support'
import { readAssetsFromSource } from '../../headless/__tests__/support'
import {
  harmonics,
  hertz,
  laid,
  noise,
  shaped,
  tone,
} from '../../library/__tests__/fixtures/made-audio'
import { pluck } from '../../library/instruments/__tests__/made-plucks'
import { heard, madeBy } from './instrument-heard'
import { type Attic, atticOf } from './instrument-kit'

// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

/** A string that falls by 7 dB a second and a little more, until a damper falls on it. */
const letGo = (key: number, after: number, seconds: number): Float32Array =>
  shaped(pluck({ key, rings: 8.5 }, seconds), (at) => (at < after ? 1 : 10 ** (-25 * (at - after))))

/** What is played, each key with how long it was held. The last one was let go at once. */
const PLAYED = [
  [40, 1.3],
  [45, 1.6],
  [50, 1.4],
  [55, 0.3],
] as const
const EVERY = 2.5

/** A string that a bow keeps going for a second and a half, and that is over soon after. */
const bowed = (key: number): Float32Array =>
  shaped(
    tone(
      EVERY - 0.1,
      hertz(key),
      harmonics(1, 6).map(([ratio, gain]) => [ratio, 0.3 * gain]),
    ),
    (at) => Math.min(1, at / 0.25) * (at < 1.5 ? 1 : 10 ** (-15 * (at - 1.5))),
  )

let attic: Attic
let sounds: Record<string, Float32Array>
const told: Record<string, readonly string[]> = {}
/** How loud one part is around a second, in dB. It has no samples where it is over. */
const levelOf = (name: string, sec: number): number => {
  const part = sounds[name].slice(Math.round(sec * RATE), Math.round((sec + 0.05) * RATE))
  const power = part.reduce((sum, value) => sum + value ** 2, 0) / Math.max(1, part.length)
  return 10 * Math.log10(power + 1e-12)
}

beforeAll(async () => {
  attic = await atticOf({
    'Takes/evening take.wav': () =>
      laid(
        EVERY * PLAYED.length,
        PLAYED.map(([key, after], i) => [EVERY * i + 0.1, letGo(key, after, EVERY - 0.1)]),
      ),
    'Single/low e.wav': () => letGo(40, 1.3, 2.4),
    'Single/open d.wav': () => letGo(50, 1.4, 2.4),
    'Single/reed.wav': () =>
      shaped(
        tone(
          2.4,
          hertz(57),
          harmonics(1, 6).map(([ratio, gain]) => [ratio, 0.3 * gain]),
        ),
        (at) =>
          Math.min(1, at / 0.08) *
          (at < 1.5 ? 10 ** (-0.35 * at) : 10 ** (-0.525 - 15 * (at - 1.5))),
      ),
    // The room is heard all along, 50 dB under the notes.
    'Takes/bowed take.wav': () =>
      laid(3 * EVERY, [
        [0, noise(3 * EVERY, 0.001, 5)],
        ...[48, 55, 62].map((key, i) => [EVERY * i + 0.1, bowed(key)] as const),
      ]),
  })
  const single = { notes: ['low e', 'open d'] }
  const calls: readonly (JsonObject & { readonly name: string })[] = [
    { name: 'taken guitar', of: 'evening take' },
    { name: 'single guitar', ...single },
    { name: 'evening oboe', notes: { A3: 'reed' } },
    // What goes round has no end of its own.
    { name: 'evening cello', of: 'bowed take', loop: false },
  ]
  for (const sent of calls) {
    told[sent.name] = (await madeBy(attic, sent)).split('\n')
  }
  const cut = { E2: { to: 1.3 }, D3: { to: 1.4 } }
  told.mended = (await madeBy(attic, { from: 'single guitar', change: { notes: cut } })).split('\n')
  sounds = await heard(attic, {
    tempo: 60,
    parts: {
      taken: { sound: 'taken guitar' },
      single: { sound: 'single guitar@1' },
      mended: { sound: 'single guitar' },
      oboe: { sound: 'evening oboe' },
      cello: { sound: 'evening cello' },
    },
    sections: {
      A: {
        bars: 2,
        play: {
          taken: { notes: 'E2:3 r:1 D3:3 r:1' },
          single: { notes: 'E2:3 r:1 D3:3 r:1' },
          mended: { notes: 'E2:3 r:1 D3:3 r:1' },
          oboe: { notes: 'A3:3 r:5' },
          cello: { notes: 'C3:3 r:5' },
        },
      },
    },
  })
})
afterAll(() => attic.close())

const linesOf = (name: string, begin: string): readonly string[] =>
  told[name].filter((line) => line.startsWith(begin))

describe('the notes of a take that were let go while they rang', () => {
  it('are played up to there, which is told, and so is one that was let go too soon for that', () => {
    expect(linesOf('taken guitar', '- put right: On')).toEqual([
      '- put right: On E2, A2 and D3 a note was stopped while it rang, so it is played up to there and rings on from there.',
    ])
    expect(linesOf('taken guitar', '- weak: On')).toEqual([
      '- weak: On G3 (0.3 s) the note was stopped while it rang, and a longer one is over there. Write it short, or hold it longer in another recording.',
    ])
  })

  it('ring on in a longer note, as if nobody had let them go', () => {
    // Under a second of silence came after each. They fall by 7 dB a second.
    expect(levelOf('taken', 1) - levelOf('taken', 2.8)).toBeLessThan(20)
    expect(levelOf('taken', 5) - levelOf('taken', 6.8)).toBeLessThan(20)
  })
})

describe('the notes of a take that a bow kept going', () => {
  it('are over once nothing but the room is left of them, and nothing is said of it', () => {
    const [lasts] = linesOf('evening cello', '- none of its notes goes round, as was asked. ')
    const seconds = [...lasts.matchAll(/([\d.]+) s/g)].map(([, each]) => Number(each))
    expect(Math.min(...seconds)).toBeGreaterThan(1.5)
    expect(Math.max(...seconds)).toBeLessThan(1.8)
    expect(told['evening cello'].filter((line) => line.includes('let go'))).toEqual([])
    // The next one came 2.5 s after it, and the room was heard until then.
    expect(levelOf('cello', 1.3)).toBeGreaterThan(-40)
    expect(levelOf('cello', 1.9)).toBeLessThan(-100)
  })
})

describe('recordings of one note each that were let go while they rang', () => {
  it('stay as they are, and are told of with what makes them ring on', () => {
    expect(levelOf('single', 1) - levelOf('single', 2.8)).toBeGreaterThan(40)
    expect(linesOf('single guitar', '- weak: On')).toEqual([
      expect.stringMatching(
        /^- weak: On E2 \(1\.\d+ s\) and D3 \(1\.\d+ s\) the note was stopped while it rang, and a longer one is over there\. Each rings on from an end right before that: \{"E2":\{"to":1\.[23]\d*\}\} in a change\.$/,
      ),
    ])
  })

  it('ring on once they end where they are told to', () => {
    expect(linesOf('mended', '- weak: On')).toEqual([])
    expect(levelOf('mended', 1) - levelOf('mended', 2.8)).toBeLessThan(20)
    expect(levelOf('mended', 5) - levelOf('mended', 6.8)).toBeLessThan(20)
  })

  it('end where they ended where a breath kept them going, and nothing is said of it', () => {
    expect(linesOf('evening oboe', '- weak: On')).toEqual([])
    expect(levelOf('oboe', 1) - levelOf('oboe', 2)).toBeGreaterThan(40)
  })
})
