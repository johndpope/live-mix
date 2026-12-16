// Full library build: tsup for the entries, esbuild for the self-contained
// worklet processors, a copy of the committed .wasm artefacts into dist/, and
// the address each script looks for those at.
// Also the `prepare` script, so `github:kieranklaassen/live-mix#<sha>` installs
// build themselves with nothing but Node (no Emscripten: the .wasm is committed).

import { build as tsupBuild } from 'tsup'
import { build as esbuild } from 'esbuild'
import { fork } from 'node:child_process'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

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

// The entries of the package that share their chunks.
const library = {
  entry: {
    index: 'src/index.ts',
    'dsp/index': 'src/dsp/index.ts',
    'react/index': 'src/react/index.ts',
    'testing/index': 'src/testing/index.ts',
    'wam/index': 'src/wam/index.ts',
    'native/index': 'src/native/index.ts',
    'separation/index': 'src/separation/index.ts',
    'analysis/index': 'src/analysis/index.ts',
    'headless/index': 'src/headless/index.ts',
    'library/index': 'src/library/index.ts',
    'game/index': 'src/game/index.ts',
    'node/index': 'src/node/index.ts',
    // What the threads of `./node` run: a script of its own, found by its address.
    'node/pool-worker': 'src/node/pool-worker.ts',
    // The program `live-mix`, which the `bin` of package.json names.
    'node/cli': 'src/node/cli.ts',
  },
  format: ['esm'],
  target: 'es2022',
  platform: 'browser',
  // Optional peers: consumers that import `./react` or `./wam` install them.
  // `react-dom` is named apart from `react`: the kit's picker opens in a
  // portal, and a peer that is not named here is bundled whole. Node's own
  // modules are reached by `./node` alone (scripts/check-pack.mjs).
  external: ['react', 'react-dom', '@webaudiomodules/sdk', '@webaudiomodules/api', /^node:/],
  outDir: 'dist',
  silent: true,
}

async function main() {
  const from = await sources()
  await rm(dist, { recursive: true, force: true })
  // One after the other, so that what the declarations took of memory is free
  // again before the scripts need theirs.
  await inItsOwnProcess('declarations')
  await inItsOwnProcess('scripts')
  await writeFile(madeOf, from)
  console.log('live-mix: built dist/')
}

/** Writes the declarations of the entries. */
async function declarations() {
  await tsupBuild({ ...library, dts: { only: true }, clean: false })
}

/** Writes all of `dist/` but the declarations of the entries that share their chunks. */
async function scripts() {
  await tsupBuild({ ...library, sourcemap: true, splitting: true, clean: false, treeshake: true })

  // `./motion` is built apart from the rest, after it: built with the other
  // entries it would import the chunk they share, and it has to stay one file
  // that imports nothing (scripts/check-pack.mjs holds it to that).
  await tsupBuild({
    entry: { 'motion/index': 'src/motion/index.ts' },
    format: ['esm'],
    target: 'es2022',
    platform: 'neutral',
    dts: true,
    sourcemap: true,
    splitting: false,
    clean: false,
    treeshake: true,
    outDir: 'dist',
    silent: true,
  })

  // `./visuals` is built apart too, into a folder of its own: it shares no
  // chunk with the audio engine, and each style's shader is a chunk a page
  // loads when that style is first drawn (scripts/check-pack.mjs holds it to
  // importing nothing but its own chunks).
  await tsupBuild({
    entry: { index: 'src/visuals/index.ts' },
    format: ['esm'],
    target: 'es2022',
    platform: 'browser',
    dts: true,
    sourcemap: true,
    splitting: true,
    clean: false,
    treeshake: true,
    loader: { '.glsl': 'text' },
    outDir: 'dist/visuals',
    silent: true,
  })

  await mkdir(join(dist, 'worklets'), { recursive: true })
  for (const [name, entry] of Object.entries(worklets)) {
    await esbuild({
      entryPoints: [join(root, entry)],
      bundle: true,
      format: 'iife',
      target: 'es2022',
      platform: 'browser',
      minify: false,
      sourcemap: false,
      outfile: join(dist, 'worklets', `${name}.js`),
      logLevel: 'error',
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
}

/**
 * This script again, asked for one part of the build. Node gives a process 2 or
 * 4 GB for what it holds, by the memory of the machine, and the build needs
 * more: so each part is given its room here, on the machine of whoever installs
 * from git as well as on ours.
 */
async function inItsOwnProcess(part) {
  const execArgv = ['--max-old-space-size=8192']
  const [code] = await once(fork(fileURLToPath(import.meta.url), [part], { execArgv }), 'exit')
  if (code !== 0) throw new Error(`live-mix: the ${part} could not be built`)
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

/** Every file that `dist/` is made of, by its name and what is in it, as one word. */
async function sources() {
  const inside = await readdir(join(root, 'src'), { recursive: true, withFileTypes: true })
  const files = inside
    .filter((entry) => entry.isFile())
    .map((entry) => relative(root, join(entry.parentPath, entry.name)))
  const word = createHash('sha256')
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

const asked = { declarations, scripts, prepare }[process.argv[2]] ?? main

asked().catch((error) => {
  console.error(error)
  process.exit(1)
})
