// How long each note takes to go where one instrument plays them all, told to it
// as a course that is set right before a note ends and set back once that is
// gone: the course itself, whose notes it is for, and how few hands it takes.

import { describe, expect, it } from 'vitest'

import { type JsonObject } from '../../core/json'
import { noteFrequency } from '../../dsp/note-frequency'
import { type InstrumentSound, type PartSound } from '../piece/format'
import { lettingGo, withBeside } from '../piece/letting-go'
import { type Sounding } from '../piece/stretches'
import { take } from './piece-support'
import { partOf, type Play, type Recorded, soundOf, strings } from './shelf-support'

/** How long the instrument of these tests takes to let a note go, in seconds. */
const USUAL = 0.8
/** How long before a note ends its time is set. */
const SETS = 0.006

type Point = readonly [timeSec: number, value: number]
/** A course through these points, and none beside. */
const through = (...points: readonly Point[]): unknown =>
  points.map(([timeSec, value]) => ({ timeSec: expect.closeTo(timeSec, 9) as number, value }))

/** A note that ends then, and takes so long to go. */
const end = (sec: number, release = 0.15, forSec = release) => ({ sec, release, forSec })

describe('a course of how long notes take to go', () => {
  it('is set right before a note ends, and set back once that is gone', () => {
    expect(lettingGo([end(1)], USUAL)).toEqual(
      through([1 - SETS, USUAL], [1, 0.15], [1.15, 0.15], [1.15 + SETS, USUAL]),
    )
  })

  it('stays as it is where the next one ends before that and takes as long', () => {
    expect(lettingGo([end(1), end(1.1)], USUAL)).toEqual(
      through([1 - SETS, USUAL], [1, 0.15], [1.25, 0.15], [1.25 + SETS, USUAL]),
    )
  })

  it('goes over to what the next one takes where that is another time', () => {
    expect(lettingGo([end(1), end(1.1, 0.4)], USUAL)).toEqual(
      through(
        ...([
          [1 - SETS, USUAL],
          [1, 0.15],
          [1.1 - SETS, 0.15],
        ] as const),
        ...([
          [1.1, 0.4],
          [1.5, 0.4],
          [1.5 + SETS, USUAL],
        ] as const),
      ),
    )
  })

  it('is set back at once where the next one goes as its instrument has it, and says nothing of that elsewhere', () => {
    const last = end(1.1, USUAL, 0)
    expect(lettingGo([end(1), last], USUAL)).toEqual(
      through([1 - SETS, USUAL], [1, 0.15], [1.1 - SETS, 0.15], [1.1, USUAL]),
    )
    expect(lettingGo([last], USUAL)).toEqual([])
    expect(lettingGo([end(2), last], USUAL)).toEqual(lettingGo([end(2)], USUAL))
  })

  it('goes on in time however near each other two notes end, in whatever order they are told', () => {
    const times = lettingGo([end(1.002, 0.4), end(1)], USUAL).map(({ timeSec }) => timeSec)
    expect(times).toEqual([...times].sort((a, b) => a - b))
    expect(times.at(-1)).toBeCloseTo(1.402 + SETS, 9)
  })
})

