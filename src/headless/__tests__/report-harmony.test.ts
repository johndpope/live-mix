// What is told of the tones of several parts together. Most of these tones are
// given as they are, so a rule is held against exactly what it was made for.
// The others are made into sound and heard first.

import { describe, expect, it } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { prepare } from '../piece/prepare'
import { type Timeline } from '../piece/timeline'
import { partsGivenBack, ringsInRooms } from '../report/harmony-rooms'
import { faultsIn } from '../report/harmony-rules'
import { type PartHeard, Scene } from '../report/harmony-scene'
import { twelveOf } from '../report/harmony-twelve'
import { TONE_FRAME } from '../report/tones'
import {
  BEAT,
  between,
  faultsOf,
  type MadeTone,
  partHeard,
  partKnown,
  partsTold,
  partWritten,
  soundOf,
  timeOf,
} from './harmony-support'
import { pieceOf } from './piece-support'

/** The same part where the key of each tone is let go so many beats before it is over. */
const letGo = (part: PartHeard, beats: number): PartHeard => ({
  ...part,
  tones: part.tones.map((tone) => ({ ...tone, down: tone.to - (beats * BEAT) / TONE_FRAME })),
})

const frameOf = (sec: number): number => Math.round(sec / TONE_FRAME)

const C = timeOf('C')
const ROOTS: readonly MadeTone[] = [0, 4, 8, 12].map((beat) => [36, beat, 3.8])
const soft = { gain: 0.05 }

describe.each(['its notes', 'ear'] as const)('parts that are heard by %s', (way) => {
  const part = (name: string, tones: readonly MadeTone[], written = tones): PartHeard =>
    partHeard(name, tones, way === 'ear' ? 'ear' : written)

  it('are told of with nothing where a chord stands over its root', () => {
    const chord = [64, 67, 72].map((note): MadeTone => [note, 0, 15.5, soft])
    expect(partsTold([part('bass', ROOTS), part('pad', chord)], C)).toEqual([])
  })

  it('clash where they are a half step apart, with both tones and the beat it begins on', () => {
    const pad: readonly MadeTone[] = [
      [64, 0, 7.8],
      [65, 8, 3.8],
      [64, 12, 3.5],
    ]
    expect(faultsOf([part('keys', [[76, 0, 15.5]]), part('pad', pad)], C)).toEqual([
      'clash 76.0 65.0 at 8',
    ])
  })

  it('are out of tune where a tone that both hold is 20 cents flat in one', () => {
    const pad: readonly MadeTone[] = [
      [67, 0, 7.5],
      [67, 8, 7.5],
    ]
    const flat = pad.map(([note, ...place]): MadeTone => [note - 0.2, ...place])
    const scene = new Scene([part('bass', ROOTS), part('pad', flat, pad)], C)
    const { faults } = faultsIn(scene)
    expect(faults.length).toBeGreaterThan(0)
    for (const { kind, cents = 0 } of faults) {
      expect(kind).toBe('out of tune')
      expect(Math.abs(cents - 20)).toBeLessThan(2)
    }
  })

  it('are told of once where one lies beside the other as a whole, and by how much', () => {
    const notes = [64, 67, 72, 67, 64, 67, 76, 67, 64, 67, 72, 76, 79, 76, 72, 67]
    const tune = notes.map((note, beat): MadeTone => [note, beat, 0.7])
    const moved = (tones: readonly MadeTone[], by: (n: number) => number): MadeTone[] =>
      tones.map(([note, ...place], n) => [note + by(n), ...place])
    const told = (by: (n: number) => number, bass = 0): string[] =>
      faultsOf(
        [
          part(
            'bass',
            moved(ROOTS, () => bass),
            ROOTS,
          ),
          part('tune', moved(tune, by), tune),
        ],
        C,
      )
    expect(told(() => -0.4)).toEqual(['tune -0.40'])
    expect(told(() => 0)).toEqual([])
    // Both lie there, so they are in tune with each other.
    expect(told(() => -0.3, -0.3)).toEqual([])
    expect(told((n) => [-0.4, 0, -0.3, 0.1][n % 4])).not.toContainEqual(
      expect.stringMatching(/^tune/),
    )
  })
})

