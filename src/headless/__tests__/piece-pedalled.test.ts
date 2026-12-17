// What a part of a piece plays with its foot on the pedal: how long its notes
// ring for that, and what its instrument is given.

import { describe, expect, it } from 'vitest'

import { ParamLane } from '../../core/automation/ParamLane'
import { type JsonObject, type JsonValue } from '../../core/json'
import { type PartSound } from '../piece/format'
import { prepare } from '../piece/prepare'
import { ringsOf, type Strings, stringsOf } from '../piece/ringing'
import { type StretchJob } from '../piece/stretch-job'
import { stretchesOf } from '../piece/stretches'
import { type Work } from '../piece/work'
import { recorded } from './pedal-support'
import { bowed, pieceOf, played, recording, STRICT } from './piece-support'

const near = (sec: number): unknown => expect.closeTo(sec, 9)

describe('the parts of a piece', () => {
  const [bars, half] = [2, 0.5]
  const piece = (sound: string, pedal: JsonValue, play: JsonValue): JsonObject => ({
    parts: { keys: { sound, pedal } },
    sections: { A: { bars, play: { keys: play } } },
  })
  const STACCATO = 'C3:0.1 r:0.9 E3:0.1 r:0.9 G3:0.1 r:0.9 C4:0.1 r:0.9'
  const both = `${STACCATO} | ${STACCATO}`

  it('ring from one change to the next', async () => {
    const { keys } = await played(piece('tine-piano', 'bars', both))
    expect(keys.notes.map(({ atSec, ringsSec = 0 }) => atSec + ringsSec)).toEqual([
      ...Array.from({ length: 4 }, () => near(2)),
      // The last ones are held for eight seconds after the last stroke.
      ...Array.from({ length: 4 }, () => near(11.5)),
    ])
    // The finger is what it was.
    expect(keys.notes.every(({ durSec }) => Math.abs(durSec - 0.1 * half) < 1e-9)).toBe(true)
  })

  it('end with the last bar where they would go on for ever: on a bow, on an organ, and where they are held', async () => {
    const play = 'C4:0.5 r:3.5 | E4:0.5 r:3.5'
    const endsOf = async (...given: Parameters<typeof played>): Promise<number[]> =>
      (await played(...given)).keys.notes.map(({ atSec, ringsSec = 0 }) => atSec + ringsSec)
    expect(await endsOf(piece('my-bow', 'bars', play), bowed('whole'))).toEqual([2, 4].map(near))
    expect(await endsOf(piece('organ', 'bars', play))).toEqual([2, 4].map(near))
    const document = piece('organ', 'down', { hold: ['C3'] })
    expect((await played(document)).keys.held[0].ringsSec).toBeUndefined()
  })

  it('die away after the last bar where they do so, also of what can swell and of what was recorded', async () => {
    const play = 'C4:0.5 r:3.5 | E4:0.5 r:3.5'
    // The last is struck after two seconds, and held for eight.
    for (const sound of ['tine-piano', 'pedal-steel', 'my-keys']) {
      const { keys } = await played(piece(sound, 'bars', play), recorded('chords'))
      const { atSec, ringsSec = 0 } = keys.notes[1]
      expect(atSec + ringsSec).toBeCloseTo(10, 9)
    }
  })

  it('are what they were with no pedal, and with one that is off', async () => {
    const [without, off] = await Promise.all([
      played({ ...piece('tine-piano', 'off', both), parts: { keys: 'tine-piano' } }),
      played(piece('tine-piano', 'off', both)),
    ])
    expect(off.keys.notes).toEqual(without.keys.notes)
    expect(off.keys.notes.some((note) => 'ringsSec' in note)).toBe(false)
    expect(off.keys.pedal).toBeUndefined()
  })

  it('end as they are written where the instrument has a pedal of its own', async () => {
    const { keys } = await played(piece('felt-piano', 'bars', both))
    expect(keys.pedal).toBeDefined()
    const [caught, ...others] = keys.notes.slice(4)
    expect(others.every(({ ringsSec }) => ringsSec === undefined)).toBe(true)
    // A short one on the change is held until the pedal is there to hold it.
    const goes = keys.pedal?.find(({ atSec, depth }) => atSec > 2 && depth === 1)
    expect(caught.atSec + (caught.ringsSec ?? 0)).toBeGreaterThan(goes?.atSec ?? Infinity)
    expect(caught.ringsSec).toBeLessThan(0.25)
  })

  it('are held for a change of such a pedal until their key is struck again', async () => {
    const play = 'C3:0.1 r:0.1 [C3 G3]:0.06 r:3.74 | C3:0.1 r:0.1 G3:0.06 r:3.74'
    const { keys } = await played({ ...piece('felt-piano', 'bars', play), feel: STRICT })
    // The pedal is down after 0.15 s, and holds a note a moment later. No other key ends one.
    const until = keys.notes.map(({ atSec, durSec, ringsSec = durSec }) => atSec + ringsSec)
    expect(until).toEqual([0.1, 0.16, 0.16, 2.16, 2.16].map(near))
  })

  it('have their low keys held where such a pedal goes half way up, since it damps all alike', async () => {
    const ringing = async (pedal: JsonValue, low = 'C2'): Promise<(number | undefined)[]> => {
      const sections = { A: { bars: 4, play: { keys: `[${low} C4]:0.2 r:3.8 | r | r | r` } } }
      const { keys } = await played({ ...piece('felt-piano', pedal, ''), sections })
      return keys.notes.map(({ ringsSec }) => ringsSec)
    }
    // Twice half way up for a quarter of a second, and then all the way.
    const halfWayUp: JsonValue = [
      ...[
        [0, 1],
        [4, 0.5],
        [4.5, 1],
        [8, 0.5],
        [8.5, 1],
      ],
      [12, 0],
    ]
    expect(await ringing(halfWayUp)).toEqual([near(6), undefined])
    // With no way up it is the pedal that holds them, and with none at all nothing does.
    expect(
      await ringing([
        [0, 1],
        [12, 0],
      ]),
    ).toEqual([undefined, undefined])
    // One that has ended before that is let go as it is written.
    expect(
      await ringing([
        [0, 1],
        [4, 'change'],
        [8, 0.5],
        [8.5, 1],
      ]),
    ).toEqual([undefined, undefined])
    // The lowest would go on for a minute. It is let go with all that is struck last.
    expect(await ringing({ change: 'down', depth: 0.5 }, 'A0')).toEqual([near(8), undefined])
  })

  it('are held for it no longer than to the start of the next round, where that strikes their key', async () => {
    const { keys } = await played({
      ...{ feel: STRICT, loop: true, parts: { keys: { sound: 'felt-piano', pedal: [0, 3.69] } } },
      sections: { A: { bars: 1, play: { keys: 'C3:0.05 r:3.64 C3:0.05 r:0.26' } } },
    })
    // Struck 155 ms before the end. The pedal is down 5 ms before it, and would have it for 10 more.
    expect(keys.notes.map(({ ringsSec }) => ringsSec)).toEqual([0.16, 0.155].map(near))
  })

  it('are left alone where a pedal can do nothing: a kit, a recording that is held or cut, a bow that goes on', async () => {
    const drums = await played({
      parts: { keys: { sound: 'drum-kit', pedal: 'down' } },
      sections: { A: { bars, play: { keys: { steps: { kick: 'x...x...x...x...' } } } } },
    })
    expect(drums.keys.notes.some((note) => 'ringsSec' in note)).toBe(false)
    expect(drums.keys.pedal).toBeUndefined()
    const rain = recording('rain', { seconds: 3, loop: 'bed' })
    const held = await played(piece('rain', 'down', { hold: true }), rain)
    expect(held.keys.held.some((note) => 'ringsSec' in note)).toBe(false)
    expect(held.keys.pedal).toBeUndefined()
    const loop = { tempo: 120, beats: 8, seconds: 4, hits: true }
    const cut = await played(
      piece('break', 'down', { cut: '4-6 0-2' }),
      recording('break', { seconds: 4, loop }),
    )
    expect(cut.keys.notes.length).toBeGreaterThan(0)
    expect(cut.keys.notes.some((note) => 'ringsSec' in note)).toBe(false)
    expect(cut.keys.pedal).toBeUndefined()
    const slurred = await played(
      piece('my-bow', 'down', { notes: 'C4:1 D4:1 E4:1 F4:1 | G4:1 r:3', hold: 1.04 }),
      bowed('struck'),
    )
    const goOn = slurred.keys.notes.filter(({ goesOn }) => goesOn)
    expect(goOn.length).toBeGreaterThan(0)
    expect(goOn.every(({ ringsSec }) => ringsSec === undefined)).toBe(true)
    expect(slurred.keys.notes.at(-1)?.ringsSec).toBeCloseTo(2, 1)
  })

  it('are no longer than a recording that is played by notes', async () => {
    const bell = recording('bell', { seconds: 1.5, note: 60 })
    const { keys } = await played(piece('bell', 'down', 'C4:0.5 r:3.5 | C5:0.5 r:3.5'), bell)
    // An octave up it is over in half of the time.
    expect(keys.notes.map(({ ringsSec }) => ringsSec)).toEqual([1.5, 0.75])
  })

  it('have the voices of their instrument, and its release: no sooner than a damper, and as others begin', async () => {
    const stringsAt = async (release: number): Promise<Partial<Strings>> => {
      const document = piece('tine-piano', 'down', both)
      const parts = { keys: { sound: 'tine-piano', params: { release } } }
      return stringsOf((await pieceOf({ ...document, parts })).parts[0].sound)
    }
    expect(await stringsAt(0.03)).toEqual({ voices: 20, endsSec: 0.08, undamped: false })
    expect(await stringsAt(0.25)).toMatchObject({ endsSec: 0.25 })
    expect(await stringsAt(3)).toMatchObject({ endsSec: 0.5 })
  })

  it('ring over the end of a loop into its next round, where no note is the last', async () => {
    const endsWith = async (pedal: JsonValue): Promise<number[]> => {
      const { keys } = await played({ ...piece('tine-piano', pedal, both), loop: true })
      return keys.notes.map(({ atSec, ringsSec = 0 }) => atSec + ringsSec)
    }
    expect(await endsWith('bars')).toEqual([2, 2, 2, 2, 4, 4, 4, 4].map(near))
    // Each key is struck again two seconds later, and nothing else ends it.
    const again = [2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5]
    expect(await endsWith([[0, 1]])).toEqual(again.map(near))
  })

  it('go round in a loop where they are held all through it, and have no end to ring over', async () => {
    const sections = { A: { bars: 1, play: { keys: { hold: ['C3'] } } } }
    const { keys } = await played({ ...piece('organ', 'bars', ''), sections, loop: true })
    expect(keys.held).toMatchObject([{ atSec: 0, durSec: 2, round: true }])
    expect(keys.held[0].ringsSec).toBeUndefined()
  })

  it('count as sounding for as long as they ring', async () => {
    const document = { ...piece('tine-piano', 'down', 'C3:0.1 | r'), loop: false }
    const { keys } = await played(document)
    // Struck at 0, and held for eight seconds.
    expect(stretchesOf(keys, 1000)[0].frames).toBe(8000)
  })

  it('are held longer as well, where an instrument holds them', async () => {
    const sections = {
      A: { bars: 1, play: { keys: { hold: ['C3', 'G3'] } } },
      B: { bars: 1, play: { keys: { hold: ['F3'] } } },
    }
    const { keys } = await played({ ...piece('organ', [[0, 1]], ''), sections, form: 'A B' })
    const ends = keys.held.map(({ atSec, ringsSec = 0 }) => atSec + ringsSec)
    expect(ends[0]).toBeGreaterThan(2)
    expect(ends[1]).toBeGreaterThan(2)
  })
})

