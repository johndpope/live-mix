import { describe, expect, it } from 'vitest'

import { createReport } from '../report'

describe('a report', () => {
  it('tells what happened when all that was begun is done, in the order it happened', () => {
    const told: string[] = []
    const report = createReport(({ name }) => void told.push(name))
    report.quietly(() => {
      report.quietly(() => report.event('music', 'first', 0))
      report.quietly(() => report.played('second', 0.1))
      expect(told).toEqual([])
      report.dropped('third', 'gap', 0.2)
    })
    expect(told).toEqual(['first', 'second', 'third'])
  })

  it('that was read stays as it was, whatever is counted after it', () => {
    const report = createReport()
    report.dropped('door', 'gap', 0)
    const { drops } = report
    report.dropped('door', 'gap', 1)
    expect(drops).toEqual({ door: { gap: 1 } })
    expect(report.drops).toEqual({ door: { gap: 2 } })
  })
})