describe('two tones a half step apart', () => {
  it('are meant where the chord has both, and wrong where it has not', () => {
    const [keys, pad]: MadeTone[][] = [[[77, 0, 7.5]], [[76, 0, 7.5]]]
    expect(between(keys, pad, timeOf('Fmaj7'))).toEqual(['meant 77.0 76.0 at 0 chord'])
    expect(between(keys, pad, timeOf('Am'))).toEqual(['clash 77.0 76.0 at 0'])
  })

  it('are mud in the lows, also where the chord has both', () => {
    // A sub on the root under a recorded bass that walks through the seventh.
    const sub: MadeTone[] = [[31, 0, 3.8]]
    const walks = (up: number): MadeTone[] => [
      [43 + up, 0, 1.4],
      [42 + up, 1.5, 0.9],
      [43 + up, 2.5, 1.4],
    ]
    expect(between(sub, walks(0), timeOf('Gmaj7'))).toEqual(['clash 31.0 42.0 at 1.5 low'])
    expect(between([[67, 0, 3.8]], walks(36), timeOf('Gmaj7'))).toEqual([
      'meant 67.0 78.0 at 1.5 chord',
    ])
    // Under a tune's lowest third only a half step is, and one with an octave: a major seventh stands there well.
    const major = timeOf('Ebmaj7')
    expect(between([[39, 0, 4]], [[50, 0, 4]], major)).toEqual(['meant 39.0 50.0 at 0 chord'])
    expect(between([[51, 0, 4]], [[50, 0, 4]], major)).toEqual(['clash 51.0 50.0 at 0 low'])
    expect(between([[38, 0, 4]], [[51, 0, 4]], major)).toEqual(['clash 38.0 51.0 at 0 low'])
  })

  it('rub from 0.4 of a beat on, and shorter where they come back in three bars', () => {
    // A sung D sharp, 18 cents flat, beside the D of a piano, for a fifth of a second at 130 beats a minute.
    const fast = timeOf('Bm', { bars: 8, tempo: [130, 130] })
    const piano = [0, 4, 8, 12, 16, 20].map((beat): MadeTone => [62, beat, 3])
    const sung = (beats: number, bars: number): MadeTone[] =>
      Array.from({ length: bars }, (_, bar) => [62.82, 4 * bar + 1, beats])
    const told = (beats: number, bars: number): string[] =>
      between(piano, sung(beats, bars), fast).filter((each) => each.startsWith('clash'))
    expect(told(0.45, 1)).toEqual(['clash 62.0 62.8 at 1'])
    expect(told(0.36, 2)).toEqual([])
    expect(told(0.36, 3)).toEqual([1, 5, 9].map((beat) => `clash 62.0 62.8 at ${beat} comes back`))
    // A grace note is over before it is heard as a tone.
    expect(told(0.25, 6)).toEqual([])
  })

  it('rub from 0.75 of a beat on where they are more than two octaves apart', () => {
    // A bass that passes under a tune: far from it only its overtones come near.
    const under = (note: number, beats: number): string[] =>
      between([[74, 0, 4]], [[note, 1, beats]], timeOf('Dm'))
    expect(under(49, 0.5)).toEqual(['clash 74.0 49.0 at 1'])
    expect(under(37, 0.5)).toEqual([])
    expect(under(37, 0.9)).toEqual(['clash 74.0 37.0 at 1'])
  })

  it('are no mud in the lows where what lies there of one of them is cut off', () => {
    // A cello that comes through a small amplifier, over a bass on the root.
    const inDb = timeOf('Dbmaj7')
    const over = (partials: readonly number[]): string[] => {
      const [bass, cello]: MadeTone[][] = [[[37, 0, 8]], [[48, 0, 8, { gain: 0.05, partials }]]]
      return faultsOf([partHeard('bass', bass, bass), partHeard('cello', cello, cello)], inDb)
    }
    expect(over([1, 2, 3, 4, 5])).toEqual(['clash 37.0 48.0 at 0 low'])
    expect(over([3, 4, 5, 6])).toEqual([])
  })

  it('do not rub where one is far softer than the other or than all there is', () => {
    const [low, high]: MadeTone[][] = [[[64, 0, 4]], [[65, 0, 4]]]
    const at = (gain: number): string[] =>
      between(
        low,
        high.map(([note, beat, beats]) => [note, beat, beats, { gain }]),
        C,
      )
    expect(at(0.0126)).toContain('clash 64.0 65.0 at 0')
    expect(at(0.0079)).not.toContain('clash 64.0 65.0 at 0')
  })

  it('are wrong only where they are heard beside the rest: a clash to 22 dB under it, and what is out of tune or outside to 17', () => {
    /** Both parts beside a drum that makes all of it so much louder than each of their tones. */
    const under = (db: number, one: MadeTone[], other: MadeTone[]): string[] => {
      const drum = Math.sqrt(0.01 * 10 ** (db / 10) - 0.02)
      const rest = partKnown('drums', [[36, 0, 16, { gain: drum }]], C, true)
      return faultsOf([partKnown('one', one, C), partKnown('other', other, C), rest], C)
    }
    const [low, high, flat]: MadeTone[][] = [[[64, 0, 4]], [[65, 0, 4]], [[63.7, 0, 4]]]
    expect(under(21, low, high)).toEqual(['clash 64.0 65.0 at 0'])
    expect(under(23, low, high)).toEqual([])
    expect(under(16, low, flat)).toEqual(['out of tune 64.0 63.7 at 0'])
    expect(under(18, low, flat)).toEqual([])
    const [fifth, outside]: MadeTone[][] = [[[67, 0, 4]], [[61, 8, 4]]]
    expect(under(16, fifth, outside)).toEqual(['outside 61.0 at 8'])
    expect(under(18, fifth, outside)).toEqual([])
  })

  it('are meant where one is on its way: a passing tone, a step to a tone of the chord, a suspension', () => {
    const held: MadeTone[] = [[64, 0, 15]]
    type Step = readonly [note: number, beats: number]
    const line = (...notes: readonly Step[]): MadeTone[] => {
      let beat = 0
      return notes.map(([note, beats]) => {
        beat += beats
        return [note, beat - beats, beats]
      })
    }
    const ofLine = (...notes: readonly Step[]): string[] => between(held, line(...notes), C)
    expect(ofLine([67, 2], [65, 1], [64, 5])).toEqual(['meant 64.0 65.0 at 2 passing'])
    expect(ofLine([60, 4], [63, 1], [64, 3])).toEqual(['meant 64.0 63.0 at 4 leads on'])
    expect(ofLine([72, 2], [65, 2], [64, 4])).toEqual(['meant 64.0 65.0 at 2 suspended'])
    // An instrument that sounds an octave under its keys moves by the same steps there.
    const doubled = line([67, 2], [65, 1], [64, 5]).flatMap((tone): MadeTone[] => {
      const [note, ...place] = tone
      return [tone, [note - 12, ...place]]
    })
    expect(between(held, doubled, C)).toEqual([
      'meant 64.0 65.0 at 2 passing',
      'meant 64.0 53.0 at 2 passing',
    ])
    // A fifth that an instrument sounds over each of its keys makes no chords of a line.
    const keys = partWritten('one', line([67, 2], [65, 1], [64, 5]), C)
    const fifths = partKnown('one', line([74, 2], [72, 1], [71, 5]), C)
    const added = fifths.tones.map((tone) => ({ ...tone, isAdded: true }))
    const adds = [{ what: 'second' as const, by: 7, beside: -6, share: 1 }]
    const mixed = { ...keys, tones: [...keys.tones, ...added], adds }
    expect(faultsOf([partKnown('other', held, C), mixed], C)).toEqual([])
    // Where the octave covers the key itself, the line goes on in what is heard of it.
    const covered = partKnown('one', line([67, 2], [65, 1], [52, 5]), C)
    const tones = covered.tones.map((tone) => ({ ...tone, isAdded: tone.note < 60 }))
    expect(faultsOf([partKnown('other', held, C), { ...covered, tones }], C)).toEqual([])
    // The same tone that goes nowhere is wrong.
    expect(ofLine([72, 2], [65, 2], [72, 4])).toEqual(['clash 64.0 65.0 at 2'])
    // One step is enough for half a beat, where the scale has the tone.
    expect(ofLine([67, 2], [65, 0.5], [72, 5])).toEqual(['meant 64.0 65.0 at 2 passing'])
    expect(ofLine([72, 2], [65, 0.5], [67, 5])).toEqual(['meant 64.0 65.0 at 2 passing'])
    expect(ofLine([67, 2], [65, 1], [72, 5])).toEqual(['clash 64.0 65.0 at 2'])
    expect(ofLine([62, 2], [63, 0.5], [72, 5])).toEqual(['clash 64.0 63.0 at 2'])
  })

  it('are meant where one only rings on after its key, while its part has gone on', () => {
    const bass: MadeTone[] = [[52, 4, 6]]
    const lead: MadeTone[] = [
      [77, 0, 6],
      [67, 4, 4],
    ]
    const told = (one: PartHeard): string[] => partsTold([one, partKnown('bass', bass, C)], C)
    const known = partKnown('lead', lead, C)
    expect(told(letGo(known, 2))).toEqual(['meant 77.0 52.0 at 4 rings on'])
    expect(told(known)).toEqual(['clash 77.0 52.0 at 4'])
    // For two beats and no longer where it does not fade, from a tenth of a second after the key.
    const long = partKnown('lead', [[77, 0, 8], ...lead.slice(1)], C)
    expect(told(letGo(long, 4))).toEqual(['clash 77.0 52.0 at 6.25'])
    const fades = {
      ...long,
      tones: long.tones.map((tone) => ({
        ...tone,
        level: tone.level.map((level, i) => level - Math.max(0, i - (4 * BEAT) / TONE_FRAME) * 0.2),
      })),
    }
    expect(told(letGo(fades, 4))).toEqual(['meant 77.0 52.0 at 4 rings on'])
    // One that goes by step is a line, also where each of its tones rings into the next.
    const line: MadeTone[] = [
      [67, 0, 4],
      [65, 2, 3],
      [64, 3, 7],
    ]
    const pad = partKnown('pad', [[64, 0, 15]], C)
    expect(faultsOf([pad, letGo(partKnown('lead', line, C), 2)], C)).toEqual([])
  })

  it('rub where the ring of a short key is all there is of a tone', () => {
    // A struck bar: its key is up at once, and it sounds until the next.
    const struck = partKnown(
      'bars',
      [
        [65, 0, 1.4],
        [72, 1.5, 1.4],
      ],
      C,
    )
    const pad = partKnown('pad', [[64, 0, 15]], C)
    expect(faultsOf([letGo(struck, 1.3), pad], C)).toEqual(['clash 65.0 64.0 at 0'])
  })

  it('are meant where one is held through the chords that change over it', () => {
    const turns = timeOf('E B E B')
    const third: MadeTone[] = [4, 12].map((beat) => [75, beat, 3.8])
    const through = between([[40, 0, 16]], third, turns)
    expect(through).toEqual([4, 12].map((beat) => `meant 40.0 75.0 at ${beat} pedal`))
    // One that is struck with the chord it does not belong to is wrong.
    const struck = between([[40, 4, 4]], third, turns)
    expect(struck).toEqual(['clash 40.0 75.0 at 4'])
    // And so is one that nothing in the scale has, and one that is only held over the next change.
    const outside = between([[41, 0, 16]], [[76, 0, 3.8]], turns)
    expect(outside).toContain('clash 41.0 76.0 at 0')
    expect(between([[40, 0, 8]], third, turns)).toEqual(['clash 40.0 75.0 at 4'])
    // A bass that is struck again on the same key stays on it as well.
    const again = Array.from({ length: 16 }, (_, beat): MadeTone => [40, beat, 0.7])
    expect(
      faultsOf([partKnown('one', again, turns), partKnown('other', third, turns)], turns),
    ).toEqual([])
    // A part that has one tone in all of its chords stays on none: it moves with the others.
    const chords = [0, 4, 8, 12].flatMap((beat, n): MadeTone[] => [
      [52, beat, 3.8],
      [n % 2 ? 58 : 56, beat, 3.8],
    ])
    expect(
      faultsOf([partKnown('one', chords, turns), partKnown('other', third, turns)], turns),
    ).toEqual(expect.arrayContaining(['clash 52.0 75.0 at 4', 'clash 52.0 75.0 at 12']))
    // Nor does a chord that is held over the next ones: that is a chord against a chord.
    const held: MadeTone[] = [40, 44, 47].map((note) => [note, 0, 16])
    expect(
      faultsOf([partKnown('one', held, turns), partKnown('other', third, turns)], turns),
    ).toEqual(expect.arrayContaining(['clash 40.0 75.0 at 4', 'clash 40.0 75.0 at 12']))
  })

  it('are meant for the octave that an instrument adds to such a key, and not for another note of it', () => {
    const turns = timeOf('E B E B')
    const third = partKnown(
      'other',
      [4, 12].map((beat): MadeTone => [75, beat, 3.8]),
      turns,
    )
    /** A key that is struck in every bar, and what its instrument adds to it so many half steps over it. */
    const told = (key: number, what: 'octave' | 'second', by: number): string[] => {
      const bars = [0, 4, 8, 12]
      const line = (note: number): MadeTone[] => bars.map((beat) => [note, beat, 3.8])
      const keys = partWritten('one', line(key), turns)
      const over = partKnown('one', line(key + by), turns)
      const added = over.tones.map((tone) => ({ ...tone, isAdded: true }))
      const adds = [{ what, by, beside: -6, share: 1 }]
      return faultsOf([{ ...keys, tones: [...keys.tones, ...added], adds }, third], turns)
    }
    expect(told(28, 'octave', 12)).toEqual([])
    // The fifth over an A, which stays as long.
    expect(told(33, 'second', 7)).toEqual(['clash 40.0 75.0 at 4', 'clash 40.0 75.0 at 12'])
    // An E that is held with a fifth over it is one key, and no chord that is held over the next one.
    expect(told(40, 'second', 7)).toEqual([])
  })

  it('are meant in the lows as well where a pedal is one of them, but for two basses', () => {
    const turns = timeOf('Ebmaj7 Cm9 Ebmaj7 Cm9')
    const seventh: MadeTone[] = [0, 4, 8, 12].map((beat) => [50, beat, 3.8])
    expect(between([[51, 0, 16]], seventh, turns)).toEqual(
      [0, 4, 8, 12].map((beat) => `meant 51.0 50.0 at ${beat} pedal`),
    )
    const deep = seventh.map(([note, ...place]): MadeTone => [note - 12, ...place])
    expect(
      faultsOf([partKnown('one', [[39, 0, 16]], turns), partKnown('other', deep, turns)], turns),
    ).toHaveLength(4)
  })

  it('are meant where a line bends a third over a chord with a minor seventh', () => {
    const line: MadeTone[] = [
      [67, 0, 2],
      [63, 2, 2],
      [60, 4, 4],
    ]
    expect(between([[64, 0, 15]], line, timeOf('C7'))).toEqual(['meant 64.0 63.0 at 2 blue'])
    expect(between([[64, 0, 15]], line, C)).toContain('clash 64.0 63.0 at 2')
  })

  it('are meant where a sound plays by itself, as chimes do, and stays in the scale', () => {
    const inC = timeOf('C', { key: 'C major' })
    const pad = partKnown('pad', [[64, 0, 15]], inC)
    const chimes = (note: number): string[] =>
      partsTold([pad, { ...partKnown('chimes', [[note, 4, 3]], inC), isFree: true }], inC)
    expect(chimes(65)).toEqual(['meant 64.0 65.0 at 4 by itself'])
    expect(chimes(63)).toEqual(['clash 64.0 63.0 at 4', 'outside 63.0 at 4'])
  })

  it('are not told of within one part', () => {
    const chord = [71, 72].map((note): MadeTone => [note, 0, 8])
    expect(faultsOf([partKnown('keys', chord, timeOf('Am'))], timeOf('Am'))).toEqual([])
  })
})

