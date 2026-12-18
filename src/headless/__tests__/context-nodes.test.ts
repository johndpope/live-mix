import { describe, expect, it } from 'vitest'
import {
  compressorLookaheadSamples,
  compressorNodeCurve,
} from '../../core/devices/native/Compressor'
import { type HeadlessNode } from '../context/node'
import { RATE, apart, contextOf, noise, ones, playing, rendered } from './context-support'

const sine = (hz: number, length: number, level = 0.5): Float32Array =>
  Float32Array.from({ length }, (_, i) => level * Math.sin((2 * Math.PI * hz * i) / RATE))

const loudest = (samples: Float32Array): number =>
  samples.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0)

describe('gain', () => {
  it('halves a buffer at 0.5', async () => {
    const context = contextOf(1000)
    const sound = noise(1, 1000)
    const source = playing(context, [sound])
    const gain = context.createGain()
    gain.gain.value = 0.5
    source.connect(gain).connect(context.destination)
    source.start()
    const [left, right] = await rendered(context)
    const half = sound.map((sample) => sample / 2)
    expect(apart(left, half)).toBe(0)
    expect(apart(right, half)).toBe(0)
  })

  it('follows a ramp frame by frame', async () => {
    const context = contextOf(6000)
    const source = playing(context, [ones(6000)])
    const gain = context.createGain()
    gain.gain.setValueAtTime(0, 0)
    gain.gain.linearRampToValueAtTime(1, 0.1)
    source.connect(gain).connect(context.destination)
    source.start()
    const [left] = await rendered(context)
    const ramp = Float32Array.from({ length: 6000 }, (_, i) => Math.min(1, i / 4800))
    expect(apart(left, ramp)).toBeLessThan(1e-6)
  })

  it('is moved by what is connected to it, added to its own value', async () => {
    const context = contextOf(1000)
    const source = playing(context, [ones(1000)])
    const mover = playing(context, [sine(100, 1000), sine(100, 1000, 0.1)])
    const gain = context.createGain()
    gain.gain.value = 0.25
    mover.connect(gain.gain)
    source.connect(gain).connect(context.destination)
    source.start()
    mover.start()
    const [left] = await rendered(context)
    // Two channels move a parameter by the mean of both.
    const wanted = sine(100, 1000, 0.3).map((sample) => sample + 0.25)
    expect(apart(left, wanted)).toBeLessThan(1e-6)
  })
})

