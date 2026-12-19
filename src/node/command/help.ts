// What the program says of itself and of each tool. The words on the tools are
// the tools' own, so that a person reads here what a model is told.

import { type JsonSchema } from '../../agent/jsonSchema'
import { listed } from '../../headless/names'
import { type HeadlessTool } from '../../headless/tools/tool'
import { dashed, toolLines } from './typed'

/** What the program is, which tools it has, and how one is called. */
export function programHelp(tools: readonly HeadlessTool[], about: string): string {
  return [
    about,
    '',
    'live-mix <tool> <arguments>   calls a tool',
    'live-mix help <tool>          says what a tool does, and what its arguments are',
    'live-mix mcp                  serves the tools to a client of the Model Context Protocol,',
    '                              over the standard input and output',
    'live-mix --version            says which version this is',
    '',
    'The tools:',
    ...toolLines(tools),
    '',
    'The name of a tool is written with dashes or with underscores. Its arguments are written in one of these ways:',
    `  '{"name": "value"}'   one JSON object, between single quotes`,
    '  arguments.json        the path of a file with one in it',
    '  -                     one that comes over the standard input',
    '  name=value name       each by itself: a text as it is, a number, true, false or null. A name alone is true.',
    '                        For an object or a list the value is JSON, or the path of a JSON file, and one word',
    '                        is a list of one.',
    '  value                 what the tool asks about, where that is one text: live-mix measure-audio kick.wav',
    '',
    '--out <folder> says where what is made is kept: in ./live-mix unless it is given, and in ~/live-mix for mcp.',
    '--threads <number> says how many threads work at once at most: one for each core of the computer unless it is given.',
    '',
    'The answer goes to the standard output, and how far the call is to the standard error.',
    'The program exits with 0, with 1 when the tool did not do what was asked, with 2 when the command cannot be read, with 130 when Ctrl-C ended it, with 143 when it was told to end, and with 129 when the terminal it ran in was closed.',
  ].join('\n')
}

/** What a tool does, and what each of its arguments is. */
export function toolHelp({ name, title, description, input }: HeadlessTool): string {
  const args = Object.entries(input.properties ?? {})
  return [
    `live-mix ${dashed(name)}: ${title}`,
    '',
    description,
    '',
    args.length === 0 ? 'It takes no arguments.' : 'Its arguments:',
    ...args.flatMap(([arg, schema]) => [
      `  ${arg}: ${kindOf(schema)}${input.required?.includes(arg) ? ', which is needed' : ''}`,
      ...(schema.description === undefined ? [] : [`    ${schema.description}`]),
    ]),
  ].join('\n')
}

const KINDS = {
  ...{ string: 'a text', number: 'a number', integer: 'a whole number' },
  ...{ boolean: 'true or false', object: 'an object', array: 'a list', null: 'null' },
} as const

/** What a value can be, in words. */
function kindOf({ type, anyOf, enum: values }: JsonSchema): string {
  if (values)
    return listed(
      values.map((value) => JSON.stringify(value)),
      'or',
    )
  if (anyOf) return listed(anyOf.map(kindOf), 'or')
  return type === undefined
    ? 'anything'
    : listed(
        [type].flat().map((each) => KINDS[each]),
        'or',
      )
}