describe('the chord before', () => {
  const change = timeOf('Eb Dm Eb Dm')

  it('only rings on where it is over within a beat or so', () => {
    const next: MadeTone[] = [[74, 4, 1.2]]
    expect(between([[75, 0, 4.9]], next, change)).toEqual(['meant 75.0 74.0 at 4 rings on'])
    expect(between([[75, 0, 8]], next, change)).toContain('clash 75.0 74.0 at 4')
  })

  /** An E flat that goes on into the D of the next bar, so much louder than that. */
  const rings = (db: number, beats: number): string[] =>
    between(
      [[51, 0, 4 + beats, { gain: 0.1 * 10 ** (db / 20) }]],
      [
        [55, 0, 4],
        [50, 4, 4],
      ],
      change,
    )

  it('may ring on for a beat, and is wrong in the lows where it stands over the new one', () => {
    expect(rings(-3, 1)).toEqual(['meant 51.0 50.0 at 4 rings on'])
    expect(rings(5, 1)).toEqual(['clash 51.0 50.0 at 4 chord before'])
  })

  it('is no fault where the new one is louder in another octave', () => {
    const over = (gain: number): string[] =>
      between(
        [[51, 0, 5, { gain: 0.1 * 10 ** 0.25 }]],
        [
          [50, 4, 4],
          [38, 4, 4, { gain }],
        ],
        change,
      )
    expect(over(0.1)).toContain('clash 51.0 50.0 at 4 chord before')
    expect(over(0.2)).toEqual(['meant 51.0 50.0 at 4 rings on', 'meant 51.0 38.0 at 4 rings on'])
  })

  it('is no fault where all that sounds is so much louder that it is hardly heard', () => {
    const under = (db: number): string[] => {
      // It lies between two keys, so nothing is told of itself.
      const drum: MadeTone[] = [[44.5, 0, 8, { gain: 0.1 * 10 ** (db / 20) }]]
      const parts = [
        partKnown('pad', [[51, 0, 5, { gain: 0.1 * 10 ** 0.25 }]], change),
        partKnown('bass', [[50, 4, 4]], change),
        partKnown('drum', drum, change, true),
      ]
      return faultsOf(parts, change)
    }
    expect(under(15)).toEqual(['clash 51.0 50.0 at 4 chord before'])
    expect(under(19)).toEqual([])
  })

  it('is told of with how far it stands over the new one', () => {
    const scene = new Scene(
      [
        partKnown('pad', [[51, 0, 5, { gain: 0.1 * 10 ** 0.25 }]], change),
        partKnown('bass', [[50, 4, 4]], change),
      ],
      change,
    )
    expect(faultsIn(scene).faults[0].over).toBeCloseTo(5, 3)
  })
})

