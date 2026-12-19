// What a model calls. A tool is a name, what it takes as a JSON schema, what
// it may touch, and what it does over the host it is handed. One list of them
// is served over MCP, made into commands and called as functions, so all
// three answer with the same words.

import {
  type JsonSchema,
  type JsonSchemaType,
  type SchemaIssue,
  validateSchema,
} from '../../agent/jsonSchema'
import { type JsonObject, type JsonValue } from '../../core/json'
import { type Issue } from '../issues'
import { editDistance, nearestNames } from '../names'
import { messageOf, quoted, quotedName, shown } from '../say'
import { type ToolHost } from './host'

/**
 * What a tool may touch, so that a person can allow one kind and be asked
 * about another. `read` changes nothing. `write` adds files of its own where
 * things are made, and never changes one that something else made. `open` also
 * reads a place on the computer that the call names. `reach` goes to the network.
 */
export type ToolReach = 'read' | 'write' | 'open' | 'reach'

/** How one call goes. */
export interface ToolRun {
  /** Ends the call, and what it has running with it. */
  readonly signal?: AbortSignal
  /** Hears how far the call is, 0 to 1 and always rising, and in a few words. */
  readonly onProgress?: (done: number, said: string) => void
  /** Hears under which name what was sent is kept, before anything is made of it. */
  readonly onKept?: (name: string) => void
}

/** The same, with what a tool is told of what was sent. */
export interface CallRun extends ToolRun {
  /** What was mended in it before the tool had it, which its answer tells with the rest. */
  readonly mended?: readonly Issue[]
  /** When the call came, by `performance.now()`: whoever sent it waits from then on. */
  readonly began?: number
}

export interface ToolAnswer {
  /** What the model reads. */
  readonly text: string
  /** The same for a program, where there is something to take apart. */
  readonly data?: JsonObject
  /** Pictures as PNG files. */
  readonly pictures?: readonly Uint8Array[]
  /** What was asked was not done. The text says why, and what to send instead. */
  readonly failed?: boolean
}

export interface HeadlessTool {
  /** Lower case with underscores: `make_music`. */
  readonly name: string
  /** For a person, in a list of what a model may do. */
  readonly title: string
  readonly description: string
  /** An object at its top, without `anyOf`: some clients take nothing else there. */
  readonly input: JsonSchema
  readonly reach: ToolReach
  /**
   * Whether a call can delete what was kept before, or write over it. None does,
   * unless it says so. Taking back a no to a sound is none of it: that is one more
   * word on it.
   */
  readonly deletes?: boolean
  /** `args` has passed `input`. */
  run(args: JsonObject, host: ToolHost, run: CallRun): Promise<ToolAnswer>
}

/** An answer that says what stood in the way. */
export const refused = (text: string): ToolAnswer => ({ text, failed: true })

/**
 * Calls a tool with what a client sent. Whatever goes wrong in it is an
 * answer that a model can act on. It rejects only when the call was ended by
 * its signal, and for a tool whose own schema leads nowhere.
 */
export async function callTool(
  tool: HeadlessTool,
  sent: unknown,
  host: ToolHost,
  run: ToolRun = {},
): Promise<ToolAnswer> {
  const began = performance.now()
  const read = argumentsOf(tool, sent)
  if (typeof read === 'string') return refused(`${tool.name}: ${read}`)
  const { args, mended } = inItsPlace(tool, read)
  const issues = validateSchema(tool.input, args)
  if (issues.length > 0) {
    const said = issues.map((issue) => `- ${issueSaid(issue, tool.input, args)}`)
    return refused([`${tool.name} was not run:`, ...said].join('\n'))
  }
  let kept: string[] = []
  const onKept = (name: string): void => {
    kept = [`What was sent is kept as ${name}.`]
    run.onKept?.(name)
  }
  try {
    return await tool.run(args, host, { ...run, began, onKept, ...(mended && { mended }) })
  } catch (error) {
    if (run.signal?.aborted) throw error
    return refused([`${tool.name} failed: ${messageOf(error)}`, ...kept].join('\n'))
  }
}

/** What was sent as an object, or what is wrong with it. Some clients send JSON as a text, all of it or one argument. */
function argumentsOf({ input }: HeadlessTool, sent: unknown): JsonObject | string {
  const args = typeof sent === 'string' ? (objectIn(sent) ?? sent) : (sent ?? {})
  if (!isObject(args)) {
    return `its arguments are one JSON object, such as ${looksLike(input)}, and ${shown(sent)} was sent`
  }
  return Object.fromEntries(
    Object.entries(args).map(([name, value]) => {
      const wanted = input.properties?.[name]
      const read = typeof value === 'string' ? valueIn(value) : undefined
      if (wanted?.type === 'object' && isObject(read)) return [name, read]
      if (isPlain(read, wanted?.type)) return [name, read]
      return [name, asTexts(wanted?.type === 'array' && isList(read) ? read : value, wanted)]
    }),
  )
}

/** What a making tool takes a whole one of, by the name of its argument, and fields that only such a one has. */
const WHOLE = ['piece', 'sound', 'bank']
const OF_A_WHOLE = ['title', 'parts', 'sections', 'layers', 'sounds', 'music']

/**
 * A call that has the fields of a piece, a recipe or a bank where the arguments of its tool belong:
 * that itself was sent, and it is put where it belongs. What is wrong with one of its fields is
 * then said by whoever reads it.
 */
