// The number of chance under nearly every shader, worked out here in 32 bits as a graphics card
// does it. Its three numbers stand in three files, and a shader's text says nothing of how well
// they scatter.

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const textOf = (path: string): string => readFileSync(join(SRC, path), 'utf8').replace(/\s+/g, ' ')

const NUMBER = '(\\d+\\.\\d+)'

/** The three numbers as a text holds them, where it holds the function. */
function numbersOf(path: string, form: string): number[] {
  const found = new RegExp(form).exec(textOf(path))
  if (!found) throw new Error(`${path} does not hold the function in the form it had`)
  return found.slice(1).map(Number)
}

const COMMON = numbersOf(
  'visuals/common.glsl',
  `float hash21\\(vec2 p\\) { p = fract\\(p \\* vec2\\(${NUMBER}, ${NUMBER}\\)\\); p \\+= dot\\(p, p \\+ ${NUMBER}\\); return fract\\(p\\.x \\* p\\.y\\); }`,
)

const SIDE = 300

/** `hash21` over whole places, from `left` and `top` on. */
function field(left: number, top: number): number[][] {
  const near = Math.fround
  const part = (value: number): number => near(value - Math.floor(value))
  const [across, up, more] = COMMON.map(near)
  return Array.from({ length: SIDE }, (_, row) =>
    Array.from({ length: SIDE }, (__, column) => {
      const x = part(near((left + column) * across))
      const y = part(near((top + row) * up))
      const both = near(near(x * near(x + more)) + near(y * near(y + more)))
      return part(near(near(x + both) * near(y + both)))
    }),
  )
}

/** How far two rows of numbers go together, -1 to 1. */
function together(pairs: readonly (readonly [number, number])[]): number {
  let one = 0
  let other = 0
  let product = 0
  for (const [a, b] of pairs) {
    one += (a - 0.5) ** 2
    other += (b - 0.5) ** 2
    product += (a - 0.5) * (b - 0.5)
  }
  return product / Math.sqrt(one * other)
}

describe('the number of chance', () => {
  it('is the same one in the three places that hold it', () => {
    const [across, up, more] = COMMON
    expect(
      numbersOf(
        'visuals/shaders/oil-slide.glsl',
        `x = fract\\(x \\* ${NUMBER}\\); y = fract\\(y \\* ${NUMBER}\\); vec4 d = x \\* \\(x \\+ ${NUMBER}\\) \\+ y \\* \\(y \\+ ${NUMBER}\\);`,
      ),
    ).toEqual([across, up, more, more])
    expect(
      numbersOf(
        'react/components/studio-face.ts',
        `p = fract\\(p \\* vec2\\(${NUMBER}, ${NUMBER}\\)\\); p \\+= dot\\(p, p \\+ ${NUMBER}\\);`,
      ),
    ).toEqual(COMMON)
  })

  it.each([
    ['at the beginning', 0, 0],
    ['on both sides of it', -150, -150],
    ['a good way out', 700, 400],
  ])('is spread evenly %s, and says nothing of the place beside it', (_, left, top) => {
    const rows = field(left, top)
    const all = rows.flat()
    const mean = all.reduce((sum, value) => sum + value, 0) / all.length
    const spread = all.reduce((sum, value) => sum + (value - mean) ** 2, 0) / all.length
    expect(Math.abs(mean - 0.5)).toBeLessThan(0.01)
    expect(Math.abs(spread * 12 - 1)).toBeLessThan(0.03)

    const tenths = Array.from({ length: 10 }, () => 0)
    for (const value of all) tenths[Math.min(9, Math.floor(value * 10))] += 1
    for (const count of tenths) {
      expect(count / all.length).toBeGreaterThan(0.09)
      expect(count / all.length).toBeLessThan(0.11)
    }

    const beside = rows.flatMap((row) =>
      row.slice(1).map((value, at): [number, number] => [row[at], value]),
    )
    const above = rows
      .slice(1)
      .flatMap((row, at) => row.map((value, column): [number, number] => [rows[at][column], value]))
    expect(Math.abs(together(beside))).toBeLessThan(0.02)
    expect(Math.abs(together(above))).toBeLessThan(0.02)
  })
})
