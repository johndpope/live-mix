// Every way a sound takes through the engine, worked out over a description of
// the paths: what each way is held back by, and what the report says then.

import { describe, expect, it } from 'vitest'

import { asAudioContext, createMockContext } from '../../../testing'
import { seededRandom } from '../../clips/chance'
import { AlignmentDelay, type LatencyPathInput, type LatencyPathKind } from '../pdc'
import { buildSendsReport, holdsForSends, type PathHolds } from '../pdc-sends'

const SR = 48000

/** A path whose devices take `samples`, feeding the master and sending to `sendsTo`. */
function path(
  key: string,
  samples = 0,
  sendsTo: readonly string[] = [],
  rest: Partial<LatencyPathInput> = {},
): LatencyPathInput {
  const kind = key.split('/')[0] as LatencyPathKind
  return {
    key,
    name: key,
    kind,
    devices: samples > 0 ? [{ id: 'late', latencySec: 0, latencySamples: samples }] : [],
    destination: kind === 'master' ? null : 'master',
    alignable: kind !== 'master' && kind !== 'bus' && kind !== 'live-input',
    sends: sendsTo.map((target) => ({ target })),
    ...rest,
  }
}

function holdsOf(paths: readonly LatencyPathInput[]): Record<string, PathHolds> {
  return Object.fromEntries(holdsForSends(paths, SR))
}

/** The same paths with every stage set as it was worked out. */
function held(paths: readonly LatencyPathInput[]): LatencyPathInput[] {
  const holds = holdsForSends(paths, SR)
  return paths.map((each) => ({
    ...each,
    heldSamples: holds.get(each.key)?.output ?? 0,
    sends: each.sends?.map((send, index) => ({
      ...send,
      heldSamples: holds.get(each.key)?.sends[index] ?? 0,
    })),
  }))
}

