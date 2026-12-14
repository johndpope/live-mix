// What a document says of a recording that is cut, and when each piece of it
// is played. How the pieces are written is in `piece-spans.test.ts`, and how
// they sound in `piece-cuts.test.ts`.

import { describe, expect, it } from 'vitest'
import { type JsonObject, type JsonValue } from '../../core/json'
import { type LoopFacts } from '../../library/fit'
import { issueLine } from '../issues'
import { readKey } from '../music'
import { checkPiece } from '../piece/check'
import { cutInstead, planCut } from '../piece/cut-plan'
import { type PartSound } from '../piece/format'
import { type PlayedPart } from '../piece/perform'
import { stretchesOf } from '../piece/stretches'
import { finderOf, played, recording } from './piece-support'

/** Eight beats in four seconds, at 120 BPM, where a test does not say otherwise. */
const loopOf = (more: Partial<LoopFacts> = {}): LoopFacts => {
  const tempo = more.tempo ?? 120
  return { tempo, beats: 8, seconds: 480 / tempo, hits: true, ...more }
}
const looping = (more?: Partial<LoopFacts>): PartSound => {
  const loop = loopOf(more)
  return recording('break', { seconds: loop.seconds, loop })
}
const BREAK = looping()
const WHISTLE = recording('whistle', { seconds: 20 })

/** A piece at 120 whose one part does this in four bars. */
const song = (play: JsonValue, more: JsonObject = {}, section: JsonObject = {}): JsonObject => ({
  ...{ tempo: 120, parts: { a: BREAK.id } },
  sections: { A: { bars: 4, play: { a: play }, ...section } },
  ...more,
})

async function told(document: JsonObject, sound: PartSound = BREAK): Promise<string[]> {
  const { issues } = await checkPiece({ title: 'A test', ...document }, { finder: finderOf(sound) })
  return issues.map((issue) => `${issue.kind}: ${issueLine(issue)}`)
}

type Heard = [atSec: number, durSec: number, from: number, to: number]

/** What is played of it, in the order it begins. */
const heard = ({ notes }: PlayedPart): Heard[] =>
  notes.flatMap(({ atSec, durSec, cut }) => (cut ? [[atSec, durSec, cut.from, cut.to]] : []))

const performed = async (document: JsonObject, sound: PartSound = BREAK): Promise<PlayedPart> =>
  (await played(document, sound)).a

