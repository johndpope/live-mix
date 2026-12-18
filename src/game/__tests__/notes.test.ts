import { afterAll, beforeAll, describe, expect, it, type MockInstance, vi } from 'vitest'

import { type DeviceDescriptor } from '../../core/devices'
import { type NoteDevice } from '../../core/devices/Device'
import { FILTER_DESCRIPTOR } from '../../core/devices/native/Filter'
import { createEngine } from '../../core/Engine'
import { setAssetReader } from '../../dsp/assets'
import { FM_BASS_DESCRIPTOR } from '../../dsp/devices/fm-bass.gen'
import { asAudioContext } from '../../headless/context'
import { apart, contextOf, RATE } from '../../headless/__tests__/context-support'
import { readAssetsFromSource } from '../../headless/__tests__/support'
import { createNotePlayers } from '../notes'
import { type BankMusic, type BankNote } from '../types'
import { partOf, SINE } from './music-support'
import { onset, peakDb, rehearsal, rmsDb, seenAs, toneDb, WITHOUT_WORKLETS } from './support'

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const DEVICES: Record<string, DeviceDescriptor> = {
  'fm-bass': FM_BASS_DESCRIPTOR,
  filter: FILTER_DESCRIPTOR,
}

const note = (at: number, seconds: number, key: number): BankNote => ({
  at,
  seconds,
  note: key,
  velocity: 1,
})

/** 220 Hz and 330 Hz, or nearly. */
const A3 = 57
const E4 = 64
const HZ = { [A3]: 220, [E4]: 329.63 }

const now = (dials: Record<string, number> = {}, ...layers: string[]) => ({
  dials,
  layers: new Set(layers),
})

/**
 * Everything `music` needs to be rehearsed for `seconds`. What is heard of it comes out on the left, and on the
 * right what it sends into the room. With `sides` it is heard as it is, on both, and without its room.
 */
async function stageOf(
  seconds: number,
  music: BankMusic,
  { worklets = true, devices = DEVICES, sides = false } = {},
) {
  const context = contextOf(Math.round(seconds * RATE), { numberOfChannels: 2 })
  const { clock, at, render } = rehearsal(context)
  // Whoever rehearses moves the clock from one stop to the next, and in between it stands still.
  let time = 0
  clock.every(0, () => {
    time = context.currentTime
  })
  const engine = createEngine({
    context: worklets ? asAudioContext(context) : seenAs(context, WITHOUT_WORKLETS),
  })
  const said = new Map<string, string | null>()
  const make = createNotePlayers({
    clock: { ...clock, now: () => time },
    describe: (id) => devices[id],
    say: (key, sentence) => void said.set(key, sentence),
  })
  const [out, room] = [context.createGain(), context.createGain()]
  if (sides) {
    out.connect(context.destination)
  } else {
    const apart = context.createChannelMerger(2)
    apart.connect(context.destination)
    out.connect(apart, 0, 0)
    room.connect(apart, 0, 1)
  }
  const stage = { engine, out: out as never, room: room as never, name: 'piece', music, seed: 1 }
  /** What is said to be missing. */
  const missing = (): (string | null)[] => [...said.values()].filter((each) => each !== null)
  return { context, at, render, missing, player: await make(stage), again: () => make(stage) }
}

