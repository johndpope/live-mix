// What only looks wrong beside the chord as it is written, and what looks right
// there and is not: a chord with its ninth, a bass that walks, and a tone that
// is struck a moment before its chord.

import { describe, expect, it } from 'vitest'

import { type Timeline } from '../piece/timeline'
import { type PartHeard } from '../report/harmony-scene'
import { TONE_FRAME } from '../report/tones'
import {
  BEAT,
  between,
  faultsOf,
  heardIn,
  lineFrom,
  type MadeTone,
  partHeard,
  partKnown,
  partsTold,
  partWritten,
  timeOf,
} from './harmony-support'

describe('a tone that is heard a moment before its chord comes', () => {
  // An A flat is the third that a line bends over F7, and is nothing over C.
  const change = timeOf('C F7 C F7')
  const bent = lineFrom(3.9, [68, 1.6], [65, 2])

  it('is held against the chord that it stands in', () => {
    expect(between([[57, 3.5, 4.3]], bent, change)).toEqual(['meant 57.0 68.0 at 4 blue'])
    expect(partsTold([partKnown('lead', bent, change)], change)).toEqual([])
  })
})

describe('a colour of the chord', () => {
  it('may lie a half step under one of its tones, but in the lows', () => {
    // The ninth of a minor chord under its third.
    const minor = timeOf('Dm7')
    expect(between([[76, 0, 8]], [[77, 0, 8]], minor)).toEqual(['meant 76.0 77.0 at 0 colour'])
    expect(between([[64, 0, 8]], [[77, 0, 8]], minor)).toEqual(['meant 64.0 77.0 at 0 colour'])
    expect(between([[61, 0, 8]], [[62, 0, 8]], timeOf('Bm'))).toEqual([
      'meant 61.0 62.0 at 0 colour',
    ])
    expect(between([[52, 0, 8]], [[53, 0, 8]], minor)).toEqual(['clash 52.0 53.0 at 0'])
    // The seventh of a major one beside its root, and of no minor one.
    expect(between([[48, 0, 8]], [[71, 0, 8]], timeOf('C'))).toEqual([
      'meant 48.0 71.0 at 0 colour',
    ])
    expect(between([[48, 0, 8]], [[71, 0, 8]], timeOf('Cm', { key: 'C minor' }))).toEqual([
      'clash 48.0 71.0 at 0',
    ])
  })

  it('may lie a major seventh over one of them, but where that one is low and the chord does not name it', () => {
    const [low, high] = [48, 60].map((note) => [[[note, 0, 8]], [[note + 11, 0, 8]]] as const)
    expect(between(...high, timeOf('C'))).toEqual(['meant 60.0 71.0 at 0 colour'])
    expect(between(...low, timeOf('C'))).toEqual(['clash 48.0 59.0 at 0'])
    expect(between(...low, timeOf('Cmaj7'))).toEqual(['meant 48.0 59.0 at 0 chord'])
    // Far softer than the other it is a colour there as well.
    expect(between(low[0], [[59, 0, 8, { gain: 0.03 }]], timeOf('C'))).toEqual([
      'meant 48.0 59.0 at 0 colour',
    ])
  })

  it('may lie a major seventh over a low one where more of the chord sounds, written or not', () => {
    const over = (timeline: Timeline, ...more: readonly number[]): string[] =>
      partsTold(
        [
          partKnown('bass', [[41, 0, 8]], timeline),
          partKnown(
            'keys',
            [52, ...more].map((note): MadeTone => [note, 0, 8]),
            timeline,
          ),
        ],
        timeline,
      )
    const [written, read] = [timeOf('F'), timeOf('', { key: 'F major' })]
    expect(over(written, 57, 60)).toEqual(['meant 41.0 52.0 at 0 colour'])
    expect(over(read, 57, 60)).toEqual(['meant 41.0 52.0 at 0 chord'])
    // Two notes and no chord.
    expect(over(written)).toEqual(['clash 41.0 52.0 at 0'])
    expect(over(read)).toEqual(['clash 41.0 52.0 at 0'])
  })

  it('is none in a bass, under which it would be another chord', () => {
    // The seventh of A flat, two octaves under its root, and high over it.
    const flat = timeOf('Ab')
    expect(between([[31, 0, 8]], [[56, 0, 8]], flat)).toEqual(['clash 31.0 56.0 at 0'])
    expect(between([[32, 0, 8]], [[79, 0, 8]], flat)).toEqual(['meant 32.0 79.0 at 0 colour'])
  })

  it('is none that an instrument sounds with its keys and nobody wrote', () => {
    const minor = timeOf('Dm7')
    const lead = partWritten(
      'lead',
      [
        [69, 0, 8],
        [76, 0, 8],
      ],
      minor,
    )
    const adds = [{ what: 'second' as const, by: 7, beside: -6, share: 1 }]
    const tones = lead.tones.map((tone) => ({ ...tone, isAdded: tone.note === 76 }))
    const pad = partKnown('pad', [[77, 0, 8]], minor)
    expect(faultsOf([lead, pad], minor)).toEqual([])
    expect(faultsOf([{ ...lead, tones, adds }, pad], minor)).toEqual(['clash 76.0 77.0 at 0'])
  })

  it('is none that lies a half step over one of them, or outside the scale', () => {
    expect(between([[76, 0, 8]], [[77, 0, 8]], timeOf('C'))).toEqual(['clash 76.0 77.0 at 0'])
    expect(between([[71, 0, 8]], [[72, 0, 8]], timeOf('C7'))).toContain('clash 71.0 72.0 at 0')
    expect(between([[63, 0, 8]], [[64, 0, 8]], timeOf('C'))).toContain('clash 63.0 64.0 at 0')
  })
})

