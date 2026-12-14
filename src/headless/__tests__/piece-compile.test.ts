// The score a piece is mixed by: where each sound lies on its track, and what
// moves.

import { describe, expect, it } from 'vitest'

import { type JsonObject } from '../../core/json'
import { validateScore } from '../../score/schema'
import { type PlacedSound, scoreOf, type SetPart, type Window } from '../piece/compile'
import { type Piece } from '../piece/format'
import { coursesOf } from '../piece/lanes'
import { STOCK_DEVICES } from '../piece/sounds'
import { Timeline } from '../piece/timeline'
import { pieceOf } from './piece-support'

const RATE = 1000

/** The score of a piece whose parts play `sounds`, each with a gain of a half. */
async function compiled(
  document: JsonObject,
  sounds: Readonly<Record<string, readonly PlacedSound[]>>,
  window: Omit<Window, 'sampleRate'> = { from: 0, frames: 4 * RATE },
) {
  const piece: Piece = await pieceOf(document)
  const parts = piece.parts.map((part): SetPart => ({
    ...{ part, gain: 0.5, strokes: [], sounds: sounds[part.name] ?? [] },
    wet: new Map([...part.sends.keys()].map((space) => [space, 2])),
  }))
  const courses = coursesOf(piece, new Timeline(piece.form, piece.loop), STOCK_DEVICES)
  const score = scoreOf(piece, parts, piece.spaces, courses, { sampleRate: RATE, ...window })
  expect(validateScore(score)).toEqual([])
  return score
}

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
        parts: { organ: { sound: 'organ', send: { hall: -12 } } },
        spaces: { hall: 'hall-reverb' },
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
    const lanes = score.lanes.map(({ target, breakpoints }) => ({
      on: target.kind === 'strip' ? `${target.owner} ${target.param}` : `${target.device}`,
      from: breakpoints[0].value,
      to: breakpoints[breakpoints.length - 1].value,
    }))
    expect(lanes.map(({ on }) => on).sort()).toEqual(
      [
        'part:organ level',
        'part:organ pan',
        'space:hall level',
        'device:hall:0',
        'device:mix:0',
      ].sort(),
    )
    // The level of a part moves around where it was put, and that of a space does not.
    const level = (on: string) => lanes.find((lane) => lane.on === on)
    expect(level('part:organ level')?.from).toBeCloseTo(0.05, 6)
    expect(level('part:organ level')?.to).toBeCloseTo(0.5, 6)
    expect(level('space:hall level')?.from).toBeCloseTo(1, 6)
    expect(level('space:hall level')?.to).toBeCloseTo(0.1, 6)
  })
})
