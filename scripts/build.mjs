// Full library build: esbuild for the scripts of the entries and for the
// self-contained worklet processors, TypeScript for the declarations, a copy of
// the committed .wasm artefacts into dist/, and the address each script looks
// for those at.
// Also the `prepare` script, so `github:kieranklaassen/live-mix#<sha>` installs
// build themselves with nothing but Node (no Emscripten: the .wasm is committed).

import { build, stop, version } from 'esbuild'
import ts from 'typescript'
import { execFile, fork } from 'node:child_process'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { watch } from 'node:fs'
import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join, relative, sep } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const dist = join(root, 'dist')
const madeOf = join(dist, '.made-of')

// Worklet processors run in AudioWorkletGlobalScope: one file each, no imports,
// no module syntax, so addModule() can load them from any origin.
const worklets = {
  'wasm-device': 'src/dsp/worklets/wasm-device.processor.ts',
  ducker: 'src/dsp/worklets/ducker.processor.ts',
  gate: 'src/dsp/worklets/gate.processor.ts',
  cleanup: 'src/dsp/worklets/cleanup.processor.ts',
  meter: 'src/dsp/worklets/meter.processor.ts',
  recorder: 'src/dsp/worklets/recorder.processor.ts',
  'space-room': 'src/dsp/worklets/space-room.processor.ts',
  'native-bridge': 'src/native/worklets/native-bridge.processor.ts',
  // Not a worklet but a worker; it ships next to them as one more
  // self-contained script a host page loads by URL.
  'native-pump': 'src/native/worklets/native-pump.worker.ts',
  // Link Audio: the tap is a worklet, its pump a worker.
  'link-tap': 'src/native/worklets/link-tap.processor.ts',
  'link-audio': 'src/native/worklets/link-audio.worker.ts',
  // And the other way: the intake is a worker, its playout a worklet.
  'link-receive': 'src/native/worklets/link-receive.worker.ts',
  'link-source': 'src/native/worklets/link-source.processor.ts',
  // And the worker that samples the engine's load.
  'load-sampler': 'src/core/load-sampler.worker.ts',
}

// The entries of the package that share their chunks. Each is `src/<name>.ts`
// and lands in `dist/<name>.js`.
const entries = [
  'index',
  'dsp/index',
  'react/index',
  'testing/index',
  'wam/index',
  'native/index',
  'separation/index',
  'analysis/index',
  'headless/index',
  'library/index',
  'game/index',
  'node/index',
]

// Scripts that nobody imports by a name of the package: what the threads of
// `./node` run, found by its address, and the program `live-mix`, which the
// `bin` of package.json names.
const programs = ['node/pool-worker', 'node/cli']

// What every script is made with.
const script = {
  absWorkingDir: root,
  bundle: true,
  format: 'esm',
  target: 'es2022',
  platform: 'browser',
  logLevel: 'error',
  metafile: true,
}

async function main() {
  const from = await sources()
  await scripts({ anew: true, from })
  await inItsOwnProcess('declarations')
  await writeFile(madeOf, from)
  console.log('live-mix: built dist/')
}