describe('a room', () => {
  /**
   * What is told where a room gives `old` back for two seconds, so many dB over
   * the `fresh` one that a bass plays after the change. `own` is by how many dB
   * the pad itself has it over that one, where it does not end with its key.
   */
  const told = (
    chords: string,
    [old, fresh]: readonly [number, number],
    db: number,
    others: (timeline: Timeline) => readonly PartHeard[] = () => [],
    under: readonly MadeTone[] = [],
    back: readonly string[] = ['pad'],
    own?: number,
  ): string[] => {
    const change = timeOf(chords)
    const pad: MadeTone[] = [[old, 0, 4]]
    const bass: MadeTone[] = [[fresh, 4, 4], ...under]
    const ringing = (over: number): MadeTone => {
      const gain = 0.1 * 10 ** ((over + 3) / 20)
      return [old, 4, 4, { gain, dies: 15, partials: 1 }]
    }
    const parts = [partHeard('pad', pad), partHeard('bass', bass), ...others(change)]
    const scene = new Scene(parts, change)
    const alone = (tones: readonly MadeTone[]): PlanarAudio => ({
      channels: soundOf(tones, { rate: 12_000 }),
      sampleRate: 12_000,
    })
    const held: MadeTone[] = own === undefined ? [] : [ringing(own)]
    return ringsInRooms(scene, alone([...pad, ...bass, ringing(db)]), {
      back: new Set(back),
      soundOf: (part) => alone(part === 'pad' ? [...pad, ...held] : bass),
    }).map(
      ({ one, other, over = 0, from, isInRoom = false }) =>
        `${one.part} ${one.note.toFixed(0)} over ${other?.part} ${other?.note.toFixed(0)} from ${from} by ${over.toFixed(0)} dB${isInRoom ? '' : ', by itself'}`,
    )
  }
  const RINGS = 'Eb Dm Eb Dm'
  /** The change comes on the fifth beat, after two seconds. */
  const at = (4 * BEAT) / TONE_FRAME

  it('that gives a low tone of the chord before back louder than the new one is told of, with by how much', () => {
    expect(told(RINGS, [51, 50], 5)).toEqual([`pad 51 over bass 50 from ${at} by 5 dB`])
    expect(told(RINGS, [51, 50], -4)).toEqual([])
    // A whole step is milder, and high up neither is mud.
    expect(told('D C D C', [50, 48], 5)).toEqual([`pad 50 over bass 48 from ${at} by 5 dB`])
    expect(told('D C D C', [50, 48], 2)).toEqual([])
    expect(told(RINGS, [63, 62], 5)).toEqual([])
  })

  it('is not what gives it back where the part itself holds it as long', () => {
    const over = (own: number): string[] => told(RINGS, [51, 50], 5, () => [], [], ['pad'], own)
    expect(over(4)).toEqual([`pad 51 over bass 50 from ${at} by 5 dB, by itself`])
    // What it holds itself is under the new tone, and only with the room over it.
    expect(over(-4)).toEqual([`pad 51 over bass 50 from ${at} by 5 dB`])
  })

  it('is not told of where something else sounds there', () => {
    // The third partial of a low A flat is an E flat, and a drum has all that is low in it.
    const low = (): PartHeard[] => [partHeard('low', [[32, 4, 4, { gain: 0.3 }]])]
    expect(told(RINGS, [51, 50], 5, low)).toEqual([])
    const drum = (timeline: Timeline): PartHeard[] => [
      partKnown('drum', [[38, 4, 2, { gain: 0.5 }]], timeline, true),
    ]
    expect(told(RINGS, [51, 50], 5, drum)).toEqual([])
  })

  it('is not told of where the new note is louder in another octave', () => {
    // A bass that plays a low D has the D over it as an overtone, and nobody hears a ring under the low one.
    const low = (gain: number): MadeTone[] => [[38, 4, 4, { gain, partials: 1 }]]
    const none = (): PartHeard[] => []
    expect(told(RINGS, [51, 50], 5, none, low(0.05))).toEqual([
      `pad 51 over bass 38 from ${at} by 13 dB`,
      `pad 51 over bass 50 from ${at} by 5 dB`,
    ])
    expect(told(RINGS, [51, 50], 5, none, low(0.4))).toEqual([])
  })

  it('is looked for behind those parts alone that something gives back', async () => {
    // What another part plays there looks the same where no tone was heard in it.
    expect(told(RINGS, [51, 50], 5, () => [], [], ['bass'])).toEqual([])
    const back = async (more: JsonObject, pad: JsonObject = {}): Promise<string[]> => {
      const piece = await pieceOf({
        parts: { pad: { sound: 'flute', ...pad }, bass: 'string-bass' },
        sections: { A: { bars: 1, play: { pad: 'C4:4', bass: 'C2:4' } } },
        ...more,
      })
      return [...partsGivenBack(prepare(piece, 48_000))]
    }
    const hall = { spaces: { hall: 'hall-reverb' } }
    expect(await back(hall, { send: { hall: -12 } })).toEqual(['pad'])
    // What a part goes through by itself is in its own sound, and is heard there.
    expect(await back({}, { effects: ['hall-reverb'] })).toEqual([])
    const through = (...effects: string[]): JsonObject => ({ groups: { both: { effects } } })
    expect(await back(through('delay'), { group: 'both' })).toEqual(['pad'])
    expect(await back(through('compressor'), { group: 'both' })).toEqual([])
    expect(await back({ mix: { effects: ['spectral-blur'] } })).toEqual(['pad', 'bass'])
    expect(await back({ mix: { effects: ['parametric-eq', 'compressor'] } })).toEqual([])
  })
})

