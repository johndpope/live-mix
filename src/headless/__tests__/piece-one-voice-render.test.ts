// How the joins of a line come out where one player plays it on recordings: for
// how long the note before and the note after are heard at once, how loud it is
// meanwhile, and what of a part sounds the same as where many play it.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { noteFrequency } from '../../dsp/note-frequency'
import { renderMusic } from '../game/music'
import { type PartSound } from '../piece/format'
import { mixOf } from '../piece/mix'
import { type PlayedNote } from '../piece/perform'
import { renderPiece } from '../piece/render'
import { gainOf } from '../piece/series'
import { apart, around, RATE } from './game-support'
import { pieceOf, STRICT } from './piece-support'
import {
  KEYS,
  levelAt,
  type Played,
  played,
  type Recorded,
  soundOf,
  strings,
  toneAt,
} from './shelf-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 60_000 })
beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

/** Every recording of it takes a tenth of a second to come up, as those of a reed do. */
let reed: PartSound
beforeAll(async () => {
  reed = await soundOf(strings({ climb: 0.1 }), 'winds')
})

const byOne: JsonObject = { part: { performing: { bend: 0, close: 0 } } }
const byMany: JsonObject = { part: { performing: { bend: 0, close: 0, solo: false } } }
/** Notes that are far enough apart for one to be told from the other in a few hundredths of a second. */
const LINE = 'C4:1 G4 E4 C5 | G4 C4 G4 E4'
const TIED = { notes: LINE, hold: 1.04 }

/** For how many seconds two notes are heard at once around the join, each within 12 dB of what it is by itself. */
function togetherAt(x: Float32Array, before: PlayedNote, after: PlayedNote): number {
  const [wide, hop] = [0.04, 0.005]
  const heard = ({ note }: PlayedNote, sec: number): number => toneAt(x, note, sec, wide)
  const own = [heard(before, after.atSec - 0.15), heard(after, after.atSec + 0.3)]
  const at = Array.from({ length: 80 }, (_, i) => after.atSec - 0.1 + i * hop)
  return (
    hop *
    at.filter((sec) => heard(before, sec) > own[0] - 12 && heard(after, sec) > own[1] - 12).length
  )
}

/** Each join of a line: how long both are heard, and how far it goes over the louder of the two and under the softer. */
function joinsOf({ left, notes }: Played) {
  return notes.slice(1).map((after, i) => {
    const level = (from: number): number => levelAt(left, after.atSec + from, 0.02)
    const sides = [level(-0.15), level(0.3)]
    const around = Array.from({ length: 30 }, (_, n) => level(-0.05 + n / 100))
    return {
      together: togetherAt(left, notes[i], after),
      over: Math.max(...around) - Math.max(...sides),
      under: Math.min(...sides) - Math.min(...around),
    }
  })
}

/** Tones that no line here has, by which each of three takes of a note is known. */
const MARKS = [96, 100, 103]
/** Strings of which each has three takes that are played in turn. */
const inTurn = (): Recorded[] =>
  MARKS.flatMap((mark, i) =>
    strings({ before: 0, climb: 0.02 }).map(({ note, audio, zone }) => {
      const step = (2 * Math.PI * noteFrequency(mark)) / audio.sampleRate
      const marked = (x: Float32Array): Float32Array =>
        x.map((v, k) => v + 0.02 * Math.sin(step * k))
      return {
        ...{ note, audio: { ...audio, channels: audio.channels.map(marked) } },
        zone: { ...zone, turn: { group: note, position: i + 1, of: MARKS.length } },
      }
    }),
  )
/** Which of its takes each note of a line plays. */
const takesIn = ({ left, notes }: Played): number[] =>
  notes.map(({ note, atSec }) => {
    // A recording that is played higher has its mark higher as well.
    const root = KEYS.reduce((near, key) =>
      Math.abs(key - note) < Math.abs(near - note) ? key : near,
    )
    const levels = MARKS.map((mark) => toneAt(left, mark + note - root, atSec + 0.12, 0.1))
    return levels.indexOf(Math.max(...levels))
  })

