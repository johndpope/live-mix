// What a report says of the tones of a piece: which of two parts has to give
// way, in which words, where, and the smallest change that puts it right. The
// sounds are made here or only known, so every name and every number is
// reckoned from them.

import { describe, expect, it } from 'vitest'
import { type JsonObject } from '../../core/json'
import { type PartSound } from '../piece/format'
import { keySaid } from '../report/harmony-said'
import { type PartHeard, Scene } from '../report/harmony-scene'
import { type AddedTone } from '../report/tones'
import {
  changed,
  codes,
  type MadeTone,
  partKnown,
  partWritten,
  sampled,
  section,
  timeOf,
  toldOf,
} from './harmony-support'
import { played, recording } from './piece-support'

/** A loop of two bars at 120 BPM with nothing in it: what sounds there is said by each test. */
const hum = recording('hum', {
  seconds: 4,
  loop: { seconds: 4, tempo: 120, beats: 8, key: null, hits: true },
})

/** A piece in which that loop runs beside a chord of D minor. */
const beside = (play: JsonObject = { hum: 'hold', keys: '[D4 F4 A4]:16' }): JsonObject => ({
  ...section('Dm | Dm | Dm | Dm', play, { key: 'D minor' }),
  parts: { hum: { sound: 'hum' }, keys: { sound: 'tine-piano' } },
})

/** Tones of that loop, in both rounds of it. */
const twice = (tones: readonly MadeTone[]): MadeTone[] =>
  [0, 8].flatMap((round) =>
    tones.map(([note, beat, beats]) => [note, beat + round, beats] as const),
  )

/** When a part begins to play and what it plays, from the notes of a document. */
const playing = async (document: JsonObject, part: string, ...sounds: readonly PartSound[]) =>
  (await played(document, ...sounds))[part].notes

/** A part as it is known, with what its instrument adds to its keys. */
const adding = (part: PartHeard, adds: readonly AddedTone[]): PartHeard => ({
  ...part,
  adds,
  added: part.tones.flatMap(({ from, to, note }) =>
    adds.map(({ by, what }) => ({
      ...{ atSec: from / 40, durSec: (to - from) / 40, note: note + by, key: note, what },
    })),
  ),
})