describe('what is held beside other notes', () => {
  const RATE = 1000
  const sound = (at: number, frames: number, fadeSec?: number): Sounding => ({
    ...{ at, frames, note: 60, gain: 1, fadeSec },
  })
  const beside = (sounds: readonly Sounding[]): boolean[] =>
    withBeside({ at: 0, frames: 5000, sounds }, USUAL, RATE).sounds.map(
      ({ beside = false }) => beside,
    )

  it('is a chord and a note under a line, where something is let go sooner while they ring on', () => {
    // Two notes at once, of which a line goes on, and under that a note that ends in the middle of it.
    expect(beside([sound(0, 500), sound(0, 500), sound(500, 250, 0.15), sound(750, 250)])).toEqual([
      ...[true, true, false, false],
    ])
    expect(beside([sound(0, 900), sound(0, 500, 0.15), sound(500, 500, 0.15)])).toEqual([
      ...[true, false, false],
    ])
  })

  it('is one that overlaps the next by a hundredth of a second, and one that ends while another still goes', () => {
    expect(beside([sound(0, 510), sound(500, 250, 0.15), sound(750, 100)])).toEqual([
      ...[true, false, false],
    ])
    // The note under it was let go 20 ms before this one ends, and takes 150 ms.
    expect(beside([sound(0, 600), sound(200, 380, 0.15)])).toEqual([true, false])
  })

  it('is none that rings on by itself, and none that nothing is let go beside', () => {
    // The last of a line, one that ends in a rest, and one that ends a frame into the next.
    const line = [sound(0, 501), sound(500, 250, 0.15), sound(750, 100), sound(900, 100, 0.15)]
    expect(beside(line)).toEqual([false, false, false, false])
    // Two chords, and a chord whose notes are long gone when something else is let go.
    const chords = [sound(0, 500), sound(0, 500), sound(500, 500), sound(500, 500)]
    expect(beside(chords)).toEqual([false, false, false, false])
    expect(beside([...chords, sound(3000, 500, 0.15), sound(3500, 500)])).not.toContain(true)
  })
})

describe('how long a recording takes to come up', () => {
  /** What an instrument of these says of a note of so many seconds. */
  const climbOf = async (recordings: readonly Recorded[], seconds = 1) => {
    const { plays } = await soundOf(recordings, 'winds')
    const asked = [{ note: 60, gain: 0.7, seconds }]
    return plays.kind === 'instrument' ? plays.climbs?.(asked)[0] : undefined
  }

  it('is long where it comes up evenly, and not where it swells once it is there', async () => {
    const step = 2 * Math.PI * noteFrequency(60)
    /** Half as loud as it ever is after so many seconds, and at that a whole second later. */
    const swelling = (halfSec: number) =>
      take(3, (sec) => {
        const level = sec < halfSec ? sec / halfSec / 2 : Math.min(1, (1 + sec - halfSec) / 2)
        return 0.1 * level * Math.sin(step * sec)
      })
    expect(await climbOf(strings({ climb: 0.5 }))).toBeGreaterThan(0.24)
    expect(await climbOf(strings({ climb: 0.1 }))).toBeLessThan(0.12)
    expect(await climbOf([{ note: 60, audio: swelling(0) }])).toBeLessThan(0.05)
    expect(await climbOf([{ note: 60, audio: swelling(0.15) }])).toBeLessThan(0.24)
  })

  it('is that of the quickest where a note plays several recordings at once', async () => {
    const both = [...strings({ climb: 0.5 }), ...strings({ climb: 0.1 })]
    expect(await climbOf(both)).toBeLessThan(0.12)
  })

  it('is none for a note that is begun where its recording is under way', async () => {
    expect(await climbOf(strings({ climb: 0.5 }), 0.1)).toBe(0)
  })

  it('is that of the take which is played, where a note between two is begun under way', async () => {
    // Two takes in turn, of which the second comes up slowly. The short note takes none of their turns.
    const takes = [0.05, 0.5].flatMap((climb, i) =>
      strings({ climb }).map((one) => ({
        ...one,
        zone: { ...one.zone, turn: { group: one.note, position: i + 1, of: 2 } },
      })),
    )
    const { plays } = await soundOf(takes, 'winds')
    const asked = [1, 0.1, 1, 1].map((seconds) => ({ note: 60, gain: 0.7, seconds }))
    const climbs = plays.kind === 'instrument' ? plays.climbs?.(asked) : undefined
    expect(climbs?.map((sec) => (sec > 0.24 ? 'slow' : sec > 0 ? 'soon' : 'at once'))).toEqual([
      ...['soon', 'at once', 'slow', 'soon'],
    ])
  })
})

