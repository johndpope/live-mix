// Rooms that ring too long, and the change that comes with it. Every change that
// is named is put to its piece, which is made anew: then nothing is said of its
// rooms any more, there still are some, and nothing else is said that was not
// said before.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { inline, type Workers } from '../jobs'
import { STOCK_DEVICES } from '../piece/sounds'
import { type Remark, type Report, reportPiece } from '../report'
import { WET } from '../report/wet'
import { STRICT } from './piece-support'
import { CLEAN_PIECES } from './report-pieces'
import { type Made, problemsIn, Reporter } from './report-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 120_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const reporter = new Reporter()

const wetIn = ({ remarks }: Report): Remark | undefined => {
  const found = remarks.filter(({ code }) => code === 'wet')
  expect(found.length).toBeLessThan(2)
  return found[0]
}
/** What is said besides, and what is wrong. */
const codesIn = (report: Report): string[] => [
  ...problemsIn(report),
  ...report.remarks.map(({ code }) => code),
]
/** The change that is written in a sentence. */
const changeIn = (said = ''): JsonObject =>
  JSON.parse(/\{.*\}/.exec(said)?.[0] ?? '{}') as JsonObject
const spacesIn = (said?: string): Record<string, Record<string, JsonValue>> =>
  changeIn(said).spaces as Record<string, Record<string, JsonValue>>

/** What is said of the rooms of a piece. Then the change is made, and has to be all that it takes. */
async function mended(asked: JsonObject): Promise<{ made: Made; said: string; after: Report }> {
  const made = await reporter.of(asked)
  const said = wetIn(made.report)?.said ?? ''
  expect(said).not.toBe('')
  const { report: after } = await reporter.changed(made.document, changeIn(said))
  expect(wetIn(after)).toBeUndefined()
  const before = codesIn(made.report)
  expect(codesIn(after).filter((code) => !before.includes(code))).toEqual([])
  // It stands in a smaller room, and not in none.
  expect(after.piece?.rooms?.late).toBeLessThan(WET)
  expect(after.piece?.rooms?.all).toBeGreaterThan(-30)
  return { made, said, after }
}

/** Eight bars of a piano that go round, struck again and again and then with rests. */
const piano = (spaces: JsonObject, send: JsonObject): JsonObject => ({
  ...{ tempo: 84, key: 'A minor', feel: STRICT, loop: true, spaces },
  parts: { piano: { sound: 'felt-piano', effects: ['chorus'], send } },
  sections: {
    A: { bars: 4, play: { piano: 'A3 C4 E4 r | F3 A3 C4 r | C4 E4 G4 r | G3 B3 D4 r' } },
    B: { bars: 4, play: { piano: 'A3:2 r:2 | F3:2 r:2 | C4:2 r:2 | G3:2 r:2' } },
  },
  form: 'A B',
})