describe('two written parts that rub', () => {
  const play: JsonObject = { keys: '[D4 F4 A4]:16', voice: 'r:8 Eb4:4 r:4' }

  it('are told by their tones, with the place and with the notes that would fit there', async () => {
    const { problems } = await toldOf(section('Dm | Dm | Dm | Dm', play, { key: 'D minor' }))
    expect(problems).toEqual([
      {
        code: 'clash',
        said: '"voice" rubs with "keys": Eb4 beside D4, a half step apart, for 4 beats in A, bar 3, beat 1 (0:04)',
        parts: ['voice', 'keys'],
        ...{ measured: 1, wanted: 0 },
        at: [{ seconds: 4, lasts: 2, section: 'A', bar: 3, beat: 1, notes: ['Eb4', 'D4'] }],
        // E4 would rub with the F4 of the chord.
        how: 'Write D4 or F4 for Eb4 in A, bar 3, beat 1',
      },
    ])
  })

  it('are told once with all places, and the note once however often its section is played', async () => {
    const told = await toldOf(section('Dm | Dm | Dm | Dm', play, { key: 'D minor', form: 'A A A' }))
    const [{ said, at, measured, how }] = told.problems
    expect(said).toMatch(
      /for 4 beats in A, bar 3, beat 1 \(0:04\), and in 2 more places: A, bar 3, beat 1 \(0:12\) and A, bar 3, beat 1 \(0:20\)$/,
    )
    expect(measured).toBe(3)
    expect(at?.map(({ bar, seconds }) => [bar, seconds])).toEqual([
      [3, 4],
      [7, 12],
      [11, 20],
    ])
    expect(how).toBe('Write D4 or F4 for Eb4 in A, bar 3, beat 1')
  })

  it('are put down to the one that is outside the chord, whichever is written first', async () => {
    const other: JsonObject = { keys: '[Eb4 F#4]:16', voice: 'D4:8 A4:8' }
    const told = await toldOf(section('Dm | Dm | Dm | Dm', other, { key: 'D minor' }))
    expect(told.problems[0].parts).toEqual(['keys', 'voice'])
  })

  it('are mud where both are low, and the root stays where it is', async () => {
    const low: JsonObject = { keys: 'C#2:8', bass: 'D2:8' }
    const { problems } = await toldOf(section('Dmaj7 | Dmaj7', low, { key: 'D major' }))
    expect(problems).toHaveLength(1)
    expect(problems[0].said).toBe(
      '"keys" rubs with "bass": C#2 beside D2, a half step apart, for 8 beats in A, bar 1, beat 1 (0:00): so low, two tones that near are mud, though the chord has both',
    )
    // C#3 is a major seventh over D2, and that is mud as well.
    expect(problems[0].how).toBe('Write C#4 for C#2 in A, bar 1, beat 1')
  })

  it('are not said to be of a chord that nobody wrote', async () => {
    const low: JsonObject = { keys: '[C#2 F#3 A3]:8', bass: 'D2:8' }
    const alone = { sections: { A: { bars: 2, play: low } } }
    const { problems } = await toldOf(section('Dmaj7 | Dmaj7', low, { key: 'D major', ...alone }))
    expect(problems[0].said).toMatch(
      /: C#2 beside D2, a half step apart, .*: so low, two tones that near are mud$/,
    )
  })

  it('are apart again where a held note ends before the other one comes', async () => {
    // E4 lies under the F4 for the last beat of its four.
    const play: JsonObject = { keys: 'F4:4', voice: 'A4:3 E4:1' }
    const { problems } = await toldOf(section('Am', play, { key: 'C major' }))
    expect(problems).toMatchObject([
      { parts: ['keys', 'voice'], how: 'End F4 in A, bar 1, beat 1 before beat 4' },
    ])
  })

  it('are told by the note that is held where one is', async () => {
    const play: JsonObject = { bass: { hold: 'Eb3' }, keys: '[D4 F4 A4]:16' }
    const { problems } = await toldOf(section('Dm | Dm | Dm | Dm', play, { key: 'D minor' }))
    expect(problems.map(({ parts }) => parts)).toEqual([['bass', 'keys']])
    expect(problems[0].how).toBe('Hold D3 or F3 for Eb3 in A, bar 1, beat 1')
  })

  it('are told of the preset where the instrument plays notes of its own', async () => {
    const chimes = partKnown('bass', [[68, 0, 16]], timeOf('Dm | Dm | Dm | Dm'))
    const play: JsonObject = { bass: { hold: 'C3' }, keys: '[D4 F4 A4]:16' }
    // G sharp is in no scale around it, so nothing excuses it.
    const { problems } = await toldOf(section('Dm | Dm | Dm | Dm', play, { key: 'D minor' }), {
      bass: { ...chimes, isFree: true },
    })
    expect(problems[0].parts).toEqual(['bass', 'keys'])
    expect(problems[0].how).toBe(
      'It plays notes of its own under the key it is given: give it another key or another preset',
    )
  })

  it('are told by the note that is written where a recording sounds another one', async () => {
    const stab = recording('stab', { seconds: 2, note: 60 })
    const document = {
      ...section('Dm', { stab: 'C4:4', keys: '[D4 F4 A4]:4' }, { key: 'D minor' }),
      parts: { stab: { sound: 'stab' }, keys: { sound: 'tine-piano' } },
    }
    const { problems } = await toldOf(document, { stab: [[63, 0, 4]] }, stab)
    // It is an E flat that is to become a D or an F, and the first of them is the nearest.
    expect(problems[0].said).toMatch(/^"stab" rubs with "keys": Eb4 beside D4/)
    expect(problems[0].how).toBe('Write B3 or D4 for C4 in A, bar 1, beat 1')
  })

  it('tell how many more tones of the part are outside, and in which other parts it is in the way', async () => {
    const three: JsonObject = {
      keys: '[D4 F4]:8 r:8',
      bass: 'D2:16',
      voice: 'Eb4:4 F#4:4 G#4:4 r:4',
    }
    const { problems } = await toldOf(section('Dm | Dm | Dm | Dm', three, { key: 'D minor' }))
    // Eb4 rubs with the D4 and with the D2 of the bass two octaves lower, F#4 with F4, and G#4 with nothing.
    expect(problems.map(({ code, parts }) => [code, parts])).toEqual([
      ['clash', ['voice', 'keys', 'bass']],
    ])
    expect(problems[0].said).toMatch(/, and 1 more of its tones is outside chord and scale$/)
    expect(problems[0].at).toHaveLength(3)
  })
})

describe('a black key', () => {
  it.each([
    ['Gm | Am | Dm | C', '', 'Ab4'],
    ['Em | Am | D | F', '', 'G#4'],
    ['C | Am | C | Am', '', 'G#4'],
    ['Ab | Em | C | Am', '', 'G#4'],
    ['Abm | Am | C | Am', '', 'Ab4'],
    ['Gm | Am | Dm | C', 'A minor', 'G#4'],
  ])('over %s with "%s" for its key is %s', (chords, key, name) => {
    expect(keySaid(new Scene([], timeOf(chords, { bars: 4, key })), 68, 0)).toBe(name)
  })
})

