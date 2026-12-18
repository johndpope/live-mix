// What was typed after the name of the program, taken apart: the tool that is
// meant, the options of the program itself, and the words that are for the
// tool. What those come to is read in `arguments.ts`.

import { listed, nearestNames } from '../../headless/names'
import { quoted } from '../../headless/say'
import { type HeadlessTool } from '../../headless/tools/tool'

/** A command that cannot be read. What is wrong with it is its message, in whole sentences. */
export class NotRead extends Error {}

/** The options of the program. */
const OPTIONS = ['--out', '--threads', '--help', '--version']
/**
 * What says nothing where the name of a tool belongs: the word for a tool, and
 * the empty object of a program that calls this one and always sends some.
 */
const SAYS_NOTHING = /^\s*(?:tools?|\{\s*\})\s*$/i

/** What was typed. */
export interface Typed {
  /** What to do, and then what to do it with. */
  readonly words: readonly string[]
  /** The folder of `--out`, as it is written. */
  readonly out?: string
  /** The number of `--threads`. */
  readonly threads?: number
  readonly help: boolean
  readonly version: boolean
}

/** Takes the options out of what was typed. They can stand anywhere in it. */
export function readTyped(args: readonly string[]): Typed {
  const words: string[] = []
  const left = [...args]
  let out: string | undefined
  let threads: number | undefined
  let help = false
  let version = false
  for (let word = left.shift(); word !== undefined; word = left.shift()) {
    if (word === '--help' || word === '-h') help = true
    else if (word === '--version') version = true
    else if (word === '--out' || word.startsWith('--out=')) {
      out = word === '--out' ? left.shift() : word.slice('--out='.length)
      if (!out || out.startsWith('-')) {
        throw new NotRead(
          '--out needs the folder that what is made is kept in, as in --out ~/Music/Made.',
        )
      }
    } else if (word === '--threads' || word.startsWith('--threads=')) {
      const count = word === '--threads' ? left.shift() : word.slice('--threads='.length)
      if (!/^[1-9]\d{0,2}$/.test(count ?? '')) {
        throw new NotRead(
          `--threads needs a whole number from 1 to 999 for how many work at once, as in --threads 4${count ? `, and not ${quoted(count)}` : ''}.`,
        )
      }
      threads = Number(count)
    } else if (word.startsWith('-') && word !== '-') {
      const near = wasMeant(word.replace(/=.*$/s, ''), OPTIONS)
      throw new NotRead(
        `There is no option ${quoted(word)}.${near || ` The options are ${listed(OPTIONS)}.`} The arguments of a tool are written without dashes, as name=value.`,
      )
    } else words.push(word)
  }
  while (SAYS_NOTHING.test(words[0] ?? '')) words.shift()
  return { words, out, threads, help, version }
}

/** The tool that help was asked for, in front of its name or behind it. Nothing where the whole program was meant. */
export function helpAskedOf(words: readonly string[]): string | undefined {
  const about = words.find((word) => word !== 'help' && !SAYS_NOTHING.test(word))
  return about === 'mcp' ? undefined : about
}

/** The name of a tool as it is typed. */
export const dashed = (name: string): string => name.replaceAll('_', '-')

/** The tool with a name, written with dashes or with underscores. */
export function toolNamed(tools: readonly HeadlessTool[], word: string): HeadlessTool {
  const tool = tools.find(({ name }) => name === word.replaceAll('-', '_'))
  if (tool) return tool
  const near = wasMeant(word, [
    'help',
    'mcp',
    '--version',
    ...tools.map(({ name }) => dashed(name)),
  ])
  const none = `There is no tool ${quoted(word)}.`
  if (near) throw new NotRead(`${none}${near} "live-mix help" names all there are.`)
  throw new NotRead(
    [
      `${none} A command is live-mix <tool> <arguments>, and these are the tools:`,
      ...toolLines(tools),
      '"live-mix help" says how a tool is called, and "live-mix help <tool>" what it takes.',
    ].join('\n'),
  )
}

/** All the tools, each in a line with what it is for. */
export function toolLines(tools: readonly HeadlessTool[]): string[] {
  const width = Math.max(...tools.map(({ name }) => name.length))
  return tools.map(({ name, title }) => `  ${dashed(name).padEnd(width)}   ${title}`)
}

/** Asks for the name that is nearest to a word, where one is near. */
export function wasMeant(word: string, names: readonly string[]): string {
  const [near] = nearestNames(word, names, 1)
  return near === undefined ? '' : ` Was ${quoted(near)} meant?`
}
