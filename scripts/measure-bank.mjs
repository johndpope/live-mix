// Measures what ships with the package and writes it to
// src/headless/catalogue/facts.gen.ts: how loud and how bright each sound is,
// how it begins and ends and which notes it is good for, what each effect does
// to one phrase, and how each starting recipe comes out. What the figures mean
// is said in src/headless/catalogue/types.ts. It plays the sources as they
// are, not a build of them, which may be older.
//
// Usage: node scripts/measure-bank.mjs [<part of a name> ...] [--all] [--kept <file>]
//        node scripts/measure-bank.mjs --check <how many> [--seed <number>]
//
//        With nothing said it measures what the file does not have, such as a new
//        preset. With parts of names it measures those again: a name is the kind, the
//        id and the preset, as in "sound/felt-piano/Intimate", so "felt-piano" is the
//        instrument with all its presets and "effect/" is every effect. With --all it
//        measures everything again, which takes an hour on one processor.
//        Each figure is kept as soon as it is measured, in --kept (by itself a file
//        among the temporary ones), so a run that was stopped goes on where it was.
//        --check measures so many again, drawn by the seed, and compares them with the
//        file. It writes nothing, and ends with 1 where one is not the same.

import { appendFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'

import { build } from 'esbuild'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const facts = join(root, 'src/headless/catalogue/facts.gen.ts')
const { values, positionals: parts } = parseArgs({
  allowPositionals: true,
  options: {
    all: { type: 'boolean', default: false },
    kept: { type: 'string', default: join(tmpdir(), 'live-mix-measured.txt') },
    check: { type: 'string' },
    seed: { type: 'string', default: '1' },
  },
})

/** What is needed of the sources, as one script in a folder of its own. */
async function sources() {
  const folder = await mkdtemp(join(tmpdir(), 'live-mix-measure-'))
  const outfile = join(folder, 'sources.mjs')
  try {
    await build({
      stdin: {
        contents: `
          export { catalogueEntries } from './src/headless/catalogue/entries'
          export { factsOf, rowOf } from './src/headless/catalogue/facts'
          export { measureEntry } from './src/headless/catalogue/measure'
          export { inline } from './src/headless/jobs'
          export { seededUnit } from './src/core/clips/chance'
          export { setAssetReader } from './src/dsp/assets'`,
        resolveDir: root,
      },
      ...{ outfile, bundle: true, format: 'esm', platform: 'node', target: 'es2022' },
    })
    return await import(pathToFileURL(outfile).href)
  } finally {
    await rm(folder, { recursive: true })
  }
}

const { catalogueEntries, factsOf, inline, measureEntry, rowOf, seededUnit, setAssetReader } =
  await sources()

// The device files where they lie in the sources, the worklets bundled as the build bundles them.
const worklets = new Map()
setAssetReader((href) => {
  const [, folder, name] = /\/(wasm|worklets)\/([^/]+)\.\w+$/.exec(href) ?? []
  if (folder === 'wasm') return readFile(join(root, `src/dsp/wasm/${name}.wasm`))
  if (folder !== 'worklets') return undefined
  const bundled =
    worklets.get(name) ??
    build({
      entryPoints: [join(root, `src/dsp/worklets/${name}.processor.ts`)],
      ...{ bundle: true, format: 'iife', target: 'es2022', write: false },
    }).then(({ outputFiles }) => new Uint8Array(outputFiles[0].contents))
  worklets.set(name, bundled)
  return bundled
})

const entries = catalogueEntries()
const nameOf = ({ kind, id, preset }) =>
  [kind, id, ...(preset === undefined ? [] : [preset])].join('/')
// Nothing else is done on this thread, so it need not be given back between two blocks.
const workers = { width: 1, run: (name, job, run) => inline.run(name, job, { ...run, sliceMs: 0 }) }
const measured = async (entry) => rowOf(entry.kind, await measureEntry(entry, { workers }))
const inFile = (entry) => {
  const known = factsOf(entry)
  return known && rowOf(entry.kind, known)
}

if (values.check !== undefined) {
  const seed = Number(values.seed)
  const drawn = entries
    .map((entry) => [seededUnit(seed, nameOf(entry)), entry])
    .sort(([a], [b]) => a - b)
    .slice(0, Number(values.check))
  for (const [, entry] of drawn) {
    const [is, was] = [await measured(entry), inFile(entry)]
    if (is === was) console.log(`the same   ${nameOf(entry)}: ${is}`)
    else {
      process.exitCode = 1
      console.log(`different  ${nameOf(entry)}: ${is}, and the file has ${was ?? 'nothing'}`)
    }
  }
} else {
  const rows = new Map()
  const kept = await readFile(values.kept, 'utf8').catch(() => '')
  for (const line of kept.split('\n')) {
    const [name, row] = line.split('|')
    if (row) rows.set(name, row)
  }
  const isAsked = (entry) =>
    values.all ||
    (parts.length > 0 ? parts.some((part) => nameOf(entry).includes(part)) : !inFile(entry))
  const asked = entries.filter((entry) => isAsked(entry) && !rows.has(nameOf(entry)))
  console.log(`${asked.length} to measure, and ${rows.size} that were measured before`)
  const from = performance.now()
  for (const [at, entry] of asked.entries()) {
    const row = await measured(entry)
    rows.set(nameOf(entry), row)
    await appendFile(values.kept, `${nameOf(entry)}|${row}\n`)
    if ((at + 1) % 100 === 0 || at + 1 === asked.length) {
      console.log(
        `${at + 1} of ${asked.length}, ${Math.round((performance.now() - from) / 60_000)} min`,
      )
    }
  }
  await write((entry) => rows.get(nameOf(entry)) ?? inFile(entry) ?? '')
  await rm(values.kept, { force: true })
}

/** Writes the file of facts: a line for each thing, and the presets of a device under it without its name. */
async function write(rowFor) {
  const lines = (kind) =>
    entries
      .filter((entry) => entry.kind === kind)
      .map(
        (entry) => `${entry.preset === undefined ? entry.id : ` ${entry.preset}`}|${rowFor(entry)}`,
      )
      .join('\n')
  await writeFile(
    facts,
    `// What everything that ships with the package measures, a line for each thing:
// its id, and under a device its presets. \`facts.ts\` says what a line holds.
//
// Written by \`scripts/measure-bank.mjs\`, which measures again what it is asked to.

export const MEASURED = {
  sound: \`
${lines('sound')}
\`,
  effect: \`
${lines('effect')}
\`,
  recipe: \`
${lines('recipe')}
\`,
}
`,
  )
  console.log(`written to ${facts}`)
}