describe('the top of a keyboard', () => {
  const document: JsonObject = {
    parts: { keys: { sound: 'my-keys', pedal: 'bars' } },
    sections: { A: { bars: 2, play: { keys: '[F#6 G6]:0.1 | C3:4' } } },
  }
  /** Until when each of the two rings. The pedal is changed at two seconds. */
  const ringing = async (role: PartSound['role']): Promise<number[]> =>
    (await played(document, recorded(role))).keys.notes
      .slice(0, 2)
      .map(({ atSec, durSec, ringsSec = durSec }) => atSec + ringsSec)

  it('has no dampers over F sharp 6 where it was recorded from keys', async () => {
    const [last, first] = await ringing('chords')
    expect(last).toBeCloseTo(2, 9)
    expect(first).toBeGreaterThan(3)
  })

  it('is damped in any other instrument', async () => {
    expect(await ringing('lead')).toEqual([2, 2].map(near))
  })
})

describe('what an instrument is given', () => {
  const TWO_BARS = 'C3:1 E3:1 G3:1 C4:1 | C3:1 E3:1 G3:1 C4:1'
  const workOf = async (part: JsonObject, more: JsonObject = {}): Promise<readonly Work[]> => {
    const piece = await pieceOf({
      ...{ feel: STRICT, parts: { keys: { sound: 'felt-piano', ...part } } },
      sections: { A: { bars: 2, play: { keys: TWO_BARS } } },
      ...more,
    })
    return prepare(piece, 1000).parts[0].work
  }
  const jobOf = async (...asked: Parameters<typeof workOf>): Promise<StretchJob> =>
    (await workOf(...asked))[0].job()
  /** Where the pedal of an instrument is at each of these seconds. */
  const sustains = ({ moves }: StretchJob, ...seconds: readonly number[]): number[] => {
    const lanes = moves.filter(
      ({ device, param }) => device === 'instrument' && param === 'sustain',
    )
    expect(lanes).toHaveLength(1)
    const lane = new ParamLane({ breakpoints: lanes[0].points, defaultValue: NaN })
    return seconds.map((sec) => lane.valueAt(sec))
  }

  it('is the course of the foot, where it has a pedal of its own', async () => {
    const job = await jobOf({ pedal: 'bars' })
    expect(sustains(job, 0.05, 1, 1.9, 2.05, 3)).toEqual([0, 1, 1, 0, 1])
    // Nobody hears it come up after the last note, which dies away by itself.
    expect(sustains(job, 60)).toEqual([1])
  })

  it('is a pedal half down that has the middle of its keys ring for as long as another has it', async () => {
    const job = await jobOf({
      pedal: [
        [0, 0.5],
        [4, 0],
      ],
    })
    const [half, up] = sustains(job, 1, 3)
    // Its dampers take 0.32 s for 60 dB, and half of its pedal takes them off the strings evenly.
    // A note is heard until it has fallen by 20.
    const strings: Strings = { voices: 1, endsSec: 0, undamped: false, lengthOf: () => Infinity }
    const [middle, pedal] = [
      { atSec: 0, durSec: 0, note: 60 },
      { atSec: 0, depth: 0.5 },
    ]
    const [rings] = ringsOf([middle], [pedal], strings)
    expect(0.32 / (1 - 2 * half)).toBeCloseTo(0.32 + 3 * rings, 6)
    expect(up).toBe(0)
  })

  describe('in a piece that loops', () => {
    /** Where that pedal is at each of these seconds. A round is four long, and what plays begins with it. */
    const inRound = async (part: JsonObject, more: JsonObject, seconds: readonly number[]) =>
      sustains(await jobOf(part, { loop: true, ...more }), ...seconds)
    const between = [0.2, 0.7, 1.2, 1.9]

    it('is that course to the end of a round, where it comes up with the next', async () => {
      const seconds = [0.05, ...between, 2.05, ...between.map((sec) => sec + 2), 4.05, 4.2]
      const [up, down] = [0, 1]
      expect(await inRound({ pedal: 'bars' }, {}, seconds)).toEqual([
        ...[up, down, down, down, down],
        ...[up, down, down, down, down],
        ...[up, down],
      ])
    })

    it('is that pedal as it is set, to the end of a round that has no foot on it', async () => {
      const play = { keys: 'C3:1 E3:1 G3:1 C4:1' }
      const sections = {
        A: { bars: 1, play, pedal: { keys: [[0, 1]] } },
        B: { bars: 1, play },
      }
      const more = { sections, form: 'A B' }
      const seconds = [1, 1.9, ...between.map((sec) => sec + 2)]
      expect(await inRound({ params: { sustain: 0.3 } }, more, seconds)).toEqual([
        ...[1, 1],
        ...[0.3, 0.3, 0.3, 0.3],
      ])
    })
  })

  it('is its pedal as it is set and moved wherever no foot is on it', async () => {
    const play = { keys: 'C3:1 E3:1 G3:1 C4:1' }
    const sections = {
      A: { bars: 1, play, pedal: { keys: 'down' } },
      B: { bars: 1, play },
      C: { bars: 1, play, moves: { 'keys.sustain': [0.2, 0.4] } },
    }
    const job = await jobOf({ params: { sustain: 0.3 } }, { sections, form: 'B A B C A' })
    expect(sustains(job, 1, 3, 5, 9)).toEqual([0.3, 1, 0.3, 1])
    // It gets to its last value a moment before the end of its section.
    expect(sustains(job, 6.5)[0]).toBeCloseTo(0.25, 2)
    expect(sustains(job, 7.9)[0]).toBeCloseTo(0.39, 2)
  })

  it('ends no note faster than a damper does, where it has none of its own', async () => {
    const releaseOf = async (part: JsonObject): Promise<number | undefined> =>
      (await jobOf(part)).patch.instrument?.params?.release
    const short = { sound: 'tine-piano', params: { release: 0.03 } }
    expect(await releaseOf(short)).toBe(0.03)
    expect(await releaseOf({ ...short, pedal: 'bars' })).toBe(0.08)
    expect(await releaseOf({ ...short, params: { release: 0.5 }, pedal: 'bars' })).toBe(0.5)
    expect(await releaseOf({ sound: 'tine-piano', preset: 'Short tines', pedal: 'bars' })).toBe(
      0.08,
    )
  })

  it('is what it was before there was a pedal, where that is off', async () => {
    const keysOf = async (part: JsonObject): Promise<string[]> =>
      (await workOf(part)).map((work) => work.key)
    for (const sound of ['felt-piano', 'tine-piano']) {
      expect(await keysOf({ sound, pedal: 'off' })).toEqual(await keysOf({ sound }))
      expect(await keysOf({ sound, pedal: 'down' })).not.toEqual(await keysOf({ sound }))
    }
  })
})
