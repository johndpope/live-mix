// What a report says is worth a look. Each of these pieces can be meant as it
// is, so none of it may be called a problem.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { inline, type Workers } from '../jobs'
import { type Remark, reportPiece } from '../report'
import { hiss, recording, take, tone } from './piece-support'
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

/** A chord in each bar, twelve times over or with another one in the middle. */
const bars = (middle: string): string =>
  [...Array<string>(6).fill('[C4 E4]:4'), middle, ...Array<string>(5).fill('[C4 E4]:4')].join(' | ')

/** A chord in each of eight bars. */
const CHORDS = Array<string>(8).fill('[C4 E4 G4]:4').join(' | ')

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
    when: 'there is next to nothing up high',
    of: piano('[C3 G3]:4 | [C3 G3]:4'),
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
    said: /^there is little over 4 kHz, .* a curtain: an EQ that lifts "presence" lets it out$/,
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
    const at = (loudness: number) => reporter.changed(CLEAN_PIECES.four, { mix: { loudness } })
    const { report } = await at(-13)
    expect(report.problems).toEqual([])
    expect(report.remarks[0]).toEqual({
      code: 'limited',
      at: expect.any(Array) as unknown,
      said: `its peaks are held down by ${String(report.piece?.limited)} dB to make it this loud, which takes the edge off what strikes: a lower "mix.loudness" gives it back`,
    })
    const softer = (await at(-18)).report
    expect(softer.remarks.map(({ code }) => code)).not.toContain('limited')
    // How dense it was before is the same in both.
    expect(report.piece?.overLoudness).toBeGreaterThan(12)
    expect(softer.piece?.overLoudness).toBe(report.piece?.overLoudness)
  })
})

describe('a piece that is as clean as it was made', () => {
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
    expect(asked).toEqual([['measure', loop]])
  })
})
