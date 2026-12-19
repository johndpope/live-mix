import { afterEach, describe, expect, it, vi } from 'vitest'
import { createWorkletNode } from '../../core/worklet-node'
import { type HeadlessContext, asAudioContext } from '../context'
import { HeadlessWorkletNode } from '../context/worklet'
import { RATE, apart, contextOf, noise, ones, playing, rendered } from './context-support'

/** Keeps every message with the frame it came at, answers it, and shows the last number it was sent. */
const PROBE = `
class Probe extends AudioWorkletProcessor {
  constructor(options) {
    super()
    this.level = options?.processorOptions?.level ?? 0
    this.port.onmessage = ({ data }) => {
      if (data.level !== undefined) this.level = data.level
      this.port.postMessage({ heard: data, frame: currentFrame, time: currentTime, rate: sampleRate })
    }
  }
  process(inputs, outputs) {
    if (this.level === 'break') throw new Error('told to')
    for (const channel of outputs[0]) channel.fill(this.level)
    return this.level >= 0
  }
}
registerProcessor('probe', Probe)
`

interface Heard {
  heard: unknown
  frame: number
  time: number
  rate: number
}

/** A probe in `context`, heard at its destination, and all it has answered. */
async function probeIn(context: HeadlessContext, options?: AudioWorkletNodeOptions) {
  await context.audioWorklet.addModule('probe.js')
  const node = new HeadlessWorkletNode(context, 'probe', options)
  const answers: Heard[] = []
  node.port.onmessage = (event) => answers.push(event.data as Heard)
  node.connect(context.destination)
  return { node, answers }
}

const reading = { readText: () => Promise.resolve(PROBE) }

describe('a render', () => {
  it('is the same every time', async () => {
    const make = async (): Promise<Float32Array[]> => {
      const context = contextOf(20000)
      const source = playing(context, [noise(1, 9000), noise(2, 9000)])
      source.playbackRate.value = 0.8
      const filter = context.createBiquadFilter()
      filter.frequency.setValueAtTime(200, 0)
      filter.frequency.exponentialRampToValueAtTime(9000, 0.3)
      const delay = context.createDelay(1)
      delay.delayTime.value = 0.06
      const back = context.createGain()
      back.gain.value = 0.6
      const compressor = context.createDynamicsCompressor()
      source.connect(filter).connect(delay).connect(compressor).connect(context.destination)
      delay.connect(back).connect(delay)
      source.start(0.01)
      return rendered(context)
    }
    const [first, second] = [await make(), await make()]
    expect(apart(first[0], second[0])).toBe(0)
    expect(apart(first[1], second[1])).toBe(0)
  })

  it('is as long as it was asked to be, whatever is left of the last block', async () => {
    const context = contextOf(300)
    const source = playing(context, [ones(1000)])
    source.connect(context.destination)
    source.start()
    const [left] = await rendered(context)
    expect(left).toEqual(ones(300))
  })

  it('works on what reaches the destination and on nothing else', async () => {
    const context = contextOf(1000)
    const source = playing(context, [ones(1000)])
    source.connect(context.createGain())
    let ended = false
    source.onended = () => (ended = true)
    source.start()
    const [left] = await rendered(context)
    expect(left.every((sample) => sample === 0)).toBe(true)
    expect(ended).toBe(false)
  })

  it('refuses a number of channels, of frames or a rate that is none', () => {
    const none = 'a render needs a channel, a frame and a rate'
    for (const numberOfChannels of [0, -1, 1.5, Number.NaN, Infinity]) {
      expect(() => contextOf(100, { numberOfChannels })).toThrow(none)
    }
    for (const length of [0, 100.5, Number.NaN]) expect(() => contextOf(length)).toThrow(none)
    for (const sampleRate of [0, Number.NaN]) {
      expect(() => contextOf(100, { sampleRate })).toThrow(none)
    }
    expect(() => contextOf(100).createBuffer(1.5, 100, RATE)).toThrow('a buffer needs a channel')
  })

  it('happens once', async () => {
    const context = contextOf(100)
    await context.startRendering()
    await expect(context.startRendering()).rejects.toThrow('rendered once')
  })

  it('refuses what only plays in real time', () => {
    const context = contextOf(100)
    expect(() => context.createMediaElementSource()).toThrow('play a buffer instead')
    expect(() => context.createMediaStreamSource()).toThrow('play a buffer instead')
  })

  it('gives the thread back as it goes and says how far it is', async () => {
    const told: number[] = []
    const context = contextOf(RATE * 2, { sliceMs: 0.01, onProgress: (done) => told.push(done) })
    const source = playing(context, [noise(3, RATE)])
    source.loop = true
    source.connect(context.createBiquadFilter()).connect(context.destination)
    source.start()
    let turns = 0
    const turn = setInterval(() => (turns += 1), 0)
    await context.startRendering()
    clearInterval(turn)
    expect(turns).toBeGreaterThan(2)
    expect(told.length).toBeGreaterThan(2)
    expect(told).toEqual([...told].sort((a, b) => a - b))
    expect(told.at(-1)).toBe(1)
  })
})

