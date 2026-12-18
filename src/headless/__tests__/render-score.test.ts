// The whole engine on the offline context: a score with its clips, sends,
// lanes and devices, and the ducker that a game's voice lowers its music with.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { renderOffline } from '../../core/render/OfflineRenderer'
import { type PlanarAudio } from '../../core/render/encode'
import { setAssetReader } from '../../dsp/assets'
import { loadDuckerProcessor } from '../../dsp/devices/ducker'
import { createScore, defaultStrip, masterDestination, type Score } from '../../score/schema'
import { clip } from '../../score/__tests__/fixtures'
import { HeadlessBuffer } from '../context'
import { bounceScore, headlessContext } from '../render'
import { apart, noise, RATE } from './context-support'
import { readAssetsFromSource } from './support'

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const SOUNDS: Readonly<Record<string, PlanarAudio>> = {
  hiss: { channels: [noise(1, RATE).map((x) => x * 0.3)], sampleRate: RATE },
  tone: {
    channels: [330, 440].map((hz) =>
      Float32Array.from({ length: RATE }, (_, i) => 0.4 * Math.sin((2 * Math.PI * hz * i) / RATE)),
    ),
    sampleRate: RATE,
  },
}

const bounce = (score: Score, options: { seed?: number } = {}) =>
  bounceScore(score, { durationSec: 1.5, sources: ({ id }) => SOUNDS[id], ...options })

/** Two clips on two tracks, two reverbs they are sent to, a filter that opens and a limiter at the end. */
function arrangement(): Score {
  const score = createScore({ id: 'small', name: 'Small' })
  score.sources = [
    { id: 'hiss', durationSec: 1 },
    { id: 'tone', durationSec: 1 },
  ]
  score.returns = ['plate-reverb', 'convolver-reverb'].map((deviceId) => ({
    id: deviceId,
    name: deviceId,
    destination: masterDestination(),
    strip: defaultStrip(),
    device: { id: `${deviceId}-1`, deviceId, params: {}, bypass: false },
  }))
  score.tracks = [
    {
      kind: 'audio',
      id: 'wind',
      name: 'Wind',
      destination: masterDestination(),
      strip: defaultStrip({
        pan: -0.4,
        inserts: [{ id: 'opening', deviceId: 'filter', params: { frequency: 300 }, bypass: false }],
        sends: [{ target: 'plate-reverb', level: 0.3 }],
      }),
      clips: [clip('w', 'hiss', 0, { durationSec: 1 })],
    },
    {
      kind: 'audio',
      id: 'organ',
      name: 'Organ',
      destination: masterDestination(),
      strip: defaultStrip({ sends: [{ target: 'convolver-reverb', level: 0.5 }] }),
      clips: [clip('o', 'tone', 0.3, { durationSec: 0.7 })],
    },
  ]
  score.lanes = [
    {
      id: 'opens',
      target: { kind: 'device', device: 'opening', param: 'frequency' },
      breakpoints: [
        { timeSec: 0, value: 300 },
        { timeSec: 1, value: 9000 },
      ],
    },
  ]
  score.master = {
    level: 1,
    inserts: [{ id: 'ceiling', deviceId: 'ambient-limiter', params: {}, bypass: false }],
  }
  return score
}

/** The level of `seconds` of sound from `from`, over both channels. */
function level({ channels, sampleRate }: PlanarAudio, from: number, seconds: number): number {
  const stretch = channels.flatMap((channel) => [
    ...channel.subarray(from * sampleRate, (from + seconds) * sampleRate),
  ])
  return Math.sqrt(stretch.reduce((sum, x) => sum + x * x, 0) / stretch.length)
}

/** How much of a stretch is in its fastest changes: higher for a brighter sound. */
function brightness(audio: PlanarAudio, from: number, seconds: number): number {
  const changes = audio.channels.map((channel) =>
    channel.map((x, i) => (i === 0 ? 0 : x - channel[i - 1])),
  )
  return level({ ...audio, channels: changes }, from, seconds) / level(audio, from, seconds)
}