describe('a buffer source', () => {
  it('begins between two frames where its time says', async () => {
    const context = contextOf(400)
    const ramp = Float32Array.from({ length: 100 }, (_, i) => (i + 1) / 100)
    const source = playing(context, [ramp])
    source.connect(context.destination)
    source.start(200.25 / RATE)
    const [left] = await rendered(context)
    expect(left[200]).toBe(0)
    // Frame 201 lies three quarters of a frame into the sound.
    expect(left[201]).toBeCloseTo((1 + 0.75) / 100, 6)
    expect(left[250]).toBeCloseTo((50 + 0.75) / 100, 6)
  })

  it('goes round between its loop points, as far into the last sample as they say', async () => {
    const context = contextOf(2000)
    const sound = noise(2, 900)
    const source = playing(context, [sound])
    source.loop = true
    source.loopStart = 200 / RATE
    source.loopEnd = 700 / RATE
    source.connect(context.destination)
    source.start(100 / RATE)
    const [left] = await rendered(context)
    const wanted = Float32Array.from({ length: 2000 }, (_, i) => {
      const at = i - 100
      return at < 0 ? 0 : sound[at < 700 ? at : 200 + ((at - 200) % 500)]
    })
    expect(apart(left, wanted)).toBe(0)
  })

  it('plays at 1.5 times its rate, on a line between its samples', async () => {
    const context = contextOf(1000)
    const sound = sine(400, 900)
    const source = playing(context, [sound])
    source.playbackRate.value = 1.5
    source.connect(context.destination)
    source.start()
    const [left] = await rendered(context)
    const wanted = Float32Array.from({ length: 1000 }, (_, i) => {
      const at = i * 1.5
      if (at >= 900) return 0
      const index = Math.floor(at)
      const next = sound[index + 1] ?? 2 * sound[index] - sound[index - 1]
      return sound[index] + (next - sound[index]) * (at - index)
    })
    expect(apart(left, wanted)).toBeLessThan(1e-6)
  })

  it('counts an offset and a duration in the buffer, whatever the rate, round a loop too', async () => {
    const lastHeard = async (loop: boolean, duration: number): Promise<number> => {
      const context = contextOf(2000)
      const source = playing(context, [ones(900)])
      source.loop = loop
      source.playbackRate.value = 1.25
      source.connect(context.destination)
      source.start(0, 100 / RATE, duration / RATE)
      const [left] = await rendered(context)
      return left.lastIndexOf(1)
    }
    expect(await lastHeard(false, 400)).toBe(319)
    expect(await lastHeard(true, 2000)).toBe(1599)
  })

  it('spends part of its duration before its first frame when it starts between two', async () => {
    const context = contextOf(1000)
    const source = playing(context, [ones(900)])
    source.connect(context.destination)
    // Frames 201 to 600 lie in the 400.2 from 200.7; frame 601 is past them.
    source.start(200.7 / RATE, 0, 400.2 / RATE)
    const [left] = await rendered(context)
    expect(left.indexOf(1)).toBe(201)
    expect(left.lastIndexOf(1)).toBe(600)
  })

  it('goes from the last sample of its loop to the first, on the line between them', async () => {
    const context = contextOf(1000)
    const sound = noise(3, 900)
    const source = playing(context, [sound])
    source.loop = true
    source.loopStart = 200 / RATE
    source.loopEnd = 700 / RATE
    source.connect(context.destination)
    source.start(0.5 / RATE, 200 / RATE)
    const [left] = await rendered(context)
    // The sample after the loop's last is never heard, though the buffer has one.
    expect(left[500]).toBeCloseTo((sound[699] + sound[200]) / 2, 6)
    expect(left[501]).toBeCloseTo((sound[200] + sound[201]) / 2, 6)
  })

  it('never plays the sample behind its loop, though the end lands a hair past its frame', async () => {
    const end = 510
    expect((end / RATE) * RATE).toBeGreaterThan(end)
    const context = contextOf(6000)
    const source = playing(context, [new Float32Array(900).fill(0.05, 0, end).fill(0.8, end)])
    source.loop = true
    source.loopStart = 200 / RATE
    source.loopEnd = end / RATE
    source.connect(context.destination)
    source.start()
    const [left] = await rendered(context)
    expect(apart(left, new Float32Array(6000).fill(0.05))).toBe(0)
  })

  it('says once that it has ended', async () => {
    const context = contextOf(2000)
    const heard: number[] = []
    for (const stopped of [false, true]) {
      const source = playing(context, [ones(500)])
      source.loop = stopped
      source.connect(context.destination)
      source.onended = () => heard.push(context.currentFrame)
      source.start()
      if (stopped) source.stop(1000 / RATE)
    }
    await rendered(context)
    expect(heard).toEqual([512, 1024])
  })

  it('keeps quiet about one that is still playing at the end', async () => {
    const context = contextOf(500)
    const source = playing(context, [ones(5000)])
    let ended = false
    source.onended = () => (ended = true)
    source.connect(context.destination)
    source.start()
    await rendered(context)
    expect(ended).toBe(false)
  })

  it('refuses a second start, and a stop before the first', () => {
    const source = playing(contextOf(100), [ones(10)])
    expect(() => source.stop()).toThrow('was not started')
    source.start()
    expect(() => source.start()).toThrow('was started before')
  })
})

describe('an oscillator', () => {
  it('is a sine from its start to its stop', async () => {
    const context = contextOf(1000)
    const oscillator = context.createOscillator()
    oscillator.frequency.value = 480
    oscillator.connect(context.destination)
    oscillator.start(200 / RATE)
    oscillator.stop(700 / RATE)
    const [left] = await rendered(context)
    const wanted = Float32Array.from({ length: 1000 }, (_, i) =>
      i < 200 || i >= 700 ? 0 : Math.sin((2 * Math.PI * 480 * (i - 200)) / RATE),
    )
    expect(apart(left, wanted)).toBeLessThan(1e-6)
  })

  it('refuses a shape that is not built', () => {
    const oscillator = contextOf(100).createOscillator()
    expect(() => (oscillator.type = 'square')).toThrow('"square" is not built')
  })
})

