// The score a piece is mixed by: where each sound lies on its track, and what
// moves.

import { describe, expect, it } from 'vitest'

import { ParamLane } from '../../core/automation/ParamLane'
import { type JsonObject } from '../../core/json'
import {
  defaultStrip,
  groupDestination,
  masterDestination,
  validateScore,
} from '../../score/schema'
import { type PlacedSound, scoreOf, type SetPart, type Window } from '../piece/compile'
import { type Piece, type PiecePart } from '../piece/format'
import { coursesOf, type Path } from '../piece/lanes'
import { dbOf } from '../piece/series'
import { STOCK_DEVICES } from '../piece/sounds'
import { Timeline } from '../piece/timeline'
import { pieceOf } from './piece-support'

const RATE = 1000

/**
 * The score of a piece whose parts play `sounds`, each with a gain of a half.
 * A part that has none is not in it, unless no part has any. Each group is
 * brought into its effects at four times what its parts come to, and `back` to
 * a fifth.
 */
async function compiled(
  document: JsonObject,
  sounds: Readonly<Record<string, readonly PlacedSound[]>>,
  window: Omit<Window, 'sampleRate'> = { from: 0, frames: 4 * RATE },
  back: Path = { base: 0.2, points: [] },
) {
  const piece: Piece = await pieceOf(document)
  const heard = (part: PiecePart): boolean =>
    Object.keys(sounds).length === 0 || sounds[part.name] !== undefined
  const parts = piece.parts.filter(heard).map((part): SetPart => ({
    ...{ part, gain: 0.5, strokes: [], sounds: sounds[part.name] ?? [] },
    wet: new Map([...part.sends.keys()].map((space) => [space, 2])),
  }))
  const groups = piece.groups
    .filter(({ name }) => parts.some(({ part }) => part.group === name))
    .map((group) => ({ group, into: 4, back }))
  const spaces = piece.spaces.filter(({ name }) => parts.some(({ part }) => part.sends.has(name)))
  const courses = coursesOf(piece, new Timeline(piece.form, piece.loop), STOCK_DEVICES)
  const score = scoreOf({ parts, groups, spaces, effects: piece.mix.effects }, courses, {
    ...{ sampleRate: RATE, ...window },
  })
  expect(validateScore(score)).toEqual([])
  return score
}

/** What moves in a score: what each lane is on, and its values from first to last. */
const moving = ({ lanes }: Awaited<ReturnType<typeof compiled>>): Map<string, number[]> =>
  new Map(
    lanes.map(({ target, breakpoints }) => [
      target.kind === 'strip' ? `${target.owner} ${target.param}` : `${target.device}`,
      breakpoints.map(({ value }) => value),
    ]),
  )

const clips = ({ tracks }: Awaited<ReturnType<typeof compiled>>) =>
  tracks.flatMap((track) =>
    track.kind === 'audio'
      ? track.clips.map(({ sourceId, startSec, offsetSec, durationSec }) => ({
          ...{ sourceId, startSec, offsetSec, durationSec },
        }))
      : [],
  )

const ONE: JsonObject = {
  parts: { organ: 'organ' },
  sections: { A: { bars: 2, play: { organ: 'C4:8' } } },
}

