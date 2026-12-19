// A cut that lays the strokes of a take on the beat. The takes here are
// strokes at moments that are written down, some of them early and some late,
// and what comes of them is measured in what is heard: where each stroke is,
// and whether anything is still between them.

import { describe, expect, it } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { issueLine } from '../issues'
import { checkPiece } from '../piece/check'
import { type PartSound } from '../piece/format'
import { laid, RATE } from './cuts-support'
import { finderOf, played, recording, take } from './piece-support'

/** Eighths of a hand that has no click beside it, in ms from where they belong. */
const HAND = [0, 31, -24, 12, 46, -38, 8, -15, 27, -41, 19, 5, -33, 22, 38, -9]
/** The beat that hand keeps, and where in the recording it begins. */
const OWN = 84
const BEGINS = 0.5

const strokesOf = (count: number, bpm = OWN): number[] =>
  Array.from({ length: count }, (_, n) => BEGINS + (n * 30) / bpm + HAND[n % HAND.length] / 1000)

/** A string that is struck at each of these seconds and rings on until the next, never softer than a quarter of how it began. */
function strings(at: readonly number[], lasts: number): PlanarAudio {
  const latest = [...at].reverse()
  return take(lasts, (sec) => {
    const last = latest.find((each) => each <= sec)
    if (last === undefined) return 0
    const into = sec - last
    const level = 0.25 + 0.65 * Math.exp(-into * 12)
    return level * Math.min(1, into * 2000) * Math.sin(2 * Math.PI * 330 * into + 1)
  })
}

const STROKES = strokesOf(32)
const LASTS = 13
const TAKE = recording('porch', { seconds: LASTS, onsetsSec: STROKES }, { role: 'chords' })
const SOUND = strings(STROKES, LASTS)

/** A piece whose one part does this in so many bars. */
const song = (play: JsonObject, more: JsonObject = {}, bars = 4): JsonObject => ({
  ...{ tempo: OWN, parts: { a: TAKE.id }, sections: { A: { bars, play: { a: play } } } },
  ...more,
})

async function told(document: JsonObject, sound: PartSound = TAKE): Promise<string[]> {
  const { issues } = await checkPiece({ title: 'A test', ...document }, { finder: finderOf(sound) })
  return issues.map((issue) => `${issue.kind}: ${issueLine(issue)}`)
}

/** What is heard of a document whose one part cuts a recording. */
async function heard(
  document: JsonObject,
  seconds: number,
  sound: PartSound = TAKE,
  audio: PlanarAudio = SOUND,
): Promise<Float32Array> {
  const { notes } = (await played(document, sound)).a
  const { plays } = sound
  const cuts = notes.flatMap(({ atSec, durSec, cut }) =>
    cut
      ? [{ ...cut, gain: 1, at: Math.round(atSec * RATE), frames: Math.round(durSec * RATE) }]
      : [],
  )
  expect(notes.length).toBe(cuts.length)
  const onsetsSec = plays.kind === 'recording' ? plays.onsetsSec : []
  return laid({ takes: [audio], onsetsSec, cuts }, seconds)
}

/** Where strokes begin in what is heard: what rings after one is never as loud again. */
function strokesIn(sound: Float32Array): number[] {
  const at: number[] = []
  let loud = -Infinity
  sound.forEach((x, i) => {
    if (Math.abs(x) < 0.55) return
    if (i - loud > 0.04 * RATE) at.push(i / RATE)
    loud = i
  })
  return at
}

/** The longest time in which nothing at all is heard, in ms, from one second to another. */
function hole(sound: Float32Array, from: number, to: number): number {
  let [most, since] = [0, 0]
  for (let i = Math.round(from * RATE); i < to * RATE; i += 1) {
    since = Math.abs(sound[i]) > 1e-3 ? 0 : since + 1
    most = Math.max(most, since)
  }
  return (1000 * most) / RATE
}

/** How far some strokes are from the nth eighth each, in ms. */
const off = (strokes: readonly number[], tempo: number): number[] =>
  strokes.map((sec, n) => 1000 * (sec - (n * 30) / tempo))

