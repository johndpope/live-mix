// Engine wiring for U34: the per-path latency report and cross-track delay
// compensation (`alignLatency`) on the recording mocks.

import { describe, expect, it } from 'vitest'

import {
  asAudioContext,
  createMockContext,
  type MockAudioContext,
  type MockDelayNode,
  type MockGainNode,
} from '../../testing'
import { type Device, type NoteDevice } from '../devices/Device'
import { createCompressor } from '../devices/native/Compressor'
import { createUtility } from '../devices/native/Utility'
import { isAlignmentDelay } from '../devices/pdc'
import { createRack } from '../devices/Rack'
import { createEngine, type Engine } from '../Engine'

const SR = 48000

function fakeDevice(
  mock: MockAudioContext,
  id: string,
  latencySamples: number,
): Device & { node: MockGainNode } {
  const node = mock.createGain()
  return {
    id,
    node,
    input: node as unknown as AudioNode,
    output: node as unknown as AudioNode,
    params: {},
    setParam: () => {},
    getParam: () => 0,
    bypass: false,
    latencySec: latencySamples / SR,
    latencySamples,
    dispose: () => node.disconnect(),
  }
}

function fakeInstrument(mock: MockAudioContext): NoteDevice {
  return { ...fakeDevice(mock, 'synth', 0), noteOn: () => {}, noteOff: () => {} }
}

/**
 * master (limiter 77) ← fx bus (10) ← ∅
 *                     ← drums group (compressor 288) ← pad track
 *                     ← music track (rack: chain A compressor 288 + 77, chain B empty → 365)
 *                     ← synth instrument, voice live input, hall return
 */
async function session() {
  const mock = createMockContext({ sampleRate: SR, currentTime: 1 })
  const ctx = asAudioContext(mock)
  const engine = createEngine({ context: ctx })
  const music = engine.addAudioTrack('music')
  const pad = engine.addAudioTrack('pad')
  const drums = engine.addGroup('drums', { members: [pad] })
  const fx = engine.addBus('fx')
  const voice = engine.addLiveInputTrack('voice')
  const hall = engine.addReturnTrack('hall', { device: createUtility(ctx) })
  const synth = engine.addInstrumentTrack('synth', { device: fakeInstrument(mock) })

  await engine.master.installLimiter(() => fakeDevice(mock, 'true-peak-limiter', 77))
  const glue = createCompressor(ctx)
  drums.strip.addInsert(glue)
  const rack = createRack(ctx)
  const chainA = rack.addChain()
  chainA.addInsert(createCompressor(ctx))
  chainA.addInsert(fakeDevice(mock, 'wall', 77))
  rack.addChain()
  music.strip.addInsert(rack)
  fx.addInsert(fakeDevice(mock, 'shimmer', 10))
  return { mock, ctx, engine, music, pad, drums, fx, voice, hall, synth, glue, rack }
}

function byKey(engine: Engine) {
  const report = engine.latencyReport()
  return { report, paths: Object.fromEntries(report.paths.map((path) => [path.key, path])) }
}

function stageOf(strip: { inserts: readonly Device[] }) {
  return strip.inserts.find(isAlignmentDelay)
}