describe('notes', () => {
  it('are heard when they are written, at their pitch, phrase after phrase', async () => {
    const { player, render } = await stageOf(5, {
      parts: { lead: partOf() },
      phrases: [
        { section: 'A', seconds: 2, notes: { lead: [note(0.25, 0.5, A3), note(1, 0.5, E4)] } },
        { section: 'B', seconds: 1, notes: { lead: [note(0, 0.5, E4)] } },
      ],
    })
    player.begin(0.1)
    player.schedule(5, now())
    const [heard] = await render()
    expect(peakDb(heard, 0, 0.34)).toBeLessThan(-100)
    expect(peakDb(heard, 0.35, 0.36)).toBeGreaterThan(-40)
    expect(toneDb(heard, HZ[A3], 0.4, 0.8)).toBeGreaterThan(-25)
    expect(toneDb(heard, HZ[E4], 1.15, 1.55)).toBeGreaterThan(-25)
    expect(toneDb(heard, HZ[A3], 1.15, 1.55)).toBeLessThan(-60)
    expect(peakDb(heard, 1.8, 2.09)).toBeLessThan(-60)
    expect(toneDb(heard, HZ[E4], 2.15, 2.55)).toBeGreaterThan(-25)
    // The second phrase ends at 3.1, and the first comes again.
    expect(toneDb(heard, HZ[A3], 3.4, 3.8)).toBeGreaterThan(-25)
    expect([0.5, 2.5, 3.5].map((time) => player.section(time))).toEqual(['A', 'B', 'A'])
    expect(player.phraseEnd(0.5)).toBeCloseTo(2.1, 6)
  })

  it('that lie between two rounds of the clock are exact to a block in a render', async () => {
    // The clock comes by every 50 ms, and a block is less than 3.
    const times = [0.213, 0.737, 1.361]
    const { player, render } = await stageOf(2, {
      parts: { lead: partOf() },
      phrases: [
        { section: 'A', seconds: 2, notes: { lead: times.map((time) => note(time, 0.2, A3)) } },
      ],
    })
    player.begin(0)
    player.schedule(2, now())
    const [heard] = await render()
    for (const time of times) {
      expect(onset(heard, time - 0.1)).toBeGreaterThanOrEqual(time)
      expect(onset(heard, time - 0.1)).toBeLessThan(time + 0.004)
    }
    // Each is let go on time too: so long after its end all three have died away by as much, or nearly.
    const left = times.map((time) => rmsDb(heard, time + 0.23, time + 0.25))
    expect(Math.max(...left) - Math.min(...left)).toBeLessThan(5)
  })

  it('that sound where the piece is ended ring on, and none begins', async () => {
    const { player, at, render } = await stageOf(3, {
      parts: { lead: partOf() },
      phrases: [
        { section: 'A', seconds: 1, notes: { lead: [note(0, 0.2, A3), note(0.8, 0.6, E4)] } },
      ],
    })
    player.begin(0)
    player.schedule(3, now())
    at(0.5, () => player.end(1))
    const [heard] = await render()
    expect(toneDb(heard, HZ[E4], 1.1, 1.35)).toBeGreaterThan(-25)
    expect(toneDb(heard, HZ[A3], 1, 1.3)).toBeLessThan(-60)
    expect(peakDb(heard, 1.8, 3)).toBeLessThan(-60)
  })

  it('that come after the end do not begin, though their phrase was told of only then', async () => {
    const { player, render } = await stageOf(2, {
      parts: { lead: partOf() },
      phrases: [
        { section: 'A', seconds: 2, notes: { lead: [note(0.2, 0.2, A3), note(0.8, 0.6, E4)] } },
      ],
    })
    player.begin(0)
    player.end(0.6)
    player.schedule(0.6, now())
    const [heard] = await render()
    expect(toneDb(heard, HZ[A3], 0.25, 0.4)).toBeGreaterThan(-25)
    expect(peakDb(heard, 0.8, 2)).toBeLessThan(-60)
  })

  it('of a layer are played while it is in, and ring when it leaves', async () => {
    const { player, render } = await stageOf(3, {
      parts: { lead: partOf(), high: partOf({ layer: 'high' }) },
      phrases: [
        {
          section: 'A',
          seconds: 1,
          notes: { lead: [note(0, 0.9, A3)], high: [note(0.5, 0.9, E4)] },
        },
      ],
    })
    player.begin(0)
    player.schedule(1, now())
    player.schedule(2, now({}, 'high'))
    player.schedule(3, now())
    const [heard] = await render()
    expect(toneDb(heard, HZ[E4], 0.6, 1)).toBeLessThan(-60)
    expect(toneDb(heard, HZ[E4], 1.6, 2)).toBeGreaterThan(-25)
    expect(toneDb(heard, HZ[E4], 2.05, 2.35)).toBeGreaterThan(-25)
    expect(toneDb(heard, HZ[E4], 2.6, 2.95)).toBeLessThan(-60)
    for (const second of [0, 1, 2]) {
      expect(toneDb(heard, HZ[A3], second + 0.1, second + 0.8)).toBeGreaterThan(-25)
    }
  })
})

