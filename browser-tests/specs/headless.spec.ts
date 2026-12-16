// The headless context against the browser it stands in for: every kind of
// node the engine makes, and a score through the whole engine, rendered by
// both and taken apart. A tool renders where there is no browser to hold it
// against, so what it writes is only what a page would play if this holds.

import { expect, test } from '@playwright/test'

import type { HeadlessMeasure } from '../harness/headless'
import { collectPageErrors } from './page-errors'

test.describe('a render without a browser', () => {
  let graphs: Record<string, HeadlessMeasure>
  let score: HeadlessMeasure

  test.beforeAll(async ({ browser }) => {
    const page = await browser.newPage()
    const errors = collectPageErrors(page)
    await page.goto('/browser-tests/harness/index.html')
    await page.waitForSelector('body[data-harness="ready"]')
    ;({ graphs, score } = await page.evaluate(() => window.liveMixHarness.measureHeadless()))
    expect(errors, 'no page errors while measuring').toEqual([])
    await page.close()
  })

  test('gives what the browser gives for every kind of node', () => {
    test.info().annotations.push({ type: 'under', description: JSON.stringify(graphs) })
    for (const [what, { least, under, level }] of Object.entries(graphs)) {
      expect.soft(under, `${what}: dB the difference is under the sound`).toBeGreaterThan(least)
      expect.soft(level, `${what}: how loud it is`).toBeGreaterThan(-45)
    }
  })

  test('gives what the browser gives for a score with clips, sends, lanes and devices', () => {
    test.info().annotations.push({ type: 'under', description: JSON.stringify(score) })
    expect(score.under).toBeGreaterThan(score.least)
    expect(score.level).toBeGreaterThan(-30)
  })
})