describe('a tone outside', () => {
  it('is one that neither the chord nor the scale has, held for a beat', () => {
    const tones = (note: number, beats: number): MadeTone[] => [
      [67, 0, 4],
      [note, 4, beats],
      [67, 8, 4],
    ]
    const alone = (note: number, beats: number, timeline = C): string[] =>
      partsTold([partKnown('lead', tones(note, beats), timeline)], timeline)
    expect(alone(61, 2)).toEqual(['outside 61.0 at 4'])
    expect(alone(61, 0.8)).toEqual([])
    expect(alone(62, 2)).toEqual([])
    // F sharp is in no chord here, and it is in the key.
    const inG = timeOf('G C D G', { key: 'G major' })
    expect(alone(66, 2, inG)).toEqual([])
    // A minor key has its sixth and its seventh raised as well.
    expect(alone(69, 2, timeOf('Cm', { key: 'C minor' }))).toEqual([])
    expect(alone(64, 2, timeOf('Cm', { key: 'C minor' }))).toEqual(['outside 64.0 at 4'])
  })

  it('is held against the key that is written, where no chord is', () => {
    // An F sharp over C, E and G. By these notes alone the scale of G is as near as that of C.
    const pad = [48, 64, 67].map((note): MadeTone => [note, 0, 15.8])
    const told = (key: string): string[] =>
      between(pad, [[78, 8, 2]], timeOf('', { key })).filter((each) => each.startsWith('outside'))
    expect(told('C major')).toEqual(['outside 78.0 at 8'])
    expect(told('G major')).toEqual([])
    expect(told('')).toEqual([])
  })

  it('is held against the scale of its own part of the piece', () => {
    // Twenty bars in C and twenty in E: the C sharp of the second half is wrong in the first.
    const both = [...Array<string>(20).fill('C'), ...Array<string>(20).fill('E')].join(' | ')
    const long = timeOf(both, { bars: 40 })
    const told = partsTold(
      [
        partKnown(
          'lead',
          [
            [61, 9, 2],
            [61, 129, 2],
          ],
          long,
        ),
      ],
      long,
    )
    expect(told).toEqual(['outside 61.0 at 9'])
  })
})

