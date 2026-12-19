// What a report says is worth a look. Each of these pieces can be meant as it
// is, so none of it may be called a problem.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { inline, type Workers } from '../jobs'
import { MIX_PRESETS } from '../piece/mix-presets'
import { outlinePiece, type Remark, type Report, reportPiece } from '../report'
import { whereDark } from '../report/remarks'
import { BALANCE_BANDS } from '../report/types'
import { hiss, pieceOf, recording, take, tone } from './piece-support'
import { CLEAN_PIECES } from './report-pieces'
import { Reporter } from './report-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 30_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

/** A tone that is the same on both sides, and lies higher than most of any mix. */
const WHISTLE = recording(
  'whistle',
  { seconds: 8, takes: () => Promise.resolve([take(8, tone(3000, 0.2))]) },
  { role: 'lead' },
)
/** Noise from low to high, on both sides. */
const RAIN = recording(
  'rain',
  { seconds: 8, takes: () => Promise.resolve([take(8, hiss(0.2))]) },
  { role: 'texture' },
)
/** A tone over all that is called highs, on both sides. */
const WHINE = recording(
  'whine',
  { seconds: 8, takes: () => Promise.resolve([take(8, tone(14_000, 0.2))]) },
  { role: 'texture' },
)
/** The same tone with one side upside down: nothing of it is in the middle. */
const [LEFT] = take(8, tone(3000, 0.2)).channels
const OPPOSED = recording(
  'opposed',
  {
    seconds: 8,
    takes: () => Promise.resolve([{ sampleRate: 48_000, channels: [LEFT, LEFT.map((x) => -x)] }]),
  },
  { role: 'lead' },
)
const reporter = new Reporter(WHISTLE, RAIN, WHINE, OPPOSED)

/** A piece for one piano in C, and what that plays. */
const piano = (play: string, more: JsonObject = {}): JsonObject => ({
  key: 'C major',
  parts: { keys: 'felt-piano' },
  sections: { A: { bars: play.split('|').length, play: { keys: play } } },
  ...more,
})

/** Two chords. The bass of the second lies a whole step under a low tone of the first. */
const TWO = '[C2 G2 E3]:4 | [F2 C3 A3]:4'
/** The same piano with a pedal. */
const pedalled = (pedal: string): JsonObject => ({ keys: { sound: 'felt-piano', pedal } })

/** The same piano as it is sent to a space. */
const SENT = { keys: { sound: 'felt-piano', send: { space: -12 } } }

/** The same piano in a group, which goes through some effects. */
const grouped = (...effects: readonly string[]): JsonObject =>
  piano('C4:4 | E4:4', {
    parts: { keys: { sound: 'felt-piano', group: 'all' } },
    groups: { all: { effects: [...effects] } },
  })

/** Four parts that all play in every section, as loud in one as in the other. */
const four = (more: JsonObject = {}): JsonObject => ({
  parts: { keys: 'felt-piano', tines: 'tine-piano', flute: 'flute', bass: 'string-bass' },
  sections: {
    A: { bars: 1, play: { keys: 'C4:4', tines: 'E4:4', flute: 'G4:4', bass: 'C2:4' } },
    B: { like: 'A', ...more },
  },
  form: 'A B A',
})

/** Three bars with one tone that is over before the next, and another bar among them. */
const whistled = (other: JsonObject): JsonObject => ({
  parts: { one: 'whistle' },
  sections: { A: { bars: 1, play: { one: 'C4:3 r:1' } }, B: other },
  form: 'A A B A',
})

/** A chord in each bar, twelve times over or with another one in the middle. */
const bars = (middle: string): string =>
  [...Array<string>(6).fill('[C4 E4]:4'), middle, ...Array<string>(5).fill('[C4 E4]:4')].join(' | ')

/** A chord in each of eight bars. */
const CHORDS = Array<string>(8).fill('[C4 E4 G4]:4').join(' | ')

/** Four bars for one part of two lines, the lower of which comes in with the upper or after it. */
const twoLines = (lower: string): JsonObject => ({
  ...{
    bars: 4,
    play: { keys: ['E4:2 G4:2', lower].map((line) => Array(4).fill(line).join(' | ')) },
  },
})

/** Eighths without an end. */
const EIGHTHS = Array<string>(4).fill('C4:.5 E4 G4 E4 C5 G4 E4 G4').join(' | ')

interface Remarked {
  readonly code: Remark['code']
  readonly when: string
  readonly of: JsonObject
  readonly said: RegExp
  /** Most often the same piece a little different, of which it is not said. */
  readonly not: JsonObject
}