describe('what is hardly heard', () => {
  it('is told where it comes back, and not where it is there once', async () => {
    // Half a beat of an E flat, 21 dB under a bass.
    const rubs = async (beats: readonly number[]): Promise<string[]> => {
      const play: JsonObject = { keys: '[D4 F4 A4]:16', voice: 'Eb4:16', bass: 'D2:16' }
      const told = await toldOf(section('Dm | Dm | Dm | Dm', play, { key: 'D minor' }), {
        voice: beats.map((beat) => [63, beat, 0.5]),
        bass: [[38, 0, 16, { gain: 1.12 }]],
      })
      return codes(told)
    }
    expect(await rubs([1.5])).toEqual([])
    expect(await rubs([1.5, 5.5, 9.5, 13.5])).toEqual(['clash voice'])
  })

  it('has to be there for longer where one of the two was only heard than where both were played', async () => {
    // Half a beat of an E flat, 12 dB under a bass. An overtone that is taken for a tone is no longer than that.
    const document = section('Dm | Dm | Dm | Dm', { keys: 'D4:16', voice: 'Eb4:16', bass: 'D2:16' })
    const rubs = async (voice: readonly MadeTone[] | PartHeard): Promise<string[]> =>
      codes(await toldOf(document, { voice, bass: [[38, 0, 16, { gain: 0.4 }]] }))
    const once: readonly MadeTone[] = [[63, 1.5, 0.5]]
    expect(await rubs(once)).toEqual([])
    expect(await rubs([...once, [63, 5.5, 0.5]])).toEqual(['clash voice'])
    expect(await rubs(partWritten('voice', once, timeOf('Dm | Dm | Dm | Dm')))).toEqual([
      'clash voice',
    ])
  })
})

