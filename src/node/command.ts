// The program `live-mix`, apart from the process it runs in. An agent in a
// terminal and a person have the tools of `headless/tools` here, with the words
// that a client of the server gets: each is a command of its own, and one
// command is the server.
//
// What a tool answers goes to the standard output and nothing else does, so
// that it can be handed on to another program. All else goes to the standard
// error.

import { type Readable, type Writable } from 'node:stream'

import { version } from '../../package.json'
import { HEADLESS_TOOLS, TOOL_INSTRUCTIONS } from '../headless/tools/list'
import { callTool, type HeadlessTool } from '../headless/tools/tool'
import { readArguments } from './command/arguments'
import { programHelp, toolHelp } from './command/help'
import { type ErrorStream, progressOn } from './command/progress'
import { NotRead, readTyped, toolNamed } from './command/typed'
import { type NodeHost, nodeHost, type NodeHostOptions, wholeFrom } from './host'
import { codeOf } from './library/lock'
import { serveStdio } from './mcp'
import { type PoolOptions } from './pool'

/** What the program exits with. */
const DONE = 0
const NOT_DONE = 1
const NOT_READ = 2
/** As a shell has it for a program that was ended by Ctrl-C. */
const ENDED = 130

/** What the program works with. All that is not given is that of the process. */
export interface CommandOptions {
  /** What was typed after its name. */
  readonly args?: readonly string[]
  readonly stdin?: Readable
  readonly stdout?: Writable
  readonly stderr?: ErrorStream
  /** The folder that it was started in. */
  readonly cwd?: string
  /** Tells when Ctrl-C is pressed, as `SIGINT`, and when the program is to end, as `SIGTERM`. */
  readonly signals?: Pick<NodeJS.EventEmitter, 'once' | 'off'>
  readonly tools?: readonly HeadlessTool[]
  /** What the program is, which a client of the server is told too. */
  readonly instructions?: string
  /** Makes what the tools stand on. */
  readonly host?: (options: NodeHostOptions) => Promise<NodeHost>
  /** How the threads are run. */
  readonly pool?: PoolOptions
}

type Surroundings = Required<Pick<CommandOptions, 'stdout' | 'stderr' | 'signals'>>

/** Does what was typed, and answers with what to exit with. */
export async function command(options: CommandOptions = {}): Promise<number> {
  const { args = process.argv.slice(2), cwd = process.cwd(), stdin } = options
  const { tools = HEADLESS_TOOLS, instructions = TOOL_INSTRUCTIONS, host = nodeHost } = options
  const { stdout = process.stdout, stderr = process.stderr, signals = process } = options
  const around: Surroundings = { stdout, stderr, signals }
  try {
    const { words, out, threads, ...asked } = readTyped(args)
    const pool = threads === undefined ? options.pool : { ...options.pool, threads }
    const [name = 'help', ...rest] = words
    if (asked.version) {
      print(version, stdout)
      return DONE
    }
    if (asked.help || name === 'help') {
      const [about = 'help'] = name === 'help' ? rest : words
      const isProgram = about === 'help' || about === 'mcp'
      const help = isProgram ? programHelp(tools, instructions) : toolHelp(toolNamed(tools, about))
      print(help, stdout)
      return DONE
    }
    if (name === 'mcp') {
      if (rest.length > 0) {
        throw new NotRead(`mcp takes no arguments, and "${rest.join(' ')}" stands behind it.`)
      }
      // A client starts its servers in whatever folder it is in itself.
      const made = await host({ out: wholeFrom(cwd, out ?? '~/live-mix'), cwd, pool })
      return await serve({ tools, instructions, host: made, stdin }, around)
    }
    const tool = toolNamed(tools, name)
    const sent = await readArguments(tool, rest, { cwd, stdin })
    const kept = wholeFrom(cwd, out ?? 'live-mix')
    return await call(tool, sent, await host({ out: kept, waitMs: Infinity, cwd, pool }), around)
  } catch (error) {
    if (!(error instanceof NotRead)) throw error
    print(`live-mix: ${error.message}`, stderr)
    return NOT_READ
  }
}

/** Calls a tool and prints what it answers. Ctrl-C ends the call. */
async function call(
  tool: HeadlessTool,
  sent: unknown,
  host: NodeHost,
  { stdout, stderr, signals }: Surroundings,
): Promise<number> {
  const ending = new AbortController()
  const { signal } = ending
  const end = (): void => ending.abort(new Error('It was ended.'))
  const ended = new Promise<undefined>((resolve) => {
    signal.addEventListener('abort', () => resolve(undefined))
  })
  const progress = progressOn(stderr)
  signals.once('SIGINT', end)
  stderr.on('error', unlessGone)
  try {
    // What a tool has running without a thought for its signal ends with the host.
    const answering = callTool(tool, sent, host, { signal, onProgress: progress.tell })
    const answer = await Promise.race([ended, answering])
    progress.end()
    if (!answer) return ENDED
    print(answer.text, stdout)
    return answer.failed ? NOT_DONE : DONE
  } finally {
    signals.off('SIGINT', end)
    await host.close()
  }
}

/** Serves the tools to the client at the other end of the standard streams, until it leaves or the program is to end. */
async function serve(
  {
    stdin = process.stdin,
    ...its
  }: {
    readonly tools: readonly HeadlessTool[]
    readonly instructions: string
    readonly host: NodeHost
    readonly stdin?: Readable
  },
  { stdout, stderr, signals }: Surroundings,
): Promise<number> {
  const end = (): void => void stdin.destroy()
  signals.once('SIGTERM', end)
  signals.once('SIGINT', end)
  try {
    await serveStdio({ ...its, version }, { input: stdin, output: stdout, log: stderr })
    return DONE
  } finally {
    signals.off('SIGTERM', end)
    signals.off('SIGINT', end)
    await its.host.close()
  }
}

/** Writes a text and the end of its line. */
function print(text: string, stream: Writable): void {
  stream.on('error', unlessGone)
  stream.write(`${text}\n`)
}

/** Whoever reads a stream may have had enough of it, as in `live-mix help | head -1`. */
function unlessGone(error: Error): void {
  if (codeOf(error) !== 'EPIPE') throw error
}