describe('holdsForSends', () => {
  it('holds the way round a return back, and not what is sent there', () => {
    const holds = holdsOf([
      path('master'),
      path('track/drum', 0, ['return/sat']),
      path('return/sat', 39),
    ])
    expect(holds['track/drum']).toEqual({ output: 39, sends: [0] })
    expect(holds['return/sat']).toEqual({ output: 0, sends: [] })
  })

  it('holds a return back where the group beside it takes longer', () => {
    const holds = holdsOf([
      path('master'),
      path('group/drums', 415),
      path('track/drum', 0, ['return/hall'], { destination: 'group/drums' }),
      path('return/hall'),
    ])
    expect(holds['return/hall'].output).toBe(415)
    expect(holds['track/drum']).toEqual({ output: 0, sends: [0] })
    expect(holds['group/drums'].output).toBe(0)
  })

  it('lets two tracks into one return together, the later of them undelayed', () => {
    const holds = holdsOf([
      path('master'),
      path('track/taped', 415, ['return/sat']),
      path('track/plain', 0, ['return/sat']),
      path('return/sat', 39),
    ])
    expect(holds['track/taped']).toEqual({ output: 39, sends: [0] })
    expect(holds['track/plain']).toEqual({ output: 454, sends: [415] })
    expect(holds['return/sat'].output).toBe(0)
  })

  it('follows what groups send, what returns send on, and a send to a bus', () => {
    const holds = holdsOf([
      path('master'),
      path('bus/side', 5),
      path('group/drums', 10, ['return/a', 'bus/side']),
      path('track/drum', 0, [], { destination: 'group/drums' }),
      path('return/a', 39, ['return/b']),
      path('return/b', 77),
    ])
    // Into the returns on 10 and 49, out of the last on 126, and so into the bus on 121.
    expect(holds['group/drums']).toEqual({ output: 116, sends: [0, 111] })
    expect(holds['return/a']).toEqual({ output: 77, sends: [0] })
    expect(holds['return/b'].output).toBe(0)
    expect(holds['track/drum'].output).toBe(0)
  })

  it('is moved by no return that nothing reaches', () => {
    const holds = holdsOf([
      path('master'),
      path('track/drum', 0, ['return/hall']),
      path('return/hall'),
      // Late, and sends to the one that is heard; but nobody sends to it.
      path('return/idle', 9216, ['return/hall']),
    ])
    expect(holds['track/drum']).toEqual({ output: 0, sends: [0] })
    expect(holds['return/hall'].output).toBe(0)
    expect(holds['return/idle']).toBeUndefined()
  })

  it('counts a return that a strip is routed into as one that is sent to', () => {
    const holds = holdsOf([
      path('master'),
      path('track/drum', 0, [], { destination: 'return/sat' }),
      path('track/pad'),
      path('return/sat', 39),
    ])
    expect(holds['track/pad'].output).toBe(39)
    expect(holds['track/drum'].output).toBe(0)
  })

  it('goes round a ring of returns once', () => {
    const holds = holdsOf([
      path('master'),
      path('track/drum', 0, ['return/a']),
      path('return/a', 39, ['return/b', 'return/a']),
      path('return/b', 77, ['return/a']),
    ])
    expect(holds['track/drum']).toEqual({ output: 116, sends: [0] })
    expect(holds['return/a']).toEqual({ output: 77, sends: [0, 0] })
    expect(holds['return/b']).toEqual({ output: 0, sends: [0] })
  })

  it('puts no delay in a ring, whichever of its returns is come to first', () => {
    const late = path('track/late', 415, ['return/echo'])
    const early = path('track/early', 0, ['return/plate'])
    for (const tracks of [
      [late, early],
      [early, late],
    ]) {
      const holds = holdsOf([
        path('master'),
        ...tracks,
        path('return/plate', 0, ['return/echo']),
        path('return/echo', 0, ['return/plate']),
      ])
      // A sound that goes round takes no time there, so what comes into either waits for the latest.
      expect(holds['track/early']).toEqual({ output: 415, sends: [415] })
      expect(holds['track/late']).toEqual({ output: 0, sends: [0] })
      expect(holds['return/plate']).toEqual({ output: 0, sends: [0] })
      expect(holds['return/echo']).toEqual({ output: 0, sends: [0] })
    }
  })

  it('has a ring that takes time wait whole, ahead of where it is come into', () => {
    const holds = holdsOf([
      path('master'),
      path('track/early', 0, ['return/a']),
      path('track/late', 415, ['return/b']),
      path('return/a', 39, ['return/b']),
      path('return/b', 77, ['return/a']),
    ])
    // Into the second return on 415, so into the first on 376, and out of the second on 492.
    expect(holds['track/early']).toEqual({ output: 492, sends: [376] })
    expect(holds['track/late']).toEqual({ output: 77, sends: [0] })
    expect(holds['return/a']).toEqual({ output: 77, sends: [0] })
    expect(holds['return/b']).toEqual({ output: 0, sends: [0] })
  })

  it('holds what goes into a bus, which has no stage of its own', () => {
    const holds = holdsOf([
      path('master'),
      path('bus/fx', 10),
      path('track/pad', 0, [], { destination: 'bus/fx' }),
      path('track/taped', 415),
    ])
    expect(holds['track/pad'].output).toBe(405)
    expect(holds['bus/fx']).toBeUndefined()
  })

  it('leaves a live input as it is, and every strip it goes through', () => {
    const session = (alignable: boolean) => [
      path('master'),
      path('group/band'),
      path('track/guitar', 0, [], { destination: 'group/band' }),
      path('track/taped', 415),
      path('live-input/voice', 0, ['return/hall'], { destination: 'group/band', alignable }),
      path('return/hall'),
    ]
    const monitored = holdsOf(session(false))
    expect(monitored['live-input/voice']).toBeUndefined()
    expect(monitored['group/band']).toBeUndefined()
    expect(monitored['return/hall']).toBeUndefined()
    // The group cannot wait, so what else goes into it does.
    expect(monitored['track/guitar'].output).toBe(415)

    const asked = holdsOf(session(true))
    expect(asked['live-input/voice']).toEqual({ output: 0, sends: [0] })
    expect(asked['group/band'].output).toBe(415)
    expect(asked['return/hall'].output).toBe(415)
    expect(asked['track/guitar'].output).toBe(0)
  })

  it('leaves every strip of a ring that a live input goes into', () => {
    const holds = holdsOf([
      path('master'),
      path('track/plain', 0, ['return/a', 'return/b']),
      path('track/taped', 415),
      path('return/a', 0, ['return/b']),
      path('return/b', 0, [], { destination: 'return/a' }),
      path('live-input/voice', 0, ['return/b']),
    ])
    expect(Object.keys(holds).sort()).toEqual(['track/plain', 'track/taped'])
    // The ring cannot wait, so what else goes into it does, wherever it does.
    expect(holds['track/plain']).toEqual({ output: 415, sends: [415, 415] })
  })

  it('lets nothing out after the latest where a live input goes two ways', () => {
    const holds = holdsOf([
      path('master'),
      path('group/band', 0, ['return/sat']),
      path('track/guitar', 0, [], { destination: 'group/band' }),
      path('live-input/voice', 0, [], { destination: 'group/band' }),
      path('return/sat', 39),
      path('track/taped', 415),
    ])
    // The guitar lands with the tape by way of the return, and 39 before it by the band alone.
    expect(holds['track/guitar'].output).toBe(376)
  })

  it('takes a send from ahead of the devices as it is said to be', () => {
    const holds = holdsOf([
      path('master'),
      path('live-input/voice', 100, [], {
        alignable: true,
        sends: [{ target: 'return/hall' }, { target: 'return/room', ahead: true }],
      }),
      path('return/hall'),
      path('return/room'),
    ])
    expect(holds['return/hall'].output).toBe(0)
    expect(holds['return/room'].output).toBe(100)
  })

  it('ends at the output where a strip feeds a node of the host, and follows no send there', () => {
    const holds = holdsOf([
      path('master', 77),
      path('track/aside', 0, [], { destination: null, sends: [{ target: null }] }),
      path('track/taped', 415),
    ])
    expect(holds['track/aside']).toEqual({ output: 492, sends: [0] })
  })

  it('brings every way of any graph to the output on one sample, that of the longest', () => {
    const random = seededRandom(7, 'graphs')
    const upTo = (most: number) => Math.floor(random() * (most + 1))
    for (let graph = 0; graph < 200; graph += 1) {
      // Each feeds and sends only to those named before it, so every way ends.
      const keys = ['master']
      const paths = [path('master', upTo(50))]
      const among = (kinds: RegExp): string[] => keys.filter((key) => kinds.test(key))
      const add = (kind: LatencyPathKind, sendsOf: () => string[]): void => {
        const feedable = among(/^(master|bus|group|return)/)
        const destination = feedable[upTo(feedable.length - 1)]
        const key = `${kind}/${paths.length}`
        paths.push(path(key, upTo(1) * upTo(500), sendsOf(), { destination }))
        keys.push(key)
      }
      const some = (): string[] => among(/^(bus|return)/).filter(() => random() < 0.3)
      for (let at = 1 + upTo(6); at > 0; at -= 1) {
        const kind = (['bus', 'return', 'group'] as const)[upTo(2)]
        // A bus has no sends.
        add(kind, kind === 'bus' ? () => [] : some)
      }
      for (let at = 1 + upTo(4); at > 0; at -= 1) add('track', some)

      const byKey = new Map(held(paths).map((each) => [each.key, each]))
      /** When a sound that begins at a path reaches the output, by each way there is. */
      const arrivals = (key: string | null, at: number, stages: boolean): number[] => {
        if (key === null) return [at]
        const here = byKey.get(key)
        if (!here) throw new Error(`no path "${key}"`)
        const behind = at + (here.devices[0]?.latencySamples ?? 0)
        const ways = [
          { target: here.destination, heldSamples: here.heldSamples },
          ...(here.sends ?? []),
        ]
        return ways.flatMap(({ target, heldSamples = 0 }) =>
          arrivals(target, behind + (stages ? heldSamples : 0), stages),
        )
      }
      const heard = paths.filter(({ kind }) => kind !== 'return').map(({ key }) => key)
      const longest = Math.max(...heard.flatMap((key) => arrivals(key, 0, false)))
      for (const { key, kind } of paths) {
        if (kind !== 'track') continue
        expect(new Set(arrivals(key, 0, true)), key).toEqual(new Set([longest]))
      }
    }
  })
})