const REMARKED: readonly Remarked[] = [
  {
    code: 'wrong_notes',
    when: 'a note is outside the chord and the key, with its bar and its beat',
    of: piano('C4:2 F#4:2 | E4:4', { form: 'A A' }),
    said: /^one note is outside .*: F#4 \("keys" in A, bar 1, beat 3, 2 times\)$/,
    not: piano('C4:2 F4:2 | E4:4', { form: 'A A' }),
  },
  {
    code: 'rubbing_notes',
    when: 'a long note is a half step over one of the chord',
    of: piano('F4:4', { sections: { A: { bars: 1, chords: 'C', play: { keys: 'F4:4' } } } }),
    said: /^one note is a half step over .*: F4 over C \("keys" in A, bar 1, beat 1\)$/,
    not: piano('F4:4', { sections: { A: { bars: 1, chords: 'F', play: { keys: 'F4:4' } } } }),
  },
  {
    code: 'low_thirds',
    when: 'thirds lie very low',
    of: piano('[C2 E2]:4 | [C2 G2]:4'),
    said: /^"keys" plays thirds or less under B flat 2 in 1 bar,/,
    not: piano('[C3 E3]:4 | [C2 G2]:4'),
  },
  {
    code: 'muddy_pedal',
    when: 'a pedal stays down while the harmony over low notes changes',
    of: piano(TWO, { parts: pedalled('down') }),
    said: /^"keys" keeps its pedal down while the harmony changes, .*: G2 \(A, bar 2, beat 1\)\. .*: "pedal": "chords", or a mark there$/,
    not: piano(TWO, { parts: pedalled('chords') }),
  },
  {
    code: 'struck_at_once',
    when: 'the notes of its chords begin in one instant, and no hand plays them',
    of: piano(CHORDS),
    said: /^the notes of each chord of "keys" \(8\) begin in one instant, as no hand strikes them: "performing": true has a hand play it, and "roll" in its "feel" spreads them over so many milliseconds$/,
    not: piano(CHORDS, { performing: true }),
  },
  {
    code: 'struck_at_once',
    when: 'two lines of a part make chords, and not where one of them comes in later',
    of: piano('', { sections: { A: twoLines('C3:2 E3:2') } }),
    said: /^the notes of each chord of "keys" \(8\) begin in one instant/,
    not: piano('', { sections: { A: twoLines('r:.5 C3:2 E3:1.5') } }),
  },
  {
    code: 'one_touch',
    when: 'nobody says how hard a part strikes its notes, and not where a move lets them grow',
    of: piano(EIGHTHS),
    said: /^"keys" \(\d\d to 1\d\d of 127\) strikes all of its notes about as hard: "performing": true has a hand play it, "@" behind a note, or X, x and o in a "rhythm", say how hard, and a move of "keys\.dynamics" lets it grow or fall$/,
    not: piano('', {
      sections: {
        A: { bars: 4, play: { keys: EIGHTHS }, moves: { 'keys.dynamics': ['p', 'ff'] } },
      },
    }),
  },
  {
    code: 'silence_before',
    when: 'it begins with a rest',
    of: piano('r:4 | C4:4'),
    said: /^it begins with 2\.4 seconds of silence$/,
    not: piano('r:1 C4:3 | C4:4'),
  },
  {
    code: 'sudden_end',
    when: 'its last chord is let go, and nothing rings on',
    of: piano(CHORDS, { parts: { keys: 'organ' } }),
    said: /^it is gone 0\.\d seconds after it was last within 20 dB of the whole, .* a move of "mix\.level" down over ten seconds lets it go$/,
    not: piano(CHORDS, {
      parts: { keys: { sound: 'organ', send: { space: -12 } } },
      spaces: { space: 'hall-reverb' },
    }),
  },
  {
    code: 'lopsided',
    when: 'most of it lies in one place',
    of: { parts: { one: 'whistle' }, sections: { A: { bars: 2, play: { one: 'C4:4 | C4:4' } } } },
    said: /^it has far more upper mids \(9\.\d dB\) than an even mix/,
    not: CLEAN_PIECES.four,
  },
  {
    code: 'dark',
    when: 'there is next to nothing up high, and it is no piano by itself, which is meant to be dark',
    of: piano('[C3 G3]:4 | [C3 G3]:4', {
      parts: { keys: 'felt-piano', low: { sound: 'sub-bass', level: -6 } },
      sections: { A: { bars: 2, play: { keys: '[C3 G3]:4 | [C3 G3]:4', low: 'C2:4 | C2:4' } } },
    }),
    said: /^there is little over 4 kHz, \d\d(\.\d)? dB less than in an even mix, .* a curtain: brighter sounds, a filter that opens, or an EQ that lifts "presence" and "air" let it out$/,
    not: {
      parts: { keys: 'felt-piano', rain: { sound: 'rain', level: 6 } },
      sections: { A: { bars: 2, play: { keys: '[C3 G3]:4 | [C3 G3]:4', rain: { hold: true } } } },
    },
  },
  {
    code: 'dark',
    when: 'all there is up high is air, which there is too much of',
    of: {
      parts: { keys: 'felt-piano', whine: { sound: 'whine', level: 6 } },
      sections: { A: { bars: 2, play: { keys: '[C3 G3]:4 | [C3 G3]:4', whine: { hold: true } } } },
    },
    said: /^there is little between 4 and 10 kHz, \d\d(\.\d)? dB less than in an even mix, .* a curtain: an EQ that lifts "presence" lets it out$/,
    not: {
      parts: { keys: 'felt-piano', rain: { sound: 'rain', level: 6 } },
      sections: { A: { bars: 2, play: { keys: '[C3 G3]:4 | [C3 G3]:4', rain: { hold: true } } } },
    },
  },
  {
    code: 'dry',
    when: 'no part of it stands in a room',
    of: piano('C4:4 | E4:4', { mix: { effects: ['tape'] } }),
    said: /^nothing in it stands in a room/,
    not: piano('C4:4 | E4:4', { parts: { keys: { sound: 'felt-piano', effects: ['tape-echo'] } } }),
  },
  {
    code: 'dry',
    when: 'its piano has no more of the room of its own than it comes with',
    of: piano('C4:4 | E4:4', { parts: { keys: { sound: 'felt-piano', preset: 'Felt' } } }),
    said: /^nothing in it stands in a room/,
    not: piano('C4:4 | E4:4', { parts: { keys: { sound: 'felt-piano', preset: 'Hall' } } }),
  },
  {
    code: 'dry',
    when: 'that room is turned down, and not where a sound comes with it',
    of: piano('C4:4 | E4:4', {
      parts: { keys: { sound: 'felt-piano', preset: 'Hall', params: { reverbMix: 0.1 } } },
    }),
    said: /^nothing in it stands in a room/,
    not: piano('C4:4 | E4:4', { parts: { keys: 'piano-and-its-room' } }),
  },
  {
    code: 'dry',
    when: 'a space of it is no room',
    of: piano('C4:4 | E4:4', { parts: SENT, spaces: { space: 'saturator' } }),
    said: /^nothing in it stands in a room/,
    not: piano('C4:4 | E4:4', { parts: SENT, spaces: { space: 'plate-reverb' } }),
  },
  {
    code: 'dry',
    when: 'what its groups go through is no room',
    of: grouped('tape'),
    said: /^nothing in it stands in a room/,
    not: grouped('tape', 'plate-reverb'),
  },
  {
    code: 'clean',
    when: 'nothing roughens it or holds it together',
    of: piano('C4:4 | E4:4', { spaces: { room: 'plate-reverb' } }),
    said: /^it is as clean as it was made/,
    not: piano('C4:4 | E4:4', { mix: { effects: ['tape'] } }),
  },
  {
    code: 'clean',
    when: 'it only has an EQ, and not where a sound brings a drive of its own',
    of: piano('C4:4 | E4:4', { mix: { effects: ['ambient-eq'] } }),
    said: /^it is as clean as it was made/,
    not: piano('C4:4 | E4:4', { parts: { keys: 'slowed-tape-piano' } }),
  },
  {
    code: 'clean',
    when: 'its instrument has no more of the drive of its own than it comes with',
    of: piano('C4:4 | E4:4', { parts: { keys: 'tine-piano' } }),
    said: /^it is as clean as it was made/,
    not: piano('C4:4 | E4:4', { parts: { keys: { sound: 'tine-piano', params: { drive: 0.6 } } } }),
  },
  {
    code: 'clean',
    when: 'what its groups go through is as clean',
    of: grouped('ambient-eq'),
    said: /^it is as clean as it was made/,
    not: grouped('ambient-eq', 'ambient-comp'),
  },
  {
    code: 'narrow',
    when: 'left and right are the same',
    of: {
      parts: { one: 'whistle', bass: 'string-bass' },
      sections: { A: { bars: 2, play: { one: 'C4:4 | C4:4', bass: 'C2:4 | C2:4' } } },
    },
    said: /^left and right are the same: /,
    not: {
      parts: { one: { sound: 'whistle', pan: 0.5 }, bass: 'string-bass' },
      sections: { A: { bars: 2, play: { one: 'C4:4 | C4:4', bass: 'C2:4 | C2:4' } } },
    },
  },
  {
    code: 'narrow',
    when: 'left and right are the same, and not that one is the other upside down',
    of: { parts: { one: 'whistle' }, sections: { A: { bars: 1, play: { one: 'C4:4' } } } },
    said: /^left and right are the same: /,
    not: { parts: { one: 'opposed' }, sections: { A: { bars: 1, play: { one: 'C4:4' } } } },
  },
  {
    code: 'one_loudness',
    when: 'no section is louder than another',
    of: four(),
    said: /^every section is as loud as the others, within 0(\.\d)? LU/,
    not: four({ play: { bass: 'off', tines: 'off', flute: 'off' } }),
  },
  {
    code: 'one_loudness',
    when: 'each of its sections is heard, and not where one of them is silent',
    of: whistled({ like: 'A' }),
    said: /^every section is as loud as the others, within 0(\.\d)? LU/,
    not: whistled({ bars: 1, play: { one: 'r:4' } }),
  },
  {
    code: 'all_play',
    when: 'no part comes in or rests',
    of: four(),
    said: /^every part plays in every section/,
    not: four({ play: { flute: 'off' } }),
  },
  {
    code: 'same_again',
    when: 'a section comes three times',
    of: piano('C4:4', { form: 'A A A' }),
    said: /^"A" is played 3 times and is written once/,
    not: piano('C4:4', { form: 'A A' }),
  },
  {
    code: 'one_bar',
    when: 'a part plays nothing but one bar, twelve times',
    of: piano(bars('[C4 E4]:4')),
    said: /^"keys" plays the same bar over and over/,
    not: piano(bars('[C4 F4]:4')),
  },
]

