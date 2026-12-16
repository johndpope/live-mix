// The page side of the check that a render without a browser is the render a
// browser makes. The headless context runs in any page too, so both are made
// here: small graphs around one node each, and a score, on a real
// OfflineAudioContext and on a HeadlessContext, taken apart sample by sample.

import {
  createScore,
  createWorkletNode,
  defaultStrip,
  masterDestination,
  renderScore,
  type PlanarAudio,
  type Score,
  type ScoreAudioTrack,
} from '@kieranklaassen/live-mix'
import {
  asAudioContext,
  bounceScore,
  HeadlessContext,
  seededDevices,
} from '@kieranklaassen/live-mix/headless'

const RATE = 48000

export interface HeadlessMeasure {
  /** How far the difference has to be under the browser's render, in dB. */
  least: number
  /** How far it is, in the channel where it is least. */
  under: number
  /** How loud the browser's render is in its quietest channel, in dBFS. */
  level: number
}

type Samples = Float32Array<ArrayBuffer>

/** Noise, the same every time for one seed. */
function noise(seed: number, length = RATE, level = 1): Samples {
  let state = seed
  return Float32Array.from({ length }, () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return level * ((state / 0xffff_ffff) * 2 - 1)
  })
}

function sine(hz: number, level = 0.5, length = RATE): Samples {
  return Float32Array.from({ length }, (_, i) => level * Math.sin((2 * Math.PI * hz * i) / RATE))
}

/** Eight low knocks, each dying away before the next. */
const knocks = (): Samples =>
  Float32Array.from({ length: RATE }, (_, i) => {
    const since = i % 6000
    return (0.3 + 0.2 * (Math.floor(i / 6000) % 4)) * Math.exp(-since / 900) * Math.sin(since / 95)
  })

const dying = (seed: number, length: number): Samples =>
  noise(seed, length).map((x, i) => x * Math.exp((-5 * i) / length))

function bufferOf(context: BaseAudioContext, channels: Samples[], sampleRate = RATE): AudioBuffer {
  const buffer = context.createBuffer(channels.length, channels[0].length, sampleRate)
  channels.forEach((channel, index) => buffer.copyToChannel(channel, index))
  return buffer
}

function sourceOf(
  context: BaseAudioContext,
  channels: Samples[],
  sampleRate?: number,
): AudioBufferSourceNode {
  const source = context.createBufferSource()
  source.buffer = bufferOf(context, channels, sampleRate)
  return source
}

/** Plays `channels` from the start, through `nodes`. */
function through(context: BaseAudioContext, channels: Samples[], ...nodes: AudioNode[]): void {
  const source = sourceOf(context, channels)
  nodes.reduce<AudioNode>((from, to) => from.connect(to), source).connect(context.destination)
  source.start()
}

function convolverOf(
  context: BaseAudioContext,
  impulse: Samples[],
  normalize = true,
): ConvolverNode {
  const convolver = context.createConvolver()
  convolver.normalize = normalize
  convolver.buffer = bufferOf(context, impulse)
  return convolver
}

function shaperOf(context: BaseAudioContext, oversample: OverSampleType): WaveShaperNode {
  const shaper = context.createWaveShaper()
  shaper.curve = Float32Array.from({ length: 8193 }, (_, i) => Math.tanh(3 * (i / 4096 - 1)))
  shaper.oversample = oversample
  return shaper
}

const TREMOLO = `
registerProcessor('tremolo', class extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'level', defaultValue: 0.5, minValue: 0, maxValue: 2 },
      { name: 'slow', defaultValue: 1, automationRate: 'k-rate' },
    ]
  }
  constructor({ processorOptions }) {
    super()
    this.hz = processorOptions.hz
  }
  process([input], [output], { level, slow }) {
    for (let c = 0; c < output.length; c += 1) {
      for (let i = 0; i < output[c].length; i += 1) {
        const swing = Math.sin(2 * Math.PI * this.hz * (currentTime + i / sampleRate))
        output[c][i] = (input[c]?.[i] ?? 0) * (level[i] ?? level[0]) * slow[0] * swing
      }
    }
    return true
  }
})`

/** What a graph is held to: arithmetic, a filter or a sound between its samples, and the rest. */
const SAME = 100
const CLOSE = 80
const NEAR = 40
/**
 * Chromium cuts what a filter feeds back to the 24 bits of a sample, and a
 * filter this low makes that audible to a measurement: some 76 dB under the
 * sound. The headless filter keeps all its digits.
 */