describe('buildSendsReport', () => {
  const SESSION = [
    path('master', 10),
    path('group/drums', 415),
    path('track/drum', 0, ['return/sat'], { destination: 'group/drums' }),
    path('track/pad'),
    path('return/sat', 39),
    path('return/idle', 9216),
  ]

  function report(paths: readonly LatencyPathInput[]) {
    const whole = buildSendsReport(paths, SR)
    return { whole, paths: Object.fromEntries(whole.paths.map((each) => [each.key, each])) }
  }

  it('says of every path that sounds that it arrives with the latest, and what each way is held by', () => {
    const { whole, paths } = report(held(SESSION))
    expect(whole).toMatchObject({
      sampleRate: SR,
      masterSamples: 10,
      maxLatencySamples: 425,
      maxArrivalSamples: 425,
    })
    for (const each of whole.paths) {
      if (each.key === 'return/idle') continue
      expect(each, each.key).toMatchObject({
        sounds: true,
        arrivalSamples: 425,
        arrivalSec: 425 / SR,
        deficitSamples: 0,
      })
    }
    expect(paths['track/drum']).toMatchObject({
      compensationSamples: 0,
      sends: [{ target: 'return/sat', compensationSamples: 0, arrivalSamples: 425 }],
    })
    expect(paths['return/sat']).toMatchObject({ compensationSamples: 376, latencySamples: 49 })
    expect(paths['track/pad']).toMatchObject({ compensationSamples: 415, sends: [] })
  })

  it('counts what comes into a return late', () => {
    const { paths } = report(
      held([path('master'), path('track/taped', 415, ['return/sat']), path('return/sat', 39)]),
    )
    expect(paths['return/sat']).toMatchObject({
      ownSamples: 39,
      latencySamples: 454,
      arrivalSamples: 454,
      compensationSamples: 0,
    })
  })

  it('counts a stage that is left among the inserts', () => {
    const ctx = asAudioContext(createMockContext({ sampleRate: SR }))
    const stage = new AlignmentDelay(ctx, { delaySamples: 20 })
    const { paths } = report([
      path('master'),
      path('track/drum', 0, ['return/sat'], { devices: [stage] }),
      path('live-input/voice', 0, [], {
        devices: [stage],
        sends: [{ target: 'return/sat', ahead: true }],
      }),
      path('return/sat', 39),
    ])
    expect(paths['track/drum']).toMatchObject({
      compensationSamples: 20,
      latencySamples: 0,
      arrivalSamples: 20,
      sends: [{ target: 'return/sat', compensationSamples: 0, arrivalSamples: 59 }],
    })
    expect(paths['return/sat']).toMatchObject({ latencySamples: 39, arrivalSamples: 59 })
    // What a live input sends ahead of its devices has not waited there.
    expect(paths['live-input/voice']).toMatchObject({
      arrivalSamples: 20,
      sends: [{ arrivalSamples: 39 }],
    })
  })

  it('sets a return nothing reaches apart, and measures nobody by it', () => {
    const { paths } = report(held([...SESSION, path('return/spare')]))
    expect(paths['return/idle']).toMatchObject({
      sounds: false,
      latencySamples: 9226,
      arrivalSamples: 9226,
      deficitSamples: 0,
    })
    expect(paths['return/spare']).toMatchObject({
      sounds: false,
      arrivalSamples: 10,
      deficitSamples: 0,
    })
  })

  it('measures nobody by a sound that has been round a ring', () => {
    // The return plays into the very group that sends to it.
    const { whole, paths } = report(
      held([
        path('master', 10),
        path('group/drums', 0, ['return/sat']),
        path('track/drum', 0, [], { destination: 'group/drums' }),
        path('return/sat', 39, [], { destination: 'group/drums' }),
      ]),
    )
    expect(whole).toMatchObject({ maxLatencySamples: 10, maxArrivalSamples: 10 })
    expect(paths['track/drum']).toMatchObject({ arrivalSamples: 10, deficitSamples: 0 })
    // What comes out of the return has been round, and lacks nothing: it is later, as it always was.
    expect(paths['return/sat']).toMatchObject({ arrivalSamples: 49, deficitSamples: 0 })
  })

  it('goes by what the stages hold now, also where that is more than there is to wait for', () => {
    // As it is once a slow insert is gone and nothing has been lined up again.
    const { whole, paths } = report([
      path('master'),
      path('group/drums'),
      path('track/drum', 0, [], {
        destination: 'group/drums',
        heldSamples: 415,
        sends: [{ target: 'return/sat', heldSamples: 20 }],
      }),
      path('return/sat', 39),
    ])
    expect(whole).toMatchObject({ maxLatencySamples: 39, maxArrivalSamples: 415 })
    expect(paths['track/drum']).toMatchObject({
      arrivalSamples: 415,
      deficitSamples: 0,
      sends: [{ compensationSamples: 20, arrivalSamples: 59 }],
    })
    expect(paths['group/drums']).toMatchObject({ latencySamples: 0, arrivalSamples: 415 })
    expect(paths['return/sat']).toMatchObject({ arrivalSamples: 59, deficitSamples: 356 })
  })

  it('says how far apart the ways are while nothing is held', () => {
    const { whole, paths } = report(SESSION)
    expect(whole.maxArrivalSamples).toBe(425)
    expect(paths['return/sat']).toMatchObject({ arrivalSamples: 49, deficitSamples: 376 })
    expect(paths['track/drum']).toMatchObject({
      arrivalSamples: 425,
      deficitSamples: 0,
      sends: [{ arrivalSamples: 49 }],
    })
    expect(paths['track/pad']).toMatchObject({ arrivalSamples: 10, deficitSamples: 415 })
  })
})