describe('a bass that walks', () => {
  const blues = timeOf('A7 D7 A7 D7', { key: 'D major' })
  const chords: readonly MadeTone[] = [0, 8].flatMap((beat) =>
    [55, 61, 64].map((note): MadeTone => [note, beat, 3.9, { gain: 0.05 }]),
  )
  const told = (bass: readonly MadeTone[], timeline = blues): string[] =>
    faultsOf([partKnown('organ', chords, timeline), partKnown('bass', bass, timeline)], timeline)

  it('passes a tone of the scale, or one that leads on, under a chord that is held', () => {
    // The sixth of A7 lies a half step under the seventh that the organ holds.
    expect(told(lineFrom(0, [33, 1], [37, 1], [40, 1], [42, 1], [38, 4]))).toEqual([])
    // A step from below, by half steps, to the root of the next chord.
    expect(told(lineFrom(0, [33, 1], [40, 1], [37, 1], [36, 1], [38, 4]))).toEqual([])
  })

  it('has no such reason for the tone it begins a chord with, for one it stays on, or for one that is on no way', () => {
    expect(told(lineFrom(4, [38, 3], [40, 1], [42, 1], [45, 3]))).toContain('clash 55.0 42.0 at 8')
    expect(told(lineFrom(0, [33, 1], [40, 1], [42, 2], [38, 4]))).toContain('clash 55.0 42.0 at 2')
    expect(told(lineFrom(0, [33, 1], [40, 1], [44, 1], [40, 1], [38, 4]))).toContain(
      'clash 55.0 44.0 at 2',
    )
  })

  it('has none right beside a low tone that is held', () => {
    // The sixth of A7 under the seventh that a cello holds, in the octave of the bass.
    const cello: readonly MadeTone[] = [[43, 0, 3.9]]
    const bass = lineFrom(0, [33, 1], [37, 1], [40, 1], [42, 1], [38, 4])
    expect(
      faultsOf(
        [
          partKnown('cello', [...cello, [54, 4, 3.9], [57, 8, 4]], blues),
          partKnown('bass', bass, blues),
        ],
        blues,
      ),
    ).toEqual(['clash 43.0 42.0 at 3'])
  })

  it('leads on to the very tone that is held there', () => {
    // A step from below to the root that an organ stays on.
    const held: readonly MadeTone[] = [
      [48, 0, 7.9],
      [55, 0, 7.9],
      [64, 0, 7.9],
    ]
    const inC = timeOf('C7 C7 F7 C7', { key: 'F major' })
    const parts = (last: number) => [
      partKnown('organ', held, inC),
      partKnown('bass', lineFrom(0, [36, 1], [40, 1], [43, 1], [47, 1], [last, 4]), inC),
    ]
    expect(faultsOf(parts(48), inC)).toEqual([])
    expect(faultsOf(parts(41), inC)).toContain('clash 48.0 47.0 at 3')
  })

  it('has none beside another bass', () => {
    const sub = lineFrom(0, [31, 4], [38, 4])
    const walks = lineFrom(0, [43, 1], [40, 1], [38, 1], [42, 1], [38, 4])
    const inG = timeOf('G7 D7 G7 D7', { key: 'D major' })
    expect(between(sub, walks, inG)).toContain('clash 31.0 42.0 at 3')
  })
})

