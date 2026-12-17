// What a player makes of a piece, whoever that player is: here a few made up for a test.

import { beforeEach, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { coursesOf } from '../piece/lanes'
import { timelineOf } from '../piece/clock'
import { type Piece, type RecordedSound } from '../piece/format'
import { perform, type PlayedPart } from '../piece/perform'
import { SHORTEST_SEC } from '../piece/slurs'
import { STOCK_DEVICES } from '../piece/sounds'
import * as player from '../music/performing'
import { bowed, pieceOf, recording, STRICT } from './piece-support'

vi.mock('../music/performing', { spy: true })

/** Two parts over two sections, the second of them at another tempo. */
const TWO: JsonObject = {
  ...{ feel: STRICT, key: 'A minor', seed: 7 },
  parts: { keys: 'felt-piano', low: { sound: 'organ', role: 'bass' } },
  sections: {
    A: { bars: 2, play: { keys: 'C4:2 E4:2 | G4:4', low: 'C2:4 | G2:4' } },
    B: { bars: 1, tempo: 60, play: { keys: 'A4:4' }, moves: { 'keys.level': [0, -12] } },
  },
  form: 'A B',
}

const playedOf = (piece: Piece): Record<string, PlayedPart> =>
  Object.fromEntries(perform(piece, timelineOf(piece)).map((each) => [each.part.name, each]))

/** Has every document that asks for one played by somebody. */
beforeEach(() => {
  vi.mocked(player.readPerforming).mockImplementation(
    (value, _path, _reader, base) => (value as player.Performing | undefined) ?? base,
  )
  vi.mocked(player.performNotes)
    .mockReset()
    .mockImplementation((notes) => notes)
  vi.mocked(player.bendTempo).mockReset().mockReturnValue([])
})

describe('a piece that asks for no player', () => {
  it('is played as it is written, and nobody is asked', async () => {
    const played = playedOf(await pieceOf(TWO))
    expect(played.keys.notes.map(({ atSec }) => atSec)).toEqual([0, 1, 2, 4])
    expect(player.performNotes).not.toHaveBeenCalled()
    expect(player.bendTempo).not.toHaveBeenCalled()
  })

  it('says so where it asks for something no player knows', async () => {
    vi.mocked(player.readPerforming).mockRestore()
    await expect(pieceOf({ ...TWO, performing: { freely: 1 } })).rejects.toThrow(
      'performing.freely',
    )
  })
})

describe('what a player is given', () => {
  it('is every part by itself, with the whole piece to look at', async () => {
    const parts = {
      ...(TWO.parts as JsonObject),
      low: { sound: 'organ', role: 'bass', performing: { heavy: 1 } },
    }
    const piece = await pieceOf({ ...TWO, parts, performing: { free: 1 } })
    vi.mocked(player.performNotes).mockClear()
    playedOf(piece)
    const asked = vi.mocked(player.performNotes).mock.calls.map(([, context]) => context)
    expect(
      asked.map(({ part, role, instrument, hand, drums }) => [part, role, instrument, hand, drums]),
    ).toEqual([
      ['keys', piece.parts[0].role, piece.parts[0].sound.name, 'piano', false],
      ['low', 'bass', piece.parts[1].sound.name, 'keys', false],
    ])
    expect(asked.map(({ performing }) => performing)).toEqual([{ free: 1 }, { heavy: 1 }])
    const [{ sections, secondsAt, beatAt, seed, loop, key }] = asked
    expect([seed, loop, key]).toEqual([7, false, piece.key])
    expect(sections).toMatchObject([
      { name: 'A', round: 0, beat: 0, beats: 8, beatsPerBar: 4, bpm: [120, 120], steady: false },
      { name: 'B', round: 0, beat: 8, beats: 4, beatsPerBar: 4, bpm: [60, 60], steady: false },
    ])
    expect([secondsAt(9), beatAt(5)]).toEqual([5, 9])
  })

  it('is what the notes say, before the phrase and the section make anything of it', async () => {
    const feel = { ...STRICT, shape: 1 }
    const play = { keys: 'C4:1 E4:1 G4:1 E4:1 | [C4 E4]:4' }
    const sections = { A: { bars: 2, play, moves: { 'keys.dynamics': ['pp', 'ff'] } } }
    const piece = await pieceOf({ ...TWO, feel, performing: {}, sections, form: 'A' })
    playedOf(piece)
    const [notes] = vi.mocked(player.performNotes).mock.lastCall ?? []
    expect(new Set(notes?.map(({ gain }) => gain)).size).toBe(1)
    expect(notes?.map(({ beat, note }) => [beat, note])).toEqual([
      [0, 60],
      [1, 64],
      [2, 67],
      [3, 64],
      [4, 60],
      [4, 64],
    ])
  })
})

describe('what a player is told of each note', () => {
  it('is how hard the document says beside what the feel makes of it, and how many beats it has', async () => {
    const play = { keys: 'C4:1@64 E4:1 G4:2@110 | [C4 E4]:4@20' }
    const feel = { ...STRICT, touch: 1 }
    playedOf(
      await pieceOf({
        ...{ ...TWO, feel, performing: {}, form: 'A' },
        sections: { A: { bars: 2, play } },
      }),
    )
    const [notes = []] = vi.mocked(player.performNotes).mock.lastCall ?? []
    expect(notes.map(({ said = 0, beats }) => [Math.round(127 * said), beats])).toEqual([
      [64, 1],
      [91, 1],
      [110, 2],
      [20, 4],
      [20, 4],
    ])
    expect(notes.every(({ said, gain }) => said !== gain)).toBe(true)
  })

  it('has the phrases of the part in it, but for a sound that grows while it is held', async () => {
    const feel = { ...STRICT, shape: 0.7 }
    const document = {
      ...{ feel, performing: {}, form: 'A' },
      sections: { A: { bars: 1, play: { a: 'C4:2 E4:2' } } },
    }
    const shapeOf = async (sound: string): Promise<number | undefined> => {
      playedOf(await pieceOf({ ...document, parts: { a: sound } }, bowed('struck')))
      return vi.mocked(player.performNotes).mock.lastCall?.[1].shape
    }
    expect(await shapeOf('felt-piano')).toBe(0.7)
    expect(await shapeOf('my-bow')).toBeUndefined()
  })
})

describe('what a player makes of the notes', () => {
  it('is what is played, each in its place', async () => {
    vi.mocked(player.performNotes).mockImplementation((notes) =>
      notes.map((each, n) => ({
        ...each,
        atSec: each.atSec + 0.1 * n - 0.05,
        durSec: each.durSec / 2,
        gain: each.gain / 2,
      })),
    )
    const written = playedOf(await pieceOf(TWO))
    const played = playedOf(await pieceOf({ ...TWO, performing: {} }))
    const of = ({ notes }: PlayedPart, what: 'atSec' | 'durSec' | 'gain' | 'beat'): number[] =>
      notes.map((each) => each[what])
    // Nothing is struck before the piece begins.
    ;[0, 1.05, 2.15, 4.25].forEach((sec, n) =>
      expect(of(played.keys, 'atSec')[n]).toBeCloseTo(sec, 9),
    )
    expect(of(played.keys, 'durSec')).toEqual(of(written.keys, 'durSec').map((sec) => sec / 2))
    expect(of(played.keys, 'gain')).toEqual(of(written.keys, 'gain').map((gain) => gain / 2))
    expect(of(played.keys, 'beat')).toEqual([0, 2, 4, 8])
  })

  it('sounds for a moment at least, however soon it is let go', async () => {
    vi.mocked(player.performNotes).mockImplementation((notes) =>
      notes.map((each) => ({ ...each, durSec: 0 })),
    )
    const { keys } = playedOf(await pieceOf({ ...TWO, performing: {} }))
    expect(keys.notes.map(({ durSec }) => durSec)).toEqual([0, 1, 2, 3].map(() => SHORTEST_SEC))
  })

  it('moves the bow with the note', async () => {
    vi.mocked(player.performNotes).mockImplementation((notes) =>
      notes.map((each) => ({ ...each, atSec: each.atSec + 0.5 })),
    )
    const document = {
      ...{ feel: { ...STRICT, shape: 1 }, parts: { line: 'my-bow' }, form: 'A' },
      sections: { A: { bars: 2, play: { line: 'r:2 C4:2 | D4:4' } } },
    }
    const swellOf = async (more: JsonObject): Promise<number[]> => {
      const played = playedOf(await pieceOf({ ...document, ...more }, bowed('struck')))
      return (played.line.swell ?? []).map(({ timeSec }) => timeSec)
    }
    const [as, moved] = [await swellOf({}), await swellOf({ performing: {} })]
    expect(as.length).toBeGreaterThan(3)
    expect(moved[1] - as[1]).toBeCloseTo(0.5, 2)
  })

  it('is refused where notes are missing', async () => {
    vi.mocked(player.performNotes).mockImplementation((notes) => notes.slice(1))
    const piece = await pieceOf(TWO)
    expect(() =>
      playedOf({
        ...piece,
        parts: piece.parts.map((part) => ({ ...part, performing: player.handOf('piano') })),
      }),
    ).toThrow('4 notes were performed as 3')
  })
})

describe('the beat that a player gives and takes', () => {
  it('is one for all parts, their moves and their sections', async () => {
    vi.mocked(player.bendTempo).mockReturnValue([
      [4, 1],
      [4, 0.5],
    ])
    const piece = await pieceOf({ ...TWO, performing: { free: 1 } })
    const played = playedOf(piece)
    expect(played.keys.notes.map(({ atSec }) => atSec)).toEqual([0, 1, 2, 6])
    expect(played.low.notes.map(({ atSec, durSec }) => [atSec, durSec])).toEqual([
      [0, 2],
      [2, 4],
    ])
    const line = timelineOf(piece)
    expect(line.places.map(({ startSec, endSec }) => [startSec, endSec])).toEqual([
      [0, 6],
      [6, 14],
    ])
    const [course] = coursesOf(piece, line, STOCK_DEVICES)
    const times = course.points.map(({ timeSec }) => timeSec)
    expect(Math.min(...times.filter((sec) => sec > 0))).toBeGreaterThan(5.9)
    expect(Math.max(...times)).toBeGreaterThan(13.9)
  })

  it('is made of what everybody plays as it is written', async () => {
    const piece = await pieceOf({
      ...TWO,
      parts: { ...(TWO.parts as JsonObject), idle: 'organ' },
      performing: { free: 1 },
    })
    timelineOf(piece)
    const [players, { sections, loop, beatAt }] = vi.mocked(player.bendTempo).mock.calls[0]
    const timesOf = (notes: readonly player.StruckAt[]): (number | undefined)[][] =>
      notes.map(({ atSec, beat, beats }) => [atSec, beat, beats])
    expect(
      players.map(({ part, performing, notes }) => [part, performing, timesOf(notes)]),
    ).toEqual([
      [
        ...['keys', { free: 1 }],
        [
          [0, 0, 2],
          [1, 2, 2],
          [2, 4, 4],
          [4, 8, 4],
        ],
      ],
      [
        ...['low', { free: 1 }],
        [
          [0, 0, 4],
          [2, 4, 4],
        ],
      ],
    ])
    expect([sections.length, loop, beatAt(5)]).toEqual([2, false, 9])
  })

  it('is asked for where one part alone is performed, with the others as machines beside it', async () => {
    const parts = { ...(TWO.parts as JsonObject), low: { sound: 'organ', performing: { free: 1 } } }
    timelineOf(await pieceOf({ ...TWO, parts }))
    const [players] = vi.mocked(player.bendTempo).mock.calls[0]
    expect(players.map(({ part, performing }) => [part, performing])).toEqual([
      ['keys', undefined],
      ['low', { free: 1 }],
    ])
  })

  it('is told which notes lead into the section after theirs', async () => {
    const [A] = [(TWO.sections as JsonObject).A as JsonObject]
    const B = { bars: 1, pickup: 1, play: { keys: 'D4:1/2 E4:1/2 | A4:4' } }
    timelineOf(await pieceOf({ ...TWO, sections: { A, B }, performing: { free: 1 } }))
    const [[{ notes }]] = vi.mocked(player.bendTempo).mock.calls[0]
    const pickups = notes.filter(({ pickup }) => pickup === true)
    expect(pickups.map(({ beat, note }) => [beat, note])).toEqual([
      [7, 62],
      [7.5, 64],
    ])
  })

  it.each<[string, JsonObject]>([
    ['whole', { hold: true }],
    ['in pieces', { cut: '0-4' }],
  ])('stays even where a loop plays %s', async (_, play) => {
    vi.mocked(player.bendTempo).mockReturnValue([[0, 0.5]])
    const beat = recording('beat', {
      seconds: 4,
      loop: { tempo: 120, beats: 8, seconds: 4, hits: true },
    })
    const piece = await pieceOf(
      {
        ...{ feel: STRICT, performing: {}, form: 'A B' },
        parts: { keys: 'felt-piano', beat: 'beat' },
        sections: {
          A: { bars: 2, play: { keys: 'C4:4 | E4:4' } },
          B: { bars: 2, play: { keys: 'C4:4 | E4:4', beat: play } },
        },
      },
      beat,
    )
    expect(timelineOf(piece).places.map(({ startSec, endSec }) => endSec - startSec)).toEqual([
      8, 4,
    ])
    const [, { sections }] = vi.mocked(player.bendTempo).mock.calls[0]
    expect(sections.map(({ steady }) => steady)).toEqual([false, true])
  })

  it.each<[string, Partial<RecordedSound>, JsonObject]>([
    ['a bed that keeps no time', { loop: 'bed' }, { hold: true }],
    ['a piece of a sound that is no loop', {}, { cut: '0s-1s' }],
  ])('gives and takes over %s', async (_, plays, play) => {
    vi.mocked(player.bendTempo).mockReturnValue([[0, 0.5]])
    const piece = await pieceOf(
      {
        ...{ feel: STRICT, performing: {}, form: 'A' },
        parts: { keys: 'felt-piano', under: 'under' },
        sections: { A: { bars: 2, play: { keys: 'C4:4 | E4:4', under: play } } },
      },
      recording('under', { seconds: 4, ...plays }),
    )
    expect(timelineOf(piece).seconds).toBe(8)
  })
})
