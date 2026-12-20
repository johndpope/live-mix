// The pages about pieces and sound recipes, held to the code. Every example on
// a page is a file, and every file is read by what reads its kind. Every table
// is tried: a table of fields field by field, and one of words against the
// words there are. The shortest piece is made into sound. The links of these and
// of the other pages are followed.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { readBank } from '../../game'
import { applyChange } from '../change'
import { type Issue, issueLine } from '../issues'
import { listed } from '../names'
import { changePiece, checkPiece } from '../piece'
import { KINDS, readRecipe, recipeNamed } from '../sound'
import { soundFinder } from '../tools/finder'
import { makeMusic } from '../tools/make-music'
import { callTool } from '../tools/tool'
import { nameOfTitle, readWorkName } from '../tools/works'
import { untrue } from './docs-fields'
import { deadLinks, exampleJson, examplesOn, filesIn, fileText, tablesOn } from './docs-pages'
import { OF_A_PIECE, OF_A_RECIPE } from './docs-things'
import { type Check, WORDS_OF_A_PIECE, WORDS_OF_A_RECIPE } from './docs-words'
import { readAssetsFromSource } from './support'
import { hostOf } from './tools-support'

// A table is tried field by field, and much else can be going on at the machine.
vi.setConfig({ testTimeout: 30_000 })
beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const pages = filesIn('docs', '.md').map((page) => ({ page, ...examplesOn(fileText(page)) }))
const files = ['pieces', 'sounds', 'banks', 'scripts', 'library', 'headless'].flatMap((folder) =>
  filesIn(`examples/${folder}`, '.json', '.ts'),
)

it('has no link on a page that leads nowhere', () => {
  const others = ['README.md', 'CONCEPTS.md', 'examples/README.md']
  for (const page of [...others, ...filesIn('docs', '.md'), ...filesIn('docs/recipes', '.md')]) {
    expect(deadLinks(page), page).toEqual([])
  }
})

describe('the examples on the pages', () => {
  it('are their files, word for word', () => {
    for (const { page, announced, found } of pages) {
      expect(
        found.map(({ path }) => path),
        page,
      ).toEqual(announced)
      for (const { path, language, code } of found) {
        expect(`${code}\n`, path).toBe(fileText(path))
        expect(path.endsWith(`.${language}`), path).toBe(true)
      }
    }
  })

  it('leave no file out', () => {
    const shown = new Set(pages.flatMap(({ announced }) => announced))
    expect(files.filter((path) => !shown.has(path))).toEqual([])
  })

  it('import what the package gives out, and nothing else but Node', () => {
    const { compilerOptions } = exampleJson('examples/tsconfig.json')
    const entries = Object.keys((compilerOptions as JsonObject).paths as JsonObject)
    for (const path of files.filter((file) => file.endsWith('.ts'))) {
      const from = [...fileText(path).matchAll(/ from '([^']+)'/g)].map(([, name]) => name)
      const others = from.filter((name) => !entries.includes(name) && !name.startsWith('node:'))
      expect(others, path).toEqual([])
    }
  })
})