describe('a recording that is cut', () => {
  it('is said short where there is nothing but its pieces to say', async () => {
    const pieces: Heard[] = [
      [0, 2, 4, 8],
      [2, 2, 4, 0],
      [4, 4, 0, 8],
    ]
    const written = '4-8 | 4-0 | 0-8'
    for (const play of [written, { cut: written }, [written]]) {
      expect(heard(await performed(song(play)))).toEqual(pieces)
    }
  })

  it('has its beats told apart from notes by the loop that is played', async () => {
    expect(heard(await performed(song('r 0:2 4')))[0]).toEqual([0.5, 1, 0, 2])
    expect(heard(await performed(song('0 - 2 r:2')))[0]).toEqual([0, 1, 0, 2])
    // To a loop a note is nothing, and any other recording has no beats.
    expect(heard(await performed(song('C4')))).toEqual([])
    const whistle = { parts: { a: 'whistle' } }
    expect(heard(await performed(song('60 62:2', whistle), WHISTLE))).toEqual([])
  })

  it.each<[string, JsonValue, string]>([
    [
      'how fast it runs',
      { cut: '0-4', speed: 9 },
      'wrong: sections.A.play.a.speed: is 9, and the speed it runs at, 1 for its own, goes from 0.25 to 4',
    ],
    [
      'how far it is moved',
      { cut: '0-4 4-8 0-8', semitones: -12 },
      'wrong: sections.A.play.a.semitones: is -12, and the semitones to move it by goes from -7 to 7',
    ],
    [
      'anything else',
      { cut: '0-4 4-8 0-8', stretch: 2 },
      'wrong: sections.A.play.a.stretch: there is no "stretch" here, where cut, speed, semitones, at and velocity can stand',
    ],
    [
      'a tempo that a loop cannot keep to',
      '0-8',
      'wrong: sections.A.play.a: "break" is a loop, which keeps one tempo, and here it goes from 120 to 130',
    ],
    [
      'what goes past the end of the section',
      { cut: '0-4 4-8', at: 12 },
      'mended: sections.A.play.a: goes on past the end of the section, where it is cut off after 16 beats',
    ],
    [
      'a piece in more than one word',
      { cut: '0 - 2 r:2' },
      'mended: sections.A.play.a.cut: "0 - 2" was read as 0-2, from one place to the other: a rest is written r',
    ],
    [
      'one that goes past the end of the loop',
      '6-10',
      'mended: sections.A.play.a: "6-10" goes past the end of "break", which holds 8 beats, and goes round there',
    ],
  ])('is told what is wrong about %s', async (_, play, said) => {
    const section: JsonObject = said.includes('tempo') ? { tempo: [120, 130] } : {}
    expect(await told(song(play, {}, section))).toContain(said)
  })

  it('is told that an instrument is none', async () => {
    expect(await told(song({ cut: '0-4' }, { parts: { a: 'felt-piano' } }))).toContain(
      'wrong: sections.A.play.a: "Felt Piano" is an instrument, and only a loop or another recording can be cut into pieces',
    )
  })

  it('is told what is done to a loop, once, and why one does not fit', async () => {
    const full = '0-8 0-8'
    expect(await told(song(full))).toEqual([])
    expect(await told(song(full), looping({ tempo: 110 }))).toEqual([
      'mended: sections.A.play.a: "break" is a loop: it holds 8 beats at 110 BPM and is cut at its hits to play at 120',
    ])
    expect(await told(song({ cut: '0-16', speed: 0.5 }))).toEqual([
      'mended: sections.A.play.a: "break" is a loop: at 0.5 times its speed read as 8 beats at 60 BPM, it holds 16 beats at 120 BPM and is played as it is',
    ])
    // It plays as it is, and nobody has said how many beats it holds.
    const unknown = {
      ...BREAK.plays,
      loop: { tempo: undefined, beats: undefined, seconds: 4, hits: true },
    }
    expect(await told(song(full), { ...BREAK, plays: unknown })).toEqual([
      'mended: sections.A.play.a: "break" is a loop: nothing says its tempo; as 8 beats it is at 120 BPM, the nearest to the piece, and is played as it is',
    ])
    expect(await told(song(full), looping({ tempo: 80, beats: 7 }))).toEqual([
      expect.stringMatching(/^wrong: sections\.A\.play\.a: "break" does not fit: /),
    ])
  })
})