describe('the score of a piece', () => {
  it('has each sound at its place, and one source for two that are the same', async () => {
    const score = await compiled(ONE, {
      organ: [
        { source: 'a', at: 250, frames: 900 },
        { source: 'a', at: 2250, frames: 900 },
      ],
    })
    expect(score.sources).toEqual([{ id: 'a', durationSec: 0.9 }])
    expect(clips(score)).toEqual([
      { sourceId: 'a', startSec: 0.25, offsetSec: 0, durationSec: 0.9 },
      { sourceId: 'a', startSec: 2.25, offsetSec: 0, durationSec: 0.9 },
    ])
  })

  it('has a sound of a piece that loops wherever it is heard in its window', async () => {
    // One round is four seconds. It is taken up a second and a half before one, and half a
    // second is played after it.
    const window = { from: -1500, frames: 6000, lap: 4000 }
    const score = await compiled(
      { ...ONE, loop: true },
      { organ: [{ source: 'a', at: 3000, frames: 2000 }] },
      window,
    )
    expect(clips(score)).toEqual([
      // That of the round before: it goes on over the start.
      { sourceId: 'a', startSec: 0.5, offsetSec: 0, durationSec: 2 },
      { sourceId: 'a', startSec: 4.5, offsetSec: 0, durationSec: 2 },
    ])
    const early = await compiled(
      { ...ONE, loop: true },
      { organ: [{ source: 'a', at: 2000, frames: 2000 }] },
      window,
    )
    expect(clips(early)).toEqual([
      // It had begun half a second before the window did.
      { sourceId: 'a', startSec: 0, offsetSec: 0.5, durationSec: 1.5 },
      { sourceId: 'a', startSec: 3.5, offsetSec: 0, durationSec: 2 },
    ])
  })

  it('leaves out a sound that is over when its window begins', async () => {
    const sounds = [
      { source: 'a', at: 0, frames: 900 },
      { source: 'b', at: 0, frames: 1000 },
      { source: 'c', at: 750, frames: 500 },
    ]
    const score = await compiled(ONE, { organ: sounds }, { from: 1000, frames: 1000 })
    expect(clips(score)).toEqual([
      { sourceId: 'c', startSec: 0, offsetSec: 0.25, durationSec: 0.25 },
    ])
  })

  it('turns a part, its way into a space and the space up by what each was found to need', async () => {
    const { tracks, returns } = await compiled(
      {
        ...ONE,
        parts: { organ: { sound: 'organ', level: -6, pan: 0.5, send: { hall: -12 } } },
        spaces: { hall: { device: 'hall-reverb', level: -3 } },
      },
      {},
    )
    const [{ strip }] = tracks
    expect(strip.level).toBeCloseTo(0.5 * 10 ** (-6 / 20), 6)
    expect(strip.pan).toBe(0.5)
    expect(strip.sends).toEqual([
      { target: returns[0].id, level: expect.closeTo(2 * 10 ** (-12 / 20), 6) as number },
    ])
    expect(returns[0].strip.level).toBeCloseTo(10 ** (-3 / 20), 6)
  })

  it('has a lane for what moves in the mix, and none for what moves in a sound', async () => {
    const score = await compiled(
      {
        parts: { organ: { sound: 'organ', level: -6, send: { hall: -12 } } },
        spaces: { hall: { device: 'hall-reverb', level: -3 } },
        mix: { effects: ['analog-drive'] },
        sections: {
          A: {
            ...{ bars: 2, play: { organ: 'C4:8' } },
            moves: {
              'organ.level': [-20, 0],
              'organ.pan': [-1, 1],
              'organ.tone': [400, 4000],
              'hall.level': [0, -20],
              'hall.midDecay': [1, 4],
              'mix.analog-drive.drive': [0, 12],
            },
          },
        },
      },
      {},
    )
    const lanes = moving(score)
    expect([...lanes.keys()].sort()).toEqual(
      [
        'part:organ level',
        'part:organ pan',
        'space:hall level',
        'device:hall:0',
        'device:mix:0',
      ].sort(),
    )
    // The level of a part moves around where it was put, and that of a space does not. Both count from their own.
    expect([0, -1].map((at) => lanes.get('part:organ level')?.at(at))).toEqual([
      expect.closeTo(0.5 * 10 ** (-26 / 20), 6),
      expect.closeTo(0.5 * 10 ** (-6 / 20), 6),
    ])
    expect([0, -1].map((at) => lanes.get('space:hall level')?.at(at))).toEqual([
      expect.closeTo(10 ** (-3 / 20), 6),
      expect.closeTo(10 ** (-23 / 20), 6),
    ])
  })

  it('has no lane for what moves and is not heard', async () => {
    const moves = {
      ...{ 'idle.level': -6, 'idle.pan': 1, 'hall.level': -6, 'hall.midDecay': 4 },
      ...{ 'air.level': -6, 'air.tape.drive': 1, 'organ.level': -6 },
    }
    const score = await compiled(
      {
        parts: { organ: 'organ', idle: { sound: 'organ', group: 'air', send: 'hall' } },
        groups: { air: { effects: ['tape'] } },
        spaces: { hall: 'hall-reverb' },
        sections: { A: { bars: 2, play: { organ: 'C4:8' }, moves } },
      },
      { organ: [{ source: 'a', at: 0, frames: 100 }] },
    )
    expect([...moving(score).keys()]).toEqual(['part:organ level'])
  })
})

