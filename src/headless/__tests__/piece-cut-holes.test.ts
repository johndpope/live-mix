// What a row of cuts leaves out, and what it has twice. A take with no beat of
// a loop's kind is cut for a piece that is slower than it was played, as whoever
// lays one by hand does, and beside it is all that looks like that and is meant.

import { describe, expect, it } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { issueLine } from '../issues'
import { checkPiece } from '../piece/check'
import { type PartSound } from '../piece/format'
import { finderOf, recording } from './piece-support'

/** Chords of somebody who plays at 100 BPM: one every two beats, which are 1.2 s. */
const CHORDS = Array.from({ length: 12 }, (_, n) => 1 + n * 1.2)
const TAKE = recording('porch', { seconds: 16, onsetsSec: CHORDS }, { role: 'chords' })
/** Four beats at 120 BPM, struck on each eighth. */
const LOOP = recording('groove', {
  ...{ seconds: 2, onsetsSec: Array.from({ length: 8 }, (_, n) => n / 4) },
  loop: { tempo: 120, beats: 4, seconds: 2, hits: true },
})

const song = (play: JsonValue, more: JsonObject = {}, sound = TAKE): JsonObject => ({
  ...{ tempo: 90, parts: { a: sound.id }, sections: { A: { bars: 2, play: { a: play } } } },
  ...more,
})

/** What is said of the part itself, and not of how its text was read. */
async function told(document: JsonObject, sound: PartSound = TAKE): Promise<string[]> {
  const { issues, piece } = await checkPiece(
    { title: 'A test', ...document },
    { finder: finderOf(sound) },
  )
  expect(piece).toBeDefined()
  return issues.filter(({ path }) => path === 'parts.a').map(issueLine)
}

describe('a row of cuts whose pieces are shorter than their places', () => {
  it('is told once how many leave a hole, and which is the longest', async () => {
    // At 90 BPM two beats are 1.333 s, and three are 2 s. The chords last 1.2 s.
    expect(await told(song('1s-2.2s:2 2.2s-3.4s:2 3.4s-4.3s:2 5.8s-7s:2'))).toEqual([
      'parts.a: 3 of its 4 pieces end before the next one begins, and nothing is heard until then: for 283 ms after "3.4s-4.3s" on beat 1 of bar 2 in "A", the longest of them. "tight": 1 beside the cut draws each out to the next, and so does a later end where the recording has no other stroke before that. A rest that is meant is written: the beats that the piece lasts, and then r',
    ])
    // In a section that comes three times it is the same hole.
    const again = { ...song('1s-2.2s:2 2.2s-4.6s'), form: 'A A A' }
    expect((await told(again))[0]).toContain('1 of its 2 pieces ends before the next one begins')
  })

  it('is told what closes it in a recording that keeps no beat', async () => {
    const few = recording('porch', { seconds: 16, onsetsSec: [1, 2.2, 3.4] })
    const [said] = await told(song('1s-2.2s:2 2.2s-3.4s:2 r:4'), few)
    expect(said).toContain('for 133 ms after "1s-2.2s" on beat 1 of bar 1 in "A". A later end')
    expect(said).not.toContain('tight')
  })

  it('is told from a hole of some 10 ms on', async () => {
    // Its 1.2 s are 1.8 beats at 90 BPM, and a tenth of a beat is 67 ms.
    const [said] = await told(song('1s-2.2s:1.83 2.2s-3.4s:2'))
    expect(said).toContain('nothing is heard until then: for 20 ms after')
    expect(await told(song('1s-2.2s:1.81 2.2s-3.4s:2'))).toEqual([])
  })

  it('has none after a hit that fills less than half of its place, also where another one is next', async () => {
    // Two chords cut short, struck in turns: what is between them is how they are played.
    for (const play of [
      '(1s-1.3s:1 2.2s-2.5s:1)*4',
      '1s-1.3s:1 3.4s-3.7s:1 1s-1.3s:1 5.8s-6.1s:1',
    ]) {
      expect(await told(song(play)), play).toEqual([])
    }
    // From half of it on it is a piece that ends too soon.
    expect(await told(song('(1s-1.5s:1 2.2s-2.7s:1)*4'))).toHaveLength(1)
  })

  it('is told of a piece that is played backwards that it closes further back', async () => {
    const [said] = await told(song('2.1s-1.3s:2 3.4s-4.6s:2 r:4'))
    expect(said).toContain('for 533 ms after "2.1s-1.3s" on beat 1 of bar 1 in "A". ')
    expect(said).toContain('A piece that goes further back closes that where the recording has')
    expect(said).not.toContain('tight')
  })

  it('has no hole where a rest is written, or a place as long as one', async () => {
    for (const play of [
      '1s-2.2s:1.5 r:.5 2.2s-3.4s:2',
      // Another beat or more.
      '1s-2.2s:3 2.2s-3.4s:3',
      // Back to where it began: a hit that is struck again.
      '1s-1.1s:.5 1s-1.1s:.5 1s-1.1s:.5',
      // It rings on for as long as that, since the next stroke is further away.
      '1s-1.8s:1.4 3.4s-4.6s:2',
      // Up to its end, as long as its place.
      '1s-2.2s:1.8 2.2s-3.4s:1.8',
    ]) {
      expect(await told(song(play)), play).toEqual([])
    }
  })

  it('has none where another row is heard meanwhile', async () => {
    const both = ['1s-2.2s:2 2.2s-3.4s:2 r:4', 'r:1 5.8s-7s:2 r:5']
    expect(await told(song(both))).toEqual([])
    expect((await told(song([both[0], 'r:4 5.8s-7s:2 r:2']))).length).toBe(1)
  })

  it('has one in a loop where its length is none that anybody writes', async () => {
    const loop = (play: JsonValue, more: JsonObject = {}): Promise<string[]> =>
      told(song(play, { tempo: 120, ...more }, LOOP), LOOP)
    for (const play of ['0-2:4 2-4', '0-1.5:2 2-4', '0-.5:1 1-1.75:1 2-4', '0-4 | 4-6 2-4']) {
      expect(await loop(play), play).toEqual([])
    }
    expect((await loop('0-1.85:2 2-4 r:4'))[0]).toContain(
      '1 of its 2 pieces ends before the next one begins, and nothing is heard until then: for 45 ms after "0-1.85" on beat 1 of bar 1 in "A"',
    )
    // The first half of a beat that swings is longer than half a beat of the loop.
    const swung = { parts: { a: { sound: 'groove', feel: { swing: 0.6 } } } }
    expect((await loop('0-.5 .5-1 2-2.5 2.5-3', swung))[0]).toContain('nothing is heard until then')
    expect(await loop('0-.5 .5-1 2-2.5 2.5-3')).toEqual([])
  })
})

