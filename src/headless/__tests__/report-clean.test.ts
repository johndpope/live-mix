// Ten pieces with nothing wrong in how they are mixed, each of another kind.
// The report finds no problem in any of them, and none that a ready chain on
// the mix would make. Nothing in their sound is heard at once, though there are
// hats in them, rain, a sea and the crackle of a radio. Two of them are a groove
// that hardly anybody joins, by the notes alone. What rings on between their
// chords fills them, so once their sound is measured nothing is said of that.
// Five of the eight that stand in a room stand in more of it than leaves the next
// note alone. That can be meant, and it is a remark and no problem.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { MIX_PRESETS } from '../piece'
import { type RemarkCode, reportText } from '../report'
import { bareIn } from '../report/bare'
import { CLEAN_PIECES } from './report-pieces'
import { problemsIn, Reporter } from './report-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 60_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

/** What a person says of a piece that they hear for the first time. */
const AT_ONCE: readonly RemarkCode[] = [
  'ringing_stroke',
  'held_noise',
  'off_the_beat',
  'no_figure',
  'bare',
  'hollow',
  'bare_tone',
]
/**
 * A piano by itself in a long hall, a guitar and a felt piano each in a room that
 * rings for some three seconds, bells in one that rings for five, and a waltz
 * that lies a little over the line.
 */
const RING_ON: readonly string[] = ['alone', 'bedroom', 'harbour', 'glasshouse', 'waltz']
/** The two that have a keyboard, a bass and drums, and little else. */
const FEW_JOIN: readonly string[] = ['station', 'bedroom']

describe('a piece with nothing wrong', () => {
  it.each(Object.keys(CLEAN_PIECES))('%s', async (name) => {
    const { report, rendered } = await new Reporter().of(CLEAN_PIECES[name])
    expect(problemsIn(report)).toEqual([])
    const said = report.remarks.map(({ code }) => code).filter((code) => AT_ONCE.includes(code))
    expect(said).toEqual([])
    expect(report.remarks.some(({ code }) => code === 'wet')).toBe(RING_ON.includes(name))
    const { timeline } = rendered.prepared
    expect(bareIn(rendered.parts, timeline).length > 0).toBe(FEW_JOIN.includes(name))
    expect(Math.abs((report.whole.loudness ?? 0) - -14)).toBeLessThan(0.7)
    expect(report.piece?.parts.map(({ name: part }) => part)).toEqual(
      rendered.parts.map(({ part }) => part.name),
    )
    const text = reportText(report)
    expect(text.length).toBeLessThan(2500)
    expect(text).not.toMatch(/null|NaN|undefined|Infinity/)
  })
})

describe('one of them under a ready chain', () => {
  // All fifty pairs were tried. In this piece a part comes nearest to being hidden.
  const reporter = new Reporter()
  const under = async (mix: JsonObject): Promise<string[]> =>
    problemsIn((await reporter.of({ ...CLEAN_PIECES.station, mix })).report)

  it.each(MIX_PRESETS.map(({ name }) => name))('has nothing wrong: %s', async (preset) => {
    expect(await under({ preset })).toEqual([])
  })

  it('has nothing wrong where its clip is driven harder, and the mix comes out louder than its parts', async () => {
    const moves = { 'saturator.driveDb': 15 }
    expect(await under({ preset: 'Breaks with strings', moves })).toEqual([])
  })
})
