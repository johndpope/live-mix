// How often a compiled device in an audio context is told where its controls
// are, and lanes that hold thousands of points.

import { describe, expect, it } from 'vitest'
import { type Breakpoint } from '../../core/automation/ParamLane'
import { type PatchDevice } from '../../core/devices/patch'
import { type JsonObject } from '../../core/json'
import { createScore, defaultStrip, masterDestination, type Score } from '../../score/schema'
import { clipOf } from '../piece/chain'
import { tickOf } from '../piece/compile'
import { type Course, coursesOf } from '../piece/lanes'
import { prepare } from '../piece/prepare'
import { STOCK_DEVICES } from '../piece/sounds'
import { type StretchJob } from '../piece/stretch-job'
import { followsSec, tickFor } from '../piece/ticks'
import { Timeline } from '../piece/timeline'
import { bounceOnTime } from '../render'
import { pieceOf } from './piece-support'

const compiled: PatchDevice = { deviceId: 'auto-filter' }
const ofBrowser: PatchDevice = { deviceId: 'filter' }
const course = (roundSec?: number, device = 0): Course => ({
  target: { kind: 'control', of: 'mix', device, control: 'cutoffHz' },
  ...{ base: 1000, points: [] },
  ...(roundSec !== undefined && { roundSec }),
})

/** The usual tick, in seconds. */
const USUAL = 0.05

/**
 * How far a control that is told where a sine is at every tick is off the
 * same one told at every moment, as a share of its width. A device goes there
 * within a few thousandths of a second: as fast as it is far, 5 ms long.
 */
function offBy(hz: number, tickSec: number): number {
  const rate = 24_000
  const wave = (sec: number): number => 0.5 - 0.5 * Math.cos(2 * Math.PI * hz * sec)
  const share = 1 - Math.exp(-1 / (rate * 0.005))
  let [told, even, most] = [0, 0, 0]
  for (let frame = 0; frame < rate * (0.1 + 2 / hz); frame += 1) {
    const sec = frame / rate
    told += share * (wave(Math.floor(sec / tickSec + 1e-9) * tickSec) - told)
    even += share * (wave(sec - tickSec / 2) - even)
    if (sec > 0.1) most = Math.max(most, Math.abs(told - even))
  }
  return most
}

