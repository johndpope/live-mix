// A recording that was played freely, with rests: where its phrases are, and
// what is said of them.

import { describe, expect, it } from 'vitest'
import { seededRandom } from '../../core/clips/chance'
import { playingText } from '../playing'
import { heardIn, readBack, type Tone, tones } from './played-set'

const STRING = [1, 0.7, 0.5, 0.35, 0.25, 0.18, 0.12]

/** Each phrase: when it begins, how long each of its notes is, how loud it is, and its notes. */
const PLAYED = [
  { atSec: 0.8, each: 0.6, level: 1, notes: [57, 60, 62, 64] },
  // After a short breath, and 18 dB softer.
  { atSec: 4.1, each: 0.45, level: 0.12, notes: [65, 64, 60] },
  { atSec: 8, each: 0.5, level: 0.7, notes: [57, 59, 60, 64, 62, 60, 59, 57] },
  { atSec: 13.2, each: 1.1, level: 0.5, notes: [52] },
] as const

const made = PLAYED.flatMap(({ atSec, each, level, notes }) =>
  notes.map((note, i): Tone => {
    const start = atSec + i * each
    return { atSec: start, endSec: start + each, note, partials: STRING, level: () => level }
  }),
)
const SECONDS = 15
const chance = seededRandom(5, 'tape')
/** The recording has a noise of its own, 60 dB under its loudest phrase. */
const played = tones(SECONDS, made).map((value) => value + 0.0007 * (2 * chance() - 1))
const playing = heardIn([played])

describe('a free recording with rests', () => {
  it('has its phrases, with their borders within 50 ms', () => {
    expect(playing.phrases).toHaveLength(PLAYED.length)
    playing.phrases.forEach(({ fromSec, toSec }, i) => {
      const { atSec, each, notes } = PLAYED[i]
      expect(Math.abs(fromSec - atSec), `phrase ${i + 1} begins`).toBeLessThanOrEqual(0.05)
      const end = atSec + notes.length * each
      expect(Math.abs(toSec - end), `phrase ${i + 1} ends`).toBeLessThanOrEqual(0.05)
    })
  })

  it('has the notes of each in it', () => {
    playing.phrases.forEach(({ fromSec, toSec }, i) => {
      const its = playing.notes.filter(({ atSec }) => atSec >= fromSec - 0.05 && atSec < toSec)
      expect(its.map(({ note }) => Math.round(note))).toEqual(PLAYED[i].notes)
    })
  })

  it('is said phrase by phrase, with the longest and the loudest named', () => {
    const text = playingText(playing)
    expect(text).toContain('in 4 phrases')
    expect(text).toMatch(/^8\.0s-12\.0s: A3 B3 C4 E4 D4 C4 B3 A3$/m)
    expect(text).toMatch(/longest [^.]*8\.0 s/)
    expect(text).toMatch(/loudest [^.]*0\.8 s/)
    expect(readBack(text).issues).toEqual([])
  })
})

describe('a recording that never rests', () => {
  it('is one phrase', () => {
    const whole = Array.from({ length: 8 }, (_, i): Tone => {
      return { atSec: i * 0.5, endSec: (i + 1) * 0.5, note: 57 + (i % 4), partials: STRING }
    })
    const { phrases } = heardIn([tones(4, whole)])
    expect(phrases).toHaveLength(1)
    expect(phrases[0].fromSec).toBeLessThan(0.05)
    expect(phrases[0].toSec).toBeGreaterThan(3.95)
    expect(phrases[0].toSec).toBeLessThanOrEqual(whole.length * 0.5)
  })
})