function inItsPlace(
  { input: { properties = {} } }: HeadlessTool,
  args: JsonObject,
): { readonly args: JsonObject; readonly mended?: readonly Issue[] } {
  const whole = WHOLE.find((name) => properties[name]?.type === 'object')
  if (
    whole === undefined ||
    [whole, 'from', 'change'].some((name) => args[name] !== undefined) ||
    !OF_A_WHOLE.some((name) => Object.hasOwn(args, name) && !Object.hasOwn(properties, name))
  ) {
    return { args }
  }
  /** A field can be called as an argument is: the `format` of a bank is a number, and that of its files a word. */
  const isArgument = ([name, value]: [string, JsonValue]): boolean =>
    Object.hasOwn(properties, name) && validateSchema(properties[name], value).length === 0
  const all = Object.entries(args)
  const own = Object.fromEntries(all.filter((each) => !isArgument(each)))
  const message = `was sent by itself, and was read as {"${whole}": {…}}`
  return {
    args: { ...Object.fromEntries(all.filter(isArgument)), [whole]: own },
    mended: [{ kind: 'mended', path: whole, message }],
  }
}

/** A list with its numbers as the texts they stand for, where it is one of texts: a sound can be named by its number. */
const asTexts = (value: JsonValue, wanted: JsonSchema | undefined): JsonValue =>
  Array.isArray(value) && wanted?.items?.type === 'string'
    ? value.map((each) => (typeof each === 'number' ? String(each) : each))
    : value

function objectIn(text: string): JsonObject | undefined {
  const value = valueIn(text)
  return isObject(value) ? value : undefined
}

function valueIn(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

/** Whether what stood in quotes is the number, the yes or no, or the null that is wanted there. A text stays one. */
function isPlain(read: unknown, wanted: JsonSchema['type'] = []): read is number | boolean | null {
  const types = [wanted].flat()
  if (types.includes('string')) return false
  if (typeof read === 'number') return types.includes('number') || types.includes('integer')
  if (typeof read === 'boolean') return types.includes('boolean')
  return read === null && types.includes('null')
}

const isList = (value: unknown): value is JsonObject[string][] => Array.isArray(value)

const isObject = (value: unknown): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** Whether a name is another one with a slip of the hand in it, or with something around it. */
const isSlip = (sent: string, name: string): boolean =>
  sent.includes(name) ||
  name.includes(sent) ||
  editDistance(sent, name) <= Math.max(sent.length, name.length) / 2

/** How many names of an object are shown. More of them say no better what it is. */
const SHOWN = 3
const MARKS: Partial<Record<JsonSchemaType, string>> = {
  ...{ string: '"…"', object: '{…}', array: '[…]' },
}

/** An object as a schema has it, with a mark in place of each value: `{"of": "…", "from": …}`. */
function looksLike({ properties = {}, required }: JsonSchema): string {
  const names = required ?? Object.keys(properties)
  const told = names.slice(0, SHOWN).map((name) => {
    // A schema can ask for a name and say nothing else of it.
    const type = properties[name]?.type
    const mark = typeof type === 'string' ? MARKS[type] : undefined
    return `${JSON.stringify(name)}: ${mark ?? '…'}`
  })
  const isAll = told.length > 0 && told.length === names.length
  return `{${[...told, ...(isAll ? [] : ['…'])].join(', ')}}`
}

/** The one argument that takes a word, where it was not sent: a "kind" of "bass" is what another tool calls a family. */
function takerOf(
  word: JsonValue | undefined,
  { properties = {} }: JsonSchema,
  args: JsonObject,
): string | undefined {
  const takers = Object.keys(properties).filter(
    (name) => typeof word === 'string' && properties[name].enum?.includes(word),
  )
  return takers.length === 1 && !Object.hasOwn(args, takers[0]) ? takers[0] : undefined
}

/** The one argument that a tool needs and was not sent, where one was that it does not know. */
function lackingIn(
  args: JsonObject,
  { properties = {}, required = [] }: JsonSchema,
): string | undefined {
  const lacking = required.filter((name) => !Object.hasOwn(args, name))
  const unknown = Object.keys(args).filter((name) => !Object.hasOwn(properties, name))
  return lacking.length === 1 && unknown.length === 1 ? lacking[0] : undefined
}

/** Letters that are wrong in a name where only one other can be meant. */
const FEW = 2

function issueSaid({ path, message }: SchemaIssue, input: JsonSchema, args: JsonObject): string {
  const { properties = {} } = input
  const what = path === '' ? 'it' : quotedName(path)
  const said = `${what}${message.startsWith('is ') ? '' : ':'} ${message}`
  const [name] = path.split(/[.[]/)
  const wanted = Object.hasOwn(properties, path) ? properties[path] : undefined
  if (wanted?.type === 'object') {
    const about = wanted.description === undefined ? '' : `: ${wanted.description}`
    return `${said}. Write it as ${looksLike(wanted)}${about}`
  }
  if (path === '' || Object.hasOwn(properties, name)) return said
  const like = nearestNames(path, Object.keys(properties), 1).find((each) => isSlip(path, each))
  const isMeant = like !== undefined && editDistance(path, like) <= FEW
  // Nothing goes without the one that is lacking, so where the word fits no other that is what it was sent for.
  const near = isMeant ? like : (takerOf(args[path], input, args) ?? lackingIn(args, input) ?? like)
  return near === undefined
    ? `${said}. It takes ${Object.keys(properties).join(', ')}`
    : `${said}. Was ${quoted(near)} meant?`
}