describe('a render that is heard from later on', () => {
  /** What moves in it, and what comes to an end before it is heard. */
  const make = async (heardFrom?: number) => {
    const context = contextOf(48_000, { heardFrom })
    const [gain, filter] = [context.createGain(), context.createBiquadFilter()]
    gain.gain.value = 0
    gain.gain.setTargetAtTime(1, 0.05, 0.2)
    gain.gain.setTargetAtTime(0.3, 0.4, 0.3)
    filter.frequency.setValueAtTime(300, 0)
    filter.frequency.linearRampToValueAtTime(8000, 0.9)
    const held = playing(context, [noise(1, 9000), noise(2, 9000)])
    held.loop = true
    held.playbackRate.value = 0.8
    held.start(0.013)
    const wave = context.createOscillator()
    wave.frequency.exponentialRampToValueAtTime(900, 0.8)
    wave.start(0.1)
    for (const source of [held, wave]) source.connect(filter)
    filter.connect(gain).connect(context.destination)
    const ends: number[] = []
    const short = playing(context, [ones(4000)])
    short.onended = () => ends.push(context.currentFrame)
    short.connect(context.destination)
    short.start(0.2)
    return { channels: await rendered(context), ends }
  }

  it('is the same from then on, with everything in its place, and silent before', async () => {
    const [whole, late] = [await make(), await make(0.6)]
    const from = 0.6 * RATE
    // A block is worked out whole, and the filter has a little to forget.
    const settled = from + 0.05 * RATE
    for (const side of [0, 1]) {
      const [was, is] = [whole.channels[side], late.channels[side]]
      expect(apart(is.subarray(settled), was.subarray(settled))).toBeLessThan(1e-6)
      expect(is.subarray(0, from - 128).some((sample) => sample !== 0)).toBe(false)
      expect(was.subarray(settled).some((sample) => Math.abs(sample) > 0.1)).toBe(true)
    }
    expect(late.ends).toEqual(whole.ends)
    expect(late.ends).toHaveLength(1)
  })
})

