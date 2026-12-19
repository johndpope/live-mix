import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { LoudnessAnalyzer } from '../../core/analysis/loudness'
import { createEngine } from '../../core/Engine'
import { readAsset, setAssetReader } from '../../dsp/assets'
import { asAudioContext, type HeadlessContext } from '../../headless/context'
import {
  apart,
  contextOf,
  ones,
  playing,
  RATE,
  rendered,
} from '../../headless/__tests__/context-support'
import { readAssetsFromSource } from '../../headless/__tests__/support'
import { createMixer, type Entry, type Mixer } from '../mixer'
import { type GameBank } from '../types'
import { at, rmsDb, seenAs, tone, WITHOUT_WORKLETS } from './support'

// Seconds of sound take their time on a machine that has more to do.
vi.setConfig({ testTimeout: 30_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const BANK: GameBank = {
  format: 1,
  mix: { music: -6 },
  rooms: {
    hall: { space: { decaySec: 0.5, predelaySec: 0, attackSec: 0 } },
    bunker: { muffle: 1 },
  },
}

type Cue = (mixer: Mixer, context: HeadlessContext) => void
type Feed = (mixer: Mixer) => AudioNode

/** Quiet enough that no ceiling has anything to do with it. */
const SOFT = 0.1

const steady = (seconds: number, level = SOFT): Float32Array =>
  ones(Math.round(seconds * RATE)).fill(level)

/**
 * The mix of `seconds` of `sound`, which is fed into one place of it. `cue` is
 * asked before the render begins, with everything in place.
 */
async function mixed(
  seconds: number,
  feed: Feed,
  sound: Float32Array,
  cue: Cue = () => {},
  { worklets = true, bank = BANK }: { worklets?: boolean; bank?: GameBank } = {},
): Promise<Float32Array> {
  const context = contextOf(Math.round(seconds * RATE))
  const seen = worklets ? asAudioContext(context) : seenAs(context, WITHOUT_WORKLETS)
  const engine = createEngine({ context: seen, master: { gain: 0 } })
  const mixer = createMixer(engine, bank, () => {})
  await mixer.whole
  const source = playing(context, [sound])
  source.connect(feed(mixer) as never)
  source.start()
  mixer.open(true, 0, 0.1)
  cue(mixer, context)
  const [left] = await rendered(context)
  return left
}

const into =
  (group: 'music' | 'stings' | 'ambience' | 'effects' | 'voice', to: keyof Entry = 'out'): Feed =>
  (mixer) =>
    mixer[group][to]

/** How loud a steady sound of `SOFT` is heard at a time, in dB against what went in. */
const levelAt = (samples: Float32Array, at: number): number =>
  20 * Math.log10(samples[Math.round(at * RATE)] / SOFT)

describe('a group', () => {
  it('is heard at its trim, and at the square of its volume', async () => {
    const plain = await mixed(0.5, into('effects'), steady(0.5))
    expect(levelAt(plain, 0.4)).toBeCloseTo(0, 3)
    const trimmed = await mixed(0.5, into('music'), steady(0.5))
    expect(levelAt(trimmed, 0.4)).toBeCloseTo(-6, 3)
    const half = await mixed(0.5, into('music'), steady(0.5), (mixer) => {
      mixer.volume('music', 0.5, 0)
      mixer.volume('all', 0.5, 0)
    })
    expect(levelAt(half, 0.4)).toBeCloseTo(-6 - 2 * 12.04, 1)
    expect(levelAt(half, 0.01)).toBeCloseTo(-6 - 2 * 12.04, 1)
  })

  it('takes its room down with it', async () => {
    const room = (cue: Cue) =>
      mixed(1, into('effects', 'room'), tone(500, 1, SOFT), (mixer, context) => {
        mixer.enter('hall', 0)
        cue(mixer, context)
      })
    const loud = await room(() => {})
    const soft = await room((mixer) => mixer.volume('effects', 0.5, 0))
    expect(rmsDb(loud, 0.6, 1)).toBeGreaterThan(-40)
    expect(rmsDb(loud, 0.6, 1) - rmsDb(soft, 0.6, 1)).toBeCloseTo(12.04, 1)
  })

  it('is shut in and let out without a click, and a volume that is set meanwhile waits for that', async () => {
    const left = await mixed(2, into('effects'), steady(2), (mixer, context) => {
      mixer.volume('all', 0.5, 0)
      at(context, 0.5, () => mixer.open(false, 0.5, 0.03))
      at(context, 0.7, () => mixer.volume('all', 0.25, 0.7))
      at(context, 1, () => mixer.open(true, 1, 0.03))
    })
    expect(levelAt(left, 0.49)).toBeCloseTo(-12.04, 1)
    expect(levelAt(left, 0.95)).toBeLessThan(-100)
    expect(levelAt(left, 1.5)).toBeCloseTo(-24.08, 1)
    let steepest = 0
    for (let i = RATE / 10; i < left.length; i += 1) {
      steepest = Math.max(steepest, Math.abs(left[i] - left[i - 1]))
    }
    expect(steepest).toBeLessThan(SOFT / 1000)
  })
})

// The last number is how long after a line nothing has come up yet, in seconds.
describe.each([
  ['with worklets', true, 0.7],
  ['without', false, 0.25],
])('a spoken line, %s', (_, worklets, held) => {
  const spoken = (feed: Feed, cue?: Cue) =>
    mixed(
      5,
      feed,
      steady(5),
      (mixer, context) => {
        mixer.speak(1, 2.5)
        cue?.(mixer, context)
      },
      { worklets, bank: { format: 1 } },
    )

  it('turns the music down by 9 dB and the ambience by 6, most of that before it begins', async () => {
    const [music, stings, ambience, effects] = [
      await spoken(into('music')),
      await spoken(into('stings')),
      await spoken(into('ambience')),
      await spoken(into('effects')),
    ]
    expect(levelAt(music, 0.89)).toBeCloseTo(0, 2)
    expect(levelAt(ambience, 0.89)).toBeCloseTo(0, 2)
    expect(levelAt(music, 1)).toBeLessThan(-6)
    expect(levelAt(music, 1.3)).toBeCloseTo(-9, 1)
    expect(levelAt(stings, 1.3)).toBeCloseTo(-9, 1)
    expect(levelAt(ambience, 1.3)).toBeCloseTo(-6, 1)
    for (const time of [0.5, 1.3, 2, 3]) expect(levelAt(effects, time)).toBeCloseTo(0, 2)
  })

  it('holds them down to its end and a moment longer, and lets them back', async () => {
    const music = await spoken(into('music'))
    for (const time of [1.5, 2, 2.5, 2.5 + held]) expect(levelAt(music, time)).toBeCloseTo(-9, 1)
    expect(levelAt(music, 3.6)).toBeGreaterThan(-4)
    expect(levelAt(music, 4.9)).toBeGreaterThan(-0.5)
  })

  it('lets them back when it is cut', async () => {
    const music = await spoken(into('music'), (mixer, context) => {
      at(context, 1.5, () => mixer.hush(1.5))
    })
    expect(levelAt(music, 1.7)).toBeCloseTo(-9, 1)
    expect(levelAt(music, 2.9)).toBeGreaterThan(-3)
  })

  it('moves nothing when it is taken back before it begins', async () => {
    const music = await spoken(into('music'), (mixer, context) => {
      at(context, 0.8, () => mixer.hush(0.8))
    })
    for (const time of [0.95, 1.3, 2]) expect(levelAt(music, time)).toBeCloseTo(0, 2)
  })

  it('that nobody hears moves nothing', async () => {
    const music = await spoken(into('music'), (mixer) => mixer.volume('voice', 0, 0))
    for (const time of [1.3, 2]) expect(levelAt(music, time)).toBeCloseTo(0, 2)
  })
})

describe('what is in the room', () => {
  it.each([
    ['music', -9],
    ['ambience', -6],
  ] as const)('of the %s steps back under a line as well', async (group, db) => {
    const left = await mixed(3, into(group, 'room'), tone(500, 3, SOFT), (mixer) => {
      mixer.enter('hall', 0)
      mixer.speak(1, 3)
    })
    expect(rmsDb(left, 2, 3) - rmsDb(left, 0.6, 0.9)).toBeCloseTo(db, 0)
  })

  it('has walls, which keep out the ambience and nothing else', async () => {
    const bunker: Cue = (mixer) => mixer.enter('bunker', 0)
    const outside = await mixed(1, into('ambience'), tone(1000, 1, SOFT), bunker)
    const inside = await mixed(1, into('effects'), tone(1000, 1, SOFT), bunker)
    expect(rmsDb(inside, 0.5, 1)).toBeCloseTo(-23.01, 1)
    expect(rmsDb(outside, 0.5, 1)).toBeLessThan(-80)
  })

  /** A steady tone in a mix that is let out at 0.4 s, with somebody who goes from room to room at the times given. */
  const begunIn = async (
    feed: Feed,
    ...visits: readonly (readonly [number, string])[]
  ): Promise<Float32Array> => {
    const context = contextOf(RATE)
    const engine = createEngine({ context: asAudioContext(context), master: { gain: 0 } })
    const mixer = createMixer(engine, BANK, () => {})
    await mixer.whole
    const source = playing(context, [tone(1000, 1, SOFT)])
    source.connect(feed(mixer) as never)
    source.start()
    // A game may well say again that it is to sound.
    for (const time of [0.4, 0.6]) at(context, time, () => mixer.open(true, time, 0.02))
    for (const [time, room] of visits) at(context, time, () => mixer.enter(room, time))
    const [left] = await rendered(context)
    return left
  }
  const around = into('effects', 'room')

  it('has walls that stand shut where nobody has heard anything before', async () => {
    const left = await begunIn(into('ambience'), [0.3, 'bunker'])
    expect(rmsDb(left, 0.5, 1)).toBeLessThan(-80)
  })

  it('is heard whole where nobody has heard the one before it', async () => {
    const only = await begunIn(around, [0.3, 'hall'])
    expect(rmsDb(only, 0.7, 1)).toBeGreaterThan(-40)
    const second = await begunIn(around, [0.2, 'bunker'], [0.3, 'hall'])
    expect(rmsDb(second, 0.7, 1)).toBeCloseTo(rmsDb(only, 0.7, 1), 1)
    const again = await begunIn(around, [0.1, 'hall'], [0.2, 'bunker'], [0.3, 'hall'])
    expect(rmsDb(again, 0.7, 1)).toBeCloseTo(rmsDb(only, 0.7, 1), 1)
  })

  it('counts as the first for a moment after the sound has begun: a game says then where it is', async () => {
    const left = await begunIn(into('ambience'), [0.5, 'bunker'])
    expect(rmsDb(left, 0.6, 1)).toBeLessThan(-80)
    const only = await begunIn(around, [0.3, 'hall'])
    const second = await begunIn(around, [0.3, 'bunker'], [0.5, 'hall'])
    expect(rmsDb(second, 0.8, 1)).toBeCloseTo(rmsDb(only, 0.8, 1), 1)
    // After that they go over slowly.
    const late = await begunIn(around, [0.3, 'bunker'], [0.65, 'hall'])
    expect(rmsDb(late, 0.8, 1)).toBeLessThan(rmsDb(only, 0.8, 1) - 15)
  })
})

describe('a sting', () => {
  it('has the music step back for as long as it takes, and is not turned down itself', async () => {
    const cue: Cue = (mixer) => mixer.stepBack(12, 0.5, 2)
    const music = await mixed(4, into('music'), steady(4), cue, { bank: { format: 1 } })
    const sting = await mixed(4, into('stings'), steady(4), cue, { bank: { format: 1 } })
    expect(levelAt(music, 0.49)).toBeCloseTo(0, 2)
    expect(levelAt(music, 1.5)).toBeCloseTo(-12, 1)
    // It nears where it goes with a time constant of 0.1 s, and on its way forward of 0.6. The ceiling
    // holds everything up for a moment, which makes less than a tenth of a decibel here.
    const away = (share: number): number => 20 * Math.log10(1 - share * (1 - 10 ** (-12 / 20)))
    expect(Math.abs(levelAt(music, 0.6) - away(1 - Math.exp(-1)))).toBeLessThan(0.1)
    expect(Math.abs(levelAt(music, 2.3) - away(Math.exp(-0.3 / 0.6)))).toBeLessThan(0.1)
    expect(levelAt(music, 3.9)).toBeGreaterThan(-1)
    for (const time of [1, 2, 3]) expect(levelAt(sting, time)).toBeCloseTo(0, 2)
  })

  it('leaves the music as far back as one before it, which still sounds', async () => {
    const music = await mixed(
      5,
      into('music'),
      steady(5),
      (mixer, context) => {
        mixer.stepBack(12, 0.5, 2.5)
        at(context, 1.5, () => mixer.stepBack(3, 1.5, 3))
      },
      { bank: { format: 1 } },
    )
    for (const time of [1.4, 2, 2.9]) expect(levelAt(music, time)).toBeCloseTo(-12, 1)
    expect(levelAt(music, 4.9)).toBeGreaterThan(-1)
  })
})

describe('the ceilings', () => {
  const truePeakDb = (samples: Float32Array): number => {
    const analyzer = new LoudnessAnalyzer(RATE)
    analyzer.process(samples, samples)
    return 20 * Math.log10(analyzer.read().maxTruePeak)
  }

  it('hold the mix and, lower, the voice, by their true peaks', async () => {
    // A tone whose samples all miss its peaks: they read 3 dB under what is heard.
    const between = Float32Array.from(
      { length: RATE },
      (_, i) => 2 * Math.sin((Math.PI * (2 * i + 1)) / 4),
    )
    const effects = truePeakDb(await mixed(1, into('effects'), between))
    const voice = truePeakDb(await mixed(1, into('voice'), between))
    expect(effects).toBeLessThanOrEqual(-1)
    expect(effects).toBeGreaterThan(-2)
    expect(voice).toBeLessThanOrEqual(-4)
    expect(voice).toBeGreaterThan(-5)
  })

  it.each([true, false])(
    'hold the mix as low as its bank has it, with worklets: %s',
    async (worklets) => {
      const loud = tone(440, 1, 2)
      const peakAt = async (mix: GameBank['mix']): Promise<number> =>
        truePeakDb(
          await mixed(1, into('effects'), loud, undefined, { worklets, bank: { ...BANK, mix } }),
        )
      const [usual, low] = [await peakAt(undefined), await peakAt({ ceiling: -5 })]
      // Plain nodes hold it less exactly.
      expect(low - usual).toBeCloseTo(-4, worklets ? 1 : 0)
      expect(low).toBeLessThan(worklets ? -4.99 : -4)
    },
  )

  it('let go soon after a blow', async () => {
    const blow = tone(1000, 1, SOFT).map((sample, i) => (i < 0.3 * RATE ? 20 * sample : sample))
    for (const group of ['effects', 'voice'] as const) {
      const left = await mixed(1, into(group), blow)
      expect(rmsDb(left, 0.9, 1)).toBeGreaterThan(-23.01 - 0.5)
    }
  })

  it('are there without worklets, held less exactly', async () => {
    const loud = tone(440, 1, 2)
    const options = { worklets: false }
    expect(truePeakDb(await mixed(1, into('effects'), loud, undefined, options))).toBeLessThan(0)
    expect(truePeakDb(await mixed(1, into('voice'), loud, undefined, options))).toBeLessThan(-3)
  })
})

describe('a mixer that cannot have its worklets', () => {
  it('says so once, in a sentence', async () => {
    const said: string[] = []
    const context = seenAs(contextOf(RATE), WITHOUT_WORKLETS)
    const engine = createEngine({ context, master: { gain: 0 } })
    const mixer = createMixer(engine, BANK, (sentence) => said.push(sentence))
    await mixer.whole
    expect(said).toHaveLength(1)
    // It has a problem of its own in a rehearsal, and whoever reads that would change the bank.
    expect(said[0]).toMatch(/worklets: .+, and no change to the bank brings them back\.$/)
  })

  it('puts plain nodes where the files of its worklets cannot be read, also in the middle of a line', async () => {
    const context = contextOf(2 * RATE)
    const addModule = () => Promise.reject(new Error('not to be had'))
    const engine = createEngine({
      context: seenAs(context, { audioWorklet: { addModule } }),
      master: { gain: 0 },
    })
    const mixer = createMixer(engine, { format: 1 }, () => {})
    // It begins to speak while they are still on their way, with the voice turned down.
    mixer.volume('voice', 0.5, 0)
    mixer.speak(0.2, 1.5)
    await mixer.whole
    const source = playing(context, [steady(2)])
    source.connect(mixer.music.out as never)
    source.start()
    mixer.open(true, 0, 0.1)
    const [left] = await rendered(context)
    // Half the volume is a quarter of the voice, and for that the music goes down by a quarter of the way.
    const quarter = 0.25 * (1 - 10 ** (-9 / 20))
    expect(levelAt(left, 1)).toBeCloseTo(20 * Math.log10(1 - quarter), 2)
  })

  it('says nothing any more when it was taken down while they were on their way', async () => {
    const said: string[] = []
    let refuse = (): void => {}
    const asked = new Promise<never>((_, reject) => {
      refuse = () => reject(new Error('the page is gone'))
    })
    const context = seenAs(contextOf(RATE), { audioWorklet: { addModule: () => asked } })
    const engine = createEngine({ context, master: { gain: 0 } })
    const mixer = createMixer(engine, BANK, (sentence) => said.push(sentence))
    mixer.dispose()
    engine.dispose()
    refuse()
    await mixer.whole
    expect(said).toEqual([])
  })
})

describe('the mix of a render', () => {
  /** Three groups at once, with the script named `late` there after everything else has joined. */
  const summed = async (late: 'ducker' | 'wasm-device'): Promise<Float32Array> => {
    let arrive = (): void => {}
    const others = new Promise<void>((resolve) => {
      arrive = resolve
    })
    const context = contextOf(RATE / 2, {
      async readText(url) {
        if (url.includes(late)) await others
        return new TextDecoder().decode(await readAsset(url))
      },
    })
    const engine = createEngine({ context: asAudioContext(context), master: { gain: 0 } })
    const mixer = createMixer(engine, BANK, () => {})
    const first = engine.bus(late === 'ducker' ? 'voice' : 'music')
    await vi.waitFor(() => expect(first.inserts).toHaveLength(1), { interval: 1 })
    arrive()
    await mixer.whole
    ;(['music', 'effects', 'voice'] as const).forEach((group, i) => {
      const source = playing(context, [tone(200 + 70 * i, 0.5, SOFT)])
      source.connect(mixer[group].out as never)
      source.start()
    })
    mixer.open(true, 0, 0.1)
    const [left] = await rendered(context)
    return left
  }

  it('is the same to the last bit whichever of its worklets comes first', async () => {
    expect(apart(await summed('ducker'), await summed('wasm-device'))).toBe(0)
  })
})
