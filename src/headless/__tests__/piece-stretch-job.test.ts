// One stretch of a part on the real devices: where its sound lies in time,
// what moves, how it ends and how it goes round.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type Patch, type PatchDevice } from '../../core/devices/patch'
import { type PlanarAudio } from '../../core/render/encode'
import { setAssetReader } from '../../dsp/assets'
import { isWasmDescriptor } from '../../dsp/descriptor'
import { peakOf } from '../../dsp/patch-render'
import { wholeWaves } from '../piece/join'
import { INTO_EFFECTS } from '../piece/levels'
import { gainOf, loudnessOf } from '../piece/series'
import { STOCK_DEVICES } from '../piece/sounds'
import { renderStretch, type StretchJob } from '../piece/stretch-job'
import { apart, RATE } from './context-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 30_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const patch = (effects: readonly PatchDevice[], instrument?: PatchDevice): Patch => ({
  ...{ id: 'a-part', name: 'A part', category: 'test', description: '' },
  ...{ effects, instrument },
})

/** Plain reeds: they start at once, stay level for as long as they are held, and stop. */
const ORGAN: PatchDevice = {
  deviceId: 'organ',
  params: { attack: 0.005, release: 0.02, bellows: 0, breath: 0, tremulant: 0, celeste: 0 },
}

const click = (): PlanarAudio => {
  const sound = new Float32Array(480)
  for (let i = 0; i < 24; i += 1) sound[i] = 0.5 * Math.sin((Math.PI * (i + 0.5)) / 24)
  return { channels: [sound], sampleRate: RATE }
}

const tone = (hz: number, seconds: number): PlanarAudio => ({
  channels: [
    Float32Array.from(
      { length: seconds * RATE },
      (_, i) => 0.25 * Math.sin((2 * Math.PI * hz * i) / RATE),
    ),
  ],
  sampleRate: RATE,
})

const job = (fields: Partial<StretchJob> & Pick<StretchJob, 'patch'>): StretchJob => ({
  ...{ sampleRate: RATE, frames: RATE, tail: 12 * RATE, moves: [], seed: 1 },
  ...fields,
})

/** A recording that is struck once, `at` frames in. */
const struck = (take: PlanarAudio, at = 0): StretchJob['recordings'] => ({
  takes: [take],
  hits: [{ at, frames: take.channels[0].length, turn: 0, semitones: 0, gain: 1 }],
  held: [],
})

const render = async (asked: StretchJob): Promise<PlanarAudio> =>
  (await renderStretch(asked, { sliceMs: 0 })).audio

const peak = ({ channels }: PlanarAudio, fromSec = 0, toSec = Infinity): number =>
  Math.max(
    ...channels.map((channel) =>
      channel
        .slice(fromSec * RATE, toSec * RATE)
        .reduce((most, x) => Math.max(most, Math.abs(x)), 0),
    ),
  )

/** The frame of its loudest sample on the left. */
const loudest = ({ channels: [left] }: PlanarAudio): number => {
  const most = peak({ channels: [left], sampleRate: RATE })
  return left.findIndex((x) => Math.abs(x) === most)
}

const level = ({ channels }: PlanarAudio, fromSec: number, toSec: number): number => {
  const part = channels[0].subarray(fromSec * RATE, toSec * RATE)
  return Math.sqrt(part.reduce((sum, x) => sum + x * x, 0) / part.length)
}