describe('the pieces of a loop as they are played', () => {
  it('are one where they go on from each other in it and in time, also in another section', async () => {
    expect(heard(await performed(song('0-1 1-4 4-8 8-10 2-8')))).toEqual([[0, 8, 0, 16]])
    expect(heard(await performed(song('4-2 2-0 0-8 4')))).toEqual([
      [0, 2, 4, 0],
      [2, 4, 0, 8],
      [6, 0.5, 4, 5],
    ])
    const twice = { ...song('0-8 0-8'), form: 'A A' }
    expect(heard(await performed(twice))).toEqual([[0, 16, 0, 32]])
  })

  it('stay apart where one is louder, is cut short or is in another line', async () => {
    const both = ['0-4@60 4-8 0-8', '0-2:1 2-5 5-8 r 0-8']
    expect(heard(await performed(song(both)))).toEqual([
      [0, 2, 0, 4],
      [0, 0.5, 0, 2],
      [0.5, 3, 2, 8],
      [2, 6, 4, 16],
      [4, 4, 0, 8],
    ])
    // Two milliseconds of it are left out between these two.
    const near = heard(await performed(song({ cut: '0-4 4.005-8', at: 0 })))
    expect(near).toEqual([
      [0, 2, 0, 4],
      [2, expect.closeTo(1.9975, 9), 4.005, 8],
    ])
  })

  it('know where another begins as they end, over the end of a piece that loops too', async () => {
    const joins = async (play: JsonValue, loop: boolean): Promise<boolean[]> =>
      (await performed(song(play, { loop }))).notes.map(({ cut }) => cut?.joins === true)
    expect(await joins('0-4 0-2 r:2 4-8 4-8', false)).toEqual([true, false, true, false])
    expect(await joins('0-4 0-2 r:2 4-8 4-8', true)).toEqual([true, false, true, true])
    expect(await joins('r:4 0-4 0-4 0-4', true)).toEqual([true, true, false])
    expect(await joins('0-4:4.1 0-2 r:9.9', false)).toEqual([false, false])
  })

  it('are as loud as they are said to be, in a part that gets louder', async () => {
    const levels = { moves: { 'a.dynamics': ['p', 'f'] } }
    const cut = await performed(song('0-8 0-8', {}, levels))
    const held = await performed(song({ hold: true }, {}, levels))
    expect(cut.swell).toEqual(held.swell)
    expect(cut.notes.map(({ gain }) => gain)).toEqual([0.72])
    const loud = await performed(song({ cut: '0-4@127 4-8', velocity: 0.5 }))
    expect(loud.notes.slice(0, 2).map(({ gain }) => gain)).toEqual([1, 0.5])
  })

  it('are played with the feel of their part', async () => {
    const feel = { ...{ swing: 0.6, grid: 0.5, late: 20 }, ...{ loose: 1, touch: 1, shape: 1 } }
    const { notes } = await performed({ ...song('0-1/2 3-3.5 r:3'), feel })
    expect(notes.slice(0, 2).map(({ atSec, durSec }) => [atSec, durSec])).toEqual([
      [0.02, 0.25],
      [expect.closeTo(0.32, 9), expect.closeTo(0.2, 9)],
    ])
    // Nothing of a recording is struck harder or softer than it was.
    expect(new Set(notes.map(({ gain }) => gain))).toEqual(new Set([0.72]))
  })

  it('begin no sooner than the piece, and a pickup goes round to its end', async () => {
    const early = await performed({ ...song('0-8 r:8'), feel: { late: -60 } })
    expect(early.notes[0].atSec).toBe(0)
    const pickup = song('7-8 | 0-4 | 4-8 | 0-4 | 4-7', { loop: true }, { pickup: 1 })
    const { notes } = await performed(pickup)
    expect(notes.map(({ atSec, beat }) => [atSec, beat])).toEqual([
      [0, 0],
      [7.5, 15],
    ])
  })

  it('are each at the speed and in the key that their line has', async () => {
    const play: JsonValue = [
      { cut: '0-8', at: 0 },
      { cut: '0-16', speed: 0.5, at: 0 },
    ]
    const sound = looping({ hits: false, key: { root: 9, mode: 'minor' } })
    const { notes } = await performed(song(play, { key: 'C minor' }), sound)
    expect(notes.map(({ cut }) => [cut?.loop?.plan.beats, cut?.loop?.plan.semitones])).toEqual([
      [8, expect.closeTo(3, 9)],
      [16, expect.closeTo(-9, 9)],
    ])
    // What a loop is moved by is in the way it is fitted, and in no other place.
    expect(notes.map(({ cut }) => cut?.semitones)).toEqual([0, 0])
  })

  it('are fitted to each section they are in', async () => {
    const sections = {
      A: { bars: 2, play: { a: '0-8' } },
      B: { bars: 2, tempo: 100, play: { a: '0-8' } },
    }
    const { notes } = await performed({ parts: { a: 'break' }, sections })
    expect(notes.map(({ durSec, cut }) => [durSec, cut?.loop?.seconds])).toEqual([
      [4, 4],
      [expect.closeTo(4.8, 9), expect.closeTo(4.8, 9)],
    ])
    expect(notes[0].cut?.joins).toBe(true)
  })
})

describe('the pieces of a recording with no beat as they are played', () => {
  const at = { parts: { a: 'whistle' } }

  it('last as long as they are, or for as many beats as they are given', async () => {
    const play = '1.5s-4s 9s-6s:2 0s r:8'
    expect(heard(await performed(song(play, at), WHISTLE))).toEqual([
      [0, 2.5, 1.5, 4],
      [2.5, 1, 9, 6],
      [3.5, 0.5, 0, 20],
    ])
  })

  it('go on after the section they begin in, where they are the last of it', async () => {
    expect(heard(await performed(song('r:12 0s-6s', at), WHISTLE))).toEqual([[6, 6, 0, 6]])
  })

  it('are over before the next one begins, also as the tempo goes up', async () => {
    const begins = async (play: JsonValue, section?: JsonObject): Promise<number[]> =>
      (await performed(song(play, at, section), WHISTLE)).notes.map(({ beat }) => beat)
    // Two seconds are four beats at 120, and six at the 180 that it comes to.
    expect(await begins('0s-2s 4s-5s:1')).toEqual([0, 4, 8, 12])
    expect(await begins('0s-2s 4s-5s:2', { tempo: [120, 180] })).toEqual([0, 6, 8, 14])
    // Seven semitones up it lasts for two thirds of that.
    expect(await begins({ cut: '0s-2s 4s-5s:1', semitones: 7 })).toEqual([
      0, 3, 4, 7, 8, 11, 12, 15,
    ])
  })

  it('can begin in the pickup of their section', async () => {
    const play = { cut: '0s-1s', at: [-1, 4] }
    const { notes } = await performed(song(play, at, { pickup: 1 }), WHISTLE)
    expect(notes.map(({ atSec, beat }) => [atSec, beat])).toEqual([
      [0, -1],
      [2.5, 4],
    ])
  })

  it('run faster, and are over sooner', async () => {
    const play = { cut: '2s-8s', speed: 2, semitones: -7, at: [0, 8] }
    const { notes } = await performed(song(play, at), WHISTLE)
    const lasts = expect.closeTo(6 / 2 ** (5 / 12), 9) as number
    expect(notes.map(({ atSec, durSec, cut }) => [atSec, durSec, cut?.semitones])).toEqual([
      [0, lasts, 5],
      [4, lasts, 5],
    ])
  })
})