describe('a piece that is cut a little before a stroke', () => {
  it('is named where the one before it has played that already', async () => {
    expect(await told(song('1s-3.38s:3.5 2.15s-4.6s'))).toEqual([
      'parts.a: "2.15s-4.6s" on beat 4.5 of bar 1 in "A" begins 50 ms before the stroke at 2.2s, which the piece before it has already played: it is played twice, and the second time late. Cut from 2.2s on it is in time, and the one before is without it when it ends at 2.2s',
    ])
  })

  it('is told no end for the one before it, where it goes back over more than that stroke', async () => {
    // The one before has the stroke at 3.4 as well, which would go with the end of it.
    expect(await told(song('1s-4.5s:4.5 2.15s-4.6s'))).toEqual([
      'parts.a: "2.15s-4.6s" on beat 1.5 of bar 2 in "A" begins 50 ms before the stroke at 2.2s, which the piece before it has already played: it is played twice, and the second time late. Cut from 2.2s on it is in time',
    ])
  })

  it('is let be where it begins with a stroke, or with one that nobody heard yet', async () => {
    for (const play of ['2.19s-4.6s', '2.15s-4.6s', '1.9s-4.6s'].map(
      (then, n) => `1s-${n === 1 ? '2.2s:1.8' : '3.38s:3.5'} ${then}`,
    )) {
      expect(await told(song(play)), play).toEqual([])
    }
    // So long before a stroke it is cut where it was meant to be.
    expect(await told(song('1s-3.38s:3.5 2.1s-4.6s'))).toEqual([])
    // The next stroke comes soon after the one it begins with.
    const roll = recording('porch', { seconds: 16, onsetsSec: [1, 2.2, 2.25, 3.4] })
    expect(await told(song('1s-3.38s:3.5 2.2s-4.6s'), roll)).toEqual([])
  })

  it('is let be where it is a piece struck again, and where a loop is cut on a part of its beat', async () => {
    for (const play of ['2.15s-3.38s:2 2.15s-3.38s:2', '2.3s-3.65s:2 2.15s-3.5s:2']) {
      expect(await told(song(play)), play).toEqual([])
    }
    // A loop has a stroke that is late by itself, here 50 ms behind the half of its second beat.
    const late = recording('groove', {
      ...{ seconds: 2, onsetsSec: [0, 0.5, 0.8, 1, 1.5] },
      loop: { tempo: 120, beats: 4, seconds: 2, hits: true },
    })
    const loop = (play: string): Promise<string[]> => told(song(play, { tempo: 120 }, late), late)
    expect(await loop('0-2 1.5-2 2-3.5')).toEqual([])
    expect((await loop('0-2 1.52-2 2-3.52'))[0]).toContain(
      '"1.52-2" on beat 3 of bar 1 in "A" begins 40 ms before the stroke at 1.6, which the piece before it has already played',
    )
  })
})
