// The pages under `docs/` as their test reads them: the examples that stand on
// them and their tables. What is to be held to the code has a comment right
// before it that says what it is: `<!-- example: examples/pieces/a.json -->`,
// `<!-- fields: part -->`.

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { extname } from 'node:path'

import { type JsonObject, type JsonValue } from '../../core/json'

const root = new URL('../../../', import.meta.url)

/** A file of the repository. */
export const fileText = (path: string): string => readFileSync(new URL(path, root), 'utf8')

/** What a file of JSON holds. */
export const exampleJson = (path: string): JsonObject => JSON.parse(fileText(path)) as JsonObject

/** The files right in a folder of the repository with one of these endings. None where there is no such folder. */
export function filesIn(folder: string, ...endings: readonly string[]): string[] {
  const place = new URL(`${folder}/`, root)
  if (!existsSync(place)) return []
  return readdirSync(place)
    .filter((name) => endings.includes(extname(name)))
    .sort()
    .map((name) => `${folder}/${name}`)
}

/** A page without its blocks of code. */
const proseOf = (page: string): string => page.replace(/^(`{3,}).*\n[\s\S]*?^\1$/gm, '')

/** The headings of a page as a link names them. One that is there twice gets a number the second time. */
function headingsOf(page: string): Set<string> {
  const seen: string[] = []
  for (const [, heading] of proseOf(page).matchAll(/^#+ (.+)$/gm)) {
    const words = heading.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '')
    const name = words.replace(/\s/g, '-')
    const before = seen.filter((one) => one === name).length
    seen.push(name, ...(before ? [`${name}-${before}`] : []))
  }
  return new Set(seen)
}

/** The links of a page that lead to no file of the repository, or to no heading of it. */
export function deadLinks(path: string): string[] {
  const links = [...proseOf(fileText(path)).matchAll(/\]\(([^)\s]+)\)/g)].map(([, link]) => link)
  return links.filter((link) => {
    if (/^[a-z]+:/.test(link)) return false
    const place = new URL(link, new URL(path, root))
    if (!existsSync(place)) return true
    if (!place.hash || !place.pathname.endsWith('.md')) return false
    return !headingsOf(readFileSync(place, 'utf8')).has(place.hash.slice(1))
  })
}

/** An example as it stands on a page. */
export interface PageExample {
  readonly path: string
  readonly language: string
  readonly code: string
}

/** The places of a page where an example is meant to be, and those that are there. */
export function examplesOn(page: string): { announced: string[]; found: PageExample[] } {
  const announced = [...page.matchAll(/^<!-- example: (\S+) -->$/gm)].map(([, path]) => path)
  const found = [...page.matchAll(/^<!-- example: (\S+) -->\n\n```(\w+)\n([\s\S]*?)\n```$/gm)].map(
    ([, path, language, code]) => ({ path, language, code }),
  )
  return { announced, found }
}

/** A table: the cells of its rows, each as it is written. */
export interface PageTable {
  readonly head: readonly string[]
  readonly rows: readonly (readonly string[])[]
}

const cellsOf = (line: string): string[] =>
  line
    .slice(1, -1)
    .split(/(?<!\\)\|/)
    .map((cell) => cell.trim().replaceAll('\\|', '|'))

/** The tables of a page that are to be held to something, by what their comments say. */
export function tablesOn(page: string): ReadonlyMap<string, PageTable> {
  const found = [...page.matchAll(/^<!-- (\w+: [\w ]+) -->\n\n((?:\|.*\|\n)+)/gm)]
  return new Map(
    found.map(([, name, table]) => {
      const [head, , ...rows] = table.trimEnd().split('\n').map(cellsOf)
      return [name, { head, rows }] as const
    }),
  )
}

/** What stands in a cell as code. */
export const codeIn = (cell: string): string[] =>
  [...cell.matchAll(/(`+)(.+?)\1(?!`)/g)].map(([, ticks, code]) =>
    ticks.length > 1 ? code.trim() : code,
  )

/** A value as a page writes it: JSON, or a word without its quotes. */
export function valueOf(code: string): JsonValue {
  try {
    return JSON.parse(code) as JsonValue
  } catch {
    return code
  }
}
