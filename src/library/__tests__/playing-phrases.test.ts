// A recording that was played freely, with rests: where its phrases are, and
// what is said of them.

import { describe, expect, it } from 'vitest'
import { seededRandom } from '../../core/clips/chance'
import { playingText } from '../playing'
import { burst, heardIn, readBack, type Tone, tones } from './played-set'

const STRING = [1, 0.7, 0.5, 0.35, 0.25, 0.18, 0.12]

/** Each phrase: when it begins, how long each of its notes is and how long it is held, how loud it is, and its notes. */
const PLAYED = [
  { atSec: 0.8, each: 0.6, held: 0.6, level: 1, notes: [57, 60, 62, 64] },
  // After a short breath, and 18 dB softer.
  { atSec: 4.1, each: 0.45, held: 0.45, level: 0.12, notes: [65, 64, 60] },
  // Its notes do not touch.
  { atSec: 8, each: 0.5, held: 0.3, level: 0.7, notes: [57, 59, 60, 64, 62, 60, 59, 57] },
  { atSec: 13.2, each: 1.1, held: 1.1, level: 0.5, notes: [52] },
] as const

const made = PLAYED.flatMap(({ atSec, each, held, level, notes }) =>
  notes.map((note, i): Tone => {
    const start = atSec + i * each
    return { atSec: start, endSec: start + held, note, partials: STRING, level: () => level }
  }),
)
const SECONDS = 15
const chance = seededRandom(5, 'tape')
/** The recording has a noise of its own, 40 dB under its loudest phrase. */
const played = tones(SECONDS, made).map((value) => value + 0.007 * (2 * chance() - 1))
// In its longest rest something falls over.
burst(played, 6.8, 0.5, 0.005, 3)
const playing = heardIn([played])

describe('a free recording with rests', () => {
  it('has its phrases, with their borders within 50 ms', () => {
    expect(playing.phrases).toHaveLength(PLAYED.length)
    playing.phrases.forEach(({ fromSec, toSec }, i) => {
      const { atSec, each, held, notes } = PLAYED[i]
      expect(Math.abs(fromSec - atSec), `phrase ${i + 1} begins`).toBeLessThanOrEqual(0.05)
      const end = atSec + (notes.length - 1) * each + held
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
    expect(text).toMatch(/^8\.0s-11\.8s: A3 B3 C4 E4 D4 C4 B3 A3$/m)
    expect(text).toMatch(/longest [^.]*8\.0 s/)
    expect(text).toMatch(/loudest [^.]*0\.8 s/)
    expect(readBack(text).issues).toEqual([])
  })
})

describe('what is loud and what is a rest', () => {
  /** When each phrase begins and ends, in tenths of a second. */
  const bordersIn = (seconds: number, all: readonly Omit<Tone, 'note'>[]): number[][] =>
    heardIn([
      tones(
        seconds,
        all.map((tone) => ({ ...tone, note: 57, partials: STRING })),
      ),
    ]).phrases.map(({ fromSec, toSec }) => [Math.round(10 * fromSec), Math.round(10 * toSec)])

  it('is told beside what was just heard: what a room has left is a rest, and a soft phrase is none', () => {
    const its = [
      { atSec: 0, endSec: 1 },
      // The room has it for a while, from 32 dB under it on.
      { atSec: 1, endSec: 2.5, level: (sec: number) => 0.025 * 10 ** -sec },
      { atSec: 2.5, endSec: 3.5 },
      // This one is softer than the room was.
      { atSec: 5.5, endSec: 6.5, level: () => 0.016 },
    ]
    expect(bordersIn(7, its)).toEqual([
      [0, 10],
      [25, 35],
      [55, 65],
    ])
  })

  it('has a phrase in it where all there is is over in a moment', () => {
    expect(bordersIn(0.5, [{ atSec: 0.2, endSec: 0.2 }])).toEqual([[2, 2]])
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