describe('a stretch', () => {
  it('sounds where its notes are, and ends when they have rung out', async () => {
    const audio = await render(
      job({
        patch: patch([], ORGAN),
        frames: 2 * RATE,
        hands: [
          {
            notes: [
              { at: 0, frames: RATE / 2, note: 60, gain: 0.7 },
              { at: 1.5 * RATE, frames: RATE / 2, note: 64, gain: 0.7 },
            ],
          },
        ],
      }),
    )
    expect(audio.channels).toHaveLength(2)
    expect(peak(audio, 0.1, 0.4)).toBeGreaterThan(0.02)
    expect(peak(audio, 0.8, 1.45)).toBeLessThan(0.001)
    expect(peak(audio, 1.6, 1.9)).toBeGreaterThan(0.02)
    // Two seconds and a short end, of the twelve more it was given.
    expect(audio.channels[0].length).toBeGreaterThan(2 * RATE)
    expect(audio.channels[0].length).toBeLessThan(2.6 * RATE)
    expect(Math.abs(audio.channels[0].at(-1) ?? 1)).toBeLessThan(1e-4)
  })

  it('says how loud it is in each tenth of a second', async () => {
    const { audio, power } = await renderStretch(
      job({ patch: patch([]), recordings: struck(tone(997, 1), RATE), frames: 2 * RATE }),
      {},
    )
    expect(power).toHaveLength(Math.ceil(audio.channels[0].length / (RATE / 10)))
    expect(power[5]).toBe(0)
    // Both channels of a sine at a quarter of full scale.
    expect(10 * Math.log10(power[15]) - 0.691).toBeCloseTo(-12.04, 1)
  })

  it('is heard as loud, and has no sound to hand back, where it is made only to be heard', async () => {
    const asked = job({ patch: patch([]), recordings: struck(tone(997, 1)) })
    const made = await renderStretch(asked, {})
    const heard = await renderStretch({ ...asked, onlyHeard: true }, {})
    expect(heard.power).toEqual(made.power)
    expect(heard.audio.channels.map(({ length }) => length)).toEqual([0, 0])
    expect(made.bands.length).toBeGreaterThan(0)
    expect(heard.bands).toHaveLength(0)
  })

  it('is the same sound, and nothing is known of it, where it is made only for that', async () => {
    const asked = job({ patch: patch([{ deviceId: 'tape' }]), recordings: struck(tone(997, 1)) })
    const made = await renderStretch(asked, {})
    const alone = await renderStretch({ ...asked, onlySound: true }, {})
    expect(peak(alone.audio)).toBeGreaterThan(0.1)
    expect(alone.audio).toEqual(made.audio)
    for (const row of ['power', 'common', 'bands'] as const) {
      expect(made[row].length).toBeGreaterThan(0)
      expect(alone[row]).toHaveLength(0)
    }
  })

  it('keeps a recording where it is struck through effects that take time', async () => {
    const late = ['saturator', 'compressor', 'tape'].map((deviceId) => ({ deviceId }))
    const audio = await render(
      job({ patch: patch(late), recordings: struck(click(), RATE / 2), frames: RATE }),
    )
    // The middle of the click, give or take what a tape makes of its shape.
    expect(Math.abs(loudest(audio) - (RATE / 2 + 12))).toBeLessThan(24)
  })

  it('needs no effect at all', async () => {
    const audio = await render(job({ patch: patch([]), recordings: struck(click(), 4800) }))
    expect(audio.channels[0][4800 + 12]).toBeCloseTo(click().channels[0][12], 6)
    expect(audio.channels[1]).toEqual(audio.channels[0])
  })

  it('has all of what is struck in its first moment', async () => {
    const audio = await render(job({ patch: patch([]), recordings: struck(click()) }))
    expect(apart(audio.channels[0].subarray(0, 24), click().channels[0].subarray(0, 24))).toBe(0)
  })

  it('moves the instrument, and effects on both sides of one that lives in a context', async () => {
    const across = (from: number, to: number) => [
      { timeSec: 0.4, value: from },
      { timeSec: 1.6, value: to },
    ]
    const open: PatchDevice = { deviceId: 'auto-filter', params: { cutoffHz: 20000 } }
    const asked = job({
      patch: patch([open, { deviceId: 'filter', params: { frequency: 20000 } }, open], ORGAN),
      frames: 2 * RATE,
      hands: [{ notes: [{ at: 0, frames: 2 * RATE, note: 72, gain: 0.7 }] }],
    })
    const still = await render(asked)
    const share = (audio: PlanarAudio): number => level(audio, 1.7, 1.95) / level(audio, 0.1, 0.35)
    expect(share(still)).toBeCloseTo(1, 1)
    for (const move of [
      { device: 'instrument', param: 'volume', points: across(-10, -40) } as const,
      { device: 0, param: 'cutoffHz', points: across(20000, 60) },
      { device: 1, param: 'frequency', points: across(20000, 60) },
      { device: 2, param: 'cutoffHz', points: across(20000, 60) },
    ]) {
      expect(share(await render({ ...asked, moves: [move] })), `${move.device}`).toBeLessThan(0.2)
    }
  })

  it('has all of what is struck first through a compressor, which is shut when it is made', async () => {
    const idle = { deviceId: 'compressor', params: { threshold: 0, ratio: 1 } }
    const asked = job({ patch: patch([]), recordings: struck(tone(440, 0.5)) })
    const plain = await render(asked)
    const through = await render({ ...asked, patch: patch([idle]) })
    for (const [from, to] of [
      [0, 0.05],
      [0.05, 0.2],
    ]) {
      const apartDb = 20 * Math.log10(level(through, from, to) / level(plain, from, to))
      expect(Math.abs(apartDb), `${from} s`).toBeLessThan(0.1)
    }
  })

  it('has what moves in an audio context move when it is told to', async () => {
    const points = [
      { timeSec: 1, value: 20000 },
      { timeSec: 1.01, value: 60 },
    ]
    const asked = job({
      patch: patch([{ deviceId: 'filter', params: { frequency: 20000 } }]),
      recordings: struck(tone(1000, 2)),
      frames: 2 * RATE,
    })
    const still = await render(asked)
    const moved = await render({ ...asked, moves: [{ device: 0, param: 'frequency', points }] })
    const share = (from: number, to: number): number =>
      level(moved, from, to) / level(still, from, to)
    expect(share(0.1, 0.95)).toBeCloseTo(1, 2)
    expect(share(1.1, 1.9)).toBeLessThan(0.05)
  })

  it('goes through every effect that lives in an audio context', async () => {
    const inContext = STOCK_DEVICES.ids.filter((id) => {
      const device = STOCK_DEVICES.describe(id)
      return device && device.category !== 'instrument' && !isWasmDescriptor(device)
    })
    // Nodes of the browser, and worklets of the engine's own.
    expect(inContext).toEqual(expect.arrayContaining(['parametric-eq', 'gate', 'de-ess']))
    for (const deviceId of inContext) {
      const through = patch([{ deviceId }])
      const audio = await render(
        job({ patch: through, recordings: struck(tone(440, 1)), tail: RATE / 2 }),
      )
      expect(peak(audio, 0.4, 0.9), deviceId).toBeGreaterThan(0.02)
    }
  })

  it('goes out slowly where it would sound for ever', async () => {
    const audio = await render(
      job({
        patch: patch([], ORGAN),
        ...{ frames: RATE, tail: 4 * RATE },
        // Held past the end of all the time there is.
        hands: [{ notes: [{ at: 0, frames: 20 * RATE, note: 60, gain: 0.7 }] }],
      }),
    )
    expect(audio.channels[0]).toHaveLength(5 * RATE)
    const steady = level(audio, 1.5, 1.9)
    expect(level(audio, 3.4, 3.6) / steady).toBeCloseTo(0.5, 1)
    expect(level(audio, 4.95, 5) / steady).toBeLessThan(0.03)
  })

  it('is next to nothing when it is silent', async () => {
    const audio = await render(job({ patch: patch([], ORGAN), hands: [{ notes: [] }] }))
    expect(audio.channels[0].length).toBeLessThan(0.1 * RATE)
    expect(peak(audio)).toBe(0)
  })

  it('is the same each time, with what chance gives it drawn from the seed', async () => {
    const asked = job({
      patch: patch([{ deviceId: 'convolver-reverb' }]),
      recordings: struck(click()),
      tail: RATE,
    })
    const [one, again, other] = [
      await render(asked),
      await render(asked),
      await render({ ...asked, seed: 2 }),
    ]
    expect(apart(one.channels[0], again.channels[0])).toBe(0)
    expect(apart(one.channels[0], other.channels[0])).toBeGreaterThan(1e-4)
  })

  it('says which part has nothing to play', async () => {
    await expect(render(job({ patch: patch([]) }))).rejects.toThrow('a-part')
  })
})

