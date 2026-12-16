// What a track sends to a return comes back on the samples on which the track
// itself is heard. The sound is a single click, so a way that is early or late
// shows as a second one. What has to come out is made by hand: every way the
// click takes is a track of its own there, with no send and nothing lined up,
// and its click is moved by the frames that way has to wait.

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { type PlanarAudio } from '../../core/render/encode'
import { type Device } from '../../core/devices/Device'
import { renderOffline, type RenderOptions } from '../../core/render/OfflineRenderer'
import { ChannelStrip } from '../../core/tracks/ChannelStrip'
import { setAssetReader } from '../../dsp/assets'
import { clip } from '../../score/__tests__/fixtures'
import { renderScore, type RenderScoreOptions } from '../../score/renderScore'
import {
  createScore,
  defaultStrip,
  groupDestination,
  masterDestination,
  type Score,
  type ScoreAudioTrack,
  type ScoreDevice,
  type ScoreGroup,
  type ScoreReturn,
  type ScoreStrip,
} from '../../score/schema'
import { asAudioContext, HeadlessBuffer } from '../context'
import { bounceOnTime, bounceScore, headlessContext, seededDevices } from '../render'
import { apart, contextOf, noise, RATE, rendered } from './context-support'
import { readAssetsFromSource } from './support'

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

/** The frame on which a score has the click: its clips start at 0.1 s, with the click 0.05 s in. */
const CLICK = 7200
const WHOLE = { durationSec: 0.2, fadeInSec: 0, fadeOutSec: 0, gainDb: 0 }
const SIZE = { durationSec: 0.5, sampleRate: RATE }

/** A sound of one click, moved by as many frames as its name says. */
function clicking({ id }: { id: string }): PlanarAudio {
  const sound = new Float32Array(9600)
  sound[2400 + Number(id)] = 0.1
  return { channels: [sound], sampleRate: RATE }
}

// What each takes at 48 kHz: 39 frames, 415, 77 and none.
const saturator = () => effect('saturator', { driveDb: 0 })
const tape = () => effect('tape', { drive: 0, wow: 0, flutter: 0, age: 0, hiss: 0, bump: 0 })
const limiter = () => effect('ambient-limiter')
const utility = () => effect('utility')

/** Gives its sound back `frames` later, and says that so many of them are its latency. */
function later(context: BaseAudioContext, frames: number, latencySamples = 0): Device {
  const node = context.createDelay(1)
  node.delayTime.value = frames / RATE
  return {
    id: 'later',
    input: node,
    output: node,
    params: {},
    bypass: false,
    latencySec: latencySamples / RATE,
    latencySamples,
    setParam: () => undefined,
    getParam: () => 0,
    dispose: () => node.disconnect(),
  }
}

let made = 0
function effect(deviceId: string, params: ScoreDevice['params'] = {}): ScoreDevice {
  made += 1
  return { id: `${deviceId}-${made}`, deviceId, params, bypass: false }
}

interface Parts {
  tracks: ScoreAudioTrack[]
  groups?: ScoreGroup[]
  returns?: ScoreReturn[]
}

function track(
  id: string,
  strip: Partial<ScoreStrip> = {},
  { late = 0, into = '' } = {},
): ScoreAudioTrack {
  return {
    kind: 'audio',
    id,
    name: id,
    destination: into ? groupDestination(into) : masterDestination(),
    strip: defaultStrip(strip),
    clips: [clip(id, String(late), 0.1, WHOLE)],
  }
}

function group(id: string, strip: Partial<ScoreStrip>): ScoreGroup {
  return { id, name: id, destination: masterDestination(), strip: defaultStrip(strip) }
}

function back(id: string, device: ScoreDevice, strip: Partial<ScoreStrip> = {}): ScoreReturn {
  return { ...group(id, strip), device }
}

function scoreOf({ tracks, groups = [], returns = [] }: Parts): Score {
  const sounds = new Set(tracks.flatMap(({ clips }) => clips.map(({ sourceId }) => sourceId)))
  return {
    ...createScore({ id: 'click', name: 'Click' }),
    sources: [...sounds].map((id) => ({ id, durationSec: 0.2 })),
    tracks,
    groups,
    returns,
  }
}

