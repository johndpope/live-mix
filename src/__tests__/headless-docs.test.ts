// The pages about the headless engine, held to what they tell of. Their
// examples are files under `examples/`, whose types `examples/tsconfig.json`
// checks, and what a page shows of one is the file. A field that is added to a
// tool, to a bank or to a game's audio has to be told of before this passes.

import { spawnSync } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { build } from 'esbuild'
import { describe, expect, it } from 'vitest'

import { type JsonObject, type JsonValue } from '../core/json'
import { readBank, SPACES } from '../game'
import { checkPiece, HEADLESS_TOOLS, issueLine, recipeNamed, type Unread } from '../headless'
import { hostOf } from '../headless/__tests__/tools-support'
import { comesAgainAfter } from '../headless/game/comes-again'
import { followsWithin } from '../headless/game/follows'
import { thingsOf } from '../headless/game/things'
import { PROBLEMS, REMARKS } from '../headless/report'
import { codeLines } from '../headless/tools/say-game-code'

const root = new URL('../../', import.meta.url)
const fileText = (path: string): string => readFileSync(new URL(path, root), 'utf8')
const json = (path: string): JsonObject => JSON.parse(fileText(path)) as JsonObject

const pageNames = ['docs/headless.md', 'docs/mcp.md', 'docs/sound-library.md', 'docs/game-audio.md']
const pages = pageNames.map(fileText)
const [headlessPage, , , gamePage] = pages

const examples = pages.flatMap((page) =>
  [...page.matchAll(/<!-- example: (\S+) -->\s*\n```(\w+)\n([\s\S]*?)\n```/g)].map(
    ([, path, language, code]) => ({ path, language, code }),
  ),
)

