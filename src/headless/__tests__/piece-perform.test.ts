import { describe, expect, it } from 'vitest'
import { type JsonObject } from '../../core/json'
import { type PartSound } from '../piece/format'
import { perform, type PlayedPart } from '../piece/perform'
import { Timeline } from '../piece/timeline'
import { pieceOf, recording, STRICT } from './piece-support'

/** What the parts of a document play, by their names. */
async function played(
  document: JsonObject,
  ...sounds: readonly PartSound[]
): Promise<Record<string, PlayedPart>> {
  const piece = await pieceOf({ feel: STRICT, ...document }, ...sounds)
  const parts = perform(piece, new Timeline(piece.form, piece.loop))
  return Object.fromEntries(parts.map((each) => [each.part.name, each]))
}

const PIANO = { sound: 'felt-piano' }
/** One part and one section: what most of these need. */
const one = (play: unknown, more: JsonObject = {}, part: JsonObject = PIANO): JsonObject => ({
  parts: { a: part },
  sections: { A: { bars: 2, play: { a: play } } as JsonObject },
  ...more,
})

const round = (value: number): number => Math.round(value * 1e6) / 1e6
const times = ({ notes }: PlayedPart): number[] => notes.map(({ atSec }) => round(atSec))
const lengths = ({ notes }: PlayedPart): number[] => notes.map(({ durSec }) => round(durSec))

describe('what is played', () => {
  it('lies where the tempo of its section puts it', async () => {
    const { a } = await played({
      parts: { a: PIANO },
      sections: {
        A: { bars: 1, play: { a: 'C4:2 D4:2' } },
        B: { bars: 1, tempo: 60, play: { a: 'E4:1 F4:3' } },
      },
      form: 'A B A',
    })
    expect(times(a)).toEqual([0, 1, 2, 3, 6, 7])
    expect(lengths(a)).toEqual([1, 1, 1, 3, 1, 1])
    expect(a.notes.map(({ note, beat }) => [note, beat])).toEqual([
      ...[
        [60, 0],
        [62, 2],
        [64, 4],
        [65, 5],
      ],
      ...[
        [60, 8],
        [62, 10],
      ],
    ])
  })

  it('comes ever later where the tempo slows down', async () => {
    const { a } = await played(
      one('C4:4 | D4:4', {
        sections: { A: { bars: 2, tempo: [120, 60], play: { a: 'C4:4 | D4:4' } } },
      }),
    )
    // Beats last from half a second to a whole one, so the second half takes longer than the first.
    const [, second] = times(a)
    expect(second).toBeCloseTo((60 / 7.5) * Math.log(120 / 90), 6)
    expect(lengths(a)[1]).toBeCloseTo((60 / 7.5) * Math.log(90 / 60), 6)
  })

  it('strays from its place as a hand does, a chord together, and never before the start', async () => {
    const chords = '[C4 E4 G4]:1 [D4 F4 A4]:1 [E4 G4 B4]:1 [F4 A4 C5]:1'
    const loose = await played(one(chords, { feel: { loose: 1, touch: 1 } }))
    const strict = await played(one(chords))
    const apart = loose.a.notes.map(({ atSec }, i) => atSec - strict.a.notes[i].atSec)
    expect(Math.max(...apart.map(Math.abs))).toBeGreaterThan(0.004)
    expect(Math.max(...apart.map(Math.abs))).toBeLessThanOrEqual(0.03)
    expect(new Set(loose.a.notes.map(({ atSec }) => atSec)).size).toBe(8)
    expect(Math.min(...loose.a.notes.map(({ atSec }) => atSec))).toBeGreaterThanOrEqual(0)
    expect(new Set(loose.a.notes.map(({ gain }) => gain)).size).toBeGreaterThan(8)
    expect(new Set(strict.a.notes.map(({ gain }) => gain))).toEqual(new Set([0.72]))
  })

  it('leaves every other section as it was played when one is changed', async () => {
    const song = (second: string): JsonObject => ({
      parts: { a: PIANO },
      feel: { loose: 1, touch: 1 },
      sections: {
        A: { bars: 1, play: { a: 'C4:1 D4:1 E4:1 F4:1' } },
        B: { bars: 1, play: { a: second } },
      },
      form: 'A B A',
    })
    const before = (await played(song('G4:2 A4:2'))).a.notes
    const after = (await played(song('G4:1 A4:1 B4:1 C5:1'))).a.notes
    expect(after.slice(0, 4)).toEqual(before.slice(0, 4))
    expect(after.slice(8)).toEqual(before.slice(6))
    // The second time is not the first time again.
    const [first, second] = [after.slice(0, 4), after.slice(8)]
    expect(second.map(({ gain }) => gain)).not.toEqual(first.map(({ gain }) => gain))
  })

  it('begins with its pickup, which a piece that loops plays over its own end', async () => {
    const section = { A: { bars: 2, pickup: 1, play: { a: 'A3:1 | C4:4 | E4:4' } } }
    const once = await played(one(null, { sections: section }))
    expect(times(once.a)).toEqual([0, 0.5, 2.5])
    const loops = await played(one(null, { sections: section, loop: true }))
    expect(times(loops.a)).toEqual([0, 2, 3.5])
    expect(loops.a.notes.map(({ note }) => note)).toEqual([60, 64, 57])
  })
})