describe('channels', () => {
  it('plays one channel on both sides', async () => {
    const context = contextOf(500)
    const sound = noise(3, 500)
    const source = playing(context, [sound])
    source.connect(context.createGain()).connect(context.destination)
    source.start()
    const [left, right] = await rendered(context)
    expect(apart(left, sound)).toBe(0)
    expect(apart(right, sound)).toBe(0)
  })

  it('brings two channels to one as the mean of both', async () => {
    const context = contextOf(500, { numberOfChannels: 1 })
    const [a, b] = [noise(4, 500), noise(5, 500)]
    const source = playing(context, [a, b])
    const narrow = context.createGain()
    narrow.channelCount = 1
    narrow.channelCountMode = 'explicit'
    source.connect(narrow).connect(context.destination)
    source.start()
    const [only] = await rendered(context)
    expect(
      apart(
        only,
        a.map((sample, i) => (sample + b[i]) / 2),
      ),
    ).toBeLessThan(1e-7)
  })

  it('adds one channel and two, the one to both sides', async () => {
    const context = contextOf(500)
    const [a, b, c] = [noise(4, 500), noise(5, 500), noise(6, 500)]
    const both = context.createGain()
    for (const channels of [[a], [b, c]]) {
      const source = playing(context, channels)
      source.connect(both)
      source.start()
    }
    both.connect(context.destination)
    const [left, right] = await rendered(context)
    expect(
      apart(
        left,
        a.map((sample, i) => sample + b[i]),
      ),
    ).toBeLessThan(1e-6)
    expect(
      apart(
        right,
        a.map((sample, i) => sample + c[i]),
      ),
    ).toBeLessThan(1e-6)
  })

  it('are counted by a whole number from 1 to 32, and by no other', () => {
    const context = contextOf(100)
    for (const node of [context.createGain(), context.destination]) {
      for (const count of [0, -1, 0.5, 33, Number.NaN, Infinity]) {
        expect(() => (node.channelCount = count)).toThrow('from 1 to 32 channels')
        expect(node.channelCount).toBe(2)
      }
      node.channelCount = 32
      expect(node.channelCount).toBe(32)
    }
  })

  it('are mixed to those of the render, whatever its end was told to count', async () => {
    const [a, b] = [noise(4, 500), noise(5, 500)]
    const mean = a.map((sample, i) => (sample + b[i]) / 2)
    const heard = async (channels: number, told: (end: HeadlessNode) => void) => {
      const context = contextOf(500, { numberOfChannels: channels })
      told(context.destination)
      const source = playing(context, channels === 1 ? [a, b] : [a])
      source.connect(context.destination)
      source.start()
      return rendered(context)
    }
    const [only] = await heard(1, (end) => (end.channelCount = 2))
    expect(apart(only, mean)).toBeLessThan(1e-7)
    const [left, right] = await heard(2, (end) => (end.channelCountMode = 'max'))
    expect(apart(left, a)).toBe(0)
    expect(apart(right, a)).toBe(0)
  })

  it('are taken apart and put together the other way round', async () => {
    const context = contextOf(500)
    const [a, b] = [noise(4, 500), noise(5, 500)]
    const source = playing(context, [a, b])
    const splitter = context.createChannelSplitter(2)
    const merger = context.createChannelMerger(2)
    source.connect(splitter)
    splitter.connect(merger, 0, 1)
    splitter.connect(merger, 1, 0)
    merger.connect(context.destination)
    source.start()
    const [left, right] = await rendered(context)
    expect(apart(left, b)).toBe(0)
    expect(apart(right, a)).toBe(0)
  })
})

describe('a stereo panner', () => {
  it('places one channel at equal power', async () => {
    for (const pan of [-1, -0.4, 0, 1]) {
      const context = contextOf(200)
      const source = playing(context, [ones(200)])
      const panner = context.createStereoPanner()
      panner.pan.value = pan
      source.connect(panner).connect(context.destination)
      source.start()
      const [left, right] = await rendered(context)
      const turn = ((Math.fround(pan) + 1) / 4) * Math.PI
      expect(left[100]).toBeCloseTo(Math.cos(turn), 6)
      expect(right[100]).toBeCloseTo(Math.sin(turn), 6)
    }
  })

  it('leaves two channels as they are in the middle and folds one over at the side', async () => {
    const [a, b] = [noise(7, 200), noise(8, 200)]
    const placed = async (pan: number): Promise<Float32Array[]> => {
      const context = contextOf(200)
      const source = playing(context, [a, b])
      const panner = context.createStereoPanner()
      panner.pan.value = pan
      source.connect(panner).connect(context.destination)
      source.start()
      return rendered(context)
    }
    const middle = await placed(0)
    expect(apart(middle[0], a)).toBeLessThan(1e-6)
    expect(apart(middle[1], b)).toBeLessThan(1e-6)
    const side = await placed(1)
    expect(loudest(side[0])).toBeLessThan(1e-6)
    expect(
      apart(
        side[1],
        a.map((sample, i) => sample + b[i]),
      ),
    ).toBeLessThan(1e-6)
  })
})

