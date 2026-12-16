// What is different between two sounds, told from their reports alone: one
// part that moved is one thing to say, whatever it did to the others.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { setAssetReader } from '../../dsp/assets'
import { compareReports, type Report, reportSound } from '../report'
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

  it('say little of the whole beside what their parts did', async () => {
    const { report } = await reporter.of(THREE)
    const { whole } = report
    const sides = (width: number, more: Partial<Report> = {}): Report => ({
      ...{ ...report, ...more },
      whole: { ...whole, width },
    })
    expect(compareReports(sides(-12), sides(-10))).toEqual([])
    expect(compareReports(sides(-12), sides(-8))).toEqual(['its sides +4.0 dB'])
    const file = { piece: undefined }
    expect(compareReports(sides(-12, file), sides(-10, file))).toEqual(['its sides +2.0 dB'])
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

  it('differ in the sides or the middle that only one of them has', async () => {
    const [left] = channels
    const beside = (right: Float32Array): Promise<Report> =>
      file({ channels: [left, right], sampleRate })
    const [alike, against] = [await beside(left), await beside(left.map((x) => -x))]
    // As loud as these two, with something at its sides and in its middle.
    const apart = await beside(Float32Array.from([...left.slice(1), 0]))
    expect(compareReports(alike, apart)).toEqual(['its sides new'])
    expect(compareReports(apart, alike)).toEqual(['its sides gone'])
    expect(compareReports(against, apart)).toEqual(['its middle new'])
    expect(compareReports(apart, against)).toEqual(['its middle gone'])
    expect(compareReports(alike, against)).toEqual(['its middle gone', 'its sides new'])
    // One that is silent has neither, and that is told as what is wrong with it.
    expect(compareReports(apart, await report(0))).toEqual(['new: silent'])
  })
})
