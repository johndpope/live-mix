// What is different between two sounds, told from their reports alone: one
// part that moved is one thing to say, whatever it did to the others.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { setAssetReader } from '../../dsp/assets'
import { compareReports, type Remark, type Report, reportSound } from '../report'
import { type Past, type ProfileReport } from '../report/profile'
import { hiss, recording, STRICT, take, tone } from './piece-support'
import { Reporter } from './report-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 30_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

/** A sound that is held on for as long as it is wanted. */
const bed = (id: string, at: (sec: number) => number) =>
  recording(
    id,
    { seconds: 6, loop: 'bed', takes: () => Promise.resolve([take(6, at)]) },
    { role: 'texture' },
  )

const reporter = new Reporter(
  bed('low', tone(110, 0.2)),
  bed('high', tone(1760, 0.2)),
  bed('wind', hiss(0.2)),
)

const THREE: JsonObject = {
  feel: STRICT,
  parts: { low: 'low', high: 'high', wind: 'wind' },
  sections: {
    A: { bars: 1, play: { low: { hold: true }, high: { hold: true }, wind: { hold: true } } },
    B: { like: 'A' },
  },
  form: 'A B A',
}
/** What is said to be different after a change to it. */
const since = async (change: JsonObject): Promise<string[]> => {
  const before = await reporter.of(THREE)
  const after = await reporter.changed(before.document, change)
  return compareReports(before.report, after.report)
}