describe('a delay', () => {
  it('holds a sound back by as many frames as it was told', async () => {
    for (const frames of [0, 1, 127, 128, 480, 1237]) {
      const context = contextOf(3000)
      const sound = noise(9, 1000)
      const source = playing(context, [sound])
      const delay = context.createDelay(1)
      delay.delayTime.value = frames / RATE
      source.connect(delay).connect(context.destination)
      source.start()
      const [left] = await rendered(context)
      const wanted = new Float32Array(3000)
      wanted.set(sound, frames)
      expect(apart(left, wanted), `${frames} frames`).toBe(0)
    }
  })

  it('has nothing left of an earlier sound after a rest, however long its line is', async () => {
    // Neither line is a whole number of blocks. The second is what the engine lines its ways up with.
    for (const [sampleRate, seconds, late, again] of [
      [48000, 0.25, 11520, 13312],
      [44100, 1, 480, 45440],
    ]) {
      const context = contextOf(again + late + 2000, { sampleRate })
      // Cut off near the end of a block: the last of it is what a rest that comes too soon leaves behind.
      const sound = noise(9, 1020)
      const delay = context.createDelay(seconds)
      delay.delayTime.value = late / sampleRate
      delay.connect(context.destination)
      for (const at of [0, again]) {
        const source = playing(context, [sound])
        source.connect(delay)
        source.start(at / sampleRate)
      }
      const [left] = await rendered(context)
      const wanted = new Float32Array(left.length)
      for (const at of [0, again]) wanted.set(sound, at + late)
      expect(apart(left, wanted), `${seconds} s at ${sampleRate} Hz`).toBe(0)
    }
  })

  it('reads between two frames on the line from one to the other', async () => {
    const context = contextOf(500)
    const ramp = Float32Array.from({ length: 500 }, (_, i) => i / 500)
    const source = playing(context, [ramp])
    const delay = context.createDelay(1)
    delay.delayTime.value = 100.25 / RATE
    source.connect(delay).connect(context.destination)
    source.start()
    const [left] = await rendered(context)
    expect(left[300]).toBeCloseTo((300 - 100.25) / 500, 5)
  })

  it('repeats in a loop, each time round a block later than it says', async () => {
    const context = contextOf(4000)
    const click = new Float32Array(1).fill(1)
    const source = playing(context, [click])
    const delay = context.createDelay(1)
    delay.delayTime.value = 480 / RATE
    const back = context.createGain()
    back.gain.value = 0.5
    source.connect(delay)
    delay.connect(back).connect(delay)
    delay.connect(context.destination)
    source.start()
    const [left] = await rendered(context)
    const heard = [...left.entries()].filter(([, sample]) => sample !== 0)
    expect(heard.slice(0, 4)).toEqual([
      [480, 1],
      [1088, 0.5],
      [1696, 0.25],
      [2304, 0.125],
    ])
  })
})

describe('a loop with no delay in it', () => {
  it('is silent, with every node in it, and the rest of the graph plays on', async () => {
    const context = contextOf(1000)
    const sound = noise(10, 1000)
    const source = playing(context, [sound])
    const [first, second, after] = [
      context.createGain(),
      context.createGain(),
      context.createGain(),
    ]
    source.connect(first)
    first.connect(second).connect(first)
    second.connect(after).connect(context.destination)
    source.connect(context.destination)
    source.start()
    const [left] = await rendered(context)
    expect(apart(left, sound)).toBe(0)
  })

  it('is heard again once it is opened', async () => {
    const context = contextOf(2000)
    const sound = noise(10, 2000)
    const source = playing(context, [sound])
    const [first, second] = [context.createGain(), context.createGain()]
    source.connect(first)
    first.connect(second).connect(first)
    second.connect(context.destination)
    source.start()
    void context.suspend(1024 / RATE).then(() => {
      second.disconnect(first)
      return context.resume()
    })
    const [left] = await rendered(context)
    expect(loudest(left.subarray(0, 1024))).toBe(0)
    expect(apart(left.subarray(1024), sound.subarray(1024))).toBe(0)
  })
})

