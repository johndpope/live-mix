// The arguments of a tool, out of the words behind its name: one JSON object,
// as a text, in a file or from the standard input, or one argument in each
// word. A shell hands over texts and nothing else, so what a word comes to
// follows from what the tool says it takes. What is wrong with an argument as
// such is for the tool to say, as every other client of it hears it too.

import { readFile } from 'node:fs/promises'
import { type Readable } from 'node:stream'
import { text as textOf } from 'node:stream/consumers'

import { type JsonSchema, type JsonSchemaType } from '../../agent/jsonSchema'
import { quoted } from '../../headless/say'
import { type HeadlessTool } from '../../headless/tools/tool'
import { wholeFrom } from '../host'
import { codeOf } from '../library/lock'
import { dashed, NotRead, wasMeant } from './typed'

/** Where what is not in the words themselves is read from. */
export interface Sources {
  /** The folder that the path of a file starts from. */
  readonly cwd: string
  readonly stdin?: Readable
}

/** An argument in one word. All behind the first `=` is its value. */
const PAIR = /^([a-z_][\w-]*)=(.*)$/is
/** How an object or a list begins in JSON. The path of a file can begin so too, and then `./` goes before it. */
const JSON_TEXT = /^\s*[[{]/

const IN_A_FILE = 'JSON has no comments, and no comma behind the last item.'
const IN_A_SHELL =
  'In a shell JSON stands between single quotes. With an apostrophe in it, it is best put in a file.'

/** What a tool is sent, as JSON reads it. */
export async function readArguments(
  { name: tool, input }: HeadlessTool,
  words: readonly string[],
  from: Sources,
): Promise<unknown> {
  const properties = input.properties ?? {}
  const names = Object.keys(properties)
  const [first, ...others] = words
  if (first === undefined) return {}
  if (others.length === 0 && !PAIR.test(first) && !names.includes(first)) {
    return all(first, names, from)
  }
  const read = new Map<string, unknown>()
  for (const word of words) {
    const [, name = word, text] = PAIR.exec(word) ?? []
    if (text === undefined && !names.includes(word)) {
      throw new NotRead(
        JSON_TEXT.test(word)
          ? `One JSON object with all arguments stands alone, and there are other words beside it. ${IN_A_SHELL}`
          : `${quoted(word)} is no argument of ${dashed(tool)}.${wasMeant(word, names)} Arguments are name=value each, or one JSON object for all of them, which stands alone.`,
      )
    }
    if (read.has(name)) throw new NotRead(`${quoted(name)} is given twice. Give it once.`)
    read.set(name, text === undefined ? true : await valueOf(text, name, properties[name], from))
  }
  return Object.fromEntries(read)
}

/** All arguments, from the one word there is. */
async function all(word: string, names: readonly string[], from: Sources): Promise<unknown> {
  if (word !== '-') {
    const what = 'The arguments are one JSON object, or name=value each'
    return json(word, { what, text: 'What was given', near: wasMeant(word, names) }, from)
  }
  const { stdin = process.stdin } = from
  const text = await textOf(stdin)
  if (text.trim() === '') {
    throw new NotRead('Nothing came over the standard input. Send one JSON object there.')
  }
  return parsed(text, 'What came over the standard input', IN_A_FILE)
}

/** What a text is as the value of an argument. One that does not fit stays a text, and the tool says so. */
async function valueOf(
  text: string,
  name: string,
  schema: JsonSchema | undefined,
  from: Sources,
): Promise<unknown> {
  const types = schema ? typesOf(schema) : []
  const takes = (...some: JsonSchemaType[]): boolean =>
    types.length === 0 || some.some((type) => types.includes(type))
  if (takes('boolean') && (text === 'true' || text === 'false')) return text === 'true'
  if (takes('number', 'integer') && text.trim() !== '' && Number.isFinite(Number(text))) {
    return Number(text)
  }
  const isWhole = takes('object', 'array')
  if (!isWhole || (takes('string') && !JSON_TEXT.test(text))) return text
  const what = `${quoted(name)} is ${takes('object') ? 'an object' : 'a list'} as JSON`
  return json(text, { what, text: `What was given for ${quoted(name)}` }, from)
}

/** The types that a value can have. None where the schema does not say. */
function typesOf({ type = [], anyOf = [] }: JsonSchema): readonly JsonSchemaType[] {
  return [type, ...anyOf.map(typesOf)].flat()
}

/** What is said of a value that cannot be read. */
interface Said {
  /** What it has to be. */
  readonly what: string
  /** What was given, when that is JSON itself. */
  readonly text: string
  readonly near?: string
}

/** A value that is written as JSON, or is in the file with this path. */
async function json(word: string, said: Said, { cwd }: Sources): Promise<unknown> {
  if (JSON_TEXT.test(word)) return parsed(word, said.text, IN_A_SHELL)
  const path = wholeFrom(cwd, word)
  let text: string
  try {
    text = new TextDecoder().decode(await readFile(path))
  } catch (error) {
    throw new NotRead(
      codeOf(error) === 'ENOENT'
        ? `${said.what}, or the path of a file with that in it. There is no file at "${path}".${said.near ?? ''}`
        : `"${path}" cannot be read: the system says ${codeOf(error)}. Name a file with JSON in it.`,
    )
  }
  return parsed(text, `What is in "${path}"`, IN_A_FILE)
}

function parsed(text: string, what: string, advice: string): unknown {
  try {
    return JSON.parse(text)
  } catch (error) {
    throw new NotRead(
      `${what} is no JSON: ${error instanceof Error ? error.message : String(error)}. ${advice}`,
    )
  }
}