describe('a recording that rubs', () => {
  it('is moved to the height at which all of it fits', async () => {
    // As sung: E flat, F sharp and B flat, each 18 cents flat, where D, F and A would fit.
    const sung: MadeTone[] = [
      [62.82, 0, 2],
      [65.82, 2, 2],
      [69.82, 4, 4],
    ]
    const told = await toldOf(beside(), { hum: twice(sung) }, hum)
    expect(codes(told)).toEqual(['clash hum', 'out_of_tune hum'])
    const [problem, flat] = told.problems
    expect(problem.said).toMatch(
      /^"hum" rubs with "keys": Bb4 \(18 cents flat\) beside A4, a half step apart, for 4 beats in A, bar 2, beat 1 \(0:02\), and in 5 more places: A, bar 4, beat 1 \(0:06\), A, bar 1, beat 1 \(0:00\) and 3 more$/,
    )
    // A half step down, and 18 cents of it back.
    expect(problem.how).toBe('Its tones fit what the others play 0.82 semitones down')
    expect(problem.try).toEqual({
      sections: { A: { play: { hum: { cut: '0-8', semitones: -0.82 } } } },
    })
    // One change answers both.
    expect(flat.try).toEqual(problem.try)
    expect(flat.how).toBe('The change that answers its clash puts it in tune as well')
    // The change is one the format takes, and it still fills the section.
    const notes = await playing(changed(told, problem), 'hum', hum)
    expect(notes.at(0)?.atSec).toBe(0)
    expect(Math.max(...notes.map(({ atSec, durSec }) => atSec + durSec))).toBeCloseTo(8, 1)
    expect(notes.map(({ cut }) => cut?.loop?.plan.semitones)).toEqual([-0.82])
  })

  it('is played without the piece that is wrong where no height fits', async () => {
    const played: MadeTone[] = [
      [62, 0, 2],
      [65, 2, 2],
      [63, 4, 1],
      [69, 5, 3],
    ]
    const told = await toldOf(beside(), { hum: twice(played) }, hum)
    expect(codes(told)).toEqual(['clash hum'])
    const [problem] = told.problems
    expect(problem.how).toBe('Leave out beats 4 to 5 of its recording, or take another one')
    expect(problem.try).toEqual({ sections: { A: { play: { hum: { cut: '0-4 r:1 5-8' } } } } })
    const notes = await playing(changed(told, problem), 'hum', hum)
    // Beat 4 to 5 of each round is at 2 to 2.5 s and at 6 to 6.5 s.
    const isPlaying = (sec: number): boolean =>
      notes.some(({ atSec, durSec }) => atSec <= sec && atSec + durSec > sec)
    expect([1, 2.25, 3, 5, 6.25, 7].map(isPlaying)).toEqual([true, false, true, true, false, true])
  })

  it('goes back to its own height, or to the one it has elsewhere, where most of it fits there', async () => {
    // B flat and C, where F and G would fit five half steps lower. The B that comes after them is an F sharp there.
    const sung: MadeTone[] = [
      [70, 0, 4],
      [72, 4, 2],
      [71, 6, 1],
    ]
    const cut = (semitones: number): JsonObject => ({ hum: { cut: '0-8', semitones } })
    const at = (semitones: number, ...after: readonly JsonObject[]): JsonObject => {
      const { sections, ...rest } = beside({ ...cut(semitones), keys: '[D4 F4 A4]:16' })
      const next = after.map((play) => ({ B: { bars: 4, chords: 'Dm | Dm | Dm | Dm', play } }))
      return { ...rest, sections: Object.assign({}, sections, ...next) as JsonObject }
    }
    const own = await toldOf(at(5), { hum: twice(sung) }, hum)
    expect(own.problems.map(({ how }) => how)).toEqual([
      'Its tones fit what the others play 5 semitones down',
    ])
    expect(own.problems[0].try).toEqual({ sections: { A: { play: cut(0) } } })
    // One half step down in the section after it: the ten cents that it is tuned by here are left as they are.
    const { problems } = await toldOf(at(4.1, cut(-1)), { hum: twice(sung) }, hum)
    expect(problems[0].try).toEqual({ sections: { A: { play: cut(-0.9) } } })
  })

  it('loses the little of it that is wrong, and is not moved for that', async () => {
    // A for six beats, and an F sharp beside F for one: a D and an F would fit four half steps lower.
    const played: MadeTone[] = [
      [69, 0, 6],
      [66, 6, 1],
    ]
    const { problems } = await toldOf(beside(), { hum: twice(played) }, hum)
    expect(problems.map(({ how }) => how)).toEqual([
      'Leave out beats 6 to 7 of its recording, or take another one',
    ])
    expect(problems[0].try).toEqual({ sections: { A: { play: { hum: { cut: '0-6 r:1 7-8' } } } } })
  })

  it('may have a colour of the chord at the height it is moved to, and nothing that is mud there', async () => {
    // F and B flat, where E and A would fit: E is the ninth of D minor.
    const sung: MadeTone[] = [
      [65, 0, 4],
      [70, 4, 4],
    ]
    const told = await toldOf(beside(), { hum: twice(sung) }, hum)
    expect(told.problems.map(({ how }) => how)).toEqual([
      'Its tones fit what the others play 1 semitone down',
    ])
    // So low the same E is mud beside the F that is held, and a G and a C are free of it.
    const low = beside({ hum: 'hold', keys: '[D3 F3 A3]:16' })
    const lower = sung.map(([note, beat, beats]): MadeTone => [note - 12, beat, beats])
    expect((await toldOf(low, { hum: twice(lower) }, hum)).problems.map(({ how }) => how)).toEqual([
      'Its tones fit what the others play 2 semitones up',
    ])
  })

  it('gives way itself or the other one does, and not now this one and now that, where the chords are only read', async () => {
    // G#2 under an A3. The chord that is read of the keys has the A in two bars, and the G# in the two after them.
    const deep = { ...hum, id: 'deep', name: 'deep' }
    const [one, other]: readonly MadeTone[][] = [44, 57].map((note) => [
      [note, 0, 8],
      [note, 8, 7],
    ])
    const told = async (more: JsonObject, upper = 'hum'): Promise<unknown[]> => {
      const play: JsonObject = { deep: 'hold', keys: '[D4 F#4]:8 [E4 B4]:8' }
      const its: JsonObject = upper === 'hum' ? { hum: 'hold' } : { voice: 'A3:8 A3:7' }
      const document = {
        ...{ key: 'A major', sections: { A: { bars: 4, play: { ...play, ...its }, ...more } } },
        parts: {
          ...{ deep: { sound: 'deep' }, keys: { sound: 'tine-piano' } },
          [upper]: { sound: upper === 'hum' ? 'hum' : 'flute' },
        },
      }
      const heard = { deep: one, ...(upper === 'hum' && { hum: other }) }
      const { problems } = await toldOf(document, heard, hum, deep)
      return problems.map(({ code, parts, measured }) => [code, parts, measured])
    }
    expect(await told({})).toEqual([['clash', ['deep', 'hum'], 2]])
    // What is written beside a recording is changed more easily.
    expect(await told({}, 'voice')).toEqual([['clash', ['voice', 'deep'], 2]])
    // A chord that is written says which of the two is wrong where.
    expect(await told({ chords: 'D | D | E | E' })).toEqual([
      ['clash', ['deep', 'hum'], 1],
      ['clash', ['hum', 'deep'], 1],
    ])
  })

  it('that is cut already is moved in its cut, and says no change where no cut can be written for it', async () => {
    const cut = beside({ hum: { cut: '0-4 4-8', semitones: 3 }, keys: '[D4 F4 A4]:16' })
    const sung: MadeTone[] = [
      [63, 0, 3],
      [66, 4, 3],
    ]
    const { problems } = await toldOf(cut, { hum: twice(sung) }, hum)
    expect(problems[0].try).toEqual({
      sections: { A: { play: { hum: { cut: '0-4 4-8', semitones: 2 } } } },
    })
  })
})