const to = (target: string, level: number | null = null) => ({ target, level })

interface Case {
  /** What everything is late by. */
  late: number
  sent: Parts
  byHand: Parts
}

const CASES: Record<string, Case> = {
  'a return made of a saturator': {
    late: 39,
    sent: {
      tracks: [track('drum', { sends: [to('room', 0.5)] })],
      returns: [back('room', saturator())],
    },
    byHand: {
      tracks: [
        track('drum', {}, { late: 39 }),
        track('room', { inputGain: 0.5, inserts: [saturator()] }),
      ],
    },
  },
  'a return made of a tape': {
    late: 415,
    sent: { tracks: [track('drum', { sends: [to('room')] })], returns: [back('room', tape())] },
    byHand: {
      tracks: [track('drum', {}, { late: 415 }), track('room', { inserts: [tape()] })],
    },
  },
  'a return made of a limiter, with a saturator among its inserts': {
    late: 116,
    sent: {
      tracks: [track('drum', { sends: [to('room')] })],
      returns: [back('room', limiter(), { inserts: [saturator()] })],
    },
    byHand: {
      tracks: [
        track('drum', {}, { late: 116 }),
        track('room', { inserts: [limiter(), saturator()] }),
      ],
    },
  },
  'a track in a group with a tape, and a return that takes no time': {
    late: 415,
    sent: {
      tracks: [track('drum', { sends: [to('room')] }, { into: 'kit' })],
      groups: [group('kit', { inserts: [tape()] })],
      returns: [back('room', utility())],
    },
    byHand: {
      tracks: [track('drum', { inserts: [tape()] }), track('room', {}, { late: 415 })],
    },
  },
  'two tracks in one return, one of them through a tape of its own': {
    late: 454,
    sent: {
      tracks: [
        track('bass', { inserts: [tape()], sends: [to('room')] }),
        track('drum', { sends: [to('room', 0.5)] }),
      ],
      returns: [back('room', saturator())],
    },
    // The room hears both at once, so by hand they go through one saturator too.
    byHand: {
      tracks: [
        track('bass', { inserts: [tape()] }, { late: 39 }),
        track('drum', {}, { late: 454 }),
        track('bass sent', { inserts: [tape()] }, { into: 'room' }),
        track('drum sent', { level: 0.5 }, { late: 415, into: 'room' }),
      ],
      groups: [group('room', { inserts: [saturator()] })],
    },
  },
  'a group that sends': {
    late: 116,
    sent: {
      tracks: [track('drum', {}, { into: 'kit' })],
      groups: [group('kit', { inserts: [limiter()], sends: [to('room')] })],
      returns: [back('room', saturator())],
    },
    byHand: {
      tracks: [
        track('kit', { inserts: [limiter()] }, { late: 39 }),
        track('room', { inserts: [limiter(), saturator()] }),
      ],
    },
  },
  'a return that sends to another return': {
    late: 116,
    sent: {
      tracks: [track('drum', { sends: [to('room')] })],
      returns: [back('room', saturator(), { sends: [to('hall')] }), back('hall', limiter())],
    },
    byHand: {
      tracks: [
        track('drum', {}, { late: 116 }),
        track('room', { inserts: [saturator()] }, { late: 77 }),
        track('hall', { inserts: [saturator(), limiter()] }),
      ],
    },
  },
}

function bufferOf({ channels, sampleRate }: PlanarAudio): AudioBuffer {
  const size = { length: channels[0].length, sampleRate }
  return new HeadlessBuffer({ ...size, channels: [...channels] }) as unknown as AudioBuffer
}