/** All that a part plays: how many hands it takes, and how many notes are in them. */
const handsOf = ({ jobs }: Played): number[] =>
  jobs.flatMap(({ hands = [] }) => hands.map(({ notes }) => notes.length))

describe('a line that one player plays on recordings', () => {
  it('has two notes at once for no longer than it takes to go from the one to the other', async () => {
    const [one, many] = [await played(reed, LINE, byOne), await played(reed, LINE, byMany)]
    const joins = joinsOf(one)
    expect(joins).toHaveLength(7)
    for (const { together, over } of joins) {
      expect(together).toBeLessThanOrEqual(0.06)
      expect(over).toBeLessThan(1.5)
    }
    // That is what it was with two players, of whom the one goes on under the other.
    for (const { together } of joinsOf(many)) expect(together).toBeGreaterThan(0.1)
  })

  it('has no hole where its notes are tied', async () => {
    for (const { together, over, under } of joinsOf(await played(reed, TIED, byOne))) {
      expect(together).toBeLessThanOrEqual(0.06)
      expect(over).toBeLessThan(1.5)
      expect(under).toBeLessThan(3)
    }
  })

  it('begins a tied note as every tied one begins, also where the next is struck anew', async () => {
    // The second note is tied to the first, and the last to the third, which is the second again.
    const { jobs } = await played(reed, { notes: 'C4:1 G4 G4 E4', hold: 1.04 }, byOne)
    const [struck, tied, ...others] = jobs.flatMap(({ hands = [] }) => hands)
    expect(others).toEqual([])
    // What is struck begins as its instrument has it, of which its hand says nothing.
    expect(struck.settings?.attack).toBeUndefined()
    expect(struck.notes.map(({ note }) => note)).toEqual([60, 67])
    expect(tied.settings?.attack).toBeGreaterThan(0)
    expect(tied.notes.map(({ note }) => note)).toEqual([67, 64])
  })

  it('plays each of its notes once, in the two hands at most that many play it with', async () => {
    // Tied notes, with a new breath and the same note again among them, and some that are let go early.
    const line = { notes: 'C4:1 G4 G4 E4 | r:1 C5:.5 G4 C4:1 E4', hold: 1.04 }
    for (const play of [LINE, TIED, line]) {
      const one = await played(reed, play, byOne)
      const hands = handsOf(one)
      expect(hands.reduce((sum, count) => sum + count, 0)).toBe(one.notes.length)
      expect(hands).toEqual(handsOf(await played(reed, play, byMany)))
      expect(hands.length).toBeLessThanOrEqual(2)
    }
  })

  it('takes the recordings of a note in turn, also where some of its notes ring on and others do not', async () => {
    const turning = await soundOf(inTurn(), 'winds')
    // A note before a rest goes as its instrument has it, and the one before that goes soon.
    for (const play of [
      'C4:1 C4:.5 r:.5 C4:1 C4 | C4:.5 C4 C4 r:.5 C4:1 C4',
      { notes: LINE, hold: 1.04 },
    ]) {
      const [one, many] = [await played(turning, play, byOne), await played(turning, play, byMany)]
      expect(takesIn(one)).toEqual(takesIn(many))
    }
    expect(takesIn(await played(turning, 'C4:1 C4 C4 C4 | C4 C4:.5 r:.5 C4:2', byOne))).toEqual([
      ...[0, 1, 2, 0, 1, 2, 0],
    ])
  })
})

describe('a line whose recordings come up slowly', () => {
  it('has no deeper hole than where many play it, and has no two notes at once for longer', async () => {
    const slow = await soundOf(strings({ climb: 0.5 }), 'winds')
    const [one, many] = [
      joinsOf(await played(slow, LINE, byOne)),
      joinsOf(await played(slow, LINE, byMany)),
    ]
    expect(one).toHaveLength(7)
    one.forEach(({ together, under }, i) => {
      expect(under).toBeLessThan(Math.max(3, many[i].under + 1))
      expect(together).toBeLessThan(many[i].together + 0.03)
    })
  })
})

