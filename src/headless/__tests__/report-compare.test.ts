// What is different between two sounds, told from their reports alone: one
// part that moved is one thing to say, whatever it did to the others.

import { type Past, type ProfileReport } from '../report/profile-figures'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { setAssetReader } from '../../dsp/assets'
import { USUAL_MIX } from '../piece'
import {
  compareReports,
  type GameReport,
  type PartReport,
  type ProblemCode,
  PROBLEMS,
  type Remark,
  type RemarkCode,
  REMARKS,
  type Report,
  reportSound,
} from '../report'
import { type Compared, SAID_FROM } from '../report/compare'
import { REPORT_FORMAT } from '../report/types'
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
/** All that a report can say. */
const CODES = Object.keys({ ...PROBLEMS, ...REMARKS }) as readonly (ProblemCode | RemarkCode)[]
const isProblem = (code: ProblemCode | RemarkCode): code is ProblemCode =>
  Object.hasOwn(PROBLEMS, code)
/** The same report in this format, which says nothing, or one thing. The first ones had nothing of what came near. */
function inFormat(report: Report, format: number, code?: ProblemCode | RemarkCode): Report {
  const { close, ...first } = report
  const its = { said: 'It is so.', parts: ['low'] }
  return {
    ...{ ...first, ...(format > 0 && { close, format }) },
    problems: code && isProblem(code) ? [{ code, ...its }] : [],
    remarks: code && !isProblem(code) ? [{ code, ...its }] : [],
  }
}
/** What is told of a thing that only the later of two reports says. */
const isNew = (code: ProblemCode | RemarkCode): readonly string[] => [
  `${isProblem(code) ? 'new' : 'worth a look now'}: ${code} "low"`,
]
/** What a game did in a rehearsal in which nothing was asked of it. */
const NOTHING_ASKED: GameReport = {
  ...{ music: [], layers: [], neverIn: [], passages: [], sounds: [], lines: [] },
  ...{ missing: [], silent: [], unasked: [] },
  groups: { music: null, ambience: null, effects: null, voice: null, rooms: null },
}
/** What each part is in the mix, how loud it came out, and what else its report has. */
type Placed = Readonly<
  Record<
    string,
    readonly [role: PartReport['role'], loudness: number | null, more?: Partial<PartReport>]
  >