/** A score as the engine plays it with nothing lined up, unless `options` say so. */
async function played(
  parts: Parts,
  options: Pick<RenderScoreOptions, 'alignLatency' | 'engine'> = {},
  sounds = clicking,
): Promise<readonly Float32Array[]> {
  const { audio, engine } = await renderScore(scoreOf(parts), {
    ...SIZE,
    alignLatency: false,
    ...options,
    createContext: headlessContext(),
    renderer: {
      devices: seededDevices(0),
      resolveSource: (source) => bufferOf(sounds(source)),
    },
  })
  engine.dispose()
  return audio.channels
}

/** The frames on which something stands out: a fifth of the loudest, and louder than its neighbours. */
function clicksIn(channel: Float32Array): number[] {
  const loud = channel.map(Math.abs)
  const floor = 0.2 * loud.reduce((most, x) => Math.max(most, x), 0)
  return [...loud.keys()].filter(
    (i) => loud[i] > floor && loud[i] > (loud[i - 1] ?? 0) && loud[i] >= (loud[i + 1] ?? 0),
  )
}

describe('what is sent comes back in time', () => {
  it.each(Object.entries(CASES))('%s', async (_name, { late, sent, byHand }) => {
    const wanted = await played(byHand)
    const mix = await bounceScore(scoreOf(sent), { ...SIZE, sources: clicking })
    const inTime = await bounceOnTime(scoreOf(sent), { ...SIZE, sources: clicking })
    for (const c of [0, 1]) {
      expect(clicksIn(mix.channels[c])).toEqual([CLICK + late])
      expect(apart(mix.channels[c], wanted[c])).toBeLessThan(1e-6)
      expect(clicksIn(inTime.channels[c])).toEqual([CLICK])
      const before = inTime.channels[c].subarray(0, wanted[c].length - late)
      expect(apart(before, wanted[c].subarray(late))).toBeLessThan(1e-6)
    }
  })

  it('a send added and an insert removed between two calls', async () => {
    const { audio, latency, engine } = await renderOffline({
      ...SIZE,
      alignLatency: { sends: true },
      createContext: headlessContext(),
      engine: { devices: seededDevices(0) },
      build: async (engine) => {
        const make = ({ deviceId, params }: ScoreDevice) =>
          engine.devices.create(deviceId, engine.context, { params })
        const slow = await make(tape())
        const room = engine.addReturnTrack('room', { device: await make(saturator()) })
        const drum = engine.addAudioTrack('drum')
        drum.strip.addInsert(slow)
        await engine.samples.load('click', bufferOf(clicking({ id: '0' })))
        drum.clips.add(clip('click', 'click', 0.1, WHOLE))
        expect(engine.alignLatency({ sends: true }).maxArrivalSamples).toBe(415)
        drum.strip.removeInsert(slow)
        drum.strip.sends.add(room)
      },
    })
    engine.dispose()
    expect(latency.maxArrivalSamples).toBe(39)
    const wanted = await played({
      tracks: [track('drum', {}, { late: 39 }), track('room', { inserts: [saturator()] })],
    })
    expect(clicksIn(audio.channels[0])).toEqual([CLICK + 39])
    expect(apart(audio.channels[0], wanted[0])).toBeLessThan(1e-6)
  })

  it('returns that send to each other go round as they did, whichever is come to first', async () => {
    const render = async (
      names: readonly string[],
      alignLatency: RenderOptions['alignLatency'],
    ) => {
      const { audio, engine } = await renderOffline({
        ...SIZE,
        alignLatency,
        createContext: headlessContext(),
        build: async (engine) => {
          await engine.samples.load('click', bufferOf(clicking({ id: '0' })))
          const plate = engine.addReturnTrack('plate', { device: later(engine.context, 0) })
          const echo = engine.addReturnTrack('echo', { device: later(engine.context, 2400) })
          plate.strip.sends.add(echo)
          echo.strip.sends.add(plate, { level: 0.5 })
          for (const name of names) {
            const { strip, clips } = engine.addAudioTrack(name)
            clips.add(clip(name, 'click', 0.1, WHOLE))
            strip.sends.add(name === 'drum' ? plate : echo)
            if (name === 'bass') strip.addInsert(later(engine.context, 415, 415))
          }
        },
      })
      engine.dispose()
      return audio.channels[0]
    }
    for (const names of [
      ['drum', 'bass'],
      ['bass', 'drum'],
    ]) {
      const heard = await render(names, { sends: true })
      expect(clicksIn(heard).slice(0, 2)).toEqual([CLICK + 415, CLICK + 415 + 2400])
      // Neither return takes time, so with the two tracks lined up all of it is.
      expect(apart(heard, await render(names, true))).toBeLessThan(1e-6)
    }
  })

  it('a room that tracks share waits with the tracks', async () => {
    const placed = (id: string, pan: number): ScoreAudioTrack => {
      const dry = track(id, { level: 0.7 })
      return { ...dry, clips: dry.clips.map((each) => ({ ...each, pan, spaceDb: -6 })) }
    }
    const tracks = [placed('left', -0.5), placed('right', 0.5)]
    const engine = { sharedSpace: true }
    const alone = await played({ tracks }, { engine })
    // A group that takes 415 frames, so the two tracks and their room wait as long.
    const groups = [group('late', { inserts: [tape()] })]
    const held = await played({ tracks, groups }, { engine, alignLatency: { sends: true } })
    for (const c of [0, 1]) {
      // The room is heard: a good while after the click there is still sound.
      expect(apart(alone[c].subarray(CLICK + 2000), new Float32Array(14800))).toBeGreaterThan(1e-4)
      const until = alone[c].length - 415
      expect(apart(held[c].subarray(415), alone[c].subarray(0, until))).toBeLessThan(1e-7)
    }
  })

  it('what leaves through a shadow is held back and follows the strip on the same sound', async () => {
    /** Noise through a strip that waits, and through its shadow upside down where that is asked for. */
    const render = async (both: boolean): Promise<Float32Array> => {
      const context = contextOf(RATE / 2)
      const ctx = asAudioContext(context)
      const strip = new ChannelStrip(ctx, { name: 'strip', destination: ctx.destination })
      const shadow = strip.shadow()
      const source = ctx.createBufferSource()
      source.buffer = bufferOf({ channels: [noise(1, RATE / 2)], sampleRate: RATE })
      strip.connectSource(source)
      if (both) {
        const turned = ctx.createGain()
        turned.gain.value = -1
        source.connect(shadow.input)
        shadow.output.connect(turned).connect(ctx.destination)
      }
      strip.holdBack(415)
      strip.setMute(true, { at: 0.1 })
      strip.setMute(false, { at: 0.2 })
      strip.setRide(0.5, { at: 0.3 })
      strip.setLevel(0.3, { at: 0.4 })
      source.start(0)
      return (await rendered(context))[0]
    }
    const silence = new Float32Array(RATE / 2)
    expect(apart(await render(false), silence)).toBeGreaterThan(0.9)
    expect(apart(await render(true), silence)).toBeLessThan(1e-6)
  })

  it('leaves a score in which nothing takes time as it was, sample for sample', async () => {
    const hiss = (): PlanarAudio => ({
      channels: [noise(1, 9600).map((x) => x * 0.3)],
      sampleRate: RATE,
    })
    const parts: Parts = {
      tracks: [
        track('wind', { pan: -0.4, sends: [to('plate', 0.3)] }),
        track('rain', { level: 0.6, sends: [to('hall')] }, { into: 'air' }),
      ],
      groups: [group('air', { inserts: [utility()], sends: [to('plate', 0.2)] })],
      returns: [
        back('plate', effect('plate-reverb')),
        back('hall', effect('convolver-reverb'), { sends: [to('plate')] }),
      ],
    }
    const before = await played(parts, { alignLatency: true }, hiss)
    const mix = await bounceScore(scoreOf(parts), { ...SIZE, sources: hiss })
    const inTime = await bounceOnTime(scoreOf(parts), { ...SIZE, sources: hiss })
    for (const c of [0, 1]) {
      expect(apart(mix.channels[c], before[c])).toBe(0)
      expect(apart(inTime.channels[c], before[c])).toBe(0)
    }
  })
})