describe('the chord before', () => {
  it('is told with how far it stands over the new one', async () => {
    const play: JsonObject = { keys: 'D3:4 r:4', bass: 'r:4 Eb3:4' }
    const { problems } = await toldOf(section('Dm | Eb', play), {
      // Twice as loud, and gone 0.9 beats after the change, which are 0.45 s.
      keys: [[50, 0, 4.9, { gain: 0.2 }]],
      bass: [[51, 4, 4, { gain: 0.1 }]],
    })
    expect(problems).toEqual([
      {
        code: 'chord_rings_on',
        said: '"keys" rings on over the change to Eb in A, bar 2, beat 1 (0:02): its D3 stands 6.0 dB over the Eb3 of "bass" 0.2 s after it',
        parts: ['keys', 'bass'],
        ...{ measured: 6, wanted: 0 },
        at: [{ seconds: 2, lasts: 0.4, section: 'A', bar: 2, beat: 1, notes: ['D3', 'Eb3'] }],
        how: 'End its notes before the chord changes, or give it a shorter release',
      },
    ])
  })

  it('is told at the change, where the new note comes before it', async () => {
    const play: JsonObject = { keys: 'D3:4 r:4', bass: 'r:3.5 Eb3:4.5' }
    const { problems } = await toldOf(section('Dm | Eb', play), {
      keys: [[50, 0, 4.9, { gain: 0.2 }]],
      bass: [[51, 3.5, 4.5, { gain: 0.1 }]],
    })
    expect(problems).toMatchObject([
      {
        said: '"keys" rings on over the change to Eb in A, bar 2, beat 1 (0:02): its D3 stands 6.0 dB over the Eb3 of "bass" 0.2 s after it',
        at: [{ seconds: 2, lasts: 0.4, section: 'A', bar: 2, beat: 1 }],
      },
    ])
  })
})

describe('a strong overtone of a low part', () => {
  const play: JsonObject = { bass: 'C#2:4', voice: 'G3:4' }
  /** A part with the third partial of its C#2 2 dB over the tone that it rubs with. */
  const drivenIn = (part: PartHeard): PartHeard => ({
    ...part,
    tones: part.tones.map((tone) => ({
      ...tone,
      ...(tone.note === 37 && {
        partialsBeside: tone.partialsBeside.map((_, i) => (i === 2 ? 2 : NaN)),
      }),
    })),
  })
  const driven = drivenIn(partKnown('bass', [[37, 0, 4]], timeOf('A')))

  it('is told with the partial it is, and is taken out by one narrow cut', async () => {
    const { problems } = await toldOf(section('A', play, { key: 'D major' }), { bass: driven })
    expect(problems).toHaveLength(1)
    const [{ said, parts, try: change, how }] = problems
    expect(said).toBe(
      'a strong overtone of "bass" rubs with "voice": the 3rd partial of its C#2, G#3, beside G3 for 4 beats in A, bar 1, beat 1 (0:00)',
    )
    expect(parts).toEqual(['bass', 'voice'])
    // Three times the 69.3 Hz of a C#2.
    expect(change).toEqual({
      parts: {
        bass: {
          effects: [
            { device: 'parametric-eq', params: { band1Freq: 208, band1Gain: -12, band1Q: 8 } },
          ],
        },
      },
    })
    expect(how).toBe(
      'End G3 earlier there, or take that overtone out of "bass" with a narrow cut at 208 Hz',
    )
  })

  it('is not told where the tone it rubs with has to give way anyhow', async () => {
    // Over C# minor nothing has a G. Beside the G# of the keys it is a clash.
    const alone = section('C#m', play, { key: 'C# minor' })
    expect(codes(await toldOf(alone, { bass: driven }))).toEqual(['tone_outside voice'])
    const chord = section('C#m', { ...play, keys: '[E3 G#3 C#4]:4' }, { key: 'C# minor' })
    expect(codes(await toldOf(chord, { bass: driven }))).toEqual(['clash voice'])
  })

  it('is not told where the low tone has to give way itself', async () => {
    // It lies right under a D of the same hand, which the chord has.
    const hand = partWritten(
      'bass',
      [
        [37, 0, 4],
        [38, 0, 4],
      ],
      timeOf('D'),
    )
    const two = section('D', { ...play, bass: '[C#2 D2]:4' }, { key: 'D major' })
    expect(codes(await toldOf(two, { bass: drivenIn(hand) }))).toEqual(['clash_in_part bass'])
    // And here an instrument adds it to an A, and nobody wrote it.
    const own = partWritten('bass', [[33, 0, 4]], timeOf('A'))
    const over = driven.tones.map((tone) => ({ ...tone, isAdded: true }))
    const rich = {
      ...adding(own, [{ what: 'second', by: 4, beside: -6, share: 1 }]),
      tones: [...own.tones, ...over],
    }
    const one = section('A', { ...play, bass: 'A1:4' }, { key: 'D major' })
    expect(codes(await toldOf(one, { bass: rich }))).toEqual(['unwritten_notes bass'])
  })
})

