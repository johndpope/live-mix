// The README's code samples are files under examples/readme, type-checked
// against src/ by `tsc -p examples/tsconfig.json` (part of `pnpm typecheck`).
// This test pins the README's fenced blocks to those files verbatim, so a
// sample cannot drift from what compiles: each block is announced by an
// HTML comment naming its file, and every file must appear in the README.
// The first piece of music is a command there, whose document is the file.

import { readFile, readdir } from 'node:fs/promises'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { setAssetReader } from '../dsp/assets'
import { checkPiece, issueLine, renderPiece } from '../headless'
import { readAssetsFromSource } from '../headless/__tests__/support'

const root = new URL('../../', import.meta.url)
const examplesDir = new URL('examples/readme/', root)

const MARKER = /<!-- example: (\S+) -->\s*\n```(\w+)\n([\s\S]*?)\n```/g

interface ReadmeExample {
  path: string
  lang: string
  code: string
}

async function readmeExamples(): Promise<ReadmeExample[]> {
  const readme = await readFile(new URL('README.md', root), 'utf8')
  return [...readme.matchAll(MARKER)].map(([, path, lang, code]) => ({ path, lang, code }))
}

/** Those that are code, and not a command. */
const codeExamples = async (): Promise<ReadmeExample[]> =>
  (await readmeExamples()).filter(({ lang }) => lang !== 'sh')

describe('README examples', () => {
  it('every examples/readme file is embedded in README.md', async () => {
    const files = (await readdir(examplesDir)).filter((name) => /\.(tsx?|json)$/.test(name)).sort()
    const embedded = (await readmeExamples()).map((example) => example.path).sort()
    expect(files.length).toBeGreaterThan(0)
    expect(embedded).toEqual(files.map((name) => `examples/readme/${name}`))
  })

  it('every embedded block matches its file verbatim', async () => {
    const examples = await codeExamples()
    expect(examples.length).toBeGreaterThan(0)
    for (const example of examples) {
      const file = await readFile(new URL(example.path, root), 'utf8')
      expect(example.lang, example.path).toBe(example.path.endsWith('.tsx') ? 'tsx' : 'ts')
      expect(example.code, example.path).toBe(file.replace(/\n$/, ''))
    }
  })

  it('embedded blocks import only the public entries', async () => {
    const entries = new Set([
      '@kieranklaassen/live-mix',
      '@kieranklaassen/live-mix/dsp',
      '@kieranklaassen/live-mix/react',
      '@kieranklaassen/live-mix/react/styles.css',
      '@kieranklaassen/live-mix/motion',
      '@kieranklaassen/live-mix/visuals',
      '@kieranklaassen/live-mix/testing',
      '@kieranklaassen/live-mix/wam',
    ])
    for (const example of await codeExamples()) {
      const specifiers = [...example.code.matchAll(/from '([^']+)'|^import '([^']+)'/gm)].map(
        ([, from, side]) => from ?? side,
      )
      expect(specifiers.length, example.path).toBeGreaterThan(0)
      for (const specifier of specifiers) expect(entries.has(specifier), specifier).toBe(true)
    }
  })
})

describe('the first piece of music in the README', () => {
  beforeAll(readAssetsFromSource)
  afterAll(() => setAssetReader(undefined))

  // Much else can be going on at the machine.
  it('is its file, and as long as the README says', { timeout: 60_000 }, async () => {
    const commands = (await readmeExamples()).filter(({ lang }) => lang === 'sh')
    expect(commands.map(({ path }) => path)).toEqual(['examples/readme/four-chords.json'])
    const [{ path, code }] = commands
    const [, sent] = /^live-mix make-music '([^']+)'$/.exec(code) ?? []
    const file = JSON.parse(await readFile(new URL(path, root), 'utf8'))
    expect(JSON.parse(sent)).toEqual(file)

    const { piece, issues } = await checkPiece(file.piece)
    expect(issues.filter(({ kind }) => kind === 'wrong').map(issueLine)).toEqual([])
    if (!piece) throw new Error('nothing could be read of it')
    const { channels, sampleRate } = (await renderPiece(piece)).audio
    const readme = await readFile(new URL('README.md', root), 'utf8')
    const [, seconds] = /The answer names a WAV file of (\d+) s/.exec(readme) ?? []
    expect(Math.round(channels[0].length / sampleRate)).toBe(Number(seconds))
  })
})