describe('how a loop is run where it is cut', () => {
  const A_MINOR = readKey('A minor')
  const C_MINOR = readKey('C minor')
  if (!A_MINOR || !C_MINOR) throw new Error('These are keys.')
  const pad = loopOf({ hits: false, key: { root: 9, mode: 'minor' } })

  it.each([
    // At half and at double its speed it is in the key it was in.
    [1, 0, A_MINOR, 8, 0],
    [0.5, 0, A_MINOR, 16, -12],
    [2, 0, A_MINOR, 4, 12],
    [1, 0, C_MINOR, 8, 3],
    [2, 0, C_MINOR, 4, 15],
    [0.5, -2, C_MINOR, 16, -11],
    // 1.5 is seven semitones up and a hair, so it is moved five more, to the octave.
    [1.5, 0, A_MINOR, 4, 12],
  ])('at %f times its speed and %i more', (speed, semitones, key, beats, moved) => {
    const fitted = planCut(pad, { bpm: 120, key }, { speed, semitones })
    expect(fitted).toMatchObject({ plan: { beats } })
    if ('refused' in fitted) return
    expect(fitted.plan.semitones).toBeCloseTo(moved, 9)
    expect(fitted.seconds).toBe(beats / 2)
  })

  it('is refused where it would be moved further than it can be', () => {
    expect(planCut(pad, { bpm: 120, key: C_MINOR }, { speed: 2, semitones: 5 })).toEqual({
      refused:
        'at 2 times its speed it is moved 3 semitones to the key of the piece, and with what is asked for 8, where 7 is the most: a speed of 2 or 0.5 moves it by an octave',
    })
  })

  it('is found where one that cannot be held can be played at another speed', () => {
    expect(cutInstead(loopOf({ tempo: 70 }), { bpm: 100 })).toBe('{"cut": "0-16", "speed": 0.71}')
    expect(cutInstead(loopOf({ tempo: 95 }), { bpm: 150 })).toBe('{"cut": "0-16", "speed": 0.79}')
    // Only what rings on after its last beat is in the way of this one.
    expect(cutInstead(loopOf({ seconds: 5.2 }), { bpm: 120 })).toBe('{"cut": "0-8"}')
    expect(cutInstead(loopOf({ seconds: 5.2 }), { bpm: 110 })).toBe('{"cut": "0-8"}')
    // No speed makes a whole number of beats of these.
    const odd = loopOf({ beats: undefined, seconds: 5.3 })
    expect(cutInstead(odd, { bpm: 120 })).toBeUndefined()
  })
})

describe('pieces and strokes in one stretch', () => {
  it('follow on each other to the frame, and take no turn of those that are struck', async () => {
    const play: JsonValue = [{ cut: '0-2/3 2/3-2@50 2-8' }, { notes: 'C4 r C4 r' }]
    const [{ sounds }] = stretchesOf(await performed(song(play, { tempo: 121 })), 48_000)
    const pieces = sounds.filter(({ cut }) => cut)
    for (const [i, { at, frames }] of pieces.entries()) {
      if (i > 0) expect(pieces[i - 1].at + pieces[i - 1].frames).toBe(at)
      expect(frames).toBeGreaterThan(0)
    }
    const turns = sounds.filter(({ cut }) => !cut).map(({ turn }) => turn)
    expect(turns).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
  })
})