describe('Engine.latencyReport', () => {
  it('lists every path with zero latency on a fresh engine and creates no nodes', () => {
    const mock = createMockContext({ sampleRate: SR })
    const ctx = asAudioContext(mock)
    const engine = createEngine({ context: ctx })
    engine.addAudioTrack('music')
    engine.addBus('fx')
    engine.addGroup('drums')
    engine.addLiveInputTrack('voice')
    engine.addReturnTrack('hall', { device: createUtility(ctx) })
    engine.addInstrumentTrack('synth', { device: fakeInstrument(mock) })
    const nodes = mock.allNodes().length

    const report = engine.latencyReport()
    expect(mock.allNodes()).toHaveLength(nodes)
    expect(report.sampleRate).toBe(SR)
    expect(report.masterSamples).toBe(0)
    expect(report.maxLatencySamples).toBe(0)
    expect(report.maxArrivalSamples).toBe(0)
    expect(report.paths.map((path) => path.key)).toEqual([
      'master',
      'bus/fx',
      'group/drums',
      'track/music',
      'instrument/synth',
      'live-input/voice',
      'return/hall',
    ])
    for (const path of report.paths) {
      expect(path.latencySamples).toBe(0)
      expect(path.deficitSamples).toBe(0)
      expect(path.devices).toEqual([])
      expect(path.destination).toBe(path.kind === 'master' ? null : 'master')
    }
    expect(report.paths.map((path) => path.alignable)).toEqual([
      false,
      false,
      false,
      true,
      true,
      false,
      false,
    ])
    expect(engine.tracks[0].strip.materialized).toBe(false)
  })

  it('sums inserts (racks as their longest chain, the master with its limiter) down each route', async () => {
    const { engine } = await session()
    const { report, paths } = byKey(engine)
    expect(report.masterSamples).toBe(77)
    expect(report.maxLatencySamples).toBe(442)
    expect(report.maxArrivalSamples).toBe(442)

    expect(paths.master).toMatchObject({
      ownSamples: 77,
      latencySamples: 77,
      deficitSamples: 365,
      devices: [{ id: 'true-peak-limiter', latencySamples: 77, compensation: false }],
    })
    expect(paths['bus/fx']).toMatchObject({
      ownSamples: 10,
      latencySamples: 87,
      destination: 'master',
      alignable: false,
    })
    expect(paths['group/drums']).toMatchObject({
      ownSamples: 288,
      latencySamples: 365,
      devices: [{ id: 'compressor', latencySamples: 288, compensation: false }],
    })
    expect(paths['track/pad']).toMatchObject({
      ownSamples: 0,
      latencySamples: 365,
      deficitSamples: 77,
      destination: 'group/drums',
      alignable: true,
    })
    expect(paths['track/music']).toMatchObject({
      ownSamples: 365,
      latencySamples: 442,
      arrivalSec: 442 / SR,
      deficitSamples: 0,
      devices: [{ id: 'rack', latencySamples: 365, compensation: false }],
    })
    expect(paths['instrument/synth']).toMatchObject({ latencySamples: 77, deficitSamples: 365 })
    expect(paths['live-input/voice']).toMatchObject({
      latencySamples: 77,
      deficitSamples: 365,
      alignable: false,
    })
    expect(paths['return/hall']).toMatchObject({ latencySamples: 77, alignable: false })
  })

  it('follows re-routing into buses, groups and raw nodes', async () => {
    const { engine, pad, fx, drums, ctx } = await session()
    pad.strip.connectTo(fx)
    expect(byKey(engine).paths['track/pad']).toMatchObject({
      destination: 'bus/fx',
      latencySamples: 87,
    })
    drums.strip.connectTo(fx)
    expect(byKey(engine).paths['group/drums']).toMatchObject({
      destination: 'bus/fx',
      latencySamples: 288 + 87,
    })
    pad.strip.connectTo(ctx.destination)
    expect(byKey(engine).paths['track/pad']).toMatchObject({ destination: null, latencySamples: 0 })
    const side = engine.addBus('side', { destination: fx })
    expect(byKey(engine).paths['bus/side']).toMatchObject({
      destination: 'bus/fx',
      latencySamples: 87,
    })
    side.addInsert(fakeDevice(engine.context as unknown as MockAudioContext, 'x', 3))
    expect(byKey(engine).paths['bus/side'].latencySamples).toBe(90)
  })
})