describe('what is held beside a line', () => {
  it('rings on under the notes after it for as long as where many play', async () => {
    const play = '[C4 E4]:1 C5:.25 D5 C5 D5 C5:2'
    const ringsAt = async (over: JsonObject): Promise<number[]> => {
      const { left, notes } = await played(reed, play, over)
      const endSec = notes[2].atSec
      return [0.06, 0.1, 0.14, 0.18, 0.22].map((sec) => toneAt(left, 60, endSec + sec, 0.04))
    }
    const [one, many] = [await ringsAt(byOne), await ringsAt(byMany)]
    one.forEach((db, i) => expect(Math.abs(db - many[i])).toBeLessThan(1.5))
  })

  it('goes over into what it is tied to as soon as where many play', async () => {
    // Two chords that are tied to the notes after them, which are let go sooner than a chord is.
    const play = { notes: '[C4 E4]:1 C5:.5 [G4 B4]:.5 C5:.5 E4:1.5', hold: 1.04 }
    const [one, many] = [await played(reed, play, byOne), await played(reed, play, byMany)]
    expect(handsOf(one)).toEqual(handsOf(many))
    const left = one.notes.filter(({ beat, goesOn }) => goesOn && beat < 2)
    expect(left.map(({ note }) => note)).toEqual([60, 64, 72, 67, 71])
    for (const { note, atSec, durSec } of [left[0], left[1], left[3], left[4]]) {
      const goes = ({ left: x }: Played): number => toneAt(x, note, atSec + durSec + 0.12, 0.04)
      expect(Math.abs(goes(one) - goes(many))).toBeLessThan(1.5)
    }
  })
})

describe('what one player and many play the same, sample for sample', () => {
  it.each<[string, Parameters<typeof played>[1]]>([
    ['the chords of a wind', '[C4 E4]:1 [G4 C5] [E4 G4] [C4 E4]'],
    ['a line whose notes are tied', TIED],
  ])('is %s', async (_, play) => {
    const [a, b] = [await played(reed, play, byOne), await played(reed, play, byMany)]
    expect(a.left.some((x) => x !== 0)).toBe(true)
    expect(a.left).toHaveLength(b.left.length)
    expect(a.left.findIndex((x, i) => x !== b.left[i])).toBe(-1)
  })
})

describe('a game that plays the same piece', () => {
  it('has each note go over into the next as the piece has it, round after round, also where that ends', async () => {
    // A phrase begins on its beat, and nothing is heard before: so these recordings begin there too.
    const sound = await soundOf(strings({ before: 0, climb: 0.002 }), 'winds')
    const pieceThat = (loop: boolean) =>
      pieceOf(
        {
          ...{ loop, form: 'a b', feel: STRICT },
          // This hand leaves all of it as it is written, so that both pieces play the same.
          parts: { it: { sound: sound.id, performing: { amount: 0 } } },
          sections: {
            a: { bars: 1, play: { it: 'C4:1 G4 E4 C5' } },
            b: { bars: 1, play: { it: 'G4:1 C4 G4 E4' } },
          },
        },
        sound,
      )
    const run = { sampleRate: RATE, sliceMs: 0 }
    const { prepared, parts } = await renderPiece(await pieceThat(true), run)
    const mix = await mixOf(prepared, parts, run)
    expect(prepared.parts[0].played.notes.every(({ fadeSec }) => fadeSec !== undefined)).toBe(true)
    const roundOf = async (loop: boolean) => {
      const { phrases, fileDb } = await renderMusic(await pieceThat(loop), run)
      return { round: around(phrases, 4 * RATE), fileDb }
    }
    const { round, fileDb } = await roundOf(true)
    expect(apart(round, mix, gainOf(-fileDb))).toBeLessThan(-60)
    // One that ends goes over from its last note into its first as well, where a game plays it.
    expect(apart((await roundOf(false)).round, round)).toBeLessThan(-60)
  })
})