describe('a chord with a major third and a minor seventh', () => {
  it('brings a scale of its own', () => {
    // An F sharp is in no scale of C, and is the thirteenth of A7.
    const turns = timeOf('Cmaj7 A7 Dm7 G7', { key: 'C major' })
    const roots = lineFrom(0, [48, 4], [45, 4], [50, 4], [43, 4])
    const told = (beat: number): string[] => between(roots, [[66, beat, 2]], turns)
    expect(told(4)).toEqual([])
    expect(told(8)).toEqual(['outside 66.0 at 8'])
  })
})

describe('a piece whose chords are not written', () => {
  // B minor, as it is read of what sounds, at 140 beats a minute.
  const none = timeOf('', { tempo: [140, 140] })
  const pad: readonly MadeTone[] = [47, 59, 62, 66].map((note) => [note, 0, 15.8])
  const told = (note: number, beats: number): string[] =>
    partsTold(
      [
        partKnown('pad', pad, none),
        partKnown('guitar', [[note, 4, beats]], none),
        partKnown('bass', [[35, 0, 15.8]], none),
      ],
      none,
    ).filter((each) => !each.includes('colour') && !each.includes('major seventh'))

  it('has short rubs inside of its scale that are on their way, and long ones that are not', () => {
    // A G over the F sharp of the chord, for half a second and for a whole one.
    expect(told(67, 1.2)).toEqual(['meant 66.0 67.0 at 4 passing'])
    expect(told(67, 2.4)).toEqual(['clash 66.0 67.0 at 4'])
  })

  it('has soft rubs in the lows that are as short, where the rest covers them', () => {
    const low = (gain: number): string[] =>
      faultsOf(
        [
          partKnown('pad', pad, none),
          partKnown('voices', [[54, 0, 15.8, { gain }]], none),
          partKnown('guitar', [[55, 4, 1.2, { gain }]], none),
        ],
        none,
      )
    expect(low(0.03)).toEqual([])
    expect(low(0.1)).toEqual(['clash 54.0 55.0 at 4'])
  })

  it('has them also where the chord that is read has both', () => {
    // C sharp 4 under a D5 where the pad holds D, F sharp, A and C sharp 5.
    const major = [38, 50, 57, 66, 73].map((note): MadeTone => [note, 0, 15.8])
    const low = (gain: number, beats: number): string[] =>
      faultsOf(
        [
          partKnown('pad', major, none),
          partKnown('voices', [[74, 0, 15.8, { gain }]], none),
          partKnown('guitar', [[61, 4, beats, { gain }]], none),
        ],
        none,
      ).filter((each) => each.includes('61'))
    expect(low(0.02, 1.2)).toEqual([])
    expect(low(0.02, 2.4)).toEqual(['clash 74.0 61.0 at 4 low'])
    expect(low(0.1, 1.2)).toEqual(['clash 74.0 61.0 at 4 low'])
  })

  describe('has a line that only passes a colour of the chord by step', () => {
    type Three = readonly [number, number, number]
    /** Three notes of a tune, of which the second one is there for a beat. */
    const tuneOf = ([first, passed, last]: Three): MadeTone[] => [
      [first, 2, 2],
      [passed, 4, 1],
      [last, 5, 5],
    ]
    const FALLING: Three = [58, 57, 55]
    /** What becomes of the second note beside whatever else sounds. */
    const passing = (three: Three, others: Readonly<Record<string, MadeTone[]>>): string[] =>
      partsTold(
        Object.entries({ tune: tuneOf(three), ...others }).map(([name, tones]) =>
          partKnown(name, tones, none),
        ),
        none,
      ).filter((each) => each.includes(`${three[1]}.0`))
    const held = (...notes: readonly number[]): MadeTone[] => notes.map((note) => [note, 0, 15.8])
    const minor = held(31, 43, 58, 62)

    it('however low that is, but for the deepest', () => {
      // From B flat 3 over A3 to G3, beside the B flat 3 of a G minor that is held.
      expect(passing(FALLING, { pad: minor })).toEqual(['meant 57.0 58.0 at 4 passing'])
      expect(passing([58, 57, 50], { pad: minor })).toEqual(['clash 57.0 58.0 at 4 low'])
      expect(passing([46, 45, 43], { pad: held(31, 46, 50, 55) })).toEqual([
        'clash 45.0 46.0 at 4 low',
      ])
    })

    it('and none that passes what the chord is built on: there the other tone is wrong', () => {
      expect(passing([62, 60, 59], { pad: held(36, 48, 52, 55, 59) })).toEqual([
        'clash 60.0 59.0 at 4 low',
      ])
    })

    it('where the two sound alone as well, and the rest of the chord comes before or after them', () => {
      const strings: MadeTone[] = [[58, 3.5, 1.5]]
      const after: MadeTone[] = [
        [50, 5, 1],
        [62, 5, 1],
      ]
      expect(passing(FALLING, { strings, after })).toEqual(['meant 57.0 58.0 at 4 passing'])
    })

    it('with another part that plays it there, of which no more is known', () => {
      expect(passing(FALLING, { pad: minor, cello: [[57, 4, 1]] })).toEqual([
        'meant 57.0 58.0 at 4 passing',
        'meant 58.0 57.0 at 4 passing',
      ])
      // One that stays on it does not pass.
      expect(passing(FALLING, { pad: minor, cello: [[57, 4, 4]] })).toEqual([
        'meant 57.0 58.0 at 4 passing',
        'clash 58.0 57.0 at 4 low',
      ])
    })
  })

  it('is no reason for two tones where nothing else of the chord that is read sounds with them', () => {
    // The third bar has a sub on F sharp and an F over it, in a piece in B minor.
    const bars = (...beats: readonly number[]): MadeTone[] =>
      beats.flatMap((beat) => [47, 59, 62, 66].map((note): MadeTone => [note, beat, 3.9]))
    const told = (...more: readonly MadeTone[]): string[] =>
      partsTold(
        [
          partKnown('pad', bars(0, 4, 12), none),
          partKnown('sub', [[30, 8, 3.9]], none),
          partKnown('voices', [[65, 8, 3.9], ...more], none),
        ],
        none,
      ).filter((each) => each.includes('30.0 65.0'))
    expect(told()).toEqual(['clash 30.0 65.0 at 8'])
    // With the third of it, it is a chord.
    expect(told([70, 8, 3.9])).toEqual(['meant 30.0 65.0 at 8 chord'])
  })

  it('has a major seventh that nobody has to write, but low down', () => {
    // Two notes, and nothing of a chord with them: with an octave between them, and right over each other.
    const two = (low: number, high: number): string[] =>
      between([[low, 0, 15.8]], [[high, 4, 4]], none)
    expect(two(34, 57)).toEqual(['meant 34.0 57.0 at 4 major seventh'])
    expect(two(26, 49)).toEqual(['clash 26.0 49.0 at 4'])
    expect(two(47, 58)).toEqual(['meant 47.0 58.0 at 4 major seventh'])
    expect(two(46, 57)).toEqual(['clash 46.0 57.0 at 4'])
  })

  it('has one low down as well where more of its own chord sounds, though another one is read', () => {
    // An F sharp comes under the F of a chord on C sharp, which has the fifth over it, or of one that has not.
    const under = (...chord: readonly number[]): string[] => {
      const held = chord.map((note): MadeTone => [note, 0, 15.8])
      return partsTold([partKnown('pad', held, none), partKnown('bass', [[42, 4, 4]], none)], none)
    }
    expect(under(37, 53, 56)).toEqual(['meant 53.0 42.0 at 4 major seventh'])
    expect(under(53, 56, 60)).toEqual(['clash 53.0 42.0 at 4'])
  })

  it('has a minor chord with its ninth, where the third of it is softer than that', () => {
    // An A flat over a G that is held with F and C.
    const open = [41, 53, 60, 67].map((note): MadeTone => [note, 0, 15.8])
    const bells = partKnown('bells', [[68, 4, 2, { gain: 0.05 }]], none)
    expect(partsTold([partKnown('pad', open, none), bells], none)).toEqual([
      'meant 67.0 68.0 at 4 chord',
    ])
  })

  it('has a minor chord with its sixth, which the scale may not have', () => {
    // B flat minor, E flat minor, B flat minor with a G, and A flat.
    const keys = [
      [34, 58, 61, 65],
      [39, 58, 63, 66],
      [34, 55, 58, 61, 65],
      [32, 56, 60, 63],
    ].flatMap((chord, bar) => chord.map((note): MadeTone => [note, 4 * bar, 3.9]))
    expect(partsTold([partKnown('keys', keys, none)], none)).toEqual([])
  })

  it('has the seventh of a minor scale raised, over its own chord and over the others of it', () => {
    expect(told(82, 1.2)).toEqual([])
    expect(told(87, 1.2)).toContain('outside 87.0 at 4')
    const inG = (first: readonly number[]): string[] =>
      faultsOf(
        [
          partKnown(
            'pad',
            [first, [43, 55, 62, 71]].flatMap((chord, i) =>
              chord.map((note): MadeTone => [note, 8 * i, 7.9]),
            ),
            none,
          ),
          partKnown('guitar', [[82, 10, 1.2]], none),
        ],
        none,
      )
    // After B minor, and after D major, whose notes are the same.
    expect(inG([47, 59, 62, 66])).toEqual([])
    expect(inG([50, 57, 62, 66])).toContain('outside 82.0 at 10')
  })
})

