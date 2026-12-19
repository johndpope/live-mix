// What is told of a note that lies a half step beside one that the tune holds.
// The chord has both here, so by its name nothing is wrong, and the two rub all
// the same.

import { describe, expect, it } from 'vitest'
import { type JsonObject } from '../../core/json'
import { type Remark } from '../report/types'
import { type MadeTone, partWritten, timeOf, toldOf } from './harmony-support'
import { recording, take } from './piece-support'

const WHY = 'The chord has both, and right beside a note that the tune holds they rub all the same'
const FOUR = {
  tune: { sound: 'flute', role: 'lead' },
  strings: { sound: 'tine-piano', role: 'pad' },
  keys: { sound: 'tine-piano', role: 'chords' },
  bass: { sound: 'string-bass', role: 'bass' },
}

/** So many bars of four parts, of which the first leads. */
const four = (
  key: string,
  chords: string,
  play: JsonObject,
  parts: JsonObject = {},
): JsonObject => ({
  ...{ key, parts: { ...FOUR, ...parts } },
  sections: { A: { bars: chords.split('|').length, chords, play } },
})
/** The tune ends on the root of a chord whose seventh the strings hold, for a whole bar. */
const ON_THE_ROOT = {
  tune: 'C5:2 A4:2 | D5:2 Bb4:2 | C5:3 A4:1 | Bb4:4',
  keys: '[A3 C4]:4 | [Bb3 D4 F4]:4 | [Bb3 E4 G4]:4 | [D4 F4]:4',
  bass: 'F2:4 | G2:4 | C2:4 | Bb1:4',
  strings: 'C4:4 | D4:4 | E4:4 | A4:4',
}
const IN_F = 'Fmaj7 | Gm7 | C7 | Bbmaj7'
/** Its last word is the ninth of the chord, and the strings hold the third over it. */
const LAST_WORD = {
  tune: 'Eb5:2 C5:2 | C5:2 Ab4:2 | D5:2 F5:2 | r:1 G5:1 D5:2',
  keys: '[Bb3 Eb4 G4]:4 | [Ab3 Eb4]:4 | [Ab3 D4 F4]:4 | [Bb3 G4]:4',
  bass: 'C2:4 | F2:4 | Bb1:4 | C2:4',
  strings: 'G4:4 | Ab4:4 | F4:4 | Eb5:4',
}

/** What is told of close tones, and that nothing is wrong. */
async function closeIn(...of: Parameters<typeof toldOf>): Promise<readonly Remark[]> {
  const { problems, remarks } = await toldOf(...of)
  expect(problems).toEqual([])
  return remarks.filter(({ code }) => code === 'close_tones')
}
const saidOf = async (...of: Parameters<typeof toldOf>): Promise<string[]> =>
  (await closeIn(...of)).map(({ said }) => said)