describe('a filter', () => {
  it('keeps a low tone and takes a high one out', async () => {
    const level = async (hz: number): Promise<number> => {
      const context = contextOf(RATE)
      const source = playing(context, [sine(hz, RATE, 1)])
      const filter = context.createBiquadFilter()
      filter.frequency.value = 1000
      filter.Q.value = Math.fround(20 * Math.log10(Math.SQRT1_2))
      source.connect(filter).connect(context.destination)
      source.start()
      const [left] = await rendered(context)
      return 20 * Math.log10(loudest(left.subarray(RATE / 2)))
    }
    // Two poles at the widest flat setting: level below, 3 dB down at its frequency, 12 dB an octave above.
    expect(await level(100)).toBeCloseTo(0, 2)
    expect(await level(1000)).toBeCloseTo(-3.01, 1)
    expect(await level(8000)).toBeLessThan(-36)
  })

  it('rings on after its sound has ended, and then is quiet for good', async () => {
    const context = contextOf(RATE)
    const source = playing(context, [ones(10)])
    const filter = context.createBiquadFilter()
    filter.frequency.value = 200
    filter.Q.value = 20
    source.connect(filter).connect(context.destination)
    source.start()
    const [left] = await rendered(context)
    expect(loudest(left.subarray(400, 1000))).toBeGreaterThan(0)
    expect(loudest(left.subarray(RATE - 1000))).toBeLessThan(1e-12)
  })
})

describe('a convolver', () => {
  const through = async (
    sound: readonly Float32Array[],
    impulse: readonly Float32Array[],
    { length, normalize }: { length: number; normalize: boolean },
  ): Promise<Float32Array[]> => {
    const context = contextOf(length)
    const source = playing(context, sound)
    const convolver = context.createConvolver()
    convolver.normalize = normalize
    const buffer = context.createBuffer(impulse.length, impulse[0].length, RATE)
    impulse.forEach((samples, c) => buffer.copyToChannel(samples, c))
    convolver.buffer = buffer
    source.connect(convolver).connect(context.destination)
    source.start()
    return rendered(context)
  }

  it('gives its input back through an impulse of one sample, at the normalising scale', async () => {
    const sound = noise(11, 1000)
    const [left] = await through([sound], [ones(1)], { length: 1000, normalize: true })
    const scale = Math.pow(10, -58 / 20) * (44100 / RATE)
    expect(
      apart(
        left,
        sound.map((sample) => sample * scale),
      ),
    ).toBeLessThan(1e-9)
  })

  it('is the same as a convolution worked out by hand, however long the impulse', async () => {
    const sound = [noise(12, 300), noise(13, 300)]
    const impulse = [14, 15, 16, 17].map((seed) => noise(seed, 20000))
    const add = (into: Float64Array, from: Float32Array, by: Float32Array): void => {
      from.forEach((sample, i) => {
        for (let k = 0; k < by.length; k += 1) into[i + k] += sample * by[k]
      })
    }
    const two = await through(sound, impulse.slice(0, 2), { length: 20400, normalize: false })
    const four = await through(sound, impulse, { length: 20400, normalize: false })
    for (const c of [0, 1]) {
      const wanted = new Float64Array(20400)
      add(wanted, sound[c], impulse[c])
      expect(apart(two[c], wanted), `channel ${c}`).toBeLessThan(2e-5)
      // Of four, the first two are what the left gives to each side, the last two what the right gives.
      wanted.fill(0)
      add(wanted, sound[0], impulse[c])
      add(wanted, sound[1], impulse[2 + c])
      expect(apart(four[c], wanted), `channel ${c} of four`).toBeLessThan(4e-5)
    }
  })

  it('refuses an impulse at another rate', () => {
    const context = contextOf(100)
    const convolver = context.createConvolver()
    expect(() => (convolver.buffer = context.createBuffer(1, 10, 44100))).toThrow('44100 Hz')
  })
})