describe('the effects of a part', () => {
  const DRIVE = { deviceId: 'saturator', params: { curve: 1, driveDb: 18 } }
  /** A recording that is played once, so many times as loud as it is. */
  const played = (take: PlanarAudio, gain = 1): StretchJob['recordings'] => ({
    takes: [take],
    hits: [{ at: 0, frames: take.channels[0].length, turn: 0, semitones: 0, gain }],
    held: [],
  })
  const driven = (
    recordings: StretchJob['recordings'],
    more: Partial<StretchJob> = {},
  ): StretchJob => job({ patch: patch([DRIVE]), ofSound: 0, recordings, ...more })
  const loudness = async (recordings: StretchJob['recordings']): Promise<number> =>
    loudnessOf((await renderStretch(job({ patch: patch([]), recordings }), {})).power)
  /** One sound against another that is so many times as loud. */
  const apartFrom = (one: PlanarAudio, other: PlanarAudio, times: number): number =>
    apart(
      one.channels[0].slice(0, RATE),
      other.channels[0].slice(0, RATE).map((x) => x * times),
    )

  it('hear what plays at one level, and hand it on as loud as it was', async () => {
    const [take, usual] = [tone(220, 1), INTO_EFFECTS]
    const own = await loudness(played(take))
    const atUsual = await render(driven(played(take, gainOf(usual - own)), { ofSound: 1 }))
    for (const gain of [0.02, 1, 3]) {
      const audio = await render(driven(played(take, gain)))
      expect(apartFrom(audio, atUsual, gain / gainOf(usual - own)), `${gain}`).toBeLessThan(1e-4)
    }
  })

  it('hear what is all but silent as they hear anything else, or their own noise is all there is of it', async () => {
    const take = tone(220, 1)
    const soft24 = { deviceId: 'saturator', params: { curve: 0, driveDb: 24 } }
    for (const effect of [soft24, { deviceId: 'noise-floor' }]) {
      const at = (gain: number): Promise<PlanarAudio> =>
        render(driven(played(take, gain), { patch: patch([effect]) }))
      const usual = await at(1)
      // No louder than 90 dB under full scale, where a loudness is measured to be none.
      const soft = await at(1e-4)
      expect(apartFrom(soft, usual, 1e-4) / 1e-4, effect.deviceId).toBeLessThan(0.02)
    }
  })

  it('come after those of the sound itself, which hear it as it is', async () => {
    const [soft, loud] = [played(tone(220, 1), 0.05), played(tone(220, 1), 1)]
    for (const [ofSound, isAlike] of [
      [0, true],
      [1, false],
      [undefined, false],
    ] as const) {
      const [one, other] = [
        await render(driven(soft, { ofSound })),
        await render(driven(loud, { ofSound })),
      ]
      expect(apartFrom(one, other, 0.05) < 1e-4, `${ofSound}`).toBe(isAlike)
    }
    // The first is of the sound, and what it makes is what the second hears at one level.
    const both = { patch: patch([DRIVE, DRIVE]), ofSound: 1 }
    const first = await render(driven(soft, { ofSound: 1 }))
    const audio = await render(driven(soft, both))
    expect(apartFrom(audio, await render(driven(played(first))), 1)).toBeLessThan(1e-4)
  })

  it('are moved as they are counted, on both sides of where those of the sound end', async () => {
    const down = [
      { timeSec: 0.4, value: 20000 },
      { timeSec: 0.6, value: 60 },
    ]
    const open = { deviceId: 'auto-filter', params: { cutoffHz: 20000 } }
    const inContext = { deviceId: 'filter', params: { frequency: 20000 } }
    const asked = driven(played(tone(1000, 1)), {
      ...{ patch: patch([inContext, open, inContext, open]), ofSound: 1 },
    })
    for (const [device, param] of ['frequency', 'cutoffHz', 'frequency', 'cutoffHz'].entries()) {
      const audio = await render({ ...asked, moves: [{ device, param, points: down }] })
      expect(level(audio, 0.8, 0.95) / level(audio, 0.1, 0.3), `${device}`).toBeLessThan(0.1)
    }
  })

  it('hear a stroke that stands alone at full scale, and no louder', async () => {
    const take = click()
    const toFull = 1 / peakOf(take.channels)
    const full = await render(driven(played(take, toFull), { ofSound: 1 }))
    for (const gain of [0.1, 1]) {
      const audio = await render(driven(played(take, gain)))
      expect(apartFrom(audio, full, gain / toFull), `${gain}`).toBeLessThan(1e-5)
    }
  })

  it('hear what goes round at the level of one round, however much of it came before', async () => {
    // Loud in its first half and 6 dB softer in its second.
    const channel = tone(220, 2).channels[0].map((x, i) => (i < RATE ? x : x / 2))
    const take = { channels: [channel], sampleRate: RATE }
    const round = (before: number): Promise<PlanarAudio> => {
      const hits = [-4, -2, 0, 2].map((sec) => ({
        ...{ at: (before + sec) * RATE, frames: 2 * RATE, turn: 0, semitones: 0, gain: 1 },
      }))
      const ring = { before: before * RATE, frames: 2 * RATE, after: RATE / 5 }
      return render(driven({ takes: [take], hits, held: [] }, { ring }))
    }
    // The softer half comes before it once more than the other, and as often.
    const [uneven, even] = [await round(3), await round(4)]
    expect(apartFrom(uneven, even, 1)).toBeLessThan(1e-5)
  })

  it('hear nothing over full scale of the rounds beside it either', async () => {
    const take = click()
    const ring = { before: 2 * RATE, frames: RATE, after: RATE / 5 }
    const rounds = (times: number, ofSound: number): Promise<PlanarAudio> => {
      // The one that is heard is struck half as hard as that before it and that after it.
      const hits = [1, 0.5, 1].map((gain, i) => ({
        ...{ at: (1.05 + i) * RATE, frames: RATE, turn: 0, semitones: 0, gain: gain * times },
      }))
      return render(driven({ takes: [take], hits, held: [] }, { ring, ofSound }))
    }
    const toFull = 1 / peakOf(take.channels)
    expect(apartFrom(await rounds(1, 0), await rounds(toFull, 1), 1 / toFull)).toBeLessThan(1e-5)
  })

  it('leave silence as it is', async () => {
    const audio = await render(driven(played(tone(220, 1), 0)))
    expect(peak(audio)).toBe(0)
  })
})