describe('a render that is called off', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('rejects with the reason', async () => {
    const controller = new AbortController()
    const context = contextOf(RATE * 600, {
      signal: controller.signal,
      sliceMs: 1,
      onProgress: () => controller.abort(new Error('changed my mind')),
    })
    const source = playing(context, [ones(100)])
    source.loop = true
    source.connect(context.destination)
    source.start()
    await expect(context.startRendering()).rejects.toThrow('changed my mind')
    expect(context.currentTime).toBeLessThan(600)
  })

  it('leaves no timer and no listener behind', async () => {
    vi.useFakeTimers()
    const controller = new AbortController()
    const { signal } = controller
    const listeners = new Set<unknown>()
    const { addEventListener, removeEventListener } = signal
    signal.addEventListener = (...args: Parameters<typeof addEventListener>) => {
      listeners.add(args[1])
      addEventListener.apply(signal, args)
    }
    signal.removeEventListener = (...args: Parameters<typeof removeEventListener>) => {
      listeners.delete(args[1])
      removeEventListener.apply(signal, args)
    }
    const context = contextOf(RATE, { signal })
    void context.suspend(0.5).then(() => controller.abort())
    await expect(context.startRendering()).rejects.toThrow('aborted')
    expect(listeners.size).toBe(0)
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('suspend', () => {
  it('waits at the first block at or after the time, and goes on at resume', async () => {
    const context = contextOf(2000)
    const source = playing(context, [ones(2000)])
    const gain = context.createGain()
    source.connect(gain).connect(context.destination)
    source.start()
    const stops: number[] = []
    for (const frame of [500, 1024]) {
      void context.suspend(frame / RATE).then(() => {
        stops.push(context.currentFrame)
        expect(context.state).toBe('suspended')
        gain.gain.value /= 2
        return context.resume()
      })
    }
    const [left] = await rendered(context)
    expect(stops).toEqual([512, 1024])
    expect([left[511], left[512], left[1023], left[1024]]).toEqual([1, 0.5, 0.5, 0.25])
  })

  it('refuses a block that is taken, past, or after the end', async () => {
    const context = contextOf(2000)
    void context.suspend(0.01).then(() => context.resume())
    await expect(context.suspend(0.01)).rejects.toThrow('is taken')
    await expect(context.suspend(1)).rejects.toThrow('after the end')
    await context.startRendering()
    await expect(context.suspend(0.001)).rejects.toThrow('is past')
    await expect(context.resume()).rejects.toThrow('nothing is being rendered')
  })
})

describe('a worklet', () => {
  it('hears what was sent before the render in order, before the first block', async () => {
    const context = contextOf(1000, reading)
    const { node, answers } = await probeIn(context)
    node.port.postMessage({ level: 0.25 })
    node.port.postMessage({ level: 0.5 })
    const [left] = await rendered(context)
    expect(left[0]).toBe(0.5)
    expect(answers.map(({ heard, frame }) => [heard, frame])).toEqual([
      [{ level: 0.25 }, 0],
      [{ level: 0.5 }, 0],
    ])
  })

  it('hears what is sent during the render at the next block and is heard before the one after', async () => {
    const context = contextOf(2000, reading)
    const { node } = await probeIn(context)
    const log: string[] = []
    node.port.addEventListener('message', (event) => {
      const { heard, frame } = (event as MessageEvent<Heard>).data
      log.push(`${JSON.stringify(heard)} of ${frame} at ${context.currentFrame}`)
      if (frame === 512) node.port.postMessage({ level: 0.75 })
    })
    const source = playing(context, [new Float32Array(500)])
    source.onended = () => node.port.postMessage({ level: 0.5 })
    source.connect(context.destination)
    source.start()
    const [left] = await rendered(context)
    expect(log).toEqual(['{"level":0.5} of 512 at 640', '{"level":0.75} of 640 at 768'])
    expect([left[511], left[512], left[639], left[640]]).toEqual([0, 0.5, 0.5, 0.75])
  })

  it('answers while the render waits', async () => {
    const context = contextOf(2000, reading)
    const { node, answers } = await probeIn(context)
    void context.suspend(512 / RATE).then(async () => {
      const answer = new Promise((resolve) => node.port.addEventListener('message', resolve))
      node.port.postMessage({ level: 0.5 })
      await answer
      expect(context.currentFrame).toBe(512)
      return context.resume()
    })
    const [left] = await rendered(context)
    expect(answers.map(({ frame }) => frame)).toEqual([512])
    expect([left[511], left[512]]).toEqual([0, 0.5])
  })

  it('leaves the rest of the program its turn while it and the page answer each other without end', async () => {
    const { node } = await probeIn(contextOf(1000, reading))
    let answers = 0
    let turn = false
    const over = new Promise<void>((resolve) => {
      node.port.onmessage = () => {
        answers += 1
        // An end after all, so that a test that fails is over too.
        if (turn || answers === 50_000) resolve()
        else node.port.postMessage({ level: 0.5 })
      }
    })
    setTimeout(() => (turn = true), 0)
    node.port.postMessage({ level: 0.5 })
    await over
    expect(answers).toBeLessThan(50_000)
  })

  it('hears a message at the time the host’s clock stood at when it was sent', async () => {
    const clock = { time: 0 }
    const context = contextOf(RATE * 2, { ...reading, clock: () => clock.time })
    const { node, answers } = await probeIn(context)
    // Sent out of order, as a host that sets one part up after another does.
    clock.time = 1.5
    node.port.postMessage({ level: 0.5 })
    clock.time = 0
    node.port.postMessage({ level: 0.25 })
    clock.time = 5
    node.port.postMessage({ level: 1 })
    const [left] = await rendered(context)
    expect(answers.map(({ frame }) => frame)).toEqual([0, 72064])
    expect([left[0], left[72063], left[72064], left.at(-1)]).toEqual([0.25, 0.25, 0.5, 0.5])
  })

  it('keeps what was sent as it was, and moves what is handed over', async () => {
    const context = contextOf(200, reading)
    const { node, answers } = await probeIn(context)
    const message = { list: [1, 2] }
    const samples = new Float32Array([1, 2, 3])
    node.port.postMessage(message)
    node.port.postMessage({ samples }, [samples.buffer])
    message.list.push(3)
    expect(samples).toHaveLength(0)
    await rendered(context)
    expect(answers[0].heard).toEqual({ list: [1, 2] })
    expect(answers[1].heard).toEqual({ samples: new Float32Array([1, 2, 3]) })
  })

  it('knows the rate and the time of its own context and puts nothing on the global object', async () => {
    const before = Object.getOwnPropertyNames(globalThis)
    const contexts = [44100, 96000].map((sampleRate) => contextOf(1000, { ...reading, sampleRate }))
    const probes = await Promise.all(contexts.map((context) => probeIn(context)))
    for (const context of contexts) {
      void context.suspend(0.005).then(() => {
        const at = contexts.indexOf(context)
        probes[at].node.port.postMessage({ asked: at })
        return context.resume()
      })
    }
    for (const context of contexts) await context.startRendering()
    expect(probes.map(({ answers }) => answers)).toEqual([
      [{ heard: { asked: 0 }, frame: 256, time: 256 / 44100, rate: 44100 }],
      [{ heard: { asked: 1 }, frame: 512, time: 512 / 96000, rate: 96000 }],
    ])
    expect(Object.getOwnPropertyNames(globalThis)).toEqual(before)
  })

  it('that ends is silent from then on', async () => {
    const context = contextOf(1000, reading)
    const { node } = await probeIn(context, { processorOptions: { level: 0.5 } })
    void context.suspend(512 / RATE).then(() => {
      node.port.postMessage({ level: -1 })
      return context.resume()
    })
    const [left] = await rendered(context)
    // The block in which it says so still sounds, as the standard has it.
    expect([left[511], left[512], left[640]]).toEqual([0.5, -1, 0])
  })

  it('that throws ends the render and says which, when and why', async () => {
    const context = contextOf(RATE, reading)
    const { node } = await probeIn(context)
    const told: string[] = []
    node.onprocessorerror = (event) => told.push((event as ErrorEvent).message)
    void context.suspend(0.48).then(() => {
      node.port.postMessage({ level: 'break' })
      return context.resume()
    })
    const reason = 'the worklet "probe" broke at 0.480 s: told to'
    await expect(context.startRendering()).rejects.toThrow(reason)
    expect(told).toEqual([reason])
  })

  it('is asked for by the name it registered', async () => {
    const context = contextOf(100, reading)
    await context.audioWorklet.addModule('probe.js')
    expect(() => new HeadlessWorkletNode(context, 'other')).toThrow('"other"')
  })

  it('is what the engine is given when it asks for one', async () => {
    const context = contextOf(200, reading)
    await context.audioWorklet.addModule('probe.js')
    const node = createWorkletNode(asAudioContext(context), 'probe', {})
    expect(node).toBeInstanceOf(HeadlessWorkletNode)
  })
})