describe('a part that is out of tune', () => {
  it('as a whole is told once, with the decimals that put it right', async () => {
    const flat: MadeTone[] = [
      [61.7, 0, 2],
      [64.7, 2, 2],
      [68.7, 4, 4],
    ]
    const told = await toldOf(beside(), { hum: twice(flat) }, hum)
    const [problem, ...rest] = told.problems
    expect(rest).toEqual([])
    expect(problem).toMatchObject({
      code: 'out_of_tune',
      said: '"hum" is 30 cents flat of the others as a whole, by 6 of its tones',
      parts: ['hum'],
      ...{ measured: -30, wanted: 0 },
      try: { sections: { A: { play: { hum: { cut: '0-8', semitones: 0.3 } } } } },
      how: 'Moved by 0.3 semitones it lies where the others do',
    })
    expect(problem.at).toEqual([{ seconds: 0, lasts: 8, section: 'A', bar: 1, beat: 1 }])
    const notes = await playing(changed(told, problem), 'hum', hum)
    expect(notes.length).toBeGreaterThan(0)
  })

  it('of an instrument that plays recordings is tuned at its own controls', async () => {
    const flat: MadeTone[] = [
      [59.75, 0, 4],
      [64.75, 4, 4],
      [59.75, 8, 8],
    ]
    const document = {
      ...section('Dm | Dm | Dm | Dm', { plucks: 'C4:4 F4:4 C4:8', keys: '[D4 F4 A4]:16' }),
      parts: { plucks: { sound: 'my-strings' }, keys: { sound: 'tine-piano' } },
    }
    const { problems } = await toldOf(document, { plucks: flat }, sampled({ tune: 1, fine: 10 }))
    // 1.10 half steps and a quarter more.
    expect(problems[0].try).toEqual({ parts: { plucks: { params: { tune: 1, fine: 35 } } } })
  })

  it('by one of its tones is told by that tone', async () => {
    const one: MadeTone[] = [
      [62, 0, 1],
      [66.6, 1, 1],
      [65, 2, 1],
      [62, 3, 1],
      [66.6, 4, 1],
      [69, 5, 1],
      [65, 6, 2],
    ]
    const told = await toldOf(beside(), { hum: twice(one) }, hum)
    const [problem] = told.problems
    expect(codes(told)).toEqual(['out_of_tune hum'])
    expect(problem.said).toBe(
      'G4 in "hum" is 40 cents flat each of the 4 times it comes, first in A, bar 1, beat 2 (0:00), where the rest of it is in tune',
    )
    expect(problem.measured).toBe(40)
    // All of it but that tone, and that tone by itself, a little higher.
    expect(problem.try).toEqual({
      sections: {
        A: {
          play: {
            hum: [{ cut: '0-1 r:1 2-4 r:1 5-8' }, { cut: 'r:1 1-2 r:2 4-5 r:3', semitones: 0.4 }],
          },
        },
      },
    })
    expect(problem.how).toBe(
      'Cut out by itself and moved: G4, at beats 1 to 2 and beats 4 to 5 of its recording, by +0.4 semitones',
    )
    expect((await playing(changed(told, problem), 'hum', hum)).length).toBeGreaterThan(0)
  })

  it('by one of its tones is brought to its key, where the rest lies a few cents beside theirs', async () => {
    const line: MadeTone[] = [
      [62.06, 0, 1],
      [66.6, 1, 1],
      [65.06, 2, 1],
      [62.06, 3, 1],
      [66.6, 4, 1],
      [69.06, 5, 1],
      [65.06, 6, 2],
    ]
    const told = await toldOf(beside(), { hum: twice(line) }, hum)
    const [problem] = told.problems
    expect(codes(told)).toEqual(['out_of_tune hum'])
    expect(problem.said).toMatch(/^G4 in "hum" is 40 cents flat each of the 4 times it comes,/)
    expect(problem.how).toMatch(/^Cut out by itself and moved: G4, .* by \+0\.4 semitones$/)
  })

  it('by one of its tones is told beside where all the others lie, though that is under the keys', async () => {
    // What was sung and what it was sung to lie 30 cents under the keys, and only its G is on one.
    const line: MadeTone[] = [
      [61.7, 0, 1],
      [67, 1, 1],
      [64.7, 2, 1],
      [61.7, 3, 1],
      [67, 4, 1],
      [68.7, 5, 1],
      [64.7, 6, 2],
    ]
    const keys: MadeTone[] = [61.7, 64.7, 68.7].map((note) => [note, 0, 16])
    const told = await toldOf(beside(), { hum: twice(line), keys }, hum)
    const [problem] = told.problems
    expect(codes(told)).toEqual(['out_of_tune hum'])
    expect(problem.said).toMatch(/^G4 in "hum" is 30 cents sharp each of the 4 times it comes,/)
    expect(problem.how).toMatch(/^Cut out by itself and moved: G4, .* by -0\.3 semitones$/)
  })

  it('by the same in each tone that is held is moved as a whole, and not tone by tone', async () => {
    const flat: MadeTone[] = [
      [61.84, 0, 2],
      [64.84, 2, 2],
      [66.95, 4, 0.9],
      [68.84, 5, 3],
    ]
    const told = await toldOf(beside(), { hum: twice(flat) }, hum)
    expect(codes(told)).toEqual(['out_of_tune hum'])
    const [{ said, try: change, how }] = told.problems
    expect(said).toMatch(
      /^"hum" is out of tune with "keys": A4 \(16 cents flat\) beside A4 for 3 beats in A, bar 2, beat 2 \(0:02\), and in 5 more places: A, bar 4, beat 2 \(0:06\), A, bar 1, beat 1 \(0:00\) and 3 more$/,
    )
    expect(change).toEqual({
      sections: { A: { play: { hum: { cut: '0-8', semitones: 0.16 } } } },
    })
    expect(how).toBe('Moved by 0.16 semitones it lies where the others do')
  })

  it('beside another is told with both tones', async () => {
    const play: JsonObject = { voice: 'A4:4 r:4 A4:4 r:4', keys: '[D4 F4 A4]:16' }
    const { problems } = await toldOf(section('Dm | Dm | Dm | Dm', play, { key: 'D minor' }), {
      voice: [
        [68.8, 0, 4],
        [62, 8, 2],
        [65, 10, 2],
      ],
    })
    expect(problems.map(({ code, parts }) => [code, parts])).toEqual([
      ['out_of_tune', ['voice', 'keys']],
    ])
    expect(problems[0].said).toBe(
      '"voice" is out of tune with "keys": A4 (20 cents flat) beside A4 for 4 beats in A, bar 1, beat 1 (0:00)',
    )
    expect(problems[0]).toMatchObject({ measured: 20, wanted: 0 })
  })
})