describe('two versions of a piece', () => {
  it('are the same when nothing was changed', async () => {
    expect(await since({})).toEqual([])
    expect(await since({ title: 'Another name' })).toEqual([])
  })

  it('differ in the one part that moved, and how far the rest came up for it', async () => {
    const [part, rest] = await since({ parts: { wind: { level: -6 } } })
    expect(part).toMatch(/^"wind" -6\.0 dB against the rest$/)
    expect(rest).toMatch(/^the rest \+\d\.\d dB against the whole$/)
  })

  it('differ in all the parts that were turned up together', async () => {
    const [parts] = await since({ parts: { low: { level: 4 }, high: { level: 4 } } })
    expect(parts).toMatch(/^"low" \+4\.\d dB and "high" \+4\.\d dB against the rest$/)
  })

  it('differ in a part that is taken down in a section, though its level is as it was', async () => {
    const [part] = await since({ sections: { A: { moves: { 'low.level': -20 } } } })
    expect(part).toMatch(/^"low" -\d+\.\d dB against the rest$/)
  })

  it('are set beside the parts that moved least when all were given another level', async () => {
    const { report } = await reporter.of(THREE)
    const { piece } = report
    if (!piece) throw new Error('there is no piece in the report')
    const by = (changes: readonly number[]): string[] => {
      const parts = piece.parts.map((part, n) => ({
        ...{ ...part, level: part.level + 1 },
        loudness: (part.loudness ?? 0) + changes[n],
      }))
      return compareReports(report, { ...report, piece: { ...piece, parts } })
    }
    expect(by([5, 1, -2])).toEqual([
      '"low" +4.0 dB and "wind" -3.0 dB against the rest',
      'the rest +1.0 dB against the whole',
    ])
    expect(by([-2, -2, -2])).toEqual([])
  })

  it('differ in each figure of the whole that moved, as two files do', async () => {
    const { report } = await reporter.of(THREE)
    const { whole } = report
    const sides = (width: number, more: Partial<Report> = {}): Report => ({
      ...{ ...report, ...more },
      whole: { ...whole, width },
    })
    for (const its of [{}, { piece: undefined }]) {
      expect(compareReports(sides(-12, its), sides(-10, its))).toEqual(['its sides +2.0 dB'])
      expect(compareReports(sides(-12, its), sides(-11.2, its))).toEqual([])
    }
  })

  it('differ in the two bands that moved most, and in how many others did', async () => {
    const { report } = await reporter.of(THREE)
    const { whole } = report
    const banded = (...balance: readonly number[]): Report => ({
      ...report,
      whole: { ...whole, balance },
    })
    const even = banded(0, 0, 0, 0, 0, 0, 0)
    expect(compareReports(even, banded(0, 1.4, 0, 0, 0, -1.4, 2.6))).toEqual([
      'in its balance air +2.6 dB',
    ])
    expect(compareReports(even, banded(0, 0, 0, 0, 2, -4.1, -4.4))).toEqual([
      'in its balance highs -4.1 and air -4.4 dB, and in 1 more band',
    ])
    expect(compareReports(even, banded(6, 2, 0, 0, 2, -4.1, -2))).toEqual([
      'in its balance sub +6.0 and highs -4.1 dB, and in 3 more bands',
    ])
    // Of a file there is no more to tell than this.
    const file = (its: Report): Report => ({ ...its, piece: undefined })
    expect(compareReports(file(even), file(banded(6, 2, 0, 0, 0, -4.1, 0)))).toEqual([
      'in its balance sub +6.0, bass +2.0 and highs -4.1 dB',
    ])
  })

  it('differ in how far their peaks are held down', async () => {
    const { report } = await reporter.of(THREE)
    const { whole, piece } = report
    if (!piece) throw new Error('there is no piece in the report')
    const held = (limited: number, peak: number): Report => ({
      ...{ ...report, piece: { ...piece, limited } },
      whole: { ...whole, peak },
    })
    expect(compareReports(held(2.8, -1), held(4.5, -2))).toEqual([
      'its peaks -1.0 dB over its loudness',
      'its peaks held down 4.5 dB, before 2.8',
    ])
    expect(compareReports(held(2.8, -1), held(0, -1))).toEqual([
      'its peaks no longer held down, before 2.8 dB',
    ])
    expect(compareReports(held(2.8, -1), held(3.2, -1))).toEqual([])
  })

  it('differ in the parts that came, went and were given another sound', async () => {
    const said = await since({
      parts: { high: null, more: 'wind', low: 'high' },
      sections: { A: { play: { high: null, more: { hold: true } } } },
    })
    expect(said).toContain('"more" new')
    expect(said).toContain('"high" gone')
    expect(said).toContain('another sound for "low"')
  })

  it('differ in the parts that play something else, unless only the form is another', async () => {
    const plays = (names: string): string => `${names} something else`
    expect(await since({ sections: { B: { play: { low: null } } } })).toContain(
      plays('"low" plays'),
    )
    expect(await since({ sections: { B: { play: { low: null, wind: null } } } })).toContain(
      plays('"low" and "wind" play'),
    )
    expect(await since({ parts: { low: { level: 4 } } })).not.toContain(plays('"low" plays'))
    const longer = await since({ form: 'A B A B' })
    expect(longer).toContain('its form A, B, A and B, before A, B and A')
    expect(longer.join()).not.toContain('something else')
  })

  it('differ in the parts that were given another preset', async () => {
    const { report } = await reporter.of(THREE)
    const { piece } = report
    if (!piece) throw new Error('there is no piece in the report')
    const [part] = piece.parts
    const played = (preset?: string | null, sound = part.sound): Report => ({
      ...report,
      piece: { ...piece, parts: [{ ...part, preset, sound }, ...piece.parts.slice(1)] },
    })
    const another = `another preset for "${part.name}"`
    expect(compareReports(played(null), played('Warm pad'))).toEqual([another])
    expect(compareReports(played('Warm pad'), played(null))).toEqual([another])
    expect(compareReports(played('Warm pad'), played('Warm pad'))).toEqual([])
    // A report from before it was kept knows nothing of one.
    expect(compareReports(played(), played('Warm pad'))).toEqual([])
    // Another sound has other presets, which is no second thing to tell.
    expect(compareReports(played(null), played('Warm pad', 'other'))).toEqual([
      `another sound for "${part.name}"`,
    ])
  })

  it('differ in the sections that are played, and in one that became softer', async () => {
    expect(await since({ form: 'A B' })).toContain('its form A and B, before A, B and A')
    expect(await since({ form: 'B A B' })).toContain('its form B, A and B, before A, B and A')
    const [softer] = await since({ sections: { B: { moves: { 'mix.level': -8 } } } })
    expect(softer).toMatch(/^section .*\bB -\d\.\d dB against the whole$/)
  })

  it('differ in what they measure as a whole', async () => {
    expect(await since({ mix: { loudness: -22 } })).toEqual(['the whole -6.0 dB'])
    expect(await since({ form: 'A B A A' })).toContain('2.4 s longer')
  })

  it('differ in the problems that were answered and in the new ones', async () => {
    const { report } = await reporter.of(THREE)
    const hiding = (...names: readonly string[]): Report => ({
      ...report,
      problems: names.map((name) => ({
        ...{ code: 'hidden_part', said: 'It is covered.', parts: [name, 'low'] },
      })),
    })
    expect(compareReports(hiding('wind', 'high'), hiding('high', 'more'))).toEqual([
      'answered: hidden_part "wind"',
      'new: hidden_part "more"',
    ])
  })

  it('differ in what is worth a look now, and in what is no longer', async () => {
    const { report } = await reporter.of(THREE)
    const remarked = (...remarks: readonly Remark[]): Report => ({ ...report, remarks })
    const dry: Remark = { code: 'dry', said: 'It is dry.' }
    const strange = (part: string): Remark => ({
      ...{ code: 'wrong_notes', said: 'They lie outside.', parts: [part] },
    })
    expect(compareReports(remarked(strange('bell'), dry), remarked(dry, strange('bass')))).toEqual([
      'no longer worth a look: wrong_notes "bell"',
      'worth a look now: wrong_notes "bass"',
    ])
    // The same words with other figures in them are the same remark.
    const drier = { ...dry, said: 'It is drier.' }
    expect(compareReports(remarked(dry), remarked(drier))).toEqual([])
  })

  it('differ in what lies outside of the recordings that both are read beside', async () => {
    const { report } = await reporter.of(THREE)
    const outside = (...figures: readonly string[]): readonly Past[] =>
      figures.map((figure, n) => ({ figure, by: n + 1 }))
    const codes = (...all: readonly Remark['code'][]): readonly Remark[] =>
      all.map((code) => ({ code, said: `It is ${code}.` }))
    const beside = (its: Partial<ProfileReport>, remarks: readonly Remark[] = []): Report => ({
      ...{ ...report, remarks },
      profile: { ...{ title: 'evenings', of: 3, balance: [], outside: [], near: [] }, ...its },
    })
    const before = beside({ outside: outside('air', 'bass', 'sides') }, codes('narrow', 'dry'))
    const after = beside({ outside: outside('loudness', 'bass') }, codes('lopsided', 'too_peaky'))
    // Which band, or how narrow, is told by the figure, and its code says no more than that.
    expect(compareReports(before, after)).toEqual([
      'no longer outside: air and sides',
      'outside now: loudness',
      'no longer worth a look: dry',
      'worth a look now: too_peaky',
    ])
    // By how much one lies outside is another thing, and is in the line on the recordings.
    const further = beside({ outside: outside('sub', 'bass').slice(1) })
    expect(compareReports(beside({ outside: outside('bass') }), further)).toEqual([])
    // Beside other recordings, and beside an even mix, the same figures say nothing of each other.
    const others = beside({ title: 'mornings', outside: outside('air') })
    expect(compareReports(before, others).join()).not.toContain('outside')
    const plain = { ...report, remarks: codes('narrow') }
    expect(compareReports(plain, others)).toEqual(['no longer worth a look: narrow'])
  })
})

