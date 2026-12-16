// Where a sound begins, and where a listener takes it to begin: a bow or a
// breath is heard before its note is. An instrument is played by these two, so
// each is held to what the making of the sound says.

import { describe, expect, it } from 'vitest'

import { hearSound } from '../hear'
import { dying, laid, noise, RATE, shaped, tone } from './fixtures/made-audio'

/** A step of the hearing, and the two beside it that a level is smoothed over. */
const STEP = 0.005
const NEAR = 3 * STEP

const A = 440
/** A held note of 2.5 seconds that is there at once. */
const held = tone(2.5, A)

/** What is heard of a sound in one channel, from its first sample to where it begins and speaks. */
function heardIn(sound: Float32Array, rate = RATE): { begin: number; speaks: number } {
  const { beginSec, speaksSec } = hearSound([sound], rate)
  if (beginSec === undefined || speaksSec === undefined) throw new Error('it was not heard')
  return { begin: beginSec, speaks: speaksSec }
}

describe('where a sound begins and speaks', () => {
  it('is its start for a note that is there at once', () => {
    expect(heardIn(held)).toEqual({ begin: 0, speaks: 0 })
    // One that has gone again in a moment as well.
    expect(heardIn(shaped(tone(1, A), dying(0.3)))).toEqual({ begin: 0, speaks: 0 })
  })

  it('is where the silence before it ends', () => {
    const { begin, speaks } = heardIn(laid(3, [[0.5, held]]))
    expect(Math.abs(begin - 0.5)).toBeLessThanOrEqual(STEP)
    expect(Math.abs(speaks - 0.5)).toBeLessThanOrEqual(NEAR)
    expect(speaks).toBeGreaterThanOrEqual(begin)
  })

  it('is told apart by a breath before the note', () => {
    // The breath is 24 dB under the note: far over what counts as nothing, and far under the note.
    const breath = noise(0.4, 0.05)
    const { begin, speaks } = heardIn(
      laid(3, [
        [0.1, breath],
        [0.5, held],
      ]),
    )
    expect(Math.abs(begin - 0.1)).toBeLessThanOrEqual(STEP)
    expect(Math.abs(speaks - 0.5)).toBeLessThanOrEqual(NEAR)
    // It is so as well where all of it is over in half a second.
    const short = heardIn(
      laid(0.5, [
        [0, breath],
        [0.2, held],
      ]),
    )
    expect(short.begin).toBe(0)
    expect(Math.abs(short.speaks - 0.2)).toBeLessThanOrEqual(NEAR)
  })

  it('leaves out what is 40 dB under the loudest, such as the room before a note', () => {
    const room = noise(3, 0.5 / 10 ** (45 / 20))
    const { begin } = heardIn(
      laid(3, [
        [0, room],
        [0.5, held],
      ]),
    )
    expect(Math.abs(begin - 0.5)).toBeLessThanOrEqual(STEP)
  })

  it('is heard from 10 dB under its first loudness on, where a note swells in', () => {
    // As a share of the gain that is 0.316, which a straight climb of a second comes to after so many seconds.
    const { begin, speaks } = heardIn(shaped(held, (sec) => Math.min(1, sec)))
    expect(begin).toBeLessThanOrEqual(0.015)
    expect(Math.abs(speaks - 10 ** (-10 / 20))).toBeLessThanOrEqual(NEAR)
    // One so low that its own waves go up and down from step to step is told by its level, too.
    const low = heardIn(shaped(tone(2.5, 30), (sec) => Math.min(1, sec)))
    expect(Math.abs(low.speaks - 10 ** (-10 / 20))).toBeLessThanOrEqual(0.03)
  })

  it('is told by the first moments of a note, and not by how loud it gets later', () => {
    // A note that is there at once and is ten times as loud two seconds on.
    const late = shaped(tone(3, A), (sec) => (sec < 2 ? 0.1 : 1))
    expect(heardIn(late).speaks).toBeLessThanOrEqual(NEAR)
    // One that climbs all the while: after the first 1.2 seconds it has come to 0.3 of all there is.
    const climbing = shaped(tone(4, A), (sec) => sec / 4)
    const { begin, speaks } = heardIn(climbing)
    expect(Math.abs(speaks - begin - 4 * 0.3 * 10 ** (-10 / 20))).toBeLessThanOrEqual(0.03)
  })

  it('is the same at every rate', () => {
    for (const rate of [22050, 96000]) {
      // Late enough that a step which is not quite so long would show.
      const sound = laid(4.5, [[4, tone(0.5, A, [[1, 0.5]], rate)]], rate)
      const { begin, speaks } = heardIn(sound, rate)
      expect(Math.abs(begin - 4)).toBeLessThanOrEqual(STEP)
      expect(Math.abs(speaks - 4)).toBeLessThanOrEqual(STEP)
    }
  })

  it('is nowhere in silence', () => {
    expect(heardIn(new Float32Array(RATE))).toEqual({ begin: 0, speaks: 0 })
  })
})