describe('a stretch that begins before the piece does', () => {
  const BEFORE = 0.25 * RATE
  const early = (over: Partial<StretchJob> = {}): StretchJob =>
    job({
      patch: patch([{ deviceId: 'plate-reverb' }], ORGAN),
      ...{ before: BEFORE, frames: RATE },
      hands: [
        {
          notes: [
            { at: 0, frames: BEFORE + RATE / 2, note: 60, gain: 0.7 },
            { at: BEFORE + 0.75 * RATE, frames: RATE / 4, note: 64, gain: 0.7 },
          ],
        },
      ],
      ...over,
    })

  it('is what it is after that, and comes in without a click', async () => {
    const [heard, all] = [
      await render(early()),
      await render(early({ before: 0, frames: BEFORE + RATE })),
    ]
    const comesIn = 0.002 * RATE
    heard.channels.forEach((channel, c) => {
      const rest = all.channels[c].subarray(BEFORE)
      expect(channel).toHaveLength(rest.length)
      expect(apart(channel.subarray(comesIn), rest.subarray(comesIn))).toBe(0)
      // The note has been held for a quarter of a second, and begins here from nothing.
      expect(Math.abs(rest[0])).toBeGreaterThan(1e-4)
      expect(channel[0]).toBe(0)
    })
  })

  it('comes in no faster than a low note moves by itself', async () => {
    const low = {
      patch: patch([], ORGAN),
      hands: [{ notes: [{ at: 0, frames: BEFORE + RATE / 2, note: 48, gain: 0.7 }] }],
    }
    const heard = await render(early(low))
    const all = await render(early({ ...low, before: 0, frames: BEFORE + RATE }))
    const fastest = (x: Float32Array): number =>
      x.subarray(1).reduce((most, value, i) => Math.max(most, Math.abs(value - x[i])), 0)
    const own = fastest(all.channels[0].subarray(BEFORE, BEFORE + 0.05 * RATE))
    expect(fastest(heard.channels[0].subarray(0, 0.005 * RATE))).toBeLessThan(1.1 * own)
  })

  it('rings for as long after its last note as any other', async () => {
    const lasting = { ...ORGAN, params: { ...ORGAN.params, release: 8 } }
    const audio = await render(early({ patch: patch([], lasting), tail: RATE }))
    expect(audio.channels[0]).toHaveLength(2 * RATE)
  })

  it('is heard from there on as well: nothing of before counts for how loud it is', async () => {
    const { power } = await renderStretch(
      early({
        hands: [{ notes: [{ at: 0, frames: 0.1 * RATE, note: 60, gain: 0.7 }] }],
        patch: patch([], ORGAN),
      }),
      {},
    )
    expect(Math.max(...power)).toBeLessThan(1e-9)
  })
})

