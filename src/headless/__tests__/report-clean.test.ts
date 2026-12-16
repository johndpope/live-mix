// Ten pieces with nothing wrong in how they are mixed, each of another kind.
// The report finds no problem in any of them.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { setAssetReader } from '../../dsp/assets'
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
    expect(Math.abs((report.whole.loudness ?? 0) - -16)).toBeLessThan(0.7)
    expect(report.piece?.parts.map(({ name: part }) => part)).toEqual(
      rendered.parts.map(({ part }) => part.name),
    )
    const text = reportText(report)
    expect(text.length).toBeLessThan(2500)
    expect(text).not.toMatch(/null|NaN|undefined|Infinity/)
  })
})