describe('a waveshaper', () => {
  it('looks each sample up on its curve, and holds its ends', async () => {
    const context = contextOf(128)
    const source = playing(context, [Float32Array.from([-2, -1, -0.5, 0, 0.25, 1, 3])])
    const shaper = context.createWaveShaper()
    shaper.curve = Float32Array.from([-0.8, 0, 0.4])
    source.connect(shaper).connect(context.destination)
    source.start()
    const [left] = await rendered(context)
    const wanted = [-0.8, -0.8, -0.4, 0, 0.1, 0.4, 0.4]
    expect(apart(left.subarray(0, 7), wanted)).toBeLessThan(1e-7)
  })

  it('at twice the rate folds less back than at the rate itself', async () => {
    // A square of a sine near the top: its harmonics lie above half the rate.
    const folded = async (oversample: OverSampleType): Promise<number> => {
      const context = contextOf(RATE)
      const source = playing(context, [sine(11000, RATE, 0.9)])
      const shaper = context.createWaveShaper()
      shaper.curve = Float32Array.from({ length: 4097 }, (_, i) => Math.tanh(4 * (i / 2048 - 1)))
      shaper.oversample = oversample
      source.connect(shaper).connect(context.destination)
      source.start()
      const [left] = await rendered(context)
      // The third harmonic, 33 kHz, comes back as 15 kHz.
      let re = 0
      let im = 0
      for (let i = RATE / 2; i < RATE; i += 1) {
        re += left[i] * Math.cos((2 * Math.PI * 15000 * i) / RATE)
        im += left[i] * Math.sin((2 * Math.PI * 15000 * i) / RATE)
      }
      return Math.hypot(re, im) / (RATE / 4)
    }
    const plain = await folded('none')
    expect(plain).toBeGreaterThan(0.1)
    expect(await folded('2x')).toBeLessThan(plain / 100)
    expect(await folded('4x')).toBeLessThan(plain / 100)
  })
})

describe('a compressor', () => {
  it('turns a steady tone down to where its curve puts it, with the standard’s make-up', async () => {
    const context = contextOf(RATE)
    const compressor = context.createDynamicsCompressor()
    compressor.threshold.value = -30
    compressor.knee.value = 0
    compressor.ratio.value = 4
    compressor.attack.value = 0.003
    compressor.release.value = 0.1
    const source = context.createConstantSource()
    source.offset.value = 0.5
    source.connect(compressor).connect(context.destination)
    source.start()
    const [left] = await rendered(context)
    const curve = compressorNodeCurve(-30, 0, 4)
    const wanted = curve(0.5) * Math.pow(1 / curve(1), 0.6)
    expect(20 * Math.log10(left[RATE - 1] / wanted)).toBeCloseTo(0, 1)
    expect(compressor.reduction).toBeCloseTo(20 * Math.log10(curve(0.5) / 0.5), 1)
  })

  it('leaves what lies under its threshold alone but for the make-up', async () => {
    const context = contextOf(RATE)
    const compressor = context.createDynamicsCompressor()
    compressor.threshold.value = -10
    compressor.knee.value = 0
    compressor.ratio.value = 2
    const quiet = sine(500, RATE, 0.1)
    const source = playing(context, [quiet])
    source.connect(compressor).connect(context.destination)
    source.start()
    const [left] = await rendered(context)
    const makeup = Math.pow(1 / compressorNodeCurve(-10, 0, 2)(1), 0.6)
    const late = compressorLookaheadSamples(RATE)
    // It begins as if something loud had just gone by, and has let go well within a second.
    const wanted = quiet.subarray(RATE / 2 - late, RATE - late).map((sample) => sample * makeup)
    expect(apart(left.subarray(RATE / 2), wanted)).toBeLessThan(1e-5)
  })

  it('lets out all of a sound before it rests, and nothing of it with the next one', async () => {
    const context = contextOf(RATE + 16_000)
    const compressor = context.createDynamicsCompressor()
    // Nothing is turned down, and nothing made up for.
    compressor.threshold.value = 0
    compressor.knee.value = 0
    compressor.connect(context.destination)
    // Cut off near the end of a block, and after it has let go of what it begins with.
    const sound = noise(18, 1020)
    const wanted = new Float32Array(context.length)
    for (const at of [RATE, RATE + 12_800]) {
      const source = playing(context, [sound])
      source.connect(compressor)
      source.start(at / RATE)
      wanted.set(sound, at + compressorLookaheadSamples(RATE))
    }
    const [left] = await rendered(context)
    expect(apart(left, wanted)).toBeLessThan(1e-4)
  })
})

describe('an analyser', () => {
  it('remembers the last of its sound as one channel, though nothing hears it', async () => {
    const context = contextOf(4096)
    const [a, b] = [noise(16, 4096), noise(17, 4096)]
    const source = playing(context, [a, b])
    const analyser = context.createAnalyser()
    analyser.fftSize = 1024
    source.connect(analyser)
    source.start()
    await rendered(context)
    const last = new Float32Array(1024)
    analyser.getFloatTimeDomainData(last)
    const both = a.map((sample, i) => (sample + b[i]) / 2)
    expect(apart(last, both.subarray(4096 - 1024))).toBeLessThan(1e-7)
  })
})