describe('a group in the score of a piece', () => {
  /** Two drums in a group, with a level of their own each, and a pad beside them. */
  const band = (drums: JsonObject, moves: JsonObject = {}): JsonObject => ({
    parts: {
      kick: { sound: 'organ', group: 'drums' },
      snare: { sound: 'organ', group: 'drums', level: -3, send: { hall: -12 } },
      pad: { sound: 'organ', level: -5, send: { hall: -20 } },
    },
    groups: { drums },
    spaces: { hall: 'hall-reverb' },
    sections: {
      A: { bars: 2, play: { kick: 'C4:8', snare: 'C4:8', pad: 'C4:8' }, moves },
    },
  })

  it('takes in the parts that are in it, and goes to the whole', async () => {
    const { tracks, groups, returns } = await compiled(band({ effects: ['tape'], level: -6 }), {})
    const [drums] = groups
    expect(tracks.map(({ destination }) => destination)).toEqual([
      groupDestination(drums.id),
      groupDestination(drums.id),
      masterDestination(),
    ])
    expect(groups.map(({ destination }) => destination)).toEqual([masterDestination()])
    expect(drums.strip.inserts.map(({ deviceId }) => deviceId)).toEqual(['tape'])
    // Its level is on each of its parts, so that the hall has less of them too.
    expect(tracks.map(({ strip }) => dbOf(strip.level / 0.5))).toEqual([
      ...[expect.closeTo(-6, 6), expect.closeTo(-9, 6), expect.closeTo(-5, 6)],
    ])
    expect(tracks.map(({ strip }) => strip.sends)).toEqual([
      [],
      [{ target: returns[0].id, level: expect.closeTo(2 * 10 ** (-12 / 20), 6) as number }],
      [{ target: returns[0].id, level: expect.closeTo(2 * 10 ** (-20 / 20), 6) as number }],
    ])
    // And is taken back for its effects, which have to meet the same whatever it is.
    expect(drums.strip.inputGain).toBeCloseTo(4 * 10 ** (6 / 20), 6)
    expect(drums.strip.level).toBeCloseTo(0.2 * 10 ** (-6 / 20), 6)
  })

  it('is let through as it is where it has no effects', async () => {
    const { tracks, groups } = await compiled(band({ level: -6 }, { 'drums.level': [-12, 0] }), {})
    expect(groups.map(({ strip }) => strip)).toEqual([defaultStrip()])
    expect(dbOf(tracks[0].strip.level / 0.5)).toBeCloseTo(-6, 6)
  })

  it('moves all of its parts and nothing else, and its effects meet the same all the while', async () => {
    const lanes = moving(
      await compiled(
        band(
          { effects: ['ambient-comp'], level: -2 },
          {
            'drums.level': [-20, 0],
            'drums.ambient-comp.threshold': [-10, -30],
            'snare.level': [
              [0, 0],
              [4, -10],
              [8, 0],
            ],
          },
        ),
        {},
      ),
    )
    const on = [...lanes.keys()].sort()
    expect(on).toEqual(
      [
        ...['part:kick level', 'part:snare level', 'group:drums inputGain', 'group:drums level'],
        'device:drums:0',
      ].sort(),
    )
    const db = (name: string, gain: number): number[] =>
      (lanes.get(name) ?? []).map((value) => Math.round(1000 * dbOf(value / gain)) / 1000)
    expect(db('part:kick level', 0.5)).toEqual([-22, -2])
    // Where both move, each counts from where the other has it.
    expect(db('part:snare level', 0.5)).toEqual([-25, expect.closeTo(-25, 1), -5])
    expect(db('group:drums inputGain', 4)).toEqual([22, 2])
    expect(db('group:drums level', 0.2)).toEqual([-22, -2])
  })

  /** When each of what moves in a score has come to where the second section has it, in ms. */
  const there = ({ lanes }: Awaited<ReturnType<typeof compiled>>): Record<string, number> =>
    Object.fromEntries(
      lanes.map(({ target, breakpoints }) => {
        const last = breakpoints[breakpoints.length - 1].value
        const first = breakpoints.find(({ value }) => value === last)?.timeSec ?? NaN
        const name = target.kind === 'strip' ? `${target.owner} ${target.param}` : target.device
        return [name, Math.round(1000 * first)]
      }),
    )

  it('has all that moves wait for a sound that comes late, and a compiled effect there by then', async () => {
    const moves = {
      ...{ 'kick.level': -6, 'drums.level': -6, 'hall.level': -6, 'mix.level': -6 },
      ...{ 'drums.drive': 0.9, 'drums.gainDb': -6, 'drums.threshold': -40, 'mix.gainDb': -6 },
    }
    const kick = { sound: 'organ', send: { hall: -12 } }
    const rest = {
      spaces: { hall: 'ambient-limiter' },
      mix: { effects: ['utility'] },
      form: 'A B',
    }
    const play = { bars: 1, play: { kick: 'C4:4' } }
    const score = await compiled(
      {
        ...rest,
        parts: { kick: { ...kick, group: 'drums' } },
        groups: { drums: { effects: ['tape', 'utility', 'ambient-comp'] } },
        sections: { A: play, B: { like: 'A', moves } },
      },
      {},
    )
    // The second section begins at two seconds. The tape hands a sound on 415 frames late and the
    // limiter 77, of which a second has a thousand here. What is compiled follows within 65 ms,
    // and the utility, a node, at once.
    expect(there(score)).toEqual({
      ...{ 'part:kick level': 2000, 'group:drums inputGain': 2000 },
      ...{ 'device:drums:0': 2000 - 65, 'device:drums:1': 2415, 'device:drums:2': 2415 - 65 },
      ...{ 'group:drums level': 2415, 'space:hall level': 2077 },
      ...{ 'master level': 2415, 'device:mix:0': 2415 },
    })

    // With no group the latest that comes into the whole is what the space gives back.
    const alone = await compiled(
      {
        ...{ ...rest, parts: { kick } },
        sections: { A: play, B: { like: 'A', moves: { 'kick.level': -6, 'mix.level': -6 } } },
      },
      {},
    )
    expect(there(alone)).toEqual({ 'part:kick level': 2000, 'master level': 2077 })
  })

  it.each([
    ['before a compiled effect is on its way', 'ambient-comp', 'makeup', 925, 930],
    ['as a node goes there, which follows at once', 'utility', 'gainDb', 995, 1000],
  ])('is turned down for what a control makes louder %s', async (_, device, control, high, low) => {
    // Three bars of a second each, and it is turned down in the second, in which a control moves.
    const points = [
      { timeSec: 0, value: 0.2 },
      { timeSec: 0.995, value: 0.2 },
      { timeSec: 1, value: 0.1 },
      { timeSec: 1.995, value: 0.1 },
      { timeSec: 2, value: 0.2 },
      { timeSec: 2.995, value: 0.2 },
    ]
    const score = await compiled(
      {
        parts: { kick: { sound: 'organ', group: 'drums' } },
        groups: { drums: { effects: [device] } },
        sections: {
          A: { bars: 1, meter: '2/4', play: { kick: 'C4:2' } },
          B: { like: 'A', moves: { [`drums.${control}`]: 6 } },
        },
        form: 'A B A',
      },
      {},
      { from: 0, frames: 3 * RATE },
      { base: 0.2, points },
    )
    const level = score.lanes.find(({ target }) => target.kind === 'strip')?.breakpoints ?? []
    const at = (ms: number): number =>
      new ParamLane({ breakpoints: level, defaultValue: NaN }).valueAt(ms / 1000)
    expect([0, high, low, 1500, 1995, 2000].map(at)).toEqual(
      [0.2, 0.2, 0.1, 0.1, 0.1, 0.2].map((value) => expect.closeTo(value, 6) as number),
    )
  })
})