const ROUNDED = 70

const FILTERS: BiquadFilterType[] = [
  'lowpass',
  'highpass',
  'bandpass',
  'lowshelf',
  'highshelf',
  'peaking',
  'notch',
  'allpass',
]

type Graph = [least: number, build: (context: BaseAudioContext) => void | Promise<void>]

const GRAPHS: Record<string, Graph> = {
  'a gain moved in every way there is': [
    SAME,
    (context) => {
      const node = context.createGain()
      const { gain } = node
      gain.setValueAtTime(0.2, 0)
      gain.linearRampToValueAtTime(1, 0.1)
      gain.exponentialRampToValueAtTime(0.05, 0.25)
      gain.setTargetAtTime(0.9, 0.3, 0.03)
      gain.setValueCurveAtTime([0.9, 0.1, 0.6, 0.5], 0.5, 0.1)
      gain.linearRampToValueAtTime(0.1, 0.8)
      gain.cancelAndHoldAtTime(0.7)
      gain.linearRampToValueAtTime(1, 0.95)
      through(context, [noise(1)], node)
    },
  ],
  'a gain moved by a signal': [
    SAME,
    (context) => {
      const node = context.createGain()
      const slow = sourceOf(context, [sine(5, 0.3)])
      slow.connect(node.gain)
      slow.start()
      through(context, [noise(1)], node)
    },
  ],
  'a constant that moves and stops': [
    SAME,
    (context) => {
      const source = context.createConstantSource()
      source.offset.setValueAtTime(0.3, 0)
      source.offset.linearRampToValueAtTime(0.9, 0.5)
      source.connect(context.destination)
      source.start()
      source.stop(0.7)
    },
  ],
  'a pan of one channel': [
    SAME,
    (context) => {
      const panner = context.createStereoPanner()
      panner.pan.value = -0.3
      through(context, [noise(1)], panner)
    },
  ],
  'a pan of two channels from side to side': [
    SAME,
    (context) => {
      const panner = context.createStereoPanner()
      panner.pan.setValueAtTime(-1, 0)
      panner.pan.linearRampToValueAtTime(1, 0.9)
      through(context, [noise(1), noise(2)], panner)
    },
  ],
  'channels split, swapped and looked at': [
    SAME,
    (context) => {
      const splitter = context.createChannelSplitter(2)
      const merger = context.createChannelMerger(2)
      splitter.connect(merger, 0, 1)
      splitter.connect(merger, 1, 0)
      const analyser = context.createAnalyser()
      merger.connect(analyser).connect(context.destination)
      const source = sourceOf(context, [noise(1), noise(2)])
      source.connect(splitter)
      source.start()
    },
  ],
  'six channels, four and one to two': [
    SAME,
    (context) => {
      for (const [index, count] of [6, 4, 1].entries()) {
        const channels = Array.from({ length: count }, (_, c) => noise(c + 1, RATE / 2, 0.2))
        const source = sourceOf(context, channels)
        source.connect(context.destination)
        source.start(index / 4)
      }
    },
  ],
  'two channels to one': [
    SAME,
    (context) => {
      const mono = context.createGain()
      mono.channelCount = 1
      mono.channelCountMode = 'explicit'
      through(context, [noise(1), noise(2)], mono)
    },
  ],
  'a delay of whole samples': [
    SAME,
    (context) => {
      const delay = context.createDelay(1)
      delay.delayTime.value = 1237 / RATE
      through(context, [noise(1), noise(2)], delay)
    },
  ],
  'a delay between two samples': [
    SAME,
    (context) => {
      const delay = context.createDelay(1)
      delay.delayTime.value = 100.25 / RATE
      through(context, [noise(1)], delay)
    },
  ],
  'a delay that is moved': [
    CLOSE,
    (context) => {
      const delay = context.createDelay(0.1)
      delay.delayTime.setValueAtTime(0.01, 0)
      delay.delayTime.linearRampToValueAtTime(0.05, 0.9)
      through(context, [sine(330)], delay)
    },
  ],
  'a delay that repeats': [
    SAME,
    (context) => {
      const delay = context.createDelay(1)
      delay.delayTime.value = 0.05
      const back = context.createGain()
      back.gain.value = 0.6
      delay.connect(back).connect(delay)
      through(context, [noise(1, 4800), noise(2, 4800)], delay)
    },
  ],
  'a sound from within, between two samples': [
    SAME,
    (context) => {
      const source = sourceOf(context, [noise(1, 20000), noise(2, 20000)])
      source.connect(context.destination)
      source.start(0.1 + 0.7 / RATE, 0.1 + 0.3 / RATE, 0.1234)
    },
  ],
  'a sound that goes round, and is stopped': [
    SAME,
    (context) => {
      const source = sourceOf(context, [noise(1, 9000)])
      source.loop = true
      source.loopStart = 2000 / RATE
      source.loopEnd = 7000 / RATE
      source.connect(context.destination)
      source.start(0.01)
      source.stop(0.9)
    },
  ],
  'a sound that goes round faster, for a while': [
    CLOSE,
    (context) => {
      const source = sourceOf(context, [sine(480, 0.5, 9000)])
      source.loop = true
      source.loopStart = 1000 / RATE
      source.loopEnd = 7000 / RATE
      source.playbackRate.value = 1.25
      source.connect(context.destination)
      source.start(0.01, 0.02, 0.4567)
    },
  ],
  'a sound at another rate, higher': [
    CLOSE,
    (context) => {
      const source = sourceOf(context, [sine(330, 0.5, 30000)], 44100)
      source.detune.value = 700
      source.connect(context.destination)
      source.start(0.05)
    },
  ],
  'a sound that speeds up': [
    CLOSE,
    (context) => {
      const source = sourceOf(context, [sine(330, 0.5, 40000)])
      source.playbackRate.setValueAtTime(0.5, 0)
      source.playbackRate.linearRampToValueAtTime(1.6, 0.8)
      source.connect(context.destination)
      source.start()
    },
  ],
  // Each is fed to the end. Once the source has ended Chromium drops what a
  // filter of two channels still has to say, and cuts a long ring of one
  // channel short; the headless filter rings until nothing is left.
  ...Object.fromEntries(
    FILTERS.map((type): [string, Graph] => [
      `a ${type} filter`,
      [
        CLOSE,
        (context) => {
          const filter = context.createBiquadFilter()
          filter.type = type
          filter.frequency.value = 900
          filter.Q.value = 3
          filter.gain.value = -7
          through(context, [noise(1), noise(2)], filter)
        },
      ],
    ]),
  ),
  'a filter of one channel that rings on': [
    CLOSE,
    (context) => {
      const filter = context.createBiquadFilter()
      filter.type = 'bandpass'
      filter.frequency.value = 900
      filter.Q.value = 3
      through(context, [noise(1, RATE / 2)], filter)
    },
  ],
  'a low cut at the bottom of hearing': [
    ROUNDED,
    (context) => {
      const filter = context.createBiquadFilter()
      filter.type = 'highpass'
      filter.frequency.value = 20
      filter.Q.value = -3
      through(context, [sine(330), sine(440)], filter)
    },
  ],
  'a filter whose every control moves': [
    CLOSE,
    (context) => {
      const filter = context.createBiquadFilter()
      filter.type = 'peaking'
      filter.frequency.setValueAtTime(100, 0)
      filter.frequency.exponentialRampToValueAtTime(12000, 0.8)
      filter.detune.setValueAtTime(-1200, 0)
      filter.detune.linearRampToValueAtTime(1200, 0.9)
      filter.Q.setValueAtTime(0.5, 0)
      filter.Q.linearRampToValueAtTime(6, 0.9)
      filter.gain.setValueAtTime(-12, 0)
      filter.gain.linearRampToValueAtTime(12, 0.9)
      through(context, [noise(1)], filter)
    },
  ],
  'a room of one channel': [
    CLOSE,
    (context) =>
      through(context, [noise(1, 9000), noise(2, 9000)], convolverOf(context, [dying(3, 30000)])),
  ],
  'a room of two channels': [
    CLOSE,
    (context) =>
      through(context, [noise(1, 9000)], convolverOf(context, [dying(3, 30000), dying(4, 30000)])),
  ],
  'a room of four channels': [
    CLOSE,
    (context) => {
      const room = convolverOf(
        context,
        [3, 4, 5, 6].map((seed) => dying(seed, 30000)),
      )
      through(context, [noise(1, 9000), noise(2, 9000)], room)
    },
  ],
  'a short room at its own level': [
    CLOSE,
    (context) =>
      through(
        context,
        [noise(1, 9000)],
        convolverOf(context, [dying(3, 400), dying(4, 400)], false),
      ),
  ],
  'a curve': [SAME, (context) => through(context, [sine(1000, 0.9)], shaperOf(context, 'none'))],
  'a curve at twice the rate': [
    NEAR,
    (context) => through(context, [noise(1, RATE, 0.5)], shaperOf(context, '2x')),
  ],
  'a curve at four times the rate': [
    NEAR,
    (context) => through(context, [sine(1000, 0.9)], shaperOf(context, '4x')),
  ],
  'a tone that rises': [
    NEAR,
    (context) => {
      const tone = context.createOscillator()
      tone.frequency.setValueAtTime(100, 0)
      tone.frequency.exponentialRampToValueAtTime(4000, 0.9)
      tone.detune.value = 350
      tone.connect(context.destination)
      tone.start()
    },
  ],
  'a compressor on knocks': [
    NEAR,
    (context) => {
      const compressor = context.createDynamicsCompressor()
      compressor.threshold.value = -24
      compressor.knee.value = 6
      compressor.ratio.value = 4
      compressor.attack.value = 0.005
      compressor.release.value = 0.12
      through(context, [knocks()], compressor)
    },
  ],
  'a compressor as it comes': [
    NEAR,
    (context) => {
      const level = context.createGain()
      for (const [value, at] of [
        [0.05, 0],
        [0.9, 0.3],
        [0.1, 0.6],
      ]) {
        level.gain.setValueAtTime(value, at)
      }
      through(context, [noise(1), noise(2)], level, context.createDynamicsCompressor())
    },
  ],
  'a worklet with controls that move': [
    SAME,
    async (context) => {
      await context.audioWorklet.addModule(`data:text/javascript,${encodeURIComponent(TREMOLO)}`)
      const tremolo = createWorkletNode(context, 'tremolo', {
        processorOptions: { hz: 7 },
        outputChannelCount: [2],
      })
      const level = tremolo.parameters.get('level')
      level?.setValueAtTime(0.2, 0)
      level?.linearRampToValueAtTime(1.5, 0.7)
      const slow = tremolo.parameters.get('slow')
      slow?.setValueAtTime(1, 0)
      slow?.linearRampToValueAtTime(0.2, 0.9)
      through(context, [noise(1), noise(2)], tremolo)
    },
  ],
}