describe('a tone that nothing around it has', () => {
  it('is told with the chord it stands over', async () => {
    const play: JsonObject = { keys: '[E4 G4]:8', voice: 'C#5:2 D5:2 E5:4' }
    const { problems } = await toldOf(section('C | C', play, { key: 'C major' }))
    expect(problems).toMatchObject([
      {
        code: 'tone_outside',
        said: '"voice" holds C#5 over C for 2 beats in A, bar 1, beat 1 (0:00), which neither the chord nor the scale around it has',
        parts: ['voice'],
        ...{ measured: 1, wanted: 0 },
        how: 'Write C5 or D5 for C#5 in A, bar 1, beat 1',
      },
    ])
  })
})

describe('an instrument that does not sound its keys', () => {
  const play: JsonObject = { voice: 'D5:4 E5:4', keys: '[C4 E4 G4]:8' }
  const line: MadeTone[] = [
    [74, 0, 4],
    [76, 4, 4],
  ]
  const document = section('C | C', play, { key: 'C major' })

  it('is told with what is heard where something else is written', async () => {
    const moved = partKnown(
      'voice',
      line.map(([note, ...rest]) => [note + 1, ...rest] as const),
      timeOf('C | C'),
    )
    const heard = adding(partKnown('voice', line, timeOf('C | C')), [
      { what: 'moved', by: 1, beside: 0, share: 1 },
    ])
    const { problems } = await toldOf(document, { voice: { ...heard, tones: moved.tones } })
    expect(problems).toMatchObject([
      {
        code: 'unwritten_notes',
        said: '"voice" sounds 1 half step over its keys: D#5 where D5 is written',
        ...{ measured: 1, wanted: 0 },
        how: 'Write the notes of "voice" 1 semitone down, or give it another sound',
      },
    ])
  })

  it('is told where it is in the way, or where a key or chords say which notes are right', async () => {
    const heard = adding(partKnown('voice', line, timeOf('')), [
      { what: 'moved', by: -10, beside: 0, share: 1 },
    ])
    const alone = { ...section('C | C', play), sections: { A: { bars: 2, play } } }
    expect(codes(await toldOf(alone, { voice: heard }))).toEqual([])
    expect(codes(await toldOf(document, { voice: heard }))).toEqual(['unwritten_notes voice'])
    const close: JsonObject = { ...play, keys: '[D#5 F#5 B5]:4 r:4' }
    const rubs = { ...alone, sections: { A: { bars: 2, play: close } } }
    expect(codes(await toldOf(rubs, { voice: heard }))).toEqual(['unwritten_notes voice'])
  })

  it('is told with the second note that it sounds with each', async () => {
    const heard = adding(partKnown('voice', line, timeOf('C | C')), [
      { what: 'second', by: -8, beside: -1.2, share: 1 },
    ])
    const { problems } = await toldOf(document, { voice: heard })
    expect(problems).toMatchObject([
      {
        code: 'unwritten_notes',
        said: '"voice" sounds a second note with its keys, 8 half steps under each and 1.2 dB softer: F#4 under D5',
        ...{ parts: ['voice'], measured: -8, wanted: 0 },
        how: 'Give it another sound, or write it so that both notes fit',
      },
    ])
    expect(problems[0].at?.map(({ seconds }) => seconds)).toEqual([0, 2])
  })

  it('is left alone where all that it adds is a fifth, for as long as that is in the way of none', async () => {
    const heard = adding(partKnown('voice', line, timeOf('C | C')), [
      { what: 'second', by: 7, beside: -3, share: 1 },
    ])
    expect((await toldOf(document, { voice: heard })).problems).toEqual([])
  })
})