/** The same part where the keys of its first tones are let go so many beats before those are over. */
const ringsOn = (part: PartHeard, count: number, beats: number): PartHeard => ({
  ...part,
  tones: part.tones.map((tone, i) =>
    i < count ? { ...tone, down: tone.to - (beats * BEAT) / TONE_FRAME } : tone,
  ),
})

describe('what only rings on after its key', () => {
  it('is no tone outside the next chord', () => {
    const change = timeOf('C Ab C Ab')
    const pad = partKnown(
      'pad',
      [
        [64, 0, 7],
        [60, 4, 3.9],
      ],
      change,
    )
    expect(faultsOf([pad], change)).toEqual(['outside 64.0 at 5'])
    expect(faultsOf([ringsOn(pad, 1, 3)], change)).toEqual([])
  })

  it('has no overtone against it', () => {
    // The fifth partial of a C sharp under an E, which is gone before it has rung for three beats.
    const inB = timeOf('B7')
    const bass = partHeard('bass', [[37, 0, 4, { partials: [1, 2, 5] }]])
    const tune: readonly MadeTone[] = [
      [64, 0, 3.3, { gain: 0.05 }],
      [71, 0.5, 3, { gain: 0.05 }],
    ]
    const told = (long: number): string[] =>
      faultsOf([bass, partHeard('tune', tune, [[64, 0, long], tune[1]])], inB)
    const rub = 'clash 37.0 64.0 at 0 overtone of a low tone'
    expect(told(3.3)).toContain(rub)
    expect(told(0.5)).not.toContain(rub)
  })

  it('is not of the chord that is read there', () => {
    // C, E flat and A ring into a bar of B flat minor, and the C over the D flat of that.
    const none = timeOf('')
    const chord = (from: number, beats: number, ...notes: readonly number[]): MadeTone[] =>
      notes.map((note) => [note, from, beats])
    const keys = partKnown('keys', [...chord(0, 6.4, 60, 63, 69), [65, 4, 3.9]], none)
    const others = [
      partKnown('bass', [...chord(0, 3.9, 36), ...chord(4, 3.9, 34)], none),
      partKnown('pad', chord(4, 3.9, 58, 61), none),
    ]
    const rub = 'clash 60.0 61.0 at 4 low'
    expect(faultsOf([keys, ...others], none)).toEqual([rub])
    expect(faultsOf([ringsOn(keys, 3, 2.4), ...others], none)).toEqual([])
  })
})