const size = { numberOfChannels: 2, length: RATE, sampleRate: RATE }

async function rendered(
  context: OfflineAudioContext,
  build: (context: BaseAudioContext) => void | Promise<void>,
): Promise<Samples[]> {
  await build(context)
  const audio = await context.startRendering()
  return [0, 1].map((channel) => audio.getChannelData(channel))
}

/** `ours` against the browser's `wanted`. */
function against(wanted: readonly Samples[], ours: readonly Samples[], least: number) {
  const measures = wanted.map((channel, c) => {
    let energy = 0
    let off = 0
    channel.forEach((x, i) => {
      energy += x * x
      off += (x - ours[c][i]) ** 2
    })
    return {
      under: 10 * Math.log10(energy / off),
      level: 10 * Math.log10(energy / channel.length),
    }
  })
  return {
    least,
    under: Math.min(...measures.map(({ under }) => under)),
    level: Math.min(...measures.map(({ level }) => level)),
  }
}

/** Each graph on both contexts. */
async function measureGraphs(): Promise<Record<string, HeadlessMeasure>> {
  const measures: Record<string, HeadlessMeasure> = {}
  for (const [what, [least, build]] of Object.entries(GRAPHS)) {
    const wanted = await rendered(new OfflineAudioContext(size), build)
    const headless = asAudioContext(new HeadlessContext(size)) as OfflineAudioContext
    measures[what] = against(wanted, await rendered(headless, build), least)
  }
  return measures
}