>
/** What is said of the piece above with these parts in place of its own, beside the same with those. */
async function ofParts(was: Placed, is: Placed, how?: Compared): Promise<readonly string[]> {
  const { report } = await reporter.of(THREE)
  const { piece } = report
  if (!piece) throw new Error('there is no piece in the report')
  const [before, after] = [was, is].map((parts): Report => {
    const its = Object.entries(parts).map(([name, [role, loudness, more]]) => ({
      ...{ ...piece.parts[0], name, role, loudness },
      ...more,
    }))
    return { ...report, piece: { ...piece, parts: its } }
  })
  return compareReports(before, after, how)
}
/** The same piece with parts that are a bass and a lead, and what puts a second lead into it. */
const ONE_LEAD: JsonObject = {
  ...THREE,
  parts: {
    low: { sound: 'low', role: 'bass' },
    high: { sound: 'high', role: 'lead' },
    wind: 'wind',
  },
}
const ANOTHER: JsonObject = {
  parts: { more: { sound: 'wind', role: 'lead' } },
  sections: { A: { play: { more: { hold: true } } } },
}
/** What is said of the parts that are louder or softer in the second of two. */
const moved = (was: Report, is: Report): readonly string[] =>
  compareReports(was, is).filter((each) => each.includes('against the rest'))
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

  it('are the same where one has an effect over the whole more that changes nothing', async () => {
    // Two parts that meet in step come to more in the file than each of them by itself.
    const twins = { ...THREE, parts: { low: 'low', high: 'high', wind: 'low' } }
    const { document, report } = await reporter.of(twins)
    const still = { device: 'utility', params: { gainDb: 0 } }
    const after = await reporter.changed(document, { mix: { effects: [still] } })
    expect(compareReports(report, after.report)).toEqual([])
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

  it('are not told apart by how loud each part is where one of them had that off the file', async () => {
    const still = { device: 'utility', params: { gainDb: 0 } }
    const { report } = await reporter.of({ ...THREE, mix: { effects: [still] } })
    const { piece } = report
    if (!piece) throw new Error('there is no piece in the report')
    const louder = <T extends { readonly loudness: number | null }>(by: number, its: T): T => ({
      ...its,
      loudness: (its.loudness ?? 0) + by,
    })
    // The older one is 2 dB softer, with "low" 3 dB up in it.
    const parts = piece.parts.map((part) => louder(part.name === 'low' ? 1 : -2, part))
    const sections = piece.sections.map((section) => louder(-2, section))
    const whole = louder(-2, { ...report.whole, peak: (report.whole.peak ?? 0) - 2 })
    const older = (format: number, its: Partial<typeof piece> = {}): Report => ({
      ...{ ...report, format, whole },
      piece: { ...piece, parts, sections, ...its },
    })
    const moved = ['the whole +2.0 dB', '"low" -3.0 dB against the rest']
    const another = (there: string): string =>
      `how loud each part is was measured in another way ${there}, and is not compared`
    expect(compareReports(older(7), report)).toEqual(moved)
    expect(compareReports(older(6), report)).toEqual(['the whole +2.0 dB', another('before')])
    expect(compareReports(report, older(6), 'beside')).toEqual([
      'the whole -2.0 dB',
      another('there'),
    ])
    // Nor is it said how far the rest moved where one of them is new.
    expect(compareReports(older(6, { parts: parts.slice(0, 1) }), report)).toEqual([
      'the whole +2.0 dB',
      '"high" and "wind" new',
      another('before'),
    ])
    // Two of the older ones had it in one way, and so had one with nothing over the whole.
    expect(compareReports(older(6), { ...report, format: 6 })).toEqual(moved)
    expect(compareReports(older(6, { through: undefined }), report)).toEqual(moved)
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

  it('differ in sides, a middle and a band that only one of them has', async () => {
    const { report } = await reporter.of(THREE)
    const { whole } = report
    const its = (more: Partial<Report['whole']>): Report => ({
      ...report,
      whole: { ...whole, width: -12, ...more },
    })
    const only = (there: Report, here: Report): readonly string[] => [
      ...compareReports(there, here),
      ...compareReports(here, there),
      ...compareReports(there, here, 'beside'),
    ]
    const [none, some] = [its({ width: null }), its({})]
    expect(only(none, some)).toEqual(['its sides new', 'its sides gone', 'its sides here alone'])
    // 200 is what stands for one that has nothing in its middle.
    const hollow = its({ width: 200 })
    expect(only(hollow, some)).toEqual([
      'its middle new',
      'its middle gone',
      'its middle here alone',
    ])
    expect(compareReports(hollow, none)).toEqual(['its sides gone', 'its middle new'])
    expect(compareReports(hollow, hollow)).toEqual([])
    expect(compareReports(none, none)).toEqual([])
    const banded = (...balance: readonly (number | null)[]): Report => its({ balance })
    const low = banded(0, 0, 0, 0, 0, null, null)
    expect(only(low, banded(0, 2, 0, 0, 0, -3, null))).toEqual([
      ...['in its balance bass +2.0 dB', 'its highs new'],
      ...['in its balance bass -2.0 dB', 'its highs gone'],
      ...['in its balance bass +2.0 dB', 'its highs here alone'],
    ])
    expect(compareReports(low, banded(0, 0, 0, 0, 0, -3, -9))).toEqual(['its highs and air new'])
    // One that is silent has none of it, and that is said once.
    const silent = {
      ...its({ width: null, balance: whole.balance.map(() => null), loudness: null }),
      problems: [{ code: 'silent', said: 'Nothing is heard.' }],
    } as const
    const quiet: Report = { ...silent, whole: { ...silent.whole, loudest: null, peak: null } }
    expect(compareReports(some, quiet)).toEqual(['new: silent'])
  })

  it('differ in their tempo and in their key', async () => {
    const { report } = await reporter.of(THREE)
    const { piece } = report
    if (!piece) throw new Error('there is no piece in the report')
    const its = (tempo: readonly [number, number], key: string | null): Report => ({
      ...report,
      piece: { ...piece, tempo, key },
    })
    expect(compareReports(its([84, 84], 'D minor'), its([100, 100], 'D minor'))).toEqual([
      'its tempo 100 BPM, before 84',
    ])
    expect(compareReports(its([84, 84], 'D minor'), its([84, 60], 'F major'))).toEqual([
      'its tempo 84 to 60 BPM, before 84',
      'its key F major, before D minor',
    ])
    expect(compareReports(its([84, 84], null), its([84, 84], 'F major'), 'beside')).toEqual([
      'its key F major, there none',
    ])
    expect(compareReports(its([84, 84], 'F major'), its([84, 84], null))).toEqual([
      'its key none, before F major',
    ])
  })

  it('differ in how loud their rooms still are half a second later, where both have some', async () => {
    const { report } = await reporter.of(THREE)
    const { piece } = report
    if (!piece) throw new Error('there is no piece in the report')
    const its = (late?: number): Report => ({
      ...report,
      piece: {
        ...piece,
        ...(late !== undefined && { rooms: { all: -12, late, space: 'hall', part: 'low' } }),
      },
    })
    expect(compareReports(its(-24), its(-28.2))).toEqual([
      'its rooms -4.2 dB half a second after something is played',
    ])
    expect(compareReports(its(-28.2), its(-24), 'beside')).toEqual([
      'its rooms +4.2 dB half a second after something is played',
    ])
    expect(compareReports(its(-24), its(-24.9))).toEqual([])
    // One from before this was kept has nothing of it, and so has a piece with no room.
    expect(compareReports(its(), its(-24))).toEqual([])
    expect(compareReports(its(-24), its())).toEqual([])
  })

  it('differ in how far a new part pushes the others down', async () => {
    const { report } = await reporter.of(THREE)
    const { piece } = report
    if (!piece) throw new Error('there is no piece in the report')
    const [low, high, wind] = piece.parts
    const down = [low, high].map((part) => ({ ...part, loudness: (part.loudness ?? 0) - 2.4 }))
    const two = { ...report, piece: { ...piece, parts: [low, high] } }
    const three = { ...report, piece: { ...piece, parts: [...down, wind] } }
    expect(compareReports(two, three)).toEqual(['"wind" new', 'the rest -2.4 dB against the whole'])
    expect(compareReports(three, two)).toEqual([
      '"wind" gone',
      'the rest +2.4 dB against the whole',
    ])
    // Where no part is in both there is no rest.
    const other = { ...report, piece: { ...piece, parts: [wind] } }
    expect(compareReports(two, other)).toEqual(['"wind" new', '"low" and "high" gone'])
  })

  it('say why a part moved that nobody touched, where another one came into the place of its role or left it', async () => {
    const first = await reporter.of(ONE_LEAD)
    const second = await reporter.changed(first.document, ANOTHER)
    const third = await reporter.changed(second.document, { parts: { more: { role: 'pad' } } })
    // Two that are as loud as each other all along are 3 dB over one of them, and lie where one would.
    const came = '"high" -3.0 dB against the rest, since "more" shares the place of its role'
    const left =
      '"high" +3.0 dB against the rest, since "more" no longer shares the place of its role'
    expect(moved(first.report, second.report)).toEqual([came])
    expect(moved(second.report, first.report)).toEqual([left])
    // The one that was changed itself is told by that, and first.
    expect(moved(second.report, third.report)).toEqual(['"more" -4.0 dB against the rest', left])
    expect(moved(third.report, second.report)).toEqual(['"more" +4.0 dB against the rest', came])
  })

  it('say so too of one that plays something else, by which it does not move', async () => {
    const { document, report } = await reporter.of(ONE_LEAD)
    // It rests in B, and is as loud as before by all that it still plays.
    const alone = await reporter.changed(document, { sections: { B: { play: { high: null } } } })
    const both = await reporter.changed(alone.document, ANOTHER)
    expect(compareReports(report, alone.report)).toContain('"high" plays something else')
    expect(moved(report, alone.report)).toEqual([])
    expect(compareReports(report, both.report)).toContain('"high" plays something else')
    expect(moved(report, both.report)).toEqual([
      '"high" -2.5 dB against the rest, since "more" shares the place of its role',
    ])
  })

  it('say that once for all that moved for it, and name all that came or went', async () => {
    const bass: Placed = { bass: ['bass', -20] }
    const one: Placed = { ...bass, tune: ['lead', -16] }
    const two: Placed = { ...bass, tune: ['lead', -19], answer: ['lead', -19] }
    const three: Placed = {
      ...{ ...bass, tune: ['lead', -20.8], answer: ['lead', -20.8] },
      third: ['lead', -20.8],
    }
    expect(await ofParts(two, three)).toEqual([
      '"third" new',
      '"tune" -1.8 dB and "answer" -1.8 dB against the rest, since "third" shares the place of their role',
    ])
    expect(await ofParts(three, two)).toEqual([
      '"third" gone',
      '"tune" +1.8 dB and "answer" +1.8 dB against the rest, since "third" no longer shares the place of their role',
    ])
    expect(await ofParts(one, three)).toEqual([
      '"answer" and "third" new',
      '"tune" -4.8 dB against the rest, since "answer" and "third" share the place of its role',
    ])
    expect(await ofParts(three, one)).toEqual([
      '"answer" and "third" gone',
      '"tune" +4.8 dB against the rest, since "answer" and "third" no longer share the place of its role',
    ])
    // Of one that came and one that went it is the one that moves the others that way.
    const other: Placed = { ...bass, tune: ['lead', -18], third: ['lead', -18] }
    expect(await ofParts(two, other)).toEqual([
      ...['"third" new', '"answer" gone'],
      '"tune" +1.0 dB against the rest, since "answer" no longer shares the place of its role',
    ])
    expect(await ofParts(other, two)).toEqual([
      ...['"answer" new', '"third" gone'],
      '"tune" -1.0 dB against the rest, since "answer" shares the place of its role',
    ])
    // One that goes from the tunes to the chords is a reason in both places.
    const chords: Placed = { keys: ['chords', -20] }
    const back: Placed = { answer: ['chords', -23], keys: ['chords', -23] }
    expect(await ofParts({ ...two, ...chords }, { ...one, ...back })).toEqual([
      '"answer" -4.0 dB against the rest',
      '"tune" +3.0 dB against the rest, since "answer" no longer shares the place of its role',
      '"keys" -3.0 dB against the rest, since "answer" shares the place of its role',
    ])
  })

  it('name the first of many that moved for one reason, and the first of many that are it', async () => {
    const names = Array.from({ length: 18 }, (_, n) => `"tune ${n + 1}"`)
    const leads = (many: number, loudness: number): Placed => ({
      ...Object.fromEntries(
        names.slice(0, many).map((name) => [name.replaceAll('"', ''), ['lead', loudness]]),
      ),
      bass: ['bass', -20],
    })
    const came = names.slice(10, 16).join(', ')
    const eight = names.slice(0, 8).map((name) => `${name} -2.6 dB`)
    expect(await ofParts(leads(10, -20), leads(18, -22.6))).toEqual([
      `${came} and 2 more new`,
      `${eight.join(', ')} and 2 more against the rest, since ${came} and 2 more share the place of their role`,
    ])
  })

  it('are set beside the parts whose place is as it was, though most of the others have one that is shared anew', async () => {
    // All drums share one place, whichever of them they are.
    const drums = (loudness: number): Placed => ({
      kick: ['kick', loudness],
      ...{ snare: ['snare', loudness - 2], shaker: ['percussion', loudness - 8] },
    })
    const bass: Placed = { bass: ['bass', -20] }
    const clap: Placed = { clap: ['snare', -19.4] }
    const all = (by: string): string => `"kick" ${by} dB, "snare" ${by} dB and "shaker" ${by} dB`
    expect(
      await ofParts({ ...drums(-16), ...bass }, { ...drums(-17.4), ...bass, ...clap }),
    ).toEqual([
      '"clap" new',
      `${all('-1.4')} against the rest, since "clap" shares the place of their role`,
    ])
    expect(
      await ofParts({ ...drums(-17.4), ...bass, ...clap }, { ...drums(-16), ...bass }),
    ).toEqual([
      '"clap" gone',
      `${all('+1.4')} against the rest, since "clap" no longer shares the place of their role`,
    ])
    // Where there is no other that is heard, they are the rest themselves.
    const silent: Placed = { air: ['texture', null] }
    for (const others of [{}, silent]) {
      expect(
        await ofParts({ ...drums(-16), ...others }, { ...drums(-17.4), ...others, ...clap }),
      ).toEqual(['"clap" new', 'the rest -1.4 dB against the whole'])
    }
  })

  it('are set beside the parts that nobody touched before those that play something else', async () => {
    const was: Placed = { tune: ['lead', -16], keys: ['chords', -20], pad: ['pad', -23] }
    const other = { notes: 99 }
    const pad: Placed = { pad: ['pad', -23, other] }
    // The whole was brought back to where it was, which took the tune further than the others.
    expect(
      await ofParts(was, { tune: ['lead', -18], keys: ['chords', -19.6, other], ...pad }),
    ).toEqual([
      '"keys" and "pad" play something else',
      '"keys" +2.4 dB and "pad" +2.0 dB against the rest',
      'the rest -2.0 dB against the whole',
    ])
    // Where the tune shares its place with another one, those have theirs as it was.
    const two: Placed = { tune: ['lead', -19], answer: ['lead', -19] }
    expect(await ofParts(was, { ...two, keys: ['chords', -20, other], ...pad })).toEqual([
      ...['"answer" new', '"keys" and "pad" play something else'],
      '"tune" -3.0 dB against the rest, since "answer" shares the place of its role',
    ])
    // Those that were turned down themselves are no measure for it.
    const down = { level: -6 }
    expect(
      await ofParts(was, { ...two, keys: ['chords', -26, down], pad: ['pad', -29, down] }),
    ).toEqual([
      '"answer" new',
      '"keys" -3.0 dB and "pad" -3.0 dB against the rest',
      'the rest -3.0 dB against the whole',
    ])
  })

  it('give no reason for a part that moved the other way, that was changed itself or whose place is as it was', async () => {
    const bass: Placed = { bass: ['bass', -20] }
    const tune = (loudness: number, more: Partial<PartReport> = {}): Placed => ({
      tune: ['lead', loudness, more],
    })
    const said = async (is: Placed, was: Placed = tune(-18)): Promise<string> => {
      const all = await ofParts({ ...bass, ...was }, { ...bass, ...is })
      return all.filter((each) => each.includes('against the rest')).join()
    }
    const third: Placed = { third: ['lead', -19] }
    const plain = (by: string): string => `"tune" ${by} dB against the rest`
    const reason = 'since "third" shares the place of its role'
    expect(await said({ ...tune(-19), ...third })).toBe(`${plain('-1.0')}, ${reason}`)
    expect(await said({ ...tune(-17), ...third })).toBe(plain('+1.0'))
    expect(await said(tune(-19), { ...tune(-18), ...third })).toBe(plain('-1.0'))
    // Nobody came into its place, or nobody but one that is of another role.
    expect(await said(tune(-19))).toBe(plain('-1.0'))
    expect(await said({ ...tune(-19), third: ['pad', -27] })).toBe(plain('-1.0'))
    // It has another level, another sound, another preset or another role.
    for (const more of [{ level: -1 }, { sound: 'other' }, { preset: 'Warm' }]) {
      const was = tune(-18, { level: 0, sound: 'one', preset: 'Soft' })
      const is = tune(-19, { level: 0, sound: 'one', preset: 'Soft', ...more })
      expect(await said({ ...is, ...third }, was), JSON.stringify(more)).toBe(plain('-1.0'))
    }
    expect(await said({ ...tune(-19), ...third }, { tune: ['voice', -18] })).toBe(plain('-1.0'))
  })

  it('have nothing to tell of a part or a section that is silent in both', async () => {
    const { report } = await reporter.of(THREE)
    const { piece, whole } = report
    if (!piece) throw new Error('there is no piece in the report')
    const quiet = (loudness: number, silent: readonly string[]): Report => ({
      ...report,
      whole: { ...whole, loudness, peak: (whole.peak ?? 0) + loudness - (whole.loudness ?? 0) },
      piece: {
        ...piece,
        parts: piece.parts.map((part) => ({
          ...part,
          loudness: silent.includes(part.name)
            ? null
            : (part.loudness ?? 0) + loudness - (whole.loudness ?? 0),
        })),
        sections: piece.sections.map((section) => ({
          ...section,
          loudness: silent.includes(section.name) ? null : loudness,
        })),
      },
    })
    const silent = ['wind', 'B']
    expect(compareReports(quiet(-18, silent), quiet(-22, silent))).toEqual(['the whole -4.0 dB'])
    expect(compareReports(quiet(-18, []), quiet(-18, ['B']))).toEqual(['section B silent now'])
    expect(compareReports(quiet(-18, ['A']), quiet(-18, []), 'beside')).toEqual([
      'section A heard here alone',
    ])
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

  it('differ in what does not grow with the form where that is another one of the same sections', async () => {
    const { report } = await reporter.of(THREE)
    const { piece } = report
    if (!piece) throw new Error('there is no piece in the report')
    const [part, ...others] = piece.parts
    const [a, b] = piece.sections
    const its = (form: typeof piece.sections, more: Partial<typeof part>): Report => ({
      ...report,
      piece: { ...piece, sections: form, parts: [{ ...part, ...more }, ...others] },
    })
    const once = its([a, b], { notes: 8, bars: 2, different: 2, range: ['C3', 'G3'] })
    const twice = { notes: 16, bars: 4, different: 2, range: ['C3', 'G3'] } as const
    const form = 'its form A, B, A and B, before A and B'
    const isOther = `"${part.name}" plays something else`
    expect(compareReports(once, its([a, b, a, b], twice))).toEqual([form])
    for (const more of [{ range: ['C3', 'A3'] }, { different: 1 }] as const) {
      expect(compareReports(once, its([a, b, a, b], { ...twice, ...more }))).toEqual([
        isOther,
        form,
      ])
    }
    // Another section plays other notes, and none of the others has to play any.
    const more = its([a, b, { ...a, name: 'C' }], { ...twice, different: 3, range: ['C3', 'A4'] })
    expect(compareReports(once, more)).toEqual(['its form A, B and C, before A and B'])
  })

  it('differ in no loop that is held as before, whatever note the key of the piece brings it to', async () => {
    const { report } = await reporter.of(THREE)
    const { piece } = report
    if (!piece) throw new Error('there is no piece in the report')
    const [low, ...others] = piece.parts
    expect(low).toMatchObject({ notes: 0, bars: 3 })
    const played = (note: string, more: Partial<typeof low> = {}): Report => ({
      ...report,
      piece: { ...piece, parts: [{ ...low, range: [note, note], ...more }, ...others] },
    })
    const isOther = ['"low" plays something else']
    // A report from before 3 has the note of its file, and one of now that which is heard.
    expect(compareReports(played('F4'), played('D4', { different: 2 }))).toEqual([])
    expect(compareReports(played('F4'), played('F4', { bars: 2 }))).toEqual(isOther)
    for (const struck of [{ notes: 4 }, { pieces: 4 }]) {
      expect(compareReports(played('F4', struck), played('D4', struck))).toEqual(isOther)
    }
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

  it('are set beside the parts that play as before, where another was given another preset', async () => {
    const { report } = await reporter.of(THREE)
    const { piece } = report
    if (!piece) throw new Error('there is no piece in the report')
    const [low, high] = piece.parts
    const two = (preset: string, ...by: readonly [number, number]): Report => ({
      ...report,
      piece: {
        ...piece,
        parts: [
          { ...low, preset, loudness: (low.loudness ?? 0) + by[0] },
          { ...high, loudness: (high.loudness ?? 0) + by[1] },
        ],
      },
    })
    // It came out 6 dB louder, and the whole was brought back to where it was.
    expect(compareReports(two('Soft', 0, 0), two('Hard', 2, -4))).toEqual([
      'another preset for "low"',
      '"low" +6.0 dB against the rest',
      'the rest -4.0 dB against the whole',
    ])
  })

  it('differ in the sections that are played, and in one that became softer', async () => {
    expect(await since({ form: 'A B' })).toContain('its form A and B, before A, B and A')
    expect(await since({ form: 'B A B' })).toContain('its form B, A and B, before A, B and A')
    const [softer] = await since({ sections: { B: { moves: { 'mix.level': -8 } } } })
    expect(softer).toMatch(/^section .*\bB -\d\.\d dB against the whole$/)
  })

  it('are set beside each other by all the times that a section is played', async () => {
    /** What is said once the mix is at another level in each of the three bars. */
    const stepped = (...values: number[]): Promise<string[]> =>
      since({ mix: { moves: { level: { values, curve: 'steps' } } } })
    const ofSections = (said: readonly string[]): string[] =>
      said.filter((each) => each.startsWith('section'))
    // A has a quarter of its power the first time and seven quarters the last time, which is as much as before.
    const [soft, loud] = [0.25, 1.75].map((power) => 10 * Math.log10(power))
    expect(ofSections(await stepped(soft, 0, loud))).toEqual([])
    // With a quarter the first time and all of it the last, A has 5 eighths and the whole 3 quarters: -0.8 and +1.2 dB.
    expect(ofSections(await stepped(soft, 0, 0))).toEqual([
      expect.stringMatching(/^section A -0\.[789] dB and B \+1\.[123] dB against the whole$/),
    ])
  })

  it('differ in what they measure as a whole', async () => {
    const loudness = USUAL_MIX.loudness - 6
    expect(await since({ mix: { loudness } })).toEqual(['the whole -6.0 dB'])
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

  it('differ in each part that a remark is about, whichever stands first in it', async () => {
    const { report } = await reporter.of(THREE)
    const strange = (...parts: readonly string[]): Report => ({
      ...report,
      remarks: [{ code: 'wrong_notes', said: 'They lie outside.', parts }],
    })
    expect(compareReports(strange('keys', 'lead'), strange('lead'))).toEqual([
      'no longer worth a look: wrong_notes "keys"',
    ])
    expect(compareReports(strange('keys'), strange('keys', 'lead'))).toEqual([
      'worth a look now: wrong_notes "lead"',
    ])
    expect(compareReports(strange('keys', 'lead'), strange('lead', 'keys'))).toEqual([])
  })

  it('have nothing to tell of what the report of an older version could not say', async () => {
    const { report } = await reporter.of(THREE)
    const { unseen, close, ...older } = report
    expect([unseen, close]).toEqual([expect.any(Array), expect.any(Array)])
    // It had no parts on a remark, and nobody looked at how a piece ends.
    const before: Report = {
      ...older,
      remarks: [
        { code: 'wrong_notes', said: '"keys" plays Gb4 in bar 2.' },
        { code: 'dry', said: 'It is dry.' },
      ],
    }
    const slip = {
      code: 'wrong_notes',
      said: '"keys" plays Gb4 in bar 2.',
      parts: ['keys'],
    } as const
    const hands = ['struck_at_once', 'one_touch', 'no_figure', 'bare'] as const
    const atOnce = ['ringing_stroke', 'held_noise', 'off_the_beat'] as const
    const left = ['hollow', 'bare_tone', 'low_note_stops'] as const
    const since = ['sudden_end', 'too_peaky', ...hands, ...atOnce, ...left, 'clean'] as const
    const [end, ...others] = since.map((code) => ({ code, said: `It is ${code}.` }))
    const its = (...remarks: readonly Remark[]): Report => ({ ...report, remarks })
    expect(compareReports(before, its(slip, end, ...others))).toEqual([
      'no longer worth a look: dry',
    ])
    expect(compareReports(its(slip, end), before, 'beside')).toEqual([
      'worth a look here alone: dry',
    ])
    expect(compareReports(before, its())).toEqual(['no longer worth a look: wrong_notes and dry'])
    // The same of a file, of which nothing is known but what was measured. Between two of now it is told.
    const file = (...remarks: readonly Remark[]): Report => ({
      ...{ ...older, piece: undefined, remarks },
    })
    const ofNow = (...remarks: readonly Remark[]): Report => ({ ...file(...remarks), close: [] })
    expect(compareReports(file(), ofNow(end))).toEqual([])
    expect(compareReports(ofNow(), ofNow(end))).toEqual(['worth a look now: sudden_end'])
  })

  it('tell that a piece is bare now where the rule before this one, which found more of them so, did not say it', async () => {
    const { report } = await reporter.of(THREE)
    const [was, is] = [REPORT_FORMAT - 1, REPORT_FORMAT].map(
      (format) => (code?: 'bare') => inFormat(report, format, code),
    )
    expect(compareReports(was(), is('bare'))).toEqual(isNew('bare'))
    expect(compareReports(was('bare'), is())).toEqual(['no longer worth a look: bare "low"'])
  })

  it('call no problem new that the report of an older version was told in fewer cases', async () => {
    const { report } = await reporter.of(THREE)
    const { close, ...older } = report
    expect(close).toEqual([])
    const withIt = (its: Report, code: ProblemCode): Report => ({
      ...{ ...its, problems: [{ code, said: `It is ${code}.`, parts: ['low'] }] },
    })
    for (const code of ['hidden_part', 'silent', 'silent_part'] as const) {
      const its = `${code} "low"`
      expect(compareReports(older, withIt(report, code)), code).toEqual([])
      expect(compareReports(withIt(report, code), older, 'beside'), code).toEqual([])
      // Whatever the older one had is known of the newer one too: it is still so, or it is answered.
      expect(compareReports(withIt(older, code), withIt(report, code)), code).toEqual([])
      expect(compareReports(withIt(older, code), report), code).toEqual([`answered: ${its}`])
      expect(compareReports(report, withIt(report, code)), code).toEqual([`new: ${its}`])
    }
    expect(compareReports(older, withIt(report, 'far_part'))).toEqual(['new: far_part "low"'])
  })

  it('call it nothing new that a rehearsal was over too soon, which an older version did not say', async () => {
    const { report } = await reporter.of(THREE)
    const rehearsed = (format: number, ...remarks: readonly Remark[]): Report => ({
      ...{ ...report, piece: undefined, format, remarks },
    })
    const late: Remark = { code: 'as_made', said: 'music.high: It never came.' }
    expect(compareReports(rehearsed(2), rehearsed(3, late))).toEqual([])
    expect(compareReports(rehearsed(3), rehearsed(3, late))).toEqual(['worth a look now: as_made'])
    // Whatever the older one said is answered by now, or it is still so.
    expect(compareReports(rehearsed(2, late), rehearsed(3))).toEqual([
      'no longer worth a look: as_made',
    ])
  })

  // The numbers are written out: read from the table that the comparing goes by they would hold for any.
  it.each<[format: number, codes: readonly (ProblemCode | RemarkCode)[]]>([
    [1, ['silent', 'too_peaky', 'sudden_end', 'dry', 'clean']],
    [2, ['crowded_low_end', 'rubbing_notes', 'low_thirds']],
    [2, ['struck_at_once', 'no_figure', 'bare']],
    [2, ['ringing_stroke', 'held_noise', 'off_the_beat']],
    [3, ['as_made']],
    [4, ['clash', 'clash_in_part', 'chord_rings_on', 'overtone_clash', 'out_of_tune']],
    [4, ['tone_outside', 'unwritten_notes', 'gone_in_mono', 'close_tones']],
    [5, ['drum_off_key']],
    [6, ['one_touch', 'hollow', 'bare_tone', 'low_note_stops']],
    [7, ['silent_part', 'hidden_part']],
    [8, ['held_down']],
    [9, ['wet']],
    [10, ['gap_in_music', 'one_sided']],
  ])(
    'call new beside a report of format %d, and of none before, that it is %j',
    async (from, codes) => {
      const { report } = await reporter.of(THREE)
      for (const code of codes) {
        const its = inFormat(report, REPORT_FORMAT, code)
        expect(compareReports(inFormat(report, from - 1), its), code).toEqual([])
        expect(compareReports(inFormat(report, from), its), code).toEqual(isNew(code))
      }
    },
  )

  it('call new what only the later of two of one format says, however old both are', async () => {
    const { report } = await reporter.of(THREE)
    for (const format of [0, 1, REPORT_FORMAT]) {
      for (const code of CODES) {
        const told = compareReports(inFormat(report, format), inFormat(report, format, code))
        expect(told, `${code} in format ${format}`).toEqual(isNew(code))
      }
    }
  })

  it('go by a format for each code but for those that every report could say as it is said now', () => {
    const always = [
      ...['far_part', 'empty_section', 'loudness_missed', 'clipped', 'cut_ending'],
      ...['wrong_notes', 'limited', 'lopsided', 'dark', 'narrow'],
      ...['one_loudness', 'all_play', 'same_again', 'one_bar'],
      ...['silence_before', 'silence_inside', 'over_full_scale'],
      // There was no pedal in a piece before a report could say what one does.
      'muddy_pedal',
      // What a game did: there was no report on a rehearsal without them.
      ...['missing', 'never_heard', 'covered_line', 'cut_music'],
    ]
    const others = Object.keys({ ...PROBLEMS, ...REMARKS }).filter((code) => !always.includes(code))
    expect(Object.keys(SAID_FROM).sort()).toEqual(others.sort())
    for (const format of Object.values(SAID_FROM)) {
      expect(format).toBeLessThanOrEqual(REPORT_FORMAT)
    }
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
  })

  it('are not told apart by what lies outside of recordings that only one is read beside', async () => {
    const { report } = await reporter.of(THREE)
    const codes = (...all: readonly Remark['code'][]): readonly Remark[] =>
      all.map((code) => ({ code, said: `It is ${code}.` }))
    const beside = (its: Partial<ProfileReport>, ...remarks: readonly Remark['code'][]): Report => {
      const outside = [{ figure: 'air', by: 3 }]
      const even = { problems: [], remarks: codes('dark', 'clean') }
      const profile = { ...{ title: 'evenings', of: 3, balance: [], near: [] }, outside }
      return {
        ...{ ...report, remarks: codes(...remarks) },
        profile: { ...profile, besideEvenMix: even, ...its },
      }
    }
    const its = beside({}, 'lopsided', 'too_peaky', 'dry')
    const plain = { ...report, remarks: codes('narrow', 'clean', 'dry') }
    // Another set, a recording of the set itself, which is read beside the others, and an even mix.
    for (const other of [
      beside({ title: 'mornings' }, 'narrow'),
      beside({ of: 2, oneOf: 3 }, 'narrow'),
      beside({ of: 4 }, 'narrow'),
    ]) {
      expect(compareReports(its, other)).toEqual([])
      expect(compareReports(other, its, 'beside')).toEqual([])
    }
    // Two of the recordings are read beside each other as well, and beside nothing that is the same.
    const [one, two] = [beside({ of: 2, oneOf: 3 }), beside({ of: 2, oneOf: 3, outside: [] })]
    expect(compareReports(one, two)).toEqual([])
    // What an even mix has for both is compared: drive is no matter of what they are read beside.
    expect(compareReports(its, plain)).toEqual(['worth a look now: dry'])
    expect(compareReports(plain, its)).toEqual(['no longer worth a look: dry'])
  })
})

describe('a figure that moved', () => {
  type Piece = NonNullable<Report['piece']>
  /** A report in which one figure is the one that is given. */
  type With = (its: number, report: Report) => Report
  const inWhole =
    (more: (its: number) => Partial<Report['whole']>): With =>
    (its, report) => ({ ...report, whole: { ...report.whole, ...more(its) } })
  const inPiece =
    (more: (its: number, piece: Piece) => Partial<Piece>): With =>
    (its, report) => ({
      ...report,
      piece: report.piece && { ...report.piece, ...more(its, report.piece) },
    })
  /** With the decimals that a report has, and nothing of what adding leaves behind them. */
  const exact = (value: number): number => Number(value.toFixed(3))

  // The lines of the table in docs/report.md, each with what is said of one that moved by just that.
  it.each<{
    readonly what: string
    readonly enough: number
    readonly its: With
    readonly said: (from: number, to: number) => readonly string[]
    /** The least that two of them can lie apart. */
    readonly step?: number
  }>([
    {
      what: 'the loudness of the whole',
      enough: 0.2,
      its: inWhole((under) => ({ loudness: -under, peak: exact(9 - under) })),
      said: () => ['the whole -0.2 dB'],
    },
    {
      what: 'a part against the rest, and the rest against the whole',
      enough: 0.5,
      its: inPiece((under, { parts: [low, ...rest] }) => ({
        parts: [
          { ...low, loudness: exact(-2 * under) },
          ...rest.map((part) => ({ ...part, loudness: -under })),
        ],
      })),
      said: () => ['"low" -0.5 dB against the rest', 'the rest -0.5 dB against the whole'],
    },
    {
      what: 'a section against the whole',
      enough: 0.5,
      its: inPiece((under, { sections }) => ({
        sections: sections.map((its) => (its.name === 'B' ? { ...its, loudness: -under } : its)),
      })),
      said: () => ['section B -0.5 dB against the whole'],
    },
    {
      what: 'the highest peak over the loudness',
      enough: 0.5,
      its: inWhole((under) => ({ peak: -under })),
      said: () => ['its peaks -0.5 dB over its loudness'],
    },
    {
      what: 'how far the last limiter holds the peaks down',
      enough: 0.5,
      its: inPiece((limited) => ({ limited })),
      said: (from, to) => [`its peaks held down ${to.toFixed(1)} dB, before ${from.toFixed(1)}`],
    },
    {
      what: 'a band of the balance',
      enough: 1.5,
      its: inWhole((under) => ({ balance: [0, -under, 0, 0, 0, 0, 0] })),
      said: () => ['in its balance bass -1.5 dB'],
    },
    {
      what: 'the range',
      enough: 1,
      its: inWhole((range) => ({ range })),
      said: () => ['its range +1.0 LU'],
    },
    {
      what: 'the sides',
      enough: 1,
      its: inWhole((under) => ({ width: -under })),
      said: () => ['its sides -1.0 dB'],
    },
    {
      what: 'the length',
      enough: 0.05,
      its: inWhole((seconds) => ({ seconds })),
      said: () => ['0.1 s longer'],
      step: 0.001,
    },
  ])('is told from just so far on, wherever it was: $what', async (line) => {
    const { enough, its, said, step = 0.1 } = line
    const { report } = await reporter.of(THREE)
    for (let tenths = 20; tenths <= 300; tenths += 1) {
      const [from, to] = [tenths / 10, exact(tenths / 10 + enough)]
      expect(compareReports(its(from, report), its(to, report))).toEqual(said(from, to))
      expect(compareReports(its(from, report), its(exact(to - step), report))).toEqual([])
    }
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

describe('a part of two that are no versions of one', () => {
  it('lies lower in the one in which another shares the place of its role, which is there or here', async () => {
    const bass: Placed = { bass: ['bass', -20] }
    const alone: Placed = { ...bass, tune: ['lead', -16] }
    const both: Placed = { ...bass, tune: ['lead', -19], answer: ['lead', -19] }
    expect(await ofParts(alone, both, 'beside')).toEqual([
      '"answer" here alone',
      '"tune" -3.0 dB against the rest, since "answer" here shares the place of its role',
    ])
    expect(await ofParts(both, alone, 'beside')).toEqual([
      '"answer" there alone',
      '"tune" +3.0 dB against the rest, since "answer" there shares the place of its role',
    ])
  })
})

describe('a piece beside what is none', () => {
  const said = (code: ProblemCode | RemarkCode, ...parts: readonly string[]) => ({
    ...{ code, said: 'It is so.', ...(parts.length > 0 && { parts }) },
  })
  const withIt = (report: Report, ...codes: readonly (ProblemCode | RemarkCode)[]): Report => ({
    ...report,
    problems: codes.flatMap((code) => (isProblem(code) ? [{ ...said(code), code }] : [])),
    remarks: codes.flatMap((code) => (isProblem(code) ? [] : [{ ...said(code), code }])),
  })
  /** A piece of which nothing is said, and the same sound where it is a file, and where it is a rehearsal. */
  const three = async (): Promise<readonly Report[]> => {
    const piece = withIt((await reporter.of(THREE)).report)
    const file = { ...piece, piece: undefined }
    return [piece, file, { ...file, game: NOTHING_ASKED }]
  }

  it('has nothing alone that no report on the other can say', async () => {
    const [piece, file, game] = await three()
    // Each part, each note and what the last limiter holds are known of a piece alone.
    const its = withIt(
      piece,
      ...(['hidden_part', 'crowded_low_end', 'loudness_missed', 'clash'] as const),
      ...(['limited', 'dry', 'clean', 'too_peaky', 'struck_at_once', 'one_bar'] as const),
    )
    for (const other of [file, game]) {
      expect(compareReports(other, its, 'beside')).toEqual([])
      expect(compareReports(its, other, 'beside')).toEqual([])
    }
    // And what a game did is known of a rehearsal alone.
    const played = withIt(game, 'covered_line', 'held_down', 'as_made')
    for (const other of [piece, file]) {
      expect(compareReports(other, played, 'beside')).toEqual([])
      expect(compareReports(played, other, 'beside')).toEqual([])
    }
  })

  it('has alone what the report on the other would have said as well', async () => {
    const [piece, file, game] = await three()
    const its = withIt(piece, 'silent', 'silence_before', 'sudden_end')
    expect(compareReports(file, its, 'beside')).toEqual([
      'a problem here alone: silent',
      'worth a look here alone: silence_before and sudden_end',
    ])
    expect(compareReports(its, file, 'beside')).toEqual([
      'a problem there alone: silent',
      'worth a look there alone: silence_before and sudden_end',
    ])
    // A rehearsal is over where its time is, and nobody asks how it ends.
    expect(compareReports(game, its, 'beside')).toEqual([
      'a problem here alone: silent',
      'worth a look here alone: silence_before',
    ])
    // Nobody looks for a silence inside a piece either, and it can have one.
    const gap = withIt(file, 'clipped', 'silence_inside')
    expect(compareReports(piece, gap, 'beside')).toEqual(['a problem here alone: clipped'])
    expect(compareReports(gap, game, 'beside')).toEqual([
      'a problem there alone: clipped',
      'worth a look there alone: silence_inside',
    ])
  })

  it('has no lack of highs or sides alone, which a file is told of beside recordings only', async () => {
    const [piece, file] = await three()
    const its = withIt(piece, 'narrow', 'dark', 'lopsided')
    expect(compareReports(file, its, 'beside')).toEqual([])
    expect(compareReports(its, file, 'beside')).toEqual([])
    // Between two pieces that is told, and beside the same recordings by the figure.
    expect(compareReports(piece, its, 'beside')).toEqual([
      'worth a look here alone: narrow, dark and lopsided',
    ])
    const beside = (report: Report, ...figures: readonly string[]): Report => ({
      ...report,
      profile: {
        ...{ title: 'evenings', of: 3, balance: [], near: [] },
        outside: figures.map((figure) => ({ figure, by: -8 })),
      },
    })
    expect(compareReports(beside(file), beside(its, 'sides', 'highs'), 'beside')).toEqual([
      'outside here alone: sides and highs',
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
    // Where nothing is in its middle, nothing of it is left on one speaker.
    const gone = 'gone_in_mono'
    expect(compareReports(against, apart)).toEqual(['its middle new', `answered: ${gone}`])
    expect(compareReports(apart, against)).toEqual(['its middle gone', `new: ${gone}`])
    expect(compareReports(alike, against)).toEqual([
      ...['its middle gone', 'its sides new'],
      `new: ${gone}`,
    ])
    // One that is silent has neither, and that is told as what is wrong with it.
    expect(compareReports(apart, await report(0))).toEqual(['new: silent'])
  })
})