describe('a score without a browser', () => {
  it('sounds, and is the same every time', async () => {
    vi.stubGlobal('window', undefined)
    const [mix, again] = [await bounce(arrangement()), await bounce(arrangement())]
    vi.unstubAllGlobals()

    expect(mix.channels.map((channel) => channel.length)).toEqual([1.5 * RATE, 1.5 * RATE])
    expect(level(mix, 0.5, 0.4)).toBeGreaterThan(0.05)
    // The clips end at a second, and the reverbs go on.
    expect(level(mix, 1.1, 0.3)).toBeGreaterThan(0.001)
    for (const c of [0, 1]) expect(apart(again.channels[c], mix.channels[c])).toBe(0)
  })

  it('draws the reverb that is made from chance from the seed', async () => {
    const [one, other] = [
      await bounce(arrangement(), { seed: 1 }),
      await bounce(arrangement(), { seed: 2 }),
    ]
    expect(apart(one.channels[0], other.channels[0])).toBeGreaterThan(0.001)
  })

  it('moves a control of a WebAssembly effect over the length of the render', async () => {
    const score = arrangement()
    score.tracks = score.tracks.slice(0, 1)
    score.returns = []
    score.tracks[0].strip = defaultStrip({
      inserts: [{ id: 'opening', deviceId: 'auto-filter', params: {}, bypass: false }],
    })
    score.lanes = [
      {
        id: 'opens',
        target: { kind: 'device', device: 'opening', param: 'cutoffHz' },
        breakpoints: [
          { timeSec: 0, value: 200 },
          { timeSec: 1, value: 12000 },
        ],
      },
    ]
    const mix = await bounce(score)
    expect(brightness(mix, 0.8, 0.2)).toBeGreaterThan(3 * brightness(mix, 0.02, 0.2))
  })

  it('rejects when a source it was handed no sound for is not at its address either', async () => {
    const score = arrangement()
    score.sources[0].url = 'data:audio/wav,not-a-sound'
    await expect(
      bounceScore(score, {
        durationSec: 0.1,
        sources: ({ id }) => SOUNDS[id === 'tone' ? id : ''],
      }),
    ).rejects.toThrow('decode')
  })

  it('asks no address for a sound it was not handed, and says that it is to be handed in', async () => {
    const ask = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('no network'))
    try {
      for (const url of ['https://sounds.example/tone.wav', '/sounds/tone.wav', 'blob:tone']) {
        const score = arrangement()
        score.sources[1].url = url
        const only = (id: string) => (id === 'hiss' ? SOUNDS.hiss : undefined)
        const mix = bounceScore(score, { durationSec: 0.1, sources: ({ id }) => only(id) })
        await expect(mix).rejects.toThrow(
          'the source "tone": hand its samples in through "sources"',
        )
      }
      expect(ask).not.toHaveBeenCalled()
    } finally {
      ask.mockRestore()
    }
  })

  it('ends when it is told to', async () => {
    const stop = new AbortController()
    const bouncing = bounceScore(arrangement(), {
      durationSec: 1.5,
      sources: ({ id }) => SOUNDS[id],
      sliceMs: 1,
      signal: stop.signal,
      onProgress: () => stop.abort(new Error('not wanted')),
    })
    await expect(bouncing).rejects.toThrow('not wanted')
  })
})

describe('the ducker', () => {
  it('lowers what plays under a voice while the voice sounds', async () => {
    const tone = new HeadlessBuffer({
      length: RATE,
      sampleRate: RATE,
      channels: SOUNDS.tone.channels.slice(0, 1),
    }) as unknown as AudioBuffer
    const { audio, engine } = await renderOffline({
      durationSec: 1.5,
      createContext: headlessContext(),
      build: async (engine) => {
        const { context } = engine
        await loadDuckerProcessor(context)
        const music = engine.addBus('music')
        const bed = context.createBufferSource()
        bed.buffer = tone
        bed.loop = true
        bed.connect(music.input)
        bed.start()
        // The voice keys the ducker and is not itself in the mix.
        const voice = context.createBufferSource()
        voice.buffer = tone
        voice.start(0.5, 0, 0.4)
        engine
          .addDucker(music, {
            mode: 'worklet',
            depth: 0.8,
            attackMs: 20,
            releaseMs: 50,
            holdMs: 20,
          })
          .key(voice)
      },
    })
    engine.dispose()
    const before = level(audio, 0.2, 0.2)
    expect(level(audio, 0.6, 0.2) / before).toBeLessThan(0.5)
    expect(level(audio, 1.3, 0.2) / before).toBeGreaterThan(0.9)
  })
})