describe('a piece of several parts', () => {
  /** The instruments of three parts, each made when the one before it in `order` is in its place. */
  const oneByOne = (order: readonly string[]): Record<string, DeviceDescriptor> => {
    let before = Promise.resolve()
    return Object.fromEntries(
      order.map((id) => {
        const turn = before
        let isMade = (): void => {}
        before = new Promise((resolve) => {
          isMade = resolve
        })
        const create: DeviceDescriptor['create'] = async (context, options) => {
          await turn
          const device = await FM_BASS_DESCRIPTOR.create(context, options)
          setTimeout(isMade, 0)
          return device
        }
        return [id, { ...FM_BASS_DESCRIPTOR, create }]
      }),
    )
  }

  it('is the same to the last bit whichever of its instruments comes first', async () => {
    const keys = { low: A3, middle: A3 + 4, high: E4 }
    const music: BankMusic = {
      parts: Object.fromEntries(
        Object.keys(keys).map((name) => [name, partOf({}, { ...SINE, deviceId: name })]),
      ),
      phrases: [
        {
          section: 'A',
          seconds: 1,
          notes: Object.fromEntries(
            Object.entries(keys).map(([name, key]) => [name, [note(0, 0.9, key)]]),
          ),
        },
      ],
    }
    const summed = async (...order: string[]): Promise<Float32Array> => {
      const { player, render } = await stageOf(1, music, { devices: oneByOne(order) })
      player.begin(0)
      player.schedule(1, now())
      const [heard] = await render()
      return heard
    }
    const heard = await summed('low', 'middle', 'high')
    expect(peakDb(heard, 0.2, 0.8)).toBeGreaterThan(-12)
    expect(apart(await summed('high', 'low', 'middle'), heard)).toBe(0)
  })
})