const SOUNDS: Record<string, PlanarAudio> = {
  hiss: { channels: [noise(1, 2 * RATE, 0.3)], sampleRate: RATE },
  tone: { channels: [sine(330, 0.4, 2 * RATE), sine(440, 0.4, 2 * RATE)], sampleRate: RATE },
  knocks: { channels: [knocks()], sampleRate: RATE },
}

function trackOf(
  id: string,
  strip: Partial<ScoreAudioTrack['strip']>,
  clip: Partial<ScoreAudioTrack['clips'][number]>,
): ScoreAudioTrack {
  return {
    kind: 'audio',
    id,
    name: id,
    destination: masterDestination(),
    strip: defaultStrip(strip),
    clips: [
      {
        id: `${id}-clip`,
        sourceId: id,
        startSec: 0,
        offsetSec: 0,
        durationSec: 2,
        fadeInSec: 0,
        fadeOutSec: 0,
        fadeCurve: 'linear',
        gainDb: 0,
        ...clip,
      },
    ],
  }
}

/**
 * Clips with fades, a pan, a filter and a room of their own, every native
 * device, sends to a plate and to a convolver, lanes on a strip and on a
 * native device, and a limiter at the end. No lane is on a WebAssembly
 * device: a browser leaves its control where the last message put it.
 */
