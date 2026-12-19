// The arguments of a tool, out of the words behind its name: one JSON object,
// as a text, in a file or from the standard input, or one argument in each
// word. A shell hands over texts and nothing else, so what a word comes to
// follows from what the tool says it takes. Where a tool asks for one text, the
// first word can be that text by itself. What is wrong with an argument as such
// is for the tool to say, as every other client of it hears it too.

import { open, readFile, stat } from 'node:fs/promises'
import { type Readable } from 'node:stream'
import { text as textOf } from 'node:stream/consumers'

import { type JsonSchema, type JsonSchemaType } from '../../agent/jsonSchema'
import { messageOf, quoted } from '../../headless/say'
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
/** How a link begins. It is no path, and what it leads to is for a tool to get. */
const LINK = /^\s*[a-z][a-z\d+.-]+:\/\//i
/** How many bytes of a file are looked at for whether there is JSON in it. A recording can be long. */
const LOOKED_AT = 256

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
  const isBare = !PAIR.test(first) && !names.includes(first)
  const asked = isBare && !(await isJson(first, from)) ? askedBy(input) : undefined
  if (isBare && asked === undefined && others.length === 0) return all(first, names, from)
  const read = new Map<string, unknown>()
  for (const word of asked === undefined ? words : [`${asked}=${first}`, ...others]) {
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

/**
 * The argument that a word is for when it stands by itself: the only one that
 * the tool needs, where a word can be that. A tool that needs none asks for a
 * text where it has one to give, and nothing that is written as JSON.
 */
function askedBy({ properties = {}, required = [] }: JsonSchema): string | undefined {
  if (required.length > 0) {
    const [needed] = required
    const its = properties[needed]
    const isOne = required.length === 1 && (isWord(its) || isWord(itemsOf(its)))
    return isOne ? needed : undefined
  }
  const written = Object.keys(properties).filter((name) => {
    const types = typesOf(properties[name])
    return types.length === 0 || types.includes('string') || types.includes('object')
  })
  return written.length === 1 && isWord(properties[written[0]]) ? written[0] : undefined
}

/** Whether a value is a text, and nothing that is written as JSON. */
const isWord = (schema: JsonSchema | undefined): boolean =>
  typesOf(schema).includes('string') && !typesOf(schema).includes('object')

/** What stands in a list, where the argument is one and nothing else. */
function itemsOf(schema: JsonSchema | undefined): JsonSchema | undefined {
  const types = typesOf(schema)
  const isList = types.includes('array') && !types.includes('string') && !types.includes('object')
  return isList ? schema?.items : undefined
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
  if (text === 'null') return null
  const types = typesOf(schema)
  const takes = (...some: JsonSchemaType[]): boolean =>
    types.length === 0 || some.some((type) => types.includes(type))
  if (takes('boolean') && (text === 'true' || text === 'false')) return text === 'true'
  if (takes('number', 'integer') && text.trim() !== '' && Number.isFinite(Number(text))) {
    return Number(text)
  }
  // One word is a list of one. With a comma in it, it is most likely meant as several.
  const items = itemsOf(schema)
  if (items && !typesOf(items).includes('object') && text.trim() !== '' && !text.includes(',')) {
    if (!(await isJson(text, from))) return [await valueOf(text, name, items, from)]
  }
  const isWhole = takes('object', 'array')
  if (!isWhole || (takes('string') && !JSON_TEXT.test(text))) return text
  const what = `${quoted(name)} is ${takes('object') ? 'an object' : 'a list'} as JSON`
  return json(text, { what, text: `What was given for ${quoted(name)}` }, from)
}

/** The types that a value can have. None where the schema does not say. */
function typesOf({ type = [], anyOf = [] }: JsonSchema = {}): readonly JsonSchemaType[] {
  return [type, ...anyOf.map((each) => typesOf(each))].flat()
}

/** What is said of a value that cannot be read. */
interface Said {
  /** What it has to be. */
  readonly what: string
  /** What was given, when that is JSON itself. */
  readonly text: string
  readonly near?: string
}

/**
 * Whether a word is JSON or leads to some: written out, over the standard
 * input, or in a file whose name says so or which begins so. What is neither a
 * file nor a folder can be read once only, so it is taken for JSON unlooked at.
 */
async function isJson(word: string, { cwd }: Sources): Promise<boolean> {
  if (word === '-' || JSON_TEXT.test(word)) return true
  if (LINK.test(word)) return false
  if (/\.json$/i.test(word)) return true
  const path = wholeFrom(cwd, word)
  try {
    const its = await stat(path)
    if (!its.isFile()) return !its.isDirectory()
    const file = await open(path)
    try {
      const { buffer, bytesRead } = await file.read(Buffer.alloc(LOOKED_AT), 0, LOOKED_AT, 0)
      return JSON_TEXT.test(new TextDecoder().decode(buffer.subarray(0, bytesRead)))
    } finally {
      await file.close()
    }
  } catch {
    // There is none, or it cannot be read. The tool that is asked about it says so.
    return false
  }
}

/** A value that is written as JSON, or is in the file with this path. */
async function json(word: string, said: Said, { cwd }: Sources): Promise<unknown> {
  if (JSON_TEXT.test(word)) return parsed(word, said.text, IN_A_SHELL)
  const meant = `${said.what}, or the path of a file with that in it.`
  if (word.trim() === '') throw new NotRead(`${said.text} is empty. ${meant}`)
  const noneAt = (place: string): NotRead =>
    new NotRead(`${meant} There is no file at ${place}.${said.near ?? ''}`)
  if (LINK.test(word)) throw noneAt(quoted(word))
  const path = wholeFrom(cwd, word)
  let text: string
  try {
    text = new TextDecoder().decode(await readFile(path))
  } catch (error) {
    const code = codeOf(error)
    if (code === 'ENOENT') throw noneAt(`"${path}"`)
    const why = code === 'EISDIR' ? `it is a folder (${code})` : `the system says ${code}`
    throw new NotRead(`"${path}" cannot be read: ${why}. Name a file with JSON in it.`)
  }
  return parsed(text, `What is in "${path}"`, IN_A_FILE)
}

function parsed(text: string, what: string, advice: string): unknown {
  try {
    return JSON.parse(text)
  } catch (error) {
    // What the system says of it has its first signs in it, which can be those of a recording.
    const why = JSON_TEXT.test(text) ? messageOf(error) : 'it begins with neither { nor ['
    throw new NotRead(`${what} is no JSON: ${why}. ${advice}`)
  }
}