describe('a part', () => {
  const steady = [{ section: 'A', seconds: 4, notes: { lead: [note(0, 3.9, A3)] } }]

  it('has the controls of its devices turned by a dial', async () => {
    const filtered = partOf({
      turns: [
        { dial: 'speed', param: 'volume', from: -32, to: -12 },
        { dial: 'dive', device: 1, param: 'frequency', from: 8000, to: 40 },
      ],
    })
    filtered.patch.effects = [{ deviceId: 'filter', params: { type: 0, q: 0.707 } }]
    const { player, at, render } = await stageOf(4, { parts: { lead: filtered }, phrases: steady })
    player.begin(0)
    player.schedule(4, now({ speed: 0, dive: 0 }))
    at(1, () => player.schedule(4, now({ speed: 1, dive: 0 })))
    at(2, () => player.schedule(4, now({ speed: 1, dive: 1 })))
    const [heard] = await render()
    const [low, high, dark] = [0.5, 1.5, 3].map((time) => toneDb(heard, 220, time, time + 0.4))
    expect(high - low).toBeCloseTo(20, 0)
    // A low-pass of 12 dB an octave at 40 Hz leaves this much of 220.
    expect(dark - high).toBeLessThan(-25)
    // It is on its way for a moment, and does not jump.
    const between = peakDb(heard, 1.07, 1.095)
    expect(between - low).toBeGreaterThan(5)
    expect(high - between).toBeGreaterThan(5)
  })

  it('is heard on the side it was set to', async () => {
    const music = { parts: { lead: partOf({ pan: 1 }) }, phrases: steady }
    const { player, render } = await stageOf(1, music, { sides: true })
    player.begin(0)
    player.schedule(1, now())
    const [left, right] = await render()
    expect(toneDb(right, 220, 0.2, 0.8)).toBeGreaterThan(-25)
    expect(peakDb(left, 0, 1)).toBeLessThan(-100)
  })

  it('goes through an effect, and past one that is switched off', async () => {
    const through = async (bypass: boolean): Promise<number> => {
      const dark = partOf()
      const params = { type: 0, frequency: 40, q: 0.707 }
      dark.patch.effects = [{ deviceId: 'filter', params, bypass }]
      const { player, render } = await stageOf(1, { parts: { lead: dark }, phrases: steady })
      player.begin(0)
      player.schedule(1, now())
      const [heard] = await render()
      return toneDb(heard, 220, 0.3, 0.9)
    }
    expect(await through(false)).toBeLessThan(-40)
    expect(await through(true)).toBeGreaterThan(-25)
  })

  it('is as loud as it was set, and as much in the room', async () => {
    const plain = await stageOf(1, { parts: { lead: partOf() }, phrases: steady })
    const placed = await stageOf(1, {
      parts: { lead: partOf({ level: -6, room: -10 }) },
      phrases: steady,
    })
    const heard = await Promise.all(
      [plain, placed].map(({ player, render }) => {
        player.begin(0)
        player.schedule(1, now())
        return render()
      }),
    )
    const [[full, none], [out, room]] = heard
    expect(toneDb(out, 220, 0.2, 0.8) - toneDb(full, 220, 0.2, 0.8)).toBeCloseTo(-6, 1)
    expect(peakDb(none, 0, 1)).toBe(-Infinity)
    expect(toneDb(room, 220, 0.2, 0.8) - toneDb(out, 220, 0.2, 0.8)).toBeCloseTo(-10, 1)
  })

  it('whose devices are not to be had is left out and said, and the rest plays', async () => {
    const { player, render, missing } = await stageOf(1, {
      parts: { lead: partOf(), other: partOf({}, { deviceId: 'no-such-thing' }) },
      phrases: steady,
    })
    player.begin(0)
    player.schedule(1, now())
    const [heard] = await render()
    expect(toneDb(heard, 220, 0.2, 0.8)).toBeGreaterThan(-25)
    expect(missing()).toEqual([
      expect.stringMatching(/the part "other" of the music "piece".*no-such-thing/i),
    ])
  })

  it('that could not be had and is there the next time is not said to be missing any more', async () => {
    const devices = { ...DEVICES }
    const music = {
      parts: { lead: partOf(), other: partOf({}, { deviceId: 'late' }) },
      phrases: steady,
    }
    const { missing, again } = await stageOf(1, music, { devices })
    expect(missing()).toEqual([expect.stringContaining('late')])
    devices.late = FM_BASS_DESCRIPTOR
    await again()
    expect(missing()).toEqual([])
  })

  it('has to be there for a piece to be played at all', async () => {
    const music = { parts: { other: partOf({}, { deviceId: 'no-such-thing' }) }, phrases: steady }
    await expect(stageOf(1, music)).rejects.toThrow(/no-such-thing/)
  })

  it('gives its devices back, at once where one of them is not to be had', async () => {
    const gone: MockInstance[] = []
    const watched = Object.fromEntries(
      Object.entries(DEVICES).map(([id, descriptor]) => {
        const create: DeviceDescriptor['create'] = async (context, options) => {
          const device = await descriptor.create(context, options)
          gone.push(vi.spyOn(device, 'dispose'))
          return device
        }
        return [id, { ...descriptor, create }]
      }),
    )
    const [whole, half] = [partOf(), partOf()]
    whole.patch.effects = [{ deviceId: 'filter', params: {} }]
    half.patch.effects = [{ deviceId: 'no-such-thing', params: {} }]
    const { player } = await stageOf(
      1,
      { parts: { whole, half }, phrases: steady },
      { devices: watched },
    )
    const timesGone = (): number[] => gone.map(({ mock }) => mock.calls.length).sort()
    expect(timesGone()).toEqual([0, 0, 1])
    player.dispose()
    expect(timesGone()).toEqual([1, 1, 1])
  })

  it('that a page without worklets cannot play says that it needs one', async () => {
    const music = { parts: { lead: partOf() }, phrases: steady }
    const stage = stageOf(1, music, { worklets: false })
    await expect(stage).rejects.toThrow(
      /"fm-bass" runs in an audio worklet, and this page has none/,
    )
  })
})