/** Writes all of `dist/` but the declarations: `anew`, or over what is there. `from` is what it is made of. */
async function scripts({ anew, from }) {
  // The word goes before the rest, or a part of `dist/` would be taken for the whole.
  await rm(madeOf, { force: true })
  if (anew) await rm(dist, { recursive: true, force: true })

  const { version: release } = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'))
  const written = new Set()
  const bundle = async (options) => {
    const { metafile } = await build({ ...script, ...options })
    for (const file of Object.keys(metafile.outputs)) written.add(join(root, file))
  }

  await bundle({
    entryPoints: Object.fromEntries(
      [...entries, ...programs].map((name) => [name, `src/${name}.ts`]),
    ),
    // Optional peers: consumers that import `./react` or `./wam` install them.
    // `react-dom` is named apart from `react`: the kit's picker opens in a
    // portal, and a peer that is not named here is bundled whole. Node's own
    // modules are reached by `./node` alone (scripts/check-pack.mjs).
    external: ['react', 'react-dom', '@webaudiomodules/sdk', '@webaudiomodules/api', 'node:*'],
    // The package says which version it is (src/index.ts), and the program
    // which build of it (src/node/version.ts).
    define: {
      LIVE_MIX_RELEASE: JSON.stringify(release),
      LIVE_MIX_BUILD: JSON.stringify(from.slice(0, 8)),
    },
    splitting: true,
    sourcemap: true,
    outdir: 'dist',
  })

  // `./motion` is built apart from the rest: built with the other entries it
  // would import the chunk they share, and it has to stay one file that
  // imports nothing (scripts/check-pack.mjs holds it to that).
  await bundle({
    entryPoints: { 'motion/index': 'src/motion/index.ts' },
    platform: 'neutral',
    sourcemap: true,
    outdir: 'dist',
  })

  // `./visuals` is built apart too, into a folder of its own: it shares no
  // chunk with the audio engine, and each style's shader is a chunk a page
  // loads when that style is first drawn (scripts/check-pack.mjs holds it to
  // importing nothing but its own chunks).
  await bundle({
    entryPoints: { index: 'src/visuals/index.ts' },
    splitting: true,
    sourcemap: true,
    loader: { '.glsl': 'text' },
    outdir: 'dist/visuals',
  })

  await mkdir(join(dist, 'worklets'), { recursive: true })
  for (const [name, entry] of Object.entries(worklets)) {
    await bundle({
      entryPoints: [entry],
      format: 'iife',
      outfile: `dist/worklets/${name}.js`,
    })
  }

  // The kit's default theme and component rules; consumers import it (or set
  // the `--lm-*` tokens themselves). Plain CSS, no build step.
  await cp(join(root, 'src/react/styles.css'), join(dist, 'react/styles.css'))

  const wasmDir = join(root, 'src/dsp/wasm')
  await mkdir(join(dist, 'wasm'), { recursive: true })
  for (const file of await readdir(wasmDir)) {
    if (file.endsWith('.wasm')) await cp(join(wasmDir, file), join(dist, 'wasm', file))
  }

  await placeAddresses()
  if (anew) await proUi()

  // A chunk is named after what is in it, so while `dev` runs the last ones are still there.
  for (const file of await readdir(dist, { recursive: true })) {
    const ofProUi = file.startsWith(`pro-ui${sep}`)
    const old = /\.js(\.map)?$/.test(file) && !ofProUi && !written.has(join(dist, file))
    if (old) await rm(join(dist, file))
  }
  // esbuild runs as a process of its own and holds 1 GB of what it read until it is ended.
  await stop()
}

/**
 * Pro UI has a build of its own, which makes its scripts, its types and its
 * stylesheet. It is brought from elsewhere (scripts/bring-pro-ui.mjs), so it is
 * made as it is made there, and shares nothing with the engine.
 */
async function proUi() {
  const env = { ...process.env, OUT: '../dist/pro-ui' }
  await promisify(execFile)(process.execPath, ['build.mjs'], { cwd: join(root, 'pro-ui'), env })
}

/**
 * Writes the declarations: what TypeScript makes of each source, for the files
 * that an entry's own declarations lead to. Types are written down here and not
 * checked, which `pnpm typecheck` does: whoever installs from git waits for the
 * first and not for the second.
 */
async function declarations() {
  const names = [...entries, 'motion/index', 'visuals/index']
  const { config } = ts.readConfigFile(join(root, 'tsconfig.json'), ts.sys.readFile)
  const { options } = ts.convertCompilerOptionsFromJson(config.compilerOptions, root)
  const program = ts.createProgram({
    // The last one says what a shader is, and no source names it.
    rootNames: [...names, 'visuals/glsl.d'].map((name) => join(root, `src/${name}.ts`)),
    options: {
      ...options,
      ...{ noEmit: false, emitDeclarationOnly: true, noCheck: true },
      ...{ rootDir: join(root, 'src'), outDir: dist },
    },
  })
  const made = new Map()
  const { diagnostics } = program.emit(undefined, (file, text) => made.set(join(file), text))
  // What is told here is a type that cannot be written down, such as a class without a name.
  if (diagnostics.length > 0) {
    throw new Error(ts.formatDiagnostics(diagnostics, ts.createCompilerHost(options)))
  }

  // The sources leave the ending out of what they import and a declaration
  // names a script, which is how every way of finding a module reads it.
  const reached = new Set(names.map((name) => join(dist, `${name}.d.ts`)))
  for (const file of reached) {
    let text = made.get(file)
    for (const [from, to] of importsOf(text).toReversed()) {
      const path = join(dirname(file), text.slice(from, to))
      const target = [`${path}.d.ts`, join(path, 'index.d.ts')].find((name) => made.has(name))
      if (!target) throw new Error(`${relative(root, file)} reaches ${path}, which has no types`)
      reached.add(target)
      const way = relative(dirname(file), target)
        .split(sep)
        .join('/')
        .replace(/\.d\.ts$/, '.js')
      text = text.slice(0, from) + (way.startsWith('.') ? way : `./${way}`) + text.slice(to)
    }
    await mkdir(dirname(file), { recursive: true })
    await writeFile(file, text)
  }
}

/** Where a declaration names a file beside it, from the first of its import and export lines to the last. */
function importsOf(text) {
  const source = ts.createSourceFile('', text, ts.ScriptTarget.ES2022)
  const places = []
  const look = (node) => {
    const name = node.moduleSpecifier ?? node.argument?.literal
    if (name?.text.startsWith('.')) places.push([name.getStart(source) + 1, name.end - 1])
    ts.forEachChild(node, look)
  }
  look(source)
  return places
}