function everything(): Score {
  const score = createScore({ id: 'everything', name: 'Everything' })
  const device = (deviceId: string, params: Record<string, number> = {}) => ({
    id: `one-${deviceId}`,
    deviceId,
    params,
    bypass: false,
  })
  score.sources = Object.keys(SOUNDS).map((id) => ({ id }))
  score.returns = ['plate-reverb', 'convolver-reverb'].map((deviceId) => ({
    id: deviceId,
    name: deviceId,
    destination: masterDestination(),
    strip: defaultStrip(),
    device: device(deviceId),
  }))
  score.tracks = [
    trackOf(
      'hiss',
      {
        inserts: [device('filter', { frequency: 300 }), device('delay', { timeSec: 0.21 })],
        sends: [{ target: 'plate-reverb', level: 0.3 }],
      },
      { durationSec: 1.5, fadeInSec: 0.3, fadeOutSec: 0.4, fadeCurve: 'equalPower', gainDb: -6 },
    ),
    trackOf(
      'tone',
      {
        inserts: [
          device('parametric-eq', { lowCut: 150, band2Gain: 5 }),
          device('utility'),
          device('auto-filter'),
        ],
        sends: [{ target: 'convolver-reverb', level: 0.5 }],
      },
      {
        startSec: 0.3,
        durationSec: 1.2,
        fadeOutSec: 0.2,
        pan: -0.5,
        lowpassHz: 2000,
        spaceDb: -6,
      },
    ),
    trackOf('knocks', { inserts: [device('compressor'), device('eq3')] }, { startSec: 1 / 3 }),
  ]
  score.lanes = [
    {
      id: 'opens',
      target: { kind: 'device', device: 'one-filter', param: 'frequency' },
      breakpoints: [
        { timeSec: 0, value: 300 },
        { timeSec: 1, value: 9000, curve: 'exponential' },
      ],
    },
    {
      id: 'falls',
      target: { kind: 'strip', owner: 'tone', param: 'level' },
      breakpoints: [
        { timeSec: 0.5, value: 1 },
        { timeSec: 1.5, value: 0.2 },
      ],
    },
    {
      id: 'crosses',
      target: { kind: 'strip', owner: 'knocks', param: 'pan' },
      breakpoints: [
        { timeSec: 0, value: -0.8 },
        { timeSec: 1.4, value: 0.8 },
      ],
    },
  ]
  score.master = { level: 0.8, inserts: [device('ambient-limiter')] }
  return score
}

/** The same score through the browser's own context and through the headless one. */
async function measureScore(): Promise<HeadlessMeasure> {
  const render = { durationSec: 2.5, sampleRate: RATE }
  const { audio, engine } = await renderScore(everything(), {
    ...render,
    // As `bounceScore` has it: what comes back from a return is in time with the rest.
    alignLatency: { sends: true },
    renderer: {
      devices: seededDevices(1),
      resolveSource: ({ id }) => {
        const { channels, sampleRate } = SOUNDS[id]
        const buffer = new AudioBuffer({
          numberOfChannels: channels.length,
          length: channels[0].length,
          sampleRate,
        })
        channels.forEach((channel, index) => buffer.copyToChannel(channel as Samples, index))
        return buffer
      },
    },
  })
  engine.dispose()
  const ours = await bounceScore(everything(), {
    ...render,
    sources: ({ id }) => SOUNDS[id],
    seed: 1,
  })
  return against(audio.channels as Samples[], ours.channels as Samples[], CLOSE)
}

export async function measureHeadless(): Promise<{
  graphs: Record<string, HeadlessMeasure>
  score: HeadlessMeasure
}> {
  return { graphs: await measureGraphs(), score: await measureScore() }
}
