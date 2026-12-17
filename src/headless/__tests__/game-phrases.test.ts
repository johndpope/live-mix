// Where a piece is cut for a game. Nothing is made into sound here: these are
// the notes of each phrase, in seconds from where it begins. Each section
// below is one bar at 120, which is two seconds.

import { describe, expect, it } from 'vitest'

import { type JsonObject } from '../../core/json'
import { planMusic, type PlannedMusic, type PlannedPhrase, soundOf } from '../game/phrases'
import { perform } from '../piece/perform'
import { SOUNDS } from './game-support'
import { pieceOf, STRICT } from './piece-support'

const planOf = async (document: JsonObject): Promise<PlannedMusic> =>
  planMusic(await pieceOf({ feel: STRICT, parts: { bell: 'bell' }, ...document }, ...SOUNDS))

/** When each note of a phrase begins, and which it is. */
const notesOf = ({ parts }: PlannedPhrase): number[][] =>
  parts.flatMap(({ notes }) =>
    notes.map(({ atSec, note }) => [Math.round(atSec * 1000) / 1000, note]),
  )

/** Whether two phrases are one sound. */
const isSame = (plan: PlannedMusic, a: number, b: number): boolean => {
  const [first, second] = [a, b].map((index) => {
    const phrase = plan.phrases[index]
    return soundOf(phrase, phrase.parts, plan)
  })
  return first === second
}

describe('a phrase', () => {
  it('has the notes that begin in its section, and is as long as that', async () => {
    const { phrases, seconds } = await planOf({
      sections: {
        a: { bars: 1, play: { bell: 'C5:2 r:1 E5:1' } },
        b: { bars: 1, play: { bell: 'r:1 G5:3' } },
      },
      form: 'a b',
    })
    expect(phrases.map(({ place, seconds: lasts }) => [place.section.name, lasts])).toEqual([
      ['a', 2],
      ['b', 2],
    ])
    expect(seconds).toBe(4)
    expect(phrases.map(notesOf)).toEqual([
      [
        [0, 72],
        [1.5, 76],
      ],
      [[0.5, 79]],
    ])
  })

  it('ends with the pickup of the next, and the last one with that of the first', async () => {
    const { phrases } = await planOf({
      sections: {
        a: {
          bars: 1,
          pickup: 1,
          play: {
            bell: [
              [-1, 1, 'G4'],
              [0, 1, 'C5'],
            ],
          },
        },
        b: {
          bars: 1,
          pickup: 0.5,
          play: {
            bell: [
              [-0.5, 0.5, 'B4'],
              [0, 1, 'D5'],
            ],
          },
        },
      },
      form: 'a b',
    })
    expect(phrases.map(({ seconds }) => seconds)).toEqual([2, 2])
    expect(phrases.map(notesOf)).toEqual([
      [
        [0, 72],
        [1.75, 71],
      ],
      [
        [0, 74],
        [1.5, 67],
      ],
    ])
  })

  it('begins on its first note where a hand strikes that before its time', async () => {
    const { phrases } = await planOf({
      feel: { ...STRICT, late: -40 },
      sections: {
        a: { bars: 1, play: { bell: 'C5:4' } },
        b: { bars: 1, play: { bell: 'D5:2 E5:2' } },
      },
      form: 'a b',
    })
    expect(notesOf(phrases[1])).toEqual([
      [0, 74],
      [0.96, 76],
    ])
  })

  it('has its share of what is held through several', async () => {
    const { phrases } = await planOf({
      parts: { bell: 'bell', keys: 'organ' },
      sections: {
        a: { bars: 1, play: { bell: 'C5:4', keys: { hold: ['C3', 'G3'] } } },
        b: { bars: 1, play: { bell: 'D5:4', keys: { hold: ['C3', 'G3'] } } },
        c: { bars: 1, play: { bell: 'E5:4', keys: { hold: ['F3'] } } },
      },
      form: 'a b c',
    })
    const keys = phrases.map(({ parts }) => parts.find(({ part }) => part.name === 'keys'))
    expect(keys.map((each) => each?.held.map(({ note }) => note))).toEqual([[], [], [53]])
    const shares = keys.map((each) => each?.shares ?? [])
    expect(shares.map((each) => each.map(({ fromSec, goesOn }) => [fromSec, goesOn]))).toEqual([
      [[0, true]],
      [[2, false]],
      [],
    ])
    // It is one sound, so both have a share of the same.
    expect(shares[1][0].span).toBe(shares[0][0].span)
    expect(shares[0][0].span.held.map(({ note }) => note)).toEqual([48, 55])
  })
})

describe('a phrase with a foot on the pedal', () => {
  const sections = {
    a: { bars: 1, play: { keys: 'C4:2 E4:2' } },
    b: { bars: 1, play: { keys: 'D4:1 F4:1 r:2' } },
  }
  const parts = { keys: { sound: 'tine-piano', pedal: 'bars' } }

  it('has a note end when it did, also where a hand strikes it before its time', async () => {
    const plan = await planOf({ feel: { ...STRICT, late: -40 }, parts, sections, form: 'a b a' })
    const early = plan.played[0].notes.find(({ note }) => note === 62)
    const [placed] = plan.phrases[1].parts[0].notes
    expect(early?.atSec).toBeCloseTo(1.96, 6)
    expect(placed).toMatchObject({ note: 62, atSec: 0 })
    // It rings until the next bar begins, where the foot goes with the hand.
    expect(2 + (placed.ringsSec ?? 0)).toBeCloseTo(3.96, 6)
  })

  it('has the pedal come up where a round begins, once the one before was over', async () => {
    const footOf = async (loop: boolean) => {
      const down = { keys: { sound: 'tine-piano', pedal: 'down' } }
      const { played } = await planOf({ parts: down, sections, form: 'a b', loop })
      return played[0]
    }
    const ended = await footOf(false)
    expect(ended.pedal?.map(({ depth }) => depth)).toEqual([0, 1])
    // Nothing of a round is heard over the start of the next: each note rings for as long as is left.
    expect(ended.notes.map(({ atSec, ringsSec }) => atSec + (ringsSec ?? 0))).toEqual([4, 4, 4, 4])
    // One that loops goes on, up to where the same key is struck again.
    const goesOn = await footOf(true)
    expect(goesOn.pedal).toEqual([{ atSec: 0, depth: 1 }])
    expect(goesOn.notes.map(({ ringsSec }) => ringsSec)).toEqual([4, 4, 4, 4])
  })
})

