// Packs the library and verifies that every `exports` entry, and the program in
// `bin`, resolves to a file that is actually inside the tarball. Catches
// `files`/`exports` mistakes that `npm link` hides. Then installs the tarball in
// an empty folder and makes sound with it there, from a script and with the program,
// which also reads a folder of sounds into a library and answers a call as a server.
//
// `--to <folder>` leaves the tarball in that folder once all of it holds, so that
// what a release publishes is the very file that was tried here.

import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { isBuiltin } from 'node:module'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { createInterface } from 'node:readline'
import { parseArgs } from 'node:util'

import { rolldown } from 'rolldown'

const { to } = parseArgs({ options: { to: { type: 'string' } } }).values
const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
const dir = mkdtempSync(join(tmpdir(), 'live-mix-pack-'))

try {
  const output = execFileSync('pnpm', ['pack', '--pack-destination', dir], { encoding: 'utf8' })
  const tarball = output.trim().split('\n').pop()
  const listing = execFileSync('tar', ['-tzf', tarball], { encoding: 'utf8' })
  const files = new Set(
    listing
      .trim()
      .split('\n')
      .map((line) => line.replace(/^package\//, '')),
  )

  const targets = []
  const collect = (value) => {
    if (typeof value === 'string') targets.push(value)
    else if (value && typeof value === 'object') Object.values(value).forEach(collect)
  }
  for (const [subpath, target] of Object.entries(pkg.exports)) {
    if (subpath.includes('*')) continue
    collect(target)
  }
  collect(pkg.bin)

  const missing = targets.map((t) => t.replace(/^\.\//, '')).filter((t) => !files.has(t))
  if (missing.length > 0) {
    console.error('check-pack: exports or bin point at files missing from the tarball:')
    for (const file of missing) console.error(`  ${file}`)
    process.exit(1)
  }

  const wasm = [...files].filter((f) => f.endsWith('.wasm'))
  const worklets = [...files].filter((f) => f.startsWith('dist/worklets/'))
  if (wasm.length === 0) throw new Error('check-pack: no .wasm artefacts in the tarball')
  if (worklets.length === 0) throw new Error('check-pack: no worklet bundles in the tarball')

  // Optional peers stay behind their own entries: nothing `.`, `./dsp` or
  // `./testing` reaches (entry or shared chunk) may import them.
  const optionalPeers = Object.keys(pkg.peerDependenciesMeta ?? {}).filter(
    (name) => pkg.peerDependenciesMeta[name]?.optional,
  )
  for (const entry of ['dist/index.js', 'dist/dsp/index.js', 'dist/testing/index.js']) {
    const leaked = importsOf(entry).filter((spec) =>
      optionalPeers.some((peer) => spec === peer || spec.startsWith(`${peer}/`)),
    )
    if (leaked.length > 0) {
      throw new Error(`check-pack: ${entry} reaches optional peer(s): ${leaked.join(', ')}`)
    }
  }

  // A page loads what it takes: one effect out of `./dsp` brings neither the
  // other devices nor the presets, the sounds and the chains of all of them.
  // What runs as a script loads is kept in every page, unless its source says
  // that nothing is lost without it: `/* @__PURE__ */` before a list that is
  // joined from others or a call, `/* @__NO_SIDE_EFFECTS__ */` before a function
  // that only makes a record.
  const one = await pageOf(
    'import { createHallReverb } from "./dist/dsp/index.js"',
    'createHallReverb',
  )
  if (one.length > 64_000) {
    const size = `${Math.round(one.length / 1000)} KB, where 50 KB are enough`
    throw new Error(`check-pack: a page with one effect of ./dsp loads ${size}`)
  }

  // Node's own modules stay behind `./node`. (`./native/shell` is the desktop
  // shell's, and no script of dist/.) Every other entry runs in a page too.
  for (const [subpath, target] of Object.entries(pkg.exports)) {
    const entry = target.default?.replace(/^\.\//, '')
    if (subpath === './node' || !entry?.startsWith('dist/')) continue
    const reached = importsOf(entry).filter(isBuiltin)
    if (reached.length > 0) {
      throw new Error(`check-pack: ${entry} reaches Node's own module(s): ${reached.join(', ')}`)
    }
  }

  // A declaration names the ones beside it by their scripts. Each of those names
  // has to lead to a declaration of the tarball, or what it brings has no type.
  const typesLost = [...files]
    .filter((file) => file.startsWith('dist/') && file.endsWith('.d.ts'))
    .flatMap((file) =>
      specifiersOf(readFileSync(file, 'utf8'))
        .filter((spec) => spec.startsWith('.'))
        .filter((spec) => !files.has(join(dirname(file), spec).replace(/\.js$/, '.d.ts')))
        .map((spec) => `${file} names ${spec}`),
    )
  if (typesLost.length > 0) {
    throw new Error(`check-pack: types that are not in the tarball: ${typesLost.join(', ')}`)
  }

  // A peer is imported, never carried: no built script holds a CommonJS
  // module, which is how a peer left out of the build's externals arrives
  // (React's DOM once did, and could not find `react` from inside the bundle).
  const bundled = [...files].filter(
    (file) =>
      file.startsWith('dist/') &&
      file.endsWith('.js') &&
      !file.startsWith('dist/worklets/') &&
      /__commonJS\(|Dynamic require of/.test(readFileSync(file, 'utf8')),
  )
  if (bundled.length > 0) {
    throw new Error(
      `check-pack: ${bundled.join(', ')} bundles a CommonJS module: make what it imports a peer in package.json and an external in scripts/build.mjs`,
    )
  }

  // `./motion` stands alone: its built entry is one file that imports
  // nothing, so a consumer who wants motion loads none of the engine.
  const motionImports = [
    ...readFileSync('dist/motion/index.js', 'utf8').matchAll(/(?:from|import)\s*["']([^"']+)["']/g),
  ].map((match) => match[1])
  if (motionImports.length > 0) {
    throw new Error(`check-pack: dist/motion/index.js imports ${motionImports.join(', ')}`)
  }

  // `./visuals` stands beside the engine: every script of its folder imports
  // only its neighbours there, so a page that draws loads none of the engine,
  // and each style's shader is a script of its own that the entry asks for.
  const visualScripts = [...files].filter(
    (file) => file.startsWith('dist/visuals/') && file.endsWith('.js'),
  )
  const visualOutside = visualScripts.flatMap((file) =>
    [...readFileSync(file, 'utf8').matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g)]
      .map((match) => match[1])
      .filter((specifier) => !/^\.\/[^/]+\.js$/.test(specifier))
      .map((specifier) => `${file} imports ${specifier}`),
  )
  if (visualOutside.length > 0) {
    throw new Error(`check-pack: ${visualOutside.join(', ')}`)
  }
  const shaderScripts = [
    ...readFileSync('dist/visuals/index.js', 'utf8').matchAll(
      /import\(\s*["']\.\/([^"']+)["']\s*\)/g,
    ),
  ].map((match) => match[1])
  const shaderLost = shaderScripts.filter((name) => !files.has(`dist/visuals/${name}`))
  if (shaderScripts.length === 0 || shaderLost.length > 0) {
    throw new Error(
      `check-pack: dist/visuals/index.js asks for ${shaderScripts.length} shader script(s), ` +
        `${shaderLost.length} of them not in the tarball`,
    )
  }

  // `./pro-ui` stands alone too: its scripts import only their neighbours, so an
  // app that wants its controls loads none of the engine, and needs no React.
  const proUiScripts = [...files].filter(
    (file) => file.startsWith('dist/pro-ui/') && file.endsWith('.js'),
  )
  const proUiOutside = proUiScripts.flatMap((file) =>
    specifiersOf(readFileSync(file, 'utf8'))
      .filter((spec) => !/^\.\/[^/]+\.js$/.test(spec))
      .map((spec) => `${file} imports ${spec}`),
  )
  if (proUiScripts.length === 0 || proUiOutside.length > 0) {
    throw new Error(
      `check-pack: ${proUiScripts.length} scripts of Pro UI, ${proUiOutside.join(', ')}`,
    )
  }

  // A built script finds its files (a device's .wasm, a worklet) beside
  // itself: `new URL('../wasm/x.wasm', import.meta.url)`. Code splitting may
  // move that line into a shared chunk at another depth, where the same path
  // points at nothing, and a consumer's bundler then leaves the file out
  // without a word. Every such path has to land on a file of the tarball.
  const scripts = [...files].filter((file) => file.startsWith('dist/') && file.endsWith('.js'))
  let located = 0
  const lost = []
  // A page with no build step has all that `./game` reaches in one module, with
  // the folders `wasm` and `worklets` beside it (docs/game-audio.md). A path out
  // of the script's own folder would lead from that module to nothing.
  const ofGame = new Set()
  importsOf('dist/game/index.js', ofGame)
  const notBeside = []
  for (const script of scripts) {
    const source = readFileSync(script, 'utf8')
    for (const [, path] of source.matchAll(
      /new URL\(\s*["'](\.{1,2}\/[^"']+)["']\s*,\s*import\.meta\.url\s*\)/g,
    )) {
      located += 1
      if (!files.has(join(dirname(script), path))) lost.push(`${script}: ${path}`)
      else if (ofGame.has(script) && !/^\.\/(?:wasm|worklets)\//.test(path)) {
        notBeside.push(`${script}: ${path}`)
      }
    }
  }
  if (lost.length > 0) {
    console.error('check-pack: built scripts point at files that are not where they look:')
    for (const line of lost.slice(0, 12)) console.error(`  ${line}`)
    if (lost.length > 12) console.error(`  and ${lost.length - 12} more`)
    console.error(
      'A shared chunk took device or worklet code out of its entry. Whatever a lazily loaded script imports ' +
        'must import nothing that reaches a descriptor: see "The layout of the build" in docs/factory.md.',
    )
    process.exit(1)
  }
  if (notBeside.length > 0) {
    throw new Error(
      `check-pack: a game made into one module does not find these in the folders beside it: ${notBeside.join(', ')}`,
    )
  }

  const app = join(dir, 'app')
  const installed = join(app, 'node_modules', pkg.name)
  mkdirSync(installed, { recursive: true })
  execFileSync('tar', ['-xzf', tarball, '-C', installed, '--strip-components=1'])
  copyFileSync('scripts/check-install.mjs', join(app, 'check-install.mjs'))
  // One that leaves a thread running would never end by itself.
  execFileSync(process.execPath, ['check-install.mjs'], {
    cwd: app,
    stdio: 'inherit',
    timeout: 60_000,
  })
  // As a shell starts it, so it has to be a script that may be run and says what runs it.
  // Its library is one of its own, not that of whoever runs this.
  const command = join(installed, pkg.bin['live-mix'])
  const place = { cwd: app, env: { ...process.env, LIVE_MIX_HOME: join(dir, 'home') } }
  const program = (...args) =>
    execFileSync(command, args, {
      ...{ ...place, encoding: 'utf8', timeout: 60_000 },
      stdio: ['ignore', 'pipe', 'inherit'],
    }).trim()
  const said = program('--version')
  const [released, build] = said.split('+')
  if (released !== pkg.version || !readFileSync('dist/.made-of', 'utf8').startsWith(build || '-')) {
    throw new Error(`check-pack: live-mix --version says ${said}`)
  }
  const piece = {
    ...{ title: 'Try', tempo: 120, parts: { keys: { sound: 'felt-piano', effects: ['tape'] } } },
    sections: { A: { bars: 1, play: { keys: 'C4:4' } } },
  }
  const made = program('make-music', JSON.stringify({ piece }))
  if (!made.startsWith('try@1 is made.')) throw new Error(`check-pack: live-mix says ${made}`)
  // The folder of that piece is a small one of sounds, and the server finds what was read there.
  const read = program('add-sounds', 'folder=live-mix/try')
  if (!read.includes(', with 1 sound.')) throw new Error(`check-pack: live-mix says ${read}`)
  const asked = { name: 'find_sounds', arguments: { text: 'try', from: 'library' } }
  const found = await answerOf(command, place, asked)
  if (!found.includes('"try@1"')) throw new Error(`check-pack: live-mix mcp says ${found}`)

  if (to !== undefined) {
    mkdirSync(to, { recursive: true })
    copyFileSync(tarball, join(to, basename(tarball)))
  }
  console.log(
    `check-pack: ${files.size} files, ${targets.length} targets of exports and bin resolve, ` +
      `${located} files found from where the scripts look for them, ` +
      `${wasm.length} wasm, ${worklets.length} worklet(s), ` +
      `optional peers (${optionalPeers.join(', ')}) confined to their entries and none bundled, ` +
      `./motion imports nothing, ./visuals imports only its own ${shaderScripts.length} shader scripts, ` +
      `./pro-ui imports only its own ${proUiScripts.length} scripts, ` +
      `Node's own modules are reached by ./node alone`,
  )
} finally {
  rmSync(dir, { recursive: true, force: true })
}

/** What the server answers to a call of a tool. It ends with its input, which is held open until then. */
async function answerOf(command, place, call) {
  const stdio = ['pipe', 'pipe', 'inherit']
  const server = spawn(command, ['mcp'], { ...place, stdio, timeout: 60_000 })
  const ended = once(server, 'close')
  const clientInfo = { name: 'check-pack', version: '1' }
  const begins = { protocolVersion: '2025-11-25', capabilities: {}, clientInfo }
  for (const message of [
    { id: 1, method: 'initialize', params: begins },
    { method: 'notifications/initialized' },
    { id: 2, method: 'tools/call', params: call },
  ]) {
    server.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`)
  }
  let answer = 'nothing'
  for await (const line of createInterface({ input: server.stdout })) {
    const { id, result, error } = JSON.parse(line)
    if (id !== 2) continue
    answer = result?.content[0].text ?? JSON.stringify(error)
    server.stdin.end()
  }
  const [code, signal] = await ended
  if (code !== 0) throw new Error(`check-pack: live-mix mcp ended with ${code ?? signal}`)
  return answer
}

/** The script of a page that imports something and uses it, as the bundler of an app writes it. */
async function pageOf(imports, used) {
  const id = join(process.cwd(), 'page.js')
  const page = {
    name: 'page',
    resolveId: (source) => (source === id ? id : null),
    load: (source) => (source === id ? `${imports}\nconsole.log(${used})` : null),
  }
  const bundle = await rolldown({ input: id, platform: 'browser', plugins: [page] })
  const { output } = await bundle.generate({ minify: true })
  await bundle.close()
  // The packs of the bank are scripts of their own, which a page asks for when it needs one.
  return output
    .filter((each) => each.isEntry || !each.isDynamicEntry)
    .map((each) => each.code ?? '')
    .join('')
}

/** Every bare import specifier reachable from `file` through relative imports in dist/, at once or later. */
function importsOf(file, seen = new Set()) {
  if (seen.has(file)) return []
  seen.add(file)
  const specifiers = specifiersOf(readFileSync(file, 'utf8'))
  const bare = specifiers.filter((spec) => !spec.startsWith('.'))
  for (const spec of specifiers.filter((s) => s.startsWith('.'))) {
    bare.push(...importsOf(join(dirname(file), spec), seen))
  }
  return bare
}

/**
 * What a source imports. One quote and the same one at both ends, and no
 * whitespace between them: built code holds sentences that name a field called
 * "from" in quotes, and a sentence is prose and not an import. `the one in
 * "from".'` was read as an import of ".", and `"from". Send one of the two.` as
 * a path of its own.
 */
function specifiersOf(source) {
  return [...source.matchAll(/(?:from|import)\s*\(?\s*(["'])([^"'\s]+)\1/g)].map((m) => m[2])
}