describe('what rings out', () => {
  const beat = { steps: { kick: 'x.......x.......', snare: '....x...........' } }
  const kit = { sound: 'drum-kit' }

  it('is a drum, until that drum is struck again', async () => {
    const { a } = await played(one(beat, {}, kit))
    const of = (key: number): number[] =>
      a.notes.filter(({ note }) => note === key).map(({ durSec }) => round(durSec))
    expect(of(60)).toEqual([1, 1, 1, 8])
    expect(of(62)).toEqual([2, 8])
  })

  it('rings into the next round of a piece that loops', async () => {
    const { a } = await played(one({ steps: { kick: 'x...|' } }, { loop: true }, kit))
    expect(lengths(a)).toEqual([2, 2])
  })

  it('is a recording, which is one thing however it is struck', async () => {
    const hit = recording('hit', { seconds: 1.2 })
    const { a } = await played(one('x...x...........', {}, { sound: 'hit' }), hit)
    expect(times(a)).toEqual([0, 0.5, 2, 2.5])
    expect(lengths(a)).toEqual([0.5, 1.2, 0.5, 1.2])
  })

  it('is let go as written where its notes are written, and is shorter the higher it is', async () => {
    const hit = recording('hit', { seconds: 1.2, note: 60 })
    const { a } = await played(one('C4:1 C4:3 | C5:3 C6:1', {}, { sound: 'hit' }), hit)
    expect(lengths(a)).toEqual([0.5, 1.2, 0.6, 0.3])
  })
})

describe('what is held', () => {
  const song = (...plays: unknown[]): JsonObject => ({
    parts: { a: { sound: 'drone' } },
    sections: Object.fromEntries(
      plays.map((play, i) => ['ABCD'[i], { bars: 1, play: { a: play } } as JsonObject]),
    ),
  })
  const held = ({ held: all }: PlayedPart): unknown[] =>
    all.map(({ atSec, durSec, note, round: goes }) => [
      note,
      atSec,
      durSec,
      ...(goes ? ['round'] : []),
    ])

  it('goes on through every section that holds it, each note by itself', async () => {
    const { a } = await played(
      song({ hold: ['D3', 'A3'] }, { hold: ['D3', 'G3'] }, 'off', { hold: 'D3' }),
    )
    expect(held(a)).toEqual([
      [50, 0, 4],
      [57, 0, 2],
      [55, 2, 2],
      [50, 6, 2],
    ])
  })

  it('goes over the join of a piece that loops, or all the way round it', async () => {
    const over = await played({ ...song({ hold: 'D3' }, 'off', { hold: 'D3' }), loop: true })
    expect(held(over.a)).toEqual([[50, 4, 4]])
    const round = await played({ ...song({ hold: 'D3' }, { hold: 'D3' }), loop: true })
    expect(held(round.a)).toEqual([[50, 0, 4, 'round']])
  })

  it('is a bed for as long as it is asked for, and a recording with an end until then', async () => {
    const plays = [{ hold: true }, { hold: true }, { hold: true }]
    const of = async (sound: PartSound, more: JsonObject = {}): Promise<unknown[]> =>
      held((await played({ ...song(...plays), parts: { a: { sound: 'it' } }, ...more }, sound)).a)
    const bed = recording('it', { seconds: 1.5, loop: 'bed' })
    expect(await of(bed)).toEqual([[60, 0, 6]])
    expect(await of(bed, { loop: true })).toEqual([[60, 0, 6, 'round']])
    // Three seconds reach into the second section and not into the third, which begins it again.
    const sweep = recording('it', { seconds: 3 })
    const twice = [
      [60, 0, 3],
      [60, 4, 2],
    ]
    expect(await of(sweep)).toEqual(twice)
    expect(await of(sweep, { loop: true })).toEqual(twice)
  })

  it('is a loop, which begins again where the tempo or the key is another', async () => {
    const facts = { seconds: 2, tempo: 120, hits: true }
    const loop = recording('it', { seconds: 2, loop: facts })
    const { a } = await played(
      {
        parts: { a: { sound: 'it' } },
        key: 'D minor',
        sections: {
          A: { bars: 1, play: { a: { hold: true } } },
          B: { like: 'A', tempo: 130 },
          C: { like: 'B', key: 'E minor' },
        },
        form: 'A A B C',
      },
      loop,
    )
    expect(a.held.map(({ atSec, bpm, key }) => [round(atSec), bpm, key?.root])).toEqual([
      [0, 120, 2],
      [4, 130, 2],
      [round(4 + 240 / 130), 130, 4],
    ])
  })
})

describe('what follows the chords', () => {
  const song = (play: unknown, second: string): JsonObject => ({
    parts: { a: { sound: 'string-bass' } },
    sections: {
      A: { bars: 1, chords: 'Dm', play: { a: play } } as JsonObject,
      B: { bars: 1, chords: second, play: { a: play } } as JsonObject,
    },
  })

  it('goes on from the chord the section before ended on', async () => {
    const chords = { follow: 'chords', voices: 3, range: ['C3', 'C6'] }
    const { a } = await played({ ...song(chords, 'Bb'), parts: { a: PIANO } })
    const [first, second] = [a.notes.slice(0, 3), a.notes.slice(3)].map((each) =>
      each.map(({ note }) => note),
    )
    // Two of the three notes of D minor are in B flat major, and stay where they are.
    expect(first.filter((note) => second.includes(note))).toHaveLength(2)
  })

  it('walks to the first chord of the section that comes next', async () => {
    const walk = { follow: 'bass', line: 'walk' }
    for (const [chord, root] of [
      ['G', 7],
      ['Bb', 10],
      ['Eb', 3],
    ] as const) {
      const { a } = await played(song(walk, chord))
      const [last, arrives] = [a.notes[3].note, a.notes[4].note]
      expect(arrives % 12).toBe(root)
      expect([1, 2, 7]).toContain(Math.abs(arrives - last))
      expect(a.notes).toHaveLength(8)
    }
  })
})
