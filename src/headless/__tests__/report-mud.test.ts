// Where a report says that a pedal lets low notes ring on into another harmony:
// each place where a pianist would hear mud, and none where nobody does.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { type PartSound } from '../piece/format'
import { type Outline, outlinePiece, type Remark } from '../report'
import { CHORDS, LOW, outlineOf, pianoOf, recorded } from './pedal-support'
import { pieceOf, recording, STRICT, take, tone } from './piece-support'
import { Reporter } from './report-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 30_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const allSaid = ({ remarks }: Outline): string[] =>
  remarks.filter(({ code }) => code === 'muddy_pedal').map(({ said }) => said)
const mudIn = (outline: Outline): string | undefined => allSaid(outline)[0]
/** The places it names, such as `C2 under G (A, bar 3, beat 1)`. */
const placesIn = (outline: Outline): string | undefined => mudIn(outline)?.match(/: (.*\))\. /)?.[1]

describe('a pedal that stays down while the harmony changes', () => {
  it('is told with each place where low notes ring on into another chord, and what to do', async () => {
    expect(mudIn(await outlineOf('down'))).toBe(
      '"keys" keeps its pedal down while the harmony changes, so low notes ring on for a beat or more: C2 and F2 under G (A, bar 3, beat 1) and F2 under C (A, bar 4, beat 1). A change on that beat damps them: "pedal": "chords", or a mark there',
    )
  })

  it.each<[string, JsonValue]>([
    ['with the chords', 'chords'],
    ['once a bar', 'bars'],
    ['by marks on their beats', [0, 4, 8, 12]],
    ['by marks half a beat late', [0, 4.5, 8.5, 12.5]],
    ['never, since there is none', 'off'],
  ])('is not said of one that is changed %s', async (_, pedal) => {
    expect(mudIn(await outlineOf(pedal))).toBeUndefined()
  })

  it('is said of one that comes more than a beat late, with the bar and the beat', async () => {
    const chords = '| C | F G | C | % |'
    const play = {
      keys: 'C2:1 G3:3 | F2:1 C4:1 G2:1 D4:1 | C2:1 G3:3 | C2:4',
    }
    const said = mudIn(await outlineOf('bars', { chords, play }))
    expect(said).toMatch(/a beat or more: F2 under G \(A, bar 2, beat 3\)\. /)
  })

  it.each<[string, string, string]>([
    ['from C3 up', CHORDS, LOW.replace(/2/g, '3')],
    [
      'of the chord that comes',
      '| C | % | F | % |',
      'C2:1 G3:3 | C2:1 E4:3 | C2:1 A3:3 | C2:1 F4:3',
    ],
  ])('is not said of notes %s', async (_, chords, keys) => {
    expect(mudIn(await outlineOf('down', { chords, play: { keys } }))).toBeUndefined()
  })

  it('is not said of a low note whose finger is still down, for that was written', async () => {
    const play = { keys: ['F2:16', 'r:4 | C4:4 | D4:4 | E4:4'] }
    expect(mudIn(await outlineOf('down', { play }))).toBeUndefined()
  })

  it('is not said of what is struck with the change, though it is no tone of the chord', async () => {
    const section = { bars: 2, chords: '| C | F |', play: { keys: 'C2:1 G3:3 | D2:0.5 F2:3.5' } }
    expect(mudIn(await outlineOf('chords', section))).toBeUndefined()
    expect(mudIn(await outlineOf('down', section))).toBeUndefined()
  })

  it('is not said where there is no chord to blur', async () => {
    const section = { bars: 2, chords: '| C | N.C. |', play: { keys: 'C2:1 G3:3 | r' } }
    expect(mudIn(await outlineOf('down', section))).toBeUndefined()
  })

  it('names notes as the key of the section has them', async () => {
    const section = { bars: 2, chords: '| Bb | C |', play: { keys: 'Bb1:1 F3:3 | C2:4' } }
    expect(mudIn(await outlineOf('down', section, { key: 'F major' }))).toMatch(/: Bb1 under C /)
  })

  it('knows how long low strings ring on under a pedal that is not all the way down', async () => {
    const at = async (depth: number) => mudIn(await outlineOf({ change: 'down', depth }))
    expect(await at(0.75)).toMatch(/F2 under G/)
    expect(await at(0.1)).toBeUndefined()
  })

  it('is told of an instrument that is given longer notes as well', async () => {
    const parts = { keys: { sound: 'tine-piano', pedal: 'down' } }
    expect(mudIn(await outlineOf('down', {}, { parts }))).toMatch(/C2 and F2 under G \(A, bar 3, /)
  })

  it('is not said of a recording that is over by then', async () => {
    const said = async (seconds: number) => {
      const parts = { keys: { sound: 'bell', pedal: 'down' } }
      const sections = { A: { bars: 4, chords: CHORDS, play: { keys: LOW } } }
      const bell = recording('bell', { seconds, note: 36 })
      return mudIn(outlinePiece(await pieceOf({ feel: STRICT, parts, sections }, bell)))
    }
    expect(await said(9)).toMatch(/F2 under G/)
    expect(await said(1)).toBeUndefined()
  })

  it('is seen where no chords are written, by what the part itself plays', async () => {
    const sections = { A: { bars: 4, play: { keys: LOW } } }
    const said = mudIn(await outlineOf('down', {}, { sections }))
    expect(said).toMatch(/: C2 and F2 \(A, bar 3, beat 1\) and F2 \(A, bar 4, beat 1\)\. /)
  })

  it('counts the places over three, and each once, however often its section comes', async () => {
    const chords = '| C | D | E | F# | G# | A# |'
    const keys = 'C2:4 | D2:4 | E2:4 | F#2:4 | G#2:4 | A#2:4'
    const sections = { A: { bars: 6, chords, play: { keys: { notes: keys, hold: 0.5 } } } }
    const said = mudIn(await outlineOf('down', {}, { sections, form: 'A A' }))
    expect(said).toMatch(/: C2 under D \(A, bar 2, beat 1\), .* and 3 more\. /)
  })

  it('is said of the end of a loop that rings on over its start', async () => {
    const chords = '| C | % | % | G |'
    const keys = 'C2:1 G3:3 | C2:1 G3:3 | C2:1 G3:3 | B2:1 D4:3'
    const said = async (...marks: JsonValue[]) =>
      mudIn(await outlineOf(marks, { chords, play: { keys } }, { loop: true }))
    expect(await said(0, 12)).toBeUndefined()
    expect(await said(2, 12)).toMatch(/: B2 under C \(A, bar 1, beat 1\)\. /)
  })
})

describe('how long a low note has to ring on in another harmony', () => {
  const on = (chords: string, keys: string, pedal: JsonValue = 'down') =>
    outlineOf(pedal, { tempo: 90, bars: chords.split('|').length - 2, chords, play: { keys } })

  it('is more than the one beat after which it is at home again', async () => {
    const one = 'C2:1 [E3 G3]:2 [G1 D3 B3]:1 | [C2 G3 E4]:4'
    expect(mudIn(await on('| C:3 G:1 | C |', one))).toBeUndefined()
    const two = 'C2:1 [E3 G3]:1 [G1 D3 B3]:2 | [C2 G3 E4]:4'
    expect(placesIn(await on('| C:2 G:2 | C |', two))).toBe('C2 under G (A, bar 1, beat 3)')
  })

  it('is told all the same of a row of chords of a beat each', async () => {
    const keys = '[C2 E3 G3]:1 [F2 F3 A3]:1 [G2 D3 B3]:1 [E3 C4]:1'
    // The C is foreign to the G alone, and at home in the Am after it.
    expect(placesIn(await on('| C F G Am |', keys))).toBe(
      'F2 under G (A, bar 1, beat 3) and F2 and G2 under Am (A, bar 1, beat 4)',
    )
  })

  it('is less where it lies beside the bass that comes, a half step or two from it', async () => {
    const keys = '[C2 G2 E4]:3 [C#2 G3 E4]:1 | [D2 F3 A3]:4'
    // The old fifth is no tone of the chord either, but for one beat only.
    const chords = '| C:3 C#m7b5:1 | Dm |'
    expect(placesIn(await on(chords, keys, 'bars'))).toBe('C2 under C#m7b5 (A, bar 1, beat 4)')
    expect(mudIn(await on(chords, keys, 'chords'))).toBeUndefined()
    expect(mudIn(await on(chords, keys, [0, 3.5, 4]))).toBeUndefined()
  })

  it('is more than half a beat, however slow that is and however near the bass that comes', async () => {
    const section = { bars: 1, chords: '| C G/B |', play: { keys: '[C2 E4]:2 [B1 D4]:2' } }
    const late = async (beats: number) =>
      mudIn(await outlineOf([0, 2 + beats], { ...section, tempo: 40 }))
    expect(await late(0.5)).toBeUndefined()
    expect(await late(1)).toMatch(/: C2 under G\/B \(A, bar 1, beat 3\)\. /)
  })

  it('is no less than the half second that a foot takes from one change to the next', async () => {
    const keys = '[C2 E4]:1 [B1 D4]:1 [E2 B3]:1 [A1 C4]:1 | [D2 A3]:4'
    const section = { chords: '| C G/B E Am | Dm |', play: { keys } }
    // At 121 a beat is 4 ms too short for a foot, and a loose hand is later than that now and then.
    for (const tempo of [100, 120, 121, 125, 170]) {
      for (const seed of [1, 2, 3, 4]) {
        const more = { seed, feel: { ...STRICT, loose: 1 } }
        const said = mudIn(await outlineOf('chords', { ...section, tempo }, more))
        expect([tempo, seed, said]).toEqual([tempo, seed, undefined])
      }
    }
  })
})

describe('a low note that is at home over the bass that comes', () => {
  const over = (chords: string, keys: string) =>
    outlineOf('down', { bars: 2, chords, play: { keys } })

  it.each([
    ['A1', '| Am | Am/G |', 'A1:1 C4:3 | G1:1 C4:3'],
    ['F2', '| F | F/G |', 'F2:1 A3:3 | G2:1 A3:3'],
    ['G2', '| C | F/C |', '[C2 G2]:1 E3:3 | [C2 F2 A3]:4'],
  ])('is mud all the same where it is %s, a step from a low one that comes', async (...given) => {
    const [note, chords, keys] = given
    const under = chords.split('|')[2].trim()
    expect(placesIn(await over(chords, keys))).toBe(`${note} under ${under} (A, bar 2, beat 1)`)
  })

  it.each([
    ['a third under it', '| C | C/E |', 'C2:1 G3:3 | E2:1 G3:3'],
    ['an octave and a step over it', '| Am | Am/G |', 'A2:1 C4:3 | G1:1 C4:3'],
    ['the bass of both', '| C | F/C |', 'C2:1 G3:3 | C2:1 A3:3'],
    ['the fifth of a bass that stays', '| D | C/D |', '[D2 A2]:1 A4:3 | r:1 [E4 G4 C5]:3'],
    ['the bass that comes, and that comes late', '| C | F/C |', 'C2:1 G3:3 | r:0.98 C2:3.02'],
    ['a step from one that comes later in it', '| C | C7 |', 'C2:1 G3:3 | [E3 G3 C4]:2 Bb1:2'],
  ])('is none where it is %s', async (_, chords, keys) => {
    expect(mudIn(await over(chords, keys))).toBeUndefined()
  })

  it('is none where a chord of two tones leaves its third unsaid', async () => {
    expect(mudIn(await over('| C5 | A5 |', 'C2:1 G3:3 | [A1 E2]:4'))).toBeUndefined()
    expect(placesIn(await over('| D5 | A5 |', 'D2:1 A3:3 | [A1 E2]:4'))).toMatch(/^D2 under A5 /)
  })
})

describe('the same chord again', () => {
  it('is no other harmony, so a tone that passed before it is not said to ring into one', async () => {
    const section = { bars: 2, chords: '| C | C |', play: { keys: 'C2:3 A2:1 | [C2 G3]:4' } }
    expect(mudIn(await outlineOf('down', section))).toBeUndefined()
  })
})

describe('a harmony that nobody wrote down', () => {
  const heard = (keys: string, pedal: JsonValue = 'down') =>
    outlineOf(pedal, {}, { sections: { A: { bars: keys.split('|').length, play: { keys } } } })

  it('has every tone that is struck in it, also the last of four', async () => {
    const [first, last] = ['D2:0.5 F3:0.5 A3:0.5 C4:0.5 F4:2', 'G2:0.5 F3:0.5 B3:0.5 D4:0.5 F4:2']
    expect(mudIn(await heard(`${first} | ${last}`))).toBeUndefined()
  })

  it('does not have what a tune passes through high over it', async () => {
    const tune = 'G2:1 D4:1 [B4 A5]:1 [D4 C6]:1'
    expect(placesIn(await heard(`C2:1 G3:1 E4:1 G3:1 | ${tune}`))).toBe('C2 (A, bar 2, beat 1)')
  })

  it('is not known by its bass alone, over which a third or a fifth can be of it', async () => {
    // Its fifth, its two thirds, and the root of a chord that stands on its third.
    for (const keys of ['A1:4 | D2:4', 'C2:4 | A1:4', 'E2:4 | C2:4', 'C2:4 | E1:4']) {
      expect([keys, mudIn(await heard(keys))]).toEqual([keys, undefined])
    }
    expect(placesIn(await heard('D2:4 | A1:4'))).toBe('D2 (A, bar 2, beat 1)')
  })
})

describe('low keys that are still down as the pedal goes down again', () => {
  // A bar lasts two seconds, so a tenth more than one is a fifth of a second into the next.
  const keys = {
    notes: '[C2 G2 E3]:4 | [F2 C3 A3]:4 | [G2 D3 B3]:4 | [C2 G2 E3]:4',
    hold: 1.1,
  }

  it('are what is told of, and not a change that is there', async () => {
    expect(allSaid(await outlineOf('chords', { play: { keys } }))).toEqual([
      '"keys" still holds low notes as its pedal goes down again after a change, so they ring on into the next harmony: G2 under F (A, bar 2, beat 1) and F2 under G (A, bar 3, beat 1). Let go with the change they are damped: a "hold" of 1 or less, or shorter notes',
    ])
  })

  it('are what is told of where it is up until then, half a beat or more', async () => {
    const pedal = [
      [0, 1],
      [3.5, 0],
      [4, 1],
      [7, 0],
      [8, 1],
      [11, 'change'],
      [12, 'change'],
    ]
    expect(allSaid(await outlineOf(pedal, { play: { keys: { ...keys, hold: 1 } } }))).toEqual([
      expect.stringMatching(
        /^"keys" still holds low notes .*: G2 under F \(A, bar 2, beat 1\) and F2 under G \(A, bar 3, beat 1\)\. /,
      ),
    ])
  })

  it('are damped where they are let go with the change', async () => {
    const play = { keys: { ...keys, hold: 1 } }
    expect(allSaid(await outlineOf('chords', { play }))).toEqual([])
  })

  it('are told of beside the places where no change comes', async () => {
    const said = allSaid(await outlineOf([0, 4], { play: { keys } }))
    expect(said).toHaveLength(2)
    expect(said[0]).toMatch(/keeps its pedal down .*: C2 and F2 under G \(A, bar 3, beat 1\) and /)
    expect(said[1]).toMatch(/still holds low notes .*: G2 under F \(A, bar 2, beat 1\)\. /)
  })
})

describe('when it is heard', () => {
  const reporter = new Reporter(
    recording('bell', {
      ...{ seconds: 5, note: 36 },
      takes: () => Promise.resolve([take(5, tone(65, 0.3))]),
    }),
  )
  /**
   * What is said once a piece is made, for each thing that lets low notes ring
   * on. A bar lasts two seconds, and a note of the organ for as long as the
   * pedal is down.
   */
  const mudOf = async (
    pedal: JsonValue,
    section: JsonObject = {},
    more: JsonObject = {},
    sound = 'organ',
  ): Promise<readonly Remark[]> => {
    const parts = { keys: { sound, pedal } }
    const { report } = await reporter.of(pianoOf(pedal, section, { tempo: 120, parts, ...more }))
    return report.remarks.filter(({ code }) => code === 'muddy_pedal')
  }
  const timesOf = async (...written: Parameters<typeof mudOf>) =>
    (await mudOf(...written)).map(({ at }) => at)

  it('is from the beat of the harmony on, first where the most rings on', async () => {
    const [mud, ...others] = await mudOf('down')
    expect(others).toEqual([])
    expect(mud.parts).toEqual(['keys'])
    // Two notes under the G, and one of them still under the C after it, until the piece is over.
    expect(mud.at).toEqual([
      { seconds: 4, lasts: 2, section: 'A', bar: 3, beat: 1 },
      { seconds: 6, lasts: 2, section: 'A', bar: 4, beat: 1 },
    ])
  })

  it('is first where it lasts longest', async () => {
    const play = { keys: 'C2:1 G3:3 | D2:1 A3:3 | C2:1 G3:3 | C2:1 G3:3' }
    expect(await timesOf('down', { chords: '| C | D | C | % |', play })).toEqual([
      [
        { seconds: 4, lasts: 4, section: 'A', bar: 3, beat: 1 },
        { seconds: 2, lasts: 2, section: 'A', bar: 2, beat: 1 },
      ],
    ])
  })

  it('is first where they were struck hardest, also behind more soft places than are kept', async () => {
    // The pedal is changed every other bar, so each C rings on through one bar of D.
    const chords = '| C | D | C | D | C | D | C | D |'
    const [soft, loud] = [30, 110].map((hard) => `[C2 G3]:4@${hard} | [D2 A3]:4@${hard}`)
    const first = async (...played: string[]) => {
      const section = { bars: 8, chords, play: { keys: played.join(' | ') } }
      const [at] = await timesOf([0, 8, 16, 24], section)
      return at?.map(({ bar }) => bar)
    }
    expect(await first(soft, soft, soft, loud)).toEqual([8, 2, 4])
    expect(await first(loud, soft, soft, soft)).toEqual([2, 4, 6])
  })

  it('has the name of every section it is in, also of one that no time is kept of', async () => {
    const two = (hard: number) => `[C2 G3]:4@${hard} | [D2 A3]:4@${hard}`
    const bars = (count: number, keys: string) => {
      const chords = Array(count / 2).fill('C | D')
      return { bars: count, chords: chords.join(' | '), play: { keys } }
    }
    const sections = {
      A: bars(6, [two(110), two(110), two(110)].join(' | ')),
      B: bars(2, 'C5:4 | D5:4'),
      C: bars(2, two(30)),
    }
    const [mud] = await mudOf([0, 8, 16], {}, { sections, form: 'A B C' })
    expect(mud.said).toContain(' and C2 under D (C, bar 2, beat 1). ')
    expect(mud.at?.map(({ section }) => section)).toEqual(['A', 'A', 'A'])
    expect(mud.sections).toEqual(['A', 'C'])
  })

  it('is over once they have died away', async () => {
    const play = { keys: 'C2:1 G3:3 | r | r | r' }
    expect(await timesOf('down', { chords: '| C | D | % | % |', play }, {}, 'bell')).toEqual([
      [{ seconds: 2, lasts: 3, section: 'A', bar: 2, beat: 1 }],
    ])
  })

  it('is in the middle of a bar where the harmony changes there, until the pedal comes up', async () => {
    const chords = '| C | F G | C | % |'
    const play = { keys: 'C2:1 G3:3 | F2:1 C4:1 G2:1 D4:1 | C2:1 G3:3 | C2:4' }
    expect(await timesOf('bars', { chords, play })).toEqual([
      [{ seconds: 3, lasts: 1, section: 'A', bar: 2, beat: 3 }],
    ])
  })

  it('is each time its section comes, with the bars of the piece', async () => {
    const sections = {
      A: { bars: 2, chords: '| C | D |', play: { keys: 'C2:1 G3:3 | D2:1 A3:3' } },
      B: { bars: 3, chords: 'C', play: { keys: 'C5:4 | r | r' } },
    }
    const [mud] = await mudOf([0], {}, { sections, form: 'A B A' })
    expect(mud.said).toContain(': C2 under D (A, bar 2, beat 1). ')
    expect(mud.at).toEqual([
      { seconds: 2, lasts: 2, section: 'A', bar: 2, beat: 1 },
      { seconds: 12, lasts: 2, section: 'A', bar: 7, beat: 1 },
    ])
  })

  it('is at the start of a loop for what rings on over its end', async () => {
    const chords = '| C | % | % | G |'
    const play = { keys: 'C2:1 G3:3 | C2:1 G3:3 | C2:1 G3:3 | B2:1 D4:3' }
    expect(await timesOf([2, 12], { chords, play }, { loop: true })).toEqual([
      [{ seconds: 0, lasts: 1, section: 'A', bar: 1, beat: 1 }],
    ])
  })

  it('is over with a loop where the harmony goes on into its next round', async () => {
    const chords = '| C | F | G | C |'
    expect(await timesOf([4], { chords }, { loop: true })).toEqual([
      [
        { seconds: 4, lasts: 2, section: 'A', bar: 3, beat: 1 },
        { seconds: 6, lasts: 2, section: 'A', bar: 4, beat: 1 },
      ],
    ])
  })

  it('has times of its own for each thing that lets them ring on', async () => {
    const notes = '[C2 G2 E3]:4 | [F2 C3 A3]:4 | [G2 D3 B3]:4 | [C2 G2 E3]:4'
    const [over, held] = await mudOf([0, 4], { play: { keys: { notes, hold: 1.1 } } })
    expect(over.said).toContain('keeps its pedal down')
    expect(over.at?.map(({ bar, beat }) => [bar, beat])).toEqual([
      [3, 1],
      [4, 1],
    ])
    expect(held.said).toContain('still holds low notes')
    expect(held.at).toMatchObject([{ seconds: 2, section: 'A', bar: 2, beat: 1 }])
  })

  it('is not told before a piece is made', async () => {
    const [mud] = (await outlineOf('down')).remarks
    expect(mud.code).toBe('muddy_pedal')
    expect(mud).not.toHaveProperty('at')
  })
})

describe('low keys that were still down at a change long before the harmony', () => {
  it('are told of for the change that is missing', async () => {
    const play = { keys: '[C2 G2 E3]:3 r:1 | [F2 C3 A3]:4' }
    const said = allSaid(await outlineOf([0, 2], { bars: 2, chords: '| C | F |', play }))
    expect(said).toHaveLength(1)
    expect(said[0]).toMatch(/^"keys" keeps its pedal down .*: G2 under F \(A, bar 2, beat 1\)\. /)
  })
})

describe('low keys that are held', () => {
  const [C, F] = [
    { bars: 1, chords: 'C', play: { keys: { hold: ['C2', 'G2', 'E3'] } } },
    { bars: 1, chords: 'F', play: { keys: { hold: ['C2', 'F2', 'A3'] } } },
  ]
  const said = async (pedal: JsonValue) =>
    outlineOf(
      pedal,
      {},
      { parts: { keys: { sound: 'organ', pedal } }, sections: { C, F }, form: 'C F' },
    )

  it('are told of where a pedal goes on holding them into another harmony', async () => {
    // The C is held in both, so no pedal holds it.
    expect(placesIn(await said('down'))).toBe('G2 under F (F, bar 1, beat 1)')
    expect(mudIn(await said('chords'))).toBeUndefined()
  })
})

describe('an instrument', () => {
  /** What is said of it where a low note rings on under others for so many seconds until its harmony changes. */
  const after = async (sound: string, seconds: number, own?: PartSound) => {
    const section = {
      ...{ bars: 3, chords: '| C | % | G |', tempo: (8 * 60) / seconds },
      play: { keys: 'C2:1 r:3 | [C4 E4]:4 | [B3 D4]:4' },
    }
    const parts = { keys: { sound, pedal: 'down' } }
    const document = { feel: STRICT, parts, sections: { A: section } }
    return placesIn(outlinePiece(await pieceOf(document, ...(own ? [own] : []))))
  }
  const MUD = 'C2 under G (A, bar 3, beat 1)'

  it.each([
    ['felt-piano', 4, 6],
    ['acoustic-guitar', 2.5, 4],
    ['pedal-steel', 7, 10],
    ['my-keys', 6, 9],
  ])('that is %s is told of after %d seconds and not after %d', async (sound, soon, late) => {
    const own = recorded('chords')
    expect(await after(sound, soon, own)).toBe(MUD)
    expect(await after(sound, late, own)).toBeUndefined()
  })

  it('that does not die away is told of however late that is', async () => {
    for (const sound of ['organ', 'string-machine']) {
      expect(await after(sound, 20)).toBe(MUD)
    }
    expect(await after('my-keys', 20, recorded('pad', 'struck'))).toBe(MUD)
  })

  it.each(['harp', 'handpan', 'ice', 'mallets', 'modal-bells'])(
    'that rings as long without a pedal, such as %s, is told of none',
    async (sound) => {
      expect(await after(sound, 2)).toBeUndefined()
    },
  )
})