/** An instrument of recordings that a wind plays, of which none is ever read. */
const reed: PartSound = {
  ...{ id: 'a-reed', name: 'A reed', role: 'lead', hand: 'winds' },
  plays: {
    kind: 'instrument',
    patch: {
      ...{ id: 'a-reed', name: 'A reed', category: 'instrument', description: '', effects: [] },
      instrument: { deviceId: 'zone-sampler', params: { release: USUAL } },
    },
    zones: (notes) =>
      Promise.resolve([
        { notes: notes.map((_, i) => i), zones: { samples: [], fields: new Float32Array(0) } },
      ]),
  } satisfies InstrumentSound,
}

/** The jobs of a part that plays this: of each hand its settings and how many notes it has, and the course of its release. */
async function jobsOf(play: Play, part: JsonObject = {}, moves: JsonObject = {}) {
  const over = { part: { performing: { bend: 0, close: 0, length: 0 }, ...part }, moves }
  const { parts } = await partOf(reed, play, over)
  const jobs = await Promise.all(parts[0].work.map(({ job }) => job()))
  return jobs.map(({ hands = [], moves }) => ({
    hands: hands.map(({ settings, notes }) => [settings?.release, notes.length]),
    points: moves.flatMap(({ param, points }) => (param === 'release' ? points : [])),
  }))
}

describe('the work of a part that sounds one note at a time', () => {
  it('has one hand for all of its notes, each with a time of its own', async () => {
    // Half a second each, of which the third is let go a tenth of a second before the next.
    const [{ hands, points }, ...others] = await jobsOf('C4:1 E4 G4:.8 r:.2 C5:1')
    expect(others).toEqual([])
    expect(hands).toEqual([[undefined, 4]])
    expect(points.map(({ value }) => value)).toEqual([
      ...[USUAL, 0.15, 0.15, USUAL, USUAL, 0.15, 0.15, USUAL],
      ...[USUAL, expect.closeTo(0.65, 6), expect.closeTo(0.65, 6), USUAL],
    ])
    // Each is gone before it is set back, but for the third: that still goes when the last one ends.
    expect(points.map(({ timeSec }) => timeSec)).toEqual(
      [
        ...[0.5 - SETS, 0.5, 0.65, 0.65 + SETS, 1 - SETS, 1, 1.15, 1.15 + SETS],
        ...[1.4 - SETS, 1.4, 2 - SETS, 2],
      ].map((sec): unknown => expect.closeTo(sec, 5)),
    )
  })

  it('has another hand for a chord that rings on under the notes after it', async () => {
    const [{ hands }] = await jobsOf('[C4 E4]:1 G4:.5 C5 D5:2')
    expect(hands).toEqual([
      [undefined, 3],
      [USUAL, 2],
    ])
    expect((await jobsOf('[C4 E4]:1 [D4 F4] [E4 G4] [C4 E4]'))[0]).toEqual({
      ...{ hands: [[undefined, 8]], points: [] },
    })
  })

  it('is told nothing by a chord with a hand of its own, however soon that ends', async () => {
    // The note before the chord is not gone yet when the chord ends an eighth of a second after it.
    const [{ hands, points }] = await jobsOf('C4:1 [E4 G4]:.25 C5:.25 D5:2.5')
    expect(hands).toEqual([
      [undefined, 3],
      [USUAL, 2],
    ])
    expect(points.map(({ timeSec }) => timeSec)).toEqual(
      [0.5 - SETS, 0.5, 0.65, 0.65 + SETS, 0.75 - SETS, 0.75, 0.9, 0.9 + SETS].map((sec): unknown =>
        expect.closeTo(sec, 5),
      ),
    )
  })

  it('leaves it to the piece where that says how long they ring on', async () => {
    const [set] = await jobsOf('C4:1 E4 G4 C5', { params: { release: 0.5 } })
    expect(set).toEqual({ hands: [[undefined, 4]], points: [] })
    const [moved] = await jobsOf('C4:1 E4 G4 C5', {}, { 'it.zone-sampler.release': [0.3, 1] })
    expect(moved.hands).toEqual([[undefined, 4]])
    expect(moved.points.map(({ value }) => value)).not.toContain(0.15)
  })
})