describe('a tone of a part', () => {
  const STEPS = [55, 60, 58, 62, 55, 60, 58, 62, 55, 60, 58, 62, 55, 60, 58, 62]
  const bass = (off: Readonly<Record<number, number>>): MadeTone[] =>
    STEPS.map((note, beat) => [note + (off[note] ?? 0), beat, 0.8])

  it('is out of tune where it lies beside the rest of its part each time', () => {
    const inG = timeOf('Gm')
    // Its G and B flat are right. Its C is 25 cents flat and its D 40, as a loop was played.
    const told = partsTold([partKnown('bass', bass({ 60: -0.25, 62: -0.4 }), inG)], inG)
    expect(told).toEqual([
      ...[1, 5, 9, 13].map((beat) => `out of tune 59.8 at ${beat} this note`),
      ...[3, 7, 11, 15].map((beat) => `out of tune 61.6 at ${beat} this note`),
    ])
    expect(partsTold([partKnown('bass', bass({ 60: -0.15 }), inG)], inG)).toEqual([])
    // Once is a note that was bent.
    const once = bass({}).map(([note, beat, beats]): MadeTone => [
      note - (beat === 5 ? 0.3 : 0),
      beat,
      beats,
    ])
    expect(partsTold([partKnown('bass', once, inG)], inG)).toEqual([])
  })

  it('is as far off as it lies beside the others, where the rest of its part is in tune with them', () => {
    const inG = timeOf('Gm')
    const pad = partKnown(
      'pad',
      [79, 74].map((note, n): MadeTone => [note, 8 * n, 8, soft]),
      inG,
    )
    // The rest of it is 12 cents sharp, which nobody minds, and its C is flat.
    const off = (flat: number): (number | undefined)[] => {
      const played = bass({ 55: 0.12, 58: 0.12, 62: 0.12, 60: -flat })
      const { faults } = faultsIn(new Scene([partKnown('bass', played, inG), pad], inG))
      return faults.flatMap(({ because, by }) => (because === 'this note' ? [by] : []))
    }
    expect(off(0.17).map((by) => by?.toFixed(2))).toEqual(['0.17', '0.17', '0.17', '0.17'])
    // Further from the rest of its part than from what plays with it, and as near to that as the rest is.
    expect(off(0.13)).toEqual([])
  })

  it('is right where it is the rest of its part that lies beside the others', () => {
    const inG = timeOf('Gm')
    // Strokes that were moved to where they should have been, by too much and each by another amount. The C was left as it was.
    const moved = partKnown('bass', bass({ 55: -0.22, 58: -0.39, 62: -0.36 }), inG)
    expect(partsTold([moved], inG)).toEqual(
      [1, 5, 9, 13].map((beat) => `out of tune 60.0 at ${beat} this note`),
    )
    const held = [79, 74].map((note, n): MadeTone => [note, 8 * n, 8, soft])
    expect(partsTold([moved, partKnown('pad', held, inG)], inG)).toEqual([])
  })
})