describe('a piece that a hand plays', () => {
  it('slows down at the end of no round, whether or not it says that it goes round', async () => {
    const lasts = async (more: JsonObject): Promise<readonly number[]> => {
      const line = 'C5:1 D5:1 E5:1 F5:1 | G5:1 F5:1 E5:1 D5:1 | E5:1 D5:1 C5:1 B4:1 | C5:4'
      const { phrases } = await planOf({
        ...{ parts: { keys: { sound: 'felt-piano', role: 'lead' } }, performing: true, ...more },
        sections: { a: { bars: 4, play: { keys: line } }, b: { bars: 4, play: { keys: line } } },
        form: 'a b',
      })
      return phrases.map(({ seconds }) => seconds)
    }
    const [first, last] = await lasts({ loop: true })
    expect(first).toBeCloseTo(last, 9)
    expect(await lasts({})).toEqual([first, last])
  })
})

describe('a section that comes again', () => {
  it('is the same sound, also under another name', async () => {
    const plan = await planOf({
      sections: {
        a: { bars: 1, play: { bell: 'C5:2 E5:2' } },
        b: { bars: 1, play: { bell: 'D5:4' } },
        again: { like: 'a' },
        other: { like: 'a', play: { bell: 'C5:2 F5:2' } },
      },
      form: 'a b again other a',
    })
    expect(plan.phrases.map(({ section }) => section)).toEqual(['a', 'b', 'again', 'other', 'a'])
    expect(isSame(plan, 0, 2)).toBe(true)
    expect(isSame(plan, 0, 4)).toBe(true)
    expect(isSame(plan, 0, 1)).toBe(false)
    expect(isSame(plan, 0, 3)).toBe(false)
  })

  it('is played as it was the first time, by a hand and in its chords', async () => {
    const document = {
      ...{ feel: { loose: 1, touch: 1, shape: 1 }, parts: { keys: 'organ' } },
      sections: {
        a: { bars: 2, chords: 'Cmaj7 | Am7', play: { keys: { follow: 'chords' } } },
        // From here the nearest way to play the first of them is another one than at the start.
        b: { bars: 1, chords: 'Bbmaj7', play: { keys: { follow: 'chords' } } },
      },
      form: 'a b a',
    }
    const plan = await planOf(document)
    expect(notesOf(plan.phrases[0]).length).toBeGreaterThan(4)
    expect(notesOf(plan.phrases[2])).toEqual(notesOf(plan.phrases[0]))
    expect(isSame(plan, 0, 2)).toBe(true)
  })

  it('is another sound where something that was held before it goes on', async () => {
    const plan = await planOf({
      parts: { keys: 'organ' },
      sections: {
        a: { bars: 1, play: { keys: { hold: ['C3'] } } },
        b: { bars: 1, play: { keys: { hold: ['F3'] } } },
      },
      form: 'a a b a',
    })
    // The first is struck and goes on, the second only goes on, and the last is struck and ends.
    expect(isSame(plan, 0, 1)).toBe(false)
    expect(isSame(plan, 0, 3)).toBe(false)
  })

  it('is another sound where a note in it is struck harder', async () => {
    const plan = await planOf({
      parts: {
        bell: {
          sound: 'bell',
          moves: {
            dynamics: [
              [12, 80],
              [16, 81],
            ],
          },
        },
      },
      sections: {
        a: { bars: 1, play: { bell: 'C5:2 E5:2' } },
        b: { bars: 1, play: { bell: 'D5:4' } },
      },
      form: 'a b a b a',
    })
    // The same notes at the same times, and the last time they come by a unit harder.
    expect(notesOf(plan.phrases[4])).toEqual(notesOf(plan.phrases[0]))
    expect(isSame(plan, 0, 2)).toBe(true)
    expect(isSame(plan, 0, 4)).toBe(false)
  })

  it('is another sound where what is held in it is struck harder', async () => {
    const piece = await pieceOf({
      parts: { keys: 'organ' },
      sections: {
        a: { bars: 1, play: { keys: { hold: ['C3'] } } },
        rest: { bars: 1, play: {} },
        b: { bars: 1, play: { keys: { hold: ['C3', 'G3'] } } },
      },
      form: 'a rest a rest a rest b a rest b a',
    })
    const plan = await planMusic(piece, (its, timeline) =>
      perform(its, timeline).map((each) => ({
        ...each,
        held: each.held.map((one, n) => ({ ...one, gain: n < 2 ? 0.5 : (n + 1) / 10 })),
      })),
    )
    const alike = await planMusic(piece)
    expect(isSame(plan, 0, 2)).toBe(true)
    // By itself, and where it goes on from the section before it.
    for (const [first, second] of [
      [0, 4],
      [7, 10],
    ]) {
      expect(isSame(alike, first, second)).toBe(true)
      expect(isSame(plan, first, second)).toBe(false)
    }
  })
})