describe('how often a compiled device is told where its controls are', () => {
  it.each([0.1, 0.5, 1, 2, 4, 8, 15, 30])(
    'keeps it within a hundredth of an LFO of %s rounds a second',
    (hz) => {
      expect(offBy(hz, tickFor([compiled], [course(1 / hz)]))).toBeLessThan(0.01)
    },
  )

  it('is no more often than that takes', () => {
    for (const hz of [1, 2, 4, 8]) {
      expect(offBy(hz, 1.25 * tickFor([compiled], [course(1 / hz)]))).toBeGreaterThan(0.012)
    }
  })

  it('is as often as the quickest of them needs, and never more seldom than it was', () => {
    const [slow, quick] = [course(2), course(0.125)]
    expect(tickFor([compiled], [slow, quick])).toBe(tickFor([compiled], [quick]))
    expect(tickFor([compiled], [course(60)])).toBe(USUAL)
  })

  it('is what it was where no LFO moves one of them', () => {
    expect(tickFor([compiled], [])).toBe(USUAL)
    expect(tickFor([compiled], [course()])).toBe(USUAL)
    // A device of the browser follows a lane to the sample, and so does a level.
    expect(tickFor([ofBrowser], [course(0.125)])).toBe(USUAL)
    const level: Course = { ...course(0.125), target: { kind: 'level', of: 'mix' } }
    expect(tickFor([compiled], [level])).toBe(USUAL)
    // What stands elsewhere is left out of the list.
    expect(tickFor([undefined, compiled], [course(0.125, 0)])).toBe(USUAL)
    expect(followsSec(USUAL)).toBe(0.065)
  })

  it('goes by the shortest round there is, at the fastest that the beat goes', async () => {
    const wobble = { lfo: 'sine', from: 300, to: 3000 }
    const roundIn = async (own?: JsonObject, whole?: JsonObject): Promise<number | undefined> => {
      const piece = await pieceOf({
        parts: { keys: { sound: 'dusk', ...(whole && { moves: { cutoff: whole } }) } },
        sections: {
          A: { bars: 1, tempo: [60, 180], play: { keys: 'C4:4' } },
          B: { bars: 1, play: { keys: 'C4:4' }, ...(own && { moves: { 'keys.cutoff': own } }) },
        },
        form: 'A B',
      })
      const [course] = coursesOf(piece, new Timeline(piece.form, false), STOCK_DEVICES)
      return course.roundSec
    }
    // A beat is a third of a second where it goes the fastest, and half of one in the section at 120.
    expect(await roundIn(undefined, { ...wobble, every: 0.5 })).toBeCloseTo(1 / 6, 9)
    expect(await roundIn({ ...wobble, every: 0.5 })).toBeCloseTo(0.25, 9)
    expect(await roundIn({ ...wobble, hz: 20 }, { ...wobble, every: 0.5 })).toBeCloseTo(0.05, 9)
    expect(await roundIn(undefined, { values: [300, 3000] })).toBeUndefined()
  })

  it('looks at the devices of the groups, of the spaces and of the whole', async () => {
    const wobble = { lfo: 'sine', every: 0.5, from: 300, to: 3000 }
    const tick = async (more: JsonObject): Promise<number> => {
      const piece = await pieceOf({
        parts: {
          keys: { sound: 'dusk', effects: ['auto-filter'], group: 'band', send: { hall: -12 } },
        },
        groups: { band: { effects: ['auto-filter'] } },
        spaces: { hall: { device: 'hall-reverb', effects: ['auto-filter'] } },
        mix: { effects: ['auto-filter'] },
        sections: { A: { bars: 1, play: { keys: 'C4:4' }, moves: more } },
      })
      const { groups, spaces, form, mix } = piece
      return tickOf(
        {
          groups: groups.map((group) => ({ group, into: 1, back: { base: 1, points: [] } })),
          ...{ spaces, effects: mix.effects },
        },
        coursesOf(piece, new Timeline(form, false), STOCK_DEVICES),
      )
    }
    const often = tickFor([compiled], [course(0.25)])
    expect(often).toBeLessThan(USUAL)
    for (const name of ['band', 'hall', 'mix']) {
      expect(await tick({ [`${name}.auto-filter.cutoffHz`]: wobble })).toBe(often)
    }
    // A part is made before it comes into the mix.
    expect(await tick({ 'keys.auto-filter.cutoffHz': wobble })).toBe(USUAL)
    expect(await tick({})).toBe(USUAL)
  })

  it('is said of what a part has behind a node of the browser, and only where it is another', async () => {
    const wobble = { lfo: 'sine', every: 0.5, from: 300, to: 3000 }
    const jobOf = async (effects: string[], moves: JsonObject): Promise<StretchJob> => {
      const piece = await pieceOf({
        parts: { keys: { sound: 'dusk', effects, moves } },
        sections: { A: { bars: 1, play: { keys: 'C4:4' } } },
      })
      return prepare(piece, 48_000).parts[0].work[0].job()
    }
    const often = tickFor([compiled], [course(0.25)])
    const moves = { 'auto-filter.cutoffHz': wobble }
    expect((await jobOf(['filter', 'auto-filter'], moves)).tickSec).toBe(often)
    // A sound is kept under all that its job says: one that says nothing new is found where it was.
    expect(await jobOf(['filter', 'auto-filter'], {})).not.toHaveProperty('tickSec')
    expect(await jobOf(['auto-filter', 'filter'], moves)).not.toHaveProperty('tickSec')
  })
})

describe('a lane of thousands of points', () => {
  const RATE = 8000
  const SECONDS = 4
  /** A level that a wave has going to and fro, with a point every two milliseconds. */
  const points: Breakpoint[] = Array.from({ length: 1900 }, (_, index) => ({
    timeSec: index / 500,
    value: 0.5 + 0.4 * Math.sin((2 * Math.PI * index) / 41),
    curve: 'linear',
  }))
  const score: Score = {
    ...createScore({ id: 'steady' }),
    sources: [{ id: 'steady', durationSec: SECONDS }],
    tracks: [
      {
        ...{ kind: 'audio', id: 'steady', name: 'steady', destination: masterDestination() },
        strip: defaultStrip(),
        clips: [clipOf('clip', 'steady', 0, SECONDS)],
      },
    ],
    lanes: [
      {
        id: 'lane',
        target: { kind: 'strip', owner: 'steady', param: 'level' },
        breakpoints: points,
      },
    ],
  }

  it('has what it moves where each of them says, to the last and after it', async () => {
    const steady = new Float32Array(SECONDS * RATE).fill(0.5)
    const { channels } = await bounceOnTime(score, {
      ...{ durationSec: SECONDS, sampleRate: RATE },
      sources: () => ({ channels: [steady], sampleRate: RATE }),
    })
    // After the last point it stands still, which tells what a level of 1 comes to. A clip fades in.
    const [left] = channels
    const full = left[SECONDS * RATE - 100] / points[points.length - 1].value
    const farthest = points.slice(20).reduce((most, { timeSec, value }) => {
      return Math.max(most, Math.abs(left[Math.round(timeSec * RATE)] / full - value))
    }, 0)
    expect(full).toBeGreaterThan(0.1)
    expect(farthest).toBeLessThan(0.001)
  })
})