describe('a note right beside one that the tune holds', () => {
  it('is told where the chord has both, with what to write there', async () => {
    expect(await closeIn(four('F major', IN_F, ON_THE_ROOT))).toMatchObject([
      {
        said: `"strings" holds A4 a half step under the Bb4 of "tune", for 4 beats in A, bar 4, beat 1 (0:06). ${WHY}: write G4 for A4 there, the sixth of the chord in the place of its seventh`,
        parts: ['strings', 'tune'],
        at: [{ section: 'A', bar: 4, beat: 1, notes: ['A4', 'Bb4'] }],
      },
    ])
  })

  it('has the sixth of the chord in the place of its seventh, though another note of the key is nearer', async () => {
    // G# is of the key as well, right under the A, and goes with no chord on Bb.
    const play = {
      tune: 'F5:2 D5:2 | D5:2 Bb4:2 | Bb4:4',
      strings: 'A4:4 | A4:4 | D4:4',
      keys: '[D4 F4]:4 | [D4 F4]:4 | [G3 D4]:4',
      bass: 'D2:4 | Bb1:4 | G2:4',
    }
    const chords = 'Dm | Bbmaj7 | Gm'
    const [said, ...more] = await saidOf(four('A minor', chords, play))
    expect(more).toEqual([])
    expect(said).toMatch(
      /: write G4 for A4 in A, bar 2, beat 1, the sixth of the chord in the place of its seventh$/,
    )
    const sixth = { ...play, strings: 'A4:4 | G4:4 | D4:4' }
    expect(await saidOf(four('A minor', chords, sixth))).toEqual([])
  })

  it('has no sixth in the place of its seventh where that is not of the key', async () => {
    const play = {
      tune: 'C6:2 E6:2 | A5:4 | F5:4',
      strings: 'A5:4 | G#5:4 | A5:4',
      keys: '[A4 C5]:4 | [C5 E5]:4 | [D5 F5]:4',
      bass: 'A2:4 | A2:4 | D2:4',
    }
    const chords = 'Am | AmMaj7 | Dm'
    // The sixth is F#, which A minor has none of where it is harmonic. By itself it is taken for the one that has it.
    expect(await saidOf(four('A harmonic minor', chords, play))).toEqual([
      expect.stringMatching(/: write G5 for G#5 there, or G#4, an octave lower$/),
    ])
    expect(await saidOf(four('A minor', chords, play))).toEqual([
      expect.stringMatching(/: write F#5 for G#5 there, the sixth of the chord in the place of/),
    ])
  })

  it('is told over it as well, and by where the note begins that is to be written anew', async () => {
    expect(await saidOf(four('C minor', 'Cm9 | Fm7 | Bb7 | Cm9', LAST_WORD))).toEqual([
      `"strings" holds Eb5 a half step over the D5 of "tune", for 2 beats in A, bar 4, beat 3 (0:07). ${WHY}: write C5 for Eb5 in A, bar 4, beat 1, or Eb4, an octave lower`,
    ])
  })

  it('has a note in the place of the other that nothing is told of', async () => {
    const [sixth, third, low] = [
      four('F major', IN_F, { ...ON_THE_ROOT, strings: 'C4:4 | D4:4 | E4:4 | G4:4' }),
      four('C minor', 'Cm9 | Fm7 | Bb7 | Cm9', {
        ...LAST_WORD,
        strings: 'G4:4 | Ab4:4 | F4:4 | C5:4',
      }),
      four('C minor', 'Cm9 | Fm7 | Bb7 | Cm9', {
        ...LAST_WORD,
        strings: 'G4:4 | Ab4:4 | F4:4 | Eb4:4',
      }),
    ]
    for (const document of [sixth, third, low]) expect(await saidOf(document)).toEqual([])
  })

  it('is told once for each part, by the plainest place, with how many more there are', async () => {
    const chords = 'Bbmaj7 | F | Bbmaj7 | Bbmaj7'
    const play = {
      tune: 'Bb4:4 | C5:4 | Bb4:2 D5:2 | Bb4:4',
      strings: 'A4:4 | A4:4 | A4:4 | F4:4',
      keys: '[D4 F4]:4 | [C4 F4]:4 | [D4 F4]:4 | [D4 A4]:4',
      bass: 'Bb1:4 | F2:4 | Bb1:4 | Bb1:4',
    }
    expect(await closeIn(four('F major', chords, play))).toMatchObject([
      {
        said: expect.stringMatching(
          /^"strings" holds .* bar 1, beat 1 \(0:00\), and in 1 more place\. /,
        ),
        at: [{ bar: 1 }, { bar: 3 }],
      },
      {
        said: expect.stringMatching(/^"keys" holds A4 .* bar 4, beat 1 \(0:06\)\. /),
        at: [{ bar: 4 }],
      },
    ])
  })
})

describe('what lies beside the tune', () => {
  const during = (
    tune: string,
    strings: string | JsonObject = 'A4:4',
    parts: JsonObject = {},
  ): JsonObject =>
    four('F major', 'Bbmaj7', { tune, strings, keys: '[D4 F4]:4', bass: 'D2:4' }, parts)
  /** What is told of it as of the tune, and what else is told of close tones. */
  const both = async (...of: Parameters<typeof toldOf>): Promise<readonly [number, number]> => {
    const said = await saidOf(...of)
    const ofTune = said.filter((its) => its.includes('beside a note that the tune holds'))
    return [ofTune.length, said.length - ofTune.length]
  }

  it('is told from a beat on, and not where one of the two only passes', async () => {
    expect(await both(during('Bb4:1 D5:3'))).toEqual([1, 0])
    expect(await both(during('Bb4:.5 D5:3.5'))).toEqual([0, 0])
    expect(await both(during('Bb4:4', 'F4:1.5 A4:.5 F4:2'))).toEqual([0, 0])
  })

  it('is no note that is a seventh or a ninth from it', async () => {
    expect(await both(during('Bb5:4'))).toEqual([0, 1])
    expect(await both(during('A4:4', 'Bb3:4'))).toEqual([0, 1])
  })

  it('is in no part that is hardly heard beside it', async () => {
    const timeline = timeOf('Bbmaj7', { bars: 1, key: 'F major' })
    const softer = (db: number): Promise<readonly [number, number]> => {
      const tones: MadeTone[] = [[69, 0, 1, { gain: 0.1 * 10 ** (-db / 20) }]]
      return both(during('Bb4:1 D5:3', 'A4:1 r:3'), {
        strings: partWritten('strings', tones, timeline),
      })
    }
    expect(await softer(7)).toEqual([1, 0])
    for (const db of [12, 17]) expect(await softer(db)).toEqual([0, 0])
  })

  it('is asked of a part that leads, and of two others it is told as before', async () => {
    const as = (role: string): JsonObject => ({ sound: 'flute', role })
    expect(await both(during('Bb4:1 D5:3', 'A4:4', { tune: as('voice') }))).toEqual([1, 0])
    expect(await both(during('Bb4:1 D5:3', 'A4:4', { tune: as('pad') }))).toEqual([0, 0])
    expect(await both(during('Bb4:4', 'A4:4', { tune: as('pad') }))).toEqual([0, 1])
    // Of two that lead nobody can say which is in the way of the other.
    expect(await both(during('Bb4:1 D5:3', 'A4:4', { strings: as('lead') }))).toEqual([0, 0])
  })

  it('is another note for a part that lays the chords out by itself, and a rest for a recording', async () => {
    const instead = async (...of: Parameters<typeof toldOf>): Promise<string[]> =>
      (await saidOf(...of)).map((said) => said.slice(said.lastIndexOf(': ') + 2))
    const follows = { follow: 'chords', voices: 3, range: ['C4', 'A4'] }
    expect(await instead(during('Bb4:4', follows))).toEqual([
      'write out its notes there, with G4 for A4, the sixth of the chord in the place of its seventh',
    ])
    const sung = recording(
      'a voice',
      { seconds: 16, note: 69, takes: () => Promise.resolve([take(16, () => 0)]) },
      { role: 'pad' },
    )
    const held = during('Bb4:4', 'hold', { strings: { sound: 'a voice', role: 'pad' } })
    expect(await instead(held, { strings: [[69, 0, 4]] }, sung)).toEqual([
      'let "strings" rest there',
    ])
  })
})