describe('a cut that is laid on the beat', () => {
  it('has every stroke on its place, in a piece that is as fast as the take, slower and faster', async () => {
    for (const tempo of [OWN, 76, 92]) {
      const sound = await heard(song({ cut: '0.5s-11.93s', tight: 1 }, { tempo }), 13)
      const strokes = strokesIn(sound)
      expect(strokes.length).toBe(32)
      for (const ms of off(strokes, tempo)) expect(Math.abs(ms)).toBeLessThan(2.5)
      // And each of them is heard until the next.
      expect(hole(sound, 0.01, (31 * 30) / tempo)).toBeLessThan(4)
    }
    // Without it they are where they were played, and further and further from the beat of another tempo.
    const loose = off(strokesIn(await heard(song({ cut: '0.5s-11.93s' }), 13)), OWN)
    expect(Math.max(...loose)).toBeGreaterThan(40)
    expect(Math.min(...loose)).toBeLessThan(-35)
  })

  it('goes a share of the way, or as near as so many ms', async () => {
    const at = async (tight: number): Promise<number[]> =>
      off(strokesIn(await heard(song({ cut: '0.5s-11.93s', tight }), 13)), OWN)
    const half = await at(0.5)
    half.forEach((ms, n) => {
      // The first cannot be before the piece begins.
      if (n > 0) expect(Math.abs(ms - HAND[n % HAND.length] / 2)).toBeLessThan(4)
    })
    const near = await at(10)
    for (const ms of near) expect(Math.abs(ms)).toBeLessThan(12.5)
    expect(near.filter((ms) => Math.abs(ms) > 7).length).toBeGreaterThan(20)
  })

  it('falls where the other parts fall when they swing, and is heard from each stroke to the next', async () => {
    for (const [swing, grid] of [
      [0.6, 0.5],
      [0.66, 0.5],
      [0.72, 0.5],
      [0.62, 1],
    ]) {
      const document = song({ cut: '0.5s-11.93s', tight: 1 }, { feel: { swing, grid } })
      const sound = await heard(document, 13)
      const strokes = strokesIn(sound)
      expect(strokes.length).toBe(32)
      strokes.forEach((sec, n) => {
        // Of each pair of halves the first takes so much of it, and what lies inside of one goes with it.
        const [pair, half] = [2 * grid, n / 2]
        const [begins, into] = [Math.floor(half / pair) * pair, half % pair]
        const [first, second] = [pair * swing, pair * (1 - swing)]
        const beat =
          begins + (into < grid ? (into / grid) * first : first + (into / grid - 1) * second)
        expect(Math.abs(1000 * (sec - (beat * 60) / OWN))).toBeLessThan(2.5)
      })
      expect(hole(sound, 0.01, (31 * 30) / OWN)).toBeLessThan(4)
    }
    // Nothing is left to be told of a hole that it would close.
    const said = await told(song({ cut: '0.5s-11.93s', tight: 1 }, { feel: { swing: 0.6 } }))
    expect(said.length).toBe(1)
  })

  it('is laid anew at each of its places, where the piece is faster by then or in the middle of a swing', async () => {
    const at = [0.5, 9, 26]
    const row = { cut: '0.5s-3.2s', tight: 1, at }
    const document = song(row, { tempo: [84, 126], feel: { swing: 0.62 } }, 8)
    const { tempo, ...others } = document
    const { sections } = others as { sections: { A: JsonObject } }
    const moving = { ...others, tempo: 84, sections: { A: { ...sections.A, tempo } } }
    const sound = await heard(moving, 24)
    const strokes = strokesIn(sound)
    expect(strokes.length).toBe(at.length * 8)
    const secondsAt = (beat: number): number => {
      const [from, to, all] = [84, 126, 32]
      return ((60 * all) / (to - from)) * Math.log(1 + ((to - from) * beat) / (all * from))
    }
    strokes.forEach((sec, n) => {
      const straight = at[Math.floor(n / 8)] + (n % 8) / 2
      const beat = Math.floor(straight) + (straight % 1 === 0 ? 0 : 0.62)
      expect(Math.abs(1000 * (sec - secondsAt(beat)))).toBeLessThan(6)
    })
    for (const place of at) {
      const last = place + 3.5
      expect(hole(sound, secondsAt(place + 0.62) + 0.01, secondsAt(last))).toBeLessThan(6)
    }
  })

  it('has every stroke once, however much slower the piece is, and also at another speed and pitch', async () => {
    for (const [tempo, more] of [
      [44, {}],
      [OWN, { speed: 1.25 }],
      [OWN, { semitones: 3 }],
      [OWN, { speed: 0.8, semitones: -2 }],
    ] as const) {
      const sound = await heard(song({ cut: '0.5s-3.2s', tight: 1, ...more }, { tempo }, 1), 6)
      const strokes = strokesIn(sound).filter((sec) => sec < (4 * 60) / tempo - 0.01)
      expect(strokes.length, JSON.stringify([tempo, more])).toBe(8)
      for (const ms of off(strokes, tempo)) expect(Math.abs(ms)).toBeLessThan(2.5)
      expect(hole(sound, 0.01, (7 * 30) / tempo)).toBeLessThan(4)
    }
  })

  it('begins with a stroke that it is cut right behind, and not with one that is longer ago', async () => {
    const firstOf = async (cut: string): Promise<number | undefined> =>
      (await played(song({ cut, tight: 1 }), TAKE)).a.notes[0].cut?.from
    expect(await firstOf('0.52s-3.2s')).toBeCloseTo(0.5, 6)
    expect(await firstOf('0.55s-3.2s')).toBeCloseTo(0.55, 6)
  })

  it('is the same without it and with nothing of it', async () => {
    const { a: without } = await played(song({ cut: '0.5s-4s 1s-3s:4' }), TAKE)
    const { a: none } = await played(song({ cut: '0.5s-4s 1s-3s:4', tight: 0 }), TAKE)
    expect(none.notes).toEqual(without.notes)
    expect(without.notes.map(({ cut }) => [cut?.from, cut?.to]).slice(0, 2)).toEqual([
      [0.5, 4],
      [1, 3],
    ])
  })

  it('moves the notes of a chord together, and an ornament with what it leads to', async () => {
    // Three strings after one another in 24 ms, and before every fourth of them a grace note.
    const chords = strokesOf(24).flatMap((sec, n) => [
      ...(n % 4 === 3 ? [sec - 0.07] : []),
      ...[0, 0.011, 0.024].map((after) => sec + after),
    ])
    const sound = recording('strums', { seconds: LASTS, onsetsSec: chords })
    const { a } = await played(
      { ...song({ cut: '0.5s-8.9s', tight: 1 }, {}, 3), parts: { a: 'strums' } },
      sound,
    )
    // As many pieces as there are chords: none begins on the second string of one.
    expect(a.notes.length).toBe(24)
    a.notes.forEach(({ cut, atSec }, n) => {
      const [begins, strings] = [cut?.from ?? NaN, strokesOf(24)[n]]
      const isGrace = n % 4 === 3
      const stroke = isGrace ? strings - 0.07 : strings
      expect(begins).toBeLessThan(stroke + 1e-6)
      // The chord is on its eighth, and the grace note as long before that as it was played.
      const heardAt = atSec + (stroke - begins)
      expect(heardAt).toBeCloseTo((n * 30) / OWN - (isGrace ? 0.07 : 0), 2)
    })
  })

  it('lays a loop on the beats it has, round after round', async () => {
    const beats = HAND.slice(0, 8).map((ms, n) => (n * 30) / 90 + ms / 1000)
    const loop = recording('groove', {
      ...{ seconds: 8 / 3, onsetsSec: beats },
      loop: { tempo: 90, beats: 4, seconds: 8 / 3, hits: true },
    })
    const document = {
      ...song({ cut: '0-4', tight: 1 }, { tempo: 90 }, 2),
      parts: { a: 'groove' },
    }
    const { a } = await played(document, loop)
    expect(a.notes.length).toBe(16)
    a.notes.forEach(({ beat, cut }, n) => {
      const stroke = (beats[n % 8] * 90) / 60
      const leads = stroke - ((cut?.from ?? 0) % 4)
      expect(leads).toBeGreaterThan(-1e-6)
      expect(beat + leads).toBeCloseTo(n / 2, 6)
    })
    expect(await told(document, loop)).toEqual([
      'mended: sections.A.play.a.cut: 1 bar repeats to fill 2',
      'mended: sections.A.play.a: "groove" is laid on the beat by the beat it has as a loop: 7 of its 8 strokes here go to the nearest sixteenth, the furthest by 46 ms, the one on beat 2.07 of it',
    ])
  })

  it('says by which beat, how many strokes moved, and which of them the furthest', async () => {
    expect(await told(song({ cut: '0.5s-11.93s', tight: 1 }))).toEqual([
      'mended: sections.A.play.a: "porch" is laid on the beat by its own beat of 84 BPM: 32 of its 32 strokes here go to the nearest sixteenth, the furthest by 44 ms, the one at 3.67s',
    ])
    expect(await told(song({ cut: '0.5s-11.93s', tight: 25 }))).toEqual([
      'mended: sections.A.play.a: "porch" is laid on the beat by its own beat of 84 BPM: 14 of its 32 strokes here go to the nearest sixteenth, as far as 25 ms from it, the furthest by 19 ms, the one at 3.67s',
    ])
  })

  it('says of strokes that are near enough how near they are, and what lays them right on it', async () => {
    // Nobody lays by percent here: 50 lets every stroke be that is within 50 ms.
    expect(await told(song({ cut: '0.5s-11.93s', tight: 50 }))).toEqual([
      'mended: sections.A.play.a: "porch" is laid on the beat by its own beat of 84 BPM: all its 32 strokes here are within 50 ms of it already, and "tight": 1 lays each right on it',
    ])
    expect((await told(song({ cut: '0.5s-11.93s', tight: 0.02 })))[0]).toMatch(
      /: none of its 32 strokes here goes as far as 1 ms: "tight": 1 lays each right on it$/,
    )
    const even = Array.from({ length: 16 }, (_, n) => BEGINS + (n * 30) / OWN)
    const there = recording('porch', { seconds: 7, onsetsSec: even })
    for (const tight of [1, 0.5, 20]) {
      expect((await told(song({ cut: '0.5s-6.2s', tight }, {}, 2), there))[0]).toMatch(
        /: all its 16 strokes here are there already$/,
      )
    }
    expect((await told(song({ cut: '0.5s-6.2s', tight: 100 })))[0]).toMatch(/^mended: /)
    expect((await told(song({ cut: '0.5s-6.2s', tight: 101 })))[0]).toMatch(/^wrong: /)
  })

  it('counts a stroke of a loop once, however many rounds it goes', async () => {
    // At 97 BPM the places of its strokes are no round numbers, and a round later they are others by a hair.
    const hits = Array.from({ length: 16 }, (_, n) => (n * 15) / 97 + HAND[n] / 3000)
    const loop = recording('groove', {
      ...{ seconds: 240 / 97, onsetsSec: hits },
      loop: { tempo: 97, beats: 4, seconds: 240 / 97, hits: true },
    })
    const document = {
      ...song({ cut: '0-4', tight: 1 }, { tempo: 97 }, 8),
      parts: { a: 'groove' },
    }
    const long = { ...song({ cut: '0-32', tight: 1 }, { tempo: 97 }, 8), parts: { a: 'groove' } }
    for (const each of [document, long]) {
      expect((await told(each, loop)).join(' ')).toMatch(/: \d+ of its 16 strokes here go to /)
    }
  })

  it('is refused where the recording keeps no beat that anything could be laid on', async () => {
    const astray = Array.from({ length: 24 }, (_, n) => n * 0.37 + ((n * n * 37) % 31) / 100)
    const none = recording('porch', { seconds: LASTS, onsetsSec: astray })
    const [said] = await told(song({ cut: '0.5s-8s', tight: 1 }), none)
    expect(said).toMatch(
      /^wrong: sections\.A\.play\.a\.tight: cannot lay "porch" on the beat, since its strokes keep no beat of their own: at the best, at \S+ BPM, one in ten of them lies more than \d+ ms off: without it, a length after each piece says how many beats that takes$/,
    )
    const few = recording('porch', { seconds: LASTS, onsetsSec: [0.5, 1, 1.5] })
    expect((await told(song({ cut: '0.5s-8s', tight: 1 }), few))[0]).toContain(
      'since 3 strokes in it are too few to know its beat by',
    )
    expect((await told(song({ cut: '0.5s-8s', tight: -1 })))[0]).toContain(
      'sections.A.play.a.tight: is -1, and how far each stroke goes to its place, 1 being all the way, or from there on how many ms it may stay away goes from 0 to 100',
    )
  })
})