describe('Engine.alignLatency', () => {
  it('delays clip and instrument tracks to the longest path and leaves everything else reported only', async () => {
    const { mock, engine, music, pad, synth, voice, hall, drums, fx } = await session()
    const delaysBefore = mock.delays.length
    const report = engine.alignLatency()

    // pad: 365 → 442 needs 77; synth: 77 → 442 needs 365; music is the longest path.
    const pad_ = stageOf(pad.strip)
    const synth_ = stageOf(synth.strip)
    expect(pad_?.delaySamples).toBe(77)
    expect(synth_?.delaySamples).toBe(365)
    expect(stageOf(music.strip)).toBeUndefined()
    expect(stageOf(voice.strip)).toBeUndefined()
    expect(stageOf(hall.strip)).toBeUndefined()
    expect(stageOf(drums.strip)).toBeUndefined()
    expect(fx.inserts.some(isAlignmentDelay)).toBe(false)
    expect(mock.delays).toHaveLength(delaysBefore + 2)
    expect((pad_?.node as unknown as MockDelayNode).delayTime.events).toEqual([
      { method: 'setValueAtTime', args: [77 / SR, 1] },
    ])

    const paths = Object.fromEntries(report.paths.map((path) => [path.key, path]))
    expect(report.maxArrivalSamples).toBe(442)
    expect(paths['track/pad']).toMatchObject({
      compensationSamples: 77,
      latencySamples: 365,
      arrivalSamples: 442,
      deficitSamples: 0,
      devices: [{ id: 'pdc-delay', latencySamples: 77, compensation: true }],
    })
    expect(paths['instrument/synth']).toMatchObject({
      compensationSamples: 365,
      arrivalSamples: 442,
      deficitSamples: 0,
    })
    expect(paths['track/music']).toMatchObject({ compensationSamples: 0, deficitSamples: 0 })
    expect(paths['live-input/voice']).toMatchObject({
      compensationSamples: 0,
      arrivalSamples: 77,
      deficitSamples: 365,
    })
    expect(paths['return/hall'].deficitSamples).toBe(365)
    expect(engine.latencyReport()).toEqual(report)
  })

  it('is idempotent and resizes the stages in place as latency moves', async () => {
    const { mock, engine, music, pad, synth, drums, glue, rack } = await session()
    engine.alignLatency()
    const delays = mock.delays.length
    const padStage = stageOf(pad.strip)
    const padDelay = padStage?.node as unknown as MockDelayNode

    engine.alignLatency()
    expect(mock.delays).toHaveLength(delays)
    expect(stageOf(pad.strip)).toBe(padStage)
    expect(padDelay.delayTime.events).toHaveLength(1)

    drums.strip.removeInsert(glue)
    let report = engine.alignLatency()
    expect(report.maxArrivalSamples).toBe(442)
    expect(padStage?.delaySamples).toBe(365)
    expect(stageOf(synth.strip)?.delaySamples).toBe(365)
    expect(report.paths.filter((p) => p.alignable).every((p) => p.deficitSamples === 0)).toBe(true)

    // The stale stages never inflate the target: dropping the rack leaves the
    // fx bus (10 + 77) as the longest path, so the stages shrink to 10.
    music.strip.removeInsert(rack)
    report = engine.alignLatency()
    expect(report.maxLatencySamples).toBe(87)
    expect(report.maxArrivalSamples).toBe(87)
    expect(padStage?.delaySamples).toBe(10)
    expect(stageOf(synth.strip)?.delaySamples).toBe(10)
    expect(stageOf(music.strip)?.delaySamples).toBe(10)
    expect(mock.delays).toHaveLength(delays + 1)
    expect(padDelay.delayTime.lastEvent('setValueAtTime')?.args).toEqual([10 / SR, 1])

    engine.removeBus('fx')
    report = engine.alignLatency()
    expect(report.maxArrivalSamples).toBe(77)
    expect(padStage?.delaySamples).toBe(0)
    expect(padDelay.delayTime.lastEvent('setValueAtTime')?.args).toEqual([0, 1])
  })

  it('aligns live inputs only when asked, and releases them again', async () => {
    const { engine, voice } = await session()
    engine.alignLatency()
    expect(stageOf(voice.strip)).toBeUndefined()

    let report = engine.alignLatency({ liveInputs: true })
    const stage = stageOf(voice.strip)
    expect(stage?.delaySamples).toBe(365)
    expect(report.paths.find((p) => p.key === 'live-input/voice')).toMatchObject({
      compensationSamples: 365,
      deficitSamples: 0,
      alignable: false,
    })

    report = engine.alignLatency()
    expect(stageOf(voice.strip)).toBe(stage)
    expect(stage?.delaySamples).toBe(0)
    expect(report.paths.find((p) => p.key === 'live-input/voice')?.deficitSamples).toBe(365)
  })

  it('holds the reference beside the mix back by the latest arrival, as the mix chain gains and loses latency', async () => {
    const { mock, engine, pad } = await session()
    engine.setHeard({ source: 'reference' })
    // The one delay that plays into a node the output is fed by: the reference's.
    const delay = mock.delays.find((node) =>
      [...node.outputs].some((next) => next.isConnectedTo(mock.destination)),
    )
    if (!delay) throw new Error('expected the reference to have a delay')
    const held = () => delay.delayTime.lastEvent('setValueAtTime')?.args
    // Made before anything was lined up: the longest path there is.
    expect(held()).toEqual([442 / SR, 1])

    engine.alignLatency()
    expect(delay.delayTime.events).toHaveLength(1)
    expect(stageOf(pad.strip)?.delaySamples).toBe(77)

    // A device on the mix's chain that holds its sound back 100 samples.
    const late = fakeDevice(mock, 'late', 100)
    engine.master.addInsert(late)
    let report = engine.alignLatency()
    expect(report.maxArrivalSamples).toBe(542)
    expect(held()).toEqual([542 / SR, 1])
    // The tracks need no more than before: the mix's chain is after all of them.
    expect(stageOf(pad.strip)?.delaySamples).toBe(77)

    engine.master.removeInsert(late)
    report = engine.alignLatency()
    expect(report.maxArrivalSamples).toBe(442)
    expect(held()).toEqual([442 / SR, 1])

    // And a track's own chain: the longest path grows, and the reference waits for it.
    pad.strip.addInsert(fakeDevice(mock, 'slow', 200))
    report = engine.alignLatency()
    expect(report.maxArrivalSamples).toBe(565)
    expect(held()).toEqual([565 / SR, 1])
    engine.dispose()
  })

  it('re-inserts a stage the host pulled, prunes stages of removed tracks, and disposes with the engine', async () => {
    const { mock, engine, pad, synth } = await session()
    engine.alignLatency()
    const padStage = stageOf(pad.strip)
    if (!padStage) throw new Error('expected a stage on pad')
    pad.strip.removeInsert(padStage)
    expect(stageOf(pad.strip)).toBeUndefined()
    engine.alignLatency()
    expect(stageOf(pad.strip)).toBe(padStage)
    expect(padStage.delaySamples).toBe(77)

    const synthStage = stageOf(synth.strip)
    const synthDelay = synthStage?.node as unknown as MockDelayNode
    engine.removeTrack('pad')
    engine.alignLatency()
    expect((padStage.node as unknown as MockDelayNode).disconnectCalls.count).toBeGreaterThan(0)
    expect(stageOf(synth.strip)).toBe(synthStage)

    engine.dispose()
    expect(synthDelay.disconnectCalls.count).toBeGreaterThan(0)
    expect(() => engine.alignLatency()).toThrow(/disposed/)
    expect(mock.delays.length).toBeGreaterThan(0)
  })
})