describe('bars of metal', () => {
  const bars = [76, 79, 84, 79].map((note, n): MadeTone => [note, 4 * n, 3.5])
  const pad = partKnown(
    'pad',
    [64, 67, 72].map((note): MadeTone => [note, 0, 15.5, soft]),
    C,
  )
  const told = (off: readonly number[]): string[] => {
    const sounding = bars.map(
      ([note, beat, beats], n): MadeTone =>
        [
          ...[note + off[n], beat, beats],
          { dies: 10, partials: [1, 2.756, 5.404] },
        ] as unknown as MadeTone,
    )
    return faultsOf([partHeard('bars', sounding, bars), pad], C)
  }

  it('are out of tune where all of them say so', () => {
    expect(told([0, 0, 0, 0])).toEqual([])
    expect(told([-0.3, -0.3, -0.3, -0.3])).toContain('bars -0.30')
    expect(told([-0.3, 0.1, 0.25, -0.1])).toEqual([])
  })
})

describe('an overtone of a low tone', () => {
  /** A bass whose third partial, G sharp 3, is as loud as its first, under a G that another part holds. */
  const bass = partHeard('bass', [[37, 0, 4, { partials: [1, 2, 3] }]])
  const held = (note: number): PartHeard => partHeard('tune', [[note, 0, 4, { gain: 0.05 }]])

  it('rubs with a tone a half step beside it that is no louder', () => {
    const chord = timeOf('C#m')
    expect(faultsOf([bass, held(55)], chord)).toContain(
      'clash 37.0 55.0 at 0 overtone of a low tone',
    )
    expect(faultsOf([bass, held(56)], chord)).toEqual([])
  })

  it('is as loud beside its tone as it is while it is there, however long that dies away', () => {
    // A third as loud as the first partial, it is gone long before that is.
    const low = (gain: number): PartHeard =>
      partHeard('bass', [[37, 0, 15, { gain, dies: 12, partials: 3 }]])
    const tune = partHeard('tune', [[55, 0, 15, { gain: 0.05 }]])
    const RUBS = 'clash 37.0 55.0 at 0 overtone of a low tone'
    expect(faultsOf([low(0.1), tune], timeOf('C#m'))).not.toContain(RUBS)
    expect(faultsOf([low(0.4), tune], timeOf('C#m'))).toContain(RUBS)
  })

  it('is meant where the low tone and the other are both of the chord', () => {
    // The fifth partial of a root is a major third over it, also under a minor chord.
    const rich = partHeard('bass', [[37, 0, 4, { partials: [1, 2, 5] }]])
    expect(partsTold([rich, held(64)], timeOf('C#m'))).toEqual(['meant 37.0 64.0 at 0 overtone'])
    expect(faultsOf([rich, held(64)], timeOf('B7'))).toContain(
      'clash 37.0 64.0 at 0 overtone of a low tone',
    )
  })
})