describe('what a report remarks on', () => {
  it.each(REMARKED)('is that $when', async ({ code, of, said, not }) => {
    const { report } = await reporter.of(of)
    expect(report.problems).toEqual([])
    expect(report.remarks.find((remark) => remark.code === code)?.said).toMatch(said)
    const other = await reporter.of(not)
    expect(other.report.remarks.map((remark) => remark.code)).not.toContain(code)
  })

  it('names three notes and counts the rest', async () => {
    const { report } = await reporter.of(piano('F#4:1 G#4:1 A#4:1 C#4:1 | E4:4'))
    const wrong = report.remarks.find(({ code }) => code === 'wrong_notes')
    expect(wrong?.said).toMatch(/^4 notes are outside .*: F#4 .*, G#4 .*, A#4 .*, and 1 more$/)
    expect(wrong?.said).not.toContain('C#4')
    const three = await reporter.of(piano('F#4:1 G#4:1 A#4:1 C4:1 | E4:4'))
    const { said = '' } = three.report.remarks.find(({ code }) => code === 'wrong_notes') ?? {}
    expect(said).toMatch(
      /^3 notes are outside .*: F#4 .*, G#4 .*, A#4 \("keys" in A, bar 1, beat 3\)$/,
    )
  })

  it('is that its peaks are held down hard, and not that they are touched', async () => {
    const at = (loudness: number, mix: JsonObject = {}) =>
      reporter.changed(CLEAN_PIECES.four, { mix: { loudness, ...mix } })
    const { report } = await at(-13)
    expect(report.problems).toEqual([])
    const told = (its: Report, answer: string): object => ({
      code: 'limited',
      at: expect.any(Array) as unknown,
      sections: ['A'],
      said: `its peaks are held down by ${String(its.piece?.limited)} dB to make it this loud, which takes the edge off what strikes: ${answer}`,
    })
    const limited = (its: Report) => its.remarks.find(({ code }) => code === 'limited')
    const less = 'a lower "mix.loudness" gives it back'
    const chain = `${less}, and in music with a beat a ready chain, such as "mix": {"preset": "Breaks with strings"}, leaves less to hold down`
    expect(limited(report)).toEqual(told(report, chain))
    // An effect that cuts no peaks is no answer to it. With one that does, nobody is sent for a chain.
    const open = (await at(-13, { effects: ['parametric-eq'] })).report
    expect(limited(open)).toEqual(told(open, chain))
    const hard = { device: 'saturator', params: { curve: 'Hard', driveDb: 1, outputDb: -1 } }
    const cut = (await at(-13, { effects: [hard] })).report
    expect(limited(cut)).toEqual(told(cut, less))
    // With the chain that is named less is held.
    const ready = (await at(-13, { preset: 'Breaks with strings' })).report
    expect(limited(ready)).toBeUndefined()
    const softer = (await at(-18)).report
    expect(softer.remarks.map(({ code }) => code)).not.toContain('limited')
    // How dense it was before is the same in both.
    expect(report.piece?.overLoudness).toBeGreaterThan(12)
    expect(softer.piece?.overLoudness).toBe(report.piece?.overLoudness)
  })
})

describe('where a sound has little, that has little of its highs', () => {
  /** An even mix but for the two bands over 4 kHz. */
  const balance = (highs: number, air: number | null): (number | null)[] =>
    BALANCE_BANDS.map(([name]) => (name === 'highs' ? highs : name === 'air' ? air : 0))

  it.each([null, -14, 0, 6])('is over 4 kHz with %s dB of air', (air) => {
    expect(whereDark(balance(-14, air))).toBe('over 4 kHz')
  })

  it('is under 10 kHz where there is so much air that it colours all of it', () => {
    expect(whereDark(balance(-14, 6.1))).toBe('between 4 and 10 kHz')
  })
})

describe('what shows that no hand plays it', () => {
  const HANDS: readonly Remark['code'][] = ['struck_at_once', 'one_touch']
  /** What is said of that, with the parts it is said of. */
  const saidOf = async (document: JsonObject): Promise<readonly (readonly string[])[]> =>
    (await reporter.of(document)).report.remarks.flatMap(({ code, parts = [] }) =>
      HANDS.includes(code) ? [[code, ...parts]] : [],
    )
  /** Eight bars for one part, with two chords in each that are all as hard. */
  const evenly = (sound: JsonValue): JsonObject => ({
    ...{ feel: { shape: 0, touch: 0 }, parts: { one: sound } },
    sections: {
      A: { bars: 8, play: { one: Array<string>(8).fill('[C4 E4]:2 [D4 F4]:2').join(' | ') } },
    },
  })
  /** Four bars of quarter notes that a hand plays, one struck as hard as `soft` and the next as this. After so many it rests. */
  const byTurns = (sound: JsonValue, hard: number, soft = 80, strikes = 16): JsonObject => {
    const quarters = Array.from({ length: 16 }, (_, n) =>
      n < strikes ? `C4:1@${n % 2 === 0 ? soft : hard}` : 'r:1',
    )
    return {
      ...{ feel: { shape: 0, touch: 0 }, parts: { it: sound } },
      // Nothing but how hard each of them is written to be struck.
      performing: { contour: 0, voice: 0 },
      sections: { A: { bars: 4, play: { it: quarters.join(' ') } } },
    }
  }
  const BOTH = [
    ['struck_at_once', 'one'],
    ['one_touch', 'one'],
  ]

  it.each([
    ['a piano', 'felt-piano', BOTH],
    ['an organ that has the tune', { sound: 'organ', role: 'lead' }, BOTH],
    ['an organ that lies behind the rest', { sound: 'organ', role: 'pad' }, []],
    ['strings, which grow into their notes', { sound: 'chamber-strings', role: 'lead' }, []],
  ] as const)('is told of %s', async (_, sound, said) => {
    expect(await saidOf(evenly(sound))).toEqual(said)
  })

  it('says of no part that a hand performs that its chords begin in one instant', async () => {
    const said = async (performing: JsonValue): Promise<readonly string[]> =>
      (await saidOf({ ...evenly('felt-piano'), performing })).map(([code]) => code)
    // A quarter of the way it strikes two notes less than 2 ms apart, and with no spread not even that. That was chosen.
    const byHand: readonly JsonValue[] = [true, { amount: 0.25 }, { lead: 0, spread: 0 }]
    for (const performing of byHand) {
      expect(await said(performing), JSON.stringify(performing)).toEqual(['one_touch'])
    }
    // None of the way is no hand at all.
    expect(await said({ amount: 0 })).toEqual(['struck_at_once', 'one_touch'])
  })

  it('says of a part that a hand performs that it is even only where that is heard', async () => {
    const LINE = 'C4:1 E4 G4 C5 | A4:2 G4:1 E4 | F4:1 A4 C5 F5 | E5:2 D5:1 C5'
    const said = async (performing: JsonValue) => {
      const { report } = await reporter.of({
        ...{ parts: { keys: 'felt-piano' }, performing },
        sections: { A: { bars: 4, play: { keys: LINE } } },
      })
      return report.remarks.find(({ code }) => code === 'one_touch')?.said
    }
    // Nothing is written of how hard a note is struck, so a hand has to be asked for or it is all alike.
    const alike = await said(false)
    expect(alike).toMatch(/^"keys" \(\d+ to \d+ of 127\) strikes all of its notes about as hard: /)
    expect(alike).toContain('"performing": true has a hand play it, "@" behind a note, or ')
    // It is no harder at its fullest than half as hard again as at its softest, and each step is heard.
    expect(await said(true)).toBeUndefined()
    // Where the instrument answers as it does by itself, the same strikes are heard as nearly level.
    const level = await said({ depth: 0 })
    expect(level).toMatch(
      /^"keys" \(\d+ to \d+ of 127\) strikes all of its notes about as hard: "@"/,
    )
  })

  it.each([
    ['a piano', 'felt-piano'],
    // Their hands go less deep than that of a piano, and strike as far apart.
    ['an organ', 'organ'],
    ['a plucked string', 'spun-wire'],
  ] as const)('counts how hard a hand strikes %s, and not how deep that goes', async (_, sound) => {
    const codes = async (hard: number) =>
      (await saidOf(byTurns({ sound, role: 'chords' }, hard))).map(([code]) => code)
    expect(await codes(92)).toEqual(['one_touch'])
    expect(await codes(93)).toEqual([])
  })

  it('is told of what is struck twelve times or more, and never half as hard again', async () => {
    const isTold = async (document: JsonObject): Promise<boolean> =>
      (await saidOf(document)).length > 0
    const byNobody = (hard: number, strikes?: number): JsonObject => ({
      ...byTurns('felt-piano', hard, 80, strikes),
      performing: false,
    })
    expect(await isTold(byNobody(119))).toBe(true)
    expect(await isTold(byNobody(121))).toBe(false)
    expect(await isTold(byNobody(80, 12))).toBe(true)
    expect(await isTold(byNobody(80, 11))).toBe(false)
    // A few of 127 are a great deal to a soft note, whoever strikes it.
    expect(await isTold(byTurns('felt-piano', 31, 20))).toBe(false)
  })

  it.each([
    ['a piano', 'felt-piano'],
    ['a string bass', 'string-bass'],
    ['an instrument of low notes', 'sub-bass'],
  ] as const)(
    'is not told of a bass that a hand plays on %s, which is steady',
    async (_, sound) => {
      const bass = byTurns({ sound, role: 'bass' }, 81)
      expect(await saidOf(bass)).toEqual([])
      // Nobody plays this one.
      for (const performing of [false, { amount: 0 }]) {
        expect(await saidOf({ ...bass, performing })).toEqual([['one_touch', 'it']])
      }
    },
  )

  it('is told of no bass that plays with drums, which is meant to be as even as they are', async () => {
    /** Quarter notes that nobody plays, with a drum that plays as many bars or none. */
    const beside = async (role: string, hits: JsonValue, sound = 'string-bass') => {
      const { parts, sections, ...song } = byTurns({ sound, role }, 81)
      const { A } = sections as { A: JsonObject & { play: JsonObject } }
      return await saidOf({
        ...{ ...song, performing: false },
        parts: { ...(parts as JsonObject), beat: { sound: 'drum-kit', role: 'kick' } },
        sections: { A: { ...A, play: { ...A.play, beat: hits } } },
      })
    }
    const hits = { steps: { kick: 'x...x...x...x...' } }
    expect(await beside('bass', hits)).toEqual([])
    expect(await beside('bass', hits, 'sub-bass')).toEqual([])
    // With no drum to lean on it is a voice like any other, and what leads is one over any drum.
    expect(await beside('bass', 'off')).toEqual([['one_touch', 'it']])
    expect(await beside('lead', hits)).toEqual([['one_touch', 'it']])
  })

  it.each(Object.entries(CLEAN_PIECES))(
    'is told of nothing that a hand plays in %s as it plays anything',
    async (_, document) => {
      const { remarks } = outlinePiece(await pieceOf({ ...document, performing: true }))
      expect(remarks.filter(({ code }) => HANDS.includes(code))).toEqual([])
    },
  )

  it('hears a part grow by a move in its section, over the whole piece, and to and fro', async () => {
    const codesOf = async (moves: JsonObject, section: JsonObject = {}): Promise<string[]> => {
      const { sections, ...song } = evenly({ sound: 'felt-piano', moves })
      const A = { ...(sections as { A: JsonObject }).A, moves: section }
      return (await saidOf({ ...song, sections: { A } })).map(([code]) => code)
    }
    expect(await codesOf({}, { 'one.dynamics': ['p', 'f'] })).toEqual(['struck_at_once'])
    expect(await codesOf({ dynamics: ['p', 'f'] })).toEqual(['struck_at_once'])
    const wave = { lfo: 'sine', every: 16, from: 'p', to: 'f' }
    expect(await codesOf({ dynamics: wave })).toEqual(['struck_at_once'])
    // A level is not how hard it is struck, and one that hardly grows is as even as before.
    expect(await codesOf({ level: [-12, 0] })).toEqual(['struck_at_once', 'one_touch'])
    expect(await codesOf({ dynamics: ['mf', 'f'] })).toEqual(['struck_at_once', 'one_touch'])
  })

  it('is told the same of a part with a pedal, which strikes nothing, and with a range, which is how loud and not how hard', async () => {
    const said = async (more: JsonObject): Promise<readonly (string | undefined)[]> => {
      const { report } = await reporter.of(evenly({ sound: 'tine-piano', ...more }))
      return HANDS.map((code) => report.remarks.find((each) => each.code === code)?.said)
    }
    const plain = await said({})
    expect(plain).not.toContain(undefined)
    expect(await said({ pedal: 'bars' })).toEqual(plain)
    expect(await said({ range: 30 })).toEqual(plain)
  })

  it('is told of no kit, which strikes two drums at once and all of them as hard', async () => {
    const steps = { kick: 'x...x...x...x...', 'closed hat': 'x.x.x.x.x.x.x.x.' }
    const kit = {
      ...{ feel: { shape: 0, touch: 0 }, parts: { drums: 'drum-kit' } },
      sections: { A: { bars: 4, play: { drums: { steps } } } },
    }
    expect(await saidOf(kit)).toEqual([])
  })

  it('goes by the hardest note of a chord, and by all but a few that stand out', async () => {
    const strict = (play: JsonValue): JsonObject => ({
      ...{ feel: { shape: 0, touch: 0 }, parts: { keys: 'felt-piano' } },
      sections: { A: { bars: 4, play: { keys: play } } },
    })
    const fourBars = (bar: string): string => Array<string>(4).fill(bar).join(' | ')
    // What lies under the tune is softer by far, and is struck with every second note of it.
    const tune = fourBars('C5:1@100 D5@96 E5@100 D5@96')
    const under = fourBars('E4:1@40 r G4@40 r')
    expect(await saidOf(strict([tune, under]))).toEqual([
      ['struck_at_once', 'keys'],
      ['one_touch', 'keys'],
    ])
    // Of sixteen notes two are left aside that are harder than the others, and two that are softer.
    const [plain, accents] = ['C4:1@80 D4@80 E4@80 D4@80', 'C4:1@80 D4@127 E4@80 D4@20']
    const { report } = await reporter.of(strict([accents, plain, plain, accents].join(' | ')))
    expect(report.remarks.find(({ code }) => code === 'one_touch')?.said).toMatch(
      /^"keys" \(80 of 127\) strikes all of its notes about as hard/,
    )
    expect(await saidOf(strict([accents, accents, plain, accents].join(' | ')))).toEqual([])
  })

  it('names each part of which it is so, with a figure of its own', async () => {
    const { report } = await reporter.of({
      ...{ feel: { shape: 0, touch: 0 }, parts: { keys: 'felt-piano', tines: 'tine-piano' } },
      sections: {
        A: {
          bars: 8,
          play: {
            keys: Array<string>(8).fill('[C4 E4]:2@70 [D4 F4]:2@75').join(' | '),
            tines: Array<string>(8).fill('[C3 G3]:2@90 [D3 A3]:1@100 r:1').join(' | '),
          },
        },
      },
    })
    const saids = HANDS.map((code) => report.remarks.find((each) => each.code === code)?.said)
    expect(saids).toEqual([
      expect.stringMatching(
        /^the notes of each chord of "keys" \(16\) and "tines" \(16\) begin in .* "roll" in their "feel" spreads them over/,
      ),
      expect.stringMatching(
        /^"keys" \(70 to 75 of 127\) and "tines" \(90 to 100 of 127\) each strike all of their notes about as hard: .* a move of "keys\.dynamics" lets/,
      ),
    ])
  })
})

describe('the same bar over and over', () => {
  const [ONE, TWO_BARS] = ['x.x.x.x.x.x.x.x.', 'x.x.x.x.x.x.x.x. x.x.x.x.x.x.x.xx']
  const CHANGING = Array<string>(4).fill('C4:4 | E4:4 | G4:4 | F4:4').join(' | ')
  /** Sixteen bars twice, for a kick, a hat and keys. */
  const beat = (
    { kick = 'x...x...x...x...', hats = ONE, keys = CHANGING }: Record<string, string> = {},
    later: JsonObject = {},
  ): JsonObject => ({
    parts: {
      kick: { sound: 'drum-kit', role: 'kick' },
      hats: { sound: 'drum-kit', role: 'hats' },
      keys: 'felt-piano',
    },
    sections: {
      A: {
        ...{ bars: 16, play: { kick: { steps: { kick } }, keys } },
        ...(hats && { play: { kick: { steps: { kick } }, hats: hitsOf(hats), keys } }),
      },
      B: { like: 'A', play: later },
    },
    form: 'A B',
  })
  const hitsOf = (hats: string): JsonObject => ({ steps: { 'closed hat': hats } })
  const saidOf = async (document: JsonObject): Promise<Remark | undefined> =>
    outlinePiece(await pieceOf(document)).remarks.find(({ code }) => code === 'one_bar')

  it('is told of no drum by itself: a figure that goes round is what a groove is', async () => {
    expect(await saidOf(beat({ hats: TWO_BARS }))).toBeUndefined()
  })

  it('is told once of all drums where nothing changes in them from the first bar to the last', async () => {
    expect(await saidOf(beat())).toMatchObject({
      said: expect.stringMatching(/^"kick" and "hats" play the same bar each over/) as unknown,
      parts: ['kick', 'hats'],
    })
    // One that rests for a while or comes in later is a change, and so is a fill.
    expect(await saidOf(beat({}, { hats: 'off' }))).toBeUndefined()
    expect(await saidOf(beat({}, { kick: 'off', hats: 'off' }))).toBeUndefined()
    expect(
      await saidOf(beat({}, { kick: { steps: { kick: 'x...x...x.x.x...' } } })),
    ).toBeUndefined()
  })

  it('is told of any other part as before, whatever the drums do', async () => {
    const keys = Array<string>(16).fill('C4:4').join(' | ')
    expect((await saidOf(beat({ hats: TWO_BARS, keys })))?.parts).toEqual(['keys'])
    expect((await saidOf(beat({ keys })))?.parts).toEqual(['kick', 'hats', 'keys'])
  })
})

describe('a piece that is dark', () => {
  /** What is played by these, all of it low. */
  const isDark = async (parts: Record<string, JsonValue>): Promise<boolean> => {
    const play = Object.fromEntries(
      Object.keys(parts).map((name) => [name, '[C3 G3]:4 | [C3 G3]:4']),
    )
    const { report } = await reporter.of({ parts, sections: { A: { bars: 2, play } } })
    return report.remarks.some(({ code }) => code === 'dark')
  }
  const PIANO = 'felt-piano'

  it('is not told so where all that plays is a piano, which is dark by itself', async () => {
    expect(await isDark({ keys: PIANO })).toBe(false)
    // Two hands of one piano are still one, and so are two presets of it.
    expect(await isDark({ left: PIANO, right: { sound: PIANO, preset: 'Close and creaky' } })).toBe(
      false,
    )
    expect(await isDark({ low: 'bowed-string', high: 'chamber-strings' })).toBe(false)
  })

  it('is told so of a mix, and of drums by themselves', async () => {
    expect(await isDark({ keys: PIANO, low: 'sub-bass' })).toBe(true)
    // The same kind of hand plays them, and they are still a mix.
    expect(await isDark({ low: 'string-bass', harp: 'harp', bars: 'mallets' })).toBe(true)
    expect(await isDark({ organ: 'organ', choir: 'choir' })).toBe(true)
    const { report } = await reporter.of({
      parts: { kick: { sound: 'drum-kit', role: 'kick' } },
      sections: { A: { bars: 2, play: { kick: { steps: { kick: 'x...x...x...x...' } } } } },
    })
    expect(report.remarks.map(({ code }) => code)).toContain('dark')
  })
})

describe('a piece that is as clean as it was made', () => {
  it('is told of the ready chains by their names, and is so no more with any of them', async () => {
    const said = async (mix: JsonObject): Promise<string | undefined> => {
      const { report } = await reporter.of(piano('C4:4 | E4:4', { mix }))
      return report.remarks.find(({ code }) => code === 'clean')?.said
    }
    const clean = await said({})
    for (const { name } of MIX_PRESETS) {
      expect(clean).toContain(`"${name}"`)
      expect(await said({ preset: name }), name).toBeUndefined()
    }
  })

  it('is told that a tape hisses on after its last note, and what stops that', async () => {
    const through = (effects: JsonValue): JsonObject => piano('C4:4 | E4:4', { mix: { effects } })
    const [plain, hissing, quiet] = await Promise.all(
      [[], ['tape'], [{ device: 'tape', params: { hiss: 0 } }]].map(
        async (effects) => (await reporter.of(through(effects))).report,
      ),
    )
    const clean = plain.remarks.find(({ code }) => code === 'clean')
    expect(clean?.said).toMatch(/\. A tape hisses on after the last note unless its "hiss" is 0$/)
    expect(hissing.whole.seconds).toBeGreaterThan(plain.whole.seconds + 1)
    expect(quiet.whole.seconds).toBeLessThan(plain.whole.seconds + 0.5)
  })
})

describe('a piece that goes round', () => {
  it.each([true, false])('is measured round, and no other one is: %s', async (loop) => {
    const { rendered, document } = await reporter.of(piano('C4:4', { loop }))
    const asked: unknown[] = []
    const workers: Workers = {
      width: 1,
      run: (name, input, run) => {
        asked.push([name, 'round' in input && input.round])
        return inline.run(name, input, run)
      },
    }
    await reportPiece(rendered, document, { workers })
    expect(asked).toContainEqual(['measure', loop])
    expect(asked).not.toContainEqual(['measure', !loop])
  })
})
