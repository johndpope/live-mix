// Ten pieces with nothing wrong in how they are mixed, each of another kind.
// The report finds no problem in any of them, and none that a ready chain on
// the mix would make.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { MIX_PRESETS } from '../piece'
import { reportText } from '../report'
import { CLEAN_PIECES } from './report-pieces'
import { problemsIn, Reporter } from './report-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 60_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

describe('a piece with nothing wrong', () => {
  it.each(Object.keys(CLEAN_PIECES))('%s', async (name) => {
    const { report, rendered } = await new Reporter().of(CLEAN_PIECES[name])
    expect(problemsIn(report)).toEqual([])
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