describe('a tone that the chord of its own part covers', () => {
  it('still rubs, and is told of by the tone an octave under it', () => {
    const chord = [48, 60, 64, 67].map((note): MadeTone => [note, 0, 15.5])
    const parts = [partHeard('organ', chord), partHeard('tune', [[61, 4, 4]])]
    expect(faultsOf(parts, C)).toContain('clash 48.0 61.0 at 4')
  })
})

describe('the twelve tones', () => {
  it('are each heard for a share of all the time in which anything sounds', () => {
    const parts = [partKnown('one', [[60, 0, 8]], C), partKnown('other', [[54, 6, 4]], C)]
    const [c, fSharp] = [80, 40]
    const wanted = [c, 0, 0, 0, 0, 0, fSharp, 0, 0, 0, 0, 0]
    expect(twelveOf(new Scene(parts, C))).toEqual(wanted)
    // One that nobody hears beside the rest is not counted.
    const soft_ = partKnown('soft', [[62, 0, 8, { gain: 0.001 }]], C)
    expect(twelveOf(new Scene([...parts, soft_], C))).toEqual(wanted)
  })
})

describe('what sounds at a time', () => {
  it('is every tone that has a part of it, once, however long it is', () => {
    const tones: readonly MadeTone[] = [
      [60, 0, 16],
      [62, 3.1, 0.2],
      [64, 3.2, 3],
      [65, 6.4, 1],
      [67, 12, 4],
    ]
    const scene = new Scene([partKnown('one', tones, C)], C)
    const { frames } = scene
    for (const [from, to] of [
      [0, 1],
      [63, 65],
      [64, 128],
      [128, 129],
      [200, 300],
      [0, frames],
      [frames, frames + 9],
    ]) {
      const found = scene.during(from, to)
      expect(new Set(found).size).toBe(found.length)
      const its = scene.tones.filter((tone) => tone.from < to && tone.to > from)
      expect(new Set(found)).toEqual(new Set(its))
    }
  })
})

describe('the time of a piece', () => {
  it('is that of its beats where the tempo changes', () => {
    const slower = timeOf('Am', { bars: 8, tempo: [120, 60] })
    const told = between([[77, 24, 4]], [[76, 24, 4]], slower)
    expect(told).toEqual(['clash 77.0 76.0 at 24'])
  })

  it('needs no chords: they are read of what sounds', () => {
    const none = timeOf('')
    const chord = [60, 64, 67].map((note): MadeTone => [note, 0, 15.5])
    const with_ = (note: number): string[] =>
      faultsOf([partKnown('pad', chord, none), partKnown('lead', [[note, 4, 4]], none)], none)
    expect(with_(76)).toEqual([])
    expect(with_(68)).toContain('clash 67.0 68.0 at 4')
  })

  it('has them read where each half bar begins, also late in it', () => {
    // At this tempo half a bar is 38.93 looks long, which is no whole number of them.
    const long = timeOf('', { bars: 40, tempo: [123.3, 123.3] })
    const bars = Array.from({ length: 40 }, (_, bar) => 4 * bar)
    // A chord of C in every bar but one, which has one of A flat.
    const chordAt = (beat: number): readonly number[] =>
      beat === 132 ? [56, 60, 63] : [55, 60, 64]
    const pad = bars.flatMap((beat) => chordAt(beat).map((note): MadeTone => [note, beat, 3]))
    // Its root comes most of a beat before it.
    const bass: MadeTone[] = [[44, 131.1, 4]]
    const parts = [partKnown('pad', pad, long), partKnown('bass', bass, long)]
    const read = new Scene(parts, long).chords.map(({ from }) => from)
    const halves = bars.flatMap((beat) => [beat, beat + 2])
    expect(read).toEqual(halves.map((beat) => frameOf(long.secondsAt(beat))))
    expect(faultsOf(parts, long)).toEqual([])
  })
})
