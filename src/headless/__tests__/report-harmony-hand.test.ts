// Two notes that rub whoever plays them: those of one hand, and those of two
// parts of which the chord has both. Every tone is given as it is, so a rule is
// held against exactly what it was made for. A beat is half a second.

import { describe, expect, it } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type Timeline } from '../piece/timeline'
import { faultsIn } from '../report/harmony-rules'
import { type PartHeard, Scene } from '../report/harmony-scene'
import { type MadeTone, partHeard, partKnown, partWritten, timeOf, toldOf } from './harmony-support'

/** What is told of some parts, the lower note of each two first: `clash C#4 D5 at 0`, with why. */
function told(parts: readonly PartHeard[], timeline: Timeline): string[] {
  const scene = new Scene(parts, timeline)
  return faultsIn(scene)
    .faults.filter(({ other }) => other !== undefined)
    .map(({ kind, one, other, from, meant, because }) =>
      [
        meant ? 'meant' : kind,
        ...[one.note, other?.note ?? 0].map(Math.round).sort((a, b) => a - b),
        `at ${Math.round(2 * scene.beatAt(from)) / 2}`,
        ...(meant ? [meant] : because ? [because] : []),
      ].join(' '),
    )
}

/** What is told of the notes of one hand, over these chords. */
const inHand = (tones: readonly MadeTone[], chords: string): string[] =>
  told([partWritten('piano', tones, timeOf(chords))], timeOf(chords))

/** Notes that are struck together and held for so many beats. */
const struck = (beats: number, ...notes: readonly number[]): MadeTone[] =>
  notes.map((note) => [note, 0, beats])