describe('a stretch that several hands play', () => {
  const LINE = [
    { at: 0, frames: RATE, note: 60, gain: 0.7 },
    { at: RATE, frames: RATE, note: 64, gain: 0.5 },
  ]
  const STILL = [{ timeSec: 0, value: 1 }]
  const DOWN = [
    { timeSec: 0, value: 1 },
    { timeSec: 0.5, value: 1 },
    { timeSec: 0.501, value: 0 },
  ]

  it('is what it is in one where it stays as it is: what a note maker writes, what moves and all', async () => {
    const asked = job({
      patch: {
        ...patch([{ deviceId: 'auto-filter' }, { deviceId: 'plate-reverb' }], ORGAN),
        maker: { makerId: 'mirror-on-d' },
      },
      ...{ frames: 2 * RATE, hands: [{ notes: LINE }] },
      moves: [
        {
          ...{ device: 'instrument', param: 'volume' },
          points: [
            { timeSec: 0, value: -20 },
            { timeSec: 2, value: -6 },
          ],
        },
        {
          ...{ device: 0, param: 'cutoffHz' },
          points: [
            { timeSec: 0, value: 400 },
            { timeSec: 2, value: 4000 },
          ],
        },
      ],
    })
    const [one, two] = [await render(asked), await render({ ...asked, swell: STILL })]
    expect(peak(one)).toBeGreaterThan(0.02)
    two.channels.forEach((channel, c) => {
      expect(apart(channel, one.channels[c])).toBeLessThan(1e-6)
    })
    // And what the maker writes is heard in it.
    const plain = { ...asked.patch, maker: undefined }
    const without = await render({ ...asked, patch: plain, swell: STILL })
    expect(apart(without.channels[0], two.channels[0])).toBeGreaterThan(0.01)
  })

  it('has its effects hear what has grown and fallen', async () => {
    const asked = { frames: RATE, hands: [{ notes: LINE.slice(0, 1) }], swell: DOWN }
    const dry = await render(job({ ...asked, patch: patch([], ORGAN) }))
    expect(peak(dry, 0.1, 0.5)).toBeGreaterThan(0.02)
    expect(peak(dry, 0.51, 1)).toBe(0)
    // A space goes on with what it was given until then.
    const space = { deviceId: 'plate-reverb', params: { mix: 1 } }
    expect(
      peak(await render(job({ ...asked, patch: patch([space], ORGAN) })), 0.55, 0.8),
    ).toBeGreaterThan(0.002)
  })

  it('has its slurred notes beside the others, each kind as it is set, and what moves in both', async () => {
    const [first, second] = LINE
    const quiet = { volume: -30 }
    const moves = [
      {
        ...({ device: 'instrument', param: 'tremulant' } as const),
        points: [
          { timeSec: 0, value: 0 },
          { timeSec: 2, value: 1 },
        ],
      },
    ]
    const whole = job({ patch: patch([], ORGAN), frames: 2 * RATE, moves })
    const both = await render({
      ...whole,
      hands: [{ notes: [first] }, { settings: quiet, notes: [second] }],
    })
    const struck = await render({ ...whole, hands: [{ notes: [first] }] })
    const softer = { ...ORGAN, params: { ...ORGAN.params, ...quiet } }
    const slurred = await render({
      ...whole,
      patch: patch([], softer),
      hands: [{ notes: [second] }],
    })
    const still = await render({
      ...whole,
      patch: patch([], softer),
      hands: [{ notes: [second] }],
      moves: [],
    })
    expect(
      apart(slurred.channels[0].subarray(0, 2 * RATE), still.channels[0].subarray(0, 2 * RATE)),
    ).toBeGreaterThan(1e-4)
    both.channels.forEach((channel, c) => {
      const sum = channel.map(
        (_, i) => (struck.channels[c][i] ?? 0) + (slurred.channels[c][i] ?? 0),
      )
      // Each of those three ends when it has rung out.
      expect(apart(channel.subarray(0, 2 * RATE), sum.subarray(0, 2 * RATE))).toBeLessThan(1e-6)
    })
  })

  it('grows and falls as one: a note that is slurred does as one that is struck', async () => {
    const [first, second] = LINE
    const asked = job({
      ...{ patch: patch([], ORGAN), frames: 2 * RATE },
      hands: [{ notes: [first] }, { settings: {}, notes: [second] }],
    })
    const later = DOWN.map(({ timeSec, value }) => ({ timeSec: timeSec && timeSec + 1, value }))
    const [still, fallen] = [await render(asked), await render({ ...asked, swell: later })]
    expect(peak(still, 1.51, 1.9)).toBeGreaterThan(0.02)
    expect(peak(fallen, 1.1, 1.5)).toBeGreaterThan(0.02)
    expect(peak(fallen, 1.51, 1.9)).toBe(0)
  })

  it('may have nothing but slurred notes, and is set as those are', async () => {
    const quiet = { volume: -30 }
    const softer = { ...ORGAN, params: { ...ORGAN.params, ...quiet } }
    const audio = await render(
      job({ patch: patch([], ORGAN), hands: [{ settings: quiet, notes: LINE }] }),
    )
    const plain = await render(job({ patch: patch([], softer), hands: [{ notes: LINE }] }))
    expect(apart(audio.channels[0], plain.channels[0])).toBeLessThan(1e-6)
  })

  it('goes through its effects as one, however many of them play a chord', async () => {
    const hands = [60, 64, 67].map((note) => ({
      notes: [{ at: 0, frames: RATE, note, gain: 0.7 }],
    }))
    const drive = { deviceId: 'saturator', params: { driveDb: 24 } }
    const chord = await render(job({ patch: patch([], ORGAN), hands }))
    const driven = await render(job({ patch: patch([drive]), recordings: struck(chord) }))
    const audio = await render(job({ patch: patch([drive], ORGAN), hands }))
    expect(peak(audio)).toBeGreaterThan(0.02)
    const [one, other] = [driven, audio].map(({ channels: [left] }) => left.subarray(0, RATE))
    expect(apart(one, other)).toBeLessThan(1e-4)
  })
})