describe('rooms that ring too long', () => {
  it('are told with how loud they still are, what gives most of it, and a shorter room', async () => {
    const { made, said } = await mended(piano({ plate: 'plate-reverb' }, { plate: -18 }))
    const late = made.report.piece?.rooms?.late ?? 0
    expect(late).toBeGreaterThan(WET)
    expect(said).toContain(`they are still ${-late} dB under what is played by then`)
    expect(said).toContain('Most of it is "piano" in "plate": {')
    expect(said).toMatch(/ makes that room as much shorter as it takes$/)
    // It comes with 0.7 of 1, which rings for three seconds. Half as long is 0.47.
    const { params } = spacesIn(said).plate as { params: Record<string, number> }
    expect(params.decay).toBeGreaterThanOrEqual(0.46)
    expect(params.decay).toBeLessThan(0.7)
  })

  it('are made shorter by each control that says how long they ring in seconds', async () => {
    const { said } = await mended(CLEAN_PIECES.harbour)
    const { params } = spacesIn(said).hall as { params: Record<string, number> }
    expect(Object.keys(params)).toEqual(['lowDecay', 'midDecay'])
    const { presets } = STOCK_DEVICES.describe('hall-reverb') ?? {}
    const was = presets?.['Dark hall'] as Record<string, number>
    expect(params.lowDecay).toBeLessThan(was.lowDecay)
    expect(params.midDecay).toBeLessThan(was.midDecay)
    expect(params.midDecay).toBeLessThan(params.lowDecay)
  })

  it('are told where they are heard, the section with most of it first', async () => {
    const { report } = await reporter.of(CLEAN_PIECES.harbour)
    const its = wetIn(report)
    const sections = report.piece?.sections ?? []
    const [most] = [...sections].sort((a, b) => (b.rooms?.late ?? 0) - (a.rooms?.late ?? 0))
    expect(its?.at?.[0].section).toBe(most.name)
    expect(its?.said).toContain(`. It is most in "${most.name}". `)
    expect(its?.parts).toBeUndefined()
  })

  it('are told no more once they are under the line, and never where there is none', async () => {
    const softly = await reporter.of(piano({ hall: 'hall-reverb' }, { hall: -26 }))
    expect(softly.report.piece?.rooms?.late).toBeLessThan(WET)
    expect(wetIn(softly.report)).toBeUndefined()
    const dry = await reporter.of(piano({}, {}))
    expect(dry.report.piece?.rooms).toBeUndefined()
    expect(wetIn(dry.report)).toBeUndefined()
  })

  it.each<[string, JsonObject]>([
    ['no control says how long they ring in seconds', { nave: 'ether-reverb' }],
    [
      'how long they ring is moved',
      { nave: { device: 'plate-reverb', moves: { decay: [0.6, 0.7] } } },
    ],
  ])('are turned down where %s', async (_, spaces) => {
    const { said } = await mended(piano(spaces, { nave: -8 }))
    expect(said).toMatch(/ turns that room down by as much as it takes$/)
    expect(Object.keys(spacesIn(said).nave)).toEqual(['level'])
  })

  it('are only turned down where they ring as short as they may', async () => {
    const nave = { device: 'hall-reverb', params: { lowDecay: 1, midDecay: 1 } }
    const { said } = await mended(piano({ nave }, { nave: 6 }))
    expect(said).toMatch(/ turns that room down by as much as it takes$/)
    expect(Object.keys(spacesIn(said).nave)).toEqual(['level'])
  })

  it('are made half as long where that is not enough, and turned down by what is still missing and no more', async () => {
    // From a hall that rings for six seconds one that rings for three is still too long.
    const nave = { device: 'hall-reverb', params: { lowDecay: 6, midDecay: 6 } }
    const { made, said } = await mended(piano({ nave }, { nave: -8 }))
    expect(said).toMatch(/ makes that room shorter and turns it down, by as much as it takes$/)
    const change = changeIn(said) as { spaces: { nave: { params: JsonObject; level: number } } }
    expect(change.spaces.nave.params).toEqual({ lowDecay: 3, midDecay: 3 })
    const { level } = change.spaces.nave
    expect(level).toBeLessThan(0)
    // By itself neither of the two is enough, and a decibel and a half less is not either.
    const alone: JsonObject[] = [{ level }, { params: change.spaces.nave.params }]
    for (const less of alone) {
      const { report } = await reporter.changed(made.document, { spaces: { nave: less } })
      expect(wetIn(report)).toBeDefined()
    }
    const nearly = { ...change.spaces.nave, level: level + 1.5 }
    const { report } = await reporter.changed(made.document, { spaces: { nave: nearly } })
    expect(wetIn(report)).toBeDefined()
  })

  it('are turned down by the little that a room still lacks which was tried shorter twice', async () => {
    const plate = { device: 'plate-reverb', params: { decay: 0.5 } }
    const { said } = await mended(piano({ plate }, { plate: -10 }))
    const change = changeIn(said) as { spaces: { plate: { params: JsonObject; level: number } } }
    const { params, level } = change.spaces.plate
    // This plate rings for 1.8 s, and for half as long with a decay of 0.22.
    expect(params.decay).toBeGreaterThan(0.25)
    expect(params.decay).toBeLessThan(0.5)
    expect(level).toBeLessThan(0)
    expect(level).toBeGreaterThan(-2)
  })

  it('are all turned down alike where one alone is not enough, and that one is made shorter too', async () => {
    const send = { hall: -8, deep: -8 }
    const { said } = await mended(piano({ hall: 'hall-reverb', deep: 'ether-reverb' }, send))
    expect(said).toMatch(
      /that room alone is not enough: \{.*\} makes it shorter and turns all of them down alike$/,
    )
    const { hall, deep } = spacesIn(said)
    expect(Object.keys(hall)).toEqual(['params', 'level'])
    expect(deep).toEqual({ level: hall.level })
    // Two that say nothing of how long they ring are only turned down.
    const both = await mended(
      piano({ nave: 'ether-reverb', deep: 'ether-reverb' }, { nave: -8, deep: -8 }),
    )
    expect(both.said).toMatch(/is not enough: \{.*\} turns all of them down alike$/)
    const alike = spacesIn(both.said)
    expect(alike.nave).toEqual(alike.deep)
    expect(Object.keys(alike.nave)).toEqual(['level'])
  })

  it('name an echo that carries more than they do, and do not count it', async () => {
    const send = { hall: -14, echo: -6 }
    const made = await reporter.of(piano({ hall: 'hall-reverb', echo: 'tape-echo' }, send))
    expect(wetIn(made.report)?.said).toMatch(
      /\. The echo "echo" carries more so late, [\d.]+ dB under what is played, and is not counted, since it is no room$/,
    )
    const without = await reporter.of(piano({ hall: 'hall-reverb' }, { hall: -14 }))
    expect(made.report.piece?.rooms).toEqual(without.report.piece?.rooms)
    expect(wetIn(without.report)?.said).not.toContain('echo')
  })

  it('are knocked on anew only where they ring too long, and no more than twice', async () => {
    const triedIn = async (asked: JsonObject): Promise<number> => {
      const { rendered, document } = await reporter.of(asked)
      let tried = 0
      const run: Workers['run'] = (name, input, asks) => {
        if (name === 'stretch') tried += 1
        return inline.run(name, input, asks)
      }
      await reportPiece(rendered, document, { workers: { width: 1, run } })
      return tried
    }
    expect(await triedIn(piano({ hall: 'hall-reverb' }, { hall: -26 }))).toBe(0)
    expect(await triedIn(piano({ plate: 'plate-reverb' }, { plate: -18 }))).toBeGreaterThan(0)
    expect(await triedIn(piano({ plate: 'plate-reverb' }, { plate: -18 }))).toBeLessThan(3)
  })
})