describe('two notes of one hand', () => {
  it('rub where they are a half step and an octave apart, low and held, whatever the chord has', () => {
    // C#4 and D5 for a second, over a chord that has one of them, and over one that has both.
    expect(inHand(struck(2, 61, 74), 'G')).toEqual(['clash 61 74 at 0'])
    expect(inHand(struck(2, 61, 66, 69, 74), 'Dmaj7')).toEqual(['clash 61 74 at 0 low'])
    expect(inHand(struck(2, 59, 60), 'C')).toEqual(['clash 59 60 at 0'])
  })

  it('do not from D4 up, for a quarter of a second, or where one is far softer', () => {
    expect(inHand(struck(2, 62, 75), 'G')).toEqual([])
    expect(inHand(struck(0.5, 61, 74), 'G')).toEqual([])
    const softer = (gain: number): string[] =>
      inHand(
        [
          [61, 0, 2],
          [74, 0, 2, { gain }],
        ],
        'G',
      )
    // 9 dB under the other, and 11.
    expect(softer(0.0355)).toEqual(['clash 61 74 at 0'])
    expect(softer(0.0282)).toEqual([])
  })

  it('are a chord that is meant so', () => {
    // A major seventh inside a wide chord, and a ninth over a tenth.
    expect(inHand(struck(4, 48, 55, 59, 64), 'Cmaj7')).toEqual([])
    expect(inHand(struck(4, 48, 63, 67, 74), 'Cm9')).toEqual([])
    // The flat ninth of a chord with a third stands over its root.
    expect(inHand(struck(4, 55, 59, 65, 68), 'G7')).toEqual(['meant 55 68 at 0 chord'])
    // The root beside its seventh in the middle of a chord, also where the rest of it ends first, and not as low as this.
    expect(inHand(struck(4, 55, 59, 60, 64), 'Cmaj7')).toEqual(['meant 59 60 at 0 chord'])
    expect(inHand(struck(4, 57, 58, 62), 'Bbmaj7')).toEqual(['meant 57 58 at 0 chord'])
    expect(inHand([...struck(4, 55, 56), ...struck(1.8, 60, 63)], 'Abmaj7')).toEqual([
      'meant 55 56 at 0 chord',
    ])
    expect(inHand(struck(4, 57, 58), 'Bbmaj7')).toEqual(['clash 57 58 at 0 low'])
    expect(inHand(struck(4, 43, 47, 48, 52), 'Cmaj7')).toEqual(['clash 47 48 at 0 low'])
    // With nothing beside it a major seventh is likely one, and that can be said.
    expect(inHand(struck(4, 50, 61), 'G')).toEqual(['meant 50 61 at 0 major seventh'])
  })

  it('are of a chord that has more in it than is read or written', () => {
    const inF = timeOf('', { key: 'F major' })
    const hand = (...notes: readonly number[]): string[] =>
      told([partWritten('piano', struck(4, ...notes), inF)], inF)
    // D minor with its seventh, as it is read, and its ninth right under the third.
    expect(hand(38, 52, 53, 57, 60)).toEqual(['meant 52 53 at 0 chord'])
    // A minor with its seventh, and an F of the key right over its fifth.
    expect(hand(45, 52, 53, 55)).toEqual(['meant 52 53 at 0 chord'])
    // An F sharp beside the third of D minor is of no such chord.
    expect(hand(38, 53, 54, 57, 60)).toEqual(['clash 53 54 at 0'])
    // B flat, as it is written, and the seventh that goes with it under its root.
    expect(inHand(struck(4, 57, 58, 62, 65), 'Bb')).toEqual(['meant 57 58 at 0 chord'])
    // Of D minor it is none, whatever scale that is in.
    expect(inHand(struck(4, 57, 58, 62, 65), 'Dm')).toEqual(['clash 57 58 at 0'])
  })

  it('are meant where one of them passes on to the next in half a second', () => {
    const over = (beats: number): MadeTone[] => [
      [52, 0, 8],
      [65, 1, beats],
      [67, 1 + beats, 4],
    ]
    expect(inHand(over(0.9), 'C')).toEqual(['meant 52 65 at 1 passing'])
    expect(inHand(over(1.5), 'C')).toEqual(['clash 52 65 at 1'])
    // One that passes on to nothing near it is wrong.
    const leaps = over(0.9).map(([note, ...at]): MadeTone => [note === 67 ? 72 : note, ...at])
    expect(inHand(leaps, 'C')).toEqual(['clash 52 65 at 1'])
  })

  it('rub as well where one of them still rings under a pedal', () => {
    const rings = (beats: number): MadeTone[] => [
      [59, 0, 2 + beats],
      [72, 2, 4],
    ]
    expect(inHand(rings(2), 'C')).toEqual(['clash 59 72 at 2'])
    // For half a second it is only held over, as slow instruments go from chord to chord.
    expect(inHand(rings(0.9), 'C')).toEqual(['meant 59 72 at 2 rings on'])
  })

  it('rub where one rings on for longer than a beat after its key', () => {
    const rings = (beats: number, gain?: number): string[] => {
      const tones: readonly MadeTone[] = [
        [59, 0, 2 + beats, { gain }],
        [72, 2, 4],
      ]
      const part = partWritten('harp', tones, timeOf('C', { tempo: [80, 80] }))
      // Its key is up when the next is struck, 1.5 s from the start.
      const up = part.tones.map((tone, i) => (i === 0 ? { ...tone, down: 58 } : tone))
      return told([{ ...part, tones: up }], timeOf('C', { tempo: [80, 80] }))
    }
    expect(rings(1.5)).toEqual(['clash 59 72 at 2'])
    // An instrument that rings lets a line of its own do so, for 0.68 s here.
    expect(rings(0.9)).toEqual(['meant 59 72 at 2 rings on'])
    // It has died away by 11 dB.
    expect(rings(1.5, 0.0282)).toEqual([])
  })

  it('are not looked for in a recording, whose player struck them', () => {
    expect(told([partKnown('piano', struck(2, 61, 74), timeOf('G'))], timeOf('G'))).toEqual([])
  })
})

describe('two parts with a half step and an octave between them', () => {
  const between = (one: number, other: number, chord: string, ...more: readonly number[]) =>
    told(
      [
        partWritten('one', struck(4, one, ...more), timeOf(chord)),
        partWritten('other', struck(4, other), timeOf(chord)),
      ],
      timeOf(chord),
    )

  it('rub under D4 where the chord has both, but for the flat ninth over its root', () => {
    expect(between(59, 72, 'Cmaj7')).toEqual(['clash 59 72 at 0 low'])
    expect(between(64, 77, 'Fmaj7')).toEqual(['meant 64 77 at 0 chord'])
    expect(between(55, 68, 'G7b9', 59, 65)).toEqual(['meant 55 68 at 0 chord'])
  })
})