describe('what is hardly heard', () => {
  it('is no ring of a part that lies far under the rest', () => {
    // An F that rings for four beats after its key, over an E that another part holds.
    const inC = timeOf('C')
    const told = (gain: number, beats: number): string[] => {
      const lead = partKnown(
        'lead',
        [
          [77, 0, 8, { gain }],
          [67, 4, 4, { gain }],
        ],
        inC,
      )
      const bass = partKnown('bass', [[52, 4, 6, { gain }]], inC)
      const pad = partKnown('pad', [[67, 0, 16, { gain: 0.2 }]], inC)
      return faultsOf([ringsOn(lead, 1, beats), bass, pad], inC)
    }
    expect(told(0.05, 4)).toEqual(['clash 77.0 52.0 at 6.25'])
    expect(told(0.02, 4)).toEqual([])
    // It is still wrong where the key is held.
    expect(told(0.02, 0)).toEqual(['clash 77.0 52.0 at 4'])
  })

  it('is no ring of a hand that lies far under the rest', () => {
    // A B that rings for a second after its key, under the C that comes with the next chord.
    const inC = timeOf('G C G C', { tempo: [80, 80] })
    const keys = (gain: number): PartHeard => {
      const tones: readonly MadeTone[] = [
        [59, 0, 5.5, { gain }],
        [60, 4, 3.9, { gain }],
      ]
      const part = partWritten('keys', tones, inC)
      return {
        ...part,
        tones: part.tones.map((tone, i) => (i > 0 ? tone : { ...tone, down: 118 })),
      }
    }
    const told = (gain: number): string[] =>
      faultsOf([keys(gain), partKnown('pad', [[67, 0, 16, { gain: 0.2 }]], inC)], inC)
    expect(told(0.05)).toEqual(['clash 59.0 60.0 at 4'])
    expect(told(0.02)).toEqual([])
  })

  it('is no tone beside an overtone that covers it', () => {
    const inD = timeOf('D')
    const low = heardIn([[42, 0, 8]], [[42, 0, 8]])
    const bass: PartHeard = { name: 'bass', struck: false, ...low }
    const told = (gain: number): string[] =>
      faultsOf([bass, partKnown('piano', [[60, 0, 8, { gain }]], inD)], inD)
    const rub = 'clash 42.0 60.0 at 0 overtone of a low tone'
    expect(told(0.02)).toContain(rub)
    expect(told(0.007)).not.toContain(rub)
  })
})