/**
 * This script again, asked for one part of the build. Node gives a process as
 * little as a quarter of the machine's memory, and TypeScript holds more than
 * 1 GB of the sources: so it is given its room here, on the machine of whoever
 * installs from git as well as on ours.
 */
async function inItsOwnProcess(part, signal) {
  const options = { execArgv: ['--max-old-space-size=4096'], signal }
  const [code, ending] = await once(fork(fileURLToPath(import.meta.url), [part], options), 'exit')
  // The system ends a process so when it has no memory left.
  const why = ending === 'SIGKILL' ? ': they take 1.5 GB of memory, which was not to be had' : ''
  if (code !== 0) throw new Error(`live-mix: the ${part} could not be built${why}`)
}

/**
 * A script finds a file of the package beside itself, as
 * `new URL('../wasm/plate-reverb.wasm', import.meta.url)`. Code that two
 * entries share is moved to a chunk at another depth, where the address its
 * source gives points at nothing. So each is written anew for where its
 * script landed.
 */
async function placeAddresses() {
  for (const file of await readdir(dist, { recursive: true })) {
    if (!file.endsWith('.js')) continue
    const script = join(dist, file)
    const source = await readFile(script, 'utf8')
    const placed = source.replace(
      /(new URL\(\s*["'])\.{1,2}\/((?:wasm|worklets|node)\/[^"']+["']\s*,\s*import\.meta\.url)/g,
      (_, before, rest) => {
        const up = relative(dirname(script), dist).split(sep).join('/')
        return `${before}${up === '' ? '.' : up}/${rest}`
      },
    )
    if (placed !== source) await writeFile(script, placed)
  }
}

/** Every file that `dist/` is made of, by its name and what is in it, and what makes it, as one word. */
async function sources() {
  const inside = async (folder) => {
    const all = await readdir(join(root, folder), { recursive: true, withFileTypes: true })
    return all
      .filter((entry) => entry.isFile())
      .map((entry) => relative(root, join(entry.parentPath, entry.name)))
  }
  const files = [...(await inside('src')), ...(await inside('pro-ui/src'))]
  const proUiBuild = ['api', 'build', 'facts', 'types'].map((name) => `pro-ui/${name}.mjs`)
  files.push(...proUiBuild, 'pro-ui/helpers.d.ts')
  const word = createHash('sha256').update(`esbuild ${version}, TypeScript ${ts.version}\n`)
  for (const file of ['package.json', 'tsconfig.json', 'scripts/build.mjs', ...files.sort()]) {
    const content = await readFile(join(root, file))
    word.update(`${file} ${content.length}\n`).update(content)
  }
  return word.digest('hex')
}

/**
 * What `prepare` asks for. npm runs it twice when it installs from git, once
 * as it lays the clone's own packages in place and once as it packs the clone,
 * and `pnpm pack` runs it after a build: the second time there is nothing to do.
 */
async function prepare() {
  const before = await readFile(madeOf, 'utf8').catch(() => '')
  if (before === (await sources())) console.log('live-mix: dist/ is as its sources are')
  else await main()
}

/**
 * What `pnpm dev` asks for: a build, and one more after each change in `src/`,
 * until it is ended. The scripts are there within seconds and the declarations
 * after them. A mistake is told, and the next change waited for. `dist/` is not
 * emptied in between, because an app that is linked to it reads on, and it has no
 * word of what it was made of: `prepare` makes it anew.
 */
async function dev() {
  for (let anew = true; ; anew = false) {
    const change = new AbortController()
    const { signal } = change
    const changed = once(signal, 'abort')
    try {
      await watchFor(change, join(root, 'src'))
      await scripts({ anew, from: await sources() })
      console.log('live-mix: built the scripts')
      await inItsOwnProcess('declarations', signal)
      console.log('live-mix: wrote the declarations')
    } catch (error) {
      if (!signal.aborted) console.error(`${error.message}\nlive-mix: waiting for a change`)
    }
    await changed
    // One save may be more than one change.
    await pause(100)
  }
}

/**
 * Tells of the first change in a folder and in those inside it, but for tests.
 * Each is watched before it is read, so one that goes meanwhile, as when another
 * branch is taken, is a change to the one above it.
 */
async function watchFor(change, folder) {
  const tell = () => change.abort()
  watch(folder, { signal: change.signal }, tell).on('error', tell)
  for (const entry of await readdir(folder, { withFileTypes: true })) {
    if (entry.isDirectory() && entry.name !== '__tests__') {
      await watchFor(change, join(folder, entry.name))
    }
  }
}

const asked = { declarations, prepare, '--watch': dev }[process.argv[2]] ?? main

asked().catch((error) => {
  console.error(error)
  process.exit(1)
})