describe('a stretch that goes round', () => {
  const ring = { before: 4 * RATE, frames: 2 * RATE, after: RATE / 5 }
  const total = ring.before + ring.frames + ring.after

  it('is as long as a round, and goes on through its own start', async () => {
    const held = (note: number, effects: readonly PatchDevice[]) =>
      render(
        job({
          patch: patch(effects, ORGAN),
          ring,
          hands: [{ notes: [{ at: 0, frames: total, note, gain: 0.7 }] }],
        }),
      )
    // A plain one, at a pitch that meets itself, and one that a space has spread.
    for (const audio of [
      await held(wholeWaves(70, 2), []),
      await held(70, [{ deviceId: 'hall-reverb' }]),
    ]) {
      expect(audio.channels.map((each) => each.length)).toEqual([2 * RATE, 2 * RATE])
      for (const channel of audio.channels) {
        const steps = channel.slice(1).map((x, i) => Math.abs(x - channel[i]))
        const steepest = steps.reduce((most, x) => Math.max(most, x), 0)
        expect(Math.abs(channel[0] - channel[channel.length - 1])).toBeLessThan(1.05 * steepest)
      }
    }
    // It is under way when the round begins: nothing comes in and nothing goes out.
    const plain = await held(wholeWaves(70, 2), [])
    const middle = level(plain, 0.9, 1.1)
    for (const sec of [0, 0.05, 0.1, 0.15, 1.95]) {
      expect(Math.abs(20 * Math.log10(level(plain, sec, sec + 0.05) / middle))).toBeLessThan(0.1)
    }
  })

  it('has what rang at the end of the round before at its start', async () => {
    const strokes = [-1, 1, 3, 5].map((sec) => ({
      at: sec * RATE + 0.9 * RATE,
      frames: RATE / 20,
      ...{ turn: 0, semitones: 0, gain: 1 },
    }))
    const audio = await render(
      job({
        patch: patch([{ deviceId: 'plate-reverb', params: { mix: 1 } }]),
        ring,
        recordings: { takes: [tone(440, 0.05)], hits: strokes, held: [] },
      }),
    )
    // Struck at 1.9 s of each round of 2 s.
    expect(level(audio, 0, 0.2)).toBeGreaterThan(5 * level(audio, 1.6, 1.8))
    expect(level(audio, 0, 0.2)).toBeGreaterThan(0.0005)
  })

  it('takes a note that began before the render did from where it starts', async () => {
    const audio = await render(
      job({
        patch: patch([], ORGAN),
        ring,
        hands: [{ notes: [{ at: -RATE, frames: RATE + ring.before + RATE, note: 60, gain: 0.7 }] }],
      }),
    )
    expect(peak(audio, 0.3, 0.9)).toBeGreaterThan(0.02)
    expect(peak(audio, 1.2, 1.9)).toBeLessThan(0.001)
  })
})