describe('a chord of one part of which another one doubles a note', () => {
  /** What is told of a voice that holds one note beside a chord of the keys, which are written or were recorded. */
  const doubled = (
    note: number,
    chord: readonly number[],
    { of = 'Cmaj7', keys = partWritten }: { of?: string; keys?: typeof partKnown } = {},
  ): string[] => {
    const timeline = timeOf(of)
    const voice = partWritten('voice', struck(4, note), timeline)
    return told([keys('keys', struck(4, ...chord), timeline), voice], timeline)
  }
  /** The same where a C of the voice is one that the keys have as well, in another way than the other tones of their chord. */
  const besides = (own: MadeTone, keys: typeof partKnown): string[] => {
    const timeline = timeOf('Cmaj7')
    const voice = partWritten('voice', struck(4, 60), timeline)
    return told([keys('keys', [...struck(4, 52, 59, 64), own], timeline), voice], timeline)
  }

  it('is a chord with it as it is without', () => {
    // The root right over the seventh, as the keys have both of them, and a voice on either.
    expect(doubled(60, [52, 59, 60, 64], { keys: partKnown })).toEqual(['meant 59 60 at 0 chord'])
    expect(doubled(59, [52, 59, 60, 64], { keys: partKnown })).toEqual(['meant 59 60 at 0 chord'])
    expect(doubled(60, [52, 59, 60, 64])).toEqual([
      'meant 59 60 at 0 chord',
      'meant 59 60 at 0 chord',
    ])
  })

  it('is that in every octave where the keys have the two right beside each other', () => {
    expect(doubled(72, [52, 59, 60, 64], { keys: partKnown })).toEqual(['meant 59 72 at 0 chord'])
    // Here only the voice brings a root so near to the seventh.
    expect(doubled(72, [52, 55, 59, 64], { keys: partKnown })).toEqual(['clash 59 72 at 0 low'])
    expect(doubled(59, [64, 67, 72, 83], { keys: partKnown })).toEqual(['clash 59 72 at 0 low'])
    // So low the two of the keys are mud themselves, and no reason for others.
    expect(doubled(72, [47, 48, 59, 64], { keys: partKnown })).toContain('clash 59 72 at 0 low')
  })

  it('is mud where the keys have only one of the two, where they are lower than that, and where theirs is far softer', () => {
    expect(doubled(60, [52, 59, 64], { keys: partKnown })).toEqual(['clash 59 60 at 0 low'])
    expect(doubled(48, [43, 47, 48, 52], { keys: partKnown })).toEqual(['clash 47 48 at 0 low'])
    expect(besides([60, 0, 4, { gain: 0.03 }], partKnown)).toEqual(['clash 59 60 at 0 low'])
  })

  it('is mud where of theirs only what is higher is heard', () => {
    // Its overtones are as loud as all of the others, and the tone itself is cut off.
    const above: MadeTone = [60, 0, 4, { gain: 0.05, partials: [2, 3, 4, 5] }]
    const heard: typeof partKnown = (name, tones) => partHeard(name, tones, tones)
    // The voice is what rubs with their B. In their own hand the two are a chord.
    expect(besides(above, heard)).toEqual(['clash 59 60 at 0 low', 'meant 59 60 at 0 chord'])
  })
})