describe('a part that is gone on one speaker', () => {
  it.each([
    [19.6, '20 dB softer where left and right come out of one speaker: on one it is gone'],
    // A part that is turned down by so much is still heard beside the others.
    [10, '10 dB softer where left and right come out of one speaker'],
  ])('is told with how much softer it is there: %s dB', async (lost, softer) => {
    const line = partKnown('voice', [[69, 0, 8]], timeOf('Dm | Dm'))
    const { problems } = await toldOf(
      section('Dm | Dm', { voice: 'A4:8', keys: '[D4 F4 A4]:8' }, { key: 'D minor' }),
      { voice: { ...line, tones: line.tones.map((tone) => ({ ...tone, lost })) } },
    )
    expect(problems).toMatchObject([
      {
        code: 'gone_in_mono',
        said: `"voice" is ${softer}`,
        ...{ parts: ['voice'], measured: lost, wanted: 6 },
        how: 'Give it another sound, or take out of its effects what widens it',
      },
    ])
  })
})

describe('what is told of a piece', () => {
  it('begins with the worst', async () => {
    const play: JsonObject = {
      keys: '[D4 F4 A4]:16',
      voice: 'Eb4:1 D4:3 r:12',
      bass: 'r:4 Eb2:8 D2:4',
    }
    const told = await toldOf(
      section('Dm | Dm | Dm | Dm', { ...play, bass: 'r:4 [C#2 D2]:12', keys: '[D2 A4]:16' }),
    )
    expect(codes(told)[0]).toBe('clash bass')
  })

  it('has nothing wrong where nothing is, and one line for what is meant', async () => {
    const play: JsonObject = { keys: '[C4 E4 G4]:8', voice: 'B4:8' }
    const { problems, remarks } = await toldOf(section('Cmaj7 | Cmaj7', play, { key: 'C major' }))
    expect(problems).toEqual([])
    expect(remarks).toMatchObject([
      {
        code: 'close_tones',
        said: 'close tones that are likely meant: C4 of "keys" beside B4 of "voice", a major seventh apart, as the chord has both, for 8 beats in A, bar 1, beat 1 (0:00)',
        at: [{ seconds: 0, section: 'A', bar: 1, beat: 1 }],
      },
    ])
  })

  it('names two close tones with every place of theirs, once one of those is plain', async () => {
    // A C goes through all of the chords, beside a B that is as loud as it is and one that is 14 dB softer.
    const play: JsonObject = {
      keys: '[C4 E4]:4 | [D4 B4]:4 | [C4 E4]:4 | [D4 B4]:4',
      voice: 'C5:16',
    }
    const heard = (soft: number): readonly MadeTone[] => [
      ...[0, 8].flatMap((beat) => [60, 64].map((note): MadeTone => [note, beat, 4])),
      ...[62, 71].map((note): MadeTone => [note, 4, 4]),
      ...[62, 71].map((note): MadeTone => [note, 12, 4, { gain: soft }]),
    ]
    const saidOf = async (keys: readonly MadeTone[]): Promise<string[]> => {
      const document = section('C | G | C | G', play, { key: 'C major' })
      const { problems, remarks } = await toldOf(document, { keys })
      expect(problems).toEqual([])
      return remarks.map(({ said }) => said)
    }
    const place = /^close tones .* B4 of "keys" beside C5 of "voice".* in A, bar 2, beat 1 \(0:02\)/
    expect(await saidOf(heard(0.02))).toEqual([
      expect.stringMatching(new RegExp(`${place.source}, and in 1 more place$`)),
    ])
    // The softer one alone is not worth a look.
    expect(await saidOf(heard(0.02).filter(([, beat]) => beat !== 4))).toEqual([])
  })
})