/** What stands as code between the words of a page. A block that has blocks in it stands between longer fences. */
const codeIn = (text: string): string[] =>
  [...text.replace(/^(`{3,})[\s\S]*?^\1$/gm, '').matchAll(/`([^`\n]+)`/g)].map(([, code]) => code)

/** What stands as code in the first cell of each of these rows of a table. */
const firstCells = (rows: string): string[] =>
  rows.split('\n').flatMap((row) => codeIn(row.split(/(?<!\\)\|/)[1] ?? ''))

const wordsIn = (code: readonly string[]): Set<string> =>
  new Set(code.flatMap((each) => each.match(/\w+/g) ?? []))

describe('the examples', () => {
  // The code is there for the pages alone. A bank or a script can be there for its own sake.
  it('stand on a page, each as it is in its file', () => {
    const files = readdirSync(new URL('examples/headless', root))
    const shown = examples.map(({ path }) => path)
    expect(shown).toEqual(expect.arrayContaining(files.map((name) => `examples/headless/${name}`)))
    for (const { path, language, code } of examples) {
      expect(path.endsWith(`.${language}`), path).toBe(true)
      expect(`${code}\n`, path).toBe(fileText(path))
    }
  })

  it('are as many without a mark above them as the page on this repository says', () => {
    const contributing = fileText('docs/contributing.md').replace(/\s+/g, ' ')
    for (const page of [
      ...pageNames,
      'docs/report.md',
      'docs/pieces.md',
      'docs/sound-recipes.md',
    ]) {
      const unread = [...fileText(page).matchAll(/^( *)```(\w*)\n[\s\S]*?^\1```$/gm)].filter(
        ({ 2: language, index }) =>
          /^(?:json|ts|js|python)$/.test(language) &&
          !/<!-- example: \S+ -->\s*$/.test(fileText(page).slice(0, index)),
      )
      const said = new RegExp(`there are (\\d+) in \`${page.replace('docs/', '')}\``, 'i')
      expect(unread.length, page).toBe(Number(said.exec(contributing)?.[1] ?? 0))
    }
  })

  it('import what the package gives out, and nothing else of it', () => {
    const { name, exports } = json('package.json') as { name: string; exports: JsonObject }
    const given = new Set(Object.keys(exports).map((entry) => `${name}${entry.slice(1)}`))
    for (const { path, code } of examples.filter(({ language }) => language === 'ts')) {
      const from = [...code.matchAll(/^(?:import|\}).*'([^']+)'$/gm)].map(([, entry]) => entry)
      expect(from.length, path).toBeGreaterThan(0)
      const unknown = from.filter((entry) => !given.has(entry) && !entry.startsWith('node:'))
      expect(unknown, path).toEqual([])
    }
  })

  it.each([
    ['the piece of the headless page', json('examples/headless/first-light.json').piece],
    ['the music of the bank', pieceOf(json('examples/banks/mountain-hut.json'))],
  ])('%s has nothing wrong in it', async (_, written) => {
    const { issues } = await checkPiece(written)
    expect(issues.filter(({ kind }) => kind === 'wrong').map(issueLine)).toEqual([])
  })

  it('show what a bake of the bank answers with for the person, and its code', async () => {
    const { value } = readBank(json('examples/banks/mountain-hut.json'))
    if (!value) throw new Error('The bank of the page cannot be read.')
    const { things } = await thingsOf(value, hostOf())
    const [evening, ...others] = things.filter(({ kind }) => kind === 'music')
    expect(others).toEqual([])
    const phrases = evening.phrases?.() ?? []
    const late = followsWithin(value.music?.evening.layers ?? {}, phrases)
    const know = [
      `How long the music plays before nothing new comes: "evening" ${comesAgainAfter(phrases).toFixed(1)} s.`,
      `How long until the music follows a dial that is turned from one end to the other: "evening" up to ${late} s, since a layer comes and goes where a section ends.`,
    ]
    expect(gamePage).toContain(codeLines('/game_audio/mountain-hut/', value, know).join('\n'))
  })

  it('makes a bank out of recipes that ship', () => {
    const { value } = readBank(json('examples/banks/mountain-hut.json'))
    const { sounds = {}, stings = {}, ambience = {} } = value ?? {}
    const beds = Object.values(ambience).flatMap((each) => Object.values(each.beds ?? {}))
    const asked = [...Object.values(sounds), ...Object.values(stings), ...beds]
    expect(asked.length).toBeGreaterThan(0)
    const others = asked.filter(({ sound }) => typeof sound !== 'string' || !recipeNamed(sound))
    expect(others).toEqual([])
  })
})

function pieceOf({ music }: JsonObject): JsonValue {
  return (music as Record<string, JsonObject>).evening.piece
}

describe('the tools', () => {
  /** The rows under each table that has the inputs of a tool, or of several. */
  const tables = pages.flatMap((page) =>
    [...page.matchAll(/^\| Input of ([^|]+)\|.*\n\|[ |-]+\n((?:\|.*\n)+)/gm)].map(
      ([, tools, rows]) => ({
        of: codeIn(tools),
        inputs: firstCells(rows),
      }),
    ),
  )
  const inputsOf = (name: string): string[] => {
    const tool = HEADLESS_TOOLS.find((each) => each.name === name)
    return Object.keys(tool?.input.properties ?? {})
  }

  it.each(HEADLESS_TOOLS.map(({ name }) => [name]))('%s is told of with every input', (name) => {
    const rows = headlessPage.split('\n').filter((line) => line.startsWith(`| \`${name}\``))
    expect(rows.length).toBeGreaterThan(0)
    const told = new Set([
      ...tables.filter(({ of }) => of.includes(name)).flatMap(({ inputs }) => inputs),
      ...wordsIn(codeIn(rows.join('\n'))),
    ])
    expect(inputsOf(name).filter((input) => !told.has(input))).toEqual([])
  })

  it('come to about as many characters as the page on a client says, as a model is given them', () => {
    const page = fileText('docs/mcp.md').replace(/\s+/g, ' ')
    const [, said] = /come to about ([\d,]+) characters of JSON/.exec(page) ?? []
    const sent = HEADLESS_TOOLS.map(({ name, description, input }) => {
      return { name, description, input_schema: input }
    })
    const count = JSON.stringify(sent).length
    expect(Math.abs(Number(said.replace(',', '')) - count), `${count} characters`).toBeLessThan(150)
  })

  it('has no input that a table alone knows of', () => {
    for (const { of, inputs } of tables) {
      const known = new Set(of.flatMap(inputsOf))
      if (known.size > 0) expect(inputs.filter((input) => !known.has(input))).toEqual([])
    }
  })
})

describe('the report', () => {
  it('has each of its codes on the pages that say what they mean', () => {
    const codes = [...Object.keys(PROBLEMS), ...Object.keys(REMARKS)]
    const told = new Set([...codeIn(headlessPage), ...codeIn(gamePage)])
    expect(codes.filter((code) => !told.has(code))).toEqual([])
  })
})

describe('what is kept', () => {
  /** All that is told of a record that cannot be read, and every reason for it, which the type holds these to. */
  const TOLD: Readonly<Record<keyof Unread, true>> = { path: true, why: true }
  const REASONS: Readonly<Record<Unread['why'], true>> = { newer: true, broken: true, closed: true }

  it('can be kept elsewhere by whoever reads the page: it says what is told of what cannot be read', () => {
    // In one paragraph: a page this long can have a word like "path" anywhere.
    const paragraphs = headlessPage.split('\n\n').map(codeIn)
    const told = paragraphs.find((codes) => codes.includes('Unread')) ?? []
    const names = ['Records', 'all', 'where', 'alone', ...Object.keys({ ...TOLD, ...REASONS })]
    expect(names.filter((name) => !told.includes(name))).toEqual([])
  })
})

describe('the page on the sound of a game', () => {
  /** The fields of each shape by its name, with those of the shape that it adds to. */
  const shapes = new Map<string, string[]>()
  for (const path of ['src/game/types.ts', 'src/game/game-audio.ts', 'src/core/tracks/space.ts']) {
    const written = /^export interface (\w+)(?: extends (\w+))? \{\n([\s\S]*?)^\}/gm
    for (const [, name, base, body] of fileText(path).matchAll(written)) {
      const own = [...body.matchAll(/^ {2}(\w+)\??[:(]/gm)].map(([, field]) => field)
      shapes.set(name, [...(shapes.get(base) ?? []), ...own])
    }
  }
  const tables = [
    ...gamePage.matchAll(/^<!-- fields: (\w+) -->\n\n\|.*\n\|[ |-]+\n((?:\|.*\n)+)/gm),
  ].map(([, name, rows]) => [name, firstCells(rows).map((code) => code.split('(')[0])] as const)

  it.each(tables)('has every field of %s in its table, and no other', (name, fields) => {
    expect([...fields].sort()).toEqual([...(shapes.get(name) ?? [])].sort())
  })

  it('has a table for every shape of a bank and for what a game calls', () => {
    const has = new Set(tables.map(([name]) => name))
    const wanted = [...shapes.keys()].filter((name) =>
      /^(Bank|Game(?!Clock|Event)|Sound)/.test(name),
    )
    expect(wanted.length).toBeGreaterThan(15)
    expect(wanted.filter((name) => !has.has(name))).toEqual([])
  })

  it('shows banks that are read with nothing wrong in them', () => {
    const shown = [...gamePage.matchAll(/^```json\n([\s\S]*?)^```$/gm)].map(
      ([, code]) => JSON.parse(code) as JsonObject | JsonValue[],
    )
    // A list is the script of a rehearsal.
    const banks = shown.flatMap((each) => (Array.isArray(each) ? [] : [each.bank ?? each]))
    expect(banks.length).toBeGreaterThan(1)
    for (const bank of banks) expect(readBank(bank).issues.map(issueLine)).toEqual([])
  })

  // Much else can be going on at the machine.
  it('shows what its code prints of a bank with mistakes', { timeout: 60_000 }, async () => {
    const path = 'examples/headless/read-a-bank.ts'
    const [, below = ''] = gamePage.split(`<!-- example: ${path} -->`)
    // Of the blocks below its mark the first is the code, and the second what comes of it.
    const [, [, shown]] = [...below.matchAll(/^```\w*\n([\s\S]*?)^```$/gm)]
    // What the package gives out is the sources here, by the paths of `examples/tsconfig.json`.
    const { outputFiles } = await build({
      ...{ entryPoints: [fileURLToPath(new URL(path, root))], bundle: true, write: false },
      ...{ format: 'esm', platform: 'node', logLevel: 'silent' },
    })
    const { stdout, stderr } = spawnSync(process.execPath, ['--input-type=module', '-'], {
      ...{ input: outputFiles[0].text, encoding: 'utf8' },
    })
    expect(stderr).toBe('')
    expect(stdout).toBe(shown)
  })

  it('names everything that is told while it plays', () => {
    const told = codeIn(gamePage)
    const said = /^export (?:type Dropped|interface GameEvent)[\s\S]*?\n(?=\}|\n)/gm
    const names = [...fileText('src/game/types.ts').matchAll(said)].flatMap(([text]) =>
      [...text.matchAll(/\| '([\w ]+)'/g)].map(([, name]) => name),
    )
    expect(names.length).toBeGreaterThan(10)
    expect(names.filter((name) => !told.includes(name))).toEqual([])
  })

  it('has every place, with how long it rings', () => {
    const text = gamePage.replace(/\s+/g, ' ')
    const places = Object.entries(SPACES).map(([name, { decaySec }]) => `\`${name}\` ${decaySec}`)
    expect(places.filter((place) => !text.includes(place))).toEqual([])
  })
})
