// What was typed after the name of the program, taken apart: the tool that is
// meant, the options of the program itself, and the words that are for the
// tool. What those come to is read in `arguments.ts`.

import { nearestNames } from '../../headless/names'
import { quoted } from '../../headless/say'
import { type HeadlessTool } from '../../headless/tools/tool'

/** A command that cannot be read. What is wrong with it is its message, in whole sentences. */
export class NotRead extends Error {}

/** What was typed. */
export interface Typed {
  /** All but the options: what to do, and then what to do it with. */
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
      throw new NotRead(
        `There is no option ${quoted(word)}. The arguments of a tool are written without dashes, as name=value.`,
      )
    } else words.push(word)
  }
  return { words, out, threads, help, version }
}

/** The name of a tool as it is typed. */
export const dashed = (name: string): string => name.replaceAll('_', '-')

/** The tool with a name, written with dashes or with underscores. */
export function toolNamed(tools: readonly HeadlessTool[], word: string): HeadlessTool {
  const tool = tools.find(({ name }) => name === word.replaceAll('-', '_'))
  if (tool) return tool
  const names = ['help', 'mcp', ...tools.map(({ name }) => dashed(name))]
  throw new NotRead(
    `There is no tool ${quoted(word)}.${wasMeant(word, names)} "live-mix help" names all there are.`,
  )
}

/** Asks for the name that is nearest to a word, where one is near. */
export function wasMeant(word: string, names: readonly string[]): string {
  const [near] = nearestNames(word, names, 1)
  return near === undefined ? '' : ` Was ${quoted(near)} meant?`
}