describe('the documents of the examples', () => {
  const host = hostOf()
  const finder = soundFinder(host)
  // The script of a rehearsal is read by the tool that plays it, and what names a person's own sounds
  // where there are some (docs-library.test.ts). Both are only held to their pages here.
  const documents = files.filter((path) => {
    return path.endsWith('.json') && !/^examples\/(scripts|library)\//.test(path)
  })

  // What another example plays has to be there first.
  beforeAll(async () => {
    const piece = exampleJson('examples/pieces/two-dusty-bars.json')
    const { text, failed } = await callTool(makeMusic, { piece }, host)
    if (failed) throw new Error(text)
  }, 60_000)

  it('make a sound: two bars at 94 beats a minute', async () => {
    const [{ channels, sampleRate }] = await host.works.audio('two-dusty-bars@1')
    expect(channels[0].length / sampleRate).toBeCloseTo((8 * 60) / 94, 3)
    const found = await host.works.open('two-dusty-bars@1')
    expect('work' in found && found.work.report.problems).toEqual([])
  })

  const wrongIn = (issues: readonly Issue[]): string[] =>
    issues.filter(({ kind }) => kind === 'wrong').map(issueLine)

  /** What a change comes to, on the example of that name. */
  function changed(from: string, change: JsonObject): JsonObject {
    const base = documents.map(exampleJson).find(({ title }) => {
      return typeof title === 'string' && nameOfTitle(title, 'piece') === readWorkName(from).name
    })
    if (!base) throw new Error(`no example is called ${from}`)
    return base.parts
      ? changePiece(base, change).document
      : (applyChange(base, change) as JsonObject)
  }

  /** What is wrong with something that a bank has written out, or names. */
  async function wrongInBank(value: JsonValue): Promise<string[]> {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return []
    const all = Object.entries(value).map(async ([key, child]) => {
      if (key !== 'sound' && key !== 'piece') return wrongInBank(child)
      if (typeof child !== 'string') return wrongWith(child as JsonObject)
      if (recipeNamed(child)) return []
      const found = await finder.find(child)
      return 'wrong' in found ? [found.wrong] : []
    })
    return (await Promise.all(all)).flat()
  }

  /** What is wrong with a document, by whatever reads its kind. */
  async function wrongWith(document: JsonObject): Promise<string[]> {
    const { from, change, piece, sound } = document
    // The whole of a call to a tool.
    if (piece ?? sound) return wrongWith((piece ?? sound) as JsonObject)
    if (change) return wrongWith(changed(from as string, change as JsonObject))
    if (document.parts) return wrongIn((await checkPiece(document, { finder })).issues)
    if (document.layers) return wrongIn(readRecipe(document).issues)
    return [...wrongIn(readBank(document).issues), ...(await wrongInBank(document))]
  }

  // A sound that is named by words is looked for in all that ships, and made.
  it.each(documents)('%s has nothing wrong in it', async (path) => {
    expect(await wrongWith(exampleJson(path))).toEqual([])
  })
})

it('says of each kind of layer how soon it is there', () => {
  const page = fileText('docs/sound-recipes.md').replace(/\s+/g, ' ')
  /** The kinds that take so many milliseconds. */
  const taking = (ms: number): string => {
    const kinds = Object.entries(KINDS).filter(([, { attack }]) => attack === ms / 1000)
    return listed(kinds.map(([kind]) => `\`${kind}\``).sort(), 'or')
  }
  for (const said of [
    `A layer that is ${taking(1)} comes in within a millisecond, and a ${taking(0.5)} takes half of one.`,
    `One that is ${taking(4)} takes four, and a ${taking(6)} one six, so that nothing clicks.`,
  ]) {
    expect(page).toContain(said)
  }
  expect(new Set(Object.values(KINDS).map(({ attack }) => attack)).size).toBe(4)
})

describe.each([
  ['docs/pieces.md', OF_A_PIECE, WORDS_OF_A_PIECE],
  ['docs/sound-recipes.md', OF_A_RECIPE, WORDS_OF_A_RECIPE],
] as const)('%s', (page, things, words) => {
  const tables = tablesOn(fileText(page))
  const fields = Object.entries(things).map(([name, thing]): [string, Check] => [
    `fields: ${name}`,
    async (table) => expect(await untrue(table, thing)).toEqual([]),
  ])
  const checks = [...fields, ...Object.entries(words)]

  it('has the tables that are held here, and no example that is no file', () => {
    expect([...tables.keys()].sort()).toEqual(checks.map(([name]) => name).sort())
    const blocks = [...fileText(page).matchAll(/^```json$/gm)]
    expect(pages.find((one) => one.page === page)?.found).toHaveLength(blocks.length)
  })

  it.each(checks)('%s', async (name, check) => {
    const table = tables.get(name)
    if (!table) throw new Error(`there is no table "${name}" on ${page}`)
    await check(table)
  })
})
