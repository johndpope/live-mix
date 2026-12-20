// The program itself, in a process of its own: what only shows there. It finds
// its threads and its devices, ends by itself with the right number, and leaves
// nothing half made when it is stopped. What it makes of a command is held in
// `command.test.ts`. It is bundled here, into a folder laid out as a build is.

import { type ChildProcessWithoutNullStreams, spawn } from 'node:child_process'
import { on, once } from 'node:events'
import {
  chmod,
  mkdtemp,
  readdir,
  readFile,
  realpath,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from 'vitest'

import { version } from '../../../package.json'
import { type JsonObject } from '../../core/json'
import { decodeSound } from '../../library/decode'

// A computer that is busy takes its time to start a program.
vi.setConfig({ testTimeout: 120_000 })

const src = (path: string): string => fileURLToPath(new URL(`../../${path}`, import.meta.url))

/** The build. */
let dist: string
/** The folder that the program is started in, which is its home folder too. */
let base: string

beforeAll(async () => {
  dist = await mkdtemp(join(tmpdir(), 'live-mix-cli-dist-'))
  await writeFile(join(dist, 'package.json'), '{"type":"module"}')
  await build({
    entryPoints: [src('node/cli.ts'), src('node/pool-worker.ts')],
    outdir: join(dist, 'dist/node'),
    define: { LIVE_MIX_BUILD: '"1a2b3c4d"' },
    ...{ bundle: true, format: 'esm', platform: 'node', target: 'es2022' },
  })
  await build({
    entryPoints: [src('dsp/worklets/wasm-device.processor.ts')],
    outfile: join(dist, 'dist/worklets/wasm-device.js'),
    ...{ bundle: true, format: 'iife', target: 'es2022' },
  })
  await symlink(src('dsp/wasm'), join(dist, 'dist/wasm'))
  // As whoever installs the package does.
  await chmod(join(dist, 'dist/node/cli.js'), 0o755)
})

beforeEach(async () => {
  base = await realpath(await mkdtemp(join(tmpdir(), 'live-mix-cli-')))
})

afterEach(() => rm(base, { recursive: true }))

afterAll(() => rm(dist, { recursive: true }))

/** Starts the program by its own name. It is gone with the test, however that goes. */
function start(...args: string[]): ChildProcessWithoutNullStreams {
  const { PATH = '', ...env } = process.env
  const program = spawn(join(dist, 'dist/node/cli.js'), args, {
    cwd: base,
    env: {
      ...env,
      ...{ HOME: base, LIVE_MIX_HOME: join(base, 'home') },
      PATH: [dirname(process.execPath), PATH].join(delimiter),
    },
  })
  onTestFinished(() => void program.kill('SIGKILL'))
  return program
}

/** What it exits with, once it has, and what it says until then. */
async function endOf(program: ChildProcessWithoutNullStreams) {
  const said = { out: '', err: '' }
  program.stdout.on('data', (chunk) => (said.out += String(chunk)))
  program.stderr.on('data', (chunk) => (said.err += String(chunk)))
  const [code, signal] = (await once(program, 'close')) as [number | null, string | null]
  return { code: code ?? signal, ...said }
}

/** A piece of so many bars of 4 seconds. Its effect is made where it is mixed, which is in the program itself. */
const pieceOf = (bars: number) => ({
  ...{ title: 'First light', tempo: 60, key: 'C major' },
  parts: { keys: { sound: 'felt-piano' } },
  sections: { A: { bars, play: { keys: 'C4:2 E4:2' } } },
  mix: { effects: ['analog-drive'] },
})

/** Holds that nothing is there but what was written, which the next call goes on from. */
async function onlyDraftIn(folder: string): Promise<void> {
  const drafts = join('live-mix', '.drafts')
  const draft = join(drafts, 'first-light@draft.json')
  expect((await readdir(folder, { recursive: true })).sort()).toEqual(['live-mix', drafts, draft])
  const { document } = JSON.parse(await readFile(join(folder, draft), 'utf8')) as JsonObject
  expect(document).toMatchObject(pieceOf(16))
}

it('makes a piece, says where it is and ends by itself', async () => {
  await writeFile(join(base, 'light.json'), JSON.stringify(pieceOf(1)))
  const { code, out, err } = await endOf(start('make-music', 'piece=light.json'))
  const file = join(base, 'live-mix/first-light/first-light@1.wav')
  expect({ code, out }).toEqual({ code: 0, out: expect.stringContaining(`file: ${file}\n`) })
  expect(err).toMatch(/^0% {2}what was sent is kept as first-light@draft\n(?:\d+% {2}.+\n)*$/)
  const { audio, frames, sampleRate } = decodeSound(await readFile(file))
  expect(frames / sampleRate).toBeGreaterThanOrEqual(4)
  expect(Math.max(...audio[0].subarray(0, sampleRate))).toBeGreaterThan(0.01)
})

it('says which build it is, and what it makes says so too', async () => {
  const built = `${version}+1a2b3c4d`
  expect(await endOf(start('--version'))).toMatchObject({ code: 0, out: `${built}\n` })
  await endOf(start('make-music', JSON.stringify({ piece: pieceOf(1) })))
  const kept = await readFile(join(base, 'live-mix/first-light/first-light@1.json'), 'utf8')
  expect(JSON.parse(kept)).toMatchObject({ liveMix: built })
})

it.each([
  ['at Ctrl-C', 'SIGINT', 130],
  ['when it is told to', 'SIGTERM', 143],
  ['when it is not even asked', 'SIGKILL', 'SIGKILL'],
] as const)('ends %s in the middle of a piece, with nothing half made', async (_, signal, code) => {
  const program = start('make-music', JSON.stringify({ piece: pieceOf(16) }))
  program.stderr.once('data', () => program.kill(signal))
  expect(await endOf(program)).toMatchObject({ code, out: '' })
  await onlyDraftIn(base)
})

it('does not mind a reader that has had enough', async () => {
  const program = start('help')
  program.stdout.destroy()
  expect(await endOf(program)).toEqual({ code: 0, out: '', err: '' })
})

describe('the server', () => {
  const begin = { protocolVersion: '2025-11-25', capabilities: {} }
  const call = { name: 'make_music', arguments: { piece: pieceOf(16) } }

  it.each<[string, (program: ChildProcessWithoutNullStreams) => void]>([
    ['its client leaves', ({ stdin }) => stdin.end()],
    ['it is told to', (program) => program.kill('SIGTERM')],
  ])('ends when %s, with nothing half made', async (_, end) => {
    const program = start('mcp')
    const send = (message: object) =>
      program.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`)
    send({ id: 1, method: 'initialize', params: begin })
    send({ id: 2, method: 'tools/call', params: { ...call, _meta: { progressToken: 'far' } } })
    // On a computer that is very busy it says that the piece is still being made before how far it is.
    for await (const [chunk] of on(program.stdout, 'data', { close: ['end'] })) {
      if (/notifications\/progress|"id":2/.test(String(chunk))) break
    }
    end(program)
    const { code, out } = await endOf(program)
    expect(code).toBe(0)
    expect(out).not.toContain('"id":2')
    await onlyDraftIn(base)
  })
})