describe('what is told of a hand', () => {
  const piano = (play: string, chords: string, key: string): JsonObject => ({
    ...{ key, parts: { piano: { sound: 'tine-piano' } } },
    sections: { A: { bars: chords.split('|').length, chords, play: { piano: play } } },
  })

  it('names both notes, and what would fit in the place of the one that gives way', async () => {
    const { problems } = await toldOf(
      piano('[D3 A3 D5]:4 [C#4 F#4 A4 D5]:4', 'D | Dmaj7', 'D major'),
    )
    expect(problems).toEqual([
      {
        code: 'clash_in_part',
        said: 'two notes of "piano" rub: C#4 beside D5, a half step and an octave apart, for 4 beats in A, bar 2, beat 1 (0:02), though the chord has both',
        parts: ['piano'],
        ...{ measured: 1, wanted: 0 },
        at: [{ seconds: 2, lasts: 2, section: 'A', bar: 2, beat: 1, notes: ['C#4', 'D5'] }],
        how: 'Write D4 or B3 for C#4 in A, bar 2, beat 1',
      },
    ])
  })

  it('offers no note that would rub with the other one again, however short the two are', async () => {
    // D#3 is of the chord and nearer to F3 than G#3, but lies right under the E3 of the same hand.
    const { problems } = await toldOf({
      ...piano('[E3 F3]:0.3 r:3.7', 'Emaj7', 'E major'),
      tempo: 60,
    })
    expect(problems.map(({ how }) => how)).toEqual(['Write F#3 or G#3 for F3 in A, bar 1, beat 1'])
  })

  it('is one problem with its tones that nothing around them has', async () => {
    // C#5 rubs in the first bar, and is outside of C major in both.
    const { problems } = await toldOf(piano('[C4 C#5]:4 C#5:4', 'C | C', 'C major'))
    expect(problems.map(({ said, how, at }) => [said, how, at?.length])).toEqual([
      [
        'two notes of "piano" rub: C#5 beside C4, a half step and an octave apart, for 4 beats in A, bar 1, beat 1 (0:00), and 1 more of its tones is outside chord and scale',
        'Write C5 or D5 for C#5 in A, bar 1, beat 1; write C5 or D5 for C#5 in A, bar 2, beat 1',
        2,
      ],
    ])
  })

  it('begins with what rubs longest, and says how many more do', async () => {
    const { problems } = await toldOf(
      piano('[E3 F4]:1 r:3 [E3 F4]:1 r:3 [B3 C5]:3 r:1', 'C | C | C', 'C major'),
    )
    expect(problems).toHaveLength(1)
    expect(problems[0].said).toMatch(
      /^two notes of "piano" rub: B3 beside C5, .* for 3 beats in A, bar 3, beat 1 \(0:04\), and in 2 more places: A, bar 1, beat 1 \(0:00\) and A, bar 2, beat 1 \(0:02\)$/,
    )
  })

  it('begins with the louder of two that rub for about as long', async () => {
    const softly = { gain: 0.02 }
    const tones: readonly MadeTone[] = [
      [59, 0, 2.2, softly],
      [72, 0, 2.2, softly],
      [52, 8, 2],
      [65, 8, 2],
    ]
    const { problems } = await toldOf(
      piano('[B3 C5]:2 r:2 | r:4 | [E3 F4]:2 r:2', 'C | C | C', 'C major'),
      { piano: partWritten('piano', tones, timeOf('C | C | C', { bars: 3 })) },
    )
    expect(problems.map(({ at }) => at?.map(({ bar }) => bar))).toEqual([[3, 1]])
  })

  it('is answered by an end of the ring where one of them only rings on', async () => {
    const held: readonly MadeTone[] = [
      [52, 0, 4],
      [53, 2, 4],
    ]
    const part = partWritten('piano', held, timeOf('C | C', { bars: 2 }))
    // The key of the first is up when the second is struck.
    const tones = part.tones.map((tone, i) => (i === 0 ? { ...tone, down: 40 } : tone))
    const { problems } = await toldOf(piano('E3:2 F3:4 r:2', 'C | C', 'C major'), {
      piano: { ...part, tones },
    })
    expect(problems.map(({ how }) => how)).toEqual([
      'End E3 before F3 comes in A, bar 1, beat 3: let its key go sooner, or give it a shorter release',
    ])
  })

  it('is told apart from what the part does beside another', async () => {
    const { parts, ...rest } = piano('[B3 C5]:4 [C#4 E4]:4', 'C | C', 'C major')
    const sections = rest.sections as { A: JsonObject & { play: JsonObject } }
    const { problems } = await toldOf({
      ...{ ...rest, parts: { ...(parts as JsonObject), pad: { sound: 'flute' } } },
      sections: { A: { ...sections.A, play: { ...sections.A.play, pad: 'r:4 C4:4' } } },
    })
    // A half step is worse than one and an octave.
    expect(problems.map((problem) => [problem.code, problem.parts])).toEqual([
      ['clash', ['piano', 'pad']],
      ['clash_in_part', ['piano']],
    ])
  })

  it('is told with what the same note does beside another part, once', async () => {
    // A G sharp in A minor, right over the G of its own hand and beside the A of the bass.
    const { parts, ...rest } = piano('[G3 G#3 C4 E4]:4', 'Am', 'A minor')
    const sections = rest.sections as { A: JsonObject & { play: JsonObject } }
    const { problems } = await toldOf({
      ...{ ...rest, parts: { ...(parts as JsonObject), bass: { sound: 'string-bass' } } },
      sections: { A: { ...sections.A, play: { ...sections.A.play, bass: 'A2:4' } } },
    })
    expect(problems.map(({ code, parts: whose, how }) => [code, whose, how])).toEqual([
      ['clash', ['piano', 'bass'], 'Write A3 or E3 for G#3 in A, bar 1, beat 1'],
    ])
  })
})
