// Whether what a report says of a piece goes when its cause does. The rows are
// in `report-claims.ts`, and those that are shown in a sound that is no piece
// are held in `report-claims-sound.test.ts`.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { setAssetReader } from '../../dsp/assets'
import { type ProblemCode, type RemarkCode } from '../report'
import { claimCases, type Claims, CLAIMS, reporter, SIX_AT_ONCE } from './report-claims'
import { problemsIn } from './report-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 30_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

describe('the table of claims', () => {
  it('has a row for every code and every figure, and is none without one of them', () => {
    const noCode: Omit<typeof CLAIMS, 'hidden_part'> = CLAIMS
    const noFigure: Omit<typeof CLAIMS, 'part.heard'> = CLAIMS
    const noBeat: Omit<typeof CLAIMS, 'note.beat'> = CLAIMS
    const noStretch: Omit<typeof CLAIMS, 'stretches.loudness'> = CLAIMS
    const noProblem: Omit<typeof CLAIMS, 'problem.measured'> = CLAIMS
    const noReport: Omit<typeof CLAIMS, 'report.credits'> = CLAIMS
    // @ts-expect-error the row of a code is missing
    const tables: Claims[] = [noCode]
    // @ts-expect-error the row of a figure of a part is missing
    tables.push(noFigure)
    // @ts-expect-error that of a note
    tables.push(noBeat)
    // @ts-expect-error that of a stretch
    tables.push(noStretch)
    // @ts-expect-error that of a problem
    tables.push(noProblem)
    // @ts-expect-error that of the report itself
    tables.push(noReport)
    // @ts-expect-error a code that is new has no row yet
    const longer: Readonly<Record<ProblemCode | RemarkCode | 'new_code', unknown>> = CLAIMS
    expect(tables).toEqual(Array.from({ length: 6 }, () => longer))
  })
})

claimCases('piece')

describe('problems beside each other', () => {
  const all = SIX_AT_ONCE.causes.map(({ found }) => found)

  it('are all told, the worst first', async () => {
    expect(problemsIn((await reporter.of(SIX_AT_ONCE.of)).report)).toEqual(all)
  })

  it.each(SIX_AT_ONCE.causes)('$found goes with its cause, and no other', async (cause) => {
    const { report } = await reporter.changed(SIX_AT_ONCE.of, cause.change)
    expect(problemsIn(report)).toEqual(all.filter((each) => each !== cause.found))
  })
})