describe('Engine.alignLatency with the sends counted', () => {
  it('holds each way back by itself, behind the gates and in the sends, and puts nothing among the inserts', async () => {
    const { mock, engine, music, pad, synth, voice, hall, drums, fx } = await session()
    pad.strip.sends.add(hall, { level: 0.5 })
    music.strip.sends.add(hall)
    synth.strip.sends.add(fx)
    const delaysBefore = mock.delays.length
    const report = engine.alignLatency({ sends: true })

    // The music's rack takes 365, so that is when the latest comes into the
    // hall and into the master. The drums take 288 of it, the fx bus 10.
    expect(drums.strip.heldBackSamples).toBe(77)
    expect(synth.strip.heldBackSamples).toBe(365)
    expect(pad.strip.sends.heldBackSamples(hall)).toBe(365)
    expect(synth.strip.sends.heldBackSamples(fx)).toBe(355)
    // The rest is the latest already, or is live.
    for (const track of [music, pad, hall, voice]) expect(track.strip.heldBackSamples).toBe(0)
    expect(music.strip.sends.heldBackSamples(hall)).toBe(0)
    expect(mock.delays).toHaveLength(delaysBefore + 4)
    for (const track of [music, pad, synth, voice, hall, drums]) {
      expect(stageOf(track.strip)).toBeUndefined()
    }

    const paths = Object.fromEntries(report.paths.map((path) => [path.key, path]))
    expect(report.maxLatencySamples).toBe(442)
    expect(report.maxArrivalSamples).toBe(442)
    for (const { key, arrivalSamples, deficitSamples, sounds } of report.paths) {
      const late = key === 'live-input/voice' ? 365 : 0
      expect({ key, arrivalSamples, deficitSamples, sounds }).toEqual({
        key,
        arrivalSamples: 442 - late,
        deficitSamples: late,
        sounds: true,
      })
    }
    expect(paths['track/pad'].sends).toEqual([
      { target: 'return/hall', compensationSamples: 365, arrivalSamples: 442 },
    ])
    expect(paths['track/music'].sends).toEqual([
      { target: 'return/hall', compensationSamples: 0, arrivalSamples: 442 },
    ])
    expect(paths['instrument/synth'].sends).toEqual([
      { target: 'bus/fx', compensationSamples: 355, arrivalSamples: 442 },
    ])
    // What comes into the hall is 365 late before its own 0 and the master's 77.
    expect(paths['return/hall']).toMatchObject({
      ownSamples: 0,
      compensationSamples: 0,
      latencySamples: 442,
      destination: 'master',
      alignable: true,
    })
    expect(paths['group/drums']).toMatchObject({ compensationSamples: 77, latencySamples: 365 })
    expect(engine.latencyReport()).toEqual(report)
  })

  it('counts what a return and an instrument play through, and not a return that nothing reaches', () => {
    const mock = createMockContext({ sampleRate: SR })
    const engine = createEngine({ context: asAudioContext(mock) })
    const drum = engine.addAudioTrack('drum')
    const keys = engine.addInstrumentTrack('keys', {
      device: { ...fakeInstrument(mock), latencySamples: 20 },
    })
    const room = engine.addReturnTrack('room', { device: fakeDevice(mock, 'drive', 39) })
    const spare = engine.addReturnTrack('spare', { device: fakeDevice(mock, 'slow', 5000) })
    drum.strip.sends.add(room)
    const report = engine.alignLatency({ sends: true })

    expect(drum.strip.heldBackSamples).toBe(39)
    expect(drum.strip.sends.heldBackSamples(room)).toBe(0)
    expect(keys.strip.heldBackSamples).toBe(19)
    expect(room.strip.materialized).toBe(false)
    expect(spare.strip.materialized).toBe(false)
    expect(report.maxArrivalSamples).toBe(39)
    const paths = Object.fromEntries(report.paths.map((path) => [path.key, path]))
    expect(paths['return/room']).toMatchObject({
      ownSamples: 39,
      arrivalSamples: 39,
      sounds: true,
      devices: [{ id: 'drive', latencySamples: 39, compensation: false }],
    })
    expect(paths['instrument/keys']).toMatchObject({ ownSamples: 20, arrivalSamples: 39 })
    expect(paths['return/spare']).toMatchObject({ sounds: false, deficitSamples: 0 })
  })

  it('resizes the stages in place as sends and inserts come and go', async () => {
    const { mock, engine, music, pad, synth, hall, drums, glue } = await session()
    pad.strip.sends.add(hall, { level: 0.5 })
    const before = mock.delays.length
    const held = () =>
      mock.delays
        .slice(before)
        .map((delay) =>
          Math.round(Number(delay.delayTime.lastEvent('setValueAtTime')?.args[0]) * SR),
        )
    engine.alignLatency({ sends: true })
    expect([drums, synth, hall].map(({ strip }) => strip.heldBackSamples)).toEqual([77, 365, 365])
    expect(held().sort()).toEqual([365, 365, 77])

    engine.alignLatency({ sends: true })
    expect(mock.delays).toHaveLength(before + 3)
    for (const delay of mock.delays.slice(before)) expect(delay.delayTime.events).toHaveLength(1)

    drums.strip.removeInsert(glue)
    engine.alignLatency({ sends: true })
    expect(drums.strip.heldBackSamples).toBe(365)
    expect(mock.delays).toHaveLength(before + 3)

    // The music now comes into the hall 365 late, so the pad waits for it there.
    music.strip.sends.add(hall)
    const report = engine.alignLatency({ sends: true })
    expect(hall.strip.heldBackSamples).toBe(0)
    expect(pad.strip.sends.heldBackSamples(hall)).toBe(365)
    expect(mock.delays).toHaveLength(before + 4)
    expect(report.maxArrivalSamples).toBe(442)
  })

  it('brings the stages of the other alignment to 0, both ways', async () => {
    const changed = async () => {
      const parts = await session()
      parts.pad.strip.sends.add(parts.hall, { level: 0.5 })
      parts.music.strip.sends.add(parts.hall)
      return parts
    }
    const plain = (await changed()).engine.alignLatency()
    const { mock, engine, pad, synth, hall, drums } = await changed()
    // What the drums and the synth wait behind their gates, and the pad in what it sends.
    const ways = () => [
      ...[drums, synth].map(({ strip }) => strip.heldBackSamples),
      pad.strip.sends.heldBackSamples(hall),
    ]
    const inserts = () => [pad, synth].map(({ strip }) => stageOf(strip)?.delaySamples)

    expect(engine.alignLatency()).toEqual(plain)
    expect(inserts()).toEqual([77, 365])
    const counted = engine.alignLatency({ sends: true })
    expect(inserts()).toEqual([0, 0])
    expect(ways()).toEqual([77, 365, 365])
    const delays = mock.delays.length

    const report = engine.alignLatency()
    expect(report).toEqual(plain)
    expect(engine.latencyReport()).toEqual(plain)
    expect(report.paths.some((path) => 'sends' in path || 'sounds' in path)).toBe(false)
    expect(inserts()).toEqual([77, 365])
    expect(ways()).toEqual([0, 0, 0])
    expect(engine.alignLatency({ sends: true })).toEqual(counted)
    expect(ways()).toEqual([77, 365, 365])
    expect(mock.delays).toHaveLength(delays)
  })

  it('says that a strip plays into a return only while the sends are counted', () => {
    const mock = createMockContext({ sampleRate: SR })
    const engine = createEngine({ context: asAudioContext(mock) })
    const room = engine.addReturnTrack('room', { device: fakeDevice(mock, 'drive', 39) })
    engine.addAudioTrack('keys', { destination: room })
    const keys = () => engine.latencyReport().paths.find(({ key }) => key === 'track/keys')
    engine.alignLatency()
    expect(keys()).toMatchObject({ destination: null, latencySamples: 0 })
    engine.alignLatency({ sends: true })
    expect(keys()).toMatchObject({ destination: 'return/room', latencySamples: 39 })
    engine.alignLatency()
    expect(keys()).toMatchObject({ destination: null, latencySamples: 0 })
  })

  it('holds a live input back only when asked, and then what it sends ahead of its strip as well', () => {
    const mock = createMockContext({ sampleRate: SR })
    const engine = createEngine({ context: asAudioContext(mock) })
    const music = engine.addAudioTrack('music')
    const pad = engine.addAudioTrack('pad')
    const room = engine.addReturnTrack('room', { device: fakeDevice(mock, 'drive', 39) })
    const voice = engine.addLiveInputTrack('voice')
    music.strip.addInsert(fakeDevice(mock, 'slow', 365))
    voice.strip.addInsert(fakeDevice(mock, 'clean', 100))
    voice.sends.add(room)
    pad.strip.sends.add(room)

    // The voice goes through the room undelayed, so the pad waits before it.
    let report = engine.alignLatency({ sends: true })
    expect(voice.strip.heldBackSamples).toBe(0)
    expect(voice.sends.heldBackSamples(room)).toBe(0)
    expect(room.strip.heldBackSamples).toBe(0)
    expect(pad.strip.sends.heldBackSamples(room)).toBe(326)
    expect(report.paths.find((path) => path.key === 'live-input/voice')).toMatchObject({
      arrivalSamples: 100,
      deficitSamples: 265,
      alignable: false,
      sends: [{ target: 'return/room', compensationSamples: 0, arrivalSamples: 39 }],
    })

    report = engine.alignLatency({ sends: true, liveInputs: true })
    expect(voice.strip.heldBackSamples).toBe(265)
    expect(voice.sends.heldBackSamples(room)).toBe(0)
    expect(room.strip.heldBackSamples).toBe(326)
    expect(pad.strip.sends.heldBackSamples(room)).toBe(0)
    expect(report.paths.every((path) => path.deficitSamples === 0)).toBe(true)
    expect(report.paths.find((path) => path.key === 'live-input/voice')).toMatchObject({
      alignable: false,
      sends: [{ target: 'return/room', compensationSamples: 0, arrivalSamples: 365 }],
    })
  })

  it('takes the stage of a removed send, track and return with it, and the rest with the engine', async () => {
    const { mock, engine, music, pad, hall } = await session()
    pad.strip.sends.add(hall)
    music.strip.sends.add(hall)
    const before = mock.delays.length
    engine.alignLatency({ sends: true })
    const wired = () => mock.delays.slice(before).filter((delay) => delay.outputs.size > 0).length
    // The drums, the synth, and what the pad sends.
    expect(wired()).toBe(3)
    pad.strip.sends.remove(hall)
    expect(wired()).toBe(2)
    engine.removeInstrumentTrack('synth')
    expect(wired()).toBe(1)

    // A return with a stage of its own, which a send still names once it is gone.
    const plate = engine.addReturnTrack('plate', { device: fakeDevice(mock, 'plate', 5) })
    pad.strip.sends.add(plate)
    engine.alignLatency({ sends: true })
    expect(plate.strip.heldBackSamples).toBe(360)
    expect(wired()).toBe(2)
    engine.removeReturnTrack('plate')
    expect(wired()).toBe(1)
    const report = engine.alignLatency({ sends: true })
    expect(report.paths.find((path) => path.key === 'track/pad')?.sends).toEqual([
      { target: null, compensationSamples: 0, arrivalSamples: 0 },
    ])

    engine.dispose()
    expect(wired()).toBe(0)
  })

  it('holds the reference beside the mix back by what a return makes everything late', async () => {
    const { mock, engine, pad } = await session()
    engine.setHeard({ source: 'reference' })
    const delay = mock.delays.find((node) =>
      [...node.outputs].some((next) => next.isConnectedTo(mock.destination)),
    )
    const slow = engine.addReturnTrack('slow', { device: fakeDevice(mock, 'slow', 500) })
    pad.strip.sends.add(slow)
    const report = engine.alignLatency({ sends: true })
    expect(report.maxArrivalSamples).toBe(577)
    expect(delay?.delayTime.lastEvent('setValueAtTime')?.args).toEqual([577 / SR, 1])
    engine.dispose()
  })
})