describe('two sounds that are no versions of one', () => {
  it('are told apart by what is there alone and here alone, and nothing of them came or went', async () => {
    const { report } = await reporter.of(THREE)
    const { whole, piece } = report
    if (!piece) throw new Error('there is no piece in the report')
    const [low, high, wind] = piece.parts
    const beside = (figure: string): ProfileReport => ({
      ...{ title: 'evenings', of: 3, balance: [], outside: [{ figure, by: 2 }], near: [] },
    })
    const covered = (part: string): Report['problems'][number] => ({
      ...{ code: 'hidden_part', said: 'It is covered.', parts: [part, 'low'] },
    })
    const other: Report = {
      ...{ ...report, profile: beside('loudness'), problems: [covered('wind')] },
      ...{ remarks: [{ code: 'dry', said: 'It is dry.' }], piece: { ...piece, limited: 2.8 } },
    }
    const its: Report = {
      ...{ ...report, profile: beside('bass'), problems: [covered('high')], whole },
      remarks: [{ code: 'too_peaky', said: 'It has peaks.' }],
      piece: {
        ...{ ...piece, limited: 4.5, sections: piece.sections.slice(0, 2) },
        parts: [low, high, { ...wind, name: 'rain' }],
      },
    }
    const said = compareReports(other, its, 'beside')
    expect(said).toEqual([
      '"rain" here alone',
      '"wind" there alone',
      'its form A and B, there A, B and A',
      'its peaks held down 4.5 dB, there 2.8',
      'a problem there alone: hidden_part "wind"',
      'a problem here alone: hidden_part "high"',
      'outside there alone: loudness',
      'outside here alone: bass',
      'worth a look there alone: dry',
      'worth a look here alone: too_peaky',
    ])
    const held = { ...its, piece: { ...piece, limited: 0 } }
    expect(compareReports(other, held, 'beside')).toContain('its peaks not held down, there 2.8 dB')
    expect(said.join('; ')).not.toMatch(/\b(new|gone|now|before|longer|answered)\b/)
    // What has no word for before and after is said of both in the same way.
    const louder = { ...report, whole: { ...whole, loudness: -10, width: whole.width } }
    expect(compareReports(report, louder, 'beside')).toEqual(compareReports(report, louder))
  })
})

describe('two files', () => {
  const file = async (audio: PlanarAudio): Promise<Report> =>
    (await reportSound('a file', { audio })).report
  const random = hiss(0.4)
  const { channels, sampleRate } = take(2, (sec) => random() * Math.min(1, 10 * (2 - sec)))
  const report = (gain: number, more: (x: number, i: number) => number = (x) => x) =>
    file({ channels: channels.map((each) => each.map((x, i) => more(x * gain, i))), sampleRate })

  it('that are one file at two levels differ in that and in nothing else', async () => {
    const one = await report(1)
    expect(compareReports(one, await report(10 ** (-3 / 20)))).toEqual(['the whole -3.0 dB'])
    expect(compareReports(one, one)).toEqual([])
  })

  it('are told by their loudest moment when they are too short to have a loudness', async () => {
    const short = (gain: number): Promise<Report> =>
      file(take(0.2, (sec) => gain * tone(330, 0.5)(sec) * (1 - 5 * sec)))
    expect(compareReports(await short(1), await short(10 ** (-6 / 20)))).toEqual([
      'the whole -6.0 dB',
    ])
  })

  it('differ in their colour and in their length', async () => {
    let held = 0
    const dull = await report(1, (x) => (held += 0.1 * (x - held)))
    const [, said] = compareReports(await report(1), dull)
    expect(said).toMatch(/^in its balance .*highs -\d+\.\d.* dB$/)
    const short = await file({ channels: channels.map((x) => x.slice(sampleRate)), sampleRate })
    expect(compareReports(await report(1), short)).toContain('1 s shorter')
  })
})