describe('what an instrument is told', () => {
  /**
   * Plays `notes` in a phrase of four seconds, where the page comes by at `times` and at no other. Given
   * a number of seconds it comes by for so long as often as it is asked to. The volume goes by a dial, which
   * is turned from one end to the other at 0.1 s.
   */
  async function toldAt(
    times: readonly number[] | number,
    notes: BankNote[],
  ): Promise<[time: number, what: string][]> {
    let time = 0
    const log: [time: number, what: string][] = []
    const runs: { readonly every: number; readonly run: () => void }[] = []
    const volume = {
      ...{ id: 0, name: 'Volume', unit: '', taper: 'linear' as const },
      ...{ default: 0, min: 0, max: 1 },
    }
    /** It only writes down what it is told, and when. */
    const create = (context: BaseAudioContext): NoteDevice => {
      const node = context.createGain()
      return {
        ...{ id: 'written', input: node, output: node, bypass: false, latencySec: 0 },
        ...{ params: { volume }, getParam: () => 0, dispose: () => {} },
        setParam: () => void log.push([time, 'turned']),
        noteOn: (_: number, hz: number) => void log.push([time, `on ${Math.round(hz)}`]),
        noteOff: () => void log.push([time, 'off']),
      }
    }
    const context = seenAs(contextOf(RATE), {
      startRendering: undefined,
      get currentTime() {
        return time
      },
    })
    const make = createNotePlayers({
      clock: {
        now: () => time,
        every: (every, run) => {
          runs.push({ every, run })
          return () => {}
        },
      },
      describe: () => ({
        ...{ id: 'written', name: '', kind: 'native', category: 'instrument' },
        ...{ version: 1, params: {}, create },
      }),
      say: () => {},
    })
    const turns = [{ dial: 'near', param: 'volume', from: 0, to: 1 }]
    const music: BankMusic = {
      parts: { lead: partOf({ turns }, { deviceId: 'written' }) },
      phrases: [{ section: 'A', seconds: 4, notes: { lead: notes } }],
    }
    const out = context.createGain()
    const engine = createEngine({ context })
    const player = await make({ engine, out, room: out, name: 'piece', music, seed: 1 })
    player.begin(0)
    player.schedule(4, now({ near: 0 }))
    if (typeof times === 'number') {
      for (let ms = 1; ms <= times * 1000; ms += 1) {
        time = ms / 1000
        if (ms === 100) player.schedule(4, now({ near: 1 }))
        for (const { every, run } of runs) if (ms % Math.round(every * 1000) === 0) run()
      }
      return log
    }
    for (const next of times) {
      time = next
      for (const { run } of runs) run()
    }
    return log.filter(([, what]) => what !== 'turned')
  }

  it('is to let a key go before it strikes the same one again, in whatever order the bank has them', async () => {
    for (const notes of [
      [note(0, 0.5, A3), note(0.5, 0.5, A3)],
      [note(0.5, 0.5, A3), note(0, 0.5, A3)],
    ]) {
      const log = await toldAt([0.5, 1], notes)
      expect(log.map(([, what]) => what)).toEqual(['on 220', 'off', 'on 220', 'off'])
    }
  })

  it('is to let a key go that was struck for no time at all', async () => {
    const log = await toldAt([0.5, 1], [note(0.5, 0, A3)])
    expect(log.map(([, what]) => what)).toEqual(['on 220', 'off'])
  })

  it('comes within six thousandths of a second in a game, and a dial turns it in many small steps', async () => {
    const times = [0.0312, 0.1777, 0.2503]
    const log = await toldAt(
      0.4,
      times.map((time) => note(time, 0.05, A3)),
    )
    const strikes = log.filter(([, what]) => what === 'on 220').map(([time]) => time)
    expect(strikes).toHaveLength(3)
    for (const [i, time] of strikes.entries()) {
      expect(time).toBeGreaterThanOrEqual(times[i])
      expect(time).toBeLessThan(times[i] + 0.006)
    }
    // A reading of a dial is reached within a tenth of a second. After that there is nothing more to say.
    const turned = log.filter(([time, what]) => what === 'turned' && time >= 0.1)
    expect(turned.length).toBeGreaterThanOrEqual(5)
    expect(turned.at(-1)?.[0]).toBeLessThanOrEqual(0.22)
  })

  it('after the page was held up is not all that should have been heard long ago', async () => {
    const notes = [0, 0.5, 1, 1.5, 1.98, 2.5].map((when) => note(when, 0.4, A3))
    // The first is on time. Then the page stands still for two seconds, and of what it missed only the last is near.
    expect(await toldAt([0.005, 0.1, 2, 2.4, 2.5], notes)).toEqual([
      [0, 'on 220'],
      [2, 'off'],
      [2, 'on 220'],
      [2.4, 'off'],
      [2.5, 'on 220'],
    ])
  })
})
